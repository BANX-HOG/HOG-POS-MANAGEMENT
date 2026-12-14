"use server";

import { revalidatePath } from "next/cache";
import { conEmpresa } from "@/lib/db";
import { contexto, puedeAdministrar } from "@/lib/contexto";

export type Estado = { error?: string; ok?: boolean };

const TIPOS = ["PRODUCTO", "SERVICIO", "RECETA", "INSUMO"];
const UNIDADES = ["PIEZA", "KG", "LITRO", "SERVICIO"];
const TASAS = [0, 800, 1600];

/** Convierte "58.50" o "58,50" a centavos enteros. */
function aCentavos(valor: FormDataEntryValue | null): number | null {
  const limpio = String(valor ?? "").replace(/[$\s,]/g, (c) => (c === "," ? "." : ""));
  if (limpio === "") return null;
  const n = Number(limpio);
  return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) : NaN;
}

export async function crearProducto(_: Estado, form: FormData): Promise<Estado> {
  const ctx = await contexto();
  if (!puedeAdministrar(ctx.empresa.rol)) return { error: "No tienes permiso para dar de alta productos." };

  const nombre = String(form.get("nombre") ?? "").trim();
  const tipo = String(form.get("tipo") ?? "PRODUCTO");
  const unidad = String(form.get("unidad") ?? "PIEZA");
  const tasa = Number(form.get("tasa_iva_bp") ?? 1600);
  const precio = aCentavos(form.get("precio"));
  const costo = aCentavos(form.get("costo"));
  const categoria = String(form.get("categoria") ?? "").trim();
  const codigo = String(form.get("codigo_barras") ?? "").trim() || null;

  if (!nombre) return { error: "Escribe el nombre." };
  if (!TIPOS.includes(tipo) || !UNIDADES.includes(unidad) || !TASAS.includes(tasa)) return { error: "Datos no válidos." };
  if (precio === null || Number.isNaN(precio)) return { error: "Escribe un precio válido." };
  if (Number.isNaN(costo)) return { error: "Escribe un costo válido." };

  try {
    await conEmpresa(ctx.empresa.id, async (db) => {
      let categoriaId: string | null = null;
      if (categoria) {
        const { rows } = await db.query<{ id: string }>(
          `INSERT INTO categorias (empresa_id, nombre) VALUES ($1, $2)
           ON CONFLICT (empresa_id, nombre) DO UPDATE SET nombre = EXCLUDED.nombre RETURNING id`,
          [ctx.empresa.id, categoria],
        );
        categoriaId = rows[0].id;
      }
      await db.query(
        `INSERT INTO productos (empresa_id, nombre, tipo, unidad, precio_centavos, costo_centavos, tasa_iva_bp,
           precio_incluye_iva, controla_inventario, codigo_barras, categoria_id)
         VALUES ($1, $2, $3, $4, $5, $6, $7, true, $8, $9, $10)`,
        [ctx.empresa.id, nombre, tipo, unidad, precio, costo, tasa, tipo !== "SERVICIO", codigo, categoriaId],
      );
    });
  } catch (e) {
    if ((e as { code?: string }).code === "23505") return { error: "Ya existe un producto con ese código." };
    throw e;
  }
  revalidatePath("/productos");
  return { ok: true };
}

export async function cambiarActivo(form: FormData) {
  const ctx = await contexto();
  if (!puedeAdministrar(ctx.empresa.rol)) return;
  await conEmpresa(ctx.empresa.id, (db) =>
    db.query("UPDATE productos SET activo = NOT activo WHERE id = $1", [String(form.get("id"))]),
  );
  revalidatePath("/productos");
}
