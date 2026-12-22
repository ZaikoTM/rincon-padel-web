/**
 * RINCÓN PÁDEL — padel/consumos.js
 * Reglas puras de los consumos de la cantina: cuánto suma una cuenta, cómo se divide y quién debe.
 *
 * Una cuenta tiene personas [{ id, nombre, celular }], ítems y pagos. Cada ítem se divide entre las
 * personas de `para`; si está vacío, entre todas. Los pagos sin `persona` son de la cuenta entera.
 */
import { claveJugador } from "./ranking.js";
import { FORMAS_PAGO } from "./pagos.js";

const num = (x) => Number(x) || 0;
const suma = (lista, fn) => lista.reduce((s, x) => s + fn(x), 0);

/** Precio de `cantidad` unidades, con la promo aplicada todas las veces que entre (6 empanadas = media docena). */
export function precioDe(p, cantidad) {
  const n = num(p.promo_cantidad);
  const packs = n > 1 && p.promo_precio != null ? Math.floor(cantidad / n) : 0;
  return packs * num(p.promo_precio) + (cantidad - packs * n) * num(p.precio);
}

/** Reparte un entero en proporción a los pesos. Siempre suma exacto: lo que sobra va a los que más les faltaba. */
export function repartir(total, pesos) {
  const base = suma(pesos, num);
  if (!base || !total) return pesos.map(() => 0);
  const exacto = pesos.map((p) => (total * num(p)) / base);
  const r = exacto.map((x) => Math.floor(x + 1e-9));
  const orden = exacto.map((x, i) => [x - r[i], i]).sort((a, b) => b[0] - a[0] || a[1] - b[1]);
  for (let falta = total - suma(r, num), k = 0; falta > 0; falta--, k++) r[orden[k % orden.length][1]]++;
  return r;
}

/** Los ítems con su `importe`. La promo junta los sabores del mismo producto y el descuento se reparte entre ellos. */
export function conImportes(items) {
  const grupos = new Map();
  for (const i of items) {
    const k = [i.producto_id || i.nombre, i.precio, i.promo_cantidad, i.promo_precio].join("|");
    if (!grupos.has(k)) grupos.set(k, []);
    grupos.get(k).push(i);
  }
  const importe = new Map();
  for (const g of grupos.values()) {
    const cant = g.map((i) => num(i.cantidad));
    repartir(precioDe(g[0], suma(cant, num)), cant).forEach((x, k) => importe.set(g[k].id, x));
  }
  return items.map((i) => ({ ...i, importe: importe.get(i.id) }));
}

/** Entre quiénes se divide un ítem (los que ya no están en la cuenta no cuentan). */
export function quienesPagan(item, personas) {
  const elegidas = personas.filter((p) => (item.para || []).includes(p.id));
  return elegidas.length ? elegidas : personas;
}

/**
 * Estado completo de una cuenta.
 * `toca` es lo que consumió cada uno y `debe` lo que le falta. Lo que se debe entre todos siempre suma `falta`:
 * si alguien pagó de más (o alguien pagó por la mesa), baja en proporción lo que deben los demás.
 */
export function resumirCuenta(cuenta, items, pagos) {
  const lista = conImportes(items);
  const personas = cuenta.personas || [];
  const total = suma(lista, (i) => i.importe), pagado = suma(pagos, (p) => num(p.monto));
  const falta = Math.max(0, total - pagado);
  const exacto = new Map(personas.map((p) => [p.id, 0]));
  if (personas.length) for (const i of lista) {
    const entre = quienesPagan(i, personas);
    for (const p of entre) exacto.set(p.id, exacto.get(p.id) + i.importe / entre.length);
  }
  const toca = repartir(total, personas.map((p) => exacto.get(p.id)));
  const puso = personas.map((p) => suma(pagos.filter((x) => x.persona === p.id), (x) => num(x.monto)));
  const debe = repartir(falta, toca.map((t, i) => Math.max(0, t - puso[i])));
  return {
    items: lista, total, pagado, falta, deMas: Math.max(0, pagado - total),
    personas: personas.map((p, i) => ({ ...p, toca: toca[i], pagado: puso[i], debe: debe[i] })),
  };
}

