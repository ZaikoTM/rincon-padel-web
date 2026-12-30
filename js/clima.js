/**
 * RINCÓN PÁDEL — clima.js
 * Pronóstico hora a hora para la cancha con Open-Meteo (sin clave). Se vuelve a pedir cada 15 minutos.
 * Todo se cuenta sobre el "día de turnos" (de 8 a 2:30 del día siguiente) y, si es hoy, solo lo que falta:
 * una lluvia de las 6 de la mañana no tiene que figurar para quien reserva a la noche.
 *
 * De dónde sale el %: la probabilidad de Open-Meteo mide "más de 0,1 mm en 3 horas", así que marca 100% por
 * una llovizna y estira la lluvia a las horas de al lado. Por eso, para lo cercano, se mira hora por hora cuántos de
 * seis pronósticos del mundo (MODELOS) dan lluvia de verdad. De 2 a 4 días vista, donde ninguno acierta la hora,
 * va pesando de a poco la probabilidad de Open-Meteo. Si los seis no responden, se usa solo esa.
 * Si no hay conexión o falla, usa lo último guardado (hasta 3 horas) o devuelve null y la web sigue sin clima.
 */
import { CLUB } from "./config.js";
import { hoyAR, sumarDias, minutosDesde } from "./padel/tiempo.js";

const CLAVE = "rp-clima-v2";
const VIGENCIA = 15 * 60000;
const VENCE = 3 * 3600000;
const DESDE = 8, HASTA = 26; // horas del día de turnos: la 26 es la de las 2 de la mañana

const ICONOS = [
  [[0], "☀️", "Despejado"], [[1], "🌤️", "Mayormente despejado"], [[2], "⛅", "Parcialmente nublado"], [[3], "☁️", "Nublado"],
  [[45, 48], "🌫️", "Niebla"], [[51, 53, 55, 56, 57], "🌦️", "Llovizna"], [[61, 63, 66, 80, 81], "🌧️", "Lluvia"],
  [[65, 67, 82], "🌧️", "Lluvia fuerte"], [[71, 73, 75, 77, 85, 86], "🌨️", "Nieve"], [[95, 96, 99], "⛈️", "Tormenta"],
];
export function describir(codigo) {
  const e = ICONOS.find(([cs]) => cs.includes(codigo));
  return e ? { icono: e[1], texto: e[2] } : { icono: "🌡️", texto: "" };
}

/** Ícono de una hora: lluvia solo con más del 60% (pedido del club); hasta ahí, nublado. Sin sol a la noche. */
function iconoHora(codigo, lluvia, esDia) {
  const nivel = nivelLluvia(lluvia);
  if (nivel === 2) return codigo >= 95 ? "⛈️" : "🌧️";
  if (nivel === 1 || codigo >= 51) return "☁️";
  if (!esDia) return codigo <= 1 ? "⭐" : codigo === 2 ? "☁️" : describir(codigo).icono;
  return describir(codigo).icono;
}

const MODELOS = ["ecmwf_ifs", "gfs_global", "icon_global", "gem_global", "meteofrance_arpege_world", "ukmo_global_deterministic_10km"];
const MOJA = 0.15; // mm en la hora: menos que esto no moja la cancha

/** Probabilidad de lluvia de una hora, de a 5. porModelo = mm que da cada pronóstico; faltan = horas hasta ese momento. */
export function lluviaHora(probabilidad, porModelo, faltan) {
  const validos = porModelo.filter((x) => x != null);
  if (validos.length < 3) return Math.round(probabilidad / 5) * 5;
  const acuerdo = (100 * validos.filter((x) => x >= MOJA).length) / validos.length;
  const peso = Math.min(0.85, Math.max(0, (96 - faltan) / 48));
  return Math.round((peso * acuerdo + (1 - peso) * probabilidad) / 5) * 5;
}

let enCurso = null;
const leer = () => { try { return JSON.parse(localStorage.getItem(CLAVE) || "null"); } catch { return null; } };

/**
 * @typedef {{h:number, lluvia:number, temp:number, codigo:number, icono:string}} Hora  h = horas desde las 00:00 del día de turnos (25 = 1 de la mañana)
 * @typedef {{lluvia:number, max:number, min:number, icono:string, texto:string, titulo:string, detalle:string, horas:Hora[]}} Dia
 * @returns {Promise<{dias: Map<string, Dia>, actualizado: number} | null>}
 */
export async function pronostico() {
  const guardado = leer();
  if (guardado && Date.now() - guardado.t < VIGENCIA) return armar(guardado.d, guardado.t);
  enCurso ||= pedir().finally(() => { enCurso = null; });
  const nuevo = await enCurso;
  if (nuevo) return armar(nuevo.d, nuevo.t);
  return guardado && Date.now() - guardado.t < VENCE ? armar(guardado.d, guardado.t) : null;
}

