/**
 * RINCÓN PÁDEL — padel/ranking.js
 * Ranking individual por categoría, calculado con los resultados de los torneos.
 * Función pura: recibe torneos, inscripciones (parejas), partidos y la tabla de puntos.
 *
 * Cada jugador suma, por torneo puntuable y categoría, los puntos de la instancia a la que llegó
 * (campeón, final, semi, cuartos…). Los puntos se dan cuando la final de esa categoría ya tiene ganador.
 * Además se cuentan partidos jugados y ganados (de zona y de llave) para la efectividad.
 */

export const PUNTOS_POR_DEFECTO = {
  campeon: 100,
  finalista: 70,
  semifinal: 50,
  cuartos: 30,
  octavos: 20,
  dieciseisavos: 15,
  zona: 10, // jugó el torneo y quedó en zonas
};

/**
 * "José  Pérez " → "jose perez" para reconocer al mismo jugador aunque lo escriban distinto.
 * Las palabras se ordenan, así "Gimenez Valentín" y "Valentin Gimenez" son el mismo jugador
 * (igual que public.clave_jugador en Supabase).
 */
export function claveJugador(nombre) {
  return String(nombre || "")
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .toLowerCase().replace(/[^a-z0-9 ]/g, " ").split(/\s+/).filter(Boolean).sort().join(" ");
}
/** Siempre "Apellido Nombre". */
export const nombreFicha = (j) => `${j.apellido || ""} ${j.nombre || ""}`.replace(/\s+/g, " ").trim();

/** Instancia según cuántos partidos tiene la ronda de la llave (1 = final, 2 = semi…). */
function instanciaPorTamanio(partidosEnRonda) {
  return { 1: "finalista", 2: "semifinal", 4: "cuartos", 8: "octavos" }[partidosEnRonda] || "dieciseisavos";
}

export const NOMBRE_INSTANCIA = {
  campeon: "Campeón", finalista: "Final", semifinal: "Semifinal", cuartos: "Cuartos", octavos: "Octavos", dieciseisavos: "16avos", zona: "Zonas",
};
const ORDEN_INSTANCIA = ["campeon", "finalista", "semifinal", "cuartos", "octavos", "dieciseisavos", "zona"];

/**
 * @returns {{[categoria:string]: Array<{clave, nombre, puntos, torneos, pj, pg, efectividad, mejor, detalle}>}}
 */
