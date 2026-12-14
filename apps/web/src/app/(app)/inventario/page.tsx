import { conEmpresa, num } from "@/lib/db";
import { contexto } from "@/lib/contexto";
import { FormularioMovimiento } from "./formulario";

const UNIDAD: Record<string, string> = { PIEZA: "pzas", KG: "kg", LITRO: "L", SERVICIO: "" };

export default async function Inventario() {
  const ctx = await contexto();
  const { productos, movimientos } = await conEmpresa(ctx.empresa.id, async (db) => {
    const productos = await db.query(
      `SELECT p.id, p.nombre, p.unidad, coalesce(e.cantidad, 0) AS cantidad, coalesce(e.minimo, 0) AS minimo
       FROM productos p
       LEFT JOIN existencias e ON e.producto_id = p.id AND e.sucursal_id = $1
       WHERE p.controla_inventario AND p.tipo IN ('PRODUCTO', 'INSUMO') AND p.activo
       ORDER BY p.nombre`,
      [ctx.sucursal.id],
    );
    const movimientos = await db.query(
      `SELECT m.creado_en, m.tipo, m.cantidad, m.motivo, p.nombre
       FROM movimientos_inventario m JOIN productos p ON p.id = m.producto_id
       WHERE m.sucursal_id = $1 ORDER BY m.creado_en DESC LIMIT 30`,
      [ctx.sucursal.id],
    );
    return { productos: productos.rows, movimientos: movimientos.rows };
  });

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <h1 className="text-2xl font-semibold text-hog">Inventario · {ctx.sucursal.nombre}</h1>
      <FormularioMovimiento productos={productos.map((p) => ({ id: p.id, nombre: p.nombre }))} />
      <div className="grid gap-6 md:grid-cols-2">
        <section className="tarjeta p-0">
          <h2 className="etiqueta p-3">Existencias</h2>
          <ul>
            {productos.map((p) => {
              const bajo = num(p.cantidad) <= num(p.minimo);
              return (
                <li key={p.id} className="flex justify-between border-t border-tinta/5 px-3 py-2 text-sm">
                  <span>{p.nombre}</span>
                  <span className={`tabular-nums ${bajo ? "font-semibold text-red-700" : ""}`}>
                    {num(p.cantidad)} {UNIDAD[p.unidad]}
                  </span>
                </li>
              );
            })}
            {productos.length === 0 && <li className="p-3 text-sm text-tinta/60">Sin productos con inventario.</li>}
          </ul>
        </section>
        <section className="tarjeta p-0">
          <h2 className="etiqueta p-3">Últimos movimientos</h2>
          <ul>
            {movimientos.map((m, i) => (
              <li key={i} className="flex justify-between gap-3 border-t border-tinta/5 px-3 py-2 text-sm">
                <span>
                  {m.nombre} <span className="text-tinta/50">· {m.tipo.toLowerCase()}{m.motivo ? ` · ${m.motivo}` : ""}</span>
                </span>
                <span className="tabular-nums">{num(m.cantidad) > 0 ? "+" : ""}{num(m.cantidad)}</span>
              </li>
            ))}
            {movimientos.length === 0 && <li className="p-3 text-sm text-tinta/60">Sin movimientos todavía.</li>}
          </ul>
        </section>
      </div>
    </div>
  );
}
