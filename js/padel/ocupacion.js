/**
 * RINCÓN PÁDEL — padel/ocupacion.js
 * Cuentas de Panel → Ocupación: qué horas se usan, cuáles quedan muertas, qué se perdió y cuánto rinde cada hora.
 * Reglas puras, sin pantalla ni base de datos.
 *
 * Una hora puede estar ocupada, libre o cerrada. Lo cerrado (horario bloqueado sin evento, lluvia, feriado) no cuenta
 * como libre: nadie podía jugar. Si se mira sin clases, las horas de clase tampoco cuentan, porque no estaban para alquilar.
 */
import { ocurrenciaFijo } from "./disponibilidad.js";
import { resumirCancelaciones } from "./cancelaciones.js";
import { claveClase, esPack } from "./cobrosClases.js";
import { diaSemana, minutosDesde, sumarDias } from "./tiempo.js";

export const APERTURA = 8 * 60, CIERRE = 26 * 60; // 08:00 a 02:00, igual que en Estadísticas
const PASO = 10, CELDAS = (CIERRE - APERTURA) / PASO;
const MAX_DIAS = 366 * 5;

export const FRANJAS = [
  { id: "manana", texto: "Mañana", desde: 8 * 60, hasta: 13 * 60 },
  { id: "siesta", texto: "Siesta", desde: 13 * 60, hasta: 17 * 60 },
  { id: "tarde", texto: "Tarde", desde: 17 * 60, hasta: 20 * 60 },
  { id: "noche", texto: "Noche", desde: 20 * 60, hasta: CIERRE },
];
export const TIPOS = [["turnos", "Turnos sueltos"], ["fijos", "Turnos fijos"], ["clases", "Clases"], ["eventos", "Eventos"], ["torneos", "Torneos"]];
const LIBRE = 0, CERRADO = TIPOS.length + 1;
const codigo = Object.fromEntries(TIPOS.map(([id], i) => [id, i + 1]));
const BLOQUE = 120; // las franjas muertas se miran de a 2 horas

const cuenta = () => ({ ocupado: 0, disponible: 0 });
const parte = (c) => (c.disponible ? c.ocupado / c.disponible : null);
/** Día del club: lo que empieza antes de las 03:00 es del día anterior. */
export const diaDelClub = (iso) => new Date(new Date(iso).getTime() - 6 * 3600e3).toISOString().slice(0, 10);

/** Precio de lista. Si esa duración no está en la lista (turno de 1 h), se saca en proporción. */
function precioLista(duraciones, min) {
  const exacto = duraciones.find((d) => d.minutos === min);
  const base = exacto || duraciones[0];
  return base ? (Number(base.precio) * min) / base.minutos : 0;
}

/**
 * @param datos { reservas (de todos los estados), fijos, bloqueos, cancelaciones, cobros, preciosClases, duraciones, esTorneo }
 * @param rango { desde, hasta }
 * @param op { clases: contar las clases, ahora: ISO }
 * Si el período ya empezó, se cuenta hasta este momento. Si es todo futuro, se cuenta lo que ya está reservado.
 */
