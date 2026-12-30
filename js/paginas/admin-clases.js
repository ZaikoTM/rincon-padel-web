/** Panel → Clases: la agenda del profe día por día y los horarios del profe que se reservan por la web. */
import * as C from "../servicios/clases.js";
import * as Cobros from "../servicios/cobrosClases.js";
import * as T from "../servicios/turnos.js";
import { duenoDeFija, listarAlumnos, listarGrupos } from "../servicios/alumnos.js";
import { repo } from "../datos/index.js";
import { ocupadosDelDia } from "../padel/disponibilidad.js";
import { fechasDeFija, partesClase, huecosDeCancha, cambiosDeHorarios, tramosDe, iniciosDe } from "../padel/clases.js";
import { totales } from "../padel/cobrosClases.js";
import { abrirCobroClase, botonEstadoCobro, resumenCobroClase } from "../componentes/cobroClase.js";
import { abrirMotivo, escucharCancelacion } from "../componentes/motivoCancelacion.js";
import { cancelacionesEntre, reponer } from "../servicios/cancelaciones.js";
import { suspendidosDelDia, textoMotivo } from "../padel/cancelaciones.js";
import { celularLegible } from "../auth.js";
import { aISO, hoyAR, sumarDias, partesDia, etiquetaDia, minutosAHora, minutosDesde, formatoPesos, horaAMinutos } from "../padel/tiempo.js";
import { centrarEnTira } from "../atras.js";
import { $, escapar, modal, confirmar, toast, conBoton, cargando } from "../ui.js";

const DIAS_VISIBLES = 21;
let fecha = null; // se recuerda el día elegido mientras el panel está abierto

/** Reservas, bloqueos y fijos desde hoy, y las clases de cada día. */
async function traer() {
  const hoy = hoyAR(), desde = aISO(hoy, 0);
  const [reservas, bloqueos, fijos, reglas] = await Promise.all([
    repo.listar("reservas", { gte: { inicio: desde }, orden: "inicio" }),
    repo.listar("bloqueos", { gte: { fin: desde } }),
    repo.listar("turnos_fijos", { eq: { activo: true } }),
    T.obtenerReglas(),
  ]);
  const ultima = reservas.filter((r) => r.tipo === "clase" && ["confirmada", "jugada"].includes(r.estado)).at(-1);
  const cuantos = Math.min(90, Math.max(DIAS_VISIBLES, ultima ? Math.round(minutosDesde(hoy, ultima.inicio) / 1440) + 1 : 0));
  const dias = Array.from({ length: cuantos }, (_, i) => {
    const f = sumarDias(hoy, i);
    const ocupados = ocupadosDelDia(f, { reservas, bloqueos, fijos });
    return { fecha: f, ocupados, clases: ocupados.filter((o) => o.ref.tipo === "clase" && o.desde >= 0 && o.desde < 1440) };
  });
  const [cobros, pendientes, ficha] = await Promise.all([
    Cobros.cobrosEntre(hoy, dias.at(-1).fecha).catch(() => []),
    Cobros.cobrosPendientes().catch(() => null),
    fichasDeFijas(fijos),
  ]);
  return { dias, ficha, reservas, bloqueos, fijos: fijos.filter((f) => f.tipo === "clase"), reglas, cobros, porCobrar: pendientes && totales(pendientes).pendiente };
}

/** Para cada clase fija, el alumno o grupo de su ficha. */
async function fichasDeFijas(fijas) {
  if (!fijas.some((f) => f.tipo === "clase")) return () => ({});
  const [alumnos, grupos] = await Promise.all([listarAlumnos().catch(() => []), listarGrupos().catch(() => [])]);
  return (f) => duenoDeFija(f, alumnos, grupos);
}
const linkFicha = ({ alumno_id, grupo_id }) => (alumno_id ? `<a href="#alumnos?alumno=${alumno_id}">Ver ficha</a>` : grupo_id ? `<a href="#alumnos?grupo=${grupo_id}">Ver grupo</a>` : "");

