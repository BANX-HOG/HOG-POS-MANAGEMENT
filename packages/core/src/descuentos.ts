/**
 * Descuentos y cortesías de una venta (idea tomada del POS de Doña Concha).
 *
 * - PORCENTAJE: convenios con empresas, códigos, promociones. `valor` en puntos base (1000 = 10%).
 * - MONTO: un monto fijo menos. `valor` en centavos.
 * - CORTESIA: la venta no se cobra (cortesía, comida del personal, degustación). Se registra a
 *   precio de lista como costo, no como venta.
 *
 * El descuento se reparte entre las partidas en proporción a su importe para que el IVA de cada
 * una se calcule sobre lo que de verdad se cobra.
 */
import { redondearCentavos } from "./dinero.ts";
import type { PartidaEntrada } from "./ventas.ts";

export type TipoDescuento = "PORCENTAJE" | "MONTO" | "CORTESIA";

export interface Descuento {
  tipo: TipoDescuento;
  /** PORCENTAJE: puntos base (1000 = 10%). MONTO: centavos. CORTESIA: se ignora. */
  valor: number;
}

export interface ResultadoDescuento {
  partidas: PartidaEntrada[];
  /** Descuento total en centavos, en la base de precio de cada partida. */
  descuentoCentavos: number;
  cortesia: boolean;
  /** Solo cortesía: valor de lo regalado a precio de lista. */
  costoCortesiaCentavos: number;
}

const importe = (p: PartidaEntrada) => redondearCentavos(p.precioUnitarioCentavos * p.cantidad);

/** Reparte `total` centavos entre pesos enteros con el método del residuo mayor (la suma cuadra exacta). */
export function repartirProporcional(total: number, pesos: number[]): number[] {
  const suma = pesos.reduce((a, b) => a + b, 0);
  if (suma <= 0 || total <= 0) return pesos.map(() => 0);
  const exactos = pesos.map((p) => (total * p) / suma);
  const base = exactos.map(Math.floor);
  let falta = total - base.reduce((a, b) => a + b, 0);
  const orden = exactos.map((x, i) => ({ i, resto: x - Math.floor(x) })).sort((a, b) => b.resto - a.resto || a.i - b.i);
  for (const { i } of orden) {
    if (falta <= 0) break;
    base[i] += 1;
    falta -= 1;
  }
  return base;
}

export function aplicarDescuento(partidas: PartidaEntrada[], d: Descuento | null): ResultadoDescuento {
  const limpias = partidas.map((p) => ({ ...p, descuentoCentavos: 0 }));
  if (!d) return { partidas: limpias, descuentoCentavos: 0, cortesia: false, costoCortesiaCentavos: 0 };
  const importes = limpias.map(importe);
  const bruto = importes.reduce((a, b) => a + b, 0);

  if (d.tipo === "CORTESIA") {
    return {
      partidas: limpias.map((p, i) => ({ ...p, descuentoCentavos: importes[i] })),
      descuentoCentavos: bruto,
      cortesia: true,
      costoCortesiaCentavos: bruto,
    };
  }

  if (!Number.isFinite(d.valor) || d.valor < 0) throw new Error("Descuento inválido");
  let total: number;
  if (d.tipo === "PORCENTAJE") {
    if (d.valor > 10000) throw new Error("El porcentaje no puede pasar de 100%");
    total = redondearCentavos((bruto * d.valor) / 10000);
  } else if (d.tipo === "MONTO") {
    total = Math.min(Math.round(d.valor), bruto);
  } else {
    throw new Error("Tipo de descuento desconocido");
  }
  const reparto = repartirProporcional(total, importes);
  return {
    partidas: limpias.map((p, i) => ({ ...p, descuentoCentavos: reparto[i] })),
    descuentoCentavos: total,
    cortesia: false,
    costoCortesiaCentavos: 0,
  };
}

/** «10%» · «$50.00 menos» · «Cortesía» */
export function etiquetaDescuento(d: Descuento): string {
  if (d.tipo === "CORTESIA") return "Cortesía";
  if (d.tipo === "PORCENTAJE") return `${(d.valor / 100).toLocaleString("es-MX", { maximumFractionDigits: 2 })}%`;
  return `$${(d.valor / 100).toLocaleString("es-MX", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} menos`;
}