export function resumirOcupacion(datos, { desde, hasta }, { clases = true, ahora = new Date().toISOString() } = {}) {
  const { reservas = [], fijos = [], bloqueos = [], cancelaciones = [], cobros = [], preciosClases = [], duraciones = [], esTorneo = (b) => !!b.torneo_id } = datos;
  const hoy = diaDelClub(ahora), futuro = desde > hoy;
  const tope = [hasta, futuro ? sumarDias(desde, MAX_DIAS) : hoy].sort()[0];
  const empezo = (fecha, min) => futuro || fecha < hoy || min < minutosDesde(hoy, ahora);

  const suspendidos = new Set(cancelaciones.map((c) => c.id));
  const porDia = new Map();
  const jugadas = reservas.filter((r) => ["confirmada", "jugada"].includes(r.estado));
  for (const r of jugadas) { const d = diaDelClub(r.inicio); porDia.set(d, [...(porDia.get(d) || []), r]); }

  const mapa = Array.from({ length: 7 }, () => Array.from({ length: CELDAS }, () => ({ ...cuenta(), tipos: new Array(CERRADO).fill(0) })));
  const minutos = new Array(CERRADO + 1).fill(0);
  const rinde = { turnos: { cantidad: 0, minutos: 0, monto: 0 }, fijos: { cantidad: 0, minutos: 0, monto: 0 } };
  const dadas = new Map(); // clase → minutos
  let dias = 0;

  for (let f = desde; f <= tope; f = sumarDias(f, 1)) {
    dias++;
    const celdas = new Uint8Array(CELDAS);
    // Si algo se superpone, manda lo primero que se anota: así una hora nunca cuenta dos veces.
    const marcar = (a, b, tipo) => {
      for (let i = Math.max(0, Math.round((a - APERTURA) / PASO)); i < Math.min(CELDAS, Math.round((b - APERTURA) / PASO)); i++) if (celdas[i] === LIBRE) celdas[i] = tipo;
    };
    for (const r of porDia.get(f) || []) {
      const a = minutosDesde(f, r.inicio), b = minutosDesde(f, r.fin), clase = r.tipo === "clase";
      marcar(a, b, clase ? codigo.clases : codigo.turnos);
      if (!empezo(f, a)) continue;
      if (clase) dadas.set("r:" + r.id, b - a);
      else { rinde.turnos.cantidad++; rinde.turnos.minutos += b - a; rinde.turnos.monto += Number(r.precio_total) || 0; }
    }
    for (const x of fijos) {
      const o = ocurrenciaFijo(x, f);
      if (!o) continue;
      const clase = x.tipo === "clase", dura = o.hasta - o.desde;
      marcar(o.desde, o.hasta, clase ? codigo.clases : codigo.fijos);
      if (!empezo(f, o.desde)) continue;
      if (clase) dadas.set(`f:${x.id}:${f}`, dura);
      else { rinde.fijos.cantidad++; rinde.fijos.minutos += dura; rinde.fijos.monto += Number(x.precio) || precioLista(duraciones, dura); }
    }
    for (const b of bloqueos) {
      const abierto = !suspendidos.has(b.id) && (b.etiqueta || b.torneo_id);
      marcar(minutosDesde(f, b.inicio), minutosDesde(f, b.fin), !abierto ? CERRADO : esTorneo(b) ? codigo.torneos : codigo.eventos);
    }
    for (const c of cancelaciones) {
      if (c.fecha === f && c.hora != null && ["lluvia", "club"].includes(c.motivo)) marcar(c.hora, c.hora + Number(c.duracion_min), CERRADO);
    }
    const fila = mapa[diaSemana(f)];
    celdas.forEach((t, i) => {
      if (!empezo(f, APERTURA + i * PASO)) return;
      minutos[t] += PASO;
      if (t === CERRADO || (t === codigo.clases && !clases)) return;
      fila[i].disponible += PASO;
      if (t !== LIBRE) { fila[i].ocupado += PASO; fila[i].tipos[t] += PASO; }
    });
  }

  /** Suma un pedazo del mapa: día de la semana (null = todos) y horario. */
  const sumar = (dia, a, b) => {
    const s = { ...cuenta(), tipos: new Array(CERRADO).fill(0) };
    for (const d of dia === null ? [0, 1, 2, 3, 4, 5, 6] : [dia]) for (let i = (a - APERTURA) / PASO; i < (b - APERTURA) / PASO; i++) {
      const c = mapa[d][i];
      s.ocupado += c.ocupado; s.disponible += c.disponible;
      c.tipos.forEach((m, t) => { s.tipos[t] += m; });
    }
    return { ocupacion: parte(s), horas: s.ocupado / 60, disponibles: s.disponible / 60, libres: (s.disponible - s.ocupado) / 60, tipos: TIPOS.map(([id, texto], i) => ({ id, texto, horas: s.tipos[i + 1] / 60 })).filter((t) => t.horas) };
  };

  // Franjas muertas: de menor a mayor ocupación. Si empatan, primero la que está al lado de horarios con movimiento,
  // que es la más fácil de llenar.
  const bloques = [];
  for (let d = 0; d < 7; d++) for (let a = APERTURA; a < CIERRE; a += BLOQUE) bloques.push({ dia: d, desde: a, hasta: a + BLOQUE, ...sumar(d, a, a + BLOQUE) });
  const cerca = (b) => bloques.filter((x) => x !== b && x.ocupacion !== null && ((x.dia === b.dia && Math.abs(x.desde - b.desde) === BLOQUE) || x.desde === b.desde))
    .reduce((s, x) => s + x.ocupacion, 0);
  const conDatos = bloques.filter((b) => b.disponibles >= 1).map((b) => ({ ...b, cerca: cerca(b) }));
  const muertas = conDatos.filter((b) => b.ocupacion < 1).sort((x, y) => x.ocupacion - y.ocupacion || y.cerca - x.cerca || (x.dia + 6) % 7 - (y.dia + 6) % 7 || x.desde - y.desde).slice(0, 5);

  // Lo que pagan los alumnos. Una clase con pack vale su parte del pack.
  const pack = preciosClases.find((p) => p.grupo === "ninos" && esPack(p));
  const porPack = pack ? Number(pack.precio) / (Number(String(pack.detalle || "").match(/\d+/)?.[0]) || 8) : 0;
  const pagado = new Map();
  for (const c of cobros) {
    const k = claveClase(c);
    if (k && dadas.has(k)) pagado.set(k, (pagado.get(k) || 0) + (c.con_pack ? porPack : Number(c.monto) || 0));
  }
  const suma = (l) => l.reduce((s, x) => s + x, 0);
  rinde.clases = { cantidad: dadas.size, minutos: suma([...dadas.values()]), monto: suma([...pagado.values()]), conMonto: suma([...pagado.keys()].map((k) => dadas.get(k))), sinCobro: dadas.size - pagado.size };
  const rendimiento = Object.fromEntries(Object.entries(rinde).map(([k, r]) => {
    const conMonto = r.conMonto ?? r.minutos;
    return [k, { cantidad: r.cantidad, horas: r.minutos / 60, monto: r.monto, porHora: conMonto ? (r.monto * 60) / conMonto : null, sinCobro: r.sinCobro || 0, conMonto }];
  }));
  const juntar = (ids) => {
    const m = suma(ids.map((k) => rendimiento[k].conMonto));
    return { horas: suma(ids.map((k) => rendimiento[k].horas)), monto: suma(ids.map((k) => rendimiento[k].monto)), porHora: m ? (suma(ids.map((k) => rendimiento[k].monto)) * 60) / m : null };
  };

  // Lo que no se jugó.
  const hastaHoy = { desde, hasta: tope };
  const cuentaClase = (esClase) => clases || !esClase;
  const c = resumirCancelaciones(cancelaciones.filter((x) => cuentaClase(x.clase)), fijos.filter((x) => cuentaClase(x.tipo === "clase")), hastaHoy);
  const enRango = reservas.filter((r) => { const d = diaDelClub(r.inicio); return d >= desde && d <= tope && cuentaClase(r.tipo === "clase"); });
  const faltazos = enRango.filter((r) => r.estado === "ausente").length;
  const porId = new Map(reservas.map((r) => [r.id, r]));
  const valor = (x) => (x.clase || !["fijo", "reserva"].includes(x.tipo) ? 0 : Number(porId.get(x.reserva_id || x.id)?.precio_total) || precioLista(duraciones, Number(x.duracion_min)));
  const lluvia = c.diasLluvia.map((d) => ({ fecha: d.fecha, clases: d.turnos.filter((x) => x.clase).length, turnos: d.turnos.filter((x) => !x.clase).length, monto: suma(d.turnos.map(valor)) }));

  return {
    dias, futuro, hasta: tope,
    total: sumar(null, APERTURA, CIERRE),
    cerradas: minutos[CERRADO] / 60,
    porTipo: TIPOS.map(([id, texto], i) => ({ id, texto, horas: minutos[i + 1] / 60 })).filter((t) => clases || t.id !== "clases"),
    porHora: Array.from({ length: 7 }, (_, d) => Array.from({ length: (CIERRE - APERTURA) / 60 }, (_, h) => sumar(d, APERTURA + h * 60, APERTURA + h * 60 + 60))),
    porDia: Array.from({ length: 7 }, (_, d) => sumar(d, APERTURA, CIERRE)),
    porFranja: FRANJAS.map((x) => ({ ...x, ...sumar(null, x.desde, x.hasta) })),
    muertas, vacias: conDatos.filter((b) => b.ocupacion === 0).length,
    rendimiento: { ...rendimiento, soloTurnos: juntar(["turnos", "fijos"]), total: juntar(clases ? ["turnos", "fijos", "clases"] : ["turnos", "fijos"]) },
    perdidos: {
      total: c.total + faltazos, faltazos, porMotivo: c.porMotivo,
      sinAnotar: enRango.filter((r) => r.estado === "cancelada" && !suspendidos.has(r.id)).length,
    },
    lluvia: { dias: lluvia, turnos: suma(lluvia.map((d) => d.turnos)), clases: suma(lluvia.map((d) => d.clases)), monto: suma(lluvia.map((d) => d.monto)) },
  };
}
