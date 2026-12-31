/**
 * Panel del club: agenda del día, turnos fijos, bloqueos, caja y configuración.
 */
import { animarContadores } from "../animaciones.js";
import { montarLayout } from "../nav.js";
import { requerirSesion, normalizarCelular, celularLegible, esDemo } from "../auth.js";
import * as T from "../servicios/turnos.js";
import { claveClase, estadoCobro } from "../padel/cobrosClases.js";
import { calcularHorarios, seSuperponen } from "../padel/disponibilidad.js";
import { hoyAR, sumarDias, etiquetaDia, partesDia, minutosAHora, minutosDesde, formatoPesos, duracionTexto, horaAMinutos, diaSemana } from "../padel/tiempo.js";
import { fechasDeFija, nombreConTipo, partesClase } from "../padel/clases.js";
import { fechaHoraTexto } from "../padel/mensajes.js";
import { $, $$, escapar, modal, conBoton, toast, confirmar, cargando, datosFormulario } from "../ui.js";
import { cartelError, mensajeAmigable } from "../errores.js";
import { servidor } from "../datos/index.js";
import * as C from "../servicios/clases.js";
import * as Agenda from "./admin-clases.js";
import * as Cobros from "../servicios/cobrosClases.js";
import { abrirCobroClase, botonEstadoCobro, cobrarTodo, resumenCobroClase } from "../componentes/cobroClase.js";
import { cambiarFotoProfe, encuadrarFotoProfe, subirFotoProfe } from "../componentes/fotoProfe.js";
import { subirMedio, esVideo } from "../servicios/archivos.js";
import * as Club from "../servicios/club.js";
import { seccionFotosPagina } from "./admin-fotos-pagina.js";
import { listarTorneos } from "../servicios/torneos.js";
import { torneoTerminado } from "../padel/vigencia.js";
import { ICONOS } from "../componentes/iconos.js";
import { montarMenuAdmin, TABS } from "../componentes/menuAdmin.js";
import { calcularEstadisticas, FRANJA_INICIO } from "../servicios/estadisticas.js";
import { FORMAS_PAGO, montoSaldo, textoSaldo, totalesPorForma } from "../padel/pagos.js";
import { abrirCobrarFijo, abrirCobrarSaldo } from "../componentes/cobrarSaldo.js";
import { cobrosFijosEntre } from "../servicios/cobrosFijos.js";
import { comoTurno, debeFijo, idCobroFijo, precioFijo } from "../padel/cobrosFijos.js";
import { pedirDestino } from "../componentes/elegirDestino.js";
import * as Consumos from "../servicios/consumos.js";
import { abrirCuentaConsumo, nuevaEnTorneo, resumenConsumo } from "../componentes/cuentaConsumo.js";
import { cancelacionesEntre, motivosDeReservas, quitarLluvia, reponer } from "../servicios/cancelaciones.js";
import { motivoDe, suspendidosDelDia, textoMotivo } from "../padel/cancelaciones.js";
import { abrirLluvia, abrirMotivo, claseCancelada, escucharCancelacion } from "../componentes/motivoCancelacion.js";
import { abrirCancelarEvento, botonesCancelado, escucharCancelado, htmlCancelado } from "../componentes/cancelarEvento.js";
import { objetivoDeBloqueo } from "../servicios/cancelarEventos.js";
import { encender, estadoSinc } from "../offline/sinc.js";
import { abrirPendientes, montarEstadoSinc } from "../componentes/estadoSinc.js";
import { estadoPush, activarPush, desactivarPush, probarPush } from "../push.js";

montarLayout();

const DIAS_SEMANA = ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"];
const panel = $("#panel-admin");
let fechaAgenda = hoyAR();

(async function iniciar() {
  cargando(panel);
  let perfil;
  try { perfil = await requerirSesion({ admin: true }); } catch (e) {
    return cartelError(panel, e, { titulo: "No se pudo abrir el panel", reintentar: () => location.reload() });
  }
  if (!perfil) return;
  if (await encender()) montarEstadoSinc($(".panel-titulo"), refrescarPantalla);
  const menu = montarMenuAdmin($("#tabs-admin"), (t) => { if (t === "estadisticas") history.replaceState(null, "", "#" + t); menu.marcar(t); abrir(t); scrollTo({ top: 0, behavior: "smooth" }); }, (accion) => {
    if (accion === "agendar") { menu.marcar("agenda"); if (tabActual !== "agenda") abrir("agenda"); return formReservaManual(); }
    history.replaceState(null, "", `#consumos?ver=${accion}`);
    menu.marcar("consumos"); abrir("consumos"); scrollTo({ top: 0, behavior: "smooth" });
  });
  const inicial = location.hash.slice(1).split("?")[0];
  const tabInicial = TABS.includes(inicial) ? inicial : "agenda";
  menu.marcar(tabInicial);
  abrir(tabInicial);
  addEventListener("hashchange", () => {
    const t = location.hash.slice(1).split("?")[0];
    // Dentro de Estadísticas también se va y se vuelve de la lista de turnos sin cobrar.
    if (TABS.includes(t) && (t !== tabActual || t === "estadisticas")) { menu.marcar(t); abrir(t); }
  });
})();

/** Llegaron datos nuevos (volvió la conexión, se subió algo): se actualiza la Agenda sin parpadeos. */
function refrescarPantalla() {
  if (tabActual === "agenda" && $("#ag-lista")) pintarAgenda(true);
  if (tabActual === "consumos" && $("#cn-cuerpo")) import("./admin-consumos.js").then((m) => m.refrescarConsumos());
}

let tabActual = null;
function abrir(tab) {
  tabActual = tab;
  panel.onclick = null;
  if (location.hash.slice(1).split("?")[0] !== tab) history.replaceState(null, "", "#" + tab);
  // Si una sección no carga (por ejemplo, justo después de una actualización), se muestra el aviso en su lugar.
  const cargar = (archivo, fn) => () => {
    cargando(panel);
    return import(archivo).then((m) => m[fn](panel)).catch((e) => {
      if (tabActual !== tab) return;
      console.warn("[panel]", tab, e);
      if (!estadoSinc().enLinea || /conexión/i.test(e?.message)) return sinInternet(e);
      panel.innerHTML = `<div class="tarjeta vacio"><strong>No se pudo abrir esta sección.</strong><span class="texto-suave">Seguramente la web se actualizó recién. Recargá la página.</span><button class="btn btn--primario" id="pa-recargar">Recargar</button></div>`;
      $("#pa-recargar").onclick = () => location.reload();
    });
  };
  const clientes = cargar("./admin-clientes.js", "pestañaClientes");
  const consultas = cargar("./admin-consultas.js", "pestañaConsultas");
  const registro = cargar("./admin-consultas.js", "pestañaRegistro");
  const alumnos = cargar("./admin-alumnos.js", "pestañaAlumnos");
  const ejercicios = cargar("./admin-ejercicios.js", "pestañaEjercicios");
  const videos = cargar("./admin-ejercicios.js", "pestañaVideos");
  const armar = cargar("./admin-armar.js", "pestañaArmar");
  const plan = cargar("./admin-plan.js", "pestañaPlan");
  const cobros = cargar("./admin-cobros.js", "pestañaCobros");
  const jugadores = cargar("./admin-jugadores.js", "pestañaJugadores");
  const disponibles = cargar("./admin-disponibles.js", "pestañaDisponibles");
  const resenas = cargar("./admin-resenas.js", "pestañaResenas");
  const informes = cargar("./admin-informes.js", "pestañaInformes");
  const difusion = cargar("./admin-difusion.js", "pestañaDifusion");
  const caja = cargar("./admin-caja.js", "pestañaCaja");
  const consumos = cargar("./admin-consumos.js", "pestañaConsumos");
  const cancelaciones = cargar("./admin-cancelaciones.js", "pestañaCancelaciones");
  const ocupacion = cargar("./admin-ocupacion.js", "pestañaOcupacion");
  const eventos = cargar("./admin-eventos.js", "pestañaEventos");
  ({ agenda, clientes, consumos, consultas, disponibles, resenas, informes, difusion, eventos, fijos, bloqueos, clases, alumnos, armar, plan, ejercicios, videos, cobros, jugadores, club, caja, cancelaciones, ocupacion, estadisticas, config, registro })[tab]()
    ?.catch?.((e) => { if (tabActual === tab) sinInternet(e); });
  function sinInternet(e) { cartelError(panel, e, { titulo: "No se pudo abrir esta sección", reintentar: () => abrir(tab) }); }
}

/* =================== AGENDA =================== */
async function agenda() {
  panel.innerHTML = `
    ${sessionStorage.getItem("rp-push-oculto") ? "" : `<div id="ag-push"></div>`}
    <div class="tarjeta ag-panel">
      <div class="ag-barra">
        <button class="btn btn--fantasma btn--chico" id="ag-ant" aria-label="Día anterior">←</button>
        <input type="date" id="ag-fecha" aria-label="Día de la agenda" value="${fechaAgenda}" class="campo-fecha">
        <button class="btn btn--fantasma btn--chico" id="ag-sig" aria-label="Día siguiente">→</button>
        <button class="btn btn--fantasma btn--chico" id="ag-hoy">Hoy</button>
        <span style="flex:1"></span>
        <button class="btn btn--fantasma btn--chico" id="ag-link">📲 Link de reservas</button>
        <button class="btn btn--fantasma btn--chico" id="ag-ocupado">⛔ Marcar ocupado</button>
        <button class="btn btn--primario btn--chico" id="ag-nueva">+ Agendar turno</button>
      </div>
      <div class="ag-dia"><h2 class="ag-titulo" id="ag-titulo"></h2><button class="btn btn--fantasma btn--chico" id="ag-lluvia" disabled>🌧️ Llovió</button></div>
      <div id="ag-lista" class="ag-lista"></div>
    </div>
    <section class="seccion"><h2>Avisos enviados</h2><div id="ag-avisos" class="lista"></div></section>`;
  const mover = (d) => { fechaAgenda = sumarDias(fechaAgenda, d); $("#ag-fecha").value = fechaAgenda; pintarAgenda(); };
  $("#ag-ant").onclick = () => mover(-1);
  $("#ag-sig").onclick = () => mover(1);
  $("#ag-hoy").onclick = () => { fechaAgenda = hoyAR(); $("#ag-fecha").value = fechaAgenda; pintarAgenda(); };
  $("#ag-fecha").onchange = (e) => { fechaAgenda = e.target.value; pintarAgenda(); };
  $("#ag-nueva").onclick = () => formReservaManual();
  $("#ag-ocupado").onclick = () => formMarcarOcupado();
  $("#ag-link").onclick = () => import("../componentes/compartirReservas.js").then((m) => m.abrirCompartirReservas());
  pintarAgenda();
  pintarAvisos();
  pintarPush(document.getElementById("ag-push"), { compacto: true });
}

const ETQ = { confirmada: "Confirmada", pendiente_pago: "Esperando pago", cancelada: "Cancelada", expirada: "Vencida", jugada: "Jugada", ausente: "No vino" };

let pedidoAgenda = 0;
async function pintarAgenda(silencioso = false) {
  const n = ++pedidoAgenda; // si se cambia de día mientras carga, vale el último
  $("#ag-titulo").textContent = etiquetaDia(fechaAgenda, true);
  const cont = $("#ag-lista");
  $("#ag-lluvia").disabled = true;
  if (silencioso !== true) cargando(cont);
  try {
    const [{ reservas, bloqueos, fijos, ocupados }, cobros, cuentas, cancelaciones, cobrosFijos, reglas] = await Promise.all([
      T.agendaDia(fechaAgenda),
      Cobros.cobrosEntre(fechaAgenda, fechaAgenda).catch((e) => { console.warn("[cobros]", e); return []; }), // la agenda se ve igual si esto falla
      Consumos.cuentasEntre(fechaAgenda, fechaAgenda).catch((e) => { console.warn("[consumos]", e); return []; }),
      cancelacionesEntre(fechaAgenda, fechaAgenda).catch((e) => { console.warn("[cancelaciones]", e); return []; }),
      cobrosFijosEntre(fechaAgenda, fechaAgenda),
      T.obtenerReglas(),
    ]);
    if (n !== pedidoAgenda || !cont.isConnected) return;
    const items = [];
    // Los que no se juegan (con su motivo) se siguen viendo; el cierre en la web de su horario va en la misma tarjeta.
    const suspendidos = suspendidosDelDia(fechaAgenda, { reservas, fijos, bloqueos, cancelaciones });
    const cierres = new Set(suspendidos.map((s) => s.id));
    for (const o of ocupados) {
      if (o.tipo === "reserva" || (o.tipo === "bloqueo" && cierres.has(o.ref.id))) continue;
      if (o.desde < 0 && o.hasta <= 480) continue; // empezó el día anterior y terminó de madrugada: se ve en ese día
      items.push({ desde: o.desde, hasta: o.hasta, tipo: o.tipo, ref: o.ref });
    }
    // Las eliminadas (canceladas) y vencidas no se muestran: quedan guardadas en la base como historial.
    for (const r of reservas.filter((x) => !["cancelada", "expirada"].includes(x.estado) && !(x.estado === "pendiente_pago" && x.vence_retencion && minutosHasta(x.vence_retencion) < -30))) items.push({ desde: minutosDesde(fechaAgenda, r.inicio), hasta: minutosDesde(fechaAgenda, r.fin), tipo: "reserva", ref: r });
    for (const s of suspendidos) items.push({ ...s, tipo: "suspendido", suspendido: true, tomado: ocupados.some((o) => o.ref.id !== s.id && seSuperponen(s.desde, s.hasta, o.desde, o.hasta)) });
    // Turnos fijos de jugadores: su cobro es el de esta fecha, no el de todas las semanas.
    for (const i of items) if ((i.tipo === "fijo" || i.fijo) && i.ref.tipo !== "clase") {
      i.cobro = cobrosFijos.find((c) => c.id === idCobroFijo(i.ref.id, fechaAgenda)) || null;
      i.precio = precioFijo(i.ref, reglas.duraciones);
      i.tarifas = reglas.duraciones;
    }
    items.sort((a, b) => a.desde - b.desde);
    const faltaFijos = items.reduce((s, i) => s + (i.tipo === "fijo" && i.ref.tipo !== "clase" && debeFijo(fechaAgenda, i.cobro) ? i.precio : 0), 0);
    const juegan = items.filter((i) => i.tipo === "fijo" || (i.tipo === "reserva" && i.ref.estado === "confirmada"));
    const ahora = fechaAgenda === T.diaDeTurno(new Date().toISOString()) ? minutosDesde(fechaAgenda, new Date().toISOString()) : null;
    $("#ag-lluvia").disabled = false;
    $("#ag-lluvia").onclick = () => abrirLluvia({ fecha: fechaAgenda, ahora, turnos: juegan.map((i) => ({ ...i, fijo: i.tipo === "fijo" })), alGuardar: pintarAgenda });

    const activas = reservas.filter((r) => ["confirmada", "jugada"].includes(r.estado));
    const resumen = `<div class="stats ag-stats">
      <div class="stat"><span class="ag-stat-ico" aria-hidden="true">🎾</span><div class="stat__valor">${activas.length}</div><div class="stat__etiqueta">Reservas</div></div>
      <div class="stat"><span class="ag-stat-ico" aria-hidden="true">📌</span><div class="stat__valor">${items.filter((i) => i.tipo === "fijo").length}</div><div class="stat__etiqueta">Turnos fijos</div></div>
      <div class="stat"><span class="ag-stat-ico" aria-hidden="true">💵</span><div class="stat__valor">${formatoPesos(activas.filter((r) => !r.saldo_cobrado && r.tipo !== "clase").reduce((t, r) => t + (r.precio_total - (r.sena_pagada ? r.sena : 0)), faltaFijos))}</div><div class="stat__etiqueta">Falta cobrar</div></div>
      <div class="stat"><span class="ag-stat-ico" aria-hidden="true">🟢</span><div class="stat__valor">${calcularHorarios({ duracion: 90, ocupados }).filter((h) => h.libre).length}</div><div class="stat__etiqueta">Inicios libres (1:30 h)</div></div>
    </div>${htmlCobradoDia(reservas.filter((r) => T.diaDeTurno(r.inicio) === fechaAgenda), cobrosFijos)}${htmlLluvia(cancelaciones)}`;
    cont.onclick = (e) => accionAgenda(e, { reservas, items, clases: new Map(), consumo: new Map() });

    if (!items.length) {
      cont.innerHTML = resumen + `<div class="vacio">No hay nada agendado este día.</div>`;
      return;
    }
    const clases = new Map(items.filter((i) => i.tipo !== "suspendido" && i.ref?.tipo === "clase").map((i) => {
      const clase = i.tipo === "fijo" ? Cobros.claseDeFijo(i.ref, fechaAgenda, i.desde) : Cobros.claseDeReserva(i.ref);
      const clave = Cobros.claveDe(clase);
      return [clave, { clase, cobros: cobros.filter((c) => claveClase(c) === clave) }];
    }));
    // La cuenta de la cantina de cada turno (vacía si todavía no consumieron nada).
    const consumo = new Map(items.filter((i) => !["bloqueo", "suspendido"].includes(i.tipo)).map((i) => {
      const nueva = i.tipo === "fijo" ? Consumos.cuentaDeFijo(i.ref, fechaAgenda, i.desde) : Consumos.cuentaDeReserva(i.ref);
      return [i.ref.id, cuentas.find((c) => c.id === nueva.id) || nueva];
    }));
    cont.innerHTML = resumen + items.map((i) => itemAgenda(i, clases, consumo)).join("");
    cont.onclick = (e) => accionAgenda(e, { reservas, clases, consumo, items });
  } catch (e) {
    if (n !== pedidoAgenda || !cont.isConnected) return;
    if (silencioso === true && cont.querySelector(".ag-item, .vacio")) return console.warn("[agenda]", e);
    cartelError(cont, e, { titulo: "No pudimos cargar esta parte", reintentar: () => pintarAgenda() });
  }
}

