/**
 * RINCÓN PÁDEL — datos/demo.js
 * Backend de DEMOSTRACIÓN: guarda todo en el navegador (localStorage).
 * Se usa automáticamente mientras Supabase no esté configurado en js/config.js,
 * para poder probar la web completa sin cuentas ni claves.
 * Misma interfaz que datos/supabase.js.
 */
import { aISO, hoyAR, sumarDias, diaSemana } from "../padel/tiempo.js";

const CLAVE = "rp-demo-v7";
const CLAVE_SESION = "rp-demo-sesion";

const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).slice(2) + Date.now());
const ahora = () => new Date().toISOString();

/** Torneo americano "en juego" para mostrar zonas ganadores/perdedores, resultados en vivo y fotos. */
function torneoAmericanoDemo(hoy) {
  const id = uid();
  const nombres = [["Sosa", "Ríos"], ["Vera", "Paz"], ["Luna", "Ojeda"], ["Godoy", "Ferreyra"], ["Ibarra", "Cabrera"], ["Ledesma", "Quiroga"], ["Rojas", "Villalba"], ["Ponce", "Arce"]];
  const inscripciones = nombres.map(([a, b], i) => ({ id: uid(), torneo_id: id, categoria: "6C", jugador1: `${a} Nico`, jugador2: `${b} Fede`, celular1: "", celular2: "", pago_confirmado: true, creada_en: ahora() }));
  const P = inscripciones.map((x) => x.id);
  const zonas = [
    { id: uid(), torneo_id: id, categoria: "6C", nombre: "Zona A", parejas: P.slice(0, 4), formato: "gp", posiciones: null, clasifican: null },
    { id: uid(), torneo_id: id, categoria: "6C", nombre: "Zona B", parejas: P.slice(4, 8), formato: "gp", posiciones: null, clasifican: null },
  ];
  const h = (min) => aISO(hoy, min);
  const base = (z) => ({ torneo_id: id, categoria: "6C", fase: "zona", zona_id: z.id, fotos: [], en_vivo: false, marcador_vivo: null });
  const [A, B] = zonas;
  const partidos = [
    { id: uid(), ...base(A), zona_ronda: 1, zona_cruce: "r1a", pareja1: A.parejas[0], pareja2: A.parejas[3], sets: [[4, 1], [4, 2]], ganador: A.parejas[0], estado: "finalizado", inicio: h(600), fin: h(645), fotos: ["assets/fotos/cancha-1-chica.webp", "assets/fotos/hero-chica.webp"] },
    { id: uid(), ...base(A), zona_ronda: 1, zona_cruce: "r1b", pareja1: A.parejas[1], pareja2: A.parejas[2], sets: [[3, 4], [4, 2], [7, 5]], ganador: A.parejas[1], estado: "finalizado", inicio: h(645), fin: h(690) },
    { id: uid(), ...base(A), zona_ronda: 2, zona_cruce: "ganadores", pareja1: A.parejas[0], pareja2: A.parejas[1], sets: null, ganador: null, estado: "en_juego", en_vivo: true, marcador_vivo: "4-3 1-2", inicio: h(780), fin: h(825) },
    { id: uid(), ...base(A), zona_ronda: 2, zona_cruce: "perdedores", pareja1: A.parejas[3], pareja2: A.parejas[2], sets: null, ganador: null, estado: "programado", inicio: h(825), fin: h(870) },
    { id: uid(), ...base(B), zona_ronda: 1, zona_cruce: "r1a", pareja1: B.parejas[0], pareja2: B.parejas[3], sets: [[4, 0], [4, 1]], ganador: B.parejas[0], estado: "finalizado", inicio: h(690), fin: h(735) },
    { id: uid(), ...base(B), zona_ronda: 1, zona_cruce: "r1b", pareja1: B.parejas[1], pareja2: B.parejas[2], sets: null, ganador: null, estado: "programado", inicio: h(735), fin: h(780) },
    { id: uid(), ...base(B), zona_ronda: 2, zona_cruce: "ganadores", pareja1: null, pareja2: null, sets: null, ganador: null, estado: "programado", inicio: h(870), fin: h(915) },
    { id: uid(), ...base(B), zona_ronda: 2, zona_cruce: "perdedores", pareja1: null, pareja2: null, sets: null, ganador: null, estado: "programado", inicio: h(915), fin: h(960) },
  ];
  const torneo = {
    id, slug: "americano-demo", nombre: "Americano de Verano (demo)", descripcion: "Torneo americano de ejemplo: partidos a 4 games, zonas de ganadores y perdedores, resultados en vivo y fotos.",
    fecha_inicio: hoy, fecha_fin: sumarDias(hoy, 1), estado: "en_curso", precio_inscripcion: 10000, categorias: ["6C"], afiche_url: "",
    duracion_partido_min: 45, es_puntuable: true, formato_partido: "americano4", formato_zonas: "gp", ventaja_primero: true, limite_parejas: 8, cierre_inscripcion: null, creado_en: ahora(),
  };
  return { torneo, inscripciones, zonas, partidos };
}

