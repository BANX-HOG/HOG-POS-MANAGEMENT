import { test } from "node:test";
import assert from "node:assert/strict";
import { aplicarDescuento, etiquetaDescuento, repartirProporcional } from "./descuentos.ts";
import { calcularVenta, type PartidaEntrada } from "./ventas.ts";

const partidas: PartidaEntrada[] = [
  { productoId: "a", descripcion: "Comida del día", cantidad: 2, precioUnitarioCentavos: 13000, precioIncluyeIva: true, tasaIvaBp: 1600 },
  { productoId: "b", descripcion: "Agua", cantidad: 1, precioUnitarioCentavos: 3333, precioIncluyeIva: true, tasaIvaBp: 0 },
];

test("el reparto proporcional cuadra exacto", () => {
  const r = repartirProporcional(1000, [1, 1, 1]);
  assert.equal(r.reduce((a, b) => a + b, 0), 1000);
  assert.deepEqual(r, [334, 333, 333]);
});

test("porcentaje: 10% sobre toda la cuenta y el IVA sobre lo cobrado", () => {
  const d = aplicarDescuento(partidas, { tipo: "PORCENTAJE", valor: 1000 });
  assert.equal(d.descuentoCentavos, 2933);
  const v = calcularVenta(d.partidas);
  assert.equal(v.totalCentavos, 29333 - 2933);
  assert.equal(v.descuentoCentavos, 2933);
});

test("monto fijo no pasa del importe", () => {
  const d = aplicarDescuento(partidas, { tipo: "MONTO", valor: 99999999 });
  assert.equal(d.descuentoCentavos, 29333);
  assert.equal(calcularVenta(d.partidas).totalCentavos, 0);
});

test("cortesía: total cero y costo a precio de lista", () => {
  const d = aplicarDescuento(partidas, { tipo: "CORTESIA", valor: 0 });
  assert.equal(d.cortesia, true);
  assert.equal(d.costoCortesiaCentavos, 29333);
  assert.equal(calcularVenta(d.partidas).totalCentavos, 0);
});

test("sin descuento deja las partidas igual", () => {
  const d = aplicarDescuento(partidas, null);
  assert.equal(calcularVenta(d.partidas).totalCentavos, 29333);
});

test("porcentaje mayor a 100% es inválido", () => {
  assert.throws(() => aplicarDescuento(partidas, { tipo: "PORCENTAJE", valor: 10001 }));
});

test("etiquetas", () => {
  assert.equal(etiquetaDescuento({ tipo: "PORCENTAJE", valor: 1000 }), "10%");
  assert.equal(etiquetaDescuento({ tipo: "CORTESIA", valor: 0 }), "Cortesía");
});

test("cuenta en pantalla: la cortesía no lleva propina", async () => {
  const { prepararCuenta } = await import("./cuenta.ts");
  assert.equal(prepararCuenta(partidas, null, 10).propinaCentavos, 2933);
  assert.equal(prepararCuenta(partidas, { tipo: "CORTESIA", valor: 0 }, 10).propinaCentavos, 0);
});
