/**
 * Piezas visuales de las estadísticas de un jugador, compartidas por el perfil público
 * (Ranking → Jugadores) y Mi cuenta: tablero (efectividad, datos, rendimiento), logros, ascensos e historial.
 */
import { escapar } from "../ui.js";
import { nombreLargo } from "../padel/categorias.js";
import { NOMBRE_INSTANCIA } from "../padel/ranking.js";
import { fechaHoraTexto } from "../padel/mensajes.js";

const plural = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;
const pct = (a, b) => (a + b ? Math.round((a / (a + b)) * 100) : 0);

export function textoRacha(r) {
  if (!r) return "—";
  return `${r.cantidad} ${r.tipo === "ganados" ? (r.cantidad === 1 ? "ganado" : "ganados") : (r.cantidad === 1 ? "perdido" : "perdidos")}`;
}

/** Iniciales en el mismo orden en que se lee el nombre ("Duarte Valentin" → DV). */
export const inicialesDe = (nombre) => String(nombre || "").trim().split(/\s+/).slice(0, 2).map((x) => x[0] || "").join("").toUpperCase();

/** Efectividad: anillo con el porcentaje, ganados y perdidos, y los últimos 10 partidos. */
function htmlEfectividad(t) {
  const largo = 2 * Math.PI * 42;
  return `<section class="rj-tarjeta rj-efect">
    <div class="rj-anillo" role="img" aria-label="Efectividad ${t.efectividad}%: ${plural(t.pg, "ganado", "ganados")} y ${plural(t.pp, "perdido", "perdidos")}">
      <svg viewBox="0 0 100 100" aria-hidden="true"><circle class="rj-anillo__fondo" cx="50" cy="50" r="42"/>${t.pg ? `<circle class="rj-anillo__valor" cx="50" cy="50" r="42" stroke-dasharray="${((largo * t.efectividad) / 100).toFixed(1)} ${largo.toFixed(1)}"/>` : ""}</svg>
      <span aria-hidden="true"><strong>${t.efectividad}%</strong><small>efectividad</small></span>
    </div>
    <div class="rj-efect__txt">
      <p class="rj-gp"><span class="rj-gp__g"><b>${t.pg}</b> ${t.pg === 1 ? "ganado" : "ganados"}</span><span class="rj-gp__p"><b>${t.pp}</b> ${t.pp === 1 ? "perdido" : "perdidos"}</span></p>
      ${t.forma?.length ? `<div class="rj-forma"><small>${t.forma.length === 1 ? "Último partido" : `Últimos ${t.forma.length} partidos`}</small>
        <div class="stats-ultimos" role="group" aria-label="Últimos partidos, del más viejo al más nuevo">${t.forma.map((x) => `<span class="stats-ultimos__${x === "G" ? "g" : "p"}" title="${x === "G" ? "Ganado" : "Perdido"}">${x}</span>`).join("")}</div></div>` : ""}
      <p class="rj-racha">${t.racha?.tipo === "ganados" && t.racha.cantidad > 1 ? "🔥 " : ""}Racha actual: <b>${textoRacha(t.racha)}</b></p>
    </div>
  </section>`;
}

/** Cuatro datos: partidos, mejor racha, títulos y mejor resultado. */
function htmlDatos(t) {
  const dato = (icono, val, txt) => `<div class="rj-dato"><span class="rj-dato__ico" aria-hidden="true">${icono}</span><div><dd>${val}</dd><dt>${txt}</dt></div></div>`;
  const mejor = t.mejorResultado;
  return `<dl class="rj-datos">
    ${dato("🎾", t.pj, `${t.pj === 1 ? "partido" : "partidos"} en ${plural(t.torneos, "torneo", "torneos")}`)}
    ${dato("🔥", t.mejorRacha, "mejor racha ganando")}
    ${dato("🏆", t.titulos, `${t.titulos === 1 ? "título" : "títulos"} · ${plural(t.podios, "podio", "podios")}`)}
    ${mejor ? dato("🏅", escapar(NOMBRE_INSTANCIA[mejor.instancia] || mejor.instancia), "mejor resultado") : dato("🏅", t.puntos, "puntos de ranking")}
  </dl>`;
}

/** Rendimiento: una barra por cada parte del juego, y los detalles sueltos abajo. */
function htmlRendimiento(t) {
  const fila = (txt, g, p, ayuda = "") => (g + p ? `<li${ayuda ? ` title="${ayuda}"` : ""}><span class="rj-barra__txt">${txt}</span>
    <span class="rj-barra" aria-hidden="true"><span style="width:${pct(g, p)}%"></span></span>
    <span class="rj-barra__num"><b>${g}-${p}</b><small>${pct(g, p)}%</small></span></li>` : "");
  const chips = [
    t.remontadas ? `<span class="chip" title="Ganó después de perder el primer set">🔄 ${plural(t.remontadas, "remontada", "remontadas")}</span>` : "",
    t.dosACero ? `<span class="chip">${plural(t.dosACero, "ganado", "ganados")} 2-0</span>` : "",
  ].join("");
  return `<section class="rj-tarjeta"><h4>Rendimiento <small>ganados-perdidos</small></h4>
    <ul class="rj-barras">
      ${fila("Sets", t.setsG, t.setsP)}
      ${fila("Games", t.gamesG, t.gamesP, "Sin contar súper tie-breaks")}
      ${fila("Zonas", t.zona.pg, t.zona.pp, "Partidos en zonas")}
      ${fila("Llave", t.llave.pg, t.llave.pp, "Partidos en la llave")}
      ${fila("Finales", t.finalesG, t.finales - t.finalesG)}
      ${fila("Súper tie-break", t.tbG, t.tbP)}
    </ul>${chips ? `<div class="chips rj-chips">${chips}</div>` : ""}</section>`;
}

