/**
 * RINCÓN PÁDEL — padel/mensajes.js
 * Textos de los avisos de WhatsApp (los mismos que arma el servidor en supabase/functions/_shared/mensajes.ts).
 */
import { formatoPesos, duracionTexto } from "./tiempo.js";

const fmtFecha = new Intl.DateTimeFormat("es-AR", { timeZone: "America/Argentina/Buenos_Aires", weekday: "short", day: "2-digit", month: "2-digit" });
const fmtHora = new Intl.DateTimeFormat("es-AR", { timeZone: "America/Argentina/Buenos_Aires", hour: "2-digit", minute: "2-digit", hour12: false });

export function fechaHoraTexto(inicioISO, finISO) {
  const i = new Date(inicioISO);
  if (!finISO) return `${fmtFecha.format(i)} · ${fmtHora.format(i)}`;
  return `${fmtFecha.format(i)} · ${fmtHora.format(i)} a ${fmtHora.format(new Date(finISO))}`;
}

export function mensajeNuevaReserva(r) {
  const saldo = (r.precio_total || 0) - (r.sena_pagada ? r.sena || 0 : 0);
  if (r.tipo === "clase") {
    return ["📚 *Nueva clase reservada — Rincón Pádel*", `${fechaHoraTexto(r.inicio, r.fin)}`, `${r.nombre}${r.celular ? " · wa.me/" + r.celular : ""}`, "La clase se paga al profe."].join("\n");
  }
  return [
    "🎾 *Nueva reserva — Rincón Pádel*",
    `${fechaHoraTexto(r.inicio, r.fin)} (${duracionTexto(r.duracion_min)})`,
    `${r.nombre}${r.celular ? " · wa.me/" + r.celular : ""}`,
    r.sena_pagada ? `Seña pagada: ${formatoPesos(r.sena)} · Saldo en cancha: ${formatoPesos(saldo)}` : `Sin seña online · A cobrar: ${formatoPesos(r.precio_total)}`,
    r.canal === "admin" ? "Cargada desde el panel" : "Reservada desde la web",
  ].join("\n");
}

export function mensajeCancelacion(r) {
  return ["❌ *Reserva cancelada — Rincón Pádel*", fechaHoraTexto(r.inicio, r.fin), r.nombre].join("\n");
}
