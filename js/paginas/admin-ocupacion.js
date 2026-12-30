/**
 * Panel → Ocupación (solo admin): qué horas se llenan, cuáles quedan muertas, qué se perdió y cuánto rinde cada hora.
 * No muestra nombres de clientes.
 */
import { datosOcupacion } from "../servicios/ocupacion.js";
import { APERTURA, CIERRE, resumirOcupacion } from "../padel/ocupacion.js";
import { htmlPeriodo, periodoInicial, tocarPeriodo } from "../componentes/filtroPeriodo.js";
import { rangoDe } from "../padel/periodos.js";
import { etiquetaDia, formatoPesos, hoyAR, minutosAHora } from "../padel/tiempo.js";
import { cargando } from "../ui.js";
import { cartelError } from "../errores.js";

const st = periodoInicial("mes");
let conClases = true, pedido = 0;

const DIAS = ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"];
const ORDEN = [1, 2, 3, 4, 5, 6, 0];
const pct = (x) => (x === null ? "–" : `${Math.round(x * 100)} %`);
const horas = (h) => `${(Math.round(h * 10) / 10).toLocaleString("es-AR")} h`;
const plural = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;
const deHasta = (a, b) => `${minutosAHora(a)} a ${minutosAHora(b)}`;

export async function pestañaOcupacion(panel) {
  panel.innerHTML = `<section class="cob oc"><h2 style="margin:0">Ocupación</h2>
    <p class="texto-suave" style="margin:2px 0 0;font-size:.88rem">Cuánto se usa la cancha de 08:00 a 02:00, hasta este momento.</p>
    <div id="oc-filtro"></div><div id="oc-res"></div></section>`;
  const filtro = panel.querySelector("#oc-filtro"), res = panel.querySelector("#oc-res");
  let datos = null, rango = null, r = null;
  const chip = (si, texto) => `<button type="button" class="rk-chip${si === conClases ? " rk-chip--activa" : ""}" data-clases="${si ? 1 : 0}" aria-pressed="${si === conClases}">${texto}</button>`;
  const pintarFiltro = () => { filtro.innerHTML = `${htmlPeriodo(st)}<div class="rk-chips oc-clases" role="group" aria-label="Clases">${chip(true, "Con clases")}${chip(false, "Sin clases")}</div>`; };
  const pintarTodo = () => { r = resumirOcupacion(datos, rango, { clases: conClases }); res.innerHTML = pintar(r); };
  const ver = async () => {
    const n = ++pedido;
    datos = null;
    pintarFiltro();
    cargando(res);
    try {
      const pedidoRango = rangoDe(st, hoyAR()), nuevos = await datosOcupacion(pedidoRango);
      if (n !== pedido) return;
      datos = nuevos; rango = pedidoRango;
      pintarTodo();
    } catch (e) {
      if (n === pedido) cartelError(res, e, { titulo: "No se pudo cargar la ocupación", reintentar: ver });
    }
  };
  filtro.onclick = (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    if (b.dataset.clases) { conClases = b.dataset.clases === "1"; pintarFiltro(); if (datos) pintarTodo(); } else if (tocarPeriodo(b, st) === "cambio") ver();
  };
  res.onclick = (e) => {
    if (e.target.closest("[data-flyer]")) return import("../componentes/compartirReservas.js").then((m) => m.abrirCompartirReservas());
    const c = e.target.closest("[data-celda]");
    if (!c || !r) return;
    const [d, h] = c.dataset.celda.split("-").map(Number);
    res.querySelector(".oc-elegida")?.classList.remove("oc-elegida");
    c.classList.add("oc-elegida");
    res.querySelector("#oc-detalle").innerHTML = detalle(r, d, h);
  };
  await ver();
}

const desdeHora = (h) => APERTURA + h * 60;
function detalle(r, d, h) {
  const c = r.porHora[d][h], cuando = `<b>${DIAS[d]} de ${deHasta(desdeHora(h), desdeHora(h + 1))}</b>`;
  if (c.ocupacion === null) return `${cuando}: sin datos en este período.`;
  return `${cuando}: ${pct(c.ocupacion)} ocupado, ${horas(c.horas)} de ${horas(c.disponibles)}${c.tipos.length ? ` (${c.tipos.map((t) => `${t.texto.toLowerCase()} ${horas(t.horas)}`).join(", ")})` : ""}.`;
}

/** Barras de porcentaje: la barra llena es 100 %, así se comparan entre tarjetas. */
const barrasPct = (filas) => `<div class="barras oc-barras">${filas.map((f) => `<div class="barras__fila" title="${horas(f.horas)} ocupadas de ${horas(f.disponibles)}">
  <span class="barras__et">${f.texto}${f.ayuda ? `<small>${f.ayuda}</small>` : ""}</span><span class="barras__pista"><span class="barras__barra" style="width:${(f.ocupacion || 0) * 100}%"></span></span><span class="barras__valor">${pct(f.ocupacion)}</span></div>`).join("")}</div>`;

