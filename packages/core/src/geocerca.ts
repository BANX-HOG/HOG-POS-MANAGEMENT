/** Distancia entre dos puntos (fórmula de haversine) y validación de geocerca del checador. */

const RADIO_TIERRA_M = 6371000;
const rad = (g: number) => (g * Math.PI) / 180;

export interface Punto {
  latitud: number;
  longitud: number;
}

export function distanciaMetros(a: Punto, b: Punto): number {
  const dLat = rad(b.latitud - a.latitud);
  const dLon = rad(b.longitud - a.longitud);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.latitud)) * Math.cos(rad(b.latitud)) * Math.sin(dLon / 2) ** 2;
  return 2 * RADIO_TIERRA_M * Math.asin(Math.sqrt(h));
}

export type ResultadoGeocerca =
  | { estado: "DENTRO"; distanciaM: number }
  | { estado: "FUERA"; distanciaM: number }
  | { estado: "SIN_GEOCERCA" }
  | { estado: "SIN_UBICACION" };

/**
 * Revisa si una checada cae dentro de la geocerca de la sucursal.
 * `precisionM` es la precisión que reporta el GPS: se concede como margen.
 */
export function revisarGeocerca(
  sucursal: (Punto & { radioM: number }) | null,
  checada: (Punto & { precisionM?: number }) | null,
): ResultadoGeocerca {
  if (!sucursal) return { estado: "SIN_GEOCERCA" };
  if (!checada) return { estado: "SIN_UBICACION" };
  const d = Math.round(distanciaMetros(sucursal, checada));
  const margen = Math.min(checada.precisionM ?? 0, 100);
  return d <= sucursal.radioM + margen ? { estado: "DENTRO", distanciaM: d } : { estado: "FUERA", distanciaM: d };
}