/** Une cada cuenta con sus ítems y sus pagos. */
export function armarCuentas({ consumos, items, pagos }) {
  const juntar = (filas) => { const m = new Map(); for (const f of filas) (m.get(f.consumo_id) || m.set(f.consumo_id, []).get(f.consumo_id)).push(f); return m; };
  const porItem = juntar(items), porPago = juntar(pagos);
  const viejo = (a, b) => String(a.creado_en || "9").localeCompare(String(b.creado_en || "9"));
  return consumos.map((c) => {
    const is = (porItem.get(c.id) || []).sort(viejo), ps = (porPago.get(c.id) || []).sort(viejo);
    return { ...c, ...resumirCuenta(c, is, ps), pagos: ps, sinSubir: [c, ...is, ...ps].some((x) => x._pendiente) };
  });
}

/** "Jugador 3" es un lugar en la mesa, no una persona con nombre. */
export const esGenerico = (nombre) => !String(nombre || "").trim() || /^jugador \d+$/i.test(String(nombre).trim());

/** Deja la cuenta dividida entre `n`: agrega "Jugador N" o saca los últimos lugares sin nombre y sin pagos. */
export function ajustarPersonas(cuenta, n, pagos, nuevoId) {
  let personas = [...(cuenta.personas || [])];
  if (!personas.length && n > 0) personas.push({ id: nuevoId(), nombre: cuenta.nombre || "Jugador 1", celular: cuenta.celular || null });
  while (personas.length < n) {
    let k = personas.length + 1;
    while (personas.some((p) => p.nombre === `Jugador ${k}`)) k++;
    personas.push({ id: nuevoId(), nombre: `Jugador ${k}`, celular: null });
  }
  const pago = new Set(pagos.map((p) => p.persona));
  while (personas.length > n) {
    let i = personas.findLastIndex((p) => esGenerico(p.nombre) && !pago.has(p.id));
    if (i < 0) i = personas.findLastIndex((p) => !pago.has(p.id));
    if (i < 0) break; // todos pagaron algo: no se saca a nadie
    personas.splice(i, 1);
  }
  return personas;
}

/**
 * Suma a la cuenta a quien pidió algo. Ocupa un lugar sin nombre si queda uno libre ("Jugador 3" pasa a ser Fede).
 * Si la cuenta todavía no estaba dividida, primero se arman `lugares`: así lo que es de todos no le queda solo a uno.
 * Devuelve { personas, id }.
 */
export function sumarPersona(cuenta, { nombre, celular = null }, { lugares = 2, nuevoId }) {
  const clave = claveJugador(nombre);
  const ya = (cuenta.personas || []).find((p) => claveJugador(p.nombre) === clave);
  if (ya) return { personas: cuenta.personas, id: ya.id };
  const personas = cuenta.personas?.length ? [...cuenta.personas] : ajustarPersonas(cuenta, lugares, [], nuevoId);
  const propia = personas.find((p) => claveJugador(p.nombre) === clave);
  if (propia) return { personas, id: propia.id };
  const ocupados = new Set([...(cuenta.pagos || []).map((p) => p.persona), ...(cuenta.items || []).flatMap((i) => i.para || [])]);
  const k = personas.findIndex((p) => esGenerico(p.nombre) && !ocupados.has(p.id));
  if (k >= 0) { personas[k] = { ...personas[k], nombre, celular }; return { personas, id: personas[k].id }; }
  const id = nuevoId();
  return { personas: [...personas, { id, nombre, celular }], id };
}

