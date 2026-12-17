/** Tarjeta "Avisame de novedades": push con permiso (torneos nuevos, horarios liberados, eventos). */
import { estadoNovedades, activarNovedades, desactivarNovedades } from "../push.js";
import { conBoton, toast } from "../ui.js";
import { esDemo } from "../datos/index.js";

const TEXTOS = {
  activo: { t: "🔔 Avisos activados", s: "Te avisamos de torneos nuevos, horarios que se liberan y eventos del club.", b: "Desactivar", cls: "btn--fantasma" },
  inactivo: { t: "🔔 ¿Querés enterarte primero?", s: "Activá los avisos y te llega al celu cuando abre un torneo, se libera un horario o hay un evento. Sin cuenta y los podés sacar cuando quieras.", b: "Activar avisos", cls: "btn--primario" },
  "instalar-ios": { t: "🔔 Avisos en iPhone", s: "Para recibir avisos en iPhone primero instalá la app: Compartir → Agregar a inicio. Después activalos desde ahí.", b: "Cómo instalar", cls: "btn--secundario", instalar: true },
};

export async function montarNovedades(nodo) {
  if (esDemo) return;
  let estado;
  try { estado = await estadoNovedades(); } catch { return; }
  if (!TEXTOS[estado]) return; // bloqueado o navegador sin soporte: no molestar
  const x = TEXTOS[estado];
  nodo.innerHTML = `<div class="novedades tarjeta ${estado === "activo" ? "novedades--activo" : ""}">
    <div><strong>${x.t}</strong><span>${x.s}</span></div>
    <button type="button" class="btn ${x.cls} btn--chico" ${x.instalar ? "data-instalar" : ""}>${x.b}</button></div>`;
  if (x.instalar) return;
  nodo.querySelector("button").onclick = (e) => conBoton(e.currentTarget, async () => {
    if (estado === "activo") { await desactivarNovedades(); toast("Listo, no te vamos a mandar más avisos."); }
    else { await activarNovedades(); toast("¡Avisos activados!"); }
    montarNovedades(nodo);
  });
}
