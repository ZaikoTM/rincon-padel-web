/**
 * RINCÓN PÁDEL — padel/clientes.js
 * Registro de personas que pidieron turnos, armado con las reservas y los turnos fijos (sin base de datos: reglas puras).
 *
 * Cuándo dos pedidos son de la misma persona:
 *  - tienen el mismo celular, o
 *  - son de la misma cuenta y con el mismo nombre (cambió de celular), o
 *  - uno no tiene celular y su nombre coincide con el de una sola persona que sí lo tiene.
 * Dos celulares distintos con el mismo nombre quedan separados: pueden ser dos personas.
 */
import { claveJugador } from "./ranking.js";
import { ocurrenciaFijo } from "./disponibilidad.js";
import { sumarDias } from "./tiempo.js";

const CUENTAN = new Set(["confirmada", "jugada"]);
const SIN_PAGAR = new Set(["pendiente_pago", "expirada", "pago_sin_turno"]);

/** Últimos 10 números del celular (con o sin 549 adelante), o "" si no hay. */
const diezNumeros = (celular) => { const d = String(celular || "").replace(/\D/g, ""); return d.length >= 10 ? d.slice(-10) : ""; };

/** Fecha y hora (UTC) en que empieza un turno fijo en `fecha`; `desde` son minutos desde las 00:00 de Argentina. */
const inicioFijo = (fecha, desde) => new Date(Date.parse(`${fecha}T00:00:00-03:00`) + desde * 60000).toISOString();

/**
 * @param {{reservas:object[], fijos?:object[], perfiles?:object[], hoy:string, ahora?:string}} datos
 * @returns {object[]} una fila por persona, de la que más turnos tiene a la que menos
 */
export function armarClientes({ reservas, fijos = [], perfiles = [], hoy, ahora = new Date().toISOString() }) {
  const perfilPorId = new Map(perfiles.map((p) => [p.id, p]));
  const pedidos = [
    ...reservas.filter((r) => r.tipo !== "clase").map((r) => ({ tipo: "reserva", ref: r, nombre: r.nombre, celular: r.celular || perfilPorId.get(r.perfil_id)?.celular || null, perfil: r.perfil_id, pedido: r.creada_en || r.inicio })),
    ...fijos.filter((f) => f.tipo !== "clase").map((f) => ({ tipo: "fijo", ref: f, nombre: f.nombre, celular: f.celular, perfil: null, pedido: f.creado_en || inicioFijo(f.desde || hoy, 0) })),
  ].map((p) => ({ ...p, pedido: new Date(p.pedido).toISOString(), clave: claveJugador(p.nombre), cel: diezNumeros(p.celular) }))
    .filter((p) => p.clave || p.cel);

  // Celulares que son de una misma persona.
  const padre = new Map();
  const raiz = (k) => { while (padre.has(k)) k = padre.get(k); return k; };
  const unir = (a, b) => { const x = raiz(a), y = raiz(b); if (x !== y) padre.set(y, x); };
  const porCuenta = new Map();
  for (const p of pedidos) {
    if (!p.cel || !p.perfil) continue;
    const k = `${p.perfil}|${p.clave}`;
    if (porCuenta.has(k)) unir(porCuenta.get(k), p.cel); else porCuenta.set(k, p.cel);
  }
  const celularesPorNombre = new Map();
  for (const p of pedidos) {
    if (!p.cel || !p.clave) continue;
    if (!celularesPorNombre.has(p.clave)) celularesPorNombre.set(p.clave, new Set());
    celularesPorNombre.get(p.clave).add(raiz(p.cel));
  }

  const grupos = new Map();
  for (const p of pedidos) {
    const candidatos = celularesPorNombre.get(p.clave);
    const id = p.cel ? `c:${raiz(p.cel)}` : candidatos?.size === 1 ? `c:${[...candidatos][0]}` : `n:${p.clave}`;
    if (!grupos.has(id)) grupos.set(id, []);
    grupos.get(id).push(p);
  }

  return [...grupos].map(([id, lista]) => {
    lista.sort((a, b) => (a.pedido < b.pedido ? 1 : a.pedido > b.pedido ? -1 : 0)); // el más nuevo primero
    const c = {
      id, nombre: String(lista.find((p) => p.clave)?.nombre || "Sin nombre").trim(), celular: lista.find((p) => p.cel)?.celular || null,
      otrosNombres: [], turnos: 0, ausentes: 0, canceladas: 0, sinPagar: 0, fijo: false, web: false, panel: false,
      primerPedido: lista.at(-1).pedido, ultimoPedido: lista[0].pedido, ultimoTurno: null, proximoTurno: null,
      origen: { tabla: lista[0].tipo === "fijo" ? "turnos_fijos" : "reservas", id: lista[0].ref.id },
    };
    const vistos = new Set([claveJugador(c.nombre)]);
    const turno = (inicio) => {
      if (inicio <= ahora) { if (!c.ultimoTurno || inicio > c.ultimoTurno) c.ultimoTurno = inicio; }
      else if (!c.proximoTurno || inicio < c.proximoTurno) c.proximoTurno = inicio;
    };
    for (const p of lista) {
      if (p.clave && !vistos.has(p.clave)) { vistos.add(p.clave); c.otrosNombres.push(String(p.nombre).trim()); }
      if (p.tipo === "fijo") {
        const f = p.ref;
        if (f.activo !== false && (!f.hasta || f.hasta >= hoy)) c.fijo = true;
        // Se cuentan las semanas que ya pasaron y se mira hasta 5 semanas adelante para el próximo.
        for (let d = f.desde || hoy; d <= sumarDias(hoy, 35); d = sumarDias(d, 1)) {
          const o = ocurrenciaFijo(f, d);
          if (!o) continue;
          const inicio = inicioFijo(d, o.desde);
          turno(inicio);
          if (inicio > ahora) break;
          c.turnos++;
        }
        continue;
      }
      const r = p.ref;
      if (r.canal === "admin") c.panel = true; else c.web = true;
      if (CUENTAN.has(r.estado)) { c.turnos++; turno(new Date(r.inicio).toISOString()); }
      else if (r.estado === "ausente") c.ausentes++;
      else if (r.estado === "cancelada") c.canceladas++;
      else if (SIN_PAGAR.has(r.estado)) c.sinPagar++;
    }
    return c;
  }).sort((a, b) => b.turnos - a.turnos || (a.ultimoPedido < b.ultimoPedido ? 1 : -1));
}