/** Junta lo que debe cada persona en todas las cuentas. Los lugares sin nombre van juntos, como "Mesa de" quien reservó. */
export function deudasPorPersona(cuentas) {
  const celDe = new Map(); // nombre → celular, si alguna vez se anotó con celular
  const partes = [];
  for (const c of cuentas) {
    if (!c.falta) continue;
    const gente = c.personas.length ? c.personas.filter((p) => p.debe > 0) : [{ id: null, nombre: c.nombre, celular: c.celular, debe: c.falta }];
    for (const p of gente) {
      const generico = esGenerico(p.nombre);
      const mesa = generico && p.id;
      const nombre = generico ? `${mesa ? "Mesa de " : ""}${c.nombre || "sin nombre"}` : p.nombre.trim();
      const celular = p.celular || (mesa || claveJugador(nombre) === claveJugador(c.nombre) ? c.celular : null) || null;
      if (celular) celDe.set(claveJugador(nombre), celular);
      partes.push({ cuenta: c, persona: p.id, nombre, celular, lugar: mesa ? p.nombre : null, debe: p.debe });
    }
  }
  const mapa = new Map();
  for (const p of partes) {
    const k = claveJugador(p.nombre) || p.cuenta.id;
    if (!mapa.has(k)) mapa.set(k, { clave: k, nombre: p.nombre, celular: celDe.get(k) || null, debe: 0, partes: [] });
    const d = mapa.get(k);
    d.debe += p.debe;
    d.partes.push(p);
  }
  return [...mapa.values()].sort((a, b) => b.debe - a.debe || a.nombre.localeCompare(b.nombre, "es"));
}

/**
 * Todo lo que pasó, renglón por renglón, de lo más nuevo a lo más viejo: cada consumo y cada pago
 * con quién, cómo y cuándo.
 */
export function movimientos(cuentas) {
  const filas = [];
  for (const c of cuentas) {
    const nombreDe = (id) => c.personas.find((p) => p.id === id)?.nombre;
    for (const i of c.items) {
      const entre = c.personas.length ? quienesPagan(i, c.personas) : [];
      const quien = !entre.length || entre.length === c.personas.length ? c.nombre : entre.map((p) => p.nombre).join(", ");
      filas.push({ tipo: "consumo", cuenta: c, en: i.creado_en, quien: quien || "Sin nombre", que: `${i.cantidad} ${i.nombre}${i.sabor ? ` · ${i.sabor}` : ""}`, categoria: i.categoria, cantidad: num(i.cantidad), forma: null, monto: i.importe });
    }
    for (const p of c.pagos) filas.push({ tipo: "pago", cuenta: c, en: p.creado_en, quien: nombreDe(p.persona) || p.nombre || c.nombre || "Sin nombre", que: "Pago", forma: p.forma, destino: p.destino || null, monto: num(p.monto) });
  }
  return filas.sort((a, b) => new Date(b.en || 0) - new Date(a.en || 0));
}

/** Cómo está una cuenta: pagada, con una parte paga, anotada para pagar después o sin pagar. */
export const ESTADOS_CUENTA = [["sin_pagar", "Sin pagar"], ["despues", "Paga después"], ["parcial", "Pagó una parte"], ["pagada", "Pagado"]];
export const estadoCuenta = (c) => (!c.falta ? "pagada" : c.pagado > 0 ? "parcial" : c.paga_despues ? "despues" : "sin_pagar");

