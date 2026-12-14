"use client";

import { useMemo, useState, useTransition } from "react";
import { aplicarPagos, calcularVenta, formatoMXN, propinaPorPorcentaje, type TasaIvaBp } from "@hog/core";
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

type Linea = { producto: ProductoPos; cantidad: number };

const PROPINAS = [0, 10, 15, 20];

export function PuntoDeVenta({ productos }: { productos: ProductoPos[] }) {
  const [lineas, setLineas] = useState<Linea[]>([]);
  const [buscar, setBuscar] = useState("");
  const [propina, setPropina] = useState(0);
  const [recibido, setRecibido] = useState("");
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

  const totales = useMemo(() => {
    if (lineas.length === 0) return null;
    const base = calcularVenta(
      lineas.map((l) => ({
        productoId: l.producto.id,
        descripcion: l.producto.nombre,
        cantidad: l.cantidad,
        precioUnitarioCentavos: l.producto.precioCentavos,
        precioIncluyeIva: l.producto.precioIncluyeIva,
        tasaIvaBp: l.producto.tasaIvaBp,
      })),
    );
    return calcularVenta(base.partidas, propinaPorPorcentaje(base.totalCentavos, propina));
  }, [lineas, propina]);

  const recibidoCentavos = Math.round(Number(recibido.replace(/[$,\s]/g, "")) * 100) || 0;
  const pago = totales && recibidoCentavos > 0 ? aplicarPagos(totales.porCobrarCentavos, [{ metodo: "EFECTIVO", montoCentavos: recibidoCentavos }]) : null;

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

  function cobrar() {
    if (!totales) return;
    const monto = recibidoCentavos || totales.porCobrarCentavos;
    iniciar(async () => {
      const r = await registrarVenta({
        id: crypto.randomUUID(),
        partidas: lineas.map((l) => ({ productoId: l.producto.id, cantidad: l.cantidad })),
        propinaCentavos: totales.propinaCentavos,
        pagos: [{ metodo: "EFECTIVO", montoCentavos: monto }],
      });
      if (r.ok) {
        setMensaje({ tipo: "ok", texto: `Venta #${r.folio} registrada. Cambio: ${formatoMXN(r.cambioCentavos)}` });
        setLineas([]);
        setPropina(0);
        setRecibido("");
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

        {totales && (
          <>
            <div className="space-y-1 border-t border-tinta/10 pt-3 text-sm">
              <Fila nombre="Subtotal" valor={formatoMXN(totales.subtotalCentavos)} />
              <Fila nombre="IVA" valor={formatoMXN(totales.ivaCentavos)} />
              <Fila nombre="Total" valor={formatoMXN(totales.totalCentavos)} />
            </div>
            <div className="space-y-1">
              <p className="etiqueta">Propina</p>
              <div className="flex gap-2">
                {PROPINAS.map((p) => (
                  <button key={p} onClick={() => setPropina(p)} className={propina === p ? "boton flex-1 px-2" : "boton-secundario flex-1 px-2"}>
                    {p}%
                  </button>
                ))}
              </div>
            </div>
            <Fila nombre="Por cobrar" valor={formatoMXN(totales.porCobrarCentavos)} fuerte />
            <label className="space-y-1">
              <span className="etiqueta">Efectivo recibido</span>
              <input className="campo" inputMode="decimal" placeholder={(totales.porCobrarCentavos / 100).toFixed(2)} value={recibido} onChange={(e) => setRecibido(e.target.value)} />
            </label>
            {pago && pago.faltanteCentavos > 0 && <p className="text-sm text-red-700">Faltan {formatoMXN(pago.faltanteCentavos)}</p>}
            {pago && pago.cambioCentavos > 0 && <p className="text-sm text-hog">Cambio: {formatoMXN(pago.cambioCentavos)}</p>}
            <button className="boton py-3 text-lg" disabled={guardando || (pago?.faltanteCentavos ?? 0) > 0} onClick={cobrar}>
              {guardando ? "Registrando…" : "Cobrar en efectivo"}
            </button>
            <button className="boton-secundario" disabled title="Se activa con BanxPay">Cobrar con tarjeta (próximamente)</button>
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
