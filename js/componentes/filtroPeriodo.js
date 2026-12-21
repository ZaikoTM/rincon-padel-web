/**
 * Filtro por período para las pantallas de plata: botones de período, flechas y fechas a mano.
 */
import { INICIO_COBROS, MODOS, rangoDe } from "../padel/periodos.js";
import { hoyAR } from "../padel/tiempo.js";
import { escapar, toast } from "../ui.js";

export const periodoInicial = (modo) => ({ modo, ancla: hoyAR(), desde: INICIO_COBROS, hasta: hoyAR() });

export function htmlPeriodo(st) {
  const r = rangoDe(st, hoyAR());
  const flecha = (a, dir, texto) => `<button type="button" class="btn btn--fantasma btn--chico" data-ancla="${a || ""}" aria-label="${texto}"${a ? "" : " disabled"}>${dir}</button>`;
  return `<div class="periodo">
    <div class="rk-chips" role="group" aria-label="Período">${MODOS.map(([k, t]) => `<button type="button" class="rk-chip${k === st.modo ? " rk-chip--activa" : ""}" data-periodo="${k}" aria-pressed="${k === st.modo}">${t}</button>`).join("")}</div>
    ${st.modo === "rango" ? `<div class="filtros-est__fechas periodo__fechas"><input type="date" data-fecha="desde" value="${st.desde}" min="${INICIO_COBROS}" aria-label="Desde"><span>a</span><input type="date" data-fecha="hasta" value="${st.hasta}" min="${INICIO_COBROS}" aria-label="Hasta"><button type="button" class="btn btn--primario btn--chico" data-ver-rango>Ver</button></div>`
    : `<div class="cob-nav">${r.siguiente ? flecha(r.anterior, "←", "Anterior") : ""}<b>${escapar(r.texto)}</b>${r.siguiente ? flecha(r.siguiente, "→", "Siguiente") : ""}</div>`}
  </div>`;
}

/** Atiende un botón del filtro y actualiza `st`. Devuelve "cambio", "nada" (era del filtro, sin cambios) o null si no era del filtro. */
export function tocarPeriodo(b, st) {
  const d = b.dataset;
  if (d.periodo) { st.modo = d.periodo; st.ancla = hoyAR(); return "cambio"; }
  if (d.ancla) { st.ancla = d.ancla; return "cambio"; }
  if ("verRango" in d) {
    const [desde, hasta] = ["desde", "hasta"].map((k) => b.parentElement.querySelector(`[data-fecha="${k}"]`).value);
    if (!desde || !hasta || desde > hasta) { toast("Revisá las fechas: “desde” tiene que ser antes que “hasta”.", "error"); return "nada"; }
    if (desde < INICIO_COBROS) { toast(`Los números empiezan el ${INICIO_COBROS.split("-").reverse().join("/")}.`, "error"); return "nada"; }
    Object.assign(st, { desde, hasta });
    return "cambio";
  }
  return null;
}
