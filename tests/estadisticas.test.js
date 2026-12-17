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
  assert.deepEqual(e.companeros[0], { nombre: "Luis", veces: 3 });
  assert.deepEqual(e.rivales[0], { nombre: "A / B", veces: 2 });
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
