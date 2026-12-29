/**
 * RINCÓN PÁDEL — ui.js
 * Utilidades de interfaz: selección, escape de HTML, avisos (toast) y ventana modal.
 */
import { rebotar } from "./animaciones.js";
import { mensajeAmigable } from "./errores.js";
import { alAbrirVentana } from "./atras.js";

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
  let olvidar = () => {};
  const cerrar = () => { olvidar(); d.close(); d.remove(); alCerrar && alCerrar(); };
  d.querySelector(".modal__cerrar").addEventListener("click", cerrar);
  d.addEventListener("click", (e) => { if (e.target === d) cerrar(); });
  d.addEventListener("cancel", (e) => { e.preventDefault(); cerrar(); });
  d.showModal();
  olvidar = alAbrirVentana(cerrar);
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
    const r = await accion();
    rebotar(boton);
    return r;
  } catch (e) {
    console.warn("[RinconPadel]", e);
    toast(mensajeAmigable(e), "error", 5000);
    return undefined;
  } finally {
    boton.disabled = false;
    boton.innerHTML = texto;
  }
}

export function cargando(contenedor, texto = "Cargando…", { filas = 3 } = {}) {
  contenedor.innerHTML = `<div class="esqueleto" role="status" aria-live="polite"><span class="sr-only">${escapar(texto)}</span>${"<i></i>".repeat(filas)}</div>`;
}

export function datosFormulario(form) {
  return Object.fromEntries(new FormData(form).entries());
}

/** Devuelve la URL solo si es una imagen segura (https o data:image), si no null. */
export function urlImagenSegura(url) {
  const u = String(url || "").trim();
  if (/^https:\/\/[^\s"'<>]+$/i.test(u) || /^data:image\/(jpeg|png|webp);base64,[a-z0-9+/=]+$/i.test(u)) return u;
  return null;
}

/** Avatar del jugador: su foto o la inicial del nombre. */
export function htmlAvatar(perfil, clase = "avatar") {
  const foto = urlImagenSegura(perfil && perfil.foto_url);
  const inicial = escapar(((perfil && perfil.nombre) || "?").trim().charAt(0).toUpperCase() || "?");
  return foto
    ? `<span class="${clase} ${clase}--foto"><img src="${escapar(foto)}" alt="" loading="lazy" decoding="async"></span>`
    : `<span class="${clase}" aria-hidden="true">${inicial}</span>`;
}
