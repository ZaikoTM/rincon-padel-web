/** El pronóstico se cuenta por hora de juego: ni la madrugada ni las horas que ya pasaron ensucian el día. */
import test from "node:test";
import assert from "node:assert/strict";
import { armar, lluviaDelTurno, lluviaHora } from "../js/clima.js";

/** Tres días desde el 30/12; lluvias = { "30T14": 80 } es la probabilidad que Open-Meteo pone en el dato de esa hora. */
function datos(lluvias = {}) {
  const h = { time: [], precipitation_probability: [], weather_code: [], temperature_2m: [], is_day: [] };
  for (const dia of ["2026-12-30", "2026-12-31", "2027-01-01"]) for (let i = 0; i < 24; i++) {
    const p = lluvias[`${dia.slice(8)}T${i}`] ?? 0;
    h.time.push(`${dia}T${String(i).padStart(2, "0")}:00`);
    h.precipitation_probability.push(p); h.weather_code.push(p ? 61 : 0);
    h.temperature_2m.push(20); h.is_day.push(i > 5 && i < 20 ? 1 : 0);
  }
  return { hourly: h };
}
const a = (hora) => new Date(`2026-12-30T${hora}:00-03:00`);
const dia = (lluvias, hora = "07:00", f = "2026-12-30") => armar(datos(lluvias), 0, a(hora)).dias.get(f);

test("la lluvia de la mañana no cuenta para quien mira a la tarde", () => {
  const l = { "30T9": 100, "30T10": 100, "30T11": 100 };
  assert.equal(dia(l).titulo, "Lluvia probable de 8 a 11 h");
  assert.equal(dia(l).detalle, "Desde las 11 h no se espera lluvia.");
  const tarde = dia(l, "13:27");
  assert.equal(tarde.lluvia, 0);
  assert.equal(tarde.titulo, "No se espera lluvia en lo que queda del día");
  assert.equal(tarde.horas[0].h, 13);
});
test("la lluvia de madrugada, antes de abrir, no cuenta", () => {
  assert.equal(dia({ "31T3": 100, "31T6": 100 }, "07:00", "2026-12-31").lluvia, 0);
});
test("el día de turnos sigue hasta las 2:30 del día siguiente", () => {
  const d = dia({ "31T1": 70, "31T2": 70 });
  assert.equal(d.titulo, "Lluvia probable de 0 a 2 h");
  assert.equal(d.horas.at(-1).h, 26);
});
test("separa lo probable de lo posible", () => {
  const d = dia({ "30T15": 90, "30T16": 90, "30T17": 40, "30T21": 35 });
  assert.equal(d.titulo, "Lluvia probable de 14 a 16 h");
  assert.equal(d.detalle, "Con menos probabilidad, de 16 a 17 h y de 20 a 21 h. Desde las 21 h no se espera lluvia.");
});
test("cada turno mira solo sus horas", () => {
  const d = dia({ "30T15": 80 }); // llueve de 14 a 15
  assert.equal(lluviaDelTurno(d, 12 * 60 + 30), 0);
  assert.equal(lluviaDelTurno(d, 13 * 60), 80);
  assert.equal(lluviaDelTurno(d, 14 * 60 + 30), 80);
  assert.equal(lluviaDelTurno(d, 15 * 60), 0);
  assert.equal(lluviaDelTurno(undefined, 900), 0);
});
test("datos vacíos no rompen", () => assert.equal(armar({}, 0), null));
test("el 30/12 real: 84% de Open-Meteo a la tarde, pero los pronósticos ya no daban lluvia", () => {
  // mm por hora de GFS, GEM, ARPEGE, UKMO e IFS, corrida de las 6 UTC. El iPhone marcaba 35% a las 13 y 14, y nada desde las 15.
  const de12 = lluviaHora(90, [0.0, 0.9, 0.5, 2.5, 1.1], 0), de13 = lluviaHora(87, [0.2, 0.0, 0.1, 0.1, 0.6], 0), de15 = lluviaHora(79, [0, 0, 0, 0, 0.1], 2);
  assert.equal(de12, 80);
  assert.equal(de13, 45);
  assert.equal(de15, 10);
});
test("a varios días vista manda la probabilidad, y sin los otros pronósticos también", () => {
  assert.equal(lluviaHora(60, [0, 0, 0, 0, 0], 100), 60);
  assert.equal(lluviaHora(84, [], 1), 85);
  assert.equal(lluviaHora(84, [0, null, null, null], 1), 85);
});
test("cruza las horas de los otros pronósticos aunque empiecen en otro momento", () => {
  const d = datos({ "30T15": 100, "30T16": 100 });
  const time = d.hourly.time.slice(10, 48), mm = time.map((t) => (t === "2026-12-30T15:00" ? 2 : 0));
  d.modelos = { time, precipitation_a: mm, precipitation_b: mm, precipitation_c: mm };
  const dia = armar(d, 0, a("13:00")).dias.get("2026-12-30");
  assert.deepEqual(dia.horas.slice(0, 4).map((x) => x.lluvia), [0, 100, 15, 0]);
});
test("hasta 60% dice nublado; lluvia recién con más del 60%", () => {
  const n = dia({ "30T15": 60 }), l = dia({ "30T15": 65 });
  assert.deepEqual([n.icono, n.texto, n.titulo], ["☁️", "Nublado", "Nublado"]);
  assert.equal(n.detalle, "Hasta 60% de probabilidad de lluvia de 14 a 15 h. Desde las 15 h no se espera lluvia.");
  assert.deepEqual([l.icono, l.texto, l.titulo], ["🌧️", "Lluvia", "Lluvia probable de 14 a 15 h"]);
});
