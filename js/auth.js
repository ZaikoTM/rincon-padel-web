/**
 * RINCÓN PÁDEL — auth.js
 * Login, registro, sesión y perfil del jugador. Delega en el backend activo (Supabase o demo).
 */
import { authBackend, esDemo } from "./datos/index.js";

/** Normaliza un celular argentino a 549 + característica + número (ej. 3455454907 → 5493455454907). */
/** "Nombre y apellido": al menos dos palabras de 2 letras o más. */
export function nombreCompletoValido(texto) {
  const partes = String(texto || "").trim().split(/\s+/).filter((p) => /^[\p{L}'.-]{2,}$/u.test(p));
  return partes.length >= 2;
}

export function normalizarCelular(texto) {
  let d = String(texto || "").replace(/\D/g, "");
  if (d.startsWith("00")) d = d.slice(2);
  if (d.startsWith("54")) d = d.slice(2);
  if (d.startsWith("9") && d.length === 11) d = d.slice(1);
  if (d.startsWith("0")) d = d.slice(1);
  if (d.length === 12) d = d.replace(/^(\d{2,4})15(\d{6,8})$/, "$1$2"); // quita el "15" viejo
  if (d.length !== 10) return null;
  return "549" + d;
}

/** 5493455454907 → 345 545-4907 */
export function celularLegible(e164) {
  const d = String(e164 || "").replace(/^549/, "");
  if (d.length !== 10) return e164 || "";
  return `${d.slice(0, 3)} ${d.slice(3, 6)}-${d.slice(6)}`;
}

let cachePerfil;
export async function obtenerPerfil(forzar = false) {
  if (cachePerfil !== undefined && !forzar) return cachePerfil;
  cachePerfil = await authBackend.perfil();
  return cachePerfil;
}

export async function esAdmin() {
  const p = await obtenerPerfil();
  return Boolean(p && p.rol === "admin");
}

export const ingresar = (email, password) => authBackend.ingresar(email, password);

export async function registrarse({ nombre, apellido, celular, email, password }) {
  const cel = normalizarCelular(celular);
  if (!cel) throw new Error("Revisá el celular: característica + número, sin 0 ni 15 (ej. 3455454907).");
  if (!esDemo && (!password || password.length < 8)) throw new Error("La contraseña tiene que tener al menos 8 caracteres.");
  return authBackend.registrarse({ nombre: nombre.trim(), apellido: apellido.trim(), celular: cel, email, password });
}

export const recuperarClave = (email) => authBackend.recuperarClave(email);
export const cambiarClave = (password) => authBackend.cambiarClave(password);

const POSICIONES = ["drive", "reves", "ambos"];

/** "@juan.padel", "instagram.com/juan.padel/" → "juan.padel" */
export function usuarioInstagram(texto) {
  const t = String(texto || "").trim().replace(/^https?:\/\/(www\.)?instagram\.com\//i, "").replace(/^@/, "").split(/[/?#]/)[0];
  if (!t) return null;
  if (!/^[a-zA-Z0-9._]{1,30}$/.test(t)) throw new Error("Revisá tu usuario de Instagram (ej. rinconpadel.vg).");
  return t.toLowerCase();
}

/** Acepta el link completo o el usuario de Facebook. */
export function linkFacebook(texto) {
  const t = String(texto || "").trim();
  if (!t) return null;
  if (/^https?:\/\//i.test(t)) {
    if (!/^https?:\/\/([a-z]+\.)?(facebook\.com|fb\.com)\//i.test(t)) throw new Error("El link de Facebook tiene que ser de facebook.com.");
    return t.slice(0, 200);
  }
  if (!/^[a-zA-Z0-9.]{3,80}$/.test(t)) throw new Error("Revisá tu usuario de Facebook.");
  return `https://www.facebook.com/${t}`;
}

/** Guarda los datos del jugador. Solo cambia los campos que vienen. */
export async function actualizarPerfil(datos) {
  const cambios = {};
  if ("nombre" in datos) cambios.nombre = String(datos.nombre || "").trim();
  if ("apellido" in datos) cambios.apellido = String(datos.apellido || "").trim();
  if ("celular" in datos) {
    const cel = normalizarCelular(datos.celular);
    if (!cel) throw new Error("Revisá el celular (ej. 3455454907).");
    cambios.celular = cel;
  }
  if ("instagram" in datos) cambios.instagram = usuarioInstagram(datos.instagram);
  if ("facebook" in datos) cambios.facebook = linkFacebook(datos.facebook);
  if ("categoria" in datos) cambios.categoria = String(datos.categoria || "").trim() || null;
  if ("posicion" in datos) cambios.posicion = POSICIONES.includes(datos.posicion) ? datos.posicion : null;
  if ("apodo" in datos) {
    const a = String(datos.apodo || "").trim();
    if (a && !/^[\p{L}\p{N} ._-]{2,30}$/u.test(a)) throw new Error("El apodo puede tener de 2 a 30 letras, números, punto o guion.");
    cambios.apodo = a || null;
  }
  if ("sobre_mi" in datos) cambios.sobre_mi = String(datos.sobre_mi || "").trim().slice(0, 300) || null;
  if ("foto_url" in datos) cambios.foto_url = datos.foto_url || null;
  if ("perfil_publico" in datos) cambios.perfil_publico = datos.perfil_publico === true || datos.perfil_publico === "on";
  if ("publico_redes" in datos) cambios.publico_redes = datos.publico_redes === true || datos.publico_redes === "on";
  if (("nombre" in cambios && !cambios.nombre) || ("apellido" in cambios && !cambios.apellido)) throw new Error("Completá nombre y apellido.");
  await authBackend.actualizarPerfil(cambios);
  cachePerfil = undefined;
}

export async function ingresarConGoogle(destino) {
  await authBackend.ingresarConGoogle(destino);
}

/** Client ID público del proyecto de Google "Rincon Padel" (no es secreto). */
export const GOOGLE_CLIENT_ID = "1030988042161-cu52aahgh14jklckcjs5rofml0i72noo.apps.googleusercontent.com";

export async function ingresarConTokenGoogle(token) {
  await authBackend.ingresarConTokenGoogle(token);
  cachePerfil = undefined;
}

export async function salir() {
  // Las copias del panel no quedan en el dispositivo. Los cambios sin subir sí, para no perderlos.
  if (!esDemo) await import("./offline/almacen.js").then((m) => m.borrarCopias()).catch(() => {});
  await authBackend.salir();
  cachePerfil = undefined;
}

export const entrarComoAdminDemo = () => authBackend.entrarComoAdminDemo && authBackend.entrarComoAdminDemo();

/** Para páginas que requieren sesión / admin. Redirige si no corresponde. */
export async function requerirSesion({ admin = false } = {}) {
  const p = await obtenerPerfil();
  if (!p) {
    location.href = `login.html?volver=${encodeURIComponent(location.pathname.split("/").pop() + location.search)}`;
    return null;
  }
  if (admin && p.rol !== "admin") {
    location.href = "index.html";
    return null;
  }
  return p;
}

export { esDemo };
