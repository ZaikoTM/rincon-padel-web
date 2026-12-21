/**
 * Ventana para cobrar el saldo de un turno: se elige la forma de pago con un toque,
 * o "Mixto" para repartir el monto. También sirve para corregir un cobro ya cargado.
 */
import { FORMAS_PAGO, formasDelSaldo, montoSaldo, repartoSaldo } from "../padel/pagos.js";
import { actualizarReserva } from "../servicios/turnos.js";
import { formatoPesos } from "../padel/tiempo.js";
import { conBoton, escapar, modal, toast } from "../ui.js";

export function abrirCobrarSaldo(reserva, alGuardar) {
  const saldo = montoSaldo(reserva);
  const corrige = !!reserva.saldo_cobrado;
  const formas = corrige ? formasDelSaldo(reserva) : [];
  const mixto = formas.length > 1;
  const reparto = mixto ? repartoSaldo(reserva) : {};
  const m = modal({
    titulo: corrige ? "Forma de pago del saldo" : "Cobrar el saldo",
    contenido: `<div class="cobro">
      <p class="cobro__monto"><strong>${formatoPesos(saldo)}</strong><span>${escapar(reserva.nombre)}</span></p>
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
    form.querySelector(".cobro__falta").textContent = dif === 0 ? "✓ Suma justo el saldo." : dif > 0 ? `Faltan ${formatoPesos(dif)}.` : `Sobran ${formatoPesos(-dif)}.`;
    form.querySelector("[type=submit]").disabled = dif !== 0;
  };
  const guardar = (boton, cambios, aviso) => conBoton(boton, async () => {
    await actualizarReserva(reserva.id, cambios);
    m.cerrar();
    toast(aviso);
    alGuardar();
  });

  n.querySelectorAll("[data-forma]").forEach((b) => {
    b.onclick = () => guardar(b, { saldo_cobrado: true, saldo_pagos: { [b.dataset.forma]: saldo } }, corrige ? "Forma de pago guardada." : "Saldo cobrado.");
  });
  n.querySelector("[data-mixto]").onclick = (e) => {
    form.hidden = !form.hidden;
    e.currentTarget.setAttribute("aria-expanded", String(!form.hidden));
    if (!form.hidden) form.elements.efectivo.focus();
  };
  form.oninput = revisar;
  form.onsubmit = (e) => {
    e.preventDefault();
    guardar(e.submitter || form.querySelector("[type=submit]"), { saldo_cobrado: true, saldo_pagos: montos() }, corrige ? "Forma de pago guardada." : "Saldo cobrado.");
  };
  const deshacer = n.querySelector("[data-deshacer]");
  if (deshacer) deshacer.onclick = () => guardar(deshacer, { saldo_cobrado: false, saldo_pagos: null }, "Listo, el saldo vuelve a figurar por cobrar.");
  revisar();
}
