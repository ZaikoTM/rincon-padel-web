/**
 * RINCÓN PÁDEL — servicios/turnos.js
 * Casos de uso de turnos (jugador y admin). Une reglas puras (js/padel) con los datos (js/datos).
 */
import { repo, servidor } from "../datos/index.js";
import { TURNOS } from "../config.js";
import { aISO, hoyAR, minutosDesde, horaAMinutos } from "../padel/tiempo.js";
import { calcularHorarios, ocupadosDelDia, seSuperponen } from "../padel/disponibilidad.js";

const FIN_DIA = 1440 + 180; // el día de turnos se extiende hasta las 03:00 del día siguiente

let reglasCache = null;
/** Reglas y tarifas desde la base (con valores por defecto de config.js si todavía no hay datos). */
export async function obtenerReglas() {
  if (reglasCache) return reglasCache;
  let conf = null, tarifas = [];
  try {
    [conf] = await repo.listar("config_club", { eq: { id: 1 } });
    tarifas = await repo.listar("tarifas", { eq: { activo: true }, orden: "duracion_min" });
  } catch (e) {
    console.warn("[turnos] usando reglas por defecto", e);
  }
  reglasCache = {
    primerInicio: conf?.primer_inicio?.slice(0, 5) || TURNOS.primerInicio,
    ultimoInicio: conf?.ultimo_inicio?.slice(0, 5) || TURNOS.ultimoInicio,
    pasoMinutos: conf?.paso_min || TURNOS.pasoMinutos,
    porcentajeSena: conf?.porcentaje_sena ?? TURNOS.porcentajeSena,
    minutosRetencion: conf?.minutos_retencion ?? 10,
    duraciones: tarifas.length
      ? tarifas.map((t) => ({ minutos: t.duracion_min, precio: Number(t.precio) }))
      : TURNOS.duraciones.map(({ minutos, precio }) => ({ minutos, precio })),
  };
  return reglasCache;
}

export function sena(precio, porcentaje) {
  return Math.round((precio * porcentaje) / 100);
}

/** Minuto actual (hora AR) si la fecha es hoy, para no ofrecer horarios pasados. */
function minimoParaFecha(fecha) {
  if (fecha !== hoyAR()) return null;
  return minutosDesde(fecha, new Date().toISOString()) + 1;
}

/** Ocupación de un día (pública, sin datos personales). */
export async function ocupacionDia(fecha) {
  const datos = await servidor.ocupacion(aISO(fecha, 0), aISO(fecha, FIN_DIA));
  return ocupadosDelDia(fecha, datos);
}

/** Horarios para una fecha y duración: [{inicio, fin, libre}] */
export async function horariosDelDia(fecha, duracion) {
  const reglas = await obtenerReglas();
  const ocupados = await ocupacionDia(fecha);
  return calcularHorarios({ duracion, ocupados, reglas, minimoInicio: minimoParaFecha(fecha) });
}

/**
 * Para cada inicio posible del día, qué duraciones entran sin pisar nada.
 * @returns {{inicio:number, libre:boolean, opciones:{minutos:number, precio:number, fin:number, libre:boolean}[]}[]}
 */
export async function opcionesDelDia(fecha) {
  const reglas = await obtenerReglas();
  const ocupados = await ocupacionDia(fecha);
  const porDuracion = reglas.duraciones.map((d) => ({
    d,
    horarios: calcularHorarios({ duracion: d.minutos, ocupados, reglas, minimoInicio: minimoParaFecha(fecha) }),
  }));
  const base = porDuracion[0]?.horarios || [];
  return base.map((h) => {
    const opciones = porDuracion.map(({ d, horarios }) => {
      const x = horarios.find((y) => y.inicio === h.inicio);
      return { minutos: d.minutos, precio: d.precio, fin: h.inicio + d.minutos, libre: !!x?.libre };
    });
    return { inicio: h.inicio, libre: opciones.some((o) => o.libre), opciones };
  });
}

/** El jugador inicia una reserva → devuelve { reserva, urlPago } */
export async function reservar({ fecha, inicio, duracion, nombre, celular, perfilId }) {
  return servidor.crearReserva({
    inicio: aISO(fecha, inicio),
    fin: aISO(fecha, inicio + duracion),
    duracion_min: duracion,
    nombre,
    celular,
    perfil_id: perfilId || null,
  });
}

export const obtenerReserva = (id) => servidor.obtenerReservaPublica(id);
export const confirmarPagoDemo = (id) => servidor.confirmarPagoDemo(id);

export async function misReservas(perfil) {
  return repo.listar("reservas", { eq: { perfil_id: perfil.id }, orden: "inicio", desc: true, limite: 50 });
}

export const HORAS_CANCELACION = 24;

export function puedeCancelar(reserva) {
  if (reserva.estado !== "confirmada") return false;
  return new Date(reserva.inicio).getTime() - Date.now() >= HORAS_CANCELACION * 3600 * 1000;
}

export async function cancelarReserva(reserva, porAdmin = false) {
  if (!porAdmin && !puedeCancelar(reserva)) {
    throw new Error(`Solo se puede cancelar con ${HORAS_CANCELACION} h de anticipación. Escribile al club.`);
  }
  if (!porAdmin) return servidor.cancelarMiReserva(reserva.id);
  return repo.actualizar("reservas", reserva.id, { estado: "cancelada", cancelada_en: new Date().toISOString() });
}

/* ======================= ADMIN ======================= */

