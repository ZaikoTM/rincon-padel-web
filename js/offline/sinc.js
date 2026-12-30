/**
 * RINCÓN PÁDEL — offline/sinc.js
 * Hace que el panel funcione con o sin internet. Se pone entre los servicios y la base:
 *  - Al leer: primero la web; si no responde a tiempo, la copia guardada en el dispositivo.
 *  - Al guardar: si la web no responde, el cambio queda en una cola y se sube solo cuando vuelve la conexión.
 *  - Cada fila nueva lleva su id desde acá, así reintentar nunca la carga dos veces.
 *  - Al subir, si algo chocó con un cambio hecho mientras tanto, queda "para revisar": nunca se pisa ni se pierde.
 * Las reglas puras están en offline/reglas.js; la pantalla, en componentes/estadoSinc.js.
 */
import { esDemo, repoDirecto as web, authBackend, servidor, usarRepo } from "../datos/index.js";
import * as A from "./almacen.js";
import * as R from "./reglas.js";
import { haySesionGuardada } from "../datos/supabase.js";
import { aISO, hoyAR, sumarDias, minutosDesde } from "../padel/tiempo.js";
import { ocupadosDelDia, ocurrenciaFijo, reservaActiva, seSuperponen } from "../padel/disponibilidad.js";
import { idCuentaFijo } from "../padel/consumos.js";
import { diaDeTurno } from "../servicios/turnos.js";

const MS = { leer: 6000, leerSinCopia: 25000, guardar: 12000, probar: 6000, subir: 20000, copiar: 30000 };
const ESPERAS = [4, 8, 15, 30, 60]; // segundos entre intentos mientras no hay conexión
const CADA_COPIA = 5 * 60000;
const PAGINA = 1000; // la base devuelve como mucho 1000 filas por pedido
const PAGINADAS = new Set(["reservas", "clase_cobros", "bloqueos", "alumnos", "consumos", "consumo_items", "consumo_pagos", "cancelaciones", "fijo_cobros"]);

const estado = { activa: false, enLinea: true, sesionVencida: false, subiendo: false, copiaDe: null, cola: [] };
const oyentes = new Set();
const version = {}; // cambia con cada guardado: una lectura que empezó antes no puede pisar la copia
let intento = 0, reloj = 0, subida = null, copiando = null;

/* =================== Estado =================== */
export const estadoSinc = () => ({ ...estado, pendientes: estado.cola.filter((o) => o.estado !== "conflicto").length, conflictos: estado.cola.filter((o) => o.estado === "conflicto").length });
export function escucharSinc(fn) { oyentes.add(fn); fn(estadoSinc()); return () => oyentes.delete(fn); }
const avisar = (evento = "estado", detalle = null) => oyentes.forEach((fn) => { try { fn(estadoSinc(), evento, detalle); } catch (e) { console.warn("[sinc]", e); } });
async function leerCola() {
  estado.cola = await A.leerTodo("cola");
  return estado.cola;
}

function ponerEnLinea(si) {
  const antes = estado.enLinea;
  estado.enLinea = si;
  if (si) { intento = 0; estado.sesionVencida = false; }
  if (antes !== si) {
    avisar();
    if (si) alVolver();
  }
  if (!si && antes) programar();
}
async function alVolver() {
  await sincronizar();
  if (!estado.enLinea) return;
  // Si la conexión va y viene, no se baja todo de nuevo cada vez.
  if (Date.now() - (estado.copiaDe || 0) > 60000) await refrescarCopia(); else avisar("datos");
}
/** Vuelve a probar la conexión, cada vez más espaciado. */
function programar(ya = false) {
  clearTimeout(reloj);
  if (!estado.activa) return;
  reloj = setTimeout(probar, ya ? 0 : ESPERAS[Math.min(intento++, ESPERAS.length - 1)] * 1000);
}
async function probar() {
  try {
    await red((corte) => web.listar("config_club", { limite: 1 }, corte), MS.probar);
    if (estado.cola.some((o) => o.estado !== "conflicto")) await sincronizar();
  } catch { programar(); }
}

/* =================== Red =================== */
const sinRed = (extra) => Object.assign(new Error("Failed to fetch"), { sinRed: true, ...extra });

