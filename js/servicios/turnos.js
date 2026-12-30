/**
 * RINCÓN PÁDEL — servicios/turnos.js
 * Casos de uso de turnos (jugador y admin). Une reglas puras (js/padel) con los datos (js/datos).
 */
import { repo, servidor } from "../datos/index.js";
import { TURNOS } from "../config.js";
import { conMiNombre, guardarMiTicket } from "../padel/misTickets.js";
import { aISO, hoyAR, minutosDesde, horaAMinutos, diaSemana, etiquetaDia, minutosAHora } from "../padel/tiempo.js";
import { calcularHorarios, ocupadosDelDia, seSuperponen, ocurrenciaFijo, reservaActiva } from "../padel/disponibilidad.js";

const FIN_DIA = 1440 + 180; // el día de turnos se extiende hasta las 03:00 del día siguiente

let reglasCache = null;
/** Reglas y tarifas desde la base (con valores por defecto de config.js si todavía no hay datos). */
export async function obtenerReglas() {
  if (reglasCache) return reglasCache;
  let conf = null, tarifas = [], fallo = false;
  try {
    [conf] = await repo.listar("config_club", { eq: { id: 1 } });
    tarifas = await repo.listar("tarifas", { eq: { activo: true }, orden: "duracion_min" });
  } catch (e) {
    console.warn("[turnos] usando reglas por defecto", e);
    fallo = true;
  }
  const reglas = {
    primerInicio: conf?.primer_inicio?.slice(0, 5) || TURNOS.primerInicio,
    ultimoInicio: conf?.ultimo_inicio?.slice(0, 5) || TURNOS.ultimoInicio,
    pasoMinutos: conf?.paso_min || TURNOS.pasoMinutos,
    porcentajeSena: conf?.porcentaje_sena ?? TURNOS.porcentajeSena,
    minutosRetencion: conf?.minutos_retencion ?? 10,
    duraciones: tarifas.length
      ? tarifas.map((t) => ({ minutos: t.duracion_min, precio: Number(t.precio) }))
      : TURNOS.duraciones.map(({ minutos, precio }) => ({ minutos, precio })),
  };
  if (!fallo) reglasCache = reglas; // si falló la conexión, la próxima vez se vuelve a intentar
  return reglas;
}

export function sena(precio, porcentaje) {
  return Math.round((precio * porcentaje) / 100);
}

/** Minuto actual (hora AR) si la fecha es hoy, para no ofrecer horarios pasados. */
function minimoParaFecha(fecha) {
  if (fecha !== hoyAR()) return null;
  return minutosDesde(fecha, new Date().toISOString()) + 1;
}

/**
 * Horarios que un turno fijo dejó libres ("esta semana no viene") en los próximos días y que nadie reservó todavía.
 * @returns {{fecha:string, desde:number, hasta:number}[]}
 */
