/** Panel → Reseñas: aprobar, rechazar, responder o borrar las reseñas de los jugadores. */
import { listarTodasAdmin, moderarResena, borrarResena, estrellasTexto, promedio } from "../servicios/resenas.js";
import { escapar, conBoton, toast, confirmar, cargando, modal } from "../ui.js";
import { cartelError } from "../errores.js";

const ESTADOS = { pendiente: "⏳ Pendiente", aprobada: "✅ Publicada", rechazada: "🚫 No publicada" };
const fecha = (iso) => new Date(iso).toLocaleDateString("es-AR", { day: "2-digit", month: "2-digit", year: "2-digit", timeZone: "America/Argentina/Buenos_Aires" });

export async function pestañaResenas(panel) {
  cargando(panel);
  try {
    const lista = await listarTodasAdmin();
    const pend = lista.filter((r) => r.estado === "pendiente").length;
    const pub = lista.filter((r) => r.estado === "aprobada");
    const p = promedio(pub);
    panel.innerHTML = `
      <section class="seccion" style="margin-top:0"><div class="seccion__titulo"><h2>Reseñas</h2><a class="btn btn--fantasma btn--chico" href="club.html#resenas" target="_blank" rel="noopener">Ver en la web →</a></div>
        <p class="texto-suave" style="margin-top:-6px;font-size:.88rem">Las reseñas que escriben los jugadores se publican en "El club" recién cuando las aprobás. ${p ? `Promedio publicado: <b>${p.toFixed(1).replace(".", ",")}</b> ★ (${pub.length}).` : ""}</p>
        ${pend ? `<div class="aviso">Tenés <b>${pend}</b> ${pend === 1 ? "reseña" : "reseñas"} para revisar.</div>` : ""}
        <div class="lista">${lista.length ? lista.map((r) => `
          <div class="item">
            <div class="item__principal">
              <span class="item__titulo">${escapar(r.nombre)} · <span style="color:#ffc53d">${estrellasTexto(r.estrellas)}</span> · <span class="estado">${ESTADOS[r.estado]}</span></span>
              <span class="item__sub">${escapar(r.texto)}</span>
              ${r.respuesta ? `<span class="item__sub">↪ Tu respuesta: ${escapar(r.respuesta)}</span>` : ""}
              <span class="item__sub">${fecha(r.creado_en)}${r.editado_en ? " · editada" : ""}</span>
            </div>
            <div class="item__acciones">
              ${r.estado !== "aprobada" ? `<button class="btn btn--primario btn--chico" data-a="aprobada" data-id="${r.id}">Publicar</button>` : ""}
              ${r.estado !== "rechazada" ? `<button class="btn btn--fantasma btn--chico" data-a="rechazada" data-id="${r.id}">No publicar</button>` : ""}
              <button class="btn btn--fantasma btn--chico" data-a="responder" data-id="${r.id}">💬 Responder</button>
              <button class="btn btn--fantasma btn--peligro-suave btn--chico" data-a="borrar" data-id="${r.id}">Borrar</button>
            </div>
          </div>`).join("") : `<div class="vacio">Todavía no hay reseñas. Aparecen acá cuando un jugador escribe una desde "El club".</div>`}</div>
      </section>`;
    panel.onclick = async (e) => {
      const b = e.target.closest("[data-a]");
      if (!b) return;
      const r = lista.find((x) => x.id === b.dataset.id);
      const a = b.dataset.a;
      if (a === "aprobada" || a === "rechazada") return conBoton(b, async () => { await moderarResena(r.id, { estado: a }); toast(a === "aprobada" ? "Reseña publicada." : "La reseña no se va a ver en la web."); pestañaResenas(panel); });
      if (a === "borrar") {
        if (await confirmar("¿Borrar esta reseña? No se puede deshacer.", { si: "Borrar", peligro: true })) conBoton(b, async () => { await borrarResena(r.id); toast("Reseña borrada."); pestañaResenas(panel); });
        return;
      }
      if (a === "responder") {
        const m = modal({
          titulo: "Responder reseña",
          contenido: `<form class="form" id="f-resp"><p class="texto-suave" style="margin-top:0">"${escapar(r.texto)}"</p>
            <div class="campo"><label for="rr">Tu respuesta (se ve debajo de la reseña)</label><textarea id="rr" rows="3" maxlength="500">${escapar(r.respuesta || "")}</textarea></div>
            <button class="btn btn--primario btn--bloque" type="submit">Guardar respuesta</button></form>`,
        });
        m.nodo.querySelector("#f-resp").onsubmit = (ev) => {
          ev.preventDefault();
          conBoton(ev.submitter, async () => { await moderarResena(r.id, { respuesta: m.nodo.querySelector("#rr").value.trim() || null }); m.cerrar(); toast("Respuesta guardada."); pestañaResenas(panel); });
        };
      }
    };
  } catch (e) {
    cartelError(panel, e, { titulo: "No pudimos cargar las reseñas", reintentar: () => pestañaResenas(panel) });
  }
}
