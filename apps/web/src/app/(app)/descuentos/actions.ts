"use server";

import { revalidatePath } from "next/cache";
import { conEmpresa } from "@/lib/db";
import { contexto, puedeAdministrar } from "@/lib/contexto";

export type Estado = { error?: string; ok?: boolean };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function numero(valor: FormDataEntryValue | null): number {
  const limpio = String(valor ?? "").replace(/[$%\s]/g, "").replace(",", ".");
  return limpio === "" ? NaN : Number(limpio);
}

export async function crearDescuento(_: Estado, form: FormData): Promise<Estado> {
  const ctx = await contexto();
  if (!puedeAdministrar(ctx.empresa.rol)) return { error: "No tienes permiso para crear descuentos." };
  const nombre = String(form.get("nombre") ?? "").trim();
  const tipo = String(form.get("tipo") ?? "");
  if (!nombre) return { error: "Escribe el nombre." };

  let valor = 0;
  if (tipo === "PORCENTAJE") {
    const pct = numero(form.get("valor"));
    if (!(pct > 0 && pct <= 100)) return { error: "El porcentaje va de 1 a 100." };
    valor = Math.round(pct * 100);
  } else if (tipo === "MONTO") {
    const pesos = numero(form.get("valor"));
    if (!(pesos > 0)) return { error: "Escribe un monto mayor a cero." };
    valor = Math.round(pesos * 100);
  } else if (tipo !== "CORTESIA") {
    return { error: "Elige el tipo." };
  }

  try {
    await conEmpresa(ctx.empresa.id, (db) =>
      db.query("INSERT INTO descuentos (empresa_id, nombre, tipo, valor) VALUES ($1, $2, $3, $4)", [ctx.empresa.id, nombre.slice(0, 80), tipo, valor]),
    );
  } catch (e) {
    if ((e as { code?: string }).code === "23505") return { error: "Ya hay un descuento con ese nombre." };
    throw e;
  }
  revalidatePath("/descuentos");
  revalidatePath("/pos");
  return { ok: true };
}

export async function cambiarActivoDescuento(form: FormData) {
  const ctx = await contexto();
  const id = String(form.get("id"));
  if (!puedeAdministrar(ctx.empresa.rol) || !UUID.test(id)) return;
  await conEmpresa(ctx.empresa.id, (db) => db.query("UPDATE descuentos SET activo = NOT activo WHERE id = $1", [id]));
  revalidatePath("/descuentos");
  revalidatePath("/pos");
}
