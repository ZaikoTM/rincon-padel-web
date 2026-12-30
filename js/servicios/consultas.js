/**
 * RINCÓN PÁDEL — servicios/consultas.js
 * Consultas (eventos y asistente), alertas de turnos, notificaciones del admin y registro de cambios.
 */
import { repo } from "../datos/index.js";
import { normalizarCelular } from "../auth.js";
import { hoyAR, minutosAHora } from "../padel/tiempo.js";

const limpio = (t, max) => String(t || "").trim().replace(/\s+/g, " ").slice(0, max);

/** Consulta para alquilar el club para un evento. */
export async function enviarConsultaEvento({ nombre, celular, fecha, personas, tipo_evento, mensaje }, perfil = null) {
  const n = limpio(nombre, 80);
  if (n.length < 2) throw new Error("Escribí tu nombre.");
  const cel = normalizarCelular(celular);
  if (!cel) throw new Error("Revisá el celular (ej. 3455454907).");
  if (!fecha) throw new Error("Elegí la fecha del evento.");
  if (fecha < hoyAR()) throw new Error("La fecha ya pasó. Elegí una fecha próxima.");
  const p = personas ? Math.round(Number(personas)) : null;
  if (p !== null && (!(p >= 1) || p > 500)) throw new Error("Revisá la cantidad de personas.");
  const texto = [tipo_evento ? `Tipo: ${limpio(tipo_evento, 40)}` : "", limpio(mensaje, 800)].filter(Boolean).join(". ");
  const fila = { tipo: "evento", estado: "nueva", nombre: n, celular: cel, fecha, personas: p, mensaje: texto || null, perfil_id: perfil?.id || null };
  await repo.insertarSinLeer("consultas", fila);
  return fila;
}

/** Guarda una pregunta que el asistente no supo responder (para que el club la vea). */
export async function guardarPreguntaAsistente(pregunta, perfil = null) {
  const m = limpio(pregunta, 500);
  if (!m) return;
  const nombre = perfil ? limpio(`${perfil.apellido || ""} ${perfil.nombre || ""}`, 80) || "Visitante" : "Visitante de la web";
  await repo.insertarSinLeer("consultas", { tipo: "asistente", estado: "nueva", nombre, celular: perfil?.celular || null, mensaje: m, perfil_id: perfil?.id || null });
}

/** "Avisame si se libera": el jugador deja su celular para un día y franja. */
export async function crearAlertaTurno({ nombre, celular, fecha, desde, hasta, duracion = 90, pushEndpoint = null }, perfil = null) {
  const n = limpio(nombre, 80);
  if (n.length < 2) throw new Error("Escribí tu nombre.");
  const cel = normalizarCelular(celular);
  if (!cel) throw new Error("Revisá el celular (ej. 3455454907).");
  if (!fecha || fecha < hoyAR()) throw new Error("Elegí un día de hoy en adelante.");
  if (!(hasta > desde)) throw new Error("La hora \"hasta\" tiene que ser después de \"desde\".");
  const fila = { nombre: n, celular: cel, fecha, desde_min: desde, hasta_min: hasta, duracion_min: duracion, perfil_id: perfil?.id || null, estado: "activa" };
  if (pushEndpoint && pushEndpoint !== "demo") fila.push_endpoint = pushEndpoint;
  await repo.insertarSinLeer("alertas_turno", fila);
  return fila;
}

export const textoFranja = (a) => `${minutosAHora(a.desde_min)} a ${minutosAHora(a.hasta_min)}`;

/* ------------------------- Admin ------------------------- */
export const listarConsultas = () => repo.listar("consultas", { orden: "creado_en", desc: true, limite: 200 });
export const marcarConsulta = (id, estado) => repo.actualizar("consultas", id, { estado });
export const borrarConsulta = (id) => repo.borrar("consultas", id);

export const listarAlertas = () => repo.listar("alertas_turno", { orden: "fecha", limite: 300 });
export const marcarAlerta = (id, estado) => repo.actualizar("alertas_turno", id, { estado });

export const listarNotificaciones = (limite = 40) => repo.listar("notificaciones", { orden: "creado_en", desc: true, limite });
export async function marcarNotificacionesLeidas(lista) {
  for (const n of lista.filter((x) => !x.leida)) await repo.actualizar("notificaciones", n.id, { leida: true });
}
export const borrarNotificacion = (id) => repo.borrar("notificaciones", id);

export const listarRegistro = (limite = 150) => repo.listar("registro_cambios", { orden: "creado_en", desc: true, limite });

/** Resume en castellano qué cambió entre dos versiones de una fila. */
export function resumenCambio(r) {
  const NOMBRES = { reservas: "Reserva", turnos_fijos: "Turno fijo", bloqueos: "Bloqueo", torneos: "Torneo", inscripciones: "Inscripción", partidos: "Partido", zonas: "Zona", tarifas: "Tarifa", config_club: "Configuración", profesores: "Profesor", horarios_clase: "Horario de clase", perfiles: "Perfil", consultas: "Consulta", cantina_productos: "Producto de la cantina", consumos: "Cuenta de la cantina", consumo_items: "Consumo", consumo_pagos: "Cobro de cantina", cancelaciones: "Motivo de cancelación", fijo_cobros: "Cobro de turno fijo" };
  const ACCION = { insert: "creó", update: "editó", delete: "borró" };
  const fila = r.despues || r.antes || {};
  const quien = fila.nombre || fila.jugador1 && `${fila.jugador1} y ${fila.jugador2}` || fila.motivo || fila.titulo || "";
  let cambios = [];
  if (r.accion === "update" && r.antes && r.despues) {
    const ignorar = new Set(["creado_en", "actualizado_en", "creada_en"]);
    cambios = Object.keys(r.despues).filter((k) => !ignorar.has(k) && JSON.stringify(r.antes[k]) !== JSON.stringify(r.despues[k]));
  }
  return {
    titulo: `${r.usuario || "Admin"} ${ACCION[r.accion] || r.accion} ${(NOMBRES[r.tabla] || r.tabla).toLowerCase()}${quien ? `: ${quien}` : ""}`,
    detalle: cambios.length ? `Cambió: ${cambios.slice(0, 6).join(", ")}${cambios.length > 6 ? "…" : ""}` : "",
  };
}
