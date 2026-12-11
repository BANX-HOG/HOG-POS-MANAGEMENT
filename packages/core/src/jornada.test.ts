import { test } from "node:test";
import assert from "node:assert/strict";
import { calcularSemana, jornadaSemanalMaxima, topeExtraSemanal } from "./jornada.ts";

const dia = (fecha: string, horas: number, horasOrdinarias = 8) => ({ fecha, horas, horasOrdinarias });

test("calendario de la reforma", () => {
  assert.equal(jornadaSemanalMaxima(2027), 46);
  assert.equal(jornadaSemanalMaxima(2031), 40);
  assert.equal(topeExtraSemanal(2027), 9);
  assert.equal(topeExtraSemanal(2030), 12);
});

test("semana sin horas extra", () => {
  const r = calcularSemana([dia("2027-01-04", 8), dia("2027-01-05", 7)], { anio: 2027 });
  assert.deepEqual(r, { ordinarias: 15, dobles: 0, triples: 0, alertas: [] });
});

test("extra dentro del tope se paga al doble", () => {
  const r = calcularSemana([dia("2027-01-04", 10), dia("2027-01-05", 11)], { anio: 2027 });
  assert.equal(r.dobles, 5);
  assert.equal(r.triples, 0);
});

test("excedente del tope semanal se paga al triple", () => {
  const dias = ["04", "05", "06"].map((d) => dia(`2027-01-${d}`, 12));
  const r = calcularSemana(dias, { anio: 2027 });
  assert.equal(r.dobles, 9);
  assert.equal(r.triples, 3);
});

test("más de 4 h extra en un día: el excedente va al triple", () => {
  const r = calcularSemana([dia("2027-01-04", 13)], { anio: 2027 });
  assert.equal(r.dobles, 4);
  assert.equal(r.triples, 1);
  assert.ok(r.alertas.some((a) => a.includes("12 horas")));
});

test("menor de edad: toda hora extra genera alerta", () => {
  const r = calcularSemana([dia("2027-01-04", 9)], { anio: 2027, menorDeEdad: true });
  assert.equal(r.dobles, 0);
  assert.equal(r.triples, 1);
  assert.equal(r.alertas.length, 1);
});
