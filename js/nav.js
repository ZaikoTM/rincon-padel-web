/**
 * RINCÓN PÁDEL — nav.js
 * Header (logo + pestañas + cuenta), footer, aviso de modo demo y botón flotante de WhatsApp.
 * Cada página tiene <div id="header"></div> y <div id="footer"></div> y llama a montarLayout().
 */
import { CLUB } from "./config.js";
import { obtenerPerfil, esDemo, salir } from "./auth.js";
import { confirmar, escapar, toast, htmlAvatar } from "./ui.js";
import { instalarAvisosGlobales } from "./errores.js";
import { instalarAnimaciones } from "./animaciones.js";
import { instalarPWA } from "./instalar.js";
import { necesitaBienvenida } from "./bienvenida-estado.js";

const PESTANAS = [
  { href: "turnos.html", texto: "Turnos" },
  { href: "disponibles.html", texto: "Quiero jugar" },
  { href: "torneos.html", texto: "Torneos", tambien: ["torneo.html", "calendario.html", "galeria.html"] },
  { href: "ranking.html", texto: "Ranking" },
  { href: "clases.html", texto: "Clases" },
  { href: "cantina.html", texto: "Cantina" },
  { href: "club.html", texto: "El club" },
];

const ICONO_WSP =
  '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2.05 22l5.25-1.38a9.9 9.9 0 0 0 4.74 1.21h.01c5.46 0 9.91-4.45 9.91-9.91A9.85 9.85 0 0 0 12.04 2Zm5.8 14.1c-.24.68-1.42 1.3-1.95 1.34-.5.05-.97.23-3.27-.68-2.77-1.09-4.53-3.93-4.67-4.11-.13-.18-1.11-1.48-1.11-2.83 0-1.35.7-2.01.96-2.29.24-.27.53-.34.71-.34h.51c.16 0 .39-.06.6.46.24.55.79 1.9.86 2.04.07.13.11.3.02.48-.09.18-.13.29-.27.45-.13.16-.28.36-.4.48-.13.13-.27.28-.12.55.16.27.7 1.15 1.5 1.86 1.03.92 1.9 1.2 2.17 1.34.27.13.43.11.59-.07.16-.18.68-.79.86-1.06.18-.27.36-.23.6-.14.25.09 1.58.75 1.85.88.27.14.45.2.52.32.07.11.07.66-.17 1.33Z"/></svg>';

import { ICONOS } from "./componentes/iconos.js";
export { ICONOS };

const BARRA = [
  { href: "index.html", texto: "Inicio", icono: "inicio" },
  { href: "turnos.html", texto: "Turnos", icono: "turnos", tambien: ["reserva.html", "disponibles.html"] },
  { href: "torneos.html", texto: "Torneos", icono: "torneos", tambien: ["torneo.html", "calendario.html", "galeria.html"] },
  { href: "clases.html", texto: "Clases", icono: "clases" },
  { href: "ranking.html", texto: "Ranking", icono: "ranking" },
  { href: "club.html", texto: "Club", icono: "club", tambien: ["cantina.html"] },
];

function paginaActual() {
  const p = location.pathname.split("/").pop();
  return p === "" ? "index.html" : p;
}

