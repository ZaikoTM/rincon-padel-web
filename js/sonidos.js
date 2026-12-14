/**
 * RINCÓN PÁDEL — sonidos.js
 * Sonidos sutiles generados en el navegador (sin archivos que descargar).
 * Se pueden silenciar y la elección queda guardada en el dispositivo.
 */
const CLAVE = "rp-sonido";

export const sonidoActivo = () => localStorage.getItem(CLAVE) !== "no";
export function alternarSonido() {
  const activo = !sonidoActivo();
  localStorage.setItem(CLAVE, activo ? "si" : "no");
  return activo;
}

let ctx = null;
function nota(frecuencia, inicio, duracion, volumen = 0.08, tipo = "sine") {
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = tipo;
  o.frequency.value = frecuencia;
  g.gain.setValueAtTime(0, ctx.currentTime + inicio);
  g.gain.linearRampToValueAtTime(volumen, ctx.currentTime + inicio + 0.015);
  g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + inicio + duracion);
  o.connect(g).connect(ctx.destination);
  o.start(ctx.currentTime + inicio);
  o.stop(ctx.currentTime + inicio + duracion + 0.05);
}

/** Dos notas cortas y alegres: "¡listo!". */
export function sonarConfirmacion() {
  if (!sonidoActivo()) return;
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx ||= new AC();
    if (ctx.state === "suspended") ctx.resume().catch(() => {});
    nota(880, 0, 0.18);          // La
    nota(1318.5, 0.11, 0.32);    // Mi agudo
    nota(1760, 0.11, 0.25, 0.025, "triangle");
  } catch {
    /* sin sonido, no pasa nada */
  }
}

/** Botón chico 🔊 / 🔇 para silenciar. */
export function htmlBotonSonido() {
  const on = sonidoActivo();
  return `<button type="button" class="btn-sonido" data-sonido aria-pressed="${on}" aria-label="${on ? "Silenciar sonidos" : "Activar sonidos"}">${on ? "🔊" : "🔇"}</button>`;
}
export function conectarBotonSonido(raiz = document) {
  raiz.addEventListener("click", (e) => {
    const b = e.target.closest("[data-sonido]");
    if (!b) return;
    const on = alternarSonido();
    b.textContent = on ? "🔊" : "🔇";
    b.setAttribute("aria-pressed", String(on));
    b.setAttribute("aria-label", on ? "Silenciar sonidos" : "Activar sonidos");
    if (on) sonarConfirmacion();
  });
}
