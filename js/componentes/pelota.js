/** Peloteo animado mientras se espera (horarios, confirmación del pago). Dibujado con CSS: css/marca.css, "Peloteo". */
import { escapar } from "../ui.js";

const paleta = (lado) => `<g class="pl-paleta pl-paleta--${lado}"><ellipse cx="0" cy="-20" rx="13" ry="17"/><path d="M0 -3V14"/><path class="pl-agujeros" d="M-5 -25h.1M0 -25h.1M5 -25h.1M-5 -18h.1M0 -18h.1M5 -18h.1M0 -11h.1"/></g>`;
const bola = (i) => `<g class="pl-x" style="--i:${i}"><g class="pl-y"><circle class="pl-estela" r="${(10 - i).toFixed(1)}" opacity="${(0.46 - i * 0.055).toFixed(2)}"/></g></g>`;

const chispa = (lado, x) => `<g transform="translate(${x} 92)"><path class="pl-chispa pl-chispa--${lado}" d="M0 -17V-26M12 -12L18 -18M17 0H26M12 12L18 18M0 17V26M-12 12L-18 18M-17 0H-26M-12 -12L-18 -18"/></g>`;

export const htmlPeloteo = (texto, { espera = true } = {}) => `<div class="peloteo"${espera ? ' role="status" aria-live="polite"' : " aria-hidden=\"true\""}>
  <svg viewBox="0 0 400 190" aria-hidden="true">
    <defs><linearGradient id="pl-piso" gradientUnits="userSpaceOnUse" x1="10" x2="390"><stop offset="0" stop-color="#5be33a" stop-opacity="0"/><stop offset=".5" stop-color="#5be33a"/><stop offset="1" stop-color="#5be33a" stop-opacity="0"/></linearGradient>
    <radialGradient id="pl-luz" cx=".36" cy=".3"><stop offset="0" stop-color="#e9ffdf"/><stop offset=".45" stop-color="#8dff6c"/><stop offset="1" stop-color="#3fb823"/></radialGradient></defs>
    <g fill="none" stroke="url(#pl-piso)" stroke-width="2"><path d="M4 187L62 156H338L396 187Z"/><path d="M118 156L86 187M282 156L314 187" opacity=".55"/></g>
    <g class="pl-red"><path class="pl-malla" d="M190 146L210 119M190 155L210 128M190 164L210 137M190 173L210 146M195 142V181M200 135V174M205 129V168"/><path d="M190 187V138L210 111V160"/></g>
    <ellipse class="pl-pique pl-pique--der" cx="273" cy="170" rx="30" ry="6"/><ellipse class="pl-pique pl-pique--izq" cx="127" cy="170" rx="30" ry="6"/>
    <g class="pl-x" style="--i:0"><ellipse class="pl-sombra" cy="170" rx="13" ry="3"/></g>
    <g transform="translate(46 112)">${paleta("izq")}</g><g transform="translate(354 112)">${paleta("der")}</g>
    ${chispa("izq", 62)}${chispa("der", 338)}
    ${[7, 6, 5, 4, 3, 2, 1].map(bola).join("")}
    <g class="pl-x" style="--i:0"><g class="pl-y"><g class="pl-golpe"><circle r="12" fill="url(#pl-luz)"/><path d="M-8.5 -8Q-2.5 0 -8.5 8M8.5 -8Q2.5 0 8.5 8" fill="none" stroke="#fff" stroke-width="1.6" stroke-linecap="round"/></g></g></g>
  </svg>
  ${texto ? `<p>${escapar(texto)}</p>` : ""}</div>`;