export function calcularRanking({ torneos = [], inscripciones = [], partidos = [], puntos = PUNTOS_POR_DEFECTO, fichas = [] }) {
  const pareja = new Map(inscripciones.map((i) => [i.id, i]));
  const torneoPorId = new Map(torneos.map((t) => [t.id, t]));
  const jugadores = new Map(); // `${categoria}|${clave}` → datos
  // Fichas de jugadores del club: dan el nombre "lindo" y hacen que aparezcan aunque no tengan puntos.
  const fichaPorId = new Map(fichas.filter((f) => f.activo !== false).map((f) => [f.id, f]));
  const fichaPorClave = new Map([...fichaPorId.values()].map((f) => [claveJugador(nombreFicha(f)), f]));

  const jugadorDe = (categoria, nombre, fichaId) => {
    const ficha = (fichaId && fichaPorId.get(fichaId)) || fichaPorClave.get(claveJugador(nombre));
    const clave = ficha ? claveJugador(nombreFicha(ficha)) : claveJugador(nombre);
    if (!clave) return null;
    const k = categoria + "|" + clave;
    if (!jugadores.has(k)) jugadores.set(k, { categoria, clave, id: ficha?.id || null, nombre: ficha ? nombreFicha(ficha) : String(nombre).trim(), puntos: 0, torneos: 0, pj: 0, pg: 0, mejor: null, detalle: [] });
    return jugadores.get(k);
  };
  const ambos = (insc) => (insc ? [[insc.jugador1, insc.jugador1_id], [insc.jugador2, insc.jugador2_id]].map(([n, id]) => jugadorDe(insc.categoria, n, id)).filter(Boolean) : []);
  for (const f of fichaPorId.values()) for (const c of f.categorias || []) { const j = jugadorDe(c, nombreFicha(f), f.id); if (j) j.ficha = true; }

  // Partidos jugados y ganados (cualquier torneo publicado).
  for (const p of partidos) {
    if (p.bye || !p.sets || !p.sets.length || !p.ganador || !p.pareja1 || !p.pareja2) continue;
    if (!torneoPorId.has(p.torneo_id)) continue;
    for (const id of [p.pareja1, p.pareja2]) {
      for (const j of ambos(pareja.get(id))) {
        j.pj++;
        if (p.ganador === id) j.pg++;
      }
    }
  }

  // Puntos por instancia, solo en torneos puntuables con la final definida.
  const grupos = new Map(); // torneo|categoria → partidos
  for (const p of partidos) {
    const k = p.torneo_id + "|" + p.categoria;
    if (!grupos.has(k)) grupos.set(k, []);
    grupos.get(k).push(p);
  }
  for (const [k, ps] of grupos) {
    const [torneoId, categoria] = k.split("|");
    const t = torneoPorId.get(torneoId);
    if (!t || t.es_puntuable === false) continue;
    const llave = ps.filter((p) => p.fase === "llave");
    if (!llave.length) continue;
    const rondaFinal = Math.max(...llave.map((p) => p.ronda));
    const final = llave.find((p) => p.ronda === rondaFinal);
    if (!final || !final.ganador) continue;

    const tamRonda = new Map();
    for (const p of llave) tamRonda.set(p.ronda, (tamRonda.get(p.ronda) || 0) + 1);
    // Instancia de cada pareja = la ronda más avanzada en la que jugó (o pasó por bye).
    const instancia = new Map();
    for (const p of llave.sort((a, b) => a.ronda - b.ronda)) {
      for (const id of [p.pareja1, p.pareja2]) if (id) instancia.set(id, instanciaPorTamanio(tamRonda.get(p.ronda)));
    }
    instancia.set(final.ganador, "campeon");
    // Parejas inscriptas de esa categoría que jugaron zonas pero no llegaron a la llave.
    const enZonas = new Set(ps.filter((p) => p.fase === "zona").flatMap((p) => [p.pareja1, p.pareja2]).filter(Boolean));
    for (const id of enZonas) if (!instancia.has(id)) instancia.set(id, "zona");

    for (const [id, inst] of instancia) {
      const insc = pareja.get(id);
      if (!insc || insc.categoria !== categoria) continue;
      for (const j of ambos(insc)) {
        const pts = Number(puntos[inst]) || 0;
        j.puntos += pts;
        j.torneos++;
        if (!j.mejor || ORDEN_INSTANCIA.indexOf(inst) < ORDEN_INSTANCIA.indexOf(j.mejor)) j.mejor = inst;
        j.detalle.push({ torneo: t.nombre, fecha: t.fecha_inicio, instancia: inst, puntos: pts });
      }
    }
  }

  const porCategoria = {};
  for (const j of jugadores.values()) {
    if (!j.puntos && !j.pj && !j.ficha) continue;
    j.efectividad = j.pj ? j.pg / j.pj : 0;
    j.detalle.sort((a, b) => (a.fecha < b.fecha ? 1 : -1));
    (porCategoria[j.categoria] ||= []).push(j);
  }
  for (const lista of Object.values(porCategoria)) {
    lista.sort((a, b) => b.puntos - a.puntos || b.efectividad - a.efectividad || b.pg - a.pg || a.nombre.localeCompare(b.nombre));
    let pos = 0, anterior = null;
    lista.forEach((j, i) => {
      if (!j.puntos && !j.pj) { j.posicion = null; return; } // anotado en la categoría, todavía sin jugar
      const clave = `${j.puntos}|${j.efectividad}|${j.pg}`;
      if (clave !== anterior) pos = i + 1;
      j.posicion = pos;
      anterior = clave;
    });
  }
  return porCategoria;
}

/**
 * Historial de un jugador (por nombre y apellido): torneos, partidos jugados y resumen.
 * Usa el ranking para la instancia y los puntos de cada torneo terminado.
 */
