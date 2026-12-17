/**
 * Ranking público por categoría: se arma solo con los resultados de los torneos.
 */
import { montarLayout } from "../nav.js";
import { obtenerRanking, listarCategorias } from "../servicios/torneos.js";
import { listarJugadoresPublicos, nombreJugador } from "../servicios/jugadores.js";
import { ramaDe, esSuma, nombreCorto, nombreLargo } from "../padel/categorias.js";
import { PUNTOS_POR_DEFECTO, NOMBRE_INSTANCIA } from "../padel/ranking.js";
import { $, escapar, cargando, urlImagenSegura } from "../ui.js";
import { abrirPerfilJugador, buscarFicha } from "../componentes/perfilJugador.js";
import { cartelError } from "../errores.js";

montarLayout();
const cont = $("#ranking");
const qs = new URLSearchParams(location.search);
const estado = { datos: {}, todas: [], grupo: "C", categoria: null, buscar: (qs.get("q") || "").slice(0, 60), vista: qs.get("vista") === "jugadores" ? "jugadores" : "ranking", jugadores: [], rama: "todos", buscarJ: "" };

/** Grupos: Caballeros (C), Damas (D) y Mixto (M). Las "Suma" van dentro de su grupo. */
const GRUPOS = [
  { id: "C", nombre: "Caballeros", icono: "♂" },
  { id: "D", nombre: "Damas", icono: "♀" },
  { id: "M", nombre: "Mixto", icono: "⚥" },
];
const grupoDe = ramaDe;
const nombreCategoria = nombreCorto;

(async function iniciar() {
  cargando(cont);
  let cats = [];
  try {
    [estado.datos, cats, estado.jugadores] = await Promise.all([obtenerRanking(), listarCategorias().catch(() => []), listarJugadoresPublicos().catch(() => [])]);
  } catch (e) {
    cartelError(cont, e, { titulo: "No se pudo cargar el ranking", reintentar: () => location.reload() });
    return;
  }
  const orden = new Map(cats.map((c, i) => [c.codigo, c.orden ?? i]));
  const codigos = new Set([...cats.map((c) => c.codigo), ...Object.keys(estado.datos)]);
  estado.todas = [...codigos].sort((a, b) => {
    // Primero las categorías normales (8ª → 3ª), después las sumas (de mayor a menor).
    if (esSuma(a) !== esSuma(b)) return esSuma(a) ? 1 : -1;
    const oa = orden.has(a) ? orden.get(a) : 999, ob = orden.has(b) ? orden.get(b) : 999;
    return oa - ob || a.localeCompare(b, "es", { numeric: true });
  });
  const pedida = qs.get("cat");
  const conDatos = estado.todas.filter((c) => (estado.datos[c] || []).length);
  const masActiva = [...conDatos].sort((a, b) => total(b) - total(a))[0] || estado.todas[0] || null;
  estado.categoria = estado.todas.includes(pedida) ? pedida : masActiva;
  estado.grupo = estado.categoria ? grupoDe(estado.categoria) : "C";
  pintar();
  const pedido = qs.get("j");
  const jPedido = pedido && estado.jugadores.find((x) => x.id === pedido);
  if (jPedido) verPerfil(jPedido);
})();

const total = (c) => (estado.datos[c] || []).reduce((s, j) => s + j.puntos + j.pj / 100, 0);
const pct = (x) => Math.round(x * 100) + "%";
const delGrupo = (g) => estado.todas.filter((c) => grupoDe(c) === g);

function chipsCategorias() {
  const lista = delGrupo(estado.grupo);
  const normales = lista.filter((c) => !esSuma(c));
  const sumas = lista.filter(esSuma);
  const chip = (c) => {
    const n = (estado.datos[c] || []).length;
    return `<button class="rk-chip${c === estado.categoria ? " rk-chip--activa" : ""}" data-cat="${escapar(c)}" aria-pressed="${c === estado.categoria}">
      ${escapar(nombreCategoria(c))}${n ? `<small>${n}</small>` : ""}</button>`;
  };
  if (!lista.length) return `<p class="texto-suave">Todavía no hay categorías cargadas para ${escapar(GRUPOS.find((g) => g.id === estado.grupo).nombre)}.</p>`;
  return `${normales.length ? `<div class="rk-fila"><span class="rk-fila__et">Categorías</span><div class="rk-chips">${normales.map(chip).join("")}</div></div>` : ""}
    ${sumas.length ? `<div class="rk-fila"><span class="rk-fila__et">Sumas</span><div class="rk-chips">${sumas.map(chip).join("")}</div></div>` : ""}`;
}