export async function montarLayout() {
  instalarAvisosGlobales(toast);
  document.querySelectorAll("main > section:not(:first-of-type)").forEach((s) => s.classList.add("revelar"));
  instalarAnimaciones();
  montarBotonAsistente();
  const actual = paginaActual();
  montarVolver(actual);
  const header = document.getElementById("header");
  if (header) {
    header.outerHTML = `
      ${esDemo ? `<div class="banda-demo">Modo demo: los datos se guardan solo en este navegador. <a href="login.html#demo">Probar como admin</a></div>` : ""}
      <header class="header">
        <div class="contenedor header__fila">
          <a class="marca" href="index.html" aria-label="Rincón Pádel - inicio">
            <img src="assets/logo.webp" alt="" width="42" height="42">
            <span class="marca__nombre">RINCÓN <span>PÁDEL</span></span>
          </a>
          <div class="header__derecha">
            <button class="header__instalar" type="button" data-instalar hidden aria-label="Instalar la app"><svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12M7 10l5 5 5-5M5 21h14"/></svg><span>App</span></button>
            <a class="header__ig" href="${CLUB.instagram}" target="_blank" rel="noopener" aria-label="Instagram de Rincón Pádel">${ICONOS.instagram}</a>
            <a class="header__panel oculto" id="btn-panel" href="admin.html">Panel</a>
            <a class="header__cuenta" id="btn-cuenta" href="login.html">Ingresar</a>
          </div>
        </div>
        <nav class="contenedor pestanas" aria-label="Secciones">
          ${PESTANAS.map((t) => {
            const activa = t.href === actual || (t.tambien || []).includes(actual);
            return `<a class="pestana" href="${t.href}" ${activa ? 'aria-current="page"' : ""}>${t.texto}</a>`;
          }).join("")}
        </nav>
      </header>
      <nav class="barra-app" aria-label="Secciones">
        ${BARRA.map((t) => {
          const activa = t.href === actual || (t.tambien || []).includes(actual);
          return `<a href="${t.href}" ${activa ? 'aria-current="page"' : ""}>${ICONOS[t.icono]}<span>${t.texto}</span></a>`;
        }).join("")}
      </nav>`;
  }

  const footer = document.getElementById("footer");
  if (footer) {
    const anio = new Date().getFullYear();
    footer.outerHTML = `
      <footer class="footer">
        <div class="contenedor">
          <div class="footer__marca">
            <img src="assets/logo.webp" alt="" width="46" height="46" loading="lazy">
            <div><strong>RINCÓN PÁDEL</strong><span>${escapar([CLUB.direccion, CLUB.ciudad].filter(Boolean).join(", "))} · Turnos todos los días de 08:00 a 00:30 · © ${anio}</span></div>
          </div>
          <div class="footer__links">
            <a href="turnos.html">${ICONOS.turnos}Reservar</a>
            <a href="cantina.html">${ICONOS.club}Cantina y precios</a>
            <a href="${CLUB.instagram}" target="_blank" rel="noopener">${ICONOS.instagram}@rinconpadel.vg</a>
            <a href="#" data-instalar hidden><svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12M7 10l5 5 5-5M5 21h14"/></svg>Instalar app</a>
          </div>
          <nav class="pie-legal" aria-label="Información legal"><a href="terminos.html">Términos y condiciones</a><a href="privacidad.html">Privacidad</a></nav>
        </div>
      </footer>
      ${CLUB.whatsapp ? `<a class="wsp-flotante" href="https://wa.me/${CLUB.whatsapp}" target="_blank" rel="noopener" aria-label="Escribinos por WhatsApp">${ICONO_WSP}</a>` : ""}`;
  }

  try {
    const perfil = await obtenerPerfil();
    // Cuenta recién creada (Google o email) o sin celular: primero armar el perfil de jugador.
    if (perfil && !/^(bienvenida|login|terminos|privacidad|404|offline)\.html$/.test(actual) && necesitaBienvenida(perfil)) {
      location.replace(`bienvenida.html?volver=${encodeURIComponent(actual + location.search + location.hash)}`);
      return;
    }
    const btn = document.getElementById("btn-cuenta");
    if (perfil && btn) {
      btn.href = "mi-cuenta.html";
      btn.innerHTML = `${htmlAvatar(perfil)}<span class="header__nombre">${escapar(perfil.apodo || perfil.nombre || "Mi cuenta")}</span><span class="header__flecha" aria-hidden="true">▾</span>`;
      montarMenuUsuario(btn, perfil);
      if (perfil.rol === "admin") {
        const panel = document.getElementById("btn-panel");
        panel?.classList.remove("oculto");
        import("./componentes/campanita.js").then((m) => m.montarCampanita(panel)).catch((e) => console.warn("[RinconPadel] campanita", e));
      }
    }
  } catch (e) {
    console.warn("[RinconPadel] No se pudo leer el perfil", e);
  }

  registrarServiceWorker();
  instalarPWA();
  const nov = document.querySelectorAll("[data-novedades]");
  if (nov.length) import("./componentes/avisoNovedades.js").then((m) => nov.forEach((n) => m.montarNovedades(n))).catch(() => {});
}

/** Menú del usuario (arriba a la derecha): perfil, reservas, panel y cerrar sesión. */
function montarMenuUsuario(btn, perfil) {
  const ico = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
  const nombre = `${perfil.nombre || ""} ${perfil.apellido || ""}`.trim() || perfil.apodo || "Mi cuenta";
  const envoltura = document.createElement("div");
  envoltura.className = "menu-usuario";
  btn.replaceWith(envoltura);
  envoltura.appendChild(btn);
  btn.setAttribute("role", "button");
  btn.setAttribute("aria-haspopup", "menu");
  btn.setAttribute("aria-expanded", "false");
  const menu = document.createElement("div");
  menu.className = "menu-usuario__caja";
  menu.setAttribute("role", "menu");
  menu.hidden = true;
  menu.innerHTML = `
    <div class="menu-usuario__quien">${htmlAvatar(perfil)}<span><b>${escapar(nombre)}</b><small>${escapar(perfil.email || (perfil.rol === "admin" ? "Administrador" : "Jugador"))}</small></span></div>
    <a role="menuitem" href="mi-cuenta.html">${ico('<circle cx="12" cy="8" r="4"/><path d="M4 21c1-4.5 4.2-6.5 8-6.5s7 2 8 6.5"/>')}Mi perfil</a>
    <a role="menuitem" href="mi-cuenta.html#mis-reservas">${ico('<rect x="3.5" y="5" width="17" height="15" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/>')}Mis reservas</a>
    <a role="menuitem" href="ranking.html?vista=jugadores">${ico('<path d="M4 20h16"/><rect x="5" y="12" width="3.5" height="8" rx="1"/><rect x="10.25" y="6" width="3.5" height="14" rx="1"/><rect x="15.5" y="9.5" width="3.5" height="10.5" rx="1"/>')}Ranking y jugadores</a>
    ${perfil.rol === "admin" ? `<a role="menuitem" href="admin.html">${ico('<rect x="4" y="4" width="6.5" height="6.5" rx="1.6"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.6"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.6"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.6"/>')}Panel del club</a>` : ""}
    <button type="button" role="menuitem" class="menu-usuario__salir">${ico('<path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3"/><path d="M10 17l-5-5 5-5M5 12h11"/>')}Cerrar sesión</button>`;
  envoltura.appendChild(menu);
  const abrir = (si) => {
    menu.hidden = !si;
    btn.setAttribute("aria-expanded", String(si));
    envoltura.classList.toggle("menu-usuario--abierto", si);
  };
  btn.addEventListener("click", (e) => { e.preventDefault(); abrir(menu.hidden); });
  document.addEventListener("click", (e) => { if (!envoltura.contains(e.target)) abrir(false); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !menu.hidden) { abrir(false); btn.focus(); } });
  menu.querySelector(".menu-usuario__salir").addEventListener("click", async (e) => {
    const b = e.currentTarget;
    if (perfil.rol === "admin" && !(await puedeSalir())) return;
    b.disabled = true;
    b.lastChild.textContent = "Cerrando…";
    await cerrarSesion();
    location.href = "index.html";
  });
}