/** Compañeros y rivales: quién, cuántos partidos y cuántos ganó. */
function htmlGente(titulo, lista, verbo) {
  if (!lista.length) return "";
  return `<section class="rj-tarjeta"><h4>${titulo}</h4><ul class="rj-gente">${lista.map((x) => `<li>
    <span>${escapar(x.nombre)}</span><small>${verbo} <b>${x.ganados} de ${x.veces}</b></small></li>`).join("")}</ul></section>`;
}

/** Todo el resumen de torneos (perfil público y Mi cuenta): dos columnas si hay lugar, una en el celular. */
export function htmlTablero(t, arriba = "") {
  return `<div class="rj-cols">
    <div class="rj-col">${arriba}${t.pj ? htmlEfectividad(t) : ""}${htmlDatos(t)}${htmlGente("Compañeros", t.companeros, "ganados")}</div>
    ${t.pj ? `<div class="rj-col">${htmlRendimiento(t)}${htmlGente("Rivales", t.rivales, "ganados")}</div>` : ""}
  </div>`;
}

/** Logros: los conseguidos primero; los que faltan, apagados con su progreso. */
export function htmlLogros(logros, { mostrarPendientes = true } = {}) {
  const hechos = logros.filter((l) => l.logrado);
  const faltan = logros.filter((l) => !l.logrado);
  const item = (l) => `<li class="logro${l.logrado ? " logro--ok" : ""}" title="${escapar(l.detalle)}">
    <span class="logro__ico" aria-hidden="true">${l.icono}</span>
    <span class="logro__txt"><strong>${escapar(l.nombre)}</strong><small>${escapar(l.detalle)}</small>
    ${!l.logrado && l.meta > 1 ? `<span class="logro__prog" aria-label="${l.actual} de ${l.meta}"><span style="width:${Math.round((l.actual / l.meta) * 100)}%"></span></span><small>${l.actual}/${l.meta}</small>` : ""}</span>
    <span class="sr-only">${l.logrado ? "Conseguido" : "Pendiente"}</span></li>`;
  return `<p class="texto-suave logros__cuenta">${hechos.length} de ${logros.length} logros</p>
    <ul class="logros">${hechos.map(item).join("")}${mostrarPendientes ? faltan.map(item).join("") : ""}</ul>`;
}

const fechaCorta = (iso) => (iso ? new Date(iso).toLocaleDateString("es-AR", { day: "numeric", month: "short", year: "numeric", timeZone: "America/Argentina/Buenos_Aires" }) : "");

/** Línea de tiempo de ascensos (y descensos) de categoría. */
export function htmlAscensos(ascensos) {
  if (!ascensos?.length) return "";
  return `<ol class="ascensos">${[...ascensos].sort((a, b) => (a.fecha < b.fecha ? 1 : -1)).map((a) => `
    <li class="ascensos__item ascensos__item--${a.tipo === "descenso" ? "baja" : "sube"}">
      <span aria-hidden="true">${a.tipo === "descenso" ? "⬇️" : "⬆️"}</span>
      <span><strong>${escapar(nombreLargo(a.de))} → ${escapar(nombreLargo(a.a))}</strong><small class="texto-suave">${escapar(fechaCorta(a.fecha))}</small></span>
    </li>`).join("")}</ol>`;
}

/** Un partido del historial: resultado, rival y los sets de cada uno. */
export function htmlPartido(p) {
  const cuando = p.inicio ? fechaHoraTexto(p.inicio) : "Horario a definir";
  return `
    <div class="pj ${p.jugado ? (p.gano ? "pj--g" : "pj--p") : ""}">
      <div class="pj__txt">
        <span class="pj__res">${p.jugado ? (p.gano ? "Ganado" : "Perdido") : "Por jugar"} · ${p.esFinal ? "🏆 " : ""}${escapar(p.instancia)}</span>
        <strong>vs ${escapar(p.rival)}</strong>
        <small>con ${escapar(p.companero)}${p.inicio || !p.jugado ? ` · ${escapar(cuando)}` : ""}</small>
        <small>${escapar(p.torneo)}</small>
      </div>
      ${p.jugado ? `<div class="pj__sets" role="img" aria-label="Sets: ${p.sets.map(([a, b]) => `${a} a ${b}`).join(", ")}">${p.sets.map(([a, b]) => `<span class="${Number(a) > Number(b) ? "pj__set--g" : ""}"><b>${a}</b><i>${b}</i></span>`).join("")}</div>` : ""}
    </div>`;
}

/** Lista de partidos con "Ver todos" (devuelve html; enlazar con enlazarVerTodos). */
export function htmlListaPartidos(partidos, id, max = 6) {
  if (!partidos.length) return "";
  return `<div class="pjs" id="${id}">${partidos.slice(0, max).map(htmlPartido).join("")}</div>
    ${partidos.length > max ? `<button class="btn btn--fantasma btn--chico" data-ver-todos="${id}" type="button" style="margin-top:10px">Ver los ${partidos.length} partidos</button>` : ""}`;
}
export function enlazarVerTodos(raiz, id, partidos) {
  const b = raiz.querySelector(`[data-ver-todos="${id}"]`);
  if (b) b.onclick = () => { raiz.querySelector(`#${id}`).innerHTML = partidos.map(htmlPartido).join(""); b.remove(); };
}
