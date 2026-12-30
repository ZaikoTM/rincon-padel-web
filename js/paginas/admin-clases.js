/** Panel → Clases: la agenda del profe día por día y la planilla de horarios que se reservan por la web. */
import * as C from "../servicios/clases.js";
import * as Cobros from "../servicios/cobrosClases.js";
import * as T from "../servicios/turnos.js";
import { repo } from "../datos/index.js";
import { ocupadosDelDia } from "../padel/disponibilidad.js";
import { partesClase, huecosDeCancha, cambiosDeHorarios } from "../padel/clases.js";
import { totales } from "../padel/cobrosClases.js";
import { abrirCobroClase, resumenCobroClase } from "../componentes/cobroClase.js";
import { escucharCancelacion } from "../componentes/motivoCancelacion.js";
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
  const [cobros, pendientes] = await Promise.all([
    Cobros.cobrosEntre(hoy, dias.at(-1).fecha).catch(() => []),
    Cobros.cobrosPendientes().catch(() => null),
  ]);
  return { dias, reservas, reglas, cobros, porCobrar: pendientes && totales(pendientes).pendiente };
}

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
  const pintarDia = () => {
    const dia = d.dias.find((x) => x.fecha === fecha);
    const minimo = fecha === hoy ? minutosDesde(hoy, new Date().toISOString()) : null;
    const huecos = huecosDeCancha(dia.ocupados, d.reglas, minimo);
    $("#cl-dia", cont).innerHTML = `<h3 class="cl-dia__tit">${etiquetaDia(fecha, true)}</h3>
      <div class="lista">${dia.clases.map((o) => tarjeta(o, d.cobros)).join("") || `<div class="tarjeta vacio">No hay clases este día.</div>`}</div>
      ${huecos.length ? `<h4 class="cl-dia__sub">Cancha libre: tocá una hora para cargar una clase</h4>
        <div class="horarios">${huecos.map((h) => `<button type="button" class="horario horario--libre" data-hueco="${h.inicio}">${minutosAHora(h.inicio)}</button>`).join("")}</div>` : `<p class="texto-suave">No quedan huecos en la cancha.</p>`}`;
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
    const { accion, id } = b.dataset;
    const o = d.dias.find((x) => x.fecha === fecha).clases.find((x) => x.ref.id === id);
    if (!o) return;
    if (accion === "cobro") return abrirCobroClase(o.tipo === "fijo" ? Cobros.claseDeFijo(o.ref, fecha, o.desde) : Cobros.claseDeReserva(o.ref), refrescar);
    if (accion === "ticket") return abrirTicket(o);
    if (accion === "editar") return acciones.editar(o.ref);
    if (accion === "eliminar" && (await confirmar("¿Eliminar esta clase? El horario queda libre en Turnos.", { peligro: true, si: "Eliminar clase" }))) {
      await C.cancelarClaseProgramada(id);
      toast("Clase eliminada.");
      refrescar();
    }
  };
}

function tarjeta(o, cobros) {
  const r = o.ref, fija = o.tipo === "fijo", c = partesClase(r.nombre);
  const propios = cobros.filter((x) => (fija ? x.fijo_id === r.id && x.fecha === fecha : x.reserva_id === r.id));
  const boton = (accion, texto, clase = "fantasma") => `<button type="button" class="btn btn--${clase} btn--chico" data-accion="${accion}" data-id="${r.id}">${texto}</button>`;
  const ficha = r.alumno_id ? `<a href="#alumnos?alumno=${r.alumno_id}">Ver ficha</a>` : r.grupo_id ? `<a href="#alumnos?grupo=${r.grupo_id}">Ver grupo</a>` : "";
  const datos = [c.tipo && escapar(c.tipo), escapar(c.profe), r.celular && `<a href="https://wa.me/${escapar(r.celular)}" target="_blank" rel="noopener">WhatsApp ${escapar(celularLegible(r.celular))}</a>`, ficha].filter(Boolean).join(" · ");
  return `<article class="cl-clase">
    <div class="cl-clase__hora"><strong>${minutosAHora(o.desde)}</strong><span>a ${minutosAHora(o.hasta)}</span></div>
    <div class="cl-clase__datos">
      <h4>${escapar(c.alumno || "Sin alumno asignado")}${fija ? ` <span class="estado estado--fijo">Fija</span>` : r.canal === "web" ? ` <span class="estado estado--ok">Por la web</span>` : ""}</h4>
      <p>${datos}</p><div class="cob-chips">${resumenCobroClase(propios)}</div>
    </div>
    <div class="cl-clase__acciones">${boton("cobro", propios.length ? "Ver cobro" : "Anotar cobro", propios.length ? "secundario" : "primario")}${boton("ticket", "Ticket", "secundario")}
      ${fija ? `<a class="btn btn--fantasma btn--chico" href="#fijos">Editar fija</a>` : `${boton("editar", "Editar")}<button type="button" class="btn btn--fantasma btn--chico" data-suspender="${r.id}">Cancelar</button>${boton("eliminar", "Eliminar")}`}</div>
  </article>`;
}

/** El mismo ticket que ve el alumno, para mandárselo cuando la clase la cargó el club. */
async function abrirTicket(o) {
  const [{ htmlTicket, conectarTicket }, { listarPreciosClases }, { precioDelTipo }] = await Promise.all([import("../componentes/ticketTurno.js"), import("../servicios/preciosClases.js"), import("../padel/clases.js")]);
  const precios = await listarPreciosClases().catch(() => []);
  const r = { ...o.ref, tipo: "clase", inicio: aISO(fecha, o.desde), fin: aISO(fecha, o.hasta), duracion_min: o.hasta - o.desde, valor: precioDelTipo(precios, partesClase(o.ref.nombre).tipo) };
  modal({ titulo: "Ticket de la clase", contenido: htmlTicket(r, { celular: r.celular || "" }) });
  conectarTicket(r);
}

