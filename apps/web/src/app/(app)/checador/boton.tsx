"use client";

import { useState, useTransition } from "react";
import { checar } from "./actions";

function ubicacion(): Promise<GeolocationPosition | null> {
  return new Promise((resolve) => {
    if (!("geolocation" in navigator)) return resolve(null);
    navigator.geolocation.getCurrentPosition(resolve, () => resolve(null), { enableHighAccuracy: true, timeout: 10000 });
  });
}

export function BotonChecar({ siguiente }: { siguiente: "ENTRADA" | "SALIDA" }) {
  const [enviando, iniciar] = useTransition();
  const [mensaje, setMensaje] = useState<string | null>(null);

  function registrar() {
    iniciar(async () => {
      const pos = await ubicacion();
      const r = await checar({
        tipo: siguiente,
        latitud: pos?.coords.latitude,
        longitud: pos?.coords.longitude,
        precisionM: pos?.coords.accuracy,
      });
      setMensaje(r.ok ? (r.tipo === "ENTRADA" ? "Entrada registrada" : "Salida registrada") : r.error);
    });
  }

  return (
    <div className="space-y-3">
      <button className="boton w-full py-6 text-2xl" onClick={registrar} disabled={enviando}>
        {enviando ? "Registrando…" : siguiente === "ENTRADA" ? "Registrar entrada" : "Registrar salida"}
      </button>
      {mensaje && <p className="text-center text-sm text-hog">{mensaje}</p>}
    </div>
  );
}
