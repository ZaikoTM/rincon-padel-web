/**
 * RINCÓN PÁDEL — servicios/cobrosClases.js
 * Cobro de las clases por alumno (tabla clase_cobros, solo admin). Una "clase" acá es
 * { reserva_id | fijo_id, fecha, nombre, inicio (minutos), alumno_id, grupo_id }.
 */
import { repo } from "../datos/index.js";
import { aISO, hoyAR, sumarDias, minutosDesde } from "../padel/tiempo.js";
import { ocurrenciaFijo } from "../padel/disponibilidad.js";
import { diaDeTurno } from "./turnos.js";
import { listarAlumnos, listarGrupos, listarMiembros, duenoDeFija, nombreAlumno, porNombre, sumarAlGrupo } from "./alumnos.js";
import { listarPreciosClases } from "./preciosClases.js";
import { INICIO_COBROS, cobroEnRango } from "../padel/periodos.js";
import { claveClase, esGrupoNinos, esInvitado, etiquetaTipo, falto, mesDe, precioPack, precioPara, siguenEnLaClase, tipoConMarca, tipoSinMarca } from "../padel/cobrosClases.js";
import { repartirMonto } from "../padel/pagos.js";

const TABLA = "clase_cobros";
const TANDA = 1000; // la base devuelve como mucho 1000 filas por pedido

export async function listarTodo(tabla, filtro = {}) {
  const filas = [];
  for (;;) {
    const tanda = await repo.listar(tabla, { ...filtro, ...(filas.length ? { gt: { id: filas.at(-1).id } } : {}), orden: "id", limite: TANDA });
    filas.push(...tanda);
    if (tanda.length < TANDA) return filas;
  }
}

export const cobrosEntre = (desde, hasta) => listarTodo(TABLA, { gte: { fecha: desde }, lte: { fecha: hasta } });
export const cobrosDeAlumno = (alumno_id) => listarTodo(TABLA, { eq: { alumno_id } });
export const cobrosDeGrupo = (grupo_id) => listarTodo(TABLA, { eq: { grupo_id } });
/** Los que cuentan en un período de Caja o Cobro de clases (ver INICIO_COBROS). */
export const cobrosPeriodo = async (r) => (await cobrosEntre(r.desde <= INICIO_COBROS ? mesDe(INICIO_COBROS) : r.desde, r.hasta)).filter((c) => cobroEnRango(c, r));
export const cobrosPendientes = async () => {
  const hoy = hoyAR();
  return (await listarTodo(TABLA, { eq: { cobrado: false }, lte: { fecha: hoy } })).filter((c) => cobroEnRango(c, { desde: INICIO_COBROS, hasta: hoy }));
};

export const claseDeReserva = (r) => {
  const fecha = diaDeTurno(r.inicio);
  return { reserva_id: r.id, fijo_id: null, fecha, nombre: r.nombre, inicio: minutosDesde(fecha, r.inicio), alumno_id: r.alumno_id || null, grupo_id: r.grupo_id || null };
};
export const claseDeFijo = (f, fecha, inicio) => ({ reserva_id: null, fijo_id: f.id, fecha, nombre: f.nombre, inicio, alumno_id: null, grupo_id: null });
export const claveDe = (clase) => claveClase({ ...clase, concepto: "clase" });

export const cobrosDeClase = (clase) => repo.listar(TABLA, { eq: clase.reserva_id ? { reserva_id: clase.reserva_id } : { fijo_id: clase.fijo_id, fecha: clase.fecha } });

/** Clases ya dadas entre dos fechas a las que todavía no se les anotó el cobro. */
export async function clasesSinRegistrar(desde, hasta, cobros) {
  const [reservas, fijos] = await Promise.all([
    listarTodo("reservas", { eq: { tipo: "clase" }, gte: { inicio: aISO(desde, 0) }, lt: { inicio: aISO(hasta, 1440 + 180) } }),
    repo.listar("turnos_fijos", { eq: { tipo: "clase", activo: true } }),
  ]);
  const ahora = new Date().toISOString(), hoy = hoyAR();
  const clases = reservas
    .filter((r) => ["confirmada", "jugada"].includes(r.estado) && new Date(r.inicio).toISOString() <= ahora)
    .map(claseDeReserva).filter((c) => c.fecha >= desde && c.fecha <= hasta);
  for (let f = desde; f <= hasta && f <= hoy; f = sumarDias(f, 1)) {
    for (const fijo of fijos) {
      const o = ocurrenciaFijo(fijo, f);
      if (o && new Date(aISO(f, o.desde)).toISOString() <= ahora) clases.push(claseDeFijo(fijo, f, o.desde));
    }
  }
  const registradas = new Set(cobros.map(claveClase));
  return clases.filter((c) => !registradas.has(claveDe(c))).sort((a, b) => b.fecha.localeCompare(a.fecha) || b.inicio - a.inicio);
}

