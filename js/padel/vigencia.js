/**
 * RINCÓN PÁDEL — padel/vigencia.js
 * Qué es "próximo" y qué ya pasó (torneos y eventos), siempre con hora de Argentina.
 * El club cierra 02:30 y un torneo se puede estirar: el último día recién se da por
 * terminado a las 06:00 de la mañana siguiente, así no pasa a históricos con gente jugando.
 */
import { aISO } from "./tiempo.js";

const FIN_DEL_DIA = 1440 + 6 * 60; // minutos desde las 00:00 del último día

/** Terminado: marcado como finalizado en el panel, o ya pasó su último día. */
export function torneoTerminado(t, ahora = new Date()) {
  if (t.estado === "finalizado") return true;
  const ultimo = t.fecha_fin || t.fecha_inicio;
  return !!ultimo && ahora >= new Date(aISO(ultimo, FIN_DEL_DIA));
}

/** { proximos: del más cercano al más lejano, historicos: del más nuevo al más viejo } */
export function separarTorneos(torneos, ahora = new Date()) {
  const porFecha = [...torneos].sort((a, b) => (a.fecha_inicio < b.fecha_inicio ? -1 : a.fecha_inicio > b.fecha_inicio ? 1 : 0));
  return {
    proximos: porFecha.filter((t) => !torneoTerminado(t, ahora)),
    historicos: porFecha.filter((t) => torneoTerminado(t, ahora)).reverse(),
  };
}

/** Evento pasado: cuando terminó y además terminó su día (medianoche); sin hora de fin, igual que un torneo. */
export function eventoPasado(e, ahora = new Date()) {
  const hasta = e.hasta === null || e.hasta === undefined ? FIN_DEL_DIA : Math.max(Number(e.hasta), 1440);
  return ahora >= new Date(aISO(e.fecha_fin || e.fecha, hasta));
}
