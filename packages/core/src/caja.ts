/**
 * Corte de caja: efectivo esperado contra contado, con desglose por forma de pago,
 * vendedor, producto, descuentos, cortesías, propinas y gastos pagados de la caja.
 * El desglose y el CSV están inspirados en el corte del POS de Doña Concha.
 */

export interface MovimientoCaja {
  tipo: "VENTA_EFECTIVO" | "PROPINA_EFECTIVO" | "CAMBIO_ENTREGADO" | "RETIRO" | "GASTO" | "INGRESO" | "PROPINA_PAGADA";
  montoCentavos: number;
}

export interface CorteCaja {
  esperadoCentavos: number;
  contadoCentavos: number;
  /** Positivo = sobrante, negativo = faltante. */
  diferenciaCentavos: number;
}

const ENTRAN = new Set<MovimientoCaja["tipo"]>(["VENTA_EFECTIVO", "PROPINA_EFECTIVO", "INGRESO"]);

export function corteDeCaja(fondoInicialCentavos: number, movimientos: MovimientoCaja[], contadoCentavos: number): CorteCaja {
  let esperado = fondoInicialCentavos;
  for (const m of movimientos) {
    if (m.montoCentavos < 0) throw new Error("Los montos de caja van en positivo");
    esperado += ENTRAN.has(m.tipo) ? m.montoCentavos : -m.montoCentavos;
  }
  return { esperadoCentavos: esperado, contadoCentavos, diferenciaCentavos: contadoCentavos - esperado };
}

// ── Corte con desglose ────────────────────────────────────────────────────

export type MetodoCorte = "EFECTIVO" | "TARJETA" | "TRANSFERENCIA" | "QR";

export interface VentaCorte {
  vendedor: string;
  /** Total de la venta sin propina (0 en cortesías). */
  totalCentavos: number;
  descuentoCentavos: number;
  descuentoNombre: string | null;
  cortesia: boolean;
  costoCortesiaCentavos: number;
  partidas: { clave: string; descripcion: string; cantidad: number; totalCentavos: number }[];
  pagos: { metodo: MetodoCorte; montoCentavos: number; propinaCentavos: number }[];
}

/** Movimiento manual de caja durante el turno. */
export interface MovimientoManual {
  tipo: "GASTO" | "RETIRO" | "INGRESO" | "PROPINA_PAGADA";
  montoCentavos: number;
  concepto: string;
}

export interface FilaDesglose {
  clave: string;
  nombre: string;
  cantidad: number;
  montoCentavos: number;
  /** Por vendedor: efectivo que cobró. */
  extraCentavos?: number;
}

export interface ResumenCorte {
  fondoInicialCentavos: number;
  ventas: number;
  totalVendidoCentavos: number;
  ticketPromedioCentavos: number;
  porMetodo: Record<MetodoCorte, number>;
  propinasEfectivoCentavos: number;
  propinasTarjetaCentavos: number;
  descuentosCentavos: number;
  cortesias: number;
  cortesiasCostoCentavos: number;
  gastosCentavos: number;
  retirosCentavos: number;
  ingresosCentavos: number;
  propinasPagadasCentavos: number;
  /** fondo + ventas en efectivo + propinas en efectivo + ingresos − gastos − retiros − propinas pagadas */
  esperadoCentavos: number;
  contadoCentavos: number | null;
  diferenciaCentavos: number | null;
  desglose: {
    porVendedor: FilaDesglose[];
    porProducto: FilaDesglose[];
    porDescuento: FilaDesglose[];
    cortesias: FilaDesglose[];
    movimientos: FilaDesglose[];
  };
}