/** @param {{cargar:(previo?:object)=>void, editar:(reserva:object)=>void}} acciones  ventanas que ya tiene el panel */
export async function pintarAgendaClases(cont, acciones) {
  if (!cont.children.length) cargando(cont);
  const d = await traer();
  if (!cont.isConnected) return;
  const hoy = hoyAR(), refrescar = () => pintarAgendaClases(cont, acciones);
  if (!fecha || !d.dias.some((x) => x.fecha === fecha)) fecha = (d.dias.find((x) => x.clases.length) || d.dias[0]).fecha;
  const semana = d.dias.slice(0, 7).reduce((n, x) => n + x.clases.length, 0);
  cont.innerHTML = `
    <div class="stats cl-stats">
      <div class="stat"><div class="stat__valor">${d.dias[0].clases.length}</div>Hoy</div>
      <div class="stat"><div class="stat__valor">${semana}</div>Próximos 7 días</div>
      <a class="stat" href="#cobros"><div class="stat__valor">${d.porCobrar == null ? "–" : formatoPesos(d.porCobrar)}</div>Por cobrar ›</a>
    </div>
    <div class="dias" id="cl-dias" role="group" aria-label="Día">${d.dias.map((x, i) => {
      const p = partesDia(x.fecha), n = x.clases.length;
      return `<button type="button" class="dia ${n ? "dia--con" : ""}" data-fecha="${x.fecha}" aria-pressed="${x.fecha === fecha}">${i === 0 ? "Hoy" : i === 1 ? "Mañana" : p.corto}<strong>${p.numero}</strong>${p.mes}<span class="dia__libres">${n ? `${n} clase${n > 1 ? "s" : ""}` : "–"}</span></button>`;
    }).join("")}</div>
    <div id="cl-dia"></div>`;
  let noVienen = [];
  const pintarDia = () => {
    const dia = d.dias.find((x) => x.fecha === fecha), este = fecha;
    noVienen = suspendidosDelDia(fecha, { fijos: d.fijos, bloqueos: d.bloqueos });
    const minimo = fecha === hoy ? minutosDesde(hoy, new Date().toISOString()) : null;
    const huecos = huecosDeCancha(dia.ocupados, d.reglas, minimo);
    $("#cl-dia", cont).innerHTML = `<h3 class="cl-dia__tit">${etiquetaDia(fecha, true)}</h3>
      <div class="lista">${dia.clases.map((o) => tarjeta(o, d.cobros, d.ficha)).join("") || `<div class="tarjeta vacio">No hay clases este día.</div>`}</div>
      ${noVienen.map((t) => `<p class="cl-dadas" data-baja="${t.id}"><s>${minutosAHora(t.desde)} ${escapar(partesClase(t.ref.nombre).alumno)}</s><span>Clase fija, no se da este día</span><button type="button" class="enlace-suave" data-deshacer="${t.id}">Deshacer</button></p>`).join("")}
      ${huecos.length ? `<h4 class="cl-dia__sub">Cancha libre: tocá una hora para cargar una clase</h4>
        <div class="horarios">${huecos.map((h) => `<button type="button" class="horario horario--libre" data-hueco="${h.inicio}">${minutosAHora(h.inicio)}</button>`).join("")}</div>` : `<p class="texto-suave">No quedan huecos en la cancha.</p>`}`;
    if (noVienen.length) cancelacionesEntre(este, este).then((bajas) => {
      for (const t of noVienen) {
        t.baja = bajas.find((x) => x.id === t.id) || null;
        const texto = este === fecha && t.baja && cont.querySelector(`[data-baja="${t.id}"] span`);
        if (texto) texto.textContent = `Clase fija, no se da: ${textoMotivo(t.baja).toLowerCase()}`;
      }
    }).catch(() => {});
  };
  pintarDia();
  centrarEnTira($('#cl-dias [aria-pressed="true"]', cont));
  $("#cl-dias", cont).onclick = (e) => {
    const b = e.target.closest("[data-fecha]");
    if (!b) return;
    fecha = b.dataset.fecha;
    $("#cl-dias", cont).querySelectorAll(".dia").forEach((x) => x.setAttribute("aria-pressed", x === b));
    pintarDia();
  };
  $("#cl-dia", cont).onclick = async (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    if (b.dataset.hueco) return acciones.cargar({ fecha, inicio: Number(b.dataset.hueco) });
    if (escucharCancelacion(b, d.reservas, refrescar)) return;
    if (b.dataset.deshacer) return void conBoton(b, async () => { await reponer(noVienen.find((t) => t.id === b.dataset.deshacer), fecha); toast("La clase vuelve a estar en pie."); refrescar(); });
    const { accion, id } = b.dataset;
    const o = d.dias.find((x) => x.fecha === fecha).clases.find((x) => x.ref.id === id);
    if (!o) return;
    if (accion === "cobro") return abrirCobroClase(o.tipo === "fijo" ? Cobros.claseDeFijo(o.ref, fecha, o.desde) : Cobros.claseDeReserva(o.ref), refrescar);
    if (accion === "ticket") return abrirTicket(o, fecha);
    if (accion === "noviene") return abrirMotivo({ ...o, fijo: true }, fecha, refrescar);
    if (accion === "editarfija") return acciones.editarFija(o.ref);
    if (accion === "editar") return acciones.editar(o.ref);
    if (accion === "eliminar" && (await confirmar("¿Eliminar esta clase? El horario queda libre en Turnos.", { peligro: true, si: "Eliminar clase" }))) {
      await C.cancelarClaseProgramada(id);
      toast("Clase eliminada.");
      refrescar();
    }
  };
}

