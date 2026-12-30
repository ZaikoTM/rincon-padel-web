/**
 * RINCÓN PÁDEL — offline/reglas.js
 * Reglas puras del modo sin conexión: consultar la copia local, sumarle los cambios pendientes
 * y decidir si un cambio se puede subir o chocó con algo que pasó mientras tanto.
 *
 * Un cambio pendiente es { n, accion: insertar|actualizar|borrar, tabla, id, valores, base, estado, ... }:
 * `base` es cómo estaba lo que se tocó en el momento de anotarlo.
 */

import { idCuentaFijo } from "../padel/consumos.js";

/** Tablas que se copian enteras. En `reservas` solo desde hace DIAS_RESERVAS días. */
export const TABLAS_COPIA = ["config_club", "tarifas", "profesores", "turnos_fijos", "bloqueos", "reservas", "clase_cobros", "alumnos", "alumno_grupos", "alumno_grupo_miembros", "alumno_planes", "alumno_semanas", "ejercicios", "videos_profes", "clases_guardadas", "precios_clases", "horarios_clase", "cantina_productos", "consumos", "consumo_items", "consumo_pagos", "cancelaciones", "torneos", "eventos", "fijo_cobros"];
export const DIAS_RESERVAS = 120;

/** Lo que se puede cambiar sin internet. El resto necesita conexión. */
export function sePuedeAnotar(accion, tabla, valores) {
  if (tabla === "turnos_fijos") return accion === "actualizar" && Object.keys(valores).join() === "excepciones"; // "No viene esta semana"
  if (tabla === "torneos") return accion === "actualizar" && Object.keys(valores).join() === "estado"; // cancelar un torneo o deshacerlo
  if (tabla === "eventos") return accion === "actualizar" && Object.keys(valores).join() === "activo"; // sacarlo de Inicio o volver a mostrarlo
  if (tabla === "alumnos") return accion !== "borrar";
  return ["reservas", "bloqueos", "clase_cobros", "consumos", "consumo_items", "consumo_pagos", "cancelaciones", "fijo_cobros"].includes(tabla);
}

/** Lo que la base completa sola al crear una fila (la copia local lo necesita igual). */
export const POR_DEFECTO = {
  reservas: { tipo: "turno", canal: "web", estado: "pendiente_pago", perfil_id: null, celular: null, alumno_id: null, grupo_id: null, precio_total: 0, sena: 0, sena_pagada: false, sena_forma: null, saldo_cobrado: false, saldo_pagos: null, vence_retencion: null, notas: null },
  clase_cobros: { concepto: "clase", reserva_id: null, fijo_id: null, grupo_id: null, alumno_id: null, con_pack: false, cobrado: false, cobrado_en: null, pagos: null, destino: null },
  bloqueos: { motivo: null, etiqueta: null, torneo_id: null, imagen_url: null, detalle: null },
  alumnos: { activo: true },
  consumos: { reserva_id: null, fijo_id: null, torneo_id: null, torneo_nombre: null, celular: null, hora: null, personas: [], paga_despues: false },
  consumo_items: { sabor: null, promo_cantidad: null, promo_precio: null, para: [] },
  consumo_pagos: { persona: null, nombre: "", destino: null },
  fijo_cobros: { nombre: "", hora: null, duracion_min: 0, pagos: {}, destino: null },
  cancelaciones: { fijo_id: null, reserva_id: null, nombre: "", clase: false, hora: null, duracion_min: 0, detalle: "", torneo_id: null, guardado: null },
};

/* ---------- Comparar ---------- */
const FECHA = /^\d{4}-\d\d-\d\dT\d\d:\d\d/;
/** La misma fecha puede venir como "…Z" o "…+00:00": se comparan como instantes. */
const comparable = (v) => (typeof v === "string" && FECHA.test(v) ? new Date(v).getTime() : v);
function estable(v) {
  if (v === undefined || v === null) return "null";
  if (Array.isArray(v)) return `[${v.map(estable).join()}]`;
  if (typeof v === "object") return `{${Object.keys(v).sort().map((k) => `${k}:${estable(v[k])}`).join()}}`;
  return JSON.stringify(comparable(v));
}
export const iguales = (a, b) => estable(a) === estable(b);

