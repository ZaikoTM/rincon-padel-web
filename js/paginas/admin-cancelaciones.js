/**
 * Panel → Lluvia y cancelaciones (solo admin): días de lluvia y turnos que no se jugaron, por período.
 */
import { resumenCancelaciones } from "../servicios/cancelaciones.js";
import { htmlPeriodo, periodoInicial, tocarPeriodo } from "../componentes/filtroPeriodo.js";
import { esEvento, motivoDe, textoMotivo } from "../padel/cancelaciones.js";
import { nombreMes, rangoDe } from "../padel/periodos.js";
import { etiquetaDia, hoyAR, minutosAHora, sumarDias } from "../padel/tiempo.js";
import { cargando, escapar } from "../ui.js";
import { cartelError } from "../errores.js";

const st = periodoInicial("mes");
let pedido = 0, verTodos = false;
const MAX = 15;

export async function pestañaCancelaciones(panel) {
  panel.innerHTML = `<section class="cob"><h2 style="margin:0">Lluvia y cancelaciones</h2>
    <p class="texto-suave" style="margin:2px 0 0;font-size:.88rem">Cuenta el día del turno. Un día de lluvia cuenta una sola vez, aunque se suspendan varios turnos.</p>
    <div id="lc-filtro"></div><div id="lc-res"></div></section>`;
  const filtro = panel.querySelector("#lc-filtro"), res = panel.querySelector("#lc-res");
  const ver = async () => {
    const n = ++pedido;
    filtro.innerHTML = htmlPeriodo(st);
    cargando(res);
    try {
      const r = await resumenCancelaciones(rangoDe(st, hoyAR()));
      if (n !== pedido) return;
      res.innerHTML = pintar(r);
      res.onclick = (e) => { if (e.target.closest("[data-todos]")) { verTodos = true; res.innerHTML = pintar(r); } };
    } catch (e) {
      if (n === pedido) cartelError(res, e, { titulo: "No se pudieron cargar las cancelaciones", reintentar: ver });
    }
  };
  filtro.onclick = (e) => {
    const b = e.target.closest("button");
    if (b && tocarPeriodo(b, st) === "cambio") { verTodos = false; ver(); }
  };
  await ver();
}

const turnosTxt = (n) => `${n} ${n === 1 ? "turno" : "turnos"}`;
const horas = (h) => `${Math.round(h * 10) / 10} h`.replace(".", ",");

function pintar(r) {
  const stat = (valor, texto) => `<div class="stat"><div class="stat__valor">${valor}</div><div class="stat__etiqueta">${texto}</div></div>`;
  const max = Math.max(1, ...r.porMotivo.map((m) => m.cantidad));
  const motivos = r.porMotivo.filter((m) => m.id || m.cantidad);
  const lista = verTodos ? r.turnos : r.turnos.slice(0, MAX);
  return `<div class="stats">
      ${stat(r.diasLluvia.length, r.diasLluvia.length === 1 ? "Día de lluvia" : "Días de lluvia")}
      ${stat(r.porLluvia, `Suspendidos por lluvia${r.horasLluvia ? ` (${horas(r.horasLluvia)})` : ""}`)}
      ${stat(r.otros, "Cancelados por otros motivos")}
    </div>
    ${!r.total && !r.diasLluvia.length ? `<div class="aviso" style="margin-top:12px">No hay lluvia ni cancelaciones anotadas en este período. Se anotan desde la Agenda, con “No viene esta semana”, “Cancelar” o “Llovió”.</div>` : `
    <div class="cj-grilla">
      <div class="tarjeta"><h3>Por motivo</h3><div class="barras lc-barras">
        ${motivos.map((m) => `<div class="barras__fila"><span class="barras__et">${m.icono} ${m.texto}</span><span class="barras__pista"><span class="barras__barra" style="width:${(m.cantidad / max) * 100}%"></span></span><span class="barras__valor">${m.cantidad}</span></div>`).join("")}</div>
        ${r.porMotivo.at(-1).cantidad ? `<p class="cj-nota">A los que figuran sin motivo se les puede poner desde la Agenda, en el día del turno.</p>` : ""}</div>
      <div class="tarjeta"><h3>Días de lluvia</h3>
        ${r.diasLluvia.length ? `<div class="lista-datos">${r.diasLluvia.map((d) => `<div><span>${etiquetaDia(d.fecha)}</span><b>${d.turnos.length ? turnosTxt(d.turnos.length) : "sin suspender"}</b></div>`).join("")}</div>` : `<p class="cj-nota">Ninguno en este período.</p>`}</div>
      ${r.clientes.length ? `<div class="tarjeta"><h3>Quiénes cancelaron más</h3><div class="lista-datos">${r.clientes.map((c) => `<div><span>${escapar(c.nombre)}</span><b>${c.veces} ${c.veces === 1 ? "vez" : "veces"}</b></div>`).join("")}</div>
        <p class="cj-nota">Sin contar lluvia ni club cerrado. Los turnos sueltos marcados “No vino” se ven en Estadísticas.</p></div>` : ""}
    </div>
    ${r.evolucion.length > 1 ? `<div class="tarjeta" style="margin-top:10px"><h3 style="margin:0 0 6px">${r.porMes ? "Mes por mes" : "Semana por semana"}</h3><div class="cj-ancha"><table class="cj-tabla"><thead><tr><th></th><th>Días de lluvia</th><th>Por lluvia</th><th>Otros</th></tr></thead><tbody>
      ${r.evolucion.map((g) => `<tr><td>${r.porMes ? nombreMes(g.desde) : `${etiquetaDia(g.desde)} al ${etiquetaDia(sumarDias(g.desde, 6))}`}</td><td>${g.dias}</td><td>${g.lluvia}</td><td>${g.otros}</td></tr>`).join("")}</tbody></table></div></div>` : ""}
    ${r.total ? `<div class="tarjeta" style="margin-top:10px"><h3 style="margin:0 0 6px">Turno por turno</h3><div class="lista-datos lc-turnos">
      ${lista.map((c) => `<div><span>${escapar(c.nombre || "Sin nombre")}${c.clase || esEvento(c) ? ` <span class="chip">${c.clase ? "Clase" : c.tipo === "torneo" ? "Torneo" : "Evento"}</span>` : ""}<small>${etiquetaDia(c.fecha)}${c.hora == null ? "" : `, ${minutosAHora(c.hora)}`}</small></span><b>${motivoDe(c.motivo).icono} ${escapar(textoMotivo(c.motivo ? c : null))}</b></div>`).join("")}</div>
      ${r.turnos.length > lista.length ? `<button type="button" class="btn btn--fantasma btn--chico" data-todos>Ver los ${r.turnos.length}</button>` : ""}</div>` : ""}`}`;
}