function tarjeta(o, cobros, fichaDe) {
  const r = o.ref, fija = o.tipo === "fijo", c = partesClase(r.nombre);
  const propios = cobros.filter((x) => (fija ? x.fijo_id === r.id && x.fecha === fecha : x.reserva_id === r.id));
  const boton = (accion, texto, clase = "fantasma") => `<button type="button" class="btn btn--${clase} btn--chico" data-accion="${accion}" data-id="${r.id}">${texto}</button>`;
  const ficha = linkFicha(fija ? fichaDe(r) : r);
  const datos = [c.tipo && escapar(c.tipo), escapar(c.profe), r.celular && `<a href="https://wa.me/${escapar(r.celular)}" target="_blank" rel="noopener">WhatsApp ${escapar(celularLegible(r.celular))}</a>`, ficha].filter(Boolean).join(" · ");
  return `<article class="cl-clase">
    <div class="cl-clase__hora"><strong>${minutosAHora(o.desde)}</strong><span>a ${minutosAHora(o.hasta)}</span></div>
    <div class="cl-clase__datos">
      <h4>${escapar(c.alumno || "Sin alumno asignado")}${fija ? ` <span class="estado estado--fijo">Fija</span>` : r.canal === "web" ? ` <span class="estado estado--ok">Por la web</span>` : ""}</h4>
      <p>${datos}</p>${propios.length ? `<div class="cob-chips">${resumenCobroClase(propios)}</div>` : ""}
    </div>
    <div class="cl-clase__acciones">${botonEstadoCobro(propios, fecha, `data-accion="cobro" data-id="${r.id}"`)}${boton("cobro", "Cobro", "secundario")}${boton("ticket", "Ticket", "secundario")}
      ${fija ? `${boton("editarfija", "Editar fija")}${boton("noviene", "Cancelar solo esta")}` : `${boton("editar", "Editar")}<button type="button" class="btn btn--fantasma btn--chico" data-suspender="${r.id}">Cancelar</button>${boton("eliminar", "Eliminar")}`}</div>
  </article>`;
}

