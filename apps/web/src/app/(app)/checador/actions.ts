"use server";

import { revalidatePath } from "next/cache";
import { contexto } from "@/lib/contexto";
import { registrarChecada, type ChecadaEntrada, type ChecadaResultado } from "@/lib/jornada";

export async function checar(c: ChecadaEntrada): Promise<ChecadaResultado> {
  const ctx = await contexto();
  const r = await registrarChecada(ctx, { ...c, origen: "WEB" });
  if (r.ok) revalidatePath("/checador");
  return r;
}
