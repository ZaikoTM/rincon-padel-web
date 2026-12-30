/**
 * RINCÓN PÁDEL — componentes/cobroClase.js
 * Cobro de una clase (solo admin): ventana para elegir el tipo de clase, quiénes vinieron y quién pagó,
 * más los bloques de cobros que se muestran en la Agenda y en la ficha del alumno o del grupo.
 */
import * as S from "../servicios/cobrosClases.js";
import { guardarAlumno, listarAlumnos, nombreAlumno } from "../servicios/alumnos.js";
import { listarPreciosClases } from "../servicios/preciosClases.js";
import { avatarAlumno, pintarFotos } from "./fotoAlumno.js";
import { claveClase, estadoCobro, esPack, etiquetaTipo, falto, mesDe, personasDe, precioPack, precioPara, textoPago, tipoSinMarca, totales } from "../padel/cobrosClases.js";
import { pedirPagoClase } from "./elegirPago.js";
import { etiquetaDia, formatoPesos, hoyAR, minutosAHora } from "../padel/tiempo.js";
import { escapar, modal, conBoton, toast, confirmar } from "../ui.js";

const nombreMes = (fecha) => new Date(fecha + "T12:00:00Z").toLocaleDateString("es-AR", { month: "long", year: "numeric", timeZone: "UTC" });
const soloNumero = (v) => Math.max(0, Math.round(Number(String(v).replace(/[^\d]/g, "")) || 0));

/** Botón con el estado del cobro ("Sin cobrar", "Falta $…", "Cobrada"). `atributo` es lo que abre la ventana en esa pantalla. */
export function botonEstadoCobro(cobros, fecha, atributo) {
  const e = estadoCobro(cobros, fecha);
  return `<button type="button" class="btn btn--chico btn-cobro btn-cobro--${e.id}" ${atributo} aria-label="Estado del cobro: ${e.texto}">${e.id === "cobrada" ? "✓ " : ""}${e.texto}</button>`;
}

/** Etiquetas de una clase: tipo, cobrado y lo que falta. */
export function resumenCobroClase(cobros) {
  if (!cobros.length) return `<span class="ag-plata">Cobro sin anotar</span>`;
  const { cobrado, pendiente } = totales(cobros);
  const conPack = cobros.filter((c) => c.con_pack).length;
  const vinieron = cobros.filter((c) => !falto(c)), faltaron = cobros.filter(falto);
  return `${vinieron.length ? `<span>${escapar(tipoSinMarca(vinieron[0].tipo))}${vinieron.length > 1 ? ` · ${vinieron.length} alumnos` : ""}</span>` : ""}
    ${faltaron.length ? `<span>${faltaron.length > 1 ? "Faltaron" : "Faltó"} ${escapar(faltaron.map((c) => c.nombre || "sin nombre").join(", "))}</span>` : ""}
    ${conPack ? `<span class="ag-plata ag-plata--ok">${conPack} con pack ✓</span>` : ""}
    ${cobrado ? `<span class="ag-plata ag-plata--ok">Cobrado ${formatoPesos(cobrado)} ✓</span>` : ""}
    ${pendiente ? `<span class="ag-plata ag-plata--cobrar">Falta ${formatoPesos(pendiente)}</span>` : ""}
    ${cobros.some((c) => c._pendiente) ? `<span class="estado estado--sin-subir">⏳ Sin subir</span>` : ""}`;
}