function mapa(r) {
  const columnas = Array.from({ length: (CIERRE - APERTURA) / 60 }, (_, i) => i);
  const celda = (d, h) => {
    const c = r.porHora[d][h], v = c.ocupacion;
    const paso = v === null ? "sin" : v === 0 ? 0 : Math.min(5, Math.ceil(v * 5));
    return `<td class="calor__c calor__c--${paso}" data-celda="${d}-${h}" title="${DIAS[d]} ${minutosAHora(desdeHora(h))}: ${pct(v)}"><span>${v === null ? "" : Math.round(v * 100)}</span></td>`;
  };
  return `<section class="tarjeta oc-mapa"><h3>Día por hora</h3>
    <p class="cj-nota" style="margin:0 0 10px">Porcentaje ocupado de cada hora. Cuanto más verde, más llena. Tocá un cuadrito para ver el detalle.</p>
    <div class="calor-envoltura" tabindex="0" role="region" aria-label="Ocupación por día y hora"><table class="calor"><thead><tr><th></th>${columnas.map((h) => `<th scope="col">${minutosAHora(desdeHora(h)).slice(0, 2)}</th>`).join("")}</tr></thead>
      <tbody>${ORDEN.map((d) => `<tr><th scope="row">${DIAS[d].slice(0, 3)}</th>${columnas.map((h) => celda(d, h)).join("")}</tr>`).join("")}</tbody></table></div>
    <div class="oc-pie"><div class="calor-leyenda"><span>Libre</span>${[0, 1, 2, 3, 4, 5].map((k) => `<i class="calor__c--${k}"></i>`).join("")}<span>Lleno</span></div><span class="oc-desliza">Deslizá para ver la noche →</span></div>
    <p class="oc-detalle" id="oc-detalle" aria-live="polite"></p></section>`;
}

function muertas(r) {
  const otras = r.vacias - r.muertas.filter((m) => m.ocupacion === 0).length;
  return `<section class="tarjeta"><h3>Las 5 franjas más muertas</h3>
    ${r.muertas.length ? `<ol class="oc-muertas">${r.muertas.map((m) => `<li><span><b>${DIAS[m.dia]}, ${deHasta(m.desde, m.hasta)}</b><small>${horas(m.libres)} libres de ${horas(m.disponibles)}</small></span><b>${pct(m.ocupacion)}</b></li>`).join("")}</ol>
    <p class="cj-nota">Son las candidatas a bajar el precio o promocionar. ${otras > 0 ? `Hay ${otras} más que estuvieron vacías: van primero las que están cerca de horarios con movimiento, que son más fáciles de llenar.` : "Se miran de a 2 horas."}</p>
    <button type="button" class="btn btn--fantasma btn--chico" data-flyer style="margin-top:10px">📲 Armar flyer de turnos</button>` : `<p class="cj-nota">No quedaron horas libres en este período.</p>`}</section>`;
}

function rendimiento(r) {
  const x = r.rendimiento;
  const fila = (texto, nota, d) => `<tr><td>${texto}${nota ? `<small>${nota}</small>` : ""}</td><td>${horas(d.horas)}</td><td>${formatoPesos(d.monto)}</td><td><b>${d.porHora === null ? "–" : formatoPesos(d.porHora)}</b></td></tr>`;
  const cantidad = (d) => plural(d.cantidad, "turno", "turnos");
  const usos = r.porTipo.filter((t) => ["eventos", "torneos"].includes(t.id) && t.horas);
  return `<section class="tarjeta oc-rinde"><h3>${conClases ? "Clases contra turnos" : "Cuánto rinde cada hora"}</h3>
    <div class="cj-ancha"><table class="cj-tabla"><thead><tr><th></th><th>Horas</th><th>Ingreso</th><th>Por hora</th></tr></thead><tbody>
      ${fila("Turnos sueltos", cantidad(x.turnos), x.turnos)}
      ${fila("Turnos fijos", `${cantidad(x.fijos)}, estimado`, x.fijos)}
      ${conClases ? `${fila("<b>Todos los turnos</b>", "", x.soloTurnos)}${fila("<b>Clases</b>", plural(x.clases.cantidad, "clase", "clases"), x.clases)}` : ""}
    </tbody><tfoot>${fila("Total", "", x.total)}</tfoot></table></div>
    <p class="cj-nota">Es lo que vale lo jugado, esté cobrado o no. Los fijos van a su precio o a la tarifa normal. Las horas son las del turno completo, también lo que pasa de las 02:00.${conClases ? ` En las clases es lo que pagan los alumnos, y el pack se reparte por clase.${x.clases.sinCobro ? ` Hay ${plural(x.clases.sinCobro, "clase", "clases")} sin cobro anotado: suman horas, pero no entran en el “por hora”.` : ""}` : ""}${usos.length ? ` ${usos.map((t) => `${t.texto}: ${horas(t.horas)}`).join(". ")}, sin contar plata.` : ""}</p></section>`;
}

