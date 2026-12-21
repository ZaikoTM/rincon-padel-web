import test from "node:test";
import assert from "node:assert/strict";
import { INICIO_COBROS, cobroEnRango, rangoDe } from "../js/padel/periodos.js";
import { resumirCaja } from "../js/servicios/caja.js";

const fechas = (st, hoy) => { const r = rangoDe(st, hoy); return [r.desde, r.hasta]; };

test("cada período toma las fechas correctas", () => {
  const hoy = "2027-02-10"; // miércoles
  assert.deepEqual(fechas({ modo: "dia", ancla: hoy }, hoy), [hoy, hoy]);
  assert.deepEqual(fechas({ modo: "semana", ancla: "2027-02-14" }, hoy), ["2027-02-08", "2027-02-14"]);
  assert.deepEqual(fechas({ modo: "4sem" }, hoy), ["2027-01-18", "2027-02-14"]);
  assert.deepEqual(fechas({ modo: "mes", ancla: hoy }, hoy), ["2027-02-01", "2027-02-28"]);
  assert.equal(rangoDe({ modo: "historico" }, hoy).desde, INICIO_COBROS);
});

test("nada cuenta ni se puede navegar antes del día de inicio", () => {
  const hoy = "2026-12-22";
  for (const modo of ["semana", "4sem", "mes"]) assert.equal(rangoDe({ modo, ancla: hoy }, hoy).desde, INICIO_COBROS);
  assert.equal(rangoDe({ modo: "mes", ancla: hoy }, hoy).anterior, null);
  assert.equal(rangoDe({ modo: "dia", ancla: hoy }, hoy).anterior, INICIO_COBROS);
  assert.equal(rangoDe({ modo: "dia", ancla: INICIO_COBROS }, hoy).anterior, null);
  assert.equal(rangoDe({ modo: "mes", ancla: "2027-01-05" }, "2027-01-05").anterior, "2026-12-31");
});

test("el pack del mes de inicio cuenta aunque su fecha sea el 1º", () => {
  const r = rangoDe({ modo: "mes", ancla: "2026-12-22" }, "2026-12-22");
  assert.equal(cobroEnRango({ concepto: "pack", fecha: "2026-12-01" }, r), true);
  assert.equal(cobroEnRango({ concepto: "clase", fecha: "2026-12-20" }, r), false);
  assert.equal(cobroEnRango({ concepto: "pack", fecha: "2026-11-01" }, r), false);
  assert.equal(cobroEnRango({ concepto: "pack", fecha: "2026-12-01" }, { desde: "2026-12-22", hasta: "2026-12-31" }), false);
});

test("la caja junta turnos y clases, y lo que falta cobrar suma hasta hoy", () => {
  const turno = (inicio, extra) => ({ inicio, estado: "confirmada", canal: "web", precio_total: 20000, sena: 10000, sena_pagada: true, saldo_cobrado: false, ...extra });
  const c = resumirCaja([
    turno("2026-12-22T03:30:00Z", { saldo_cobrado: true, saldo_pagos: { efectivo: 10000 } }), // 00:30: cuenta para el 21
    turno("2026-12-22T22:00:00Z"),
    turno("2026-12-25T22:00:00Z"), // futuro: solo la seña
    turno("2026-12-21T22:00:00Z", { estado: "ausente" }),
  ], [{ concepto: "clase", fecha: "2026-12-22", monto: 8000, cobrado: true }, { concepto: "clase", fecha: "2026-12-22", monto: 5000, cobrado: false }], "2026-12-22");
  assert.equal(c.turnos.cobrado, 50000);
  assert.equal(c.turnos.pendiente, 10000);
  assert.equal(c.cobrado, 58000);
  assert.equal(c.pendiente, 15000);
  assert.deepEqual(c.dias.map((d) => [d.dia, d.turnos + d.clases]), [["2026-12-25", 10000], ["2026-12-22", 18000], ["2026-12-21", 30000]]);
  assert.equal(c.dias.reduce((s, d) => s + d.turnos + d.clases, 0), c.cobrado);
});
