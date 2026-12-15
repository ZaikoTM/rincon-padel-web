/**
 * RINCÓN PÁDEL — servicios/archivos.js
 * Subida de imágenes (flyers, fotos de partidos, foto del profe).
 * Antes de subir, la imagen se achica en el navegador para que cargue rápido.
 */
import { servidor } from "../datos/index.js";

/** Achica una imagen (File) a `maximo` px de lado y la devuelve como Blob JPEG. */
export async function achicarImagen(archivo, maximo = 1280, calidad = 0.78) {
  if (!archivo || !archivo.type?.startsWith("image/")) throw new Error("Elegí un archivo de imagen (JPG o PNG).");
  const url = URL.createObjectURL(archivo);
  try {
    const img = await new Promise((res, rej) => {
      const i = new Image();
      i.onload = () => res(i);
      i.onerror = () => rej(new Error("No se pudo abrir la imagen."));
      i.src = url;
    });
    const escala = Math.min(1, maximo / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement("canvas");
    c.width = Math.round(img.naturalWidth * escala);
    c.height = Math.round(img.naturalHeight * escala);
    c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
    return await new Promise((res) => c.toBlob(res, "image/jpeg", calidad));
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Achica y sube. Devuelve la URL pública. */
export async function subirImagen(archivo, carpeta, { maximo = 1280 } = {}) {
  const blob = await achicarImagen(archivo, maximo);
  return servidor.subirImagen(blob, carpeta);
}

export const VIDEO_MAX_MB = 50;
const EXT_VIDEO = { "video/mp4": "mp4", "video/webm": "webm", "video/quicktime": "mov" };

/** Sube un video tal cual (sin achicar). Máximo 50 MB, formatos MP4, WEBM o MOV. */
export async function subirVideo(archivo, carpeta) {
  const ext = EXT_VIDEO[archivo?.type];
  if (!ext) throw new Error("El video tiene que ser MP4, WEBM o MOV.");
  if (archivo.size > VIDEO_MAX_MB * 1024 * 1024) throw new Error(`El video pesa más de ${VIDEO_MAX_MB} MB. Recortalo o bajale la calidad y probá de nuevo.`);
  return servidor.subirImagen(archivo, carpeta, ext);
}

/** Sube una foto o un video según el tipo de archivo. Devuelve { url, tipo }. */
export async function subirMedio(archivo, carpeta) {
  if (archivo?.type?.startsWith("video/")) return { url: await subirVideo(archivo, carpeta), tipo: "video" };
  return { url: await subirImagen(archivo, carpeta), tipo: "foto" };
}

export const esVideo = (url) => /\.(mp4|webm|mov)(\?|$)/i.test(url || "") || /^data:video\//.test(url || "");

/** Abre el editor (mover/zoom/recorte circular) y sube el resultado. null si se cancela. */
export async function elegirYSubirFotoPerfil(archivo, carpeta, alSubir) {
  const { recortarFoto } = await import("../componentes/recortarFoto.js");
  const blob = await recortarFoto(archivo);
  if (!blob) return null;
  alSubir && alSubir();
  return servidor.subirImagen(blob, carpeta);
}
