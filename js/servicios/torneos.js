/**
 * RINCÓN PÁDEL — servicios/torneos.js
 * Torneos: publicación, inscripción, zonas, fixture, resultados y llaves.
 */
import { repo, esDemo, servidor } from "../datos/index.js";
import { armarZonas, cruces, tablaPosiciones, zonaTerminada, crucesGP, ronda2GP, posicionesGP, esZonaGP, clasificanPorDefecto } from "../padel/zonas.js";
import { generarLlave as armarLlave, sembrarDesdeZonas, byesDisponibles, llaveDesdeCruces } from "../padel/llaves.js";
import { parsearResultado, ganador, formatoDePartido, formatoPartido } from "../padel/resultados.js";
import { programarPartidos } from "../padel/fixture.js";
import { aISO, horaAMinutos, minutosDesde, sumarDias } from "../padel/tiempo.js";
import { ocupadosDelDia } from "../padel/disponibilidad.js";
import { torneoTerminado } from "../padel/vigencia.js";
import { claveJugador } from "../padel/ranking.js";

/** "  juan  PÉREZ " → "Juan Pérez" (respeta "de", "del", "la" en minúscula). */
export function nombrePropio(texto) {
  const chicas = new Set(["de", "del", "la", "las", "los", "y", "da", "di"]);
  return String(texto || "").trim().replace(/\s+/g, " ").toLowerCase()
    .split(" ").map((w, i) => (i > 0 && chicas.has(w) ? w : w.replace(/(^|[-'])(\p{L})/gu, (m, a, b) => a + b.toUpperCase()))).join(" ");
}

/* ---------------- Torneos ---------------- */
export async function listarTorneos({ incluirBorradores = false } = {}) {
  const filtro = { orden: "fecha_inicio" };
  if (!incluirBorradores) filtro.neq = { estado: "borrador" };
  const lista = await repo.listar("torneos", filtro);
  return incluirBorradores ? lista : lista.filter((t) => t.estado !== "cancelado"); // los cancelados solo los ve el panel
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
    duracion_partido_min: Math.min(240, Math.max(10, Math.round(Number(t.duracion_partido_min) || 75))),
    es_puntuable: t.es_puntuable !== false && t.es_puntuable !== "false",
    formato_partido: t.formato_partido === "americano4" ? "americano4" : "tradicional",
    formato_zonas: t.formato_zonas === "todos" ? "todos" : "gp",
    ventaja_primero: t.ventaja_primero !== false && t.ventaja_primero !== "false",
    limite_parejas: Number(t.limite_parejas) > 0 ? Number(t.limite_parejas) : null,
    cierre_inscripcion: t.cierre_inscripcion || null,
  };
  // Seña: solo se manda si se configuró (así un torneo viejo no cambia, y anda aunque falte la migración).
  if (t.sena_modo !== undefined) {
    datos.sena_modo = ["fijo", "porcentaje", "completa"].includes(t.sena_modo) ? t.sena_modo : null;
    datos.sena_valor = datos.sena_modo ? Math.max(0, Math.round(Number(t.sena_valor) || 0)) : 0;
  }
  return t.id ? repo.actualizar("torneos", t.id, datos) : repo.insertar("torneos", datos);
}

export const borrarTorneo = (id) => repo.borrar("torneos", id);
export const actualizarTorneo = (id, cambios) => repo.actualizar("torneos", id, cambios);
/** Elimina el torneo con todo lo suyo: partidos, zonas, inscripciones y bloqueos de cancha. */
export async function eliminarTorneoCompleto(torneo) {
  for (const tabla of ["partidos", "zonas", "inscripciones", "bloqueos"]) await repo.borrarDonde(tabla, { torneo_id: torneo.id });
  return repo.borrar("torneos", torneo.id);
}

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
  if (torneo.estado === "cancelado") return { abierta: false, motivo: "El torneo se canceló." };
  if (torneoTerminado(torneo)) return { abierta: false, motivo: "El torneo ya se jugó." };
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
  jugador1 = nombrePropio(jugador1);
  jugador2 = nombrePropio(jugador2);
  if (!jugador1 || !jugador2) throw new Error("Completá nombre y apellido de los dos jugadores.");
  if (jugador1.split(" ").length < 2 || jugador2.split(" ").length < 2) throw new Error("Poné nombre y apellido de cada jugador.");
  if (claveJugador(jugador1) === claveJugador(jugador2)) throw new Error("Los dos jugadores tienen el mismo nombre. Revisalo.");
  // Un jugador no puede estar dos veces en la misma categoría del torneo.
  const yaInscriptos = await listarInscriptos(torneo.id);
  for (const nom of [jugador1, jugador2]) {
    const repetido = yaInscriptos.find((i) => i.categoria === categoria && [i.jugador1, i.jugador2].some((x) => claveJugador(x) === claveJugador(nom)));
    if (repetido) throw new Error(`${nom} ya está inscripto en ${categoria} (pareja ${nombrePareja(repetido)}). Si es un error, avisale al club.`);
  }
  return servidor.inscribir({
    torneo_id: torneo.id, categoria, jugador1, celular1: celular1 || null, jugador2, celular2: celular2 || null,
    disponibilidad: disponibilidad || "", perfil_id: perfilId || null,
  });
}

/* ---------- Lista de espera (cupo lleno) ---------- */
export async function anotarEspera({ torneo, categoria, jugador1, celular1, jugador2, celular2, disponibilidad, pushEndpoint }) {
  jugador1 = nombrePropio(jugador1);
  jugador2 = nombrePropio(jugador2);
  if (!jugador1 || !jugador2 || jugador1.split(" ").length < 2 || jugador2.split(" ").length < 2) throw new Error("Poné nombre y apellido de cada jugador.");
  if (!celular1) throw new Error("Falta el celular del jugador 1.");
  return servidor.anotarEsperaTorneo({
    torneo_id: torneo.id, categoria, jugador1, celular1, jugador2, celular2: celular2 || null,
    disponibilidad: disponibilidad || "", push_endpoint: pushEndpoint && pushEndpoint !== "demo" ? pushEndpoint : null,
  });
}
export const listarEspera = (torneoId) => servidor.listarEsperaTorneo(torneoId).catch(() => []);
/** Admin: lista completa (con celulares) */
export const listarEsperaAdmin = (torneoId) => repo.listar("espera_torneo", { eq: { torneo_id: torneoId }, orden: "creado_en" }).catch(() => []);
export const quitarDeEspera = (id) => repo.actualizar("espera_torneo", id, { estado: "cancelada" });

/* ---------- Seña de inscripción (opcional por torneo) ---------- */
export const MODOS_SENA = { fijo: "Monto fijo por jugador", porcentaje: "Porcentaje de la inscripción", completa: "Inscripción completa" };
/** Seña por jugador en pesos (0 si el torneo no pide seña). */
export function senaPorJugador(t) {
  const precio = Number(t?.precio_inscripcion) || 0, v = Number(t?.sena_valor) || 0;
  if (t?.sena_modo === "fijo") return Math.min(v, precio || v);
  if (t?.sena_modo === "porcentaje") return Math.round((precio * Math.min(v, 100)) / 100);
  if (t?.sena_modo === "completa") return precio;
  return 0;
}
export const pideSena = (t) => !!t?.sena_modo && senaPorJugador(t) > 0;

export const listarBajas = (torneoId) => repo.listar("inscripcion_bajas", { eq: { torneo_id: torneoId }, orden: "baja_en" }).catch(() => []);
export const marcarBajaDevuelta = (id, devuelto = true) => repo.actualizar("inscripcion_bajas", id, { devuelto });

export const actualizarInscripcion = (id, cambios) => repo.actualizar("inscripciones", id, cambios);
export const borrarInscripcion = (id) => repo.borrar("inscripciones", id);

export const nombrePareja = (i) => (i ? `${i.jugador1} / ${i.jugador2}` : "");

/** Texto para un lugar todavía vacío de un partido (ej. "Ganador 1º vs 4º"). */
export function lugarVacio(p, k) {
  if (p["etiqueta" + k]) return p["etiqueta" + k];
  if (p.zona_cruce === "ganadores") return k === 1 ? "Ganador 1º vs 4º" : "Ganador 2º vs 3º";
  if (p.zona_cruce === "perdedores") return k === 1 ? "Perdedor 1º vs 4º" : "Perdedor 2º vs 3º";
  return p.bye ? "—" : "A definir";
}

/** Nombre de la etapa de un partido (Zona A · Ganadores, Cuartos, etc.). */
export function etapaPartido(p, zonas) {
  if (p.fase === "llave") return p.nombre_partido || p.ronda_nombre || "Llave";
  const z = zonas.find((x) => x.id === p.zona_id);
  const extra = p.zona_cruce === "ganadores" ? " · Ganadores" : p.zona_cruce === "perdedores" ? " · Perdedores" : "";
  return (z?.nombre || "Zona") + extra;
}

/* ---------------- Zonas y partidos ---------------- */
export const listarZonas = (torneoId) => repo.listar("zonas", { eq: { torneo_id: torneoId }, orden: "nombre" });
export const listarPartidos = (torneoId) => repo.listar("partidos", { eq: { torneo_id: torneoId } });

/** Sorteo de zonas SIN guardar (para mostrar la vista previa y que el admin confirme). */
export async function sortearZonas(torneo, categoria, { soloConfirmadas = true, cabezas = 0 } = {}) {
  const inscripciones = (await listarInscripcionesAdmin(torneo.id)).filter(
    (i) => i.categoria === categoria && (!soloConfirmadas || i.pago_confirmado)
  );
  if (inscripciones.length < 3) throw new Error("Hacen falta al menos 3 parejas confirmadas para armar zonas.");
  return armarZonas(inscripciones.map((i) => i.id), { cabezas }).map((z) => ({ nombre: z.nombre, parejas: z.parejas }));
}

/** Guarda las zonas confirmadas. Borra zonas/partidos previos de esa categoría. */
export async function guardarZonas(torneo, categoria, zonas) {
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

/** Arma y guarda zonas en un paso. */
export async function generarZonas(torneo, categoria, opciones = {}) {
  return guardarZonas(torneo, categoria, await sortearZonas(torneo, categoria, opciones));
}

/** Borra las zonas (y sus partidos) de una categoría. */
export async function borrarZonas(torneo, categoria) {
  await repo.borrarDonde("partidos", { torneo_id: torneo.id, categoria });
  await repo.borrarDonde("zonas", { torneo_id: torneo.id, categoria });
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
  const r = await repo.actualizar("zonas", zona.id, { posiciones: posiciones && posiciones.length ? posiciones : null, clasifican: Number(clasifican) || null });
  await resolverOrigenesLlave(zona.torneo_id).catch((e) => console.warn("llave", e));
  return r;
}

/** Cambia la duración de los partidos del torneo (minutos, la que quiera el admin). */
export async function guardarDuracionPartidos(torneo, minutos) {
  const m = Math.round(Number(minutos));
  if (!(m >= 10 && m <= 240)) throw new Error("Poné una duración entre 10 y 240 minutos.");
  return repo.actualizar("torneos", torneo.id, { duracion_partido_min: m });
}

/**
 * Programa horarios de los partidos sin horario de un torneo.
 * jornadas: [{fecha, desde:"HH:MM", hasta:"HH:MM"}] (hasta puede pasar medianoche, ej. "01:00").
 * Bloquea la cancha en Turnos para esas jornadas.
 */
export async function programarFixture(torneo, jornadas, { categoria = null, reprogramar = false, duracion: durElegida = null } = {}) {
  if (torneo.estado === "cancelado") throw new Error("El torneo está cancelado. Deshacé la cancelación para programar horarios.");
  const duracion = Number(durElegida) || Number(torneo.duracion_partido_min) || 75;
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

/**
 * Carga resultado ("6-4 3-6 10-8"), termina el "en vivo" y avanza: ronda 2 de zona GP o siguiente partido de llave.
 * `formato`: el que eligió el admin para ESTE partido (ej. "g6-set" en una final a 6 games con tercer set).
 * Si no se pasa, vale el que ya tenía el partido o el del torneo.
 */
export async function cargarResultado(partido, texto, todosLosPartidos, torneo = null, formato = null) {
  const delTorneo = torneo?.formato_partido || "tradicional";
  const elegido = formato || formatoDePartido(partido, torneo);
  const sets = parsearResultado(texto, elegido);
  const g = ganador(sets) === 1 ? partido.pareja1 : partido.pareja2;
  const cambios = { sets, ganador: g, estado: "finalizado", en_vivo: false, marcador_vivo: null };
  // Solo se guarda el formato propio si es distinto del torneo (o si el partido ya tenía uno).
  const distinto = formatoPartido(elegido).clave !== formatoPartido(delTorneo).clave;
  if (distinto) cambios.formato_resultado = formatoPartido(elegido).clave;
  else if (partido.formato_resultado) cambios.formato_resultado = null;
  await repo.actualizar("partidos", partido.id, cambios);
  if (partido.fase === "zona" && partido.zona_ronda === 1) {
    const zona = await repo.obtener("zonas", "id", partido.zona_id);
    if (zona && esZonaGP(zona)) await sincronizarZonaGP(zona);
  }
  if (partido.fase === "zona") await resolverOrigenesLlave(partido.torneo_id).catch((e) => console.warn("llave", e));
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
  const cambios = { pareja1: pareja1 || null, pareja2: pareja2 || null };
  // Si el admin elige a mano una pareja distinta en un lugar "2º Zona A", ese lugar deja de llenarse solo.
  for (const k of [1, 2]) {
    if (partido["origen" + k] && cambios["pareja" + k] && cambios["pareja" + k] !== partido["pareja" + k]) cambios["origen" + k] = null;
  }
  return repo.actualizar("partidos", partido.id, cambios);
}

export async function borrarResultado(partido, todosLosPartidos = []) {
  await repo.actualizar("partidos", partido.id, { sets: null, ganador: null, estado: "programado", en_vivo: false, marcador_vivo: null });
  // En la llave, saca al ganador del partido siguiente si ese todavía no se jugó.
  if (partido.fase === "llave" && partido.siguiente) {
    const sig = todosLosPartidos.find((p) => p.torneo_id === partido.torneo_id && p.categoria === partido.categoria && p.fase === "llave" && p.llave_id === partido.siguiente);
    const campo = partido.slot === 1 ? "pareja1" : "pareja2";
    if (sig && !(sig.sets && sig.sets.length) && sig[campo] === partido.ganador) await repo.actualizar("partidos", sig.id, { [campo]: null });
  }
}

/** Vista previa de un resultado antes de confirmarlo: valida el texto y dice quién gana. */
export function previaResultado(partido, texto, torneo = null, formato = null) {
  const sets = parsearResultado(texto, formato || formatoDePartido(partido, torneo));
  return { sets, ganador: ganador(sets) === 1 ? partido.pareja1 : partido.pareja2 };
}

/** Borra un partido de zona (ej. una pareja que se bajó). Los de llave no se borran: se cambian las parejas. */
export async function eliminarPartido(partido) {
  if (partido.fase === "llave") throw new Error("Los partidos de la llave no se eliminan: cambiá las parejas o regenerá la llave.");
  return repo.borrar("partidos", partido.id);
}

/** Cambia el horario de un partido (o lo deja sin horario con fecha = null). */
export async function cambiarHorarioPartido(partido, fecha, hora, duracion) {
  if (!fecha) return repo.actualizar("partidos", partido.id, { inicio: null, fin: null });
  let ini = horaAMinutos(hora);
  if (ini < 360) ini += 1440; // después de medianoche cuenta como el mismo día de torneo
  const fin = ini + Number(duracion || 75);
  const otros = (await listarPartidos(partido.torneo_id)).filter((p) => p.id !== partido.id && p.inicio);
  const choca = otros.find((p) => { const a = minutosDesde(fecha, p.inicio), b = minutosDesde(fecha, p.fin); return ini < b && a < fin; });
  if (choca) throw new Error("A esa hora ya hay otro partido del torneo en la cancha.");
  return repo.actualizar("partidos", partido.id, { inicio: aISO(fecha, ini), fin: aISO(fecha, fin) });
}

/** Borra la llave de una categoría. */
export const borrarLlave = (torneo, categoria) => repo.borrarDonde("partidos", { torneo_id: torneo.id, categoria, fase: "llave" });

/**
 * Genera la llave de una categoría a partir de las zonas.
 * Zona de 4 (ganadores/perdedores): pasan 3 y el 1º arranca una ronda más adelante (bye) si el cuadro lo permite.
 * Zona de 3 (todos contra todos): pasan 1º y 2º. El admin puede cambiar posiciones y cantidad de clasificados por zona.
 */
/** Arma la llave SIN guardar (vista previa para confirmar). */
export async function planLlave(torneo, categoria) {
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
  const filas = filasDeLlave(torneo, categoria, rondas);
  return { filas, rondasDetalle: rondas, rondas: rondas.length, partidos: filas.filter((f) => !f.bye).length, clasificados: clasificados.length, ventajas, sinBye: Math.max(0, ventajas - byes) };
}

/** Prefijo de los lugares de la llave que se llenan con una posición de zona: "zona:Zona A#2" = 2º de la Zona A. */
export const REF_ZONA = "zona:";
const esRefZona = (x) => typeof x === "string" && x.startsWith(REF_ZONA);
/** "Zona A#2" → "2º Zona A" */
export function textoOrigen(origen) {
  const [zona, pos] = String(origen || "").split("#");
  return zona && pos ? `${pos}º ${zona}` : "";
}

/**
 * Pasa la llave armada (padel/llaves.js) a filas de la tabla partidos.
 * Un lugar que todavía no se sabe queda con etiqueta ("2º Zona A", "Ganador Octavos 1") y, si viene de una zona,
 * con origen ("Zona A#2") para completarse solo cuando la zona termina.
 */
function filasDeLlave(torneo, categoria, rondas) {
  const todos = rondas.flatMap((r) => r.partidos.map((p) => ({ ...p, rondaNombre: r.nombre })));
  return todos.map((p) => {
    const fila = {
      torneo_id: torneo.id, categoria, fase: "llave", llave_id: p.id, ronda: p.ronda, ronda_nombre: p.rondaNombre, pos: p.pos,
      nombre_partido: p.bye ? null : p.nombre || p.rondaNombre,
      siguiente: p.siguiente, slot: p.slot, bye: p.bye, estado: p.bye ? "finalizado" : "programado", sets: null, ganador: null,
      pareja1: null, pareja2: null, origen1: null, origen2: null, etiqueta1: null, etiqueta2: null,
    };
    for (const k of [1, 2]) {
      const v = p["pareja" + k];
      if (esRefZona(v)) {
        fila["origen" + k] = v.slice(REF_ZONA.length);
        fila["etiqueta" + k] = textoOrigen(fila["origen" + k]);
      } else if (v) {
        fila["pareja" + k] = v;
      } else if (!p.bye) {
        const previo = todos.find((x) => !x.bye && x.siguiente === p.id && x.slot === k);
        if (previo) fila["etiqueta" + k] = `Ganador ${previo.nombre || previo.rondaNombre}`;
      }
    }
    if (p.bye && !p.vacio) fila.ganador = fila.pareja1 ?? fila.pareja2;
    if (p.vacio) fila.etiqueta1 = fila.etiqueta2 = null;
    return fila;
  });
}

/** Llave armada a mano (vista previa, sin guardar): cruces de primera ronda elegidos por el admin. */
export function planLlaveManual(torneo, categoria, cruces, { zonas = [], partidos = [] } = {}) {
  const { rondas } = llaveDesdeCruces(cruces);
  const filas = completarOrigenes(filasDeLlave(torneo, categoria, rondas), zonas, partidos);
  return { filas, partidos: filas.filter((f) => !f.bye).length };
}

/** Completa en las filas (sin guardar) los lugares "2º Zona A" de zonas que ya terminaron. */
function completarOrigenes(filas, zonas, partidos) {
  if (!zonas.length) return filas;
  const tablas = tablasDeZonas(zonas, partidos);
  return filas.map((f) => {
    const g = { ...f };
    for (const k of [1, 2]) {
      const id = parejaDeOrigen(g["origen" + k], tablas.filter((t) => t.zona.categoria === f.categoria));
      if (id && !(g.sets && g.sets.length)) g["pareja" + k] = id;
    }
    if (g.bye && (g.pareja1 || g.pareja2)) g.ganador = g.pareja1 ?? g.pareja2;
    return g;
  });
}

function parejaDeOrigen(origen, tablas) {
  if (!origen) return null;
  const [zona, pos] = origen.split("#");
  const t = tablas.find((x) => x.zona.nombre === zona);
  if (!t || !t.terminada) return null;
  return t.tabla[Number(pos) - 1]?.pareja || null;
}

/**
 * Llaves con lugares "2º Zona A": cuando la zona termina (o el admin fija las posiciones a mano),
 * pone la pareja que corresponde. Si la zona se corrige, la cambia mientras ese partido no tenga resultado.
 * Devuelve cuántos partidos cambió.
 */
export async function resolverOrigenesLlave(torneoId, zonas = null, partidos = null) {
  zonas = zonas || (await listarZonas(torneoId));
  partidos = partidos || (await listarPartidos(torneoId));
  const conOrigen = partidos.filter((p) => p.fase === "llave" && (p.origen1 || p.origen2));
  if (!conOrigen.length || !zonas.length) return 0;
  const tablas = tablasDeZonas(zonas, partidos);
  let cambios = 0;
  for (const p of conOrigen) {
    if (p.sets && p.sets.length) continue;
    const delta = {};
    for (const k of [1, 2]) {
      const id = parejaDeOrigen(p["origen" + k], tablas.filter((t) => t.zona.categoria === p.categoria));
      if (id && p["pareja" + k] !== id) delta["pareja" + k] = id;
    }
    if (!Object.keys(delta).length) continue;
    if (p.bye) delta.ganador = delta.pareja1 ?? delta.pareja2;
    await repo.actualizar("partidos", p.id, delta);
    cambios++;
  }
  return cambios;
}

/** Clasificados sugeridos (si las zonas terminaron), en orden de siembra; si no, null. */
export async function clasificadosSugeridos(torneo, categoria) {
  try {
    const plan = await planLlave(torneo, categoria);
    return plan.filas.filter((f) => f.ronda === 0).map((f) => [f.pareja1, f.pareja2]);
  } catch {
    return null;
  }
}

/** Guarda una llave ya revisada (reemplaza la anterior de la categoría). */
export async function guardarLlave(torneo, categoria, filas) {
  // Si la llave se rearma, cada partido conserva el horario que ya tenía (mismo lugar en el cuadro).
  const antes = (await listarPartidos(torneo.id)).filter((p) => p.fase === "llave" && p.categoria === categoria && p.inicio);
  const horario = new Map(antes.map((p) => [p.llave_id, { inicio: p.inicio, fin: p.fin }]));
  const nuevas = filas.map((f) => (!f.bye && !f.inicio && horario.has(f.llave_id) ? { ...f, ...horario.get(f.llave_id) } : f));
  await repo.borrarDonde("partidos", { torneo_id: torneo.id, categoria, fase: "llave" });
  await repo.insertarVarios("partidos", nuevas);
}

export async function generarLlaveDesdeZonas(torneo, categoria) {
  const plan = await planLlave(torneo, categoria);
  await guardarLlave(torneo, categoria, plan.filas);
  return plan;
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

/* ---------------- Posibles cruces ---------------- */
/**
 * Cómo quedaría la primera ronda de la llave según la tabla actual de cada zona.
 * Devuelve [{ a: {etiqueta, pareja}, b: {etiqueta, pareja} | null (pasa directo), ronda }].
 * "pareja" viene solo si la zona ya terminó (si no, se muestra la posición: "1º Zona A").
 */
export function crucesPosibles(torneo, zonas, partidos) {
  if (!zonas.length) return { cruces: [], ronda: "" };
  const tablas = tablasDeZonas(zonas, partidos);
  const conVentaja = torneo.ventaja_primero !== false;
  const clasificados = tablas.flatMap((t) =>
    Array.from({ length: Math.min(t.clasifican, t.tabla.length) }, (_, i) => ({
      zona: t.zona.nombre, posicion: i + 1, ventaja: conVentaja && esZonaGP(t.zona) && i === 0,
      pareja: `${i + 1}º ${t.zona.nombre}`,
      real: t.terminada ? t.tabla[i]?.pareja : null,
    }))
  );
  if (clasificados.length < 2) return { cruces: [], ronda: "" };
  const sembrados = sembrarDesdeZonas(clasificados);
  const { rondas } = armarLlave(sembrados.map((c) => c.pareja));
  const info = new Map(clasificados.map((c) => [c.pareja, c]));
  const lado = (id) => (id ? { etiqueta: id, pareja: info.get(id)?.real || null } : null);
  return {
    ronda: rondas[0].nombre,
    siguiente: rondas[1]?.nombre || "",
    cruces: rondas[0].partidos.map((p) => {
      const a = lado(p.pareja1), b = lado(p.pareja2);
      return a ? { a, b } : { a: b, b: null };
    }),
  };
}

/* ---------------- Ranking ---------------- */
/** Ranking por categoría calculado con todos los torneos publicados (ver padel/ranking.js). */
export async function obtenerRanking() {
  const { calcularRanking } = await import("../padel/ranking.js");
  const torneos = (await listarTorneos()).filter((t) => t.estado !== "borrador");
  const [inscripciones, partidos] = await Promise.all([
    repo.listar(esDemo ? "inscripciones" : "inscripciones_publicas"),
    repo.listar("partidos"),
  ]);
  const ids = new Set(torneos.map((t) => t.id));
  const fichas = await import("./jugadores.js").then((m) => m.listarJugadoresPublicos()).catch(() => []);
  return calcularRanking({ torneos, inscripciones: inscripciones.filter((i) => ids.has(i.torneo_id)), partidos: partidos.filter((p) => ids.has(p.torneo_id)), fichas });
}

/** Historial de torneos y partidos de un jugador (se reconoce por nombre y apellido). */
export async function historialDe(nombreCompleto) {
  const { historialJugador } = await import("../padel/ranking.js");
  const torneos = (await listarTorneos()).filter((t) => t.estado !== "borrador");
  const [inscripciones, partidos] = await Promise.all([
    repo.listar(esDemo ? "inscripciones" : "inscripciones_publicas"),
    repo.listar("partidos"),
  ]);
  const ids = new Set(torneos.map((t) => t.id));
  return historialJugador({ nombre: nombreCompleto, torneos, inscripciones: inscripciones.filter((i) => ids.has(i.torneo_id)), partidos: partidos.filter((p) => ids.has(p.torneo_id)) });
}
