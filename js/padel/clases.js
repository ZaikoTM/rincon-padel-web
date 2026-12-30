/** Clases: horarios de cada día, tipo de clase y nombre guardado. Reglas puras, sin base ni pantalla. */
import { sumarDias, diaSemana, horaAMinutos, minutosDesde } from "./tiempo.js";
import { calcularHorarios, ocupadosDelDia, ocurrenciaFijo, seSuperponen } from "./disponibilidad.js";
import { iniciosSugeridos } from "./flyerHorariosClases.js";
import { esPack, etiquetaTipo } from "./cobrosClases.js";

/** Tipos de clase que se pueden pedir, con su precio de la lista (sin el pack mensual). */
export const tiposDeClase = (precios) => precios.filter((p) => !esPack(p)).map((p) => ({ nombre: etiquetaTipo(p, precios).replace(" · ", " "), precio: p.precio, cadaUno: /c\/u/i.test(p.unidad || "") }));

const ES_TIPO = /^(individual|\d+( o más)? personas|niños.*)$/i;
/** La clase se guarda como "Clase Profe Augusto · Pérez Juan · 2 personas". */
export const nombreConTipo = (nombre, tipo) => (tipo ? `${nombre} · ${tipo}` : nombre);
export function partesClase(guardado) {
  const [profe, ...resto] = String(guardado || "").split(" · ").map((x) => x.trim());
  if (!/^clase\b/i.test(profe)) return { profe: "", alumno: String(guardado || "").trim(), tipo: "" };
  const tipo = resto.length > 1 && ES_TIPO.test(resto.at(-1)) ? resto.pop() : "";
  return { profe: profe.replace(/^clase\s*/i, ""), alumno: resto.join(" · "), tipo };
}
export const precioDelTipo = (precios, tipo) => tiposDeClase(precios).find((t) => t.nombre.toLowerCase() === String(tipo).toLowerCase()) || null;

/**
 * Disponibilidad del profe: en la base son inicios posibles cada media hora; en pantalla, tramos "de 7 a 18".
 * tramosDe([{hora:"07:00", duracion_min:60}, …]) → [{ desde: 420, hasta: 1080 }]
 */
export function tramosDe(horarios) {
  const tramos = [];
  for (const [desde, hasta] of horarios.map((h) => { const d = horaAMinutos(h.hora.slice(0, 5)); return [d, d + Number(h.duracion_min)]; }).sort((a, b) => a[0] - b[0])) {
    const ultimo = tramos.at(-1);
    if (ultimo && desde <= ultimo.hasta) ultimo.hasta = Math.max(ultimo.hasta, hasta);
    else tramos.push({ desde, hasta });
  }
  return tramos;
}
/** Los inicios de clase de 1 h que entran en un tramo. */
export const iniciosDe = ({ desde, hasta }) => { const r = []; for (let m = desde; m + 60 <= hasta; m += 30) r.push(m); return r; };

/** Las clases que se ofrecen (una detrás de otra, sin pisarse) y los ratos ocupados dentro de los tramos del profe. */
function clasesDelDia(horarios, ocupados, minimo) {
  const libres = [];
  let hasta = -Infinity;
  for (const h of horarios.map((x) => { const inicio = horaAMinutos(x.hora.slice(0, 5)); return { inicio, fin: inicio + Number(x.duracion_min) }; }).sort((a, b) => a.inicio - b.inicio)) {
    if (h.inicio <= minimo || h.inicio < hasta || ocupados.some((o) => seSuperponen(h.inicio, h.fin, o.desde, o.hasta))) continue;
    libres.push({ ...h, libre: true });
    hasta = h.fin;
  }
  const tomados = [];
  for (const t of tramosDe(horarios)) for (const o of ocupados) {
    const inicio = Math.max(t.desde, o.desde), fin = Math.min(t.hasta, o.hasta), ultimo = tomados.at(-1);
    if (inicio >= fin || fin <= minimo) continue;
    if (ultimo && inicio <= ultimo.fin && inicio >= ultimo.inicio) ultimo.fin = Math.max(ultimo.fin, fin);
    else tomados.push({ inicio, fin, libre: false });
  }
  return [...libres, ...tomados];
}

