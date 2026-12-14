import { formatoMXN } from "@hog/core";
import { conEmpresa, num } from "@/lib/db";
import { contexto } from "@/lib/contexto";
import { resumenTurno, turnoAbierto } from "@/lib/caja";
import { AbrirTurno, CerrarTurno } from "./formularios";

const METODO: Record<string, string> = { EFECTIVO: "Efectivo", TARJETA: "Tarjeta", TRANSFERENCIA: "Transferencia", QR: "QR" };

export default async function Caja() {
  const ctx = await contexto();
  const datos = await conEmpresa(ctx.empresa.id, async (db) => {
    const turno = await turnoAbierto(db, ctx.sucursal.id);
    const resumen = turno ? await resumenTurno(db, turno) : null;
    const { rows: cerrados } = await db.query(
      `SELECT cerrado_en, efectivo_esperado_centavos, efectivo_contado_centavos FROM turnos_caja
       WHERE sucursal_id = $1 AND estado = 'CERRADO' ORDER BY cerrado_en DESC LIMIT 10`,
      [ctx.sucursal.id],
    );
    return { turno, resumen, cerrados };
  });

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <h1 className="text-2xl font-semibold text-hog">Caja · {ctx.sucursal.nombre}</h1>
      {!datos.turno || !datos.resumen ? (
        <AbrirTurno />
      ) : (
        <div className="grid gap-6 md:grid-cols-2">
          <section className="tarjeta space-y-2">
            <p className="etiqueta">Turno abierto desde {datos.turno.abiertoEn.toLocaleTimeString("es-MX", { timeStyle: "short", timeZone: ctx.sucursal.zonaHoraria })}</p>
            <Fila nombre="Ventas" valor={String(datos.resumen.ventas)} />
            <Fila nombre="Total vendido" valor={formatoMXN(datos.resumen.totalCentavos)} />
            <Fila nombre="Propinas" valor={formatoMXN(datos.resumen.propinasCentavos)} />
            {datos.resumen.porMetodo.map((m) => (
              <Fila key={m.metodo} nombre={METODO[m.metodo] ?? m.metodo} valor={formatoMXN(m.montoCentavos)} />
            ))}
            <Fila nombre="Fondo inicial" valor={formatoMXN(datos.turno.fondoInicialCentavos)} />
            <Fila nombre="Efectivo esperado" valor={formatoMXN(datos.resumen.corte.esperadoCentavos)} fuerte />
          </section>
          <CerrarTurno />
        </div>
      )}
      <section className="tarjeta p-0">
        <h2 className="etiqueta p-3">Cortes anteriores</h2>
        <ul>
          {datos.cerrados.map((t, i) => {
            const dif = num(t.efectivo_contado_centavos) - num(t.efectivo_esperado_centavos);
            return (
              <li key={i} className="flex justify-between border-t border-tinta/5 px-3 py-2 text-sm">
                <span>{new Date(t.cerrado_en).toLocaleString("es-MX", { dateStyle: "medium", timeStyle: "short", timeZone: ctx.sucursal.zonaHoraria })}</span>
                <span className={dif === 0 ? "" : dif < 0 ? "text-red-700" : "text-hog"}>
                  {dif === 0 ? "Cuadró" : `${dif < 0 ? "Faltante" : "Sobrante"} ${formatoMXN(Math.abs(dif))}`}
                </span>
              </li>
            );
          })}
          {datos.cerrados.length === 0 && <li className="p-3 text-sm text-tinta/60">Aún no hay cortes.</li>}
        </ul>
      </section>
    </div>
  );
}

function Fila({ nombre, valor, fuerte }: { nombre: string; valor: string; fuerte?: boolean }) {
  return (
    <div className={`flex justify-between text-sm ${fuerte ? "border-t border-tinta/10 pt-2 font-semibold text-hog" : ""}`}>
      <span>{nombre}</span>
      <span className="tabular-nums">{valor}</span>
    </div>
  );
}
