/**
 * RINCÓN PÁDEL — servicios/torneos.js
 * Torneos: publicación, inscripción, zonas, fixture, resultados y llaves.
 */
import { repo, esDemo, servidor } from "../datos/index.js";
import { armarZonas, cruces, tablaPosiciones, zonaTerminada, crucesGP, ronda2GP, posicionesGP, esZonaGP, clasificanPorDefecto } from "../padel/zonas.js";
import { generarLlave as armarLlave, sembrarDesdeZonas, byesDisponibles } from "../padel/llaves.js";
import { parsearResultado, ganador } from "../padel/resultados.js";
import { programarPartidos } from "../padel/fixture.js";
import { aISO, horaAMinutos, minutosDesde, sumarDias } from "../padel/tiempo.js";
import { ocupadosDelDia } from "../padel/disponibilidad.js";

/* ---------------- Torneos ---------------- */
export async function listarTorneos({ incluirBorradores = false } = {}) {
  const filtro = { orden: "fecha_inicio" };
  if (!incluirBorradores) filtro.neq = { estado: "borrador" };
  return repo.listar("torneos", filtro);
}

export const obtenerTorneo = (slug) => repo.obtener("torneos", "slug", slug);
export const obtenerTorneoPorId = (id) => repo.obtener("torneos", "id", id);

export function crearSlug(texto) {
  return String(texto)
    .normalize("NFD").replace(/[̀-ͯ]/g, "")
    .toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60);
}

export async function guardarTorneo(t) {
  const datos = {
    nombre: t.nombre.trim(),
    slug: t.slug || crearSlug(`${t.nombre}-${t.fecha_inicio}`),
    descripcion: t.descripcion || "",
    fecha_inicio: t.fecha_inicio,
    fecha_fin: t.fecha_fin || t.fecha_inicio,
    estado: t.estado || "borrador",
    precio_inscripcion: Number(t.precio_inscripcion) || 0,
    categorias: (Array.isArray(t.categorias) ? t.categorias : String(t.categorias || "").split(/[,\s]+/)).map((c) => c.trim().toUpperCase()).filter(Boolean),
    afiche_url: t.afiche_url || "",
    duracion_partido_min: Number(t.duracion_partido_min) || 75,
    es_puntuable: t.es_puntuable !== false && t.es_puntuable !== "false",
    formato_partido: t.formato_partido === "americano4" ? "americano4" : "tradicional",
    formato_zonas: t.formato_zonas === "todos" ? "todos" : "gp",
    ventaja_primero: t.ventaja_primero !== false && t.ventaja_primero !== "false",
    limite_parejas: Number(t.limite_parejas) > 0 ? Number(t.limite_parejas) : null,
    cierre_inscripcion: t.cierre_inscripcion || null,
  };
  return t.id ? repo.actualizar("torneos", t.id, datos) : repo.insertar("torneos", datos);
}

export const borrarTorneo = (id) => repo.borrar("torneos", id);

export const listarCategorias = () => repo.listar("categorias", { orden: "orden" });

/* ---------------- Inscripciones ---------------- */
/** Pública: sin teléfonos (en Supabase sale de la vista inscripciones_publicas). */
export async function listarInscriptos(torneoId) {
  const tabla = esDemo ? "inscripciones" : "inscripciones_publicas";
  const lista = await repo.listar(tabla, { eq: { torneo_id: torneoId }, orden: "creada_en" });
  return lista.map(({ celular1, celular2, ...resto }) => resto);
}

export const listarInscripcionesAdmin = (torneoId) => repo.listar("inscripciones", { eq: { torneo_id: torneoId }, orden: "creada_en" });

/** ¿Se puede inscribir ahora? Devuelve {abierta, motivo}. */
export function estadoInscripcion(torneo, inscriptos = [], categoria = null) {
  if (torneo.estado !== "inscripcion") return { abierta: false, motivo: "La inscripción está cerrada." };
  if (torneo.cierre_inscripcion && new Date(torneo.cierre_inscripcion) < new Date()) return { abierta: false, motivo: "La inscripción cerró." };
  if (categoria && torneo.limite_parejas) {
    const n = inscriptos.filter((i) => i.categoria === categoria).length;
    if (n >= torneo.limite_parejas) return { abierta: false, motivo: `Cupo completo en ${categoria} (${n}/${torneo.limite_parejas}).` };
  }
  return { abierta: true, motivo: "" };
}