export async function horariosLiberados(desdeFecha = hoyAR(), dias = 14) {
  const hasta = sumarDiasLocal(desdeFecha, dias);
  const datos = await servidor.ocupacion(aISO(desdeFecha, 0), aISO(hasta, FIN_DIA));
  const salida = [];
  for (let i = 0; i < dias; i++) {
    const fecha = sumarDiasLocal(desdeFecha, i);
    for (const f of datos.fijos || []) {
      if (!(f.excepciones || []).includes(fecha)) continue;
      const o = ocurrenciaFijo({ ...f, excepciones: [] }, fecha);
      if (!o) continue;
      // ¿Sigue libre? (alguien pudo haberlo reservado)
      const ocupados = ocupadosDelDia(fecha, datos);
      const minimo = minimoParaFecha(fecha);
      if (minimo !== null && o.hasta <= minimo) continue;
      const tomado = ocupados.some((x) => seSuperponen(o.desde, o.hasta, x.desde, x.hasta));
      if (!tomado) salida.push({ fecha, desde: o.desde, hasta: o.hasta });
    }
  }
  return salida.sort((a, b) => (a.fecha + String(a.desde).padStart(5, "0") > b.fecha + String(b.desde).padStart(5, "0") ? 1 : -1));
}
function sumarDiasLocal(fecha, n) {
  const d = new Date(`${fecha}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** ¿El bloqueo es por un torneo? (vinculado a un torneo o con "torneo", "copa", "suma 13", "A vs B"… en el nombre). */
export const esTorneo = (b) => !!(b?.torneo_id || /torneo|copa|americano|cpv|liga|super ?8|\bsuma ?\d|\bvs\b/i.test(b?.etiqueta || ""));

/** Eventos con nombre público del día (torneos, CPV…), para el aviso de Turnos. */
export async function eventosDelDia(fecha) {
  const ocupados = await ocupacionDia(fecha);
  return ocupados.filter((o) => o.tipo === "bloqueo" && o.ref?.etiqueta && o.hasta > 0)
    .map((o) => ({ nombre: o.ref.etiqueta, torneo: esTorneo(o.ref), torneo_id: o.ref.torneo_id || null, desde: Math.max(o.desde, 0), hasta: o.hasta }));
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
    // Si a esa hora hay una clase, el calendario público dice "Clase" (sin nombres).
    const clase = ocupados.some((o) => o.ref?.tipo === "clase" && o.desde <= h.inicio && h.inicio < o.hasta);
    // Torneo o evento cargado por el admin con nombre público.
    const ev = ocupados.find((o) => o.tipo === "bloqueo" && o.ref?.etiqueta && o.desde <= h.inicio && h.inicio < o.hasta);
    const evento = ev ? { id: ev.ref.id, nombre: ev.ref.etiqueta, torneo: esTorneo(ev.ref), torneo_id: ev.ref.torneo_id || null, imagen_url: ev.ref.imagen_url || null, detalle: ev.ref.detalle || "", desde: ev.desde, hasta: ev.hasta } : null;
    return { inicio: h.inicio, libre: opciones.some((o) => o.libre), opciones, clase, evento };
  });
}

/** El jugador inicia una reserva → devuelve { reserva, urlPago } */
export async function reservar({ fecha, inicio, duracion, nombre, celular, perfilId }) {
  const r = await servidor.crearReserva({
    inicio: aISO(fecha, inicio),
    fin: aISO(fecha, inicio + duracion),
    duracion_min: duracion,
    nombre,
    celular,
    perfil_id: perfilId || null,
  });
  guardarMiTicket(r.reserva?.id, nombre);
  return r;
}

export const obtenerReserva = async (id) => conMiNombre(await servidor.obtenerReservaPublica(id));
export const confirmarPagoDemo = (id) => servidor.confirmarPagoDemo(id);

export async function misReservas(perfil) {
  return repo.listar("reservas", { eq: { perfil_id: perfil.id }, orden: "inicio", desc: true, limite: 50 });
}

export const HORAS_CANCELACION = 24;

/** Horarios libres de un día para que el jugador pase su turno (su propio turno no cuenta como ocupado). */
export async function horariosParaMiCambio(fecha, reserva) {
  const reglas = await obtenerReglas();
  const ocupados = await ocupacionDia(fecha);
  const propio = { desde: minutosDesde(fecha, reserva.inicio), hasta: minutosDesde(fecha, reserva.fin) };
  const otros = ocupados.filter((o) => o.ref?.id !== reserva.id && !(o.tipo === "reserva" && o.desde === propio.desde && o.hasta === propio.hasta));
  const m = minimoParaFecha(fecha);
  const minimo = m == null ? null : m + 59; // la base pide al menos 1 h de margen
  return calcularHorarios({ duracion: reserva.duracion_min, ocupados: otros, reglas, minimoInicio: minimo });
}

/** El jugador cambia el día u horario de su turno (misma duración; la seña pasa al nuevo horario). */
export async function moverMiReserva(reserva, fecha, inicio) {
  if (!puedeCancelar(reserva)) throw new Error(`Solo se puede cambiar con ${HORAS_CANCELACION} h de anticipación. Escribile al club.`);
  return servidor.moverMiReserva(reserva.id, aISO(fecha, inicio), aISO(fecha, inicio + reserva.duracion_min));
}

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
  const { reservas, ocupados } = await agendaDia(fecha);
  const choque = ocupados.find((o) => (!ignorarId || o.ref?.id !== ignorarId) && seSuperponen(inicio, fin, o.desde, o.hasta));
  if (choque) throw new Error("Ese horario se superpone con otra reserva, un bloqueo o un turno fijo.");
  // Una seña online que venció sin pagarse ya no ocupa la cancha, pero la base la sigue contando hasta marcarla vencida.
  const vencidas = reservas.filter((r) => r.estado === "pendiente_pago" && !reservaActiva(r) && seSuperponen(inicio, fin, minutosDesde(fecha, r.inicio), minutosDesde(fecha, r.fin)));
  for (const r of vencidas) await repo.actualizar("reservas", r.id, { estado: "expirada" });
}

export async function crearReservaManual({ fecha, inicio, duracion, precio = null, nombre, celular, senaPagada, saldoCobrado = false, formaPago = null, destino = null, notas }) {
  const reglas = await obtenerReglas();
  const total = precio ?? reglas.duraciones.find((d) => d.minutos === duracion)?.precio ?? 0;
  const montoSena = sena(total, reglas.porcentajeSena);
  await verificarLibre(fecha, inicio, inicio + duracion);
  const reserva = await repo.insertar("reservas", {
    inicio: aISO(fecha, inicio),
    fin: aISO(fecha, inicio + duracion),
    duracion_min: duracion,
    nombre,
    celular: celular || null,
    canal: "admin",
    estado: "confirmada",
    precio_total: total,
    sena: montoSena,
    sena_pagada: Boolean(senaPagada || saldoCobrado),
    sena_forma: senaPagada || saldoCobrado ? formaPago : null,
    saldo_cobrado: Boolean(saldoCobrado),
    saldo_pagos: saldoCobrado && formaPago ? { [formaPago]: total - montoSena } : null,
    notas: notas || null,
    ...(destino && senaPagada ? { sena_destino: destino } : {}),
    ...(destino && saldoCobrado ? { saldo_destino: destino } : {}),
  });
  // Si quedó sin subir, el aviso sale cuando se sube (offline/sinc.js).
  if (!reserva._pendiente) try { await servidor.notificarEncargados(reserva); } catch (e) { console.warn("[turnos] aviso", e); }
  return reserva;
}

export const actualizarReserva = (id, cambios) => repo.actualizar("reservas", id, cambios);

export const rangoISO = (fecha, inicio, duracion) => ({ inicio: aISO(fecha, inicio), fin: aISO(fecha, inicio + duracion) });

/** Día de turnos al que pertenece un horario (lo que empieza antes de las 03:00 es del día anterior). */
export function diaDeTurno(iso) {
  const local = new Date(new Date(iso).getTime() - 3 * 3600 * 1000);
  if (local.getUTCHours() < 3) local.setUTCDate(local.getUTCDate() - 1);
  return local.toISOString().slice(0, 10);
}

/** Horarios de un día para mover una reserva (sin contar la propia reserva como ocupada). */
export async function horariosParaMover(fecha, duracion, ignorarId = null) {
  const reglas = await obtenerReglas();
  const { ocupados } = await agendaDia(fecha);
  const otros = ocupados.filter((o) => !ignorarId || o.ref?.id !== ignorarId);
  return calcularHorarios({ duracion, ocupados: otros, reglas, minimoInicio: minimoParaFecha(fecha) });
}

/**
 * El admin cambia día, horario, duración o datos de una reserva (turno casual o clase).
 * Revisa que el nuevo horario no pise nada (la base además lo garantiza).
 */
export async function modificarReserva(reserva, { fecha, inicio, duracion, nombre, celular, notas }) {
  await verificarLibre(fecha, inicio, inicio + duracion, reserva.id);
  const cambios = { inicio: aISO(fecha, inicio), fin: aISO(fecha, inicio + duracion), duracion_min: duracion, nombre, celular: celular || null, notas: notas || null };
  if (reserva.tipo !== "clase" && duracion !== reserva.duracion_min) {
    const tarifa = (await obtenerReglas()).duraciones.find((d) => d.minutos === duracion);
    if (tarifa) cambios.precio_total = tarifa.precio;
  }
  return repo.actualizar("reservas", reserva.id, cambios);
}

/* Bloqueos */
export async function crearBloqueo({ fecha, desde, hasta, motivo, etiqueta = null, torneo_id = null, imagen_url = null, detalle = null }) {
  return repo.insertar("bloqueos", { inicio: aISO(fecha, desde), fin: aISO(fecha, hasta), motivo, etiqueta: etiqueta || null, torneo_id: torneo_id || null, imagen_url: imagen_url || null, detalle: detalle || null });
}
export const borrarBloqueo = (id) => repo.borrar("bloqueos", id);
export const listarBloqueosFuturos = () => repo.listar("bloqueos", { gte: { fin: new Date().toISOString() }, orden: "inicio" });

/* Turnos fijos */
export const listarFijos = () => repo.listar("turnos_fijos", { orden: "dia_semana" });
/**
 * Con qué se pisa un turno fijo: otro fijo del mismo día (`fijo`) y las reservas ya tomadas de acá en adelante (`tomadas`).
 * `reemplaza`: id del fijo que se termina para dejarle el lugar a este.
 */
export async function choquesDeFijo(fijo) {
  const ini = horaAMinutos(String(fijo.hora).slice(0, 5));
  const fin = ini + Number(fijo.duracion_min);
  const desdeFecha = [fijo.desde || hoyAR(), hoyAR()].sort()[1];
  const otros = (await listarFijos()).filter((f) => f.activo && ![fijo.id, fijo.reemplaza].includes(f.id) && Number(f.dia_semana) === Number(fijo.dia_semana) && !(f.hasta && f.hasta < desdeFecha));
  const choca = otros.find((f) => { const a = horaAMinutos(f.hora.slice(0, 5)); return seSuperponen(ini, fin, a, a + Number(f.duracion_min)); });
  const ini2 = ini < 480 ? ini + 1440 : ini, fin2 = ini2 + Number(fijo.duracion_min);
  const reservas = await repo.listar("reservas", { gte: { inicio: aISO(desdeFecha, 0) }, orden: "inicio" });
  const tomadas = reservas.filter((r) => {
    if (!["pendiente_pago", "confirmada"].includes(r.estado)) return false;
    const dia = diaDeTurno(r.inicio);
    if (diaSemana(dia) !== Number(fijo.dia_semana) || (fijo.excepciones || []).includes(dia) || (fijo.hasta && dia > fijo.hasta)) return false;
    const a = minutosDesde(dia, r.inicio);
    return seSuperponen(ini2, fin2, a, a + Number(r.duracion_min));
  }).map((r) => {
    const fecha = diaDeTurno(r.inicio);
    return { fecha, texto: `${r.tipo === "clase" ? "la clase" : "la reserva"} de ${r.nombre} del ${etiquetaDia(fecha)} a las ${minutosAHora(minutosDesde(fecha, r.inicio))}` };
  });
  return { fijo: choca ? `Se pisa con el turno fijo de ${choca.nombre} (${choca.hora.slice(0, 5)}).` : "", tomadas };
}

export async function guardarFijo(fijo) {
  // No puede pisar otro turno fijo activo del mismo día, ni reservas ya tomadas en ese día de la semana.
  if (fijo.activo !== false) {
    const { fijo: choca, tomadas } = await choquesDeFijo(fijo);
    if (choca) throw new Error(choca);
    if (tomadas.length) throw new Error(`Se pisa con ${tomadas[0].texto}. Movela o eliminala primero.`);
  }
  const datos = {
    nombre: fijo.nombre, celular: fijo.celular || null, dia_semana: Number(fijo.dia_semana), hora: fijo.hora,
    duracion_min: Number(fijo.duracion_min), desde: fijo.desde || hoyAR(), hasta: fijo.hasta || null,
    notas: fijo.notas || null, activo: fijo.activo !== false,
    tipo: fijo.tipo === "clase" ? "clase" : "turno", profesor_id: fijo.tipo === "clase" ? fijo.profesor_id || null : null,
  };
  // El precio propio se toca solo si hace falta: guardar un turno fijo con la tarifa normal no depende de esa columna.
  const precio = datos.tipo === "clase" ? null : Math.round(Number(fijo.precio)) || null;
  if (precio || fijo.tenia_precio) datos.precio = precio;
  return fijo.id ? repo.actualizar("turnos_fijos", fijo.id, datos) : repo.insertar("turnos_fijos", { ...datos, excepciones: fijo.excepciones || [] });
}
export const borrarFijo = (id) => repo.borrar("turnos_fijos", id);
/** "Esta semana no viene": libera solo esa fecha. */
export async function liberarFechaFijo(fijo, fecha) {
  const ex = Array.from(new Set([...(fijo.excepciones || []), fecha]));
  return repo.actualizar("turnos_fijos", fijo.id, { excepciones: ex });
}

/** Deshace lo anterior: el turno fijo vuelve a ocupar esa fecha. */
export const reponerFechaFijo = (fijo, fecha) => repo.actualizar("turnos_fijos", fijo.id, { excepciones: (fijo.excepciones || []).filter((f) => f !== fecha) });

/* Encargados y avisos */
export const listarEncargados = () => repo.listar("encargados", { orden: "nombre" });
export async function guardarEncargado(e) {
  const datos = { nombre: e.nombre, whatsapp: e.whatsapp, activo: e.activo !== false };
  if (e.callmebot_apikey !== undefined && e.callmebot_apikey !== "") datos.callmebot_apikey = e.callmebot_apikey;
  return e.id ? repo.actualizar("encargados", e.id, datos) : repo.insertar("encargados", datos);
}
export const borrarEncargado = (id) => repo.borrar("encargados", id);
export const borrarAviso = (id) => repo.borrar("avisos", id);
export const listarAvisos = () => repo.listar("avisos", { orden: "creado_en", desc: true, limite: 30 });

/* Tarifas */
export async function guardarTarifa(duracion_min, precio) {
  reglasCache = null;
  return repo.actualizar("tarifas", duracion_min, { precio: Number(precio) }, "duracion_min");
}

export { horaAMinutos };