/** Hace un pedido con límite de tiempo. Si la conexión falla, tira un error con `sinRed`. */
async function red(fn, ms) {
  if (navigator.onLine === false) { ponerEnLinea(false); throw sinRed(); }
  const corte = new AbortController();
  let t;
  try {
    const r = await Promise.race([
      (async () => {
        // Sin sesión la base no da error: contesta "no hay nada". Por eso se revisa antes de cada pedido.
        if (!(await authBackend.sesion())) throw sinRed({ sesion: !haySesionGuardada() });
        return fn(corte.signal);
      })(),
      new Promise((_, mal) => { t = setTimeout(() => { mal(sinRed()); corte.abort(); }, ms); }),
    ]);
    ponerEnLinea(true);
    return r;
  } catch (e) {
    if (e.sesion || R.esErrorDeSesion(e)) {
      estado.sesionVencida = true;
      ponerEnLinea(false);
      avisar();
      throw sinRed({ sesion: true });
    }
    if (R.esErrorDeRed(e)) {
      ponerEnLinea(false);
      throw sinRed({ status: e.status, original: e.message });
    }
    throw e;
  } finally { clearTimeout(t); }
}
const sinCopia = () => new Error("Sin conexión: esto no está guardado en este dispositivo. Se va a ver cuando vuelva internet.");
const necesitaRed = () => new Error("Esto necesita internet y ahora no hay conexión. Probá de nuevo cuando vuelva.");

/* =================== Leer =================== */
async function sumarACopia(tabla, filas, v) {
  if (!filas.length || (version[tabla] || 0) !== v) return;
  await A.modificar("tablas", tabla, (c) => {
    if (!c) return null;
    const nuevas = new Map(filas.map((x) => [x.id, x]));
    return { ...c, filas: [...c.filas.filter((x) => !nuevas.has(x.id)), ...filas] };
  });
}
async function guardado(tabla, fila) {
  version[tabla] = (version[tabla] || 0) + 1;
  await sumarACopia(tabla, [fila], version[tabla]).catch((e) => console.warn("[sinc] copia", e));
}
async function borrado(tabla, id) {
  version[tabla] = (version[tabla] || 0) + 1;
  await A.modificar("tablas", tabla, (c) => c && { ...c, filas: c.filas.filter((x) => x.id !== id) }).catch((e) => console.warn("[sinc] copia", e));
}

async function listarCopiada(tabla, filtro = {}) {
  const [copia, cola] = await Promise.all([A.leer("tablas", tabla), leerCola()]).catch((e) => { console.warn("[sinc] copia", e); return [null, []]; });
  const sirve = R.alcanza(copia, filtro);
  if (estado.enLinea || !sirve) {
    const v = version[tabla] || 0;
    try {
      const filas = await red((corte) => web.listar(tabla, filtro, corte), sirve ? MS.leer : MS.leerSinCopia);
      if (filas.length && filas[0].id && typeof filas[0].id === "string") await sumarACopia(tabla, filas, v).catch((e) => console.warn("[sinc] copia", e));
      const tocadas = new Set(cola.filter((o) => o.tabla === tabla).map((o) => o.id));
      if (!tocadas.size) return filas;
      // Un cambio sin subir puede hacer que una fila entre o salga de lo que se pidió.
      const vistas = new Set(filas.map((x) => x.id));
      const extra = (copia?.filas || []).filter((x) => tocadas.has(x.id) && !vistas.has(x.id));
      return R.filtrar(R.conPendientes(tabla, [...filas, ...extra], cola), filtro);
    } catch (e) {
      if (!e.sinRed) throw e;
      if (!sirve) throw sinCopia();
    }
  }
  return R.filtrar(R.conPendientes(tabla, copia.filas, cola), filtro);
}

/** Otras consultas (avisos, notificaciones, torneos…): sin conexión se muestra la última respuesta. */
async function conUltima(clave, pedir) {
  const ultima = () => A.leer("consultas", clave).catch(() => null);
  const previa = estado.enLinea ? null : await ultima();
  if (previa) return previa.datos;
  try {
    const datos = await red(pedir, MS.leerSinCopia);
    if (!Array.isArray(datos) || datos.length <= 300) A.guardar("consultas", { clave, datos, en: Date.now() }).catch(() => {});
    return datos;
  } catch (e) {
    if (!e.sinRed) throw e;
    const c = await ultima();
    if (c) return c.datos;
    throw sinCopia();
  }
}

