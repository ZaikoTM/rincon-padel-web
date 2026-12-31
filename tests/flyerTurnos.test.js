/** Textos del flyer de turnos libres (Compartir reservas). */
import test from "node:test";
import assert from "node:assert/strict";
import { textosFlyer, horaCorta, turnosQueEntran, libresDesde, ratosOcupados, conTextosPropios, columnasParejas, finalesLibres, rangoCorto, tarifasPara, fechaLarga, textosPrecios, textoWhatsApp } from "../js/padel/flyerTurnos.js";
import { calcularHorarios } from "../js/padel/disponibilidad.js";

const dia = (ocupados = []) => calcularHorarios({ duracion: 90, ocupados });

test("la hora se escribe corta, también después de medianoche", () => {
  assert.deepEqual([840, 870, 480, 1440, 1470, 1590].map(horaCorta), ["14 hs", "14:30 hs", "8 hs", "00 hs", "00:30 hs", "2:30 hs"]);
});

test("desde una hora en adelante solo salen esos, con los de la madrugada", () => {
  const horarios = dia([{ desde: 960, hasta: 1320 }]); // ocupado de 16 a 22
  const t = textosFlyer({ dia: "hoy", horarios, desde: 840 });
  assert.deepEqual([t.bajada, t.grande], ["", ""]); // la hora no se repite arriba de los cuadritos
  const sola = textosFlyer({ dia: "hoy", modo: "hora", horarios, desde: 840 });
  assert.deepEqual([sola.bajada, sola.grande, sola.lista.length], ["Disponibles a partir de las", "14 hs", 0]);
  assert.deepEqual(t.lista.map((h) => h.texto), ["14:00", "14:30", "22:00", "22:30", "23:00", "23:30", "00:00", "00:30"]);
  assert.equal(libresDesde(horarios, 840).length, 8);
});

test("la hora grande es la primera libre, no la pedida", () => {
  assert.equal(textosFlyer({ dia: "hoy", modo: "hora", horarios: dia([{ desde: 840, hasta: 960 }]), desde: 840 }).grande, "16 hs");
});

test("'pocos turnos' cuenta los que entran sin pisarse", () => {
  const horarios = dia([{ desde: 480, hasta: 840 }, { desde: 1020, hasta: 1590 }]); // libre de 14 a 17
  assert.equal(turnosQueEntran(libresDesde(horarios)), 2);
  assert.deepEqual(textosFlyer({ dia: "hoy", horarios }).titulo, ["QUEDAN", "POCOS TURNOS", "PARA HOY"]);
  assert.deepEqual(textosFlyer({ dia: "manana", horarios: dia() }).titulo, ["HAY", "TURNOS LIBRES", "PARA MAÑANA"]);
});

test("un solo horario, día completo y muchos horarios", () => {
  const uno = textosFlyer({ dia: "hoy", horarios: dia([{ desde: 480, hasta: 840 }, { desde: 930, hasta: 1590 }]) });
  assert.deepEqual([uno.titulo[1], uno.bajada, uno.grande, uno.lista.length], ["UN TURNO", "Disponible a las", "14 hs", 0]);
  assert.deepEqual(textosFlyer({ dia: "hoy", horarios: dia([{ desde: 0, hasta: 1700 }]) }).titulo, ["HOY", "ESTAMOS", "COMPLETOS"]);
});

test("van todos los horarios, sin recortar", () => {
  assert.equal(textosFlyer({ dia: "hoy", horarios: dia() }).lista.length, 34);
  assert.equal(textosFlyer({ dia: "hoy", modo: "hora", horarios: dia() }).lista.length, 0);
});

test("completo: libres y ocupados, y respeta la hora elegida", () => {
  const t = textosFlyer({ dia: "hoy", modo: "completo", horarios: dia([{ desde: 960, hasta: 1320 }]), desde: 1290 });
  assert.deepEqual(t.lista.slice(0, 2), [{ texto: "21:30", libre: false }, { texto: "22:00", libre: true }]);
  assert.equal(t.lista.length, 7);
});

