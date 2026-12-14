/** Corte de caja: efectivo esperado contra contado. */

export interface MovimientoCaja {
  tipo: "VENTA_EFECTIVO" | "CAMBIO_ENTREGADO" | "RETIRO" | "INGRESO" | "PROPINA_PAGADA";
  montoCentavos: number;
}

export interface CorteCaja {
  esperadoCentavos: number;
  contadoCentavos: number;
  /** Positivo = sobrante, negativo = faltante. */
  diferenciaCentavos: number;
}

export function corteDeCaja(fondoInicialCentavos: number, movimientos: MovimientoCaja[], contadoCentavos: number): CorteCaja {
  let esperado = fondoInicialCentavos;
  for (const m of movimientos) {
    if (m.montoCentavos < 0) throw new Error("Los montos de caja van en positivo");
    const entra = m.tipo === "VENTA_EFECTIVO" || m.tipo === "INGRESO";
    esperado += entra ? m.montoCentavos : -m.montoCentavos;
  }
  return { esperadoCentavos: esperado, contadoCentavos, diferenciaCentavos: contadoCentavos - esperado };
}