/** Baja de nuevo las tablas del panel. Reemplaza la copia entera, así también se van las filas borradas. */
export function refrescarCopia() {
  copiando ||= (async () => {
    try {
      const desde = aISO(sumarDias(hoyAR(), -R.DIAS_RESERVAS), 0);
      for (const tabla of R.TABLAS_COPIA) {
        for (let vuelta = 0; vuelta < 3; vuelta++) {
          const v = version[tabla] || 0;
          const filas = await bajar(tabla, tabla === "reservas" ? { gte: { inicio: desde } } : {}).catch((e) => { if (e.sinRed) throw e; console.warn("[sinc] copia de", tabla, e); });
          if (!filas) break; // esa tabla falló, pero las demás se copian igual
          if ((version[tabla] || 0) !== v) continue; // se guardó algo mientras bajaba: de nuevo
          await A.guardar("tablas", { tabla, filas, en: Date.now(), ...(tabla === "reservas" ? { desde } : {}) });
          break;
        }
      }
      estado.copiaDe = Date.now();
      avisar("datos");
      A.podarConsultas().catch(() => {});
    } catch (e) {
      if (!e.sinRed) console.warn("[sinc] copia", e);
    } finally { copiando = null; }
  })();
  return copiando;
}
async function bajar(tabla, filtro) {
  if (!PAGINADAS.has(tabla)) return red((corte) => web.listar(tabla, filtro, corte), MS.copiar);
  const filas = [];
  for (;;) {
    const f = { ...filtro, ...(filas.length ? { gt: { id: filas.at(-1).id } } : {}), orden: "id", limite: PAGINA };
    const tanda = await red((corte) => web.listar(tabla, f, corte), MS.copiar);
    filas.push(...tanda);
    if (tanda.length < PAGINA) return filas;
  }
}

/* =================== Guardar =================== */
const sinMarcas = (o) => Object.fromEntries(Object.entries(o).filter(([k, v]) => !k.startsWith("_") && v !== undefined));

async function enviar(o) {
  if (o.accion === "insertar") {
    try { return await red((corte) => web.insertar(o.tabla, { ...o.valores, id: o.id }, corte), MS.guardar); } catch (e) {
      // Con la conexión inestable, el navegador puede repetir el pedido solo: "ya existe" puede ser esta misma fila.
      if (e.sinRed || !["23505", "23P01"].includes(e.codigo)) throw e;
      const mia = await red((corte) => web.obtener(o.tabla, "id", o.id, corte), MS.guardar);
      if (mia) return mia;
      throw e;
    }
  }
  if (o.accion === "borrar") return red((corte) => web.borrar(o.tabla, o.id, "id", corte), MS.guardar);
  return red((corte) => web.actualizar(o.tabla, o.id, o.valores, "id", corte), MS.guardar);
}
async function reflejar(o, fila) {
  if (o.accion === "borrar") return borrado(o.tabla, o.id);
  return guardado(o.tabla, fila);
}