function agrupar(filas: FilaDesglose[]): FilaDesglose[] {
  const m = new Map<string, FilaDesglose>();
  for (const f of filas) {
    const a = m.get(f.clave) ?? { clave: f.clave, nombre: f.nombre, cantidad: 0, montoCentavos: 0, ...(f.extraCentavos != null ? { extraCentavos: 0 } : {}) };
    a.cantidad = Math.round((a.cantidad + f.cantidad) * 1000) / 1000;
    a.montoCentavos += f.montoCentavos;
    if (f.extraCentavos != null) a.extraCentavos = (a.extraCentavos ?? 0) + f.extraCentavos;
    m.set(f.clave, a);
  }
  return [...m.values()].sort((a, b) => b.montoCentavos - a.montoCentavos || a.nombre.localeCompare(b.nombre));
}

const sumar = (xs: number[]) => xs.reduce((a, b) => a + b, 0);

export function calcularCorte(d: {
  fondoInicialCentavos: number;
  ventas: VentaCorte[];
  movimientos: MovimientoManual[];
  contadoCentavos: number | null;
}): ResumenCorte {
  const cobradas = d.ventas.filter((v) => !v.cortesia);
  const cortesias = d.ventas.filter((v) => v.cortesia);
  const pagos = d.ventas.flatMap((v) => v.pagos);
  const porMetodo: Record<MetodoCorte, number> = { EFECTIVO: 0, TARJETA: 0, TRANSFERENCIA: 0, QR: 0 };
  for (const p of pagos) porMetodo[p.metodo] += p.montoCentavos;
  const propinasEfectivo = sumar(pagos.filter((p) => p.metodo === "EFECTIVO").map((p) => p.propinaCentavos));
  const propinasTarjeta = sumar(pagos.filter((p) => p.metodo !== "EFECTIVO").map((p) => p.propinaCentavos));
  const mov = (t: MovimientoManual["tipo"]) => sumar(d.movimientos.filter((m) => m.tipo === t).map((m) => m.montoCentavos));

  const { esperadoCentavos } = corteDeCaja(
    d.fondoInicialCentavos,
    [
      { tipo: "VENTA_EFECTIVO", montoCentavos: porMetodo.EFECTIVO },
      { tipo: "PROPINA_EFECTIVO", montoCentavos: propinasEfectivo },
      ...d.movimientos.map((m) => ({ tipo: m.tipo, montoCentavos: m.montoCentavos })),
    ],
    0,
  );
  const total = sumar(cobradas.map((v) => v.totalCentavos));

  return {
    fondoInicialCentavos: d.fondoInicialCentavos,
    ventas: cobradas.length,
    totalVendidoCentavos: total,
    ticketPromedioCentavos: cobradas.length ? Math.round(total / cobradas.length) : 0,
    porMetodo,
    propinasEfectivoCentavos: propinasEfectivo,
    propinasTarjetaCentavos: propinasTarjeta,
    descuentosCentavos: sumar(cobradas.map((v) => v.descuentoCentavos)),
    cortesias: cortesias.length,
    cortesiasCostoCentavos: sumar(cortesias.map((v) => v.costoCortesiaCentavos)),
    gastosCentavos: mov("GASTO"),
    retirosCentavos: mov("RETIRO"),
    ingresosCentavos: mov("INGRESO"),
    propinasPagadasCentavos: mov("PROPINA_PAGADA"),
    esperadoCentavos,
    contadoCentavos: d.contadoCentavos,
    diferenciaCentavos: d.contadoCentavos == null ? null : d.contadoCentavos - esperadoCentavos,
    desglose: {
      porVendedor: agrupar(
        cobradas.map((v) => ({
          clave: v.vendedor,
          nombre: v.vendedor,
          cantidad: 1,
          montoCentavos: v.totalCentavos,
          extraCentavos: sumar(v.pagos.filter((p) => p.metodo === "EFECTIVO").map((p) => p.montoCentavos)),
        })),
      ),
      porProducto: agrupar(
        cobradas.flatMap((v) => v.partidas.map((p) => ({ clave: p.clave, nombre: p.descripcion, cantidad: p.cantidad, montoCentavos: p.totalCentavos }))),
      ),
      porDescuento: agrupar(
        cobradas
          .filter((v) => v.descuentoCentavos > 0)
          .map((v) => ({ clave: v.descuentoNombre ?? "Manual", nombre: v.descuentoNombre ?? "Manual", cantidad: 1, montoCentavos: v.descuentoCentavos })),
      ),
      cortesias: agrupar(
        cortesias.map((v) => ({ clave: v.descuentoNombre ?? "Cortesía", nombre: v.descuentoNombre ?? "Cortesía", cantidad: 1, montoCentavos: v.costoCortesiaCentavos })),
      ),
      movimientos: d.movimientos.map((m, i) => ({ clave: String(i), nombre: `${NOMBRE_MOVIMIENTO[m.tipo]}: ${m.concepto}`, cantidad: 1, montoCentavos: m.montoCentavos })),
    },
  };
}