/** El mismo ticket que ve el alumno, para mandárselo cuando la clase la cargó el club. */
async function abrirTicket(o, fecha) {
  const [{ htmlTicket, conectarTicket }, { listarPreciosClases }, { precioDelTipo }] = await Promise.all([import("../componentes/ticketTurno.js"), import("../servicios/preciosClases.js"), import("../padel/clases.js")]);
  const precios = await listarPreciosClases().catch(() => []);
  const r = { ...o.ref, tipo: "clase", inicio: aISO(fecha, o.desde), fin: aISO(fecha, o.hasta), duracion_min: o.hasta - o.desde, valor: precioDelTipo(precios, partesClase(o.ref.nombre).tipo) };
  modal({ titulo: "Ticket de la clase", contenido: htmlTicket(r, { celular: r.celular || "" }) });
  conectarTicket(r);
}

/* ---------- Clases fijas ---------- */
/** @param {{nueva:()=>void, editar:(fija:object)=>void, cambio:()=>void}} acciones */
export async function pintarClasesFijas(cont, acciones) {
  if (!cont.children.length) cargando(cont);
  const hoy = hoyAR(), ahora = minutosDesde(hoy, new Date().toISOString());
  const fijas = (await C.listarClasesFijas()).filter((f) => !f.hasta || f.hasta >= hoy);
  const [cobros, fichaDe] = await Promise.all([fijas.length ? Cobros.cobrosEntre(hoy, sumarDias(hoy, 70)).catch(() => []) : [], fichasDeFijas(fijas)]);
  const proximas = new Map(); // id → la próxima clase, para cobrarla o mandar su ticket desde acá
  if (!cont.isConnected) return;
  const fila = (f) => {
    const c = partesClase(f.nombre), base = f.desde > hoy ? f.desde : hoy;
    const fechas = fechasDeFija(f, base, sumarDias(base, 70)).filter((x) => x.fecha > hoy || x.desde > ahora);
    const proxima = fechas.find((x) => !x.cancelada), sin = fechas.filter((x) => x.cancelada).map((x) => etiquetaDia(x.fecha));
    if (proxima) proximas.set(f.id, proxima);
    const suyos = proxima ? cobros.filter((x) => x.fijo_id === f.id && x.fecha === proxima.fecha) : [];
    const desde = horaAMinutos(f.hora.slice(0, 5)), info = [c.tipo && escapar(c.tipo), f.celular && `<a href="https://wa.me/${escapar(f.celular)}" target="_blank" rel="noopener">WhatsApp ${escapar(celularLegible(f.celular))}</a>`, proxima && `Próxima: ${etiquetaDia(proxima.fecha)}`, sin.length && `Sin clase: ${sin.slice(0, 3).join(", ")}`, linkFicha(fichaDe(f))].filter(Boolean).join(" · ");
    return `<article class="cl-clase"><div class="cl-clase__hora"><strong>${minutosAHora(desde)}</strong><span>a ${minutosAHora(desde + Number(f.duracion_min))}</span></div>
      <div class="cl-clase__datos"><h4>${escapar(c.alumno || "Sin alumno asignado")}</h4><p>${info}</p>${suyos.length ? `<div class="cob-chips">${resumenCobroClase(suyos)}</div>` : ""}</div>
      <div class="cl-clase__acciones">${proxima ? `${botonEstadoCobro(suyos, proxima.fecha, `data-cobrar="${f.id}"`)}<button type="button" class="btn btn--secundario btn--chico" data-cobrar="${f.id}">Cobro</button><button type="button" class="btn btn--secundario btn--chico" data-ticket="${f.id}">Ticket</button>` : ""}<button type="button" class="btn btn--fantasma btn--chico" data-editar="${f.id}">Editar</button><button type="button" class="btn btn--fantasma btn--chico" data-terminar="${f.id}">Terminar</button></div></article>`;
  };
  cont.innerHTML = `<div class="cl-paso" style="margin-bottom:6px"><h3 style="margin:0">Clases fijas</h3><button type="button" class="btn btn--secundario btn--chico" data-nueva>+ Clase fija</button></div>
    <p class="texto-suave" style="margin:0 0 14px">Se repiten todas las semanas, sin fecha de fin, y ocupan la cancha: nadie puede reservar ese horario. En "Cobro" anotás los alumnos, el precio y quién pagó la próxima clase.</p>
    ${SEMANA.map(([d, nombre]) => { const l = fijas.filter((f) => Number(f.dia_semana) === d); return l.length ? `<h4 class="cl-dia__sub">${nombre}</h4><div class="lista">${l.map(fila).join("")}</div>` : ""; }).join("") || `<div class="tarjeta vacio">Todavía no hay clases fijas.</div>`}`;
  cont.onclick = async (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    if ("nueva" in b.dataset) return acciones.nueva();
    const f = fijas.find((x) => x.id === (b.dataset.editar || b.dataset.terminar || b.dataset.cobrar || b.dataset.ticket)), p = f && proximas.get(f.id);
    if (b.dataset.cobrar) return abrirCobroClase(Cobros.claseDeFijo(f, p.fecha, p.desde), acciones.cambio);
    if (b.dataset.ticket) return abrirTicket({ ...p, ref: f }, p.fecha);
    if (b.dataset.editar) return acciones.editar(f);
    if (b.dataset.terminar && (await confirmar(`¿Terminar la clase fija de ${partesClase(f.nombre).alumno || "este horario"}? La cancha queda libre desde la próxima. Las que ya diste y sus cobros no se tocan.`, { peligro: true, si: "Terminar" }))) {
      await conBoton(b, async () => { await C.terminarClaseFija(f); toast("Clase fija terminada."); acciones.cambio(); });
    }
  };
}

