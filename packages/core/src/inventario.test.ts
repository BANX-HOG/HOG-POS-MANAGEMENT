import { test } from "node:test";
import assert from "node:assert/strict";
import { alertasExistencia, consumoPorVenta, type ProductoInventario } from "./inventario.ts";
import { corteDeCaja } from "./caja.ts";

const productos = new Map<string, ProductoInventario>([
  ["latte", { id: "latte", tipo: "RECETA", controlaInventario: true }],
  ["cafe", { id: "cafe", tipo: "INSUMO", controlaInventario: true }],
  ["leche", { id: "leche", tipo: "INSUMO", controlaInventario: true }],
  ["galleta", { id: "galleta", tipo: "PRODUCTO", controlaInventario: true }],
  ["masaje", { id: "masaje", tipo: "SERVICIO", controlaInventario: false }],
]);
const recetas = [
  { productoId: "latte", insumoId: "cafe", cantidad: 0.018 },
  { productoId: "latte", insumoId: "leche", cantidad: 0.25 },
];

test("una receta descuenta sus insumos", () => {
  const c = consumoPorVenta([{ productoId: "latte", cantidad: 2 }, { productoId: "galleta", cantidad: 3 }, { productoId: "masaje", cantidad: 1 }], productos, recetas);
  assert.equal(c.get("cafe"), 0.036);
  assert.equal(c.get("leche"), 0.5);
  assert.equal(c.get("galleta"), 3);
  assert.equal(c.has("masaje"), false);
});

test("receta con ciclo falla", () => {
  const ciclo = new Map(productos);
  ciclo.set("a", { id: "a", tipo: "RECETA", controlaInventario: true });
  assert.throws(() => consumoPorVenta([{ productoId: "a", cantidad: 1 }], ciclo, [{ productoId: "a", insumoId: "a", cantidad: 1 }]));
});

test("alerta cuando la existencia llega al mínimo", () => {
  const existencias = new Map([["leche", { cantidad: 1, minimo: 0.5 }], ["cafe", { cantidad: 5, minimo: 1 }]]);
  const alertas = alertasExistencia(existencias, new Map([["leche", 0.5], ["cafe", 0.036]]));
  assert.deepEqual(alertas, [{ productoId: "leche", cantidad: 0.5, minimo: 0.5 }]);
});

test("corte de caja con faltante", () => {
  const r = corteDeCaja(50000, [
    { tipo: "VENTA_EFECTIVO", montoCentavos: 20000 },
    { tipo: "CAMBIO_ENTREGADO", montoCentavos: 860 },
    { tipo: "RETIRO", montoCentavos: 10000 },
  ], 59000);
  assert.equal(r.esperadoCentavos, 59140);
  assert.equal(r.diferenciaCentavos, -140);
});
