import test from "node:test";
import assert from "node:assert/strict";
import { calcularHorarios, horariosLibres, ocupadosDelDia, ocurrenciaFijo } from "../js/padel/disponibilidad.js";
import { aISO, minutosDesde, minutosAHora, horaAMinutos } from "../js/padel/tiempo.js";
import { parsearResultado, ganador, totales } from "../js/padel/resultados.js";
import { distribucionZonas, armarZonas, cruces, tablaPosiciones } from "../js/padel/zonas.js";
import { generarLlave, ordenSiembra, avanzar, sembrarDesdeZonas } from "../js/padel/llaves.js";
import { programarPartidos } from "../js/padel/fixture.js";

test("horarios: primer inicio 08:00 y último 00:30 (termina 02:30 si es de 2 h)", () => {
  const h = calcularHorarios({ duracion: 120 });
  assert.equal(minutosAHora(h[0].inicio), "08:00");
  const ultimo = h.at(-1);
  assert.equal(minutosAHora(ultimo.inicio), "00:30");
  assert.equal(minutosAHora(ultimo.fin), "02:30");
  assert.equal(h.length, (1470 - 480) / 30 + 1);
});

test("horarios: un turno de 1:30 a las 19:00 bloquea 17:30–20:00 para turnos de 1:30", () => {
  const occ = [{ desde: horaAMinutos("19:00"), hasta: horaAMinutos("20:30") }];
  const libres = horariosLibres({ duracion: 90, ocupados: occ }).map((x) => minutosAHora(x.inicio));
  assert.ok(libres.includes("17:30"));
  for (const h of ["18:00", "18:30", "19:00", "19:30", "20:00"]) assert.ok(!libres.includes(h), h);
  assert.ok(libres.includes("20:30"));
});

test("horarios: no ofrece inicios pasados", () => {
  const h = calcularHorarios({ duracion: 90, minimoInicio: horaAMinutos("21:10") });
  assert.equal(minutosAHora(h[0].inicio), "21:30");
});

test("tiempo: ISO ida y vuelta en hora argentina, incluso después de medianoche", () => {
  const iso = aISO("2026-12-20", 1470);
  assert.equal(iso, "2026-12-21T03:30:00.000Z");
  assert.equal(minutosDesde("2026-12-20", iso), 1470);
});

test("ocupados: reservas vencidas no ocupan; fijos solo su día", () => {
  const fecha = "2026-12-22"; // martes
  const ahora = "2026-12-20T12:00:00.000Z";
  const reservas = [
    { inicio: aISO(fecha, 1200), fin: aISO(fecha, 1290), estado: "confirmada" },
    { inicio: aISO(fecha, 600), fin: aISO(fecha, 690), estado: "pendiente_pago", vence_retencion: "2026-12-20T11:00:00.000Z" },
    { inicio: aISO(fecha, 700), fin: aISO(fecha, 790), estado: "cancelada" },
  ];
  const fijos = [
    { dia_semana: 2, hora: "21:30", duracion_min: 120 },
    { dia_semana: 3, hora: "10:00", duracion_min: 90 },
  ];
  const occ = ocupadosDelDia(fecha, { reservas, fijos }, ahora);
  assert.equal(occ.length, 2);
  assert.deepEqual(occ.map((o) => o.tipo), ["reserva", "fijo"]);
  assert.equal(ocurrenciaFijo({ dia_semana: 2, hora: "00:30", duracion_min: 90 }, fecha).desde, 1470);
  assert.equal(ocurrenciaFijo({ dia_semana: 2, hora: "21:30", duracion_min: 90, excepciones: [fecha] }, fecha), null);
});

test("resultados: parsea y valida 2 sets + súper tie-break", () => {
  const s = parsearResultado("6-4 3-6 10-8");
  assert.deepEqual(s, [[6, 4], [3, 6], [10, 8]]);
  assert.equal(ganador(s), 1);
  assert.deepEqual(totales(s), { sets1: 2, sets2: 1, games1: 9, games2: 10 });
  assert.equal(ganador(parsearResultado("4-6 6-7")), 2);
  assert.throws(() => parsearResultado("6-4 3-6"), /súper tie-break/);
  assert.throws(() => parsearResultado("6-5 6-4"), /no es válido/);
  assert.throws(() => parsearResultado("6-4 6-3 10-2"), /Solo se juega/);
});

test("zonas: maximiza zonas de 4", () => {
  assert.deepEqual(distribucionZonas(12), { de5: 0, de4: 3, de3: 0 });
  assert.deepEqual(distribucionZonas(10), { de5: 0, de4: 1, de3: 2 });
  assert.deepEqual(distribucionZonas(7), { de5: 0, de4: 1, de3: 1 });
  assert.deepEqual(distribucionZonas(5), { de5: 1, de4: 0, de3: 0 });
  assert.throws(() => distribucionZonas(2));
  const z = armarZonas([1, 2, 3, 4, 5, 6, 7, 8, 9, 10], { cabezas: 3 });
  assert.equal(z.length, 3);
  assert.deepEqual(z.map((x) => x.parejas[0]), [1, 2, 3]);
  assert.equal(z.flatMap((x) => x.parejas).length, 10);
});

