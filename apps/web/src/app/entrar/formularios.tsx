"use client";

import { useActionState, useState } from "react";
import { entrar, registrarse, type EstadoFormulario } from "./actions";

export function Formularios() {
  const [modo, setModo] = useState<"entrar" | "registro">("entrar");
  const [estadoEntrar, accionEntrar, entrando] = useActionState<EstadoFormulario, FormData>(entrar, {});
  const [estadoRegistro, accionRegistro, registrando] = useActionState<EstadoFormulario, FormData>(registrarse, {});

  if (modo === "registro") {
    return (
      <form action={accionRegistro} className="space-y-4">
        <Campo etiqueta="Tu nombre" name="nombre" autoComplete="name" />
        <Campo etiqueta="Correo" name="email" type="email" autoComplete="email" />
        <Campo etiqueta="Contraseña (mínimo 8)" name="password" type="password" autoComplete="new-password" />
        {estadoRegistro.error && <p className="text-sm text-red-700">{estadoRegistro.error}</p>}
        <button className="boton w-full" disabled={registrando}>{registrando ? "Creando…" : "Crear cuenta"}</button>
        <button type="button" className="w-full text-sm text-hog underline" onClick={() => setModo("entrar")}>
          Ya tengo cuenta
        </button>
      </form>
    );
  }

  return (
    <form action={accionEntrar} className="space-y-4">
      <Campo etiqueta="Correo" name="email" type="email" autoComplete="email" />
      <Campo etiqueta="Contraseña" name="password" type="password" autoComplete="current-password" />
      {estadoEntrar.error && <p className="text-sm text-red-700">{estadoEntrar.error}</p>}
      <button className="boton w-full" disabled={entrando}>{entrando ? "Entrando…" : "Entrar"}</button>
      <button type="button" className="w-full text-sm text-hog underline" onClick={() => setModo("registro")}>
        Crear una cuenta nueva
      </button>
    </form>
  );
}

function Campo({ etiqueta, ...props }: { etiqueta: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label className="block space-y-1">
      <span className="etiqueta">{etiqueta}</span>
      <input className="campo" required {...props} />
    </label>
  );
}
