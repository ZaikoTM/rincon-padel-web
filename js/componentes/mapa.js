/** Mapa de "Cómo llegar" (Inicio y El club). Google tarda unos segundos: mientras, cae el pin sobre un plano dibujado. */
import { escapar } from "../ui.js";
import { ICONOS } from "./iconos.js";

const PLANO = `<div class="mapa-espera" role="status"><svg viewBox="0 0 400 320" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
  <g class="mapa-espera__calles"><path pathLength="1" d="M-10 70L410 40"/><path pathLength="1" d="M-10 160L410 130"/><path pathLength="1" d="M-10 250L410 220"/><path pathLength="1" d="M70 -10L90 330"/><path pathLength="1" d="M190 -10L210 330"/><path pathLength="1" d="M310 -10L330 330"/></g>
  <g transform="translate(200 145)"><ellipse class="mapa-espera__onda" rx="46" ry="17"/><ellipse class="mapa-espera__onda mapa-espera__onda--2" rx="46" ry="17"/>
  <g class="mapa-espera__pin"><path d="M0 0C-6 -14 -21 -23 -21 -40A21 21 0 1 1 21 -40C21 -23 6 -14 0 0Z"/><circle cy="-40" r="8"/></g></g></svg><p>Cargando mapa…</p></div>`;

export function montarMapa(cont, { lugar, destino }) {
  const cargar = () => {
    cont.innerHTML = `<iframe title="Mapa: ${escapar(lugar)}" src="https://www.google.com/maps?q=${encodeURIComponent(destino)}&z=16&hl=es&output=embed" referrerpolicy="no-referrer-when-downgrade" allowfullscreen></iframe>${PLANO}
      <span class="ubicacion__pin">${ICONOS.ubicacion}Rincón Pádel</span>`;
    cont.querySelector("iframe").addEventListener("load", () => cont.classList.add("mapa--listo"), { once: true });
  };
  if (!("IntersectionObserver" in window)) return cargar();
  const obs = new IntersectionObserver((ents) => { if (ents.some((e) => e.isIntersecting)) { obs.disconnect(); cargar(); } }, { rootMargin: "300px" });
  obs.observe(cont);
}
