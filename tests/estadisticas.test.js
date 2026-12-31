import test from "node:test";
import assert from "node:assert/strict";
import { estadisticasTorneos, estadisticasReservas } from "../js/padel/estadisticasJugador.js";

test("estadísticas de torneos: sets, games, racha y compañeros", () => {
  const h = {
    torneos: [{ torneo: "Open", puntos: 70, instancia: "final" }, { torneo: "Copa", puntos: 100, instancia: "campeon" }],
    partidos: [
      { jugado: true, gano: true, inicio: "2026-12-01T20:00:00Z", sets: [[6, 2], [6, 3]], companero: "Luis", rival: "A / B" },
      { jugado: true, gano: false, inicio: "2026-12-02T20:00:00Z", sets: [[4, 6], [6, 3], [8, 10]], companero: "Luis", rival: "C / D" },
      { jugado: true, gano: true, inicio: "2026-12-03T20:00:00Z", sets: [[7, 5], [6, 4]], companero: "Tito", rival: "A / B" },
      { jugado: true, gano: true, inicio: "2026-12-04T20:00:00Z", sets: [[6, 0], [6, 0]], companero: "Luis", rival: "E / F" },
      { jugado: false, gano: null, sets: [], companero: "Luis", rival: "G / H" },
    ],
  };
  const e = estadisticasTorneos(h);
  assert.equal(e.pj, 4); assert.equal(e.pg, 3); assert.equal(e.efectividad, 75);
  assert.deepEqual([e.setsG, e.setsP], [7, 2]);
  assert.deepEqual([e.gamesG, e.gamesP], [6 + 6 + 4 + 6 + 7 + 6 + 6 + 6, 2 + 3 + 6 + 3 + 5 + 4]);
  assert.deepEqual(e.racha, { tipo: "ganados", cantidad: 2 });
  assert.equal(e.mejorRacha, 2);
  assert.deepEqual(e.ultimos, ["G", "P", "G", "G"]);
  assert.deepEqual(e.companeros[0], { nombre: "Luis", veces: 3, ganados: 2 });
  assert.deepEqual(e.rivales[0], { nombre: "A / B", veces: 2, ganados: 2 });
  assert.equal(e.puntos, 170); assert.equal(e.mejorResultado.torneo, "Copa");
});

test("estadísticas de torneos vacías", () => {
  const e = estadisticasTorneos({ torneos: [], partidos: [] });
  assert.equal(e.pj, 0); assert.equal(e.efectividad, 0); assert.equal(e.racha, null);
});

test("estadísticas de reservas: turnos, horas y clases", () => {
  const ahora = new Date("2026-12-17T12:00:00Z");
  const r = [
    { tipo: "turno", estado: "jugada", inicio: "2026-12-09T23:30:00Z", duracion_min: 90 }, // mié 20:30 AR
    { tipo: "turno", estado: "confirmada", inicio: "2026-12-16T23:30:00Z", duracion_min: 120 }, // mié 20:30
    { tipo: "turno", estado: "cancelada", inicio: "2026-12-10T23:30:00Z", duracion_min: 90 },
    { tipo: "clase", estado: "confirmada", inicio: "2026-12-15T13:00:00Z", duracion_min: 60 },
    { tipo: "turno", estado: "confirmada", inicio: "2026-12-20T23:30:00Z", duracion_min: 90 },
  ];
  const e = estadisticasReservas(r, ahora);
  assert.equal(e.turnos, 2); assert.equal(e.horas, 3.5); assert.equal(e.clases, 1);
  assert.equal(e.diaFavorito, 3); assert.equal(e.horaFavorita, "20:30"); assert.equal(e.proximos, 1);
});

import { logrosJugador } from "../js/padel/estadisticasJugador.js";
import { historialJugador } from "../js/padel/ranking.js";

