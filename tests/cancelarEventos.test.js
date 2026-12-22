/** Cancelar eventos y torneos: libera el horario, sale de la web, no borra inscriptos y se puede deshacer. */
import test from "node:test";
import assert from "node:assert/strict";
import { usarRepo } from "../js/datos/index.js";
import * as Ev from "../js/servicios/cancelarEventos.js";
import { listarTorneos, estadoInscripcion } from "../js/servicios/torneos.js";
import * as C from "../js/padel/cancelaciones.js";
import * as R from "../js/offline/reglas.js";

const ar = (f, h) => new Date(`${f}T${h}:00-03:00`).toISOString();
const bloqueo = (id, f, desde, f2, hasta, extra = {}) => ({ id, inicio: ar(f, desde), fin: ar(f2, hasta), motivo: "Evento", etiqueta: "PadelVi vs Tu Bazar - SUMA 13", torneo_id: null, imagen_url: "/flyer.webp", detalle: "Equipos", ...extra });

function base(datos) {
  const d = { cancelaciones: [], bloqueos: [], torneos: [], eventos: [], inscripciones: [], reservas: [], turnos_fijos: [], inscripcion_pagos: [], ...datos };
  usarRepo({
    listar: async (t, f) => structuredClone(R.filtrar(d[t], f)),
    obtener: async (t, campo, v) => structuredClone(d[t].find((x) => x[campo] === v) || null),
    insertar: async (t, x) => { if (d.falla === t) throw new Error("sin red"); d[t].push(structuredClone(x)); return x; },
    actualizar: async (t, id, c) => Object.assign(d[t].find((x) => x.id === id), c),
    borrar: async (t, id) => { d[t] = d[t].filter((x) => x.id !== id); },
  });
  return d;
}

test("cancelar un evento por lluvia libera el horario y deshacer lo deja igual", async () => {
  const b = bloqueo("b1", "2030-12-22", "21:30", "2030-12-23", "02:30");
  const d = base({ bloqueos: [b], eventos: [{ id: "e1", titulo: "PadelVi vs. Tu Bazar – Suma 13", fecha: "2030-12-22", activo: true, torneo_id: null }] });
  await Ev.cancelarEvento(await Ev.objetivoDeBloqueo(b), { motivo: "lluvia" });
  assert.equal(d.bloqueos.length, 0);
  assert.equal(d.eventos[0].activo, false);
  const [c] = d.cancelaciones;
  assert.deepEqual([c.id, c.tipo, c.fecha, c.hora, c.duracion_min, c.motivo], ["b1", "evento", "2030-12-22", 1290, 300, "lluvia"]);
  const [s] = C.suspendidosDelDia("2030-12-22", { cancelaciones: d.cancelaciones });
  assert.deepEqual([s.desde, s.hasta, s.evento], [1290, 1590, true]);
  await Ev.deshacerCancelacion(c);
  assert.deepEqual(d.bloqueos, [b]);
  assert.equal(d.eventos[0].activo, true);
  assert.equal(d.cancelaciones.length, 0);
});

test("si no se puede guardar la copia, no se borra nada", async () => {
  const b = bloqueo("b1", "2030-12-22", "21:30", "2030-12-23", "02:30");
  const d = base({ bloqueos: [b], falla: "cancelaciones" });
  await assert.rejects(Ev.cancelarEvento(await Ev.objetivoDeBloqueo(b), { motivo: "lluvia" }));
  assert.deepEqual(d.bloqueos, [b]);
});

const torneo = { id: "t1", nombre: "Open", fecha_inicio: "2030-12-21", estado: "inscripcion" };
const jornadas = () => [bloqueo("j1", "2030-12-21", "10:00", "2030-12-21", "20:00", { torneo_id: "t1" }), bloqueo("j2", "2030-12-22", "10:00", "2030-12-22", "20:00", { torneo_id: "t1" })];

