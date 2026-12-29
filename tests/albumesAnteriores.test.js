/** Álbumes de torneos anteriores: que exista cada foto y que no sobre ninguna. */
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readdirSync } from "node:fs";
import { ALBUMES_ANTERIORES, fotosDeAlbum } from "../js/albumes-anteriores.js";

test("cada foto de los álbumes existe, en grande y en chica, y no sobran archivos", () => {
  const usadas = ALBUMES_ANTERIORES.flatMap((a) => fotosDeAlbum(a).flatMap((f) => [f.src, f.chica]));
  for (const f of usadas) assert.ok(existsSync(f), f);
  assert.equal(readdirSync("assets/torneos").length, usadas.length);
});
test("cada álbum tiene dirección propia y una portada que existe", () => {
  assert.equal(new Set(ALBUMES_ANTERIORES.map((a) => a.slug)).size, ALBUMES_ANTERIORES.length);
  for (const a of ALBUMES_ANTERIORES) assert.ok(fotosDeAlbum(a)[a.portada - 1], a.slug);
});
