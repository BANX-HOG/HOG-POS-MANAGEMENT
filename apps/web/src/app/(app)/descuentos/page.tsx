import { etiquetaDescuento, type TipoDescuento } from "@hog/core";
import { conEmpresa, num } from "@/lib/db";
import { contexto, puedeAdministrar } from "@/lib/contexto";
import { cambiarActivoDescuento } from "./actions";
import { FormularioDescuento } from "./formulario";

export default async function Descuentos() {
  const ctx = await contexto();
  const descuentos = await conEmpresa(ctx.empresa.id, async (db) => {
    const { rows } = await db.query("SELECT id, nombre, tipo, valor, activo FROM descuentos ORDER BY activo DESC, nombre");
    return rows.map((d) => ({ id: d.id as string, nombre: d.nombre as string, tipo: d.tipo as TipoDescuento, valor: num(d.valor), activo: d.activo as boolean }));
  });
  const admin = puedeAdministrar(ctx.empresa.rol);

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-hog">Descuentos y cortesías</h1>
        <p className="text-sm text-tinta/70">
          Aparecen al cobrar. Las cortesías no son venta: se registran a precio de lista para saber cuánto se regaló.
        </p>
      </div>
      {admin && <FormularioDescuento />}
      <ul className="tarjeta divide-y divide-tinta/5 p-0">
        {descuentos.length === 0 && <li className="p-6 text-center text-sm text-tinta/60">Aún no hay descuentos.</li>}
        {descuentos.map((d) => (
          <li key={d.id} className={`flex items-center justify-between gap-3 px-3 py-2 text-sm ${d.activo ? "" : "text-tinta/40"}`}>
            <span>
              {d.nombre} <span className="text-tinta/50">· {etiquetaDescuento(d)}</span>
            </span>
            {admin && (
              <form action={cambiarActivoDescuento}>
                <input type="hidden" name="id" value={d.id} />
                <button className="text-xs text-hog underline">{d.activo ? "Desactivar" : "Activar"}</button>
              </form>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
