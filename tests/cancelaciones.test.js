import test from "node:test";
import assert from "node:assert/strict";
import * as C from "../js/padel/cancelaciones.js";
import * as R from "../js/offline/reglas.js";

const id = (n) => `11111111-1111-4111-8111-${String(n).padStart(12, "0")}`;
const fijo = (n, extra = {}) => ({ id: id(n), nombre: `Fijo ${n}`, dia_semana: 2, hora: "19:30:00", duracion_min: 120, desde: "2026-12-01", hasta: null, excepciones: [], activo: true, tipo: "turno", ...extra });
const fila = (f, fecha, motivo, extra = {}) => ({ id: C.idCancelacion({ fijo: true, ref: f }, fecha), tipo: "fijo", fecha, fijo_id: f.id, nombre: f.nombre, clase: false, hora: 1170, duracion_min: 120, motivo, detalle: "", ...extra });
const rango = { desde: "2026-12-21", hasta: "2099-12-31" };

test("un día de lluvia cuenta una sola vez aunque se suspendan varios turnos", () => {
  const a = fijo(1), b = fijo(2);
  const r = C.resumirCancelaciones([
    fila(a, "2026-12-22", "lluvia"), fila(b, "2026-12-22", "lluvia"), { id: C.idDiaLluvia("2026-12-22"), tipo: "dia", fecha: "2026-12-22", motivo: "lluvia", nombre: "" },
    { id: C.idDiaLluvia("2026-12-27"), tipo: "dia", fecha: "2026-12-27", motivo: "lluvia", nombre: "" },
    fila(a, "2026-12-29", "cliente"),
  ], [a, b], rango);
  assert.deepEqual(r.diasLluvia.map((d) => [d.fecha, d.turnos.length]), [["2026-12-27", 0], ["2026-12-22", 2]]);
  assert.equal(r.porLluvia, 2);
  assert.equal(r.horasLluvia, 4);
  assert.equal(r.otros, 1);
  assert.deepEqual(r.clientes, [{ nombre: "Fijo 1", veces: 1 }]);
});

test("los “no viene” viejos cuentan sin motivo, solo desde el inicio del período", () => {
  const a = fijo(1, { excepciones: ["2026-12-15", "2026-12-22", "2026-12-29", "2026-12-23"] }); // el 23 es miércoles: no le toca
  const r = C.resumirCancelaciones([fila(a, "2026-12-29", "lluvia")], [a], rango);
  assert.equal(r.total, 2);
  assert.equal(r.porMotivo.at(-1).cantidad, 1);
  assert.equal(r.evolucion.length, 2);
  assert.equal(r.porMes, false);
});

test("la Agenda muestra los suspendidos con su motivo y si el horario quedó cerrado", () => {
  const f = fijo(1, { excepciones: ["2026-12-22"] });
  const reserva = { id: id(9), estado: "cancelada", inicio: "2026-12-23T03:00:00Z", duracion_min: 90 };
  const otra = { ...reserva, id: id(8) }; // eliminada sin motivo: no se muestra
  const c = fila(f, "2026-12-22", "lluvia");
  const r = C.suspendidosDelDia("2026-12-22", { reservas: [reserva, otra], fijos: [f], bloqueos: [{ id: c.id }], cancelaciones: [c, { id: reserva.id, motivo: "club" }] });
  assert.deepEqual(r.map((x) => [x.fijo, x.desde, x.cerrado, x.baja.motivo]), [[true, 1170, true, "lluvia"], [false, 1440, false, "club"]]);
});

test("el id sale del turno y la fecha", () => {
  const t = { fijo: true, ref: fijo(1) };
  assert.equal(C.idCancelacion(t, "2026-12-22"), C.idCancelacion(t, "2026-12-22"));
  assert.notEqual(C.idCancelacion(t, "2026-12-22"), C.idCancelacion(t, "2026-12-29"));
  assert.match(C.idDiaLluvia("2026-12-22"), /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-8[0-9a-f]{3}-[0-9a-f]{12}$/);
});

test("deshacer un “no viene” sin conexión saca solo esa fecha", () => {
  const o = { accion: "actualizar", tabla: "turnos_fijos", valores: { excepciones: ["2026-12-15"] }, base: { excepciones: ["2026-12-15", "2026-12-22"] } };
  assert.deepEqual(R.decidirActualizar(o, { excepciones: ["2026-12-15", "2026-12-22", "2027-01-05"] }), { subir: { excepciones: ["2026-12-15", "2027-01-05"] } });
  assert.deepEqual(R.decidirActualizar(o, { excepciones: ["2026-12-15"] }), { listo: true });
});

test("si el turno no pudo volver, no se borran su motivo ni el cierre", () => {
  const f = fijo(1), c = C.idCancelacion({ fijo: true, ref: f }, "2026-12-22");
  const vuelve = { n: 1, estado: "conflicto", accion: "actualizar", tabla: "turnos_fijos", id: f.id, valores: { excepciones: [] }, base: { excepciones: ["2026-12-22"] } };
  const motivo = { n: 2, estado: "pendiente", accion: "borrar", tabla: "cancelaciones", id: c, valores: {} };
  const ajeno = { ...motivo, n: 3, id: id(77) };
  const cola = [vuelve, motivo, ajeno];
  assert.equal(R.frenadaPor(motivo, cola), vuelve);
  assert.equal(R.frenadaPor(ajeno, cola), null);
  assert.deepEqual(R.dependientes(vuelve, cola), [motivo]);
});
