/**
 * RINCÓN PÁDEL — padel/resultados.js
 * Resultado de un partido. Se guarda como arreglo de sets: [[6,4],[3,6],[10,8]] (games de pareja1, games de pareja2).
 * Formatos del torneo:
 *  - "tradicional": 2 sets a 6 games (en 6-6 se juega tie-break → 7-6). Si quedan 1 a 1, súper tie-break a 10.
 *  - "americano4": 2 sets a 4 games (en 3-3 tie-break → 4-3). Si quedan 1 a 1, tie-break a 7 y el ganador pasa.
 * Además cada partido puede tener su propio formato (partidos.formato_resultado), elegido al cargar el resultado:
 *  "g<games>-<desempate>", con games 4 o 6 y desempate tb7 (tie-break a 7), stb10 (súper tie-break a 10), stb11 (súper tie-break a 11) o set (tercer set).
 *  Ej. "g4-set" = sets a 4 games y tercer set; "g6-stb10" = igual que tradicional.
 */
export const FORMATOS_PARTIDO = {
  tradicional: { nombre: "Tradicional: 2 sets a 6 + súper tie-break", games: 6, desempate: 10, ejemplo: "6-4 3-6 10-8", desempateNombre: "súper tie-break a 10" },
  americano4: { nombre: "Americano: 2 sets a 4 games + tie-break", games: 4, desempate: 7, ejemplo: "4-2 3-4 7-5", desempateNombre: "tie-break a 7" },
};
FORMATOS_PARTIDO.tradicional.clave = "g6-stb10";
FORMATOS_PARTIDO.americano4.clave = "g4-tb7";

/** Opciones que el admin puede combinar al cargar un resultado. */
export const GAMES_POR_SET = [4, 6];
export const DESEMPATES = {
  tb7: { corto: "Tie-break a 7", nombre: "tie-break a 7", desempate: 7 },
  stb10: { corto: "Súper tie-break a 10", nombre: "súper tie-break a 10", desempate: 10 },
  stb11: { corto: "Súper tie-break a 11", nombre: "súper tie-break a 11", desempate: 11 },
  set: { corto: "Tercer set", nombre: "tercer set", desempate: 0 },
};

/** Arma la clave de formato de un partido: claveFormato(4, "set") → "g4-set". */
export const claveFormato = (games, desempate) => `g${games}-${desempate}`;

/** Devuelve la descripción completa de un formato (del torneo o de un partido). */
export function formatoPartido(formato) {
  if (formato && typeof formato === "object") return formato;
  if (FORMATOS_PARTIDO[formato]) {
    const f = FORMATOS_PARTIDO[formato];
    return { ...f, tercerSet: false, tipoDesempate: f.desempate === 10 ? "stb10" : "tb7" };
  }
  const m = String(formato || "").match(/^g(\d{1,2})-(tb7|stb10|stb11|set)$/);
  if (!m) return formatoPartido("tradicional");
  const games = Number(m[1]);
  const d = DESEMPATES[m[2]];
  const ej = games === 4 ? ["4-2", "3-4"] : ["6-4", "3-6"];
  const ejD = m[2] === "set" ? (games === 4 ? "4-1" : "6-3") : m[2] === "tb7" ? "7-5" : m[2] === "stb11" ? "11-8" : "10-8";
  return {
    clave: claveFormato(games, m[2]),
    nombre: `2 sets a ${games} games + ${d.nombre}`,
    games,
    desempate: d.desempate,
    tercerSet: m[2] === "set",
    tipoDesempate: m[2],
    ejemplo: `${ej[0]} ${ej[1]} ${ejD}`,
    desempateNombre: d.nombre,
  };
}
const fmt = formatoPartido;

/** Formato con el que se juega/cargó un partido: el suyo propio o, si no tiene, el del torneo. */
export const formatoDePartido = (partido, torneo) => partido?.formato_resultado || torneo?.formato_partido || "tradicional";

/** Set "normal" válido para sets a g games. Sets a 6: 6-0…6-4, 7-5 o 7-6. Sets a 4: 4-0…4-3 (en 3-3 se juega tie-break). */
function setValido(a, b, g) {
  const max = Math.max(a, b);
  const min = Math.min(a, b);
  if (a === b) return false;
  return g === 4 ? max === 4 && min <= 3 : (max === g && min <= g - 2) || (max === g + 1 && (min === g - 1 || min === g));
}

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

