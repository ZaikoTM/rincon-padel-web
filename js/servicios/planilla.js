/**
 * RINCÓN PÁDEL — Planilla de inscripción (cobro por jugador de cada torneo).
 * Tabla inscripcion_pagos (solo admin). Una fila por jugador de cada pareja; si todavía no
 * existe, la casilla se muestra con el precio del torneo y "No pagó".
 */
import { repo } from "../datos/index.js";

export const FORMAS = { transferencia: "Transferencia", efectivo: "Efectivo", combinado: "Combinado" };

const num = (v) => Math.max(0, Math.round(Number(v) || 0));

export const listarPagos = (torneoId) => repo.listar("inscripcion_pagos", { eq: { torneo_id: torneoId } });

/** Una casilla por jugador de cada pareja, en el orden de inscripción. */
export function armarPlanilla(inscripciones, pagos, precio) {
  const casillas = [];
  for (const i of inscripciones) {
    for (const jugador of [1, 2]) {
      const p = pagos.find((x) => x.inscripcion_id === i.id && Number(x.jugador) === jugador);
      casillas.push({
        clave: `${i.id}#${jugador}`,
        inscripcion: i,
        jugador,
        nombre: (jugador === 1 ? i.jugador1 : i.jugador2) || `Jugador ${jugador}`,
        companero: (jugador === 1 ? i.jugador2 : i.jugador1) || "",
        pago: p
          ? { ...p, monto: num(p.monto), monto_transferencia: num(p.monto_transferencia), monto_efectivo: num(p.monto_efectivo) }
          : { id: null, torneo_id: i.torneo_id, inscripcion_id: i.id, jugador, monto: num(precio), forma: null, monto_transferencia: 0, monto_efectivo: 0, pagado: false, nota: "" },
      });
    }
  }
  return casillas;
}

export const cobrado = (p) => num(p.monto_transferencia) + num(p.monto_efectivo);
export const falta = (p) => Math.max(num(p.monto) - cobrado(p), 0);

/**
 * Deja el pago coherente después de un cambio:
 * - Sin forma (No pagó): no entró plata.
 * - Transferencia o efectivo: entró el monto completo por ese método.
 * - Combinado: lo que se anotó en cada método (si suma menos que el monto, queda "falta $X").
 */
export function normalizar(p) {
  const q = { ...p, monto: num(p.monto), monto_transferencia: num(p.monto_transferencia), monto_efectivo: num(p.monto_efectivo) };
  if (!q.forma) { q.monto_transferencia = 0; q.monto_efectivo = 0; q.pagado = false; }
  else if (q.forma === "transferencia") { q.monto_transferencia = q.monto; q.monto_efectivo = 0; q.pagado = true; }
  else if (q.forma === "efectivo") { q.monto_efectivo = q.monto; q.monto_transferencia = 0; q.pagado = true; }
  else { q.pagado = cobrado(q) > 0 && cobrado(q) >= q.monto; }
  return q;
}

/** Estado para mostrar: "pago" | "parcial" | "debe". */
export function estado(p) {
  if (p.pagado && falta(p) === 0) return "pago";
  return cobrado(p) > 0 ? "parcial" : "debe";
}

/** Totales de un grupo de casillas. */
export function resumen(casillas) {
  const r = { jugadores: casillas.length, pagaron: 0, parciales: 0, esperado: 0, recaudado: 0, transferencia: 0, efectivo: 0, pendiente: 0 };
  for (const { pago: p } of casillas) {
    const e = estado(p);
    if (e === "pago") r.pagaron++;
    else if (e === "parcial") r.parciales++;
    r.esperado += num(p.monto);
    r.transferencia += num(p.monto_transferencia);
    r.efectivo += num(p.monto_efectivo);
    r.pendiente += falta(p);
  }
  r.recaudado = r.transferencia + r.efectivo;
  return r;
}

/** Guarda una casilla (crea la fila la primera vez). Devuelve la fila guardada. */
export async function guardarPago(p) {
  const fila = {
    inscripcion_id: p.inscripcion_id, torneo_id: p.torneo_id, jugador: p.jugador, monto: num(p.monto), forma: p.forma || null,
    monto_transferencia: num(p.monto_transferencia), monto_efectivo: num(p.monto_efectivo), pagado: !!p.pagado, nota: (p.nota || "").trim(),
  };
  if (p.id) return repo.actualizar("inscripcion_pagos", p.id, fila);
  return repo.insertar("inscripcion_pagos", fila);
}