/** Turnos fijos reales del club (lista de Estanislao, 14/12/2026). 0 = domingo. */
const FIJOS_CLUB = [
  { nombre: "Joaquín", dia_semana: 2, hora: "17:30", duracion_min: 120 },
  { nombre: "Horacio", dia_semana: 2, hora: "19:30", duracion_min: 120 },
  { nombre: "Nacho", dia_semana: 2, hora: "21:30", duracion_min: 90 },
  { nombre: "Valentín Nass", dia_semana: 3, hora: "22:00", duracion_min: 120 },
  { nombre: "Joaquín", dia_semana: 4, hora: "17:00", duracion_min: 120 },
  { nombre: "Horacio", dia_semana: 4, hora: "19:00", duracion_min: 120 },
  { nombre: "Valentín Nass", dia_semana: 5, hora: "22:00", duracion_min: 120 },
];

/** Las reservas de ejemplo no pueden pisar un turno fijo (dependen del día de la semana de hoy). */
function sinChoqueConFijos(reservas) {
  const aMin = (h) => Number(h.slice(0, 2)) * 60 + Number(h.slice(3, 5));
  return reservas.filter((r) => {
    const ini = new Date(r.inicio), fin = new Date(r.fin);
    return !FIJOS_CLUB.some((f) => {
      // Se compara en hora de Argentina (UTC-3).
      const local = new Date(ini.getTime() - 3 * 3600e3);
      if (local.getUTCDay() !== f.dia_semana) return false;
      const base = Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate()) + 3 * 3600e3;
      const fi = base + aMin(f.hora) * 60e3, ff = fi + f.duracion_min * 60e3;
      return ini.getTime() < ff && fi < fin.getTime();
    });
  });
}

function semilla() {
  const hoy = hoyAR();
  const r = (dias, min, dur, nombre, estado = "confirmada", extra = {}) => ({
    id: uid(), inicio: aISO(sumarDias(hoy, dias), min), fin: aISO(sumarDias(hoy, dias), min + dur), duracion_min: dur,
    nombre, celular: "5493450000000", canal: "web", estado, precio_total: dur === 90 ? 20000 : 25000,
    sena: dur === 90 ? 10000 : 12500, sena_pagada: estado === "confirmada", saldo_cobrado: false, creada_en: ahora(), ...extra,
  });
  const inscriptos = [
    ["Pérez", "Gómez"], ["Fernández", "López"], ["Martínez", "Díaz"], ["Romero", "Sosa"], ["Álvarez", "Torres"],
    ["Ruiz", "Flores"], ["Acosta", "Benítez"], ["Medina", "Herrera"], ["Suárez", "Aguirre"], ["Molina", "Castro"],
  ];
  const torneoId = uid();
  const americano = torneoAmericanoDemo(hoy);
  return {
    config_club: [{ id: 1, primer_inicio: "08:00", ultimo_inicio: "00:30", paso_min: 30, porcentaje_sena: 50, minutos_retencion: 10 }],
    tarifas: [
      { duracion_min: 90, precio: 20000, activo: true },
      { duracion_min: 120, precio: 25000, activo: true },
    ],
    reservas: sinChoqueConFijos([
      r(0, 19 * 60, 90, "Juan Demo"),
      r(0, 21 * 60, 120, "Lucas Demo"),
      r(1, 18 * 60 + 30, 90, "Martín Demo"),
      r(1, 22 * 60, 120, "Nico Demo", "confirmada", { canal: "admin" }),
      r(2, 20 * 60, 90, "Pablo Demo"),
    ], hoy),
    bloqueos: [{ id: uid(), inicio: aISO(sumarDias(hoy, 3), 9 * 60), fin: aISO(sumarDias(hoy, 3), 12 * 60), motivo: "Mantenimiento de la cancha" }],
    turnos_fijos: FIJOS_CLUB.map((f) => ({ id: uid(), celular: null, desde: hoy, hasta: null, excepciones: [], activo: true, tipo: "turno", profesor_id: null, ...f })),
    encargados: [
      { id: uid(), nombre: "Encargado demo 1", whatsapp: "5493450000010", activo: true },
      { id: uid(), nombre: "Encargado demo 2", whatsapp: "5493450000011", activo: true },
    ],
    avisos: [],
    perfiles: [],
    categorias: ["8C", "7C", "6C", "5C", "4C", "7D", "6D", "5D", "S12C", "S10C", "S9C", "S12D", "S10D", "Mixto"].map((c, i) => ({ codigo: c, orden: i })),
    torneos: [
      {
        id: torneoId, slug: "open-demo", nombre: "Open Rincón Pádel (demo)", descripcion: "Torneo de ejemplo para probar la web. Premios para campeones y finalistas.",
        fecha_inicio: sumarDias(hoy, 5), fecha_fin: sumarDias(hoy, 7), estado: "inscripcion", precio_inscripcion: 15000,
        categorias: ["7C", "6C", "7D"], afiche_url: "", duracion_partido_min: 75, es_puntuable: true, creado_en: ahora(),
        formato_partido: "tradicional", formato_zonas: "gp", ventaja_primero: true, limite_parejas: 16,
        cierre_inscripcion: aISO(sumarDias(hoy, 4), 20 * 60),
      },
      americano.torneo,
    ],
    inscripciones: [
      ...inscriptos.map(([a, b], i) => ({
        id: uid(), torneo_id: torneoId, categoria: "7C", jugador1: `${a} Juan`, jugador2: `${b} Pedro`,
        celular1: "54934500000" + String(i).padStart(2, "0"), celular2: "", pago_confirmado: i < 8, creada_en: ahora(),
      })),
      ...americano.inscripciones,
    ],
    zonas: americano.zonas,
    partidos: americano.partidos,
    profesores: [
      { id: "profe-augusto", nombre: "Profe Augusto", foto_url: "", whatsapp: "5493455454907", descripcion: "Clases individuales y grupales para todos los niveles. La clase se paga directamente al profe. Consultas por WhatsApp.", precio_clase: 0, activo: true, orden: 1 },
    ],
    horarios_clase: [
      ...[1, 3, 5].flatMap((d) => [{ id: uid(), profesor_id: "profe-augusto", dia_semana: d, hora: "09:00", duracion_min: 60, activo: true }, { id: uid(), profesor_id: "profe-augusto", dia_semana: d, hora: "10:00", duracion_min: 60, activo: true }]),
    ],
  };
}

