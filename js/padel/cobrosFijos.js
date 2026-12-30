/**
 * RINCÓN PÁDEL — padel/cobrosFijos.js
 * Cobro de los turnos fijos: reglas puras. Cada semana se cobra aparte: una fila de `fijo_cobros` es un turno
 * fijo cobrado en una fecha. Si no hay fila, ese día está sin cobrar.
 */
import { idCuentaFijo } from "./consumos.js";

/** Desde este día un turno fijo sin cobrar cuenta como deuda. Antes no se podían cobrar en el panel. */
export const INICIO_COBRO_FIJOS = "2026-12-29";

/** Lo que paga un turno fijo por fecha: su precio propio o, si no tiene, la tarifa normal de su duración. */
export const precioFijo = (fijo, duraciones) => Number(fijo.precio) || Number(duraciones.find((d) => d.minutos === Number(fijo.duracion_min))?.precio) || 0;

/** Id del cobro de un turno fijo en una fecha: siempre el mismo, así no se cobra dos veces. No es el de su cuenta de la cantina. */
export function idCobroFijo(fijoId, fecha) {
  const id = idCuentaFijo(fijoId, fecha);
  return ((parseInt(id.slice(0, 8), 16) ^ 0xc0b40f1a) >>> 0).toString(16).padStart(8, "0") + id.slice(8);
}

export const debeFijo = (fecha, cobro) => !cobro && fecha >= INICIO_COBRO_FIJOS;

/** Un cobro con la forma de una reserva cobrada, para usar las mismas cuentas de padel/pagos.js. */
export const comoTurno = (c) => ({ nombre: c.nombre, precio_total: Number(c.monto), saldo_cobrado: true, saldo_pagos: c.pagos, saldo_destino: c.destino || null });
