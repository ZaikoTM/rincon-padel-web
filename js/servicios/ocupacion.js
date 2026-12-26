/**
 * RINCÓN PÁDEL — servicios/ocupacion.js
 * Junta los datos de Panel → Ocupación (solo admin). Las cuentas están en padel/ocupacion.js.
 */
import { aISO } from "../padel/tiempo.js";
import { cancelacionesEntre } from "./cancelaciones.js";
import { cobrosPeriodo, listarTodo } from "./cobrosClases.js";
import { listarPreciosClases } from "./preciosClases.js";
import { esTorneo, listarFijos, obtenerReglas } from "./turnos.js";

export async function datosOcupacion({ desde, hasta }) {
  // El día de turnos va de las 03:00 a las 03:00 del día siguiente.
  const inicio = aISO(desde, 180), fin = aISO(hasta, 1440 + 180);
  const [reservas, fijos, bloqueos, cancelaciones, cobros, preciosClases, reglas] = await Promise.all([
    listarTodo("reservas", { gte: { inicio }, lt: { inicio: fin } }),
    listarFijos(),
    listarTodo("bloqueos", { gte: { fin: inicio }, lt: { inicio: fin } }),
    cancelacionesEntre(desde, hasta),
    cobrosPeriodo({ desde, hasta }),
    listarPreciosClases(),
    obtenerReglas(),
  ]);
  return { reservas, fijos, bloqueos, cancelaciones, cobros, preciosClases, duraciones: reglas.duraciones, esTorneo };
}
