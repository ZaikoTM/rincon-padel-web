import test from "node:test";
import assert from "node:assert/strict";
import { resumirOcupacion } from "../js/padel/ocupacion.js";
import { aISO } from "../js/padel/tiempo.js";
import { idCuentaFijo } from "../js/padel/consumos.js";

const id = (n) => `11111111-1111-4111-8111-${String(n).padStart(12, "0")}`;
const reserva = (n, fecha, hora, min, extra = {}) => ({ id: id(n), inicio: aISO(fecha, hora * 60), fin: aISO(fecha, hora * 60 + min), duracion_min: min, tipo: "turno", estado: "confirmada", precio_total: 20000, nombre: "X", ...extra });
const fijo = (n, extra = {}) => ({ id: id(n), nombre: "F", dia_semana: 2, hora: "20:00", duracion_min: 120, desde: "2026-12-01", hasta: null, excepciones: [], activo: true, tipo: "turno", ...extra });
const duraciones = [{ minutos: 90, precio: 20000 }, { minutos: 120, precio: 25000 }];
const dia = { desde: "2026-12-22", hasta: "2026-12-22" }; // martes
const despues = { ahora: "2026-12-26T15:00:00Z" };
const cerca = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} ≠ ${b}`);

test("ocupación del día: cada tipo por separado y nada cuenta dos veces", () => {
  const r = resumirOcupacion({
    reservas: [reserva(1, dia.desde, 18, 90), reserva(2, dia.desde, 10, 60, { tipo: "clase", precio_total: 0 }), reserva(3, dia.desde, 24, 90), reserva(4, dia.desde, 14, 90, { estado: "ausente" })],
    fijos: [fijo(5)],
    bloqueos: [{ id: id(6), inicio: aISO(dia.desde, 19 * 60), fin: aISO(dia.desde, 21 * 60), etiqueta: "Copa", motivo: "" }], // pisa 30 min del turno y 1 h del fijo
    duraciones, esTorneo: () => true,
  }, dia, despues);
  assert.deepEqual(r.porTipo.map((t) => [t.id, t.horas]), [["turnos", 3], ["fijos", 2], ["clases", 1], ["eventos", 0], ["torneos", 0.5]]);
  assert.equal(r.total.disponibles, 18); cerca(r.total.ocupacion, 6.5 / 18);
  assert.equal(r.porHora[2][16].ocupacion, 1); // medianoche es del mismo día del club
  assert.equal(r.porHora[3][16].ocupacion, null);
  assert.equal(r.perdidos.faltazos, 1);
});

test("sin clases, sus horas no cuentan ni ocupadas ni libres", () => {
  const datos = { reservas: [reserva(1, dia.desde, 10, 60, { tipo: "clase" }), reserva(2, dia.desde, 18, 120)], duraciones };
  const r = resumirOcupacion(datos, dia, { ...despues, clases: false });
  assert.equal(r.total.disponibles, 17); assert.equal(r.total.horas, 2);
  assert.ok(!r.porTipo.some((t) => t.id === "clases"));
  assert.equal(r.porHora[2][2].ocupacion, null);
});

test("lluvia: lo suspendido no cuenta como libre y se estima la plata; lo que cancela el cliente sí queda libre", () => {
  const f = fijo(5, { excepciones: [dia.desde] });
  const base = { fecha: dia.desde, clase: false, detalle: "" };
  const r = resumirOcupacion({
    reservas: [reserva(1, dia.desde, 18, 60, { estado: "cancelada", precio_total: 14000 }), reserva(2, dia.desde, 16, 90, { estado: "cancelada" }), reserva(3, dia.desde, 12, 90, { estado: "cancelada" })],
    fijos: [f], duraciones,
    cancelaciones: [
      { ...base, id: idCuentaFijo(f.id, dia.desde), tipo: "fijo", fijo_id: f.id, nombre: "F", hora: 1200, duracion_min: 120, motivo: "lluvia" },
      { ...base, id: id(1), reserva_id: id(1), tipo: "reserva", nombre: "X", hora: 1080, duracion_min: 60, motivo: "lluvia" },
      { ...base, id: id(8), tipo: "reserva", nombre: "C", clase: true, hora: 600, duracion_min: 60, motivo: "lluvia" },
      { ...base, id: id(2), reserva_id: id(2), tipo: "reserva", nombre: "X", hora: 960, duracion_min: 90, motivo: "cliente" },
    ],
    bloqueos: [{ id: idCuentaFijo(f.id, dia.desde), inicio: aISO(dia.desde, 1200), fin: aISO(dia.desde, 1320), motivo: "Lluvia" }],
  }, dia, despues);
  assert.equal(r.cerradas, 4); assert.equal(r.total.disponibles, 14); assert.equal(r.total.horas, 0);
  assert.deepEqual(r.lluvia, { dias: [{ fecha: dia.desde, clases: 1, turnos: 2, monto: 39000 }], turnos: 2, clases: 1, monto: 39000 });
  assert.equal(r.perdidos.total, 4); assert.equal(r.perdidos.sinAnotar, 1);
});

test("ingreso por hora: turnos, fijos a precio de lista y clases con cobro y pack", () => {
  const r = resumirOcupacion({
    reservas: [reserva(1, dia.desde, 18, 90), reserva(2, dia.desde, 9, 60, { tipo: "clase" }), reserva(3, dia.desde, 10, 60, { tipo: "clase" }), reserva(4, dia.desde, 11, 60, { tipo: "clase" })],
    fijos: [fijo(5)], duraciones,
    preciosClases: [{ grupo: "ninos", nombre: "Pack mensual", precio: 50000, detalle: "8 clases en el mes" }],
    cobros: [{ id: 1, concepto: "clase", reserva_id: id(2), monto: 12000 }, { id: 2, concepto: "clase", reserva_id: id(2), monto: 12000 }, { id: 3, concepto: "clase", reserva_id: id(3), monto: 0, con_pack: true }, { id: 4, concepto: "pack", monto: 50000 }],
  }, dia, despues);
  const x = r.rendimiento;
  cerca(x.turnos.porHora, 20000 / 1.5); assert.equal(x.fijos.porHora, 12500);
  assert.equal(x.clases.monto, 30250); assert.equal(x.clases.porHora, 15125); assert.equal(x.clases.sinCobro, 1);
  cerca(x.total.porHora, (45000 + 30250) / 5.5);
});

test("se cuenta hasta ahora; un período futuro muestra lo reservado", () => {
  const datos = { reservas: [reserva(1, "2026-12-26", 11, 120), reserva(2, "2026-12-26", 20, 90)], duraciones };
  const hoy = { desde: "2026-12-26", hasta: "2099-12-31" }; // son las 12:00
  const r = resumirOcupacion(datos, hoy, despues);
  assert.equal(r.dias, 1); assert.equal(r.total.disponibles, 4); assert.equal(r.total.horas, 1);
  assert.equal(r.rendimiento.turnos.cantidad, 1);
  const f = resumirOcupacion({ reservas: [reserva(3, "2026-12-28", 20, 90)], duraciones }, { desde: "2026-12-28", hasta: "2026-12-28" }, despues);
  assert.equal(f.futuro, true); assert.equal(f.total.horas, 1.5);
});

test("franjas muertas: las más vacías primero y, si empatan, las que están cerca del movimiento", () => {
  const reservas = Array.from({ length: 7 }, (_, i) => reserva(i + 1, `2026-12-${21 + i}`, 20, 120));
  const r = resumirOcupacion({ reservas, duraciones }, { desde: "2026-12-21", hasta: "2026-12-27" }, { ahora: "2026-12-29T15:00:00Z" });
  assert.equal(r.muertas.length, 5);
  assert.ok(r.muertas.every((m) => m.ocupacion === 0 && [18 * 60, 22 * 60].includes(m.desde)));
  assert.equal(r.vacias, 56);
});