/** El mismo menú que carga la migración de consumos. */
function menuCantinaDemo() {
  const p = (nombre, icono, categoria, precio, extra = {}) => ({ id: uid(), nombre, icono, imagen_url: null, categoria, detalle: "", sabores: [], precio, promo_cantidad: null, promo_precio: null, activo: true, ...extra });
  return [
    p("Pizza común", "pizza", "comida", 10000), p("Pizza especial", "pizza_especial", "comida", 13000),
    p("Empanadas", "empanada", "comida", 1500, { sabores: ["Jamón y queso", "Carne", "Pollo"], promo_cantidad: 6, promo_precio: 7500 }),
    p("Cono de papas fritas", "papas", "comida", 3000), p("Porción de papas fritas", "papas_porcion", "comida", 5000), p("Tostados", "tostado", "comida", 4000, { detalle: "4 unidades" }), p("Pizzetas", "pizzeta", "comida", 7500, { detalle: "6 unidades" }), p("Pebete", "pebete", "comida", 2000),
    p("Sándwich de miga simple", "miga_simple", "comida", 1500, { detalle: "2 unidades" }), p("Sándwich de miga doble", "miga_doble", "comida", 3000, { detalle: "4 unidades" }),
    p("Santa Fe 1 L", "santa_fe", "bebida", 5500), p("Corona 1 L", "cerveza_clara", "bebida", 6500), p("Heineken 1 L", "heineken", "bebida", 7500), p("Imperial IPA 1 L", "imperial_ipa", "bebida", 6500), p("Fernet", "fernet", "bebida", 6500, { detalle: "vaso grande" }),
    p("Coca 1,25 L", "cola_botella", "bebida", 4500, { detalle: "vidrio" }), p("Sprite 1,25 L", "sprite_botella", "bebida", 4500, { detalle: "vidrio" }), p("Fanta 1,25 L", "fanta_botella", "bebida", 4500, { detalle: "vidrio" }), p("Coca vaso grande", "cola_vaso", "bebida", 3000), p("Coca vaso chico", "cola_vaso_chico", "bebida", 2000), p("Agua", "agua", "bebida", 0),
    p("Papas fritas clásicas", "papas_clasicas", "snack", 2500), p("Papas fritas asado criollo", "papas_asado", "snack", 2700), p("Papas fritas cheddar", "papas_cheddar", "snack", 2700),
    p("Papas fritas cheddar, panceta y verdeo", "papas_cheddar_panceta", "snack", 2700), p("Papas fritas provenzal", "papas_provenzal", "snack", 2700), p("Maní sabor jamón", "mani_jamon", "snack", 2500), p("Maní con manteca", "mani_manteca", "snack", 2500),
    p("Palitos salados", "palitos", "snack", 2000), p("Chizitos", "chizitos", "snack", 2000, { detalle: "palitos de maíz sabor queso" }),
    p("Cubregrip", "grip", "deporte", 4000), p("Tubo de pelotas OD PRO Luxury", "pelotas_od_pro", "deporte", 10000, { detalle: "2 unidades" }), p("Tubo de pelotas WINar", "pelotas_winar", "deporte", 12000, { detalle: "2 unidades" }),
  ].map((x, i) => ({ ...x, orden: (i + 1) * 10 }));
}

function leer() {
  try {
    const d = JSON.parse(localStorage.getItem(CLAVE));
    if (d && d.reservas) { d.cantina_productos ||= menuCantinaDemo(); return d; }
  } catch {}
  const d = semilla();
  d.cantina_productos = menuCantinaDemo();
  localStorage.setItem(CLAVE, JSON.stringify(d));
  return d;
}
function escribir(d) {
  try {
    localStorage.setItem(CLAVE, JSON.stringify(d));
  } catch (e) {
    throw new Error("El navegador se quedó sin espacio para la demo (muchas fotos). Borrá alguna foto o reiniciá la demo.");
  }
}

/** Aplica el filtro genérico {eq, neq, gte, lt, lte, in, orden, desc, limite} */
function filtrar(filas, f = {}) {
  let r = [...filas];
  for (const [k, v] of Object.entries(f.eq || {})) r = r.filter((x) => x[k] === v);
  for (const [k, v] of Object.entries(f.neq || {})) r = r.filter((x) => x[k] !== v);
  for (const [k, v] of Object.entries(f.gte || {})) r = r.filter((x) => x[k] >= v);
  for (const [k, v] of Object.entries(f.gt || {})) r = r.filter((x) => x[k] > v);
  for (const [k, v] of Object.entries(f.lt || {})) r = r.filter((x) => x[k] < v);
  for (const [k, v] of Object.entries(f.lte || {})) r = r.filter((x) => x[k] <= v);
  for (const [k, v] of Object.entries(f.in || {})) r = r.filter((x) => v.includes(x[k]));
  if (f.orden) r.sort((a, b) => (a[f.orden] > b[f.orden] ? 1 : a[f.orden] < b[f.orden] ? -1 : 0) * (f.desc ? -1 : 1));
  if (f.limite) r = r.slice(0, f.limite);
  return r;
}

