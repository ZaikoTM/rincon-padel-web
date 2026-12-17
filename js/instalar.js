/**
 * App instalable: botón "App" en el encabezado y "Instalar app" en el pie, cartel desde la 1ª visita (a los pocos segundos)
 * y guía para iPhone (Safari no tiene botón automático).
 */
import { modal, toast } from "./ui.js";

const CLAVE_VISITAS = "rp-visitas";
const CLAVE_NO = "rp-instalar-no";
let eventoInstalar = null;

const esStandalone = () =>
  matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
const esIOS = () =>
  /iphone|ipad|ipod/i.test(navigator.userAgent) ||
  (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

export function instalarPWA() {
  if (esStandalone()) {
    document.documentElement.classList.add("es-app");
    return;
  }
  const visitas = Number(localStorage.getItem(CLAVE_VISITAS) || 0) + 1;
  localStorage.setItem(CLAVE_VISITAS, String(visitas));

  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    eventoInstalar = e;
    mostrarBotones();
    programarCartel(visitas);
  });
  window.addEventListener("appinstalled", () => {
    eventoInstalar = null;
    ocultarTodo();
    toast("¡Listo! Rincón Pádel quedó instalada en tu celular.");
  });

  if (esIOS()) {
    mostrarBotones();
    programarCartel(visitas);
  }
  document.addEventListener("click", (e) => {
    if (e.target.closest("[data-instalar]")) { e.preventDefault(); instalar(); }
  });
}

/** 1ª visita: a los 12 s (no apenas entra). Después, enseguida. Si dijo "Ahora no", se vuelve a ofrecer en 7 días. */
function programarCartel(visitas) {
  if (rechazadoHace(7) || /admin|login|bienvenida|reserva/.test(location.pathname)) return;
  setTimeout(mostrarCartel, visitas <= 1 ? 12000 : 2500);
}

function rechazadoHace(dias) {
  const t = Number(localStorage.getItem(CLAVE_NO) || 0);
  return Date.now() - t < dias * 864e5;
}

function mostrarBotones() {
  document.querySelectorAll("[data-instalar]").forEach((b) => b.removeAttribute("hidden"));
}

function ocultarTodo() {
  document.querySelectorAll("[data-instalar]").forEach((b) => b.setAttribute("hidden", ""));
  document.querySelector(".cartel-instalar")?.remove();
}

async function instalar() {
  document.querySelector(".cartel-instalar")?.remove();
  if (eventoInstalar) {
    eventoInstalar.prompt();
    const { outcome } = await eventoInstalar.userChoice;
    if (outcome !== "accepted") localStorage.setItem(CLAVE_NO, String(Date.now()));
    eventoInstalar = null;
    return;
  }
  modal({
    titulo: "Instalar en tu iPhone",
    contenido: `
      <ol class="pasos-instalar">
        <li>Abrí esta página en <strong>Safari</strong>.</li>
        <li>Tocá el botón <strong>Compartir</strong> <span aria-hidden="true">(el cuadrado con la flecha ↑)</span>.</li>
        <li>Elegí <strong>Agregar a inicio</strong> y confirmá.</li>
      </ol>
      <p class="texto-suave">Vas a tener el ícono de Rincón Pádel en tu pantalla, como una app.</p>`,
  });
}

function mostrarCartel() {
  if (esStandalone() || document.querySelector(".cartel-instalar") || document.querySelector("dialog[open]")) return;
  if (!eventoInstalar && !esIOS()) return;
  const c = document.createElement("div");
  c.className = "cartel-instalar";
  c.setAttribute("role", "region");
  c.setAttribute("aria-label", "Instalar la app");
  c.innerHTML = `
    <img src="assets/icons/icon-192-any.png" alt="" width="40" height="40">
    <div><strong>Instalá la app de Rincón Pádel</strong><span>Gratis, sin Play Store: reservá en 2 toques y recibí avisos de torneos.</span></div>
    <button class="btn btn--primario btn--chico" type="button" data-instalar>Instalar</button>
    <button class="cartel-instalar__cerrar" type="button" aria-label="Ahora no">✕</button>`;
  c.querySelector(".cartel-instalar__cerrar").onclick = () => {
    localStorage.setItem(CLAVE_NO, String(Date.now()));
    c.classList.add("cartel-instalar--fuera");
    setTimeout(() => c.remove(), 300);
  };
  document.body.appendChild(c);
}
