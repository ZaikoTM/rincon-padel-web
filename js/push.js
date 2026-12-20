/**
 * Notificaciones en el celular del administrador (Web Push). Gratis, sin otra app.
 * En iPhone funciona solo con la web instalada en la pantalla de inicio (iOS 16.4 o más).
 */
import { servidor, esDemo } from "./datos/index.js";

export const pushSoportado = () => "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
export const esIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
export const esApp = () => matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;

function claveABytes(base64) {
  const relleno = "=".repeat((4 - (base64.length % 4)) % 4);
  const b = atob((base64 + relleno).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(b, (c) => c.charCodeAt(0));
}

async function registro() {
  const reg = await navigator.serviceWorker.getRegistration();
  if (reg) return reg;
  return navigator.serviceWorker.register("/sw.js");
}

/** "activo" | "inactivo" | "bloqueado" | "no-soportado" | "instalar-ios" */
export async function estadoPush() {
  if (esIOS() && !esApp()) return "instalar-ios";
  if (!pushSoportado()) return "no-soportado";
  if (Notification.permission === "denied") return "bloqueado";
  const reg = await navigator.serviceWorker.getRegistration();
  const sub = reg && (await reg.pushManager.getSubscription());
  return sub && Notification.permission === "granted" ? "activo" : "inactivo";
}

export async function activarPush() {
  if (esDemo) throw new Error("Las notificaciones funcionan en la web real, no en la demo.");
  if (esIOS() && !esApp()) throw new Error("En iPhone primero instalá la web: Compartir → Agregar a inicio, y activalas desde ahí.");
  if (!pushSoportado()) throw new Error("Este navegador no permite notificaciones. Probá con Chrome.");
  const permiso = await Notification.requestPermission();
  if (permiso !== "granted") throw new Error("No diste permiso. Si lo bloqueaste, habilitalo en los ajustes del navegador para este sitio.");
  const reg = await registro();
  await navigator.serviceWorker.ready;
  const { clave } = await servidor.push("clave");
  let sub = await reg.pushManager.getSubscription();
  if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: claveABytes(clave) });
  const dispositivo = `${esIOS() ? "iPhone" : /android/i.test(navigator.userAgent) ? "Android" : "Compu"} · ${new Date().toLocaleDateString("es-AR")}`;
  await servidor.push("suscribir", { suscripcion: sub.toJSON(), dispositivo });
}

export async function desactivarPush() {
  const reg = await navigator.serviceWorker.getRegistration();
  const sub = reg && (await reg.pushManager.getSubscription());
  if (!sub) return;
  await servidor.push("desuscribir", { endpoint: sub.endpoint }).catch(() => {});
  if (localStorage.getItem("rp-novedades") !== sub.endpoint) await sub.unsubscribe(); // si también recibe novedades, se mantiene
}

export const probarPush = () => servidor.push("probar");

/* ---------- Novedades para jugadores (torneos nuevos, horarios liberados, eventos) ---------- */
const CLAVE_NOV = "rp-novedades";

/** "activo" | "inactivo" | "bloqueado" | "no-soportado" | "instalar-ios" */
export async function estadoNovedades() {
  if (esIOS() && !esApp()) return "instalar-ios";
  if (!pushSoportado()) return "no-soportado";
  if (Notification.permission === "denied") return "bloqueado";
  const reg = await navigator.serviceWorker.getRegistration();
  const sub = reg && (await reg.pushManager.getSubscription());
  return sub && Notification.permission === "granted" && localStorage.getItem(CLAVE_NOV) === sub.endpoint ? "activo" : "inactivo";
}

export async function activarNovedades() {
  if (esDemo) throw new Error("Los avisos funcionan en la web real, no en la demo.");
  if (esIOS() && !esApp()) throw new Error("En iPhone primero instalá la web: Compartir → Agregar a inicio, y activalos desde ahí.");
  if (!pushSoportado()) throw new Error("Este navegador no permite avisos. Probá con Chrome.");
  const permiso = await Notification.requestPermission();
  if (permiso !== "granted") throw new Error("No diste permiso. Si lo bloqueaste, habilitalo en los ajustes del navegador para este sitio.");
  const reg = await registro();
  await navigator.serviceWorker.ready;
  const { clave } = await servidor.push("clave");
  let sub = await reg.pushManager.getSubscription();
  if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: claveABytes(clave) });
  const dispositivo = `${esIOS() ? "iPhone" : /android/i.test(navigator.userAgent) ? "Android" : "Compu"} · ${new Date().toLocaleDateString("es-AR")}`;
  await servidor.push("novedades_alta", { suscripcion: sub.toJSON(), dispositivo });
  localStorage.setItem(CLAVE_NOV, sub.endpoint);
}

export async function desactivarNovedades() {
  const reg = await navigator.serviceWorker.getRegistration();
  const sub = reg && (await reg.pushManager.getSubscription());
  localStorage.removeItem(CLAVE_NOV);
  if (!sub) return;
  await servidor.push("novedades_baja", { endpoint: sub.endpoint }).catch(() => {});
  // Si el mismo dispositivo recibe avisos de admin, la suscripción del navegador se mantiene.
  const { esAdmin } = await import("./auth.js").then((m) => ({ esAdmin: m.esAdmin })).catch(() => ({}));
  const admin = esAdmin ? await esAdmin().catch(() => false) : false;
  if (!admin) await sub.unsubscribe();
}

export const enviarNovedad = (datos) => servidor.push("enviar_novedad", datos);
export const contarNovedades = () => servidor.push("contar_novedades");

/* ---------- Lista de espera: aviso al celular de ESTE dispositivo cuando se libera ---------- */
/** Pide permiso, guarda el dispositivo en el servidor y devuelve su endpoint (o lanza un error con el motivo). */
export async function activarAvisoEspera() {
  if (esDemo) return "demo";
  if (esIOS() && !esApp()) throw new Error("En iPhone el aviso al celular funciona con la web instalada (Compartir → Agregar a inicio). Igual te avisamos por WhatsApp.");
  if (!pushSoportado()) throw new Error("Este navegador no permite avisos. Igual te avisamos por WhatsApp.");
  const permiso = await Notification.requestPermission();
  if (permiso !== "granted") throw new Error("No diste permiso para avisos. Igual te avisamos por WhatsApp.");
  const reg = await registro();
  await navigator.serviceWorker.ready;
  const { clave } = await servidor.push("clave");
  let sub = await reg.pushManager.getSubscription();
  if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: claveABytes(clave) });
  const dispositivo = `${esIOS() ? "iPhone" : /android/i.test(navigator.userAgent) ? "Android" : "Compu"} · ${new Date().toLocaleDateString("es-AR")}`;
  await servidor.push("espera_alta", { suscripcion: sub.toJSON(), dispositivo });
  return sub.endpoint;
}