/**
 * Los próximos días de un profe, con lo que se puede reservar y lo que ya tiene dado.
 * Sin horarios cargados se ofrecen los huecos de la cancha, para pedirlos por mensaje (aPedido).
 * @returns {{aPedido:boolean, dias:{fecha, clases:{fecha,inicio,fin,libre,ocupa}[], agendadas:{inicio,fin}[], libres:number}[]}}
 */
export function proximosDias({ profeId, horarios, datos, desde, cantidad, reglas, ahora = new Date().toISOString() }) {
  const propios = horarios.filter((h) => h.profesor_id === profeId && h.activo !== false);
  const aPedido = !propios.length;
  const dias = Array.from({ length: cantidad }, (_, i) => {
    const fecha = sumarDias(desde, i);
    const ocupados = ocupadosDelDia(fecha, datos, ahora);
    const minimo = minutosDesde(fecha, ahora);
    const clases = (aPedido ? huecosDeCancha(ocupados, reglas, minimo).map((h) => ({ ...h, libre: true })) : clasesDelDia(propios.filter((h) => Number(h.dia_semana) === diaSemana(fecha)), ocupados, minimo))
      .sort((a, b) => a.inicio - b.inicio).map((c) => ({ ...c, fecha, ocupa: c.fin - c.inicio }));
    const agendadas = ocupados
      .filter((o) => o.ref.tipo === "clase" && o.ref.profesor_id === profeId && o.desde >= 0 && o.desde < 1440 && o.hasta > minimo && !clases.some((c) => !c.libre && seSuperponen(c.inicio, c.fin, o.desde, o.hasta)))
      .map((o) => ({ inicio: o.desde, fin: o.hasta }));
    return { fecha, clases, agendadas, libres: clases.filter((c) => c.libre).length };
  });
  return { aPedido, dias };
}

/** Horas libres de la cancha para una clase de 1 h, una detrás de otra. */
export function huecosDeCancha(ocupados, reglas, minimo = null) {
  const horarios = calcularHorarios({ duracion: 60, ocupados, reglas, minimoInicio: minimo === null ? null : minimo + 1 });
  return iniciosSugeridos(horarios).map((inicio) => ({ inicio, fin: inicio + 60 }));
}

/** Qué hay que agregar y quitar para pasar de los horarios guardados a los elegidos ("1-1080"). */
export function cambiosDeHorarios(guardados, elegidos) {
  const clave = (h) => `${h.dia_semana}-${horaAMinutos(h.hora.slice(0, 5))}`;
  const antes = new Set(guardados.map(clave));
  return { quitar: guardados.filter((h) => !elegidos.has(clave(h))), agregar: [...elegidos].filter((k) => !antes.has(k)).map((k) => { const [d, m] = k.split("-").map(Number); return { dia_semana: d, inicio: m }; }) };
}

/* ---------- Clases fijas: un turno fijo de tipo "clase", ocupa la cancha todas las semanas ---------- */
/** Las fechas entre dos días en que cae una clase fija. Las que se cancelaron van con `cancelada`. */
export function fechasDeFija(fija, desde, hasta) {
  const fechas = [];
  for (let f = desde; f <= hasta; f = sumarDias(f, 1)) {
    const o = ocurrenciaFijo({ ...fija, excepciones: [] }, f);
    if (o) fechas.push({ fecha: f, ...o, cancelada: (fija.excepciones || []).includes(f) });
  }
  return fechas;
}
/** Último día que cuenta si se termina ahora: hoy, si la clase de hoy ya empezó; si no, ayer. */
export function ultimoDiaDeFija(fija, hoy, minutoActual) {
  const o = ocurrenciaFijo(fija, hoy);
  return o && o.desde <= minutoActual ? hoy : sumarDias(hoy, -1);
}
