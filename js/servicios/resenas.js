/** Reseñas de jugadores en la web: una por cuenta, visibles cuando el admin las aprueba. */
import { repo, esDemo } from "../datos/index.js";

const TABLA = "resenas";

export async function listarAprobadas() {
  const l = await repo.listar(TABLA, { eq: { estado: "aprobada" } });
  return l.sort((a, b) => (a.creado_en < b.creado_en ? 1 : -1));
}
export const miResena = (perfilId) => repo.obtener(TABLA, "perfil_id", perfilId);

/** Guarda (crea o edita) la reseña del jugador. Siempre vuelve a revisión del admin. */
export async function guardarResena(perfil, { estrellas, texto }, existente = null) {
  const t = String(texto || "").trim();
  if (!(estrellas >= 1 && estrellas <= 5)) throw new Error("Elegí de 1 a 5 estrellas.");
  if (t.length < 10) throw new Error("Contanos un poco más (al menos 10 letras).");
  if (t.length > 500) throw new Error("La reseña puede tener hasta 500 letras.");
  // En Supabase el nombre y el estado los pone la base; en la demo los armamos acá.
  const extra = esDemo ? { nombre: `${perfil.nombre || "Jugador"}${perfil.apellido ? " " + perfil.apellido.trim().charAt(0) + "." : ""}`, estado: "pendiente" } : {};
  if (existente) return repo.actualizar(TABLA, existente.id, { estrellas, texto: t, ...extra, ...(esDemo ? { editado_en: new Date().toISOString() } : {}) });
  return repo.insertar(TABLA, { perfil_id: perfil.id, estrellas, texto: t, ...extra });
}
export const borrarResena = (id) => repo.borrar(TABLA, id);

/* Admin */
export async function listarTodasAdmin() {
  const l = await repo.listar(TABLA, {});
  const orden = { pendiente: 0, aprobada: 1, rechazada: 2 };
  return l.sort((a, b) => orden[a.estado] - orden[b.estado] || (a.creado_en < b.creado_en ? 1 : -1));
}
export const moderarResena = (id, cambios) => repo.actualizar(TABLA, id, cambios);

export function promedio(lista) {
  if (!lista.length) return null;
  return lista.reduce((s, r) => s + Number(r.estrellas), 0) / lista.length;
}
export const estrellasTexto = (n) => "★".repeat(Math.round(n)) + "☆".repeat(5 - Math.round(n));