export function historialJugador({ nombre, torneos = [], inscripciones = [], partidos = [], puntos = PUNTOS_POR_DEFECTO }) {
  const clave = claveJugador(nombre);
  const vacio = { torneos: [], partidos: [], resumen: { torneos: 0, pj: 0, pg: 0, titulos: 0, puntos: 0, efectividad: 0 } };
  if (!clave) return vacio;
  const torneoPorId = new Map(torneos.map((t) => [t.id, t]));
  const pareja = new Map(inscripciones.map((i) => [i.id, i]));
  const mias = inscripciones.filter((i) => torneoPorId.has(i.torneo_id) && [i.jugador1, i.jugador2].some((n) => claveJugador(n) === clave));
  if (!mias.length) return vacio;
  const idsMias = new Set(mias.map((i) => i.id));
  const companero = (i) => (claveJugador(i.jugador1) === clave ? i.jugador2 : i.jugador1);
  const nombrePareja = (i) => (i ? `${i.jugador1} y ${i.jugador2}` : "A definir");

  // Instancia y puntos desde el ranking (por categoría).
  const ranking = calcularRanking({ torneos, inscripciones, partidos, puntos });
  const detalle = new Map(); // torneo nombre|categoria → {instancia, puntos}
  for (const [cat, lista] of Object.entries(ranking)) {
    const j = lista.find((x) => x.clave === clave);
    if (j) for (const d of j.detalle) detalle.set(d.torneo + "|" + cat, d);
  }

  const lt = mias.map((i) => {
    const t = torneoPorId.get(i.torneo_id);
    const d = detalle.get(t.nombre + "|" + i.categoria);
    return { torneo: t, slug: t.slug, categoria: i.categoria, companero: companero(i), instancia: d ? d.instancia : null, puntos: d ? d.puntos : 0, estado: t.estado };
  }).sort((a, b) => ((a.torneo.fecha_inicio || "") < (b.torneo.fecha_inicio || "") ? 1 : -1));

  // Ronda de la final de cada llave (torneo|categoría) para marcar las finales.
  const rondaFinal = new Map();
  for (const p of partidos) if (p.fase === "llave") { const k = p.torneo_id + "|" + p.categoria; rondaFinal.set(k, Math.max(rondaFinal.get(k) ?? 0, Number(p.ronda) || 0)); }
  const lp = [];
  for (const p of partidos) {
    if (p.bye) continue;
    const mio = idsMias.has(p.pareja1) ? p.pareja1 : idsMias.has(p.pareja2) ? p.pareja2 : null;
    if (!mio) continue;
    const yoPrimero = mio === p.pareja1;
    const rival = pareja.get(yoPrimero ? p.pareja2 : p.pareja1);
    const jugado = !!(p.ganador && p.sets && p.sets.length);
    const sets = jugado ? p.sets.map(([a, b]) => (yoPrimero ? [a, b] : [b, a])) : [];
    const t = torneoPorId.get(p.torneo_id);
    lp.push({
      id: p.id, torneo: t.nombre, torneoId: t.id, slug: t.slug, categoria: p.categoria, inicio: p.inicio || null, fecha: p.inicio || t.fecha_inicio || null,
      fase: p.fase === "llave" ? "llave" : "zona",
      esFinal: p.fase === "llave" && rondaFinal.get(p.torneo_id + "|" + p.categoria) === (Number(p.ronda) || 0),
      instancia: p.fase === "zona" ? "Zona" : p.ronda_nombre || p.nombre_partido || "Llave",
      companero: companero(pareja.get(mio)), rival: nombrePareja(rival), jugado, gano: jugado ? p.ganador === mio : null, sets,
    });
  }
  lp.sort((a, b) => ((a.inicio || "9") < (b.inicio || "9") ? 1 : -1));

  const jugados = lp.filter((p) => p.jugado);
  const pg = jugados.filter((p) => p.gano).length;
  return {
    torneos: lt,
    partidos: lp,
    resumen: {
      torneos: lt.length, pj: jugados.length, pg, efectividad: jugados.length ? pg / jugados.length : 0,
      titulos: lt.filter((x) => x.instancia === "campeon").length, puntos: lt.reduce((s, x) => s + x.puntos, 0),
    },
  };
}

/** Nivel del jugador dentro de su categoría según su puesto en el ranking y torneos jugados. */
export const NIVELES = [
  { id: "elite", nombre: "Élite", icono: "💎" },
  { id: "destacado", nombre: "Destacado", icono: "🔥" },
  { id: "competidor", nombre: "Competidor", icono: "⚡" },
  { id: "debutante", nombre: "Debutante", icono: "🎾" },
];
export function nivelJugador(lista, clave) {
  const yo = (lista || []).find((j) => j.clave === clave);
  if (!yo) return { nivel: NIVELES[3], posicion: null, total: (lista || []).length, siguiente: null };
  const total = lista.length;
  let i = 2;
  if (yo.torneos < 2 && yo.pj < 4) i = 3;
  else if (yo.posicion <= 3 && yo.puntos > 0) i = 0;
  else if (yo.posicion <= Math.max(3, Math.ceil(total * 0.25))) i = 1;
  // Cuántos puntos le faltan para el puesto de arriba.
  const arriba = lista.filter((j) => j.puntos > yo.puntos).at(-1);
  return { nivel: NIVELES[i], posicion: yo.posicion, total, puntos: yo.puntos, faltan: arriba ? arriba.puntos - yo.puntos : 0, jugador: yo };
}
