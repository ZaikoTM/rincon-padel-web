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
/** Formas en las que la plata va a la cuenta de alguien: se anota a quién. */
export const llevaDestino = (forma) => forma === "transferencia" || forma === "mercado_pago";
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

/** Reparte un monto según lo anotado ({ forma: monto }), manteniendo la proporción si el monto cambió. Sin nada anotado devuelve {}. */
export function repartirMonto(monto, pagos) {
  const formas = FORMAS_PAGO.map((f) => f.id).filter((id) => num(pagos?.[id]) > 0);
  const anotado = formas.reduce((s, id) => s + num(pagos[id]), 0);
  const reparto = {};
  let resto = monto;
  formas.forEach((id, i) => {
    const parte = i === formas.length - 1 ? resto : Math.round((num(pagos[id]) / anotado) * monto);
    reparto[id] = parte;
    resto -= parte;
  });
  return reparto;
}

/**
 * Un pago (con una o varias formas) que cubre varias deudas a la vez: qué parte de cada deuda va con cada forma.
 * Las deudas y las formas se van completando en orden. `montos` y `pagos` ([{ forma, monto, ... }]) tienen que sumar lo mismo.
 * Devuelve [{ i, monto, ...pago }], con `i` la posición de la deuda.
 */
export function repartirEnPartes(montos, pagos) {
  const quedan = pagos.map((p) => ({ ...p })), filas = [];
  montos.forEach((total, i) => {
    let falta = total;
    while (falta > 0 && quedan.length) {
      const monto = Math.min(falta, quedan[0].monto);
      if (monto > 0) filas.push({ ...quedan[0], i, monto });
      falta -= monto;
      quedan[0].monto -= monto;
      if (quedan[0].monto <= 0) quedan.shift();
    }
  });
  return filas;
}

/**
 * Reparte el saldo cobrado por forma de pago. Siempre suma el saldo actual del turno: si después
 * de cobrar cambió el precio (por ejemplo, otra duración), se mantiene la proporción.
 */
export function repartoSaldo(r) {
  const saldo = montoSaldo(r);
  if (!r.saldo_cobrado || saldo <= 0) return {};
  return formasDelSaldo(r).length ? repartirMonto(saldo, r.saldo_pagos) : { [SIN_DETALLAR]: saldo };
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

/** Lo cobrado de los turnos que fue a la cuenta de alguien: [{ destino, monto }]. */
function transferidoEnTurno(r) {
  const saldo = Object.entries(repartoSaldo(r)).filter(([f]) => llevaDestino(f)).reduce((s, [, m]) => s + m, 0);
  return [{ destino: r.saldo_destino, monto: saldo }, { destino: r.sena_destino, monto: montoSena(r) }].filter((x) => x.destino && x.monto > 0);
}

/** Cuánto le transfirieron a cada uno, entre turnos y cantina: [{ nombre, monto, cantidad }], de mayor a menor. */
export function totalesPorDestino(reservas, pagosCantina = []) {
  const mapa = new Map();
  for (const { destino, monto } of [...reservas.flatMap(transferidoEnTurno), ...pagosCantina.filter((p) => p.destino).map((p) => ({ destino: p.destino, monto: num(p.monto) }))]) {
    const x = mapa.get(destino) || { nombre: destino, monto: 0, cantidad: 0 };
    x.monto += monto; x.cantidad++;
    mapa.set(destino, x);
  }
  return [...mapa.values()].sort((a, b) => b.monto - a.monto || a.nombre.localeCompare(b.nombre, "es"));
}

/** Nombres ya usados, del más usado al menos. */
export function destinosUsados(reservas, pagosCantina) {
  const veces = new Map();
  for (const n of [...reservas.flatMap((r) => [r.saldo_destino, r.sena_destino]), ...pagosCantina.map((p) => p.destino)]) if (n) veces.set(n, (veces.get(n) || 0) + 1);
  return [...veces].sort((a, b) => b[1] - a[1]).map(([n]) => n);
}
