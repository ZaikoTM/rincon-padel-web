/**
 * RINCÓN PÁDEL — servicios/consumos.js
 * Cantina y artículos deportivos: la lista de precios (pública) y los consumos (solo admin): cuentas, ítems y pagos.
 */
import { repo } from "../datos/index.js";
import { aISO, hoyAR, minutosDesde, sumarDias } from "../padel/tiempo.js";
import { ocurrenciaFijo } from "../padel/disponibilidad.js";
import { INICIO_COBROS } from "../padel/periodos.js";
import { claveJugador, nombreFicha } from "../padel/ranking.js";
import { ajustarPersonas, sumarPersona, armarCuentas, idCuentaFijo, resumirCuenta } from "../padel/consumos.js";
import { idCobroFijo } from "../padel/cobrosFijos.js";
import { diaDeTurno, obtenerReglas } from "./turnos.js";
import { listarTodo } from "./cobrosClases.js";

const nuevoId = () => Math.random().toString(36).slice(2, 8);
const nuevoUuid = () => crypto.randomUUID();

/* ---------- Lista de precios ---------- */
export const CATEGORIAS = [["bebida", "Bebidas"], ["comida", "Comidas"], ["snack", "Snacks"], ["deporte", "Artículos deportivos"]];
export const menuPublico = () => repo.listar("cantina_productos", { eq: { activo: true }, orden: "orden" });
export const listarMenu = () => repo.listar("cantina_productos", { orden: "orden" });
export async function guardarProducto(p, menu = []) {
  const promo = p.promo_cantidad > 1 && p.promo_precio != null;
  const datos = {
    nombre: p.nombre.trim(), categoria: p.categoria, detalle: (p.detalle || "").trim(), sabores: p.sabores || [], precio: p.precio,
    icono: p.icono || "", imagen_url: p.imagen_url || null,
    promo_cantidad: promo ? p.promo_cantidad : null, promo_precio: promo ? p.promo_precio : null,
  };
  if (p.id) return repo.actualizar("cantina_productos", p.id, datos);
  return repo.insertar("cantina_productos", { ...datos, activo: true, orden: Math.max(0, ...menu.map((x) => x.orden)) + 10 });
}
export const activarProducto = (id, activo) => repo.actualizar("cantina_productos", id, { activo });
export const borrarProducto = (id) => repo.borrar("cantina_productos", id);

/* ---------- Leer cuentas ---------- */
async function leerCuentas(filtro) {
  const [consumos, items, pagos] = await Promise.all(["consumos", "consumo_items", "consumo_pagos"].map((t) => listarTodo(t, filtro)));
  return armarCuentas({ consumos, items, pagos });
}
export const cuentasEntre = (desde, hasta) => leerCuentas({ gte: { fecha: desde }, lte: { fecha: hasta } });
/** Lo anotado en los últimos 30 días, para saber qué se pide más. */
export const itemsRecientes = () => listarTodo("consumo_items", { gte: { fecha: sumarDias(hoyAR(), -30) } }).catch((e) => { console.warn("[consumos] más pedidos", e); return []; });
/** Todo lo que falta cobrar, de cualquier día. */
export const cuentasPorCobrar = async () => (await leerCuentas({ gte: { fecha: INICIO_COBROS } })).filter((c) => c.falta > 0);
export async function abrirCuenta(id) {
  const [consumos, items, pagos] = await Promise.all([
    repo.listar("consumos", { eq: { id } }), repo.listar("consumo_items", { eq: { consumo_id: id } }), repo.listar("consumo_pagos", { eq: { consumo_id: id } }),
  ]);
  return armarCuentas({ consumos, items, pagos })[0] || null;
}