/* ---------- Consultar la copia ---------- */
const OPS = {
  eq: (a, b) => a === b, neq: (a, b) => a !== b,
  gte: (a, b) => a >= b, gt: (a, b) => a > b, lt: (a, b) => a < b, lte: (a, b) => a <= b,
  in: (a, b) => b.some((x) => comparable(x) === a),
};
export function filtrar(filas, f = {}) {
  let r = filas.filter((fila) => Object.entries(OPS).every(([op, fn]) => Object.entries(f[op] || {}).every(([campo, valor]) => {
    const a = comparable(fila[campo]) ?? null;
    if (a === null && op !== "eq") return false; // igual que en la base: null no entra en las comparaciones
    return fn(a, op === "in" ? valor : comparable(valor));
  })));
  if (f.orden) {
    const signo = f.desc ? -1 : 1;
    r = [...r].sort((x, y) => {
      const a = comparable(x[f.orden]) ?? null, b = comparable(y[f.orden]) ?? null;
      if (a === b) return 0;
      if (a === null) return signo;
      if (b === null) return -signo;
      return a > b ? signo : -signo;
    });
  }
  return f.limite ? r.slice(0, f.limite) : r;
}

/** ¿La copia de la tabla tiene todo lo que pide la consulta? (de las reservas no se guarda lo muy viejo) */
export function alcanza(copia, f = {}) {
  if (!copia) return false;
  if (!copia.desde || f.eq?.id) return true;
  const pide = [f.gte?.inicio, f.gt?.inicio, f.gte?.fin, f.gt?.fin].filter(Boolean).map((x) => new Date(x).getTime());
  return pide.length > 0 && Math.max(...pide) >= new Date(copia.desde).getTime();
}

/** Suma los cambios pendientes a las filas. `_pendiente` y `_conflicto` son marcas solo para la pantalla. */
export function conPendientes(tabla, filas, cola) {
  const ops = cola.filter((o) => o.tabla === tabla);
  if (!ops.length) return filas;
  const porId = new Map(filas.map((x) => [x.id, x]));
  for (const o of ops) {
    const marca = o.estado === "conflicto" ? { _pendiente: true, _conflicto: true } : { _pendiente: true };
    if (o.accion === "insertar") porId.set(o.id, { ...POR_DEFECTO[tabla], ...(porId.get(o.id) || {}), ...o.valores, id: o.id, ...marca });
    else if (!porId.has(o.id)) continue;
    else if (o.accion === "borrar") { if (o.estado !== "conflicto") porId.delete(o.id); }
    else porId.set(o.id, { ...porId.get(o.id), ...o.valores, ...marca });
  }
  return [...porId.values()];
}

/* ---------- Orden y dependencias ---------- */
const REFERENCIAS = ["reserva_id", "alumno_id", "grupo_id", "fijo_id", "consumo_id"];
export const idsDe = (o) => [o.id, ...REFERENCIAS.map((c) => o.valores?.[c])].filter(Boolean);
/** Al deshacer una cancelación también se borran su motivo y su cierre: si el turno no pudo volver, eso no se borra. */
const parteDeDeshacer = (o, x) => o.accion === "borrar" && ["cancelaciones", "bloqueos"].includes(o.tabla) && x.accion === "actualizar"
  && (x.tabla === "turnos_fijos" ? fechasFijo(x).repone.some((f) => idCuentaFijo(x.id, f) === o.id) : x.tabla === "reservas" && x.id === o.id && x.valores.estado === "confirmada");
