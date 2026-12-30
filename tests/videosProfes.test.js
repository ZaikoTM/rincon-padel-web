import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { guardarVideo, porTema, videosDeEjercicio } from "../js/servicios/videosProfes.js";

const YT = "https://www.youtube.com/watch?v=", a = { id: "a", golpe: "globo", video_url: YT + "AEWRZHSw7uA" }, b = { id: "b", golpe: "globo", video_url: YT + "NytBSoV-AS4" }, c = { id: "c", golpe: "raro", video_url: YT + "LCJKrkvvEPY" };

test("los videos se juntan por tema y ninguno se pierde", () => {
  assert.deepEqual(porTema([c, a, b]).map((g) => [g.nombre, g.videos.map((v) => v.id)]), [["Globo", ["a", "b"]], ["Otros temas", ["c"]]]);
});
test("un ejercicio muestra primero su propio video y después los del mismo golpe", () => {
  assert.deepEqual(videosDeEjercicio({ golpe: "globo", video_url: "https://youtu.be/NytBSoV-AS4" }, [a, b, c]).map((v) => v.id), ["b", "a"]);
  assert.deepEqual(videosDeEjercicio({ golpe: null, video_url: null }, [a, b, c]), []);
});
test("solo se guardan enlaces de YouTube con título", () => {
  assert.throws(() => guardarVideo({ titulo: "X", video_url: "https://otro.com/v" }), /YouTube/);
  assert.throws(() => guardarVideo({ titulo: " ", video_url: a.video_url }), /título/);
});
test("los videos y las notas del profe son privados", () => {
  const sql = readFileSync(new URL("../supabase/migrations/20261230060000_videos_profes.sql", import.meta.url), "utf8");
  assert.match(sql, /enable row level security/);
  assert.match(sql, /revoke all on public\.videos_profes from anon/);
  assert.match(sql, /using \(public\.es_admin\(\)\) with check \(public\.es_admin\(\)\)/);
});
