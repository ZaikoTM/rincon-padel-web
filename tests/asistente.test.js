import test from "node:test";
import assert from "node:assert/strict";
import { responder } from "../js/asistente.js";

test("asistente: encuentra respuestas del club", () => {
  assert.match(responder("cuanto sale la cancha?").r, /\$20\.000/);
  assert.match(responder("que pasa si llueve").r, /lluvia/);
  assert.match(responder("tienen parrilla?").r, /parrilla/);
  assert.match(responder("donde queda el club").r, /Buenos Aires y Cinto/);
  assert.match(responder("quiero hacer un cumpleaños").r, /cumpleaños/);
  assert.match(responder("dan clases para chicos?").r, /Profe Augusto/);
});

test("asistente: si no sabe devuelve null", () => {
  assert.equal(responder("cuál es la capital de Francia"), null);
  assert.equal(responder(""), null);
  assert.ok(responder("hola").saludo);
});
