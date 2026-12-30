/**
 * RINCÓN PÁDEL — servicios/clasesGuardadas.js
 * "Mis clases": clases armadas que el profe repite con otros alumnos (privado, solo admin). No llevan puntajes ni datos de nadie.
 */
import { repo } from "../datos/index.js";
import { DIFICULTAD, PUBLICOS, limpiarElegidos } from "../padel/ejercicios.js";

const txt = (v) => String(v ?? "").trim();
export const listarClasesGuardadas = async () => (await repo.listar("clases_guardadas")).sort((a, b) => a.titulo.localeCompare(b.titulo, "es"));

/** Solo lo que sirve para repetirla: los ejercicios sin puntaje, comentario ni si se hicieron. */
export function limpiarClaseGuardada(c) {
  if (!txt(c.titulo)) throw new Error("Poné un título a la clase.");
  const ejercicios = limpiarElegidos(c.ejercicios).map(({ id, parte, min }) => ({ id, parte, min }));
  if (!ejercicios.length) throw new Error("Sumá al menos un ejercicio.");
  return { titulo: txt(c.titulo), trabajar: txt(c.trabajar), ejercicios, publico: PUBLICOS[c.publico] ? c.publico : null, nivel: DIFICULTAD.includes(c.nivel) ? c.nivel : null };
}
export function guardarClase(c) {
  const datos = limpiarClaseGuardada(c);
  return c.id ? repo.actualizar("clases_guardadas", c.id, datos) : repo.insertar("clases_guardadas", datos);
}
export const borrarClase = (id) => repo.borrar("clases_guardadas", id);
