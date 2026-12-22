/**
 * Contenido del club para el inicio: publicaciones de Instagram, fotos subidas desde el panel
 * y fotos de los partidos de los torneos.
 */
import { repo } from "../datos/index.js";
import { CLUB } from "../config.js";
import { listarTorneos, etapaPartido } from "./torneos.js";
import { esDemo } from "../datos/index.js";
import { resultadoTexto } from "../padel/resultados.js";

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

/* Fotos de la página de inicio que se cambian desde el panel. Se guardan como una foto más, con el
   lugar al principio del título: "[portada] url-de-la-versión-chica". No aparecen en la galería de torneos. */
const LUGAR = /^\[(portada|cancha)\]\s*(\S*)/;
export const lugarDeFoto = (p) => LUGAR.exec(p?.titulo || "")?.[1] || null;
export const MAX_FOTOS_CANCHA = 4;

/** { portada: {id, src, chica} | null, cancha: [{id, src, chica}] } — las más nuevas primero. */
export function fotosDeLaPagina(publicaciones) {
  const de = (lugar) => publicaciones.filter((p) => lugarDeFoto(p) === lugar)
    .map((p) => ({ id: p.id, src: p.url, chica: LUGAR.exec(p.titulo)[2] || p.url }));
  return { portada: de("portada")[0] || null, cancha: de("cancha").slice(0, MAX_FOTOS_CANCHA) };
}

/** Guarda la foto de un lugar. En la portada queda solo la última. */
export async function guardarFotoPagina(lugar, { src, chica }) {
  const anteriores = lugar === "portada" ? (await listarPublicaciones()).filter((p) => lugarDeFoto(p) === "portada") : [];
  await agregarFoto(src, `[${lugar}] ${chica}`);
  for (const p of anteriores) await borrarPublicacion(p.id);
}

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
  // Para decir a qué partido es cada foto: parejas (solo apellidos), etapa y resultado.
  const conFotos = partidos.filter((p) => (p.fotos || []).length);
  const [parejas, zonas] = conFotos.length
    ? await Promise.all([
      repo.listar(esDemo ? "inscripciones" : "inscripciones_publicas").catch(() => []),
      repo.listar("zonas").catch(() => []),
    ])
    : [[], []];
  const apellido = (n) => String(n || "").trim().split(/\s+/)[0] || "";
  const pareja = (id) => { const i = parejas.find((x) => x.id === id); return i ? `${apellido(i.jugador1)}/${apellido(i.jugador2)}` : ""; };
  /** Datos del partido para el visor (título) y para la historia con marco (marcador). */
  const datosPartido = (p) => {
    const etapa = [p.categoria, etapaPartido(p, zonas)].filter(Boolean).join(" · ");
    const quienes = [pareja(p.pareja1), pareja(p.pareja2)].filter(Boolean).join(" vs ");
    const filas = p.pareja1 && p.pareja2
      ? [1, 2].map((k) => ({ nombre: pareja(p["pareja" + k]).replace("/", " – ") || "Pareja", sets: (p.sets || []).map((s) => s[k - 1]), gano: !!p.ganador && p.ganador === p["pareja" + k] }))
      : null;
    return { partido: quienes, detalle: [nombre.get(p.torneo_id), etapa, resultadoTexto(p.sets)].filter(Boolean).join(" · "), resultado: filas ? { etapa, filas } : null };
  };
  const describir = (p) => {
    const quienes = [pareja(p.pareja1), pareja(p.pareja2)].filter(Boolean).join(" vs ");
    const res = resultadoTexto(p.sets);
    return [nombre.get(p.torneo_id), [p.categoria, etapaPartido(p, zonas)].filter(Boolean).join(" "), quienes, res].filter(Boolean).join(" · ");
  };
  const nombre = new Map(torneos.map((t) => [t.id, t.nombre]));
  const slug = new Map(torneos.map((t) => [t.id, t.slug]));
  const fechas = new Map(torneos.map((t) => [t.id, { fecha_inicio: t.fecha_inicio, fecha_fin: t.fecha_fin }]));
  const subidas = pubs
    .filter((p) => (p.tipo === "foto" || p.tipo === "video") && !lugarDeFoto(p))
    .map((p) => ({ src: p.url, tipo: p.tipo, alt: p.titulo || nombre.get(p.torneo_id) || "Rincón Pádel", torneo: nombre.get(p.torneo_id) || "", torneo_id: p.torneo_id || null, slug: slug.get(p.torneo_id) || null, fechas: fechas.get(p.torneo_id) || null, fecha: p.creado_en || "" }));
  const dePartidos = partidos
    .filter((p) => (p.fotos || []).length && nombre.has(p.torneo_id))
    .flatMap((p) => p.fotos.map((src) => ({ src, tipo: "foto", alt: describir(p), ...datosPartido(p), torneo: nombre.get(p.torneo_id), torneo_id: p.torneo_id, slug: slug.get(p.torneo_id), fechas: fechas.get(p.torneo_id), fecha: p.inicio || "" })));
  const vistas = new Set();
  return [...subidas, ...dePartidos]
    .sort((a, b) => (a.fecha < b.fecha ? 1 : -1))
    .filter((f) => !vistas.has(f.src) && vistas.add(f.src))
    .slice(0, limite);
}