test("ocupados: ratos de corrido, sin nombres ni lo que ya terminó", () => {
  const ocupados = [{ desde: 1290, hasta: 1380, ref: { nombre: "Ana" } }, { desde: 30, hasta: 150 }, { desde: 1050, hasta: 1170 }, { desde: 1170, hasta: 1290 }, { desde: 540, hasta: 630 }, { desde: 1300, hasta: 1400 }];
  const ratos = ratosOcupados(ocupados, { desde: 720 });
  assert.deepEqual(ratos, [{ desde: 1050, hasta: 1170 }, { desde: 1170, hasta: 1290 }, { desde: 1290, hasta: 1400 }]);
  assert.deepEqual(textosFlyer({ dia: "hoy", modo: "ocupados", ratos }).lista.map((r) => r.texto), ["17:30 a 19:30", "19:30 a 21:30", "21:30 a 23:20"]);
  assert.deepEqual(textosFlyer({ dia: "manana", modo: "ocupados" }).titulo, ["MAÑANA", "ESTÁ TODO", "LIBRE"]);
});

test("título y frase propios; vacíos dejan lo automático", () => {
  const auto = textosFlyer({ dia: "no", jornada: "8 a 2:30 hs" });
  assert.deepEqual(conTextosPropios(auto, { titulo: " ", frase: "" }).titulo, auto.titulo);
  const t = conTextosPropios(auto, { titulo: "domingo\n\nde pádel\ny asado\nsobra", frase: " ¡Vení! " });
  assert.deepEqual([t.titulo, t.frase], [["DOMINGO", "DE PÁDEL", "Y ASADO"], "¡Vení!"]);
});

test("la grilla cierra en un rectángulo: la última fila nunca queda con un horario solo", () => {
  for (let n = 1; n <= 34; n++) {
    const c = columnasParejas(n), sobran = Math.ceil(n / c) * c - n;
    assert.ok(n === 1 || c - sobran >= 2, `${n} horarios: uno solo en la última fila`);
    assert.ok(sobran <= 2 && Math.ceil(n / c) <= 8, `${n} horarios en ${c} columnas: sobran ${sobran}`);
  }
  assert.deepEqual([12, 15, 18, 26, 34].map((n) => columnasParejas(n)), [4, 5, 6, 4, 5]);
});

test("fecha y precios como se leen en el flyer", () => {
  assert.equal(fechaLarga("2026-12-26"), "Sábado 26 de diciembre");
  assert.deepEqual(textosPrecios([{ minutos: 90, precio: 20000 }, { minutos: 120, precio: 25000 }]), ["1:30 hs $20.000", "2 hs $25.000"]);
  assert.equal(textosFlyer({ dia: "no", fecha: "2026-12-26" }).fecha, "");
});

test("se liberó un turno: el horario elegido y el precio de su duración", () => {
  const t = textosFlyer({ dia: "hoy", modo: "liberado", liberado: { desde: 1260, hasta: 1350 }, horarios: dia(), fecha: "2026-12-26" });
  assert.deepEqual([t.titulo, t.grande, t.lista.length, t.fecha], [["SE LIBERÓ", "UN TURNO", "PARA HOY"], "21 a 22:30 hs", 0, "Sábado 26 de diciembre"]);
  const tarifas = [{ minutos: 90 }, { minutos: 120 }];
  assert.deepEqual([90, 120, 180, 60].map((m) => tarifasPara(tarifas, m).length), [1, 1, 2, 0]);
  // De 12 de la noche a 2 de la mañana son 2 horas: $25.000 y nada más.
  assert.equal(rangoCorto({ desde: 1440, hasta: 1560 }), "00 a 2 hs");
  assert.deepEqual(textosPrecios(tarifasPara([{ minutos: 90, precio: 20000 }, { minutos: 120, precio: 25000 }], 1560 - 1440)), ["2 hs $25.000"]);
});