/** Guarda en la web o, si no hay conexión, lo anota en la cola. Devuelve la fila como queda. */
async function escribir(accion, tabla, id, valores = {}) {
  const o = { accion, tabla, id, valores: sinMarcas(valores), estado: "pendiente", creado: Date.now(), rechazos: 0 };
  const cola = await leerCola().catch(() => []);
  // Si lo mismo ya tiene un cambio esperando, este va detrás para que se suban en orden.
  const enEspera = cola.some((x) => R.idsDe(o).includes(x.id));
  if (estado.enLinea && !enEspera) {
    try {
      const fila = await enviar(o);
      await reflejar(o, fila);
      return fila;
    } catch (e) { if (!e.sinRed) throw e; }
  }
  const copia = await A.leer("tablas", tabla);
  const actual = R.conPendientes(tabla, copia?.filas || [], await leerCola()).find((x) => x.id === id);
  if (accion !== "insertar") {
    if (!actual) { if (accion === "borrar" && copia) return undefined; throw necesitaRed(); }
    o.base = Object.fromEntries([...Object.keys(o.valores), "estado", "cobrado"].filter((k) => k in actual).map((k) => [k, actual[k]]));
  }
  const vista = { ...R.POR_DEFECTO[tabla], ...(actual || {}), ...o.valores, id };
  o.resumen = Object.fromEntries(["nombre", "inicio", "fin", "tipo", "celular", "fecha", "monto", "motivo", "etiqueta", "titulo", "precio_total", "apellido", "concepto", "cantidad", "sabor", "forma"].filter((k) => vista[k] !== undefined).map((k) => [k, vista[k]]));
  if (accion === "insertar" && tabla === "clase_cobros" && o.valores.concepto !== "pack") {
    o.conocidos = R.conPendientes(tabla, copia?.filas || [], estado.cola).filter((c) => mismaClase(c, o.valores)).map((c) => c.id);
  }
  try { await A.guardar("cola", o); } catch (e) {
    console.error("[sinc] cola", e);
    throw new Error("No hay conexión y no se pudo guardar en este dispositivo. Anotalo aparte y probá de nuevo.");
  }
  navigator.storage?.persist?.().catch(() => {}); // que el navegador no lo borre para hacer lugar
  await leerCola();
  avisar("anotado");
  if (estado.enLinea) sincronizar(); else programar();
  return accion === "borrar" ? undefined : { ...vista, _pendiente: true };
}

/* =================== Subir la cola =================== */
/** Sube los pendientes en orden. Una sola vez a la vez, aunque haya varias pestañas del panel abiertas. */
export function sincronizar() {
  subida ||= (async () => {
    try {
      return await (navigator.locks ? navigator.locks.request("rp-cola", subirTodo) : subirTodo());
    } catch (e) {
      console.warn("[sinc]", e);
      programar();
    } finally {
      subida = null;
      estado.subiendo = false;
      await leerCola().catch(() => {});
      avisar();
      if (estado.enLinea && estado.cola.some((o) => o.estado !== "conflicto" && !R.frenadaPor(o, estado.cola))) programar();
    }
  })();
  return subida;
}
async function subirTodo() {
  let subidos = 0, chocaron = 0;
  for (;;) {
    const cola = await leerCola();
    const o = cola.find((x) => x.estado !== "conflicto" && !R.frenadaPor(x, cola));
    if (!o) break;
    if (!estado.subiendo) { estado.subiendo = true; avisar(); }
    try {
      const choque = await subir(o);
      if (choque) {
        await A.guardar("cola", { ...o, estado: "conflicto", ...choque });
        chocaron++;
      } else {
        await A.quitar("cola", o.n);
        subidos++;
      }
    } catch (e) {
      if (!e.sinRed) {
        await A.guardar("cola", { ...o, estado: "conflicto", motivo: "rechazado", detalle: e.message });
        chocaron++;
      } else {
        // El servidor contesta con error una y otra vez con este cambio: que no trabe a los demás.
        if (e.status >= 500 && o.rechazos >= 5) { await A.guardar("cola", { ...o, estado: "conflicto", motivo: "rechazado", detalle: e.original }); chocaron++; continue; }
        if (e.status >= 500) await A.guardar("cola", { ...o, rechazos: o.rechazos + 1 });
        break;
      }
    }
    await leerCola();
    avisar();
  }
  if (subidos || chocaron) avisar("subido", { subidos, chocaron });
}

const pedir = (fn) => red(fn, MS.subir);
const filaWeb = (tabla, id) => pedir((corte) => web.obtener(tabla, "id", id, corte));
const mismaClase = (a, b) => (b.reserva_id ? a.reserva_id === b.reserva_id : b.fijo_id ? a.fijo_id === b.fijo_id && a.fecha === b.fecha : false);
const seOcupo = (e) => e.codigo === "23P01" || /reservas_sin_superposicion|exclusion constraint/i.test(e.message);

