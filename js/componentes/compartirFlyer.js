/**
 * Compartir / descargar el flyer de un evento en formato historia de Instagram (1080×1920, 9:16).
 * En celu usa el menú de compartir del teléfono (Instagram, WhatsApp…); en compu lo descarga.
 */
import { toast } from "../ui.js";

const ANCHO = 1080, ALTO = 1920;

function nombreArchivo(nombre) {
  const base = String(nombre || "flyer").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 50);
  return `rincon-padel-${base || "flyer"}.jpg`;
}

/** Arma un JPG 1080×1920: la imagen entera centrada sobre un fondo desenfocado de sí misma. */
export async function flyerHistoria(url) {
  const resp = await fetch(url, { cache: "force-cache" });
  if (!resp.ok) throw new Error("No se pudo bajar el flyer");
  const bmp = await createImageBitmap(await resp.blob());
  const c = document.createElement("canvas");
  c.width = ANCHO; c.height = ALTO;
  const g = c.getContext("2d");
  g.fillStyle = "#0a0a0a"; g.fillRect(0, 0, ANCHO, ALTO);
  // Fondo: la misma imagen cubriendo todo, desenfocada y oscurecida (por si no es exactamente 9:16).
  const cubre = Math.max(ANCHO / bmp.width, ALTO / bmp.height);
  g.save(); g.filter = "blur(40px) brightness(.45)";
  g.drawImage(bmp, (ANCHO - bmp.width * cubre) / 2, (ALTO - bmp.height * cubre) / 2, bmp.width * cubre, bmp.height * cubre);
  g.restore();
  const entra = Math.min(ANCHO / bmp.width, ALTO / bmp.height);
  const w = bmp.width * entra, h = bmp.height * entra;
  g.imageSmoothingQuality = "high";
  g.drawImage(bmp, (ANCHO - w) / 2, (ALTO - h) / 2, w, h);
  return new Promise((ok, mal) => c.toBlob((b) => (b ? ok(b) : mal(new Error("No se pudo armar la imagen"))), "image/jpeg", 0.92));
}

function descargar(blob, nombre) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = nombre;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}

/** Compartir (celu) o descargar (compu). soloDescargar fuerza la descarga. */
export async function compartirFlyer({ url, nombre, texto = "" }, { soloDescargar = false } = {}) {
  const blob = await flyerHistoria(url);
  const archivo = new File([blob], nombreArchivo(nombre), { type: "image/jpeg" });
  if (!soloDescargar && navigator.canShare?.({ files: [archivo] })) {
    try {
      await navigator.share({ files: [archivo], title: nombre, text: texto });
      return "compartido";
    } catch (e) {
      if (e?.name === "AbortError") return "cancelado";
    }
  }
  descargar(blob, archivo.name);
  toast(soloDescargar ? "Flyer descargado en tamaño historia (1080×1920)." : "Tu dispositivo no permite compartir directo: lo descargamos para que lo subas a tu historia.");
  return "descargado";
}

/** Botonera para poner dentro del modal del flyer. */
export const BOTONES_FLYER = `<div class="evento-acciones">
  <button type="button" class="btn btn--primario btn--chico" data-flyer-accion="compartir">📲 Compartir en Instagram</button>
  <button type="button" class="btn btn--secundario btn--chico" data-flyer-accion="descargar">⬇️ Descargar</button>
</div>`;

/** Conecta los botones de BOTONES_FLYER dentro de un nodo. */
export function conectarBotonesFlyer(nodo, datos) {
  nodo.addEventListener("click", async (e) => {
    const b = e.target.closest("[data-flyer-accion]");
    if (!b || b.disabled) return;
    const original = b.textContent;
    b.disabled = true; b.textContent = "Preparando…";
    try {
      await compartirFlyer(datos, { soloDescargar: b.dataset.flyerAccion === "descargar" });
    } catch (err) {
      console.warn(err);
      toast("No pudimos preparar el flyer. Probá de nuevo.", "error");
    } finally {
      b.disabled = false; b.textContent = original;
    }
  });
}
