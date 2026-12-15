import Link from "next/link";
import { conEmpresa, num } from "@/lib/db";
import { contexto } from "@/lib/contexto";
import { turnoAbierto } from "@/lib/caja";
import { PuntoDeVenta, type DescuentoPos, type ProductoPos } from "./punto-de-venta";

export default async function Pos() {
  const ctx = await contexto();
  const { turno, productos, descuentos } = await conEmpresa(ctx.empresa.id, async (db) => {
    const turno = await turnoAbierto(db, ctx.sucursal.id);
    const { rows } = await db.query(
      `SELECT p.id, p.nombre, p.precio_centavos, p.tasa_iva_bp, p.precio_incluye_iva, p.unidad, c.nombre AS categoria
       FROM productos p LEFT JOIN categorias c ON c.id = p.categoria_id
       WHERE p.activo AND p.tipo <> 'INSUMO'
       ORDER BY c.orden NULLS LAST, c.nombre NULLS LAST, p.nombre`,
    );
    const { rows: descuentos } = await db.query("SELECT id, nombre, tipo, valor FROM descuentos WHERE activo ORDER BY nombre");
    return { turno, productos: rows, descuentos };
  });

  if (!turno) {
    return (
      <div className="tarjeta mx-auto max-w-md space-y-3 text-center">
        <p className="text-lg font-semibold text-hog">La caja está cerrada</p>
        <p className="text-sm text-tinta/70">Abre un turno para empezar a vender.</p>
        <Link href="/caja" className="boton">Ir a caja</Link>
      </div>
    );
  }

  const lista: ProductoPos[] = productos.map((p) => ({
    id: p.id,
    nombre: p.nombre,
    categoria: p.categoria ?? "Sin categoría",
    precioCentavos: num(p.precio_centavos),
    tasaIvaBp: p.tasa_iva_bp,
    precioIncluyeIva: p.precio_incluye_iva,
    unidad: p.unidad,
  }));
  const listaDescuentos: DescuentoPos[] = descuentos.map((d) => ({ id: d.id, nombre: d.nombre, tipo: d.tipo, valor: num(d.valor) }));
  return <PuntoDeVenta productos={lista} descuentos={listaDescuentos} />;
}
