/**
 * Panel → Quiero jugar: moderación de los avisos de jugadores disponibles.
 * El admin ve todos (incluso los ocultos), los puede ocultar/mostrar o borrar.
 */
import { listarTodosAdmin, ocultarAviso, borrarAvisoAdmin, POSICIONES, BUSCA, nombreCategoria, vigente } from "../servicios/disponibles.js";
import { celularLegible } from "../auth.js";
import { etiquetaDia, minutosAHora } from "../padel/tiempo.js";
import { escapar, conBoton, toast, confirmar, cargando } from "../ui.js";
import { cartelError } from "../errores.js";

export async function pestañaDisponibles(panel) {
  cargando(panel);
  try {
    const lista = (await listarTodosAdmin()).sort((a, b) => (a.fecha === b.fecha ? a.desde - b.desde : a.fecha < b.fecha ? -1 : 1));
    const activos = lista.filter((a) => vigente(a));
    panel.innerHTML = `
      <section class="seccion" style="margin-top:0"><div class="seccion__titulo"><h2>Quiero jugar</h2><div class="chips"><button class="btn btn--primario btn--chico" type="button" id="ad-compartir">📲 Compartir en Instagram</button><a class="btn btn--fantasma btn--chico" href="disponibles.html" target="_blank" rel="noopener">Ver la página →</a></div></div>
        <p class="texto-suave" style="margin-top:-6px;font-size:.88rem">Avisos de jugadores que buscan con quién jugar. Se borran solos cuando pasa el horario. Si alguno es spam o tiene algo inapropiado, ocultalo o borralo.</p>
        <div class="lista">${activos.length ? activos.map((a) => `
          <div class="item ${a.oculto ? "item--apagado" : ""}">
            <div class="item__principal">
              <span class="item__titulo">${escapar(a.nombre)} · ${escapar(nombreCategoria(a.categoria))} · ${escapar(POSICIONES[a.posicion] || "")}${a.oculto ? ' <span class="estado">Oculto</span>' : ""}</span>
              <span class="item__sub">${escapar(etiquetaDia(a.fecha, true))} de ${minutosAHora(a.desde % 1440)} a ${minutosAHora(a.hasta % 1440)} · ${escapar(BUSCA[a.busca]?.corto || "")} · 📱 ${escapar(celularLegible(a.celular))}${a.nota ? ` · “${escapar(a.nota)}”` : ""}</span>
            </div>
            <div class="item__acciones">
              <button class="btn btn--fantasma btn--chico" data-ocultar="${a.id}" data-v="${a.oculto ? "0" : "1"}">${a.oculto ? "Mostrar" : "Ocultar"}</button>
              <button class="btn btn--peligro-suave btn--fantasma btn--chico" data-borrar="${a.id}">Borrar</button>
            </div>
          </div>`).join("") : `<div class="vacio">No hay avisos activos.</div>`}</div>
      </section>`;
    panel.onclick = async (e) => {
      if (e.target.closest("#ad-compartir")) return import("../componentes/compartirDisponibles.js").then((m) => m.abrirCompartirDisponibles());
      const o = e.target.closest("[data-ocultar]");
      if (o) return conBoton(o, async () => { await ocultarAviso(o.dataset.ocultar, o.dataset.v === "1"); toast(o.dataset.v === "1" ? "Aviso oculto." : "Aviso visible de nuevo."); pestañaDisponibles(panel); });
      const b = e.target.closest("[data-borrar]");
      if (b && (await confirmar("¿Borrar este aviso? No se puede deshacer.", { si: "Borrar", peligro: true }))) {
        conBoton(b, async () => { await borrarAvisoAdmin(b.dataset.borrar); toast("Aviso borrado."); pestañaDisponibles(panel); });
      }
    };
  } catch (e) {
    cartelError(panel, e, { titulo: "No pudimos cargar los avisos", reintentar: () => pestañaDisponibles(panel) });
  }
}
