import { NextResponse } from "next/server";
import { conSesion } from "@/lib/api";
import { conEmpresa, num } from "@/lib/db";
import { turnoAbierto } from "@/lib/caja";

export const GET = conSesion(async (ctx) => {
  const datos = await conEmpresa(ctx.empresa.id, async (db) => {
    const turno = await turnoAbierto(db, ctx.sucursal.id);
    const { rows } = await db.query(
      `SELECT p.id, p.nombre, p.precio_centavos, p.tasa_iva_bp, p.precio_incluye_iva, p.unidad, c.nombre AS categoria
       FROM productos p LEFT JOIN categorias c ON c.id = p.categoria_id
       WHERE p.activo AND p.tipo <> 'INSUMO'
       ORDER BY c.orden NULLS LAST, c.nombre NULLS LAST, p.nombre`,
    );
    const { rows: descuentos } = await db.query("SELECT id, nombre, tipo, valor FROM descuentos WHERE activo ORDER BY nombre");
    return {
      cajaAbierta: Boolean(turno),
      descuentos: descuentos.map((d) => ({ id: d.id, nombre: d.nombre, tipo: d.tipo, valor: num(d.valor) })),
      productos: rows.map((p) => ({
        id: p.id,
        nombre: p.nombre,
        categoria: p.categoria ?? "Sin categoría",
        precioCentavos: num(p.precio_centavos),
        tasaIvaBp: p.tasa_iva_bp,
        precioIncluyeIva: p.precio_incluye_iva,
        unidad: p.unidad,
      })),
    };
  });
  return NextResponse.json(datos);
});
