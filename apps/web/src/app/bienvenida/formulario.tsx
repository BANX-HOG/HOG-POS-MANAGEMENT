"use client";

import { useActionState } from "react";
import { crearEmpresa } from "./actions";

export function FormularioEmpresa() {
  const [estado, accion, enviando] = useActionState(crearEmpresa, {});
  return (
    <form action={accion} className="space-y-4">
      <label className="block space-y-1">
        <span className="etiqueta">Nombre del negocio</span>
        <input name="nombre" className="campo" required />
      </label>
      <label className="block space-y-1">
        <span className="etiqueta">Giro</span>
        <select name="giro" className="campo" defaultValue="GENERAL">
          <option value="GENERAL">General</option>
          <option value="RESTAURANTE">Restaurante o cafetería</option>
          <option value="RETAIL">Tienda o retail</option>
          <option value="SERVICIOS">Servicios</option>
          <option value="EN_LINEA">Venta en línea</option>
        </select>
      </label>
      <label className="block space-y-1">
        <span className="etiqueta">Primera sucursal</span>
        <input name="sucursal" className="campo" placeholder="Principal" />
      </label>
      {estado.error && <p className="text-sm text-red-700">{estado.error}</p>}
      <button className="boton w-full" disabled={enviando}>{enviando ? "Guardando…" : "Empezar"}</button>
    </form>
  );
}