/** Sube un cambio. Devuelve null si quedó en la web, o { motivo, ... } si lo tiene que ver una persona. */
async function subir(o) {
  const actual = await filaWeb(o.tabla, o.id);
  if (o.accion === "insertar") return subirNuevo(o, actual);

  const d = o.accion === "borrar" ? R.decidirBorrar(o, actual) : R.decidirActualizar(o, actual);
  if (d.conflicto) return { motivo: d.conflicto, actual };
  if (d.subir) {
    if (o.valores.inicio) {
      const con = await buscarChoque(o.tabla, { ...actual, ...o.valores });
      if (con) return { motivo: "choque", con };
    }
    // Un turno fijo que vuelve a una fecha que había dejado libre: puede haberla tomado otra persona.
    if (o.tabla === "turnos_fijos") for (const fecha of R.fechasFijo(o).repone) {
      const h = ocurrenciaFijo({ ...actual, excepciones: [] }, fecha);
      if (!h) continue;
      const con = await buscarChoque(o.tabla, { id: o.id, inicio: aISO(fecha, h.desde), fin: aISO(fecha, h.hasta) }, idCuentaFijo(o.id, fecha)); // el cierre por lluvia de ese mismo turno no cuenta
      if (con) return { motivo: "choque", con };
    }
    try {
      const fila = await enviar({ ...o, valores: d.subir === true ? {} : d.subir });
      await reflejar(o, fila);
    } catch (e) {
      if (!seOcupo(e)) throw e;
      return { motivo: "choque", con: await buscarChoque(o.tabla, { ...actual, ...o.valores }) };
    }
  } else await reflejar(o, actual);
  return null;
}

async function subirNuevo(o, actual) {
  const terminar = async (fila) => {
    await guardado(o.tabla, fila);
    if (o.tabla === "reservas" && fila.tipo !== "clase") servidor.notificarEncargados(fila).catch((e) => console.warn("[sinc] aviso", e));
    if (o.tabla === "clase_cobros") await presentarCobro(o, fila.id);
    return null;
  };
  // Ya había llegado en un intento anterior (se cortó justo antes de recibir la respuesta).
  if (actual) {
    // El motivo de un turno lo pueden haber anotado desde otro dispositivo: vale el último.
    if (o.tabla === "cancelaciones" && !["motivo", "detalle"].every((k) => R.iguales(actual[k], o.valores[k]))) {
      return terminar(await pedir((corte) => web.actualizar(o.tabla, o.id, { motivo: o.valores.motivo, detalle: o.valores.detalle }, "id", corte)));
    }
    // Otro encargado ya había cobrado ese turno fijo, y no igual: lo decide una persona.
    if (o.tabla === "fijo_cobros" && !["monto", "pagos", "destino"].every((k) => R.iguales(actual[k], o.valores[k]))) {
      if (!o.forzar) return { motivo: "duplicado", actual };
      const { monto, pagos, destino } = o.valores;
      return terminar(await pedir((corte) => web.actualizar(o.tabla, o.id, { monto, pagos, destino: destino ?? null }, "id", corte)));
    }
    return terminar(actual);
  }
  if (["reservas", "bloqueos"].includes(o.tabla) && !o.forzar) {
    const con = await buscarChoque(o.tabla, { ...o.valores, id: o.id });
    if (con) return { motivo: "choque", con };
  }
  if (o.tabla === "clase_cobros") {
    const v = o.valores;
    const filtro = v.concepto === "pack" ? { concepto: "pack", alumno_id: v.alumno_id, fecha: v.fecha } : v.reserva_id ? { reserva_id: v.reserva_id } : v.fijo_id ? { fijo_id: v.fijo_id, fecha: v.fecha } : null;
    const otros = filtro ? (await pedir((corte) => web.listar(o.tabla, { eq: filtro }, corte))).filter((c) => !(o.conocidos || []).includes(c.id)) : [];
    const mismo = otros.find((c) => v.alumno_id && c.alumno_id === v.alumno_id);
    if (mismo && ["monto", "cobrado", "con_pack"].every((k) => R.iguales(mismo[k], v[k]))) { await cambiarId(o, mismo.id); return terminar(mismo); }
    if (otros.length && !o.forzar) return { motivo: "duplicado", actual: mismo || otros[0] };
    if (mismo) {
      const fila = await pedir((corte) => web.actualizar(o.tabla, mismo.id, v, "id", corte));
      await cambiarId(o, mismo.id);
      return terminar(fila);
    }
  }
  try { return await terminar(await enviar(o)); } catch (e) {
    if (!seOcupo(e)) throw e;
    return { motivo: "choque", con: await buscarChoque(o.tabla, { ...o.valores, id: o.id }) };
  }
}
/** Los otros cobros de la misma clase que siguen en la cola ya "conocen" al que se acaba de subir. */
async function presentarCobro(o, id) {
  for (const x of await leerCola()) {
    if (x.n !== o.n && x.accion === "insertar" && x.tabla === o.tabla && x.conocidos && mismaClase(x.valores, o.valores)) await A.guardar("cola", { ...x, conocidos: [...x.conocidos, id] });
  }
}
/** El cobro ya existía en la web con otro id: lo que venía detrás pasa a apuntar a ese. */
async function cambiarId(o, id) {
  for (const x of await leerCola()) if (x.n !== o.n && x.tabla === o.tabla && x.id === o.id) await A.guardar("cola", { ...x, id });
}