function perdidos(r) {
  const p = r.perdidos;
  const filas = [...p.porMotivo.filter((m) => m.id || m.cantidad), { icono: "🚫", texto: "Faltazo", cantidad: p.faltazos }];
  const max = Math.max(1, ...filas.map((f) => f.cantidad));
  return `<section class="tarjeta"><h3>Turnos perdidos</h3><div class="barras lc-barras">
    ${filas.map((f) => `<div class="barras__fila"><span class="barras__et">${f.icono} ${f.texto}</span><span class="barras__pista"><span class="barras__barra" style="width:${(f.cantidad / max) * 100}%"></span></span><span class="barras__valor">${f.cantidad}</span></div>`).join("")}</div>
    <p class="cj-nota">“Faltazo” es una reserva marcada “No vino”.${p.sinAnotar ? ` Aparte, hay ${plural(p.sinAnotar, "reserva cancelada o eliminada", "reservas canceladas o eliminadas")} sin motivo anotado.` : ""} El detalle está en <a href="#cancelaciones">Lluvia y cancelaciones</a>.</p></section>`;
}

function lluvia(r) {
  const l = r.lluvia;
  const que = (d) => [d.turnos && plural(d.turnos, "turno", "turnos"), d.clases && plural(d.clases, "clase", "clases")].filter(Boolean).join(" y ") || "sin suspender";
  return `<section class="tarjeta"><h3>Días de lluvia</h3>
    ${l.dias.length ? `<div class="lista-datos oc-lluvia">${l.dias.map((d) => `<div><span>${etiquetaDia(d.fecha)}<small>${que(d)}</small></span><b>${d.monto ? formatoPesos(d.monto) : "–"}</b></div>`).join("")}
      <div><span><b>Total</b><small>${que(l)}</small></span><b>${formatoPesos(l.monto)}</b></div></div>
    <p class="cj-nota">Plata que se dejó de hacer, aproximada: lo que valían esos turnos. No suma clases ni eventos.</p>` : `<p class="cj-nota">Ninguno en este período.</p>`}</section>`;
}

function pintar(r) {
  if (!r.total.disponibles) return `<div class="aviso">Todavía no hay horas para contar en este período.</div>`;
  const stat = (valor, texto) => `<div class="stat"><div class="stat__valor">${valor}</div><div class="stat__etiqueta">${texto}</div></div>`;
  const maxTipo = Math.max(...r.porTipo.map((t) => t.horas), 0.1);
  return `${r.futuro ? `<div class="aviso" style="margin-bottom:10px">Este período todavía no empezó: se muestra lo que ya está reservado.</div>` : r.dias > 1 && r.dias < 14 ? `<div class="aviso" style="margin-bottom:10px">Son solo ${r.dias} días de datos. Tomalo como una primera impresión: con 3 o 4 semanas ya se ve la tendencia.</div>` : ""}
    <div class="stats oc-stats">
      ${stat(pct(r.total.ocupacion), "Ocupación")}
      ${stat(horas(r.total.horas), `Ocupadas de ${horas(r.total.disponibles)}`)}
      ${stat(r.rendimiento.total.porHora === null ? "–" : formatoPesos(r.rendimiento.total.porHora), "Ingreso por hora ocupada")}
      ${stat(r.perdidos.total, "Turnos perdidos")}
    </div>
    ${mapa(r)}
    ${rendimiento(r)}
    <div class="oc-columnas">
      <section class="tarjeta"><h3>Por franja</h3>${barrasPct(r.porFranja.map((f) => ({ ...f, ayuda: `${f.desde / 60} a ${(f.hasta / 60) % 24} h` })))}</section>
      <section class="tarjeta"><h3>Por día</h3>${barrasPct(ORDEN.map((d) => ({ ...r.porDia[d], texto: DIAS[d] })))}</section>
      ${muertas(r)}
      <section class="tarjeta"><h3>En qué se usó la cancha</h3><div class="barras oc-barras">${r.porTipo.map((t) => `<div class="barras__fila"><span class="barras__et">${t.texto}</span><span class="barras__pista"><span class="barras__barra" style="width:${(t.horas / maxTipo) * 100}%"></span></span><span class="barras__valor">${horas(t.horas)}</span></div>`).join("")}</div>
        <p class="cj-nota">${r.cerradas ? `Aparte, ${horas(r.cerradas)} cerradas por lluvia, feriado o bloqueo, que no cuentan como libres. ` : ""}${conClases ? "" : "Las horas de clase no cuentan ni como ocupadas ni como libres."}</p></section>
      ${perdidos(r)}
      ${lluvia(r)}
    </div>`;
}
