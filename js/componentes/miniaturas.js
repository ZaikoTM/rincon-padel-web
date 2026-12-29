/** Grilla de miniaturas de fotos y videos (galería y álbum de cada torneo). */
import { escapar } from "../ui.js";

const esVideo = (f) => f.tipo === "video" || /\.(mp4|webm|mov)(\?|$)/i.test(f.src || "");

/** desde: posición de la primera foto dentro de la lista completa, para abrir la correcta en el visor. */
export function htmlMiniaturas(lista, desde = 0) {
  const fichas = lista.some((f) => f.titulo);
  return `<div class="galeria-grid${fichas ? " galeria-grid--fichas" : ""}">${lista.map((f, i) => `
    <button class="galeria-grid__item" data-i="${desde + i}" aria-label="${esVideo(f) ? "Ver video" : "Ver foto"}${f.alt ? ": " + escapar(f.alt) : ""}" style="animation-delay:${Math.min(i, 12) * 30}ms">
      ${esVideo(f)
        ? `<video src="${escapar(f.src)}#t=0.5" muted playsinline preload="metadata"></video><span class="galeria-grid__play"><span>▶</span></span>`
        : `<img src="${escapar(f.chica || f.src)}" alt="${escapar(f.alt || "")}" loading="lazy" decoding="async">`}
      ${f.titulo
        ? `<span class="galeria-grid__ficha"><strong>${escapar(f.titulo)}</strong><small>${escapar(f.bajada || "")}</small></span>`
        : f.partido || f.torneo ? `<span class="galeria-grid__pie">${escapar(f.partido || f.torneo)}</span>` : ""}
    </button>`).join("")}</div>`;
}