/* ---------- Cuentas nuevas (se guardan recién con el primer consumo) ---------- */
const vacia = (datos) => { const c = { tipo: "persona", fecha: hoyDeTurnos(), reserva_id: null, fijo_id: null, torneo_id: null, torneo_nombre: null, nombre: "", celular: null, hora: null, personas: [], ...datos }; return { ...c, ...resumirCuenta(c, [], []), pagos: [], nueva: true }; };
/** El día de hoy para la cantina: a la 1 de la mañana todavía es la noche anterior. */
export const hoyDeTurnos = () => diaDeTurno(new Date().toISOString());
export function cuentaDeReserva(r) {
  const fecha = diaDeTurno(r.inicio);
  return vacia({ id: r.id, tipo: "turno", fecha, reserva_id: r.id, nombre: r.nombre, celular: r.celular || null, hora: minutosDesde(fecha, r.inicio) });
}
export const cuentaDeFijo = (f, fecha, hora) => vacia({ id: idCuentaFijo(f.id, fecha), tipo: "turno", fecha, fijo_id: f.id, nombre: f.nombre, celular: f.celular || null, hora });
export const cuentaDePersona = ({ nombre, celular = null, torneo = null }) => vacia({ id: nuevoUuid(), tipo: torneo ? "torneo" : "persona", torneo_id: torneo?.id || null, torneo_nombre: torneo?.nombre || null, nombre, celular });

/** Turnos y clases de un día, con la cuenta que les corresponde (nueva si todavía no consumieron). */
export async function turnosConCuenta(fecha, cuentas) {
  const [reservas, fijos] = await Promise.all([
    repo.listar("reservas", { gte: { inicio: aISO(fecha, 180) }, lt: { inicio: aISO(fecha, 1440 + 180) }, orden: "inicio" }),
    repo.listar("turnos_fijos", { eq: { activo: true } }),
  ]);
  const nuevas = reservas.filter((r) => ["confirmada", "jugada"].includes(r.estado)).map((r) => ({ ...cuentaDeReserva(r), clase: r.tipo === "clase" }));
  for (const f of fijos) { const o = ocurrenciaFijo(f, fecha); if (o) nuevas.push({ ...cuentaDeFijo(f, fecha, o.desde), clase: f.tipo === "clase" }); }
  return nuevas.map((n) => { const ya = cuentas.find((c) => c.id === n.id); return ya ? { ...ya, clase: n.clase } : n; }).sort((a, b) => a.hora - b.hora);
}

/* ---------- Anotar ---------- */
const COLUMNAS = ["id", "tipo", "fecha", "reserva_id", "fijo_id", "torneo_id", "torneo_nombre", "nombre", "celular", "hora", "personas"];
async function asegurarCuenta(c) {
  if (!c.nueva || (await repo.obtener("consumos", "id", c.id))) return;
  await repo.insertar("consumos", Object.fromEntries(COLUMNAS.map((k) => [k, c[k] ?? null]).concat([["personas", personasLimpias(c.personas)]])));
}
const personasLimpias = (personas) => personas.map(({ id, nombre, celular }) => ({ id, nombre, celular: celular || null }));
/** Lo mismo pedido dentro de este rato se suma al renglón; después va aparte, para saber a qué hora fue cada ronda. */
const MISMA_RONDA = 15 * 60000;
const mismos = (a, b) => [...(a || [])].sort().join() === [...(b || [])].sort().join();

/**
 * Suma productos a la cuenta: [{ producto, sabor, cantidad, quien }]. `quien` es el id de la persona que lo pidió;
 * vacío, es de todos. Un producto sin id es uno escrito a mano. Si alguien ya pagó lo suyo, lo nuevo
 * se divide entre los que siguen debiendo (se puede cambiar después). `alAnotar` avisa cada uno que quedó guardado.
 */
