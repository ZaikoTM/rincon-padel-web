/**
 * Estadísticas del jugador para Mi cuenta: a partir del historial de torneos (historialJugador)
 * y de sus reservas (turnos y clases). Funciones puras, sin acceso a datos.
 */

const ES_TIEBREAK = ([a, b]) => Math.max(a, b) >= 8; // super tie-break a 10 (no suma games)

/** Partidos jugados del más viejo al más nuevo (los sin fecha quedan en el orden recibido). */
function ordenCronologico(partidos) {
  return partidos.map((p, i) => ({ p, i })).sort((x, y) => {
    if (x.p.inicio && y.p.inicio) return x.p.inicio < y.p.inicio ? -1 : x.p.inicio > y.p.inicio ? 1 : x.i - y.i;
    return x.i - y.i;
  }).map((x) => x.p);
}

function contar(lista) {
  const m = new Map();
  for (const n of lista) if (n) m.set(n, (m.get(n) || 0) + 1);
  return [...m.entries()].map(([nombre, veces]) => ({ nombre, veces })).sort((a, b) => b.veces - a.veces || a.nombre.localeCompare(b.nombre));
}

export function estadisticasTorneos(historial) {
  const jugados = ordenCronologico((historial?.partidos || []).filter((p) => p.jugado));
  let setsG = 0, setsP = 0, gamesG = 0, gamesP = 0;
  for (const p of jugados) for (const s of p.sets || []) {
    const [a, b] = s.map(Number);
    if (a > b) setsG++; else if (b > a) setsP++;
    if (!ES_TIEBREAK([a, b])) { gamesG += a; gamesP += b; }
  }
  const ganados = jugados.filter((p) => p.gano).length;
  // Racha actual: cuántos seguidos ganó (o perdió) en los últimos partidos.
  let racha = null;
  for (let i = jugados.length - 1; i >= 0; i--) {
    const g = !!jugados[i].gano;
    if (!racha) racha = { tipo: g ? "ganados" : "perdidos", cantidad: 1 };
    else if ((racha.tipo === "ganados") === g) racha.cantidad++;
    else break;
  }
  let mejorRacha = 0, actual = 0;
  for (const p of jugados) { actual = p.gano ? actual + 1 : 0; mejorRacha = Math.max(mejorRacha, actual); }
  let peorRacha = 0; actual = 0;
  for (const p of jugados) { actual = p.gano ? 0 : actual + 1; peorRacha = Math.max(peorRacha, actual); }
  // Detalle de los partidos: fases, finales, tie-breaks, remontadas, sets en cero.
  const fase = (f) => { const ps = jugados.filter((p) => (p.fase || "zona") === f); const g = ps.filter((p) => p.gano).length; return { pj: ps.length, pg: g, pp: ps.length - g }; };
  const finales = jugados.filter((p) => p.esFinal);
  let tbG = 0, tbP = 0, remontadas = 0, setsEnCero = 0, dosACero = 0;
  for (const p of jugados) {
    const sets = (p.sets || []).map((x) => x.map(Number));
    for (const [a, b] of sets) {
      if (ES_TIEBREAK([a, b])) { if (a > b) tbG++; else if (b > a) tbP++; }
      else if (a >= 6 && b === 0) setsEnCero++;
    }
    if (p.gano && sets.length >= 2 && sets[0][0] < sets[0][1]) remontadas++;
    if (p.gano && sets.length === 2 && sets.every(([a, b]) => a > b)) dosACero++;
  }
  // Torneos sin perder (al menos 2 partidos jugados en ese torneo y categoría).
  const porTorneo = new Map();
  for (const p of jugados) { const k = (p.torneoId || p.torneo) + "|" + p.categoria; const x = porTorneo.get(k) || { pj: 0, pg: 0 }; x.pj++; if (p.gano) x.pg++; porTorneo.set(k, x); }
  const invicto = [...porTorneo.values()].filter((x) => x.pj >= 2 && x.pg === x.pj).length;
  // Mejor dupla: compañero con más partidos ganados.
  const ganadosCon = contar(jugados.filter((p) => p.gano).map((p) => p.companero));
  // Los 3 con los que más se cruzó, con cuántos de esos partidos ganó.
  const conGanados = (campo) => {
    const g = new Map(contar(jugados.filter((p) => p.gano).map((p) => p[campo])).map((x) => [x.nombre, x.veces]));
    return contar(jugados.map((p) => p[campo])).slice(0, 3).map((x) => ({ ...x, ganados: g.get(x.nombre) || 0 }));
  };
  const torneos = historial?.torneos || [];
  const mejor = torneos.filter((t) => t.instancia).reduce((m, t) => (!m || (t.puntos || 0) > (m.puntos || 0) ? t : m), null);
  return {
    pj: jugados.length, pg: ganados, pp: jugados.length - ganados,
    efectividad: jugados.length ? Math.round((ganados / jugados.length) * 100) : 0,
    setsG, setsP, gamesG, gamesP,
    ultimos: jugados.slice(-5).map((p) => (p.gano ? "G" : "P")),
    forma: jugados.slice(-10).map((p) => (p.gano ? "G" : "P")),
    racha, mejorRacha, peorRacha,
    zona: fase("zona"), llave: fase("llave"),
    finales: finales.length, finalesG: finales.filter((p) => p.gano).length,
    tbG, tbP, remontadas, setsEnCero, dosACero, invicto,
    efectividadSets: setsG + setsP ? Math.round((setsG / (setsG + setsP)) * 100) : 0,
    duplaDeOro: ganadosCon[0] || null,
    titulos: torneos.filter((t) => t.instancia === "campeon").length,
    podios: torneos.filter((t) => ["campeon", "finalista", "semifinal"].includes(t.instancia)).length,
    companeros: conGanados("companero"),
    rivales: conGanados("rival"),
    torneos: torneos.length,
    puntos: torneos.reduce((s, t) => s + (Number(t.puntos) || 0), 0),
    mejorResultado: mejor,
  };
}