/** Los cobros de la última vez que se dio una clase fija. Si le cambiaron el día o la hora, sigue con los que traía. */
async function ultimaDeFija(fijo_id) {
  const de = async (id) => { const l = await repo.listar(TABLA, { eq: { fijo_id: id }, orden: "fecha", desc: true, limite: 40 }); return l.filter((c) => c.fecha === l[0].fecha); };
  const ultima = await de(fijo_id);
  if (ultima.length) return ultima;
  const [esta] = await repo.listar("turnos_fijos", { eq: { id: fijo_id } });
  if (!esta) return [];
  const antes = (await repo.listar("turnos_fijos", { eq: { tipo: "clase", nombre: esta.nombre } }))
    .filter((f) => f.id !== esta.id && f.hasta && f.hasta < esta.desde).sort((a, b) => b.hasta.localeCompare(a.hasta))[0];
  return antes ? de(antes.id) : [];
}

/** Todo lo que necesita la ventana de cobro: lista de precios, alumnos y las filas guardadas (o las sugeridas). */
export async function prepararCobro(clase) {
  const [precios, alumnos, grupos, miembros, guardados, packs] = await Promise.all([
    listarPreciosClases(), listarAlumnos(), listarGrupos(), listarMiembros(), cobrosDeClase(clase),
    repo.listar(TABLA, { eq: { concepto: "pack", fecha: mesDe(clase.fecha) } }),
  ]);
  const conPack = new Set(packs.map((p) => p.alumno_id));
  // Una clase fija es del alumno o del grupo con el que se cargó.
  if (clase.fijo_id && !clase.alumno_id && !clase.grupo_id) clase = { ...clase, ...duenoDeFija(clase, alumnos, grupos) };
  const delGrupo = new Set(clase.grupo_id ? miembros.filter((m) => m.grupo_id === clase.grupo_id).map((m) => m.alumno_id) : []);
  const datos = { clase, precios, alumnos, conPack, guardados, delGrupo };
  if (guardados.length) {
    const g = guardados[0];
    const precio = precios.find((p) => p.id === g.precio_clase_id) || null;
    return { ...datos, precio, filas: guardados.map((c) => ({ ...c, falto: falto(c), invitado: clase.grupo_id ? !delGrupo.has(c.alumno_id) : esInvitado(c) })) };
  }

  // Sin cobro anotado se propone: el grupo como está hoy, o el alumno; en una clase fija, más los que vienen todas las semanas.
  const suGrupo = (id) => esGrupoNinos(grupos.find((g) => g.id === id));
  const ultimoDe = async (eq) => (await repo.listar(TABLA, { eq: { ...eq, concepto: "clase" }, orden: "fecha", desc: true, limite: 1 }))[0];
  let filas = [], ninos = false;
  if (clase.grupo_id) {
    filas = alumnos.filter((a) => delGrupo.has(a.id) && a.activo !== false).sort(porNombre).map((a) => ({ alumno_id: a.id, nombre: nombreAlumno(a) }));
    const ultimo = await ultimoDe({ grupo_id: clase.grupo_id });
    ninos = ultimo ? ultimo.categoria === "ninos" : suGrupo(clase.grupo_id);
  } else {
    const a = clase.alumno_id && alumnos.find((x) => x.id === clase.alumno_id), dueno = a ? { alumno_id: a.id, nombre: nombreAlumno(a) } : null;
    const ultima = clase.fijo_id ? await ultimaDeFija(clase.fijo_id) : [];
    filas = siguenEnLaClase(ultima, dueno);
    const ultimo = ultima[0] || (dueno && await ultimoDe({ alumno_id: dueno.alumno_id }));
    ninos = ultimo ? ultimo.categoria === "ninos" : !!dueno && miembros.some((m) => m.alumno_id === dueno.alumno_id && suGrupo(m.grupo_id));
  }
  if (!filas.length) filas = [{ alumno_id: null, nombre: "" }];
  const precio = precioPara(precios, { ninos, cantidad: filas.length });
  return {
    ...datos, precio,
    filas: filas.map((f) => {
      const pack = ninos && conPack.has(f.alumno_id);
      return { ...f, monto: pack ? 0 : precio?.precio || 0, con_pack: pack, cobrado: pack };
    }),
  };
}

const momento = (fila, antes) => (!fila.cobrado ? null : antes?.cobrado ? antes.cobrado_en : new Date().toISOString());

/**
 * Cómo pagó, para guardar. Las columnas van solo si hay algo que anotar o que limpiar:
 * así se puede seguir cobrando aunque falte correr el SQL que las crea.
 */
function columnasPago({ cobrado, monto, pagos, destino }, antes) {
  const reparto = cobrado ? repartirMonto(Number(monto) || 0, pagos) : {};
  const p = Object.keys(reparto).length ? reparto : null, d = p && destino ? destino : null;
  return { ...(p || antes?.pagos ? { pagos: p } : {}), ...(d || antes?.destino ? { destino: d } : {}) };
}

