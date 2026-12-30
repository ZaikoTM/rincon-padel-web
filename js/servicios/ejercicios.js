/**
 * RINCÓN PÁDEL — servicios/ejercicios.js
 * Biblioteca de ejercicios del profe (privada, solo admin). Los videos propios van a un depósito privado:
 * se bajan con la sesión del administrador y no tienen dirección que se pueda copiar.
 */
import { repo, servidor } from "../datos/index.js";
import { conCarga } from "../componentes/cargaSubida.js";
import { TIPOS as MOMENTOS, idYoutube, limpiarEsquema, renglones } from "../padel/ejercicios.js";

const MAX_MB = 50;
const TIPOS = { "video/mp4": "mp4", "video/quicktime": "mov", "video/webm": "webm" };
const txt = (v) => String(v ?? "").trim();

export const listarEjercicios = async () => (await repo.listar("ejercicios")).sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));

/** Guarda el ejercicio. `video`: un archivo nuevo, false para sacar el que tenía, o nada para dejarlo igual. */
export async function guardarEjercicio(e, video) {
  if (!txt(e.nombre)) throw new Error("Poné el nombre del ejercicio.");
  if (txt(e.video_url) && !idYoutube(e.video_url)) throw new Error("Ese enlace no es de un video de YouTube. Copialo desde el botón Compartir.");
  if (video && !TIPOS[video.type]) throw new Error("Ese video no se puede usar. Tiene que ser MP4, MOV o WEBM.");
  if (video && video.size > MAX_MB * 1024 * 1024) throw new Error(`El video pesa más de ${MAX_MB} MB. Probá con uno más corto.`);
  const datos = { nombre: txt(e.nombre), golpe: e.golpe || null, publico: e.publico || null, nivel: e.nivel || null, tipo: MOMENTOS[e.tipo] ? e.tipo : null, video_url: txt(e.video_url) || null, esquema: limpiarEsquema(e.esquema) };
  const min = Number(e.personas_min) || null, max = Number(e.personas_max) || null;
  if (max && max < (min || 1)) throw new Error("Revisá para cuántos alumnos es: el máximo es menor que el mínimo.");
  Object.assign(datos, { personas_min: min || (max ? 1 : null), personas_max: max });
  for (const k of ["objetivo", "lograr", "idea", "hacer", "explicar", "corregir", "zurdo"]) datos[k] = renglones(e[k]).join("\n");
  const guardar = () => (e.id ? repo.actualizar("ejercicios", e.id, datos) : repo.insertar("ejercicios", datos));
  if (video == null) return guardar();
  const nuevo = video ? await conCarga(() => servidor.subirVideoPrivado(video, TIPOS[video.type]), "Subiendo video…") : null;
  datos.video_archivo = nuevo;
  let fila;
  try { fila = await guardar(); } catch (error) {
    if (nuevo) await servidor.borrarVideoPrivado(nuevo).catch((x) => console.warn("[ejercicios]", x));
    throw error;
  }
  if (e.video_archivo) await servidor.borrarVideoPrivado(e.video_archivo).catch((x) => console.warn("[ejercicios]", x));
  return fila;
}
export const marcarFavorito = (id, favorito) => repo.actualizar("ejercicios", id, { favorito: Boolean(favorito) });
export async function borrarEjercicio(e) {
  if (e.video_archivo) await servidor.borrarVideoPrivado(e.video_archivo);
  return repo.borrar("ejercicios", e.id);
}
export const abrirVideo = (ruta) => conCarga(async () => URL.createObjectURL(await servidor.bajarVideoPrivado(ruta)), "Abriendo video…");
