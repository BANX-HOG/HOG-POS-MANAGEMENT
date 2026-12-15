"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { crearDescuento } from "./actions";

export function FormularioDescuento() {
  const [estado, accion, guardando] = useActionState(crearDescuento, {});
  const [tipo, setTipo] = useState("PORCENTAJE");
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (estado.ok) ref.current?.reset();
  }, [estado]);

  return (
    <form ref={ref} action={accion} className="tarjeta grid gap-3 md:grid-cols-4">
      <label className="space-y-1 md:col-span-2">
        <span className="etiqueta">Nombre</span>
        <input name="nombre" className="campo" placeholder="Convenio empresas, Comida del personal…" required />
      </label>
      <label className="space-y-1">
        <span className="etiqueta">Tipo</span>
        <select name="tipo" className="campo" value={tipo} onChange={(e) => setTipo(e.target.value)}>
          <option value="PORCENTAJE">Porcentaje</option>
          <option value="MONTO">Monto fijo</option>
          <option value="CORTESIA">Cortesía (no se cobra)</option>
        </select>
      </label>
      {tipo !== "CORTESIA" && (
        <label className="space-y-1">
          <span className="etiqueta">{tipo === "PORCENTAJE" ? "Porcentaje" : "Monto"}</span>
          <input name="valor" className="campo" inputMode="decimal" placeholder={tipo === "PORCENTAJE" ? "10" : "50.00"} required />
        </label>
      )}
      <div className="flex items-center gap-3 md:col-span-4">
        <button className="boton" disabled={guardando}>Agregar</button>
        {estado.error && <p className="text-sm text-red-700">{estado.error}</p>}
        {estado.ok && <p className="text-sm text-hog">Guardado</p>}
      </div>
    </form>
  );
}
