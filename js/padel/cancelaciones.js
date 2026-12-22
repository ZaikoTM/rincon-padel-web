/**
 * RINCÓN PÁDEL — padel/cancelaciones.js
 * Por qué no se jugó un turno (lluvia, canceló…) y las cuentas de días de lluvia.
 * Reglas puras, sin pantalla ni base de datos.
 */
import { ocurrenciaFijo } from "./disponibilidad.js";
import { idCuentaFijo } from "./consumos.js";
import { diaSemana, minutosDesde, sumarDias } from "./tiempo.js";

/** `cierra`: por ese motivo no puede jugar nadie, así que se propone cerrar el horario en la web. */
export const MOTIVOS = [
  { id: "lluvia", texto: "Lluvia", icono: "🌧️", cierra: true },
  { id: "cliente", texto: "Canceló el cliente", enClase: "Canceló el alumno", enEvento: "Canceló el organizador", icono: "🙋" },
  { id: "sin_aviso", texto: "No avisó", icono: "🔕" },
  { id: "club", texto: "Feriado o club cerrado", icono: "🔒", cierra: true },
  { id: "otro", texto: "Otro motivo", icono: "✏️" },
];
export const motivoDe = (id) => MOTIVOS.find((m) => m.id === id) || { id: null, texto: "Sin motivo", icono: "❔" };
/** `de`: "evento" si es un evento o torneo, true si es una clase. */
export const nombreMotivo = (id, de = false) => { const m = motivoDe(id); return (de === "evento" ? m.enEvento : de && m.enClase) || m.texto; };
export const MOTIVOS_EVENTO = MOTIVOS.filter((m) => m.id !== "sin_aviso");
export const esEvento = (c) => c?.tipo === "evento" || c?.tipo === "torneo";
/** "Lluvia", "Canceló el cliente · se lesionó"… */
export const textoMotivo = (c) => (c ? [nombreMotivo(c.motivo, esEvento(c) ? "evento" : c.clase), c.detalle].filter(Boolean).join(" · ") : "Sin motivo");

/** La cancelación de un turno tiene siempre el mismo id. El horario cerrado en la web (bloqueo) usa ese mismo id. */
export const idCancelacion = (t, fecha) => (t.fijo ? idCuentaFijo(t.ref.id, fecha) : t.ref.id);
export const idDiaLluvia = (fecha) => `00000000-0000-4000-8000-0000${fecha.replaceAll("-", "")}`;

/* ---------- Eventos y torneos ---------- */
const simple = (s) => String(s || "").normalize("NFD").replace(/[^\p{L}\p{N}]/gu, "").toLowerCase();
export const mismoNombre = (a, b) => !!simple(a) && simple(a) === simple(b);
/** Lo necesario para volver a marcar el horario tal como estaba, con el mismo id. */
export const copiaBloqueo = (b) => Object.fromEntries(["id", "inicio", "fin", "motivo", "etiqueta", "torneo_id", "imagen_url", "detalle"].map((k) => [k, b[k] ?? null]));

/** Filas a guardar al cancelar: una por horario que ocupaba (así cuentan bien el día y las horas), o una sola si no ocupaba la cancha. */
export function filasDeCancelacion(o, { soloHorario = false } = {}) {
  const torneo = !soloHorario && o.torneo;
  const comun = { tipo: torneo ? "torneo" : "evento", nombre: o.nombre, torneo_id: torneo ? torneo.id : null };
  const guardado = { eventos: soloHorario ? [] : o.eventos, ...(torneo ? { torneo_estado: torneo.estado } : {}) };
  if (!o.bloqueos.length) {
    const e = o.evento, dura = e && e.desde !== null && e.hasta !== null ? e.hasta - e.desde : 0;
    return [{ ...comun, id: torneo ? torneo.id : e.id, fecha: o.fecha, hora: e?.desde ?? null, duracion_min: dura, guardado: { ...guardado, bloqueo: null } }];
  }
  return o.bloqueos.map((b) => {
    const fecha = diaDe(b.inicio), hora = minutosDesde(fecha, b.inicio);
    return { ...comun, id: b.id, fecha, hora, duracion_min: minutosDesde(fecha, b.fin) - hora, guardado: { ...guardado, bloqueo: copiaBloqueo(b) } };
  });
}
/** Día del club: lo que empieza antes de las 03:00 es del día anterior. */
const diaDe = (iso) => new Date(new Date(iso).getTime() - 6 * 3600e3).toISOString().slice(0, 10);

