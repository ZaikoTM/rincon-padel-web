/** "Marcar ocupado" con flyer → "Próximos torneos" (Inicio y Torneos). */
import test from "node:test";
import assert from "node:assert/strict";
import { servidor } from "../js/datos/index.js";
import { listarEventosDeCancha } from "../js/servicios/eventos.js";

const ar = (f, h) => new Date(`${f}T${h}:00-03:00`);
const B = (id, inicio, fin, extra = {}) => ({ id, inicio: ar(...inicio.split(" ")).toISOString(), fin: ar(...fin.split(" ")).toISOString(), etiqueta: null, torneo_id: null, imagen_url: null, detalle: null, ...extra });
const con = async (bloqueos, ahora) => {
  const antes = servidor.ocupacion;
  servidor.ocupacion = async () => ({ bloqueos });
  try { return await listarEventosDeCancha(ahora); } finally { servidor.ocupacion = antes; }
};

test("el evento de hoy con flyer sale aunque no esté en la tabla torneos, hasta el cierre", async () => {
  const b = [B(1, "2026-12-22 21:30", "2026-12-23 02:30", { etiqueta: "PadelVi vs TuBazarenLinea - SUMA 13", imagen_url: "/flyer.webp" })];
  const [e] = await con(b, ar("2026-12-22", "13:25"));
  assert.deepEqual([e.titulo, e.fecha, e.desde, e.hasta, e.imagen_url], ["PadelVi vs TuBazarenLinea - SUMA 13", "2026-12-22", 1290, 1590, "/flyer.webp"]);
  assert.equal((await con(b, ar("2026-12-23", "02:00"))).length, 1);
  assert.equal((await con(b, ar("2026-12-23", "02:30"))).length, 0);
});

test("regla general: cualquier evento futuro con flyer, ordenado por fecha; lo privado y lo repetido no", async () => {
  const r = await con([
    B(1, "2027-02-10 18:00", "2027-02-10 22:00", { etiqueta: "Noche de amigos", imagen_url: "/a.webp" }),
    B(2, "2026-12-28 18:00", "2026-12-28 22:00", { etiqueta: "Copa de verano" }),
    B(3, "2026-12-27 18:00", "2026-12-27 22:00", { etiqueta: "Cumpleaños" }),
    B(4, "2026-12-26 18:00", "2026-12-26 22:00"),
    B(5, "2026-12-25 18:00", "2026-12-25 22:00", { etiqueta: "Torneo con cuadro propio", torneo_id: "t1", imagen_url: "/b.webp" }),
  ], ar("2026-12-22", "13:25"));
  assert.deepEqual(r.map((e) => e.titulo), ["Copa de verano", "Noche de amigos"]);
});
