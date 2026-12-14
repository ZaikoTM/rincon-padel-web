/**
 * Contenido del club para el inicio: publicaciones de Instagram, fotos subidas desde el panel
 * y fotos de los partidos de los torneos.
 */
import { repo } from "../datos/index.js";
import { CLUB } from "../config.js";
import { listarTorneos } from "./torneos.js";

/** Normaliza un link de Instagram a https://www.instagram.com/p|reel/CODIGO/ o devuelve null si no es válido. */
export function normalizarLinkInstagram(texto) {
  const m = String(texto || "").trim().match(/instagram\.com\/(?:[\w.]+\/)?(p|reel|reels|tv)\/([\w-]+)/i);
  if (!m) return null;
  const tipo = m[1].toLowerCase() === "reels" ? "reel" : m[1].toLowerCase();
  return `https://www.instagram.com/${tipo}/${m[2]}/`;
}

export const listarPublicaciones = () => repo.listar("publicaciones", { orden: "creado_en", desc: true });

export async function agregarPostInstagram(link, titulo = "") {
  const url = normalizarLinkInstagram(link);
  if (!url) throw new Error("Ese link no parece una publicación de Instagram (tiene que ser instagram.com/p/… o /reel/…).");
  const ya = (await listarPublicaciones()).some((p) => p.url === url);
  if (ya) throw new Error("Esa publicación ya está cargada.");
  return repo.insertar("publicaciones", { tipo: "instagram", url, titulo: titulo || null });
}

export const agregarFoto = (url, titulo = "", torneo_id = null, tipo = "foto") =>
  repo.insertar("publicaciones", { tipo, url, titulo: titulo || null, torneo_id: torneo_id || null });

export const borrarPublicacion = (id) => repo.borrar("publicaciones", id);

/** Publicaciones del feed con foto y texto (config.js). */
export const postsConFoto = () => (CLUB.instagramPosts || []).filter((p) => p && p.url && p.imagen);

/** Links cargados desde el panel que no están ya en el feed con foto (se muestran con el reproductor oficial). */
export async function postsInstagram() {
  const fijos = new Set(postsConFoto().map((p) => normalizarLinkInstagram(p.url)));
  const cargados = (await listarPublicaciones().catch(() => [])).filter((p) => p.tipo === "instagram").map((p) => p.url);
  return [...new Set(cargados)].filter((u) => !fijos.has(u));
}

/**
 * Feed automático de behold.so (si está configurado). Acepta el formato nuevo ({ posts: [...] })
 * y el viejo (arreglo). Devuelve [{ url, imagen, texto }].
 */
export async function feedAutomatico() {
  if (!CLUB.instagramFeedUrl) return [];
  const r = await fetch(CLUB.instagramFeedUrl);
  if (!r.ok) throw new Error("No se pudo leer el feed de Instagram.");
  const datos = await r.json();
  const posts = Array.isArray(datos) ? datos : datos.posts || [];
  return posts
    .map((p) => ({
      url: p.permalink,
      imagen: p.sizes?.medium?.mediaUrl || p.thumbnailUrl || p.mediaUrl,
      texto: (p.prunedCaption || p.caption || "").slice(0, 140),
    }))
    .filter((p) => p.url && p.imagen);
}

/**
 * Fotos de torneos: las subidas desde el panel y las de los partidos.
 * Devuelve [{ src, alt, torneo }], las más nuevas primero.
 */
export async function fotosDeTorneos(limite = 12) {
  const [pubs, torneos, partidos] = await Promise.all([
    listarPublicaciones().catch(() => []),
    listarTorneos().catch(() => []),
    repo.listar("partidos").catch(() => []),
  ]);
  const nombre = new Map(torneos.map((t) => [t.id, t.nombre]));
  const slug = new Map(torneos.map((t) => [t.id, t.slug]));
  const subidas = pubs
    .filter((p) => p.tipo === "foto" || p.tipo === "video")
    .map((p) => ({ src: p.url, tipo: p.tipo, alt: p.titulo || nombre.get(p.torneo_id) || "Rincón Pádel", torneo: nombre.get(p.torneo_id) || "", torneo_id: p.torneo_id || null, slug: slug.get(p.torneo_id) || null, fecha: p.creado_en || "" }));
  const dePartidos = partidos
    .filter((p) => (p.fotos || []).length && nombre.has(p.torneo_id))
    .flatMap((p) => p.fotos.map((src) => ({ src, tipo: "foto", alt: `Partido · ${nombre.get(p.torneo_id)}`, torneo: nombre.get(p.torneo_id), torneo_id: p.torneo_id, slug: slug.get(p.torneo_id), fecha: p.inicio || "" })));
  const vistas = new Set();
  return [...subidas, ...dePartidos]
    .sort((a, b) => (a.fecha < b.fecha ? 1 : -1))
    .filter((f) => !vistas.has(f.src) && vistas.add(f.src))
    .slice(0, limite);
}