test("cancelar un torneo libera todas sus jornadas, conserva inscriptos y vuelve como estaba", async () => {
  const d = base({ torneos: [{ ...torneo }], bloqueos: [...jornadas(), bloqueo("x", "2030-12-23", "10:00", "2030-12-23", "11:00")], inscripciones: [{ id: "i1", torneo_id: "t1" }] });
  await Ev.cancelarEvento(await Ev.objetivoDeTorneo(d.torneos[0]), { motivo: "otro", detalle: "faltan parejas" });
  assert.deepEqual(d.bloqueos.map((b) => b.id), ["x"]);
  assert.equal(d.inscripciones.length, 1);
  assert.equal((await listarTorneos()).length, 0);
  assert.equal((await listarTorneos({ incluirBorradores: true })).length, 1);
  assert.equal(estadoInscripcion(d.torneos[0]).abierta, false);
  await Ev.cambiarMotivoEvento(d.cancelaciones[1], { motivo: "lluvia", detalle: "" });
  assert.deepEqual(d.cancelaciones.map((c) => c.motivo), ["lluvia", "lluvia"]);
  await Ev.deshacerCancelacion(d.cancelaciones[1]);
  assert.equal(d.torneos[0].estado, "inscripcion");
  assert.equal(d.bloqueos.length, 3);
  assert.equal(d.cancelaciones.length, 0);
});

test("liberar solo un horario deja el torneo en pie", async () => {
  const d = base({ torneos: [{ ...torneo }], bloqueos: jornadas() });
  await Ev.cancelarEvento(await Ev.objetivoDeBloqueo(d.bloqueos[1]), { motivo: "lluvia", soloHorario: true });
  assert.equal(d.torneos[0].estado, "inscripcion");
  assert.deepEqual(d.bloqueos.map((b) => b.id), ["j1"]);
  assert.equal(d.cancelaciones[0].tipo, "evento");
  await Ev.deshacerCancelacion(d.cancelaciones[0]);
  assert.equal(d.bloqueos.find((b) => b.id === "j2").torneo_id, "t1");
});

test("al deshacer avisa si alguien tomó el horario", async () => {
  const b = bloqueo("b1", "2030-12-22", "21:30", "2030-12-23", "02:30");
  const d = base({ bloqueos: [b] });
  await Ev.cancelarEvento(await Ev.objetivoDeBloqueo(b), { motivo: "lluvia" });
  d.reservas.push({ id: "r1", nombre: "Juan", estado: "confirmada", inicio: ar("2030-12-22", "22:00"), fin: ar("2030-12-22", "23:30"), duracion_min: 90 });
  assert.deepEqual((await Ev.crucesAlDeshacer(d.cancelaciones[0])).map((x) => [x.nombre, x.desde]), [["Juan", 1320]]);
});

test("un evento que no ocupa la cancha también se cancela, y ninguno cuenta como cliente que cancela", async () => {
  const e = { id: "e9", titulo: "Clínica", fecha: "2030-12-24", desde: 600, hasta: 720, activo: true, torneo_id: null };
  const d = base({ eventos: [e] });
  await Ev.cancelarEvento(await Ev.objetivoDeEvento(e), { motivo: "cliente" });
  assert.deepEqual([d.cancelaciones[0].id, d.cancelaciones[0].duracion_min, d.eventos[0].activo], ["e9", 120, false]);
  assert.equal(C.textoMotivo(d.cancelaciones[0]), "Canceló el organizador");
  const r = C.resumirCancelaciones(d.cancelaciones, [], { desde: "2030-12-01", hasta: "2030-12-31" });
  assert.deepEqual([r.total, r.clientes.length], [1, 0]);
});

test("sin conexión: se anota cancelar, no editar un torneo; si la copia no entra, el horario no se borra", () => {
  assert.ok(R.sePuedeAnotar("actualizar", "torneos", { estado: "cancelado" }));
  assert.ok(!R.sePuedeAnotar("actualizar", "torneos", { nombre: "x" }));
  assert.ok(!R.sePuedeAnotar("borrar", "eventos", {}));
  const copia = { n: 1, estado: "conflicto", accion: "insertar", tabla: "cancelaciones", id: "b1", valores: {} };
  const libera = { n: 2, estado: "pendiente", accion: "borrar", tabla: "bloqueos", id: "b1", valores: {} };
  assert.equal(R.frenadaPor(libera, [copia, libera]), copia);
});
