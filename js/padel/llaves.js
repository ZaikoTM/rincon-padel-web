/**
 * RINCÓN PÁDEL — padel/llaves.js
 * Cuadro eliminatorio de cualquier tamaño (con "byes" si no es potencia de 2).
 * Reemplaza la llave fija de 16 del proyecto anterior.
 */

const NOMBRES_RONDA = { 1: "Final", 2: "Semifinal", 4: "Cuartos", 8: "Octavos", 16: "16avos", 32: "32avos" };

export function nombreRonda(partidosEnRonda) {
  return NOMBRES_RONDA[partidosEnRonda] || `Ronda de ${partidosEnRonda * 2}`;
}

function potenciaDe2(n) {
  let p = 1;
  while (p < n) p *= 2;
  return p;
}

/** Orden estándar de siembra: para 8 → [1,8,4,5,2,7,3,6] (1 y 2 solo se cruzan en la final). */
export function ordenSiembra(tamanio) {
  let orden = [1];
  while (orden.length < tamanio) {
    const n = orden.length * 2;
    orden = orden.flatMap((s) => [s, n + 1 - s]);
  }
  return orden;
}

/**
 * Ordena clasificados de zonas para sembrar: primero los 1º (por zona), después los 2º, etc.
 * Prueba rotaciones del orden de los no-primeros hasta que ninguna pareja cruce en primera ronda
 * con otra de su misma zona.
 * @param {{zona:string, posicion:number, pareja:any}[]} clasificados
 */
export function sembrarDesdeZonas(clasificados, tamanio = potenciaDe2(clasificados.length)) {
  const porZona = (a, b) => a.zona.localeCompare(b.zona);
  // Los que tienen ventaja (1º de zona de 4) van primero en la siembra: son los que reciben "bye".
  const primeros = clasificados.filter((c) => c.posicion === 1).sort((a, b) => (b.ventaja ? 1 : 0) - (a.ventaja ? 1 : 0) || porZona(a, b));
  const resto = clasificados.filter((c) => c.posicion !== 1).sort((a, b) => a.posicion - b.posicion || porZona(a, b));
  const orden = ordenSiembra(tamanio);

  // Penalidad por cruces tempranos entre parejas de la misma zona:
  // mismo partido de primera ronda = 100, mismo bloque de 4 = 10, mismo bloque de 8 = 1.
  const conflictos = (lista) => {
    const pos = new Map();
    orden.forEach((seed, slot) => { const c = lista[seed - 1]; if (c) pos.set(c, slot); });
    const items = [...pos.entries()];
    let n = 0;
    for (let i = 0; i < items.length; i++) {
      for (let j = i + 1; j < items.length; j++) {
        if (items[i][0].zona !== items[j][0].zona) continue;
        const a = items[i][1], b = items[j][1];
        if (a >> 1 === b >> 1) n += 100;
        else if (a >> 2 === b >> 2) n += 10;
        else if (a >> 3 === b >> 3) n += 1;
      }
    }
    return n;
  };

  let mejor = [...primeros, ...resto];
  let mejorN = conflictos(mejor);
  for (const base of [resto, [...resto].reverse()]) {
    for (let k = 0; k < base.length && mejorN > 0; k++) {
      const rot = [...base.slice(k), ...base.slice(0, k)];
      const cand = [...primeros, ...rot];
      const n = conflictos(cand);
      if (n < mejorN) { mejor = cand; mejorN = n; }
    }
  }
  // Mejora local: intercambiar parejas de la misma posición de zona (2º con 2º, 3º con 3º, 1º sin ventaja entre sí).
  let mejoro = true;
  while (mejoro && mejorN > 0) {
    mejoro = false;
    for (let i = 0; i < mejor.length; i++) {
      for (let j = i + 1; j < mejor.length; j++) {
        if (mejor[i].posicion !== mejor[j].posicion || !!mejor[i].ventaja !== !!mejor[j].ventaja) continue;
        const cand = [...mejor];
        [cand[i], cand[j]] = [cand[j], cand[i]];
        const n = conflictos(cand);
        if (n < mejorN) { mejor = cand; mejorN = n; mejoro = true; }
      }
    }
  }
  return mejor;
}

/**
 * Genera el cuadro.
 * @param {any[]} sembrados  lista ordenada (sembrado 1 primero). Puede contener objetos o ids.
 * @returns {{rondas: {nombre:string, partidos:{id:string, ronda:number, pos:number, pareja1:any, pareja2:any, bye:boolean, siguiente:string|null, slot:1|2|null}[]}[]}}
 */
export function generarLlave(sembrados, tamanio = potenciaDe2(sembrados.length)) {
  if (sembrados.length < 2) throw new Error("Hacen falta al menos 2 parejas para la llave.");
  if (tamanio < sembrados.length) tamanio = potenciaDe2(sembrados.length);
  const orden = ordenSiembra(tamanio);
  return construirLlave(orden.map((s) => sembrados[s - 1] ?? null));
}

