/**
 * RINCÓN PÁDEL — servicios/estadisticas.js
 * Números del club para el panel: ocupación, ingresos, clientes, clases y torneos.
 */
import { repo } from "../datos/index.js";
import { aISO, hoyAR, sumarDias, diaSemana, minutosDesde } from "../padel/tiempo.js";
import { ocurrenciaFijo } from "../padel/disponibilidad.js";
import { totalesPorForma } from "../padel/pagos.js";
import { comoTurno, idCobroFijo, precioFijo } from "../padel/cobrosFijos.js";
import { turnosSinCobrar } from "../padel/sinCobrar.js";
import { cobrosFijosEntre } from "./cobrosFijos.js";
import { INICIO_COBROS } from "../padel/periodos.js";
import { obtenerReglas } from "./turnos.js";
import { cancelacionesEntre } from "./cancelaciones.js";
import { resumirCancelaciones } from "../padel/cancelaciones.js";

const INICIO_DIA = 8 * 60; // 08:00
const FIN_CANCHA = 26 * 60; // 02:00 del día siguiente (último turno 00:30 + 1:30)
const FIN_DIA = 1440 + 180;

/** Día de turnos (AR) al que pertenece un ISO: lo de 00:00 a 02:59 cuenta para el día anterior. */
function diaDe(iso) {
  const local = new Date(new Date(iso).getTime() - 3 * 3600 * 1000);
  if (local.getUTCHours() < 3) local.setUTCDate(local.getUTCDate() - 1);
  return local.toISOString().slice(0, 10);
}

/** Clave de cliente: celular si hay, si no el nombre en minúscula. */
const claveCliente = (celular, nombre) => (celular ? "c:" + celular : "n:" + String(nombre || "").trim().toLowerCase());

