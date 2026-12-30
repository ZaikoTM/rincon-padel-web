import test from "node:test";
import assert from "node:assert/strict";
import { EDADES, MODELOS, ETAPAS, armarPlan, clasesParaFicha, minutosDe, siguienteNumero } from "../js/padel/planes.js";
import { totalMin } from "../js/padel/armarClase.js";
import { DIFICULTAD, TIPOS, alcanzan } from "../js/padel/ejercicios.js";
import * as A from "../js/servicios/alumnos.js";

const GOLPES = ["derecha", "reves", "volea", "bandeja", "remate", "saque", "globo", "pared"];
const BIB = ["adultos", "ninos"].flatMap((publico) => DIFICULTAD.flatMap((nivel) => Object.keys(TIPOS).flatMap((tipo) => (tipo === "golpes" ? GOLPES : [null, null, null]).map((golpe, i) => {
  const id = [publico, nivel, tipo, golpe || i].join("-");
  return { id, nombre: id, publico, nivel, tipo, golpe, personas_min: tipo === "juegos" && i === 2 ? 3 : 1, personas_max: 4 };
}))));
const op = (x) => ({ edad: "adultos", nivel: "Intermedio", cantidad: 8, cuantos: 1, minutos: 60, ...x });

test("cada modelo tiene 8 clases completas y su versión de 4", () => {
  for (const niveles of Object.values(MODELOS)) for (const n of DIFICULTAD) {
    const m = niveles[n];
    assert.equal(m.clases.length, 8);
    assert.deepEqual([m.corto.length, m.corto[0], m.corto[3]], [4, 0, 7]);
    for (const c of m.clases) for (const k of ["titulo", "trabajar", "objetivo", "lograr"]) assert.ok(c[k], `${m.titulo}: falta ${k}`);
    for (const c of m.clases) assert.ok(c.golpes.every((g) => A.GOLPES.some(([x]) => x === g)));
    assert.ok(m.objetivos.filter(([x]) => m.corto.includes(x - 1)).length >= 3);
  }
});
test("para toda edad, nivel, cantidad y grupo: suma los minutos y nadie queda corto de alumnos", () => {
  for (const edad of Object.keys(EDADES)) for (const nivel of DIFICULTAD) for (const cantidad of [4, 8]) for (const cuantos of [1, 2, 3, 4, 6]) for (const minutos of minutosDe(edad)) {
    const p = armarPlan(BIB, op({ edad, nivel, cantidad, cuantos, minutos }));
    assert.equal(p.clases.length, cantidad);
    assert.deepEqual([p.clases[0].etapa, p.clases.at(-1).etapa], [0, ETAPAS.length - 1]);
    for (const c of p.clases) {
      assert.equal(totalMin(c.ejercicios), minutos);
      assert.equal(new Set(c.ejercicios.map((x) => x.id)).size, c.ejercicios.length);
      for (const x of c.ejercicios) { const e = BIB.find((b) => b.id === x.id); assert.ok(alcanzan(e, cuantos)); assert.equal(e.publico, EDADES[edad].publico); }
    }
  }
});
test("lo que se pide reforzar entra en las clases del medio y no en la primera ni en la última", () => {
  const con = armarPlan(BIB, op({ reforzar: ["saque"] })), sin = armarPlan(BIB, op());
  const golpes = (c) => c.ejercicios.map((x) => BIB.find((b) => b.id === x.id).golpe);
  assert.ok(con.clases.slice(1, -1).every((c) => golpes(c).includes("saque")));
  assert.deepEqual([con.clases[0].golpes, con.clases[7].golpes], [sin.clases[0].golpes, sin.clases[7].golpes]);
});
test("en la ficha quedan numeradas y conservan objetivo y qué lograr", () => {
  const [c] = clasesParaFicha(armarPlan(BIB, op()), 7), [g] = A.conClasePrevista([], c);
  assert.match(g.titulo, /^Clase 7: /);
  assert.deepEqual([g.objetivo, g.lograr], [c.objetivo, c.lograr]);
  assert.match(A.textoDeClasePrevista(g), /Objetivo: .*\nQué queremos lograr: /);
  assert.equal(siguienteNumero([{ titulo: "Clase 3: revés" }, { titulo: "Clase 6" }, { titulo: "Clase completa" }]), 7);
  assert.equal(siguienteNumero([]), 1);
});
