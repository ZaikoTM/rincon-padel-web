/**
 * RINCÓN PÁDEL — servicios/archivos.js
 * Subida de imágenes (flyers, fotos de partidos, foto del profe).
 * Antes de subir, la imagen se achica en el navegador para que cargue rápido.
 */
import { servidor } from "../datos/index.js";
import { conCarga } from "../componentes/cargaSubida.js";

/* ---------- Fotos de iPhone (HEIC / HEIF) ---------- */
const MARCAS_HEIF = ["heic", "heix", "hevc", "hevx", "heim", "heis", "mif1", "msf1", "avci"];

/** ¿Es una foto HEIC/HEIF (formato de iPhone)? Mira el tipo, la extensión y, si hace falta, los primeros bytes. */
export async function esHeic(archivo) {
  if (!archivo) return false;
  if (/^image\/hei[cf](-sequence)?$/i.test(archivo.type || "")) return true;
  if (/\.hei[cf]$/i.test(archivo.name || "")) return true;
  if (archivo.type && archivo.type !== "application/octet-stream") return false;
  try {
    const cab = new Uint8Array(await archivo.slice(0, 16).arrayBuffer());
    const txt = String.fromCharCode(...cab.slice(4, 12));
    return txt.startsWith("ftyp") && MARCAS_HEIF.includes(txt.slice(4, 8));
  } catch { return false; }
}

const puedeAbrir = (blob) => new Promise((ok) => {
  const url = URL.createObjectURL(blob);
  const i = new Image();
  i.onload = () => { URL.revokeObjectURL(url); ok(true); };
  i.onerror = () => { URL.revokeObjectURL(url); ok(false); };
  i.src = url;
});

/**
 * Devuelve una imagen que el navegador puede abrir. Si es HEIC y el navegador no la entiende
 * (Chrome, Windows, Android), la convierte a JPEG acá mismo, sin carteles de "formato no compatible".
 */
export async function asegurarCompatible(archivo) {
  if (!(await esHeic(archivo))) return archivo;
  if (await puedeAbrir(archivo)) return archivo; // Safari (iPhone/Mac) abre HEIC directo
  return conCarga(async () => {
    const { heicTo } = await import("../vendor/heic-to.js");
    const jpg = await heicTo({ blob: archivo, type: "image/jpeg", quality: 0.9 });
    const nombre = String(archivo.name || "foto").replace(/\.[^.]+$/, "") + ".jpg";
    return new File([jpg], nombre, { type: "image/jpeg" });
  }, "Preparando foto del iPhone…").catch((e) => {
    console.warn("[RinconPadel] HEIC", e);
    throw new Error("No pudimos abrir esa foto del iPhone. Probá con otra o sacale una captura.");
  });
}


/** Achica una imagen (File) a `maximo` px de lado y la devuelve como Blob JPEG. */
export async function achicarImagen(archivo, maximo = 1280, calidad = 0.78) {
  archivo = await asegurarCompatible(archivo);
  if (!archivo || !(archivo.type?.startsWith("image/") || !archivo.type)) throw new Error("Elegí un archivo de imagen (foto).");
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
  // El círculo de carga queda visible todo el proceso (convertir HEIC, achicar y subir).
  return conCarga(async () => {
    const blob = await achicarImagen(archivo, maximo);
    return servidor.subirImagen(blob, carpeta);
  }, "Subiendo foto…");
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
  const blob = await recortarFoto(await asegurarCompatible(archivo));
  if (!blob) return null;
  alSubir && alSubir();
  return servidor.subirImagen(blob, carpeta);
}