/** En la demo imita los avisos que en Supabase crea la base (campanita del admin). */
function notificacionDemo(d, tabla, f) {
  const hora = (iso) => new Date(iso).toLocaleString("es-AR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", timeZone: "America/Argentina/Buenos_Aires" });
  const fecha = (x) => (x ? x.slice(8, 10) + "/" + x.slice(5, 7) : "");
  let n = null;
  if (tabla === "inscripciones") n = { tipo: "inscripcion", titulo: "Nueva inscripción", detalle: `${f.jugador1} y ${f.jugador2} · ${f.categoria}`, enlace: `admin-torneos.html?id=${f.torneo_id}` };
  else if (tabla === "consultas") n = { tipo: "consulta", titulo: f.tipo === "evento" ? "Consulta por evento" : "Nueva consulta", detalle: [f.nombre, fecha(f.fecha), (f.mensaje || "").slice(0, 80)].filter(Boolean).join(" · "), enlace: "admin.html#consultas" };
  else if (tabla === "alertas_turno") n = { tipo: "alerta", titulo: "Alerta de turno", detalle: `${f.nombre} quiere jugar el ${fecha(f.fecha)}`, enlace: "admin.html#consultas" };
  else if (tabla === "pago") n = { tipo: "pago", titulo: "Seña pagada", detalle: `${f.nombre} · ${hora(f.inicio)}`, enlace: "admin.html#agenda" };
  else if (tabla === "reservas" && f.estado === "confirmada") n = { tipo: "reserva", titulo: "Nueva reserva", detalle: `${f.nombre} · ${hora(f.inicio)}`, enlace: "admin.html#agenda" };
  if (n) (d.notificaciones ||= []).push({ id: uid(), leida: false, creado_en: ahora(), ...n });
}

const TABLAS_REGISTRO = new Set(["reservas", "turnos_fijos", "bloqueos", "torneos", "inscripciones", "partidos", "zonas", "tarifas", "config_club", "profesores", "horarios_clase", "perfiles", "consultas", "cancelaciones", "fijo_cobros"]);
/** En la demo imita el registro de cambios que en Supabase hace un trigger (solo cambios de un admin). */
function registroDemo(d, tabla, accion, antes, despues) {
  if (!TABLAS_REGISTRO.has(tabla)) return;
  let s = null;
  try { s = JSON.parse(localStorage.getItem(CLAVE_SESION)); } catch {}
  const yo = s && (d.perfiles || []).find((p) => p.id === s.id);
  if (!yo || yo.rol !== "admin") return;
  (d.registro_cambios ||= []).push({
    id: uid(), tabla, accion, fila_id: (despues || antes || {}).id || "", usuario_id: yo.id,
    usuario: yo.apodo || `${yo.nombre || ""} ${yo.apellido || ""}`.trim() || yo.email,
    antes: antes ? JSON.parse(JSON.stringify(antes)) : null, despues: despues ? JSON.parse(JSON.stringify(despues)) : null, creado_en: ahora(),
  });
}

/** Demo de lo que en Supabase hacen los triggers al dar de baja una pareja: registro de la baja
 *  (seña retenida si fue después del cierre) y entrada automática de la lista de espera. */
function bajaInscripcionDemo(d, ins) {
  const t = (d.torneos || []).find((x) => x.id === ins.torneo_id);
  if (!t) return;
  const pagos = (d.inscripcion_pagos || []).filter((p) => p.inscripcion_id === ins.id);
  d.inscripcion_pagos = (d.inscripcion_pagos || []).filter((p) => p.inscripcion_id !== ins.id);
  const precio = Number(t.precio_inscripcion) || 0, v = Number(t.sena_valor) || 0;
  const sena = t.sena_modo === "fijo" ? Math.min(v, precio) : t.sena_modo === "porcentaje" ? Math.round((precio * Math.min(v, 100)) / 100) : t.sena_modo === "completa" ? precio : 0;
  const tardia = !!t.cierre_inscripcion && new Date(t.cierre_inscripcion) < new Date();
  const c = [1, 2].map((j) => pagos.filter((p) => Number(p.jugador) === j).reduce((s, p) => s + (Number(p.monto_transferencia) || 0) + (Number(p.monto_efectivo) || 0), 0));
  const ret = t.sena_modo && tardia ? Math.min(c[0], sena) + Math.min(c[1], sena) : 0;
  if (t.sena_modo || c[0] + c[1] > 0) {
    (d.inscripcion_bajas ||= []).push({ id: uid(), torneo_id: t.id, inscripcion_id: ins.id, categoria: ins.categoria, jugador1: ins.jugador1, jugador2: ins.jugador2,
      celular1: ins.celular1, celular2: ins.celular2, tardia, cobrado: c[0] + c[1], sena_retenida: ret, a_devolver: c[0] + c[1] - ret, devuelto: false, nota: "", baja_en: ahora() });
  }
  if (t.estado !== "inscripcion" || !t.limite_parejas) return;
  const ocupadas = (d.inscripciones || []).filter((i) => i.torneo_id === t.id && i.categoria === ins.categoria).length;
  if (ocupadas >= t.limite_parejas) return;
  const e = (d.espera_torneo || []).filter((x) => x.torneo_id === t.id && x.categoria === ins.categoria && x.estado === "esperando").sort((a, b) => (a.creado_en < b.creado_en ? -1 : 1))[0];
  if (!e) return;
  const nueva = { id: uid(), torneo_id: t.id, categoria: e.categoria, jugador1: e.jugador1, celular1: e.celular1, jugador2: e.jugador2, celular2: e.celular2, disponibilidad: e.disponibilidad, pago_confirmado: false, creada_en: ahora() };
  d.inscripciones.push(nueva);
  Object.assign(e, { estado: "inscripta", inscripcion_id: nueva.id, entro_en: ahora() });
  (d.notificaciones ||= []).push({ id: uid(), leida: false, creado_en: ahora(), tipo: "inscripcion", titulo: "✅ Entró de la lista de espera", detalle: `${e.jugador1} y ${e.jugador2} · ${e.categoria}. Avisales por WhatsApp.`, enlace: `admin-torneos.html?id=${t.id}` });
}

