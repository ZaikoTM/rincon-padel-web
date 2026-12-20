/**
 * RINCÓN PÁDEL — padel/zonas.js
 * Armado de zonas (grupos) y tabla de posiciones.
 * Lógica tomada del proyecto anterior (zonas de 3 y 4 maximizando las de 4) y mejorada.
 */
import { ganador, totales } from "./resultados.js";

const LETRAS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";

/**
 * Cuántas zonas de 4 y de 3 hacen falta para n parejas.
 * Maximiza zonas de 4. Para 5 parejas devuelve una zona de 5 (todos contra todos).
 */
export function distribucionZonas(n) {
  if (n < 3) throw new Error(`Hacen falta al menos 3 parejas (hay ${n}).`);
  if (n === 5) return { de5: 1, de4: 0, de3: 0 };
  for (let de4 = Math.floor(n / 4); de4 >= 0; de4--) {
    const resto = n - de4 * 4;
    if (resto % 3 === 0) return { de5: 0, de4, de3: resto / 3 };
  }
  throw new Error(`No se pueden repartir ${n} parejas en zonas de 3 y 4.`);
}

/** Mezcla (Fisher–Yates). Se puede pasar un generador para tests. */
export function mezclar(lista, aleatorio = Math.random) {
  const a = [...lista];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(aleatorio() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/**
 * Reparte parejas (ids) en zonas. Si vienen "cabezas de serie" (las primeras de la lista
 * con opciones.cabezas = k), se ponen una por zona antes de mezclar el resto.
 * @returns {{nombre:string, parejas:any[]}[]}
 */
export function armarZonas(parejas, { mezclarParejas = true, cabezas = 0, aleatorio = Math.random } = {}) {
  const { de5, de4, de3 } = distribucionZonas(parejas.length);
  const tamanios = [...Array(de5).fill(5), ...Array(de4).fill(4), ...Array(de3).fill(3)];
  const zonas = tamanios.map((t, i) => ({ nombre: `Zona ${LETRAS[i]}`, tamanio: t, parejas: [] }));

  const cabezasLista = parejas.slice(0, Math.min(cabezas, zonas.length));
  let resto = parejas.slice(cabezasLista.length);
  if (mezclarParejas) resto = mezclar(resto, aleatorio);

  cabezasLista.forEach((p, i) => zonas[i].parejas.push(p));
  for (const p of resto) {
    const z = zonas.find((z) => z.parejas.length < z.tamanio);
    z.parejas.push(p);
  }
  return zonas.map(({ nombre, parejas }) => ({ nombre, parejas }));
}

/** Todos contra todos, en un orden que evita que una pareja juegue dos seguidos cuando se puede. */
export function cruces(parejas) {
  const n = parejas.length;
  if (n === 3) return [[0, 1], [0, 2], [1, 2]].map(([a, b]) => [parejas[a], parejas[b]]);
  if (n === 4) return [[0, 1], [2, 3], [0, 2], [1, 3], [0, 3], [1, 2]].map(([a, b]) => [parejas[a], parejas[b]]);
  // Genérico (método del círculo)
  const lista = [...parejas];
  if (lista.length % 2) lista.push(null);
  const m = lista.length;
  const salida = [];
  for (let r = 0; r < m - 1; r++) {
    for (let i = 0; i < m / 2; i++) {
      const a = lista[i], b = lista[m - 1 - i];
      if (a !== null && b !== null) salida.push([a, b]);
    }
    lista.splice(1, 0, lista.pop());
  }
  return salida;
}

/**
 * Tabla de posiciones de una zona.
 * @param {any[]} parejas ids
 * @param {{pareja1:any, pareja2:any, sets:number[][]|null}[]} partidos
 * Orden: partidos ganados, diferencia de sets, diferencia de games, resultado entre ellos.
 */
export function tablaPosiciones(parejas, partidos) {
  const fila = new Map(parejas.map((p) => [p, { pareja: p, pj: 0, pg: 0, pp: 0, sf: 0, sc: 0, gf: 0, gc: 0 }]));
  const jugados = partidos.filter((p) => p.sets && p.sets.length);
  for (const p of jugados) {
    const a = fila.get(p.pareja1), b = fila.get(p.pareja2);
    if (!a || !b) continue;
    const t = totales(p.sets, p.formato_resultado);
    const g = ganador(p.sets);
    a.pj++; b.pj++;
    a.sf += t.sets1; a.sc += t.sets2; b.sf += t.sets2; b.sc += t.sets1;
    a.gf += t.games1; a.gc += t.games2; b.gf += t.games2; b.gc += t.games1;
    if (g === 1) { a.pg++; b.pp++; } else { b.pg++; a.pp++; }
  }
  const tabla = [...fila.values()].map((f) => ({ ...f, ds: f.sf - f.sc, dg: f.gf - f.gc, pts: f.pg * 2 + f.pp }));
  const entreEllos = (x, y) => {
    const p = jugados.find(
      (m) => (m.pareja1 === x.pareja && m.pareja2 === y.pareja) || (m.pareja1 === y.pareja && m.pareja2 === x.pareja)
    );
    if (!p) return 0;
    const ganoX = (ganador(p.sets) === 1) === (p.pareja1 === x.pareja);
    return ganoX ? -1 : 1;
  };
  tabla.sort((x, y) => y.pg - x.pg || y.ds - x.ds || y.dg - x.dg || entreEllos(x, y));
  return tabla.map((f, i) => ({ ...f, posicion: i + 1 }));
}

/** ¿Están todos los partidos de la zona jugados? */
export function zonaTerminada(partidos) {
  return partidos.length > 0 && partidos.every((p) => p.sets && p.sets.length);
}

/* ============================================================
   Zonas de 4 con formato "ganadores / perdedores"
   Ronda 1: 1 vs 4 y 2 vs 3.
   Ronda 2: ganador vs ganador (partido de ganadores) y perdedor vs perdedor (partido de perdedores).
   Posiciones: 1º ganador del de ganadores · 2º perdedor del de ganadores ·
               3º ganador del de perdedores · 4º perdedor del de perdedores (eliminado).
   ============================================================ */

/** Partidos de la ronda 1 de una zona de 4 (formato ganadores/perdedores). */
export function crucesGP(parejas) {
  if (parejas.length !== 4) throw new Error("El formato ganadores/perdedores es para zonas de 4.");
  return [
    { pareja1: parejas[0], pareja2: parejas[3], zona_ronda: 1, zona_cruce: "r1a" },
    { pareja1: parejas[1], pareja2: parejas[2], zona_ronda: 1, zona_cruce: "r1b" },
  ];
}

const jugado = (p) => p && p.sets && p.sets.length;
const ganadorDe = (p) => (ganador(p.sets) === 1 ? p.pareja1 : p.pareja2);
const perdedorDe = (p) => (ganador(p.sets) === 1 ? p.pareja2 : p.pareja1);

/**
 * Con la ronda 1 terminada, quiénes juegan la ronda 2.
 * @returns {null | {ganadores:[any,any], perdedores:[any,any]}}
 */
export function ronda2GP(partidos) {
  const a = partidos.find((p) => p.zona_cruce === "r1a");
  const b = partidos.find((p) => p.zona_cruce === "r1b");
  if (!jugado(a) || !jugado(b)) return null;
  return { ganadores: [ganadorDe(a), ganadorDe(b)], perdedores: [perdedorDe(a), perdedorDe(b)] };
}

/**
 * Posiciones de una zona ganadores/perdedores. Si falta algún resultado, las posiciones
 * que todavía no se saben quedan en null.
 * @returns {{posicion:number, pareja:any|null}[]}
 */
export function posicionesGP(partidos) {
  const g = partidos.find((p) => p.zona_cruce === "ganadores");
  const p = partidos.find((x) => x.zona_cruce === "perdedores");
  return [
    { posicion: 1, pareja: jugado(g) ? ganadorDe(g) : null },
    { posicion: 2, pareja: jugado(g) ? perdedorDe(g) : null },
    { posicion: 3, pareja: jugado(p) ? ganadorDe(p) : null },
    { posicion: 4, pareja: jugado(p) ? perdedorDe(p) : null },
  ];
}

/** ¿La zona usa el formato ganadores/perdedores? */
export const esZonaGP = (zona) => zona.formato === "gp";

/** Cuántos clasifican por defecto: zona de 4 GP → 3 (el 1º con ventaja); zonas de 3 o todos contra todos → 2. */
export function clasificanPorDefecto(zona) {
  return esZonaGP(zona) ? 3 : 2;
}