function pintar() {
  if (estado.vista === "jugadores") return pintarJugadores();
  if (!estado.todas.length) {
    cont.innerHTML = `${vistas()}<div class="tarjeta vacio">Todavía no hay resultados de torneos. El ranking se arma solo cuando se juegan las finales.</div>${explicacion()}`;
    enlazarVistas();
    return;
  }
  const lista = estado.datos[estado.categoria] || [];
  const q = estado.buscar.trim().toLowerCase();
  const filtrada = q ? lista.filter((j) => j.nombre.toLowerCase().includes(q)) : lista;
  const podio = !q ? lista.filter((j) => j.puntos > 0).slice(0, 3) : [];
  const titulo = estado.categoria ? nombreLargo(estado.categoria) : "";
  cont.innerHTML = `${vistas()}
    <div class="rk-grupos" role="tablist" aria-label="Rama">${GRUPOS.map((g) => {
      const n = delGrupo(g.id).reduce((s, c) => s + (estado.datos[c] || []).length, 0);
      return `<button role="tab" data-grupo="${g.id}" aria-selected="${g.id === estado.grupo}" class="rk-grupo rk-grupo--${g.id}">
        <span aria-hidden="true">${g.icono}</span> ${g.nombre}${n ? `<small>${n}</small>` : ""}</button>`;
    }).join("")}</div>
    <div class="rk-cats" id="rk-cats">${chipsCategorias()}</div>
    ${estado.categoria && grupoDe(estado.categoria) === estado.grupo ? `
    <div class="rk-cabecera">
      <h2>${escapar(titulo)}</h2>
      ${esSuma(estado.categoria) ? `<span class="rk-suma-ayuda">La suma de las categorías de la pareja tiene que dar ${escapar(estado.categoria.match(/\d+/)[0])} o más.</span>` : ""}
    </div>
    ${lista.length ? `
    <div class="campo" style="margin:10px 0 14px"><input id="rk-buscar" type="search" placeholder="Buscar jugador…" value="${escapar(estado.buscar)}" aria-label="Buscar jugador"></div>
    ${podio.length ? `<div class="podio">${podio.map((j, i) => `<div class="podio__lugar podio__lugar--${i + 1}">
      <span class="podio__medalla">${["🥇", "🥈", "🥉"][j.posicion - 1] || ""}</span><strong>${escapar(j.nombre)}</strong><span class="podio__pts">${j.puntos} pts</span>
      <span class="texto-suave">${j.torneos} torneo${j.torneos === 1 ? "" : "s"} · ${pct(j.efectividad)} efectividad</span></div>`).join("")}</div>` : ""}
    <div class="tabla-rk" role="table" aria-label="Ranking ${escapar(titulo)}">
      <div class="tabla-rk__fila tabla-rk__cab" role="row"><span>#</span><span>Jugador</span><span>Pts</span><span title="Partidos jugados / ganados">PJ/PG</span><span title="Partidos ganados sobre jugados">Efect.</span></div>
      ${filtrada.map((j) => `<details class="tabla-rk__item"><summary class="tabla-rk__fila" role="row">
          <span class="tabla-rk__pos ${j.posicion && j.posicion <= 3 && j.puntos ? "tabla-rk__pos--podio" : ""}">${j.posicion ?? "–"}</span>
          <span class="tabla-rk__nombre">${escapar(j.nombre)}${j.mejor ? `<small>Mejor: ${NOMBRE_INSTANCIA[j.mejor]}</small>` : ""}</span>
          <span class="tabla-rk__pts">${j.puntos}</span><span>${j.pj}/${j.pg}</span><span>${pct(j.efectividad)}</span></summary>
        <div class="tabla-rk__detalle">${buscarFicha(estado.jugadores, j.nombre) ? `<button type="button" class="btn btn--fantasma btn--chico tabla-rk__perfil" data-perfil="${escapar(j.nombre)}">👤 Ver perfil</button>` : ""}${j.detalle.length ? j.detalle.map((d) => `<div><span>${escapar(d.torneo)}</span><span>${NOMBRE_INSTANCIA[d.instancia]} · <b>+${d.puntos}</b></span></div>`).join("") : `<span class="texto-suave">${j.pj ? "Todavía sin puntos: jugó partidos de torneos que no terminaron." : "Anotado en la categoría. Suma puntos desde su primer torneo."}</span>`}</div>
      </details>`).join("") || `<div class="vacio">No hay jugadores con ese nombre.</div>`}
    </div>` : `<div class="tarjeta vacio rk-vacio"><span class="rk-vacio__ico" aria-hidden="true">🏆</span>
      <strong>Todavía no hay puntos en ${escapar(titulo)}</strong>
      <span class="texto-suave">El ranking de esta categoría arranca con su primer torneo. ¡Anotate en el próximo!</span>
      <a class="btn btn--primario" href="torneos.html">Ver torneos</a></div>`}` : `<div class="tarjeta vacio">Elegí una categoría.</div>`}
    ${explicacion()}`;
  enlazarVistas();
  $(".rk-grupos").onclick = (e) => {
    const b = e.target.closest("[data-grupo]");
    if (!b || b.dataset.grupo === estado.grupo) return;
    estado.grupo = b.dataset.grupo;
    const cats = delGrupo(estado.grupo);
    estado.categoria = [...cats].sort((a, b2) => total(b2) - total(a))[0] || null;
    if (estado.categoria && !total(estado.categoria)) estado.categoria = cats[0];
    actualizarUrl();
    pintar();
  };
  $("#rk-cats").onclick = (e) => {
    const b = e.target.closest("[data-cat]");
    if (!b) return;
    estado.categoria = b.dataset.cat;
    actualizarUrl();
    pintar();
  };
  cont.querySelector(".tabla-rk")?.addEventListener("click", (e) => {
    const b = e.target.closest("[data-perfil]");
    const j = b && buscarFicha(estado.jugadores, b.dataset.perfil);
    if (j) verPerfil(j);
  });
  const input = $("#rk-buscar");
  if (input) input.oninput = () => {
    estado.buscar = input.value;
    const pos = input.selectionStart;
    pintar();
    const nuevo = $("#rk-buscar");
    nuevo.focus();
    nuevo.setSelectionRange(pos, pos);
  };
}

