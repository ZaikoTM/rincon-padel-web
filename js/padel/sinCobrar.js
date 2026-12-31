/**
 * RINCÓN PÁDEL — padel/sinCobrar.js
 * Los turnos que faltan marcar como cobrados: regla pura. Es la misma lista que suma "Sin marcar como cobrado"
 * en Estadísticas, así el número y el detalle siempre coinciden.
 */
import { ocurrenciaFijo } from "./disponibilidad.js";
import { debeFijo, idCobroFijo, precioFijo } from "./cobrosFijos.js";
import { montoSaldo } from "./pagos.js";
import { minutosDesde } from "./tiempo.js";

/**
 * `turnos`: reservas del período, sin clases, ya con su `dia` de turnos. `cobrados`: ids de los cobros de fijos ya anotados.
 * Devuelve [{ tipo: "reserva" | "fijo", ref, fecha, desde, hasta, monto }], del más nuevo al más viejo.
 */
export function turnosSinCobrar({ turnos, fijos, cobrados, dias, duraciones, hoy }) {
  const lista = [];
  for (const { dia, ...r } of turnos) {
    if (r.saldo_cobrado || !["confirmada", "jugada"].includes(r.estado) || !montoSaldo(r)) continue;
    lista.push({ tipo: "reserva", ref: r, fecha: dia, desde: minutosDesde(dia, r.inicio), hasta: minutosDesde(dia, r.fin), monto: montoSaldo(r) });
  }
  for (const f of dias) for (const fx of fijos) {
    if (fx.tipo === "clase" || f > hoy) continue;
    const o = ocurrenciaFijo(fx, f), monto = precioFijo(fx, duraciones);
    if (o && monto && debeFijo(f, cobrados.has(idCobroFijo(fx.id, f)))) lista.push({ tipo: "fijo", ref: fx, fecha: f, ...o, monto });
  }
  return lista.sort((a, b) => b.fecha.localeCompare(a.fecha) || b.desde - a.desde);
}
