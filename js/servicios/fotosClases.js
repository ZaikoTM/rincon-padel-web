/** Fotos del carrusel de Clases (después de la foto fija del Profe con sus alumnos). */
import { repo, servidor } from "../datos/index.js";

const TABLA = "fotos_clases";

export async function listarFotosClases({ todas = false } = {}) {
  const lista = await repo.listar(TABLA, { orden: "orden" });
  return lista.filter((f) => todas || f.activo !== false).sort((a, b) => (a.orden ?? 0) - (b.orden ?? 0));
}

export async function agregarFotoClase(blob, pie = "") {
  const url = await servidor.subirImagen(blob, "clases");
  const lista = await repo.listar(TABLA, {});
  const orden = lista.reduce((m, f) => Math.max(m, f.orden ?? 0), 0) + 1;
  return repo.insertar(TABLA, { url, pie: pie.trim() || null, orden, activo: true });
}

export async function reemplazarImagen(foto, blob) {
  const url = await servidor.subirImagen(blob, "clases");
  return repo.actualizar(TABLA, foto.id, { url });
}

export const actualizarFotoClase = (id, cambios) => repo.actualizar(TABLA, id, cambios);
export const borrarFotoClase = (id) => repo.borrar(TABLA, id);

/** Mueve una foto un lugar (dir -1 = antes, +1 = después) y renumera el orden. */
export async function moverFotoClase(id, dir) {
  const lista = await listarFotosClases({ todas: true });
  const i = lista.findIndex((f) => f.id === id), j = i + dir;
  if (i < 0 || j < 0 || j >= lista.length) return;
  [lista[i], lista[j]] = [lista[j], lista[i]];
  await Promise.all(lista.map((f, k) => (f.orden === k + 1 ? null : repo.actualizar(TABLA, f.id, { orden: k + 1 }))));
}
