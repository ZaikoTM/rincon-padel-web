/**
 * RINCÓN PÁDEL — animaciones.js
 * Microanimaciones livianas: onda al tocar botones, contadores que suben y secciones que aparecen.
 * Todo respeta "reducir movimiento" del sistema.
 */
const reducir = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const TOCABLES = ".btn, .chip-btn, .chip--boton, .horario, .dia";

export function instalarAnimaciones() {
  if (window.__rpAnim) return;
  window.__rpAnim = true;

  // Onda desde el punto donde se toca.
  document.addEventListener("pointerdown", (e) => {
    if (reducir() || e.button > 0) return;
    const b = e.target.closest(TOCABLES);
    if (!b || b.disabled || !b.classList.contains("btn")) return;
    const r = b.getBoundingClientRect();
    const d = Math.max(r.width, r.height);
    const o = document.createElement("span");
    o.className = "onda";
    o.style.cssText = `width:${d}px;height:${d}px;left:${e.clientX - r.left - d / 2}px;top:${e.clientY - r.top - d / 2}px`;
    b.appendChild(o);
    o.addEventListener("animationend", () => o.remove(), { once: true });
  }, { passive: true });

  // Vibración corta en celulares al tocar algo importante.
  document.addEventListener("click", (e) => {
    if (e.target.closest(".btn--primario, .horario--libre") && navigator.vibrate && !reducir()) {
      try { navigator.vibrate(8); } catch {}
    }
  }, { passive: true });

  observarRevelar(document);
  seguirVista();
}

/**
 * Las animaciones de adorno se repiten mientras se ven y se frenan al salir de pantalla (clase .en-vista).
 * Así se notan aunque la página cargue al instante, y no gastan batería de más.
 */
const CON_VISTA = ".seccion__titulo, .pasos, .sin-torneos, .peloteo--fijo, .ubicacion__pin";
function seguirVista() {
  if (reducir() || !("IntersectionObserver" in window)) return;
  const io = new IntersectionObserver((ents) => ents.forEach((e) => e.target.classList.toggle("en-vista", e.isIntersecting)), { rootMargin: "0px 0px -6% 0px" });
  const vistos = new WeakSet();
  const buscar = () => document.querySelectorAll(CON_VISTA).forEach((x) => { if (!vistos.has(x)) { vistos.add(x); io.observe(x); } });
  let pedido = 0;
  new MutationObserver(() => { pedido ||= requestAnimationFrame(() => { pedido = 0; buscar(); }); }).observe(document.body, { childList: true, subtree: true });
  buscar();
}

/** Muestra con un deslizamiento suave los elementos .revelar cuando entran en pantalla. */
export function observarRevelar(raiz = document) {
  const els = [...raiz.querySelectorAll(".revelar:not(.visible)")];
  if (!els.length) return;
  if (reducir() || !("IntersectionObserver" in window)) return els.forEach((x) => x.classList.add("visible"));
  const io = new IntersectionObserver((entradas) => {
    for (const en of entradas) if (en.isIntersecting) { en.target.classList.add("visible"); io.unobserve(en.target); }
  }, { rootMargin: "0px 0px 4% 0px" });
  els.forEach((x) => io.observe(x));
}

/** Números que cuentan desde 0 (ej. estadísticas). Usa data-contar="123" y opcional data-sufijo="%". */
export function animarContadores(raiz = document) {
  for (const v of raiz.querySelectorAll(".stat__valor:not([data-contar])")) {
    const m = v.textContent.trim().match(/^(\d{1,6})(%?)$/);
    if (m) { v.dataset.contar = m[1]; if (m[2]) v.dataset.sufijo = "%"; }
  }
  const els = [...raiz.querySelectorAll("[data-contar]")];
  for (const el of els) {
    const fin = Number(el.dataset.contar) || 0;
    const suf = el.dataset.sufijo || "";
    const fmt = (n) => Math.round(n).toLocaleString("es-AR") + suf;
    if (reducir() || fin === 0) { el.textContent = fmt(fin); continue; }
    const dur = 700, t0 = performance.now();
    const paso = (t) => {
      const k = Math.min(1, (t - t0) / dur);
      el.textContent = fmt(fin * (1 - Math.pow(1 - k, 3)));
      if (k < 1) requestAnimationFrame(paso);
    };
    requestAnimationFrame(paso);
  }
}

/** Rebote de "listo" en un botón después de una acción exitosa. */
export function rebotar(el) {
  if (!el || reducir()) return;
  el.classList.remove("btn--listo");
  void el.offsetWidth;
  el.classList.add("btn--listo");
}

/** Tilde grande animada (reserva confirmada, inscripción enviada…). */
export const HTML_EXITO = `<div class="exito-animado" aria-hidden="true"><svg viewBox="0 0 80 80"><circle cx="40" cy="40" r="36"/><path d="M24 41l11 11 22-24"/></svg></div>`;