/* ---------- Horarios que se reservan por la web ---------- */
const SEMANA = [[1, "Lunes"], [2, "Martes"], [3, "Miércoles"], [4, "Jueves"], [5, "Viernes"], [6, "Sábado"], [0, "Domingo"]];

const HORAS = Array.from({ length: 37 }, (_, i) => 360 + i * 30); // de 6:00 a 00:00
const horaTexto = (m) => (m === 1440 ? "24:00" : minutosAHora(m));

/** Disponibilidad del profe: cada día, desde qué hora hasta qué hora. Se puede cortar al mediodía con "+ Otro rato". */
export function montarDisponibilidad(cont, profe, guardados, alGuardar) {
  const deDia = (d) => tramosDe(guardados.filter((h) => Number(h.dia_semana) === d));
  const st = new Map(SEMANA.map(([d]) => [d, deDia(d)]));
  const opciones = (elegida, min, max) => [...new Set([...HORAS, elegida])].filter((h) => h >= min && h <= max).sort((a, b) => a - b).map((h) => `<option value="${h}" ${h === elegida ? "selected" : ""}>${horaTexto(h)}</option>`).join("");
  const cambios = () => cambiosDeHorarios(guardados, new Set([...st].flatMap(([d, ts]) => ts.flatMap(iniciosDe).map((m) => `${d}-${m}`))));
  const pintar = () => {
    const primero = SEMANA.find(([d]) => st.get(d).length);
    const c = cambios(), hay = c.agregar.length || c.quitar.length;
    cont.innerHTML = `<div class="cl-disp">${SEMANA.map(([d, nombre]) => {
      const ts = st.get(d);
      return `<div class="cl-disp__dia ${ts.length ? "" : "cl-disp__dia--no"}">
        <label class="cl-disp__si"><input type="checkbox" data-dia="${d}" ${ts.length ? "checked" : ""}><i aria-hidden="true"></i><b>${nombre}</b></label>
        <div class="cl-disp__ratos">${ts.length ? ts.map((t, i) => `<div class="cl-disp__rato">
            <span>de</span><select data-d="${d}" data-i="${i}" data-c="desde" aria-label="${nombre}, desde">${opciones(t.desde, i ? ts[i - 1].hasta + 30 : 0, (ts[i + 1] ? ts[i + 1].desde - 30 : 1440) - 60)}</select>
            <span>a</span><select data-d="${d}" data-i="${i}" data-c="hasta" aria-label="${nombre}, hasta">${opciones(t.hasta, t.desde + 60, ts[i + 1] ? ts[i + 1].desde - 30 : 1440)}</select>
            ${i ? `<button type="button" class="enlace-boton" data-sacar="${d}-${i}" aria-label="Quitar este rato">✕</button>` : ts.length === 1 && t.hasta <= 1350 ? `<button type="button" class="enlace-boton cl-disp__mas" data-mas="${d}">+ Otro rato</button>` : ""}</div>`).join("") : `<span class="texto-suave">No da clases</span>`}</div>
      </div>`;
    }).join("")}</div>
      <div class="cl-disp__pie">
        ${primero ? `<button type="button" class="btn btn--fantasma btn--chico" data-copiar="${primero[0]}">Copiar ${primero[1].toLowerCase()} a todos los días</button>` : ""}
        <button type="button" class="btn btn--primario" data-guardar ${hay ? "" : "disabled"}>${hay ? "Guardar horarios" : guardados.length ? "✓ Horarios guardados" : "Marcá los días que da clases"}</button>
      </div>`;
  };
  cont.onchange = (e) => {
    const x = e.target;
    if (x.dataset.dia) {
      const d = Number(x.dataset.dia), modelo = SEMANA.map(([k]) => st.get(k)).find((t) => t.length);
      st.set(d, x.checked ? (deDia(d).length ? deDia(d) : modelo ? modelo.map((t) => ({ ...t })) : [{ desde: 480, hasta: 1080 }]) : []);
    } else if (x.dataset.c) {
      const t = st.get(Number(x.dataset.d))[Number(x.dataset.i)];
      t[x.dataset.c] = Number(x.value);
      if (t.hasta < t.desde + 60) t.hasta = t.desde + 60; // si empieza más tarde de lo que terminaba, se corre el final
    }
    pintar();
    const foco = x.dataset.dia ? `[data-dia="${x.dataset.dia}"]` : `[data-d="${x.dataset.d}"][data-i="${x.dataset.i}"][data-c="${x.dataset.c}"]`;
    cont.querySelector(foco)?.focus({ preventScroll: true });
  };
  cont.onclick = (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    e.stopPropagation(); // la tarjeta del profe tiene sus propios botones
    if (b.dataset.mas) {
      const ts = st.get(Number(b.dataset.mas)), desde = Math.min(ts[0].hasta + 60, 1380);
      ts.push({ desde, hasta: Math.min(desde + 180, 1440) });
    } else if (b.dataset.sacar) { const [d, i] = b.dataset.sacar.split("-").map(Number); st.get(d).splice(i, 1); }
    else if (b.dataset.copiar) { const modelo = st.get(Number(b.dataset.copiar)); for (const [d] of SEMANA) st.set(d, modelo.map((t) => ({ ...t }))); }
    else if ("guardar" in b.dataset) {
      return void conBoton(b, async () => {
        const c = cambios();
        await deAPocos(c.agregar, (h) => C.guardarHorarioClase({ profesor_id: profe.id, dia_semana: h.dia_semana, hora: minutosAHora(h.inicio), duracion_min: 60 }));
        await deAPocos(c.quitar, (h) => C.borrarHorarioClase(h.id));
        toast([...st.values()].some((t) => t.length) ? "Horarios guardados. Ya se ven en la página Clases." : "Guardado. Las clases se piden por WhatsApp.");
      }).finally(alGuardar); // si se cortó a la mitad, muestra lo que quedó guardado
    }
    pintar();
  };
  pintar();
}

/** De a 10 pedidos juntos: una semana completa son más de cien inicios. */
async function deAPocos(lista, hacer) {
  for (let i = 0; i < lista.length; i += 10) await Promise.all(lista.slice(i, i + 10).map(hacer));
}
