"use server";

import { revalidatePath } from "next/cache";
import { conEmpresa } from "@/lib/db";
import { contexto } from "@/lib/contexto";
import { puedeManejarCaja, resumenTurno, turnoAbierto } from "@/lib/caja";

const centavos = (v: FormDataEntryValue | null) => Math.round(Number(String(v ?? "0").replace(/[$,\s]/g, "")) * 100);

export async function abrirTurno(_: { error?: string }, form: FormData) {
  const ctx = await contexto();
  const fondo = centavos(form.get("fondo"));
  if (!Number.isFinite(fondo) || fondo < 0) return { error: "Escribe un fondo válido." };
  try {
    await conEmpresa(ctx.empresa.id, (db) =>
      db.query(
        `INSERT INTO turnos_caja (empresa_id, sucursal_id, abierto_por, fondo_inicial_centavos) VALUES ($1, $2, $3, $4)`,
        [ctx.empresa.id, ctx.sucursal.id, ctx.usuario.id, fondo],
      ),
    );
  } catch (e) {
    if ((e as { code?: string }).code === "23505") return { error: "Ya hay un turno abierto en esta caja." };
    throw e;
  }
  revalidatePath("/caja");
  revalidatePath("/pos");
  return {};
}

export async function cerrarTurno(_: { error?: string }, form: FormData) {
  const ctx = await contexto();
  if (!puedeManejarCaja(ctx.empresa.rol)) return { error: "Tu usuario no puede cerrar la caja." };
  const contado = centavos(form.get("contado"));
  if (!Number.isFinite(contado) || contado < 0) return { error: "Escribe el efectivo contado." };
  const error = await conEmpresa(ctx.empresa.id, async (db) => {
    const turno = await turnoAbierto(db, ctx.sucursal.id);
    if (!turno) return "No hay turno abierto.";
    const resumen = await resumenTurno(db, turno, contado);
    // Se guarda una copia fija del corte con su desglose.
    await db.query(
      `UPDATE turnos_caja SET estado = 'CERRADO', cerrado_por = $2, cerrado_en = now(),
         efectivo_esperado_centavos = $3, efectivo_contado_centavos = $4, resumen = $5 WHERE id = $1`,
      [turno.id, ctx.usuario.id, resumen.esperadoCentavos, contado, JSON.stringify(resumen)],
    );
    await db.query(
      `INSERT INTO bitacora (empresa_id, usuario_id, accion, detalle) VALUES ($1, $2, 'TURNO_CERRADO', $3)`,
      [ctx.empresa.id, ctx.usuario.id, JSON.stringify({ turno: turno.id, esperado: resumen.esperadoCentavos, contado, diferencia: resumen.diferenciaCentavos })],
    );
    return null;
  });
  if (error) return { error };
  revalidatePath("/caja");
  revalidatePath("/pos");
  return {};
}

const TIPOS_MOVIMIENTO = new Set(["GASTO", "RETIRO", "INGRESO", "PROPINA_PAGADA"]);

/** Gasto, retiro o ingreso de efectivo durante el turno. Solo se agrega; no se edita ni se borra. */
export async function registrarMovimiento(_: { error?: string; ok?: string }, form: FormData): Promise<{ error?: string; ok?: string }> {
  const ctx = await contexto();
  if (!puedeManejarCaja(ctx.empresa.rol)) return { error: "Tu usuario no puede registrar movimientos de caja." };
  const tipo = String(form.get("tipo") ?? "");
  const monto = centavos(form.get("monto"));
  const concepto = String(form.get("concepto") ?? "").trim();
  if (!TIPOS_MOVIMIENTO.has(tipo)) return { error: "Elige el tipo de movimiento." };
  if (!Number.isFinite(monto) || monto <= 0) return { error: "Escribe un monto mayor a cero." };
  if (!concepto) return { error: "Escribe en qué se usó el dinero." };
  const error = await conEmpresa(ctx.empresa.id, async (db) => {
    const turno = await turnoAbierto(db, ctx.sucursal.id);
    if (!turno) return "No hay turno abierto.";
    await db.query(
      `INSERT INTO movimientos_caja (empresa_id, sucursal_id, turno_id, tipo, monto_centavos, concepto, usuario_id, usuario_nombre)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
      [ctx.empresa.id, ctx.sucursal.id, turno.id, tipo, monto, concepto.slice(0, 200), ctx.usuario.id, ctx.usuario.nombre],
    );
    return null;
  });
  if (error) return { error };
  revalidatePath("/caja");
  return { ok: "Guardado" };
}
