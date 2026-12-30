/**
 * RINCÓN PÁDEL — padel/cobrosClases.js
 * Reglas puras del cobro de clases: qué precio de la lista corresponde y resúmenes por alumno.
 */
import { FORMAS_PAGO, SIN_DETALLAR, llevaDestino, repartirMonto, textoForma } from "./pagos.js";
import { INICIO_COBROS } from "./periodos.js";
import { formatoPesos } from "./tiempo.js";

const sinTildes = (t) => String(t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

export const esPack = (p) => /pack|mensual/.test(sinTildes(p?.nombre));

/** Para cuántas personas es un precio de adultos: "Individual" → 1, "2 personas" → 2. null si no lo dice. */
export function personasDe(p) {
  if (/individual/.test(sinTildes(p?.nombre))) return 1;
  const n = String(p?.nombre || "").match(/\d+/);
  return n ? Number(n[0]) : null;
}

/** Nombre del tipo de clase. El precio de grupo más grande vale también para más gente ("3 o más personas"). */
export function etiquetaTipo(p, precios = []) {
  if (p.grupo === "ninos") return /^clase$/i.test(p.nombre.trim()) ? "Niños" : `Niños · ${p.nombre}`;
  const n = personasDe(p);
  const mayor = Math.max(...precios.filter((x) => x.grupo !== "ninos").map((x) => personasDe(x) || 0));
  return n >= 3 && n === mayor && /^\d+ personas$/i.test(p.nombre.trim()) ? `${n} o más personas` : p.nombre;
}

/** Precio de la lista según si son niños y cuántos alumnos hay en la clase. */
export function precioPara(precios, { ninos = false, cantidad = 1 } = {}) {
  const lista = precios.filter((p) => !esPack(p) && (p.grupo === "ninos") === ninos);
  if (ninos) return lista[0] || null;
  const conN = lista.filter((p) => personasDe(p)).sort((a, b) => personasDe(a) - personasDe(b));
  return conN.filter((p) => personasDe(p) <= Math.max(1, cantidad)).at(-1) || conN[0] || lista[0] || null;
}

export const precioPack = (precios) => precios.find((p) => p.grupo === "ninos" && esPack(p)) || null;

/** ¿El grupo es de niños? Se reconoce por el nombre o la descripción ("Niños principiantes"). */
export const esGrupoNinos = (g) => /\bnin[oa]s?\b|\bnenes?\b|\bnenas?\b|infantil|escuelita|menores/.test(sinTildes(`${g?.nombre || ""} ${g?.descripcion || ""}`));

export const mesDe = (fecha) => fecha.slice(0, 7) + "-01";

/**
 * En cada clase se anota también quién faltó (no paga ni cuenta como clase) y quién vino invitado esa sola vez.
 * Va en el tipo del cobro: "Faltó" o "2 personas · Invitado".
 */
export const FALTO = "Faltó";
const INVITADO = " · Invitado";
export const falto = (c) => c.tipo === FALTO;
export const esInvitado = (c) => String(c.tipo || "").endsWith(INVITADO);
export const tipoSinMarca = (tipo) => (tipo === FALTO ? "" : String(tipo || "").replace(INVITADO, ""));
export const tipoConMarca = (tipo, { falto: f, invitado }) => (f ? FALTO : invitado ? tipo + INVITADO : tipo);

/** Quiénes siguen la semana que viene: el dueño de la clase y los de la última vez, sin los invitados. Los que faltaron vuelven. */
export function siguenEnLaClase(ultima, dueno = null) {
  const siguen = ultima.filter((c) => !esInvitado(c)).map((c) => ({ alumno_id: c.alumno_id || null, nombre: c.nombre }));
  return !dueno || siguen.some((c) => c.alumno_id === dueno.alumno_id) ? siguen : [dueno, ...siguen];
}

/** Totales de una lista de cobros. Lo pendiente de fechas futuras todavía no es deuda. */
export function totales(cobros, hoy = "9999-12-31") {
  let cobrado = 0, pendiente = 0;
  for (const c of cobros) {
    if (c.cobrado) cobrado += Number(c.monto);
    else if (c.fecha <= hoy) pendiente += Number(c.monto);
  }
  return { cobrado, pendiente };
}

/**
 * Cómo está el cobro de una clase, en dos palabras.
 * Las de antes de empezar a llevar los cobros no se marcan como deuda si nadie las anotó.
 * @returns {{id:"cobrada"|"falta"|"sin"|"vieja", texto:string}}
 */
export function estadoCobro(cobros, fecha) {
  if (!cobros.length) return fecha < INICIO_COBROS ? { id: "vieja", texto: "Sin anotar" } : { id: "sin", texto: "Sin cobrar" };
  const vinieron = cobros.filter((c) => !falto(c));
  if (!vinieron.length) return { id: "vieja", texto: cobros.length > 1 ? "Faltaron" : FALTO };
  const { cobrado, pendiente } = totales(vinieron);
  if (!pendiente) return { id: "cobrada", texto: vinieron.every((c) => c.con_pack) ? "Con pack" : "Cobrada" };
  return cobrado ? { id: "falta", texto: `Falta ${formatoPesos(pendiente)}` } : { id: "sin", texto: "Sin cobrar" };
}

/** Clave de la clase a la que pertenece un cobro (null si es un pack). */
export const claveClase = (c) => (c.concepto === "pack" ? null : c.reserva_id ? "r:" + c.reserva_id : c.fijo_id ? `f:${c.fijo_id}:${c.fecha}` : "c:" + c.id);

/** Agrupa por alumno: primero los que más deben, después por apellido. */
export function porAlumno(cobros, hoy, nombreActual = () => null) {
  const mapa = new Map();
  for (const c of cobros) {
    const k = c.alumno_id ? "a:" + c.alumno_id : "n:" + sinTildes(c.nombre).trim();
    if (!mapa.has(k)) mapa.set(k, { clave: k, alumno_id: c.alumno_id || null, nombre: (c.alumno_id && nombreActual(c.alumno_id)) || c.nombre || "Sin nombre", cobros: [] });
    mapa.get(k).cobros.push(c);
  }
  return [...mapa.values()]
    .map((a) => ({ ...a, ...totales(a.cobros, hoy), clases: a.cobros.filter((c) => c.concepto !== "pack" && !falto(c)).length, cobros: a.cobros.sort((x, y) => y.fecha.localeCompare(x.fecha)) }))
    .sort((a, b) => b.pendiente - a.pendiente || a.nombre.localeCompare(b.nombre, "es"));
}

/** Lo cobrado de una clase o un pack por forma de pago: { forma: monto }. */
export function repartoCobro(c) {
  const monto = Number(c.monto) || 0;
  if (!c.cobrado || c.con_pack || monto <= 0) return {};
  const reparto = repartirMonto(monto, c.pagos);
  return Object.keys(reparto).length ? reparto : { [SIN_DETALLAR]: monto };
}

/** "Efectivo", "Efectivo + Transferencia a Augusto" o "" si no se anotó. */
export function textoPago(c) {
  const formas = Object.keys(repartoCobro(c)).filter((id) => id !== SIN_DETALLAR);
  return formas.map(textoForma).join(" + ") + (formas.length && c.destino ? ` a ${c.destino}` : "");
}

/** Total cobrado por forma de pago: [{ id, texto, monto }], solo las que tienen algo. */
export function formasDeCobros(cobros) {
  const total = {};
  for (const c of cobros) for (const [id, monto] of Object.entries(repartoCobro(c))) total[id] = (total[id] || 0) + monto;
  return [...FORMAS_PAGO.map((f) => f.id), SIN_DETALLAR].filter((id) => total[id]).map((id) => ({ id, texto: textoForma(id), monto: total[id] }));
}

/** Lo que fue a la cuenta de alguien: [{ destino, monto }]. En un combinado cuenta solo la parte transferida. */
export const transferidoEnClases = (cobros) => cobros.filter((c) => c.destino)
  .map((c) => ({ destino: c.destino, monto: Object.entries(repartoCobro(c)).reduce((s, [f, m]) => s + (llevaDestino(f) ? m : 0), 0) }))
  .filter((x) => x.monto > 0);
