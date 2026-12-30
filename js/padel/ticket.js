/** Datos y texto del ticket de un turno confirmado (los usan la pantalla, la imagen y el mensaje de WhatsApp). */
import { formatoPesos, duracionTexto } from "./tiempo.js";
import { partesClase } from "./clases.js";

const ZONA = "America/Argentina/Buenos_Aires";
const fmtDia = new Intl.DateTimeFormat("es-AR", { timeZone: ZONA, weekday: "long", day: "numeric", month: "long" });
const fmtHora = new Intl.DateTimeFormat("es-AR", { timeZone: ZONA, hour: "2-digit", minute: "2-digit", hourCycle: "h23" });

/** En pádel juegan 4: cuánto pone cada uno del total de la cancha, sin centavos. */
const JUGADORES = 4;
const cadaUno = (total) => (total > 0 ? [[`Cada uno pone (entre ${JUGADORES})`, formatoPesos(Math.ceil(total / JUGADORES))]] : []);

export function datosTicket(r) {
  const total = r.precio_total || 0, sena = r.sena_pagada ? r.sena || 0 : 0;
  const dia = fmtDia.format(new Date(r.inicio)).replace(",", "");
  return {
    dia: dia[0].toUpperCase() + dia.slice(1),
    desde: fmtHora.format(new Date(r.inicio)),
    hasta: fmtHora.format(new Date(r.fin)),
    duracion: duracionTexto(r.duracion_min),
    ...(r.tipo === "clase" ? datosClase(r) : {
      nombre: (r.nombre || "").trim(),
      quien: sena ? "Señó" : "Reservó",
      precios: [["Total del turno", formatoPesos(total)], ...cadaUno(total), ...(sena ? [["Seña pagada", formatoPesos(sena)]] : []), ["A pagar en la cancha", formatoPesos(Math.max(0, total - sena))]],
    }),
  };
}

/** Las clases van sin seña: se pagan al profe. `r.valor` es el precio de la lista ({ precio, cadaUno }), si se sabe. */
function datosClase(r) {
  const c = partesClase(r.nombre);
  return {
    clase: true, nombre: c.alumno, quien: "Alumno", profe: c.profe.replace(/^profe\s+/i, ""),
    precios: [...(c.tipo ? [["Clase", c.tipo]] : []), r.valor ? ["Se paga al profe", formatoPesos(r.valor.precio) + (r.valor.cadaUno ? " c/u" : "")] : ["Se paga", "Al profe"]],
  };
}

export function textoTicket(r, club) {
  const t = datosTicket(r);
  return [
    t.clase ? "🎾 *Clase de pádel en Rincón Pádel*" : "🎾 *¡Tenemos cancha en Rincón Pádel!*",
    `📅 ${t.dia}`,
    `🕒 ${t.desde} a ${t.hasta} (${t.duracion})`,
    ...(t.profe ? [`👤 Profe: ${t.profe}`] : []),
    ...(t.nombre ? [`👤 ${t.quien}: ${t.nombre}`] : []),
    ...t.precios.map(([k, v]) => `${k === "Clase" ? "🎾" : "💵"} ${k}: ${v}`),
    `📍 ${club.direccion}, ${club.ciudad}`,
    ...(club.mapa?.link ? [club.mapa.link] : []),
  ].join("\n");
}
