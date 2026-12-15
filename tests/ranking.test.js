import test from "node:test";
import assert from "node:assert/strict";
import { calcularRanking, claveJugador, historialJugador } from "../js/padel/ranking.js";

const t = { id: "t1", nombre: "Open", fecha_inicio: "2026-12-01", es_puntuable: true };
const ins = (id, a, b) => ({ id, torneo_id: "t1", categoria: "7C", jugador1: a, jugador2: b });
const inscripciones = [ins("A", "Juan Pérez", "Luis Gómez"), ins("B", "Pedro Díaz", "Ana Ruiz"), ins("C", "Mario Sosa", "Tito Paz"), ins("D", "Leo Vera", "Nico Ríos"), ins("E", "Zona Uno", "Zona Dos")];
const P = (o) => ({ torneo_id: "t1", categoria: "7C", bye: false, ...o });
const partidos = [
  P({ fase: "zona", pareja1: "A", pareja2: "E", sets: [[6, 1], [6, 1]], ganador: "A" }),
  P({ fase: "llave", ronda: 0, pareja1: "A", pareja2: "D", sets: [[6, 2], [6, 2]], ganador: "A" }),
  P({ fase: "llave", ronda: 0, pareja1: "B", pareja2: "C", sets: [[6, 4], [6, 4]], ganador: "B" }),
  P({ fase: "llave", ronda: 1, pareja1: "A", pareja2: "B", sets: [[4, 6], [6, 3], [10, 8]], ganador: "A" }),
];

test("ranking: puntos por instancia y efectividad", () => {
  const r = calcularRanking({ torneos: [t], inscripciones, partidos })["7C"];
  const de = (n) => r.find((j) => j.nombre === n);
  assert.equal(de("Juan Pérez").puntos, 100);
  assert.equal(de("Juan Pérez").pj, 3);
  assert.equal(de("Juan Pérez").pg, 3);
  assert.equal(de("Ana Ruiz").puntos, 70);
  assert.equal(de("Mario Sosa").puntos, 50);
  assert.equal(de("Zona Uno").puntos, 10);
  assert.equal(r[0].posicion, 1);
  assert.equal(de("Juan Pérez").posicion, de("Luis Gómez").posicion);
});

test("ranking: sin final jugada no da puntos, y los no puntuables no suman", () => {
  const sinFinal = partidos.map((p) => (p.ronda === 1 ? { ...p, sets: null, ganador: null } : p));
  const r1 = calcularRanking({ torneos: [t], inscripciones, partidos: sinFinal })["7C"];
  assert.ok(r1.every((j) => j.puntos === 0));
  const r2 = calcularRanking({ torneos: [{ ...t, es_puntuable: false }], inscripciones, partidos })["7C"];
  assert.ok(r2.every((j) => j.puntos === 0));
});

test("ranking: reconoce al mismo jugador escrito distinto", () => {
  assert.equal(claveJugador("  José  PÉREZ "), claveJugador("jose perez"));
});

test("historial: torneos, partidos con sets desde mi lado y resumen", () => {
  const h = historialJugador({ nombre: "ana  ruiz", torneos: [{ ...t, slug: "open" }], inscripciones, partidos });
  assert.equal(h.torneos.length, 1);
  assert.equal(h.torneos[0].companero, "Pedro Díaz");
  assert.equal(h.torneos[0].instancia, "finalista");
  assert.equal(h.resumen.puntos, 70);
  assert.equal(h.resumen.pj, 2);
  assert.equal(h.resumen.pg, 1);
  const final = h.partidos.find((p) => p.rival === "Juan Pérez y Luis Gómez");
  assert.deepEqual(final.sets, [[6, 4], [3, 6], [8, 10]]);
  assert.equal(final.gano, false);
  assert.equal(historialJugador({ nombre: "Nadie Nunca", torneos: [t], inscripciones, partidos }).torneos.length, 0);
});

test("nivel: campeón con varios partidos es élite; sin torneos es debutante", async () => {
  const { nivelJugador } = await import("../js/padel/ranking.js");
  const lista = calcularRanking({ torneos: [t], inscripciones, partidos })["7C"];
  const n = nivelJugador(lista, claveJugador("Juan Pérez"));
  assert.equal(n.posicion, 1);
  assert.equal(nivelJugador(lista, "nadie").nivel.id, "debutante");
});

test("fichas: aparecen con 0 puntos y se unen con la inscripción aunque el nombre esté al revés", () => {
  const fichas = [
    { id: "f1", nombre: "Valentín", apellido: "Gimenez", categorias: ["8C"] },
    { id: "f2", nombre: "Daiana", apellido: "Segovia", categorias: ["8C", "7D"] },
  ];
  const r = calcularRanking({ torneos: [], inscripciones: [{ id: "i1", torneo_id: "t", categoria: "8C", jugador1: "Gimenez Valentin", jugador2: "Otro Uno" }], partidos: [], fichas });
  assert.equal(r["8C"].length, 2);
  assert.ok(r["8C"].every((j) => j.posicion === null && j.puntos === 0));
  assert.equal(r["8C"].find((j) => j.id === "f1").nombre, "Valentín Gimenez");
  assert.equal(r["7D"][0].nombre, "Daiana Segovia");
  assert.equal(claveJugador("Gimenez Valentín"), claveJugador("valentin gimenez"));
});