test("texto para WhatsApp: respeta lo elegido y lleva precios y link", () => {
  const base = { dia: "hoy", fecha: "2026-12-26", horarios: dia([{ desde: 960, hasta: 1320 }]), ratos: [{ desde: 960, hasta: 1320 }], precios: ["2 hs $25.000"], link: "https://x/reservar" };
  assert.equal(textoWhatsApp({ ...base, desde: 1380 }), "🎾 *Hay turnos libres para hoy*\nSábado 26 de diciembre\n\n23:00 · 23:30 · 00:00 · 00:30\n\n2 hs $25.000\n\nReservá acá: https://x/reservar");
  assert.match(textoWhatsApp({ ...base, modo: "completo", desde: 1380 }), /✅ \*Libres\*\n23:00.*\n\n❌ \*Ocupados\*\n16:00 a 22:00/);
  assert.match(textoWhatsApp({ ...base, modo: "liberado", liberado: { desde: 1260, hasta: 1350 } }), /\*Se liberó un turno para hoy\*[^]*Disponible de \*21 a 22:30 hs\*/);
  assert.doesNotMatch(textoWhatsApp({ ...base, modo: "ocupados" }), /html/);
});

test("se liberó un turno: los finales nunca pisan un horario ocupado ni pasan el cierre", () => {
  const ocupados = [{ desde: 1140, hasta: 1230 }, { desde: 540, hasta: 600 }];
  assert.deepEqual(finalesLibres(960, ocupados), [1050, 1080, 1110, 1140]);
  assert.deepEqual(finalesLibres(1080, ocupados), []);
  assert.deepEqual(finalesLibres(1470, ocupados), [1560, 1590]);
});

test("hasta una hora: salen solo los que empiezan dentro de la franja, con la última incluida", () => {
  const horarios = dia([{ desde: 960, hasta: 1080 }]); // ocupado de 16 a 18
  const p = { dia: "hoy", horarios, desde: 840, hasta: 1140 };
  assert.deepEqual(textosFlyer(p).lista.map((h) => h.texto), ["14:00", "14:30", "18:00", "18:30", "19:00"]);
  assert.deepEqual([textosFlyer({ ...p, modo: "hora" }).bajada, textosFlyer({ ...p, modo: "hora" }).grande], ["Disponibles de", "14 a 19 hs"]);
  assert.equal(textosFlyer({ ...p, desde: null, hasta: 540 }).lista.length, 3);
  assert.equal(textosFlyer({ ...p, hasta: 840 }).grande, "14 hs");
  assert.match(textoWhatsApp({ ...p, link: "x" }), /14:00 · 14:30 · 18:00 · 18:30 · 19:00\n/);
});

test("hasta una hora: completo y ocupados no dicen que todo el día está igual", () => {
  const ocupados = [{ desde: 960, hasta: 1080 }, { desde: 1200, hasta: 1290 }], horarios = dia(ocupados);
  const completo = textosFlyer({ dia: "hoy", modo: "completo", horarios, desde: 960, hasta: 1050 });
  assert.deepEqual([completo.bajada, completo.lista.length], ["Sin lugar en estos horarios", 4]);
  const ratos = ratosOcupados(ocupados, { desde: 840, hasta: 1140 });
  assert.deepEqual(ratos, [ocupados[0]]);
  assert.equal(textosFlyer({ dia: "hoy", modo: "ocupados", ratos, desde: 840, hasta: 1140 }).bajada, "De 14 a 19 hs");
  const libre = textosFlyer({ dia: "hoy", modo: "ocupados", ratos: [], hasta: 600 });
  assert.deepEqual([libre.titulo[2], libre.bajada], ["LUGAR", "Sin horarios ocupados hasta las 10 hs"]);
});
