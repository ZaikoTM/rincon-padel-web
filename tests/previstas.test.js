import test from "node:test";
import assert from "node:assert/strict";
import * as A from "../js/servicios/alumnos.js";

test("próximas clases del plan: agregar, corregir y sacar sin tocar las demás", () => {
  let l = A.conClasePrevista(A.clasesPrevistas({}), { titulo: " Clase 3 ", trabajar: "Rulo" });
  l = A.conClasePrevista(l, { titulo: "Clase 4", trabajar: "" });
  assert.deepEqual(l[0], { titulo: "Clase 3", trabajar: "Rulo" });
  const corregida = A.conClasePrevista(l, { titulo: "Clase 3", trabajar: "Rulo y víbora" }, 0);
  assert.equal(corregida.length, 2);
  assert.equal(corregida[0].trabajar, "Rulo y víbora");
  assert.equal(l[0].trabajar, "Rulo");
  assert.deepEqual(A.sinClasePrevista(corregida, 0).map((c) => c.titulo), ["Clase 4"]);
  assert.equal(A.textoDeClasePrevista(corregida[0]), "Clase 3\nRulo y víbora");
  assert.throws(() => A.conClasePrevista(l, { titulo: " " }), /título/);
});
test("un plan viejo, sin la columna, no rompe la ficha", () => assert.deepEqual(A.clasesPrevistas({ clases: null }), []));