/* ---------- Horarios que se reservan por la web ---------- */
const SEMANA = [[1, "Lun"], [2, "Mar"], [3, "Mié"], [4, "Jue"], [5, "Vie"], [6, "Sáb"], [0, "Dom"]];

/** Planilla de la semana: se tocan los días y horas en que el profe da clases. */
export function abrirPlanillaHorarios(profe, guardados, alGuardar) {
  const clave = (h) => `${h.dia_semana}-${horaAMinutos(h.hora.slice(0, 5))}`;
  const elegidos = new Set(guardados.map(clave));
  const largo = new Map(guardados.map((h) => [clave(h), Number(h.duracion_min)]));
  const st = { media: false };
  const m = modal({
    titulo: `Horarios de ${profe.nombre}`,
    contenido: `<form class="form carga-clases" id="f-planilla">
      <p class="texto-suave" style="margin:0">Tocá las horas en que da clases. Se repiten todas las semanas y los alumnos las reservan solos si la cancha está libre.</p>
      <div class="segmentado" id="ph-media"><button type="button" data-media="" aria-pressed="true">En punto</button><button type="button" data-media="1" aria-pressed="false">También y media</button></div>
      <div class="cl-planilla" id="ph-grilla"></div>
      <div class="carga-clases__pie"><button class="btn btn--primario btn--bloque btn--grande" type="submit" id="ph-guardar"></button></div>
    </form>`,
  });
  const $m = (s) => m.nodo.querySelector(s);
  const cambios = () => cambiosDeHorarios(guardados, elegidos);
  const pintar = () => {
    const horas = new Set([...elegidos].map((k) => Number(k.split("-")[1])));
    for (let h = 480; h <= 1320; h += st.media ? 30 : 60) horas.add(h);
    $m("#ph-grilla").innerHTML = `<table><thead><tr><th><span class="sr-only">Hora</span></th>${SEMANA.map(([, n]) => `<th scope="col">${n}</th>`).join("")}</tr></thead>
      <tbody>${[...horas].sort((a, b) => a - b).map((h) => `<tr><th scope="row">${minutosAHora(h)}</th>${SEMANA.map(([d, n]) => { const k = `${d}-${h}`, si = elegidos.has(k); return `<td><button type="button" data-k="${k}" aria-pressed="${si}" aria-label="${n} ${minutosAHora(h)}">${si ? ((largo.get(k) || 60) === 60 ? "✓" : `${largo.get(k)}'`) : ""}</button></td>`; }).join("")}</tr>`).join("")}</tbody></table>`;
    const c = cambios(), n = elegidos.size;
    $m("#ph-guardar").disabled = !c.agregar.length && !c.quitar.length;
    $m("#ph-guardar").textContent = n ? `Guardar ${n} horario${n > 1 ? "s" : ""}` : c.quitar.length ? "Guardar sin horarios" : "Tocá las horas de clase";
  };
  $m("#ph-media").onclick = (e) => {
    const b = e.target.closest("[data-media]");
    if (!b) return;
    st.media = !!b.dataset.media;
    $m("#ph-media").querySelectorAll("button").forEach((x) => x.setAttribute("aria-pressed", x === b));
    pintar();
  };
  $m("#ph-grilla").onclick = (e) => {
    const b = e.target.closest("[data-k]");
    if (!b) return;
    const k = b.dataset.k;
    if (!elegidos.delete(k)) {
      // Dos clases del profe no se pueden pisar: la que se toca reemplaza a la que chocaba.
      const [d, ini] = k.split("-").map(Number);
      const fin = ini + (largo.get(k) || 60);
      for (const otro of [...elegidos]) { const [d2, i2] = otro.split("-").map(Number); if (d2 === d && ini < i2 + (largo.get(otro) || 60) && i2 < fin) elegidos.delete(otro); }
      elegidos.add(k);
    }
    pintar();
    $m(`[data-k="${k}"]`)?.focus({ preventScroll: true });
  };
  $m("#f-planilla").onsubmit = (e) => {
    e.preventDefault();
    conBoton(e.submitter, async () => {
      const c = cambios();
      for (const h of c.agregar) await C.guardarHorarioClase({ profesor_id: profe.id, dia_semana: h.dia_semana, hora: minutosAHora(h.inicio), duracion_min: 60 });
      for (const h of c.quitar) await C.borrarHorarioClase(h.id);
      m.cerrar();
      toast(elegidos.size ? "Horarios guardados. Ya se ven en la página Clases." : "Guardado. Las clases se piden por WhatsApp.");
      alGuardar();
    });
  };
  pintar();
}

/** Los horarios cargados, por día: "Lun 18:00, 19:00". */
export function htmlHorariosProfe(hs) {
  const dias = SEMANA.map(([d, n]) => [n, hs.filter((h) => Number(h.dia_semana) === d).sort((a, b) => a.hora.localeCompare(b.hora))]).filter(([, l]) => l.length);
  if (!dias.length) return `<div class="aviso">Todavía no hay horarios cargados: por ahora los alumnos solo pueden <strong>pedir</strong> la clase por WhatsApp. Cargalos y la reservan solos.</div>`;
  return `<dl class="cl-semana">${dias.map(([n, l]) => `<div><dt>${n}</dt><dd>${l.map((h) => `<span class="chip">${h.hora.slice(0, 5)}${Number(h.duracion_min) === 60 ? "" : ` (${h.duracion_min}')`}</span>`).join("")}</dd></div>`).join("")}</dl>`;
}