const dependeDe = (o, x) => x.n < o.n && (x.id === o.id || parteDeDeshacer(o, x) || (x.accion === "insertar" && idsDe(o).includes(x.id)));
/** ¿Espera a otro cambio anterior que quedó para revisar? (el cobro de un turno que chocó; lo consumido en ese turno) */
export function frenadaPor(o, cola) {
  for (const x of cola) {
    if (!dependeDe(o, x)) continue;
    const traba = x.estado === "conflicto" ? x : frenadaPor(x, cola);
    if (traba) return traba;
  }
  return null;
}
/** Los que no tienen sentido si se descarta `o`. */
export function dependientes(o, cola) {
  if (o.accion !== "insertar") return cola.filter((x) => x.n > o.n && parteDeDeshacer(x, o));
  const salen = [o];
  for (const x of cola) if (x.n > o.n && salen.some((s) => s.accion === "insertar" && idsDe(x).includes(s.id))) salen.push(x);
  return salen.slice(1);
}

/* ---------- Decidir si un cambio entra ---------- */
/** Fechas que un cambio en un turno fijo libera ("no viene") y las que vuelve a ocupar (se deshizo). */
export function fechasFijo(o) {
  const antes = o.base?.excepciones || [], ahora = o.valores.excepciones || [];
  return { libera: ahora.filter((f) => !antes.includes(f)), repone: antes.filter((f) => !ahora.includes(f)) };
}

// Marcas de tiempo que cambian solas: no cuentan como diferencia.
const SIN_COMPARAR = new Set(["cobrado_en", "cancelada_en"]);
const BAJAS = ["cancelada", "expirada", "pago_sin_turno"];

/** Lo que se tocó y además cambió en la web mientras tanto (y no quedó igual a lo que se anotó). */
export const camposPisados = (o, actual) => Object.keys(o.valores).filter((k) => !SIN_COMPARAR.has(k) && !iguales(actual[k], o.base?.[k]) && !iguales(actual[k], o.valores[k]));

/**
 * Qué hacer con un "actualizar" al tener la fila como está ahora en la web.
 * @returns {{subir:object}|{listo:true}|{conflicto:string}}
 */
export function decidirActualizar(o, actual) {
  if (!actual) return o.valores.estado === "expirada" ? { listo: true } : { conflicto: "borrado" };
  if (o.tabla === "turnos_fijos" && o.valores.excepciones) {
    // Se suman las fechas liberadas acá (y se sacan las repuestas) a las que se hayan liberado desde otro lado.
    const { libera, repone } = fechasFijo(o);
    const todas = [...new Set([...(actual.excepciones || []), ...libera])].filter((f) => !repone.includes(f));
    return iguales(todas, actual.excepciones) ? { listo: true } : { subir: { excepciones: todas } };
  }
  // Una seña vencida que al final se pagó (o que ya se marcó) no se toca.
  if (o.valores.estado === "expirada") return actual.estado === "pendiente_pago" ? { subir: o.valores } : { listo: true };
  if (Object.keys(o.valores).every((k) => SIN_COMPARAR.has(k) || iguales(actual[k], o.valores[k]))) return { listo: true };
  if (o.forzar || !o.base) return { subir: o.valores };
  if (o.tabla === "reservas" && BAJAS.includes(actual.estado) && !BAJAS.includes(o.base?.estado)) return { conflicto: "cancelado" };
  return camposPisados(o, actual).length ? { conflicto: "cambiado" } : { subir: o.valores };
}

/** Un "borrar": si mientras tanto alguien lo cobró, se pregunta antes de perderlo. */
export function decidirBorrar(o, actual) {
  if (!actual) return { listo: true };
  if (!o.forzar && actual.cobrado && !o.base?.cobrado) return { conflicto: "cambiado" };
  return { subir: true };
}

/** ¿Falló la conexión (se reintenta solo) o el servidor rechazó el cambio (lo tiene que ver una persona)? */
export function esErrorDeRed(e) {
  if (!e) return false;
  if (e.sinRed) return true;
  if (typeof e.status === "number" && e.status > 0) return e.status >= 500 || e.status === 408 || e.status === 429;
  return e.name === "AbortError" || /failed to fetch|networkerror|network request failed|load failed|err_internet|abort|connection.*lost|timed? ?out/i.test(String(e.message || e));
}
export const esErrorDeSesion = (e) => e?.status === 401 || /jwt|refresh token/i.test(String(e?.message || ""));