/** Ventana "Cobro de la clase". */
export async function abrirCobroClase(clase, alGuardar = () => {}) {
  let datos;
  try { datos = await S.prepararCobro(clase); } catch (e) {
    console.warn("[cobros]", e);
    const { mensajeAmigable } = await import("../errores.js");
    return toast(mensajeAmigable(e), "error", 6000);
  }
  const { precios, alumnos, conPack, guardados, delGrupo } = datos;
  clase = datos.clase;
  // En un grupo o una clase fija, al que se suma se le elige si viene solo esta vez o queda.
  const seRepite = !!(clase.grupo_id || clase.fijo_id);
  const esDeSiempre = (f) => !!f.alumno_id && (f.alumno_id === clase.alumno_id || delGrupo.has(f.alumno_id));
  const tipos = precios.filter((p) => !esPack(p));
  const estado = { precio: datos.precio, filas: datos.filas.map((f) => ({ ...f, otro: !f.alumno_id && !!f.nombre, crear: false })) };
  const esNinos = () => (estado.precio ? estado.precio.grupo === "ninos" : guardados[0]?.categoria === "ninos");
  const m = modal({
    titulo: "Cobro de la clase",
    contenido: `<form class="form carga-clases" id="f-cobro">
      <p class="texto-suave" style="margin:0"><b>${escapar(clase.nombre)}</b><br>${escapar(etiquetaDia(clase.fecha, true))}, ${minutosAHora(clase.inicio)}</p>
      <div class="campo"><label>Tipo de clase <small class="texto-suave">(precio por alumno)</small></label><div class="cob-tipos" id="co-tipos"></div></div>
      <div class="campo"><label>Alumnos <small class="texto-suave">(si no vino, tocá "Faltó" y no se le cobra)</small></label><div class="cob-filas" id="co-filas"></div>
        <button type="button" class="btn btn--fantasma btn--chico" id="co-agregar">+ Agregar alumno o invitado</button></div>
      <div class="carga-clases__pie"><div class="cob-total" id="co-total"></div>
        <button class="btn btn--primario btn--bloque btn--grande" type="submit">Guardar</button>
        ${guardados.length ? `<button type="button" class="enlace-suave" id="co-borrar">Borrar este cobro</button>` : ""}</div>
    </form>`,
  });
  const $m = (sel) => m.nodo.querySelector(sel);

  const ponerPrecio = (f) => { f.monto = f.con_pack || f.falto ? 0 : estado.precio?.precio ?? f.monto ?? 0; };
  const revisarPack = (f) => {
    if (f.falto) return;
    const antes = !!f.con_pack;
    f.con_pack = esNinos() && conPack.has(f.alumno_id);
    if (f.con_pack) f.cobrado = true; else if (antes) f.cobrado = false;
    ponerPrecio(f);
  };
  const vacia = () => ({ alumno_id: null, nombre: "", otro: false, crear: false, con_pack: false, cobrado: false, falto: false, invitado: seRepite, monto: estado.precio?.precio || 0 });

  const pintarTotal = () => {
    const total = estado.filas.reduce((t, f) => t + (f.con_pack || f.falto ? 0 : Number(f.monto) || 0), 0);
    const cobrado = estado.filas.reduce((t, f) => t + (!f.con_pack && !f.falto && f.cobrado ? Number(f.monto) || 0 : 0), 0);
    $m("#co-total").innerHTML = `<span>Total <b>${formatoPesos(total)}</b></span><span class="ag-plata ag-plata--ok">Cobrado ${formatoPesos(cobrado)}</span>${total > cobrado ? `<span class="ag-plata ag-plata--cobrar">Falta ${formatoPesos(total - cobrado)}</span>` : ""}`;
  };
  const pintar = () => {
    $m("#co-tipos").innerHTML = tipos.map((p) => `<button type="button" class="cob-tipo" data-tipo="${p.id}" aria-pressed="${p.id === estado.precio?.id}"><b>${escapar(etiquetaTipo(p, precios))}</b><span>${formatoPesos(p.precio)}${p.grupo === "adultos" && personasDe(p) > 1 ? " c/u" : ""}</span></button>`).join("")
      || `<p class="texto-suave" style="margin:0">No hay precios cargados. Sumalos en Panel → Clases → Precios.</p>`;
    const usados = new Set(estado.filas.map((f) => f.alumno_id));
    $m("#co-filas").innerHTML = estado.filas.map((f, i) => {
      const quien = f.alumno_id
        ? `<span class="cob-fila__con-foto">${avatarAlumno(alumnos.find((a) => a.id === f.alumno_id), f.nombre, { clase: "al-avatar--chico" })}<b class="cob-fila__nombre">${escapar(f.nombre)}</b></span>`
        : `<select data-quien="${i}" aria-label="Alumno"><option value="">Elegí el alumno…</option><option value="otro" ${f.otro ? "selected" : ""}>✏️ Escribir nombre</option>
            ${alumnos.filter((a) => a.activo !== false && !usados.has(a.id)).map((a) => `<option value="${a.id}">${escapar(nombreAlumno(a))}</option>`).join("")}</select>
          ${f.otro ? `<input data-nombre="${i}" placeholder="Apellido y nombre" aria-label="Apellido y nombre" autocomplete="off" value="${escapar(f.nombre)}">
            <label class="cob-fila__crear"><input type="checkbox" data-crear="${i}" ${f.crear ? "checked" : ""}> Crearle la ficha en Alumnos</label>` : ""}`;
      return `<div class="cob-fila${f.falto ? " cob-fila--falto" : ""}"><div class="cob-fila__quien">${quien}</div>
        <span class="cob-fila__acc"><button type="button" class="cob-pago cob-pago--falto" data-falto="${i}" aria-pressed="${!!f.falto}">Faltó</button><button type="button" class="cob-fila__quitar" data-quitar="${i}" aria-label="Sacar de la clase">✕</button></span>
        <div class="cob-fila__pago">
          ${f.falto ? `<span class="texto-suave">No se le cobra</span>` : f.con_pack ? `<span class="cob-fila__pack">Incluida en el pack</span>` : `<label class="cob-monto">$<input data-monto="${i}" inputmode="numeric" aria-label="Monto" value="${Number(f.monto).toLocaleString("es-AR")}"></label>
            <button type="button" class="cob-pago" data-pago="${i}" aria-pressed="${!!f.cobrado}">${f.cobrado ? "✓ Cobrada" : "Sin cobrar"}</button>${textoPago(f) ? `<button type="button" class="enlace-suave" data-pago="${i}">${escapar(textoPago(f))}</button>` : ""}`}
          ${esNinos() && !f.falto && f.alumno_id && precioPack(precios) ? `<button type="button" class="cob-pago" data-pack="${i}" aria-pressed="${!!f.con_pack}">Pack</button>` : ""}
        </div>
        ${seRepite && !f.falto && !esDeSiempre(f) ? `<div class="cob-fila__sigue" role="group" aria-label="¿Viene siempre?"><button type="button" data-sigue="${i}" data-v="" aria-pressed="${!!f.invitado}">Solo esta vez</button><button type="button" data-sigue="${i}" data-v="1" aria-pressed="${!f.invitado}">${clase.grupo_id ? "Sumar al grupo" : "Todas las semanas"}</button></div>` : ""}</div>`;
    }).join("");
    pintarFotos($m("#co-filas"));
    pintarTotal();
  };

  $m("#co-tipos").onclick = (e) => {
    const b = e.target.closest("[data-tipo]");
    if (!b) return;
    estado.precio = tipos.find((p) => p.id === b.dataset.tipo);
    // "2 personas" muestra dos lugares; al bajar, se sacan los lugares que quedaron vacíos.
    const n = estado.precio.grupo === "ninos" ? 1 : personasDe(estado.precio) || 1;
    while (estado.filas.length > n) {
      const i = estado.filas.findLastIndex((f) => !f.alumno_id && !f.nombre);
      if (i < 0) break;
      estado.filas.splice(i, 1);
    }
    while (estado.filas.length < n) estado.filas.push(vacia());
    estado.filas.forEach(revisarPack);
    pintar();
  };
  $m("#co-agregar").onclick = () => {
    estado.filas.push(vacia());
    if (!esNinos()) { estado.precio = precioPara(precios, { cantidad: estado.filas.filter((f) => !f.falto).length }) || estado.precio; estado.filas.forEach(ponerPrecio); }
    pintar();
  };
  const filas = $m("#co-filas");
  filas.onclick = async (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    const d = b.dataset;
    if (d.quitar) { estado.filas.splice(Number(d.quitar), 1); if (!estado.filas.length) estado.filas.push(vacia()); }
    else if (d.sigue) {
      const f = estado.filas[d.sigue];
      f.invitado = !d.v; f.sumar = !!d.v && !!clase.grupo_id;
      if (f.sumar && f.otro) f.crear = true; // al grupo se suma con su ficha
    }
    else if (d.falto) {
      const f = estado.filas[d.falto];
      if (!f.falto && f.cobrado && !f.con_pack && Number(f.monto) && !(await confirmar(`${f.nombre || "Este alumno"} figura con la clase cobrada. Si faltó, ese cobro se saca. ¿Seguir?`, { si: "Marcar que faltó" }))) return;
      f.falto = !f.falto;
      Object.assign(f, { con_pack: false, cobrado: false, pagos: null, destino: null });
      if (f.falto) f.monto = 0; else { ponerPrecio(f); revisarPack(f); }
    }
    else if (d.pago) {
      const f = estado.filas[d.pago];
      const pago = await pedirPagoClase({ monto: Number(f.monto) || 0, quien: f.nombre, pagos: f.pagos, corrige: !!f.cobrado });
      if (!pago) return;
      if (pago === "sin_cobrar") Object.assign(f, { cobrado: false, pagos: null, destino: null });
      else Object.assign(f, { cobrado: true, ...pago });
    }
    else if (d.pack) { const f = estado.filas[d.pack]; f.con_pack = !f.con_pack; f.cobrado = f.con_pack; ponerPrecio(f); }
    pintar();
  };
  filas.oninput = (e) => {
    const d = e.target.dataset;
    if (d.monto) { estado.filas[d.monto].monto = soloNumero(e.target.value); pintarTotal(); }
    if (d.nombre) estado.filas[d.nombre].nombre = e.target.value;
  };
  filas.onchange = (e) => {
    const d = e.target.dataset;
    if (d.crear) { const f = estado.filas[d.crear]; f.crear = e.target.checked; if (!f.crear && f.sumar) { f.sumar = false; f.invitado = true; pintar(); } }
    if (!d.quien) { if (d.monto) pintar(); return; }
    const f = estado.filas[d.quien], v = e.target.value;
    f.otro = v === "otro";
    if (v && !f.otro) { f.alumno_id = v; f.nombre = nombreAlumno(alumnos.find((a) => a.id === v)); if (esNinos()) revisarPack(f); }
    pintar();
    if (f.otro) filas.querySelector(`[data-nombre="${d.quien}"]`).focus();
  };
  $m("#f-cobro").onsubmit = (e) => {
    e.preventDefault();
    if (!estado.precio && !guardados.length) return toast("Elegí el tipo de clase.", "error");
    if (estado.filas.some((f) => f.crear && f.otro && !f.nombre.trim())) return toast("Escribí el nombre para crearle la ficha.", "error");
    if (estado.filas.some((f) => f.sumar && !f.alumno_id && !f.nombre.trim())) return toast("Elegí el alumno que sumás al grupo.", "error");
    conBoton(e.submitter, async () => {
      for (const f of estado.filas) {
        f.nombre = f.nombre.trim();
        if (!f.otro || !f.crear || f.alumno_id) continue;
        // En la web los nombres van "Apellido Nombre".
        const [apellido, ...nombre] = f.nombre.split(/\s+/);
        const a = await guardarAlumno(nombre.length ? { apellido, nombre: nombre.join(" ") } : { nombre: apellido });
        Object.assign(f, { alumno_id: a.id, nombre: nombreAlumno(a), otro: false });
      }
      const { packsNuevos } = await S.guardarCobroClase(clase, { ...estado, precios, guardados });
      m.cerrar();
      toast(packsNuevos ? `Cobro guardado. ${packsNuevos === 1 ? "Quedó 1 pack" : `Quedaron ${packsNuevos} packs`} del mes por cobrar.` : "Cobro guardado.");
      alGuardar();
    });
  };
  if ($m("#co-borrar")) $m("#co-borrar").onclick = async (e) => {
    const b = e.currentTarget;
    if (!(await confirmar("¿Borrar el cobro de esta clase? La clase no se elimina, pero se pierde lo que anotaste de quién pagó.", { si: "Borrar", peligro: true }))) return;
    conBoton(b, async () => { await S.borrarCobroClase(guardados); m.cerrar(); toast("Cobro borrado."); alGuardar(); });
  };
  pintar();
}

