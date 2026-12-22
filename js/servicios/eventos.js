/** Próximos eventos del club (tabla eventos). Los carga el admin en Panel → Eventos. */
import { repo, servidor } from "../datos/index.js";
import { eventoPasado } from "../padel/vigencia.js";
import { aISO, hoyAR, minutosDesde, sumarDias } from "../padel/tiempo.js";
import { esTorneo } from "./turnos.js";

const TABLA = "eventos";
const normalizar = (e) => ({
  ...e, orden: Number(e.orden) || 0, activo: e.activo !== false,
  desde: e.desde === null || e.desde === undefined || e.desde === "" ? null : Number(e.desde),
  hasta: e.hasta === null || e.hasta === undefined || e.hasta === "" ? null : Number(e.hasta),
});

/** Públicos: activos y que no pasaron, por fecha y hora. */
export async function listarProximosEventos(limite = 12) {
  const lista = (await repo.listar(TABLA, { orden: "fecha" })).map(normalizar);
  return lista.filter((e) => e.activo && !eventoPasado(e))
    .sort((a, b) => (a.fecha < b.fecha ? -1 : a.fecha > b.fecha ? 1 : (a.desde ?? -1) - (b.desde ?? -1) || a.orden - b.orden))
    .slice(0, limite);
}

/**
 * Torneos y desafíos cargados con "Marcar ocupado" (Panel → Agenda): ocupan la cancha pero no están en la tabla torneos.
 * Van los que tienen flyer o nombre de torneo; los vinculados a un torneo no, porque ya sale su tarjeta.
 */
export async function listarEventosDeCancha(ahora = new Date()) {
  const hoy = hoyAR(ahora);
  const { bloqueos = [] } = await servidor.ocupacion(aISO(sumarDias(hoy, -1), 0), aISO(sumarDias(hoy, 365), 0));
  return bloqueos
    .filter((b) => b.etiqueta && !b.torneo_id && (b.imagen_url || esTorneo(b)))
    .map((b) => {
      const fecha = hoyAR(new Date(b.inicio));
      return { id: String(b.id), titulo: b.etiqueta, subtitulo: null, fecha, fecha_fin: null, desde: minutosDesde(fecha, b.inicio), hasta: minutosDesde(fecha, b.fin), detalle: b.detalle || null, enlace: null, torneo_id: null, imagen_url: b.imagen_url || null };
    })
    .filter((e) => !eventoPasado(e, ahora))
    .sort((a, b) => (a.fecha < b.fecha ? -1 : a.fecha > b.fecha ? 1 : a.desde - b.desde));
}

/** Admin: todos (próximos primero, después los pasados). */
export async function listarEventosAdmin() {
  const lista = (await repo.listar(TABLA, { orden: "fecha" })).map(normalizar);
  const prox = lista.filter((e) => !eventoPasado(e)).sort((a, b) => (a.fecha < b.fecha ? -1 : a.fecha > b.fecha ? 1 : a.orden - b.orden));
  const pas = lista.filter((e) => eventoPasado(e)).sort((a, b) => (a.fecha < b.fecha ? 1 : -1));
  return { proximos: prox, pasados: pas };
}

function limpiar(d) {
  const num = (v) => (v === "" || v === null || v === undefined ? null : Number(v));
  const enlace = String(d.enlace || "").trim();
  const datos = {
    titulo: String(d.titulo || "").trim().slice(0, 80),
    subtitulo: String(d.subtitulo || "").trim().slice(0, 140) || null,
    fecha: d.fecha,
    fecha_fin: d.fecha_fin && d.fecha_fin > d.fecha ? d.fecha_fin : null,
    desde: d.todo_el_dia ? null : num(d.desde),
    hasta: d.todo_el_dia ? null : num(d.hasta),
    detalle: String(d.detalle || "").trim().slice(0, 1200) || null,
    enlace: /^(https:\/\/|[a-z0-9-]+\.html)/i.test(enlace) ? enlace : null,
    torneo_id: d.torneo_id || null,
  };
  if (!datos.titulo) throw new Error("Poné un título.");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(datos.fecha || "")) throw new Error("Elegí la fecha.");
  if (datos.desde !== null && datos.hasta !== null && datos.hasta <= datos.desde) throw new Error("La hora de fin tiene que ser después del inicio.");
  return datos;
}

export async function guardarEvento(d, id, imagen) {
  const datos = limpiar(d);
  if (imagen === null) datos.imagen_url = null;
  else if (typeof imagen === "string") datos.imagen_url = imagen;
  else if (imagen) datos.imagen_url = await servidor.subirImagen(imagen, "eventos");
  if (id) return repo.actualizar(TABLA, id, datos);
  const { proximos } = await listarEventosAdmin();
  return repo.insertar(TABLA, { ...datos, activo: true, orden: proximos.reduce((m, e) => Math.max(m, e.orden), 0) + 1 });
}

export const actualizarEvento = (id, cambios) => repo.actualizar(TABLA, id, cambios);
export const borrarEvento = (id) => repo.borrar(TABLA, id);

/** Cambia el orden entre eventos del mismo día (dir -1 antes, +1 después). */
export async function moverEvento(id, dir) {
  const { proximos } = await listarEventosAdmin();
  const i = proximos.findIndex((e) => e.id === id), j = i + dir;
  if (i < 0 || j < 0 || j >= proximos.length) return;
  [proximos[i], proximos[j]] = [proximos[j], proximos[i]];
  await Promise.all(proximos.map((e, k) => (e.orden === k + 1 ? null : repo.actualizar(TABLA, e.id, { orden: k + 1 }))));
}
