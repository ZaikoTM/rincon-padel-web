/**
 * RINCÓN PÁDEL — componentes/elegirEjercicio.js
 * Elegir un ejercicio en mosaicos, con lo que más conviene primero. Lo usan Armar clase y Armar plan.
 */
import { modal } from "../ui.js";
import { TIPOS } from "../padel/ejercicios.js";
import { candidatos, motivo } from "../padel/armarClase.js";
import { mosaicoEjercicio } from "./ejercicio.js";

export function elegirEjercicio({ ejercicios, tipo, titulo, pedido, ya, nombreGolpe, alElegir }) {
  const m = modal({ titulo, contenido: `<div id="ar-elegir"></div>` });
  m.nodo.closest("dialog").classList.add("modal--ancho");
  const caja = m.nodo.querySelector("#ar-elegir");
  const dibujar = () => {
    const lista = candidatos(ejercicios, tipo, pedido, ya, false);
    caja.innerHTML = `<div class="mos-golpes"><div class="chips">${Object.entries(TIPOS).map(([k, t]) => `<button type="button" class="chip-btn" data-tipo="${k}" aria-pressed="${k === tipo}">${t.nombre}</button>`).join("")}</div></div>
      <p class="texto-suave ar-nota">Primero, los que más le convienen.</p>
      ${lista.length ? `<div class="mos">${lista.map((e) => mosaicoEjercicio(e, [e.nivel, motivo(e, { ...pedido, nombreGolpe }) || (e.golpe ? nombreGolpe(e.golpe) : "")].filter(Boolean).join(" · "))).join("")}</div>` : `<p class="texto-suave">No hay más ejercicios de este tipo.</p>`}`;
  };
  caja.onclick = (e) => {
    const b = e.target.closest("button");
    if (b?.dataset.tipo) { tipo = b.dataset.tipo; return dibujar(); }
    if (b?.dataset.ejercicio) { m.cerrar(); alElegir(b.dataset.ejercicio, tipo); }
  };
  dibujar();
}
