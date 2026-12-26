/**
 * RINCÓN PÁDEL — padel/flyerFotos.js
 * Qué dice el flyer que invita a ver las fotos de un torneo. Funciones puras: el dibujo está en componentes/flyerGaleria.js.
 */
import { fechaLarga } from "./flyerTurnos.js";

/** Link corto al álbum (vercel.json lo lleva a la galería). Sin dominio propio ese atajo no existe. */
export function linkAlbum(slug, sitio, origen = "") {
  const album = slug && slug !== "todo" ? encodeURIComponent(slug) : "";
  if (sitio) return `${sitio}/fotos${album && `/${album}`}`;
  return `${origen}/galeria.html${album && `?album=${album}`}`;
}

/** "Torneo Principiantes Libres - Diciembre" → "Principiantes Libres · Diciembre": el título ya dice "torneo". */
export const nombreCorto = (nombre) => String(nombre || "").trim().replace(/^torneo\s+(?=\S)/i, "").replace(/\s+-\s+/g, " · ").replace(/^./, (l) => l.toUpperCase());

/** Un día: "Domingo 20 de diciembre". Varios: "Del 19 al 20 de diciembre" o "Del 30 de enero al 1 de febrero". */
export function fechasTorneo({ fecha_inicio: a, fecha_fin: b } = {}) {
  if (!a) return "";
  if (!b || b === a) return fechaLarga(a);
  const sinDia = (f) => fechaLarga(f).replace(/^\S+ /, "");
  return `Del ${a.slice(0, 7) === b.slice(0, 7) ? Number(a.slice(8, 10)) : sinDia(a)} al ${sinDia(b)}`;
}

/**
 * @param {{slug?:string, nombre?:string, fechas?:object}} album  sin torneo ("todo" o "club") = las fotos del club
 * @returns {{titulo:string[], fecha:string, bajada:string, cierre:string}}  misma forma que textosFlyer()
 */
export function textosFlyerFotos({ slug, nombre, fechas }) {
  if (!slug || slug === "todo" || slug === "club") return { titulo: ["MIRÁ", "LAS FOTOS", "DEL CLUB"], fecha: "", bajada: "Torneos, partidos y amigos", cierre: "¡Buscate y compartí la tuya!" };
  return { titulo: ["YA ESTÁN", "LAS FOTOS", "DEL TORNEO"], fecha: nombreCorto(nombre), bajada: fechasTorneo(fechas || {}), cierre: "¡Buscate y compartí la tuya!" };
}

/** Lo mismo pero escrito, para WhatsApp. */
export function textoWhatsAppFotos(album, { link, frase = "" }) {
  const t = textosFlyerFotos(album);
  const titulo = t.titulo.join(" ").toLowerCase().replace(/^./, (l) => l.toUpperCase());
  return [[`📷 *${titulo}*`, t.fecha, t.bajada].filter(Boolean).join("\n"), frase.trim() || t.cierre, `Miralas acá: ${link}`].join("\n\n");
}
