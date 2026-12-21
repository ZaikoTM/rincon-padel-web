/**
 * RINCÓN PÁDEL — padel/albumes.js
 * Agrupa las fotos por torneo: el torneo más nuevo primero y, al final, las que no son de ninguno.
 */
export function albumesDeFotos(fotos) {
  const grupos = new Map();
  for (const f of fotos) {
    const clave = f.slug || "club";
    if (!grupos.has(clave)) grupos.set(clave, { slug: clave, nombre: f.slug ? f.torneo : "Fotos del club", fechas: f.fechas || null, fotos: [] });
    grupos.get(clave).fotos.push(f);
  }
  const fecha = (g) => (g.fechas && g.fechas.fecha_inicio) || "";
  return [...grupos.values()].sort((a, b) => (fecha(a) < fecha(b) ? 1 : fecha(a) > fecha(b) ? -1 : 0));
}
