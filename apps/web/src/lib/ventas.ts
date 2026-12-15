import "server-only";
import type pg from "pg";
import {
  aplicarDescuento,
  armarCobro,
  calcularVenta,
  consumoPorVenta,
  type CobroEntrada,
  type PartidaEntrada,
  type ProductoInventario,
  type TasaIvaBp,
  type TipoDescuento,
} from "@hog/core";
import { conEmpresa, num } from "./db";
import type { Contexto } from "./contexto";

export interface VentaEntrada {
  /** uuid generado en el dispositivo: reintentar con el mismo id no duplica la venta. */
  id: string;
  partidas: { productoId: string; cantidad: number }[];
  descuentoId?: string | null;
  cobro: CobroEntrada;
  /** Venta hecha sin red y subida después desde la cola del dispositivo. */
  sinConexion?: boolean;
  /** Hora en que se cobró en el dispositivo (ISO). */
  creadaEn?: string;
  /** Total que vio el cliente en el dispositivo; si no coincide con el del servidor se anota en la bitácora. */
  totalDispositivoCentavos?: number;
}

export type VentaResultado =
  | { ok: true; folio: number; cambioCentavos: number; totalCentavos: number; propinaCentavos: number }
  | { ok: false; error: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MODOS = new Set(["EFECTIVO", "TARJETA", "DIVIDIDO"]);

interface TurnoVenta {
  id: string;
  cerrado: boolean;
}

/**
 * Turno al que pertenece la venta: el abierto o, si la venta se hizo sin red, el que
 * estaba abierto a la hora en que se cobró (aunque ya se haya cerrado).
 */
async function turnoParaVenta(db: pg.PoolClient, sucursalId: string, creadaEn: Date | null): Promise<TurnoVenta | null> {
  if (creadaEn) {
    const { rows } = await db.query(
      `SELECT id, estado FROM turnos_caja
       WHERE sucursal_id = $1 AND abierto_en <= $2 AND (cerrado_en IS NULL OR cerrado_en >= $2)
       ORDER BY abierto_en DESC LIMIT 1`,
      [sucursalId, creadaEn],
    );
    if (rows[0]) return { id: rows[0].id, cerrado: rows[0].estado === "CERRADO" };
  }
  const { rows } = await db.query(
    `SELECT id FROM turnos_caja WHERE sucursal_id = $1 AND estado = 'ABIERTO' ORDER BY abierto_en LIMIT 1`,
    [sucursalId],
  );
  return rows[0] ? { id: rows[0].id, cerrado: false } : null;
}

/** Registra una venta: partidas, descuento, cobro, inventario. Usada por la web y por la API móvil. */
export async function procesarVenta(ctx: Contexto, venta: VentaEntrada): Promise<VentaResultado> {
  if (!venta || !Array.isArray(venta.partidas) || !venta.cobro || !MODOS.has(venta.cobro.modo)) return { ok: false, error: "Venta inválida." };
  if (!UUID.test(venta.id)) return { ok: false, error: "Venta inválida." };
  if (venta.partidas.length === 0) return { ok: false, error: "Agrega al menos un producto." };
  if (venta.descuentoId != null && !UUID.test(venta.descuentoId)) return { ok: false, error: "Descuento inválido." };
  const sinConexion = venta.sinConexion === true;
  const creadaEn = sinConexion && venta.creadaEn ? new Date(venta.creadaEn) : null;
  if (creadaEn && Number.isNaN(creadaEn.getTime())) return { ok: false, error: "Fecha de la venta inválida." };

  try {
    return await conEmpresa(ctx.empresa.id, async (db) => {
      // Reintento de una venta ya guardada: devolvemos el mismo folio.
      const previa = await db.query(
        `SELECT v.folio, v.total_centavos, v.propina_centavos,
           (SELECT coalesce(sum(cambio_centavos), 0) FROM cobros c WHERE c.venta_id = v.id) AS cambio
         FROM ventas v WHERE v.id = $1`,
        [venta.id],
      );
      if (previa.rows[0]) {
        const r = previa.rows[0];
        return { ok: true as const, folio: num(r.folio), totalCentavos: num(r.total_centavos), propinaCentavos: num(r.propina_centavos), cambioCentavos: num(r.cambio) };
      }

      const turno = await turnoParaVenta(db, ctx.sucursal.id, creadaEn);
      if (!turno) return { ok: false as const, error: "Abre la caja antes de vender." };

      // Los precios siempre se toman del servidor, nunca del dispositivo.
      const ids = [...new Set(venta.partidas.map((p) => p.productoId))];
      if (!ids.every((id) => typeof id === "string" && UUID.test(id))) return { ok: false as const, error: "Venta inválida." };
      const { rows: productos } = await db.query(
        `SELECT id, nombre, tipo, precio_centavos, tasa_iva_bp, precio_incluye_iva, controla_inventario
         FROM productos WHERE id = ANY($1::uuid[]) AND activo AND tipo <> 'INSUMO'`,
        [ids],
      );
      const porId = new Map(productos.map((p) => [p.id as string, p]));
      const entradas: PartidaEntrada[] = [];
      for (const p of venta.partidas) {
        const prod = porId.get(p.productoId);
        if (!prod) return { ok: false as const, error: "Un producto ya no está disponible. Actualiza la pantalla." };
        if (!(Number(p.cantidad) > 0)) return { ok: false as const, error: `Cantidad inválida en "${prod.nombre}".` };
        entradas.push({
          productoId: prod.id,
          descripcion: prod.nombre,
          cantidad: Number(p.cantidad),
          precioUnitarioCentavos: num(prod.precio_centavos),
          precioIncluyeIva: prod.precio_incluye_iva,
          tasaIvaBp: prod.tasa_iva_bp as TasaIvaBp,
        });
      }

      let descuento: { id: string; nombre: string; tipo: TipoDescuento; valor: number } | null = null;
      if (venta.descuentoId) {
        const { rows } = await db.query("SELECT id, nombre, tipo, valor FROM descuentos WHERE id = $1 AND activo", [venta.descuentoId]);
        if (!rows[0]) return { ok: false as const, error: "Ese descuento ya no está disponible. Actualiza la pantalla." };
        descuento = { id: rows[0].id, nombre: rows[0].nombre, tipo: rows[0].tipo, valor: num(rows[0].valor) };
      }
      const conDescuento = aplicarDescuento(entradas, descuento);
      const totales = calcularVenta(conDescuento.partidas);

      let cobro = armarCobro(totales.totalCentavos, venta.cobro);
      let ajustado = false;
      if (!cobro.ok && sinConexion) {
        // El dinero ya se recibió en el dispositivo: se registra con los montos del servidor
        // y queda en la bitácora para revisarlo.
        const ef = num(venta.cobro.enEfectivoCentavos);
        const respaldo: CobroEntrada =
          venta.cobro.modo === "DIVIDIDO" && totales.totalCentavos > 1
            ? { ...venta.cobro, recibidoCentavos: 0, enEfectivoCentavos: Math.min(Math.max(ef, 1), totales.totalCentavos - 1) }
            : { ...venta.cobro, modo: venta.cobro.modo === "DIVIDIDO" ? "EFECTIVO" : venta.cobro.modo, recibidoCentavos: 0, propinaForma: venta.cobro.modo === "EFECTIVO" ? "EFECTIVO" : venta.cobro.propinaForma };
        cobro = armarCobro(totales.totalCentavos, respaldo);
        ajustado = true;
      }
      if (!cobro.ok) return { ok: false as const, error: cobro.error };

      const { rows: insertada } = await db.query(
        `INSERT INTO ventas (id, empresa_id, sucursal_id, turno_id, vendedor_id, vendedor_nombre, estado, subtotal_centavos,
           descuento_centavos, iva_centavos, total_centavos, propina_centavos, descuento_id, descuento_nombre, cortesia,
           costo_cortesia_centavos, sin_conexion, creada_en_dispositivo)
         VALUES ($1, $2, $3, $4, $5, $6, 'PAGADA', $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17) RETURNING folio`,
        [venta.id, ctx.empresa.id, ctx.sucursal.id, turno.id, ctx.usuario.id, ctx.usuario.nombre, totales.subtotalCentavos,
          totales.descuentoCentavos, totales.ivaCentavos, totales.totalCentavos, cobro.propinaCentavos, descuento?.id ?? null,
          descuento?.nombre ?? null, conDescuento.cortesia, conDescuento.costoCortesiaCentavos, sinConexion, creadaEn],
      );

      for (const p of totales.partidas) {
        await db.query(
          `INSERT INTO venta_partidas (empresa_id, venta_id, producto_id, descripcion, cantidad, precio_unitario_centavos,
             precio_incluye_iva, tasa_iva_bp, descuento_centavos, subtotal_centavos, iva_centavos, total_centavos)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)`,
          [ctx.empresa.id, venta.id, p.productoId, p.descripcion, p.cantidad, p.precioUnitarioCentavos,
            p.precioIncluyeIva, p.tasaIvaBp, p.descuentoCentavos, p.subtotalCentavos, p.ivaCentavos, p.totalCentavos],
        );
      }

      // La tarjeta se cobra en una terminal externa y aquí solo se registra, hasta integrar BanxPay.
      for (const [i, pago] of cobro.pagos.entries()) {
        await db.query(
          `INSERT INTO cobros (empresa_id, venta_id, idempotency_key, proveedor, metodo, monto_centavos, propina_centavos,
             recibido_centavos, cambio_centavos, referencia, estado)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, 'APROBADO')`,
          [ctx.empresa.id, venta.id, `${venta.id}:${i}`, pago.metodo === "EFECTIVO" ? "efectivo" : "terminal_externa", pago.metodo,
            pago.montoCentavos, pago.propinaCentavos, pago.recibidoCentavos, pago.cambioCentavos, pago.referencia],
        );
      }

      const avisos: string[] = [];
      if (ajustado) avisos.push("VENTA_SIN_CONEXION_AJUSTADA");
      if (sinConexion && venta.totalDispositivoCentavos != null && venta.totalDispositivoCentavos !== totales.totalCentavos) {
        avisos.push("VENTA_SIN_CONEXION_PRECIO_DISTINTO");
      }
      if (turno.cerrado) avisos.push("VENTA_DESPUES_DEL_CORTE");
      for (const accion of avisos) {
        await db.query(`INSERT INTO bitacora (empresa_id, usuario_id, accion, detalle) VALUES ($1, $2, $3, $4)`, [
          ctx.empresa.id,
          ctx.usuario.id,
          accion,
          JSON.stringify({ venta: venta.id, turno: turno.id, totalServidor: totales.totalCentavos, totalDispositivo: venta.totalDispositivoCentavos ?? null }),
        ]);
      }

      // Inventario: productos y recetas expandidas a insumos.
      const { rows: recetas } = await db.query(
        "SELECT producto_id, insumo_id, cantidad FROM recetas WHERE producto_id = ANY($1::uuid[])",
        [ids],
      );
      const insumoIds = recetas.map((r) => r.insumo_id as string).filter((id) => !porId.has(id));
      const { rows: insumos } = insumoIds.length
        ? await db.query("SELECT id, tipo, controla_inventario FROM productos WHERE id = ANY($1::uuid[])", [insumoIds])
        : { rows: [] };
      const mapa = new Map<string, ProductoInventario>(
        [...productos, ...insumos].map((p) => [p.id, { id: p.id, tipo: p.tipo, controlaInventario: p.controla_inventario }]),
      );
      const consumo = consumoPorVenta(
        venta.partidas,
        mapa,
        recetas.map((r) => ({ productoId: r.producto_id, insumoId: r.insumo_id, cantidad: num(r.cantidad) })),
      );
      for (const [productoId, cantidad] of consumo) {
        await db.query(
          `INSERT INTO movimientos_inventario (empresa_id, sucursal_id, producto_id, tipo, cantidad, venta_id, usuario_id)
           VALUES ($1, $2, $3, 'VENTA', $4, $5, $6)`,
          [ctx.empresa.id, ctx.sucursal.id, productoId, -cantidad, venta.id, ctx.usuario.id],
        );
      }

      return { ok: true as const, folio: num(insertada[0].folio), cambioCentavos: cobro.cambioCentavos, totalCentavos: totales.totalCentavos, propinaCentavos: cobro.propinaCentavos };
    });
  } catch (e) {
    const mensaje = e instanceof Error ? e.message : "Error desconocido";
    return { ok: false, error: `No se pudo registrar la venta: ${mensaje}` };
  }
}
