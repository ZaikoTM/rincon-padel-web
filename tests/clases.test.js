import test from "node:test";
import assert from "node:assert/strict";
import { fechasDeFija, ultimoDiaDeFija, proximosDias, partesClase, nombreConTipo, tiposDeClase, precioDelTipo, cambiosDeHorarios, tramosDe, iniciosDe } from "../js/padel/clases.js";
import { datosTicket, textoTicket } from "../js/padel/ticket.js";
import { porFranja } from "../js/padel/franjas.js";
import { aISO } from "../js/padel/tiempo.js";

const REGLAS = { primerInicio: "08:00", ultimoInicio: "00:30", pasoMinutos: 30 };
const PRECIOS = [
  { grupo: "adultos", nombre: "Individual", precio: 15000, unidad: "por clase" }, { grupo: "adultos", nombre: "2 personas", precio: 12000, unidad: "c/u por clase" },
  { grupo: "adultos", nombre: "3 personas", precio: 8000, unidad: "c/u por clase" }, { grupo: "ninos", nombre: "Clase", precio: 7500, unidad: "por clase" }, { grupo: "ninos", nombre: "Pack mensual", precio: 50000, unidad: "por mes" }];
const LUNES = "2027-01-04";
const horario = (dia_semana, hora, duracion_min = 60) => ({ profesor_id: "p", dia_semana, hora: hora + ":00", duracion_min, activo: true });
const clase = (h, m, x = {}) => ({ id: "r" + h, tipo: "clase", profesor_id: "p", estado: "confirmada", inicio: aISO(LUNES, h), fin: aISO(LUNES, m), ...x });
const dias = (horarios, reservas = [], ahora = aISO(LUNES, 540)) => proximosDias({ profeId: "p", horarios, datos: { reservas }, desde: LUNES, cantidad: 8, reglas: REGLAS, ahora });

test("clases: libres, ocupadas por un turno, pasadas y ya dadas en otro horario", () => {
  const { aPedido, dias: ds } = dias([horario(1, "09:00"), horario(1, "18:00"), horario(1, "19:00")], [{ id: "t", tipo: "turno", estado: "confirmada", inicio: aISO(LUNES, 1110), fin: aISO(LUNES, 1200) }, clase(600, 660)]);
  assert.equal(aPedido, false);
  assert.deepEqual(ds[0].clases.map((c) => [c.inicio, c.libre]), [[1110, false]]); // el de las 9 ya empezó; lo ocupado va junto, de 18:30 a 20
  assert.deepEqual(ds[0].agendadas, [{ inicio: 600, fin: 660 }]);
  assert.equal(ds[1].clases.length, 0);
  assert.deepEqual([ds[7].fecha, ds[7].libres], ["2027-01-11", 3]);
});
test("clases: una reservada en un horario de la semana sale ocupada una sola vez", () => {
  const d = dias([horario(1, "18:00")], [clase(1080, 1140)]).dias[0];
  assert.deepEqual([d.libres, d.clases.length, d.agendadas.length], [0, 1, 0]);
  assert.deepEqual(porFranja(d.clases)[0].ocupado, ["Ocupado de 18:00 a 19:00"]);
});
test("clases: una cancelada no ocupa", () => assert.equal(dias([horario(1, "18:00")], [clase(1080, 1140, { estado: "cancelada" })]).dias[0].libres, 1));
test("clases: sin horarios semanales se ofrecen los huecos de la cancha, a pedido", () => {
  const { aPedido, dias: ds } = dias([], [clase(600, 660)]);
  assert.equal(aPedido, true);
  assert.deepEqual(ds[0].clases.slice(0, 2).map((c) => c.inicio), [660, 720]); // a las 9 en punto ya no entra la de las 9; 9:30 pisa la de las 10
  assert.ok(ds[0].clases.every((c) => c.libre && c.inicio <= 1260));
});
test("tipos: con precio, sin el pack, y el nombre guardado se separa bien", () => {
  assert.deepEqual(tiposDeClase(PRECIOS).map((t) => [t.nombre, t.precio, t.cadaUno]), [["Individual", 15000, false], ["2 personas", 12000, true], ["3 o más personas", 8000, true], ["Niños", 7500, false]]);
  for (const t of tiposDeClase(PRECIOS)) {
    const p = partesClase(`Clase Profe Augusto · ${nombreConTipo("Pérez Juan", t.nombre)}`);
    assert.deepEqual(p, { profe: "Profe Augusto", alumno: "Pérez Juan", tipo: t.nombre });
    assert.equal(precioDelTipo(PRECIOS, p.tipo).precio, t.precio);
  }
});
test("nombre: las cargadas por el club, los grupos de niños y los nombres sueltos", () => {
  assert.deepEqual(partesClase("Clase Profe Augusto · Niños principiantes"), { profe: "Profe Augusto", alumno: "Niños principiantes", tipo: "" });
  assert.deepEqual(partesClase("Clase Profe Augusto"), { profe: "Profe Augusto", alumno: "", tipo: "" });
  assert.deepEqual(partesClase("Pérez Juan"), { profe: "", alumno: "Pérez Juan", tipo: "" });
});
test("ticket de clase: sin seña ni cancha, se paga al profe", () => {
  const r = { ...clase(1080, 1140), duracion_min: 60, precio_total: 0, sena: 0, nombre: "Clase Profe Augusto · Pérez Juan · 2 personas", valor: { precio: 12000, cadaUno: true } };
  const t = datosTicket(r);
  assert.deepEqual([t.desde, t.hasta, t.profe, t.quien, t.nombre], ["18:00", "19:00", "Augusto", "Alumno", "Pérez Juan"]);
  assert.deepEqual(t.precios, [["Clase", "2 personas"], ["Se paga al profe", "$12.000 c/u"]]);
  assert.deepEqual(datosTicket({ ...r, nombre: "Clase Profe Augusto", valor: null }).precios, [["Se paga", "Al profe"]]);
  assert.doesNotMatch(textoTicket(r, { direccion: "x", ciudad: "y" }), /seña|cancha en/i);
});
test("planilla semanal: solo agrega y quita lo que cambió", () => {
  const guardados = [horario(1, "18:00"), horario(3, "18:30")];
  const c = cambiosDeHorarios(guardados, new Set(["1-1080", "5-1200"]));
  assert.deepEqual(c, { quitar: [guardados[1]], agregar: [{ dia_semana: 5, inicio: 1200 }] });
});
test("ticket sin nombre (visto por otra persona): sale igual, con el horario", () => {
  const t = datosTicket({ ...clase(1080, 1140), duracion_min: 60, nombre: null });
  assert.deepEqual([t.desde, t.profe, t.nombre, t.precios], ["18:00", "", "", [["Se paga", "Al profe"]]]);
});

