import "server-only";
import type pg from "pg";
import { corteDeCaja } from "@hog/core";
import { num } from "./db";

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

/** Totales del turno: ventas, cobros por método y efectivo esperado en caja. */
export async function resumenTurno(db: pg.PoolClient, turno: TurnoAbierto, contadoCentavos = 0) {
  const { rows: ventas } = await db.query(
    `SELECT count(*) AS n, coalesce(sum(total_centavos), 0) AS total, coalesce(sum(propina_centavos), 0) AS propinas
     FROM ventas WHERE turno_id = $1 AND estado = 'PAGADA'`,
    [turno.id],
  );
  const { rows: porMetodo } = await db.query(
    `SELECT c.metodo, coalesce(sum(c.monto_centavos), 0) AS monto
     FROM cobros c JOIN ventas v ON v.id = c.venta_id
     WHERE v.turno_id = $1 AND c.estado = 'APROBADO' GROUP BY c.metodo`,
    [turno.id],
  );
  const efectivo = num(porMetodo.find((r) => r.metodo === "EFECTIVO")?.monto);
  const corte = corteDeCaja(turno.fondoInicialCentavos, [{ tipo: "VENTA_EFECTIVO", montoCentavos: efectivo }], contadoCentavos);
  return {
    ventas: num(ventas[0].n),
    totalCentavos: num(ventas[0].total),
    propinasCentavos: num(ventas[0].propinas),
    porMetodo: porMetodo.map((r) => ({ metodo: r.metodo as string, montoCentavos: num(r.monto) })),
    corte,
  };
}