/** Ventana "Pack mensual". Sin alumno, se elige de la lista. */
export async function abrirPack(alumno, alGuardar = () => {}) {
  const [precios, alumnos] = await Promise.all([listarPreciosClases(), alumno ? [] : listarAlumnos()]);
  const p = precioPack(precios);
  const m = modal({
    titulo: "Pack mensual",
    contenido: `<form class="form" id="f-pack">
      ${alumno ? `<p style="margin:0"><b>${escapar(nombreAlumno(alumno))}</b></p>` : `<div class="campo"><label for="pk-al">Alumno</label><select id="pk-al" name="alumno" required><option value="">Elegí el alumno…</option>${alumnos.filter((a) => a.activo !== false).map((a) => `<option value="${a.id}">${escapar(nombreAlumno(a))}</option>`).join("")}</select></div>`}
      <div class="fila-2"><div class="campo"><label for="pk-mes">Mes</label><input id="pk-mes" type="month" name="mes" required value="${hoyAR().slice(0, 7)}"></div>
        <div class="campo"><label for="pk-monto">Precio ($)</label><input id="pk-monto" name="monto" inputmode="numeric" required value="${p ? p.precio.toLocaleString("es-AR") : ""}"></div></div>
      ${p?.detalle ? `<p class="texto-suave" style="margin:0">${escapar(p.detalle)}. Las clases de ese mes le figuran incluidas.</p>` : ""}
      <label style="display:flex;gap:8px;align-items:center"><input type="checkbox" name="cobrado" checked> Ya lo pagó</label>
      <button class="btn btn--primario btn--bloque" type="submit">Guardar pack</button></form>`,
  });
  const f = m.nodo.querySelector("#f-pack");
  f.onsubmit = async (e) => {
    e.preventDefault();
    const boton = e.submitter || f.querySelector("[type=submit]");
    const a = alumno || alumnos.find((x) => x.id === f.alumno.value);
    const monto = soloNumero(f.monto.value);
    const pago = f.cobrado.checked ? await pedirPagoClase({ monto, quien: nombreAlumno(a) }) : null;
    if (pago === undefined) return;
    conBoton(boton, async () => {
      await S.guardarPack({ pago, alumno_id: a.id, nombre: nombreAlumno(a), mes: f.mes.value + "-01", precios, monto, cobrado: f.cobrado.checked });
      m.cerrar();
      toast("Pack guardado.");
      alGuardar();
    });
  };
}

