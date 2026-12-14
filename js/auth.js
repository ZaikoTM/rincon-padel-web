/**
 * RINCÓN PÁDEL — auth.js
 * Login, registro, sesión y perfil del jugador. Delega en el backend activo (Supabase o demo).
 */
import { authBackend, esDemo } from "./datos/index.js";

/** Normaliza un celular argentino a 549 + característica + número (ej. 3455454907 → 5493455454907). */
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

export async function actualizarPerfil({ nombre, apellido, celular }) {
  const cel = normalizarCelular(celular);
  if (!cel) throw new Error("Revisá el celular (ej. 3455454907).");
  await authBackend.actualizarPerfil({ nombre: nombre.trim(), apellido: apellido.trim(), celular: cel });
  cachePerfil = undefined;
}

export async function salir() {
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
