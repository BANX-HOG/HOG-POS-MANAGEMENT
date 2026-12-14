import { redondearCentavos } from "./dinero.ts";

export type TasaIvaBp = 0 | 800 | 1600;

export interface PartidaEntrada {
  productoId?: string;
  descripcion: string;
  cantidad: number;
  precioUnitarioCentavos: number;
  precioIncluyeIva: boolean;
  tasaIvaBp: TasaIvaBp;
  /** Descuento en centavos sobre el importe de la partida, en la misma base que el precio. */
  descuentoCentavos?: number;
}

export interface PartidaCalculada extends PartidaEntrada {
  descuentoCentavos: number;
  subtotalCentavos: number;
  ivaCentavos: number;
  totalCentavos: number;
}

export interface TotalesVenta {
  partidas: PartidaCalculada[];
  subtotalCentavos: number;
  descuentoCentavos: number;
  ivaCentavos: number;
  /** Total de la venta sin propina. */
  totalCentavos: number;
  propinaCentavos: number;
  /** Lo que se cobra al cliente: total más propina. */
  porCobrarCentavos: number;
}

export function calcularPartida(p: PartidaEntrada): PartidaCalculada {
  if (!(p.cantidad > 0)) throw new Error(`Cantidad inválida en "${p.descripcion}"`);
  if (p.precioUnitarioCentavos < 0 || !Number.isInteger(p.precioUnitarioCentavos)) {
    throw new Error(`Precio inválido en "${p.descripcion}"`);
  }
  const descuento = p.descuentoCentavos ?? 0;
  const importe = redondearCentavos(p.precioUnitarioCentavos * p.cantidad);
  if (descuento < 0 || descuento > importe) throw new Error(`Descuento inválido en "${p.descripcion}"`);
  const neto = importe - descuento;
  const tasa = p.tasaIvaBp / 10000;

  let subtotal: number;
  let iva: number;
  if (p.precioIncluyeIva) {
    subtotal = redondearCentavos(neto / (1 + tasa));
    iva = neto - subtotal;
  } else {
    subtotal = neto;
    iva = redondearCentavos(neto * tasa);
  }
  return { ...p, descuentoCentavos: descuento, subtotalCentavos: subtotal, ivaCentavos: iva, totalCentavos: subtotal + iva };
}

/**
 * Calcula los totales de una venta. La propina no forma parte de la base de IVA
 * de la venta y se registra aparte (validar el tratamiento con el contador).
 */
export function calcularVenta(partidas: PartidaEntrada[], propinaCentavos = 0): TotalesVenta {
  if (partidas.length === 0) throw new Error("La venta no tiene partidas");
  if (propinaCentavos < 0 || !Number.isInteger(propinaCentavos)) throw new Error("Propina inválida");
  const calculadas = partidas.map(calcularPartida);
  const suma = (f: (p: PartidaCalculada) => number) => calculadas.reduce((a, p) => a + f(p), 0);
  const total = suma((p) => p.totalCentavos);
  return {
    partidas: calculadas,
    subtotalCentavos: suma((p) => p.subtotalCentavos),
    descuentoCentavos: suma((p) => p.descuentoCentavos),
    ivaCentavos: suma((p) => p.ivaCentavos),
    totalCentavos: total,
    propinaCentavos,
    porCobrarCentavos: total + propinaCentavos,
  };
}

export function propinaPorPorcentaje(totalCentavos: number, porcentaje: number): number {
  if (porcentaje < 0 || porcentaje > 100) throw new Error("Porcentaje de propina inválido");
  return redondearCentavos((totalCentavos * porcentaje) / 100);
}

export interface PagoRecibido {
  metodo: "EFECTIVO" | "TARJETA" | "TRANSFERENCIA" | "QR";
  montoCentavos: number;
}

export interface ResultadoPagos {
  pagadoCentavos: number;
  faltanteCentavos: number;
  cambioCentavos: number;
}

/** Solo el efectivo puede dar cambio; los pagos electrónicos no pueden exceder lo pendiente. */
export function aplicarPagos(porCobrarCentavos: number, pagos: PagoRecibido[]): ResultadoPagos {
  for (const p of pagos) {
    if (!(p.montoCentavos > 0) || !Number.isInteger(p.montoCentavos)) throw new Error("Monto de pago inválido");
  }
  const electronico = pagos.filter((p) => p.metodo !== "EFECTIVO").reduce((a, p) => a + p.montoCentavos, 0);
  const efectivo = pagos.filter((p) => p.metodo === "EFECTIVO").reduce((a, p) => a + p.montoCentavos, 0);
  if (electronico > porCobrarCentavos) throw new Error("Los pagos electrónicos exceden el total");
  const pagado = electronico + efectivo;
  const faltante = Math.max(0, porCobrarCentavos - pagado);
  const cambio = Math.max(0, pagado - porCobrarCentavos);
  return { pagadoCentavos: Math.min(pagado, porCobrarCentavos), faltanteCentavos: faltante, cambioCentavos: cambio };
}