/** Si hay cambios del panel sin subir, avisa antes de cerrar sesión. */
export async function puedeSalir() {
  const n = await import("./offline/sinc.js").then((m) => m.contarPendientes()).catch(() => 0);
  return !n || confirmar(`Hay ${n === 1 ? "1 cambio" : `${n} cambios`} del panel sin subir. ${n === 1 ? "Queda guardado" : "Quedan guardados"} en este dispositivo y se ${n === 1 ? "sube" : "suben"} cuando vuelvas a ingresar. ¿Cerrar sesión igual?`, { si: "Cerrar sesión" });
}

/** Cierra la sesión aunque falle la red: borra también la sesión guardada en el navegador. */
export async function cerrarSesion() {
  try { await Promise.race([salir(), new Promise((r) => setTimeout(r, 4000))]); } catch (e) { console.warn("[RinconPadel] salir", e); }
  try {
    for (const k of Object.keys(localStorage)) if (/^sb-.*-auth-token/.test(k)) localStorage.removeItem(k);
    window.google?.accounts?.id?.disableAutoSelect?.();
  } catch {}
}

function registrarServiceWorker() {
  const local = ["localhost", "127.0.0.1"].includes(location.hostname);
  if ("serviceWorker" in navigator && location.protocol === "https:" && !local) {
    navigator.serviceWorker.register("/sw.js").catch((e) => console.warn("[RinconPadel] SW", e));
  }
}

/** Botón flotante del asistente (el código del chat se descarga recién al tocarlo). */
function montarBotonAsistente() {
  const pagina = paginaActual();
  if (/^(admin|admin-torneos|compartir)\.html$/.test(pagina) || document.querySelector(".asistente-boton")) return;
  const b = document.createElement("button");
  b.type = "button";
  b.className = "asistente-boton";
  b.setAttribute("aria-label", "Abrir asistente de preguntas");
  b.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M21 12a8.5 8.5 0 0 1-12.6 7.4L3 21l1.6-5.2A8.5 8.5 0 1 1 21 12Z"/><path d="M8.5 11h.01M12 11h.01M15.5 11h.01"/></svg><span>¿Dudas?</span>`;
  document.body.appendChild(b);
  const abrir = async () => {
    const { abrirAsistente } = await import("./asistente.js");
    abrirAsistente();
  };
  b.onclick = abrir;
  document.addEventListener("click", (e) => { if (e.target.closest("[data-abrir-asistente]")) abrir(); });
}

/** Botón "Volver" en las páginas internas (vuelve a donde estabas; si entraste directo, a la sección madre). */
function montarVolver(actual) {
  const q = new URLSearchParams(location.search);
  const MADRE = {
    "torneo.html": "torneos.html",
    "compartir.html": q.get("t") ? `torneo.html?t=${encodeURIComponent(q.get("t"))}` : "torneos.html",
    "galeria.html": "torneos.html",
    "calendario.html": "torneos.html",
    "cantina.html": "club.html",
    "reserva.html": "turnos.html",
    "mi-cuenta.html": "index.html",
    "terminos.html": "index.html",
    "privacidad.html": "index.html",
    "admin-torneos.html": "admin.html",
    "login.html": "index.html",
  };
  const destino = MADRE[actual];
  const main = document.querySelector("main");
  if (!destino || !main || main.querySelector(".volver")) return;
  const a = document.createElement("a");
  a.className = "volver";
  a.href = destino;
  a.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 18l-6-6 6-6"/></svg><span>Volver</span>`;
  a.addEventListener("click", (e) => {
    let mismoSitio = false;
    try { mismoSitio = document.referrer && new URL(document.referrer).origin === location.origin && !/login\.html|bienvenida\.html/.test(document.referrer); } catch {}
    if (mismoSitio && history.length > 1) { e.preventDefault(); history.back(); }
  });
  main.prepend(a);
}
