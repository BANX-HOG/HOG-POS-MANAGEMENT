/** Cuenta en pantalla: partidas + descuento + propina en porcentaje. La usan la web y la app. */
import { aplicarDescuento, type Descuento } from "./descuentos.ts";
import { calcularVenta, propinaPorPorcentaje, type PartidaEntrada, type TotalesVenta } from "./ventas.ts";

export interface Cuenta {
  totales: TotalesVenta;
  cortesia: boolean;
  costoCortesiaCentavos: number;
  propinaCentavos: number;
}

export function prepararCuenta(partidas: PartidaEntrada[], descuento: Descuento | null, propinaPct: number): Cuenta {
  const d = aplicarDescuento(partidas, descuento);
  const totales = calcularVenta(d.partidas);
  return {
    totales,
    cortesia: d.cortesia,
    costoCortesiaCentavos: d.costoCortesiaCentavos,
    propinaCentavos: d.cortesia ? 0 : propinaPorPorcentaje(totales.totalCentavos, propinaPct),
  };
}
