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
  const torneos = historial?.torneos || [];
  const mejor = torneos.filter((t) => t.instancia).reduce((m, t) => (!m || (t.puntos || 0) > (m.puntos || 0) ? t : m), null);
  return {
    pj: jugados.length, pg: ganados, pp: jugados.length - ganados,
    efectividad: jugados.length ? Math.round((ganados / jugados.length) * 100) : 0,
    setsG, setsP, gamesG, gamesP,
    ultimos: jugados.slice(-5).map((p) => (p.gano ? "G" : "P")),
    racha, mejorRacha,
    companeros: contar(jugados.map((p) => p.companero)).slice(0, 3),
    rivales: contar(jugados.map((p) => p.rival)).slice(0, 3),
    torneos: torneos.length,
    puntos: torneos.reduce((s, t) => s + (Number(t.puntos) || 0), 0),
    mejorResultado: mejor,
  };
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
