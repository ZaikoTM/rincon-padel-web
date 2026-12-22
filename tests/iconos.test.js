/** Los emojis que se escriben en el código se dibujan con assets/fuentes/iconos.woff2: ninguno tiene que quedar afuera. */
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const raiz = join(dirname(fileURLToPath(import.meta.url)), "..");
const css = readFileSync(join(raiz, "css/base.css"), "utf8");
const rangos = css.match(/"RP Iconos"[\s\S]*?unicode-range: ([^;]+);/)[1].split(",").map((r) => r.trim().slice(2).split("-").map((x) => parseInt(x, 16)));
const cubierto = (n) => rangos.some(([a, b = a]) => n >= a && n <= b);
const archivos = readdirSync(raiz, { recursive: true }).map(String)
  .filter((f) => /^(js[\\/].*\.js|[^\\/]+\.html)$/.test(f) && !/vendor/.test(f));

test("todos los emojis tienen su ícono (cómo sumar uno: herramientas/iconos/hacer-iconos.py)", () => {
  const faltan = new Set();
  // 2B1C es un cuadrado de texto; las banderas quedan como emoji.
  for (const f of archivos) for (const [c] of readFileSync(join(raiz, f), "utf8").matchAll(/\p{Emoji_Presentation}|\p{Extended_Pictographic}\uFE0F/gu)) if (!cubierto(c.codePointAt(0)) && c !== "⬜") faltan.add(`${c} en ${f}`);
  assert.deepEqual([...faltan], []);
});
test("las tipografías están en el proyecto", () => {
  for (const [, u] of css.matchAll(/url\("\.\.\/([^"]+)"\)/g)) assert.ok(existsSync(join(raiz, u)), u);
});
test("las fotos que usa el inicio existen", () => {
  for (const f of ["index.html", "clases.html", "club.html", "js/config.js"]) for (const [u] of readFileSync(join(raiz, f), "utf8").matchAll(/(?<![\w/])assets\/fotos\/[\w-]+\.\w+/g)) assert.ok(existsSync(join(raiz, u)), `${u} en ${f}`);
});
