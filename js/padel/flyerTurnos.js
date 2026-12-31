/**
 * RINCÓN PÁDEL — padel/flyerTurnos.js
 * Qué dice el flyer de turnos libres. Funciones puras: el dibujo está en componentes/flyerReservas.js.
 * Los horarios son { inicio, fin, libre } en minutos del día (ver disponibilidad.js).
 */
import { minutosAHora, diaSemana, formatoPesos } from "./tiempo.js";

const DIAS = ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"];
const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];

/** "2026-12-26" → "Sábado 26 de diciembre" */
export function fechaLarga(fecha) {
  const [, m, d] = fecha.split("-").map(Number);
  return `${DIAS[diaSemana(fecha)]} ${d} de ${MESES[m - 1]}`;
}

/** Los precios vigentes: ["1:30 hs $20.000", "2 hs $25.000"] */
export function textosPrecios(duraciones) {
  return (duraciones || []).map(({ minutos, precio }) => {
    const m = minutos % 60;
    return `${Math.floor(minutos / 60)}${m ? `:${String(m).padStart(2, "0")}` : ""} hs ${formatoPesos(precio)}`;
  });
}

const POCOS = 3; // con esta cantidad de turnos o menos, el flyer dice "Quedan pocos"

/** 840 → "14 hs" ; 870 → "14:30 hs" ; 1440 → "00 hs" */
export function horaCorta(min) {
  const [h, m] = minutosAHora(min).split(":");
  return `${m === "00" ? (h === "00" ? h : Number(h)) : `${Number(h) || h}:${m}`} hs`;
}

/** { desde: 1260, hasta: 1350 } → "21 a 22:30 hs" */
export const rangoCorto = ({ desde, hasta }) => `${horaCorta(desde).replace(" hs", "")} a ${horaCorta(hasta)}`;

/**
 * Hasta qué hora puede llegar un turno que empieza en "desde" sin pisar nada: de media en media hora, desde 1:30.
 * @param {{desde:number, hasta:number}[]} ocupados
 */
export function finalesLibres(desde, ocupados, { minimo = 90, cierre = 1590 } = {}) {
  const tope = Math.min(cierre, ...(ocupados || []).filter((o) => o.hasta > desde).map((o) => o.desde));
  const salida = [];
  for (let fin = desde + minimo; fin <= tope; fin += 30) salida.push(fin);
  return salida;
}

/** Precios que corresponden a un turno de esos minutos: el exacto o, si no hay, los que entran. */
export function tarifasPara(duraciones, minutos) {
  const exacta = (duraciones || []).filter((d) => d.minutos === minutos);
  return exacta.length ? exacta : (duraciones || []).filter((d) => d.minutos <= minutos);
}

/** Cuántos turnos entran de verdad sin pisarse (14:00, 14:30 y 15:00 libres pueden ser un solo turno). */
export function turnosQueEntran(libres) {
  let n = 0, hasta = -Infinity;
  for (const h of libres) if (h.inicio >= hasta) { n++; hasta = h.fin; }
  return n;
}

/** Si un horario empieza dentro de lo que se publica. "hasta" es el último inicio que sale, incluido. */
const enFranja = (inicio, desde, hasta) => (desde === null || inicio >= desde) && (hasta === null || inicio <= hasta);

/** Los libres que empiezan entre esas horas, las dos incluidas (null = sin límite). */
export function libresDesde(horarios, desde = null, hasta = null) {
  return (horarios || []).filter((h) => h.libre && enFranja(h.inicio, desde, hasta));
}

/** " de 14 a 20 hs", " desde las 14 hs", " hasta las 20 hs" o "" */
function textoFranja(desde, hasta) {
  if (desde !== null && hasta !== null) return desde === hasta ? ` a las ${horaCorta(desde)}` : ` de ${rangoCorto({ desde, hasta })}`;
  return desde !== null ? ` desde las ${horaCorta(desde)}` : hasta !== null ? ` hasta las ${horaCorta(hasta)}` : "";
}

