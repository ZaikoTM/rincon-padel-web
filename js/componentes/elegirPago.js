/**
 * Ventana "¿Cómo te pagó?": un toque para una sola forma, o "Combinado" para repartir el monto.
 * Si hubo transferencia, además pregunta a quién. No guarda nada: devuelve lo elegido.
 */
import { FORMAS_PAGO, repartirMonto } from "../padel/pagos.js";
import { pedirDestino } from "./elegirDestino.js";
import { formatoPesos } from "../padel/tiempo.js";
import { escapar, modal, toast } from "../ui.js";

/**
 * @param combinado false cuando se cobran varias clases juntas: no se sabría qué parte es de cada una.
 * @param corrige   true si ya estaba cobrada: suma "Todavía no lo cobré".
 * @returns {Promise<{pagos: object, destino: string|null} | "sin_cobrar" | undefined>} undefined si cerró sin elegir.
 */
export function pedirPagoClase({ monto, quien = "", pagos = null, corrige = false, combinado = true }) {
  const reparto = repartirMonto(monto, pagos);
  const formas = Object.keys(reparto);
  const mixto = combinado && formas.length > 1;
  return new Promise((resolve) => {
    let listo = false;
    const m = modal({
      titulo: corrige ? "Forma de pago" : "Cobrar",
      alCerrar: () => { if (!listo) resolve(undefined); },
      contenido: `<div class="cobro">
        <p class="cobro__monto"><strong>${formatoPesos(monto)}</strong><span>${escapar(quien)}</span></p>
        <p class="cobro__pregunta" id="pago-pregunta">¿Cómo te pagó?</p>
        <div class="cobro__formas" role="group" aria-labelledby="pago-pregunta">
          ${FORMAS_PAGO.map((f) => `<button type="button" class="cobro__forma" data-forma="${f.id}" aria-pressed="${!mixto && formas[0] === f.id}"><span aria-hidden="true">${f.icono}</span>${f.texto}</button>`).join("")}
          ${combinado ? `<button type="button" class="cobro__forma cobro__forma--mixto" data-mixto aria-expanded="${mixto}" aria-pressed="${mixto}"><span aria-hidden="true">➗</span>Combinado (dos formas o más)</button>` : ""}
        </div>
        <form class="form cobro__mixto" ${mixto ? "" : "hidden"}>
          ${FORMAS_PAGO.map((f) => `<div class="campo cobro__fila"><label for="pago-${f.id}">${f.texto}</label><input id="pago-${f.id}" name="${f.id}" type="number" inputmode="numeric" min="0" step="1" placeholder="0" value="${mixto ? reparto[f.id] || "" : ""}"></div>`).join("")}
          <p class="cobro__falta" role="status"></p>
          <button class="btn btn--primario btn--bloque" type="submit">Listo</button>
        </form>
        ${corrige ? `<button type="button" class="btn btn--fantasma btn--chico btn--peligro-suave" data-deshacer>Todavía no lo cobré</button>` : ""}
      </div>`,
    });
    const n = m.nodo, form = n.querySelector("form");
    const terminar = (valor) => { if (listo) return; listo = true; m.cerrar(); resolve(valor); };
    const elegir = async (elegidos) => {
      try {
        const destino = await pedirDestino(Object.keys(elegidos));
        if (destino !== undefined) terminar({ pagos: elegidos, destino });
      } catch (e) {
        console.warn("[pago]", e);
        toast("No se pudo abrir la lista de cuentas. Probá de nuevo.", "error");
      }
    };
    const montos = () => Object.fromEntries(FORMAS_PAGO.map((f) => [f.id, Number(form.elements[f.id].value) || 0]).filter(([, v]) => v > 0));
    const revisar = () => {
      const dif = monto - Object.values(montos()).reduce((s, v) => s + v, 0);
      form.querySelector(".cobro__falta").textContent = dif === 0 ? "✓ Suma justo." : dif > 0 ? `Faltan ${formatoPesos(dif)}.` : `Sobran ${formatoPesos(-dif)}.`;
      form.querySelector("[type=submit]").disabled = dif !== 0;
    };
    n.querySelectorAll("[data-forma]").forEach((b) => { b.onclick = () => elegir({ [b.dataset.forma]: monto }); });
    const bMixto = n.querySelector("[data-mixto]");
    if (bMixto) bMixto.onclick = () => {
      form.hidden = !form.hidden;
      bMixto.setAttribute("aria-expanded", String(!form.hidden));
      if (!form.hidden) form.elements.efectivo.focus();
    };
    form.oninput = revisar;
    form.onsubmit = (e) => { e.preventDefault(); elegir(montos()); };
    if (corrige) n.querySelector("[data-deshacer]").onclick = () => terminar("sin_cobrar");
    revisar();
  });
}
