/**
 * RINCÓN PÁDEL — servicios/videosProfes.js
 * Videos de entrenadores para que aprenda el profe (privado, solo admin). Acá se guardan los enlaces y sus notas, no los videos.
 */
import { repo } from "../datos/index.js";
import { idYoutube, renglones } from "../padel/ejercicios.js";
import { GOLPES } from "./alumnos.js";

const txt = (v) => String(v ?? "").trim();
export const TEMAS = [...GOLPES, ["calor", "Entrada en calor"], ["ninos", "Clases con niños"]];
export const nombreTema = (k) => TEMAS.find(([t]) => t === k)?.[1] || "Otros temas";

export const listarVideos = async () => (await repo.listar("videos_profes")).sort((a, b) => a.titulo.localeCompare(b.titulo, "es"));

/** Los videos juntos por tema, en el orden de TEMAS. Los que no tienen tema van al final. */
export function porTema(videos) {
  const claves = [...TEMAS.map(([k]) => k), ""];
  return claves.map((k) => ({ clave: k, nombre: nombreTema(k), videos: videos.filter((v) => (TEMAS.some(([t]) => t === v.golpe) ? v.golpe : "") === k) })).filter((g) => g.videos.length);
}
/** Los que explican lo mismo que un ejercicio: primero el que ya usa de muestra y después los de su golpe. */
export function videosDeEjercicio(ej, videos) {
  const id = idYoutube(ej?.video_url), mismo = (v) => Boolean(id) && idYoutube(v.video_url) === id;
  return videos.filter((v) => mismo(v) || (ej?.golpe && v.golpe === ej.golpe)).sort((a, b) => mismo(b) - mismo(a));
}
export function guardarVideo(v) {
  if (!txt(v.titulo)) throw new Error("Poné el título del video.");
  if (!idYoutube(v.video_url)) throw new Error("Ese enlace no es de un video de YouTube. Copialo desde el botón Compartir.");
  const datos = { titulo: txt(v.titulo), entrenador: txt(v.entrenador), golpe: v.golpe || null, video_url: txt(v.video_url), minutos: Number(v.minutos) || null, aprender: renglones(v.aprender).join("\n"), explicar: renglones(v.explicar).join("\n") };
  return v.id ? repo.actualizar("videos_profes", v.id, datos) : repo.insertar("videos_profes", datos);
}
/** Lo que anota el profe mientras lo mira. */
export const anotarVideo = (id, { visto, notas }) => repo.actualizar("videos_profes", id, { visto: Boolean(visto), notas: txt(notas) });
export const borrarVideo = (id) => repo.borrar("videos_profes", id);
