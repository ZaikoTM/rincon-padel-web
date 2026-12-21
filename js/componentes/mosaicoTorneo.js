/** Mosaico de un torneo (Inicio): hasta 5 fotos de portada, nombre, fecha y cantidad. Lleva a su álbum. */
import { escapar } from "../ui.js";
import { rangoFechas } from "./tarjetaTorneo.js";

const PORTADAS = 5;

export function mosaicoTorneo(album) {
  const { fotos } = album;
  const portada = fotos.slice(0, PORTADAS);
  const resto = fotos.length - portada.length;
  const videos = fotos.filter((f) => f.tipo === "video").length;
  const cantidad = fotos.length === 1 ? (videos ? "1 video" : "1 foto") : `${fotos.length} ${videos ? "fotos y videos" : "fotos"}`;
  const celdas = portada.map((f, i) => `<span class="mosaico__foto">${f.tipo === "video"
    ? `<video src="${escapar(f.src)}#t=0.5" muted playsinline preload="metadata"></video>`
    : `<img src="${escapar(f.src)}" alt="" loading="lazy" decoding="async">`}${resto && i === portada.length - 1 ? `<span class="mosaico__mas">+${resto}</span>` : ""}</span>`).join("");
  return `<a class="mosaico" href="galeria.html?album=${encodeURIComponent(album.slug)}">
    <span class="mosaico__fotos mosaico__fotos--${portada.length}" aria-hidden="true">${celdas}</span>
    <span class="mosaico__pie"><strong>${escapar(album.nombre)}</strong><small>${album.fechas ? `${rangoFechas(album.fechas)} · ` : ""}${cantidad}</small></span>
  </a>`;
}