/** ¿Con qué se pisa este horario en la web, ahora? (reservas, bloqueos y turnos fijos) */
async function buscarChoque(tabla, fila, ignorar = null) {
  const fecha = diaDeTurno(fila.inicio);
  const ini = minutosDesde(fecha, fila.inicio), fin = minutosDesde(fecha, fila.fin);
  const cruza = { lt: { inicio: fila.fin }, gt: { fin: fila.inicio } };
  const reservas = await pedir((corte) => web.listar("reservas", cruza, corte));
  const [bloqueos, fijos] = tabla === "bloqueos" ? [[], []] : await Promise.all([
    pedir((corte) => web.listar("bloqueos", cruza, corte)),
    pedir((corte) => web.listar("turnos_fijos", { eq: { activo: true } }, corte)),
  ]);
  const con = ocupadosDelDia(fecha, { reservas, bloqueos, fijos }).find((x) => x.ref.id !== fila.id && x.ref.id !== ignorar && seSuperponen(ini, fin, x.desde, x.hasta));
  if (con) return { tipo: con.tipo, clase: con.ref.tipo === "clase", web: con.ref.canal === "web", nombre: con.ref.nombre || con.ref.etiqueta || con.ref.motivo || "", celular: con.ref.celular || null, desde: con.desde, hasta: con.hasta };
  // Una seña online vencida ya no ocupa la cancha, pero la base la cuenta hasta marcarla (igual que verificarLibre).
  if (tabla === "reservas") for (const r of reservas) if (r.estado === "pendiente_pago" && !reservaActiva(r) && r.id !== fila.id) await pedir((corte) => web.actualizar("reservas", r.id, { estado: "expirada" }, "id", corte));
  return null;
}

/* =================== Resolver lo que quedó para revisar =================== */
/** Vuelve a intentar un cambio frenado, con otros valores (por ejemplo, otro horario) o insistiendo (`forzar`). */
export async function reintentar(n, { valores = {}, forzar = false } = {}) {
  const o = await A.leer("cola", n);
  if (!o) return;
  const { motivo, detalle, con, actual, ...resto } = o;
  await A.guardar("cola", { ...resto, estado: "pendiente", rechazos: 0, forzar: forzar || !!o.forzar, valores: { ...o.valores, ...valores }, resumen: { ...o.resumen, ...valores } });
  await leerCola();
  avisar();
  await sincronizar();
  return A.leer("cola", n); // si sigue ahí, todavía no entró
}
/** Descarta un cambio y los que dependen de él. */
export async function descartar(n) {
  const cola = await leerCola();
  const o = cola.find((x) => x.n === n);
  if (!o) return;
  for (const x of [o, ...R.dependientes(o, cola)]) await A.quitar("cola", x.n);
  await leerCola();
  avisar("datos");
  sincronizar();
}
/** Botón "Probar ahora". */
export async function probarAhora() {
  intento = 0;
  await probar();
  if (estado.enLinea) await sincronizar();
  return estadoSinc();
}
/** Cuántos cambios sin subir hay (sirve en cualquier página, para avisar antes de cerrar sesión). */
export const contarPendientes = async () => (esDemo ? 0 : (await A.leerTodo("cola")).length);

