/**
 * RINCÓN PÁDEL — componentes/repaso.js
 * "Para repasar" (solo Panel): lo que quedó flojo la última vez. Se ve en la ficha y al armar una clase.
 */
import { escapar } from "../ui.js";

export function bloqueRepaso(r, nombreGolpe, extra = "") {
  const fecha = (f) => new Date(f + "T12:00:00-03:00").toLocaleDateString("es-AR", { day: "numeric", month: "short", timeZone: "America/Argentina/Buenos_Aires" });
  return `<div class="ar-repaso"><h4>⚠ Para repasar</h4>
    ${r.ejercicios.length || r.golpes.length ? `<div class="chips">${r.ejercicios.slice(0, 5).map((x) => `<button type="button" class="ar-flojo" data-ejercicio="${escapar(x.ejercicio.id)}" data-detalle="" title="Semana del ${fecha(x.semana)}">${escapar(x.ejercicio.nombre)} <b>${x.puntaje ? `${x.puntaje}/10` : "sin hacer"}</b></button>`).join("")}${r.golpes.slice(0, 5).map((g) => `<span class="ar-flojo" title="Semana del ${fecha(g.semana)}">${escapar(nombreGolpe(g.golpe))} <b>${g.puntaje}/10</b></span>`).join("")}</div>` : ""}
    ${r.mejorar ? `<p><b>A mejorar:</b> ${escapar(r.mejorar)}</p>` : ""}${extra}</div>`;
}