/** En la demo imita el trigger de clase_cobros: el cobro sigue a la clase si se mueve y se borra (si no se cobró) si se elimina. */
function cobrosSiguenReservaDemo(d, r) {
  d.clase_cobros = (d.clase_cobros || []).filter((c) => c.reserva_id !== r.id || r.estado !== "cancelada" || (c.cobrado && !c.con_pack));
  for (const c of d.clase_cobros) if (c.reserva_id === r.id) c.fecha = new Date(new Date(r.inicio).getTime() - 6 * 3600e3).toISOString().slice(0, 10);
}

/** En la demo imita el trigger de consumos: la cuenta sigue al turno si se mueve. */
function consumosSiguenReservaDemo(d, r) {
  const dia = new Date(new Date(r.inicio).getTime() - 6 * 3600e3).toISOString().slice(0, 10);
  for (const c of (d.consumos || []).filter((x) => x.reserva_id === r.id)) {
    c.fecha = dia;
    c.hora = Math.round((new Date(r.inicio) - new Date(aISO(dia, 0))) / 60000);
    for (const t of ["consumo_items", "consumo_pagos"]) for (const x of d[t] || []) if (x.consumo_id === c.id) x.fecha = dia;
  }
}

export const repo = {
  async listar(tabla, filtro) { return filtrar(leer()[tabla] || [], filtro); },
  async obtener(tabla, campo, valor) { return (leer()[tabla] || []).find((x) => x[campo] === valor) || null; },
  async insertar(tabla, fila) {
    const d = leer();
    const nueva = { id: uid(), creado_en: ahora(), ...fila };
    (d[tabla] ||= []).push(nueva);
    notificacionDemo(d, tabla, nueva);
    registroDemo(d, tabla, "insert", null, nueva);
    escribir(d);
    return nueva;
  },
  async insertarSinLeer(tabla, fila) { await this.insertar(tabla, fila); },
  async insertarVarios(tabla, filas) {
    const d = leer();
    const nuevas = filas.map((f) => ({ id: uid(), ...f }));
    (d[tabla] ||= []).push(...nuevas);
    escribir(d);
    return nuevas;
  },
  async actualizar(tabla, id, cambios, campo = "id") {
    const d = leer();
    const fila = (d[tabla] || []).find((x) => x[campo] === id);
    if (!fila) throw new Error("No se encontró el registro.");
    const antes = { ...fila };
    Object.assign(fila, cambios);
    registroDemo(d, tabla, "update", antes, fila);
    if (tabla === "reservas" && fila.tipo === "clase") cobrosSiguenReservaDemo(d, fila);
    if (tabla === "reservas" && antes.inicio !== fila.inicio) consumosSiguenReservaDemo(d, fila);
    escribir(d);
    return fila;
  },
  async borrar(tabla, id, campo = "id") {
    const d = leer();
    const borradas = (d[tabla] || []).filter((x) => x[campo] === id);
    for (const x of borradas) registroDemo(d, tabla, "delete", x, null);
    d[tabla] = (d[tabla] || []).filter((x) => x[campo] !== id);
    if (tabla === "inscripciones") for (const x of borradas) bajaInscripcionDemo(d, x);
    escribir(d);
  },
  async borrarDonde(tabla, eq) {
    const d = leer();
    d[tabla] = (d[tabla] || []).filter((x) => !Object.entries(eq).every(([k, v]) => x[k] === v));
    escribir(d);
  },
};

/* ---------------- Auth de demo ---------------- */
function sesionDemo() {
  try { return JSON.parse(localStorage.getItem(CLAVE_SESION)); } catch { return null; }
}

