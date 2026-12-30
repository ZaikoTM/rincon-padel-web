/** Peloteo animado: mientras se espera (horarios, pago) y fijo en Inicio. Dibujado con CSS: css/marca.css, "Peloteo". */
import { escapar } from "../ui.js";

const paleta = (lado) => `<g class="pl-paleta pl-paleta--${lado}"><ellipse cx="0" cy="-20" rx="13" ry="17"/><path d="M0 -3V14"/><path class="pl-agujeros" d="M-5 -25h.1M0 -25h.1M5 -25h.1M-5 -18h.1M0 -18h.1M5 -18h.1M0 -11h.1"/></g>`;
const bola = (i) => `<g class="pl-x" style="--i:${i}"><g class="pl-y"><circle class="pl-estela" r="${(10 - i).toFixed(1)}" opacity="${(0.46 - i * 0.055).toFixed(2)}"/></g></g>`;

const chispa = (lado, x) => `<g transform="translate(${x} 92)"><path class="pl-chispa pl-chispa--${lado}" d="M0 -17V-26M12 -12L18 -18M17 0H26M12 12L18 18M0 17V26M-12 12L-18 18M-17 0H-26M-12 -12L-18 -18"/></g>`;

let n = 0; // cada dibujo con sus propios degradados
export const htmlPeloteo = (texto, { espera = true, fijo = false } = {}) => { n++; return `<div class="peloteo${fijo ? " peloteo--fijo" : ""}"${espera ? ' role="status" aria-live="polite"' : " aria-hidden=\"true\""}>
  <svg viewBox="0 0 400 190" aria-hidden="true">
    <defs><linearGradient id="pl-piso${n}" gradientUnits="userSpaceOnUse" x1="10" x2="390"><stop offset="0" stop-color="#5be33a" stop-opacity="0"/><stop offset=".5" stop-color="#5be33a"/><stop offset="1" stop-color="#5be33a" stop-opacity="0"/></linearGradient>
    <radialGradient id="pl-luz${n}" cx=".36" cy=".3"><stop offset="0" stop-color="#e9ffdf"/><stop offset=".45" stop-color="#8dff6c"/><stop offset="1" stop-color="#3fb823"/></radialGradient></defs>
    <g fill="none" stroke="url(#pl-piso${n})" stroke-width="2"><path d="M4 187L62 156H338L396 187Z"/><path d="M118 156L86 187M282 156L314 187" opacity=".55"/></g>
    <g class="pl-red"><path class="pl-malla" d="M190 146L210 119M190 155L210 128M190 164L210 137M190 173L210 146M195 142V181M200 135V174M205 129V168"/><path d="M190 187V138L210 111V160"/></g>
    <ellipse class="pl-pique pl-pique--der" cx="273" cy="170" rx="30" ry="6"/><ellipse class="pl-pique pl-pique--izq" cx="127" cy="170" rx="30" ry="6"/>
    <g class="pl-x" style="--i:0"><ellipse class="pl-sombra" cy="170" rx="13" ry="3"/></g>
    <g transform="translate(46 112)">${paleta("izq")}</g><g transform="translate(354 112)">${paleta("der")}</g>
    ${chispa("izq", 62)}${chispa("der", 338)}
    ${[7, 6, 5, 4, 3, 2, 1].map(bola).join("")}
    <g class="pl-x" style="--i:0"><g class="pl-y"><g class="pl-golpe"><circle r="12" fill="url(#pl-luz${n})"/><path d="M-8.5 -8Q-2.5 0 -8.5 8M8.5 -8Q2.5 0 8.5 8" fill="none" stroke="#fff" stroke-width="1.6" stroke-linecap="round"/></g></g></g>
  </svg>
  ${texto ? `<p>${escapar(texto)}</p>` : ""}</div>`; };

const VUELO = 430; // milisegundos entre pique y pique
/**
 * La pelota pica de horario en horario y cada uno se enciende. No demora nada: los horarios ya se pueden tocar.
 * Se repite cada tanto mientras se ven y se corta apenas la persona toca algo.
 */
export function picarEnHorarios(cont) {
  if (!cont || !cont.animate || !("IntersectionObserver" in window) || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  cont._pelota?.();
  let reloj = 0, bola = null, aVista = false;
  const encendidos = [];
  const quitar = () => { bola?.remove(); bola = null; encendidos.splice(0).forEach((a) => a.cancel()); };
  const pasada = () => {
    clearTimeout(reloj);
    quitar();
    if (!aVista) return;
    reloj = setTimeout(pasada, 9000);
    if (document.hidden || document.querySelector("dialog[open]")) return;
    const base = cont.getBoundingClientRect();
    const puntos = [...cont.querySelectorAll(".horario--libre")].map((el) => ({ el, r: el.getBoundingClientRect() }))
      .filter(({ r }) => r.width && r.top > 60 && r.bottom < innerHeight && r.left >= base.left - 1 && r.right <= base.right + 1).slice(0, 6)
      .map(({ el, r }) => ({ el, x: r.left - base.left + r.width / 2, y: r.top - base.top }));
    if (!puntos.length) return;
    const total = (puntos.length + 1) * VUELO;
    bola = document.createElement("i");
    bola.className = "pelota-suelta";
    bola.setAttribute("aria-hidden", "true");
    bola.innerHTML = "<i></i>";
    cont.append(bola);
    const paso = (k) => k / (puntos.length + 1);
    const equis = [{ offset: 0, transform: `translateX(${puntos[0].x - 34}px)` }];
    const ye = [{ offset: 0, opacity: 0, transform: `translateY(${puntos[0].y - 70}px)`, easing: "cubic-bezier(.55,0,.9,.5)" }];
    puntos.forEach((p, k) => {
      const sig = puntos[k + 1];
      equis.push({ offset: paso(k + 1), transform: `translateX(${p.x}px)` });
      ye.push({ offset: paso(k + 1), opacity: 1, transform: `translateY(${p.y}px) scale(1.25,.75)`, easing: "cubic-bezier(.15,.6,.5,1)" },
        { offset: paso(k + 1.5), opacity: sig ? 1 : .8, transform: `translateY(${Math.min(p.y, sig ? sig.y : p.y) - 34}px)`, easing: "cubic-bezier(.55,0,.9,.5)" });
      encendidos.push(p.el.animate([{ boxShadow: "0 0 0 2px #5be33a, 0 0 22px rgba(91,227,58,.75)", transform: "translateY(3px)" }, { boxShadow: "0 0 0 0 rgba(91,227,58,0), 0 0 0 rgba(91,227,58,0)", transform: "none" }], { duration: 520, delay: (k + 1) * VUELO, easing: "ease-out" }));
    });
    const fin = puntos.at(-1);
    equis.push({ offset: 1, transform: `translateX(${fin.x + 40}px)` });
    ye.push({ offset: 1, opacity: 0, transform: `translateY(${fin.y - 20}px)` });
    bola.animate(equis, { duration: total, fill: "both" });
    bola.firstChild.animate(ye, { duration: total, fill: "both" }).onfinish = quitar;
  };
  const io = new IntersectionObserver(([e]) => {
    aVista = e.isIntersecting;
    clearTimeout(reloj);
    if (aVista) reloj = setTimeout(pasada, 450); else quitar();
  }, { rootMargin: "-60px 0px -15% 0px" });
  const parar = () => { io.disconnect(); clearTimeout(reloj); aVista = false; quitar(); cont.removeEventListener("pointerdown", parar); cont._pelota = null; };
  cont._pelota = parar;
  cont.addEventListener("pointerdown", parar, { passive: true });
  io.observe(cont);
}