const ICO = {
  wsp: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20.5 3.5A11 11 0 0 0 3.2 17l-1.2 4.5 4.6-1.2A11 11 0 1 0 20.5 3.5Zm-8.5 17a9 9 0 0 1-4.6-1.3l-.3-.2-2.7.7.7-2.6-.2-.3a9 9 0 1 1 7.1 3.7Zm5-6.7c-.3-.1-1.6-.8-1.8-.9-.3-.1-.4-.1-.6.1l-.8 1c-.2.2-.3.2-.6.1a7.4 7.4 0 0 1-3.7-3.2c-.3-.5.3-.4.8-1.4.1-.2 0-.3 0-.5l-.8-2c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.2 5.2 0 0 0 1.1 2.7 11.8 11.8 0 0 0 4.5 4c1.7.7 2.4.8 3.2.6.5-.1 1.6-.6 1.8-1.3.2-.6.2-1.1.2-1.3-.1-.1-.3-.2-.6-.3Z" fill="currentColor"/></svg>`,
  ok: "✓",
};

/** Renglón de la Agenda con lo cobrado de los turnos del día, separado por forma de pago. */
function htmlCobradoDia(reservas, cobrosFijos) {
  const formas = totalesPorForma([...reservas.filter((r) => r.tipo !== "clase" && ["confirmada", "jugada", "ausente"].includes(r.estado)), ...cobrosFijos.map(comoTurno)]);
  if (!formas.length) return "";
  return `<p class="ag-cobrado"><strong>Cobrado ${formatoPesos(formas.reduce((s, f) => s + f.monto, 0))}</strong>${formas.map((f) => `<span>${f.texto} <b>${formatoPesos(f.monto)}</b></span>`).join("")}</p>`;
}

function minutosHasta(iso) { return Math.round((new Date(iso).getTime() - Date.now()) / 60000); }

/** Renglón de la Agenda cuando el día está anotado como lluvioso. */
function htmlLluvia(cancelaciones) {
  const lluvia = cancelaciones.filter((c) => c.motivo === "lluvia");
  if (!lluvia.length) return "";
  const n = lluvia.filter((c) => c.tipo !== "dia").length;
  return `<p class="ag-lluvia"><strong>🌧️ Día de lluvia</strong>${n ? `<span>${n} ${n === 1 ? "turno suspendido" : "turnos suspendidos"}</span>` : ""}${lluvia.some((c) => c.tipo === "dia") && !n ? `<button type="button" class="btn btn--fantasma btn--chico" data-no-llovio>No llovió</button>` : ""}</p>`;
}

/** Datos y botones de cobro de una clase en la Agenda. */
function cobroAgenda(clave, clases) {
  const { cobros } = clases.get(clave);
  const falta = cobros.some((c) => !c.cobrado);
  return {
    datos: resumenCobroClase(cobros),
    botones: `${falta ? `<button class="btn btn--primario btn--chico" data-cobre-clase="${clave}">Cobré todo</button>` : ""}
      <button class="btn btn--${cobros.length ? "secundario" : "primario"} btn--chico" data-cobro-clase="${clave}">${cobros.length ? "Ver cobro" : "Anotar cobro"}</button>`,
  };
}

/** Datos y botón de cobro de un turno fijo en la fecha que se está viendo. */
function cobroFijoAgenda({ ref, cobro, precio }) {
  if (!cobro) return {
    datos: debeFijo(fechaAgenda, cobro) && precio ? `<span class="ag-plata ag-plata--cobrar">Cobrar ${formatoPesos(precio)}</span>` : "",
    botones: `<button class="btn btn--primario btn--chico" data-cobro-fijo="${ref.id}">Cobré el turno</button>`,
  };
  return { datos: `<button type="button" class="ag-plata ag-plata--ok ag-plata--editar" data-cobro-fijo="${ref.id}" title="Cambiar el cobro">Cobrado ${formatoPesos(cobro.monto)} · ${textoSaldo(comoTurno(cobro))}${cobro.destino ? ` a ${escapar(cobro.destino)}` : ""} ${ICO.ok}</button>`, botones: "" };
}

/** Marca de los cambios que todavía no llegaron a la web. */
const sinSubir = (x) => (x._conflicto ? `<button type="button" class="estado estado--revisar" data-revisar>⚠️ Para revisar</button>` : x._pendiente ? `<span class="estado estado--sin-subir">⏳ Sin subir</span>` : "");

function itemAgenda(i, clases, consumo) {
  const desde = minutosAHora(i.desde), hasta = minutosAHora(i.hasta);
  const dur = duracionTexto(i.hasta - i.desde);
  const hora = `<div class="ag-hora"><strong>${desde}</strong><span>${hasta}</span><small>${dur}</small></div>`;
  if (i.evento) {
    return `<article class="ag-item ag-item--suspendido">${hora}
      <div class="ag-cuerpo">
        <div class="ag-cabeza"><h3>${escapar(i.ref.nombre)}</h3><span class="estado estado--suspendido">${i.baja.tipo === "torneo" ? "Torneo cancelado" : "Evento cancelado"}</span>${sinSubir(i.baja)}</div>
        <div class="ag-datos">${htmlCancelado(i.baja)}<span>${i.tomado ? "El horario ya se volvió a ocupar" : "Libre en la web"}</span></div>
        <div class="ag-acciones">${botonesCancelado(i.baja)}</div>
      </div></article>`;
  }
  if (i.tipo === "suspendido") {
    const r = i.ref, sena = !i.fijo && r.tipo !== "clase" && r.sena_pagada;
    return `<article class="ag-item ag-item--suspendido">${hora}
      <div class="ag-cuerpo">
        <div class="ag-cabeza"><h3>${escapar(r.nombre)}</h3><span class="estado estado--suspendido">${r.tipo === "clase" ? "Clase cancelada" : i.fijo ? "No viene" : "Cancelado"}</span>${sinSubir(i.baja || i.ref)}</div>
        <div class="ag-datos"><span class="ag-motivo">${motivoDe(i.baja?.motivo).icono} ${escapar(textoMotivo(i.baja))}</span>
          <span>${i.tomado ? "Otra persona tomó el horario" : i.cerrado ? "Cerrado en la web" : "Libre en la web"}</span>${r.celular ? `<a class="ag-wsp" href="https://wa.me/${escapar(r.celular)}" target="_blank" rel="noopener">${ICO.wsp}${celularLegible(r.celular)}</a>` : ""}
          ${i.cobro ? `<span class="ag-plata ag-plata--ok">Pagó ${formatoPesos(i.cobro.monto)}</span>` : ""}
          ${sena ? `<span class="ag-plata ag-plata--cobrar">Había pagado ${formatoPesos(r.saldo_cobrado ? r.precio_total : r.sena)}</span>` : ""}</div>
        <div class="ag-acciones"><button class="btn btn--secundario btn--chico" data-motivo-de="${i.id}">${i.baja ? "Cambiar motivo" : "Poner motivo"}</button>${i.tomado ? "" : `<button class="btn btn--fantasma btn--chico" data-reponer="${i.id}">${r.tipo === "clase" ? "Deshacer: sí se da" : "Deshacer: sí viene"}</button>`}</div>
      </div></article>`;
  }
  const cantina = i.tipo === "bloqueo" ? null : resumenConsumo(consumo.get(i.ref.id));
  const btnCantina = `<button class="btn btn--secundario btn--chico" data-consumo="${i.ref.id}">🍺 Consumos</button>`;
  if (i.tipo === "fijo") {
    const f = i.ref;
    const cobro = f.tipo === "clase" ? cobroAgenda(`f:${f.id}:${fechaAgenda}`, clases) : cobroFijoAgenda(i);
    return `<article class="ag-item ag-item--fijo">${hora}
      <div class="ag-cuerpo">
        <div class="ag-cabeza"><h3>${escapar(f.nombre)}</h3><span class="estado estado--fijo">${f.tipo === "clase" ? "Clase fija" : "Fijo"}</span>${i.cobro ? sinSubir(i.cobro) : ""}</div>
        <div class="ag-datos"><span>Todos los ${DIAS_SEMANA[f.dia_semana].toLowerCase()}</span>${f.celular ? `<a class="ag-wsp" href="https://wa.me/${escapar(f.celular)}" target="_blank" rel="noopener">${ICO.wsp}${celularLegible(f.celular)}</a>` : ""}${cobro.datos}${cantina}</div>
        <div class="ag-acciones">${cobro.botones}${btnCantina}<button class="btn btn--secundario btn--chico" data-editar-fijo="${f.id}">Editar</button><button class="btn btn--fantasma btn--chico" data-liberar-fijo="${f.id}">${f.tipo === "clase" ? "Cancelar clase" : "No viene esta semana"}</button></div>
      </div></article>`;
  }
  if (i.tipo === "bloqueo") {
    return `<article class="ag-item ag-item--bloqueo">${hora}
      <div class="ag-cuerpo"><div class="ag-cabeza"><h3>${escapar(i.ref.etiqueta || i.ref.motivo || "Cancha bloqueada")}</h3><span class="estado estado--bloqueo">${i.ref.etiqueta ? (i.ref.torneo_id || /torneo|copa|cpv/i.test(i.ref.etiqueta) ? "🏆 Torneo" : "📣 Evento") : "Ocupado"}</span>${sinSubir(i.ref)}</div>
        ${i.ref.etiqueta ? `<p class="texto-suave" style="margin:2px 0 0;font-size:.85rem">Se ve en la web${i.ref.imagen_url ? " · 🖼️ con flyer" : ""}${i.ref.motivo && i.ref.motivo !== i.ref.etiqueta ? ` · Nota: ${escapar(i.ref.motivo)}` : ""}</p>` : ""}
        <div class="ag-acciones">${T.esTorneo(i.ref) ? `<button class="btn btn--secundario btn--chico" data-consumo-torneo="${i.ref.id}">🍺 Consumos</button>` : ""}<button class="btn btn--fantasma btn--chico" data-cancelar-evento="${i.ref.id}">Cancelar con motivo</button><button class="btn btn--fantasma btn--chico${i.ref.etiqueta ? " btn--peligro-suave" : ""}" data-liberar-bloqueo="${i.ref.id}">${i.ref.etiqueta ? "Eliminar" : "Liberar horario"}</button></div></div></article>`;
  }
  const r = i.ref;
  const esClase = r.tipo === "clase";
  let estadoTxt = ETQ[r.estado] || r.estado;
  if (r.estado === "pendiente_pago" && r.vence_retencion) {
    const m = minutosHasta(r.vence_retencion);
    estadoTxt = m > 0 ? `Esperando pago · ${m} min` : "Pago no completado";
  }
  const cobro = esClase ? cobroAgenda(`r:${r.id}`, clases) : null;
  const datos = esClase
    ? `<span>Clase</span>${cobro.datos}`
    : `${r.celular ? `<a class="ag-wsp" href="https://wa.me/${escapar(r.celular)}" target="_blank" rel="noopener" aria-label="WhatsApp de ${escapar(r.nombre)}">${ICO.wsp}${celularLegible(r.celular)}</a>` : ""}
       <span>${r.canal === "admin" ? "Manual" : "Web"}</span>
       <span class="ag-plata ${r.sena_pagada ? "ag-plata--ok" : ""}">Seña ${r.sena_pagada ? `${formatoPesos(r.sena)} ${ICO.ok}` : "sin pagar"}</span>
       ${r.saldo_cobrado
      ? `<button type="button" class="ag-plata ag-plata--ok ag-plata--editar" data-saldo="${r.id}" title="Cambiar la forma de pago">Saldo cobrado · ${textoSaldo(r) || "¿cómo pagó?"}${r.saldo_destino ? ` a ${escapar(r.saldo_destino)}` : ""} ${ICO.ok}</button>`
      : `<span class="ag-plata ag-plata--cobrar">Cobrar ${formatoPesos(montoSaldo(r))}</span>`}`;
  return `<article class="ag-item ag-item--${esClase ? "clase" : r.estado}">${hora}
    <div class="ag-cuerpo">
      <div class="ag-cabeza"><h3>${escapar(r.nombre)}</h3><span class="estado estado--${r.estado}">${escapar(estadoTxt)}</span>${sinSubir(r)}</div>
      <div class="ag-datos">${datos}${cantina}</div>
      ${r.notas && !esClase ? `<p class="ag-nota">📝 ${escapar(r.notas)}</p>` : ""}
      ${r.estado === "confirmada" ? `<div class="ag-acciones">
        ${!r.saldo_cobrado && !esClase ? `<button class="btn btn--primario btn--chico" data-saldo="${r.id}">Cobré el saldo</button>` : ""}
        ${esClase ? cobro.botones : ""}
        ${btnCantina}
        <button class="btn btn--${esClase ? "fantasma" : "secundario"} btn--chico" data-editar-res="${r.id}">Editar</button>
        ${esClase ? "" : `<button class="btn btn--fantasma btn--chico" data-ausente="${r.id}">No vino</button>`}
        <button class="btn btn--fantasma btn--chico" data-suspender-res="${r.id}">${esClase ? "Cancelar clase" : "Cancelar con motivo"}</button>
        <button class="btn btn--fantasma btn--chico btn--peligro-suave" data-cancelar="${r.id}">Eliminar</button>
      </div>` : ""}
    </div>
  </article>`;
}

