/**
 * RINCÓN PÁDEL — servicios/destinos.js
 * A quién le transfirieron: los nombres salen de los pagos ya anotados, sin una lista aparte para mantener.
 */
import { aISO, hoyAR, sumarDias } from "../padel/tiempo.js";
import { destinosUsados } from "../padel/pagos.js";
import { listarTodo } from "./cobrosClases.js";

const CLAVE = "rp-destino";
let nuevos = []; // los que se escribieron en esta sesión
let guardados = null;

export const ultimoDestino = () => { try { return localStorage.getItem(CLAVE) || ""; } catch { return ""; } };
export function recordarDestino(nombre) {
  nuevos = [nombre, ...nuevos.filter((n) => n !== nombre)];
  try { localStorage.setItem(CLAVE, nombre); } catch { /* sin almacenamiento: no se recuerda */ }
}

/** Nombres usados en los últimos 120 días: primero el último elegido, después los más usados. */
export async function destinosConocidos() {
  if (!guardados || Date.now() - guardados.en > 5 * 60000) {
    const desde = sumarDias(hoyAR(), -119);
    const [pagos, reservas, clases, fijos] = await Promise.all([
      listarTodo("consumo_pagos", { gte: { fecha: desde } }), listarTodo("reservas", { gte: { inicio: aISO(desde, 0) } }),
      listarTodo("clase_cobros", { gte: { fecha: desde } }), listarTodo("fijo_cobros", { gte: { fecha: desde } }),
    ].map((p) => p.catch((e) => { console.warn("[destinos]", e); return []; })));
    guardados = { lista: destinosUsados(reservas, [...pagos, ...clases, ...fijos]), en: Date.now() };
  }
  return [...new Set([ultimoDestino(), ...nuevos, ...guardados.lista].filter(Boolean))];
}
