/**
 * Ventana chica para anotar a quién le transfirieron. Se elige con un toque o se escribe un nombre nuevo.
 */
import { llevaDestino, textoForma } from "../padel/pagos.js";
import { destinosConocidos, recordarDestino } from "../servicios/destinos.js";
import { escapar, modal, toast } from "../ui.js";

/** Devuelve el nombre, null si no lleva o no se quiso anotar, o undefined si se cerró sin elegir. */
export async function pedirDestino(formas) {
  const forma = [].concat(formas).find(llevaDestino);
  if (!forma) return null;
  const nombres = await destinosConocidos();
  return new Promise((listo) => {
    let elegido;
    const m = modal({
      titulo: `${textoForma(forma)}: ¿a quién?`,
      contenido: `<div class="cobro">
        ${nombres.length ? `<div class="cobro__formas">${nombres.slice(0, 8).map((n) => `<button type="button" class="cobro__forma" data-destino="${escapar(n)}">${escapar(n)}</button>`).join("")}</div>` : ""}
        <form class="ds-otro"><input id="ds-nombre" maxlength="40" autocomplete="off" aria-label="${nombres.length ? "Otro nombre" : "A quién le transfirieron"}" placeholder="${nombres.length ? "Otro nombre" : "Ej. Augusto"}"><button class="btn btn--primario" type="submit">Usar</button></form>
        <button type="button" class="btn btn--fantasma btn--bloque" data-nadie>Cobrar sin anotarlo</button></div>`,
      alCerrar: () => listo(elegido),
    });
    const usar = (n) => { elegido = n; if (n) recordarDestino(n); m.cerrar(); };
    const campo = m.nodo.querySelector("#ds-nombre");
    if (!nombres.length) campo.focus();
    m.nodo.onclick = (e) => {
      const b = e.target.closest("button");
      if (b?.dataset.destino) usar(b.dataset.destino);
      else if (b && "nadie" in b.dataset) usar(null);
    };
    m.nodo.querySelector("form").onsubmit = (e) => {
      e.preventDefault();
      const n = campo.value.trim().replace(/\s+/g, " ");
      if (!n) return toast("Escribí el nombre.", "error");
      usar(nombres.find((x) => x.toLowerCase() === n.toLowerCase()) || n);
    };
  });
}
