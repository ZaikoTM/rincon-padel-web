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
