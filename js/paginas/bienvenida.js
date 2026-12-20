/** Bienvenida: formulario en 3 pasos para armar el perfil del jugador (después de crear la cuenta, con Google o email). */
import { montarLayout } from "../nav.js";
import { requerirSesion, obtenerPerfil, actualizarPerfil, celularLegible, normalizarCelular } from "../auth.js";
import { listarCategorias } from "../servicios/torneos.js";
import { elegirYSubirFotoPerfil } from "../servicios/archivos.js";
import { $, $$, escapar, conBoton, toast, htmlAvatar } from "../ui.js";
import { HTML_EXITO } from "../animaciones.js";
import { marcarBienvenidaHecha, omitirBienvenida } from "../bienvenida-estado.js";

montarLayout();

const FOTO_MAX_MB = 25;
const volverParam = new URLSearchParams(location.search).get("volver") || "mi-cuenta.html";
const volver = /^[\w\-./?=&%#]+$/.test(volverParam) && !volverParam.includes("//") && !volverParam.startsWith("bienvenida") ? volverParam : "mi-cuenta.html";

let perfil;
let paso = 1;
const TOTAL = 3;

(async function iniciar() {
  perfil = await requerirSesion();
  if (!perfil) return;
  const f = $("#form-bienvenida");
  f.nombre.value = perfil.nombre || "";
  f.apellido.value = perfil.apellido || "";
  f.apodo.value = perfil.apodo || "";
  f.celular.value = perfil.celular ? celularLegible(perfil.celular) : "";
  f.instagram.value = perfil.instagram ? "@" + perfil.instagram : "";
  f.facebook.value = perfil.facebook || "";
  f.sobre_mi.value = perfil.sobre_mi || "";
  if (perfil.posicion) f.querySelector(`input[name=posicion][value="${perfil.posicion}"]`)?.click();
  pintarFoto();
  cargarCategorias();
  irA(1);

  f.addEventListener("input", () => { $("#bv-error").textContent = ""; });
  $("#bv-atras").onclick = () => irA(paso - 1);
  f.onsubmit = (e) => {
    e.preventDefault();
    const error = validar(paso);
    if (error) {
      $("#bv-error").textContent = error.texto;
      error.campo?.focus();
      return;
    }
    if (paso < TOTAL) return irA(paso + 1);
    conBoton($("#bv-seguir"), guardar);
  };
  $("#bv-foto").onchange = subirFoto;
  $("#bv-luego").onclick = () => {
    omitirBienvenida(perfil);
    location.href = volver;
  };
})();

function irA(n) {
  paso = Math.max(1, Math.min(TOTAL, n));
  $$(".bv-paso").forEach((p) => p.classList.toggle("oculto", Number(p.dataset.paso) !== paso));
  $$("[data-paso-ind]").forEach((li) => {
    const i = Number(li.dataset.pasoInd);
    li.classList.toggle("hecho", i < paso);
    if (i === paso) li.setAttribute("aria-current", "step");
    else li.removeAttribute("aria-current");
  });
  $("#bv-progreso").style.width = `${(paso / TOTAL) * 100}%`;
  $("#bv-atras").hidden = paso === 1;
  $("#bv-seguir").textContent = paso === TOTAL ? "¡Listo, crear mi perfil!" : "Seguir";
  $("#bv-error").textContent = "";
  const activo = document.querySelector(`.bv-paso[data-paso="${paso}"]`);
  activo.classList.remove("bv-entra");
  void activo.offsetWidth;
  activo.classList.add("bv-entra");
  activo.querySelector("input:not([type=file]):not([type=radio]), textarea")?.focus({ preventScroll: true });
}

function validar(n) {
  const f = $("#form-bienvenida");
  if (n === 1) {
    if (!/^[\p{L}' .-]{2,}$/u.test(f.nombre.value.trim())) return { texto: "Poné tu nombre.", campo: f.nombre };
    if (!/^[\p{L}' .-]{2,}$/u.test(f.apellido.value.trim())) return { texto: "Poné tu apellido.", campo: f.apellido };
    const a = f.apodo.value.trim();
    if (a && !/^[\p{L}\p{N} ._-]{2,30}$/u.test(a)) return { texto: "El apodo puede tener de 2 a 30 letras, números, punto o guion.", campo: f.apodo };
  }
  if (n === 2 && !normalizarCelular(f.celular.value)) return { texto: "Poné un celular válido: característica + número, sin 0 ni 15 (ej. 3455454907).", campo: f.celular };
  return null;
}

async function guardar() {
  const f = $("#form-bienvenida");
  const cat = f.querySelector("input[name=categoria]:checked");
  const pos = f.querySelector("input[name=posicion]:checked");
  await actualizarPerfil({
    nombre: f.nombre.value.trim(),
    apellido: f.apellido.value.trim(),
    apodo: f.apodo.value.trim(),
    celular: f.celular.value,
    instagram: f.instagram.value,
    facebook: f.facebook.value,
    categoria: cat ? cat.value : "",
    posicion: pos ? pos.value : "",
    sobre_mi: f.sobre_mi.value.trim(),
  });
  perfil = await obtenerPerfil();
  marcarBienvenidaHecha(perfil);
  const nombre = escapar(perfil.apodo || perfil.nombre || "");
  $(".bienvenida").innerHTML = `
    <div class="tarjeta bienvenida__fin">
      ${HTML_EXITO}
      <h1>¡Listo${nombre ? `, ${nombre}` : ""}!</h1>
      <p class="texto-suave">Ya sos parte de Rincón Pádel. Tu perfil quedó armado.</p>
      <div class="bienvenida__tarjeta-jugador">
        ${htmlAvatar(perfil, "bv-avatar")}
        <div><strong>${escapar(`${perfil.apellido || ""} ${perfil.nombre || ""}`.trim())}</strong>
        <span>${[perfil.categoria && `Categoría ${escapar(perfil.categoria)}`, perfil.posicion && ({ drive: "Drive", reves: "Revés", ambos: "Drive y revés" })[perfil.posicion]].filter(Boolean).join(" · ") || "Jugador de Rincón Pádel"}</span></div>
      </div>
      <div class="bienvenida__acciones bienvenida__acciones--fin">
        <a class="btn btn--fantasma" href="mi-cuenta.html">Ver mi perfil</a>
        <a class="btn btn--primario" href="${escapar(volver === "mi-cuenta.html" ? "turnos.html" : volver)}">${volver === "mi-cuenta.html" ? "Reservar un turno" : "Seguir"}</a>
      </div>
    </div>`;
  document.querySelector(".avatar") && document.querySelectorAll("#btn-cuenta .avatar").forEach((a) => { a.outerHTML = htmlAvatar(perfil); });
}

async function cargarCategorias() {
  const cont = $("#bv-cats");
  let nombres = [];
  try {
    const cats = await listarCategorias();
    nombres = cats.map((c) => c.nombre || c.codigo || c.id).filter(Boolean);
  } catch (e) {
    console.warn("[RinconPadel] categorías", e);
  }
  if (!nombres.length) nombres = ["8va", "7ma", "6ta", "5ta", "4ta"];
  if (perfil.categoria && !nombres.includes(perfil.categoria)) nombres.push(perfil.categoria);
  const chip = (valor, texto) => `<label class="bv-chip"><input type="radio" name="categoria" value="${escapar(valor)}" ${perfil.categoria === valor || (!perfil.categoria && !valor) ? "checked" : ""}><span>${escapar(texto)}</span></label>`;
  cont.innerHTML = nombres.map((n) => chip(n, n)).join("") + chip("", "Todavía no sé");
}

function pintarFoto() {
  $("#bv-foto-vista").innerHTML = perfil.foto_url
    ? htmlAvatar(perfil, "bv-avatar")
    : `<span class="bv-foto__mas" aria-hidden="true">📷</span>`;
  $("#bv-foto-btn").textContent = perfil.foto_url ? "Cambiar foto" : "Subir foto";
}

async function subirFoto(e) {
  const archivo = e.target.files && e.target.files[0];
  e.target.value = "";
  if (!archivo) return;
  if (archivo.type && !archivo.type.startsWith("image/") && !/\.hei[cf]$/i.test(archivo.name || "")) return toast("Elegí una imagen (JPG, PNG o similar).", "error");
  if (archivo.size > FOTO_MAX_MB * 1024 * 1024) return toast(`La foto pesa demasiado (máximo ${FOTO_MAX_MB} MB).`, "error");
  const btn = $("#bv-foto-btn");
  try {
    const url = await elegirYSubirFotoPerfil(archivo, `perfiles/${perfil.id}`, () => {
      btn.textContent = "Subiendo…";
      $("#bv-foto-vista").classList.add("cargando");
    });
    if (!url) return;
    await actualizarPerfil({ foto_url: url });
    perfil = await obtenerPerfil();
    toast("¡Qué buena foto!");
  } catch (err) {
    toast(err.message || "No se pudo subir la foto.", "error");
  } finally {
    $("#bv-foto-vista").classList.remove("cargando");
    pintarFoto();
  }
}
