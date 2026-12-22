import test from "node:test";
import assert from "node:assert/strict";
import { torneoTerminado, separarTorneos, eventoPasado } from "../js/padel/vigencia.js";

const ar = (f, h) => new Date(`${f}T${h}:00-03:00`);
const T = (inicio, fin = inicio, estado = "inscripcion", extra = {}) => ({ nombre: `${inicio}`, fecha_inicio: inicio, fecha_fin: fin, estado, ...extra });

test("torneo de ayer sin marcar como finalizado: es histórico", () => {
  assert.equal(torneoTerminado(T("2026-12-20"), ar("2026-12-21", "19:42")), true);
});

test("torneo que se estira de madrugada sigue vigente hasta las 06:00", () => {
  const t = T("2026-12-20", "2026-12-20", "en_curso");
  assert.equal(torneoTerminado(t, ar("2026-12-20", "23:59")), false);
  assert.equal(torneoTerminado(t, ar("2026-12-21", "02:30")), false);
  assert.equal(torneoTerminado(t, ar("2026-12-21", "05:59")), false);
  assert.equal(torneoTerminado(t, ar("2026-12-21", "06:00")), true);
});

test("torneo de varios días: cuenta el último día", () => {
  const t = T("2026-12-18", "2026-12-20");
  assert.equal(torneoTerminado(t, ar("2026-12-19", "12:00")), false);
  assert.equal(torneoTerminado(t, ar("2026-12-20", "22:00")), false);
  assert.equal(torneoTerminado(t, ar("2026-12-21", "10:00")), true);
  assert.equal(torneoTerminado({ ...t, fecha_fin: null }, ar("2026-12-19", "10:00")), true);
});

test("inscripción cerrada no alcanza para ser histórico; finalizado a mano sí", () => {
  const ahora = ar("2026-12-21", "12:00");
  assert.equal(torneoTerminado(T("2026-12-27", "2026-12-27", "inscripcion", { cierre_inscripcion: "2026-12-20T12:00:00Z" }), ahora), false);
  assert.equal(torneoTerminado(T("2026-12-21", "2026-12-21", "finalizado"), ahora), true);
});

test("separarTorneos ordena próximos por cercanía e históricos del más nuevo al más viejo", () => {
  const r = separarTorneos([T("2027-01-10"), T("2026-11-01"), T("2026-12-20"), T("2026-12-27")], ar("2026-12-21", "12:00"));
  assert.deepEqual(r.proximos.map((t) => t.nombre), ["2026-12-27", "2027-01-10"]);
  assert.deepEqual(r.historicos.map((t) => t.nombre), ["2026-12-20", "2026-11-01"]);
});

test("evento que termina temprano sigue vigente hasta que termina el día", () => {
  const e = { fecha: "2026-12-22", fecha_fin: null, desde: 600, hasta: 720 };
  assert.equal(eventoPasado(e, ar("2026-12-22", "23:59")), false);
  assert.equal(eventoPasado(e, ar("2026-12-23", "00:00")), true);
});

test("evento: pasa a la hora de fin; todo el día, a la mañana siguiente", () => {
  const cpv = { fecha: "2026-12-19", fecha_fin: null, desde: 1230, hasta: 1590 };
  assert.equal(eventoPasado(cpv, ar("2026-12-20", "01:00")), false);
  assert.equal(eventoPasado(cpv, ar("2026-12-20", "02:30")), true);
  const dia = { fecha: "2026-12-20", fecha_fin: null, desde: null, hasta: null };
  assert.equal(eventoPasado(dia, ar("2026-12-20", "23:00")), false);
  assert.equal(eventoPasado(dia, ar("2026-12-21", "06:00")), true);
});