const rango = (dia, desde, hasta) => iniciosDe({ desde, hasta }).map((m) => horario(dia, `${String(Math.floor(m / 60)).padStart(2, "0")}:${m % 60 ? "30" : "00"}`));
test("disponibilidad: de 7 a 18 se guarda y se vuelve a leer igual, también cortada al mediodía", () => {
  assert.deepEqual(tramosDe(rango(1, 420, 1080)), [{ desde: 420, hasta: 1080 }]);
  assert.deepEqual(tramosDe([...rango(1, 900, 1080), ...rango(1, 420, 720)]), [{ desde: 420, hasta: 720 }, { desde: 900, hasta: 1080 }]);
  assert.deepEqual(tramosDe(rango(1, 450, 510)), [{ desde: 450, hasta: 510 }]);
});
test("disponibilidad: sin turnos ofrece una clase por hora, sin pasarse del final", () => {
  assert.deepEqual(dias(rango(1, 420, 1080), [], aISO(LUNES, 0)).dias[0].clases.map((c) => c.inicio), [420, 480, 540, 600, 660, 720, 780, 840, 900, 960, 1020]);
});
test("disponibilidad: después de un turno de 1:30 h sigue desde que se libera la cancha", () => {
  const turno = { id: "t", tipo: "turno", estado: "confirmada", inicio: aISO(LUNES, 600), fin: aISO(LUNES, 690) };
  assert.deepEqual(dias(rango(1, 480, 840), [turno], aISO(LUNES, 0)).dias[0].clases.map((c) => [c.inicio, c.fin, c.libre]),
    [[480, 540, true], [540, 600, true], [600, 690, false], [690, 750, true], [750, 810, true]]);
});

const FIJA = { id: "f", tipo: "clase", profesor_id: "p", nombre: "Clase Profe · Pérez Juan", dia_semana: 1, hora: "18:00:00", duracion_min: 60, desde: "2027-01-04", hasta: null, excepciones: ["2027-01-18"], activo: true };
test("clase fija: cae todas las semanas desde su inicio, con las canceladas marcadas", () => {
  assert.deepEqual(fechasDeFija(FIJA, "2026-12-20", "2027-01-31").map((x) => [x.fecha, x.desde, x.cancelada]), [["2027-01-04", 1080, false], ["2027-01-11", 1080, false], ["2027-01-18", 1080, true], ["2027-01-25", 1080, false]]);
  assert.equal(fechasDeFija({ ...FIJA, hasta: "2027-01-11" }, "2027-01-01", "2027-01-31").length, 2);
});
test("clase fija: al terminarla queda la de hoy solo si ya empezó", () => {
  assert.equal(ultimoDiaDeFija(FIJA, "2027-01-11", 1085), "2027-01-11");
  assert.equal(ultimoDiaDeFija(FIJA, "2027-01-11", 600), "2027-01-10");
  assert.equal(ultimoDiaDeFija(FIJA, "2027-01-13", 1200), "2027-01-12");
});
test("clase fija: ocupa el horario del profe en la página Clases", () => {
  const d = proximosDias({ profeId: "p", horarios: [horario(1, "18:00"), horario(1, "19:00")], datos: { reservas: [], fijos: [FIJA] }, desde: LUNES, cantidad: 15, reglas: REGLAS, ahora: aISO(LUNES, 540) }).dias;
  assert.deepEqual([d[0].libres, d[7].libres, d[14].libres], [1, 1, 2]); // el 18/1 no se da y queda libre
});