/** ¿El set número i (0, 1 o 2) es válido en ese formato? (sin mirar los otros sets) */
export function setValidoEnFormato([a, b], i, formato = "tradicional") {
  const f = fmt(formato);
  if (!Number.isFinite(a) || !Number.isFinite(b) || a === b) return false;
  if (i === 2 && !f.tercerSet) {
    const max = Math.max(a, b), min = Math.min(a, b);
    return !(max < f.desempate || (max > f.desempate && max - min !== 2) || max - min < 2);
  }
  return setValido(a, b, f.games);
}

/** Valida reglas básicas. Tira Error con un mensaje claro. */
export function validarSets(sets, formato = "tradicional") {
  const f = fmt(formato);
  if (!Array.isArray(sets) || sets.length < 2 || sets.length > 3) {
    throw new Error(`El resultado tiene que tener 2 sets, o 2 sets y ${f.desempateNombre}.`);
  }
  sets.forEach(([a, b], i) => {
    if (!Number.isFinite(a) || !Number.isFinite(b)) throw new Error(`No entiendo el set ${i + 1}.`);
    if (a === b) throw new Error(`El set ${i + 1} no puede terminar empatado.`);
    const max = Math.max(a, b);
    const min = Math.min(a, b);
    if (i === 2 && !f.tercerSet) {
      if (max < f.desempate || (max > f.desempate && max - min !== 2) || max - min < 2) {
        throw new Error(`El desempate es ${f.desempateNombre}, con 2 de diferencia (ej. ${f.desempate}-${f.desempate - 2} o ${f.desempate + 2}-${f.desempate}).`);
      }
    } else if (!setValido(a, b, f.games)) {
      throw new Error(`El set ${i + 1} (${a}-${b}) no es válido para sets a ${f.games} games.`);
    }
  });
  const ganados1 = sets.slice(0, 2).filter(([a, b]) => a > b).length;
  if (sets.length === 2 && ganados1 === 1) throw new Error(`Si cada pareja ganó un set, falta el ${f.desempateNombre}.`);
  if (sets.length === 3 && ganados1 !== 1) throw new Error(`Solo se juega ${f.desempateNombre} si quedaron 1 a 1 en sets.`);
  return true;
}

/**
 * Si el resultado no entra en el formato elegido, busca otro formato en el que sí entre
 * (ej. "4-1 0-4 2-4" con formato tie-break → es sets a 4 con tercer set). Devuelve la clave o null.
 */
export function detectarFormato(sets, preferido = "tradicional") {
  const base = fmt(preferido);
  const claves = [];
  const gamesOrden = [base.games, ...GAMES_POR_SET.filter((g) => g !== base.games)];
  for (const g of gamesOrden) for (const d of [base.tipoDesempate, ...Object.keys(DESEMPATES).filter((x) => x !== base.tipoDesempate)]) claves.push(claveFormato(g, d));
  for (const c of claves) {
    try { validarSets(sets, c); return c; } catch { /* sigue */ }
  }
  return null;
}

/** 1 si ganó la pareja 1, 2 si ganó la pareja 2. */
export function ganador(sets) {
  const s1 = sets.filter(([a, b]) => a > b).length;
  const s2 = sets.length - s1;
  return s1 > s2 ? 1 : 2;
}

/** Totales para la tabla. El tie-break de desempate cuenta como set pero NO suma games; un tercer set completo sí. */
export function totales(sets, formato = null) {
  const tercerSet = formato ? fmt(formato).tercerSet : false;
  let sets1 = 0, sets2 = 0, games1 = 0, games2 = 0;
  sets.forEach(([a, b], i) => {
    if (a > b) sets1++; else sets2++;
    if (i < 2 || tercerSet) { games1 += a; games2 += b; }
  });
  return { sets1, sets2, games1, games2 };
}

export function resultadoTexto(sets) {
  return (sets || []).map(([a, b]) => `${a}-${b}`).join(" ");
}
