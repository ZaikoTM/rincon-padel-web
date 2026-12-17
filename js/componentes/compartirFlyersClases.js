/**
 * Página Clases → botón "Compartir flyer": elegís uno de los 3 flyers (clases, adultos, pack niños),
 * lo ves y lo compartís en tu historia (celu) o lo descargás (compu).
 */
import { dibujarFlyerClase, canvasABlob, MODELOS } from "./flyerClases.js";
import { listarPreciosClases } from "../servicios/preciosClases.js";
import { modal, toast } from "../ui.js";

const FOTO = {
  clases: { foto: "assets/fotos/cancha-2.webp", posicion: { x: 1, y: .5 } },
  adultos: { foto: "assets/fotos/cancha-1.webp", posicion: { x: 1, y: .5 } },
  ninos: { foto: "assets/fotos/clases-profe.webp", posicion: { x: .5, y: .5 } },
};
const ARCHIVO = { clases: "rincon-padel-clases.jpg", adultos: "rincon-padel-clases-adultos.jpg", ninos: "rincon-padel-pack-ninos.jpg" };

export async function abrirFlyersClases({ precios = [], profe = null } = {}) {
  if (!precios.length) precios = await listarPreciosClases().catch(() => []);
  const m = modal({
    titulo: "Compartí las clases",
    contenido: `<div class="ffp">
      <div class="chips ffp__modelos">${Object.entries(MODELOS).map(([k, t], i) => `<button type="button" class="chip-btn" data-modelo="${k}" aria-pressed="${i === 0}">${t}</button>`).join("")}</div>
      <div class="ffp__vista"><img alt="Flyer de clases" width="1080" height="1920"><span class="ff__cargando">Armando…</span></div>
      <div class="evento-acciones">
        <button type="button" class="btn btn--primario btn--chico" data-accion="compartir">📲 Compartir en Instagram</button>
        <button type="button" class="btn btn--secundario btn--chico" data-accion="descargar">⬇️ Descargar</button>
      </div></div>`,
  });
  const nodo = m.nodo, img = nodo.querySelector(".ffp__vista img"), cargandoEl = nodo.querySelector(".ff__cargando");
  const lienzos = {};
  let modelo = "clases";

  async function mostrar() {
    const elegido = modelo;
    cargandoEl.hidden = false;
    try {
      lienzos[elegido] ||= await dibujarFlyerClase(elegido, { ...FOTO[elegido], precios, profe: profe ? { nombre: profe.nombre, whatsapp: profe.whatsapp } : undefined });
      if (elegido === modelo) img.src = lienzos[elegido].toDataURL("image/jpeg", 0.82);
    } catch (e) {
      console.warn(e);
      toast("No pudimos armar el flyer. Probá de nuevo.", "error");
    } finally {
      if (elegido === modelo) cargandoEl.hidden = true;
    }
  }

  nodo.addEventListener("click", async (e) => {
    const chip = e.target.closest("[data-modelo]");
    if (chip) {
      modelo = chip.dataset.modelo;
      nodo.querySelectorAll("[data-modelo]").forEach((x) => x.setAttribute("aria-pressed", x === chip));
      return mostrar();
    }
    const b = e.target.closest("[data-accion]");
    if (!b || b.disabled || !lienzos[modelo]) return;
    const original = b.textContent;
    b.disabled = true; b.textContent = "Preparando…";
    try {
      const blob = await canvasABlob(lienzos[modelo], "image/jpeg", 0.93);
      const archivo = new File([blob], ARCHIVO[modelo], { type: "image/jpeg" });
      if (b.dataset.accion === "compartir" && navigator.canShare?.({ files: [archivo] })) {
        try { await navigator.share({ files: [archivo], text: "Clases de pádel en Rincón Pádel, Villaguay 🎾 rinconpadel.com.ar/clases" }); return; }
        catch (err) { if (err?.name === "AbortError") return; }
      }
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob); a.download = archivo.name;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 4000);
      toast(b.dataset.accion === "descargar" ? "Flyer descargado (1080×1920)." : "Tu dispositivo no permite compartir directo: lo descargamos para que lo subas a tu historia.");
    } catch (err) {
      console.warn(err);
      toast("No pudimos preparar el flyer.", "error");
    } finally {
      b.disabled = false; b.textContent = original;
    }
  });

  mostrar();
}