/**
 * Ratos ocupados del día, de corrido y sin nombres. Une los que se pisan; los pegados quedan como dos turnos.
 * @param {{desde:number, hasta:number}[]} ocupados
 * @param {{apertura?:number, cierre?:number, desde?:number|null, hasta?:number|null}} [limites]
 *   desde = no mostrar lo que ya terminó a esa hora; hasta = no mostrar lo que empieza después
 */
export function ratosOcupados(ocupados, { apertura = 480, cierre = 1590, desde = null, hasta = null } = {}) {
  const salida = [];
  for (const o of [...(ocupados || [])].sort((a, b) => a.desde - b.desde)) {
    const r = { desde: Math.max(o.desde, apertura), hasta: Math.min(o.hasta, cierre) };
    if (r.hasta <= r.desde || (desde !== null && r.hasta <= desde)) continue;
    const previo = salida.at(-1);
    if (previo && r.desde < previo.hasta) previo.hasta = Math.max(previo.hasta, r.hasta);
    else salida.push(r);
  }
  return hasta === null ? salida : salida.filter((r) => r.desde <= hasta);
}

/**
 * Textos del flyer. Siempre van todos los horarios: el dibujo achica la grilla para que entren.
 * @param {object} p
 * @param {"hoy"|"manana"|"no"} p.dia   "no" = invitación general, sin horarios
 * @param {"libres"|"ocupados"|"completo"|"hora"|"liberado"} [p.modo]  "hora" = solo "a partir de las 14 hs"; "liberado" = un único horario
 * @param {{desde:number, hasta:number}|null} [p.liberado]  el turno que se liberó, elegido entre los libres (modo "liberado")
 * @param {string} [p.fecha]            "YYYY-MM-DD", para escribir el día
 * @param {object[]} [p.horarios]       horarios del día
 * @param {object[]} [p.ratos]          salida de ratosOcupados()
 * @param {number|null} [p.desde]       publicar solo desde este minuto
 * @param {number|null} [p.hasta]       último inicio que se publica, incluido
 * @param {string} [p.jornada]          "8 a 2:30 hs", para la invitación general
 * @returns {{titulo:string[], fecha:string, bajada:string, grande:string, lista:{texto:string, libre:boolean}[], cierre:string}}
 */
export function textosFlyer({ dia, modo = "libres", horarios = [], ratos = [], desde = null, hasta = null, liberado = null, fecha = "", jornada = "" }) {
  const base = { fecha: fecha && dia !== "no" ? fechaLarga(fecha) : "", grande: "", lista: [], cierre: "¡Entrá y elegí tu horario!" };
  if (dia === "no") return { ...base, titulo: ["RESERVÁ", "TU CANCHA", "ONLINE"], bajada: "Todos los días de", grande: jornada };
  const cuando = dia === "manana" ? "MAÑANA" : "HOY";
  const franja = textoFranja(desde, hasta);

  if (modo === "ocupados") {
    if (!ratos.length) return { ...base, titulo: hasta === null ? [cuando, "ESTÁ TODO", "LIBRE"] : [cuando, "TENEMOS", "LUGAR"], bajada: `Sin horarios ocupados${franja}` };
    return { ...base, titulo: ["HORARIOS", "OCUPADOS", `DE ${cuando}`], bajada: franja.trim().replace(/^./, (l) => l.toUpperCase()),
      lista: ratos.map((r) => ({ texto: `${minutosAHora(r.desde)} a ${minutosAHora(r.hasta)}`, libre: true })) };
  }

  if (modo === "liberado" && liberado) {
    return { ...base, titulo: ["SE LIBERÓ", "UN TURNO", `PARA ${cuando}`], bajada: "Disponible de", grande: rangoCorto(liberado), cierre: "¡El primero que reserva se lo queda!" };
  }

  const libres = libresDesde(horarios, desde, hasta);
  if (modo === "completo" && horarios.length) {
    return { ...base, titulo: ["ASÍ ESTÁ", "LA CANCHA", cuando], bajada: libres.length ? "En verde, los horarios libres" : libresDesde(horarios).length ? "Sin lugar en estos horarios" : "Todo ocupado",
      lista: horarios.filter((h) => enFranja(h.inicio, desde, hasta)).map((h) => ({ texto: minutosAHora(h.inicio), libre: h.libre })) };
  }

  if (!libres.length) return { ...base, titulo: [cuando, "ESTAMOS", "COMPLETOS"], bajada: "Todavía podés reservar", grande: "otro día" };
  const entran = turnosQueEntran(libresDesde(horarios));
  const titulo = entran === 1 ? ["QUEDA", "UN TURNO"] : entran <= POCOS ? ["QUEDAN", "POCOS TURNOS"] : ["HAY", "TURNOS LIBRES"];
  return {
    ...base,
    titulo: [...titulo, `PARA ${cuando}`],
    // La hora en grande o los cuadritos, nunca las dos: sería decir lo mismo dos veces.
    ...(modo === "hora" && hasta !== null && libres.length > 1
      ? { bajada: "Disponibles de", grande: rangoCorto({ desde: libres[0].inicio, hasta: libres.at(-1).inicio }) }
      : modo === "hora" || libres.length === 1
      ? { bajada: libres.length === 1 ? "Disponible a las" : "Disponibles a partir de las", grande: horaCorta(libres[0].inicio) }
      : { bajada: "", lista: libres.map((h) => ({ texto: minutosAHora(h.inicio), libre: true })) }),
    cierre: "¡Apurate y reservá el tuyo!",
  };
}

