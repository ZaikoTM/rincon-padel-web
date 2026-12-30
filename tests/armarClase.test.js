import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { armarClase, candidatos, motivo, nivelDe, publicoDe, repasar, tituloClase, totalMin, yaVistos } from "../js/padel/armarClase.js";
import { limpiarClaseGuardada } from "../js/servicios/clasesGuardadas.js";

const e = (id, tipo, nivel, golpe = null, publico = "adultos") => ({ id, nombre: id, tipo, nivel, golpe, publico });
const BIB = [e("c1", "calor", "Intermedio"), e("c2", "calor", "Principiante"), e("cn", "calor", "Principiante", null, "ninos"),
  e("volea", "golpes", "Intermedio", "volea"), e("volea2", "golpes", "Intermedio", "volea"), e("reves", "golpes", "Intermedio", "reves"), e("remate", "golpes", "Avanzado", "remate"),
  e("j1", "jugadas", "Intermedio"), e("j2", "jugadas", "Avanzado"), e("p1", "juegos", "Intermedio"), e("p2", "juegos", "Avanzado")];
const ids = (l) => l.map((x) => x.id);

test("la clase suma los minutos pedidos, en orden y sin repetir", () => {
  for (const m of [45, 60, 90, 120]) {
    const c = armarClase(BIB, m, { publico: "adultos", nivel: "Intermedio" });
    assert.equal(totalMin(c), m);
    assert.equal(new Set(ids(c)).size, c.length);
    assert.equal(c[0].parte, "Entrada en calor");
    assert.equal(c.at(-1).parte, "Juegos y partidos");
  }
});
test("respeta el nivel, lo que se quiere trabajar y no mezcla niños con adultos", () => {
  const c = ids(armarClase(BIB, 60, { publico: "adultos", nivel: "Intermedio", golpes: ["volea", "reves"] }));
  assert.ok(c.includes("reves") && c.some((x) => x.startsWith("volea")) && !c.includes("cn"));
  assert.deepEqual(ids(armarClase(BIB, 60, { publico: "ninos" })), ["cn"]);
  assert.equal(ids(candidatos(BIB, "calor", { publico: "adultos", nivel: "Principiante" }))[0], "c2");
});
test("proponer otra cambia los ejercicios si hay con qué", () => {
  const p = { publico: "adultos", nivel: "Intermedio" }, a = ids(armarClase(BIB, 45, p)), b = ids(armarClase(BIB, 45, p, a));
  assert.ok(b.every((x) => !a.includes(x)));
});
test("lo flojo aparece hasta que sale bien", () => {
  const s = [{ semana: "2026-12-21", ejercicios: [{ id: "reves", hecho: true, puntaje: 4 }, { id: "volea", hecho: true, puntaje: 3 }, { id: "j1", hecho: false }], evaluacion: { globo: 3, remate: 8 }, cierre: { mejorar: "Llegar antes" } }];
  const r = repasar(s, BIB);
  assert.deepEqual(r.ejercicios.map((x) => x.ejercicio.id), ["volea", "reves", "j1"]);
  assert.deepEqual([r.golpes.map((g) => g.golpe), r.mejorar], [["globo"], "Llegar antes"]);
  const luego = repasar([{ semana: "2026-12-28", ejercicios: [{ id: "volea", hecho: true, puntaje: 8 }, { id: "j1", hecho: true }], evaluacion: { globo: 6 } }, ...s], BIB);
  assert.deepEqual(luego.ejercicios.map((x) => x.ejercicio.id), ["reves"]);
  assert.equal(luego.golpes.length, 0);
  assert.equal(repasar([{ semana: "2026-12-28", ejercicios: [{ id: "reves", hecho: false }] }, ...s], BIB).ejercicios.find((x) => x.ejercicio.id === "reves").puntaje, 4);
});
test("lo flojo entra en la próxima clase aunque sea reciente, y dice por qué", () => {
  const s = [{ semana: "2026-12-21", ejercicios: [{ id: "remate", hecho: true, puntaje: 3 }, { id: "volea", hecho: true, puntaje: 9 }] }], repaso = repasar(s, BIB), vistos = yaVistos(s);
  const c = ids(armarClase(BIB, 60, { publico: "adultos", nivel: "Intermedio", repaso, vistos }));
  assert.ok(c.includes("remate") && !c.includes("volea"));
  assert.equal(motivo(BIB.find((x) => x.id === "remate"), { repaso }), "Quedó flojo: 3/10");
});
test("no propone lo que necesita más alumnos, y si sobran va más abajo", () => {
  const b = [{ ...e("cuatro", "juegos", "Intermedio"), personas_min: 4, personas_max: 4 }, { ...e("uno", "juegos", "Intermedio"), personas_min: 1, personas_max: 2 }, { ...e("todos", "juegos", "Intermedio"), personas_min: 1, personas_max: null }];
  assert.deepEqual(ids(candidatos(b, "juegos", { cuantos: 1 })), ["todos", "uno"]);
  assert.deepEqual(ids(candidatos(b, "juegos", { cuantos: 4 })), ["cuatro", "todos", "uno"]);
  assert.equal(motivo(b[0], { cuantos: 2 }), "Faltan alumnos: es para 4 alumnos");
});
test("nivel, público y título salen solos", () => {
  assert.deepEqual([nivelDe("Inicial"), nivelDe("Competencia"), nivelDe(null)], ["Principiante", "Avanzado", ""]);
  assert.deepEqual([publicoDe(["Niños avanzados"]), publicoDe([undefined, "Martes"])], ["ninos", "adultos"]);
  const n = (k) => k.toUpperCase();
  assert.deepEqual([tituloClase([], n), tituloClase(["a"], n), tituloClase(["a", "b", "c"], n)], ["Clase completa", "Clase de a", "Clase de a, b y c"]);
});
test("Mis clases no guarda puntajes ni comentarios de un alumno, y es privada", () => {
  assert.deepEqual(limpiarClaseGuardada({ titulo: " A ", ejercicios: [{ id: "x", parte: "Golpes", min: "10", hecho: true, puntaje: 3, nota: "le cuesta" }], cierre: { dijo: "x" } }), { titulo: "A", trabajar: "", ejercicios: [{ id: "x", parte: "Golpes", min: 10 }], publico: null, nivel: null });
  assert.throws(() => limpiarClaseGuardada({ titulo: "A", ejercicios: [] }), /ejercicio/);
  const sql = readFileSync(new URL("../supabase/migrations/20261230070000_clases_guardadas.sql", import.meta.url), "utf8");
  assert.match(sql, /enable row level security/);
  assert.match(sql, /revoke all on public\.clases_guardadas from anon/);
  assert.match(sql, /using \(public\.es_admin\(\)\) with check \(public\.es_admin\(\)\)/);
});
