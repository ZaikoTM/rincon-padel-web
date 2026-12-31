/**
 * Perfil público de un jugador (Ranking → Jugadores): foto, categorías y puntos, posición,
 * estadísticas (victorias, derrotas, %, rachas), logros, ascensos, historial de partidos y torneos.
 * Nunca muestra celular ni email.
 */
import { historialDe } from "../servicios/torneos.js";
import { nombreJugador, ascensosDe } from "../servicios/jugadores.js";
import { estadisticasTorneos, logrosJugador } from "../padel/estadisticasJugador.js";
import { htmlTablero, htmlLogros, htmlAscensos, htmlListaPartidos, enlazarVerTodos, inicialesDe } from "./statsJugador.js";
import { NOMBRE_INSTANCIA, claveJugador } from "../padel/ranking.js";
import { nombreLargo, ramaDe } from "../padel/categorias.js";
import { fechaHoraTexto } from "../padel/mensajes.js";
import { modal, escapar, cargando, urlImagenSegura, toast } from "../ui.js";

const POSICION = { drive: "Drive", reves: "Revés", ambos: "Drive y revés" };

/** Busca la ficha pública que corresponde a un nombre ("Juan Pérez" = "Pérez Juan"). */
export const buscarFicha = (jugadores, nombre) => {
  const k = claveJugador(nombre);
  return k ? jugadores.find((j) => claveJugador(nombreJugador(j)) === k) || null : null;
};

/** Puesto en el ranking de su mejor categoría y cuánto le falta para alcanzar al que sigue. */
function htmlPuesto(puestos, ranking) {
  const p = puestos.filter((x) => x.r?.posicion && x.r.puntos).sort((a, b) => a.r.posicion - b.r.posicion || b.r.puntos - a.r.puntos)[0];
  if (!p) return "";
  const arriba = (ranking[p.c] || []).filter((x) => x.puntos > p.r.puntos).sort((a, b) => a.puntos - b.puntos)[0];
  const falta = p.r.posicion === 1 ? "Líder de la categoría" : arriba ? `A ${arriba.puntos - p.r.puntos} pts del ${arriba.posicion}º` : "";
  return `<div class="perfil-pub__puesto"><strong>#${p.r.posicion}</strong>
    <span><b>${p.r.puntos} pts</b><small>${escapar(nombreLargo(p.c))}</small>${falta ? `<small>${falta}</small>` : ""}</span></div>`;
}

export function enlacePerfil(j) {
  return `${location.origin}/ranking.html?vista=jugadores&j=${encodeURIComponent(j.id)}`;
}

