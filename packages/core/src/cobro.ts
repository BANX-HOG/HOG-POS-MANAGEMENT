/**
 * Cobro en el mostrador: efectivo, tarjeta o dividido entre los dos.
 *
 * La propina nunca es venta: se registra aparte en el pago con el que se dejó,
 * para saber cuánta propina hay en la caja (efectivo) y cuánta llega con el
 * depósito de la terminal (tarjeta). Idea tomada del POS de Doña Concha.
 *
 * La tarjeta se cobra en una terminal externa y aquí solo se registra (monto y
 * referencia del voucher) hasta que BanxPay cobre directo desde el POS.
 */

export type ModoCobro = "EFECTIVO" | "TARJETA" | "DIVIDIDO";
export type FormaPropina = "EFECTIVO" | "TARJETA";

export interface CobroEntrada {
  modo: ModoCobro;
  /** Efectivo que entrega el cliente. En DIVIDIDO es por la parte en efectivo. 0 = exacto. */
  recibidoCentavos?: number;
  propinaCentavos?: number;
  propinaForma?: FormaPropina;
  /** Solo DIVIDIDO: cuánto de la venta se paga en efectivo; el resto va con tarjeta. */
  enEfectivoCentavos?: number;
  /** Número de autorización o de voucher de la terminal. */
  referencia?: string | null;
}

export interface PagoRegistrado {
  metodo: "EFECTIVO" | "TARJETA";
  /** Parte de la venta que cubre este pago (sin propina). */
  montoCentavos: number;
  propinaCentavos: number;
  recibidoCentavos: number | null;
  cambioCentavos: number | null;
  referencia: string | null;
}

export type ResultadoCobroMostrador =
  | { ok: true; pagos: PagoRegistrado[]; cambioCentavos: number; propinaCentavos: number }
  | { ok: false; error: string };

const entero = (n: number | undefined) => (n == null || !Number.isFinite(n) ? 0 : Math.round(n));

function formatoCorto(centavos: number) {
  return "$" + (centavos / 100).toLocaleString("es-MX", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

/**
 * Arma los pagos de una venta. `totalCentavos` es el total de la venta sin propina.
 * - Efectivo: cambio = recibido − total − propina en efectivo.
 * - Tarjeta: en la terminal se cobra total + propina con tarjeta; la propina en efectivo va aparte.
 * - Dividido: una parte en efectivo y el resto con tarjeta.
 */
export function armarCobro(totalCentavos: number, c: CobroEntrada): ResultadoCobroMostrador {
  if (!Number.isInteger(totalCentavos) || totalCentavos < 0) return { ok: false, error: "Total inválido." };
  const propina = entero(c.propinaCentavos);
  if (propina < 0) return { ok: false, error: "La propina no puede ser negativa." };
  const forma: FormaPropina = c.propinaForma ?? (c.modo === "TARJETA" ? "TARJETA" : "EFECTIVO");
  const propEf = forma === "EFECTIVO" ? propina : 0;
  const propTj = forma === "TARJETA" ? propina : 0;
  const ref = c.referencia?.trim() || null;
  const recibido = entero(c.recibidoCentavos);
  if (recibido < 0) return { ok: false, error: "El efectivo recibido no puede ser negativo." };

  // Venta en $0 (cortesía o descuento total): solo puede quedar la propina.
  if (totalCentavos === 0 && propina === 0) return { ok: true, pagos: [], cambioCentavos: 0, propinaCentavos: 0 };

  if (c.modo === "EFECTIVO") {
    if (propTj > 0) return { ok: false, error: "La propina con tarjeta va con Tarjeta o Dividido." };
    const debe = totalCentavos + propEf;
    const entrega = recibido || debe;
    if (entrega < debe) return { ok: false, error: `Faltan ${formatoCorto(debe - entrega)}.` };
    return {
      ok: true,
      pagos: [{ metodo: "EFECTIVO", montoCentavos: totalCentavos, propinaCentavos: propEf, recibidoCentavos: entrega, cambioCentavos: entrega - debe, referencia: null }],
      cambioCentavos: entrega - debe,
      propinaCentavos: propina,
    };
  }

  if (c.modo === "TARJETA") {
    const pagos: PagoRegistrado[] = [
      { metodo: "TARJETA", montoCentavos: totalCentavos, propinaCentavos: propTj, recibidoCentavos: null, cambioCentavos: null, referencia: ref },
    ];
    let cambio = 0;
    if (propEf > 0) {
      // Pagó con tarjeta y dejó la propina en efectivo: pago en efectivo de $0 con propina.
      const entrega = recibido || propEf;
      if (entrega < propEf) return { ok: false, error: `Faltan ${formatoCorto(propEf - entrega)} de propina.` };
      cambio = entrega - propEf;
      pagos.push({ metodo: "EFECTIVO", montoCentavos: 0, propinaCentavos: propEf, recibidoCentavos: entrega, cambioCentavos: cambio, referencia: null });
    }
    return { ok: true, pagos: pagos.filter((p) => p.montoCentavos + p.propinaCentavos > 0), cambioCentavos: cambio, propinaCentavos: propina };
  }

  if (c.modo === "DIVIDIDO") {
    const ef = entero(c.enEfectivoCentavos);
    if (ef <= 0 || ef >= totalCentavos) return { ok: false, error: "Escribe cuánto se paga en efectivo (menos que el total)." };
    const debe = ef + propEf;
    const entrega = recibido || debe;
    if (entrega < debe) return { ok: false, error: `Faltan ${formatoCorto(debe - entrega)} en efectivo.` };
    return {
      ok: true,
      pagos: [
        { metodo: "EFECTIVO", montoCentavos: ef, propinaCentavos: propEf, recibidoCentavos: entrega, cambioCentavos: entrega - debe, referencia: null },
        { metodo: "TARJETA", montoCentavos: totalCentavos - ef, propinaCentavos: propTj, recibidoCentavos: null, cambioCentavos: null, referencia: ref },
      ],
      cambioCentavos: entrega - debe,
      propinaCentavos: propina,
    };
  }

  return { ok: false, error: "Forma de cobro inválida." };
}

/** Billetes sugeridos para «recibido» (centavos), iguales o mayores al monto. */
export function billetesSugeridos(montoCentavos: number): number[] {
  if (montoCentavos <= 0) return [];
  const arriba = (n: number) => Math.ceil(montoCentavos / n) * n;
  const opciones = new Set([montoCentavos, arriba(5000), arriba(10000), 20000, 50000, 100000].filter((x) => x >= montoCentavos));
  return [...opciones].sort((a, b) => a - b).slice(0, 4);
}
