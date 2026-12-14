/**
 * RINCÓN PÁDEL — padel/fixture.js
 * Asigna horarios a los partidos de un torneo en la cancha del club.
 * Tomado del proyecto anterior (slots de duración fija dentro de rangos por día) y mejorado:
 * respeta reservas/bloqueos existentes y evita que una pareja juegue dos partidos seguidos.
 */
import { seSuperponen } from "./disponibilidad.js";

/**
 * @param {object} p
 * @param {{id:any, pareja1:any, pareja2:any}[]} p.partidos   en el orden deseado
 * @param {{fecha:string, desde:number, hasta:number}[]} p.jornadas  rangos en minutos del día
 * @param {number} p.duracion  minutos por partido (ej. 75)
 * @param {Record<string,{desde:number,hasta:number}[]>} [p.ocupados]  por fecha
 * @param {number} [p.descansoMinimo] si entre dos partidos de una pareja quedan estos minutos o menos, se intenta evitar
 * @returns {{asignados:{id:any, fecha:string, inicio:number, fin:number}[], sinLugar:any[]}}
 */
export function programarPartidos({ partidos, jornadas, duracion, ocupados = {}, descansoMinimo = 0 }) {
  const slots = [];
  for (const j of jornadas) {
    const occ = ocupados[j.fecha] || [];
    for (let t = j.desde; t + duracion <= j.hasta; t += duracion) {
      if (!occ.some((o) => seSuperponen(t, t + duracion, o.desde, o.hasta))) {
        slots.push({ fecha: j.fecha, inicio: t, fin: t + duracion });
      }
    }
  }

  const pendientes = [...partidos];
  const asignados = [];
  const ultimoFin = new Map(); // pareja → {fecha, fin}

  const hechos = new Set();
  // Un partido puede depender de otros (ej. ronda 2 de zona o siguiente ronda de llave): va después de ellos.
  const habilitado = (p) => (p.requiere || []).every((id) => hechos.has(id));
  for (const slot of slots) {
    if (!pendientes.length) break;
    // Preferir un partido cuyas parejas no hayan jugado justo antes
    let idx = pendientes.findIndex((p) => {
      if (!habilitado(p)) return false;
      const u1 = ultimoFin.get(p.pareja1), u2 = ultimoFin.get(p.pareja2);
      const seguido = (u) => u && u.fecha === slot.fecha && slot.inicio - u.fin <= descansoMinimo;
      return !seguido(u1) && !seguido(u2);
    });
    if (idx === -1) idx = pendientes.findIndex(habilitado);
    if (idx === -1) continue;
    const [p] = pendientes.splice(idx, 1);
    asignados.push({ id: p.id, fecha: slot.fecha, inicio: slot.inicio, fin: slot.fin });
    hechos.add(p.id);
    ultimoFin.set(p.pareja1, { fecha: slot.fecha, fin: slot.fin });
    ultimoFin.set(p.pareja2, { fecha: slot.fecha, fin: slot.fin });
  }
  return { asignados, sinLugar: pendientes.map((p) => p.id), slotsDisponibles: slots.length };
}
