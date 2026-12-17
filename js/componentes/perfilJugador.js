/**
 * Perfil público de un jugador (Ranking → Jugadores): foto, categorías y puntos, posición,
 * estadísticas de torneos, últimos partidos y torneos jugados. Nunca muestra celular ni email.
 */
import { historialDe } from "../servicios/torneos.js";
import { nombreJugador } from "../servicios/jugadores.js";
import { estadisticasTorneos } from "../padel/estadisticasJugador.js";
import { NOMBRE_INSTANCIA, claveJugador } from "../padel/ranking.js";
import { nombreLargo, ramaDe } from "../padel/categorias.js";
import { modal, escapar, cargando, urlImagenSegura, toast } from "../ui.js";

const POSICION = { drive: "Drive", reves: "Revés", ambos: "Drive y revés" };

/** Busca la ficha pública que corresponde a un nombre ("Juan Pérez" = "Pérez Juan"). */
export const buscarFicha = (jugadores, nombre) => {
  const k = claveJugador(nombre);
  return k ? jugadores.find((j) => claveJugador(nombreJugador(j)) === k) || null : null;
};

const iniciales = (j) => (((j.nombre || "")[0] || "") + ((j.apellido || "")[0] || "")).toUpperCase();

export function enlacePerfil(j) {
  return `${location.origin}/ranking.html?vista=jugadores&j=${encodeURIComponent(j.id)}`;
}

export function abrirPerfilJugador(j, { ranking = {} } = {}) {
  const nombre = nombreJugador(j);
  const foto = urlImagenSegura(j.foto_url);
  const ig = j.instagram ? String(j.instagram).replace(/^@/, "") : "";
  const fb = j.facebook ? String(j.facebook) : "";
  const puntos = (c) => (ranking[c] || []).find((x) => x.id === j.id || claveJugador(x.nombre) === claveJugador(nombre));
  const m = modal({
    titulo: "Perfil del jugador",
    contenido: `<div class="perfil-pub">
      <div class="perfil-pub__cab">
        ${foto ? `<img class="perfil-pub__foto" src="${escapar(foto)}" alt="" width="96" height="96">` : `<span class="perfil-pub__foto perfil-pub__foto--ini" aria-hidden="true">${escapar(iniciales(j))}</span>`}
        <div>
          <h3 class="perfil-pub__nombre">${escapar(nombre)}${j.tiene_cuenta ? ' <span class="rk-jug__ok" title="Tiene cuenta en la web">✓</span>' : ""}</h3>
          ${j.apodo ? `<div class="texto-suave">${escapar(j.apodo)}</div>` : ""}
          <div class="chips" style="margin-top:6px">
            ${(j.categorias || []).map((c) => { const r = puntos(c); return `<span class="chip rk-jug__cat rk-jug__cat--${ramaDe(c)}">${escapar(nombreLargo(c))}${r?.puntos ? ` · ${r.puntos} pts${r.posicion ? ` · #${r.posicion}` : ""}` : ""}</span>`; }).join("")}
            ${j.posicion && POSICION[j.posicion] ? `<span class="chip">🎾 ${POSICION[j.posicion]}</span>` : ""}
          </div>
        </div>
      </div>
      ${j.sobre_mi ? `<p class="perfil-pub__sobre">${escapar(j.sobre_mi)}</p>` : ""}
      ${ig || fb ? `<div class="chips">${ig ? `<a class="chip" href="https://instagram.com/${encodeURIComponent(ig)}" target="_blank" rel="noopener">📸 @${escapar(ig)}</a>` : ""}${fb ? `<a class="chip" href="${/^https:\/\//.test(fb) ? escapar(fb) : `https://facebook.com/${encodeURIComponent(fb)}`}" target="_blank" rel="noopener">👍 Facebook</a>` : ""}</div>` : ""}
      <div id="pp-stats"></div>
      <div class="acciones-fila" style="flex-wrap:wrap">
        <a class="btn btn--primario btn--chico" href="disponibles.html">🙋 Buscar con quién jugar</a>
        <button type="button" class="btn btn--fantasma btn--chico" id="pp-copiar">🔗 Copiar link del perfil</button>
      </div>
    </div>`,
  });
  m.nodo.querySelector("#pp-copiar").onclick = async () => {
    const url = enlacePerfil(j);
    try {
      if (navigator.share && matchMedia("(pointer: coarse)").matches) await navigator.share({ title: `${nombre} · Rincón Pádel`, url });
      else { await navigator.clipboard.writeText(url); toast("Link copiado."); }
    } catch { /* cancelado */ }
  };
  pintarStats(m.nodo.querySelector("#pp-stats"), nombre);
  return m;
}

async function pintarStats(cont, nombre) {
  cargando(cont, "Buscando sus torneos…");
  try {
    const h = await historialDe(nombre);
    const t = estadisticasTorneos(h);
    if (!h.torneos.length) { cont.innerHTML = `<p class="texto-suave">Todavía no jugó torneos en el club.</p>`; return; }
    const caja = (tit, val, sub = "") => `<div class="stat-jugador"><dt>${tit}</dt><dd>${val}</dd>${sub ? `<small>${sub}</small>` : ""}</div>`;
    const proximos = h.partidos.filter((p) => !p.jugado);
    cont.innerHTML = `
      <dl class="stats-jugador">
        ${caja("Torneos", t.torneos)}
        ${caja("Títulos", h.resumen?.titulos ?? h.torneos.filter((x) => x.instancia === "campeon").length)}
        ${caja("Partidos", t.pj, `${t.pg} G · ${t.pp} P`)}
        ${caja("Efectividad", `${t.efectividad}%`)}
        ${caja("Sets", `${t.setsG}-${t.setsP}`)}
        ${caja("Puntos", t.puntos)}
      </dl>
      ${t.ultimos.length ? `<div class="stats-ultimos">Últimos partidos: ${t.ultimos.map((x) => `<span class="stats-ultimos__${x === "G" ? "g" : "p"}" title="${x === "G" ? "Ganado" : "Perdido"}">${x}</span>`).join("")}</div>` : ""}
      ${proximos.length ? `<h4 class="historial__sub">Próximo partido</h4><p style="margin:0">${escapar(proximos[0].torneo)} · vs ${escapar(proximos[0].rival || "a definir")}</p>` : ""}
      <h4 class="historial__sub">Torneos</h4>
      <ul class="perfil-pub__torneos">${h.torneos.slice(0, 8).map((x) => `<li><a href="torneo.html?t=${encodeURIComponent(x.slug)}">${escapar(x.torneo?.nombre ?? x.torneo)}</a>
        <span class="texto-suave">${escapar(nombreLargo(x.categoria) || x.categoria || "")}${x.instancia ? ` · ${escapar(NOMBRE_INSTANCIA[x.instancia] || x.instancia)}` : ""}${x.puntos ? ` · +${x.puntos}` : ""}</span></li>`).join("")}</ul>`;
  } catch (e) {
    console.warn(e);
    cont.innerHTML = `<p class="texto-suave">No pudimos cargar sus torneos ahora.</p>`;
  }
}
