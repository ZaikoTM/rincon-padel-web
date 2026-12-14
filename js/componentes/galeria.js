/** Visor de fotos a pantalla completa (galería del club y fotos de partidos). */
import { escapar } from "../ui.js";

export function abrirGaleria(fotos, inicio = 0) {
  if (!fotos.length) return;
  let i = inicio;
  const d = document.createElement("dialog");
  d.className = "visor";
  d.innerHTML = `<button class="visor__cerrar" aria-label="Cerrar">✕</button>
    <button class="visor__nav visor__nav--ant" aria-label="Anterior">‹</button>
    <figure><img alt=""><figcaption></figcaption></figure>
    <button class="visor__nav visor__nav--sig" aria-label="Siguiente">›</button>`;
  const img = d.querySelector("img"), cap = d.querySelector("figcaption");
  const mostrar = () => {
    const f = fotos[i];
    img.src = f.src;
    img.alt = f.alt || "";
    cap.innerHTML = `${escapar(f.alt || "")} <span>${i + 1} / ${fotos.length}</span>`;
  };
  const mover = (n) => { i = (i + n + fotos.length) % fotos.length; mostrar(); };
  const cerrar = () => { d.close(); d.remove(); };
  d.querySelector(".visor__cerrar").onclick = cerrar;
  d.querySelector(".visor__nav--ant").onclick = () => mover(-1);
  d.querySelector(".visor__nav--sig").onclick = () => mover(1);
  d.addEventListener("click", (e) => { if (e.target === d) cerrar(); });
  d.addEventListener("keydown", (e) => { if (e.key === "ArrowLeft") mover(-1); if (e.key === "ArrowRight") mover(1); });
  if (fotos.length < 2) d.querySelectorAll(".visor__nav").forEach((b) => b.remove());
  document.body.appendChild(d);
  mostrar();
  d.showModal();
}