/** Pregunta cómo pagaron y cobra de una vez lo que falta. Con más de una clase va una sola forma para todas. */
export async function cobrarTodo(b, cobros, alCambiar, quien = "") {
  const faltan = cobros.filter((c) => !c.cobrado);
  const pago = await pedirPagoClase({ monto: totales(faltan).pendiente, quien: quien || (faltan.length === 1 ? faltan[0].nombre : `${faltan.length} cobros`), combinado: faltan.length === 1 });
  if (pago && await conBoton(b, async () => { await S.marcarVarios(faltan, pago); return true; })) { toast("¡Cobrado!"); alCambiar(); }
}

/** Un renglón de cobro con su botón para marcarlo. `cobros` son todos los del alumno (para contar las clases del pack). */
export function filaCobro(c, cobros) {
  const pack = c.concepto === "pack";
  const usadas = pack ? cobros.filter((x) => x.con_pack && mesDe(x.fecha) === c.fecha).length : 0;
  return `<div class="cob-item">
    <span class="cob-item__txt"><b>${pack ? `Pack de ${escapar(nombreMes(c.fecha))}` : escapar(etiquetaDia(c.fecha))}</b><small>${pack ? `${usadas} clase${usadas === 1 ? "" : "s"} usada${usadas === 1 ? "" : "s"}` : escapar(falto(c) ? "No se cobra" : c.tipo)}${textoPago(c) ? ` · ${escapar(textoPago(c))}` : ""}</small></span>
    ${falto(c) ? `<span class="texto-suave">Faltó</span>` : c.con_pack ? `<span class="cob-fila__pack">Con pack</span>` : `<span class="cob-item__monto">${formatoPesos(c.monto)}</span>
      <button type="button" class="cob-pago" data-marcar-cobro="${c.id}" aria-pressed="${!!c.cobrado}">${c.cobrado ? (pack ? "✓ Cobrado" : "✓ Cobrada") : "Sin cobrar"}</button>`}
    ${pack ? `<button type="button" class="enlace-suave" data-borrar-pack="${c.id}">Borrar</button>` : ""}
  </div>`;
}

