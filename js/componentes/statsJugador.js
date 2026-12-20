/**
 * Piezas visuales de las estadísticas de un jugador, compartidas por el perfil público
 * (Ranking → Jugadores) y Mi cuenta: resumen, forma, desglose, logros, ascensos e historial.
 */
import { escapar } from "../ui.js";
import { nombreLargo } from "../padel/categorias.js";
import { fechaHoraTexto } from "../padel/mensajes.js";

const caja = (tit, val, sub = "") => `<div class="stat-jugador"><dt>${tit}</dt><dd>${val}</dd>${sub ? `<small>${sub}</small>` : ""}</div>`;
const plural = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;

export function textoRacha(r) {
  if (!r) return "—";
  return `${r.cantidad} ${r.tipo === "ganados" ? (r.cantidad === 1 ? "ganado" : "ganados") : (r.cantidad === 1 ? "perdido" : "perdidos")}`;
}

/** Cajas principales: partidos, victorias, derrotas, efectividad, rachas, títulos. */
export function htmlResumen(t, { puntos = true } = {}) {
  return `<dl class="stats-jugador">
    ${caja("Partidos", t.pj, plural(t.torneos, "torneo", "torneos"))}
    ${caja("Victorias", t.pg)}
    ${caja("Derrotas", t.pp)}
    ${caja("Efectividad", `${t.efectividad}%`)}
    ${caja("Racha actual", textoRacha(t.racha))}
    ${caja("Mejor racha", t.mejorRacha, t.mejorRacha === 1 ? "ganado" : "ganados seguidos")}
    ${caja("Títulos", t.titulos, t.podios ? plural(t.podios, "podio", "podios") : "")}
    ${puntos ? caja("Puntos ranking", t.puntos) : caja("Sets", `${t.setsG}-${t.setsP}`)}
  </dl>
  ${t.pj ? `<div class="barra-gp" role="img" aria-label="${t.pg} ganados y ${t.pp} perdidos">
    <span class="barra-gp__g" style="width:${t.efectividad}%"></span></div>
  <div class="barra-gp__leyenda"><span>${plural(t.pg, "ganado", "ganados")}</span><span>${plural(t.pp, "perdido", "perdidos")}</span></div>` : ""}`;
}

/** Últimos 10 partidos, del más viejo al más nuevo. */
export function htmlForma(t) {
  if (!t.forma?.length) return "";
  return `<div class="stats-ultimos" aria-label="Últimos partidos, del más viejo al más nuevo">Forma: ${t.forma
    .map((x) => `<span class="stats-ultimos__${x === "G" ? "g" : "p"}" title="${x === "G" ? "Ganado" : "Perdido"}">${x}</span>`).join("")}</div>`;
}

/** Desglose en chips: zonas, llave, finales, sets, tie-breaks, remontadas. */
export function htmlDesglose(t) {
  if (!t.pj) return "";
  const chip = (txt, tit = "") => `<span class="chip"${tit ? ` title="${tit}"` : ""}>${txt}</span>`;
  return `<div class="chips stats-desglose">
    ${t.zona.pj ? chip(`Zonas <b>${t.zona.pg}-${t.zona.pp}</b>`, "Ganados-perdidos en zonas") : ""}
    ${t.llave.pj ? chip(`Llave <b>${t.llave.pg}-${t.llave.pp}</b>`, "Ganados-perdidos en la llave") : ""}
    ${t.finales ? chip(`Finales <b>${t.finalesG}/${t.finales}</b>`, "Finales ganadas / jugadas") : ""}
    ${chip(`Sets <b>${t.setsG}-${t.setsP}</b> · ${t.efectividadSets}%`)}
    ${t.gamesG + t.gamesP ? chip(`Games <b>${t.gamesG}-${t.gamesP}</b>`, "Sin contar súper tie-breaks") : ""}
    ${t.tbG + t.tbP ? chip(`Súper tie-break <b>${t.tbG}-${t.tbP}</b>`) : ""}
    ${t.remontadas ? chip(`🔄 ${plural(t.remontadas, "remontada", "remontadas")}`, "Ganó después de perder el primer set") : ""}
    ${t.dosACero ? chip(`${plural(t.dosACero, "ganado", "ganados")} 2-0`) : ""}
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

/** Un partido del historial. */
export function htmlPartido(p) {
  const cuando = p.inicio ? fechaHoraTexto(p.inicio) : "Horario a definir";
  const res = p.jugado
    ? `<span class="resultado-chip ${p.gano ? "resultado-chip--g" : "resultado-chip--p"}" aria-label="${p.gano ? "Ganado" : "Perdido"}">${p.gano ? "G" : "P"}</span><span class="sets">${p.sets.map(([a, b]) => `${a}-${b}`).join(" ")}</span>`
    : `<span class="estado">${escapar(cuando)}</span>`;
  return `
    <div class="item">
      <div class="item__principal">
        <span class="item__titulo">vs ${escapar(p.rival)}</span>
        <span class="item__sub">${p.esFinal ? "🏆 " : ""}${escapar(p.torneo)} · ${escapar(p.instancia)} · con ${escapar(p.companero)}${p.jugado && p.inicio ? ` · ${escapar(cuando)}` : ""}</span>
      </div>
      <div class="item__acciones">${res}</div>
    </div>`;
}

/** Lista de partidos con "Ver todos" (devuelve html; enlazar con enlazarVerTodos). */
export function htmlListaPartidos(partidos, id, max = 6) {
  if (!partidos.length) return "";
  return `<div class="lista" id="${id}">${partidos.slice(0, max).map(htmlPartido).join("")}</div>
    ${partidos.length > max ? `<button class="btn btn--fantasma btn--chico" data-ver-todos="${id}" type="button" style="margin-top:10px">Ver los ${partidos.length} partidos</button>` : ""}`;
}
export function enlazarVerTodos(raiz, id, partidos) {
  const b = raiz.querySelector(`[data-ver-todos="${id}"]`);
  if (b) b.onclick = () => { raiz.querySelector(`#${id}`).innerHTML = partidos.map(htmlPartido).join(""); b.remove(); };
}