export async function agregarItems(cuenta, nuevos, alAnotar = () => {}) {
  await asegurarCuenta(cuenta);
  const siguen = cuenta.personas.filter((p) => !(p.pagado > 0 && !p.debe));
  const deTodos = siguen.length && siguen.length < cuenta.personas.length ? siguen.map((p) => p.id) : [];
  const ahora = await repo.listar("consumo_items", { eq: { consumo_id: cuenta.id } });
  for (const nuevo of nuevos) {
    const { producto: p, sabor = null, cantidad, quien = null } = nuevo;
    const para = quien ? [quien] : deTodos;
    const ya = ahora.find((i) => Date.now() - new Date(i.creado_en) < MISMA_RONDA && (i.producto_id || null) === (p.id || null) && i.nombre === p.nombre && (i.sabor || null) === (sabor || null) && i.precio === p.precio
      && (i.promo_cantidad ?? null) === (p.promo_cantidad ?? null) && (i.promo_precio ?? null) === (p.promo_precio ?? null) && mismos(i.para, para));
    if (ya) await repo.actualizar("consumo_items", ya.id, { cantidad: ya.cantidad + cantidad });
    else await repo.insertar("consumo_items", {
      consumo_id: cuenta.id, fecha: cuenta.fecha, producto_id: p.id || null, nombre: p.nombre, categoria: p.categoria, sabor: sabor || null,
      precio: p.precio, promo_cantidad: p.promo_cantidad ?? null, promo_precio: p.promo_precio ?? null, cantidad, para, creado_en: new Date().toISOString(),
    });
    alAnotar(nuevo);
  }
}
export const cambiarCantidad = (id, cantidad) => (cantidad > 0 ? repo.actualizar("consumo_items", id, { cantidad }) : repo.borrar("consumo_items", id));
export const asignarItem = (id, para) => repo.actualizar("consumo_items", id, { para });
/** Todo vuelve a dividirse en partes iguales. */
export async function dividirTodoIgual(cuenta) { for (const i of cuenta.items) if (i.para?.length) await asignarItem(i.id, []); }

export async function guardarPersonas(cuenta, personas) {
  const limpias = personasLimpias(personas);
  if (cuenta.nueva && !(await repo.obtener("consumos", "id", cuenta.id))) { cuenta.personas = limpias; return asegurarCuenta(cuenta); }
  return repo.actualizar("consumos", cuenta.id, { personas: limpias });
}
/** Suma a la cuenta (sin guardar) a quien pidió algo. En un turno se arman los 4 lugares. Devuelve { personas, id }. */
export const conPersona = (cuenta, persona) => sumarPersona(cuenta, persona, { lugares: cuenta.tipo === "turno" && !cuenta.clase ? 4 : 2, nuevoId });
/** Guarda la gente de la cuenta. El que se suma cuando ya estaba completa no paga lo que se compartió antes. */
export async function guardarSumados(cuenta, personas, antes) {
  if (antes.length && personas.length > antes.length) for (const i of cuenta.items) if (!(i.para || []).some((id) => antes.some((p) => p.id === id))) await asignarItem(i.id, antes.map((p) => p.id));
  return guardarPersonas(cuenta, personas);
}
export const dividirEntre = (cuenta, n) => guardarPersonas(cuenta, ajustarPersonas(cuenta, n, cuenta.pagos, nuevoId));

export const cobrar = (cuenta, { persona = null, nombre = "", monto, forma, destino = null }) =>
  repo.insertar("consumo_pagos", { consumo_id: cuenta.id, fecha: cuenta.fecha, persona, nombre, monto, forma, ...(destino ? { destino } : {}), creado_en: new Date().toISOString() });
/**
 * Guarda un cobro de varias partes (pago combinado): [{ cuenta, persona, nombre, monto, forma, destino }], un renglón por
 * forma, así cada total suma lo suyo. Entra todo o nada: si una parte falla, se sacan las que ya habían entrado.
 */
export async function cobrarVarios(partes) {
  const hechos = [];
  try {
    for (const { cuenta, ...pago } of partes) hechos.push(await cobrar(cuenta, pago));
  } catch (e) {
    try { for (const h of hechos) await deshacerPago(h.id); } catch (otro) {
      console.warn("[consumos] cobro a medias", otro);
      throw new Error("Se guardó solo una parte del cobro. Cerrá esta ventana y revisá la cuenta antes de cobrar de nuevo.");
    }
    throw e;
  }
}
export const marcarDespues = (cuenta, si) => repo.actualizar("consumos", cuenta.id, { paga_despues: si });
export const deshacerPago = (id) => repo.borrar("consumo_pagos", id);

/** Borra la cuenta con lo que tenga adentro (de a uno, así también funciona sin conexión). */
export async function borrarCuenta(cuenta) {
  for (const p of cuenta.pagos) await repo.borrar("consumo_pagos", p.id);
  for (const i of cuenta.items) await repo.borrar("consumo_items", i.id);
  await repo.borrar("consumos", cuenta.id);
}

