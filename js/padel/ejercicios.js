/**
 * RINCÓN PÁDEL — padel/ejercicios.js
 * Reglas puras de la biblioteca de ejercicios: textos por renglón, enlace de YouTube y dibujo de la jugada.
 * El dibujo usa la cancha vista de arriba: x de 0 a 100, y de 0 a 200, la red en 100 y el alumno abajo.
 */
import { escapar } from "../ui.js";

const txt = (v) => String(v ?? "").trim();
export const renglones = (t) => txt(t).split("\n").map((x) => x.trim()).filter(Boolean);

/** El código de un video de YouTube (watch, youtu.be, shorts, embed). Null si no es de YouTube. */
export function idYoutube(url) {
  let u;
  try { u = new URL(txt(url)); } catch { return null; }
  if (!/^https?:$/.test(u.protocol)) return null;
  const host = u.hostname.replace(/^(www|m)\./, "");
  const id = host === "youtu.be" ? u.pathname.slice(1)
    : host === "youtube.com" || host === "youtube-nocookie.com" ? u.searchParams.get("v") || u.pathname.match(/^\/(?:shorts|embed|live)\/([^/]+)/)?.[1] : null;
  return /^[\w-]{11}$/.test(id || "") ? id : null;
}

export const PUBLICOS = { ninos: "Niños", adultos: "Adultos" };
export const DIFICULTAD = ["Principiante", "Intermedio", "Avanzado"];
/** Para qué momento de la clase es cada ejercicio. */
export const TIPOS = {
  calor: { nombre: "Entrada en calor", icono: "🔥" }, golpes: { nombre: "Golpes", icono: "🎾" },
  jugadas: { nombre: "Jugadas y táctica", icono: "🎯" }, juegos: { nombre: "Juegos y partidos", icono: "🏆" },
};
/** Si no se eligió: con un golpe va a Golpes, y si son varios, a Jugadas. */
export const tipoDe = (e) => (TIPOS[e?.tipo] ? e.tipo : e?.golpe ? "golpes" : "jugadas");
/** Separados por nivel, de más fácil a más difícil. */
export const porNivel = (lista) => [...DIFICULTAD, ""].map((n) => ({ nivel: n || "Para todos los niveles", ejercicios: lista.filter((e) => (DIFICULTAD.includes(e.nivel) ? e.nivel : "") === n) })).filter((g) => g.ejercicios.length);
/** Los que sirven para ese público y ese nivel. Uno sin público o sin nivel sirve para todos. */
export const filtrarEjercicios = (lista, { publico, nivel, cuantos } = {}) => lista.filter((e) => alcanzan(e, Number(cuantos)) && !sobran(e, Number(cuantos)) && (!publico || !e.publico || e.publico === publico) && (!nivel || !e.nivel || e.nivel === nivel));
/** Para cuántos alumnos es, sin contar al profe. Vacío si no se cargó. */
export function personas({ personas_min: a, personas_max: b } = {}) {
  if (!a) return "";
  if (!b) return a === 1 ? "1 alumno o más" : `${a} alumnos o más`;
  return a === b ? `${a} alumno${a === 1 ? "" : "s"}` : b === a + 1 ? `${a} o ${b} alumnos` : `De ${a} a ${b} alumnos`;
}
/** ¿Se puede hacer con esa cantidad? Uno sin cargar sirve siempre. */
export const alcanzan = (e, n) => !n || !e.personas_min || e.personas_min <= n;
export const sobran = (e, n) => Boolean(n && e.personas_max && e.personas_max < n);
export const paraQuien = (e) => [PUBLICOS[e?.publico], e?.nivel].filter(Boolean).join(" · ");

export const PUNTOS = { profe: "Profe", alumno: "Alumno", cono: "Cono" };
export const FLECHAS = { bola: "Tu bola", golpe: "Su golpe", corre: "Se mueve" };
const COLOR = { bola: "#ffffff", golpe: "#5be33a", corre: "#ffc83d" };
const n = (v, max) => Math.round(Math.min(max, Math.max(0, Number(v) || 0)) * 10) / 10;

/** Deja solo lo que se sabe dibujar, con números dentro de la cancha. */
export function limpiarEsquema(lista) {
  return (Array.isArray(lista) ? lista : []).slice(0, 40).flatMap((i) => (PUNTOS[i?.t] ? [{ t: i.t, x: n(i.x, 100), y: n(i.y, 200) }]
    : FLECHAS[i?.t] ? [{ t: i.t, x: n(i.x, 100), y: n(i.y, 200), x2: n(i.x2, 100), y2: n(i.y2, 200) }] : []));
}

/** La misma jugada para un zurdo: se da vuelta de lado a lado. */
export const espejar = (lista) => limpiarEsquema(lista).map((i) => ({ ...i, x: n(100 - i.x, 100), ...(FLECHAS[i.t] ? { x2: n(100 - i.x2, 100) } : {}) }));

