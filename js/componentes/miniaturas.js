/** Grilla de miniaturas de fotos y videos (galería y álbum de cada torneo). */
import { escapar } from "../ui.js";

const esVideo = (f) => f.tipo === "video" || /\.(mp4|webm|mov)(\?|$)/i.test(f.src || "");

export function htmlMiniaturas(lista) {
  return `<div class="galeria-grid">${lista.map((f, i) => `
    <button class="galeria-grid__item" data-i="${i}" aria-label="${esVideo(f) ? "Ver video" : "Ver foto"}${f.alt ? ": " + escapar(f.alt) : ""}" style="animation-delay:${Math.min(i, 12) * 30}ms">
      ${esVideo(f)
        ? `<video src="${escapar(f.src)}#t=0.5" muted playsinline preload="metadata"></video><span class="galeria-grid__play"><span>▶</span></span>`
        : `<img src="${escapar(f.chica || f.src)}" alt="" loading="lazy" decoding="async">`}
      ${f.partido || f.torneo ? `<span class="galeria-grid__pie">${escapar(f.partido || f.torneo)}</span>` : ""}
    </button>`).join("")}</div>`;
}
