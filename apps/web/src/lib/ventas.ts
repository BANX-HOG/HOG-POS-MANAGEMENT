import "server-only";
import {
  aplicarPagos,
  calcularVenta,
  consumoPorVenta,
  type PagoRecibido,
  type PartidaEntrada,
  type ProductoInventario,
  type TasaIvaBp,
} from "@hog/core";
import { conEmpresa, num } from "./db";
import type { Contexto } from "./contexto";
import { turnoAbierto } from "./caja";

export interface VentaEntrada {
  /** uuid generado en el dispositivo: reintentar con el mismo id no duplica la venta. */
  id: string;
  partidas: { productoId: string; cantidad: number }[];
  propinaCentavos: number;
  pagos: PagoRecibido[];
}

export type VentaResultado =
  | { ok: true; folio: number; cambioCentavos: number; porCobrarCentavos: number }
  | { ok: false; error: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Registra una venta pagada: partidas, cobro, inventario. Usada por la web y por la API móvil. */
export async function procesarVenta(ctx: Contexto, venta: VentaEntrada): Promise<VentaResultado> {
  if (!venta || !Array.isArray(venta.partidas) || !Array.isArray(venta.pagos)) return { ok: false, error: "Venta inválida." };
  if (!UUID.test(venta.id)) return { ok: false, error: "Venta inválida." };
  if (venta.partidas.length === 0) return { ok: false, error: "Agrega al menos un producto." };
  if (venta.pagos.some((p) => p.metodo !== "EFECTIVO")) {
    return { ok: false, error: "El cobro con tarjeta se activará con BanxPay. Por ahora solo efectivo." };
  }

  try {
    return await conEmpresa(ctx.empresa.id, async (db) => {
      // Reintento de una venta ya guardada: devolvemos el mismo folio.
      const previa = await db.query("SELECT folio, total_centavos, propina_centavos FROM ventas WHERE id = $1", [venta.id]);
      if (previa.rows[0]) {
        const r = previa.rows[0];
        const porCobrar = num(r.total_centavos) + num(r.propina_centavos);
        return { ok: true as const, folio: num(r.folio), porCobrarCentavos: porCobrar, cambioCentavos: aplicarPagos(porCobrar, venta.pagos).cambioCentavos };
      }

      const turno = await turnoAbierto(db, ctx.sucursal.id);
      if (!turno) return { ok: false as const, error: "Abre la caja antes de vender." };

      // Los precios siempre se toman del servidor, nunca del dispositivo.
      const ids = [...new Set(venta.partidas.map((p) => p.productoId))];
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
        entradas.push({
          productoId: prod.id,
          descripcion: prod.nombre,
          cantidad: p.cantidad,
          precioUnitarioCentavos: num(prod.precio_centavos),
          precioIncluyeIva: prod.precio_incluye_iva,
          tasaIvaBp: prod.tasa_iva_bp as TasaIvaBp,
        });
      }

      const totales = calcularVenta(entradas, venta.propinaCentavos);
      const pagos = aplicarPagos(totales.porCobrarCentavos, venta.pagos);
      if (pagos.faltanteCentavos > 0) return { ok: false as const, error: "El pago no cubre el total." };

      const { rows: insertada } = await db.query(
        `INSERT INTO ventas (id, empresa_id, sucursal_id, turno_id, vendedor_id, estado, subtotal_centavos,
           descuento_centavos, iva_centavos, total_centavos, propina_centavos)
         VALUES ($1, $2, $3, $4, $5, 'PAGADA', $6, $7, $8, $9, $10) RETURNING folio`,
        [venta.id, ctx.empresa.id, ctx.sucursal.id, turno.id, ctx.usuario.id, totales.subtotalCentavos,
          totales.descuentoCentavos, totales.ivaCentavos, totales.totalCentavos, totales.propinaCentavos],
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

      // Solo efectivo por ahora: se registra lo aplicado a la venta, no lo recibido.
      await db.query(
        `INSERT INTO cobros (empresa_id, venta_id, idempotency_key, proveedor, metodo, monto_centavos, estado)
         VALUES ($1, $2, $3, 'efectivo', 'EFECTIVO', $4, 'APROBADO')`,
        [ctx.empresa.id, venta.id, `${venta.id}:0`, totales.porCobrarCentavos],
      );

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

      return { ok: true as const, folio: num(insertada[0].folio), cambioCentavos: pagos.cambioCentavos, porCobrarCentavos: totales.porCobrarCentavos };
    });
  } catch (e) {
    const mensaje = e instanceof Error ? e.message : "Error desconocido";
    return { ok: false, error: `No se pudo registrar la venta: ${mensaje}` };
  }
}
