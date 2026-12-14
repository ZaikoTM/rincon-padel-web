/**
 * Ranking público por categoría: se arma solo con los resultados de los torneos.
 */
import { montarLayout } from "../nav.js";
import { obtenerRanking } from "../servicios/torneos.js";
import { PUNTOS_POR_DEFECTO, NOMBRE_INSTANCIA } from "../padel/ranking.js";
import { $, escapar, cargando } from "../ui.js";
import { cartelError } from "../errores.js";

montarLayout();
const cont = $("#ranking");
const estado = { datos: {}, categoria: null, buscar: (new URLSearchParams(location.search).get("q") || "").slice(0, 60) };

(async function iniciar() {
  cargando(cont);
  try {
    estado.datos = await obtenerRanking();
  } catch (e) {
    cartelError(cont, e, { titulo: "No se pudo cargar el ranking", reintentar: () => location.reload() });
    return;
  }
  const cats = Object.keys(estado.datos).sort((a, b) => a.localeCompare(b, "es", { numeric: true }));
  const pedida = new URLSearchParams(location.search).get("cat");
  // Por defecto, la categoría con más movimiento (más puntos repartidos).
  const masActiva = [...cats].sort((a, b) => total(b) - total(a))[0] || null;
  estado.categoria = cats.includes(pedida) ? pedida : masActiva;
  pintar();
})();

const total = (c) => (estado.datos[c] || []).reduce((s, j) => s + j.puntos + j.pj / 100, 0);
const pct = (x) => Math.round(x * 100) + "%";

function pintar() {
  const cats = Object.keys(estado.datos).sort((a, b) => a.localeCompare(b, "es", { numeric: true }));
  if (!cats.length) {
    cont.innerHTML = `<div class="tarjeta vacio">Todavía no hay resultados de torneos. El ranking se arma solo cuando se juegan las finales.</div>${explicacion()}`;
    return;
  }
  const lista = estado.datos[estado.categoria] || [];
  const q = estado.buscar.trim().toLowerCase();
  const filtrada = q ? lista.filter((j) => j.nombre.toLowerCase().includes(q)) : lista;
  const podio = !q ? lista.filter((j) => j.puntos > 0).slice(0, 3) : [];
  cont.innerHTML = `
    <div class="subpestanas" id="rk-cats">${cats.map((c) => `<button data-cat="${escapar(c)}" aria-selected="${c === estado.categoria}">${escapar(c)}</button>`).join("")}</div>
    <div class="campo" style="margin:10px 0 14px"><input id="rk-buscar" type="search" placeholder="Buscar jugador…" value="${escapar(estado.buscar)}" aria-label="Buscar jugador"></div>
    ${podio.length ? `<div class="podio">${podio.map((j, i) => `<div class="podio__lugar podio__lugar--${i + 1}">
      <span class="podio__medalla">${["🥇", "🥈", "🥉"][j.posicion - 1] || ""}</span><strong>${escapar(j.nombre)}</strong><span class="podio__pts">${j.puntos} pts</span>
      <span class="texto-suave">${j.torneos} torneo${j.torneos === 1 ? "" : "s"} · ${pct(j.efectividad)} efectividad</span></div>`).join("")}</div>` : ""}
    <div class="tabla-rk" role="table" aria-label="Ranking ${escapar(estado.categoria)}">
      <div class="tabla-rk__fila tabla-rk__cab" role="row"><span>#</span><span>Jugador</span><span>Pts</span><span title="Partidos jugados / ganados">PJ/PG</span><span title="Partidos ganados sobre jugados">Efect.</span></div>
      ${filtrada.map((j) => `<details class="tabla-rk__item"><summary class="tabla-rk__fila" role="row">
          <span class="tabla-rk__pos ${j.posicion <= 3 && j.puntos ? "tabla-rk__pos--podio" : ""}">${j.posicion}</span>
          <span class="tabla-rk__nombre">${escapar(j.nombre)}${j.mejor ? `<small>Mejor: ${NOMBRE_INSTANCIA[j.mejor]}</small>` : ""}</span>
          <span class="tabla-rk__pts">${j.puntos}</span><span>${j.pj}/${j.pg}</span><span>${pct(j.efectividad)}</span></summary>
        <div class="tabla-rk__detalle">${j.detalle.length ? j.detalle.map((d) => `<div><span>${escapar(d.torneo)}</span><span>${NOMBRE_INSTANCIA[d.instancia]} · <b>+${d.puntos}</b></span></div>`).join("") : `<span class="texto-suave">Todavía sin puntos: jugó partidos de torneos que no terminaron.</span>`}</div>
      </details>`).join("") || `<div class="vacio">No hay jugadores con ese nombre.</div>`}
    </div>
    ${explicacion()}`;
  $("#rk-cats").onclick = (e) => {
    const b = e.target.closest("[data-cat]");
    if (!b) return;
    estado.categoria = b.dataset.cat;
    history.replaceState(null, "", `ranking.html?cat=${encodeURIComponent(estado.categoria)}`);
    pintar();
  };
  const input = $("#rk-buscar");
  input.oninput = () => {
    estado.buscar = input.value;
    const pos = input.selectionStart;
    pintar();
    const nuevo = $("#rk-buscar");
    nuevo.focus();
    nuevo.setSelectionRange(pos, pos);
  };
}

function explicacion() {
  const P = PUNTOS_POR_DEFECTO;
  return `<details class="tarjeta" style="margin-top:16px"><summary><strong>¿Cómo se suman los puntos?</strong></summary>
    <p class="texto-suave" style="font-size:.9rem">Cada jugador suma puntos en su categoría según hasta dónde llegó en cada torneo del club. Se cuentan cuando se juega la final de esa categoría. A igual puntaje desempata la efectividad (partidos ganados sobre jugados).</p>
    <div class="lista-datos">
      <div><span>Campeón</span><b>${P.campeon}</b></div><div><span>Finalista</span><b>${P.finalista}</b></div>
      <div><span>Semifinal</span><b>${P.semifinal}</b></div><div><span>Cuartos</span><b>${P.cuartos}</b></div>
      <div><span>Octavos</span><b>${P.octavos}</b></div><div><span>16avos</span><b>${P.dieciseisavos}</b></div>
      <div><span>Jugó la fase de zonas</span><b>${P.zona}</b></div>
    </div></details>`;
}
