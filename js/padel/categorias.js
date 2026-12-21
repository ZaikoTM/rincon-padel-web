/**
 * RINCÓN PÁDEL — padel/categorias.js
 * Nombres legibles de las categorías: 7C → "7ª Caballeros", S12D → "Suma 12 Damas".
 */
export const RAMAS = { C: "Caballeros", D: "Damas", M: "Mixto" };

export function ramaDe(cod) {
  const c = String(cod).toUpperCase();
  if (/^S?\d+C$/.test(c)) return "C";
  if (/^S?\d+D$/.test(c)) return "D";
  return "M";
}
export const esSuma = (cod) => /^S\d+/i.test(String(cod));

/** Nombre corto dentro de su rama: "7ª", "Suma 12", "Mixto". */
export function nombreCorto(cod) {
  const m = String(cod).match(/^(S)?(\d+)([CD])$/i);
  if (!m) return String(cod);
  return m[1] ? `Suma ${m[2]}` : `${m[2]}ª`;
}
/** Nombre completo: "7ª Caballeros", "Suma 12 Damas", "Mixto". */
export function nombreLargo(cod) {
  return /^(S)?\d+[CD]$/i.test(String(cod)) ? `${nombreCorto(cod)} ${RAMAS[ramaDe(cod)]}` : String(cod);
}

/* ---------- Recategorizar jugadores ---------- */
/** De la más baja a la más alta. */
export const NIVELES = [8, 7, 6, 5, 4, 3, 2, 1];
/** Categoría de un jugador en una rama ("8C") o null. */
export const categoriaEnRama = (cats, rama) => (cats || []).find((c) => !esSuma(c) && ramaDe(c) === rama) || null;

/**
 * Qué cambia al recategorizar a uno o varios jugadores en una rama.
 * @param destino "subir" | "bajar" (un escalón) o el número de la categoría (7)
 * @returns {{cambios: {jugador, de, a, tipo: "ascenso"|"descenso", categorias: string[]}[], sinCambio: object[]}}
 *   sinCambio: los que no juegan en esa rama, ya están en esa categoría o no tienen más escalones.
 */
export function planRecategorizar(jugadores, rama, destino) {
  const cambios = [], sinCambio = [];
  for (const jugador of jugadores) {
    const de = categoriaEnRama(jugador.categorias, rama);
    const antes = parseInt(de);
    const despues = destino === "subir" ? antes - 1 : destino === "bajar" ? antes + 1 : Number(destino);
    if (!de || despues === antes || !NIVELES.includes(despues)) { sinCambio.push(jugador); continue; }
    const a = `${despues}${rama}`;
    cambios.push({ jugador, de, a, tipo: despues < antes ? "ascenso" : "descenso", categorias: jugador.categorias.map((c) => (c === de ? a : c)) });
  }
  return { cambios, sinCambio };
}
