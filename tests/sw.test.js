/** El panel tiene que poder abrir sin internet: todo archivo que usa tiene que estar en la lista PANEL de sw.js. */
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join, posix } from "node:path";
import { fileURLToPath } from "node:url";

const raiz = join(dirname(fileURLToPath(import.meta.url)), "..");
const PAGINAS = ["index.html", "admin.html", "login.html", "offline.html"];
// Solo hacen falta para subir fotos, y eso necesita internet.
const SIN_COPIA = new Set(["/js/vendor/heic-to.js"]);

/** Todos los archivos que usan estas páginas, siguiendo los import (también los que se cargan al tocar algo). */
export function archivosDe(paginas) {
  const vistos = new Set();
  const seguir = (ruta) => {
    if (vistos.has(ruta) || SIN_COPIA.has(ruta)) return;
    assert.ok(existsSync(join(raiz, ruta)), `no existe ${ruta}`);
    vistos.add(ruta);
    if (!ruta.endsWith(".js") || ruta.includes("/vendor/")) return;
    const codigo = readFileSync(join(raiz, ruta), "utf8");
    for (const m of codigo.matchAll(/(?:from\s*|import\s*\(\s*|import\s+|cargar\(\s*)["'](\.{1,2}\/[^"']+\.js)["']/g)) seguir(posix.join(posix.dirname(ruta), m[1]));
  };
  for (const p of paginas) {
    vistos.add("/" + p);
    const html = readFileSync(join(raiz, p), "utf8");
    for (const m of html.matchAll(/(?:<script[^>]*src|<link rel="stylesheet" href)="((?:js|css)\/[^"]+)"/g)) seguir("/" + m[1]);
  }
  return [...vistos].sort();
}

const lista = readFileSync(join(raiz, "sw.js"), "utf8").match(/const PANEL = \[([\s\S]*?)\];/)[1];
const enLista = [...lista.matchAll(/"([^"]+)"/g)].map((m) => m[1]);

if (process.argv.includes("--lista")) console.log(archivosDe(PAGINAS).map((x) => `  "${x}",`).join("\n"));

test("sw.js guarda todos los archivos del panel (para rehacer la lista: node tests/sw.test.js --lista)", () => {
  assert.deepEqual(archivosDe(PAGINAS).filter((x) => !enLista.includes(x)), []);
});
test("sw.js no pide archivos que no existen (si falta uno, la app no se instala)", () => {
  assert.deepEqual(enLista.filter((x) => !existsSync(join(raiz, x))), []);
});
