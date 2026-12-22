/**
 * RINCÓN PÁDEL — servicios/caja.js
 * Lo recaudado en un período: turnos (por forma de pago), clases y cantina, cobrado y por cobrar.
 * También cuánto gastó cada turno y cada cliente, sumando cancha y cantina.
 */
import { aISO, hoyAR } from "../padel/tiempo.js";
import { montoSaldo, montoSena, totalesPorDestino, totalesPorForma } from "../padel/pagos.js";
import { formasDeCobros, totales, transferidoEnClases } from "../padel/cobrosClases.js";
import { diaDeCobro } from "../padel/periodos.js";
import { diaDeTurno } from "./turnos.js";
import { cobrosPeriodo, listarTodo } from "./cobrosClases.js";
import { cuentasEntre, turnosDePeriodo } from "./consumos.js";
import { gastoPorCliente, gastoPorTurno, totalesCantina } from "../padel/consumos.js";

/** Cada turno o clase cuenta el día en que se juega. Lo que falta cobrar suma solo hasta hoy. */
export async function cajaDe({ desde, hasta }) {
  const [reservas, clases, cuentas] = await Promise.all([
    // El día de turnos va de las 03:00 a las 03:00 del día siguiente.
    listarTodo("reservas", { gte: { inicio: aISO(desde, 180) }, lt: { inicio: aISO(hasta, 1440 + 180) }, in: { estado: ["confirmada", "jugada", "ausente"] } }),
    cobrosPeriodo({ desde, hasta }),
    cuentasEntre(desde, hasta),
  ]);
  const porTurno = gastoPorTurno(await turnosDePeriodo({ desde, hasta }, reservas), cuentas);
  return { ...resumirCaja(reservas.filter((r) => r.tipo !== "clase"), clases, hoyAR(), cuentas), porTurno, porCliente: gastoPorCliente(porTurno, cuentas) };
}

export function resumirCaja(turnos, clases, hoy, cuentas = []) {
  const dias = new Map();
  const sumar = (dia, campo, monto) => {
    if (!monto) return;
    if (!dias.has(dia)) dias.set(dia, { dia, turnos: 0, clases: 0, cantina: 0 });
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
  for (const c of cuentas) sumar(c.fecha, "cantina", c.pagado);
  const cl = totales(clases, hoy);
  const cantina = { ...totalesCantina(cuentas), pendiente: cuentas.reduce((s, c) => s + (c.fecha <= hoy ? c.falta : 0), 0) };
  return {
    turnos: { cantidad: turnos.length, senas, saldos, cobrado: senas + saldos, pendiente, formas: totalesPorForma(turnos) },
    clases: { cantidad: clases.filter((c) => c.concepto !== "pack").length, ...cl, formas: formasDeCobros(clases) },
    cantina,
    destinos: totalesPorDestino(turnos, [...cuentas.flatMap((c) => c.pagos), ...transferidoEnClases(clases)]),
    cobrado: senas + saldos + cl.cobrado + cantina.cobrado,
    pendiente: pendiente + cl.pendiente + cantina.pendiente,
    dias: [...dias.values()].sort((a, b) => b.dia.localeCompare(a.dia)),
  };
}
