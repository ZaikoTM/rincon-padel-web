/**
 * RINCÓN PÁDEL — servicios/clases.js
 * Profes, sus horarios semanales de clase y la reserva de una clase.
 * Una clase reservada ocupa la cancha: se guarda como reserva con tipo "clase".
 */
import { repo, servidor } from "../datos/index.js";
import { aISO, hoyAR, sumarDias, diaSemana, horaAMinutos, minutosDesde } from "../padel/tiempo.js";
import { ocupadosDelDia, seSuperponen } from "../padel/disponibilidad.js";

export const listarProfes = (todos = false) => repo.listar("profesores", todos ? { orden: "orden" } : { eq: { activo: true }, orden: "orden" });
export const listarHorariosClase = () => repo.listar("horarios_clase", { eq: { activo: true } });

export async function guardarProfe(p) {
  const datos = {
    nombre: p.nombre.trim(), foto_url: p.foto_url || "", whatsapp: p.whatsapp || null, descripcion: p.descripcion || "",
    precio_clase: Number(p.precio_clase) || 0, activo: p.activo !== false, orden: Number(p.orden) || 0,
  };
  return p.id ? repo.actualizar("profesores", p.id, datos) : repo.insertar("profesores", datos);
}
export const borrarProfe = (id) => repo.borrar("profesores", id);

export async function guardarHorarioClase(h) {
  const datos = { profesor_id: h.profesor_id, dia_semana: Number(h.dia_semana), hora: h.hora, duracion_min: Number(h.duracion_min) || 60, activo: true };
  return h.id ? repo.actualizar("horarios_clase", h.id, datos) : repo.insertar("horarios_clase", datos);
}
export const borrarHorarioClase = (id) => repo.borrar("horarios_clase", id);

/**
 * Próximas clases libres de cada profe en los próximos `dias` días.
 * Una clase está libre si la cancha está libre en ese horario (sin reservas, fijos, bloqueos ni otra clase).
 * @returns {Record<string, {fecha:string, inicio:number, fin:number, horario:object}[]>} por profesor_id
 */
export async function clasesDisponibles(dias = 7) {
  const horarios = await listarHorariosClase();
  const hoy = hoyAR();
  const ahora = new Date().toISOString();
  const resultado = {};
  for (let i = 0; i < dias; i++) {
    const fecha = sumarDias(hoy, i);
    const delDia = horarios.filter((h) => Number(h.dia_semana) === diaSemana(fecha));
    if (!delDia.length) continue;
    const datos = await servidor.ocupacion(aISO(fecha, 0), aISO(fecha, 1440 + 180));
    const ocupados = ocupadosDelDia(fecha, datos);
    for (const h of delDia) {
      const inicio = horaAMinutos(h.hora.slice(0, 5));
      const fin = inicio + Number(h.duracion_min);
      if (aISO(fecha, inicio) <= ahora) continue;
      const libre = !ocupados.some((o) => seSuperponen(inicio, fin, o.desde, o.hasta));
      if (libre) (resultado[h.profesor_id] ||= []).push({ fecha, inicio, fin, horario: h });
    }
  }
  return resultado;
}

/**
 * Horarios de clase de un profe en una fecha, con su estado (libre / ocupado).
 * Ocupado = la cancha está tomada (turno, turno fijo, clase fija, bloqueo, torneo u otra clase).
 */
export async function clasesDelDia(profeId, fecha, horarios = null) {
  const hs = (horarios || (await listarHorariosClase())).filter((h) => h.profesor_id === profeId && Number(h.dia_semana) === diaSemana(fecha));
  if (!hs.length) return [];
  const datos = await servidor.ocupacion(aISO(fecha, 0), aISO(fecha, 1440 + 180));
  const ocupados = ocupadosDelDia(fecha, datos);
  const ahora = new Date().toISOString();
  return hs
    .map((h) => {
      const inicio = horaAMinutos(h.hora.slice(0, 5));
      const fin = inicio + Number(h.duracion_min);
      const pasado = aISO(fecha, inicio) <= ahora;
      const libre = !pasado && !ocupados.some((o) => seSuperponen(inicio, fin, o.desde, o.hasta));
      return { fecha, inicio, fin, libre, pasado, horario: h };
    })
    .filter((c) => !c.pasado)
    .sort((a, b) => a.inicio - b.inicio);
}

/**
 * Clases ya agendadas de un profe (cargadas por el admin, reservadas por alumnos o clases fijas),
 * por fecha, para los próximos `dias` días. Sin nombres: solo horario.
 * @returns {Record<string, {inicio:number, fin:number, fija:boolean}[]>}
 */
