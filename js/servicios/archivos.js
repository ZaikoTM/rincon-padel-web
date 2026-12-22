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

/**
 * Imagen de un producto: conserva la transparencia. Si vino con fondo blanco liso, se lo saca, y recorta
 * lo que sobra alrededor para que todos los productos queden del mismo tamaño.
 */
export async function recortarProducto(archivo, maximo = 1000) {
  archivo = await asegurarCompatible(archivo);
  if (!archivo?.type?.startsWith("image/")) throw new Error("Elegí un archivo de imagen (foto).");
  const url = URL.createObjectURL(archivo);
  try {
    const img = new Image();
    img.src = url;
    await img.decode().catch(() => { throw new Error("No se pudo abrir la imagen."); });
    const escala = Math.min(1, maximo / Math.max(img.naturalWidth, img.naturalHeight)) || 1;
    const c = document.createElement("canvas");
    const w = (c.width = Math.max(1, Math.round((img.naturalWidth || maximo) * escala))), h = (c.height = Math.max(1, Math.round((img.naturalHeight || maximo) * escala)));
    const x = c.getContext("2d", { willReadFrequently: true });
    x.drawImage(img, 0, 0, w, h);
    const datos = x.getImageData(0, 0, w, h), px = datos.data;
    const claro = (i) => px[i * 4 + 3] > 250 && Math.min(px[i * 4], px[i * 4 + 1], px[i * 4 + 2]);
    const esquinas = [0, w - 1, (h - 1) * w, h * w - 1];
    if (esquinas.every((i) => claro(i) >= 244)) {
      // Desde los bordes hacia adentro: lo blanco de adentro del producto (una etiqueta, por ejemplo) no se toca.
      // Tampoco se entra por pasos angostos (la raya blanca de una pelota que llega al borde).
      const PASO = Math.max(3, Math.round(Math.max(w, h) / 110)), lejos = new Uint16Array(w * h);
      const mirar = (i, j) => { if (lejos[j] + 1 < lejos[i]) lejos[i] = lejos[j] + 1; };
      for (let i = 0; i < w * h; i++) { lejos[i] = claro(i) >= 225 ? 999 : 0; if (i % w) mirar(i, i - 1); if (i >= w) { mirar(i, i - w); if (i % w) mirar(i, i - w - 1); if (i % w < w - 1) mirar(i, i - w + 1); } }
      for (let i = w * h - 1; i >= 0; i--) { if (i % w < w - 1) mirar(i, i + 1); if (i < w * (h - 1)) { mirar(i, i + w); if (i % w < w - 1) mirar(i, i + w + 1); if (i % w) mirar(i, i + w - 1); } }
      // visto: cuántos pasos más se puede avanzar desde ahí por un lugar angosto (hasta el borde del producto).
      const visto = new Uint8Array(w * h);
      let pila = [], angostos = [];
      const ver = (i, resto = PASO + 1) => {
        if (visto[i] || !lejos[i]) return;
        if (lejos[i] > PASO) { visto[i] = PASO + 1; pila.push(i); } else if (resto > 1) angostos.push([i, resto - 1]);
      };
      for (let i = 0; i < w; i++) { ver(i); ver((h - 1) * w + i); }
      for (let j = 0; j < h; j++) { ver(j * w); ver(j * w + w - 1); }
      const vecinos = (i, resto) => { const col = i % w; if (col) ver(i - 1, resto); if (col < w - 1) ver(i + 1, resto); if (i >= w) ver(i - w, resto); if (i < w * (h - 1)) ver(i + w, resto); };
      while (pila.length) vecinos(pila.pop(), PASO + 1);
      while (angostos.length) {
        const tanda = angostos; angostos = [];
        for (const [i, resto] of tanda) if (!visto[i]) { visto[i] = resto; vecinos(i, resto); }
      }
      // Cuanto más blanco, más transparente: el borde queda suave.
      for (let i = 0; i < w * h; i++) if (visto[i]) px[i * 4 + 3] = Math.round(Math.max(0, 250 - claro(i)) * 6);
      x.putImageData(datos, 0, 0);
    }
    let x0 = w, y0 = h, x1 = -1, y1 = -1;
    for (let i = 0; i < w * h; i++) if (px[i * 4 + 3] > 20) { const a = i % w, b = (i / w) | 0; if (a < x0) x0 = a; if (a > x1) x1 = a; if (b < y0) y0 = b; if (b > y1) y1 = b; }
    if (x1 < 0) throw new Error("La imagen está vacía. Probá con otra.");
    const f = document.createElement("canvas");
    f.width = x1 - x0 + 1; f.height = y1 - y0 + 1;
    f.getContext("2d").drawImage(c, x0, y0, f.width, f.height, 0, 0, f.width, f.height);
    // Safari no arma WebP: devuelve PNG, que también guarda la transparencia.
    return await new Promise((ok) => f.toBlob(ok, "image/webp", 0.95));
  } finally { URL.revokeObjectURL(url); }
}
/** ¿Hace falta marcar el producto a mano? No, si ya viene con transparencia o el fondo es blanco liso. */
function tieneFondo(img) {
  const c = document.createElement("canvas"); c.width = c.height = 40;
  const x = c.getContext("2d", { willReadFrequently: true });
  x.drawImage(img, 0, 0, 40, 40);
  const px = x.getImageData(0, 0, 40, 40).data;
  for (let i = 3; i < px.length; i += 4) if (px[i] < 200) return false;
  return ![0, 39, 1560, 1599].every((i) => Math.min(px[i * 4], px[i * 4 + 1], px[i * 4 + 2]) >= 244);
}

/** Prepara y sube la imagen de un producto. Devuelve la URL, o null si se cancela. */
export async function subirImagenProducto(archivo) {
  archivo = await asegurarCompatible(archivo);
  if (!archivo?.type?.startsWith("image/")) throw new Error("Elegí un archivo de imagen (foto).");
  const url = URL.createObjectURL(archivo);
  try {
    const img = new Image();
    img.src = url;
    await img.decode().catch(() => { throw new Error("No se pudo abrir la imagen."); });
    if (img.naturalWidth && tieneFondo(img)) {
      const { marcarContorno } = await import("../componentes/contornoFoto.js");
      archivo = await marcarContorno(img, archivo);
      if (!archivo) return null;
    }
  } finally { URL.revokeObjectURL(url); }
  return conCarga(async () => {
    const blob = await recortarProducto(archivo);
    return servidor.subirImagen(blob, "cantina", blob.type === "image/webp" ? "webp" : "png");
  }, "Preparando la imagen…");
}

/** Achica y sube. Devuelve la URL pública. */
export async function subirImagen(archivo, carpeta, { maximo = 1280 } = {}) {
  // El círculo de carga queda visible todo el proceso (convertir HEIC, achicar y subir).
  return conCarga(async () => {
    const blob = await achicarImagen(archivo, maximo);
    return servidor.subirImagen(blob, carpeta);
  }, "Subiendo foto…");
}

/** Sube una foto de la página en dos tamaños (grande para compu, chica para celular). */
export async function subirFotoPagina(blob, carpeta) {
  return conCarga(async () => {
    const [grande, chica] = [await achicarImagen(blob, 1920), await achicarImagen(blob, 960)];
    return { src: await servidor.subirImagen(grande, carpeta), chica: await servidor.subirImagen(chica, carpeta) };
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
