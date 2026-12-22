/**
 * Ventana para cancelar un evento o torneo con su motivo, cambiar el motivo, y botón de deshacer.
 * Se usa en la Agenda, Bloqueos, Eventos y en la gestión de cada torneo.
 */
import * as Ev from "../servicios/cancelarEventos.js";
import { diaDeTurno } from "../servicios/turnos.js";
import { MOTIVOS_EVENTO, esEvento, motivoDe, nombreMotivo, textoMotivo } from "../padel/cancelaciones.js";
import { etiquetaDia, formatoPesos, minutosAHora, minutosDesde } from "../padel/tiempo.js";
import { conBoton, confirmar, escapar, modal, toast } from "../ui.js";

const horario = (b) => { const f = diaDeTurno(b.inicio); return `${etiquetaDia(f)}, ${minutosAHora(minutosDesde(f, b.inicio))} a ${minutosAHora(minutosDesde(f, b.fin))}`; };
const formas = (elegido) => `<div class="cobro__formas" role="group" aria-labelledby="ce-pregunta">
  ${MOTIVOS_EVENTO.map((x) => `<button type="button" class="cobro__forma${x.id === "otro" ? " cobro__forma--mixto" : ""}" data-motivo="${x.id}" aria-pressed="${x.id === elegido}"><span aria-hidden="true">${x.icono}</span>${nombreMotivo(x.id, "evento")}</button>`).join("")}</div>`;
const campoDetalle = (valor = "") => `<div class="campo"><label for="ce-detalle">Detalle (opcional, solo lo ves vos)</label><input id="ce-detalle" name="detalle" maxlength="300" autocomplete="off" placeholder="Ej. se pasa para el sábado" value="${escapar(valor)}"></div>`;

/** Conecta los motivos y el envío; `textoBoton(st)` es lo que dice el botón una vez elegido. */
function conectar(m, st, textoBoton, guardar) {
  const f = m.nodo.querySelector("form"), enviar = f.querySelector("[type=submit]");
  const pintar = () => { enviar.disabled = !st.motivo; enviar.textContent = st.motivo ? textoBoton(st) : "Elegí el motivo"; };
  f.querySelector(".cobro__formas").onclick = (e) => {
    const b = e.target.closest("[data-motivo]");
    if (!b) return;
    st.motivo = b.dataset.motivo;
    f.querySelectorAll("[data-motivo]").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
    pintar();
  };
  f.onchange = () => { if (f.alcance) st.soloHorario = f.alcance.value === "horario"; pintar(); };
  f.onsubmit = (e) => {
    e.preventDefault();
    if (st.motivo) conBoton(enviar, () => guardar({ motivo: st.motivo, detalle: f.detalle.value.trim(), soloHorario: st.soloHorario }));
  };
  pintar();
}

/** @param {object} o  lo que devuelve objetivoDeBloqueo / objetivoDeTorneo / objetivoDeEvento. `entero`: no ofrecer "solo este horario". */
export async function abrirCancelarEvento(o, alGuardar) {
  const insc = o.torneo ? await Ev.inscriptosDe(o.torneo) : null;
  const elegir = !!o.torneo && !o.entero;
  const st = { motivo: null, soloHorario: false };
  const cosa = o.torneo ? "torneo" : "evento";
  const m = modal({
    titulo: `Cancelar ${cosa}`,
    contenido: `<form class="form mc">
      <p class="mc-quien"><strong>${escapar(o.nombre)}</strong>${o.bloqueos.length ? o.bloqueos.map((b) => `<span>${horario(b)}</span>`).join("") : `<span>${etiquetaDia(o.fecha)}</span>`}</p>
      ${elegir ? `<label class="mc-check"><input type="radio" name="alcance" value="torneo" checked><span>Cancelar todo el torneo<small>Se liberan todos los horarios que le quedan.</small></span></label>
      <label class="mc-check"><input type="radio" name="alcance" value="horario"><span>Liberar solo este horario<small>El torneo sigue en pie en los otros días.</small></span></label>` : ""}
      ${o.torneo && !insc ? `<div class="aviso aviso--info">No se pudieron consultar los inscriptos. No se borra ninguno.</div>` : ""}
      ${insc?.parejas ? `<div class="aviso aviso--info"><span>Hay <strong>${insc.parejas} ${insc.parejas === 1 ? "pareja anotada" : "parejas anotadas"}</strong>${insc.cobrado ? ` y <strong>${formatoPesos(insc.cobrado)}</strong> cobrados` : ""}. No se borra nada: quedan en el torneo con sus pagos. La web no les avisa, acordate de escribirles.</span></div>` : ""}
      <p class="cobro__pregunta" id="ce-pregunta">¿Por qué se cancela?</p>
      ${formas(null)}
      ${campoDetalle()}
      <p class="texto-suave" style="margin:0;font-size:.88rem">${o.bloqueos.length ? "El horario queda libre en Turnos y deja" : "Deja"} de verse en la web. Lo podés deshacer.</p>
      <button class="btn btn--primario btn--bloque btn--grande" type="submit"></button>
    </form>`,
  });
  conectar(m, st, () => (st.soloHorario ? "Liberar este horario" : `Cancelar el ${cosa}`), async (datos) => {
    await Ev.cancelarEvento(o, datos);
    m.cerrar();
    toast(datos.soloHorario ? "Horario liberado. El torneo sigue en pie." : `${o.torneo ? "Torneo" : "Evento"} cancelado: ${nombreMotivo(datos.motivo, "evento").toLowerCase()}.${o.bloqueos.length ? " El horario quedó libre." : ""}`, "ok", 5000);
    alGuardar();
  });
}

