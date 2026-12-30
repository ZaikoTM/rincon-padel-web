/**
 * Ventana para cobrar el saldo de un turno: se elige la forma de pago con un toque,
 * o "Mixto" para repartir el monto. También sirve para corregir un cobro ya cargado.
 */
import { FORMAS_PAGO, formasDelSaldo, montoSaldo, repartoSaldo } from "../padel/pagos.js";
import { pedirDestino } from "./elegirDestino.js";
import { actualizarReserva } from "../servicios/turnos.js";
import { borrarCobroFijo, guardarCobroFijo } from "../servicios/cobrosFijos.js";
import { comoTurno } from "../padel/cobrosFijos.js";
import { duracionTexto, etiquetaDia, formatoPesos } from "../padel/tiempo.js";
import { conBoton, escapar, modal, toast } from "../ui.js";

export const abrirCobrarSaldo = (reserva, alGuardar) => abrirCobro(reserva, alGuardar, {
  titulo: reserva.saldo_cobrado ? "Forma de pago del saldo" : "Cobrar el saldo", listo: "Saldo cobrado.", quien: escapar(reserva.nombre),
  // La columna del destino se toca solo si hace falta: anotar un cobro en efectivo no depende de ella.
  guardar: (pagos, destino) => actualizarReserva(reserva.id, { saldo_cobrado: true, saldo_pagos: pagos, ...(destino || reserva.saldo_destino ? { saldo_destino: destino } : {}) }),
  deshacer: () => actualizarReserva(reserva.id, { saldo_cobrado: false, saldo_pagos: null, ...(reserva.saldo_destino ? { saldo_destino: null } : {}) }),
});

/** Cobrar un turno fijo en una fecha: `t` es { fijo, fecha, desde, hasta, precio, tarifas, cobro }. El importe viene del precio del turno; con un toque se cambia por otra tarifa, o se escribe. */
export const abrirCobrarFijo = (t, alGuardar) => abrirCobro(t.cobro ? comoTurno(t.cobro) : { nombre: t.fijo.nombre, precio_total: t.precio }, alGuardar, {
  titulo: t.cobro ? "Cobro del turno fijo" : "Cobrar el turno fijo", listo: "Turno cobrado.", editable: true,
  importes: [...(t.fijo.precio ? [["Su precio", Number(t.fijo.precio)]] : []), ...t.tarifas.map((d) => [duracionTexto(d.minutos), Number(d.precio)])],
  quien: `${escapar(t.fijo.nombre)} · ${etiquetaDia(t.fecha)}`,
  guardar: (pagos, destino, monto) => guardarCobroFijo(t, { monto, pagos, destino: destino || null }),
  deshacer: () => borrarCobroFijo(t.cobro.id),
});

