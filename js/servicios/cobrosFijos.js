/**
 * RINCÓN PÁDEL — servicios/cobrosFijos.js
 * Cobro de los turnos fijos, fecha por fecha (tabla fijo_cobros, solo admin).
 */
import { repo } from "../datos/index.js";
import { textoSaldo } from "../padel/pagos.js";
import { comoTurno, idCobroFijo } from "../padel/cobrosFijos.js";
import { iguales } from "../offline/reglas.js";
import { listarTodo } from "./cobrosClases.js";

const TABLA = "fijo_cobros";
/** Si la tabla no se puede leer, el resto de la pantalla se ve igual. */
export const cobrosFijosEntre = (desde, hasta) => listarTodo(TABLA, { gte: { fecha: desde }, lte: { fecha: hasta } }).catch((e) => { console.warn("[cobros fijos]", e); return []; });
export const cobroDeFijo = async (fijoId, fecha) => (await repo.listar(TABLA, { eq: { id: idCobroFijo(fijoId, fecha) } }))[0] || null;
export const borrarCobroFijo = (id) => repo.borrar(TABLA, id);

/** Anota (o corrige, si ya hay `cobro`) lo que pagó un turno fijo en una fecha. `t` es { fijo, fecha, desde, hasta, cobro }. */
export async function guardarCobroFijo(t, { monto, pagos, destino }) {
  if (t.cobro) return repo.actualizar(TABLA, t.cobro.id, { monto, pagos, destino });
  const fila = await repo.insertar(TABLA, {
    id: idCobroFijo(t.fijo.id, t.fecha), fijo_id: t.fijo.id, fecha: t.fecha, nombre: t.fijo.nombre, hora: t.desde, duracion_min: t.hasta - t.desde,
    monto, pagos, destino, cobrado_en: new Date().toISOString(),
  });
  // Lo pudo haber cobrado otro encargado hace un momento: vale lo que ya estaba.
  if (Number(fila.monto) !== monto || !iguales(fila.pagos, pagos)) throw new Error(`Ese turno ya figuraba cobrado (${textoSaldo(comoTurno(fila))}). Cerrá esta ventana y revisalo en la Agenda.`);
  return fila;
}
