/**
 * RINCÓN PÁDEL — padel/resultados.js
 * Resultado de un partido. Se guarda como arreglo de sets: [[6,4],[3,6],[10,8]] (games de pareja1, games de pareja2).
 * Formatos:
 *  - "tradicional": 2 sets a 6 games (en 6-6 se juega tie-break → 7-6). Si quedan 1 a 1, súper tie-break a 10.
 *  - "americano4": 2 sets a 4 games (en 3-3 tie-break → 4-3). Si quedan 1 a 1, tie-break a 7 y el ganador pasa.
 */
export const FORMATOS_PARTIDO = {
  tradicional: { nombre: "Tradicional: 2 sets a 6 + súper tie-break", games: 6, desempate: 10, ejemplo: "6-4 3-6 10-8", desempateNombre: "súper tie-break a 10" },
  americano4: { nombre: "Americano: 2 sets a 4 games + tie-break", games: 4, desempate: 7, ejemplo: "4-2 3-4 7-5", desempateNombre: "tie-break a 7" },
};
const fmt = (formato) => FORMATOS_PARTIDO[formato] || FORMATOS_PARTIDO.tradicional;

/** "6-4 3-6 10-8" → [[6,4],[3,6],[10,8]]. Acepta separadores espacio, coma o barra. */
export function parsearResultado(texto, formato = "tradicional") {
  const partes = String(texto || "")
    .trim()
    .split(/[\s,;/]+/)
    .filter(Boolean);
  const sets = partes.map((p) => {
    const m = p.match(/^(\d{1,2})-(\d{1,2})$/);
    if (!m) throw new Error(`No entiendo "${p}". Usá el formato ${fmt(formato).ejemplo}.`);
    return [Number(m[1]), Number(m[2])];
  });
  validarSets(sets, formato);
  return sets;
}

/** Valida reglas básicas. Tira Error con un mensaje claro. */
export function validarSets(sets, formato = "tradicional") {
  const f = fmt(formato);
  if (!Array.isArray(sets) || sets.length < 2 || sets.length > 3) {
    throw new Error(`El resultado tiene que tener 2 sets, o 2 sets y ${f.desempateNombre}.`);
  }
  sets.forEach(([a, b], i) => {
    if (a === b) throw new Error(`El set ${i + 1} no puede terminar empatado.`);
    const max = Math.max(a, b);
    const min = Math.min(a, b);
    if (i === 2) {
      if (max < f.desempate || (max > f.desempate && max - min !== 2) || max - min < 2) {
        throw new Error(`El desempate es ${f.desempateNombre}, con 2 de diferencia (ej. ${f.desempate}-${f.desempate - 2} o ${f.desempate + 2}-${f.desempate}).`);
      }
    } else {
      const g = f.games;
      // Sets a 6: 6-0…6-4, 7-5 o 7-6 (tie-break). Sets a 4: 4-0…4-2 o 4-3 (en 3-3 se juega tie-break).
      const valido = g === 4 ? max === 4 && min <= 3 : (max === g && min <= g - 2) || (max === g + 1 && (min === g - 1 || min === g));
      if (!valido) throw new Error(`El set ${i + 1} (${a}-${b}) no es válido para sets a ${g} games.`);
    }
  });
  const ganados1 = sets.slice(0, 2).filter(([a, b]) => a > b).length;
  if (sets.length === 2 && ganados1 === 1) throw new Error(`Si cada pareja ganó un set, falta el ${f.desempateNombre}.`);
  if (sets.length === 3 && ganados1 !== 1) throw new Error(`Solo se juega ${f.desempateNombre} si quedaron 1 a 1 en sets.`);
  return true;
}

/** 1 si ganó la pareja 1, 2 si ganó la pareja 2. */
export function ganador(sets) {
  const s1 = sets.filter(([a, b]) => a > b).length;
  const s2 = sets.length - s1;
  return s1 > s2 ? 1 : 2;
}

/** Totales para la tabla. El súper tie-break cuenta como set pero NO suma games. */
export function totales(sets) {
  let sets1 = 0, sets2 = 0, games1 = 0, games2 = 0;
  sets.forEach(([a, b], i) => {
    if (a > b) sets1++; else sets2++;
    if (i < 2) { games1 += a; games2 += b; }
  });
  return { sets1, sets2, games1, games2 };
}

export function resultadoTexto(sets) {
  return (sets || []).map(([a, b]) => `${a}-${b}`).join(" ");
}
