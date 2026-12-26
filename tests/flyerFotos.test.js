/** Textos y link del flyer de fotos (Galería → Flyer para historias). */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { linkAlbum, nombreCorto, fechasTorneo, textosFlyerFotos, textoWhatsAppFotos } from "../js/padel/flyerFotos.js";

const album = { slug: "torneo-principiantes-2026-12-20", nombre: "Torneo Principiantes Libres - Diciembre", fechas: { fecha_inicio: "2026-12-20", fecha_fin: "2026-12-20" } };

test("el link lleva al álbum; sin álbum, a toda la galería", () => {
  assert.equal(linkAlbum(album.slug, "https://x.com"), "https://x.com/fotos/torneo-principiantes-2026-12-20");
  assert.equal(linkAlbum("todo", "https://x.com"), "https://x.com/fotos");
  assert.equal(linkAlbum(album.slug, "", "http://localhost"), "http://localhost/galeria.html?album=torneo-principiantes-2026-12-20");
});
test("los atajos del link existen en vercel.json", () => {
  const { redirects } = JSON.parse(readFileSync(new URL("../vercel.json", import.meta.url), "utf8"));
  const destino = (s) => redirects.find((r) => r.source === s)?.destination;
  assert.deepEqual([destino("/fotos"), destino("/fotos/:album")], ["/galeria.html", "/galeria.html?album=:album"]);
});
test("el nombre no repite la palabra torneo", () => {
  assert.deepEqual([album.nombre, "Americano de Verano", "Torneo"].map(nombreCorto), ["Principiantes Libres · Diciembre", "Americano de Verano", "Torneo"]);
});
test("fechas de uno o varios días", () => {
  assert.equal(fechasTorneo(album.fechas), "Domingo 20 de diciembre");
  assert.equal(fechasTorneo({ fecha_inicio: "2026-12-19", fecha_fin: "2026-12-20" }), "Del 19 al 20 de diciembre");
  assert.equal(fechasTorneo({ fecha_inicio: "2027-01-30", fecha_fin: "2027-02-01" }), "Del 30 de enero al 1 de febrero");
  assert.equal(fechasTorneo({}), "");
});
test("flyer y WhatsApp: el flyer no lleva la dirección, el mensaje sí", () => {
  const t = textosFlyerFotos(album);
  assert.deepEqual(t.titulo, ["YA ESTÁN", "LAS FOTOS", "DEL TORNEO"]);
  assert.doesNotMatch(JSON.stringify(t), /http|html|\.com/);
  const w = textoWhatsAppFotos(album, { link: "https://x.com/fotos/a" });
  assert.ok(w.startsWith("📷 *Ya están las fotos del torneo*\nPrincipiantes Libres · Diciembre\nDomingo 20 de diciembre"));
  assert.ok(w.endsWith("Miralas acá: https://x.com/fotos/a"));
});