export async function inscribir({ torneo, categoria, jugador1, celular1, jugador2, celular2, disponibilidad, perfilId, comoAdmin = false }) {
  if (!comoAdmin) {
    const e = estadoInscripcion(torneo, await listarInscriptos(torneo.id), categoria);
    if (!e.abierta) throw new Error(e.motivo);
  }
  if (!torneo.categorias.includes(categoria)) throw new Error("Elegí una categoría del torneo.");
  if (!jugador1?.trim() || !jugador2?.trim()) throw new Error("Completá los dos jugadores.");
  return servidor.inscribir({
    torneo_id: torneo.id, categoria, jugador1: jugador1.trim(), celular1: celular1 || null, jugador2: jugador2.trim(), celular2: celular2 || null,
    disponibilidad: disponibilidad || "", perfil_id: perfilId || null,
  });
}

export const actualizarInscripcion = (id, cambios) => repo.actualizar("inscripciones", id, cambios);
export const borrarInscripcion = (id) => repo.borrar("inscripciones", id);

export const nombrePareja = (i) => (i ? `${i.jugador1} / ${i.jugador2}` : "");

/** Texto para un lugar todavía vacío de un partido (ej. "Ganador 1º vs 4º"). */
export function lugarVacio(p, k) {
  if (p.zona_cruce === "ganadores") return k === 1 ? "Ganador 1º vs 4º" : "Ganador 2º vs 3º";
  if (p.zona_cruce === "perdedores") return k === 1 ? "Perdedor 1º vs 4º" : "Perdedor 2º vs 3º";
  return p.bye ? "—" : "A definir";
}

/** Nombre de la etapa de un partido (Zona A · Ganadores, Cuartos, etc.). */
export function etapaPartido(p, zonas) {
  if (p.fase === "llave") return p.ronda_nombre || "Llave";
  const z = zonas.find((x) => x.id === p.zona_id);
  const extra = p.zona_cruce === "ganadores" ? " · Ganadores" : p.zona_cruce === "perdedores" ? " · Perdedores" : "";
  return (z?.nombre || "Zona") + extra;
}

/* ---------------- Zonas y partidos ---------------- */
export const listarZonas = (torneoId) => repo.listar("zonas", { eq: { torneo_id: torneoId }, orden: "nombre" });
export const listarPartidos = (torneoId) => repo.listar("partidos", { eq: { torneo_id: torneoId } });

/** Arma zonas para una categoría con las parejas con pago confirmado. Borra zonas/partidos previos de esa categoría. */
export async function generarZonas(torneo, categoria, { soloConfirmadas = true, cabezas = 0 } = {}) {
  const inscripciones = (await listarInscripcionesAdmin(torneo.id)).filter(
    (i) => i.categoria === categoria && (!soloConfirmadas || i.pago_confirmado)
  );
  const zonas = armarZonas(inscripciones.map((i) => i.id), { cabezas });
  await repo.borrarDonde("partidos", { torneo_id: torneo.id, categoria });
  await repo.borrarDonde("zonas", { torneo_id: torneo.id, categoria });
  const zonasGuardadas = await repo.insertarVarios(
    "zonas",
    zonas.map((z) => ({ torneo_id: torneo.id, categoria, nombre: z.nombre, parejas: z.parejas, formato: formatoZona(torneo, z.parejas), posiciones: null, clasifican: null }))
  );
  const partidos = zonasGuardadas.flatMap((z) => partidosIniciales(torneo, z));
  if (partidos.length) await repo.insertarVarios("partidos", partidos);
  return { zonas: zonasGuardadas.length, partidos: partidos.length };
}

const formatoZona = (torneo, parejas) => ((torneo.formato_zonas || "gp") === "gp" && parejas.length === 4 ? "gp" : "todos");

/** Partidos con los que arranca una zona (GP: ronda 1; todos contra todos: todos los cruces). */
function partidosIniciales(torneo, z) {
  const base = { torneo_id: torneo.id, categoria: z.categoria, fase: "zona", zona_id: z.id, estado: "programado", sets: null, ganador: null };
  if (z.formato === "gp") {
    // Ronda 1 + los dos partidos de ronda 2 "a definir" (así se pueden programar desde el principio).
    return [
      ...crucesGP(z.parejas).map((c) => ({ ...base, ...c })),
      { ...base, zona_ronda: 2, zona_cruce: "ganadores", pareja1: null, pareja2: null },
      { ...base, zona_ronda: 2, zona_cruce: "perdedores", pareja1: null, pareja2: null },
    ];
  }
  return cruces(z.parejas).map(([a, b]) => ({ ...base, pareja1: a, pareja2: b }));
}

