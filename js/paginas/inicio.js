/** Página de inicio: portada del club, libres hoy, el club, galería, precios, torneos, clases e Instagram. */
import { montarLayout } from "../nav.js";
import { CLUB } from "../config.js";
import { obtenerReglas, horariosDelDia, sena } from "../servicios/turnos.js";
import { listarTorneos } from "../servicios/torneos.js";
import { tarjetaTorneo } from "../componentes/tarjetaTorneo.js";
import { ICONOS } from "../componentes/iconos.js";
import { abrirGaleria } from "../componentes/galeria.js";
import { postsInstagram, postsConFoto, feedAutomatico, fotosDeTorneos } from "../servicios/club.js";
import { hoyAR, minutosAHora, formatoPesos, duracionTexto } from "../padel/tiempo.js";
import { $, escapar } from "../ui.js";
import { montarProximosEventos } from "../componentes/proximosEventos.js";
import { cartelError } from "../errores.js";

montarLayout();

function portada() {
  $("#ciudad").textContent = (CLUB.ciudad || "").split(",")[0] || "tu ciudad";
  for (const id of ["ig-portada", "ig-seguir", "ver-ig"]) $("#" + id).href = CLUB.instagram;
  $("#ig-icono").innerHTML = ICONOS.instagram;
  $("#ig-icono-2").innerHTML = ICONOS.instagram;
  // ¿Abierto ahora? (08:00 a 02:00, hora de Argentina)
  const hora = Number(new Intl.DateTimeFormat("es-AR", { timeZone: "America/Argentina/Buenos_Aires", hour: "2-digit", hour12: false }).format(new Date())) % 24;
  const abierto = hora >= 8 || hora < 2;
  $("#estado-cancha").textContent = abierto ? "Abierto ahora · último turno 00:30" : "Cerrado · abrimos a las 08:00";
}

function club() {
  $("#club-descripcion").textContent = CLUB.descripcion || "";
  const lugar = CLUB.direccion ? `${CLUB.direccion}, ${CLUB.ciudad}` : CLUB.ciudad || "";
  $("#club-ubicacion").innerHTML = `<div class="club__datos">
    <span>${ICONOS.ubicacion}${escapar(lugar)} · <a href="#ubicacion">Ver mapa</a></span>
    <span>${ICONOS.reloj}Turnos todos los días de 08:00 a 00:30 (el último termina 02:00/02:30)</span>
    <span>${ICONOS.instagram}<a href="${escapar(CLUB.instagram)}" target="_blank" rel="noopener">@rinconpadel.vg</a></span>
  </div>`;
  $("#caracteristicas").innerHTML = (CLUB.caracteristicas || [])
    .map((c) => `<div class="caracteristica">${ICONOS[c.icono] || ""}<strong>${escapar(c.titulo)}</strong><span>${escapar(c.texto)}</span></div>`)
    .join("");
}

function mapa() {
  const m = CLUB.mapa || {};
  const lugar = CLUB.direccion ? `${CLUB.direccion}, ${CLUB.ciudad}` : CLUB.ciudad || "";
  const destino = m.lat ? `${m.lat},${m.lng}` : lugar;
  $("#ubi-direccion").textContent = CLUB.direccion || CLUB.nombre;
  $("#ubi-ciudad").textContent = CLUB.ciudad || "";
  $("#ubi-horario").innerHTML = `${ICONOS.reloj}<span>Todos los días · turnos de 08:00 a 00:30</span>`;
  $("#ubi-ig").innerHTML = `${ICONOS.instagram}<a href="${escapar(CLUB.instagram)}" target="_blank" rel="noopener">@rinconpadel.vg</a>`;
  $("#ubi-como-llegar").href = `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(destino)}`;
  $("#ubi-abrir").href = m.link || `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(destino)}`;
  // El mapa se carga recién cuando la sección está por verse (no frena la carga del inicio).
  const cont = $("#mapa");
  const cargar = () => {
    cont.innerHTML = `<iframe title="Mapa: ${escapar(lugar)}" src="https://www.google.com/maps?q=${encodeURIComponent(destino)}&z=16&hl=es&output=embed" loading="lazy" referrerpolicy="no-referrer-when-downgrade" allowfullscreen></iframe>
      <span class="ubicacion__pin">${ICONOS.ubicacion}Rincón Pádel</span>`;
  };
  if (!("IntersectionObserver" in window)) return cargar();
  const obs = new IntersectionObserver((ents) => {
    if (ents.some((e) => e.isIntersecting)) { obs.disconnect(); cargar(); }
  }, { rootMargin: "300px" });
  obs.observe(cont);
}

