/**
 * Lo que comparten las ventanas que arman un flyer para historias (compartirReservas.js y compartirGaleria.js):
 * estilos, botones de opción única, fondo guardado y cómo se entrega la imagen.
 */
import { toast } from "../ui.js";

/**
 * Estilos de estas ventanas. Van acá y no en marca.css porque se bajan recién al tocar el botón:
 * si la página quedó abierta desde antes de una publicación, marca.css es la vieja y se desarmaban.
 */
export const ESTILOS = `<style>
.cr, .cr .campo, .cr-opciones { grid-template-columns: minmax(0, 1fr); }
.cr > *, .cr .campo > * { min-width: 0; max-width: 100%; }
.cr .segmentado { display: grid; grid-auto-flow: column; grid-auto-columns: minmax(0, 1fr); width: 100%; border-radius: 22px; }
.cr .segmentado button { min-width: 0; min-height: 40px; padding: 8px 6px; border-radius: 18px; line-height: 1.2; }
.cr #cr-modo { grid-auto-flow: row; grid-template-columns: repeat(2, minmax(0, 1fr)); }
#cr-modo [data-v="liberado"] { grid-column: 1 / -1; }
.cr-opciones { display: grid; gap: 14px; }
.cr-rango { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
.cr-aviso { margin: 8px 0 0; font-size: .85rem; color: #ffcf5c; }
.cr-aviso:empty { display: none; }
.cr-link { display: flex; gap: 8px; }
.cr-link input { flex: 1; min-width: 0; }
.cr-vista { display: grid; place-items: center; padding: 10px; border-radius: 14px; background: #0b0b0b; border: 1px solid #222; }
.cr-vista canvas { width: min(100%, 300px); height: auto; aspect-ratio: 9 / 16; border-radius: 12px; }
.cr-textos summary { cursor: pointer; font-weight: 700; color: var(--verde); }
.cr-textos .campo { margin: 10px 0 0; }
#cr-texto { resize: vertical; font-size: 1rem; }
.cr-botones { display: grid; gap: 8px; grid-template-columns: repeat(2, minmax(0, 1fr)); }
.cr-botones .btn { min-width: 0; padding-inline: 10px; }
.cr [hidden] { display: none !important; }
</style>`;

/** Botones de opción única; arranca elegido el indicado o el primero. */
export const segmentado = (id, opciones, elegido = opciones[0][0]) =>
  `<div class="segmentado" id="cr-${id}">${opciones.map(([v, t]) => `<button type="button" data-v="${v}" aria-pressed="${v === elegido}">${t}</button>`).join("")}</div>`;

export async function copiar(texto, dentroDe = document.body) {
  try {
    await navigator.clipboard.writeText(texto);
  } catch {
    const t = document.createElement("textarea");
    t.value = texto; dentroDe.appendChild(t); t.select();
    try { document.execCommand("copy"); } catch {}
    t.remove();
  }
}

/** El fondo elegido (y la foto propia, ya encuadrada) queda guardado en este dispositivo. */
export function fondoGuardado(clave) {
  try {
    const { fondo, foto } = JSON.parse(localStorage.getItem(clave)) || {};
    if (fondo === "cancha" || (fondo === "propia" && foto)) return { fondo, foto: foto || null };
  } catch { /* sin guardado: césped */ }
  return { fondo: "cesped", foto: null };
}
export function guardarFondo(clave, { fondo, foto }) {
  try { localStorage.setItem(clave, JSON.stringify({ fondo, foto })); } catch { /* sin lugar: vale solo por esta vez */ }
}
/** Un archivo como texto (data:), para poder guardarlo. */
export const comoTexto = (blob) => new Promise((ok, mal) => { const l = new FileReader(); l.onload = () => ok(l.result); l.onerror = () => mal(new Error("No se pudo leer la foto.")); l.readAsDataURL(blob); });

const blobDe = (lienzo) => new Promise((ok) => lienzo.toBlob(ok, "image/png"));

export async function descargarLienzo(lienzo, nombre) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(await blobDe(lienzo)); a.download = nombre;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  toast("Imagen descargada.");
}

/** Abre el menú de compartir del celular; si no hay, descarga. Devuelve "compartido", "cancelado" o "descargado". */
export async function compartirLienzo(lienzo, nombre, texto) {
  try {
    const archivo = new File([await blobDe(lienzo)], nombre, { type: "image/png" });
    if (navigator.canShare && navigator.canShare({ files: [archivo] })) { await navigator.share({ files: [archivo], text: texto }); return "compartido"; }
  } catch (e) { if (e && e.name === "AbortError") return "cancelado"; }
  await descargarLienzo(lienzo, nombre);
  return "descargado";
}
