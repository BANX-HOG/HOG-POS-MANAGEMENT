"use client";

import { useActionState } from "react";
import { abrirTurno, cerrarTurno } from "./actions";

export function AbrirTurno() {
  const [estado, accion, enviando] = useActionState(abrirTurno, {});
  return (
    <form action={accion} className="tarjeta max-w-sm space-y-3">
      <h2 className="font-semibold text-hog">Abrir turno</h2>
      <label className="block space-y-1">
        <span className="etiqueta">Fondo inicial en efectivo</span>
        <input name="fondo" className="campo" inputMode="decimal" defaultValue="0" />
      </label>
      {estado.error && <p className="text-sm text-red-700">{estado.error}</p>}
      <button className="boton w-full" disabled={enviando}>Abrir caja</button>
    </form>
  );
}

export function CerrarTurno() {
  const [estado, accion, enviando] = useActionState(cerrarTurno, {});
  return (
    <form action={accion} className="tarjeta space-y-3">
      <h2 className="font-semibold text-hog">Cerrar turno</h2>
      <label className="block space-y-1">
        <span className="etiqueta">Efectivo contado en caja</span>
        <input name="contado" className="campo" inputMode="decimal" required />
      </label>
      {estado.error && <p className="text-sm text-red-700">{estado.error}</p>}
      <button className="boton w-full" disabled={enviando}>Cerrar caja</button>
    </form>
  );
}