async function bajar(parametros) {
  const { lat = -31.8747, lng = -59.0238 } = CLUB.mapa || {};
  const ctrl = new AbortController();
  const corte = setTimeout(() => ctrl.abort(), 6000);
  try {
    const r = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lng}&timezone=America%2FArgentina%2FBuenos_Aires&${parametros}`, { signal: ctrl.signal, cache: "no-store" });
    const d = r.ok ? await r.json() : null;
    return d?.hourly?.time ? d : null;
  } catch {
    return null;
  } finally {
    clearTimeout(corte);
  }
}

async function pedir() {
  const [d, m] = await Promise.all([
    bajar("hourly=precipitation_probability,weather_code,temperature_2m,is_day&forecast_days=16"),
    bajar(`hourly=precipitation&forecast_days=6&models=${MODELOS.join(",")}`),
  ]);
  if (!d) return null;
  d.modelos = m?.hourly || null;
  const nuevo = { t: Date.now(), d };
  try { localStorage.setItem(CLAVE, JSON.stringify(nuevo)); } catch {}
  return nuevo;
}

/** Pasa la respuesta de Open-Meteo a días de turnos. */
export function armar(d, actualizado, ahora = new Date()) {
  const x = d?.hourly;
  if (!x?.time?.length) return null;
  const lugar = new Map(x.time.map((t, i) => [t, i]));
  const series = Object.entries(d.modelos || {}).filter(([k]) => k.startsWith("precipitation")).map(([, v]) => v);
  const lugarModelos = new Map((d.modelos?.time || []).map((t, i) => [t, i]));
  const hoy = hoyAR(ahora);
  const minutoActual = minutosDesde(hoy, ahora.toISOString());
  const dias = new Map();
  for (const fecha of new Set(x.time.map((t) => t.slice(0, 10)))) {
    if (fecha < hoy) continue;
    const horas = [];
    for (let h = DESDE; h <= HASTA; h++) {
      if (fecha === hoy && (h + 1) * 60 <= minutoActual) continue;
      const i = lugar.get(`${h < 24 ? fecha : sumarDias(fecha, 1)}T${String(h % 24).padStart(2, "0")}:00`);
      // La lluvia de Open-Meteo es la de la hora ANTERIOR: lo que cae de 14 a 15 viene en el dato de las 15.
      if (i === undefined || x.precipitation_probability[i + 1] == null) continue;
      const j = lugarModelos.get(x.time[i + 1]);
      const faltan = (Date.parse(`${x.time[i]}:00-03:00`) - ahora) / 3600000;
      const lluvia = lluviaHora(x.precipitation_probability[i + 1], series.map((v) => v[j]), faltan);
      const codigo = x.weather_code[i + 1];
      horas.push({ h, lluvia, temp: Math.round(x.temperature_2m[i]), codigo, icono: iconoHora(codigo, lluvia, Boolean(x.is_day[i])) });
    }
    if (horas.length) dias.set(fecha, resumir(horas, fecha === hoy, fecha >= sumarDias(hoy, 3)));
  }
  return { dias, actualizado };
}

/** Horas seguidas del mismo nivel: [{desde, hasta, nivel}] (hasta = hora en que termina). */
function tramos(horas) {
  const r = [];
  for (const { h, lluvia } of horas) {
    const nivel = nivelLluvia(lluvia), u = r.at(-1);
    if (u && u.nivel === nivel && u.hasta === h) u.hasta = h + 1;
    else r.push({ desde: h, hasta: h + 1, nivel });
  }
  return r;
}
const enLista = (ts) => {
  const p = ts.map((t) => `de ${t.desde % 24} a ${t.hasta % 24} h`);
  return p.length > 1 ? `${p.slice(0, -1).join(", ")} y ${p.at(-1)}` : p[0];
};

function resumir(horas, esHoy, lejos) {
  const temps = horas.map((x) => x.temp);
  const pico = horas.reduce((a, b) => (b.lluvia > a.lluvia ? b : a));
  const medio = horas[Math.floor(horas.length / 2)];
  const lluvia = pico.lluvia, n = nivelLluvia(lluvia);
  const ts = tramos(horas), probables = ts.filter((t) => t.nivel === 2), posibles = ts.filter((t) => t.nivel === 1);
  const fin = Math.max(0, ...ts.filter((t) => t.nivel).map((t) => t.hasta));
  let titulo, detalle = "";
  if (!n) {
    titulo = (lluvia <= 15 ? "No se espera lluvia" : "Poca probabilidad de lluvia") + (esHoy ? " en lo que queda del día" : "");
  } else {
    const todo = horas.every((x) => nivelLluvia(x.lluvia) === n);
    const donde = todo ? (esHoy ? "en lo que queda del día" : "todo el día") : enLista(n === 2 ? probables : posibles);
    titulo = n === 2 ? `Lluvia probable ${donde}` : "Nublado";
    const partes = n === 1 ? [`Hasta ${lluvia}% de probabilidad de lluvia ${donde}.`] : [];
    if (n === 2 && posibles.length) partes.push(`Con menos probabilidad, ${enLista(posibles)}.`);
    const resto = Math.max(0, ...horas.filter((x) => x.h >= fin).map((x) => x.lluvia));
    if (fin <= 24 && fin <= horas.at(-1).h) partes.push(`Desde las ${fin % 24} h ${resto <= 15 ? "no se espera lluvia" : "es poco probable"}.`);
    if (lejos) partes.push("Faltan varios días: el horario puede cambiar.");
    detalle = partes.join(" ");
  }
  return {
    lluvia, max: Math.max(...temps), min: Math.min(...temps), titulo, detalle, horas,
    icono: n ? pico.icono : medio.icono,
    texto: n === 2 ? (pico.codigo >= 51 ? describir(pico.codigo).texto : "Lluvia") : n ? "Nublado" : medio.codigo >= 51 ? "Nublado" : describir(medio.codigo).texto,
  };
}

/** 0 seco, 1 nublado con alguna chance (30 a 60%), 2 lluvia (más del 60%). */
export const nivelLluvia = (p) => (p > 60 ? 2 : p >= 30 ? 1 : 0);

/** La mayor probabilidad de lluvia mientras se juega (minutos desde las 00:00 del día de turnos). */
export function lluviaDelTurno(dia, inicio, duracion = 90) {
  return Math.max(0, ...(dia?.horas || []).filter((x) => x.h * 60 < inicio + duracion && (x.h + 1) * 60 > inicio).map((x) => x.lluvia));
}
