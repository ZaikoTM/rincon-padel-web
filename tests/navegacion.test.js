/** "Atrás" cierra la ventana abierta y no se va de la página; con todo cerrado, un solo toque alcanza para volver. */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

let pila, pos, alVolver;
const irA = (n) => { if (n < 0) { pos = -1; return; } pos = n; alVolver(); };
globalThis.location = { pathname: "/turnos.html" };
globalThis.history = {
  get state() { return pila[pos]; },
  replaceState(s) { pila[pos] = s; },
  pushState(s) { pila = [...pila.slice(0, pos + 1), s]; pos++; },
  back() { irA(pos - 1); },
};
globalThis.addEventListener = (tipo, f) => { if (tipo === "popstate") alVolver = f; };
const { alAbrirVentana } = await import("../js/atras.js");
const abrir = () => {
  const v = { abierta: true };
  let olvidar = () => {};
  v.cerrar = () => { olvidar(); v.abierta = false; };
  olvidar = alAbrirVentana(v.cerrar);
  return v;
};
const empezar = () => { pila = [null]; pos = 0; };

test("Atrás cierra la ventana y queda en la página", () => {
  empezar();
  const v = abrir();
  history.back();
  assert.equal(v.abierta, false);
  assert.equal(pos, 0);
  history.back();
  assert.equal(pos, -1); // recién ahora sale
});
test("cerrada con la ✕, un solo Atrás sale de la página, aunque se abran varias", () => {
  empezar();
  for (let i = 0; i < 3; i++) abrir().cerrar();
  assert.equal(pila.length, 2);
  history.back();
  assert.equal(pos, -1);
});
test("dos ventanas encimadas se cierran de a una", () => {
  empezar();
  const a = abrir(), b = abrir();
  history.back();
  assert.deepEqual([a.abierta, b.abierta], [true, false]);
  history.back();
  assert.deepEqual([a.abierta, pos], [false, 0]);
});
test("al abrir Turnos y Clases la página no se corre sola hacia abajo", () => {
  for (const f of ["turnos", "clases"]) assert.ok(!readFileSync(new URL(`../js/paginas/${f}.js`, import.meta.url), "utf8").includes("scrollIntoView"), f);
});
