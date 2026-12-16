/**
 * Carrusel simple: deslizar con el dedo (scroll-snap), flechas, puntos y teclado.
 * montarCarrusel(nodo) → { actualizar() } para llamar después de agregar diapositivas.
 */
export function montarCarrusel(nodo) {
  const pista = nodo.querySelector(".carrusel__pista");
  const ant = nodo.querySelector(".carrusel__flecha--ant");
  const sig = nodo.querySelector(".carrusel__flecha--sig");
  const puntos = nodo.querySelector(".carrusel__puntos");
  const slides = () => [...pista.querySelectorAll(".carrusel__slide")];
  const actual = () => Math.round(pista.scrollLeft / Math.max(1, pista.clientWidth));
  let idx = 0;
  const ir = (i) => {
    const n = slides().length;
    const k = (i + n) % n; // vuelve al principio / al final
    idx = k;
    pista.scrollTo({ left: k * pista.clientWidth, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  };
  function marcar() {
    const i = idx;
    puntos.querySelectorAll("button").forEach((b, k) => b.setAttribute("aria-current", k === i ? "true" : "false"));
  }
  function actualizar() {
    const n = slides().length;
    ant.hidden = sig.hidden = n < 2;
    puntos.hidden = n < 2;
    puntos.innerHTML = n < 2 ? "" : slides().map((_, k) => `<button type="button" aria-label="Foto ${k + 1} de ${n}"></button>`).join("");
    slides().forEach((s, k) => s.setAttribute("aria-label", `${k + 1} de ${n}`));
    marcar();
  }
  ant.onclick = () => { ir(idx - 1); marcar(); };
  sig.onclick = () => { ir(idx + 1); marcar(); };
  puntos.onclick = (e) => {
    const b = e.target.closest("button");
    if (b) { ir([...puntos.children].indexOf(b)); marcar(); }
  };
  pista.addEventListener("keydown", (e) => {
    if (e.key === "ArrowLeft") { e.preventDefault(); ir(idx - 1); marcar(); }
    if (e.key === "ArrowRight") { e.preventDefault(); ir(idx + 1); marcar(); }
  });
  let t;
  pista.addEventListener("scroll", () => { clearTimeout(t); t = setTimeout(() => { idx = actual(); marcar(); }, 120); }, { passive: true });
  actualizar();
  return { actualizar, ir };
}