/* ---------- Personas para sugerir al escribir ---------- */
let gente = null;
/** Nombres conocidos: jugadores, turnos de los últimos 120 días, turnos fijos y alumnos. [{ nombre, celular }] */
export async function personasConocidas() {
  if (gente && Date.now() - gente.en < 5 * 60000) return gente.lista;
  const [jugadores, reservas, fijos, alumnos] = await Promise.all([
    repo.listar("jugadores"), listarTodo("reservas", { gte: { inicio: aISO(sumarDias(hoyAR(), -119), 0) } }), repo.listar("turnos_fijos"), repo.listar("alumnos"),
  ].map((p) => p.catch((e) => { console.warn("[consumos] personas", e); return []; })));
  const mapa = new Map();
  const sumar = (nombre, celular) => {
    const k = claveJugador(nombre);
    if (!k) return;
    const x = mapa.get(k);
    if (!x) mapa.set(k, { nombre: nombre.trim(), celular: celular || null });
    else if (!x.celular && celular) x.celular = celular;
  };
  jugadores.forEach((j) => sumar(nombreFicha(j), j.celular));
  alumnos.forEach((a) => sumar(nombreFicha(a), a.celular));
  fijos.forEach((f) => f.tipo !== "clase" && sumar(f.nombre, f.celular));
  reservas.forEach((r) => r.tipo !== "clase" && sumar(r.nombre || "", r.celular));
  const lista = [...mapa.values()].sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));
  gente = { lista, en: Date.now() };
  return lista;
}
export const celularDe = (nombre, lista) => lista.find((p) => claveJugador(p.nombre) === claveJugador(nombre))?.celular || null;

/* ---------- Cuánto gastó cada turno ---------- */
/** Turnos ya jugados (o de hoy) de un período con el precio de la cancha. En los fijos va lo que pagaron ese día o, si no se cobró, el precio de lista. */
export async function turnosDePeriodo({ desde, hasta }, reservas, cobrosFijos = []) {
  const tope = hoyDeTurnos() < hasta ? hoyDeTurnos() : hasta;
  if (desde > tope) return [];
  const [fijos, reglas] = await Promise.all([repo.listar("turnos_fijos"), obtenerReglas()]);
  const filas = reservas.filter((r) => r.tipo !== "clase").map((r) => {
    const fecha = diaDeTurno(r.inicio);
    // Si no vino, de la cancha queda solo la seña.
    return { clave: r.id, fecha, hora: minutosDesde(fecha, r.inicio), nombre: r.nombre, celular: r.celular, cancha: r.estado === "ausente" ? (r.sena_pagada ? Number(r.sena) : 0) : Number(r.precio_total) };
  }).filter((t) => t.fecha <= tope);
  const precio = (min) => reglas.duraciones.find((d) => d.minutos === Number(min))?.precio || 0;
  const sinUsar = new Map(cobrosFijos.map((c) => [c.id, c]));
  for (let f = desde; f <= tope; f = sumarDias(f, 1)) for (const fijo of fijos) {
    if (fijo.tipo === "clase") continue;
    const o = ocurrenciaFijo(fijo, f);
    const cobro = sinUsar.get(idCobroFijo(fijo.id, f));
    if (!o) continue;
    if (cobro) sinUsar.delete(cobro.id);
    filas.push({ clave: idCuentaFijo(fijo.id, f), fecha: f, hora: o.desde, nombre: fijo.nombre, celular: fijo.celular, cancha: cobro ? Number(cobro.monto) : precio(fijo.duracion_min), fijo: true, cobrado: !!cobro });
  }
  // Cobrados que ya no están en la agenda (se borró o cambió de día el turno fijo): la plata entró igual.
  for (const c of sinUsar.values()) if (c.fecha >= desde && c.fecha <= tope) filas.push({ clave: c.fijo_id ? idCuentaFijo(c.fijo_id, c.fecha) : c.id, fecha: c.fecha, hora: c.hora, nombre: c.nombre, celular: null, cancha: Number(c.monto), fijo: true, cobrado: true });
  return filas;
}