/**
 * Zona ganadores/perdedores: cuando termina la ronda 1, crea (o corrige) los partidos de ganadores y perdedores.
 * Si la ronda 1 se corrige y la ronda 2 ya tenía resultado, no la toca y avisa.
 */
export async function sincronizarZonaGP(zona) {
  const ps = (await repo.listar("partidos", { eq: { zona_id: zona.id } }));
  const r2 = ronda2GP(ps);
  const existentes = { ganadores: ps.find((p) => p.zona_cruce === "ganadores"), perdedores: ps.find((p) => p.zona_cruce === "perdedores") };
  if (!r2) return { creados: 0 };
  let creados = 0;
  for (const tipo of ["ganadores", "perdedores"]) {
    const [a, b] = r2[tipo];
    const e = existentes[tipo];
    if (!e) {
      await repo.insertar("partidos", { torneo_id: zona.torneo_id, categoria: zona.categoria, fase: "zona", zona_id: zona.id, zona_ronda: 2, zona_cruce: tipo, pareja1: a, pareja2: b, estado: "programado", sets: null, ganador: null });
      creados++;
    } else if ((e.pareja1 !== a || e.pareja2 !== b) && !(e.sets && e.sets.length)) {
      await repo.actualizar("partidos", e.id, { pareja1: a, pareja2: b });
    }
  }
  return { creados };
}

/** Mueve una pareja de una zona a otra (ajuste manual) y regenera los cruces de ambas zonas. */
export async function moverPareja(torneo, zonaOrigen, zonaDestino, parejaId) {
  const o = { ...zonaOrigen, parejas: zonaOrigen.parejas.filter((p) => p !== parejaId) };
  const d = { ...zonaDestino, parejas: [...zonaDestino.parejas, parejaId] };
  for (const z of [o, d]) {
    z.formato = formatoZona(torneo, z.parejas);
    await repo.actualizar("zonas", z.id, { parejas: z.parejas, formato: z.formato, posiciones: null });
    await repo.borrarDonde("partidos", { zona_id: z.id });
    const nuevos = partidosIniciales(torneo, z);
    if (nuevos.length) await repo.insertarVarios("partidos", nuevos);
  }
}

/**
 * Tablas de posiciones de todas las zonas de una categoría.
 * Orden: posiciones cargadas a mano por el admin > formato ganadores/perdedores > todos contra todos.
 */
export function tablasDeZonas(zonas, partidos) {
  return zonas.map((z) => {
    const pz = partidos.filter((p) => p.zona_id === z.id);
    const stats = tablaPosiciones(z.parejas, pz);
    let orden = stats.map((f) => f.pareja);
    let terminada = zonaTerminada(pz);
    if (esZonaGP(z)) {
      const pos = posicionesGP(pz);
      terminada = pos.every((x) => x.pareja);
      const sabidas = pos.map((x) => x.pareja).filter(Boolean);
      orden = [...sabidas, ...orden.filter((p) => !sabidas.includes(p))];
    }
    const manual = Array.isArray(z.posiciones) && z.posiciones.length ? z.posiciones : null;
    if (manual) orden = [...manual, ...orden.filter((p) => !manual.includes(p))];
    const tabla = orden.map((p, i) => ({ ...stats.find((f) => f.pareja === p), posicion: i + 1 }));
    const clasifican = Number(z.clasifican) || clasificanPorDefecto(z);
    return { zona: z, tabla, partidos: pz, terminada: terminada || !!manual, manual: !!manual, clasifican };
  });
}

/** El admin define a mano el orden final de una zona y cuántos pasan. posiciones = null vuelve al cálculo automático. */
export async function guardarPosicionesZona(zona, posiciones, clasifican) {
  return repo.actualizar("zonas", zona.id, { posiciones: posiciones && posiciones.length ? posiciones : null, clasifican: Number(clasifican) || null });
}

/**
 * Programa horarios de los partidos sin horario de un torneo.
 * jornadas: [{fecha, desde:"HH:MM", hasta:"HH:MM"}] (hasta puede pasar medianoche, ej. "01:00").
 * Bloquea la cancha en Turnos para esas jornadas.
 */