function actualizarUrl() {
  if (estado.vista === "jugadores") return history.replaceState(null, "", "ranking.html?vista=jugadores");
  history.replaceState(null, "", estado.categoria ? `ranking.html?cat=${encodeURIComponent(estado.categoria)}` : "ranking.html");
}

/* ---------- Ranking / Jugadores ---------- */
function vistas() {
  return `<div class="rk-vistas segmentado" role="tablist" aria-label="Ver">
    <button type="button" role="tab" data-vista="ranking" aria-pressed="${estado.vista === "ranking"}" aria-selected="${estado.vista === "ranking"}">🏆 Ranking</button>
    <button type="button" role="tab" data-vista="jugadores" aria-pressed="${estado.vista === "jugadores"}" aria-selected="${estado.vista === "jugadores"}">👥 Jugadores${estado.jugadores.length ? ` <small>${estado.jugadores.length}</small>` : ""}</button></div>`;
}
function enlazarVistas() {
  cont.querySelector(".rk-vistas").onclick = (e) => {
    const b = e.target.closest("[data-vista]");
    if (!b || b.dataset.vista === estado.vista) return;
    estado.vista = b.dataset.vista;
    actualizarUrl();
    pintar();
  };
}

function pintarJugadores() {
  const activos = estado.jugadores.filter((j) => j.activo !== false);
  const q = estado.buscarJ.trim().toLowerCase();
  const lista = activos.filter((j) => (estado.rama === "todos" || (j.categorias || []).some((c) => grupoDe(c) === estado.rama))
    && (!q || nombreJugador(j).toLowerCase().includes(q) || `${j.apellido} ${j.nombre}`.toLowerCase().includes(q)));
  const puntosDe = (j, c) => (estado.datos[c] || []).find((x) => x.id === j.id)?.puntos || 0;
  const ramas = [["todos", "Todos"], ["C", "♂ Caballeros"], ["D", "♀ Damas"]];
  cont.innerHTML = `${vistas()}
    <div class="rk-jug-barra">
      <div class="rk-chips">${ramas.map(([k, n]) => `<button class="rk-chip${k === estado.rama ? " rk-chip--activa" : ""}" data-rama="${k}" aria-pressed="${k === estado.rama}">${n}</button>`).join("")}</div>
      <div class="campo" style="margin:0"><input id="rk-buscar-j" type="search" placeholder="Buscar jugador…" value="${escapar(estado.buscarJ)}" aria-label="Buscar jugador"></div>
    </div>
    ${activos.length ? `<p class="texto-suave rk-jug-total">${lista.length} jugador${lista.length === 1 ? "" : "es"}</p>
    <div class="rk-jugadores">${lista.map((j) => `<div class="rk-jug" data-jug="${escapar(j.id)}" role="button" tabindex="0" aria-label="Ver perfil de ${escapar(nombreJugador(j))}">
        <span class="rk-jug__av" aria-hidden="true">${urlImagenSegura(j.foto_url) ? `<img src="${escapar(urlImagenSegura(j.foto_url))}" alt="" loading="lazy">` : escapar(((j.nombre || "")[0] || "") + ((j.apellido || "")[0] || "")).toUpperCase()}</span>
        <span class="rk-jug__info"><strong>${escapar(nombreJugador(j))}${j.tiene_cuenta ? ` <span class="rk-jug__ok" title="Tiene cuenta en la web">✓</span>` : ""}</strong>
          <span class="rk-jug__cats">${(j.categorias || []).map((c) => `<a class="chip rk-jug__cat rk-jug__cat--${grupoDe(c)}" href="ranking.html?cat=${encodeURIComponent(c)}">${escapar(nombreLargo(c))}${puntosDe(j, c) ? ` · ${puntosDe(j, c)} pts` : ""}</a>`).join("") || `<span class="texto-suave">Sin categoría</span>`}</span></span>
      </div>`).join("") || `<div class="vacio">No hay jugadores con ese nombre.</div>`}</div>` : `<div class="tarjeta vacio">Todavía no hay jugadores cargados.</div>`}`;
  enlazarVistas();
  cont.querySelector(".rk-jug-barra .rk-chips").onclick = (e) => { const b = e.target.closest("[data-rama]"); if (b) { estado.rama = b.dataset.rama; pintar(); } };
  const input = $("#rk-buscar-j");
  input.oninput = () => { estado.buscarJ = input.value; const pos = input.selectionStart; pintar(); const n = $("#rk-buscar-j"); n.focus(); n.setSelectionRange(pos, pos); };
  const lj = cont.querySelector(".rk-jugadores");
  lj?.addEventListener("keydown", (e) => { if ((e.key === "Enter" || e.key === " ") && e.target.matches("[data-jug]")) { e.preventDefault(); e.target.click(); } });
  lj?.addEventListener("click", (e) => {
    const a = e.target.closest("a[href*='cat=']");
    if (!a) {
      const card = e.target.closest("[data-jug]");
      const j = card && estado.jugadores.find((x) => x.id === card.dataset.jug);
      if (j) verPerfil(j);
      return;
    }
    e.preventDefault();
    estado.vista = "ranking";
    estado.categoria = new URL(a.href).searchParams.get("cat");
    estado.grupo = grupoDe(estado.categoria);
    actualizarUrl();
    pintar();
    scrollTo({ top: 0, behavior: "smooth" });
  });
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
    </div>
    <p class="texto-suave" style="font-size:.9rem;margin-top:12px"><strong>Categorías:</strong> de 8ª (inicial) a 3ª (avanzada), por separado para Caballeros y Damas.
    <strong>Sumas:</strong> la pareja juega si la suma de sus dos categorías da el número de la Suma o más. Por ejemplo, en Suma 12 pueden jugar 7ª + 5ª o 6ª + 6ª. Cada Suma tiene su propio ranking.</p>
    </details>`;
}

function verPerfil(j) {
  history.replaceState(null, "", `ranking.html?vista=jugadores&j=${encodeURIComponent(j.id)}`);
  const m = abrirPerfilJugador(j, { ranking: estado.datos });
  const alCerrar = () => actualizarUrl();
  m.nodo.closest("dialog")?.addEventListener("close", alCerrar, { once: true });
}