/**
 * Aplica lo que escribió la persona. Vacío = queda el texto automático.
 * @param {{titulo?:string, frase?:string}} propios  título: un renglón por línea, hasta 3
 */
export function conTextosPropios(textos, { titulo = "", frase = "" } = {}) {
  const renglones = titulo.split("\n").map((r) => r.trim().toUpperCase()).filter(Boolean).slice(0, 3);
  return { ...textos, titulo: renglones.length ? renglones : textos.titulo, frase: frase.trim() };
}

/**
 * Columnas para que n horarios formen un rectángulo: las que dejan menos lugares vacíos, con 8 filas como máximo.
 * A igual sobrante, entre 4 y 5 columnas (más filas que eso achican los números).
 */
export function columnasParejas(n, rangos = false) {
  if (rangos) return n <= 5 ? 1 : 2;
  if (n <= 4) return Math.max(1, n);
  const ideal = n > 24 ? 5 : 4.6;
  const costo = (c) => (c - (n % c || c)) * 10 + Math.abs(c - ideal);
  return [3, 4, 5, 6].filter((c) => Math.ceil(n / c) <= 8).sort((a, b) => costo(a) - costo(b))[0];
}

/**
 * Lo mismo que el flyer pero escrito, para pegar en WhatsApp (los asteriscos son la negrita de WhatsApp).
 * @param {object} p  lo de textosFlyer(), más { precios: string[], link: string, frase?: string }
 */
export function textoWhatsApp(p) {
  const { dia, modo = "libres", horarios = [], ratos = [], desde = null, hasta = null, precios = [], link = "", frase = "" } = p;
  const t = textosFlyer({ ...p, modo: modo === "hora" ? "libres" : modo });
  const titulo = t.titulo.join(" ").toLowerCase().replace(/^./, (l) => l.toUpperCase()).replace("rincón", "Rincón");
  const horas = libresDesde(horarios, desde, hasta).map((h) => minutosAHora(h.inicio)).join(" · ");
  const ocupado = ratos.map((x) => `${minutosAHora(x.desde)} a ${minutosAHora(x.hasta)}`).join("\n");
  const cuerpo = dia === "no" ? `${t.bajada} ${t.grande}`
    : modo === "ocupados" ? ocupado || t.bajada
    : modo === "completo" ? [horas && `✅ *Libres*\n${horas}`, ocupado && `❌ *Ocupados*\n${ocupado}`].filter(Boolean).join("\n\n")
    : modo === "liberado" ? `${t.bajada} *${t.grande}*`
    : horas || `${t.bajada} ${t.grande}.`;
  return [`🎾 *${titulo}*${t.fecha ? `\n${t.fecha}` : ""}`, cuerpo, precios.join("\n"), frase.trim(), `Reservá acá: ${link}`].filter(Boolean).join("\n\n");
}
