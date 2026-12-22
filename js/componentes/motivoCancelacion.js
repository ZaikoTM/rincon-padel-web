/**
 * Ventanas de la Agenda para cuando un turno no se juega: elegir el motivo de uno, o suspender varios por lluvia.
 */
import * as Canc from "../servicios/cancelaciones.js";
import { MOTIVOS, motivoDe } from "../padel/cancelaciones.js";
import { etiquetaDia, formatoPesos, minutosAHora } from "../padel/tiempo.js";
import { mensajeAmigable } from "../errores.js";
import { conBoton, escapar, modal, toast } from "../ui.js";

const horario = (t) => `${minutosAHora(t.desde)} a ${minutosAHora(t.hasta)}`;
const SIN_MOTIVO = "Se liberó el turno, pero el motivo no se pudo guardar. Probá con “Poner motivo”.";
const casilla = (marcada) => `<label class="mc-check"><input type="checkbox" name="cerrar"${marcada ? " checked" : ""}><span>Cerrar el horario en la web<small>Nadie lo puede reservar. Sin tildar, queda libre para otra persona.</small></span></label>`;

/**
 * Elegir (o cambiar) el motivo de un turno.
 * @param {object} t  turno de la Agenda; `suspendido` si ya estaba dado de baja, `tomado` si otra persona ocupó el horario
 */
export function abrirMotivo(t, fecha, alGuardar) {
  const st = { motivo: t.baja?.motivo || null, tocoCierre: false };
  const m = modal({
    titulo: t.suspendido ? "Motivo" : t.fijo ? "No viene esta semana" : "Suspender turno",
    contenido: `<form class="form mc">
      <p class="mc-quien"><strong>${escapar(t.ref.nombre)}</strong><span>${etiquetaDia(fecha)}, ${horario(t)}</span></p>
      <p class="cobro__pregunta" id="mc-pregunta">¿Por qué no se juega?</p>
      <div class="cobro__formas" role="group" aria-labelledby="mc-pregunta">
        ${MOTIVOS.map((x) => `<button type="button" class="cobro__forma${x.id === "otro" ? " cobro__forma--mixto" : ""}" data-motivo="${x.id}" aria-pressed="${x.id === st.motivo}"><span aria-hidden="true">${x.icono}</span>${x.texto}</button>`).join("")}
      </div>
      <div class="campo"><label for="mc-detalle">Detalle (opcional)</label><input id="mc-detalle" name="detalle" maxlength="300" autocomplete="off" placeholder="Ej. avisó por WhatsApp a la mañana" value="${escapar(t.baja?.detalle || "")}"></div>
      ${t.tomado ? "" : casilla(t.cerrado)}
      <button class="btn btn--primario btn--bloque btn--grande" type="submit"${st.motivo ? "" : " disabled"}>${st.motivo ? "Guardar" : "Elegí el motivo"}</button>
    </form>`,
  });
  const f = m.nodo.querySelector("form"), enviar = f.querySelector("[type=submit]");
  if (f.cerrar) f.cerrar.onchange = () => { st.tocoCierre = true; };
  f.querySelector(".cobro__formas").onclick = (e) => {
    const b = e.target.closest("[data-motivo]");
    if (!b) return;
    st.motivo = b.dataset.motivo;
    f.querySelectorAll("[data-motivo]").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
    if (f.cerrar && !st.tocoCierre) f.cerrar.checked = !!motivoDe(st.motivo).cierra;
    enviar.disabled = false;
    enviar.textContent = t.suspendido ? "Guardar" : "Guardar: no viene";
  };
  f.onsubmit = (e) => {
    e.preventDefault();
    if (!st.motivo) return;
    const datos = { motivo: st.motivo, detalle: f.detalle.value.trim(), cerrar: !!f.cerrar?.checked };
    conBoton(enviar, async () => {
      const guardo = t.suspendido ? (await Canc.cambiarMotivo(t, fecha, datos), true) : await Canc.suspender(t, fecha, datos);
      m.cerrar();
      toast(guardo ? `Guardado: ${motivoDe(st.motivo).texto.toLowerCase()}.` : SIN_MOTIVO, guardo ? "ok" : "error", guardo ? 3500 : 7000);
      alGuardar();
    });
  };
}

/** Suspender por lluvia los turnos del día que se elijan. `ahora`: minuto actual si el día es hoy (lo que ya empezó no viene marcado). */
export function abrirLluvia({ fecha, turnos, ahora = null, alGuardar }) {
  const conSena = (t) => !t.fijo && t.ref.tipo !== "clase" && t.ref.sena_pagada;
  const nota = (t) => (conSena(t) ? `Pagó ${formatoPesos(t.ref.saldo_cobrado ? t.ref.precio_total : t.ref.sena)}. Si lo pasás a otro día, usá Editar en vez de suspenderlo.` : t.fijo ? (t.ref.tipo === "clase" ? "Clase fija" : "Turno fijo") : t.ref.tipo === "clase" ? "Clase" : "Reserva");
  const m = modal({
    titulo: "Suspender por lluvia",
    contenido: `<form class="form mc">
      <p class="texto-suave" style="margin:0">${etiquetaDia(fecha, true)}. Queda anotado como día de lluvia y se suspenden los turnos que marques.</p>
      ${turnos.length ? `<div class="mc-lista">${turnos.map((t, i) => `<label class="mc-check"><input type="checkbox" name="turno" value="${i}"${conSena(t) || (ahora !== null && t.desde <= ahora) ? "" : " checked"}><span><b>${horario(t)}</b> ${escapar(t.ref.nombre)}<small>${nota(t)}</small></span></label>`).join("")}</div>
      ${turnos.length > 1 ? `<button type="button" class="btn btn--fantasma btn--chico" data-todos></button>` : ""}
      ${casilla(true)}` : `<div class="vacio">No hay turnos para suspender este día.</div>`}
      <button class="btn btn--primario btn--bloque btn--grande" type="submit"></button>
    </form>`,
  });
  const f = m.nodo.querySelector("form"), enviar = f.querySelector("[type=submit]"), todos = f.querySelector("[data-todos]");
  const casillas = [...f.querySelectorAll("[name=turno]")];
  const elegidos = () => casillas.filter((c) => c.checked).map((c) => turnos[Number(c.value)]);
  const pintar = () => {
    const n = elegidos().length;
    enviar.textContent = n ? `Suspender ${n} ${n === 1 ? "turno" : "turnos"}` : "Anotar solo que llovió";
    if (todos) todos.textContent = n === turnos.length ? "Desmarcar todos" : "Marcar todos";
  };
  f.onchange = pintar;
  if (todos) todos.onclick = () => { const si = elegidos().length < turnos.length; casillas.forEach((c) => { c.checked = si; }); pintar(); };
  f.onsubmit = (e) => {
    e.preventDefault();
    conBoton(enviar, async () => {
      const r = await Canc.marcarLluvia(fecha, elegidos(), { cerrar: !!f.cerrar?.checked });
      m.cerrar();
      if (r.fallaron.length) toast(`No se pudo suspender: ${r.fallaron.map((x) => x.t.ref.nombre).join(", ")}. ${mensajeAmigable(r.fallaron[0].error)}`, "error", 8000);
      else if (r.sinMotivo) toast(SIN_MOTIVO, "error", 7000);
      else toast(r.listos ? `Día de lluvia: ${r.listos === 1 ? "1 turno suspendido" : `${r.listos} turnos suspendidos`}.` : "Anotado: día de lluvia.");
      alGuardar();
    });
  };
  pintar();
}
