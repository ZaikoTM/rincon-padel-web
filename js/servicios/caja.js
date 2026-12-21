/**
 * RINCÓN PÁDEL — servicios/caja.js
 * Lo recaudado en un período: turnos (por forma de pago) y clases, cobrado y por cobrar.
 */
import { aISO, hoyAR } from "../padel/tiempo.js";
import { montoSaldo, montoSena, totalesPorForma } from "../padel/pagos.js";
import { totales } from "../padel/cobrosClases.js";
import { diaDeCobro } from "../padel/periodos.js";
import { diaDeTurno } from "./turnos.js";
import { cobrosPeriodo, listarTodo } from "./cobrosClases.js";

/** Cada turno o clase cuenta el día en que se juega. Lo que falta cobrar suma solo hasta hoy. */
export async function cajaDe({ desde, hasta }) {
  const [reservas, clases] = await Promise.all([
    // El día de turnos va de las 03:00 a las 03:00 del día siguiente.
    listarTodo("reservas", { gte: { inicio: aISO(desde, 180) }, lt: { inicio: aISO(hasta, 1440 + 180) }, in: { estado: ["confirmada", "jugada", "ausente"] } }),
    cobrosPeriodo({ desde, hasta }),
  ]);
  return resumirCaja(reservas.filter((r) => r.tipo !== "clase"), clases, hoyAR());
}

export function resumirCaja(turnos, clases, hoy) {
  const dias = new Map();
  const sumar = (dia, campo, monto) => {
    if (!monto) return;
    if (!dias.has(dia)) dias.set(dia, { dia, turnos: 0, clases: 0 });
    dias.get(dia)[campo] += monto;
  };
  let senas = 0, saldos = 0, pendiente = 0;
  for (const r of turnos) {
    const dia = diaDeTurno(r.inicio), sena = montoSena(r), saldo = montoSaldo(r);
    senas += sena;
    if (r.saldo_cobrado) saldos += saldo;
    else if (r.estado !== "ausente" && dia <= hoy) pendiente += saldo;
    sumar(dia, "turnos", sena + (r.saldo_cobrado ? saldo : 0));
  }
  for (const c of clases) if (c.cobrado) sumar(diaDeCobro(c), "clases", Number(c.monto));
  const cl = totales(clases, hoy);
  return {
    turnos: { cantidad: turnos.length, senas, saldos, cobrado: senas + saldos, pendiente, formas: totalesPorForma(turnos) },
    clases: { cantidad: clases.filter((c) => c.concepto !== "pack").length, ...cl },
    cobrado: senas + saldos + cl.cobrado,
    pendiente: pendiente + cl.pendiente,
    dias: [...dias.values()].sort((a, b) => b.dia.localeCompare(a.dia)),
  };
}