export async function agendaDelProfe(profeId, dias = 14) {
  const hoy = hoyAR();
  const datos = await servidor.ocupacion(aISO(hoy, 0), aISO(sumarDias(hoy, dias), 0));
  const res = {};
  const agregar = (fecha, c) => (res[fecha] ||= []).push(c);
  for (const r of datos.reservas || []) {
    if (r.tipo !== "clase" || r.profesor_id !== profeId || !["confirmada", "jugada"].includes(r.estado)) continue;
    const fecha = hoyAR(new Date(r.inicio));
    const inicio = minutosDesde(fecha, r.inicio);
    agregar(fecha, { inicio, fin: inicio + Math.round((new Date(r.fin) - new Date(r.inicio)) / 60000), fija: false });
  }
  for (const f of datos.fijos || []) {
    if (f.tipo !== "clase" || f.profesor_id !== profeId || f.activo === false) continue;
    for (let i = 0; i < dias; i++) {
      const fecha = sumarDias(hoy, i);
      if (diaSemana(fecha) !== Number(f.dia_semana) || fecha < f.desde || (f.hasta && fecha > f.hasta) || (f.excepciones || []).includes(fecha)) continue;
      const inicio = horaAMinutos(String(f.hora).slice(0, 5));
      agregar(fecha, { inicio, fin: inicio + Number(f.duracion_min), fija: true });
    }
  }
  for (const k of Object.keys(res)) res[k].sort((a, b) => a.inicio - b.inicio);
  return res;
}

export async function reservarClase({ profe, fecha, inicio, fin, nombre, celular, perfilId }) {
  return servidor.reservarClase({
    profesor_id: profe.id, inicio: aISO(fecha, inicio), fin: aISO(fecha, fin), duracion_min: fin - inicio, nombre, celular, perfil_id: perfilId || null,
  });
}

/* =================== Clases programadas por el admin =================== */
// Son clases ya confirmadas (fecha y hora puntual). Ocupan la cancha como una reserva de tipo "clase",
// se pagan directo al profe (no hay seña) y no mandan aviso a los encargados.

/** Próximas clases programadas (desde hoy), ordenadas por fecha. */
export async function listarClasesProgramadas() {
  const lista = await repo.listar("reservas", { eq: { tipo: "clase" }, gte: { inicio: aISO(hoyAR(), 0) }, orden: "inicio" });
  return lista.filter((r) => ["confirmada", "jugada"].includes(r.estado));
}

/** Clases de los últimos `dias` días, también las canceladas, de la más nueva a la más vieja. */
export const listarClasesAnteriores = (dias = 30) => repo.listar("reservas", { eq: { tipo: "clase" }, gte: { inicio: aISO(sumarDias(hoyAR(), -dias), 0) }, lt: { inicio: aISO(hoyAR(), 0) }, orden: "inicio", desc: true });

/**
 * Carga una o varias clases el mismo día (una por cada horario de inicio elegido).
 * Revisa que la cancha esté libre en cada una; si alguna choca, no carga ninguna.
 */
export async function crearClasesProgramadas({ profe, fecha, inicios, duracion, alumno, celular, alumno_id = null, grupo_id = null }) {
  const { verificarLibre } = await import("./turnos.js");
  const orden = [...inicios].map(Number).sort((a, b) => a - b);
  for (let i = 1; i < orden.length; i++) {
    if (orden[i] < orden[i - 1] + duracion) throw new Error("Elegiste horarios que se pisan entre sí.");
  }
  for (const inicio of orden) await verificarLibre(fecha, inicio, inicio + duracion);
  const creadas = [];
  for (const inicio of orden) {
    creadas.push(
      await repo.insertar("reservas", {
        tipo: "clase", profesor_id: profe.id, inicio: aISO(fecha, inicio), fin: aISO(fecha, inicio + duracion), duracion_min: duracion,
        nombre: `Clase ${profe.nombre}${alumno ? " · " + alumno : ""}`, celular: celular || null, canal: "admin", estado: "confirmada",
        ...(alumno_id ? { alumno_id } : {}), ...(grupo_id ? { grupo_id } : {}),
        precio_total: 0, sena: 0, sena_pagada: false, saldo_cobrado: true, notas: "Se paga directo al profe",
      })
    );
  }
  return creadas;
}

export const cancelarClaseProgramada = (id) => repo.actualizar("reservas", id, { estado: "cancelada", cancelada_en: new Date().toISOString() });
