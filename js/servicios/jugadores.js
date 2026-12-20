/**
 * RINCÓN PÁDEL — servicios/jugadores.js
 * Registro de jugadores del club: nombre, apellido, categorías (una por rama, ej. 8C y 7D),
 * celular (solo admin) y la cuenta de usuario asociada.
 * Público: lista sin celulares (vista jugadores_publicos). Admin: tabla completa.
 */
import { repo, servidor, esDemo } from "../datos/index.js";
import { claveJugador, nombreFicha } from "../padel/ranking.js";
import { ramaDe, esSuma } from "../padel/categorias.js";

const txt = (v) => String(v ?? "").trim();
export const nombreJugador = nombreFicha;
export const porNombre = (a, b) => (txt(a.apellido) + " " + txt(a.nombre)).localeCompare(txt(b.apellido) + " " + txt(b.nombre), "es");

/** Pública (ranking, buscador): sin celular. */
export async function listarJugadoresPublicos() {
  const lista = await repo.listar(esDemo ? "jugadores" : "jugadores_publicos");
  return lista.map(({ celular, notas, perfil_id, solicitud_perfil_id, ...resto }) => ({ ...resto, tiene_cuenta: resto.tiene_cuenta ?? !!perfil_id })).sort(porNombre);
}
/** Admin: con celular, cuenta asociada y pedidos. */
export const listarJugadores = async () => (await repo.listar("jugadores")).sort(porNombre);

/** Categorías válidas para un jugador: normales (8C, 7D…), nunca Sumas ni Mixto. */
export const esCategoriaDeJugador = (c) => /^\d+[CD]$/i.test(String(c)) && !esSuma(c);

/** Ordena: Caballeros primero, de 8ª a 1ª. Deja una sola categoría por rama. */
export function normalizarCategorias(cats) {
  const porRama = new Map();
  for (const c of cats || []) if (esCategoriaDeJugador(c)) porRama.set(ramaDe(c), String(c).toUpperCase());
  return [...porRama.values()].sort((a, b) => ramaDe(a).localeCompare(ramaDe(b)) || parseInt(b) - parseInt(a));
}

/** Sube un escalón (8C → 7C). Devuelve null si ya está en 1ª. */
export function ascender(cat) {
  const n = parseInt(cat);
  return n > 1 ? `${n - 1}${cat.slice(-1)}` : null;
}

export async function guardarJugador(j, existentes = []) {
  const nombre = txt(j.nombre), apellido = txt(j.apellido);
  if (!nombre) throw new Error("Poné el nombre del jugador.");
  const clave = claveJugador(`${nombre} ${apellido}`);
  const dup = existentes.find((x) => x.id !== j.id && claveJugador(nombreFicha(x)) === clave);
  if (dup) throw new Error(`Ya existe ${nombreFicha(dup)} en la lista.`);
  const datos = { nombre, apellido, celular: j.celular || null, categorias: normalizarCategorias(j.categorias), notas: txt(j.notas), activo: j.activo !== false };
  if ("perfil_id" in j) { datos.perfil_id = j.perfil_id || null; if (datos.perfil_id) datos.solicitud_perfil_id = null; }
  return j.id ? repo.actualizar("jugadores", j.id, datos) : repo.insertar("jugadores", datos);
}
export const actualizarJugador = (id, cambios) => repo.actualizar("jugadores", id, cambios);
export const borrarJugador = (id) => repo.borrar("jugadores", id);

/** Admin: asociar / desasociar la cuenta de un usuario. */
export const asociarCuenta = (id, perfilId) => repo.actualizar("jugadores", id, { perfil_id: perfilId || null, solicitud_perfil_id: null });
export const rechazarPedido = (id) => repo.actualizar("jugadores", id, { solicitud_perfil_id: null });

/** Jugador: "esta ficha es mía". Devuelve "asociado" o "pendiente". */
export const reclamarJugador = (id) => servidor.reclamarJugador(id);
export const miJugador = () => servidor.miJugador();

/** Admin: inscripciones de torneos vinculadas a un jugador. */
export async function inscripcionesDe(jugador) {
  const clave = claveJugador(nombreFicha(jugador));
  const todas = await repo.listar("inscripciones");
  return todas.filter((i) => i.jugador1_id === jugador.id || i.jugador2_id === jugador.id || [i.jugador1, i.jugador2].some((n) => claveJugador(n) === clave));
}

/** Ascensos de categoría de una ficha (públicos; los anota la base al ascender desde el Panel). */
export const ascensosDe = (jugadorId) =>
  jugadorId ? repo.listar("jugador_ascensos", { eq: { jugador_id: jugadorId }, orden: "fecha" }).catch(() => []) : Promise.resolve([]);
