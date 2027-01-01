/** Página de inicio: portada del club, libres hoy, el club, galería, precios, torneos, clases e Instagram. */
import { montarLayout } from "../nav.js";
import { CLUB } from "../config.js";
import { obtenerReglas, horariosDelDia, sena } from "../servicios/turnos.js";
import { listarTorneos } from "../servicios/torneos.js";
import { albumesDeFotos } from "../padel/albumes.js";
import { separarTorneos } from "../padel/vigencia.js";
import { tarjetaTorneo } from "../componentes/tarjetaTorneo.js";
import { ICONOS } from "../componentes/iconos.js";
import { mosaicoTorneo } from "../componentes/mosaicoTorneo.js";
import { abrirGaleria } from "../componentes/galeria.js";
import { postsInstagram, postsConFoto, feedAutomatico, fotosDeTorneos, listarPublicaciones, fotosDeLaPagina, MAX_FOTOS_CANCHA } from "../servicios/club.js";
import { hoyAR, minutosAHora, formatoPesos, duracionTexto } from "../padel/tiempo.js";
import { $, escapar } from "../ui.js";
import { montarProximosEventos, montarEventosDeCancha } from "../componentes/proximosEventos.js";
import { cartelError } from "../errores.js";
import { montarMapa } from "../componentes/mapa.js";
import { htmlSinTorneos } from "../componentes/sinTorneos.js";
import { montarMisAvisos } from "../componentes/misAvisos.js";
import { htmlPeloteo, picarEnHorarios } from "../componentes/pelota.js";

// Peloteo siempre a la vista, debajo de Próximos torneos.
$("#peloteo-inicio").innerHTML = htmlPeloteo("", { espera: false, fijo: true });


montarLayout();

// Si tenés un aviso de "Quiero jugar" publicado, lo cerrás o borrás desde acá (reemplaza al cartel de la sección).
montarMisAvisos($("#mis-avisos-inicio"), { alPintar: (n) => { $(".disp-promo--portada").hidden = n > 0; } }).catch(() => {});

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
    <span>${ICONOS.ubicacion}<b>${escapar(lugar)} · <a href="#ubicacion">Ver mapa</a></b></span>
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
  montarMapa($("#mapa"), { lugar, destino });
}

/** Foto de portada subida desde el panel: reemplaza a la de siempre cuando ya está bajada. */
function fotoPortada(p) {
  const CLAVE = "rp-portada";
  try {
    const antes = JSON.parse(localStorage.getItem(CLAVE) || "null");
    if (!p) { localStorage.removeItem(CLAVE); return; } // la de siempre vuelve en la próxima visita
    if (antes?.src === p.src) return;
    localStorage.setItem(CLAVE, JSON.stringify({ src: p.src, chica: p.chica }));
  } catch { /* sin localStorage (o foto muy pesada en modo demo): se cambia igual */ }
  if (!p) return;
  const foto = $(".portada__foto");
  const nueva = new Image();
  nueva.sizes = "100vw";
  nueva.srcset = `${p.chica} 960w, ${p.src} 1920w`;
  nueva.src = p.src;
  nueva.decode().then(() => {
    foto.parentElement.querySelectorAll("source").forEach((x) => x.remove());
    foto.srcset = nueva.srcset;
    foto.src = nueva.src;
  }).catch(() => {});
}

/** Fotos de la cancha: primero las subidas desde el panel; se completa con las de siempre (config.js). */
function galeria(subidas = []) {
  const alt = "Cancha de pádel de Rincón Pádel en Villaguay";
  const fotos = [...subidas.map((f) => ({ ...f, alt })), ...(CLUB.galeria || [])].slice(0, Math.max(MAX_FOTOS_CANCHA, (CLUB.galeria || []).length));
  $("#galeria").innerHTML = fotos
    .map((f, i) => `<button class="galeria__item" data-i="${i}" aria-label="Ver foto: ${escapar(f.alt)}"><picture>${f.avif ? `<source type="image/avif" srcset="${escapar(f.avif)}">` : ""}<img src="${escapar(f.chica || f.src)}" alt="${escapar(f.alt)}" loading="lazy" decoding="async"></picture></button>`)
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

/** Un mosaico por torneo (los 3 últimos); al tocarlo se abre su álbum completo en la galería. */
async function fotosTorneos() {
  const albumes = albumesDeFotos(await fotosDeTorneos(Infinity).catch(() => [])).slice(0, 3);
  if (!albumes.length) return;
  $("#fotos-torneos-sec").hidden = false;
  $("#fotos-torneos").innerHTML = albumes.map(mosaicoTorneo).join("");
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
    picarEnHorarios(cont); // por fuera de la fila, que recorta lo que sobresale
  } catch (e) {
    cartelError(cont, e, { titulo: "No se pudieron cargar los horarios", reintentar: () => location.reload() });
  }
}

async function torneos() {
  const cont = $("#proximos-torneos");
  try {
    const [torneos, eventos] = await Promise.all([listarTorneos(), montarEventosDeCancha($("#eventos-cancha"))]);
    const { proximos, historicos } = separarTorneos(torneos);
    const lista = proximos.slice(0, 3);
    cont.innerHTML = lista.length ? lista.map(tarjetaTorneo).join("") : eventos ? "" : htmlSinTorneos(`No hay torneos próximos por ahora.${historicos.length ? ` <a href="torneos.html#historicos">Mirá los resultados de los anteriores</a>.` : ""}`);
  } catch (e) {
    cartelError(cont, e, { titulo: "No pudimos cargar esta parte", reintentar: () => location.reload() });
  }
}

portada();
club();
mapa();
galeria();
listarPublicaciones().then((l) => { const f = fotosDeLaPagina(l); fotoPortada(f.portada); if (f.cancha.length) galeria(f.cancha); }).catch(() => {});
instagram();
fotosTorneos();
precios();
libresHoy();
torneos();

montarProximosEventos($("#proximos-eventos"));
