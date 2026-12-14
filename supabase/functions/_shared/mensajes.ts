// Mismos textos que js/padel/mensajes.js
const TZ = "America/Argentina/Buenos_Aires";
const fmtFecha = new Intl.DateTimeFormat("es-AR", { timeZone: TZ, weekday: "short", day: "2-digit", month: "2-digit" });
const fmtHora = new Intl.DateTimeFormat("es-AR", { timeZone: TZ, hour: "2-digit", minute: "2-digit", hour12: false });
const pesos = (n: number) => "$" + Math.round(n).toLocaleString("es-AR");
const dur = (m: number) => (m % 60 ? `${Math.floor(m / 60)}:${String(m % 60).padStart(2, "0")} h` : `${m / 60} h`);

export function fechaHora(inicio: string, fin: string) {
  const i = new Date(inicio), f = new Date(fin);
  return `${fmtFecha.format(i)} · ${fmtHora.format(i)} a ${fmtHora.format(f)}`;
}

// deno-lint-ignore no-explicit-any
export function mensajeNuevaReserva(r: any) {
  if (r.tipo === "clase") {
    return ["📚 *Nueva clase reservada — Rincón Pádel*", fechaHora(r.inicio, r.fin), `${r.nombre}${r.celular ? " · wa.me/" + r.celular : ""}`, "La clase se paga al profe."].join("\n");
  }
  const saldo = Number(r.precio_total) - (r.sena_pagada ? Number(r.sena) : 0);
  return [
    "🎾 *Nueva reserva — Rincón Pádel*",
    `${fechaHora(r.inicio, r.fin)} (${dur(r.duracion_min)})`,
    `${r.nombre}${r.celular ? " · wa.me/" + r.celular : ""}`,
    r.sena_pagada ? `Seña pagada: ${pesos(r.sena)} · Saldo en cancha: ${pesos(saldo)}` : `Sin seña online · A cobrar: ${pesos(r.precio_total)}`,
    r.canal === "admin" ? "Cargada desde el panel" : "Reservada desde la web",
  ].join("\n");
}
