import { test } from "node:test";
import assert from "node:assert/strict";
import { distanciaMetros, revisarGeocerca } from "./geocerca.ts";

const zocalo = { latitud: 19.4326, longitud: -99.1332 };
const bellasArtes = { latitud: 19.4352, longitud: -99.1412 };

test("distancia entre dos puntos de la CDMX", () => {
  const d = distanciaMetros(zocalo, bellasArtes);
  assert.ok(d > 850 && d < 900, `distancia ${d}`);
});

test("geocerca", () => {
  const sucursal = { ...zocalo, radioM: 100 };
  assert.equal(revisarGeocerca(sucursal, { latitud: 19.4329, longitud: -99.1332 }).estado, "DENTRO");
  assert.equal(revisarGeocerca(sucursal, bellasArtes).estado, "FUERA");
  assert.equal(revisarGeocerca(sucursal, { ...bellasArtes, precisionM: 5000 }).estado, "FUERA");
  assert.equal(revisarGeocerca(null, bellasArtes).estado, "SIN_GEOCERCA");
  assert.equal(revisarGeocerca(sucursal, null).estado, "SIN_UBICACION");
});
