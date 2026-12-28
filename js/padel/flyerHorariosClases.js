/**
 * RINCÓN PÁDEL — padel/flyerHorariosClases.js
 * Qué dice el flyer de clases del día: las que ya están ocupadas y los horarios que quedan libres.
 * Funciones puras: el dibujo está en componentes/flyerHorariosClases.js. Nunca salen nombres de alumnos.
 */
import { minutosAHora, diaSemana, formatoPesos } from "./tiempo.js";
import { fechaLarga } from "./flyerTurnos.js";

const DIAS = ["DOMINGO", "LUNES", "MARTES", "MIÉRCOLES", "JUEVES", "VIERNES", "SÁBADO"];
/** Sin elegir nada se ofrecen clases que empiezan hasta las 21; las de más tarde se suman a mano. */
export const ULTIMA_SUGERIDA = 21 * 60;

/** Las clases del día, una por una (también las que ya se dieron), a partir de ocupadosDelDia(). */
export const clasesOcupadas = (ocupados) => (ocupados || [])
  .filter((o) => o.ref?.tipo === "clase" && o.hasta > 0)
  .map(({ desde, hasta }) => ({ desde, hasta }))
  .sort((a, b) => a.desde - b.desde);

/**
 * Horarios libres que se ofrecen de entrada.
 * @param {{inicio:number, fin:number, libre:boolean}[]} horarios  del día, calculados con la duración de una clase
 * @param {"hora"|"media"} cada  "hora" = una clase detrás de otra, sin pisarse; "media" = todos los inicios posibles
 * @returns {number[]} minutos de inicio
 */
export function iniciosSugeridos(horarios, cada = "hora") {
  const salida = [];
  let hasta = -Infinity;
  for (const h of horarios || []) {
    if (!h.libre || h.inicio > ULTIMA_SUGERIDA || (cada === "hora" && h.inicio < hasta)) continue;
    salida.push(h.inicio);
    hasta = h.fin;
  }
  return salida;
}

/** Los precios de un grupo: [{ nombre:"2 personas", valor:"$12.000 c/u" }] */
export const preciosDelGrupo = (precios, grupo) => (precios || [])
  .filter((p) => p.grupo === grupo)
  .map((p) => ({ nombre: p.nombre, valor: `${formatoPesos(p.precio)}${/^c\/u/i.test(p.unidad || "") ? " c/u" : ""}` }));

/**
 * @param {object} p
 * @param {string} p.fecha  "YYYY-MM-DD"
 * @param {string} p.hoy    para decir HOY o MAÑANA
 * @param {string} p.manana
 * @param {"ambas"|"ocupadas"|"libres"} [p.modo]
 * @param {{desde:number, hasta:number}[]} [p.ocupadas]  salida de clasesOcupadas()
 * @param {number[]} [p.libres]     inicios elegidos para ofrecer
 * @param {boolean} [p.quedan]      si ese día queda algún horario libre, aunque no se ofrezca
 * @returns {{titulo:string[], fecha:string, ocupadas:string[], libres:string[], vacio:string}}  vacio = por qué no hay nada para publicar
 */
export function textosClases({ fecha, hoy, manana, modo = "ambas", ocupadas = [], libres = [], quedan = libres.length > 0 }) {
  const dia = fecha === hoy ? "HOY" : fecha === manana ? "MAÑANA" : null;
  const de = dia ? `DE ${dia}` : `DEL ${DIAS[diaSemana(fecha)]}`;
  const para = dia ? `PARA ${dia}` : `PARA EL ${DIAS[diaSemana(fecha)]}`;
  const verOcupadas = modo === "libres" ? [] : ocupadas.map((r) => `${minutosAHora(r.desde)} a ${minutosAHora(r.hasta)}`);
  const verLibres = modo === "ocupadas" ? [] : [...libres].sort((a, b) => a - b).map(minutosAHora);
  const titulo = verOcupadas.length && verLibres.length ? ["CLASES", para]
    : verLibres.length ? ["CLASES", "DISPONIBLES", para]
    : modo === "ambas" && !quedan ? ["CLASES", "COMPLETAS", para]
    : ["CLASES", "OCUPADAS", de];
  const vacio = verOcupadas.length || verLibres.length ? ""
    : modo === "ocupadas" ? "Ese día no hay clases cargadas."
    : quedan ? "Elegí al menos un horario libre para ofrecer."
    : modo === "libres" ? "Ese día no quedan horarios libres para una clase."
    : "Ese día no hay clases cargadas ni horarios libres.";
  return { titulo, fecha: fechaLarga(fecha), ocupadas: verOcupadas, libres: verLibres, vacio };
}

/** Lo mismo que el flyer, escrito para WhatsApp. */
export function textoWhatsAppClases(textos, { precios = [], frase = "", link = "" } = {}) {
  const titulo = textos.titulo.join(" ").toLowerCase().replace(/^./, (l) => l.toUpperCase());
  const { ocupadas, libres } = textos;
  return [
    `🎾 *${titulo}*\n${textos.fecha}`,
    ocupadas.length ? `${libres.length ? "❌ *Ocupadas*\n" : ""}${ocupadas.join("\n")}` : "",
    libres.length ? `${ocupadas.length ? "✅ *Libres*\n" : ""}${libres.join(" · ")}` : "",
    precios.map((p) => `${p.nombre}: ${p.valor}`).join("\n"),
    frase.trim(),
    `Reservá tu clase acá: ${link}`,
  ].filter(Boolean).join("\n\n");
}
