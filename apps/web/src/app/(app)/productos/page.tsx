import { formatoMXN } from "@hog/core";
import { conEmpresa, num } from "@/lib/db";
import { contexto } from "@/lib/contexto";
import { cambiarActivo } from "./actions";
import { FormularioProducto } from "./formulario";

const TIPO: Record<string, string> = { PRODUCTO: "Producto", SERVICIO: "Servicio", RECETA: "Receta", INSUMO: "Insumo" };

export default async function Productos() {
  const ctx = await contexto();
  const productos = await conEmpresa(ctx.empresa.id, async (db) => {
    const { rows } = await db.query(
      `SELECT p.id, p.nombre, p.tipo, p.precio_centavos, p.tasa_iva_bp, p.activo, p.codigo_barras, c.nombre AS categoria
       FROM productos p LEFT JOIN categorias c ON c.id = p.categoria_id
       ORDER BY p.activo DESC, c.nombre NULLS LAST, p.nombre`,
    );
    return rows;
  });

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <h1 className="text-2xl font-semibold text-hog">Productos</h1>
      <FormularioProducto />
      <div className="tarjeta overflow-x-auto p-0">
        <table className="w-full text-sm">
          <thead className="bg-crema/60 text-left">
            <tr>
              <th className="etiqueta p-3">Nombre</th>
              <th className="etiqueta p-3">Categoría</th>
              <th className="etiqueta p-3">Tipo</th>
              <th className="etiqueta p-3 text-right">Precio</th>
              <th className="etiqueta p-3 text-right">IVA</th>
              <th className="p-3" />
            </tr>
          </thead>
          <tbody>
            {productos.length === 0 && (
              <tr>
                <td colSpan={6} className="p-6 text-center text-tinta/60">Aún no hay productos. Agrega el primero arriba.</td>
              </tr>
            )}
            {productos.map((p) => (
              <tr key={p.id} className={`border-t border-tinta/5 ${p.activo ? "" : "opacity-50"}`}>
                <td className="p-3 font-medium">{p.nombre}</td>
                <td className="p-3">{p.categoria ?? "—"}</td>
                <td className="p-3">{TIPO[p.tipo]}</td>
                <td className="p-3 text-right tabular-nums">{formatoMXN(num(p.precio_centavos))}</td>
                <td className="p-3 text-right">{p.tasa_iva_bp / 100}%</td>
                <td className="p-3 text-right">
                  <form action={cambiarActivo}>
                    <input type="hidden" name="id" value={p.id} />
                    <button className="text-xs text-hog underline">{p.activo ? "Desactivar" : "Activar"}</button>
                  </form>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