/**
 * Llave armada a mano: `cruces` son los partidos de la primera ronda, en orden de arriba hacia abajo,
 * cada uno [pareja1, pareja2]. null = lugar vacío: si el rival existe, pasa directo a la ronda siguiente.
 * Un cruce con los dos lugares vacíos no se juega (sirve para llaves "desparejas", ej. 9 parejas donde
 * el 1º de una zona entra recién en semifinales). La cantidad de cruces tiene que ser potencia de 2.
 * Las parejas pueden ser ids o referencias de zona ("zona:Zona A#2"): se tratan igual.
 */
export function llaveDesdeCruces(cruces) {
  const n = cruces.length;
  if (n < 1 || (n & (n - 1)) !== 0) throw new Error("La primera ronda tiene que tener 1, 2, 4, 8 o 16 partidos.");
  const usadas = cruces.flat().filter(Boolean);
  if (usadas.length < 2) throw new Error("Elegí al menos 2 parejas.");
  if (new Set(usadas).size !== usadas.length) throw new Error("Hay una pareja repetida en dos cruces.");
  return construirLlave(cruces.flat().map((x) => x || null));
}

function construirLlave(slots) {
  const tamanio = slots.length;
  const rondas = [];
  let enRonda = tamanio / 2;
  let r = 0;
  while (enRonda >= 1) {
    const partidos = [];
    for (let i = 0; i < enRonda; i++) {
      partidos.push({
        id: `R${r}-${i}`,
        ronda: r,
        pos: i,
        pareja1: r === 0 ? slots[i * 2] : null,
        pareja2: r === 0 ? slots[i * 2 + 1] : null,
        bye: false,
        vacio: false,
        siguiente: enRonda > 1 ? `R${r + 1}-${Math.floor(i / 2)}` : null,
        slot: enRonda > 1 ? (i % 2 === 0 ? 1 : 2) : null,
      });
    }
    rondas.push({ nombre: nombreRonda(enRonda), partidos });
    enRonda /= 2;
    r++;
  }

  // 1) Qué partidos no se juegan: en primera ronda, si falta un rival (bye) o faltan los dos (vacío).
  //    En las rondas siguientes, si uno de los dos partidos que lo alimentan está vacío, también es bye.
  for (const p of rondas[0].partidos) {
    const n = (p.pareja1 !== null) + (p.pareja2 !== null);
    p.vacio = n === 0;
    p.bye = n < 2;
  }
  for (let k = 1; k < rondas.length; k++) {
    for (const p of rondas[k].partidos) {
      const [f1, f2] = [rondas[k - 1].partidos[p.pos * 2], rondas[k - 1].partidos[p.pos * 2 + 1]];
      p.vacio = f1.vacio && f2.vacio;
      p.bye = f1.vacio || f2.vacio;
    }
  }
  const final = rondas[rondas.length - 1].partidos[0];
  if (final.bye) throw new Error("Con esos cruces no hay final: repartí las parejas en las dos mitades de la llave.");

  // 2) Los que pasan directo avanzan ya (ronda por ronda, así un bye encadenado llega hasta donde juega).
  for (const ronda of rondas) {
    for (const p of ronda.partidos) {
      if (!p.bye || p.vacio) continue;
      const pasa = p.pareja1 ?? p.pareja2;
      if (pasa !== null) avanzar(rondas, p, pasa);
    }
  }

  // 3) Un partido que se juega y cuyo ganador cae en un bye pasa directo al partido donde de verdad juega.
  const porId = new Map(rondas.flatMap((x) => x.partidos).map((p) => [p.id, p]));
  for (const p of porId.values()) {
    if (p.bye) continue;
    let sig = p.siguiente ? porId.get(p.siguiente) : null;
    while (sig && sig.bye) {
      p.siguiente = sig.siguiente;
      p.slot = sig.slot;
      sig = sig.siguiente ? porId.get(sig.siguiente) : null;
    }
  }

  // 4) Nombre de cada partido que se juega: "Octavos 1", "Cuartos 3", "Final".
  for (const ronda of rondas) {
    const reales = ronda.partidos.filter((p) => !p.bye);
    reales.forEach((p, i) => { p.nombre = reales.length > 1 ? `${ronda.nombre} ${i + 1}` : ronda.nombre; });
  }
  return { rondas };
}

/**
 * Cuántas parejas con ventaja pueden saltear la primera ronda (bye) en un cuadro de n parejas.
 * El cuadro es la potencia de 2 siguiente: los "byes" van a los mejores sembrados, empezando por los que tienen ventaja.
 */
export function byesDisponibles(n) {
  return potenciaDe2(Math.max(n, 2)) - n;
}

/** Coloca al ganador en el partido siguiente. Muta la estructura y la devuelve. */
export function avanzar(rondas, partido, ganadorPareja) {
  if (!partido.siguiente) return rondas;
  const sig = rondas.flatMap((r) => r.partidos).find((p) => p.id === partido.siguiente);
  if (sig) sig[partido.slot === 1 ? "pareja1" : "pareja2"] = ganadorPareja;
  return rondas;
}
