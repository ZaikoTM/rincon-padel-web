/**
 * RINCÓN PÁDEL — servicios/clases.js
 * Profes, sus horarios semanales de clase y la reserva de una clase.
 * Una clase reservada ocupa la cancha: se guarda como reserva con tipo "clase".
 */
import { repo, servidor } from "../datos/index.js";
import { aISO, hoyAR, sumarDias, etiquetaDia, minutosAHora, minutosDesde, diaSemana } from "../padel/tiempo.js";
import { guardarMiTicket } from "../padel/misTickets.js";
import { proximosDias, ultimoDiaDeFija } from "../padel/clases.js";
import { obtenerReglas } from "./turnos.js";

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

/** Los próximos días de un profe en un solo pedido: horarios libres, ocupados y clases ya dadas (ver padel/clases.js). */
export async function diasDelProfe(profeId, cantidad = 14, horarios = null) {
  const desde = hoyAR();
  const [hs, datos, reglas] = await Promise.all([horarios || listarHorariosClase(), servidor.ocupacion(aISO(desde, 0), aISO(sumarDias(desde, cantidad - 1), 1440 + 180)), obtenerReglas()]);
  return proximosDias({ profeId, horarios: hs, datos, desde, cantidad, reglas });
}

export async function reservarClase({ profe, fecha, inicio, fin, nombre, celular, perfilId }) {
  const r = await servidor.reservarClase({
    profesor_id: profe.id, inicio: aISO(fecha, inicio), fin: aISO(fecha, fin), duracion_min: fin - inicio, nombre, celular, perfil_id: perfilId || null,
  });
  guardarMiTicket(r.id, `Clase ${profe.nombre} · ${nombre}`);
  return r;
}

/* =================== Clases programadas por el admin =================== */
// Son clases ya confirmadas (fecha y hora puntual). Ocupan la cancha como una reserva de tipo "clase",
// se pagan directo al profe (no hay seña) y no mandan aviso a los encargados.

/** Clases de los últimos `dias` días, también las canceladas, de la más nueva a la más vieja. */
export const listarClasesAnteriores = (dias = 30) => repo.listar("reservas", { eq: { tipo: "clase" }, gte: { inicio: aISO(sumarDias(hoyAR(), -dias), 0) }, lt: { inicio: aISO(hoyAR(), 0) }, orden: "inicio", desc: true });

/**
 * Carga una o varias clases el mismo día (una por cada horario de inicio elegido), y se puede repetir varias semanas.
 * Revisa que la cancha esté libre en cada una; si alguna choca, no carga ninguna.
 */
export async function crearClasesProgramadas({ profe, fecha, inicios, duracion, alumno, celular, alumno_id = null, grupo_id = null, semanas = 1 }) {
  const { verificarLibre } = await import("./turnos.js");
  const orden = [...inicios].map(Number).sort((a, b) => a - b);
  for (let i = 1; i < orden.length; i++) {
    if (orden[i] < orden[i - 1] + duracion) throw new Error("Elegiste horarios que se pisan entre sí.");
  }
  const todas = Array.from({ length: semanas }, (_, i) => sumarDias(fecha, i * 7)).flatMap((f) => orden.map((inicio) => ({ f, inicio })));
  for (const { f, inicio } of todas) {
    try { await verificarLibre(f, inicio, inicio + duracion); } catch (e) {
      if (semanas === 1 || !/superpone/.test(e.message)) throw e;
      throw new Error(`El ${etiquetaDia(f, true).toLowerCase()} a las ${minutosAHora(inicio)} la cancha está ocupada. No se cargó ninguna clase.`);
    }
  }
  const creadas = [];
  for (const { f, inicio } of todas) {
    creadas.push(
      await repo.insertar("reservas", {
        tipo: "clase", profesor_id: profe.id, inicio: aISO(f, inicio), fin: aISO(f, inicio + duracion), duracion_min: duracion,
        nombre: `Clase ${profe.nombre}${alumno ? " · " + alumno : ""}`, celular: celular || null, canal: "admin", estado: "confirmada",
        ...(alumno_id ? { alumno_id } : {}), ...(grupo_id ? { grupo_id } : {}),
        precio_total: 0, sena: 0, sena_pagada: false, saldo_cobrado: true, notas: "Se paga directo al profe",
      })
    );
  }
  return creadas;
}

export const cancelarClaseProgramada = (id) => repo.actualizar("reservas", id, { estado: "cancelada", cancelada_en: new Date().toISOString() });

/* =================== Clases fijas =================== */
export const listarClasesFijas = () => repo.listar("turnos_fijos", { eq: { tipo: "clase", activo: true }, orden: "hora" });

/**
 * Deja una o varias clases fijas: ocupan la cancha todas las semanas desde esa fecha, sin fin.
 * Si algún día ya está tomado avisa con un error que trae `tomadas`; con `saltear`, esos días quedan sin clase.
 */
export async function crearClasesFijas({ profe, fecha, inicios, duracion, alumno, celular, saltear = false }) {
  const { choquesDeFijo, guardarFijo } = await import("./turnos.js");
  const fijas = [...inicios].map(Number).sort((a, b) => a - b).map((inicio) => ({
    tipo: "clase", profesor_id: profe.id, nombre: `Clase ${profe.nombre} · ${alumno}`, celular: celular || null,
    dia_semana: diaSemana(fecha), hora: minutosAHora(inicio), duracion_min: duracion, desde: fecha, activo: true, excepciones: [],
  }));
  const choques = await Promise.all(fijas.map(choquesDeFijo));
  const conFijo = choques.find((c) => c.fijo);
  if (conFijo) throw new Error(conFijo.fijo);
  const tomadas = choques.flatMap((c) => c.tomadas);
  if (tomadas.length && !saltear) throw Object.assign(new Error(`Se pisa con ${tomadas[0].texto}.`), { tomadas });
  const creadas = [];
  for (const [i, f] of fijas.entries()) creadas.push(await guardarFijo({ ...f, excepciones: [...new Set(choques[i].tomadas.map((t) => t.fecha))] }));
  return creadas;
}

/** Termina una clase fija: libera la cancha de acá en adelante y conserva las que ya se dieron, con sus cobros. */
export async function terminarClaseFija(f) {
  const hoy = hoyAR(), hasta = ultimoDiaDeFija(f, hoy, minutosDesde(hoy, new Date().toISOString()));
  if (f.desde > hasta) await repo.borrar("turnos_fijos", f.id); // todavía no se dio ninguna
  else await repo.actualizar("turnos_fijos", f.id, { hasta });
  return hasta;
}

/** Guarda los cambios. Si cambia el día o la hora, la anterior termina y sigue una nueva: así lo ya dado queda como fue. */
export async function guardarClaseFija(f, datos) {
  const { guardarFijo } = await import("./turnos.js");
  const hoy = hoyAR(), igual = Number(datos.dia_semana) === Number(f.dia_semana) && datos.hora.slice(0, 5) === f.hora.slice(0, 5) && Number(datos.duracion_min) === Number(f.duracion_min);
  if (igual || f.desde >= hoy) return guardarFijo({ ...f, ...datos });
  const desde = sumarDias(ultimoDiaDeFija(f, hoy, minutosDesde(hoy, new Date().toISOString())), 1);
  const nueva = await guardarFijo({ ...f, ...datos, id: undefined, reemplaza: f.id, desde: [desde, datos.desde].sort()[1], excepciones: Number(datos.dia_semana) === Number(f.dia_semana) ? f.excepciones : [] });
  await terminarClaseFija(f);
  return nueva;
}