const cabecera = (cobros, boton = "") => {
  const { cobrado, pendiente } = totales(cobros, hoyAR());
  return `<div class="al-bloque__tit"><h3>💵 Cobros</h3>${boton}</div>
    <div class="cob-total"><span class="ag-plata ag-plata--ok">Cobrado ${formatoPesos(cobrado)}</span><span class="ag-plata ${pendiente ? "ag-plata--cobrar" : ""}">${pendiente ? `Debe ${formatoPesos(pendiente)}` : "No debe nada"}</span></div>`;
};
const conResto = (filas) => filas.slice(0, 8).join("") + (filas.length > 8 ? `<details class="al-anteriores"><summary>Anteriores (${filas.length - 8})</summary>${filas.slice(8).join("")}</details>` : "");

export function bloqueCobrosAlumno(cobros) {
  const orden = [...cobros].sort((a, b) => b.fecha.localeCompare(a.fecha));
  return `<div class="tarjeta al-bloque">${cabecera(cobros, `<button type="button" class="btn btn--secundario btn--chico" data-pack-nuevo>+ Pack mensual</button>`)}
    ${orden.length ? `<div class="cob-lista">${conResto(orden.map((c) => filaCobro(c, cobros)))}</div>` : `<p class="texto-suave" style="margin:0">Todavía no hay cobros. Tocá "Anotar cobro" en una clase, acá abajo o en la Agenda.</p>`}</div>`;
}