async function accionAgenda(e, { reservas, clases, consumo, items }) {
  const b = e.target.closest("button");
  if (!b) return;
  if ("revisar" in b.dataset) return abrirPendientes();
  const buscar = (id) => reservas.find((r) => r.id === id);
  if (b.dataset.cobroClase) return abrirCobroClase(clases.get(b.dataset.cobroClase).clase, pintarAgenda);
  if (b.dataset.consumo) return abrirCuentaConsumo(consumo.get(b.dataset.consumo), pintarAgenda);
  if (b.dataset.consumoTorneo) {
    const t = items.find((i) => i.ref.id === b.dataset.consumoTorneo).ref;
    return nuevaEnTorneo({ torneo: { id: t.torneo_id || null, nombre: t.etiqueta || t.motivo }, alCambiar: pintarAgenda });
  }
  if (escucharCancelado(b, items.filter((i) => i.evento).map((i) => i.baja), pintarAgenda)) return;
  if (b.dataset.cancelarEvento) return conBoton(b, async () => abrirCancelarEvento(await objetivoDeBloqueo(items.find((i) => i.tipo === "bloqueo" && i.ref.id === b.dataset.cancelarEvento).ref), pintarAgenda));
  if (b.dataset.saldo) return abrirCobrarSaldo(buscar(b.dataset.saldo), pintarAgenda);
  if (b.dataset.cobroFijo) {
    const i = items.find((x) => x.tipo === "fijo" && x.ref.id === b.dataset.cobroFijo);
    return abrirCobrarFijo({ ...i, fijo: i.ref, fecha: fechaAgenda }, pintarAgenda);
  }
  if (b.dataset.cobreClase) return cobrarTodo(b, clases.get(b.dataset.cobreClase).cobros, pintarAgenda);
  if (b.dataset.ausente) {
    if (!(await confirmar("¿Marcar que no se presentó? La seña no se devuelve."))) return;
    await conBoton(b, () => T.actualizarReserva(b.dataset.ausente, { estado: "ausente" }));
  } else if (b.dataset.editarRes) {
    return formEditarReserva(buscar(b.dataset.editarRes), pintarAgenda);
  } else if (b.dataset.editarFijo) {
    const f = (await T.listarFijos()).find((x) => x.id === b.dataset.editarFijo);
    return formFijo(f, pintarAgenda);
  } else if (b.dataset.cancelar) {
    const r = buscar(b.dataset.cancelar);
    if (!(await confirmar(`¿Eliminar ${r.tipo === "clase" ? "la clase" : "el turno"} de ${r.nombre}? El horario queda libre.`, { si: "Eliminar", peligro: true }))) return;
    await conBoton(b, () => T.cancelarReserva(r, true));
  } else if (b.dataset.liberarBloqueo) {
    const { ref } = items.find((i) => i.tipo === "bloqueo" && i.ref.id === b.dataset.liberarBloqueo);
    if (!(await confirmar(ref.etiqueta ? `¿Eliminar "${ref.etiqueta}"? Se borra con su flyer, el horario queda libre y no se puede deshacer. Si se suspendió, usá "Cancelar con motivo".` : "¿Liberar este horario? Vuelve a quedar disponible en la web.", ref.etiqueta ? { si: "Eliminar", peligro: true } : { si: "Liberar" }))) return;
    await conBoton(b, () => T.borrarBloqueo(b.dataset.liberarBloqueo));
  } else if (b.dataset.liberarFijo) {
    const i = items.find((x) => x.tipo === "fijo" && x.ref.id === b.dataset.liberarFijo);
    return abrirMotivo({ ...i, fijo: true }, fechaAgenda, pintarAgenda);
  } else if (b.dataset.suspenderRes) {
    return abrirMotivo({ ...items.find((x) => x.tipo === "reserva" && x.ref.id === b.dataset.suspenderRes), fijo: false }, fechaAgenda, pintarAgenda);
  } else if (b.dataset.motivoDe) {
    return abrirMotivo(items.find((x) => x.id === b.dataset.motivoDe), fechaAgenda, pintarAgenda);
  } else if (b.dataset.reponer) {
    const i = items.find((x) => x.id === b.dataset.reponer);
    if (!(await conBoton(b, async () => { await reponer(i, fechaAgenda); return true; }))) return;
  } else if ("noLlovio" in b.dataset) {
    if (!(await conBoton(b, async () => { await quitarLluvia(fechaAgenda); return true; }))) return;
  } else return;
  toast("Listo.");
  pintarAgenda();
}

function sinHorarios(cont, e) {
  console.warn("[horarios]", e);
  cont.innerHTML = `<div class="texto-suave">${escapar(mensajeAmigable(e))}</div>`;
}

/** Agendar un turno vendido por WhatsApp, teléfono o en persona: ocupa la cancha igual que una reserva online. */
async function formReservaManual() {
  const reglas = await T.obtenerReglas();
  const hoy = hoyAR();
  const base = fechaAgenda < hoy ? hoy : fechaAgenda;
  const dias = Array.from({ length: 28 }, (_, i) => sumarDias(hoy, i));
  // El turno de 1 h solo lo agenda el admin (para huecos cortos): si no tiene tarifa cargada, el precio se escribe a mano.
  const duraciones = reglas.duraciones.some((d) => d.minutos === 60) ? reglas.duraciones : [{ minutos: 60, precio: null }, ...reglas.duraciones];
  const precioDe = (min) => duraciones.find((d) => d.minutos === min)?.precio ?? null;
  const estado = { fecha: dias.includes(base) ? base : hoy, duracion: reglas.duraciones[0]?.minutos || 90, inicio: null, pago: "nada", forma: null, canal: "WhatsApp" };
  const m = modal({
    titulo: "Agendar turno",
    contenido: `<form class="form carga-clases" id="f-manual">
      <p class="texto-suave" style="margin:0">Para turnos vendidos por WhatsApp, teléfono o en persona. El horario queda ocupado en la web al instante.</p>
      <div class="campo"><label>Día</label><div class="dias" id="rm-dias">${dias.map((f) => { const p = partesDia(f); return `<button type="button" class="dia" data-fecha="${f}" aria-pressed="${f === estado.fecha}">${p.corto}<strong>${p.numero}</strong>${p.mes}</button>`; }).join("")}</div></div>
      <div class="campo"><label>Duración</label><div class="segmentado" id="rm-dur">${duraciones.map((d) => `<button type="button" data-dur="${d.minutos}" aria-pressed="${d.minutos === estado.duracion}">${duracionTexto(d.minutos)}${d.precio === null ? "" : " · " + formatoPesos(d.precio)}</button>`).join("")}</div></div>
      <div class="campo" id="rm-precio" hidden><label for="rm-precio-valor">Precio del turno ($)</label><input id="rm-precio-valor" name="precio" type="number" inputmode="numeric" min="0" step="1" placeholder="Ej. 15000"></div>
      <div class="campo"><label>Horario</label><div class="horarios horarios--carga" id="rm-horas"></div></div>
      <div class="fila-2">
        <div class="campo"><label>Apellido y nombre</label><input name="nombre" required autocomplete="off" placeholder="Ej. Pérez Juan"></div>
        <div class="campo"><label>Celular (opcional)</label><input name="celular" type="tel" inputmode="tel" placeholder="3455454907"></div>
      </div>
      <div class="campo"><label>¿Cómo lo vendiste?</label><div class="segmentado" id="rm-canal">${["WhatsApp", "Teléfono", "En persona", "Otro"].map((c) => `<button type="button" data-canal="${c}" aria-pressed="${c === estado.canal}">${c}</button>`).join("")}</div></div>
      <div class="campo"><label>Pago</label><div class="segmentado" id="rm-pago">
        <button type="button" data-pago="nada" aria-pressed="true">Paga en la cancha</button>
        <button type="button" data-pago="sena" aria-pressed="false">Pagó la seña</button>
        <button type="button" data-pago="todo" aria-pressed="false">Pagó todo</button></div></div>
      <div class="campo" id="rm-forma" hidden><label>¿Cómo te pagó?</label><div class="segmentado">${FORMAS_PAGO.map((x) => `<button type="button" data-forma="${x.id}" aria-pressed="false">${x.texto}</button>`).join("")}</div></div>
      <div class="campo"><label>Notas</label><input name="notas" placeholder="Opcional"></div>
      <div class="carga-clases__pie"><button class="btn btn--primario btn--bloque btn--grande" type="submit" id="rm-guardar" disabled>Elegí un horario</button></div>
    </form>`,
  });
  const f = m.nodo.querySelector("#f-manual");
  const $m = (sel) => m.nodo.querySelector(sel);
  const marcar = (cont, attr, valor) => $m(cont).querySelectorAll(`[${attr}]`).forEach((x) => x.setAttribute("aria-pressed", x.getAttribute(attr) === String(valor)));
  const boton = () => {
    const b = $m("#rm-guardar");
    b.disabled = estado.inicio === null;
    b.textContent = estado.inicio === null ? "Elegí un horario" : `Agendar · ${etiquetaDia(estado.fecha)} ${minutosAHora(estado.inicio)} a ${minutosAHora(estado.inicio + estado.duracion)}`;
  };
  const pintarHoras = async () => {
    const cont = $m("#rm-horas");
    cont.innerHTML = `<div class="texto-suave">Cargando…</div>`;
    const horarios = await T.horariosDelDia(estado.fecha, estado.duracion).catch((e) => sinHorarios(cont, e));
    if (!horarios) return;
    if (estado.inicio !== null && !horarios.some((h) => h.inicio === estado.inicio && h.libre)) estado.inicio = null;
    cont.innerHTML = horarios.map((h) => {
      const sel = h.inicio === estado.inicio;
      return `<button type="button" class="horario ${sel ? "horario--elegido" : h.libre ? "horario--libre" : "horario--ocupado"}" data-ini="${h.inicio}" ${h.libre ? "" : "disabled"}>${minutosAHora(h.inicio)}<small>${h.libre ? (sel ? "✔ " : "a ") + minutosAHora(h.inicio + estado.duracion) : "ocupado"}</small></button>`;
    }).join("") || `<div class="texto-suave">No quedan horarios este día.</div>`;
    boton();
  };
  $m("#rm-dias").onclick = (e) => { const b = e.target.closest("[data-fecha]"); if (!b) return; estado.fecha = b.dataset.fecha; marcar("#rm-dias", "data-fecha", estado.fecha); pintarHoras(); };
  $m("#rm-dur").onclick = (e) => { const b = e.target.closest("[data-dur]"); if (!b) return; estado.duracion = Number(b.dataset.dur); marcar("#rm-dur", "data-dur", estado.duracion); $m("#rm-precio").hidden = precioDe(estado.duracion) !== null; pintarHoras(); };
  $m("#rm-horas").onclick = (e) => { const b = e.target.closest("[data-ini]"); if (!b || b.disabled) return; estado.inicio = Number(b.dataset.ini); pintarHoras(); };
  $m("#rm-canal").onclick = (e) => { const b = e.target.closest("[data-canal]"); if (!b) return; estado.canal = b.dataset.canal; marcar("#rm-canal", "data-canal", estado.canal); };
  $m("#rm-pago").onclick = (e) => { const b = e.target.closest("[data-pago]"); if (!b) return; estado.pago = b.dataset.pago; marcar("#rm-pago", "data-pago", estado.pago); $m("#rm-forma").hidden = estado.pago === "nada"; };
  $m("#rm-forma").onclick = (e) => { const b = e.target.closest("[data-forma]"); if (!b) return; estado.forma = b.dataset.forma; marcar("#rm-forma", "data-forma", estado.forma); };
  pintarHoras();
  setTimeout(() => $m(`#rm-dias [data-fecha="${estado.fecha}"]`)?.scrollIntoView({ inline: "center", block: "nearest" }), 50);
  f.onsubmit = async (e) => {
    e.preventDefault();
    if (estado.inicio === null) return;
    const d = datosFormulario(f);
    if (!d.nombre.trim()) return toast("Poné el nombre de quién reservó.", "error");
    const cel = d.celular ? normalizarCelular(d.celular) : null;
    if (d.celular && !cel) return toast("Revisá el celular.", "error");
    const precio = precioDe(estado.duracion) ?? Number(d.precio);
    if (!(precio > 0)) { toast("Poné el precio del turno.", "error"); return f.precio.focus(); }
    if (estado.pago !== "nada" && !estado.forma) return toast("Elegí cómo te pagó.", "error");
    const boton = e.submitter || $m("#rm-guardar");
    const destino = estado.pago === "nada" ? null : await pedirDestino(estado.forma);
    if (destino === undefined) return;
    const notas = [`Vendido por ${estado.canal}`, d.notas].filter(Boolean).join(" · ");
    conBoton(boton, async () => {
      const nueva = await T.crearReservaManual({ fecha: estado.fecha, inicio: estado.inicio, duracion: estado.duracion, precio, nombre: d.nombre.trim(), celular: cel, senaPagada: estado.pago !== "nada", saldoCobrado: estado.pago === "todo", formaPago: estado.forma, destino, notas });
      m.cerrar();
      if (!nueva._pendiente) toast("Turno agendado. Ya figura ocupado en la web.");
      fechaAgenda = estado.fecha;
      agenda();
    });
  };
}

