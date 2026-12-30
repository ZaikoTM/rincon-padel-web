/**
 * RINCÓN PÁDEL — servicios/caja.js
 * Lo recaudado en un período: turnos y turnos fijos (por forma de pago), clases y cantina, cobrado y por cobrar.
 * También cuánto gastó cada turno y cada cliente, sumando cancha y cantina.
 */
import { aISO, hoyAR } from "../padel/tiempo.js";
import { montoSaldo, montoSena, totalesPorDestino, totalesPorForma } from "../padel/pagos.js";
import { formasDeCobros, totales, transferidoEnClases } from "../padel/cobrosClases.js";
import { diaDeCobro } from "../padel/periodos.js";
import { comoTurno, debeFijo } from "../padel/cobrosFijos.js";
import { cobrosFijosEntre } from "./cobrosFijos.js";
import { diaDeTurno } from "./turnos.js";
import { cobrosPeriodo, listarTodo } from "./cobrosClases.js";
import { cuentasEntre, turnosDePeriodo } from "./consumos.js";
import { gastoPorCliente, gastoPorTurno, totalesCantina } from "../padel/consumos.js";

/** Cada turno o clase cuenta el día en que se juega. Lo que falta cobrar suma solo hasta hoy. */
export async function cajaDe({ desde, hasta }) {
  const [reservas, clases, cuentas, cobrosFijos] = await Promise.all([
    // El día de turnos va de las 03:00 a las 03:00 del día siguiente.
    listarTodo("reservas", { gte: { inicio: aISO(desde, 180) }, lt: { inicio: aISO(hasta, 1440 + 180) }, in: { estado: ["confirmada", "jugada", "ausente"] } }),
    cobrosPeriodo({ desde, hasta }),
    cuentasEntre(desde, hasta),
    cobrosFijosEntre(desde, hasta),
  ]);
  const jugados = await turnosDePeriodo({ desde, hasta }, reservas, cobrosFijos);
  const porTurno = gastoPorTurno(jugados, cuentas);
  const fijos = { cobros: cobrosFijos, deben: jugados.filter((t) => t.fijo && debeFijo(t.fecha, t.cobrado)) };
  return { ...resumirCaja(reservas.filter((r) => r.tipo !== "clase"), clases, hoyAR(), cuentas, fijos), porTurno, porCliente: gastoPorCliente(porTurno, cuentas) };
}

export function resumirCaja(turnos, clases, hoy, cuentas = [], fijos = { cobros: [], deben: [] }) {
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
  for (const c of fijos.cobros) sumar(c.fecha, "turnos", Number(c.monto));
  for (const c of clases) if (c.cobrado) sumar(diaDeCobro(c), "clases", Number(c.monto));
  for (const c of cuentas) sumar(c.fecha, "cantina", c.pagado);
  const cl = totales(clases, hoy);
  const fj = {
    cantidad: fijos.cobros.length + fijos.deben.length,
    cobrado: fijos.cobros.reduce((s, c) => s + Number(c.monto), 0),
    pendiente: fijos.deben.reduce((s, t) => s + t.cancha, 0),
  };
  const pagados = [...turnos, ...fijos.cobros.map(comoTurno)];
  const cantina = { ...totalesCantina(cuentas), pendiente: cuentas.reduce((s, c) => s + (c.fecha <= hoy ? c.falta : 0), 0) };
  return {
    turnos: { cantidad: turnos.length, senas, saldos, cobrado: senas + saldos, pendiente, formas: totalesPorForma(pagados) },
    fijos: fj,
    clases: { cantidad: clases.filter((c) => c.concepto !== "pack").length, ...cl, formas: formasDeCobros(clases) },
    cantina,
    destinos: totalesPorDestino(pagados, [...cuentas.flatMap((c) => c.pagos), ...transferidoEnClases(clases)]),
    cobrado: senas + saldos + fj.cobrado + cl.cobrado + cantina.cobrado,
    pendiente: pendiente + fj.pendiente + cl.pendiente + cantina.pendiente,
    dias: [...dias.values()].sort((a, b) => b.dia.localeCompare(a.dia)),
  };
}
