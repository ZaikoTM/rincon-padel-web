/**
 * RINCÓN PÁDEL — clima.js
 * Pronóstico para Villaguay con Open-Meteo (gratis y sin clave). Se guarda 1 hora en el navegador.
 * Si no hay conexión o falla, devuelve null y la web sigue funcionando sin clima.
 */
import { CLUB } from "./config.js";

const CLAVE = "rp-clima-v1";
const UNA_HORA = 3600 * 1000;

const ICONOS = [
  [[0], "☀️", "Despejado"], [[1], "🌤️", "Mayormente despejado"], [[2], "⛅", "Parcialmente nublado"], [[3], "☁️", "Nublado"],
  [[45, 48], "🌫️", "Niebla"], [[51, 53, 55, 56, 57], "🌦️", "Llovizna"], [[61, 63, 66, 80, 81], "🌧️", "Lluvia"],
  [[65, 67, 82], "🌧️", "Lluvia fuerte"], [[71, 73, 75, 77, 85, 86], "🌨️", "Nieve"], [[95, 96, 99], "⛈️", "Tormenta"],
];
export function describir(codigo) {
  const e = ICONOS.find(([cs]) => cs.includes(codigo));
  return e ? { icono: e[1], texto: e[2] } : { icono: "🌡️", texto: "" };
}

let enCurso = null;

/** @returns {Promise<{dias: Map<string, {lluvia:number, max:number, min:number, codigo:number, icono:string, texto:string}>, horas: Map<string, number[]>} | null>} */
export function pronostico() {
  if (enCurso) return enCurso;
  enCurso = (async () => {
    try {
      const guardado = JSON.parse(localStorage.getItem(CLAVE) || "null");
      if (guardado && Date.now() - guardado.t < UNA_HORA) return armar(guardado.d);
    } catch {}
    const { lat = -31.8747, lng = -59.0238 } = CLUB.mapa || {};
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lng}` +
      "&daily=precipitation_probability_max,weather_code,temperature_2m_max,temperature_2m_min" +
      "&hourly=precipitation_probability&timezone=America%2FArgentina%2FBuenos_Aires&forecast_days=16";
    try {
      const ctrl = new AbortController();
      const corte = setTimeout(() => ctrl.abort(), 6000);
      const r = await fetch(url, { signal: ctrl.signal });
      clearTimeout(corte);
      if (!r.ok) return null;
      const d = await r.json();
      try { localStorage.setItem(CLAVE, JSON.stringify({ t: Date.now(), d })); } catch {}
      return armar(d);
    } catch {
      return null;
    }
  })();
  return enCurso;
}

function armar(d) {
  if (!d?.daily?.time) return null;
  const dias = new Map();
  d.daily.time.forEach((f, i) => {
    const codigo = d.daily.weather_code[i];
    dias.set(f, { lluvia: d.daily.precipitation_probability_max[i] ?? 0, max: Math.round(d.daily.temperature_2m_max[i]), min: Math.round(d.daily.temperature_2m_min[i]), codigo, ...describir(codigo) });
  });
  const horas = new Map();
  (d.hourly?.time || []).forEach((t, i) => {
    const f = t.slice(0, 10);
    if (!horas.has(f)) horas.set(f, []);
    horas.get(f)[Number(t.slice(11, 13))] = d.hourly.precipitation_probability[i] ?? 0;
  });
  return { dias, horas };
}

/** Nivel para colorear: 0 seco, 1 posible, 2 probable. */
export const nivelLluvia = (p) => (p >= 60 ? 2 : p >= 30 ? 1 : 0);

/** Texto corto con las horas de más lluvia del día (ej. "más probable entre 18 y 22 h"). */
export function franjaLluvia(horas) {
  if (!horas) return "";
  const altas = horas.map((p, h) => [h, p]).filter(([h, p]) => h >= 8 && p >= 40);
  if (!altas.length) return "";
  return `más probable entre las ${altas[0][0]} y las ${altas.at(-1)[0] + 1} h`;
}
