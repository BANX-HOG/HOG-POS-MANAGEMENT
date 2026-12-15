import { test } from "node:test";
import assert from "node:assert/strict";
import { armarCobro, billetesSugeridos } from "./cobro.ts";

test("efectivo con cambio y propina en efectivo", () => {
  const r = armarCobro(13000, { modo: "EFECTIVO", recibidoCentavos: 20000, propinaCentavos: 2000 });
  assert.ok(r.ok);
  assert.equal(r.cambioCentavos, 5000);
  assert.deepEqual(r.pagos.map((p) => [p.metodo, p.montoCentavos, p.propinaCentavos]), [["EFECTIVO", 13000, 2000]]);
});

test("efectivo exacto cuando no se captura lo recibido", () => {
  const r = armarCobro(13000, { modo: "EFECTIVO" });
  assert.ok(r.ok);
  assert.equal(r.cambioCentavos, 0);
  assert.equal(r.pagos[0].recibidoCentavos, 13000);
});

test("efectivo que no alcanza", () => {
  const r = armarCobro(13000, { modo: "EFECTIVO", recibidoCentavos: 10000 });
  assert.equal(r.ok, false);
});

test("efectivo no acepta propina con tarjeta", () => {
  const r = armarCobro(13000, { modo: "EFECTIVO", propinaCentavos: 1000, propinaForma: "TARJETA" });
  assert.equal(r.ok, false);
});

test("tarjeta con propina en la terminal", () => {
  const r = armarCobro(13000, { modo: "TARJETA", propinaCentavos: 1500, referencia: " 123456 " });
  assert.ok(r.ok);
  assert.deepEqual(r.pagos, [
    { metodo: "TARJETA", montoCentavos: 13000, propinaCentavos: 1500, recibidoCentavos: null, cambioCentavos: null, referencia: "123456" },
  ]);
});

test("tarjeta y propina en efectivo: pago en efectivo de $0 con propina", () => {
  const r = armarCobro(13000, { modo: "TARJETA", propinaCentavos: 2000, propinaForma: "EFECTIVO" });
  assert.ok(r.ok);
  assert.equal(r.pagos.length, 2);
  assert.deepEqual([r.pagos[1].metodo, r.pagos[1].montoCentavos, r.pagos[1].propinaCentavos], ["EFECTIVO", 0, 2000]);
});

test("dividido entre efectivo y tarjeta", () => {
  const r = armarCobro(26000, { modo: "DIVIDIDO", enEfectivoCentavos: 10000, recibidoCentavos: 20000, propinaCentavos: 3000, propinaForma: "TARJETA" });
  assert.ok(r.ok);
  assert.equal(r.cambioCentavos, 10000);
  assert.deepEqual(r.pagos.map((p) => [p.metodo, p.montoCentavos, p.propinaCentavos]), [["EFECTIVO", 10000, 0], ["TARJETA", 16000, 3000]]);
});

test("dividido exige una parte en efectivo menor que el total", () => {
  assert.equal(armarCobro(26000, { modo: "DIVIDIDO", enEfectivoCentavos: 26000 }).ok, false);
  assert.equal(armarCobro(26000, { modo: "DIVIDIDO" }).ok, false);
});

test("venta en cero no genera pagos", () => {
  const r = armarCobro(0, { modo: "EFECTIVO" });
  assert.ok(r.ok);
  assert.equal(r.pagos.length, 0);
});

test("billetes sugeridos", () => {
  assert.deepEqual(billetesSugeridos(13000), [13000, 15000, 20000, 50000]);
  assert.deepEqual(billetesSugeridos(20000), [20000, 50000, 100000]);
});
