/** Utilidades de dinero: todo en centavos enteros, redondeo a la mitad hacia arriba. */

export const redondearCentavos = (n: number): number => Math.round(n + Number.EPSILON * Math.sign(n));

export function formatoMXN(centavos: number, moneda: "MXN" | "USD" = "MXN"): string {
  return new Intl.NumberFormat("es-MX", { style: "currency", currency: moneda }).format(centavos / 100);
}