/* =================== Encender =================== */
const repoPanel = {
  ...web,
  listar: (tabla, filtro) => (R.TABLAS_COPIA.includes(tabla) ? listarCopiada(tabla, filtro) : conUltima(JSON.stringify([tabla, filtro || {}]), (corte) => web.listar(tabla, filtro, corte))),
  obtener: async (tabla, campo, valor) => (R.TABLAS_COPIA.includes(tabla) ? (await listarCopiada(tabla, { eq: { [campo]: valor } }))[0] || null : conUltima(JSON.stringify([tabla, campo, valor]), (corte) => web.obtener(tabla, campo, valor, corte))),
  async insertar(tabla, fila) {
    if (R.sePuedeAnotar("insertar", tabla, fila)) return escribir("insertar", tabla, fila.id || crypto.randomUUID(), fila);
    return directo(tabla, () => web.insertar(tabla, fila));
  },
  async actualizar(tabla, id, cambios, campo = "id") {
    if (campo === "id" && R.sePuedeAnotar("actualizar", tabla, cambios)) return escribir("actualizar", tabla, id, cambios);
    return directo(tabla, () => web.actualizar(tabla, id, cambios, campo));
  },
  async borrar(tabla, id, campo = "id") {
    if (campo === "id" && R.sePuedeAnotar("borrar", tabla, {})) return escribir("borrar", tabla, id);
    return directo(tabla, () => web.borrar(tabla, id, campo));
  },
  insertarSinLeer: (tabla, fila) => directo(tabla, () => web.insertarSinLeer(tabla, fila)),
  insertarVarios: (tabla, filas) => directo(tabla, () => web.insertarVarios(tabla, filas)),
  borrarDonde: (tabla, eq) => directo(tabla, () => web.borrarDonde(tabla, eq)),
};
/** Cambios que solo se pueden hacer con internet. */
async function directo(tabla, fn) {
  if (navigator.onLine === false) throw necesitaRed();
  try {
    const r = await fn();
    if (R.TABLAS_COPIA.includes(tabla)) {
      version[tabla] = (version[tabla] || 0) + 1;
      const v = version[tabla];
      bajar(tabla, tabla === "reservas" ? { gte: { inicio: aISO(sumarDias(hoyAR(), -R.DIAS_RESERVAS), 0) } } : {})
        .then((filas) => version[tabla] === v && A.modificar("tablas", tabla, (c) => c && { ...c, filas })).catch(() => {});
    }
    return r;
  } catch (e) { throw R.esErrorDeRed(e) ? necesitaRed() : e; }
}

/** Se llama una vez al abrir el panel, ya con la cuenta de administrador. */
export async function encender() {
  if (esDemo || estado.activa) return false;
  try {
    await leerCola();
    const copias = await A.leerTodo("tablas");
    // Solo vale como "copia completa" si están todas las tablas.
    if (R.TABLAS_COPIA.every((t) => copias.some((c) => c.tabla === t))) estado.copiaDe = Math.min(...copias.map((c) => c.en));
  } catch (e) {
    console.warn("[sinc] este navegador no deja guardar datos: el panel funciona solo con internet", e);
    return false;
  }
  estado.activa = true;
  estado.enLinea = navigator.onLine !== false;
  usarRepo(repoPanel);
  // El panel arma los horarios con las mismas tablas, así cuentan también los turnos que faltan subir.
  servidor.ocupacion = async (desde, hasta) => {
    const [reservas, bloqueos, fijos] = await Promise.all([
      repoPanel.listar("reservas", { lt: { inicio: hasta }, gt: { fin: desde } }),
      repoPanel.listar("bloqueos", { lt: { inicio: hasta }, gt: { fin: desde } }),
      repoPanel.listar("turnos_fijos", { eq: { activo: true } }),
    ]);
    return { reservas, bloqueos, fijos };
  };
  addEventListener("online", () => { intento = 0; programar(true); });
  addEventListener("offline", () => ponerEnLinea(false));
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState !== "visible") return;
    if (!estado.enLinea || estado.cola.length) { intento = 0; programar(true); }
    else if (Date.now() - (estado.copiaDe || 0) > CADA_COPIA) refrescarCopia();
  });
  setInterval(() => { if (estado.enLinea && document.visibilityState === "visible") refrescarCopia(); }, CADA_COPIA);
  if (estado.enLinea) alVolver(); else programar();
  return true;
}