/** Cuentas que cumplen el filtro, de la más nueva a la más vieja: { estado, tipo, forma, destino, buscar }; vacío = todas. */
export function filtrarPedidos(cuentas, { estado = "", tipo = "", forma = "", destino = "", buscar = "" } = {}, textoDe = () => "") {
  const plano = (t) => String(t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const palabras = plano(buscar).split(/\s+/).filter(Boolean);
  const ultimo = (c) => String(c.items.at(-1)?.creado_en || c.creado_en || c.fecha);
  return cuentas.filter((c) => {
    if (!c.items.length && !c.pagado) return false;
    if (estado && estadoCuenta(c) !== estado) return false;
    if (tipo && c.tipo !== tipo) return false;
    // El método y a quién se transfirió tienen que ser del mismo pago.
    if ((forma || destino) && !c.pagos.some((p) => (!forma || p.forma === forma) && (!destino || p.destino === destino))) return false;
    const texto = plano([c.nombre, textoDe(c), ...c.personas.map((p) => p.nombre), ...c.items.map((i) => `${i.nombre} ${i.sabor || ""}`), ...c.pagos.map((p) => `${p.nombre} ${p.destino || ""}`)].join(" "));
    return palabras.every((x) => texto.includes(x));
  }).sort((a, b) => b.fecha.localeCompare(a.fecha) || ultimo(b).localeCompare(ultimo(a)));
}

/** Los productos más pedidos primero. Si todavía hay pocos, completa con el orden de la lista. */
export function masPedidos(menu, items, cuantos = 9) {
  const veces = new Map();
  for (const i of items) if (i.producto_id) veces.set(i.producto_id, (veces.get(i.producto_id) || 0) + num(i.cantidad));
  const orden = menu.map((p, k) => [p, veces.get(p.id) || 0, k]).sort((a, b) => b[1] - a[1] || a[2] - b[2]);
  return orden.slice(0, cuantos).map(([p]) => p);
}

/** Totales de varias cuentas para la Caja y los informes. */
export function totalesCantina(cuentas) {
  const formas = new Map(), productos = new Map();
  for (const c of cuentas) {
    for (const p of c.pagos) formas.set(p.forma, (formas.get(p.forma) || 0) + num(p.monto));
    for (const i of c.items) {
      const k = i.nombre + (i.sabor ? ` · ${i.sabor}` : "");
      const x = productos.get(k) || { nombre: k, categoria: i.categoria, cantidad: 0, monto: 0 };
      x.cantidad += num(i.cantidad); x.monto += i.importe;
      productos.set(k, x);
    }
  }
  return {
    cantidad: cuentas.filter((c) => c.items.length).length,
    vendido: suma(cuentas, (c) => c.total), cobrado: suma(cuentas, (c) => c.pagado), pendiente: suma(cuentas, (c) => c.falta),
    formas: FORMAS_PAGO.filter((f) => formas.get(f.id)).map((f) => ({ id: f.id, texto: f.texto, monto: formas.get(f.id) })),
    categorias: ["bebida", "comida", "snack", "deporte"].map((k) => ({ id: k, monto: suma([...productos.values()].filter((p) => p.categoria === k), (p) => p.monto) })).filter((k) => k.monto),
    productos: [...productos.values()].sort((a, b) => b.cantidad - a.cantidad || b.monto - a.monto),
  };
}

/**
 * Cuánto gastó cada turno: cancha + cantina.
 * @param turnos [{ clave, fecha, hora, nombre, celular, cancha, fijo }] (`clave` es el id de la cuenta de ese turno)
 */
export function gastoPorTurno(turnos, cuentas) {
  const cuenta = new Map(cuentas.filter((c) => c.tipo === "turno").map((c) => [c.id, c]));
  const filas = turnos.map((t) => { const c = cuenta.get(t.clave); cuenta.delete(t.clave); return { ...t, cantina: c?.total || 0, total: t.cancha + (c?.total || 0) }; });
  // Consumos de turnos que ya no figuran (eliminados): la cantina se vendió igual.
  for (const c of cuenta.values()) if (c.total) filas.push({ clave: c.id, fecha: c.fecha, hora: c.hora, nombre: c.nombre, celular: c.celular, cancha: 0, cantina: c.total, total: c.total });
  return filas.sort((a, b) => b.fecha.localeCompare(a.fecha) || num(b.hora) - num(a.hora));
}

/** Cuánto gastó cada cliente: sus turnos (a nombre de quien reservó) más lo que consumió suelto o en torneos. */
export function gastoPorCliente(filasTurno, cuentas) {
  const sueltas = cuentas.filter((c) => c.tipo !== "turno" && c.total).map((c) => ({ nombre: c.nombre, celular: c.celular, cancha: 0, cantina: c.total, total: c.total, suelta: true }));
  const mapa = new Map();
  for (const f of [...filasTurno, ...sueltas]) {
    const k = claveJugador(f.nombre) || "sin nombre";
    const x = mapa.get(k) || { clave: k, nombre: f.nombre || "Sin nombre", turnos: 0, cancha: 0, cantina: 0, total: 0 };
    if (!f.suelta) x.turnos++;
    x.cancha += f.cancha; x.cantina += f.cantina; x.total += f.total;
    mapa.set(k, x);
  }
  return [...mapa.values()].sort((a, b) => b.total - a.total || a.nombre.localeCompare(b.nombre, "es"));
}

/** Id de la cuenta de un turno fijo en una fecha: sale de los dos datos, así es siempre el mismo. */
export function idCuentaFijo(fijoId, fecha) {
  const cola = (parseInt(fijoId.slice(-8), 16) ^ Number(fecha.replaceAll("-", ""))) >>> 0;
  return fijoId.slice(0, -8) + cola.toString(16).padStart(8, "0");
}
