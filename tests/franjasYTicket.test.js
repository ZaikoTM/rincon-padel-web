import test from "node:test";
import assert from "node:assert/strict";
import { porFranja } from "../js/padel/franjas.js";
import { datosTicket, textoTicket } from "../js/padel/ticket.js";

const h = (inicio, extra = { libre: true }) => ({ inicio, ...extra });
const CLUB = { direccion: "Buenos Aires y Cinto", ciudad: "Villaguay, Entre Ríos", mapa: { link: "https://maps.app.goo.gl/x" } };

test("franjas: corta a las 13 y a las 20, y la madrugada es noche", () => {
  const f = porFranja([h(750), h(780), h(1170), h(1200), h(1470)]);
  assert.deepEqual(f.map((x) => [x.nombre, x.horarios.map((y) => y.inicio)]), [["Mañana", [750]], ["Tarde", [780, 1170]], ["Noche", [1200, 1470]]]);
});
test("franjas: no se pierde ni repite ningún horario y las vacías no salen", () => {
  const todos = []; for (let m = 900; m <= 1470; m += 30) todos.push(h(m));
  const f = porFranja(todos);
  assert.deepEqual(f.map((x) => x.id), ["tarde", "noche"]);
  assert.deepEqual(f.flatMap((x) => x.horarios), todos);
});
test("franjas: junta lo ocupado seguido y separa clases, torneos y huecos", () => {
  const [f] = porFranja([h(1260, {}), h(1290, {}), h(1320, { clase: true }), h(1350, { evento: { torneo: true } }), h(1380), h(1410, {})]);
  assert.equal(f.libres, 1);
  assert.deepEqual(f.ocupado, ["Ocupado de 21:00 a 22:00", "Clase de 22:00 a 22:30", "Torneo de 22:30 a 23:00", "Ocupado de 23:30 a 00:00"]);
});

const turno = { inicio: "2027-01-01T22:00:00.000Z", fin: "2027-01-01T23:30:00.000Z", duracion_min: 90, precio_total: 20000, sena: 10000, sena_pagada: true, nombre: "Pérez Juan" };
test("ticket: hora argentina, duración y saldo", () => {
  const t = datosTicket(turno);
  assert.deepEqual([t.dia, t.desde, t.hasta, t.duracion], ["Viernes 1 de enero", "19:00", "20:30", "1:30 h"]);
  assert.deepEqual(t.precios, [["Total del turno", "$20.000"], ["Cada uno pone (entre 4)", "$5.000"], ["Seña pagada", "$10.000"], ["A pagar en la cancha", "$10.000"]]);
});
test("ticket: sin seña pagada no la muestra y se debe todo", () => {
  assert.deepEqual(datosTicket({ ...turno, sena_pagada: false }).precios, [["Total del turno", "$20.000"], ["Cada uno pone (entre 4)", "$5.000"], ["A pagar en la cancha", "$20.000"]]);
});
test("ticket: cada uno pone la cuarta parte, sin centavos, y no sale si no hay precio", () => {
  const cada = (precio_total) => datosTicket({ ...turno, precio_total }).precios.find(([k]) => k.startsWith("Cada uno"))?.[1];
  assert.deepEqual([cada(25000), cada(15001), cada(0)], ["$6.250", "$3.751", undefined]);
  assert.ok(textoTicket(turno, CLUB).includes("Cada uno pone (entre 4): $5.000"));
});
test("ticket: medianoche es 00:00", () => {
  assert.equal(datosTicket({ ...turno, inicio: "2027-01-02T03:00:00.000Z" }).desde, "00:00");
});
test("ticket: el mensaje lleva día, horario, precios y lugar, sin direcciones con html", () => {
  const m = textoTicket(turno, CLUB);
  for (const x of ["Viernes 1 de enero", "19:00 a 20:30 (1:30 h)", "Seña pagada: $10.000", "A pagar en la cancha: $10.000", "Buenos Aires y Cinto"]) assert.ok(m.includes(x), x);
  assert.ok(m.includes("Señó: Pérez Juan"));
  assert.ok(textoTicket({ ...turno, sena_pagada: false }, CLUB).includes("Reservó: Pérez Juan"));
  assert.ok(!m.includes("html"));
});
