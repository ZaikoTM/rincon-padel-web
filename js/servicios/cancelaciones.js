/**
 * RINCÓN PÁDEL — servicios/cancelaciones.js
 * Suspender un turno con su motivo, cambiarlo, volver atrás y marcar un día de lluvia (solo admin).
 * Un turno `t` es { desde, hasta, fijo:boolean, ref } (ref = turno fijo o reserva), como en la Agenda.
 */
import { repo } from "../datos/index.js";
import { idCancelacion, idDiaLluvia, motivoDe, resumirCancelaciones } from "../padel/cancelaciones.js";
import { listarTodo } from "./cobrosClases.js";
import * as T from "./turnos.js";

const TABLA = "cancelaciones";
export const cancelacionesEntre = (desde, hasta) => listarTodo(TABLA, { gte: { fecha: desde }, lte: { fecha: hasta } });

export async function resumenCancelaciones(rango) {
  const [filas, fijos] = await Promise.all([cancelacionesEntre(rango.desde, rango.hasta), T.listarFijos()]);
  return resumirCancelaciones(filas, fijos, rango);
}

/** Crea la fila o, si ya estaba, la cambia. */
async function anotar(id, datos) {
  const [ya] = await repo.listar(TABLA, { eq: { id } });
  if (ya) return repo.actualizar(TABLA, id, { motivo: datos.motivo, detalle: datos.detalle });
  return repo.insertar(TABLA, { id, ...datos });
}
const anotarTurno = (t, fecha, { motivo, detalle = "" }) => anotar(idCancelacion(t, fecha), {
  tipo: t.fijo ? "fijo" : "reserva", fecha, fijo_id: t.fijo ? t.ref.id : null, reserva_id: t.fijo ? null : t.ref.id,
  nombre: t.ref.nombre || "", clase: t.ref.tipo === "clase", hora: t.desde, duracion_min: t.hasta - t.desde, motivo, detalle,
});

/** Que ese horario figure ocupado en la web (nadie lo reserva y no salen avisos de "se liberó"). */
async function cerrarHorario(t, fecha, motivo) {
  const id = idCancelacion(t, fecha);
  if ((await repo.listar("bloqueos", { eq: { id } })).length) return;
  await repo.insertar("bloqueos", { id, ...T.rangoISO(fecha, t.desde, t.hasta - t.desde), motivo: motivoDe(motivo).texto });
}
const fijoAhora = async (id) => {
  const f = (await T.listarFijos()).find((x) => x.id === id);
  if (!f) throw new Error("Ese turno fijo ya no existe. Recargá la página.");
  return f;
};

/**
 * El turno no se juega: libera esa fecha (fijo) o cancela la reserva, y guarda el motivo.
 * Devuelve false si se liberó pero el motivo no se pudo guardar.
 */
export async function suspender(t, fecha, { motivo, detalle, cerrar }) {
  // Primero se cierra: así no sale el aviso de "se liberó un horario" a quien espera.
  if (cerrar) await cerrarHorario(t, fecha, motivo);
  try {
    if (t.fijo) await T.liberarFechaFijo(await fijoAhora(t.ref.id), fecha);
    else await T.cancelarReserva(t.ref, true);
  } catch (e) {
    if (cerrar) await T.borrarBloqueo(idCancelacion(t, fecha)).catch(() => {});
    throw e;
  }
  try { await anotarTurno(t, fecha, { motivo, detalle }); return true; } catch (e) { console.warn("[cancelaciones]", e); return false; }
}

/** Cambia el motivo de un turno ya suspendido, y si su horario se puede reservar o no. */
export async function cambiarMotivo(t, fecha, { motivo, detalle, cerrar }) {
  await anotarTurno(t, fecha, { motivo, detalle });
  if (cerrar && !t.cerrado) await cerrarHorario(t, fecha, motivo);
  if (!cerrar && t.cerrado) await T.borrarBloqueo(t.id);
}

/** Al final se juega: el turno vuelve a la Agenda, si nadie tomó el horario. */
export async function reponer(t, fecha) {
  await T.verificarLibre(fecha, t.desde, t.hasta, t.id);
  if (t.fijo) await T.reponerFechaFijo(await fijoAhora(t.ref.id), fecha);
  else await T.actualizarReserva(t.ref.id, { estado: "confirmada", cancelada_en: null, inicio: t.ref.inicio, fin: t.ref.fin });
  if (t.cerrado) await T.borrarBloqueo(t.id);
  if (t.baja) await repo.borrar(TABLA, t.id);
}

/** Marca el día como lluvioso y suspende los turnos elegidos. Devuelve { listos, fallaron: [{ t, error }], sinMotivo }. */
export async function marcarLluvia(fecha, turnos, { cerrar }) {
  const r = { listos: 0, fallaron: [], sinMotivo: 0 };
  await anotar(idDiaLluvia(fecha), { tipo: "dia", fecha, motivo: "lluvia", detalle: "" });
  for (const t of turnos) {
    try {
      if (!(await suspender(t, fecha, { motivo: "lluvia", detalle: "", cerrar }))) r.sinMotivo++;
      r.listos++;
    } catch (error) { r.fallaron.push({ t, error }); }
  }
  return r;
}
export const quitarLluvia = (fecha) => repo.borrar(TABLA, idDiaLluvia(fecha));
