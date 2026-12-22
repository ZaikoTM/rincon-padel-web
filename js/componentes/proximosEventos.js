/** Inicio → "Próximos eventos": tarjetas con flyer, fecha, horario y botones (ver flyer, compartir, torneo). */
import { listarProximosEventos, listarEventosDeCancha } from "../servicios/eventos.js";
import { hoyAR, sumarDias, partesDia, etiquetaDia, minutosAHora } from "../padel/tiempo.js";
import { escapar, modal, urlImagenSegura } from "../ui.js";
import { BOTONES_FLYER, conectarBotonesFlyer } from "./compartirFlyer.js";

const MESES = ["ENE", "FEB", "MAR", "ABR", "MAY", "JUN", "JUL", "AGO", "SEP", "OCT", "NOV", "DIC"];
const img = (u) => (u && u.startsWith("/") ? u : urlImagenSegura(u));

export function horarioEvento(e) {
  if (e.desde === null) return e.fecha_fin ? `Del ${etiquetaDia(e.fecha)} al ${etiquetaDia(e.fecha_fin)}` : "Todo el día";
  const fin = e.hasta === null ? "" : e.hasta >= 1590 ? " hasta el cierre" : ` a ${minutosAHora(e.hasta % 1440)}`;
  return `${minutosAHora(e.desde % 1440)}${fin}`;
}

function cuando(e) {
  const hoy = hoyAR();
  if (e.fecha <= hoy) return { txt: "HOY", cls: "evento-card__cuando--hoy" };
  if (e.fecha === sumarDias(hoy, 1)) return { txt: "MAÑANA", cls: "evento-card__cuando--pronto" };
  return { txt: etiquetaDia(e.fecha, true).split(" ")[0].toUpperCase(), cls: "" };
}

function tarjeta(e, i) {
  const [, m, d] = e.fecha.split("-").map(Number);
  const u = img(e.imagen_url);
  const c = cuando(e);
  const enlace = e.enlace ? `<a class="btn btn--secundario btn--chico" href="${escapar(e.enlace)}" ${e.enlace.startsWith("http") ? 'target="_blank" rel="noopener"' : ""}>${e.torneo_id || /torneo/.test(e.enlace) ? "🏆 Ver torneo" : "Ver más"}</a>` : "";
  return `<article class="evento-card" style="--retraso:${Math.min(i, 6) * 70}ms">
    <button type="button" class="evento-card__flyer ${u ? "" : "evento-card__flyer--sin"}" data-ev="${escapar(e.id)}" aria-label="Ver ${escapar(e.titulo)}">
      ${u ? `<span class="evento-card__fondo" style="background-image:url('${escapar(u)}')" aria-hidden="true"></span><img src="${escapar(u)}" alt="Flyer de ${escapar(e.titulo)}" loading="lazy" decoding="async">`
        : `<span class="evento-card__logo" aria-hidden="true"><img src="assets/logo.webp" alt="" width="84" height="84"></span>`}
      <span class="evento-card__fecha" aria-hidden="true"><strong>${d}</strong>${MESES[m - 1]}</span>
      <span class="evento-card__cuando ${c.cls}">${c.txt}</span>
    </button>
    <div class="evento-card__cuerpo">
      <h3>${escapar(e.titulo)}</h3>
      ${e.subtitulo ? `<p class="evento-card__sub">${escapar(e.subtitulo)}</p>` : ""}
      <p class="evento-card__hora">🕒 ${escapar(etiquetaDia(e.fecha, true))} · ${escapar(horarioEvento(e))}</p>
      <div class="evento-card__acciones">
        <button type="button" class="btn btn--primario btn--chico" data-ev="${escapar(e.id)}">${u ? "Ver flyer" : "Ver detalle"}</button>
        ${enlace}
      </div>
    </div>
  </article>`;
}

function abrirEvento(e) {
  const u = img(e.imagen_url);
  const m = modal({
    titulo: e.titulo,
    contenido: `<div class="evento-modal">
      ${u ? `<img class="evento-modal__flyer" src="${escapar(u)}" alt="Flyer de ${escapar(e.titulo)}">` : ""}
      <p class="evento-card__hora" style="margin:0">🕒 ${escapar(etiquetaDia(e.fecha, true))} · ${escapar(horarioEvento(e))}</p>
      ${e.subtitulo ? `<p style="margin:0"><strong>${escapar(e.subtitulo)}</strong></p>` : ""}
      ${e.detalle ? `<p class="evento-modal__detalle">${escapar(e.detalle)}</p>` : ""}
      ${u ? BOTONES_FLYER : ""}
      ${e.enlace ? `<a class="btn btn--secundario btn--bloque" href="${escapar(e.enlace)}">${e.torneo_id || /torneo/.test(e.enlace) ? "🏆 Ver torneo, inscriptos y cruces" : "Ver más"}</a>` : ""}
    </div>`,
  });
  if (u) conectarBotonesFlyer(m.nodo, { url: u, nombre: e.titulo, texto: `${e.titulo} · ${etiquetaDia(e.fecha, true)} · Rincón Pádel, Villaguay 🎾` });
}

/** Pinta las tarjetas en una fila y conecta sus botones. */
export function pintarEventos(cont, lista) {
  cont.innerHTML = lista.map(tarjeta).join("");
  cont.classList.toggle("eventos-fila--uno", lista.length === 1);
  cont.onclick = (ev) => {
    const b = ev.target.closest("[data-ev]");
    const e = b && lista.find((x) => x.id === b.dataset.ev);
    if (e) abrirEvento(e);
  };
}

/** Pinta la sección; si no hay eventos próximos, la oculta. */
export async function montarProximosEventos(seccion) {
  const cont = seccion.querySelector("[data-eventos]");
  let lista = [];
  try { lista = await listarProximosEventos(); } catch (e) { console.warn(e); }
  if (!lista.length) { seccion.hidden = true; return; }
  seccion.hidden = false;
  pintarEventos(cont, lista);
}

/** "Próximos torneos": suma los eventos que ocupan la cancha. Devuelve cuántos mostró. */
export async function montarEventosDeCancha(cont) {
  let lista = [];
  try { lista = await listarEventosDeCancha(); } catch (e) { console.warn(e); }
  cont.hidden = !lista.length;
  if (lista.length) pintarEventos(cont, lista);
  return lista.length;
}