export function bloqueCobrosGrupo(cobros) {
  const porClase = Map.groupBy ? Map.groupBy(cobros, claveClase) : cobros.reduce((m, c) => m.set(claveClase(c), [...(m.get(claveClase(c)) || []), c]), new Map());
  const orden = [...porClase.values()].sort((a, b) => b[0].fecha.localeCompare(a[0].fecha));
  return `<div class="tarjeta al-bloque">${cabecera(cobros).replace("Debe ", "Falta cobrar ").replace("No debe nada", "Nada por cobrar")}
    ${orden.length ? `<div class="cob-lista">${conResto(orden.map((cs) => `<div class="cob-item"><span class="cob-item__txt"><b>${escapar(etiquetaDia(cs[0].fecha))}</b></span><span class="cob-chips">${resumenCobroClase(cs)}</span></div>`))}</div>` : `<p class="texto-suave" style="margin:0">Todavía no hay cobros. Tocá "Anotar cobro" en una clase, acá abajo o en la Agenda.</p>`}
    <p class="texto-suave" style="margin:0;font-size:.82rem">Los packs mensuales se ven en la ficha de cada alumno.</p></div>`;
}

/** Atiende los botones de cobro de una lista. Devuelve true si el botón era de cobros. */
export async function escucharCobros(b, { cobros, alumno = null, alCambiar }) {
  const d = b.dataset;
  const buscar = (id) => cobros.find((c) => c.id === id);
  if (d.marcarCobro) {
    const c = buscar(d.marcarCobro);
    const pago = await pedirPagoClase({ monto: Number(c.monto), quien: c.nombre, pagos: c.pagos, corrige: c.cobrado });
    if (!pago) return true;
    const sin = pago === "sin_cobrar";
    if (await conBoton(b, async () => { await S.marcarCobrado(c, sin ? null : pago); return true; })) { toast(sin ? "Quedó sin cobrar." : c.cobrado ? "Forma de pago guardada." : "¡Cobro anotado!"); alCambiar(); }
    return true;
  }
  if (d.borrarPack) {
    if (await confirmar("¿Borrar este pack mensual?", { si: "Borrar", peligro: true })) if (await conBoton(b, async () => { await S.borrarPack(buscar(d.borrarPack)); return true; })) { toast("Pack borrado."); alCambiar(); }
    return true;
  }
  if ("packNuevo" in d) { abrirPack(alumno, alCambiar); return true; }
  return false;
}