function abrirCobro(reserva, alGuardar, op) {
  let saldo = montoSaldo(reserva);
  const corrige = !!reserva.saldo_cobrado;
  const formas = corrige ? formasDelSaldo(reserva) : [];
  const mixto = formas.length > 1;
  const reparto = mixto ? repartoSaldo(reserva) : {};
  const m = modal({
    titulo: op.titulo,
    contenido: `<div class="cobro">
      <p class="cobro__monto"><strong>${formatoPesos(saldo)}</strong><span>${op.quien}</span></p>
      ${op.editable ? `<div class="rk-chips" role="group" aria-label="Tarifas">${op.importes.map(([texto, x]) => `<button type="button" class="rk-chip" data-importe="${x}">${texto} · ${formatoPesos(x)}</button>`).join("")}</div>
      <div class="campo cobro__fila cobro__importe"><label for="cobro-importe">Importe (podés poner otro)</label><input id="cobro-importe" type="number" inputmode="numeric" min="1" step="1" value="${saldo || ""}"></div>` : ""}
      <p class="cobro__pregunta" id="cobro-pregunta">¿Cómo te pagó?</p>
      <div class="cobro__formas" role="group" aria-labelledby="cobro-pregunta">
        ${FORMAS_PAGO.map((f) => `<button type="button" class="cobro__forma" data-forma="${f.id}" aria-pressed="${!mixto && formas[0] === f.id}"><span aria-hidden="true">${f.icono}</span>${f.texto}</button>`).join("")}
        <button type="button" class="cobro__forma cobro__forma--mixto" data-mixto aria-expanded="${mixto}" aria-pressed="${mixto}"><span aria-hidden="true">➗</span>Mixto (dos formas o más)</button>
      </div>
      <form class="form cobro__mixto" ${mixto ? "" : "hidden"}>
        ${FORMAS_PAGO.map((f) => `<div class="campo cobro__fila"><label for="cobro-${f.id}">${f.texto}</label><input id="cobro-${f.id}" name="${f.id}" type="number" inputmode="numeric" min="0" step="1" placeholder="0" value="${reparto[f.id] || ""}"></div>`).join("")}
        <p class="cobro__falta" role="status"></p>
        <button class="btn btn--primario btn--bloque" type="submit">Guardar</button>
      </form>
      ${corrige ? `<button type="button" class="btn btn--fantasma btn--chico btn--peligro-suave" data-deshacer>Todavía no lo cobré</button>` : ""}
    </div>`,
  });
  const n = m.nodo;
  const form = n.querySelector("form");
  const montos = () => Object.fromEntries(FORMAS_PAGO.map((f) => [f.id, Number(form.elements[f.id].value) || 0]).filter(([, v]) => v > 0));

  const revisar = () => {
    const dif = saldo - Object.values(montos()).reduce((s, v) => s + v, 0);
    form.querySelector(".cobro__falta").textContent = dif === 0 ? `✓ Suma justo ${op.editable ? "el importe" : "el saldo"}.` : dif > 0 ? `Faltan ${formatoPesos(dif)}.` : `Sobran ${formatoPesos(-dif)}.`;
    form.querySelector("[type=submit]").disabled = dif !== 0 || saldo <= 0;
    n.querySelectorAll("[data-forma]").forEach((b) => { b.disabled = op.editable && saldo <= 0; });
  };
  const guardar = (boton, hacer, aviso) => conBoton(boton, async () => {
    await hacer();
    m.cerrar();
    toast(aviso);
    alGuardar();
  });

  /** Guarda el cobro; si hubo transferencia, primero pregunta a quién. */
  const cobrar = async (boton, pagos) => {
    const destino = await pedirDestino(Object.keys(pagos));
    if (destino === undefined) return;
    guardar(boton, () => op.guardar(pagos, destino, saldo), corrige ? (op.editable ? "Cobro guardado." : "Forma de pago guardada.") : op.listo);
  };
  n.querySelectorAll("[data-forma]").forEach((b) => { b.onclick = () => cobrar(b, { [b.dataset.forma]: saldo }); });
  n.querySelector("[data-mixto]").onclick = (e) => {
    form.hidden = !form.hidden;
    e.currentTarget.setAttribute("aria-expanded", String(!form.hidden));
    if (!form.hidden) form.elements.efectivo.focus();
  };
  form.oninput = revisar;
  const importe = n.querySelector("#cobro-importe");
  const marcarImporte = () => n.querySelectorAll("[data-importe]").forEach((b) => { const si = Number(b.dataset.importe) === saldo; b.classList.toggle("rk-chip--activa", si); b.setAttribute("aria-pressed", String(si)); });
  n.querySelectorAll("[data-importe]").forEach((b) => { b.onclick = () => { importe.value = b.dataset.importe; importe.oninput(); }; });
  marcarImporte();
  if (importe) importe.oninput = () => {
    saldo = Math.max(0, Math.round(Number(importe.value) || 0));
    n.querySelector(".cobro__monto strong").textContent = formatoPesos(saldo);
    marcarImporte();
    revisar();
  };
  form.onsubmit = (e) => {
    e.preventDefault();
    cobrar(e.submitter || form.querySelector("[type=submit]"), montos());
  };
  const deshacer = n.querySelector("[data-deshacer]");
  if (deshacer) deshacer.onclick = () => guardar(deshacer, op.deshacer, `Listo, el ${op.editable ? "turno" : "saldo"} vuelve a figurar por cobrar.`);
  revisar();
}
