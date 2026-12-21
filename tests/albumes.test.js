import test from "node:test";
import assert from "node:assert/strict";
import { albumesDeFotos } from "../js/padel/albumes.js";

test("fotos agrupadas por torneo: el más nuevo primero, las sueltas al final", () => {
  const f = (src, slug, fecha_inicio) => ({ src, slug, torneo: slug, fechas: slug ? { fecha_inicio } : null });
  const r = albumesDeFotos([f("0", null), f("1", "viejo", "2026-11-01"), f("2", "nuevo", "2026-12-20"), f("3", "viejo", "2026-11-01")]);
  assert.deepEqual(r.map((a) => [a.slug, a.fotos.length]), [["nuevo", 1], ["viejo", 2], ["club", 1]]);
  assert.deepEqual(albumesDeFotos([]), []);
});
