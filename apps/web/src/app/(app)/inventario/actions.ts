"use server";

import { revalidatePath } from "next/cache";
import { conEmpresa } from "@/lib/db";
import { contexto, puedeAdministrar } from "@/lib/contexto";

export type Estado = { error?: string; ok?: boolean };

const SIGNO: Record<string, 1 | -1 | 0> = { ENTRADA: 1, MERMA: -1, AJUSTE: 0 };

export async function registrarMovimiento(_: Estado, form: FormData): Promise<Estado> {
  const ctx = await contexto();
  if (!puedeAdministrar(ctx.empresa.rol)) return { error: "No tienes permiso para mover inventario." };
  const tipo = String(form.get("tipo") ?? "");
  const productoId = String(form.get("producto_id") ?? "");
  const cantidad = Number(String(form.get("cantidad") ?? "").replace(",", "."));
  const motivo = String(form.get("motivo") ?? "").trim() || null;
  if (!(tipo in SIGNO)) return { error: "Tipo no válido." };
  if (!Number.isFinite(cantidad) || cantidad === 0) return { error: "Escribe una cantidad." };
  if (tipo === "MERMA" && !motivo) return { error: "Escribe el motivo de la merma." };

  // ENTRADA suma, MERMA resta, AJUSTE usa el signo que escriba el usuario.
  const firmada = SIGNO[tipo] === 0 ? cantidad : SIGNO[tipo] * Math.abs(cantidad);
  await conEmpresa(ctx.empresa.id, (db) =>
    db.query(
      `INSERT INTO movimientos_inventario (empresa_id, sucursal_id, producto_id, tipo, cantidad, motivo, usuario_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [ctx.empresa.id, ctx.sucursal.id, productoId, tipo, firmada, motivo, ctx.usuario.id],
    ),
  );
  revalidatePath("/inventario");
  return { ok: true };
}
