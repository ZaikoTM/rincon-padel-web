/** Datos y texto del ticket de un turno confirmado (los usan la pantalla, la imagen y el mensaje de WhatsApp). */
import { formatoPesos, duracionTexto } from "./tiempo.js";

const ZONA = "America/Argentina/Buenos_Aires";
const fmtDia = new Intl.DateTimeFormat("es-AR", { timeZone: ZONA, weekday: "long", day: "numeric", month: "long" });
const fmtHora = new Intl.DateTimeFormat("es-AR", { timeZone: ZONA, hour: "2-digit", minute: "2-digit", hourCycle: "h23" });

export function datosTicket(r) {
  const total = r.precio_total || 0, sena = r.sena_pagada ? r.sena || 0 : 0;
  const dia = fmtDia.format(new Date(r.inicio)).replace(",", "");
  return {
    dia: dia[0].toUpperCase() + dia.slice(1),
    desde: fmtHora.format(new Date(r.inicio)),
    hasta: fmtHora.format(new Date(r.fin)),
    duracion: duracionTexto(r.duracion_min),
    nombre: (r.nombre || "").trim(),
    quien: sena ? "Señó" : "Reservó",
    precios: [["Total del turno", formatoPesos(total)], ...(sena ? [["Seña pagada", formatoPesos(sena)]] : []), ["A pagar en la cancha", formatoPesos(Math.max(0, total - sena))]],
  };
}

export function textoTicket(r, club) {
  const t = datosTicket(r);
  return [
    "🎾 *¡Tenemos cancha en Rincón Pádel!*",
    `📅 ${t.dia}`,
    `🕒 ${t.desde} a ${t.hasta} (${t.duracion})`,
    ...(t.nombre ? [`👤 ${t.quien}: ${t.nombre}`] : []),
    ...t.precios.map(([k, v]) => `💵 ${k}: ${v}`),
    `📍 ${club.direccion}, ${club.ciudad}`,
    ...(club.mapa?.link ? [club.mapa.link] : []),
  ].join("\n");
}
