/**
 * Jugadores disponibles para turnos ("Quiero jugar"), sin cuentas.
 * Públicos: nombre, día, rango horario, categoría, posición y WhatsApp (los publica el jugador).
 */
import { servidor, repo } from "../datos/index.js";
import { hoyAR, minutosAHora } from "../padel/tiempo.js";
import { nombreLargo } from "../padel/categorias.js";

export const POSICIONES = { drive: "Drive", reves: "Revés", cualquiera: "Cualquier lado" };
export const BUSCA = {
  pareja: { corto: "Busca compañero/a", largo: "Busco compañero/a para armar pareja" },
  rivales: { corto: "Buscan rivales", largo: "Ya tenemos pareja, buscamos rivales" },
  completar: { corto: "Se suma a completar", largo: "Me sumo a un partido al que le falte uno" },
  falta: { corto: "¡Falta uno!", largo: "Tenemos partido y nos falta gente" },
};
export const esFalta = (a) => a.busca === "falta";
export const textoFaltan = (n) => (Number(n) === 1 ? "Falta 1" : `Faltan ${Number(n) || 1}`);
export const CATEGORIAS_DISPONIBLES = ["Principiante", "8C", "7C", "6C", "5C", "4C", "3C", "8D", "7D", "6D", "5D", "4D", "3D"];
export const nombreCategoria = (c) => (c === "Principiante" ? "Principiante" : nombreLargo(c));

const CLAVE_MIS = "rp-mis-avisos";
const CLAVE_DISP = "rp-dispositivo";

export function dispositivo() {
  let d = localStorage.getItem(CLAVE_DISP);
  if (!d) { d = (crypto.randomUUID?.() || String(Math.random()).slice(2)) ; localStorage.setItem(CLAVE_DISP, d); }
  return d;
}
export function misAvisos() {
  try { return JSON.parse(localStorage.getItem(CLAVE_MIS)) || {}; } catch { return {}; }
}
function guardarMio(id, codigo) {
  const m = misAvisos(); m[id] = codigo; localStorage.setItem(CLAVE_MIS, JSON.stringify(m));
}
function olvidarMio(id) {
  const m = misAvisos(); delete m[id]; localStorage.setItem(CLAVE_MIS, JSON.stringify(m));
}

/** Momento (ms) en que termina el aviso. */
export function finAviso(a) {
  const [y, mo, d] = a.fecha.split("-").map(Number);
  return Date.UTC(y, mo - 1, d, 3, 0) + Number(a.hasta) * 60000; // 00:00 AR = 03:00 UTC
}
export const vigente = (a) => finAviso(a) > Date.now();

export async function listarDisponibles() {
  const lista = await servidor.listarDisponibles(hoyAR());
  return lista.filter(vigente).sort((a, b) => (a.fecha === b.fecha ? a.desde - b.desde : a.fecha < b.fecha ? -1 : 1));
}

export async function publicarDisponible(datos) {
  const r = await servidor.publicarDisponible({ ...datos, dispositivo: dispositivo() });
  guardarMio(r.id, r.codigo);
  return r;
}

export async function borrarDisponible(id, codigo) {
  await servidor.borrarDisponible(id, codigo);
  olvidarMio(id);
}

export function linkBorrar(id, codigo) {
  return `${location.origin}${location.pathname.replace(/[^/]*$/, "")}disponibles.html?borrar=${encodeURIComponent(id)}&c=${encodeURIComponent(codigo)}`;
}

export async function actualizarFaltaUno(id, codigo, faltan) {
  await servidor.actualizarFaltaUno(id, codigo, faltan);
  if (faltan <= 0) olvidarMio(id);
}

/** Mensaje armado para escribirle por WhatsApp. */
export function linkWhatsApp(a, diaTexto) {
  if (a.busca === "falta") {
    const t = `Hola ${a.nombre.split(" ")[0]}! Vi en Rincón Pádel que les falta uno ${diaTexto} a las ${minutosAHora(a.desde % 1440)} (${nombreCategoria(a.categoria)}). ¡Me sumo! ¿Sigue en pie?`;
    return `https://wa.me/${a.celular}?text=${encodeURIComponent(t)}`;
  }
  const txt = `Hola ${a.nombre.split(" ")[0]}! Vi tu aviso en Rincón Pádel (jugadores disponibles): ${diaTexto} de ${minutosAHora(a.desde % 1440)} a ${minutosAHora(a.hasta % 1440)}, ${nombreCategoria(a.categoria)}. ¿Jugamos?`;
  return `https://wa.me/${a.celular}?text=${encodeURIComponent(txt)}`;
}

/* Admin (moderación) */
export const listarTodosAdmin = () => repo.listar("disponibles", { gte: { fecha: hoyAR() }, orden: "fecha" });
export const ocultarAviso = (id, oculto = true) => repo.actualizar("disponibles", id, { oculto });
export const borrarAvisoAdmin = (id) => repo.borrar("disponibles", id);
