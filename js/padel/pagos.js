/**
 * RINCÓN PÁDEL — padel/pagos.js
 * Formas de pago de los turnos: reglas puras, sin pantalla ni base de datos.
 *
 * En la reserva: `saldo_pagos` es { forma: monto } (una sola forma, o varias si pagaron mixto)
 * y `sena_forma` es la forma de la seña que se cobró a mano.
 */
export const FORMAS_PAGO = [
  { id: "efectivo", texto: "Efectivo", icono: "💵" },
  { id: "transferencia", texto: "Transferencia", icono: "🏦" },
  { id: "mercado_pago", texto: "Mercado Pago", icono: "📱" },
  { id: "otro", texto: "Otro", icono: "🧾" },
];
/** Lo que se cobró sin anotar cómo (los turnos cobrados antes de tener esta opción). */
export const SIN_DETALLAR = "sin_detallar";

const num = (x) => Number(x) || 0;
export const textoForma = (id) => FORMAS_PAGO.find((f) => f.id === id)?.texto || "Sin detallar";

export const montoSena = (r) => (r.sena_pagada ? num(r.sena) : 0);
/** Lo que se paga en la cancha: el precio menos la seña, si está pagada. */
export const montoSaldo = (r) => num(r.precio_total) - montoSena(r);

/** Formas con las que se pagó el saldo, en el orden de la lista. */
export function formasDelSaldo(r) {
  const pagos = r.saldo_pagos || {};
  return FORMAS_PAGO.map((f) => f.id).filter((id) => num(pagos[id]) > 0);
}

/** "Efectivo", "Efectivo + Transferencia" o "" si no se anotó. */
export const textoSaldo = (r) => formasDelSaldo(r).map(textoForma).join(" + ");

/**
 * Reparte el saldo cobrado por forma de pago. Siempre suma el saldo actual del turno: si después
 * de cobrar cambió el precio (por ejemplo, otra duración), se mantiene la proporción.
 */
export function repartoSaldo(r) {
  const saldo = montoSaldo(r);
  if (!r.saldo_cobrado || saldo <= 0) return {};
  const formas = formasDelSaldo(r);
  if (!formas.length) return { [SIN_DETALLAR]: saldo };
  const anotado = formas.reduce((s, id) => s + num(r.saldo_pagos[id]), 0);
  const reparto = {};
  let resto = saldo;
  formas.forEach((id, i) => {
    const monto = i === formas.length - 1 ? resto : Math.round((num(r.saldo_pagos[id]) / anotado) * saldo);
    reparto[id] = monto;
    resto -= monto;
  });
  return reparto;
}

/** Forma de la seña: las de la web entran siempre por Mercado Pago. */
export const formaSena = (r) => r.sena_forma || (r.canal === "web" ? "mercado_pago" : SIN_DETALLAR);

/** Total cobrado (señas y saldos) por forma de pago: [{ id, texto, monto }], solo las que tienen algo. */
export function totalesPorForma(reservas) {
  const total = {};
  const sumar = (id, monto) => { if (monto > 0) total[id] = (total[id] || 0) + monto; };
  for (const r of reservas) {
    sumar(formaSena(r), montoSena(r));
    for (const [id, monto] of Object.entries(repartoSaldo(r))) sumar(id, monto);
  }
  return [...FORMAS_PAGO.map((f) => f.id), SIN_DETALLAR].filter((id) => total[id]).map((id) => ({ id, texto: textoForma(id), monto: total[id] }));
}