/** Un puntaje dicho en palabras. */
export const enPalabras = (v) => (!v ? "Sin puntaje" : v <= 3 ? "Floja" : v <= 5 ? "Regular" : v <= 7 ? "Bien" : v <= 9 ? "Muy buena" : "Excelente");

function flecha({ t, x, y, x2, y2 }) {
  const c = COLOR[t], l = Math.hypot(x2 - x, y2 - y) || 1, dx = (x2 - x) / l, dy = (y2 - y) / l;
  const bx = x2 - dx * 6, by = y2 - dy * 6, r = (v) => Math.round(v * 10) / 10;
  return `<path d="M${x} ${y}L${r(bx)} ${r(by)}" stroke="${c}" stroke-width="2.2" fill="none"${t === "golpe" ? "" : ` stroke-dasharray="${t === "bola" ? "4 3" : "1 3"}" stroke-linecap="round"`}/><path d="M${x2} ${y2}L${r(bx - dy * 3.4)} ${r(by + dx * 3.4)}L${r(bx + dy * 3.4)} ${r(by - dx * 3.4)}z" fill="${c}"/>`;
}
function punto({ t, x, y }) {
  if (t === "cono") return `<path d="M${x} ${y - 5}l4.5 9h-9z" fill="#ff8a3d"/>`;
  return `<circle cx="${x}" cy="${y}" r="7" fill="${t === "profe" ? "#fff" : "#5be33a"}"/><text x="${x}" y="${y + 2.9}" font-size="8" font-weight="800" text-anchor="middle" fill="#111">${t === "profe" ? "P" : "A"}</text>`;
}

/** La cancha con la jugada. */
export function svgCancha(lista, nombre = "") {
  const items = limpiarEsquema(lista);
  return `<svg class="ej-cancha" viewBox="-6 -6 112 212" role="img" aria-label="${escapar(nombre ? `Dibujo de ${nombre}` : "Dibujo de la jugada")}">
    <rect width="100" height="200" fill="#12304a"/><path d="M0 30.5H100M0 169.5H100M50 30.5V169.5" stroke="#fff" stroke-opacity=".5" fill="none"/>
    <path d="M0 40V160M100 40V160" stroke="#8b8b8b" stroke-width="3" stroke-dasharray="2 2"/><path d="M0 40V0H100V40M0 160V200H100V160" stroke="#9fd3ff" stroke-width="3" fill="none"/>
    <path d="M-4 100H104" stroke="#fff" stroke-width="2.5"/>${items.filter((i) => FLECHAS[i.t]).map(flecha).join("")}${items.filter((i) => PUNTOS[i.t]).map(punto).join("")}</svg>`;
}
/** Qué quiere decir cada cosa, solo de lo que está dibujado. */
export function referencias(lista) {
  const usados = new Set(limpiarEsquema(lista).map((i) => i.t));
  const marca = { profe: "P", alumno: "A", cono: "▲", bola: "- -", golpe: "—", corre: "···" };
  return Object.entries({ ...PUNTOS, ...FLECHAS }).filter(([t]) => usados.has(t)).map(([t, nombre]) => `<span class="ej-ref ej-ref--${t}"><b>${marca[t]}</b> ${nombre}</span>`).join("");
}

const puntaje = (v) => { const x = Math.round(Number(v)); return x >= 1 && x <= 10 ? x : null; };

/** Los ejercicios de una clase, en orden y sin los que se borraron de la biblioteca. */
export function ejerciciosDeClase(clase, biblioteca) {
  return limpiarElegidos(Array.isArray(clase?.ejercicios) ? clase.ejercicios : []).flatMap((e) => {
    const ejercicio = biblioteca.find((x) => x.id === e.id);
    return ejercicio ? [{ ejercicio, ...e }] : [];
  });
}
/** Lo que se guarda de cada ejercicio de una clase. Si ya se dio: si lo hicieron, puntaje y comentario (todo opcional). */
export const limpiarElegidos = (lista) => (lista || []).filter((e) => e?.id).map((e) => {
  const p = e.hecho === false ? null : puntaje(e.puntaje); // lo que no se hizo no lleva puntaje
  return { id: e.id, parte: txt(e.parte), min: Number(e.min) || null, ...(typeof e.hecho === "boolean" ? { hecho: e.hecho } : {}), ...(p ? { puntaje: p } : {}), ...(txt(e.nota) ? { nota: txt(e.nota) } : {}) };
});

/** El cierre de la clase: puntaje del profe, puntaje y comentario del alumno, y qué mejorar. Null si no se anotó nada. */
export function limpiarCierre(c) {
  const datos = { profe: puntaje(c?.profe), alumno: puntaje(c?.alumno), dijo: txt(c?.dijo) || null, mejorar: txt(c?.mejorar) || null };
  const con = Object.entries(datos).filter(([, v]) => v != null);
  return con.length ? Object.fromEntries(con) : null;
}
