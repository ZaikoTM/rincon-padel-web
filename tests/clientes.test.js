import test from "node:test";
import assert from "node:assert/strict";
import { armarClientes } from "../js/padel/clientes.js";

const hoy = "2026-12-21", ahora = "2026-12-21T15:00:00.000Z";
let n = 0;
const r = (nombre, celular, dia, extra = {}) => ({ id: `r${++n}`, tipo: "turno", nombre, celular, inicio: `2026-12-${dia}T22:00:00+00:00`, creada_en: `2026-12-${dia}T10:00:00+00:00`, estado: "confirmada", canal: "web", ...extra });
const armar = (reservas, extra = {}) => armarClientes({ reservas, hoy, ahora, ...extra });

test("une por celular y por nombre cuando falta el celular", () => {
  const l = armar([r("Pérez Juan", "5493455111111", "10"), r("Juan Perez", null, "12", { canal: "admin" }), r("Pérez Juan", "5493455111111", "23")]);
  assert.equal(l.length, 1);
  assert.equal(l[0].turnos, 3);
  assert.equal(l[0].celular, "5493455111111");
  assert.equal(l[0].ultimoTurno, "2026-12-12T22:00:00.000Z");
  assert.equal(l[0].proximoTurno, "2026-12-23T22:00:00.000Z");
  assert.deepEqual([l[0].web, l[0].panel, l[0].otrosNombres.length], [true, true, 0]);
});

test("mismo nombre con dos celulares queda separado, y el que no tiene celular no se adivina", () => {
  assert.equal(armar([r("Pérez Juan", "5493455111111", "10"), r("Pérez Juan", "5493455222222", "11"), r("Pérez Juan", null, "12")]).length, 3);
});

test("misma cuenta y mismo nombre con celular nuevo es la misma persona; si reservó para otro, no", () => {
  const p = { perfil_id: "p1" };
  const l = armar([r("Pérez Juan", "5493455111111", "10", p), r("Pérez Juan", "5493455222222", "11", p), r("Sosa Ana", "5493455333333", "12", p)]);
  assert.equal(l.length, 2);
  assert.equal(l[0].celular, "5493455222222");
});

test("cancelados, ausentes y sin pagar quedan registrados pero no suman turnos; las clases no entran", () => {
  const l = armar([r("Sosa Ana", null, "10", { estado: "cancelada" }), r("Sosa Ana", null, "11", { estado: "expirada" }), r("Sosa Ana", null, "12", { estado: "ausente" }), r("Alumno Uno", null, "12", { tipo: "clase" })]);
  assert.equal(l.length, 1);
  assert.deepEqual([l[0].turnos, l[0].canceladas, l[0].sinPagar, l[0].ausentes], [0, 1, 1, 1]);
});

test("los turnos fijos cuentan las semanas jugadas y muestran el próximo", () => {
  const fijo = { id: "f1", nombre: "Nacho", celular: null, dia_semana: 2, hora: "21:30:00", duracion_min: 90, desde: "2026-12-01", excepciones: ["2026-12-08"], activo: true, tipo: "turno" };
  const [c] = armar([], { fijos: [fijo] });
  assert.deepEqual([c.fijo, c.turnos], [true, 2]); // 1 y 15 (el 8 no vino)
  assert.equal(c.ultimoTurno, "2026-12-16T00:30:00.000Z");
  assert.equal(c.proximoTurno, "2026-12-23T00:30:00.000Z");
  assert.deepEqual(c.origen, { tabla: "turnos_fijos", id: "f1" });
});
