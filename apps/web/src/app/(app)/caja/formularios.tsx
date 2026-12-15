"use client";

import { useActionState } from "react";
import { abrirTurno, cerrarTurno, registrarMovimiento } from "./actions";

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

export function RegistrarMovimiento() {
  const [estado, accion, enviando] = useActionState(registrarMovimiento, {});
  return (
    <form action={accion} className="tarjeta space-y-3">
      <h2 className="font-semibold text-hog">Gasto o retiro de caja</h2>
      <label className="block space-y-1">
        <span className="etiqueta">Tipo</span>
        <select name="tipo" className="campo" defaultValue="GASTO">
          <option value="GASTO">Gasto (hielo, gas, mandado…)</option>
          <option value="RETIRO">Retiro (a caja fuerte o al dueño)</option>
          <option value="PROPINA_PAGADA">Propinas pagadas al equipo</option>
          <option value="INGRESO">Ingreso (cambio que se agregó)</option>
        </select>
      </label>
      <label className="block space-y-1">
        <span className="etiqueta">Monto</span>
        <input name="monto" className="campo" inputMode="decimal" required />
      </label>
      <label className="block space-y-1">
        <span className="etiqueta">Concepto</span>
        <input name="concepto" className="campo" maxLength={200} required />
      </label>
      {estado.error && <p className="text-sm text-red-700">{estado.error}</p>}
      {estado.ok && <p className="text-sm text-hog">{estado.ok}</p>}
      <button className="boton-secundario w-full" disabled={enviando}>Registrar</button>
    </form>
  );
}