/** Lo de un día que no se juega: fijos que no vienen, reservas suspendidas con motivo y eventos o torneos cancelados. */
export function suspendidosDelDia(fecha, { reservas = [], fijos = [], bloqueos = [], cancelaciones = [] }) {
  const cerrados = new Set(bloqueos.map((b) => b.id));
  const armar = (t) => {
    const id = idCancelacion(t, fecha);
    return { ...t, id, baja: cancelaciones.find((c) => c.id === id) || null, cerrado: cerrados.has(id) };
  };
  const salida = [];
  for (const f of fijos) {
    if (!(f.excepciones || []).includes(fecha)) continue;
    const o = ocurrenciaFijo({ ...f, excepciones: [] }, fecha);
    if (o) salida.push(armar({ ...o, fijo: true, ref: f }));
  }
  const conMotivo = new Set(cancelaciones.map((c) => c.id));
  for (const r of reservas) {
    if (r.estado !== "cancelada" || !conMotivo.has(r.id)) continue;
    const desde = Math.round((new Date(r.inicio) - new Date(`${fecha}T00:00:00-03:00`)) / 60000);
    salida.push(armar({ desde, hasta: desde + Number(r.duracion_min), fijo: false, ref: r }));
  }
  for (const c of cancelaciones) {
    if (!esEvento(c) || c.hora === null || c.hora === undefined || cerrados.has(c.id)) continue;
    salida.push({ desde: c.hora, hasta: c.hora + Number(c.duracion_min), fijo: false, evento: true, id: c.id, ref: { id: c.id, nombre: c.nombre }, baja: c, cerrado: false });
  }
  return salida;
}

const lunes = (f) => sumarDias(f, -((diaSemana(f) + 6) % 7));

/**
 * Cuentas de un período. Un día de lluvia cuenta una sola vez, aunque se hayan suspendido varios turnos.
 * `fijos` sirve para contar los "No viene" anotados sin motivo.
 */
export function resumirCancelaciones(filas, fijos, { desde, hasta }) {
  const en = (f) => f >= desde && f <= hasta;
  const propias = filas.filter((c) => en(c.fecha));
  const turnos = propias.filter((c) => c.tipo !== "dia");
  const conocidas = new Set(turnos.map((c) => c.id));
  for (const f of fijos) for (const fecha of new Set(f.excepciones || [])) {
    const o = en(fecha) && ocurrenciaFijo({ ...f, activo: true, excepciones: [] }, fecha);
    const id = o && idCuentaFijo(f.id, fecha);
    if (o && !conocidas.has(id)) turnos.push({ id, tipo: "fijo", fecha, nombre: f.nombre, clase: f.tipo === "clase", hora: o.desde, duracion_min: Number(f.duracion_min), motivo: null, detalle: "" });
  }
  turnos.sort((a, b) => (a.fecha === b.fecha ? (a.hora || 0) - (b.hora || 0) : a.fecha < b.fecha ? 1 : -1));

  const lluvia = turnos.filter((c) => c.motivo === "lluvia");
  const fechas = [...new Set(propias.filter((c) => c.motivo === "lluvia").map((c) => c.fecha))].sort().reverse();
  const contar = (id) => turnos.filter((c) => c.motivo === id).length;

  const personas = new Map();
  for (const c of turnos) {
    if (!["cliente", "sin_aviso", "otro"].includes(c.motivo) || esEvento(c)) continue; // la lluvia y el club cerrado no son culpa del cliente
    const k = c.nombre.trim().toLowerCase();
    const p = personas.get(k) || { nombre: c.nombre, veces: 0 };
    p.veces++;
    personas.set(k, p);
  }

  // Evolución: por semana si el período es corto, por mes si es largo.
  const todas = [...turnos.map((c) => c.fecha), ...fechas].sort();
  const porMes = todas.length > 0 && sumarDias(todas[0], 70) < todas.at(-1);
  const grupo = (f) => (porMes ? f.slice(0, 7) + "-01" : lunes(f));
  const evolucion = [...new Set(todas.map(grupo))].sort().reverse().map((g) => ({
    desde: g,
    dias: fechas.filter((f) => grupo(f) === g).length,
    lluvia: lluvia.filter((c) => grupo(c.fecha) === g).length,
    otros: turnos.filter((c) => c.motivo !== "lluvia" && grupo(c.fecha) === g).length,
  }));

  return {
    diasLluvia: fechas.map((fecha) => ({ fecha, turnos: lluvia.filter((c) => c.fecha === fecha) })),
    porLluvia: lluvia.length,
    horasLluvia: lluvia.reduce((s, c) => s + Number(c.duracion_min || 0), 0) / 60,
    otros: turnos.length - lluvia.length,
    total: turnos.length,
    porMotivo: [...MOTIVOS.map((m) => ({ ...m, cantidad: contar(m.id) })), { ...motivoDe(null), cantidad: contar(null) }],
    clientes: [...personas.values()].sort((a, b) => b.veces - a.veces || a.nombre.localeCompare(b.nombre)).slice(0, 10),
    evolucion, porMes, turnos,
  };
}
