/** El encabezado se dibuja aparte (js/cabecera.js) para que no parpadee: que esté en todas las páginas y con los mismos íconos y links. */
import test from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { ICONOS } from "../js/componentes/iconos.js";
import { CLUB } from "../js/config.js";

const raiz = join(dirname(fileURLToPath(import.meta.url)), "..");
const cabecera = readFileSync(join(raiz, "js/cabecera.js"), "utf8");

test("todas las páginas con encabezado cargan cabecera.js pegado a su lugar", () => {
  const faltan = readdirSync(raiz).filter((f) => f.endsWith(".html")).filter((f) => {
    const h = readFileSync(join(raiz, f), "utf8");
    return h.includes('<div id="header"></div>') && !h.includes('<div id="header"></div><script src="js/cabecera.js"></script>');
  });
  assert.deepEqual(faltan, []);
});
test("cabecera.js usa los mismos íconos e Instagram que el resto de la web", () => {
  for (const k of ["inicio", "turnos", "torneos", "ranking", "clases", "cantina", "club", "foto", "instagram"]) {
    const dibujo = ICONOS[k].match(/<svg[^>]*>(.*)<\/svg>/)[1];
    assert.ok(cabecera.includes(`${k}: icono('${dibujo}')`), k);
  }
  assert.ok(cabecera.includes(CLUB.instagram));
});
test("los links del encabezado existen", () => {
  for (const m of cabecera.matchAll(/href: "([^"]+)"/g)) assert.ok(existsSync(join(raiz, m[1])), m[1]);
});