export const auth = {
  esDemo: true,
  async sesion() { return sesionDemo(); },
  async perfil() {
    const s = sesionDemo();
    if (!s) return null;
    return (leer().perfiles || []).find((p) => p.id === s.id) || null;
  },
  async ingresar(email) {
    const p = (leer().perfiles || []).find((x) => x.email === email.trim().toLowerCase());
    if (!p) throw new Error("No hay una cuenta demo con ese email. Creala en \"Crear cuenta\" (o usá admin@demo.com).");
    localStorage.setItem(CLAVE_SESION, JSON.stringify({ id: p.id }));
  },
  async registrarse({ nombre, apellido, celular, email }) {
    const d = leer();
    const mail = email.trim().toLowerCase();
    if (d.perfiles.some((p) => p.email === mail)) throw new Error("Ya hay una cuenta con ese email. Probá ingresar.");
    const p = { id: uid(), nombre, apellido, celular, email: mail, rol: mail.startsWith("admin") ? "admin" : "jugador" };
    d.perfiles.push(p);
    escribir(d);
    localStorage.setItem(CLAVE_SESION, JSON.stringify({ id: p.id }));
    return { necesitaConfirmar: false };
  },
  async entrarComoAdminDemo() {
    const d = leer();
    let p = d.perfiles.find((x) => x.email === "admin@demo.com");
    if (!p) {
      p = { id: uid(), nombre: "Admin", apellido: "Demo", celular: "5493450000099", email: "admin@demo.com", rol: "admin" };
      d.perfiles.push(p);
      escribir(d);
    }
    localStorage.setItem(CLAVE_SESION, JSON.stringify({ id: p.id }));
  },
  async recuperarClave() { throw new Error("En el modo demo no hay contraseñas: ingresá solo con el email."); },
  async cambiarClave() {},
  async ingresarConGoogle() {
    throw new Error("Ingresar con Google se activa cuando la web esté conectada a Supabase. En la demo usá el email.");
  },
  async actualizarPerfil(cambios) {
    const s = sesionDemo();
    await repo.actualizar("perfiles", s.id, cambios);
  },
  async salir() { localStorage.removeItem(CLAVE_SESION); },
};