/** Cambiar el motivo de algo ya cancelado. `c` es su fila de cancelaciones. */
export function abrirMotivoEvento(c, alGuardar) {
  const m = modal({
    titulo: "Motivo",
    contenido: `<form class="form mc"><p class="mc-quien"><strong>${escapar(c.nombre)}</strong><span>${etiquetaDia(c.fecha)}</span></p>
      <p class="cobro__pregunta" id="ce-pregunta">¿Por qué se canceló?</p>${formas(c.motivo)}${campoDetalle(c.detalle)}
      <button class="btn btn--primario btn--bloque btn--grande" type="submit"></button></form>`,
  });
  conectar(m, { motivo: c.motivo }, () => "Guardar", async (datos) => { await Ev.cambiarMotivoEvento(c, datos); m.cerrar(); toast("Motivo guardado."); alGuardar(); });
}

/** Un torneo que además se eliminó ya no puede volver. */
export const puedeDeshacer = (c) => esEvento(c) && !(c.tipo === "torneo" && !c.torneo_id);

/** Deshacer: si alguien tomó el horario mientras tanto, lo dice y pregunta. */
export function deshacerEvento(boton, c, alGuardar) {
  return conBoton(boton, async () => {
    const cruces = await Ev.crucesAlDeshacer(c);
    if (cruces.length) {
      const lista = cruces.map((x) => `${x.nombre || "un turno"} (${etiquetaDia(x.fecha)}, ${minutosAHora(x.desde)} a ${minutosAHora(x.hasta)})`).join(", ");
      if (!(await confirmar(`El horario se cruza con ${lista}. Esos turnos no se borran. ¿Volver a marcar ocupado igual?`, { si: "Volver igual" }))) return;
    }
    await Ev.deshacerCancelacion(c);
    toast(`${c.tipo === "torneo" ? "El torneo" : "El evento"} vuelve a estar en pie.`);
    alGuardar();
  });
}

/** Motivo y botones de algo cancelado, para las listas del panel. */
export const htmlCancelado = (c) => `<span class="ag-motivo">${motivoDe(c.motivo).icono} ${escapar(textoMotivo(c))}</span>`;
export const botonesCancelado = (c) => `<button type="button" class="btn btn--secundario btn--chico" data-ce-motivo="${c.id}">Cambiar motivo</button>${puedeDeshacer(c) ? `<button type="button" class="btn btn--fantasma btn--chico" data-ce-deshacer="${c.id}">Deshacer</button>` : ""}`;
/** Devuelve true si el botón era de esto. */
export function escucharCancelado(b, filas, alGuardar) {
  const c = filas.find((x) => x.id === (b.dataset.ceMotivo || b.dataset.ceDeshacer));
  if (!c) return false;
  if (b.dataset.ceMotivo) abrirMotivoEvento(c, alGuardar); else deshacerEvento(b, c, alGuardar);
  return true;
}
