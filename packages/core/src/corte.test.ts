import { test } from "node:test";
import assert from "node:assert/strict";
import { calcularCorte, corteCSV, type VentaCorte } from "./caja.ts";

const venta = (v: Partial<VentaCorte>): VentaCorte => ({
  vendedor: "Susana",
  totalCentavos: 13000,
  descuentoCentavos: 0,
  descuentoNombre: null,
  cortesia: false,
  costoCortesiaCentavos: 0,
  partidas: [{ clave: "comida", descripcion: "Comida", cantidad: 1, totalCentavos: 13000 }],
  pagos: [{ metodo: "EFECTIVO", montoCentavos: 13000, propinaCentavos: 0 }],
  ...v,
});

test("corte con tarjeta, propinas, gastos y cortesías", () => {
  const r = calcularCorte({
    fondoInicialCentavos: 50000,
    ventas: [
      venta({ pagos: [{ metodo: "EFECTIVO", montoCentavos: 13000, propinaCentavos: 1000 }] }),
      venta({ vendedor: "Neto", pagos: [{ metodo: "TARJETA", montoCentavos: 13000, propinaCentavos: 2000 }] }),
      venta({ totalCentavos: 11700, descuentoCentavos: 1300, descuentoNombre: "Convenio 10%", pagos: [{ metodo: "EFECTIVO", montoCentavos: 5000, propinaCentavos: 0 }, { metodo: "TARJETA", montoCentavos: 6700, propinaCentavos: 0 }] }),
      venta({ totalCentavos: 0, cortesia: true, costoCortesiaCentavos: 13000, descuentoNombre: "Personal", pagos: [] }),
    ],
    movimientos: [
      { tipo: "GASTO", montoCentavos: 4500, concepto: "Hielo" },
      { tipo: "RETIRO", montoCentavos: 10000, concepto: "A caja fuerte" },
    ],
    contadoCentavos: 53000,
  });
  assert.equal(r.ventas, 3);
  assert.equal(r.totalVendidoCentavos, 37700);
  assert.equal(r.porMetodo.EFECTIVO, 18000);
  assert.equal(r.porMetodo.TARJETA, 19700);
  assert.equal(r.propinasEfectivoCentavos, 1000);
  assert.equal(r.propinasTarjetaCentavos, 2000);
  assert.equal(r.cortesias, 1);
  assert.equal(r.cortesiasCostoCentavos, 13000);
  // 500 + 180 + 10 − 45 − 100 = 545
  assert.equal(r.esperadoCentavos, 54500);
  assert.equal(r.diferenciaCentavos, -1500);
  assert.deepEqual(r.desglose.porVendedor.map((f) => [f.nombre, f.cantidad, f.montoCentavos, f.extraCentavos]), [
    ["Susana", 2, 24700, 18000],
    ["Neto", 1, 13000, 0],
  ]);
  assert.equal(r.desglose.porDescuento[0].nombre, "Convenio 10%");
  assert.equal(r.desglose.cortesias[0].nombre, "Personal");
});

test("CSV con BOM y comillas", () => {
  const r = calcularCorte({ fondoInicialCentavos: 0, ventas: [venta({ partidas: [{ clave: "x", descripcion: 'Taco "al pastor", 3 pzas', cantidad: 1, totalCentavos: 13000 }] })], movimientos: [], contadoCentavos: null });
  const csv = corteCSV(r, "Caja 1");
  assert.ok(csv.startsWith("﻿Corte de caja,Caja 1"));
  assert.ok(csv.includes('"Taco ""al pastor"", 3 pzas",1,130.00'));
});