/** Marcar un rango como ocupado (sin cliente): turno vendido, mantenimiento, o un torneo / evento con nombre visible en la web. */
async function formMarcarOcupado(alGuardar = null) {
  const hoy = hoyAR();
  const base = fechaAgenda < hoy ? hoy : fechaAgenda;
  const dias = Array.from({ length: 60 }, (_, i) => sumarDias(hoy, i));
  const horas = []; for (let x = 480; x <= 1590; x += 30) horas.push(x);
  const torneos = (await listarTorneos().catch(() => [])).filter((t) => !torneoTerminado(t));
  const estado = { fecha: dias.includes(base) ? base : hoy, tipo: "ocupado", torneo_id: null };
  const m = modal({
    titulo: "Marcar horario ocupado",
    contenido: `<form class="form" id="f-oc">
      <p class="texto-suave" style="margin:0">En la web ese horario aparece ocupado y nadie lo puede reservar.</p>
      <div class="campo"><label>Día</label><div class="dias" id="oc-dias">${dias.map((f) => { const p = partesDia(f); return `<button type="button" class="dia" data-fecha="${f}" aria-pressed="${f === estado.fecha}">${p.corto}<strong>${p.numero}</strong>${p.mes}</button>`; }).join("")}</div></div>
      <div class="chips"><button type="button" class="chip-btn" data-rango="dia">Todo el día</button><button type="button" class="chip-btn" data-rango="cierre">Hasta el cierre</button></div>
      <div class="fila-2">
        <div class="campo"><label>Desde</label><select name="desde">${horas.slice(0, -1).map((x) => `<option value="${x}" ${x === 1080 ? "selected" : ""}>${minutosAHora(x)}</option>`).join("")}</select></div>
        <div class="campo"><label>Hasta</label><select name="hasta">${horas.slice(1).map((x) => `<option value="${x}" ${x === 1170 ? "selected" : ""}>${x === 1590 ? "02:30 (cierre)" : minutosAHora(x)}</option>`).join("")}</select></div>
      </div>
      <div class="campo"><label>¿Qué se ve en la web?</label><div class="segmentado" id="oc-tipo">
        <button type="button" data-t="ocupado" aria-pressed="true">Solo "ocupado"</button>
        <button type="button" data-t="torneo" aria-pressed="false">🏆 Torneo</button>
        <button type="button" data-t="evento" aria-pressed="false">📣 Evento</button></div></div>
      <div id="oc-publico" hidden>
        ${torneos.length ? `<div class="campo"><label>Torneo del club (opcional)</label><select id="oc-torneo"><option value="">— Otro / externo —</option>${torneos.map((t) => `<option value="${t.id}">${escapar(t.nombre)}</option>`).join("")}</select></div>` : ""}
        <div class="campo"><label>Nombre que ve la gente</label><input name="etiqueta" maxlength="90" placeholder="Ej. CPV · Tu Bazar en Línea vs Veremos que sale"></div>
        <div class="campo"><label>Flyer (opcional)</label><input type="file" name="flyer" accept="image/*,.heic,.heif"><small class="texto-suave">Se ve en Próximos torneos (Inicio y Torneos), en Turnos y en el Calendario.</small></div>
        <div class="campo"><label>Equipos / jugadores (opcional, se ve en la web)</label><textarea name="detalle" rows="4" maxlength="1500" placeholder="Ej. VEREMOS QUE SALE&#10;5ª López&#10;…"></textarea></div>
      </div>
      <div class="campo"><label>Nota privada (solo la ves vos)</label><input name="motivo" value="Ocupado">
        <div class="chips" style="margin-top:8px" id="oc-motivos">${["Turno vendido", "Mantenimiento", "Lluvia", "Evento", "Uso del club"].map((t) => `<button type="button" class="chip-btn" data-mot="${t}">${t}</button>`).join("")}</div></div>
      <button class="btn btn--primario btn--bloque" type="submit">Marcar ocupado</button></form>`,
  });
  const f = m.nodo.querySelector("#f-oc");
  const $m = (sel) => m.nodo.querySelector(sel);
  $m("#oc-dias").onclick = (e) => { const b = e.target.closest("[data-fecha]"); if (!b) return; estado.fecha = b.dataset.fecha; m.nodo.querySelectorAll("#oc-dias [data-fecha]").forEach((x) => x.setAttribute("aria-pressed", x === b)); };
  $m("#oc-motivos").onclick = (e) => { const b = e.target.closest("[data-mot]"); if (b) f.motivo.value = b.dataset.mot; };
  m.nodo.querySelector("[data-rango]").parentElement.onclick = (e) => {
    const b = e.target.closest("[data-rango]"); if (!b) return;
    if (b.dataset.rango === "dia") f.desde.value = "480";
    f.hasta.value = "1590";
  };
  $m("#oc-tipo").onclick = (e) => {
    const b = e.target.closest("[data-t]"); if (!b) return;
    estado.tipo = b.dataset.t;
    m.nodo.querySelectorAll("#oc-tipo [data-t]").forEach((x) => x.setAttribute("aria-pressed", x === b));
    $m("#oc-publico").hidden = estado.tipo === "ocupado";
    if (estado.tipo !== "ocupado" && (!f.motivo.value || f.motivo.value === "Ocupado")) f.motivo.value = estado.tipo === "torneo" ? "Torneo" : "Evento";
    if (estado.tipo !== "ocupado") setTimeout(() => f.etiqueta.focus(), 30);
  };
  $m("#oc-torneo")?.addEventListener("change", (e) => {
    estado.torneo_id = e.target.value || null;
    const t = torneos.find((x) => x.id === estado.torneo_id);
    if (t) { f.etiqueta.value = t.nombre; f.motivo.value = t.nombre; }
  });
  setTimeout(() => m.nodo.querySelector(`#oc-dias [data-fecha="${estado.fecha}"]`)?.scrollIntoView({ inline: "center", block: "nearest" }), 50);
  f.onsubmit = (e) => {
    e.preventDefault();
    const desde = Number(f.desde.value), hasta = Number(f.hasta.value);
    if (hasta <= desde) return toast("La hora de fin tiene que ser después del inicio.", "error");
    const etiqueta = estado.tipo === "ocupado" ? null : f.etiqueta.value.trim();
    if (estado.tipo !== "ocupado" && !etiqueta) return toast("Poné el nombre que va a ver la gente.", "error");
    conBoton(e.submitter, async () => {
      const pisa = (await T.ocupacionDia(estado.fecha)).filter((o) => o.tipo !== "bloqueo" && o.desde < hasta && desde < o.hasta);
      if (pisa.length) {
        const lista = pisa.map((o) => `${minutosAHora(o.desde)} a ${minutosAHora(o.hasta)}`).join(", ");
        if (!(await confirmar(`Ese rango se cruza con ${pisa.length === 1 ? "un turno ya agendado" : "turnos ya agendados"} (${lista}). Esos turnos no se borran. ¿Marcar ocupado igual?`, { si: "Marcar igual" }))) return;
      }
      let imagen_url = null;
      const archivo = estado.tipo !== "ocupado" && f.flyer?.files?.[0];
      if (archivo) {
        const { subirImagen } = await import("../servicios/archivos.js");
        imagen_url = await subirImagen(archivo, "eventos", { maximo: 1600 });
      }
      const detalle = estado.tipo === "ocupado" ? null : f.detalle.value.trim() || null;
      await T.crearBloqueo({ fecha: estado.fecha, desde, hasta, motivo: f.motivo.value.trim() || etiqueta || "Ocupado", etiqueta, torneo_id: estado.tipo === "torneo" ? estado.torneo_id : null, imagen_url, detalle });
      m.cerrar();
      toast(etiqueta ? `Listo: "${etiqueta}" ocupa de ${minutosAHora(desde)} a ${minutosAHora(hasta)}.` : `Listo: ${minutosAHora(desde)} a ${minutosAHora(hasta)} figura ocupado.`);
      if (alGuardar) return alGuardar();
      fechaAgenda = estado.fecha;
      agenda();
    });
  };
}

function motivoAviso(a) {
  const e = String(a.error || "");
  if (/callmebot/i.test(e) || /WhatsApp/.test(a.destinatario || "")) return "WhatsApp no activado (CallMeBot sin clave o sin lugar)";
  if (/Ningún celular/i.test(e)) return "Ningún celular tiene las notificaciones activadas";
  return e || "No se pudo enviar";
}

async function pintarAvisos(verTodos = false) {
  const cont = $("#ag-avisos");
  try {
    const avisos = await T.listarAvisos();
    const fallidos = avisos.filter((a) => a.estado === "error");
    const visibles = (verTodos ? avisos : avisos.filter((a) => a.estado !== "error")).slice(0, 10);
    const lista = visibles.map((a) => {
      const ok = a.estado === "enviado";
      return `<div class="item aviso-item ${ok ? "" : "aviso-item--fallo"}"><div class="item__principal">
        <span class="item__sub">${escapar(new Date(a.creado_en).toLocaleString("es-AR", { dateStyle: "short", timeStyle: "short" }))} · ${escapar(a.destinatario || "")}
          <span class="estado estado--${ok ? "ok" : "pendiente"}">${ok ? "Enviado" : "No enviado"}</span></span>
        <span style="white-space:pre-line;font-size:.88rem">${escapar(a.mensaje)}</span>
        ${ok ? "" : `<span class="item__sub">Motivo: ${escapar(motivoAviso(a))}</span>`}</div></div>`;
    }).join("");
    const nota = fallidos.length
      ? `<div class="aviso aviso--info aviso-fallidos"><span>${fallidos.length === 1 ? "1 aviso no se envió" : `${fallidos.length} avisos no se enviaron`} (WhatsApp por CallMeBot no está activo). Las reservas igual quedaron bien.</span>
          <span class="acciones-fila"><button class="btn btn--fantasma btn--chico" data-av="ver">${verTodos ? "Ocultarlos" : "Ver"}</button><button class="btn btn--fantasma btn--chico" data-av="limpiar">Borrarlos</button></span></div>`
      : "";
    cont.innerHTML = nota + (lista || `<div class="vacio">Todavía no hay avisos enviados. Activá las notificaciones en el celular para recibir cada reserva.</div>`);
    cont.onclick = async (ev) => {
      const b = ev.target.closest("[data-av]");
      if (!b) return;
      if (b.dataset.av === "ver") return pintarAvisos(!verTodos);
      if (!(await confirmar(`¿Borrar ${fallidos.length} avisos no enviados del historial?`, { si: "Borrar" }))) return;
      await conBoton(b, async () => { for (const a of fallidos) await T.borrarAviso(a.id); });
      pintarAvisos();
    };
  } catch (e) {
    cartelError(cont, e, { titulo: "No pudimos cargar esta parte", reintentar: () => location.reload() });
  }
}

/* =================== TURNOS FIJOS =================== */
async function fijos() {
  panel.innerHTML = `<div class="seccion__titulo"><h2>Turnos fijos semanales</h2><button class="btn btn--primario btn--chico" id="fj-nuevo">+ Turno fijo</button></div>
    <p class="texto-suave">Ocupan la cancha todas las semanas: turnos de jugadores y clases fijas de los profes. Se cancelan con 24 h de anticipación ("No viene esta semana" en la agenda).</p>
    <div id="fj-lista" class="lista"></div>`;
  $("#fj-nuevo").onclick = () => formFijo();
  const cont = $("#fj-lista");
  cargando(cont);
  const lista = (await T.listarFijos()).filter((f) => !f.hasta || f.hasta >= hoyAR());
  cont.innerHTML = lista.length
    ? lista.map((f) => `<div class="item" ${f.activo ? "" : 'style="opacity:.5"'}><div class="item__principal">
        <span class="item__titulo">${DIAS_SEMANA[f.dia_semana]} ${f.hora.slice(0, 5)} · ${escapar(f.nombre)} ${f.tipo === "clase" ? '<span class="estado estado--clase">Clase</span>' : ""}</span>
        <span class="item__sub">${duracionTexto(f.duracion_min)}${f.tipo === "clase" ? "" : f.precio ? ` · ${formatoPesos(f.precio)}` : " · Tarifa normal"}${f.celular ? " · " + celularLegible(f.celular) : ""}${f.excepciones?.length ? ` · Libera: ${f.excepciones.slice(-3).join(", ")}` : ""}${f.activo ? "" : " · PAUSADO"}</span></div>
        <div class="item__acciones"><button class="btn btn--fantasma btn--chico" data-editar="${f.id}">Editar</button><button class="btn btn--fantasma btn--chico" data-borrar="${f.id}">Eliminar</button></div></div>`).join("")
    : `<div class="tarjeta vacio">Todavía no cargaste turnos fijos.</div>`;
  cont.onclick = async (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    const f = lista.find((x) => x.id === (b.dataset.editar || b.dataset.borrar));
    if (b.dataset.editar) formFijo(f);
    if (b.dataset.borrar && (await confirmar(`¿Eliminar el turno fijo de ${f.nombre}? Deja de ocupar la cancha todas las semanas.`, { peligro: true, si: "Eliminar" }))) {
      await (f.tipo === "clase" ? C.terminarClaseFija(f) : T.borrarFijo(f.id));
      fijos();
    }
  };
}

async function formFijo(f = {}, alGuardar = null) {
  const [profes, { duraciones }] = await Promise.all([C.listarProfes(true), T.obtenerReglas()]);
  const esClase = f.tipo === "clase", partes = esClase ? partesClase(f.nombre) : null;
  let fichas = []; // clase fija: se elige el alumno o el grupo de la lista, como en una clase común
  if (esClase) {
    const Al = await import("../servicios/alumnos.js");
    const [alumnos, grupos] = await Promise.all([Al.listarAlumnos().catch(() => []), Al.listarGrupos().catch(() => [])]);
    fichas = [...grupos.map((g) => ({ nombre: g.nombre, icono: "👥 " })), ...alumnos.filter((a) => a.activo !== false).map((a) => ({ nombre: Al.nombreAlumno(a), celular: a.celular, icono: "" }))];
  }
  const m = modal({
    titulo: esClase ? "Editar clase fija" : f.id ? "Editar turno fijo" : "Nuevo turno fijo",
    contenido: `<form class="form" id="f-fijo">
      <div class="campo"><label>Tipo</label><select name="tipo">
        <option value="turno">Turno fijo de jugadores</option>
        ${profes.map((p) => `<option value="clase:${p.id}" ${f.tipo === "clase" && f.profesor_id === p.id ? "selected" : ""}>Clase fija de ${escapar(p.nombre)}</option>`).join("")}
      </select></div>
      ${fichas.length ? `<div class="campo"><label for="ff-ficha">Alumno o grupo</label><select id="ff-ficha"><option value="">Escribir el nombre abajo</option>${fichas.map((x, i) => `<option value="${i}" ${x.nombre.toLowerCase() === partes.alumno.toLowerCase() ? "selected" : ""}>${x.icono}${escapar(x.nombre)}</option>`).join("")}</select></div>` : ""}
      <div class="campo"><label>Nombre (jugador o alumno)</label><input name="nombre" required value="${escapar((esClase ? partes.alumno : f.nombre) || "")}"></div>
      <div class="campo"><label>Celular</label><input name="celular" type="tel" value="${escapar(celularLegible(f.celular) || "")}"></div>
      <div class="fila-2">
        <div class="campo"><label>Día</label><select name="dia_semana">${DIAS_SEMANA.map((d, i) => `<option value="${i}" ${Number(f.dia_semana) === i ? "selected" : ""}>${d}</option>`).join("")}</select></div>
        <div class="campo"><label>Hora</label><input aria-label="Hora" type="time" name="hora" step="1800" required value="${(f.hora || "21:00").slice(0, 5)}"></div>
      </div>
      <div class="fila-2">
        <div class="campo"><label>Duración</label><select name="duracion_min"><option value="60" ${f.duracion_min == 60 ? "selected" : ""}>1 h (clase)</option><option value="90" ${f.duracion_min == 90 || !f.duracion_min ? "selected" : ""}>1:30 h</option><option value="120" ${f.duracion_min == 120 ? "selected" : ""}>2 h</option></select></div>
        <div class="campo"><label>Desde</label><input type="date" name="desde" value="${f.desde || hoyAR()}"></div>
      </div>
      <div class="fila-2" id="ff-precio">
        <div class="campo"><label for="ff-modo">Precio</label><select id="ff-modo"><option value="">Tarifa normal</option><option value="otro" ${f.precio ? "selected" : ""}>Otro precio</option></select></div>
        <div class="campo"><label for="ff-monto">Paga por turno</label><input id="ff-monto" type="number" inputmode="numeric" min="1" step="1"></div>
      </div>
      <label style="display:flex;gap:8px;align-items:center"><input type="checkbox" name="activo" ${f.activo === false ? "" : "checked"}> Activo</label>
      <button class="btn btn--primario btn--bloque" type="submit">Guardar</button></form>`,
  });
  const form = m.nodo.querySelector("#f-fijo");
  const ficha = form.querySelector("#ff-ficha");
  if (ficha) ficha.onchange = () => {
    const x = fichas[ficha.value];
    if (x) { form.elements.nombre.value = x.nombre; form.elements.celular.value = celularLegible(x.celular) || ""; }
  };
  // Con tarifa normal se ve cuánto es según la duración; con otro precio, se escribe.
  const modo = form.querySelector("#ff-modo"), monto = form.querySelector("#ff-monto");
  let propio = f.precio || "";
  const verPrecio = () => {
    const tarifa = precioFijo({ duracion_min: form.elements.duracion_min.value }, duraciones), otro = !!modo.value;
    form.querySelector("#ff-precio").hidden = form.elements.tipo.value !== "turno";
    monto.disabled = !otro;
    monto.required = otro && form.elements.tipo.value === "turno";
    monto.value = otro ? propio || tarifa || "" : tarifa || "";
  };
  monto.oninput = () => { propio = monto.value; };
  modo.onchange = () => { verPrecio(); if (modo.value) monto.select(); };
  form.elements.duracion_min.onchange = form.elements.tipo.onchange = verPrecio;
  verPrecio();
  form.onsubmit = (e) => {
    e.preventDefault();
    const d = datosFormulario(form);
    const min = horaAMinutos(d.hora);
    if (min % 30) return toast("La hora tiene que ser en punto o y media.", "error");
    conBoton(e.submitter, async () => {
      const [tipo, profesor_id] = String(d.tipo || "turno").split(":");
      const profe = tipo === "clase" && profes.find((p) => p.id === profesor_id);
      const datos = { ...d, tipo, profesor_id, celular: d.celular ? normalizarCelular(d.celular) : null, activo: !!d.activo, precio: modo.value ? Number(monto.value) : null, tenia_precio: !!f.precio };
      if (profe) datos.nombre = `Clase ${profe.nombre} · ${nombreConTipo(partesClase(d.nombre).alumno, partes?.tipo)}`;
      if (f.id && esClase && profe && datos.activo) await C.guardarClaseFija(f, datos);
      else await T.guardarFijo({ ...f, ...datos });
      m.cerrar();
      toast(profe ? "Clase fija guardada." : "Turno fijo guardado.");
      (alGuardar || fijos)();
    });
  };
}

