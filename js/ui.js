/**
 * RINCÓN PÁDEL — ui.js
 * Utilidades de interfaz: selección, escape de HTML, avisos (toast) y ventana modal.
 */

export const $ = (sel, raiz = document) => raiz.querySelector(sel);
export const $$ = (sel, raiz = document) => [...raiz.querySelectorAll(sel)];

export function escapar(texto) {
  return String(texto ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
}

/** Etiqueta template que escapa los valores interpolados (usar raw() para HTML confiable). */
export function html(partes, ...valores) {
  return partes.reduce((acc, p, i) => {
    const v = valores[i - 1];
    const s = v && v.__raw ? v.html : Array.isArray(v) ? v.map((x) => (x && x.__raw ? x.html : escapar(x))).join("") : escapar(v);
    return acc + s + p;
  });
}
export const raw = (h) => ({ __raw: true, html: h });

let contToast;
export function toast(mensaje, tipo = "ok", ms = 3500) {
  if (!contToast) {
    contToast = document.createElement("div");
    contToast.className = "toasts";
    contToast.setAttribute("role", "status");
    contToast.setAttribute("aria-live", "polite");
    document.body.appendChild(contToast);
  }
  const t = document.createElement("div");
  t.className = `toast toast--${tipo}`;
  t.textContent = mensaje;
  contToast.appendChild(t);
  while (contToast.children.length > 2) contToast.firstElementChild.remove();
  setTimeout(() => t.classList.add("toast--fuera"), ms);
  setTimeout(() => t.remove(), ms + 400);
}

/**
 * Abre una ventana modal. contenido: string HTML (ya escapado) o Node.
 * Devuelve { cerrar, nodo }.
 */
export function modal({ titulo, contenido, alCerrar } = {}) {
  const d = document.createElement("dialog");
  d.className = "modal";
  d.innerHTML = `
    <div class="modal__cabecera">
      <h3>${escapar(titulo || "")}</h3>
      <button class="modal__cerrar" type="button" aria-label="Cerrar">✕</button>
    </div>
    <div class="modal__cuerpo"></div>`;
  const cuerpo = d.querySelector(".modal__cuerpo");
  if (typeof contenido === "string") cuerpo.innerHTML = contenido;
  else if (contenido) cuerpo.appendChild(contenido);
  document.body.appendChild(d);
  const cerrar = () => { d.close(); d.remove(); alCerrar && alCerrar(); };
  d.querySelector(".modal__cerrar").addEventListener("click", cerrar);
  d.addEventListener("click", (e) => { if (e.target === d) cerrar(); });
  d.addEventListener("cancel", (e) => { e.preventDefault(); cerrar(); });
  d.showModal();
  return { cerrar, nodo: cuerpo };
}

export function confirmar(texto, { titulo = "Confirmar", si = "Sí", no = "Cancelar", peligro = false } = {}) {
  return new Promise((resolve) => {
    let respondio = false;
    const m = modal({
      titulo,
      contenido: `<p>${escapar(texto)}</p>
        <div class="acciones-fila">
          <button class="btn btn--fantasma" data-no>${escapar(no)}</button>
          <button class="btn ${peligro ? "btn--peligro" : "btn--primario"}" data-si>${escapar(si)}</button>
        </div>`,
      alCerrar: () => { if (!respondio) resolve(false); },
    });
    m.nodo.querySelector("[data-si]").onclick = () => { respondio = true; m.cerrar(); resolve(true); };
    m.nodo.querySelector("[data-no]").onclick = () => { respondio = true; m.cerrar(); resolve(false); };
  });
}

/** Ejecuta una acción async mostrando "cargando" en el botón y errores en un toast. */
export async function conBoton(boton, accion) {
  const texto = boton.innerHTML;
  boton.disabled = true;
  boton.innerHTML = `<span class="spinner" aria-hidden="true"></span> ${texto}`;
  try {
    return await accion();
  } catch (e) {
    console.error(e);
    toast(e.message || "Ocurrió un error.", "error", 5000);
    return undefined;
  } finally {
    boton.disabled = false;
    boton.innerHTML = texto;
  }
}

export function cargando(contenedor, texto = "Cargando…") {
  contenedor.innerHTML = `<div class="cargando"><span class="spinner"></span> ${escapar(texto)}</div>`;
}

export function datosFormulario(form) {
  return Object.fromEntries(new FormData(form).entries());
}