function galeria() {
  const fotos = CLUB.galeria || [];
  $("#galeria").innerHTML = fotos
    .map((f, i) => `<button class="galeria__item" data-i="${i}" aria-label="Ver foto: ${escapar(f.alt)}"><img src="${escapar(f.chica || f.src)}" alt="${escapar(f.alt)}" loading="lazy"></button>`)
    .join("");
  $("#galeria").onclick = (e) => {
    const b = e.target.closest("[data-i]");
    if (b) abrirGaleria(fotos, Number(b.dataset.i));
  };
}

async function instagram() {
  const cont = $("#instagram-feed");
  // 1) Feed automático (behold.so), si está configurado.
  try {
    const feed = await feedAutomatico();
    if (feed.length) {
      cont.innerHTML = `<div class="instagram__mosaico instagram__mosaico--feed">${feed
        .slice(0, 12)
        .map((p) => `<a href="${escapar(p.url)}" target="_blank" rel="noopener" class="instagram__foto"><img src="${escapar(p.imagen)}" alt="${escapar(p.texto || "Publicación de Instagram")}" loading="lazy"><span>${ICONOS.instagram}</span></a>`)
        .join("")}</div>`;
      return;
    }
  } catch {
    /* si falla, seguimos con las publicaciones cargadas */
  }
  // 2) Feed con foto y texto (config.js) + links cargados desde el panel (reproductor oficial de Instagram).
  const conFoto = postsConFoto();
  const links = await postsInstagram();
  if (!conFoto.length && !links.length) {
    cont.innerHTML = `<div class="instagram__mosaico">${(CLUB.galeria || [])
      .slice(0, 4)
      .map((f) => `<a href="${escapar(CLUB.instagram)}" target="_blank" rel="noopener" class="instagram__foto"><img src="${escapar(f.chica || f.src)}" alt="${escapar(f.alt)}" loading="lazy"><span>${ICONOS.instagram}</span></a>`)
      .join("")}</div>`;
    return;
  }
  const tarjetas = conFoto.map(
    (p) => `<a class="ig-post" href="${escapar(p.url)}" target="_blank" rel="noopener">
      <span class="ig-post__foto"><img src="${escapar(p.imagen)}" alt="${escapar(p.texto)}" loading="lazy"><i>${ICONOS.instagram}</i></span>
      <span class="ig-post__texto"><b>rinconpadel.vg</b> ${escapar(p.texto)}</span>
      <span class="ig-post__pie">${escapar(p.fecha || "")}<em>Ver en Instagram →</em></span>
    </a>`
  );
  const embebidos = links.map(
    (u) => `<div class="instagram__post"><blockquote class="instagram-media" data-instgrm-permalink="${escapar(u)}" data-instgrm-version="14" data-instgrm-captioned style="border-radius:12px;margin:0;min-width:0;width:100%"><a href="${escapar(u)}" target="_blank" rel="noopener">Ver publicación en Instagram</a></blockquote></div>`
  );
  cont.innerHTML = `<div class="instagram__posts" id="ig-posts">${[...embebidos, ...tarjetas].join("")}</div>
    <div class="instagram__flechas"><button class="btn btn--fantasma btn--chico" data-mover="-1" aria-label="Anterior">‹</button><button class="btn btn--fantasma btn--chico" data-mover="1" aria-label="Siguiente">›</button></div>`;
  const fila = $("#ig-posts");
  cont.onclick = (e) => {
    const b = e.target.closest("[data-mover]");
    if (b) fila.scrollBy({ left: Number(b.dataset.mover) * (fila.clientWidth * 0.9), behavior: "smooth" });
  };
  if (!links.length) return;
  if (window.instgrm) window.instgrm.Embeds.process();
  else {
    const s = document.createElement("script");
    s.async = true;
    s.src = "https://www.instagram.com/embed.js";
    document.body.appendChild(s);
  }
}

