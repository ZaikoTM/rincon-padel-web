/**
 * RINCÓN PÁDEL — calendario.js
 * Links para "Agregar a Google Calendar" (turnos, torneos, partidos).
 */
const formato = (d) => new Date(d).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");

/** Evento con hora (ISO de inicio y fin). */
export function linkGoogleCalendar({ titulo, inicio, fin, detalle = "", lugar = "" }) {
  const p = new URLSearchParams({ action: "TEMPLATE", text: titulo, dates: `${formato(inicio)}/${formato(fin)}`, details: detalle, location: lugar, ctz: "America/Argentina/Buenos_Aires" });
  return `https://calendar.google.com/calendar/render?${p}`;
}

/** Evento de día completo (fechas "AAAA-MM-DD", fin inclusive). */
export function linkGoogleCalendarDias({ titulo, desde, hasta, detalle = "", lugar = "" }) {
  const d = (f) => f.replace(/-/g, "");
  const fin = new Date((hasta || desde) + "T12:00:00Z");
  fin.setUTCDate(fin.getUTCDate() + 1);
  const p = new URLSearchParams({ action: "TEMPLATE", text: titulo, dates: `${d(desde)}/${fin.toISOString().slice(0, 10).replace(/-/g, "")}`, details: detalle, location: lugar });
  return `https://calendar.google.com/calendar/render?${p}`;
}
