/** Textos del flyer de clases ocupadas y libres. */
import test from "node:test";
import assert from "node:assert/strict";
import { clasesOcupadas, iniciosSugeridos, preciosDelGrupo, textosClases, textoWhatsAppClases } from "../js/padel/flyerHorariosClases.js";
import { calcularHorarios } from "../js/padel/disponibilidad.js";

const clase = (desde, hasta) => ({ desde, hasta, tipo: "reserva", ref: { tipo: "clase", nombre: "Clase · Ana" } });
const turno = (desde, hasta) => ({ desde, hasta, tipo: "reserva", ref: { tipo: "turno" } });
const DIA = { fecha: "2026-12-28", hoy: "2026-12-28", manana: "2026-12-29" };

test("ocupadas: solo clases, una por una y sin nombres", () => {
  assert.deepEqual(clasesOcupadas([turno(600, 690), clase(870, 930), clase(810, 870)]), [{ desde: 810, hasta: 870 }, { desde: 870, hasta: 930 }]);
});

test("libres: descuenta turnos y clases, y por hora no se pisan", () => {
  const horarios = calcularHorarios({ duracion: 60, ocupados: [turno(480, 600), clase(810, 870), turno(960, 1590)] }); // libre 10 a 13:30 y 14:30 a 16
  assert.deepEqual(iniciosSugeridos(horarios), [600, 660, 720, 870]);
  assert.deepEqual(iniciosSugeridos(horarios, "media"), [600, 630, 660, 690, 720, 750, 870, 900]);
});

test("de entrada no se ofrecen clases después de las 21", () => {
  assert.equal(iniciosSugeridos(calcularHorarios({ duracion: 60 })).at(-1), 1260);
});

test("título según lo que hay y el día", () => {
  const ocupadas = [{ desde: 810, hasta: 870 }];
  const t = textosClases({ ...DIA, ocupadas, libres: [660, 600] });
  assert.deepEqual([t.titulo, t.fecha, t.ocupadas, t.libres], [["CLASES", "PARA HOY"], "Lunes 28 de diciembre", ["13:30 a 14:30"], ["10:00", "11:00"]]);
  assert.deepEqual(textosClases({ ...DIA, ocupadas }).titulo, ["CLASES", "COMPLETAS", "PARA HOY"]);
  // Si quedan horarios pero no los ofrece, no se dice que está completo.
  assert.deepEqual(textosClases({ ...DIA, ocupadas, quedan: true }).titulo, ["CLASES", "OCUPADAS", "DE HOY"]);
  assert.deepEqual(textosClases({ ...DIA, fecha: "2026-12-29", libres: [600] }).titulo, ["CLASES", "DISPONIBLES", "PARA MAÑANA"]);
  assert.deepEqual(textosClases({ ...DIA, fecha: "2027-01-02", modo: "ocupadas", ocupadas, libres: [600] }).titulo, ["CLASES", "OCUPADAS", "DEL SÁBADO"]);
});

test("sin nada para mostrar explica por qué", () => {
  assert.match(textosClases({ ...DIA, modo: "ocupadas", libres: [600] }).vacio, /no hay clases cargadas/);
  assert.match(textosClases({ ...DIA, modo: "libres", quedan: true }).vacio, /Elegí al menos/);
  assert.match(textosClases({ ...DIA, modo: "libres" }).vacio, /no quedan/);
});

test("precios y texto para WhatsApp", () => {
  const precios = preciosDelGrupo([{ grupo: "adultos", nombre: "Individual", precio: 15000, unidad: "por clase" }, { grupo: "adultos", nombre: "2 personas", precio: 12000, unidad: "c/u por clase" }, { grupo: "ninos", nombre: "Clase", precio: 7500 }], "adultos");
  assert.deepEqual(precios.map((p) => p.nombre), ["Individual", "2 personas"]);
  assert.match(precios[1].valor, /12\.000 c\/u$/);
  const t = textoWhatsAppClases(textosClases({ ...DIA, ocupadas: [{ desde: 810, hasta: 870 }], libres: [600] }), { precios, link: "https://x" });
  assert.match(t, /^🎾 \*Clases para hoy\*\nLunes 28 de diciembre\n\n❌ \*Ocupadas\*\n13:30 a 14:30\n\n✅ \*Libres\*\n10:00\n\n/);
  assert.match(t, /Reservá tu clase acá: https:\/\/x$/);
});