/* =================== BLOQUEOS =================== */
async function bloqueos() {
  panel.innerHTML = `<div class="seccion__titulo"><h2>Bloqueos de cancha</h2><button class="btn btn--primario btn--chico" id="bl-nuevo">+ Bloquear horario</button></div>
    <p class="texto-suave">Para torneos, eventos (ej. CPV), mantenimiento o lluvia. Los marcados como Torneo o Evento muestran su nombre en la web (🌐).</p>
    <div id="bl-lista" class="lista"></div>`;
  $("#bl-nuevo").onclick = () => formMarcarOcupado(() => bloqueos());
  const cont = $("#bl-lista");
  cargando(cont);
  const lista = await T.listarBloqueosFuturos();
  cont.innerHTML = lista.length
    ? lista.map((b) => `<div class="item"><div class="item__principal"><span class="item__titulo">${escapar(fechaHoraTexto(b.inicio, b.fin))}</span><span class="item__sub">${b.etiqueta ? `🌐 ${escapar(b.etiqueta)}${b.imagen_url ? " 🖼️" : ""}${b.motivo && b.motivo !== b.etiqueta ? " · " + escapar(b.motivo) : ""}` : escapar(b.motivo || "")}</span></div>
      <div class="item__acciones"><button class="btn btn--secundario btn--chico" data-cancelar="${b.id}">Cancelar con motivo</button><button class="btn btn--fantasma btn--chico" data-borrar="${b.id}">Quitar</button></div></div>`).join("")
    : `<div class="tarjeta vacio">No hay bloqueos próximos.</div>`;
  cont.onclick = async (e) => {
    const c = e.target.closest("[data-cancelar]");
    if (c) return conBoton(c, async () => abrirCancelarEvento(await objetivoDeBloqueo(lista.find((x) => x.id === c.dataset.cancelar)), bloqueos));
    const b = e.target.closest("[data-borrar]");
    if (b && (await confirmar("¿Quitar este bloqueo?"))) { await T.borrarBloqueo(b.dataset.borrar); bloqueos(); }
  };
}

/* =================== ESTADÍSTICAS =================== */
const pct = (x) => (x === null || x === undefined ? "–" : Math.round(x * 100) + "%");
const horas = (h) => (h >= 10 ? Math.round(h) : Math.round(h * 10) / 10).toLocaleString("es-AR") + " h";

/** Lo que se está viendo va en la dirección (#estadisticas?desde=…&hasta=…&ver=sin-cobrar), así "Atrás" y recargar respetan las fechas. */
async function estadisticas() {
  const q = new URLSearchParams(location.hash.split("?")[1] || "");
  const fechaDe = (k) => (/^\d{4}-\d{2}-\d{2}$/.test(q.get(k) || "") ? q.get(k) : null);
  const elegidas = fechaDe("desde") && fechaDe("hasta") ? [fechaDe("desde"), fechaDe("hasta")] : null;
  if (q.get("ver") === "sin-cobrar" && elegidas) return estadisticasSinCobrar(...elegidas);
  const hoy = hoyAR();
  const inicioMes = hoy.slice(0, 8) + "01";
  const mesPasadoFin = sumarDias(inicioMes, -1);
  const rangos = {
    d7: [sumarDias(hoy, -6), hoy, "Últimos 7 días"],
    mes: [inicioMes, hoy, "Este mes"],
    pasado: [mesPasadoFin.slice(0, 8) + "01", mesPasadoFin, "Mes pasado"],
    d90: [sumarDias(hoy, -89), hoy, "Últimos 90 días"],
    prox: [hoy, sumarDias(hoy, 13), "Próximas 2 semanas"],
  };
  const [desde0, hasta0] = elegidas || rangos.mes;
  const marcado = Object.keys(rangos).find((k) => rangos[k][0] === desde0 && rangos[k][1] === hasta0 && (elegidas || k === "mes"));
  panel.innerHTML = `<div class="filtros-est">
      <div class="chips" id="es-rangos">${Object.entries(rangos).map(([k, r]) => `<button class="chip-btn" data-r="${k}" aria-pressed="${k === marcado}">${r[2]}</button>`).join("")}</div>
      <div class="filtros-est__fechas"><input type="date" id="es-desde" value="${desde0}" aria-label="Desde"><span>a</span><input type="date" id="es-hasta" value="${hasta0}" aria-label="Hasta"></div>
    </div>
    <div id="es-res"></div>`;
  const ver = async () => {
    const cont = $("#es-res");
    cargando(cont);
    try {
      const d = $("#es-desde").value, h = $("#es-hasta").value;
      if (!d || !h || d > h) return (cont.innerHTML = `<div class="aviso">Revisá las fechas.</div>`);
      cont.innerHTML = pintarEstadisticas(await calcularEstadisticas(d, h));
      animarContadores(cont);
      const ir = $("#es-sin-cobrar");
      if (ir) ir.onclick = () => {
        const fechas = `#estadisticas?desde=${d}&hasta=${h}`;
        history.replaceState(null, "", fechas); // al volver, las mismas fechas
        history.pushState({ rpDesdeEstadisticas: true }, "", `${fechas}&ver=sin-cobrar`);
        estadisticas();
        scrollTo({ top: 0 });
      };
    } catch (e) {
      cartelError(cont, e, { titulo: "No pudimos cargar esta parte", reintentar: () => location.reload() });
    }
  };
  $("#es-rangos").onclick = (e) => {
    const b = e.target.closest("[data-r]");
    if (!b) return;
    $$("#es-rangos [data-r]").forEach((x) => x.setAttribute("aria-pressed", x === b));
    [$("#es-desde").value, $("#es-hasta").value] = rangos[b.dataset.r];
    ver();
  };
  $("#es-desde").onchange = $("#es-hasta").onchange = () => { $$("#es-rangos [data-r]").forEach((x) => x.setAttribute("aria-pressed", false)); ver(); };
  ver();
}

function estadisticasSinCobrar(desde, hasta) {
  cargando(panel);
  return import("./admin-sin-cobrar.js").then((m) => m.mostrarSinCobrar(panel, {
    desde, hasta, editar: formEditarReserva,
    volver() {
      if (history.state?.rpDesdeEstadisticas) return history.back();
      history.replaceState(null, "", `#estadisticas?desde=${desde}&hasta=${hasta}`);
      estadisticas();
    },
    verDia(fecha) { fechaAgenda = fecha; location.hash = "agenda"; scrollTo({ top: 0 }); },
  }));
}

function pintarEstadisticas(e) {
  const dias = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"];
  const orden = [1, 2, 3, 4, 5, 6, 0];
  const maxDia = Math.max(0.0001, ...e.porDiaSemana.filter((x) => x !== null));
  const barras = (filas) => `<div class="barras">${filas.map(([et, valor, texto, max]) => `<div class="barras__fila" title="${escapar(et)}: ${escapar(texto)}">
      <span class="barras__et">${escapar(et)}</span><span class="barras__pista"><span class="barras__barra" style="width:${max ? Math.max((valor / max) * 100, valor ? 2 : 0) : 0}%"></span></span><span class="barras__valor">${escapar(texto)}</span></div>`).join("")}</div>`;
  // Mapa de calor: una columna por hora (08 a 01), intensidad = ocupación promedio.
  const horasMapa = Array.from({ length: 18 }, (_, i) => i);
  const celda = (fila, hi) => {
    const vals = [fila[hi * 2], fila[hi * 2 + 1]].filter((v) => v !== null);
    if (!vals.length) return `<td class="calor__c calor__c--sin"></td>`;
    const v = vals.reduce((a, b) => a + b, 0) / vals.length;
    const paso = v === 0 ? 0 : Math.min(5, Math.ceil(v * 5));
    return `<td class="calor__c calor__c--${paso}" title="${pct(v)} ocupado"><span>${pct(v)}</span></td>`;
  };
  const etHora = (i) => minutosAHora(FRANJA_INICIO + i * 60).slice(0, 2);
  const totalTipo = Math.max(0.0001, ...Object.values(e.porTipo));
  const sinDatos = !e.horasOcupadas && !e.turnos.cantidad;
  return `
    <div class="stats stats--est">
      <div class="stat"><div class="stat__valor">${pct(e.ocupacion)}</div><div class="stat__etiqueta">Ocupación de la cancha</div></div>
      <div class="stat"><div class="stat__valor">${horas(e.horasOcupadas)}</div><div class="stat__etiqueta">Horas ocupadas en ${e.dias} días</div></div>
      <div class="stat"><div class="stat__valor">${formatoPesos(e.ingresos.cobrado)}</div><div class="stat__etiqueta">Cobrado de turnos${e.ingresos.recortado ? ", desde el 21/12" : ""}</div></div>
      ${e.sinCobrar.length
      ? `<button type="button" class="stat stat--ir" id="es-sin-cobrar"><span class="stat__valor" style="color:var(--naranja)">${formatoPesos(e.ingresos.pendiente)}</span><span class="stat__etiqueta" style="display:block">Sin marcar como cobrado</span><span class="stat__ir">${e.sinCobrar.length === 1 ? "Ver el turno" : `Ver los ${e.sinCobrar.length} turnos`} →</span></button>`
      : `<div class="stat"><div class="stat__valor">${formatoPesos(0)}</div><div class="stat__etiqueta">Sin marcar como cobrado</div></div>`}
      <div class="stat"><div class="stat__valor">${formatoPesos(e.ingresos.fijosEstimado)}</div><div class="stat__etiqueta">Valor de los turnos fijos (${e.ingresos.fijosCantidad})</div></div>
    </div>
    ${sinDatos ? `<div class="aviso" style="margin-top:12px">Todavía no hay movimiento en estas fechas.</div>` : ""}
    <div class="grilla-est">
      <section class="tarjeta"><h3>Ocupación por día</h3>
        ${barras(orden.map((d, i) => [dias[i], e.porDiaSemana[d] || 0, pct(e.porDiaSemana[d]), maxDia]))}</section>
      <section class="tarjeta"><h3>En qué se usó la cancha</h3>
        ${barras([["Turnos", e.porTipo.turnos, horas(e.porTipo.turnos), totalTipo], ["Turnos fijos", e.porTipo.fijos, horas(e.porTipo.fijos), totalTipo], ["Clases", e.porTipo.clases, horas(e.porTipo.clases), totalTipo], ["Torneos y bloqueos", e.porTipo.bloqueos, horas(e.porTipo.bloqueos), totalTipo]])}</section>
    </div>
    <section class="tarjeta" style="margin-top:14px"><h3>Horarios más pedidos</h3>
      <p class="texto-suave" style="margin:0 0 10px;font-size:.85rem">Cuanto más verde, más ocupada estuvo esa hora en promedio. Deslizá para ver la noche.</p>
      <div class="calor-envoltura" tabindex="0" role="region" aria-label="Horarios más pedidos"><table class="calor"><thead><tr><th></th>${horasMapa.map((i) => `<th>${etHora(i)}</th>`).join("")}</tr></thead>
        <tbody>${orden.map((d, i) => `<tr><th>${dias[i]}</th>${horasMapa.map((hi) => celda(e.mapa[d], hi)).join("")}</tr>`).join("")}</tbody></table></div>
      <div class="calor-leyenda"><span>Libre</span>${[0, 1, 2, 3, 4, 5].map((k) => `<i class="calor__c--${k}"></i>`).join("")}<span>Lleno</span></div>
    </section>
    <div class="grilla-est">
      <section class="tarjeta"><h3>Turnos y cobros</h3>
        <div class="lista-datos">
          <div><span>Turnos sueltos</span><b>${e.turnos.cantidad}</b></div>
          <div><span>Reservados por la web</span><b>${e.turnos.web}</b></div>
          <div><span>Cargados a mano</span><b>${e.turnos.manual}</b></div>
          <div><span>No vinieron</span><b>${e.turnos.ausentes}</b></div>
          <div><span>Eliminados o cancelados</span><b>${e.turnos.canceladas}</b></div>
          <div><span>Señas cobradas</span><b>${formatoPesos(e.ingresos.senas)}</b></div>
          <div><span>Saldos cobrados en cancha</span><b>${formatoPesos(e.ingresos.saldos)}</b></div>
          <div><span>Turnos fijos cobrados</span><b>${formatoPesos(e.ingresos.fijos)}</b></div>
          <div><span>Clases dadas (se pagan al profe)</span><b>${e.clases.cantidad} · ${horas(e.clases.horas)}</b></div>
        </div></section>
      <section class="tarjeta"><h3>Clientes que más juegan</h3>
        ${e.frecuentes.length ? `<div class="lista-datos">${e.frecuentes.map((c, i) => `<div><span>${i + 1}. ${escapar(c.nombre)}${c.fijo ? ' <span class="chip">Fijo</span>' : ""}${c.celular ? ` · <a href="https://wa.me/${escapar(c.celular)}" target="_blank" rel="noopener">WhatsApp</a>` : ""}</span><b>${c.veces} ${c.veces === 1 ? "vez" : "veces"}</b></div>`).join("")}</div>` : `<p class="texto-suave">Sin datos en estas fechas.</p>`}
      </section>
    </div>
    <section class="tarjeta" style="margin-top:14px"><h3>Torneos</h3>
      ${e.torneos.length ? `<div class="lista-datos">${e.torneos.map((t) => `<div><span>${escapar(t.nombre)} · ${t.confirmadas}/${t.parejas} parejas confirmadas</span><b>${formatoPesos(t.recaudado)}</b></div>`).join("")}</div>
      <p class="texto-suave" style="margin:8px 0 0;font-size:.82rem">Recaudado = parejas confirmadas × inscripción.</p>` : `<p class="texto-suave">No hay torneos en estas fechas.</p>`}
    </section>`;
}

