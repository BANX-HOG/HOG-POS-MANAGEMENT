"use client";

import { useMemo, useState, useTransition } from "react";
import {
  armarCobro,
  billetesSugeridos,
  etiquetaDescuento,
  formatoMXN,
  prepararCuenta,
  type FormaPropina,
  type ModoCobro,
  type TasaIvaBp,
  type TipoDescuento,
} from "@hog/core";
import { registrarVenta } from "./actions";

export interface ProductoPos {
  id: string;
  nombre: string;
  categoria: string;
  precioCentavos: number;
  tasaIvaBp: TasaIvaBp;
  precioIncluyeIva: boolean;
  unidad: string;
}

export interface DescuentoPos {
  id: string;
  nombre: string;
  tipo: TipoDescuento;
  valor: number;
}

type Linea = { producto: ProductoPos; cantidad: number };

const PROPINAS = [0, 10, 15, 20];

const aCentavos = (texto: string) => Math.round(Number(texto.replace(/[$,\s]/g, "")) * 100) || 0;

export function PuntoDeVenta({ productos, descuentos }: { productos: ProductoPos[]; descuentos: DescuentoPos[] }) {
  const [lineas, setLineas] = useState<Linea[]>([]);
  const [buscar, setBuscar] = useState("");
  const [propina, setPropina] = useState(0);
  const [propinaForma, setPropinaForma] = useState<FormaPropina>("EFECTIVO");
  const [modo, setModo] = useState<ModoCobro>("EFECTIVO");
  const [descuentoId, setDescuentoId] = useState<string | null>(null);
  const [recibido, setRecibido] = useState("");
  const [enEfectivo, setEnEfectivo] = useState("");
  const [referencia, setReferencia] = useState("");
  const [mensaje, setMensaje] = useState<{ tipo: "ok" | "error"; texto: string } | null>(null);
  const [guardando, iniciar] = useTransition();

  const categorias = useMemo(() => {
    const filtro = buscar.trim().toLowerCase();
    const grupos = new Map<string, ProductoPos[]>();
    for (const p of productos) {
      if (filtro && !p.nombre.toLowerCase().includes(filtro)) continue;
      grupos.set(p.categoria, [...(grupos.get(p.categoria) ?? []), p]);
    }
    return [...grupos];
  }, [productos, buscar]);

  const descuento = descuentos.find((d) => d.id === descuentoId) ?? null;
  const cuenta = useMemo(() => {
    if (lineas.length === 0) return null;
    return prepararCuenta(
      lineas.map((l) => ({
        productoId: l.producto.id,
        descripcion: l.producto.nombre,
        cantidad: l.cantidad,
        precioUnitarioCentavos: l.producto.precioCentavos,
        precioIncluyeIva: l.producto.precioIncluyeIva,
        tasaIvaBp: l.producto.tasaIvaBp,
      })),
      descuento,
      propina,
    );
  }, [lineas, descuento, propina]);
  const totales = cuenta?.totales ?? null;

  // En efectivo la propina se deja en efectivo; con tarjeta se puede dejar en cualquiera de las dos.
  const formaPropina: FormaPropina = modo === "EFECTIVO" ? "EFECTIVO" : propinaForma;
  const cobro = cuenta
    ? armarCobro(cuenta.totales.totalCentavos, {
        modo,
        recibidoCentavos: aCentavos(recibido),
        propinaCentavos: cuenta.propinaCentavos,
        propinaForma: formaPropina,
        enEfectivoCentavos: aCentavos(enEfectivo),
        referencia,
      })
    : null;
  const efectivoPorRecibir = cuenta
    ? (modo === "DIVIDIDO" ? aCentavos(enEfectivo) : modo === "EFECTIVO" ? cuenta.totales.totalCentavos : 0) +
      (formaPropina === "EFECTIVO" ? cuenta.propinaCentavos : 0)
    : 0;

  function agregar(p: ProductoPos) {
    setMensaje(null);
    setLineas((ls) => {
      const i = ls.findIndex((l) => l.producto.id === p.id);
      if (i === -1) return [...ls, { producto: p, cantidad: 1 }];
      return ls.map((l, j) => (j === i ? { ...l, cantidad: l.cantidad + 1 } : l));
    });
  }

  function cambiarCantidad(id: string, delta: number) {
    setLineas((ls) =>
      ls.flatMap((l) => (l.producto.id !== id ? [l] : l.cantidad + delta <= 0 ? [] : [{ ...l, cantidad: l.cantidad + delta }])),
    );
  }

  function limpiar() {
    setLineas([]);
    setPropina(0);
    setRecibido("");
    setEnEfectivo("");
    setReferencia("");
    setDescuentoId(null);
    setModo("EFECTIVO");
  }

  function cobrar() {
    if (!cuenta || !cobro?.ok) return;
    iniciar(async () => {
      const r = await registrarVenta({
        id: crypto.randomUUID(),
        partidas: lineas.map((l) => ({ productoId: l.producto.id, cantidad: l.cantidad })),
        descuentoId,
        cobro: {
          modo,
          recibidoCentavos: aCentavos(recibido),
          propinaCentavos: cuenta.propinaCentavos,
          propinaForma: formaPropina,
          enEfectivoCentavos: aCentavos(enEfectivo),
          referencia,
        },
      });
      if (r.ok) {
        setMensaje({ tipo: "ok", texto: `Venta #${r.folio} registrada.${r.cambioCentavos > 0 ? ` Cambio: ${formatoMXN(r.cambioCentavos)}` : ""}` });
        limpiar();
      } else {
        setMensaje({ tipo: "error", texto: r.error });
      }
    });
  }

  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_380px]">
      <section className="space-y-4">
        <input className="campo" placeholder="Buscar producto…" value={buscar} onChange={(e) => setBuscar(e.target.value)} />
        {productos.length === 0 && <p className="tarjeta text-sm text-tinta/70">No hay productos. Agrégalos en la sección Productos.</p>}
        {categorias.map(([categoria, lista]) => (
          <div key={categoria} className="space-y-2">
            <p className="etiqueta">{categoria}</p>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-4">
              {lista.map((p) => (
                <button key={p.id} onClick={() => agregar(p)} className="tarjeta text-left transition hover:border-hog active:scale-[0.98]">
                  <p className="font-medium leading-tight">{p.nombre}</p>
                  <p className="mt-1 text-sm text-cobre tabular-nums">{formatoMXN(p.precioCentavos)}</p>
                </button>
              ))}
            </div>
          </div>
        ))}
      </section>

      <aside className="tarjeta flex h-fit flex-col gap-3 lg:sticky lg:top-4">
        <h2 className="font-semibold text-hog">Cuenta</h2>
        {lineas.length === 0 ? (
          <p className="text-sm text-tinta/60">Toca un producto para agregarlo.</p>
        ) : (
          <ul className="divide-y divide-tinta/5">
            {lineas.map((l) => (
              <li key={l.producto.id} className="flex items-center gap-2 py-2 text-sm">
                <span className="flex-1">{l.producto.nombre}</span>
                <button className="boton-secundario px-2 py-0.5" onClick={() => cambiarCantidad(l.producto.id, -1)} aria-label="Quitar uno">−</button>
                <span className="w-6 text-center tabular-nums">{l.cantidad}</span>
                <button className="boton-secundario px-2 py-0.5" onClick={() => cambiarCantidad(l.producto.id, 1)} aria-label="Agregar uno">+</button>
                <span className="w-20 text-right tabular-nums">{formatoMXN(Math.round(l.producto.precioCentavos * l.cantidad))}</span>
              </li>
            ))}
          </ul>
        )}

        {totales && cuenta && (
          <>
            {descuentos.length > 0 && (
              <div className="space-y-1">
                <p className="etiqueta">Descuento</p>
                <div className="flex flex-wrap gap-2">
                  {descuentos.map((d) => (
                    <button
                      key={d.id}
                      onClick={() => setDescuentoId(descuentoId === d.id ? null : d.id)}
                      className={descuentoId === d.id ? "boton px-3 py-1 text-sm" : "boton-secundario px-3 py-1 text-sm"}
                    >
                      {d.nombre} · {etiquetaDescuento(d)}
                    </button>
                  ))}
                </div>
              </div>
            )}
            <div className="space-y-1 border-t border-tinta/10 pt-3 text-sm">
              {totales.descuentoCentavos > 0 && <Fila nombre="Descuento" valor={`−${formatoMXN(totales.descuentoCentavos)}`} />}
              <Fila nombre="Subtotal" valor={formatoMXN(totales.subtotalCentavos)} />
              <Fila nombre="IVA" valor={formatoMXN(totales.ivaCentavos)} />
              <Fila nombre="Total" valor={formatoMXN(totales.totalCentavos)} fuerte />
            </div>

            {cuenta.cortesia ? (
              <p className="rounded-lg bg-crema p-3 text-sm">
                Cortesía: no se cobra. Se registra {formatoMXN(cuenta.costoCortesiaCentavos)} a precio de lista.
              </p>
            ) : (
              <>
                <div className="space-y-1">
                  <p className="etiqueta">Forma de pago</p>
                  <div className="flex gap-2">
                    {(["EFECTIVO", "TARJETA", "DIVIDIDO"] as const).map((m) => (
                      <button key={m} onClick={() => setModo(m)} className={modo === m ? "boton flex-1 px-2" : "boton-secundario flex-1 px-2"}>
                        {m === "EFECTIVO" ? "Efectivo" : m === "TARJETA" ? "Tarjeta" : "Dividir"}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="space-y-1">
                  <p className="etiqueta">Propina{cuenta.propinaCentavos > 0 ? ` · ${formatoMXN(cuenta.propinaCentavos)}` : ""}</p>
                  <div className="flex gap-2">
                    {PROPINAS.map((p) => (
                      <button key={p} onClick={() => setPropina(p)} className={propina === p ? "boton flex-1 px-2" : "boton-secundario flex-1 px-2"}>
                        {p}%
                      </button>
                    ))}
                  </div>
                  {modo !== "EFECTIVO" && cuenta.propinaCentavos > 0 && (
                    <div className="flex gap-2 pt-1 text-sm">
                      <span className="self-center text-tinta/60">La propina la deja en</span>
                      {(["TARJETA", "EFECTIVO"] as const).map((f) => (
                        <button key={f} onClick={() => setPropinaForma(f)} className={propinaForma === f ? "boton px-3 py-1" : "boton-secundario px-3 py-1"}>
                          {f === "TARJETA" ? "Tarjeta" : "Efectivo"}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
                {modo === "DIVIDIDO" && (
                  <label className="space-y-1">
                    <span className="etiqueta">¿Cuánto paga en efectivo?</span>
                    <input className="campo" inputMode="decimal" value={enEfectivo} onChange={(e) => setEnEfectivo(e.target.value)} />
                  </label>
                )}
                {modo !== "EFECTIVO" && (
                  <>
                    <p className="text-sm">
                      Cobra en la terminal:{" "}
                      <strong className="tabular-nums">
                        {formatoMXN(
                          cuenta.totales.totalCentavos - (modo === "DIVIDIDO" ? aCentavos(enEfectivo) : 0) + (formaPropina === "TARJETA" ? cuenta.propinaCentavos : 0),
                        )}
                      </strong>
                    </p>
                    <label className="space-y-1">
                      <span className="etiqueta">Referencia del voucher (opcional)</span>
                      <input className="campo" value={referencia} onChange={(e) => setReferencia(e.target.value)} />
                    </label>
                  </>
                )}
                {efectivoPorRecibir > 0 && (
                  <label className="space-y-1">
                    <span className="etiqueta">Efectivo recibido · {formatoMXN(efectivoPorRecibir)}</span>
                    <input className="campo" inputMode="decimal" placeholder={(efectivoPorRecibir / 100).toFixed(2)} value={recibido} onChange={(e) => setRecibido(e.target.value)} />
                    <div className="grid grid-cols-4 gap-2">
                      {billetesSugeridos(efectivoPorRecibir).map((b) => (
                        <button key={b} onClick={() => setRecibido((b / 100).toFixed(2))} className="boton-secundario px-1 py-1 text-sm">
                          {formatoMXN(b)}
                        </button>
                      ))}
                    </div>
                  </label>
                )}
              </>
            )}
            {cobro && !cobro.ok && (recibido || enEfectivo || modo !== "EFECTIVO") && <p className="text-sm text-red-700">{cobro.error}</p>}
            {cobro?.ok && cobro.cambioCentavos > 0 && <p className="text-lg font-semibold text-hog">Cambio: {formatoMXN(cobro.cambioCentavos)}</p>}
            <button className="boton py-3 text-lg" disabled={guardando || !cobro?.ok} onClick={cobrar}>
              {guardando ? "Registrando…" : cuenta.cortesia ? "Registrar cortesía" : `Cobrar ${formatoMXN(cuenta.totales.totalCentavos + cuenta.propinaCentavos)}`}
            </button>
          </>
        )}
        {mensaje && <p className={`text-sm ${mensaje.tipo === "ok" ? "text-hog" : "text-red-700"}`}>{mensaje.texto}</p>}
      </aside>
    </div>
  );
}

function Fila({ nombre, valor, fuerte }: { nombre: string; valor: string; fuerte?: boolean }) {
  return (
    <div className={`flex justify-between ${fuerte ? "text-lg font-semibold text-hog" : ""}`}>
      <span>{nombre}</span>
      <span className="tabular-nums">{valor}</span>
    </div>
  );
}