/* ---------------- Operaciones de "servidor" simuladas ---------------- */
export const servidor = {
  /** Ocupación pública (sin datos personales). */
  async ocupacion(desdeISO, hastaISO) {
    const d = leer();
    return {
      reservas: d.reservas
        .filter((r) => r.fin > desdeISO && r.inicio < hastaISO)
        .map(({ id, inicio, fin, estado, vence_retencion, tipo, profesor_id }) => ({ id, inicio, fin, estado, vence_retencion, tipo, profesor_id })),
      bloqueos: d.bloqueos.filter((b) => b.fin > desdeISO && b.inicio < hastaISO).map(({ id, inicio, fin, etiqueta, torneo_id, imagen_url, detalle }) => ({ id, inicio, fin, etiqueta, torneo_id, imagen_url: etiqueta ? imagen_url : null, detalle: etiqueta ? detalle : null })),
      fijos: d.turnos_fijos.filter((f) => f.activo !== false),
    };
  },

  /** Jugadores disponibles (demo): mismas reglas básicas que la función de Supabase. */
  async listarDisponibles(desdeFecha) {
    return (leer().disponibles || []).filter((a) => !a.oculto && a.fecha >= desdeFecha)
      .map(({ codigo, huella, oculto, perfil_id, ...pub }) => pub);
  },
  async misDisponibles() {
    const s = sesionDemo();
    return s ? (leer().disponibles || []).filter((a) => a.perfil_id === s.id).map(({ codigo, huella, celular, perfil_id, ...a }) => a) : [];
  },
  async borrarMiDisponible(id) {
    const d = leer(), s = sesionDemo();
    if (!s || !(d.disponibles || []).some((a) => a.id === id && a.perfil_id === s.id)) throw new Error("Ese aviso ya no está o no es de tu cuenta.");
    d.disponibles = d.disponibles.filter((a) => a.id !== id);
    escribir(d);
    return true;
  },
  async actualizarMiFaltaUno(id, faltan) {
    if (Number(faltan) <= 0) return this.borrarMiDisponible(id);
    const d = leer(), s = sesionDemo();
    const a = (d.disponibles || []).find((x) => x.id === id && x.busca === "falta" && s && x.perfil_id === s.id);
    if (!a) throw new Error("Ese aviso ya no está o no es de tu cuenta.");
    a.faltan = Number(faltan);
    escribir(d);
    return true;
  },
  async publicarDisponible(x) {
    const s = sesionDemo();
    if (!s) throw new Error("Ingresá con tu cuenta para publicar el aviso.");
    const d = leer();
    const lista = (d.disponibles ||= []);
    const nombre = String(x.nombre || "").trim().replace(/\s+/g, " ");
    if (nombre.length < 2 || nombre.length > 60) throw new Error("Poné tu nombre (2 a 60 letras).");
    if (/(https?:\/\/|www\.)/i.test(nombre + " " + (x.nota || ""))) throw new Error("No se pueden poner links.");
    if (!/^549\d{10}$/.test(x.celular || "")) throw new Error("Revisá el WhatsApp (código de área + número).");
    if (!(x.hasta - x.desde >= 60)) throw new Error("El rango horario tiene que ser de al menos 1 hora, entre las 08:00 y el cierre.");
    const hace1h = new Date(Date.now() - 3600e3).toISOString();
    if (lista.filter((a) => a.perfil_id === s.id && a.creado_en > hace1h).length >= 3) throw new Error("Publicaste muchos avisos seguidos. Probá más tarde.");
    if (lista.some((a) => a.celular === x.celular && a.fecha === x.fecha && a.desde < x.hasta && x.desde < a.hasta && !a.oculto)) throw new Error("Ya tenés un aviso ese día en ese horario.");
    const fila = { id: uid(), perfil_id: s.id, nombre, fecha: x.fecha, desde: x.desde, hasta: x.hasta, categoria: x.categoria, posicion: x.posicion, celular: x.celular, busca: x.busca || "pareja", nota: x.nota || null, faltan: x.busca === "falta" ? Number(x.faltan) || 1 : null, con_turno: x.busca === "falta" && !!x.con_turno, oculto: false, creado_en: ahora() };
    lista.push(fila);
    escribir(d);
    return { id: fila.id };
  },
  async borrarDisponible(id, codigo) {
    const d = leer();
    const a = (d.disponibles || []).find((x) => x.id === id);
    if (!a || a.codigo !== String(codigo || "").trim().toUpperCase()) throw new Error("El código no coincide con ese aviso.");
    d.disponibles = d.disponibles.filter((x) => x.id !== id);
    escribir(d);
    return true;
  },

  async actualizarFaltaUno(id, codigo, faltan) {
    const d = leer();
    const a = (d.disponibles || []).find((x) => x.id === id && x.busca === "falta");
    if (!a || a.codigo !== String(codigo || "").trim().toUpperCase()) throw new Error("El código no coincide con ese aviso.");
    if (Number(faltan) <= 0) d.disponibles = d.disponibles.filter((x) => x.id !== id);
    else a.faltan = Number(faltan);
    escribir(d);
    return true;
  },
  revisarListaEspera() {},
  /** Lista de espera de torneos (demo): mismas reglas que la función de Supabase. */
  async anotarEsperaTorneo(x) {
    const d = leer();
    const t = (d.torneos || []).find((y) => y.id === x.torneo_id);
    if (!t || t.estado !== "inscripcion") throw new Error("La inscripción está cerrada");
    const n = (d.inscripciones || []).filter((i) => i.torneo_id === t.id && i.categoria === x.categoria).length;
    if (!t.limite_parejas || n < t.limite_parejas) throw new Error(`Todavía hay lugar en ${x.categoria}: inscribite directamente.`);
    const lista = (d.espera_torneo ||= []);
    const fila = { id: uid(), torneo_id: t.id, categoria: x.categoria, jugador1: x.jugador1, celular1: x.celular1, jugador2: x.jugador2, celular2: x.celular2 || null, disponibilidad: x.disponibilidad || "", estado: "esperando", creado_en: ahora() };
    lista.push(fila);
    escribir(d);
    return { id: fila.id, puesto: lista.filter((e) => e.torneo_id === t.id && e.categoria === x.categoria && e.estado === "esperando").length };
  },
  async listarEsperaTorneo(torneoId) {
    const lista = (leer().espera_torneo || []).filter((e) => e.torneo_id === torneoId && e.estado === "esperando").sort((a, b) => (a.creado_en < b.creado_en ? -1 : 1));
    const puestos = {};
    return lista.map(({ celular1, celular2, ...e }) => ({ ...e, puesto: (puestos[e.categoria] = (puestos[e.categoria] || 0) + 1) }));
  },

  /** Crea la reserva pendiente de pago y devuelve a dónde ir a pagar. */
  async crearReserva({ inicio, fin, duracion_min, nombre, celular, perfil_id }) {
    const d = leer();
    const conf = d.config_club[0];
    const tarifa = d.tarifas.find((t) => t.duracion_min === duracion_min && t.activo);
    if (!tarifa) throw new Error("Duración no disponible.");
    const ocupado = d.reservas.some((r) =>
      ["confirmada", "jugada"].includes(r.estado) || (r.estado === "pendiente_pago" && r.vence_retencion > ahora())
        ? r.inicio < fin && inicio < r.fin : false
    );
    const fecha = inicio.slice(0, 10);
    const fijo = d.turnos_fijos.some((f) => {
      if (f.activo === false) return false;
      for (const fch of [sumarDias(fecha, -1), fecha]) {
        if (diaSemana(fch) !== Number(f.dia_semana) || (f.excepciones || []).includes(fch)) continue;
        const [h, m] = f.hora.split(":").map(Number);
        const min = h * 60 + m + (h < 8 ? 1440 : 0);
        const fi = aISO(fch, min), ff = aISO(fch, min + Number(f.duracion_min));
        if (fi < fin && inicio < ff) return true;
      }
      return false;
    });
    const bloq = d.bloqueos.some((b) => b.inicio < fin && inicio < b.fin);
    if (ocupado || fijo || bloq) throw new Error("Ese horario se acaba de ocupar. Elegí otro.");
    const reserva = {
      id: uid(), inicio, fin, duracion_min, nombre, celular, perfil_id: perfil_id || null, canal: "web",
      estado: "pendiente_pago", precio_total: tarifa.precio, sena: Math.round((tarifa.precio * conf.porcentaje_sena) / 100),
      sena_pagada: false, saldo_cobrado: false, vence_retencion: new Date(Date.now() + conf.minutos_retencion * 60000).toISOString(),
      creada_en: ahora(),
    };
    d.reservas.push(reserva);
    escribir(d);
    return { reserva, urlPago: `reserva.html?id=${reserva.id}&demo=1` };
  },

  /** Simula el aviso de Mercado Pago (en producción lo hace el webhook). */
  async confirmarPagoDemo(id) {
    const d = leer();
    const r = d.reservas.find((x) => x.id === id);
    if (!r) throw new Error("Reserva no encontrada.");
    if (r.estado !== "pendiente_pago") return r;
    if (r.vence_retencion < ahora()) {
      r.estado = "expirada";
      escribir(d);
      throw new Error("Pasaron más de 10 minutos y el horario se liberó. Volvé a reservar.");
    }
    r.estado = "confirmada";
    r.sena_pagada = true;
    r.mp_payment_id = "DEMO-" + Date.now();
    notificacionDemo(d, "pago", r);
    escribir(d);
    await this.notificarEncargados(r);
    return r;
  },

  async reclamarJugador(id) {
    const s = sesionDemo(); if (!s) throw new Error("Tenés que iniciar sesión");
    const d = leer(); const lista = d.jugadores || [];
    if (lista.some((j) => j.perfil_id === s.id)) throw new Error("Tu cuenta ya está asociada a un jugador");
    const j = lista.find((x) => x.id === id); if (!j) throw new Error("No existe ese jugador");
    if (j.perfil_id) throw new Error("Ese jugador ya está asociado a otra cuenta. Avisale al club.");
    const p = (d.perfiles || []).find((x) => x.id === s.id);
    const igual = j.celular && p?.celular && String(j.celular).slice(-10) === String(p.celular).slice(-10);
    await repo.actualizar("jugadores", id, igual ? { perfil_id: s.id, solicitud_perfil_id: null } : { solicitud_perfil_id: s.id });
    return igual ? "asociado" : "pendiente";
  },
  async miJugador() {
    const s = sesionDemo(); const lista = leer().jugadores || [];
    const corto = (j) => j && { id: j.id, nombre: j.nombre, apellido: j.apellido, categorias: j.categorias };
    return { asociado: corto(s && lista.find((j) => j.perfil_id === s.id)), pendiente: corto(s && lista.find((j) => j.solicitud_perfil_id === s.id && !j.perfil_id)) };
  },
  async cancelarMiReserva(id) { await repo.actualizar("reservas", id, { estado: "cancelada", cancelada_en: ahora() }); },
  async moverMiReserva(id, inicio, fin) { return repo.actualizar("reservas", id, { inicio, fin }); },
  async inscribir(d) { return repo.insertar("inscripciones", { ...d, pago_confirmado: false, creada_en: ahora() }); },

  /** Reserva de clase: ocupa la cancha, sin seña online (se paga al profe). */
  async reservarClase({ profesor_id, inicio, fin, duracion_min, nombre, celular, perfil_id }) {
    const d = leer();
    const choca = d.reservas.some((r) => ["confirmada", "jugada"].includes(r.estado) && r.inicio < fin && inicio < r.fin)
      || d.bloqueos.some((b) => b.inicio < fin && inicio < b.fin);
    if (choca) throw new Error("Ese horario se acaba de ocupar. Elegí otro.");
    const profe = d.profesores.find((p) => p.id === profesor_id);
    const reserva = {
      id: uid(), tipo: "clase", profesor_id, inicio, fin, duracion_min, nombre: `Clase ${profe?.nombre || ""} · ${nombre}`, celular,
      perfil_id: perfil_id || null, canal: "web", estado: "confirmada", precio_total: profe?.precio_clase || 0, sena: 0,
      sena_pagada: false, saldo_cobrado: false, creada_en: ahora(),
    };
    d.reservas.push(reserva);
    escribir(d);
    await this.notificarEncargados(reserva);
    return reserva;
  },

  async obtenerReservaPublica(id) {
    const r = leer().reservas.find((x) => x.id === id);
    return r || null;
  },

  async push() {
    throw new Error("Las notificaciones funcionan en la web real, no en la demo.");
  },
  async notificarEncargados(reserva) {
    const d = leer();
    const { mensajeNuevaReserva } = await import("../padel/mensajes.js");
    const texto = mensajeNuevaReserva(reserva);
    for (const e of d.encargados.filter((x) => x.activo)) {
      d.avisos.push({ id: uid(), tipo: "nueva_reserva", destinatario: `${e.nombre} (${e.whatsapp})`, mensaje: texto, estado: "simulado", creado_en: ahora() });
    }
    escribir(d);
  },

  /** En la demo la imagen (ya achicada) se guarda dentro del navegador como data URL. */
  async subirImagen(blob) {
    if (blob.size > 3 * 1024 * 1024) throw new Error("En la demo solo se pueden guardar archivos de hasta 3 MB (en la web real, hasta 50 MB).");
    return await new Promise((res, rej) => {
      const r = new FileReader();
      r.onload = () => res(r.result);
      r.onerror = () => rej(new Error("No se pudo leer la imagen."));
      r.readAsDataURL(blob);
    });
  },

  async subirFotoPrivada(blob) { return this.subirImagen(blob); },
  async bajarFotoPrivada(ruta) { return (await fetch(ruta)).blob(); },
  async borrarFotoPrivada() {},
  async subirVideoPrivado(blob) { return this.subirImagen(blob); },
  async bajarVideoPrivado(ruta) { return (await fetch(ruta)).blob(); },
  async borrarVideoPrivado() {},

  async reiniciarDemo() {
    localStorage.removeItem(CLAVE);
    localStorage.removeItem(CLAVE_SESION);
  },
};
