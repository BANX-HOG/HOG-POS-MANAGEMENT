import { formatoMXN, NOMBRE_MOVIMIENTO, type FilaDesglose } from "@hog/core";
import { conEmpresa, num } from "@/lib/db";
import { contexto } from "@/lib/contexto";
import { movimientosTurno, puedeManejarCaja, resumenTurno, turnoAbierto } from "@/lib/caja";
import { AbrirTurno, CerrarTurno, RegistrarMovimiento } from "./formularios";

export default async function Caja() {
  const ctx = await contexto();
  const zona = ctx.sucursal.zonaHoraria;
  const datos = await conEmpresa(ctx.empresa.id, async (db) => {
    const turno = await turnoAbierto(db, ctx.sucursal.id);
    const resumen = turno ? await resumenTurno(db, turno) : null;
    const movimientos = turno ? await movimientosTurno(db, turno.id) : [];
    const { rows: cerrados } = await db.query(
      `SELECT id, cerrado_en, efectivo_esperado_centavos, efectivo_contado_centavos FROM turnos_caja
       WHERE sucursal_id = $1 AND estado = 'CERRADO' ORDER BY cerrado_en DESC LIMIT 10`,
      [ctx.sucursal.id],
    );
    return { turno, resumen, movimientos, cerrados };
  });
  const maneja = puedeManejarCaja(ctx.empresa.rol);
  const hora = (d: Date) => d.toLocaleTimeString("es-MX", { timeStyle: "short", timeZone: zona });

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <h1 className="text-2xl font-semibold text-hog">Caja · {ctx.sucursal.nombre}</h1>
      {!datos.turno || !datos.resumen ? (
        <AbrirTurno />
      ) : (
        <>
          <div className="grid gap-6 md:grid-cols-2">
            <section className="tarjeta space-y-2">
              <div className="flex items-center justify-between">
                <p className="etiqueta">Turno abierto desde {hora(datos.turno.abiertoEn)}</p>
                <a className="text-sm text-hog underline" href={`/caja/csv?turno=${datos.turno.id}`}>Descargar CSV</a>
              </div>
              <Fila nombre="Ventas" valor={String(datos.resumen.ventas)} />
              <Fila nombre="Total vendido" valor={formatoMXN(datos.resumen.totalVendidoCentavos)} />
              <Fila nombre="Ticket promedio" valor={formatoMXN(datos.resumen.ticketPromedioCentavos)} />
              <Fila nombre="Efectivo" valor={formatoMXN(datos.resumen.porMetodo.EFECTIVO)} />
              <Fila nombre="Tarjeta" valor={formatoMXN(datos.resumen.porMetodo.TARJETA)} />
              {datos.resumen.descuentosCentavos > 0 && <Fila nombre="Descuentos" valor={formatoMXN(datos.resumen.descuentosCentavos)} />}
              <Fila nombre="Propinas en efectivo" valor={formatoMXN(datos.resumen.propinasEfectivoCentavos)} />
              <Fila nombre="Propinas con tarjeta" valor={formatoMXN(datos.resumen.propinasTarjetaCentavos)} />
              {datos.resumen.cortesias > 0 && (
                <Fila nombre={`Cortesías (${datos.resumen.cortesias})`} valor={formatoMXN(datos.resumen.cortesiasCostoCentavos)} />
              )}
              <Fila nombre="Fondo inicial" valor={formatoMXN(datos.resumen.fondoInicialCentavos)} />
              {datos.resumen.gastosCentavos > 0 && <Fila nombre="Gastos de caja" valor={`−${formatoMXN(datos.resumen.gastosCentavos)}`} />}
              {datos.resumen.retirosCentavos > 0 && <Fila nombre="Retiros" valor={`−${formatoMXN(datos.resumen.retirosCentavos)}`} />}
              {datos.resumen.propinasPagadasCentavos > 0 && <Fila nombre="Propinas pagadas" valor={`−${formatoMXN(datos.resumen.propinasPagadasCentavos)}`} />}
              {datos.resumen.ingresosCentavos > 0 && <Fila nombre="Ingresos" valor={formatoMXN(datos.resumen.ingresosCentavos)} />}
              <Fila nombre="Efectivo esperado" valor={formatoMXN(datos.resumen.esperadoCentavos)} fuerte />
            </section>
            <div className="space-y-6">
              {maneja ? (
                <>
                  <RegistrarMovimiento />
                  <CerrarTurno />
                </>
              ) : (
                <p className="tarjeta text-sm text-tinta/70">Solo el encargado puede registrar gastos y cerrar la caja.</p>
              )}
            </div>
          </div>

          {datos.movimientos.length > 0 && (
            <section className="tarjeta p-0">
              <h2 className="etiqueta p-3">Movimientos de caja</h2>
              <ul>
                {datos.movimientos.map((m) => (
                  <li key={m.id} className="flex justify-between gap-3 border-t border-tinta/5 px-3 py-2 text-sm">
                    <span>
                      {hora(m.creadoEn)} · {NOMBRE_MOVIMIENTO[m.tipo]}: {m.concepto}
                      {m.usuario && <span className="text-tinta/50"> · {m.usuario}</span>}
                    </span>
                    <span className="tabular-nums">{m.tipo === "INGRESO" ? "" : "−"}{formatoMXN(m.montoCentavos)}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <div className="grid gap-6 md:grid-cols-2">
            <Desglose titulo="Por vendedor" filas={datos.resumen.desglose.porVendedor} cantidad="venta" extra="en efectivo" />
            <Desglose titulo="Por producto" filas={datos.resumen.desglose.porProducto} />
            {datos.resumen.desglose.porDescuento.length > 0 && <Desglose titulo="Descuentos" filas={datos.resumen.desglose.porDescuento} cantidad="venta" />}
            {datos.resumen.desglose.cortesias.length > 0 && <Desglose titulo="Cortesías (precio de lista)" filas={datos.resumen.desglose.cortesias} cantidad="venta" />}
          </div>
        </>
      )}
      <section className="tarjeta p-0">
        <h2 className="etiqueta p-3">Cortes anteriores</h2>
        <ul>
          {datos.cerrados.map((t) => {
            const dif = num(t.efectivo_contado_centavos) - num(t.efectivo_esperado_centavos);
            return (
              <li key={t.id} className="flex justify-between gap-3 border-t border-tinta/5 px-3 py-2 text-sm">
                <span>{new Date(t.cerrado_en).toLocaleString("es-MX", { dateStyle: "medium", timeStyle: "short", timeZone: zona })}</span>
                <span className="flex gap-3">
                  <span className={dif === 0 ? "" : dif < 0 ? "text-red-700" : "text-hog"}>
                    {dif === 0 ? "Cuadró" : `${dif < 0 ? "Faltante" : "Sobrante"} ${formatoMXN(Math.abs(dif))}`}
                  </span>
                  <a className="text-hog underline" href={`/caja/csv?turno=${t.id}`}>CSV</a>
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

function Desglose({ titulo, filas, cantidad, extra }: { titulo: string; filas: FilaDesglose[]; cantidad?: string; extra?: string }) {
  if (filas.length === 0) return null;
  return (
    <section className="tarjeta p-0">
      <h2 className="etiqueta p-3">{titulo}</h2>
      <ul>
        {filas.map((f) => (
          <li key={f.clave} className="flex justify-between gap-3 border-t border-tinta/5 px-3 py-2 text-sm">
            <span>
              {f.nombre} <span className="text-tinta/50">· {f.cantidad} {cantidad ? (f.cantidad === 1 ? cantidad : `${cantidad}s`) : ""}</span>
            </span>
            <span className="text-right tabular-nums">
              {formatoMXN(f.montoCentavos)}
              {extra && f.extraCentavos != null && <span className="block text-xs text-tinta/50">{formatoMXN(f.extraCentavos)} {extra}</span>}
            </span>
          </li>
        ))}
      </ul>
    </section>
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
