import { test } from "node:test";
import assert from "node:assert/strict";
import { aplicarPagos, calcularPartida, calcularVenta, propinaPorPorcentaje } from "./ventas.ts";

const cafe = { descripcion: "Café americano", cantidad: 1, precioUnitarioCentavos: 5800, precioIncluyeIva: true, tasaIvaBp: 1600 as const };

test("precio con IVA incluido se desglosa", () => {
  const p = calcularPartida(cafe);
  assert.equal(p.totalCentavos, 5800);
  assert.equal(p.subtotalCentavos, 5000);
  assert.equal(p.ivaCentavos, 800);
});

test("precio sin IVA suma el impuesto", () => {
  const p = calcularPartida({ ...cafe, precioIncluyeIva: false, precioUnitarioCentavos: 10000 });
  assert.equal(p.totalCentavos, 11600);
});

test("tasa cero y cantidades fraccionarias", () => {
  const p = calcularPartida({ descripcion: "Tortilla kg", cantidad: 1.5, precioUnitarioCentavos: 2333, precioIncluyeIva: true, tasaIvaBp: 0 });
  assert.equal(p.totalCentavos, 3500);
  assert.equal(p.ivaCentavos, 0);
});

test("descuento sobre el importe", () => {
  const p = calcularPartida({ ...cafe, cantidad: 2, descuentoCentavos: 1600 });
  assert.equal(p.totalCentavos, 10000);
  assert.equal(p.subtotalCentavos + p.ivaCentavos, 10000);
});

test("venta con propina: la propina no lleva IVA", () => {
  const v = calcularVenta([cafe, { ...cafe, cantidad: 2 }], propinaPorPorcentaje(17400, 10));
  assert.equal(v.totalCentavos, 17400);
  assert.equal(v.propinaCentavos, 1740);
  assert.equal(v.porCobrarCentavos, 19140);
  assert.equal(v.ivaCentavos, 2400);
});

test("venta vacía o cantidad inválida falla", () => {
  assert.throws(() => calcularVenta([]));
  assert.throws(() => calcularPartida({ ...cafe, cantidad: 0 }));
  assert.throws(() => calcularPartida({ ...cafe, descuentoCentavos: 99999 }));
});

test("pagos mixtos y cambio en efectivo", () => {
  const r = aplicarPagos(19140, [{ metodo: "TARJETA", montoCentavos: 10000 }, { metodo: "EFECTIVO", montoCentavos: 10000 }]);
  assert.deepEqual(r, { pagadoCentavos: 19140, faltanteCentavos: 0, cambioCentavos: 860 });
  assert.throws(() => aplicarPagos(1000, [{ metodo: "TARJETA", montoCentavos: 2000 }]));
  assert.equal(aplicarPagos(1000, [{ metodo: "EFECTIVO", montoCentavos: 500 }]).faltanteCentavos, 500);
});
