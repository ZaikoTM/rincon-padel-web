/** Mañana, tarde y noche: cómo se agrupan los horarios de Turnos en el celular. */
import { minutosAHora } from "./tiempo.js";

const FRANJAS = [
  { id: "manana", nombre: "Mañana", hasta: 13 * 60 },
  { id: "tarde", nombre: "Tarde", hasta: 20 * 60 },
  { id: "noche", nombre: "Noche", hasta: Infinity }, // incluye los inicios después de medianoche (1440, 1470…)
];
const PASO = 30; // en Clases cada horario dice cuánto ocupa
const motivo = (h) => (h.evento ? (h.evento.torneo ? "Torneo" : "Evento") : h.clase ? "Clase" : "Ocupado");

/** [{ id, nombre, horarios, libres, ocupado: ["Ocupado de 21:00 a 23:30", …] }], sin las franjas vacías. */
export function porFranja(horarios) {
  let desde = -Infinity;
  return FRANJAS.map(({ id, nombre, hasta }) => {
    const propios = horarios.filter((h) => h.inicio >= desde && h.inicio < hasta);
    desde = hasta;
    const tramos = [];
    for (const h of propios) {
      if (h.libre) continue;
      const m = motivo(h), ultimo = tramos.at(-1);
      if (ultimo && ultimo.m === m && ultimo.hasta === h.inicio) ultimo.hasta += h.ocupa || PASO;
      else tramos.push({ m, desde: h.inicio, hasta: h.inicio + (h.ocupa || PASO) });
    }
    return { id, nombre, horarios: propios, libres: propios.filter((h) => h.libre).length, ocupado: tramos.map((t) => `${t.m} de ${minutosAHora(t.desde)} a ${minutosAHora(t.hasta)}`) };
  }).filter((f) => f.horarios.length);
}
