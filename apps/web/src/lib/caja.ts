import "server-only";
import type pg from "pg";
import { calcularCorte, type MetodoCorte, type MovimientoManual, type ResumenCorte, type VentaCorte } from "@hog/core";
import { num } from "./db";
import type { Rol } from "./contexto";

export interface TurnoAbierto {
  id: string;
  caja: string;
  abiertoEn: Date;
  fondoInicialCentavos: number;
}

export async function turnoAbierto(db: pg.PoolClient, sucursalId: string): Promise<TurnoAbierto | null> {
  const { rows } = await db.query(
    `SELECT id, caja, abierto_en, fondo_inicial_centavos FROM turnos_caja
     WHERE sucursal_id = $1 AND estado = 'ABIERTO' ORDER BY abierto_en LIMIT 1`,
    [sucursalId],
  );
  const t = rows[0];
  return t ? { id: t.id, caja: t.caja, abiertoEn: t.abierto_en, fondoInicialCentavos: num(t.fondo_inicial_centavos) } : null;
}

/** Quién puede registrar gastos y cerrar la caja. */
export function puedeManejarCaja(rol: Rol) {
  return rol !== "EMPLEADO";
}

export interface MovimientoTurno extends MovimientoManual {
  id: string;
  usuario: string | null;
  creadoEn: Date;
}

export async function movimientosTurno(db: pg.PoolClient, turnoId: string): Promise<MovimientoTurno[]> {
  const { rows } = await db.query(
    `SELECT id, tipo, monto_centavos, concepto, usuario_nombre, creado_en FROM movimientos_caja
     WHERE turno_id = $1 ORDER BY creado_en`,
    [turnoId],
  );
  return rows.map((m) => ({
    id: m.id,
    tipo: m.tipo,
    montoCentavos: num(m.monto_centavos),
    concepto: m.concepto,
    usuario: m.usuario_nombre,
    creadoEn: m.creado_en,
  }));
}

/** Corte del turno con desglose por forma de pago, vendedor, producto, descuentos, cortesías y gastos. */
export async function resumenTurno(db: pg.PoolClient, turno: TurnoAbierto, contadoCentavos: number | null = null): Promise<ResumenCorte> {
  const { rows: ventas } = await db.query(
    `SELECT v.id, coalesce(v.vendedor_nombre, 'Sin nombre') AS vendedor, v.total_centavos, v.descuento_centavos,
       v.descuento_nombre, v.cortesia, v.costo_cortesia_centavos
     FROM ventas v WHERE v.turno_id = $1 AND v.estado = 'PAGADA'`,
    [turno.id],
  );
  const ids = ventas.map((v) => v.id);
  const { rows: partidas } = await db.query(
    `SELECT venta_id, coalesce(producto_id::text, descripcion) AS clave, descripcion, cantidad, total_centavos
     FROM venta_partidas WHERE venta_id = ANY($1::uuid[])`,
    [ids],
  );
  const { rows: cobros } = await db.query(
    `SELECT venta_id, metodo, monto_centavos, propina_centavos FROM cobros
     WHERE venta_id = ANY($1::uuid[]) AND estado = 'APROBADO'`,
    [ids],
  );
  const movimientos = await movimientosTurno(db, turno.id);

  const datos: VentaCorte[] = ventas.map((v) => ({
    vendedor: v.vendedor,
    totalCentavos: num(v.total_centavos),
    descuentoCentavos: num(v.descuento_centavos),
    descuentoNombre: v.descuento_nombre,
    cortesia: v.cortesia,
    costoCortesiaCentavos: num(v.costo_cortesia_centavos),
    partidas: partidas
      .filter((p) => p.venta_id === v.id)
      .map((p) => ({ clave: p.clave, descripcion: p.descripcion, cantidad: num(p.cantidad), totalCentavos: num(p.total_centavos) })),
    pagos: cobros
      .filter((c) => c.venta_id === v.id)
      .map((c) => ({ metodo: c.metodo as MetodoCorte, montoCentavos: num(c.monto_centavos), propinaCentavos: num(c.propina_centavos) })),
  }));

  return calcularCorte({
    fondoInicialCentavos: turno.fondoInicialCentavos,
    ventas: datos,
    movimientos: movimientos.map((m) => ({ tipo: m.tipo, montoCentavos: m.montoCentavos, concepto: m.concepto })),
    contadoCentavos,
  });
}