test("zonas: cruces todos contra todos", () => {
  assert.equal(cruces(["a", "b", "c"]).length, 3);
  assert.equal(cruces(["a", "b", "c", "d"]).length, 6);
  assert.equal(cruces(["a", "b", "c", "d", "e"]).length, 10);
});

test("zonas: tabla de posiciones con desempate por sets y games", () => {
  const P = (a, b, r) => ({ pareja1: a, pareja2: b, sets: parsearResultado(r) });
  const t = tablaPosiciones(["A", "B", "C"], [P("A", "B", "6-0 6-0"), P("B", "C", "6-4 6-4"), P("C", "A", "6-4 6-4")]);
  assert.deepEqual(t.map((f) => f.pareja), ["A", "C", "B"]);
  assert.equal(t[0].pg, 1);
});

test("llaves: siembra y byes", () => {
  assert.deepEqual(ordenSiembra(8), [1, 8, 4, 5, 2, 7, 3, 6]);
  const { rondas } = generarLlave(["s1", "s2", "s3", "s4", "s5", "s6"]);
  assert.deepEqual(rondas.map((r) => r.nombre), ["Cuartos", "Semifinal", "Final"]);
  const byes = rondas[0].partidos.filter((p) => p.bye);
  assert.equal(byes.length, 2);
  // s1 y s2 pasan directo a semis
  const semis = rondas[1].partidos.flatMap((p) => [p.pareja1, p.pareja2]);
  assert.ok(semis.includes("s1") && semis.includes("s2"));
  const q = rondas[0].partidos.find((p) => !p.bye);
  avanzar(rondas, q, q.pareja1);
  assert.ok(rondas[1].partidos.some((p) => p.pareja1 === q.pareja1 || p.pareja2 === q.pareja1));
});

test("llaves: siembra desde zonas evita cruce de la misma zona", () => {
  const s = sembrarDesdeZonas([
    { zona: "Zona A", posicion: 1, pareja: "A1" }, { zona: "Zona A", posicion: 2, pareja: "A2" },
    { zona: "Zona B", posicion: 1, pareja: "B1" }, { zona: "Zona B", posicion: 2, pareja: "B2" },
  ]).map((x) => x.pareja);
  const { rondas } = generarLlave(s);
  for (const p of rondas[0].partidos) assert.notEqual(p.pareja1[0], p.pareja2[0]);
  // 3 zonas (6 clasificados, 2 byes)
  const tres = ["A", "B", "C"].flatMap((z) => [1, 2].map((pos) => ({ zona: z, posicion: pos, pareja: z + pos })));
  const r3 = generarLlave(sembrarDesdeZonas(tres).map((x) => x.pareja)).rondas[0].partidos.filter((p) => !p.bye);
  for (const p of r3) assert.notEqual(p.pareja1[0], p.pareja2[0]);
});

test("fixture: asigna en slots libres y avisa si no entran", () => {
  const partidos = cruces(["a", "b", "c", "d"]).map(([x, y], i) => ({ id: i, pareja1: x, pareja2: y }));
  const r = programarPartidos({
    partidos,
    jornadas: [{ fecha: "2026-12-19", desde: 600, hasta: 600 + 75 * 5 }],
    duracion: 75,
    ocupados: { "2026-12-19": [{ desde: 675, hasta: 750 }] },
  });
  assert.equal(r.asignados.length, 4);
  assert.equal(r.sinLugar.length, 2);
  assert.ok(!r.asignados.some((a) => a.inicio === 675));
});

/* ---------- v3: americano, zonas ganadores/perdedores, ventaja ---------- */
import { crucesGP, ronda2GP, posicionesGP } from "../js/padel/zonas.js";
import { byesDisponibles } from "../js/padel/llaves.js";

test("americano a 4 games: sets a 4 y tie-break a 7", () => {
  assert.deepEqual(parsearResultado("4-2 3-4 7-5", "americano4"), [[4, 2], [3, 4], [7, 5]]);
  assert.deepEqual(parsearResultado("4-3 4-1", "americano4"), [[4, 3], [4, 1]]);
  assert.throws(() => parsearResultado("6-4 6-3", "americano4"), /sets a 4/);
  assert.throws(() => parsearResultado("4-2 2-4", "americano4"), /tie-break a 7/);
  assert.throws(() => parsearResultado("4-2 2-4 7-6", "americano4"), /2 de diferencia/);
  assert.deepEqual(parsearResultado("7-6 6-7 10-8"), [[7, 6], [6, 7], [10, 8]]);
});