export async function calcularEstadisticas(desde, hasta) {
  const [reservas, fijos, todosBloqueos, torneos, inscripciones, reglas, cancelaciones, cobrosFijos] = await Promise.all([
    repo.listar("reservas", { gte: { inicio: aISO(desde, 0) }, lt: { inicio: aISO(hasta, FIN_DIA) } }),
    repo.listar("turnos_fijos"),
    repo.listar("bloqueos", { lt: { inicio: aISO(hasta, FIN_DIA) }, gte: { fin: aISO(desde, 0) } }),
    repo.listar("torneos"),
    repo.listar("inscripciones"),
    obtenerReglas(),
    cancelacionesEntre(desde, hasta).catch((e) => { console.warn("[cancelaciones]", e); return []; }),
    cobrosFijosEntre(desde > INICIO_COBROS ? desde : INICIO_COBROS, hasta),
  ]);
  // Un horario cerrado por lluvia no es cancha usada.
  const suspendidos = new Set(cancelaciones.map((c) => c.id));
  const bloqueos = todosBloqueos.filter((b) => !suspendidos.has(b.id));

  const dias = [];
  for (let f = desde; f <= hasta; f = sumarDias(f, 1)) dias.push(f);

  // Ocupación: minutos ocupados por día de la semana y por franja de 30 min.
  const franjas = (FIN_CANCHA - INICIO_DIA) / 30; // 36 medias horas
  const porDiaSemana = Array.from({ length: 7 }, () => ({ ocupado: 0, disponible: 0 }));
  const mapa = Array.from({ length: 7 }, () => Array.from({ length: franjas }, () => ({ ocupado: 0, dias: 0 })));
  const marcar = (dsem, desdeMin, hastaMin) => {
    const a = Math.max(desdeMin, INICIO_DIA), b = Math.min(hastaMin, FIN_CANCHA);
    if (b <= a) return 0;
    for (let i = 0; i < franjas; i++) {
      const fa = INICIO_DIA + i * 30, fb = fa + 30;
      const sup = Math.max(0, Math.min(b, fb) - Math.max(a, fa));
      mapa[dsem][i].ocupado += sup / 30;
    }
    return b - a;
  };

  const activas = reservas.filter((r) => ["confirmada", "jugada", "ausente"].includes(r.estado));
  const turnos = activas.filter((r) => r.tipo !== "clase");
  const clases = activas.filter((r) => r.tipo === "clase");
  const porTipo = { turnos: 0, clases: 0, fijos: 0, bloqueos: 0 };

  for (const f of dias) {
    const dsem = diaSemana(f);
    porDiaSemana[dsem].disponible += FIN_CANCHA - INICIO_DIA;
    mapa[dsem].forEach((c) => c.dias++);
    let ocupado = 0;
    for (const r of activas.filter((x) => x.estado !== "ausente" && diaDe(x.inicio) === f)) {
      const m = marcar(dsem, minutosDesde(f, r.inicio), minutosDesde(f, r.fin));
      ocupado += m;
      porTipo[r.tipo === "clase" ? "clases" : "turnos"] += m;
    }
    for (const fx of fijos) {
      const o = ocurrenciaFijo(fx, f);
      if (!o) continue;
      const m = marcar(dsem, o.desde, o.hasta);
      ocupado += m;
      porTipo.fijos += m;
    }
    for (const b of bloqueos.filter((x) => diaDe(x.inicio) === f)) {
      const m = marcar(dsem, minutosDesde(f, b.inicio), minutosDesde(f, b.fin));
      ocupado += m;
      porTipo.bloqueos += m;
    }
    porDiaSemana[dsem].ocupado += ocupado;
  }
  const totalDisp = dias.length * (FIN_CANCHA - INICIO_DIA);
  const totalOcup = porDiaSemana.reduce((s, d) => s + d.ocupado, 0);

  // Ingresos de turnos (las clases se pagan al profe y no entran).
  // La plata se cuenta desde INICIO_COBROS, igual que en Caja; la ocupación y los clientes, siempre.
  const pagos = turnos.filter((r) => diaDe(r.inicio) >= (desde > INICIO_COBROS ? desde : INICIO_COBROS));
  let senas = 0, saldos = 0;
  for (const r of pagos) {
    const s = r.sena_pagada ? Number(r.sena) : 0;
    senas += s;
    if (r.saldo_cobrado) saldos += Number(r.precio_total) - s;
  }
  // Turnos fijos: lo que pagaron cada semana o, sin cobro anotado, lo que vale según la tarifa.
  const cobroFijo = new Map(cobrosFijos.map((c) => [c.id, c]));
  const valeFijo = (fx, f) => Number(cobroFijo.get(idCobroFijo(fx.id, f))?.monto ?? precioFijo(fx, reglas.duraciones));
  const cobradoFijos = cobrosFijos.reduce((s, c) => s + Number(c.monto), 0);
  let fijosCantidad = 0, fijosEstimado = 0;
  for (const f of dias) for (const fx of fijos) {
    if (fx.tipo === "clase" || f < INICIO_COBROS) continue;
    if (!ocurrenciaFijo(fx, f)) continue;
    fijosCantidad++; fijosEstimado += valeFijo(fx, f);
  }
  const sinCobrar = turnosSinCobrar({ turnos: pagos.map((r) => ({ ...r, dia: diaDe(r.inicio) })), fijos, cobrados: cobroFijo, dias, duraciones: reglas.duraciones, hoy: hoyAR() });
  const pendiente = sinCobrar.reduce((s, t) => s + t.monto, 0);

  // Clientes frecuentes (turnos casuales; los fijos suman por semana que juegan).
  const clientes = new Map();
  const sumar = (k, nombre, celular, monto, fijo = false) => {
    const c = clientes.get(k) || { nombre, celular, veces: 0, monto: 0, fijo: false };
    c.veces++; c.monto += monto; c.fijo = c.fijo || fijo;
    if (!c.celular && celular) c.celular = celular;
    clientes.set(k, c);
  };
  for (const r of turnos) if (r.estado !== "ausente") sumar(claveCliente(r.celular, r.nombre), r.nombre, r.celular, Number(r.precio_total));
  for (const f of dias) for (const fx of fijos) {
    if (fx.tipo === "clase" || !ocurrenciaFijo(fx, f)) continue;
    sumar(claveCliente(fx.celular, fx.nombre), fx.nombre, fx.celular, valeFijo(fx, f), true);
  }
  const frecuentes = [...clientes.values()].sort((a, b) => b.veces - a.veces || b.monto - a.monto).slice(0, 10);

  // Torneos que se juegan en el período.
  const ts = torneos.filter((t) => t.fecha_inicio <= hasta && (t.fecha_fin || t.fecha_inicio) >= desde);
  const torneosRes = ts.map((t) => {
    const ins = inscripciones.filter((i) => i.torneo_id === t.id);
    const conf = ins.filter((i) => i.pago_confirmado).length;
    return { nombre: t.nombre, parejas: ins.length, confirmadas: conf, recaudado: conf * 2 * Number(t.precio_inscripcion || 0) };
  });

  return {
    dias: dias.length,
    ocupacion: totalDisp ? totalOcup / totalDisp : 0,
    horasOcupadas: totalOcup / 60,
    porTipo: Object.fromEntries(Object.entries(porTipo).map(([k, v]) => [k, v / 60])),
    porDiaSemana: porDiaSemana.map((d) => (d.disponible ? d.ocupado / d.disponible : null)),
    mapa: mapa.map((fila) => fila.map((c) => (c.dias ? c.ocupado / c.dias : null))),
    turnos: { cantidad: turnos.length, web: turnos.filter((r) => r.canal !== "admin").length, manual: turnos.filter((r) => r.canal === "admin").length, ausentes: turnos.filter((r) => r.estado === "ausente").length, canceladas: reservas.filter((r) => r.estado === "cancelada" && r.tipo !== "clase").length },
    ingresos: { senas, saldos, pendiente, fijos: cobradoFijos, cobrado: senas + saldos + cobradoFijos, formas: totalesPorForma([...pagos, ...cobrosFijos.map(comoTurno)]), fijosCantidad, fijosEstimado, recortado: desde < INICIO_COBROS },
    clases: { cantidad: clases.length, horas: clases.reduce((s, r) => s + Number(r.duracion_min), 0) / 60 },
    sinCobrar,
    frecuentes,
    torneos: torneosRes,
    cancelaciones: resumirCancelaciones(cancelaciones, fijos, { desde, hasta }),
  };
}

export const FRANJA_INICIO = INICIO_DIA;
