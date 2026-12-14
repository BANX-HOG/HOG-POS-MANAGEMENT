"use client";

import { useActionState, useEffect, useRef } from "react";
import { crearProducto } from "./actions";

export function FormularioProducto() {
  const [estado, accion, guardando] = useActionState(crearProducto, {});
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (estado.ok) ref.current?.reset();
  }, [estado]);

  return (
    <form ref={ref} action={accion} className="tarjeta grid gap-3 md:grid-cols-4">
      <label className="space-y-1 md:col-span-2">
        <span className="etiqueta">Nombre</span>
        <input name="nombre" className="campo" required />
      </label>
      <label className="space-y-1">
        <span className="etiqueta">Precio al público (con IVA)</span>
        <input name="precio" className="campo" inputMode="decimal" placeholder="58.00" required />
      </label>
      <label className="space-y-1">
        <span className="etiqueta">Costo (opcional)</span>
        <input name="costo" className="campo" inputMode="decimal" />
      </label>
      <label className="space-y-1">
        <span className="etiqueta">Tipo</span>
        <select name="tipo" className="campo" defaultValue="PRODUCTO">
          <option value="PRODUCTO">Producto</option>
          <option value="SERVICIO">Servicio</option>
          <option value="RECETA">Platillo o bebida con receta</option>
          <option value="INSUMO">Insumo (no se vende)</option>
        </select>
      </label>
      <label className="space-y-1">
        <span className="etiqueta">Unidad</span>
        <select name="unidad" className="campo" defaultValue="PIEZA">
          <option value="PIEZA">Pieza</option>
          <option value="KG">Kilo</option>
          <option value="LITRO">Litro</option>
          <option value="SERVICIO">Servicio</option>
        </select>
      </label>
      <label className="space-y-1">
        <span className="etiqueta">IVA</span>
        <select name="tasa_iva_bp" className="campo" defaultValue="1600">
          <option value="1600">16%</option>
          <option value="800">8% (frontera)</option>
          <option value="0">0%</option>
        </select>
      </label>
      <label className="space-y-1">
        <span className="etiqueta">Categoría</span>
        <input name="categoria" className="campo" placeholder="Bebidas" />
      </label>
      <label className="space-y-1 md:col-span-2">
        <span className="etiqueta">Código de barras (opcional)</span>
        <input name="codigo_barras" className="campo" />
      </label>
      <div className="flex items-end gap-3 md:col-span-2">
        <button className="boton" disabled={guardando}>{guardando ? "Guardando…" : "Agregar producto"}</button>
        {estado.error && <p className="text-sm text-red-700">{estado.error}</p>}
        {estado.ok && <p className="text-sm text-hog">Guardado</p>}
      </div>
    </form>
  );
}
