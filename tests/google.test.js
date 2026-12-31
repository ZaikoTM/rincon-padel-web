/** Lo que lee Google: precios iguales a los de la web, datos estructurados válidos y mapa del sitio completo. */
import test from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { TURNOS, enlaceTorneo } from "../js/config.js";
import { paginaTorneo } from "../api/torneo.mjs";

const raiz = join(dirname(fileURLToPath(import.meta.url)), "..");
const leer = (f) => readFileSync(join(raiz, f), "utf8");
const publicas = readdirSync(raiz).filter((f) => f.endsWith(".html") && f !== "torneo.html" && !leer(f).includes('content="noindex"'));

test("los precios escritos en las páginas son los de config.js", () => {
  const h = leer("alquiler-cancha-padel-villaguay.html");
  for (const { precio } of TURNOS.duraciones) {
    assert.ok(h.includes("<strong>$" + precio.toLocaleString("es-AR") + "</strong>"), String(precio));
    for (const f of ["index.html", "alquiler-cancha-padel-villaguay.html"]) assert.ok(leer(f).includes(`"price": ${precio},`), f);
  }
});
test("los datos estructurados son JSON válido", () => {
  for (const f of publicas) for (const m of leer(f).matchAll(/<script type="application\/ld\+json">([\s\S]+?)<\/script>/g)) assert.ok(JSON.parse(m[1])["@type"], f);
});
test("el mapa del sitio tiene todas las páginas públicas y ninguna que no exista", () => {
  const urls = [...leer("sitemap.xml").matchAll(/<loc>https:\/\/rinconpadel\.com\.ar\/([^<]*)<\/loc>/g)].map((m) => m[1] || "index.html");
  assert.deepEqual([...urls].sort(), [...publicas].sort());
  for (const u of urls) assert.ok(existsSync(join(raiz, u)), u);
});
test("cada página pública tiene título, descripción y dirección propia", () => {
  const titulos = publicas.map((f) => leer(f).match(/<title>([^<]+)/)[1]);
  assert.equal(new Set(titulos).size, titulos.length);
  for (const f of publicas) assert.ok(leer(f).includes(`rel="canonical" href="https://rinconpadel.com.ar/${f === "index.html" ? "" : f}"`), f);
});
test("existen todas las fotos que se le muestran a Google y a WhatsApp", () => {
  for (const f of ["sitemap.xml", ...publicas, "torneo.html"]) for (const m of leer(f).matchAll(/https:\/\/rinconpadel\.com\.ar\/(assets\/[^"<]+)/g)) assert.ok(existsSync(join(raiz, m[1])), `${f}: ${m[1]}`);
});
test("el link para compartir un torneo muestra su nombre y su flyer, sin dejar pasar código", () => {
  assert.equal(enlaceTorneo("suma 12"), "https://rinconpadel.com.ar/torneo/suma%2012");
  const h = paginaTorneo('a"</script>', { nombre: '<b>Suma "12"</b>', fecha_inicio: "2026-12-20", afiche_url: "https://x.com/f.jpg" });
  assert.ok(h.includes('og:image" content="https://x.com/f.jpg"') && h.includes("Domingo, 20 de diciembre"));
  assert.ok(!h.includes("<b>") && !h.includes('a"</script>'));
  assert.ok(paginaTorneo("x", null).includes("torneos-de-padel-villaguay.jpg"));
});
test("el ícono que muestra Google está en todas las páginas y nada lo bloquea", () => {
  const ico = readFileSync(join(raiz, "favicon.ico"));
  const medidas = Array.from({ length: ico.readUInt16LE(4) }, (_, i) => ico[6 + i * 16]);
  assert.ok(medidas.includes(48), `favicon.ico tiene ${medidas}`);
  const png = readFileSync(join(raiz, "assets/icons/favicon-192.png"));
  assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [192, 192]);
  const paginas = readdirSync(raiz).filter((f) => f.endsWith(".html"));
  for (const [f, h] of [...paginas.map((f) => [f, leer(f)]), ["api/torneo.mjs", paginaTorneo("x", null)]]) {
    assert.ok(h.includes('<link rel="icon" href="/favicon.ico" sizes="48x48">'), f);
    assert.ok(h.includes('<link rel="icon" href="/assets/icons/favicon-192.png" type="image/png" sizes="192x192">'), f);
  }
  assert.ok(!/Disallow: \/(\s|assets|favicon)/.test(leer("robots.txt")));
});