export function abrirPerfilJugador(j, { ranking = {} } = {}) {
  const nombre = nombreJugador(j);
  const foto = urlImagenSegura(j.foto_url);
  const ig = j.instagram ? String(j.instagram).replace(/^@/, "") : "";
  const fb = j.facebook ? String(j.facebook) : "";
  const puntos = (c) => (ranking[c] || []).find((x) => x.id === j.id || claveJugador(x.nombre) === claveJugador(nombre));
  const puestos = (j.categorias || []).map((c) => ({ c, r: puntos(c) }));
  const m = modal({
    titulo: "Perfil del jugador",
    contenido: `<div class="perfil-pub">
      <div class="perfil-pub__cab">
        ${foto ? `<img class="perfil-pub__foto" src="${escapar(foto)}" alt="" width="96" height="96">` : `<span class="perfil-pub__foto perfil-pub__foto--ini" aria-hidden="true">${escapar(inicialesDe(nombre))}</span>`}
        <div class="perfil-pub__quien">
          <h3 class="perfil-pub__nombre">${escapar(nombre)}${j.tiene_cuenta ? ' <span class="rk-jug__ok" title="Tiene cuenta en la web">✓</span>' : ""}</h3>
          ${j.apodo ? `<div class="texto-suave">${escapar(j.apodo)}</div>` : ""}
          <div class="chips">
            ${puestos.map(({ c, r }) => `<span class="chip rk-jug__cat rk-jug__cat--${ramaDe(c)}">${escapar(nombreLargo(c))}${puestos.length > 1 && r?.puntos ? ` · ${r.puntos} pts` : ""}</span>`).join("")}
            ${j.posicion && POSICION[j.posicion] ? `<span class="chip">🎾 ${POSICION[j.posicion]}</span>` : ""}
          </div>
        </div>
        ${htmlPuesto(puestos, ranking)}
      </div>
      ${j.sobre_mi ? `<p class="perfil-pub__sobre">${escapar(j.sobre_mi)}</p>` : ""}
      ${ig || fb ? `<div class="chips">${ig ? `<a class="chip" href="https://instagram.com/${encodeURIComponent(ig)}" target="_blank" rel="noopener">📸 @${escapar(ig)}</a>` : ""}${fb ? `<a class="chip" href="${/^https:\/\//.test(fb) ? escapar(fb) : `https://facebook.com/${encodeURIComponent(fb)}`}" target="_blank" rel="noopener">👍 Facebook</a>` : ""}</div>` : ""}
      <div id="pp-stats"></div>
      <div class="perfil-pub__acciones">
        <a class="btn btn--primario btn--chico" href="disponibles.html">🙋 Buscar con quién jugar</a>
        <button type="button" class="btn btn--fantasma btn--chico" id="pp-copiar">🔗 Compartir perfil</button>
      </div>
    </div>`,
  });
  m.nodo.closest("dialog").classList.add("modal--perfil");
  m.nodo.querySelector("#pp-copiar").onclick = async () => {
    const url = enlacePerfil(j);
    try {
      if (navigator.share && matchMedia("(pointer: coarse)").matches) await navigator.share({ title: `${nombre} · Rincón Pádel`, url });
      else { await navigator.clipboard.writeText(url); toast("Link copiado."); }
    } catch { /* cancelado */ }
  };
  pintarStats(m.nodo.querySelector("#pp-stats"), nombre, j);
  return m;
}

async function pintarStats(cont, nombre, j) {
  cargando(cont, "Buscando sus partidos…");
  try {
    const [h, ascensos] = await Promise.all([historialDe(nombre), ascensosDe(j.id)]);
    const t = estadisticasTorneos(h);
    const logros = logrosJugador(t, ascensos);
    if (!h.torneos.length) {
      cont.innerHTML = `<p class="texto-suave">Todavía no jugó torneos en el club.</p>${ascensos.length ? `<h4 class="historial__sub">Ascensos</h4>${htmlAscensos(ascensos)}` : ""}`;
      return;
    }
    const proximos = h.partidos.filter((p) => !p.jugado);
    const jugados = h.partidos.filter((p) => p.jugado);
    const PEST = [["resumen", "📊 Resumen"], ["partidos", `🎾 Partidos <small>${jugados.length}</small>`], ["logros", `🏅 Logros <small>${logros.filter((l) => l.logrado).length}</small>`]];
    cont.innerHTML = `
      <div class="segmentado pp-pestanas" role="tablist" aria-label="Perfil">${PEST.map(([id, txt], i) => `<button type="button" role="tab" data-pest="${id}" aria-pressed="${i === 0}" aria-selected="${i === 0}">${txt}</button>`).join("")}</div>
      <div data-panel="resumen">
        ${htmlTablero(t, proximos.length ? `<section class="rj-tarjeta rj-proximo"><h4>Próximo partido</h4><strong>vs ${escapar(proximos.at(-1).rival || "a definir")}</strong><small>${escapar(proximos.at(-1).torneo)}${proximos.at(-1).inicio ? ` · ${escapar(fechaHoraTexto(proximos.at(-1).inicio))}` : ""}</small></section>` : "")}
        ${ascensos.length ? `<h4 class="historial__sub">Ascensos</h4>${htmlAscensos(ascensos)}` : ""}
      </div>
      <div data-panel="partidos" hidden>
        ${jugados.length ? htmlListaPartidos(jugados, "pp-partidos", 8) : `<p class="texto-suave">Todavía no tiene partidos con resultado.</p>`}
        <h4 class="historial__sub">Torneos</h4>
        <ul class="perfil-pub__torneos">${h.torneos.map((x) => `<li><a href="torneo.html?t=${encodeURIComponent(x.slug)}">${x.instancia === "campeon" ? "🏆 " : ""}${escapar(x.torneo?.nombre ?? x.torneo)}</a>
          <span class="texto-suave">${escapar(nombreLargo(x.categoria) || x.categoria || "")}${x.companero ? ` · con ${escapar(x.companero)}` : ""}${x.instancia ? ` · ${escapar(NOMBRE_INSTANCIA[x.instancia] || x.instancia)}` : ""}${x.puntos ? ` · +${x.puntos}` : ""}</span></li>`).join("")}</ul>
      </div>
      <div data-panel="logros" hidden>${htmlLogros(logros)}</div>`;
    enlazarVerTodos(cont, "pp-partidos", jugados);
    cont.querySelector(".pp-pestanas").onclick = (e) => {
      const b = e.target.closest("[data-pest]");
      if (!b) return;
      cont.querySelectorAll("[data-pest]").forEach((x) => { const on = x === b; x.setAttribute("aria-pressed", on); x.setAttribute("aria-selected", on); });
      cont.querySelectorAll("[data-panel]").forEach((p) => { p.hidden = p.dataset.panel !== b.dataset.pest; });
    };
  } catch (e) {
    console.warn(e);
    cont.innerHTML = `<p class="texto-suave">No pudimos cargar sus torneos ahora.</p>`;
  }
}
