/**
 * RINCÓN PÁDEL — servicios/cancelaciones.js
 * Suspender un turno con su motivo, cambiarlo, volver atrás y marcar un día de lluvia (solo admin).
 * Un turno `t` es { desde, hasta, fijo:boolean, ref } (ref = turno fijo o reserva), como en la Agenda.
 */
import { repo } from "../datos/index.js";
import { minutosDesde } from "../padel/tiempo.js";
import { seSuperponen } from "../padel/disponibilidad.js";
import { idCancelacion, idDiaLluvia, motivoDe, resumirCancelaciones } from "../padel/cancelaciones.js";
import { borrarCobroClase, claseDeFijo, claseDeReserva, cobrosDeClase, listarTodo } from "./cobrosClases.js";
import { borrarCobroFijo, cobroDeFijo } from "./cobrosFijos.js";
import * as T from "./turnos.js";

const TABLA = "cancelaciones";
export const cancelacionesEntre = (desde, hasta) => listarTodo(TABLA, { gte: { fecha: desde }, lte: { fecha: hasta } });

export async function resumenCancelaciones(rango) {
  const [filas, fijos] = await Promise.all([cancelacionesEntre(rango.desde, rango.hasta), T.listarFijos()]);
  return resumirCancelaciones(filas, fijos, rango);
}

/** Motivos de varias reservas canceladas: Map id → cancelación. */
export async function motivosDeReservas(reservas) {
  if (!reservas.length) return new Map();
  const fechas = reservas.map((r) => T.diaDeTurno(r.inicio)).sort();
  return new Map((await cancelacionesEntre(fechas[0], fechas.at(-1))).map((c) => [c.id, c]));
}

/** Arma el `t` de una reserva fuera de la Agenda (ficha del alumno, lista de clases), con lo que haga falta para la ventana del motivo. */
export async function turnoDeReserva(r) {
  const fecha = T.diaDeTurno(r.inicio), desde = minutosDesde(fecha, r.inicio), hasta = minutosDesde(fecha, r.fin);
  const t = { desde, hasta, fijo: false, ref: r, id: r.id, fecha, suspendido: r.estado === "cancelada", baja: null, cerrado: false, tomado: false };
  if (!t.suspendido) return t;
  const [{ ocupados, bloqueos }, [baja]] = await Promise.all([T.agendaDia(fecha), repo.listar(TABLA, { eq: { id: r.id } })]);
  return { ...t, baja: baja || null, cerrado: bloqueos.some((b) => b.id === r.id), tomado: ocupados.some((o) => o.ref.id !== r.id && seSuperponen(desde, hasta, o.desde, o.hasta)) };
}

/** Lo anotado como cobro de una clase o de un turno fijo en esa fecha ([] si es una reserva: su cobro va en ella). */
export async function cobrosDelTurno(t, fecha) {
  if (t.ref.tipo !== "clase") {
    const c = t.fijo ? await cobroDeFijo(t.ref.id, fecha) : null;
    return c ? [{ ...c, cobrado: true }] : [];
  }
  return cobrosDeClase(t.fijo ? claseDeFijo(t.ref, fecha, t.desde) : claseDeReserva(t.ref));
}
/** Una clase que no se dio no se debe ni gasta el pack. Lo ya pagado se saca solo si se pide. */
async function sacarCobros(t, fecha, pagados) {
  const cobros = await cobrosDelTurno(t, fecha);
  if (t.ref.tipo !== "clase") { if (pagados) for (const c of cobros) await borrarCobroFijo(c.id); return; }
  await borrarCobroClase(cobros.filter((c) => pagados || !c.cobrado || c.con_pack));
}
/** ¿Ya terminó? Entonces no tiene sentido cerrar su horario en la web. */
export const yaPaso = (t, fecha) => minutosDesde(fecha, new Date().toISOString()) >= t.hasta;

/** Crea la fila o, si ya estaba, la cambia. */
export async function anotar(id, datos) {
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
export async function suspender(t, fecha, { motivo, detalle, cerrar, quitarPagado = false }) {
  // Primero se cierra: así no sale el aviso de "se liberó un horario" a quien espera.
  if (cerrar) await cerrarHorario(t, fecha, motivo);
  try {
    if (t.fijo) await T.liberarFechaFijo(await fijoAhora(t.ref.id), fecha);
    else await T.cancelarReserva(t.ref, true);
  } catch (e) {
    if (cerrar) await T.borrarBloqueo(idCancelacion(t, fecha)).catch(() => {});
    throw e;
  }
  await sacarCobros(t, fecha, quitarPagado).catch((e) => console.warn("[cancelaciones] cobros", e));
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