/* =================== CONFIGURACIÓN =================== */
async function config() {
  const reglas = await T.obtenerReglas();
  panel.innerHTML = `
    <section><h2>Precios</h2>
      <form class="tarjeta form" id="f-precios">
        ${reglas.duraciones.map((d) => `<div class="campo"><label>Turno de ${duracionTexto(d.minutos)} ($)</label><input type="number" min="0" step="500" name="p${d.minutos}" value="${d.precio}"></div>`).join("")}
        <p class="texto-suave" style="margin:0;font-size:.85rem">Seña online: ${reglas.porcentajeSena}% · Horarios: inicios de ${reglas.primerInicio} a ${reglas.ultimoInicio}, cada ${reglas.pasoMinutos} min.</p>
        <button class="btn btn--primario" type="submit">Guardar precios</button>
      </form></section>
    <section class="seccion"><h2>Notificaciones en el celular</h2>
      <p class="texto-suave">Cada reserva pagada te llega como notificación, igual que un mensaje. Activalas en cada celular o compu donde quieras recibirlas (Horacio también, desde su cuenta de administrador).</p>
      <div id="push-caja" class="tarjeta push-caja"></div></section>
    <section class="seccion"><div class="seccion__titulo"><h2>Encargados (WhatsApp por CallMeBot)</h2><button class="btn btn--primario btn--chico" id="en-nuevo">+ Encargado</button></div>
      <p class="texto-suave">Opcional: si CallMeBot tiene lugar, cada encargado puede recibir además un WhatsApp con su clave.</p>
      <div id="en-lista" class="lista"></div></section>
    ${esDemo ? `<section class="seccion"><h2>Demo</h2><button class="btn btn--fantasma" id="reset-demo">Reiniciar datos de prueba</button></section>` : ""}`;
  $("#f-precios").onsubmit = (e) => {
    e.preventDefault();
    const d = datosFormulario(e.target);
    conBoton(e.submitter, async () => {
      for (const dur of reglas.duraciones) await T.guardarTarifa(dur.minutos, d["p" + dur.minutos]);
      toast("Precios actualizados.");
    });
  };
  if (esDemo) $("#reset-demo").onclick = async () => { await servidor.reiniciarDemo(); location.href = "index.html"; };
  $("#en-nuevo").onclick = () => formEncargado();
  pintarEncargados();
  pintarPush($("#push-caja"));
}

async function pintarEncargados() {
  const cont = $("#en-lista");
  const lista = await T.listarEncargados();
  cont.innerHTML = lista.length
    ? lista.map((e) => `<div class="item"><div class="item__principal"><span class="item__titulo">${escapar(e.nombre)}</span>
        <span class="item__sub">${celularLegible(e.whatsapp)} · ${e.activo ? "recibe avisos" : "pausado"}</span>
        <span class="canales"><span class="canal ${e.callmebot_apikey ? "canal--ok" : ""}">${e.callmebot_apikey ? "✓ WhatsApp activo" : "WhatsApp sin clave"}</span></span></div>
      <div class="item__acciones"><button class="btn btn--fantasma btn--chico" data-editar="${e.id}">Editar</button><button class="btn btn--fantasma btn--chico" data-borrar="${e.id}">Quitar</button></div></div>`).join("")
    : `<div class="tarjeta vacio">No hay encargados cargados.</div>`;
  cont.onclick = async (ev) => {
    const b = ev.target.closest("button");
    if (!b) return;
    const e = lista.find((x) => x.id === (b.dataset.editar || b.dataset.borrar));
    if (b.dataset.editar) formEncargado(e);
    if (b.dataset.borrar && (await confirmar(`¿Quitar a ${e.nombre}?`, { peligro: true, si: "Quitar" }))) { await T.borrarEncargado(e.id); pintarEncargados(); }
  };
}

/** Caja "Notificaciones en el celular": estado de este dispositivo + activar / probar / desactivar. */
async function pintarPush(cont, { compacto = false } = {}) {
  if (!cont) return;
  const estado = await estadoPush().catch(() => "no-soportado");
  if (compacto && !["inactivo", "instalar-ios"].includes(estado)) { cont.remove(); return; }
  const resumido = compacto && estado === "inactivo";
  const TXT = {
    activo: ["🔔", "Activadas en este dispositivo", "Te llega un aviso con cada reserva pagada."],
    inactivo: ["🔕", "Todavía no están activadas acá", "Tocá Activar y aceptá el permiso del navegador."],
    bloqueado: ["⛔", "Bloqueadas en este navegador", "Habilitalas en los ajustes del sitio (candadito al lado de la dirección) y volvé a intentar."],
    "no-soportado": ["⚠️", "Este navegador no las permite", "Usá Chrome en Android o la compu."],
    "instalar-ios": ["📲", "En iPhone, primero instalá la app", "Abrí la web en Safari → Compartir → Agregar a inicio. Después entrá desde el ícono y activalas acá."],
  }[estado];
  cont.className = `tarjeta push-caja push-caja--${estado}${compacto ? " push-caja--compacta" : ""}`;
  cont.innerHTML = `<span class="push-caja__ico" aria-hidden="true">${TXT[0]}</span>
    <div class="push-caja__texto"><strong>${resumido ? "Enterate de cada reserva al instante" : TXT[1]}</strong><span>${resumido ? "Activá las notificaciones en este celular." : TXT[2]}</span></div>
    <div class="push-caja__acciones">
      ${estado === "inactivo" ? `<button class="btn btn--primario btn--chico" data-push="activar">Activar</button>` : ""}
      ${estado === "activo" ? `<button class="btn btn--secundario btn--chico" data-push="probar">Probar</button><button class="btn btn--fantasma btn--chico" data-push="desactivar">Desactivar</button>` : ""}
      ${compacto ? `<button class="push-caja__cerrar" data-push="ocultar" aria-label="Ahora no">✕</button>` : ""}
    </div>`;
  cont.onclick = async (ev) => {
    const b = ev.target.closest("[data-push]");
    if (!b) return;
    const a = b.dataset.push;
    if (a === "ocultar") { sessionStorage.setItem("rp-push-oculto", "1"); cont.remove(); return; }
    await conBoton(b, async () => {
      if (a === "activar") { await activarPush(); toast("¡Listo! Te va a llegar una notificación de prueba."); }
      if (a === "probar") { await probarPush(); toast("Mandamos una notificación de prueba."); }
      if (a === "desactivar") { await desactivarPush(); toast("Notificaciones desactivadas en este dispositivo."); }
    });
    if (compacto && a === "activar") { cont.remove(); return; }
    pintarPush(cont, { compacto });
  };
}

function formEncargado(e = {}) {
  const m = modal({
    titulo: e.id ? "Editar encargado" : "Nuevo encargado",
    contenido: `<form class="form" id="f-en">
      <div class="campo"><label>Nombre</label><input name="nombre" required value="${escapar(e.nombre || "")}"></div>
      <div class="campo"><label>WhatsApp</label><input name="whatsapp" type="tel" required value="${escapar(celularLegible(e.whatsapp) || "")}"></div>
      <div class="campo"><label>Clave de CallMeBot <span class="texto-suave">(opcional${e.id ? ", vacío = no cambiarla" : ""})</span></label><input name="callmebot_apikey" autocomplete="off" placeholder="La recibe por WhatsApp al activar el bot"></div>
      <label style="display:flex;gap:8px;align-items:center"><input type="checkbox" name="activo" ${e.activo === false ? "" : "checked"}> Recibe avisos</label>
      <button class="btn btn--primario btn--bloque" type="submit">Guardar</button></form>`,
  });
  const f = m.nodo.querySelector("#f-en");
  f.onsubmit = (ev) => {
    ev.preventDefault();
    const d = datosFormulario(f);
    const w = normalizarCelular(d.whatsapp);
    if (!w) return toast("Revisá el número.", "error");
    conBoton(ev.submitter, async () => {
      await T.guardarEncargado({ ...e, nombre: d.nombre, whatsapp: w, callmebot_apikey: d.callmebot_apikey, activo: !!d.activo });
      m.cerrar();
      pintarEncargados();
    });
  };
}

/* =================== CLUB E INSTAGRAM =================== */
async function club() {
  const torneos = await listarTorneos().catch(() => []);
  panel.innerHTML = `
    <section id="fotos-pagina"></section>
    <section class="seccion"><h2>Publicaciones de Instagram en el inicio</h2>
      <p class="texto-suave">En Instagram, abrí la publicación → <b>⋯</b> → <b>Copiar enlace</b> y pegalo acá. Se muestran en el inicio con fotos, video y texto, igual que en Instagram.</p>
      <form class="tarjeta form" id="f-ig" style="grid-template-columns:1fr auto;align-items:end">
        <div class="campo"><label>Link de la publicación</label><input name="link" required placeholder="https://www.instagram.com/p/…"></div>
        <button class="btn btn--primario" type="submit">Agregar</button>
      </form>
      <div id="ig-lista" class="pubs-admin" style="margin-top:10px"></div>
    </section>
    <section class="seccion"><h2>Fotos del club y de los torneos</h2>
      <p class="texto-suave">Aparecen en el inicio en "Fotos de los torneos", junto con las fotos que subís en cada partido.</p>
      <form class="tarjeta form" id="f-fotos">
        <div class="fila-2">
          <div class="campo"><label for="fotos-torneo">Torneo (opcional)</label><select id="fotos-torneo" name="torneo_id"><option value="">Sin torneo</option>${torneos.map((t) => `<option value="${t.id}">${escapar(t.nombre)}</option>`).join("")}</select></div>
          <div class="campo"><label>Texto (opcional)</label><input name="titulo" placeholder="Ej. Final 6ta categoría"></div>
        </div>
        <div class="campo"><label for="fotos-archivos">Fotos o videos</label><input id="fotos-archivos" name="fotos" type="file" accept="image/*,.heic,.heif,video/mp4,video/webm,video/quicktime" multiple required>
          <small class="texto-suave">Videos MP4 de hasta 50 MB. Si elegís un torneo, aparecen en su álbum y en la galería.</small></div>
        <button class="btn btn--primario" type="submit">Subir</button>
      </form>
      <div id="fotos-lista" class="pubs-admin" style="margin-top:10px"></div>
    </section>`;
  seccionFotosPagina($("#fotos-pagina"));
  $("#f-ig").onsubmit = (e) => {
    e.preventDefault();
    const f = e.target;
    conBoton(e.submitter, async () => {
      await Club.agregarPostInstagram(f.link.value);
      f.reset();
      toast("Publicación agregada al inicio.");
      pintarPublicaciones(torneos);
    });
  };
  $("#f-fotos").onsubmit = (e) => {
    e.preventDefault();
    const f = e.target;
    const archivos = [...f.fotos.files];
    if (!archivos.length) return;
    conBoton(e.submitter, async () => {
      for (const a of archivos) {
        const { url, tipo } = await subirMedio(a, f.torneo_id.value ? "torneos" : "club");
        await Club.agregarFoto(url, f.titulo.value.trim(), f.torneo_id.value, tipo);
      }
      f.reset();
      toast(archivos.length === 1 ? "Archivo subido." : `${archivos.length} archivos subidos.`);
      pintarPublicaciones(torneos);
    });
  };
  pintarPublicaciones(torneos);
}

async function pintarPublicaciones(torneos) {
  const pubs = await Club.listarPublicaciones();
  const nombre = new Map(torneos.map((t) => [t.id, t.nombre]));
  const quitar = (p) => `<button class="btn btn--fantasma btn--chico" data-quitar-pub="${p.id}" aria-label="Quitar">✕</button>`;
  const ig = pubs.filter((p) => p.tipo === "instagram");
  const fotos = pubs.filter((p) => (p.tipo === "foto" || p.tipo === "video") && !Club.lugarDeFoto(p));
  $("#ig-lista").innerHTML = ig.length
    ? ig.map((p) => `<div class="pub-admin pub-admin--ig">${quitar(p)}<a href="${escapar(p.url)}" target="_blank" rel="noopener">${ICONOS.instagram}<div>${escapar(p.url.replace("https://www.instagram.com/", ""))}</div></a></div>`).join("")
    : `<div class="texto-suave">Todavía no cargaste publicaciones. Mientras tanto, el inicio muestra fotos de la cancha con link al perfil.</div>`;
  $("#fotos-lista").innerHTML = fotos.length
    ? fotos.map((p) => `<div class="pub-admin">${quitar(p)}${esVideo(p.url) ? `<video src="${escapar(p.url)}" muted preload="metadata"></video>` : `<img src="${escapar(p.url)}" alt="">`}<div class="pub-admin__pie">${escapar(p.titulo || nombre.get(p.torneo_id) || "Sin texto")}</div></div>`).join("")
    : `<div class="texto-suave">Sin fotos subidas.</div>`;
  panel.onclick = async (e) => {
    const b = e.target.closest("[data-quitar-pub]");
    if (b && (await confirmar("¿Quitar esta publicación del inicio?", { si: "Quitar" }))) {
      await Club.borrarPublicacion(b.dataset.quitarPub);
      pintarPublicaciones(torneos);
    }
  };
}

