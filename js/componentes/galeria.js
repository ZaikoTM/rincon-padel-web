/** Visor de fotos y videos a pantalla completa, con Descargar y Compartir. */
import { escapar, toast } from "../ui.js";
import { alAbrirVentana } from "../atras.js";

const esVideo = (f) => f.tipo === "video" || /\.(mp4|webm|mov)(\?|$)/i.test(f.src || "") || /^data:video\//.test(f.src || "");
const nombreArchivo = (f, i) => {
  const base = (f.torneo || f.alt || "rincon-padel").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "rincon-padel";
  const ext = esVideo(f) ? ((f.src.match(/\.(mp4|webm|mov)/i) || [, "mp4"])[1]) : "jpg";
  return `${base}-${i + 1}.${ext}`;
};

async function comoArchivo(f, i) {
  const r = await fetch(f.src, { mode: "cors" });
  if (!r.ok) throw new Error("No se pudo bajar el archivo.");
  const blob = await r.blob();
  return new File([blob], nombreArchivo(f, i), { type: blob.type || (esVideo(f) ? "video/mp4" : "image/jpeg") });
}

export function abrirGaleria(fotos, inicio = 0) {
  if (!fotos.length) return;
  let i = inicio;
  const d = document.createElement("dialog");
  d.className = "visor";
  d.setAttribute("aria-label", "Galería");
  d.innerHTML = `<button class="visor__cerrar" aria-label="Cerrar">✕</button>
    <button class="visor__nav visor__nav--ant" aria-label="Anterior">‹</button>
    <figure><div class="visor__medio"></div><figcaption></figcaption>
      <div class="visor__acciones">
        <button type="button" class="btn btn--fantasma btn--chico" data-desc>⬇ Descargar</button>
        <button type="button" class="btn btn--primario btn--chico" data-comp>📤 Compartir</button>
        <button type="button" class="btn btn--secundario btn--chico" data-marco>📲 Historia con marco</button>
      </div></figure>
    <button class="visor__nav visor__nav--sig" aria-label="Siguiente">›</button>`;
  const medio = d.querySelector(".visor__medio"), cap = d.querySelector("figcaption");
  const mostrar = () => {
    const f = fotos[i];
    medio.innerHTML = esVideo(f)
      ? `<video src="${escapar(f.src)}" controls playsinline preload="metadata"></video>`
      : `<img src="${escapar(f.src)}" alt="${escapar(f.alt || "")}">`;
    // Foto de un partido: arriba quiénes juegan, abajo torneo, etapa y resultado.
    cap.innerHTML = f.partido || f.titulo
      ? `<span class="visor__partido"><strong>📸 ${escapar(f.partido || f.titulo)}</strong><small>${escapar(f.detalle || f.bajada || "")}</small></span> <span>${i + 1} / ${fotos.length}</span>`
      : `${escapar(f.alt || "")} <span>${i + 1} / ${fotos.length}</span>`;
    d.querySelector("[data-marco]").hidden = esVideo(f);
  };
  const mover = (n) => { i = (i + n + fotos.length) % fotos.length; mostrar(); };
  let olvidar = () => {};
  const cerrar = () => { olvidar(); d.close(); d.remove(); };
  d.addEventListener("cancel", (e) => { e.preventDefault(); cerrar(); });
  d.querySelector(".visor__cerrar").onclick = cerrar;
  d.querySelector(".visor__nav--ant").onclick = () => mover(-1);
  d.querySelector(".visor__nav--sig").onclick = () => mover(1);
  d.addEventListener("click", (e) => { if (e.target === d) cerrar(); });
  d.addEventListener("keydown", (e) => { if (e.key === "ArrowLeft") mover(-1); if (e.key === "ArrowRight") mover(1); });
  // Deslizar con el dedo
  let x0 = null;
  d.addEventListener("touchstart", (e) => { x0 = e.touches[0].clientX; }, { passive: true });
  d.addEventListener("touchend", (e) => {
    if (x0 === null || fotos.length < 2) return;
    const dx = e.changedTouches[0].clientX - x0;
    if (Math.abs(dx) > 50 && !e.target.closest("video")) mover(dx < 0 ? 1 : -1);
    x0 = null;
  }, { passive: true });

  d.querySelector("[data-desc]").onclick = async (e) => {
    const b = e.currentTarget;
    const f = fotos[i];
    b.disabled = true;
    try {
      const archivo = await comoArchivo(f, i);
      const url = URL.createObjectURL(archivo);
      const a = document.createElement("a");
      a.href = url; a.download = archivo.name;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
    } catch {
      window.open(f.src, "_blank", "noopener");
    } finally { b.disabled = false; }
  };
  d.querySelector("[data-marco]").onclick = async (e) => {
    const b = e.currentTarget, f = fotos[i], original = b.textContent;
    b.disabled = true; b.textContent = "Armando historia…";
    try {
      const { compartirConMarco } = await import("./marcoHistoria.js");
      await compartirConMarco(f.src, { titulo: f.torneo || "", resultado: f.resultado || null, nombreArchivo: nombreArchivo(f, i).replace(/\.\w+$/, "-historia.jpg") });
    } catch (err) {
      console.warn(err);
      toast("No pudimos armar la historia. Probá de nuevo.", "error");
    } finally { b.disabled = false; b.textContent = original; }
  };
  d.querySelector("[data-comp]").onclick = async (e) => {
    const b = e.currentTarget;
    const f = fotos[i];
    const texto = `${f.partido ? `${f.partido} · ${f.detalle || ""}` : f.alt || "Rincón Pádel"} 🎾 Rincón Pádel, Villaguay`;
    b.disabled = true;
    try {
      const archivo = await comoArchivo(f, i).catch(() => null);
      if (archivo && navigator.canShare?.({ files: [archivo] })) {
        await navigator.share({ files: [archivo], text: texto });
      } else if (navigator.share) {
        await navigator.share({ title: "Rincón Pádel", text: texto, url: f.src.startsWith("http") ? f.src : location.href });
      } else {
        window.open(`https://wa.me/?text=${encodeURIComponent(texto + " " + (f.src.startsWith("http") ? f.src : location.href))}`, "_blank", "noopener");
      }
    } catch (err) {
      if (err?.name !== "AbortError") toast("No se pudo compartir. Probá con Descargar.", "error");
    } finally { b.disabled = false; }
  };
  if (fotos.length < 2) d.querySelectorAll(".visor__nav").forEach((b) => b.remove());
  document.body.appendChild(d);
  mostrar();
  d.showModal();
  olvidar = alAbrirVentana(cerrar);
}