export async function programarFixture(torneo, jornadas, { categoria = null, reprogramar = false } = {}) {
  const duracion = Number(torneo.duracion_partido_min) || 75;
  const todos = await listarPartidos(torneo.id);
  const candidatos = todos
    .filter((p) => !p.bye && ((p.pareja1 && p.pareja2) || p.zona_ronda === 2 || p.fase === "llave") && !(p.sets && p.sets.length))
    .filter((p) => (categoria ? p.categoria === categoria : true))
    .filter((p) => reprogramar || !p.inicio)
    .sort((a, b) => (a.fase === b.fase ? (a.zona_ronda || 0) - (b.zona_ronda || 0) : a.fase === "zona" ? -1 : 1));

  const js = jornadas.map((j) => {
    const desde = horaAMinutos(j.desde);
    let hasta = horaAMinutos(j.hasta);
    if (hasta <= desde) hasta += 1440;
    return { fecha: j.fecha, desde, hasta };
  });

  // Ocupación de la cancha: reservas, turnos fijos y partidos ya programados (que no se reprograman).
  const ocupados = {};
  const yaProgramados = todos.filter((p) => p.inicio && !candidatos.includes(p));
  for (const j of js) {
    const datos = await servidor.ocupacion(aISO(j.fecha, 0), aISO(j.fecha, 1440 + 180));
    datos.bloqueos = (datos.bloqueos || []).filter((b) => b.torneo_id !== torneo.id);
    ocupados[j.fecha] = [
      ...ocupadosDelDia(j.fecha, datos),
      ...yaProgramados.map((p) => ({ desde: minutosDesde(j.fecha, p.inicio), hasta: minutosDesde(j.fecha, p.fin) })),
    ];
  }

  // Dependencias: la ronda 2 de una zona va después de su ronda 1; una ronda de llave después de la anterior.
  const pendientesIds = new Set(candidatos.map((p) => p.id));
  const requiere = (p) => {
    let previos = [];
    if (p.fase === "zona" && p.zona_ronda === 2) previos = todos.filter((x) => x.zona_id === p.zona_id && x.zona_ronda === 1);
    if (p.fase === "llave") previos = todos.filter((x) => x.fase === "llave" && x.categoria === p.categoria && x.siguiente === p.llave_id && !x.bye);
    return previos.filter((x) => pendientesIds.has(x.id)).map((x) => x.id);
  };
  const r = programarPartidos({
    partidos: candidatos.map((p) => ({ id: p.id, pareja1: p.pareja1 || `x1:${p.id}`, pareja2: p.pareja2 || `x2:${p.id}`, requiere: requiere(p) })),
    jornadas: js,
    duracion,
    ocupados,
    descansoMinimo: 0,
  });
  for (const a of r.asignados) {
    await repo.actualizar("partidos", a.id, { inicio: aISO(a.fecha, a.inicio), fin: aISO(a.fecha, a.fin) });
  }
  // Bloquear la cancha en Turnos durante las jornadas del torneo
  await repo.borrarDonde("bloqueos", { torneo_id: torneo.id });
  for (const j of js) {
    await repo.insertar("bloqueos", { inicio: aISO(j.fecha, j.desde), fin: aISO(j.fecha, j.hasta), motivo: `Torneo: ${torneo.nombre}`, torneo_id: torneo.id });
  }
  return r;
}

/** Carga resultado ("6-4 3-6 10-8"), termina el "en vivo" y avanza: ronda 2 de zona GP o siguiente partido de llave. */
export async function cargarResultado(partido, texto, todosLosPartidos, torneo = null) {
  const sets = parsearResultado(texto, torneo?.formato_partido || "tradicional");
  const g = ganador(sets) === 1 ? partido.pareja1 : partido.pareja2;
  await repo.actualizar("partidos", partido.id, { sets, ganador: g, estado: "finalizado", en_vivo: false, marcador_vivo: null });
  if (partido.fase === "zona" && partido.zona_ronda === 1) {
    const zona = await repo.obtener("zonas", "id", partido.zona_id);
    if (zona && esZonaGP(zona)) await sincronizarZonaGP(zona);
  }
  if (partido.fase === "llave" && partido.siguiente) {
    const sig = todosLosPartidos.find((p) => p.torneo_id === partido.torneo_id && p.categoria === partido.categoria && p.fase === "llave" && p.llave_id === partido.siguiente);
    if (sig) await repo.actualizar("partidos", sig.id, { [partido.slot === 1 ? "pareja1" : "pareja2"]: g });
  }
  return sets;
}