async function fotosTorneos() {
  const fotos = await fotosDeTorneos(12).catch(() => []);
  if (!fotos.length) return;
  $("#fotos-torneos-sec").hidden = false;
  $("#fotos-torneos").classList.toggle("fotos-torneos--pocas", fotos.length < 7);
  $("#fotos-torneos").innerHTML = fotos
    .map((f, i) => `<button class="fotos-torneos__item" data-i="${i}" aria-label="${f.tipo === "video" ? "Ver video" : "Ver foto"}: ${escapar(f.alt)}">${f.tipo === "video" ? `<video src="${escapar(f.src)}#t=0.5" muted playsinline preload="metadata"></video><span class="galeria-grid__play"><span>▶</span></span>` : `<img src="${escapar(f.src)}" alt="${escapar(f.alt)}" loading="lazy">`}${f.torneo ? `<span>${escapar(f.torneo)}</span>` : ""}</button>`)
    .join("");
  $("#fotos-torneos").onclick = (e) => {
    const b = e.target.closest("[data-i]");
    if (b) abrirGaleria(fotos, Number(b.dataset.i));
  };
}

/** Las secciones aparecen suave al bajar (respeta "reducir movimiento"). */
function revelar() {
  const secciones = document.querySelectorAll(".revelar");
  if (!("IntersectionObserver" in window) || matchMedia("(prefers-reduced-motion: reduce)").matches) {
    secciones.forEach((s) => s.classList.add("revelar--visible"));
    return;
  }
  const obs = new IntersectionObserver((ents) => {
    for (const e of ents) if (e.isIntersecting) { e.target.classList.add("revelar--visible"); obs.unobserve(e.target); }
  }, { threshold: 0.12 });
  secciones.forEach((s) => obs.observe(s));
}

async function precios() {
  const reglas = await obtenerReglas();
  $("#precios").innerHTML = reglas.duraciones
    .map(
      (d) => `
      <a class="tarjeta tarjeta--destacada tarjeta-precio" href="turnos.html">
        <div class="texto-suave" style="font-weight:700">Turno de ${duracionTexto(d.minutos)}</div>
        <div class="precio">${formatoPesos(d.precio)}</div>
        <div class="texto-suave" style="font-size:.9rem">Seña online ${formatoPesos(sena(d.precio, reglas.porcentajeSena))} · resto en la cancha</div>
      </a>`
    )
    .join("");
}

async function libresHoy() {
  const cont = $("#libres-hoy");
  try {
    const hoy = hoyAR();
    const horarios = (await horariosDelDia(hoy, 90)).filter((h) => h.libre);
    if (!horarios.length) {
      cont.innerHTML = `<div class="vacio">Hoy no quedan turnos libres. <a href="turnos.html">Mirá otros días</a>.</div>`;
      return;
    }
    cont.innerHTML = `<div class="horarios horarios--fila">${horarios
      .slice(0, 12)
      .map((h) => `<a class="horario horario--libre" href="turnos.html?fecha=${hoy}&hora=${h.inicio}">${minutosAHora(h.inicio)}<small>libre</small></a>`)
      .join("")}</div>`;
  } catch (e) {
    cartelError(cont, e, { titulo: "No se pudieron cargar los horarios", reintentar: () => location.reload() });
  }
}

async function torneos() {
  const cont = $("#proximos-torneos");
  try {
    const lista = (await listarTorneos()).filter((t) => t.estado !== "finalizado").slice(0, 3);
    cont.innerHTML = lista.length ? lista.map(tarjetaTorneo).join("") : `<div class="tarjeta vacio">No hay torneos publicados por ahora.</div>`;
  } catch (e) {
    cartelError(cont, e, { titulo: "No pudimos cargar esta parte", reintentar: () => location.reload() });
  }
}

portada();
club();
mapa();
galeria();
revelar();
instagram();
fotosTorneos();
precios();
libresHoy();
torneos();

montarProximosEventos($("#proximos-eventos"));
