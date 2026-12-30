/**
 * RINCÓN PÁDEL — cabecera.js
 * Dibuja el encabezado y el menú lateral del celular apenas se abre la página, antes de que baje el resto del código:
 * así no desaparecen ni saltan al pasar de una sección a otra. Después nav.js les suma la cuenta y el panel.
 * Es un script común (no módulo) y va pegado a <div id="header"></div>. Los íconos son los de componentes/iconos.js
 * (tests/cabecera.test.js avisa si quedan distintos).
 */
(function () {
  const lugar = document.getElementById("header");
  if (!lugar) return;

  // Animación de entrada: al abrir la app instalada y después de iniciar sesión. Una sola vez por apertura: al cambiar de sección no vuelve.
  // Va acá para que tape la página desde el primer instante. La web abierta en el navegador no la muestra, así nadie espera para reservar.
  (function entrada() {
    let mostrar = false;
    try {
      const enApp = matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
      mostrar = sessionStorage.getItem("rp-entrada") === "ingreso" || (enApp && !sessionStorage.getItem("rp-entrada"));
      if (/login\.html$/.test(location.pathname) && sessionStorage.getItem("rp-entrada")) mostrar = false;
      if (mostrar) sessionStorage.setItem("rp-entrada", "vista");
    } catch { return; }
    if (!mostrar) return;
    const paleta = (l) => `<g class="en-paleta en-paleta--${l}"><ellipse cy="-26" rx="21" ry="27"/><path d="M0 1V26"/><path class="en-agujeros" d="M-8 -36h.1M0 -36h.1M8 -36h.1M-8 -26h.1M0 -26h.1M8 -26h.1M-8 -16h.1M0 -16h.1M8 -16h.1"/></g>`;
    const bola = (i) => `<g class="en-x" style="--i:${i}"><g class="en-y"><circle r="${11 - i * 1.2}" opacity="${i ? .4 - i * .055 : 1}"/></g></g>`;
    const e = document.createElement("div");
    e.className = "entrada";
    e.setAttribute("aria-hidden", "true");
    e.innerHTML = `<svg viewBox="-200 -200 400 400"><g class="en-cancha"><path pathLength="1" d="M-190 128L-112 66H112L190 128Z"/><path pathLength="1" d="M-150 97H150M0 66V128"/><path pathLength="1" d="M0 128V88M0 66V26M0 88V26"/></g>
      <ellipse class="en-pique en-pique--a" cx="78" cy="100" rx="24" ry="6"/><ellipse class="en-pique en-pique--b" cx="-78" cy="100" rx="24" ry="6"/>
      <g class="en-juego"><g transform="translate(-160 34)">${paleta("izq")}</g><g transform="translate(160 34)">${paleta("der")}</g></g>${[5, 4, 3, 2, 1, 0].map(bola).join("")}
      <circle class="en-onda" r="60"/><circle class="en-onda en-onda--b" r="60"/>
      <path class="en-rayos" d="M0 -112V-150M79 -79L106 -106M112 0H150M79 79L106 106M0 112V150M-79 79L-106 106M-112 0H-150M-79 -79L-106 -106"/></svg>
      <div class="en-logo"><img src="/assets/logo.webp" alt="" width="512" height="512" decoding="sync"><i></i></div><p>Villaguay, Entre Ríos</p>`;
    document.body.prepend(e);
    const salir = () => { if (e.classList.contains("entrada--sale")) return; e.classList.add("entrada--sale"); setTimeout(() => e.remove(), 460); };
    const cargo = new Promise((ok) => (document.readyState === "complete" ? ok() : addEventListener("load", ok, { once: true })));
    setTimeout(() => { cargo.then(salir); }, 2250);
    setTimeout(salir, 3200); // con mala señal no se espera más que esto
    e.addEventListener("click", salir); // un toque la saltea
  })();

  const icono = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true" >${d}</svg>`;
  const I = {
    inicio: icono('<path d="M3 11.5 12 4l9 7.5"/><path d="M5.5 10v10h13V10"/><path d="M10 20v-5h4v5"/>'),
    turnos: icono('<rect x="3.5" y="5" width="17" height="15" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/><path d="m9 15 2 2 4-4"/>'),
    torneos: icono('<path d="M8 4h8v5a4 4 0 0 1-8 0V4Z"/><path d="M8 6H5v1.5A3.5 3.5 0 0 0 8.5 11M16 6h3v1.5A3.5 3.5 0 0 1 15.5 11"/><path d="M12 13v4M8.5 20h7M10 17h4v3h-4z"/>'),
    ranking: icono('<path d="M4 20h16"/><rect x="5" y="12" width="3.5" height="8" rx="1"/><rect x="10.25" y="6" width="3.5" height="14" rx="1"/><rect x="15.5" y="9.5" width="3.5" height="10.5" rx="1"/>'),
    clases: icono('<circle cx="9.5" cy="9" r="5"/><path d="m13 12.5 6.5 6.5"/><path d="m18 17.5 2-2"/><circle cx="18" cy="5" r="1.6"/>'),
    instagram: icono('<rect x="3.5" y="3.5" width="17" height="17" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.2" cy="6.8" r=".6"/>'),
    club: icono('<path d="M3 21h18"/><path d="M5 21V10l7-5 7 5v11"/><path d="M10 21v-6h4v6"/><path d="M12 5V2.5l3 1.2-3 1.3"/>'),
    foto: icono('<rect x="3" y="6" width="18" height="14" rx="2.5"/><path d="M8.5 6 10 4h4l1.5 2"/><circle cx="12" cy="13" r="3.5"/>'),
    instalar: icono('<path d="M12 3v12M7 10l5 5 5-5M5 21h14"/>'),
    menu: icono('<path d="M4 7h16M4 12h16M4 17h16"/>'),
    jugar: icono('<circle cx="9.5" cy="8" r="4"/><path d="M2.5 20.5c.8-4 3.4-6 7-6s6.2 2 7 6"/><path d="M19 7v6M16 10h6"/>'),
    calendario: icono('<rect x="3.5" y="5" width="17" height="15" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/><path d="M8 14h.01M12 14h.01M16 14h.01"/>'),
    cuenta: icono('<circle cx="12" cy="8" r="4"/><path d="M4 21c1-4.5 4.2-6.5 8-6.5s7 2 8 6.5"/>'),
    cantina: icono('<path d="M5 8h11v10.5A2.5 2.5 0 0 1 13.5 21h-6A2.5 2.5 0 0 1 5 18.5V8Z"/><path d="M16 11h1.5a2.5 2.5 0 0 1 2.5 2.5v1a2.5 2.5 0 0 1-2.5 2.5H16"/><path d="M9 12v5M12 12v5"/><path d="M5 8a2.5 2.5 0 0 1 2.6-3 3.2 3.2 0 0 1 5.8 0A2.5 2.5 0 0 1 16 8"/>'),
  };
  const PESTANAS = [
    { href: "index.html", texto: "Inicio" },
    { href: "turnos.html", texto: "Turnos", tambien: ["reserva.html", "alquiler-cancha-padel-villaguay.html"] },
    { href: "disponibles.html", texto: "Quiero jugar" },
    { href: "torneos.html", texto: "Torneos", tambien: ["torneo.html", "calendario.html"] },
    { href: "ranking.html", texto: "Ranking" },
    { href: "clases.html", texto: "Clases" },
    { href: "cantina.html", texto: "Cantina" },
    { href: "club.html", texto: "El club" },
    { href: "galeria.html", texto: "Galería" },
  ];
  // Menú lateral del celular: todas las secciones. Se abre con el botón de las tres rayas, arriba a la izquierda.
  const CAJON = [
    { href: "index.html", texto: "Inicio", icono: "inicio" },
    { href: "turnos.html", texto: "Turnos", icono: "turnos", tambien: ["reserva.html", "alquiler-cancha-padel-villaguay.html"] },
    { href: "disponibles.html", texto: "Quiero jugar", icono: "jugar" },
    { href: "torneos.html", texto: "Torneos", icono: "torneos", tambien: ["torneo.html"] },
    { href: "calendario.html", texto: "Calendario", icono: "calendario" },
    { href: "ranking.html", texto: "Ranking", icono: "ranking" },
    { href: "clases.html", texto: "Clases", icono: "clases" },
    { href: "cantina.html", texto: "Cantina", icono: "cantina" },
    { href: "club.html", texto: "El club", icono: "club" },
    { href: "galeria.html", texto: "Galería", icono: "foto" },
  ];
  const actual = location.pathname.split("/").pop() || "index.html";
  const marca = (t) => (t.href === actual || (t.tambien || []).includes(actual) ? 'aria-current="page"' : "");

  // Si hay una sesión guardada se deja el lugar del avatar, para no mostrar "Ingresar" un instante a quien ya entró.
  let conSesion = false, conPanel = false;
  try {
    conSesion = Object.keys(localStorage).some((k) => /^sb-.*-auth-token$/.test(k) || k === "rp-demo-sesion");
    conPanel = conSesion && localStorage.getItem("rp-con-panel") === "1";
  } catch {}

  lugar.outerHTML = `
    <header class="header">
      <div class="contenedor header__fila">
        <button class="header__menu" type="button" aria-haspopup="dialog" aria-label="Abrir el menú">${I.menu}</button>
        <a class="marca" href="index.html" aria-label="Rincón Pádel - inicio">
          <img src="assets/logo-chico.webp" alt="" width="44" height="44">
          <span class="marca__nombre">RINCÓN <span>PÁDEL</span></span>
        </a>
        <div class="header__derecha">
          <button class="header__instalar" type="button" data-instalar hidden aria-label="Instalar la app"><svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12M7 10l5 5 5-5M5 21h14"/></svg><span>App</span></button>
          <a class="header__ig" href="https://www.instagram.com/rinconpadel.vg/" target="_blank" rel="noopener" aria-label="Instagram de Rincón Pádel">${I.instagram}</a>
          <a class="header__panel ${conPanel ? "" : "oculto"}" id="btn-panel" href="admin.html">Panel</a>
          <a class="header__reservar" href="turnos.html" ${marca(PESTANAS.find((t) => t.href === "turnos.html"))}>Reservar</a>
          ${conSesion
            ? '<a class="header__cuenta" id="btn-cuenta" href="mi-cuenta.html" aria-label="Mi cuenta"><span class="avatar avatar--espera" aria-hidden="true"></span></a>'
            : '<a class="header__cuenta" id="btn-cuenta" href="login.html">Ingresar</a>'}
        </div>
      </div>
      <nav class="contenedor pestanas" aria-label="Secciones">
        ${PESTANAS.map((t) => `<a class="pestana" href="${t.href}" ${marca(t)}>${t.texto}</a>`).join("")}
      </nav>
    </header>
    <dialog class="cajon" aria-label="Menú">
      <div class="cajon__arriba"><strong>Menú</strong><button type="button" class="cajon__cerrar" aria-label="Cerrar el menú">✕</button></div>
      <nav aria-label="Todas las secciones">
        ${CAJON.map((t) => `<a href="${t.href}" ${marca(t)}>${I[t.icono]}<span>${t.texto}</span></a>`).join("")}
      </nav>
      <div class="cajon__abajo">
        <a data-cuenta href="${conSesion ? "mi-cuenta.html" : "login.html"}">${I.cuenta}<span>${conSesion ? "Mi cuenta" : "Ingresar"}</span></a>
        <a href="https://www.instagram.com/rinconpadel.vg/" target="_blank" rel="noopener">${I.instagram}<span>Instagram</span></a>
        <a href="#" data-instalar hidden>${I.instalar}<span>Instalar la app</span></a>
      </div>
    </dialog>`;

  // Se cierra con la ✕, tocando afuera, deslizando hacia la izquierda, con "Atrás" o al elegir una sección.
  const cajon = document.querySelector(".cajon");
  let olvidar = null;
  const quieto = matchMedia("(prefers-reduced-motion: reduce)");
  const terminar = () => {
    cajon.classList.remove("cajon--sale");
    cajon.style.transform = "";
    if (cajon.open) cajon.close();
  };
  /** Sale deslizándose desde donde esté (también si lo venían arrastrando). alInstante: al ir a otra sección. */
  const cerrarCajon = (alInstante) => {
    if (!cajon.open || cajon.classList.contains("cajon--sale")) return;
    olvidar?.();
    olvidar = null;
    if (alInstante === true || quieto.matches || !cajon.animate) return terminar();
    cajon.classList.add("cajon--sale");
    const desde = cajon.style.transform || "translateX(0)";
    cajon.animate([{ transform: desde }, { transform: "translateX(-100%)" }], { duration: 180, easing: "ease-in", fill: "forwards" })
      .finished.catch(() => {}).then(() => { terminar(); cajon.getAnimations().forEach((a) => a.cancel()); });
  };
  document.querySelector(".header__menu").addEventListener("click", () => {
    if (cajon.open) return;
    cajon.showModal();
    import("./atras.js").then((m) => { if (cajon.open && !olvidar) olvidar = m.alAbrirVentana(() => cerrarCajon()); }).catch(() => {});
  });
  cajon.addEventListener("cancel", (e) => { e.preventDefault(); cerrarCajon(); });
  cajon.addEventListener("click", (e) => { if (e.target === cajon && e.clientX < cajon.getBoundingClientRect().right) return; // el borde del propio menú
    if (e.target.closest("a")) cerrarCajon(true);
    else if (e.target === cajon || e.target.closest(".cajon__cerrar")) cerrarCajon();
  });
  // Si se agranda la pantalla (girar una tablet), el menú de arriba lo reemplaza.
  matchMedia("(min-width: 721px)").addEventListener?.("change", (e) => { if (e.matches) cerrarCajon(true); });
  let x0 = null, y0 = 0, corrido = 0;
  cajon.addEventListener("touchstart", (e) => { x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; corrido = 0; }, { passive: true });
  cajon.addEventListener("touchmove", (e) => {
    if (x0 === null) return;
    const dx = e.touches[0].clientX - x0, dy = Math.abs(e.touches[0].clientY - y0);
    if (!corrido && dy > Math.abs(dx)) { x0 = null; return; } // está bajando por la lista
    corrido = Math.min(0, dx);
    cajon.style.transition = "none"; // pegado al dedo
    cajon.style.transform = corrido ? `translateX(${corrido}px)` : "";
  }, { passive: true });
  const soltar = () => { x0 = null; cajon.style.transition = ""; if (corrido < -60) cerrarCajon(); else cajon.style.transform = ""; corrido = 0; };
  cajon.addEventListener("touchend", soltar);
  cajon.addEventListener("touchcancel", soltar);

  // Tocar la sección en la que ya estás: sube al principio en vez de cargar todo de nuevo.
  document.addEventListener("click", (e) => {
    const a = e.target.closest?.(".pestana, .cajon nav a, .marca");
    if (!a || e.ctrlKey || e.metaKey || e.shiftKey || a.getAttribute("href") !== actual || location.search || scrollY < 40) return;
    e.preventDefault();
    scrollTo({ top: 0, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  });

  // Secciones del menú: el navegador va bajando la página al pasar el mouse (PC) o apenas se apoya el dedo, y abre antes.
  // Donde no existe (iPhone) no hace nada.
  if (HTMLScriptElement.supports?.("speculationrules")) {
    const s = document.createElement("script");
    s.type = "speculationrules";
    s.textContent = JSON.stringify({ prefetch: [{
      where: { selector_matches: '.pestana:not([aria-current]), .cajon nav a:not([aria-current])' },
      eagerness: matchMedia("(hover: hover)").matches ? "moderate" : "conservative",
    }] });
    document.head.append(s);
  }
})();