/** Guarda quiénes tomaron la clase, cuánto paga cada uno y quién ya pagó. */
export async function guardarCobroClase(clase, { precio, precios, filas, guardados }) {
  const ids = filas.map((f) => f.alumno_id).filter(Boolean);
  if (new Set(ids).size !== ids.length) throw new Error("Hay un alumno repetido en la clase.");
  const ref = guardados.find((g) => !falto(g)) || guardados[0] || {};
  // Si es un cobro viejo y ese precio ya no está en la lista, se conserva el tipo con el que se guardó.
  const comunes = {
    concepto: "clase", reserva_id: clase.reserva_id, fijo_id: clase.fijo_id, fecha: clase.fecha, grupo_id: clase.grupo_id || null,
    precio_clase_id: precio?.id || null, categoria: precio?.grupo || ref.categoria || "adultos", tipo: precio ? etiquetaTipo(precio, precios) : tipoSinMarca(ref.tipo),
  };
  const armar = (f, antes) => {
    const incluida = !f.falto && !!f.con_pack, sinPago = f.falto || incluida;
    return {
      ...comunes, tipo: tipoConMarca(comunes.tipo, f), alumno_id: f.alumno_id || null, nombre: f.nombre || "", con_pack: incluida, monto: sinPago ? 0 : f.monto,
      cobrado: sinPago || !!f.cobrado, cobrado_en: sinPago ? null : momento(f, antes),
      ...columnasPago(sinPago ? {} : f, antes),
    };
  };
  // El que marca "Pack" y todavía no lo tiene anotado este mes queda con el pack por cobrar.
  const mes = mesDe(clase.fecha);
  const packs = new Set((await repo.listar(TABLA, { eq: { concepto: "pack", fecha: mes } })).map((p) => p.alumno_id));
  let packsNuevos = 0;
  for (const f of filas) {
    if (f.falto || !f.con_pack || packs.has(f.alumno_id)) continue;
    await guardarPack({ alumno_id: f.alumno_id, nombre: f.nombre, mes, precios, cobrado: false });
    packsNuevos++;
  }
  // Primero se borra lo que salió (o cambió de alumno) para no chocar con "un alumno por clase".
  const previo = (f) => guardados.find((g) => g.id === f.id && (g.alumno_id || null) === (f.alumno_id || null));
  const siguen = new Set(filas.map((f) => previo(f)?.id).filter(Boolean));
  for (const g of guardados) if (!siguen.has(g.id)) await repo.borrar(TABLA, g.id);
  for (const f of filas) {
    const antes = previo(f);
    if (antes) await repo.actualizar(TABLA, antes.id, armar(f, antes));
    else await repo.insertar(TABLA, armar(f, guardados.find((g) => g.id === f.id)));
  }
  // El que se suma al grupo ya aparece solo en las próximas clases.
  for (const f of filas) if (f.sumar && clase.grupo_id && f.alumno_id) await sumarAlGrupo(clase.grupo_id, f.alumno_id);
  return { packsNuevos };
}

export async function borrarCobroClase(guardados) {
  for (const g of guardados) await repo.borrar(TABLA, g.id);
}

/** Marca un cobro como pagado con su forma de pago, la corrige, o lo vuelve a dejar sin cobrar (pago = null). */
export const marcarCobrado = (c, pago) => repo.actualizar(TABLA, c.id, {
  cobrado: !!pago, cobrado_en: pago ? momento({ cobrado: true }, c) : null, ...columnasPago({ ...pago, cobrado: !!pago, monto: c.monto }, c),
});
/** Cobra varios juntos con la misma forma de pago. */
export async function marcarVarios(cobros, pago) {
  for (const c of cobros) if (!c.cobrado) await marcarCobrado(c, pago);
}

/** Pack mensual de niños: una fila por alumno y mes, con el precio de la lista. */
export async function guardarPack({ alumno_id, nombre, mes, precios, monto = null, cobrado, pago = null }) {
  const p = precioPack(precios);
  if (monto === null && !p) throw new Error("No hay un pack mensual en la lista de precios. Cargalo en Panel → Clases → Precios.");
  const ya = await repo.listar(TABLA, { eq: { concepto: "pack", alumno_id, fecha: mesDe(mes) } });
  if (ya.length) throw new Error("Ese alumno ya tiene el pack de ese mes.");
  return repo.insertar(TABLA, {
    concepto: "pack", reserva_id: null, fijo_id: null, fecha: mesDe(mes), grupo_id: null, alumno_id, nombre, precio_clase_id: p?.id || null, categoria: "ninos",
    tipo: p?.nombre || "Pack mensual", monto: monto ?? p.precio, con_pack: false, cobrado: !!cobrado, cobrado_en: cobrado ? new Date().toISOString() : null,
    ...columnasPago({ ...pago, cobrado, monto: monto ?? p.precio }),
  });
}

/** Borra un pack, salvo que ya haya clases anotadas como incluidas en él. */
export async function borrarPack(pack) {
  const usadas = (await cobrosDeAlumno(pack.alumno_id)).filter((c) => c.con_pack && mesDe(c.fecha) === pack.fecha);
  if (usadas.length) throw new Error(`Este pack ya cubre ${usadas.length} clase${usadas.length === 1 ? "" : "s"}. Primero sacale el pack en ${usadas.length === 1 ? "esa clase" : "esas clases"}.`);
  await repo.borrar(TABLA, pack.id);
}