test("estadísticas: fases, finales, tie-breaks, remontadas, invicto y logros", () => {
  const h = {
    torneos: [{ torneo: "Copa", puntos: 100, instancia: "campeon" }],
    partidos: [
      { jugado: true, gano: true, torneoId: "t1", categoria: "8C", fase: "zona", inicio: "2026-12-01T20:00:00Z", sets: [[3, 6], [6, 4], [10, 8]], companero: "Luis", rival: "A" },
      { jugado: true, gano: true, torneoId: "t1", categoria: "8C", fase: "zona", inicio: "2026-12-02T20:00:00Z", sets: [[6, 0], [6, 2]], companero: "Luis", rival: "B" },
      { jugado: true, gano: true, torneoId: "t1", categoria: "8C", fase: "llave", esFinal: true, inicio: "2026-12-03T20:00:00Z", sets: [[6, 4], [6, 4]], companero: "Luis", rival: "C" },
      { jugado: true, gano: false, torneoId: "t2", categoria: "8C", fase: "zona", inicio: "2026-12-10T20:00:00Z", sets: [[4, 6], [4, 6]], companero: "Tito", rival: "D" },
    ],
  };
  const t = estadisticasTorneos(h);
  assert.deepEqual(t.zona, { pj: 3, pg: 2, pp: 1 });
  assert.deepEqual(t.llave, { pj: 1, pg: 1, pp: 0 });
  assert.equal(t.finales, 1); assert.equal(t.finalesG, 1);
  assert.deepEqual([t.tbG, t.tbP], [1, 0]);
  assert.equal(t.remontadas, 1); assert.equal(t.setsEnCero, 1); assert.equal(t.dosACero, 2);
  assert.equal(t.invicto, 1); assert.equal(t.titulos, 1); assert.equal(t.mejorRacha, 3); assert.equal(t.peorRacha, 1);
  assert.deepEqual(t.duplaDeOro, { nombre: "Luis", veces: 3 });
  assert.deepEqual(t.forma, ["G", "G", "G", "P"]);
  const l = Object.fromEntries(logrosJugador(t, [{ de: "8C", a: "7C", tipo: "ascenso" }]).map((x) => [x.id, x]));
  for (const id of ["debut", "primera", "racha3", "remontada", "tiebreak", "rosco", "invicto", "final", "campeon", "ascenso"]) assert.ok(l[id].logrado, id);
  assert.equal(l.racha5.logrado, false); assert.equal(l.racha5.actual, 3);
  assert.equal(l.dupla.actual, 3); assert.equal(l.bicampeon.logrado, false);
  assert.equal(logrosJugador(estadisticasTorneos({ torneos: [], partidos: [] })).filter((x) => x.logrado).length, 0);
  assert.equal(logrosJugador(t, [{ de: "7C", a: "8C", tipo: "descenso" }]).find((x) => x.id === "ascenso").logrado, false);
});

test("historial: marca fase y final de la llave", () => {
  const torneos = [{ id: "t", nombre: "Open", slug: "open", fecha_inicio: "2026-12-01" }];
  const inscripciones = [
    { id: "a", torneo_id: "t", categoria: "8C", jugador1: "Pérez Juan", jugador2: "Gómez Luis" },
    { id: "b", torneo_id: "t", categoria: "8C", jugador1: "X Uno", jugador2: "Y Dos" },
  ];
  const partidos = [
    { id: 1, torneo_id: "t", categoria: "8C", fase: "zona", pareja1: "a", pareja2: "b", ganador: "a", sets: [[6, 1], [6, 1]] },
    { id: 2, torneo_id: "t", categoria: "8C", fase: "llave", ronda: 1, ronda_nombre: "Semifinal", pareja1: "a", pareja2: "b", ganador: "a", sets: [[6, 1], [6, 1]] },
    { id: 3, torneo_id: "t", categoria: "8C", fase: "llave", ronda: 2, ronda_nombre: "Final", pareja1: "b", pareja2: "a", ganador: "b", sets: [[6, 1], [6, 1]] },
  ];
  const h = historialJugador({ nombre: "Juan Perez", torneos, inscripciones, partidos });
  const por = Object.fromEntries(h.partidos.map((p) => [p.id, p]));
  assert.equal(por[1].fase, "zona"); assert.equal(por[1].esFinal, false);
  assert.equal(por[2].esFinal, false); assert.equal(por[3].esFinal, true); assert.equal(por[3].gano, false);
  const t = estadisticasTorneos(h);
  assert.equal(t.finales, 1); assert.equal(t.finalesG, 0); assert.equal(t.llave.pj, 2);
});

test("perfil del jugador: tablero con efectividad, rendimiento y con quién jugó", async () => {
  const { htmlTablero, inicialesDe } = await import("../js/componentes/statsJugador.js");
  const p = (gano, sets, rival) => ({ jugado: true, gano, sets, rival, companero: "Kinen Gonzalo", torneo: "T", categoria: "8C", fase: "zona" });
  const t = estadisticasTorneos({ torneos: [{ instancia: "semifinal", puntos: 50 }], partidos: [p(true, [[6, 4], [6, 2]], "A <b>"), p(false, [[1, 6], [2, 6]], "C")] });
  assert.deepEqual(t.rivales, [{ nombre: "A <b>", veces: 1, ganados: 1 }, { nombre: "C", veces: 1, ganados: 0 }]);
  const html = htmlTablero(t);
  assert.match(html, /Efectividad 50%: 1 ganado y 1 perdido/);
  assert.match(html, /ganados <b>1 de 2<\/b>/);
  assert.match(html, /Semifinal/);
  assert.ok(!html.includes("A <b>") && !/undefined|NaN/.test(html));
  const vacio = htmlTablero(estadisticasTorneos({ torneos: [{ instancia: null }], partidos: [] }));
  assert.ok(!/undefined|NaN|Rendimiento/.test(vacio));
  assert.equal(inicialesDe("Duarte Valentin"), "DV");
});
