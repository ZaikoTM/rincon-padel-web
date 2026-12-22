/**
 * RINCÓN PÁDEL — servicios/cancelarEventos.js
 * Cancelar un evento o un torneo con su motivo, liberar sus horarios y poder deshacerlo (solo admin).
 * Lo que se saca de la web queda copiado en `cancelaciones.guardado` ANTES de borrar nada.
 * Las inscripciones, los pagos y los resultados de un torneo no se tocan.
 */
import { repo } from "../datos/index.js";
import { minutosDesde } from "../padel/tiempo.js";
import { seSuperponen } from "../padel/disponibilidad.js";
import { filasDeCancelacion, mismoNombre } from "../padel/cancelaciones.js";
import { anotar, cancelacionesEntre } from "./cancelaciones.js";
import { cobrado, listarPagos } from "./planilla.js";
import * as T from "./turnos.js";

const TABLA = "cancelaciones";
const eventosDeInicio = (filtro) => repo.listar("eventos", filtro).catch((e) => { console.warn("[eventos]", e); return []; });
const visibles = (eventos) => eventos.filter((e) => e.activo !== false).map((e) => e.id);

/* ---------- Qué se cancela ---------- */
/** Todo lo de un torneo que todavía ocupa la cancha. Las jornadas que ya se jugaron quedan como están. */
export async function objetivoDeTorneo(torneo) {
  const [todos, eventos] = await Promise.all([repo.listar("bloqueos", { eq: { torneo_id: torneo.id }, orden: "inicio" }), eventosDeInicio({ eq: { torneo_id: torneo.id } })]);
  const faltan = todos.filter((b) => new Date(b.fin) > new Date());
  return { nombre: torneo.nombre, torneo, bloqueos: faltan.length ? faltan : todos, eventos: visibles(eventos), fecha: torneo.fecha_inicio };
}

/** Un horario marcado como ocupado. Si es de un torneo del club, `torneo` dice cuál (se puede cancelar entero o solo ese horario). */
export async function objetivoDeBloqueo(b) {
  const fecha = T.diaDeTurno(b.inicio);
  const torneo = b.torneo_id ? await repo.obtener("torneos", "id", b.torneo_id) : null;
  const eventos = torneo || !b.etiqueta ? [] : (await eventosDeInicio({ eq: { fecha } })).filter((e) => !e.torneo_id && mismoNombre(e.titulo, b.etiqueta));
  return { nombre: b.etiqueta || torneo?.nombre || b.motivo || "Horario ocupado", torneo, bloqueos: [b], eventos: visibles(eventos), fecha };
}

/** Un evento de Panel → Eventos: si es un torneo o tiene su horario marcado en la Agenda, se cancela todo junto. */
export async function objetivoDeEvento(e) {
  const torneo = e.torneo_id ? await repo.obtener("torneos", "id", e.torneo_id) : null;
  if (torneo && torneo.estado !== "cancelado") return { ...(await objetivoDeTorneo(torneo)), entero: true };
  const { bloqueos } = await T.agendaDia(e.fecha);
  const b = bloqueos.find((x) => x.etiqueta && T.diaDeTurno(x.inicio) === e.fecha && mismoNombre(x.etiqueta, e.titulo));
  if (b) return { ...(await objetivoDeBloqueo({ ...b, torneo_id: null })), bloqueos: [b], eventos: [e.id] };
  return { nombre: e.titulo, torneo: null, bloqueos: [], eventos: [e.id], evento: e, fecha: e.fecha };
}

/** Parejas anotadas y plata cobrada de un torneo, para avisar antes. null si no se pudo consultar. */
export async function inscriptosDe(torneo) {
  try {
    const [parejas, pagos] = await Promise.all([repo.listar("inscripciones", { eq: { torneo_id: torneo.id } }), listarPagos(torneo.id).catch(() => [])]);
    return { parejas: parejas.length, cobrado: pagos.reduce((s, p) => s + cobrado(p), 0) };
  } catch (e) { console.warn("[cancelar] inscriptos", e); return null; }
}

/* ---------- Cancelar ---------- */
/** `soloHorario`: el torneo sigue en pie y se libera nada más que ese horario. */
export async function cancelarEvento(o, { motivo, detalle = "", soloHorario = false }) {
  const filas = filasDeCancelacion(o, { soloHorario });
  // Primero la copia: si no se puede guardar, no se borra nada.
  for (const { id, ...datos } of filas) await anotar(id, { ...datos, motivo, detalle });
  if (filas[0].tipo === "torneo") await repo.actualizar("torneos", o.torneo.id, { estado: "cancelado" });
  for (const b of o.bloqueos) await T.borrarBloqueo(b.id);
  for (const id of filas[0].guardado.eventos) await repo.actualizar("eventos", id, { activo: false });
}

/* ---------- Cambiar el motivo y deshacer ---------- */
/** Un torneo de varios días tiene una fila por jornada: se tratan juntas. */
export async function filasDe(c) {
  return c.tipo === "torneo" && c.torneo_id ? repo.listar(TABLA, { eq: { tipo: "torneo", torneo_id: c.torneo_id } }) : [c];
}
export async function cambiarMotivoEvento(c, { motivo, detalle }) {
  for (const f of await filasDe(c)) await repo.actualizar(TABLA, f.id, { motivo, detalle });
}
/** La cancelación de un torneo (cualquiera de sus filas), o null. */
export const cancelacionDeTorneo = async (torneoId) => (await repo.listar(TABLA, { eq: { tipo: "torneo", torneo_id: torneoId } }))[0] || null;
export const eventosCancelados = async (desde, hasta) => (await cancelacionesEntre(desde, hasta)).filter((c) => c.tipo === "evento" || c.tipo === "torneo");

/** Con qué se cruzaría si vuelve: [{ fecha, desde, hasta, nombre }] */
export async function crucesAlDeshacer(c) {
  const cruces = [];
  for (const { guardado } of await filasDe(c)) {
    const b = guardado?.bloqueo;
    if (!b) continue;
    const fecha = T.diaDeTurno(b.inicio), ini = minutosDesde(fecha, b.inicio), fin = minutosDesde(fecha, b.fin);
    const { ocupados } = await T.agendaDia(fecha);
    for (const x of ocupados) if (x.ref.id !== b.id && seSuperponen(ini, fin, x.desde, x.hasta)) cruces.push({ fecha, desde: x.desde, hasta: x.hasta, nombre: x.ref.nombre || x.ref.etiqueta || x.ref.motivo || "" });
  }
  return cruces;
}

/** Al final se hace: vuelven el horario, el flyer, el torneo como estaba y lo que se veía en Inicio. */
export async function deshacerCancelacion(c) {
  const filas = await filasDe(c);
  for (const { guardado } of filas) {
    const b = guardado?.bloqueo;
    if (b && !(await repo.listar("bloqueos", { eq: { id: b.id } })).length) await repo.insertar("bloqueos", b);
  }
  const { torneo_estado, eventos = [] } = filas[0].guardado || {};
  if (c.tipo === "torneo" && c.torneo_id) await repo.actualizar("torneos", c.torneo_id, { estado: torneo_estado || "borrador" });
  for (const id of eventos) await repo.actualizar("eventos", id, { activo: true }).catch((e) => console.warn("[eventos]", e)); // lo pueden haber borrado
  for (const f of filas) await repo.borrar(TABLA, f.id);
}
