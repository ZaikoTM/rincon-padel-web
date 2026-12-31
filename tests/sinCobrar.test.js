import test from "node:test";
import assert from "node:assert/strict";
import { turnosSinCobrar } from "../js/padel/sinCobrar.js";
import { idCobroFijo } from "../js/padel/cobrosFijos.js";

const FIJO = "3f0c9a52-7b1e-4c55-9d20-ab12cd34ef56";
const turno = (id, extra) => ({ id, dia: "2026-12-22", inicio: "2026-12-22T23:00:00Z", fin: "2026-12-23T00:30:00Z", estado: "confirmada", precio_total: 20000, sena: 10000, sena_pagada: false, saldo_cobrado: false, ...extra });
const ver = (op) => turnosSinCobrar({ turnos: [], fijos: [], cobrados: new Map(), dias: ["2026-12-22", "2026-12-29", "2027-01-05"], duraciones: [{ minutos: 90, precio: 20000 }, { minutos: 120, precio: 25000 }], hoy: "2026-12-30", ...op });

test("sin cobrar: los turnos sueltos que faltan, descontando la seña", () => {
  const l = ver({ turnos: [turno("a"), turno("b", { sena_pagada: true }), turno("c", { saldo_cobrado: true }), turno("d", { estado: "ausente" }), turno("e", { estado: "jugada" }), turno("f", { precio_total: 0 })] });
  assert.deepEqual(l.map((t) => [t.ref.id, t.monto]), [["a", 20000], ["b", 10000], ["e", 20000]]);
  assert.deepEqual([l[0].desde, l[0].hasta], [1200, 1290]);
  assert.equal("dia" in l[0].ref, false);
});

test("sin cobrar: cada semana de un turno fijo, desde el 29/12, hasta hoy y si no se cobró ni faltó", () => {
  const fijo = { id: FIJO, nombre: "Horacio", tipo: "turno", dia_semana: 2, hora: "19:30", duracion_min: 120, activo: true };
  assert.deepEqual(ver({ fijos: [fijo] }).map((t) => [t.fecha, t.desde, t.monto]), [["2026-12-29", 1170, 25000]]);
  assert.equal(ver({ fijos: [{ ...fijo, precio: 30000 }] })[0].monto, 30000);
  assert.equal(ver({ fijos: [fijo], cobrados: new Map([[idCobroFijo(FIJO, "2026-12-29"), {}]]) }).length, 0);
  assert.equal(ver({ fijos: [{ ...fijo, excepciones: ["2026-12-29"] }] }).length, 0);
  assert.equal(ver({ fijos: [{ ...fijo, tipo: "clase" }] }).length, 0);
});

test("sin cobrar: primero lo más nuevo", () => {
  const l = ver({ turnos: [turno("viejo"), turno("nuevo", { dia: "2026-12-30", inicio: "2026-12-30T23:00:00Z", fin: "2026-12-31T00:30:00Z" })] });
  assert.deepEqual(l.map((t) => t.ref.id), ["nuevo", "viejo"]);
});
