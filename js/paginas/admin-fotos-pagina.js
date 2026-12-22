/**
 * Panel → Club e Instagram → Fotos de la página: cambiar la foto de portada y las de "La cancha" del inicio.
 * Si no hay ninguna subida, el inicio usa las de siempre (js/config.js e index.html).
 */
import { listarPublicaciones, fotosDeLaPagina, guardarFotoPagina, borrarPublicacion, MAX_FOTOS_CANCHA } from "../servicios/club.js";
import { subirFotoPagina } from "../servicios/archivos.js";
import { recortarFoto } from "../componentes/recortarFoto.js";
import { escapar, conBoton, toast, confirmar } from "../ui.js";

const ENCUADRE = {
  portada: { aspecto: 16 / 9, ancho: 1920, titulo: "Encuadrá la portada", textoListo: "Usar en la portada" },
  cancha: { aspecto: 4 / 3, ancho: 1920, titulo: "Encuadrá la foto", textoListo: "Usar esta foto" },
};
const boton = (lugar, texto) => `<label class="btn btn--primario btn--chico foto-pagina__subir">📷 ${texto}<input type="file" accept="image/*,.heic,.heif" data-lugar="${lugar}" class="sr-only"></label>`;

export function seccionFotosPagina(cont) {
  async function pintar() {
    const { portada, cancha } = fotosDeLaPagina(await listarPublicaciones());
    cont.innerHTML = `
      <h2>Fotos de la página</h2>
      <div class="foto-pagina tarjeta">
        <img src="${escapar(portada?.chica || "assets/fotos/hero-chica.webp")}" alt="Foto de portada actual">
        <div><h3>Portada del inicio</h3>
          <p class="texto-suave">Foto acostada (horizontal), de 1920 px de ancho o más. Dejá la cancha en el centro: en el celular se recortan los costados.</p>
          <div class="chips">${boton("portada", "Cambiar portada")}${portada ? `<button class="btn btn--fantasma btn--chico" type="button" data-volver="${portada.id}">Volver a la de siempre</button>` : ""}</div></div>
      </div>
      <div class="foto-pagina-cancha tarjeta">
        <h3>La cancha (${cancha.length} de ${MAX_FOTOS_CANCHA})</h3>
        <p class="texto-suave">Reemplazan a las fotos actuales de "La cancha" en el inicio. La última que subas se ve primera y más grande.</p>
        ${cancha.length ? `<div class="pubs-admin">${cancha.map((f) => `<div class="pub-admin"><button class="btn btn--fantasma btn--chico" type="button" data-volver="${f.id}" aria-label="Quitar foto">✕</button><img src="${escapar(f.chica)}" alt="Foto de la cancha"></div>`).join("")}</div>` : ""}
        <div class="chips">${cancha.length < MAX_FOTOS_CANCHA ? boton("cancha", "Subir foto de la cancha") : `<span class="texto-suave">Quitá una para subir otra.</span>`}</div>
      </div>
      <p class="texto-suave">La foto del Profe se cambia en <a href="#clases">Clases</a>, tocando Editar en su ficha.</p>`;
  }

  cont.onchange = async (e) => {
    const lugar = e.target.dataset.lugar;
    const archivo = e.target.files?.[0];
    if (!lugar || !archivo) return;
    e.target.value = "";
    try {
      const blob = await recortarFoto(archivo, ENCUADRE[lugar]);
      if (!blob) return;
      await guardarFotoPagina(lugar, await subirFotoPagina(blob, "pagina"));
      toast(lugar === "portada" ? "Portada cambiada." : "Foto agregada a La cancha.");
      await pintar();
    } catch (err) {
      console.warn(err);
      toast(err.message || "No se pudo subir la foto.", "error");
    }
  };
  cont.onclick = async (e) => {
    const b = e.target.closest("[data-volver]");
    if (!b || !(await confirmar("¿Quitar esta foto? En su lugar vuelve a verse la de siempre.", { si: "Quitar" }))) return;
    await conBoton(b, async () => { await borrarPublicacion(b.dataset.volver); toast("Foto quitada."); await pintar(); });
  };

  pintar().catch((err) => { console.warn(err); cont.innerHTML = `<h2>Fotos de la página</h2><div class="vacio">No se pudieron cargar las fotos.</div>`; });
}