/** Agenda de un día: reservas (con datos), bloqueos y turnos fijos, ordenados. */
export async function agendaDia(fecha) {
  const desde = aISO(fecha, 0), hasta = aISO(fecha, FIN_DIA);
  const [reservas, bloqueos, fijos] = await Promise.all([
    repo.listar("reservas", { gte: { inicio: desde }, lt: { inicio: hasta }, orden: "inicio" }),
    repo.listar("bloqueos", { lt: { inicio: hasta }, gte: { fin: desde } }),
    repo.listar("turnos_fijos", { eq: { activo: true } }),
  ]);
  const ocupados = ocupadosDelDia(fecha, { reservas, bloqueos, fijos });
  return { reservas, bloqueos, fijos, ocupados };
}

/** Verifica superposición contra todo lo ocupado del día. */
export async function verificarLibre(fecha, inicio, fin, ignorarId = null) {
  const { ocupados } = await agendaDia(fecha);
  const choque = ocupados.find((o) => (!ignorarId || o.ref?.id !== ignorarId) && seSuperponen(inicio, fin, o.desde, o.hasta));
  if (choque) throw new Error("Ese horario se superpone con otra reserva, un bloqueo o un turno fijo.");
}

export async function crearReservaManual({ fecha, inicio, duracion, nombre, celular, senaPagada, notas }) {
  const reglas = await obtenerReglas();
  const tarifa = reglas.duraciones.find((d) => d.minutos === duracion);
  await verificarLibre(fecha, inicio, inicio + duracion);
  const reserva = await repo.insertar("reservas", {
    inicio: aISO(fecha, inicio),
    fin: aISO(fecha, inicio + duracion),
    duracion_min: duracion,
    nombre,
    celular: celular || null,
    canal: "admin",
    estado: "confirmada",
    precio_total: tarifa ? tarifa.precio : 0,
    sena: tarifa ? sena(tarifa.precio, reglas.porcentajeSena) : 0,
    sena_pagada: Boolean(senaPagada),
    saldo_cobrado: false,
    notas: notas || null,
  });
  try { await servidor.notificarEncargados(reserva); } catch (e) { console.warn("[turnos] aviso", e); }
  return reserva;
}

export const actualizarReserva = (id, cambios) => repo.actualizar("reservas", id, cambios);

/* Bloqueos */
export async function crearBloqueo({ fecha, desde, hasta, motivo }) {
  return repo.insertar("bloqueos", { inicio: aISO(fecha, desde), fin: aISO(fecha, hasta), motivo });
}
export const borrarBloqueo = (id) => repo.borrar("bloqueos", id);
export const listarBloqueosFuturos = () => repo.listar("bloqueos", { gte: { fin: new Date().toISOString() }, orden: "inicio" });

/* Turnos fijos */
export const listarFijos = () => repo.listar("turnos_fijos", { orden: "dia_semana" });
export async function guardarFijo(fijo) {
  const datos = {
    nombre: fijo.nombre, celular: fijo.celular || null, dia_semana: Number(fijo.dia_semana), hora: fijo.hora,
    duracion_min: Number(fijo.duracion_min), desde: fijo.desde || hoyAR(), hasta: fijo.hasta || null,
    notas: fijo.notas || null, activo: fijo.activo !== false,
    tipo: fijo.tipo === "clase" ? "clase" : "turno", profesor_id: fijo.tipo === "clase" ? fijo.profesor_id || null : null,
  };
  return fijo.id ? repo.actualizar("turnos_fijos", fijo.id, datos) : repo.insertar("turnos_fijos", { ...datos, excepciones: [] });
}
export const borrarFijo = (id) => repo.borrar("turnos_fijos", id);
/** "Esta semana no viene": libera solo esa fecha. */
export async function liberarFechaFijo(fijo, fecha) {
  const ex = Array.from(new Set([...(fijo.excepciones || []), fecha]));
  return repo.actualizar("turnos_fijos", fijo.id, { excepciones: ex });
}

/* Encargados y avisos */
export const listarEncargados = () => repo.listar("encargados", { orden: "nombre" });
export async function guardarEncargado(e) {
  const datos = { nombre: e.nombre, whatsapp: e.whatsapp, activo: e.activo !== false };
  if (e.callmebot_apikey !== undefined && e.callmebot_apikey !== "") datos.callmebot_apikey = e.callmebot_apikey;
  return e.id ? repo.actualizar("encargados", e.id, datos) : repo.insertar("encargados", datos);
}
export const borrarEncargado = (id) => repo.borrar("encargados", id);
export const listarAvisos = () => repo.listar("avisos", { orden: "creado_en", desc: true, limite: 30 });

/* Tarifas */
export async function guardarTarifa(duracion_min, precio) {
  reglasCache = null;
  return repo.actualizar("tarifas", duracion_min, { precio: Number(precio) }, "duracion_min");
}

/** Caja entre dos fechas (incluidas). */
export async function caja(desdeFecha, hastaFecha) {
  const reservas = await repo.listar("reservas", {
    gte: { inicio: aISO(desdeFecha, 0) }, lt: { inicio: aISO(hastaFecha, FIN_DIA) }, in: { estado: ["confirmada", "jugada", "ausente"] },
  });
  let senas = 0, saldos = 0, pendiente = 0;
  for (const r of reservas) {
    const s = r.sena_pagada ? Number(r.sena) : 0;
    senas += s;
    const resto = Number(r.precio_total) - s;
    if (r.saldo_cobrado) saldos += resto;
    else if (r.estado !== "ausente") pendiente += resto;
  }
  return { cantidad: reservas.length, senas, saldos, pendiente, total: senas + saldos };
}

export { horaAMinutos };
