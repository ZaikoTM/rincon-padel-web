/**
 * RINCÓN PÁDEL — padel/disponibilidad.js
 * Calcula qué horarios se pueden reservar en un día.
 * Función pura: no toca la base ni la pantalla (la usan la web, el panel y, más adelante, el bot de WhatsApp).
 */
import { horaAMinutos, diaSemana, minutosDesde, aISO } from "./tiempo.js";

export const REGLAS_POR_DEFECTO = {
  primerInicio: "08:00",
  ultimoInicio: "00:30", // después de medianoche
  pasoMinutos: 30,
};

/** ¿Se superponen [a1,a2) y [b1,b2)? */
export function seSuperponen(a1, a2, b1, b2) {
  return a1 < b2 && b1 < a2;
}

/**
 * @param {object} p
 * @param {number} p.duracion           minutos (90 o 120)
 * @param {{desde:number,hasta:number}[]} p.ocupados  rangos ocupados en minutos del día
 * @param {object} [p.reglas]
 * @param {number|null} [p.minimoInicio] no ofrecer inicios antes de este minuto (ej. "ahora" si es hoy)
 * @returns {{inicio:number, fin:number, libre:boolean}[]}
 */
export function calcularHorarios({ duracion, ocupados = [], reglas = REGLAS_POR_DEFECTO, minimoInicio = null }) {
  const primero = horaAMinutos(reglas.primerInicio);
  const ultimoBruto = horaAMinutos(reglas.ultimoInicio);
  // Si el último inicio es "menor" que el primero, es después de medianoche.
  const ultimo = ultimoBruto < primero ? ultimoBruto + 1440 : ultimoBruto;
  const paso = reglas.pasoMinutos || 30;

  const salida = [];
  for (let inicio = primero; inicio <= ultimo; inicio += paso) {
    if (minimoInicio !== null && inicio < minimoInicio) continue;
    const fin = inicio + duracion;
    const libre = !ocupados.some((o) => seSuperponen(inicio, fin, o.desde, o.hasta));
    salida.push({ inicio, fin, libre });
  }
  return salida;
}

/** Solo los libres. */
export function horariosLibres(params) {
  return calcularHorarios(params).filter((h) => h.libre);
}

/**
 * Arma la lista de rangos ocupados de una fecha a partir de reservas, bloqueos y turnos fijos.
 * @param {string} fecha "YYYY-MM-DD"
 * @param {{inicio:string, fin:string, estado:string}[]} reservas   (ISO)
 * @param {{inicio:string, fin:string}[]} bloqueos                   (ISO)
 * @param {{dia_semana:number, hora:string, duracion_min:number, desde?:string, hasta?:string, excepciones?:string[], activo?:boolean}[]} fijos
 */
export function ocupadosDelDia(fecha, { reservas = [], bloqueos = [], fijos = [] } = {}, ahoraISO = new Date().toISOString()) {
  const ocupados = [];
  for (const r of reservas) {
    if (!reservaActiva(r, ahoraISO)) continue;
    ocupados.push({ desde: minutosDesde(fecha, r.inicio), hasta: minutosDesde(fecha, r.fin), tipo: "reserva", ref: r });
  }
  for (const b of bloqueos) {
    ocupados.push({ desde: minutosDesde(fecha, b.inicio), hasta: minutosDesde(fecha, b.fin), tipo: "bloqueo", ref: b });
  }
  for (const f of fijos) {
    const ocurrencia = ocurrenciaFijo(f, fecha);
    if (ocurrencia) ocupados.push({ ...ocurrencia, tipo: "fijo", ref: f });
  }
  return ocupados.sort((a, b) => a.desde - b.desde);
}

/** Una reserva ocupa la cancha si está confirmada/jugada, o si está pendiente de pago y la retención no venció. */
export function reservaActiva(r, ahoraISO = new Date().toISOString()) {
  if (r.estado === "confirmada" || r.estado === "jugada") return true;
  if (r.estado === "pendiente_pago") return !r.vence_retencion || r.vence_retencion > ahoraISO;
  return false;
}

/** Si el turno fijo cae en esa fecha devuelve {desde, hasta} en minutos; si no, null. */
export function ocurrenciaFijo(f, fecha) {
  if (f.activo === false) return null;
  if (diaSemana(fecha) !== Number(f.dia_semana)) return null;
  if (f.desde && fecha < f.desde) return null;
  if (f.hasta && fecha > f.hasta) return null;
  if ((f.excepciones || []).includes(fecha)) return null;
  const [h] = f.hora.split(":").map(Number);
  // Un fijo de 00:30 pertenece al día de turnos anterior (después de medianoche).
  const desde = horaAMinutos(f.hora.slice(0, 5), h < 8);
  return { desde, hasta: desde + Number(f.duracion_min) };
}

/** Convierte un horario calculado a ISO para guardar en la base. */
export function horarioAISO(fecha, h) {
  return { inicio: aISO(fecha, h.inicio), fin: aISO(fecha, h.fin) };
}