/** Marca un partido "en vivo" con el marcador parcial (texto libre, ej. "6-4 2-1"). */
export async function marcarEnVivo(partido, marcador) {
  return repo.actualizar("partidos", partido.id, { en_vivo: true, marcador_vivo: String(marcador || "").trim() || "0-0", estado: "en_juego" });
}
export async function quitarEnVivo(partido) {
  return repo.actualizar("partidos", partido.id, { en_vivo: false, marcador_vivo: null, estado: partido.sets ? "finalizado" : "programado" });
}

/** Fotos del partido (URLs ya subidas). */
export async function agregarFotosPartido(partido, urls) {
  return repo.actualizar("partidos", partido.id, { fotos: [...(partido.fotos || []), ...urls] });
}
export async function quitarFotoPartido(partido, url) {
  return repo.actualizar("partidos", partido.id, { fotos: (partido.fotos || []).filter((u) => u !== url) });
}

/** El admin cambia a mano quién juega un partido de la llave (ej. corregir quién pasa). */
export async function editarParejasPartido(partido, pareja1, pareja2) {
  return repo.actualizar("partidos", partido.id, { pareja1: pareja1 || null, pareja2: pareja2 || null });
}

export async function borrarResultado(partido) {
  return repo.actualizar("partidos", partido.id, { sets: null, ganador: null, estado: "programado", en_vivo: false, marcador_vivo: null });
}

/**
 * Genera la llave de una categoría a partir de las zonas.
 * Zona de 4 (ganadores/perdedores): pasan 3 y el 1º arranca una ronda más adelante (bye) si el cuadro lo permite.
 * Zona de 3 (todos contra todos): pasan 1º y 2º. El admin puede cambiar posiciones y cantidad de clasificados por zona.
 */
export async function generarLlaveDesdeZonas(torneo, categoria) {
  const zonas = (await listarZonas(torneo.id)).filter((z) => z.categoria === categoria);
  const partidos = await listarPartidos(torneo.id);
  if (!zonas.length) throw new Error("Primero hay que armar las zonas.");
  const tablas = tablasDeZonas(zonas, partidos);
  const pendientes = tablas.filter((t) => !t.terminada).map((t) => t.zona.nombre);
  if (pendientes.length) throw new Error(`Faltan resultados en: ${pendientes.join(", ")}.`);

  const conVentaja = torneo.ventaja_primero !== false;
  const clasificados = tablas.flatMap((t) =>
    t.tabla.slice(0, t.clasifican).map((f) => ({ zona: t.zona.nombre, posicion: f.posicion, pareja: f.pareja, ventaja: conVentaja && esZonaGP(t.zona) && f.posicion === 1 }))
  );
  const ventajas = clasificados.filter((c) => c.ventaja).length;
  const byes = byesDisponibles(clasificados.length);
  const sembrados = sembrarDesdeZonas(clasificados).map((c) => c.pareja);
  const { rondas } = armarLlave(sembrados);

  await repo.borrarDonde("partidos", { torneo_id: torneo.id, categoria, fase: "llave" });
  const filas = rondas.flatMap((r) =>
    r.partidos.map((p) => ({
      torneo_id: torneo.id, categoria, fase: "llave", llave_id: p.id, ronda: p.ronda, ronda_nombre: r.nombre, pos: p.pos,
      siguiente: p.siguiente, slot: p.slot, pareja1: p.pareja1, pareja2: p.pareja2, bye: p.bye,
      estado: p.bye ? "finalizado" : "programado", sets: null, ganador: p.bye ? p.pareja1 ?? p.pareja2 : null,
    }))
  );
  await repo.insertarVarios("partidos", filas);
  return { rondas: rondas.length, partidos: filas.filter((f) => !f.bye).length, clasificados: clasificados.length, ventajas, sinBye: Math.max(0, ventajas - byes) };
}

/** Agrupa partidos de llave por ronda para dibujar el cuadro. */
export function rondasDeLlave(partidos, categoria) {
  const llave = partidos.filter((p) => p.fase === "llave" && p.categoria === categoria);
  const porRonda = new Map();
  for (const p of llave.sort((a, b) => a.ronda - b.ronda || a.pos - b.pos)) {
    if (!porRonda.has(p.ronda)) porRonda.set(p.ronda, { nombre: p.ronda_nombre, partidos: [] });
    porRonda.get(p.ronda).partidos.push(p);
  }
  return [...porRonda.values()];
}

export { sumarDias };