/* =================== CLASES =================== */
let seccionClases = "agenda";
async function clases() {
  const secciones = [["agenda", "Agenda"], ["fijas", "Clases fijas"], ["profes", "Profes y horarios"], ["precios", "Precios"], ["fotos", "Fotos y flyers"]];
  panel.innerHTML = `
    <div class="cl-paso"><h2>Clases</h2><div class="chips"><button class="btn btn--secundario btn--chico" id="cl-compartir">📲 Flyer del día</button><button class="btn btn--primario btn--chico" id="cl-cargar">+ Cargar clases</button></div></div>
    <div class="subpestanas" id="cl-tabs" role="tablist" style="margin-top:14px">${secciones.map(([k, v]) => `<button role="tab" data-sec="${k}">${v}</button>`).join("")}</div>
    <section data-de="agenda">
      <div id="cl-lista"></div>
      <details class="al-anteriores" id="cl-antes" style="margin-top:18px"><summary>Clases anteriores (últimos 30 días)</summary><div class="lista" style="margin-top:10px"></div></details>
    </section>
    <section data-de="fijas"><div id="cl-fijas"></div></section>
    <section data-de="profes">
      <div class="cl-paso" style="margin-bottom:12px"><h3 style="margin:0">Profes</h3><button class="btn btn--secundario btn--chico" id="pr-nuevo">+ Profe</button></div>
      <div id="pr-lista" class="lista"></div>
    </section>
    <section data-de="precios" id="pc-seccion"></section>
    <section data-de="fotos"><div id="fc-seccion"></div><div class="seccion" id="ff-seccion"></div></section>`;
  const verSeccion = (k) => {
    seccionClases = k;
    panel.querySelectorAll("#cl-tabs button").forEach((b) => b.setAttribute("aria-selected", b.dataset.sec === k));
    panel.querySelectorAll("[data-de]").forEach((x) => (x.hidden = x.dataset.de !== k));
  };
  $("#cl-tabs").onclick = (e) => { const b = e.target.closest("[data-sec]"); if (b) verSeccion(b.dataset.sec); };
  verSeccion(seccionClases);
  import("./admin-precios-clases.js").then((m) => m.seccionPreciosClases($("#pc-seccion"))).catch((e) => console.warn(e));
  import("./admin-fotos-clases.js").then((m) => m.seccionFotosClases($("#fc-seccion"))).catch((e) => console.warn(e));
  import("./admin-flyers-clases.js").then((m) => m.seccionFlyersClases($("#ff-seccion"))).catch((e) => console.warn(e));
  $("#pr-nuevo").onclick = () => formProfe();
  $("#cl-cargar").onclick = () => formCargarClases();
  $("#cl-compartir").onclick = () => import("../componentes/compartirClases.js").then((m) => m.abrirCompartirClases());
  pintarClasesProgramadas();
  pintarFijas();
  $("#cl-antes").ontoggle = (e) => { if (e.currentTarget.open) pintarClasesAnteriores(); };
  const cont = $("#pr-lista");
  cargando(cont);
  const [profes, horarios] = await Promise.all([C.listarProfes(true), C.listarHorariosClase()]);
  cont.innerHTML = profes.length ? profes.map((p) => {
    return `<div class="tarjeta" style="display:grid;gap:10px">
      <div style="display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap"><div style="display:flex;gap:12px;align-items:center">${p.foto_url ? `<img class="profe__mini" src="${escapar(p.foto_url)}" alt="">` : ""}<div><h3 style="margin:0">${escapar(p.nombre)}</h3>
        <span class="item__sub">${p.whatsapp ? celularLegible(p.whatsapp) : "sin WhatsApp"}${p.activo ? "" : " · OCULTO"}</span></div></div>
        <div class="chips"><label class="btn btn--fantasma btn--chico" style="cursor:pointer">📷 ${p.foto_url ? "Cambiar foto" : "Poner foto"}<input type="file" class="sr-only" accept="image/*,.heic,.heif" data-foto-profe="${p.id}"></label><button class="btn btn--fantasma btn--chico" data-editar="${p.id}">Editar</button><button class="btn btn--fantasma btn--chico" data-borrar="${p.id}">Borrar</button></div></div>
      <div><h4 class="cl-disp__tit">¿Cuándo da clases?</h4><p class="texto-suave" style="margin:0">Es tu disponibilidad: no aparta la cancha. La hora queda para el primero que la reserve, sea una clase o un turno.</p></div>
      <div data-disp="${p.id}"></div></div>`;
  }).join("") : `<div class="tarjeta vacio">Todavía no hay profes cargados.</div>`;
  cont.onclick = async (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    if (b.dataset.editar) formProfe(profes.find((p) => p.id === b.dataset.editar));
    else if (b.dataset.borrar && (await confirmar("¿Borrar este profe y sus horarios?", { peligro: true, si: "Borrar" }))) {
      for (const h of horarios.filter((h) => h.profesor_id === b.dataset.borrar)) await C.borrarHorarioClase(h.id);
      await C.borrarProfe(b.dataset.borrar); clases();
    }
  };
  cont.querySelectorAll("[data-disp]").forEach((x) => Agenda.montarDisponibilidad(x, profes.find((p) => p.id === x.dataset.disp), horarios.filter((h) => h.profesor_id === x.dataset.disp), () => { if (x.isConnected) clases(); }));
  cont.querySelectorAll("[data-foto-profe]").forEach((i) => (i.onchange = async () => {
    const archivo = i.files[0];
    i.value = "";
    if (!archivo) return;
    try {
      if (await cambiarFotoProfe(profes.find((p) => p.id === i.dataset.fotoProfe), archivo)) { toast("Foto del profe guardada."); clases(); }
    } catch (err) { console.warn(err); toast(err.message || "No se pudo guardar la foto.", "error"); }
  }));
}

async function pintarClasesProgramadas() {
  const cont = $("#cl-lista");
  if (!cont) return;
  try {
    await Agenda.pintarAgendaClases(cont, { cargar: formCargarClases, editar: (r) => formEditarReserva(r, pintarClasesProgramadas), editarFija: (f) => formFijo(f, cambioFija) });
  } catch (e) { cartelError(cont, e, { titulo: "No pudimos cargar las clases", reintentar: pintarClasesProgramadas }); }
}

async function pintarFijas() {
  const cont = $("#cl-fijas");
  if (!cont) return;
  try {
    await Agenda.pintarClasesFijas(cont, { nueva: () => formCargarClases({ fija: true }), editar: (f) => formFijo(f, cambioFija), cambio: cambioFija });
  } catch (e) { cartelError(cont, e, { titulo: "No pudimos cargar las clases fijas", reintentar: pintarFijas }); }
}
const cambioFija = () => { pintarClasesProgramadas(); pintarFijas(); };

/** Clases ya pasadas: para cancelar una que no se dio (y quedó como dada) o ponerle el motivo. */
let soloSinCobrar = false;
async function pintarClasesAnteriores() {
  const cont = $("#cl-antes > div");
  if (!cont.children.length) cargando(cont);
  try {
    const hoy = hoyAR(), [reservas, fijas] = await Promise.all([C.listarClasesAnteriores(), C.listarClasesFijas()]);
    // Las clases fijas no son reservas: se arma una fila por cada semana que ya pasó.
    const lista = [...reservas.filter((r) => ["confirmada", "jugada", "cancelada"].includes(r.estado)),
      ...fijas.flatMap((f) => fechasDeFija(f, sumarDias(hoy, -30), sumarDias(hoy, -1)).map((o) => ({ ...T.rangoISO(o.fecha, o.desde, o.hasta - o.desde), id: `${f.id}:${o.fecha}`, nombre: f.nombre, estado: o.cancelada ? "cancelada" : "confirmada", fija: { ...o, ref: f } })))]
      .sort((a, b) => new Date(b.inicio) - new Date(a.inicio));
    const [motivos, cobros] = await Promise.all([
      motivosDeReservas(lista.filter((r) => r.estado === "cancelada" && !r.fija)).catch(() => new Map()),
      lista.length ? Cobros.cobrosEntre(T.diaDeTurno(lista.at(-1).inicio), hoyAR()).catch((e) => { console.warn("[cobros]", e); return null; }) : [],
    ]);
    const deClase = (r) => cobros.filter((c) => (r.fija ? c.fijo_id === r.fija.ref.id && c.fecha === r.fija.fecha : c.reserva_id === r.id));
    const sinCobrar = cobros ? lista.filter((r) => r.estado !== "cancelada" && ["sin", "falta"].includes(estadoCobro(deClase(r), T.diaDeTurno(r.inicio)).id)) : [];
    if (!sinCobrar.length) soloSinCobrar = false;
    const filtro = sinCobrar.length ? `<div class="chips" id="cl-filtro">${[[false, `Todas (${lista.length})`], [true, `Sin cobrar (${sinCobrar.length})`]].map(([v, t]) => `<button type="button" class="chip chip-btn" data-filtro="${v ? 1 : ""}" aria-pressed="${v === soloSinCobrar}">${t}</button>`).join("")}</div>` : "";
    cont.innerHTML = filtro + (soloSinCobrar ? sinCobrar : lista).map((r) => {
      const fecha = T.diaDeTurno(r.inicio), hora = (iso) => minutosAHora(minutosDesde(fecha, iso));
      return `<div class="item item--clase"><div class="item__principal"><span class="item__titulo">${etiquetaDia(fecha)}, ${hora(r.inicio)} – ${hora(r.fin)}</span><span class="item__sub">${escapar(r.nombre)}</span></div>
        <div class="item__acciones">${r.estado === "cancelada" ? (r.fija ? `<span class="ag-motivo">Clase fija, no se dio</span>` : claseCancelada(r, motivos.get(r.id))) : `${cobros ? botonEstadoCobro(deClase(r), fecha, `data-cobro-clase="${r.id}"`) : ""}<button class="btn btn--secundario btn--chico" data-cobro-clase="${r.id}">Cobro</button><button class="btn btn--fantasma btn--chico" data-${r.fija ? "nosedio" : "suspender"}="${r.id}">Cancelar clase</button>`}</div></div>`;
    }).join("") || `<div class="vacio">No hubo clases en los últimos 30 días.</div>`;
    cont.onclick = (e) => {
      const b = e.target.closest("button");
      if (!b || escucharCancelacion(b, lista, pintarClasesAnteriores)) return;
      if ("filtro" in b.dataset) { soloSinCobrar = !!b.dataset.filtro; return void pintarClasesAnteriores(); }
      const r = lista.find((x) => x.id === (b.dataset.cobroClase || b.dataset.nosedio));
      if (b.dataset.nosedio) return void abrirMotivo({ ...r.fija, fijo: true }, r.fija.fecha, pintarClasesAnteriores);
      if (b.dataset.cobroClase) abrirCobroClase(r.fija ? Cobros.claseDeFijo(r.fija.ref, r.fija.fecha, r.fija.desde) : Cobros.claseDeReserva(r), pintarClasesAnteriores);
    };
  } catch (e) { cartelError(cont, e, { titulo: "No pudimos cargar las clases anteriores", reintentar: pintarClasesAnteriores }); }
}

/** Editar un turno casual o una clase: día, duración, horario y datos (pensado para el celular). */
async function formEditarReserva(r, alGuardar) {
  if (!r) return;
  const esClase = r.tipo === "clase";
  const reglas = await T.obtenerReglas();
  const duraciones = esClase ? [60, 90, 120] : reglas.duraciones.map((d) => d.minutos);
  const fechaOrig = T.diaDeTurno(r.inicio);
  const inicioOrig = minutosDesde(fechaOrig, r.inicio);
  const hoy = hoyAR();
  const base = fechaOrig < hoy ? fechaOrig : hoy;
  const dias = Array.from({ length: 28 }, (_, i) => sumarDias(base, i));
  if (!dias.includes(fechaOrig)) dias.unshift(fechaOrig);
  const estado = { fecha: fechaOrig, duracion: r.duracion_min, inicio: inicioOrig };
  if (!duraciones.includes(estado.duracion)) duraciones.push(estado.duracion);
  let alumnosClase = [], gruposClase = [];
  if (esClase) {
    const Al = await import("../servicios/alumnos.js");
    [alumnosClase, gruposClase] = await Promise.all([Al.listarAlumnos().catch(() => []), Al.listarGrupos().catch(() => [])]);
    alumnosClase = alumnosClase.map((a) => ({ ...a, _nombre: Al.nombreAlumno(a) }));
  }
  const vinculo = r.alumno_id ? "a:" + r.alumno_id : r.grupo_id ? "g:" + r.grupo_id : "";
  const m = modal({
    titulo: esClase ? "Editar clase" : "Editar turno",
    contenido: `<form class="form carga-clases" id="f-editar">
      <p class="texto-suave" style="margin:0">Ahora: <b>${etiquetaDia(fechaOrig)} ${minutosAHora(inicioOrig)} a ${minutosAHora(inicioOrig + r.duracion_min)}</b></p>
      <div class="campo"><label>Día</label><div class="dias" id="ed-dias">${dias
        .map((f) => { const p = partesDia(f); return `<button type="button" class="dia" data-fecha="${f}" aria-pressed="${f === fechaOrig}">${p.corto}<strong>${p.numero}</strong>${p.mes}</button>`; })
        .join("")}</div></div>
      <div class="campo"><label>Duración</label><div class="segmentado" id="ed-dur">
        ${duraciones.map((d) => `<button type="button" data-dur="${d}" aria-pressed="${d === estado.duracion}">${duracionTexto(d)}</button>`).join("")}</div></div>
      <div class="campo"><label>Horario</label><div class="horarios horarios--carga" id="ed-horas"></div></div>
      <div class="fila-2">
        <div class="campo"><label>${esClase ? "Nombre (clase / alumno)" : "Nombre"}</label><input name="nombre" required value="${escapar(r.nombre || "")}"></div>
        <div class="campo"><label>Celular</label><input name="celular" type="tel" inputmode="tel" value="${escapar(celularLegible(r.celular) || "")}"></div>
      </div>
      ${esClase && (alumnosClase.length || gruposClase.length) ? `<div class="campo"><label>Ficha del alumno o grupo</label><select name="vinculo">
        <option value="">Sin vincular</option>
        ${gruposClase.length ? `<optgroup label="Grupos">${gruposClase.map((g) => `<option value="g:${g.id}" ${vinculo === "g:" + g.id ? "selected" : ""}>👥 ${escapar(g.nombre)}</option>`).join("")}</optgroup>` : ""}
        ${alumnosClase.length ? `<optgroup label="Alumnos">${alumnosClase.map((a) => `<option value="a:${a.id}" ${vinculo === "a:" + a.id ? "selected" : ""}>${escapar(a._nombre)}</option>`).join("")}</optgroup>` : ""}
      </select><small class="texto-suave">Así la clase aparece en su seguimiento.</small></div>` : ""}
      <div class="campo"><label>Notas</label><input name="notas" value="${escapar(r.notas || "")}"></div>
      <div class="carga-clases__pie"><button class="btn btn--primario btn--bloque btn--grande" type="submit" id="ed-guardar">Guardar cambios</button></div>
    </form>`,
  });
  const f = m.nodo.querySelector("#f-editar");
  const $m = (sel) => m.nodo.querySelector(sel);
  const pintar = async () => {
    const cont = $m("#ed-horas");
    cont.innerHTML = `<div class="texto-suave">Cargando…</div>`;
    const horarios = await T.horariosParaMover(estado.fecha, estado.duracion, r.id).catch((e) => sinHorarios(cont, e));
    if (!horarios) return;
    if (estado.inicio !== null && !horarios.some((h) => h.inicio === estado.inicio && h.libre)) estado.inicio = null;
    cont.innerHTML = horarios
      .map((h) => {
        const sel = h.inicio === estado.inicio;
        return `<button type="button" class="horario ${sel ? "horario--elegido" : h.libre ? "horario--libre" : "horario--ocupado"}" data-ini="${h.inicio}" ${h.libre ? "" : "disabled"}>${minutosAHora(h.inicio)}<small>${sel ? "✔ " : h.libre ? "a " : ""}${h.libre ? minutosAHora(h.inicio + estado.duracion) : "ocupado"}</small></button>`;
      })
      .join("") || `<div class="texto-suave">No hay horarios este día.</div>`;
    const b = $m("#ed-guardar");
    b.disabled = estado.inicio === null;
    b.textContent = estado.inicio === null ? "Elegí un horario" : `Guardar · ${etiquetaDia(estado.fecha)} ${minutosAHora(estado.inicio)} a ${minutosAHora(estado.inicio + estado.duracion)}`;
  };
  $m("#ed-dias").onclick = (e) => {
    const b = e.target.closest("[data-fecha]");
    if (!b) return;
    estado.fecha = b.dataset.fecha;
    $m("#ed-dias").querySelectorAll("[data-fecha]").forEach((x) => x.setAttribute("aria-pressed", x === b));
    pintar();
  };
  $m("#ed-dur").onclick = (e) => {
    const b = e.target.closest("[data-dur]");
    if (!b) return;
    estado.duracion = Number(b.dataset.dur);
    $m("#ed-dur").querySelectorAll("[data-dur]").forEach((x) => x.setAttribute("aria-pressed", x === b));
    pintar();
  };
  $m("#ed-horas").onclick = (e) => {
    const b = e.target.closest("[data-ini]");
    if (!b || b.disabled) return;
    estado.inicio = Number(b.dataset.ini);
    pintar();
  };
  f.onsubmit = (e) => {
    e.preventDefault();
    if (estado.inicio === null) return;
    const cel = f.celular.value ? normalizarCelular(f.celular.value) : null;
    if (f.celular.value && !cel) return toast("Revisá el celular.", "error");
    conBoton(e.submitter, async () => {
      await T.modificarReserva(r, { fecha: estado.fecha, inicio: estado.inicio, duracion: estado.duracion, nombre: f.nombre.value.trim(), celular: cel, notas: f.notas.value.trim() });
      if (f.vinculo && f.vinculo.value !== vinculo) {
        const v = f.vinculo.value;
        const { repo } = await import("../datos/index.js");
        await repo.actualizar("reservas", r.id, { alumno_id: v.startsWith("a:") ? v.slice(2) : null, grupo_id: v.startsWith("g:") ? v.slice(2) : null });
      }
      m.cerrar();
      toast("Cambios guardados.");
      alGuardar && alGuardar();
    });
  };
  pintar();
  // Muestra el día elegido en la fila de días.
  setTimeout(() => $m(`#ed-dias [data-fecha="${fechaOrig}"]`)?.scrollIntoView({ inline: "center", block: "nearest" }), 50);
}

