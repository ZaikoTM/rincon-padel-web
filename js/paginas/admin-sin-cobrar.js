/**
 * Panel → Estadísticas → "Sin marcar como cobrado": los turnos que suman ese número, para cobrarlos o corregirlos ahí mismo.
 */
import { calcularEstadisticas } from "../servicios/estadisticas.js";
import { actualizarReserva, cancelarReserva, obtenerReglas } from "../servicios/turnos.js";
import { abrirCobrarFijo, abrirCobrarSaldo } from "../componentes/cobrarSaldo.js";
import { abrirMotivo } from "../componentes/motivoCancelacion.js";
import { duracionTexto, etiquetaDia, formatoPesos, hoyAR, minutosAHora, minutosDesde } from "../padel/tiempo.js";
import { celularLegible } from "../auth.js";
import { cargando, conBoton, confirmar, escapar, toast } from "../ui.js";
import { cartelError } from "../errores.js";

const fechaCorta = (f) => f.split("-").reverse().slice(0, 2).join("/");
const cuantos = (n) => `${n} ${n === 1 ? "turno" : "turnos"}`;

/** `op`: { desde, hasta, volver(), editar(reserva, alGuardar), verDia(fecha) } */
export async function mostrarSinCobrar(panel, op) {
  panel.innerHTML = `<section>
    <button type="button" class="btn btn--fantasma btn--chico" id="sc-volver">← Estadísticas</button>
    <div class="sc-titulo"><div><h2>Turnos sin cobrar</h2><p class="texto-suave">Del ${fechaCorta(op.desde)} al ${fechaCorta(op.hasta)}</p></div><div id="sc-total" class="sc-total" role="status"></div></div>
    <div id="sc-lista"></div></section>`;
  panel.querySelector("#sc-volver").onclick = op.volver;
  const cont = panel.querySelector("#sc-lista");
  let lista = [], tarifas = [];

  const ver = async (silencioso = false) => {
    if (!silencioso) cargando(cont);
    try {
      const [e, reglas] = await Promise.all([calcularEstadisticas(op.desde, op.hasta), obtenerReglas()]);
      if (!cont.isConnected) return;
      lista = e.sinCobrar;
      tarifas = reglas.duraciones;
      panel.querySelector("#sc-total").innerHTML = lista.length ? `<strong>${formatoPesos(e.ingresos.pendiente)}</strong><span>${cuantos(lista.length)}</span>` : "";
      cont.innerHTML = pintar(lista);
    } catch (e) {
      if (cont.isConnected) cartelError(cont, e, { titulo: "No pudimos cargar los turnos sin cobrar", reintentar: () => ver() });
    }
  };
  const actualizar = () => ver(true);

  cont.onclick = async (e) => {
    const b = e.target.closest("button[data-sc]");
    if (!b) return;
    if (b.dataset.sc === "dia") return op.verDia(b.dataset.fecha);
    const t = lista[b.closest("[data-i]").dataset.i], r = t.ref;
    if (b.dataset.sc === "cobrar") return t.tipo === "fijo" ? abrirCobrarFijo({ ...t, fijo: r, precio: t.monto, tarifas, cobro: null }, actualizar) : abrirCobrarSaldo(r, actualizar);
    if (b.dataset.sc === "editar") return op.editar(r, actualizar);
    if (b.dataset.sc === "no-viene") return abrirMotivo({ ...t, fijo: true }, t.fecha, actualizar);
    const eliminar = b.dataset.sc === "eliminar";
    if (!(await confirmar(eliminar ? `¿Eliminar el turno de ${r.nombre}? El horario queda libre.` : `¿Marcar que ${r.nombre} no se presentó? La seña no se devuelve.`, eliminar ? { si: "Eliminar", peligro: true } : undefined))) return;
    if (!(await conBoton(b, async () => { await (eliminar ? cancelarReserva(r, true) : actualizarReserva(r.id, { estado: "ausente" })); return true; }))) return;
    toast(eliminar ? "Turno eliminado." : "Anotado: no vino.");
    actualizar();
  };
  await ver();
}

function pintar(lista) {
  if (!lista.length) return `<div class="tarjeta vacio"><strong>✓ No queda nada sin cobrar en estas fechas.</strong></div>`;
  const dias = new Map();
  lista.forEach((t, i) => dias.set(t.fecha, [...(dias.get(t.fecha) || []), { ...t, i }]));
  return [...dias].map(([fecha, turnos]) => `<div class="sc-dia"><h3>${etiquetaDia(fecha, true)}</h3><button type="button" class="btn btn--fantasma btn--chico" data-sc="dia" data-fecha="${fecha}">Ver en la Agenda</button></div>
    <div class="ag-lista">${turnos.map(item).join("")}</div>`).join("")
    + `<p class="cj-nota">Los turnos cuentan desde el 21/12 y los turnos fijos, desde el 29/12. Las clases y la cantina se cobran en su sección.</p>`;
}

function item(t) {
  const r = t.ref, fijo = t.tipo === "fijo";
  const falta = t.fecha > hoyAR() || minutosDesde(t.fecha, new Date().toISOString()) < t.desde;
  const boton = (accion, texto, clase) => `<button type="button" class="btn btn--${clase} btn--chico" data-sc="${accion}">${texto}</button>`;
  return `<article class="ag-item ag-item--${fijo ? "fijo" : "confirmada"}" data-i="${t.i}">
    <div class="ag-hora"><strong>${minutosAHora(t.desde)}</strong><span>${minutosAHora(t.hasta)}</span><small>${duracionTexto(t.hasta - t.desde)}</small></div>
    <div class="ag-cuerpo">
      <div class="ag-cabeza"><h3>${escapar(r.nombre)}</h3><strong class="sc-monto">${formatoPesos(t.monto)}</strong></div>
      <div class="ag-datos"><span>${fijo ? "Turno fijo" : r.canal === "admin" ? "Manual" : "Web"}</span>${falta ? "<span>Todavía no se jugó</span>" : ""}
        ${!fijo && r.sena_pagada ? `<span class="ag-plata ag-plata--ok">Seña ${formatoPesos(r.sena)} ✓</span>` : ""}
        ${r.celular ? `<a class="ag-wsp" href="https://wa.me/${escapar(r.celular)}" target="_blank" rel="noopener">WhatsApp ${celularLegible(r.celular)}</a>` : ""}</div>
      ${r.notas ? `<p class="ag-nota">📝 ${escapar(r.notas)}</p>` : ""}
      <div class="ag-acciones">${boton("cobrar", "Marcar cobrado", "primario")}${fijo ? boton("no-viene", "No vino", "fantasma") : boton("editar", "Editar", "secundario") + boton("ausente", "No vino", "fantasma") + boton("eliminar", "Eliminar", "fantasma btn--peligro-suave")}</div>
    </div></article>`;
}