test("zona de 4 ganadores/perdedores: 1º, 2º, 3º y eliminado", () => {
  const [a, b] = crucesGP(["P1", "P2", "P3", "P4"]);
  assert.deepEqual([a.pareja1, a.pareja2, b.pareja1, b.pareja2], ["P1", "P4", "P2", "P3"]);
  assert.equal(ronda2GP([a, b]), null);
  a.sets = [[6, 2], [6, 3]]; // gana P1
  b.sets = [[3, 6], [4, 6]]; // gana P3
  const r2 = ronda2GP([a, b]);
  assert.deepEqual(r2, { ganadores: ["P1", "P3"], perdedores: ["P4", "P2"] });
  const g = { zona_cruce: "ganadores", pareja1: "P1", pareja2: "P3", sets: [[4, 6], [6, 7]] }; // gana P3
  const p = { zona_cruce: "perdedores", pareja1: "P4", pareja2: "P2", sets: [[6, 1], [6, 1]] }; // gana P4
  assert.deepEqual(posicionesGP([a, b, g, p]).map((x) => x.pareja), ["P3", "P1", "P4", "P2"]);
});

test("llave con ventaja: los 1º de zona de 4 saltean la primera ronda", () => {
  const cl = [];
  for (const z of ["A", "B", "C"]) cl.push({ zona: z, posicion: 1, pareja: z + "1", ventaja: true }, { zona: z, posicion: 2, pareja: z + "2" }, { zona: z, posicion: 3, pareja: z + "3" });
  assert.equal(byesDisponibles(cl.length), 7);
  const sembrados = sembrarDesdeZonas(cl).map((c) => c.pareja);
  const { rondas } = generarLlave(sembrados);
  const conBye = rondas[0].partidos.filter((p) => p.bye).map((p) => p.pareja1 ?? p.pareja2);
  for (const primero of ["A1", "B1", "C1"]) assert.ok(conBye.includes(primero), `${primero} tiene que pasar directo`);
  // nadie de la misma zona se cruza en su primer partido
  for (const p of rondas[1].partidos) if (p.pareja1 && p.pareja2) assert.notEqual(p.pareja1[0], p.pareja2[0]);
});

test("llave a mano despareja: 9 clasificados con lugares vacíos y byes encadenados", async () => {
  const { llaveDesdeCruces } = await import("../js/padel/llaves.js");
  const c = [["A1", null], ["A2", "C2"], ["C1", null], ["D2", "B3"], ["B1", null], [null, null], ["D1", null], ["B2", null]];
  const { rondas } = llaveDesdeCruces(c);
  const reales = rondas.flatMap((r) => r.partidos).filter((p) => !p.bye);
  assert.deepEqual(reales.map((p) => p.nombre), ["Octavos 1", "Octavos 2", "Cuartos 1", "Cuartos 2", "Cuartos 3", "Semifinal 1", "Semifinal 2", "Final"]);
  const sf2 = reales.find((p) => p.nombre === "Semifinal 2");
  assert.equal(sf2.pareja1, "B1");
  const c3 = reales.find((p) => p.nombre === "Cuartos 3");
  assert.deepEqual([c3.pareja1, c3.pareja2, c3.siguiente, c3.slot], ["D1", "B2", "R2-1", 2]);
  assert.throws(() => llaveDesdeCruces([["A", "B"], [null, null]]), /no hay final/);
});

test("formato por partido: tercer set y sets a 6", async () => {
  const { validarSets, detectarFormato, formatoPartido } = await import("../js/padel/resultados.js");
  // Sets a 4 con tercer set completo (no tie-break)
  assert.deepEqual(parsearResultado("4-1 0-4 2-4", "g4-set"), [[4, 1], [0, 4], [2, 4]]);
  assert.throws(() => parsearResultado("4-1 0-4 2-4", "americano4"), /tie-break a 7/);
  assert.equal(detectarFormato([[4, 1], [0, 4], [2, 4]], "americano4"), "g4-set");
  // Final a 6 games con tie-break a 7 en un torneo americano
  assert.deepEqual(parsearResultado("6-4 4-6 7-5", "g6-tb7"), [[6, 4], [4, 6], [7, 5]]);
  assert.throws(() => parsearResultado("6-4 6-3", "americano4"), /sets a 4/);
  assert.equal(detectarFormato([[6, 4], [6, 3]], "americano4"), "g6-tb7");
  assert.ok(validarSets([[7, 6], [3, 6], [7, 5]], "g6-set"));
  assert.equal(formatoPartido("tradicional").clave, "g6-stb10");
  // El tercer set completo suma games; el tie-break no
  assert.deepEqual(totales([[4, 1], [0, 4], [2, 4]], "g4-set"), { sets1: 1, sets2: 2, games1: 6, games2: 9 });
  assert.deepEqual(totales([[4, 1], [0, 4], [5, 7]], "americano4"), { sets1: 1, sets2: 2, games1: 4, games2: 5 });
});

test("formato por partido: súper tie-break a 11", async () => {
  const { detectarFormato } = await import("../js/padel/resultados.js");
  assert.deepEqual(parsearResultado("4-1 0-4 11-9", "g4-stb11"), [[4, 1], [0, 4], [11, 9]]);
  assert.deepEqual(parsearResultado("4-1 0-4 13-11", "g4-stb11"), [[4, 1], [0, 4], [13, 11]]);
  assert.throws(() => parsearResultado("4-1 0-4 10-8", "g4-stb11"), /súper tie-break a 11/);
  assert.equal(detectarFormato([[4, 1], [0, 4], [11, 7]], "americano4"), "g4-stb11");
});
