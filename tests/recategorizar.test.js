import test from "node:test";
import assert from "node:assert/strict";
import { planRecategorizar, categoriaEnRama } from "../js/padel/categorias.js";

const ana = { id: "a", categorias: ["8C", "7D"] }, beto = { id: "b", categorias: ["8C"] }, caro = { id: "c", categorias: ["1D"] };
const resumen = (p) => p.cambios.map((c) => [c.jugador.id, c.de, c.a, c.tipo]);

test("recategorizar: sube y baja un escalón sin tocar la otra rama", () => {
  const sube = planRecategorizar([ana], "D", "subir");
  assert.deepEqual(resumen(sube), [["a", "7D", "6D", "ascenso"]]);
  assert.deepEqual(sube.cambios[0].categorias, ["8C", "6D"]);
  assert.deepEqual(resumen(planRecategorizar([ana], "D", "bajar")), [["a", "7D", "8D", "descenso"]]);
});
test("recategorizar: no pasa de 1ª ni baja de 8ª", () => {
  assert.deepEqual(planRecategorizar([caro], "D", "subir"), { cambios: [], sinCambio: [caro] });
  assert.deepEqual(planRecategorizar([beto], "C", "bajar"), { cambios: [], sinCambio: [beto] });
});
test("recategorizar varios a una categoría: ascensos, descensos y los que quedan igual", () => {
  const dani = { id: "d", categorias: ["5C"] }, eva = { id: "e", categorias: ["6C"] };
  const p = planRecategorizar([beto, dani, eva, caro], "C", 6);
  assert.deepEqual(resumen(p), [["b", "8C", "6C", "ascenso"], ["d", "5C", "6C", "descenso"]]);
  assert.deepEqual(p.sinCambio, [eva, caro]);
});
test("categoría en una rama: ignora sumas y fichas sin categoría", () => {
  assert.equal(categoriaEnRama(["S12C", "7C"], "C"), "7C");
  assert.equal(categoriaEnRama(undefined, "C"), null);
});
