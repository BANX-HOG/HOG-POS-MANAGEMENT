"use server";

import { revalidatePath } from "next/cache";
import { conEmpresa } from "@/lib/db";
import { contexto } from "@/lib/contexto";
import { resumenTurno, turnoAbierto } from "@/lib/caja";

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
  const contado = centavos(form.get("contado"));
  if (!Number.isFinite(contado) || contado < 0) return { error: "Escribe el efectivo contado." };
  const error = await conEmpresa(ctx.empresa.id, async (db) => {
    const turno = await turnoAbierto(db, ctx.sucursal.id);
    if (!turno) return "No hay turno abierto.";
    const { corte } = await resumenTurno(db, turno, contado);
    await db.query(
      `UPDATE turnos_caja SET estado = 'CERRADO', cerrado_por = $2, cerrado_en = now(),
         efectivo_esperado_centavos = $3, efectivo_contado_centavos = $4 WHERE id = $1`,
      [turno.id, ctx.usuario.id, corte.esperadoCentavos, contado],
    );
    await db.query(
      `INSERT INTO bitacora (empresa_id, usuario_id, accion, detalle) VALUES ($1, $2, 'TURNO_CERRADO', $3)`,
      [ctx.empresa.id, ctx.usuario.id, JSON.stringify({ turno: turno.id, ...corte })],
    );
    return null;
  });
  if (error) return { error };
  revalidatePath("/caja");
  revalidatePath("/pos");
  return {};
}