export const NOMBRE_MOVIMIENTO: Record<MovimientoManual["tipo"], string> = {
  GASTO: "Gasto",
  RETIRO: "Retiro",
  INGRESO: "Ingreso",
  PROPINA_PAGADA: "Propina pagada",
};

/** CSV del corte, separado por comas y con BOM para que Excel respete los acentos. */
export function corteCSV(r: ResumenCorte, titulo: string): string {
  const m = (n: number | null) => (n == null ? "" : (n / 100).toFixed(2));
  const q = (s: string) => (/[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);
  const filas: (string | number)[][] = [
    ["Corte de caja", titulo],
    [],
    ["Concepto", "Monto"],
    ["Ventas", r.ventas],
    ["Total vendido", m(r.totalVendidoCentavos)],
    ["Ticket promedio", m(r.ticketPromedioCentavos)],
    ["Efectivo", m(r.porMetodo.EFECTIVO)],
    ["Tarjeta", m(r.porMetodo.TARJETA)],
    ["Transferencia", m(r.porMetodo.TRANSFERENCIA)],
    ["QR", m(r.porMetodo.QR)],
    ["Descuentos", m(r.descuentosCentavos)],
    ["Propinas en efectivo", m(r.propinasEfectivoCentavos)],
    ["Propinas con tarjeta", m(r.propinasTarjetaCentavos)],
    ["Cortesías", r.cortesias],
    ["Cortesías a precio de lista", m(r.cortesiasCostoCentavos)],
    ["Fondo inicial", m(r.fondoInicialCentavos)],
    ["Gastos de caja", m(r.gastosCentavos)],
    ["Retiros", m(r.retirosCentavos)],
    ["Ingresos", m(r.ingresosCentavos)],
    ["Propinas pagadas", m(r.propinasPagadasCentavos)],
    ["Efectivo esperado", m(r.esperadoCentavos)],
    ["Efectivo contado", m(r.contadoCentavos)],
    ["Diferencia", m(r.diferenciaCentavos)],
  ];
  const seccion = (t: string, cols: string[], fs: FilaDesglose[], extra = false) => {
    filas.push([], [t], cols);
    for (const f of fs) filas.push(extra ? [f.nombre, f.cantidad, m(f.montoCentavos), m(f.extraCentavos ?? 0)] : [f.nombre, f.cantidad, m(f.montoCentavos)]);
  };
  seccion("Por vendedor", ["Quién cobró", "Ventas", "Total", "Efectivo"], r.desglose.porVendedor, true);
  seccion("Por producto", ["Producto", "Cantidad", "Total"], r.desglose.porProducto);
  seccion("Descuentos", ["Descuento", "Ventas", "Descontado"], r.desglose.porDescuento);
  seccion("Cortesías", ["Motivo", "Ventas", "Precio de lista"], r.desglose.cortesias);
  filas.push([], ["Movimientos de caja"], ["Concepto", "Monto"]);
  for (const f of r.desglose.movimientos) filas.push([f.nombre, m(f.montoCentavos)]);
  return "﻿" + filas.map((f) => f.map((x) => q(String(x))).join(",")).join("\n");
}
