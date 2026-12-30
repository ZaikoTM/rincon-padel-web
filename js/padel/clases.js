/** Clases: horarios de cada día, tipo de clase y nombre guardado. Reglas puras, sin base ni pantalla. */
import { aISO, sumarDias, diaSemana, horaAMinutos, minutosDesde } from "./tiempo.js";
import { calcularHorarios, ocupadosDelDia, seSuperponen } from "./disponibilidad.js";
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
 * Los próximos días de un profe, con lo que se puede reservar y lo que ya tiene dado.
 * Sin horarios semanales cargados se ofrecen los huecos de la cancha, para pedirlos por mensaje (aPedido).
 * @returns {{aPedido:boolean, dias:{fecha, clases:{fecha,inicio,fin,libre,ocupa}[], agendadas:{inicio,fin}[], libres:number}[]}}
 */
export function proximosDias({ profeId, horarios, datos, desde, cantidad, reglas, ahora = new Date().toISOString() }) {
  const propios = horarios.filter((h) => h.profesor_id === profeId && h.activo !== false);
  const aPedido = !propios.length;
  const dias = Array.from({ length: cantidad }, (_, i) => {
    const fecha = sumarDias(desde, i);
    const ocupados = ocupadosDelDia(fecha, datos, ahora);
    const minimo = minutosDesde(fecha, ahora);
    const todos = aPedido
      ? huecosDeCancha(ocupados, reglas, minimo).map((h) => ({ ...h, libre: true }))
      : propios.filter((h) => Number(h.dia_semana) === diaSemana(fecha)).map((h) => {
        const inicio = horaAMinutos(h.hora.slice(0, 5)), fin = inicio + Number(h.duracion_min);
        return { inicio, fin, libre: !ocupados.some((o) => seSuperponen(inicio, fin, o.desde, o.hasta)) };
      });
    const clases = todos.filter((c) => aISO(fecha, c.inicio) > ahora).sort((a, b) => a.inicio - b.inicio).map((c) => ({ ...c, fecha, ocupa: c.fin - c.inicio }));
    const agendadas = ocupados
      .filter((o) => o.ref.tipo === "clase" && o.ref.profesor_id === profeId && o.desde >= 0 && o.desde < 1440 && o.hasta > minimo && !clases.some((c) => c.inicio === o.desde))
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

/** Qué hay que agregar y quitar para pasar de los horarios guardados a los elegidos en la planilla ("1-1080"). */
export function cambiosDeHorarios(guardados, elegidos) {
  const clave = (h) => `${h.dia_semana}-${horaAMinutos(h.hora.slice(0, 5))}`;
  const antes = new Set(guardados.map(clave));
  return { quitar: guardados.filter((h) => !elegidos.has(clave(h))), agregar: [...elegidos].filter((k) => !antes.has(k)).map((k) => { const [d, m] = k.split("-").map(Number); return { dia_semana: d, inicio: m }; }) };
}
