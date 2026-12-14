"use client";

import { useActionState } from "react";
import { registrarMovimiento } from "./actions";

export function FormularioMovimiento({ productos }: { productos: { id: string; nombre: string }[] }) {
  const [estado, accion, guardando] = useActionState(registrarMovimiento, {});
  return (
    <form action={accion} className="tarjeta grid gap-3 md:grid-cols-5">
      <label className="space-y-1 md:col-span-2">
        <span className="etiqueta">Producto</span>
        <select name="producto_id" className="campo" required>
          {productos.map((p) => (
            <option key={p.id} value={p.id}>{p.nombre}</option>
          ))}
        </select>
      </label>
      <label className="space-y-1">
        <span className="etiqueta">Movimiento</span>
        <select name="tipo" className="campo" defaultValue="ENTRADA">
          <option value="ENTRADA">Entrada (compra)</option>
          <option value="MERMA">Merma</option>
          <option value="AJUSTE">Ajuste (+/−)</option>
        </select>
      </label>
      <label className="space-y-1">
        <span className="etiqueta">Cantidad</span>
        <input name="cantidad" className="campo" inputMode="decimal" required />
      </label>
      <label className="space-y-1">
        <span className="etiqueta">Motivo</span>
        <input name="motivo" className="campo" placeholder="Caducado, roto…" />
      </label>
      <div className="flex items-center gap-3 md:col-span-5">
        <button className="boton" disabled={guardando || productos.length === 0}>Registrar</button>
        {estado.error && <p className="text-sm text-red-700">{estado.error}</p>}
        {estado.ok && <p className="text-sm text-hog">Listo</p>}
      </div>
    </form>
  );
}
