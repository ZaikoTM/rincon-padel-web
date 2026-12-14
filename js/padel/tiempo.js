/**
 * RINCÓN PÁDEL — padel/tiempo.js
 * Utilidades de fecha/hora. Argentina no tiene horario de verano: siempre UTC-03:00.
 * Un "día de turnos" empieza 00:00 de la fecha y puede seguir después de medianoche
 * (el último turno arranca 00:30 del día siguiente y termina 02:30). Por eso las horas se
 * manejan como MINUTOS desde las 00:00 de la fecha del día de turnos (00:30 del día siguiente = 1470).
 */

export const OFFSET_AR = "-03:00";
const MS_MIN = 60000;

/** "08:00" → 480 ; "00:30" con despuesDeMedianoche → 1470 */
export function horaAMinutos(hhmm, despuesDeMedianoche = false) {
  const [h, m] = hhmm.split(":").map(Number);
  const total = h * 60 + m;
  return despuesDeMedianoche ? total + 1440 : total;
}

/** 1470 → "00:30" */
export function minutosAHora(min) {
  const m = ((min % 1440) + 1440) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
}

/** Fecha "2026-12-20" + minutos → ISO con zona horaria argentina */
export function aISO(fecha, minutos) {
  const base = new Date(`${fecha}T00:00:00${OFFSET_AR}`);
  return new Date(base.getTime() + minutos * MS_MIN).toISOString();
}

/** ISO → minutos relativos a las 00:00 (hora AR) de la fecha dada */
export function minutosDesde(fecha, iso) {
  const base = new Date(`${fecha}T00:00:00${OFFSET_AR}`).getTime();
  return Math.round((new Date(iso).getTime() - base) / MS_MIN);
}

/** Fecha de hoy en Argentina, "YYYY-MM-DD" */
export function hoyAR(ahora = new Date()) {
  const ar = new Date(ahora.getTime() - 3 * 3600 * 1000);
  return ar.toISOString().slice(0, 10);
}

export function sumarDias(fecha, dias) {
  const d = new Date(`${fecha}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
}

/** 0 = domingo … 6 = sábado (igual que Date.getDay) */
export function diaSemana(fecha) {
  return new Date(`${fecha}T12:00:00Z`).getUTCDay();
}

const DIAS = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];
const DIAS_LARGOS = ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"];
const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

export function etiquetaDia(fecha, largo = false) {
  const [, m, d] = fecha.split("-").map(Number);
  const dia = (largo ? DIAS_LARGOS : DIAS)[diaSemana(fecha)];
  return largo ? `${dia} ${d} de ${MESES[m - 1]}` : `${dia} ${d}/${m}`;
}

export function partesDia(fecha) {
  const [, m, d] = fecha.split("-").map(Number);
  return { corto: DIAS[diaSemana(fecha)], numero: d, mes: MESES[m - 1] };
}

export function formatoPesos(n) {
  return "$" + Math.round(n).toLocaleString("es-AR");
}

export function duracionTexto(min) {
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m ? `${h}:${String(m).padStart(2, "0")} h` : `${h} h`;
}
