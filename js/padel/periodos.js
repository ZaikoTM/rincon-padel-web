/**
 * RINCÓN PÁDEL — padel/periodos.js
 * Períodos para mirar lo recaudado (día, semana, últimas semanas, mes, histórico, fechas a mano).
 * Reglas puras, sin pantalla ni base de datos.
 */
import { diaSemana, etiquetaDia, sumarDias } from "./tiempo.js";

/** Desde este día cuentan los números de plata. Lo anterior sigue guardado, pero no se suma. */
export const INICIO_COBROS = "2026-12-21";
const SIN_FIN = "2099-12-31";

export const MODOS = [["dia", "Día"], ["semana", "Semana"], ["4sem", "Últimas 4 semanas"], ["mes", "Mes"], ["historico", "Histórico"], ["rango", "Elegir fechas"]];

const lunes = (f) => sumarDias(f, -((diaSemana(f) + 6) % 7));
const primero = (f) => f.slice(0, 7) + "-01";
const ultimo = (f) => { const [a, m] = f.split("-").map(Number); return new Date(Date.UTC(a, m, 0)).toISOString().slice(0, 10); };
const corta = (f) => f.split("-").reverse().join("/");
export const nombreMes = (f) => {
  const t = new Date(f.slice(0, 7) + "-01T12:00:00Z").toLocaleDateString("es-AR", { month: "long", year: "numeric", timeZone: "UTC" });
  return t[0].toUpperCase() + t.slice(1);
};

/**
 * Fechas de un período. `ancla` es un día cualquiera de ese día/semana/mes.
 * Devuelve { desde, hasta, texto, anterior, siguiente }: los dos últimos son el ancla del período vecino
 * (null si no se puede mover). Nunca empieza antes de INICIO_COBROS.
 */
export function rangoDe({ modo, ancla, desde, hasta }, hoy) {
  let d, h, texto = "";
  if (modo === "dia") {
    d = h = ancla;
    texto = `${ancla === hoy ? "Hoy, " : ancla === sumarDias(hoy, -1) ? "Ayer, " : ""}${etiquetaDia(ancla).toLowerCase()}`;
    texto = texto[0].toUpperCase() + texto.slice(1);
  } else if (modo === "semana") {
    d = lunes(ancla); h = sumarDias(d, 6);
  } else if (modo === "4sem") {
    h = sumarDias(lunes(hoy), 6); d = sumarDias(h, -27);
  } else if (modo === "mes") {
    d = primero(ancla); h = ultimo(ancla);
    texto = nombreMes(ancla) + (d < INICIO_COBROS && h >= INICIO_COBROS ? ` (desde el ${etiquetaDia(INICIO_COBROS).toLowerCase()})` : "");
  } else if (modo === "historico") {
    d = INICIO_COBROS; h = SIN_FIN; texto = `Desde el ${corta(INICIO_COBROS)}`;
  } else {
    d = desde; h = hasta;
  }
  const navegable = ["dia", "semana", "mes"].includes(modo);
  const anterior = navegable && d > INICIO_COBROS ? sumarDias(d, -1) : null;
  if (d < INICIO_COBROS) d = INICIO_COBROS;
  if (!texto) texto = `${corta(d)} al ${corta(h)}`;
  if (modo === "semana" && lunes(hoy) === lunes(ancla)) texto = `Esta semana, ${texto}`;
  return { desde: d, hasta: h, texto, anterior, siguiente: navegable ? sumarDias(h, 1) : null };
}

/** Día en el que cuenta un cobro de clase. El pack del mes en que se empezó a contar tiene fecha 1º, pero vale igual. */
export const diaDeCobro = (c) => (c.concepto === "pack" && c.fecha === primero(INICIO_COBROS) && c.fecha < INICIO_COBROS ? INICIO_COBROS : c.fecha);
export const cobroEnRango = (c, { desde, hasta }) => { const f = diaDeCobro(c); return f >= INICIO_COBROS && f >= desde && f <= hasta; };
