import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { ejerciciosDeClase, espejar, filtrarEjercicios, idYoutube, limpiarCierre, limpiarElegidos, limpiarEsquema, personas, porNivel, renglones, svgCancha, tipoDe } from "../js/padel/ejercicios.js";
import { conClasePrevista } from "../js/servicios/alumnos.js";

const raiz = new URL("../", import.meta.url), leer = (r) => readFileSync(new URL(r, raiz), "utf8");

test("solo se aceptan videos de YouTube", () => {
  for (const u of ["https://www.youtube.com/watch?v=3EbUciqLYHI", "https://youtu.be/3EbUciqLYHI?t=4", "https://m.youtube.com/shorts/3EbUciqLYHI"]) assert.equal(idYoutube(u), "3EbUciqLYHI");
  for (const u of ["", "hola", "javascript:alert(1)", "https://youtube.com.malo.com/watch?v=3EbUciqLYHI", "https://www.youtube.com/@canal"]) assert.equal(idYoutube(u), null);
});
test("el dibujo descarta lo que no conoce y no deja pasar código", () => {
  const e = limpiarEsquema([{ t: "alumno", x: '"><script>', y: 500 }, { t: "raro", x: 1, y: 1 }, { t: "golpe", x: 1, y: 2, x2: 3, y2: 4 }]);
  assert.deepEqual(e, [{ t: "alumno", x: 0, y: 200 }, { t: "golpe", x: 1, y: 2, x2: 3, y2: 4 }]);
  assert.doesNotMatch(svgCancha([{ t: "alumno", x: '"><script>', y: 1 }], '"><script>'), /<script/);
  assert.deepEqual(renglones(" a \n\n b"), ["a", "b"]);
});
test("los ejercicios de la clase siguen el orden y saltean los borrados", () => {
  const bib = [{ id: "a", nombre: "A" }, { id: "b", nombre: "B" }];
  assert.deepEqual(ejerciciosDeClase({ ejercicios: [{ id: "b", parte: "Cierre", min: 10 }, { id: "x" }, { id: "a" }] }, bib).map((x) => x.ejercicio.nombre), ["B", "A"]);
  assert.deepEqual(ejerciciosDeClase({}, bib), []);
  assert.equal(conClasePrevista([], { titulo: "Clase", ejercicios: [{ id: "a" }] })[0].ejercicios.length, 1);
});
test("los ejercicios y sus videos son privados y no salen del panel", () => {
  const sql = leer("supabase/migrations/20261230050000_ejercicios.sql");
  assert.match(sql, /'ejercicios', 'ejercicios', false/);
  assert.match(sql, /as restrictive for all to public/);
  assert.match(sql, /revoke all on public\.ejercicios from anon/);
  assert.doesNotMatch(leer("js/datos/supabase.js"), /from\("ejercicios"\)\.(getPublicUrl|createSignedUrl)/);
  const usan = readdirSync(new URL("js/", raiz), { recursive: true }).map((f) => String(f).replaceAll("\\", "/"))
    .filter((f) => f.endsWith(".js") && !f.includes("vendor") && /from ["'][^"']*\/ejercicios?\.js/.test(leer(`js/${f}`)));
  assert.deepEqual(usan.sort(), ["componentes/ejercicio.js", "componentes/videosProfes.js", "componentes/elegirEjercicio.js", "padel/armarClase.js", "padel/planes.js", "paginas/admin-alumnos.js", "paginas/admin-armar.js", "paginas/admin-ejercicios.js", "paginas/admin-plan.js", "servicios/alumnos.js", "servicios/clasesGuardadas.js", "servicios/ejercicios.js", "servicios/videosProfes.js"].sort());
});
test("cómo salió cada ejercicio y cierre de la clase: todo opcional", () => {
  assert.deepEqual(limpiarElegidos([{ id: "a", hecho: false, puntaje: "8", nota: " Llovió " }]), [{ id: "a", parte: "", min: null, hecho: false, nota: "Llovió" }]);
  assert.deepEqual(limpiarElegidos([{ id: "a", hecho: true, puntaje: "8" }, { id: "" }]), [{ id: "a", parte: "", min: null, hecho: true, puntaje: 8 }]);
  assert.deepEqual(limpiarElegidos([{ id: "a", puntaje: "0" }]), [{ id: "a", parte: "", min: null }]);
  assert.equal(limpiarCierre({ profe: "0", alumno: "", dijo: " " }), null);
  assert.deepEqual(limpiarCierre({ profe: "8", alumno: "11", mejorar: "Las piernas" }), { profe: 8, mejorar: "Las piernas" });
});
test("para un zurdo la jugada se da vuelta de lado a lado", () => {
  assert.deepEqual(espejar([{ t: "alumno", x: 30, y: 150 }, { t: "golpe", x: 30, y: 140, x2: 80, y2: 40 }]), [{ t: "alumno", x: 70, y: 150 }, { t: "golpe", x: 70, y: 140, x2: 20, y2: 40 }]);
});
test("la biblioteca se filtra por público y nivel", () => {
  const l = [{ id: 1, publico: "ninos", nivel: "Principiante" }, { id: 2, publico: "adultos", nivel: "Avanzado" }, { id: 3 }];
  assert.deepEqual(filtrarEjercicios(l, { publico: "ninos" }).map((x) => x.id), [1, 3]);
  assert.deepEqual(filtrarEjercicios(l, { publico: "", nivel: "Avanzado" }).map((x) => x.id), [2, 3]);
});
test("dice para cuántos alumnos es y se filtra por cantidad", () => {
  const p = (a, b) => ({ personas_min: a, personas_max: b });
  assert.deepEqual([p(1, 1), p(1, 2), p(2, 4), p(4, 4), p(1, null), p(3, null), {}].map(personas), ["1 alumno", "1 o 2 alumnos", "De 2 a 4 alumnos", "4 alumnos", "1 alumno o más", "3 alumnos o más", ""]);
  const l = [{ id: 1, ...p(1, 2) }, { id: 2, ...p(3, null) }, { id: 3 }];
  assert.deepEqual(filtrarEjercicios(l, { cuantos: "2" }).map((x) => x.id), [1, 3]);
  assert.deepEqual(filtrarEjercicios(l, { cuantos: "6" }).map((x) => x.id), [2, 3]);
});
test("cada ejercicio cae en un momento de la clase y en su nivel", () => {
  assert.deepEqual([{ tipo: "juegos", golpe: "volea" }, { golpe: "volea" }, {}, { tipo: "raro" }].map(tipoDe), ["juegos", "golpes", "jugadas", "jugadas"]);
  assert.deepEqual(porNivel([{ id: 1, nivel: "Avanzado" }, { id: 2 }, { id: 3, nivel: "Principiante" }]).map((g) => [g.nivel, g.ejercicios[0].id]), [["Principiante", 3], ["Avanzado", 1], ["Para todos los niveles", 2]]);
});