/** Carga de clases pensada para el celular: tocar día, duración y uno o varios horarios. */
async function formCargarClases({ fecha = null, inicio = null, fija = false } = {}) {
  const profes = await C.listarProfes(true);
  if (!profes.length) return toast("Primero cargá un profe.", "error");
  const hoy = hoyAR();
  const dias = Array.from({ length: 21 }, (_, i) => sumarDias(hoy, i));
  if (fecha && !dias.includes(fecha)) dias.push(fecha);
  const estado = { profe: profes[0], fecha: fecha || hoy, duracion: 60, inicios: new Set(inicio === null ? [] : [inicio]), semanas: fija ? "fija" : 1 };
  const Al = await import("../servicios/alumnos.js");
  const [alumnos, grupos] = await Promise.all([Al.listarAlumnos().catch(() => []), Al.listarGrupos().catch(() => [])]);
  const activos = alumnos.filter((a) => a.activo !== false);
  const m = modal({
    titulo: fija ? "Nueva clase fija" : "Cargar clases",
    contenido: `<form class="form carga-clases" id="f-clases">
      ${profes.length > 1 ? `<div class="campo"><label>Profe</label><select name="profe">${profes.map((p) => `<option value="${p.id}">${escapar(p.nombre)}</option>`).join("")}</select></div>` : `<p class="texto-suave" style="margin:0">Profe: <b>${escapar(profes[0].nombre)}</b></p>`}
      <div class="campo"><label>Día</label><div class="dias" id="cc-dias">${dias
        .map((f) => { const p = partesDia(f); return `<button type="button" class="dia" data-fecha="${f}" aria-pressed="${f === estado.fecha}">${p.corto}<strong>${p.numero}</strong>${p.mes}</button>`; })
        .join("")}</div></div>
      <div class="campo"><label>Duración de cada clase</label><div class="segmentado" id="cc-dur">
        ${[60, 90, 120].map((d) => `<button type="button" data-dur="${d}" aria-pressed="${d === 60}">${duracionTexto(d)}</button>`).join("")}</div></div>
      <div class="campo"><label>Horarios <small class="texto-suave">(tocá uno o varios)</small></label><div class="horarios horarios--carga" id="cc-horas"></div></div>
      <div class="campo"><label>¿Se repite?</label><div class="segmentado" id="cc-semanas">
        ${[[1, "Solo ese día"], ["fija", "Fija"], [4, "4 semanas"], [8, "8 semanas"]].map(([n, t]) => `<button type="button" data-semanas="${n}" aria-pressed="${n === estado.semanas}">${t}</button>`).join("")}</div><small class="texto-suave" id="cc-fija" ${fija ? "" : "hidden"}>Todas las semanas, sin fecha de fin. La cancha queda ocupada hasta que la termines.</small></div>
      <div class="campo"><label>Alumno o grupo</label>
        <select name="quien" id="cc-quien">
          <option value="">${activos.length || grupos.length ? "Elegí de la lista…" : "Sin asignar"}</option>
          ${grupos.length ? `<optgroup label="Grupos">${grupos.map((g) => `<option value="g:${g.id}">👥 ${escapar(g.nombre)}</option>`).join("")}</optgroup>` : ""}
          ${activos.length ? `<optgroup label="Alumnos">${activos.map((a) => `<option value="a:${a.id}">${escapar(Al.nombreAlumno(a))}${a.categoria ? " · " + escapar(a.categoria) : ""}</option>`).join("")}</optgroup>` : ""}
          <option value="otro">✏️ Otro (escribir nombre)</option>
        </select>
        ${activos.length || grupos.length ? "" : `<small class="texto-suave">Cargá alumnos y grupos en la pestaña <a href="#alumnos">Alumnos</a> para elegirlos acá.</small>`}
      </div>
      <div class="fila-2" id="cc-otro" hidden>
        <div class="campo"><label>Nombre</label><input name="alumno" placeholder="Ej. Pérez Juan" autocomplete="off"></div>
        <div class="campo"><label>Celular (opcional)</label><input name="celular" type="tel" inputmode="tel" placeholder="3455454907"></div>
      </div>
      <div class="carga-clases__pie"><button class="btn btn--primario btn--bloque btn--grande" type="submit" id="cc-guardar" disabled>Elegí al menos un horario</button></div>
    </form>`,
  });
  const f = m.nodo.querySelector("#f-clases");
  const $m = (sel) => m.nodo.querySelector(sel);
  const esFija = () => estado.semanas === "fija";
  const actualizarBoton = () => {
    const n = estado.inicios.size * (esFija() ? 1 : estado.semanas);
    const b = $m("#cc-guardar");
    if (n && esFija()) {
      const dia = DIAS_SEMANA[diaSemana(estado.fecha)].toLowerCase();
      b.disabled = false;
      b.textContent = `Guardar ${n > 1 ? `${n} clases fijas` : "clase fija"} · todos los ${/s$/.test(dia) ? dia : dia + "s"}`;
      return;
    }
    b.disabled = !n;
    b.textContent = n ? `Guardar ${n} clase${n > 1 ? "s" : ""} · ${estado.semanas > 1 ? "desde el " : ""}${etiquetaDia(estado.fecha)}` : "Elegí al menos un horario";
  };
  const pintarHoras = async () => {
    const cont = $m("#cc-horas");
    cont.innerHTML = `<div class="texto-suave">Cargando…</div>`;
    const horarios = await T.horariosDelDia(estado.fecha, estado.duracion).catch((e) => sinHorarios(cont, e));
    if (!horarios) return;
    cont.innerHTML = horarios
      .map((h) => {
        const sel = estado.inicios.has(h.inicio);
        return `<button type="button" class="horario ${sel ? "horario--elegido" : h.libre ? "horario--libre" : "horario--ocupado"}" data-ini="${h.inicio}" ${h.libre || sel ? "" : "disabled"}>${minutosAHora(h.inicio)}<small>${sel ? "✔ " + minutosAHora(h.inicio + estado.duracion) : h.libre ? "a " + minutosAHora(h.inicio + estado.duracion) : "ocupado"}</small></button>`;
      })
      .join("");
    actualizarBoton();
  };
  $m("#cc-dias").onclick = (e) => {
    const b = e.target.closest("[data-fecha]");
    if (!b) return;
    estado.fecha = b.dataset.fecha;
    estado.inicios.clear();
    $m("#cc-dias").querySelectorAll("[data-fecha]").forEach((x) => x.setAttribute("aria-pressed", x === b));
    pintarHoras();
  };
  $m("#cc-dur").onclick = (e) => {
    const b = e.target.closest("[data-dur]");
    if (!b) return;
    estado.duracion = Number(b.dataset.dur);
    estado.inicios.clear();
    $m("#cc-dur").querySelectorAll("[data-dur]").forEach((x) => x.setAttribute("aria-pressed", x === b));
    pintarHoras();
  };
  $m("#cc-semanas").onclick = (e) => {
    const b = e.target.closest("[data-semanas]");
    if (!b) return;
    estado.semanas = b.dataset.semanas === "fija" ? "fija" : Number(b.dataset.semanas);
    $m("#cc-fija").hidden = !esFija();
    $m("#cc-semanas").querySelectorAll("button").forEach((x) => x.setAttribute("aria-pressed", x === b));
    actualizarBoton();
  };
  $m("#cc-horas").onclick = (e) => {
    const b = e.target.closest("[data-ini]");
    if (!b || b.disabled) return;
    const ini = Number(b.dataset.ini);
    if (!estado.inicios.delete(ini)) {
      // Tocar un horario libre que se cruza con otro ya elegido cambia la elección en vez de bloquearlo.
      for (const x of estado.inicios) if (ini < x + estado.duracion && x < ini + estado.duracion) estado.inicios.delete(x);
      estado.inicios.add(ini);
    }
    pintarHoras();
  };
  if (f.profe) f.profe.onchange = () => { estado.profe = profes.find((p) => p.id === f.profe.value); };
  const quien = () => {
    const v = f.quien.value;
    if (v.startsWith("a:")) { const a = alumnos.find((x) => x.id === v.slice(2)); return { alumno: Al.nombreAlumno(a), celular: a.celular || null, alumno_id: a.id }; }
    if (v.startsWith("g:")) { const g = grupos.find((x) => x.id === v.slice(2)); return { alumno: g.nombre, celular: null, grupo_id: g.id }; }
    return null;
  };
  f.quien.onchange = () => { $m("#cc-otro").hidden = f.quien.value !== "otro"; if (f.quien.value === "otro") f.alumno.focus(); };
  f.onsubmit = (e) => {
    e.preventDefault();
    const elegido = quien();
    const otro = f.quien.value === "otro";
    const cel = otro && f.celular.value ? normalizarCelular(f.celular.value) : null;
    if (otro && f.celular.value && !cel) return toast("Revisá el celular.", "error");
    const datos = elegido || { alumno: otro ? f.alumno.value.trim() : "", celular: cel };
    if (esFija()) {
      if (!datos.alumno) return toast("Elegí de quién es la clase fija.", "error");
      const guardar = (saltear) => C.crearClasesFijas({ profe: estado.profe, fecha: estado.fecha, inicios: estado.inicios, duracion: estado.duracion, ...datos, saltear });
      return void conBoton(e.submitter, async () => {
        const hechas = await guardar(false).catch(async (err) => {
          if (!err.tomadas) throw err;
          const n = err.tomadas.length;
          return (await confirmar(`${n === 1 ? "Hay un día que ya está tomado" : `Hay ${n} días que ya están tomados`}: ${err.tomadas.slice(0, 3).map((t) => t.texto).join("; ")}${n > 3 ? "…" : ""}. ¿Dejar la clase fija igual y saltear ${n === 1 ? "ese día" : "esos días"}?`, { si: "Dejar fija y saltear" })) ? guardar(true) : null;
        });
        if (!hechas) return;
        m.cerrar();
        toast(hechas.length > 1 ? "Clases fijas guardadas. Ya ocupan la cancha todas las semanas." : "Clase fija guardada. Ya ocupa la cancha todas las semanas.");
        cambioFija();
      });
    }
    conBoton(e.submitter, async () => {
      const creadas = await C.crearClasesProgramadas({ profe: estado.profe, fecha: estado.fecha, semanas: estado.semanas, inicios: [...estado.inicios], duracion: estado.duracion, ...datos });
      m.cerrar();
      toast(`${creadas.length} clase${creadas.length > 1 ? "s" : ""} cargada${creadas.length > 1 ? "s" : ""}.${creadas.some((c) => c._pendiente) ? "" : " Ya figuran ocupadas en Turnos."}`);
      pintarClasesProgramadas();
    });
  };
  pintarHoras();
  if (fecha) setTimeout(() => $m(`#cc-dias [data-fecha="${fecha}"]`)?.scrollIntoView({ inline: "center", block: "nearest" }), 50);
}

function formProfe(p = {}) {
  const m = modal({
    titulo: p.id ? "Editar profe" : "Nuevo profe",
    contenido: `<form class="form" id="f-profe">
      <div class="campo"><label>Nombre</label><input name="nombre" required value="${escapar(p.nombre || "")}"></div>
      <div class="campo"><label>WhatsApp</label><input name="whatsapp" type="tel" value="${escapar(celularLegible(p.whatsapp) || "")}"></div>
      <div class="campo"><label>Foto del profe</label>
        <img class="profe__mini" id="pf-vista" src="${escapar(p.foto_url || "")}" alt="" ${p.foto_url ? "" : "hidden"}>
        <input name="foto" type="file" accept="image/*,.heic,.heif">
        <small class="texto-suave">Al elegirla podés moverla y acercarla dentro del círculo.</small>
        ${p.foto_url ? '<label style="display:flex;gap:8px;align-items:center"><input type="checkbox" name="sin_foto"> Quitar la foto</label>' : ""}</div>
      <div class="campo"><label>Precio por clase ($)</label><input name="precio_clase" type="number" min="0" step="500" value="${p.precio_clase || ""}"></div>
      <div class="campo"><label>Descripción</label><textarea name="descripcion" rows="3">${escapar(p.descripcion || "")}</textarea></div>
      <label style="display:flex;gap:8px;align-items:center"><input type="checkbox" name="activo" ${p.activo === false ? "" : "checked"}> Visible en la web</label>
      <button class="btn btn--primario btn--bloque" type="submit">Guardar</button></form>`,
  });
  const f = m.nodo.querySelector("#f-profe");
  let recorte = null;
  f.foto.onchange = async () => {
    const archivo = f.foto.files[0];
    f.foto.value = "";
    if (!archivo) return;
    try {
      const blob = await encuadrarFotoProfe(archivo);
      if (!blob) return;
      recorte = blob;
      if (f.sin_foto) f.sin_foto.checked = false;
      const vista = f.querySelector("#pf-vista");
      vista.src = URL.createObjectURL(blob);
      vista.hidden = false;
    } catch (err) { console.warn(err); toast(err.message || "No se pudo abrir la foto.", "error"); }
  };
  f.onsubmit = (e) => {
    e.preventDefault();
    const d = datosFormulario(f);
    const w = d.whatsapp ? normalizarCelular(d.whatsapp) : null;
    if (d.whatsapp && !w) return toast("Revisá el WhatsApp.", "error");
    conBoton(e.submitter, async () => {
      const foto_url = d.sin_foto ? "" : recorte ? await subirFotoProfe(recorte) : p.foto_url || "";
      delete d.foto; delete d.sin_foto;
      await C.guardarProfe({ ...p, ...d, foto_url, whatsapp: w, activo: !!d.activo });
      m.cerrar();
      clases();
    });
  };
}