/**
 * Logros del jugador. Cada uno trae si lo consiguió y, si no, cuánto le falta (actual/meta).
 * @param t resultado de estadisticasTorneos
 * @param ascensos [{de, a, fecha}] subidas de categoría
 */
export function logrosJugador(t, ascensos = []) {
  const subidas = (ascensos || []).filter((a) => (a.tipo || "ascenso") === "ascenso").length;
  const L = (id, icono, nombre, detalle, actual, meta = 1) => ({ id, icono, nombre, detalle, actual: Math.min(actual, meta), meta, logrado: actual >= meta });
  return [
    L("debut", "🎾", "Debut", "Jugó su primer partido de torneo", t.pj),
    L("primera", "✅", "Primera victoria", "Ganó su primer partido", t.pg),
    L("racha3", "🔥", "En racha", "3 partidos ganados seguidos", t.mejorRacha, 3),
    L("racha5", "☄️", "Imparable", "5 partidos ganados seguidos", t.mejorRacha, 5),
    L("pj10", "💪", "Habitué", "10 partidos de torneo jugados", t.pj, 10),
    L("pj25", "🏟️", "Veterano", "25 partidos de torneo jugados", t.pj, 25),
    L("torneos3", "📅", "Fiel al club", "Jugó 3 torneos", t.torneos, 3),
    L("remontada", "🔄", "Remontada", "Ganó un partido después de perder el primer set", t.remontadas),
    L("tiebreak", "🧊", "Sangre fría", "Ganó un súper tie-break", t.tbG),
    L("rosco", "🥯", "Rosco", "Ganó un set 6-0", t.setsEnCero),
    L("invicto", "🛡️", "Invicto", "Ganó todos sus partidos en un torneo", t.invicto),
    L("final", "🥈", "Finalista", "Jugó una final", t.finales),
    L("campeon", "🏆", "Campeón", "Ganó un torneo", t.titulos),
    L("bicampeon", "👑", "Bicampeón", "Ganó 2 torneos", t.titulos, 2),
    L("dupla", "🤝", "Dupla de oro", "5 partidos ganados con el mismo compañero", t.duplaDeOro?.veces || 0, 5),
    L("ascenso", "⬆️", "Ascenso", "Subió de categoría", subidas),
  ];
}

const VALIDA = new Set(["confirmada", "jugada"]);

/** Turnos y clases ya jugados (confirmados o marcados jugados, con inicio en el pasado). */
export function estadisticasReservas(reservas, ahora = new Date()) {
  const pasadas = (reservas || []).filter((r) => VALIDA.has(r.estado) && new Date(r.inicio) < ahora);
  const turnos = pasadas.filter((r) => (r.tipo || "turno") === "turno");
  const clases = pasadas.filter((r) => r.tipo === "clase");
  const minutos = turnos.reduce((s, r) => s + (Number(r.duracion_min) || 0), 0);
  const porDia = new Array(7).fill(0);
  const porHora = new Map();
  for (const r of turnos) {
    const d = new Date(new Date(r.inicio).toLocaleString("en-US", { timeZone: "America/Argentina/Buenos_Aires" }));
    porDia[d.getDay()]++;
    const h = `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
    porHora.set(h, (porHora.get(h) || 0) + 1);
  }
  const diaFavorito = turnos.length ? porDia.indexOf(Math.max(...porDia)) : null;
  const horaFavorita = [...porHora.entries()].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))[0]?.[0] || null;
  const proximos = (reservas || []).filter((r) => r.estado === "confirmada" && new Date(r.inicio) >= ahora).length;
  return { turnos: turnos.length, horas: Math.round((minutos / 60) * 10) / 10, clases: clases.length, diaFavorito, horaFavorita, proximos };
}
