"use server";

import { redirect } from "next/navigation";
import { pool } from "@/lib/db";
import { usuarioActual } from "@/lib/contexto";

const GIROS = ["GENERAL", "RESTAURANTE", "RETAIL", "SERVICIOS", "EN_LINEA"];

export async function crearEmpresa(_: { error?: string }, form: FormData): Promise<{ error?: string }> {
  const usuario = await usuarioActual();
  if (!usuario) redirect("/entrar");
  const nombre = String(form.get("nombre") ?? "").trim();
  const giro = String(form.get("giro") ?? "GENERAL");
  const sucursal = String(form.get("sucursal") ?? "").trim();
  if (!nombre) return { error: "Escribe el nombre de tu negocio." };
  if (!GIROS.includes(giro)) return { error: "Giro no válido." };
  await pool.query("SELECT crear_empresa_con_dueno($1, $2, $3, $4)", [usuario.id, nombre, giro, sucursal]);
  redirect("/productos");
}
