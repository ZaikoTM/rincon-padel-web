/**
 * Cartel del panel con el estado de la conexión y de los cambios sin subir, y la ventana para revisarlos.
 */
import * as Sinc from "../offline/sinc.js";
import * as T from "../servicios/turnos.js";
import { fechasFijo, frenadaPor, dependientes } from "../offline/reglas.js";
import { textoMotivo } from "../padel/cancelaciones.js";
import { comoTurno } from "../padel/cobrosFijos.js";
import { celularLegible } from "../auth.js";
import { textoForma, textoSaldo } from "../padel/pagos.js";
import { duracionTexto, etiquetaDia, formatoPesos, hoyAR, minutosAHora, minutosDesde, sumarDias } from "../padel/tiempo.js";
import { mensajeAmigable } from "../errores.js";
import { confirmar, conBoton, escapar, modal, toast } from "../ui.js";

const plural = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;
const hora = (ms) => new Date(ms).toLocaleString("es-AR", { ...(hoyAR(new Date(ms)) === hoyAR() ? {} : { day: "numeric", month: "numeric" }), hour: "2-digit", minute: "2-digit", hour12: false });

function resumen(s) {
  const revisar = s.conflictos ? ` · ${s.conflictos} para revisar` : "";
  const sinSubir = s.pendientes ? ` · ${plural(s.pendientes, "pendiente", "pendientes")}` : "";
  if (s.sesionVencida) return ["alerta", "🔑", `Ingresá de nuevo para subir los cambios${sinSubir}${revisar}`];
  if (!s.enLinea) return ["sin", "📡", `Sin conexión${sinSubir}${revisar}`];
  if (s.conflictos) return ["alerta", "⚠️", `${plural(s.conflictos, "cambio", "cambios")} para revisar${sinSubir}`];
  if (s.pendientes) return ["subiendo", "⏫", `Subiendo ${plural(s.pendientes, "cambio", "cambios")}…`];
  return ["ok", "✓", "Sincronizado"];
}

/** Pone el cartel en `cont` y llama a `alCambiar` cuando hay datos nuevos para mostrar. */
export function montarEstadoSinc(cont, alCambiar) {
  const b = document.createElement("button");
  b.type = "button";
  b.id = "sinc";
  b.setAttribute("aria-live", "polite");
  cont.append(b);
  document.documentElement.classList.add("con-sinc"); // el cartel general de "sin conexión" no hace falta acá
  b.onclick = abrirPendientes;
  Sinc.escucharSinc((s, evento, d) => {
    const [tipo, icono, texto] = resumen(s);
    b.className = `sinc sinc--${tipo}`;
    b.innerHTML = `<span aria-hidden="true">${icono}</span><span>${escapar(texto)}</span>`;
    if (evento === "anotado") toast("Guardado en este dispositivo. Se sube solo cuando vuelva internet.", "ok", 4500);
    if (evento === "subido") {
      if (d.subidos) toast(`✓ Se ${d.subidos === 1 ? "subió 1 cambio" : `subieron ${d.subidos} cambios`} a la web.`);
      if (d.chocaron) toast(`${plural(d.chocaron, "cambio no se pudo", "cambios no se pudieron")} subir. Tocá "para revisar".`, "error", 8000);
    }
    if (evento === "subido" || evento === "datos") alCambiar();
  });
}

/* =================== Textos =================== */
const cuando = (x) => {
  if (!x.inicio || !x.fin) return "";
  const f = T.diaDeTurno(x.inicio);
  return `${etiquetaDia(f)} ${minutosAHora(minutosDesde(f, x.inicio))} a ${minutosAHora(minutosDesde(f, x.fin))}`;
};
function queEs(o) {
  const v = o.valores, r = o.resumen || {};
  const quien = [r.apellido, r.nombre].filter(Boolean).join(" ") || r.etiqueta || r.titulo || r.motivo || "";
  const que = {
    reservas: () => {
      const cosa = r.tipo === "clase" ? "clase" : "turno";
      if (o.accion === "insertar") return `Agendar ${cosa}${v.sena_pagada ? ` (${v.saldo_cobrado ? "pagó todo" : "pagó la seña"})` : ""}`;
      if (v.estado === "ausente") return "Marcar que no vino";
      if (v.estado === "cancelada") return `Eliminar ${cosa}`;
      if (v.estado === "expirada") return "Liberar una seña vencida";
      if (v.saldo_cobrado) return `Cobrar el saldo · ${textoSaldo(v)}`;
      if (v.saldo_cobrado === false) return "Volver el saldo a “por cobrar”";
      return `Editar ${cosa}`;
    },
    clase_cobros: () => (o.accion === "borrar" ? "Borrar un cobro de clase" : `${r.concepto === "pack" ? "Pack mensual" : "Cobro de clase"}${r.monto ? ` · ${formatoPesos(r.monto)}` : ""}${v.cobrado ? " · cobrado" : v.cobrado === false ? " · sin cobrar" : ""}`),
    fijo_cobros: () => (o.accion === "borrar" ? "Deshacer el cobro de un turno fijo" : `Cobrar un turno fijo · ${formatoPesos(v.monto ?? r.monto)}`),
    bloqueos: () => (o.accion === "borrar" ? "Liberar un horario" : "Marcar horario ocupado"),
    turnos_fijos: () => (fechasFijo(o).repone.length ? "Vuelve el turno fijo" : "“No viene esta semana”"),
    cancelaciones: () => (o.accion === "borrar" ? "Borrar el motivo de una cancelación" : v.tipo === "dia" ? "Día de lluvia" : `Motivo: ${textoMotivo(v)}`),
    torneos: () => (v.estado === "cancelado" ? "Cancelar un torneo" : "El torneo vuelve a estar en pie"),
    eventos: () => (v.activo ? "Volver a mostrar un evento" : "Sacar un evento de Inicio"),
    consumos: () => (o.accion === "insertar" ? "Cuenta de la cantina" : o.accion === "borrar" ? "Borrar una cuenta de la cantina" : "Dividir una cuenta de la cantina"),
    consumo_items: () => (o.accion === "borrar" ? "Sacar un consumo" : v.cantidad ? `Consumo · ${v.cantidad} u.` : "Cambiar entre quiénes se divide un consumo"),
    consumo_pagos: () => (o.accion === "borrar" ? "Deshacer un cobro de cantina" : `Cobro de cantina · ${formatoPesos(r.monto)} · ${textoForma(r.forma)}`),
    alumnos: () => (o.accion === "insertar" ? "Alumno nuevo" : "Editar alumno"),
  }[o.tabla]();
  const fijo = o.tabla === "turnos_fijos" ? [...fechasFijo(o).repone, ...fechasFijo(o).libera].map((f) => etiquetaDia(f)).join(", ") : "";
  return { que, quien, cuando: fijo || cuando(r) || (r.fecha ? etiquetaDia(r.fecha) : "") };
}
function comoQuedo(o) {
  const a = o.actual || {};
  if (o.tabla === "reservas") {
    if (["cancelada", "expirada"].includes(a.estado)) return "en la web ahora figura cancelado";
    if (a.estado === "ausente") return "en la web ahora figura que no vino";
    if (o.valores.inicio && a.inicio) return `en la web ahora figura el ${cuando(a)}`;
    if (a.saldo_cobrado) return `en la web ya figura cobrado (${textoSaldo(a) || "sin forma de pago"})`;
  }
  if (o.tabla === "clase_cobros") return `en la web figura ${formatoPesos(a.monto || 0)}, ${a.cobrado ? "cobrado" : "sin cobrar"}`;
  if (o.tabla === "fijo_cobros") return `en la web figura ${formatoPesos(a.monto || 0)}, ${textoSaldo(comoTurno(a)) || "sin forma de pago"}`;
  return "en la web quedó distinto";
}
function porQue(o) {
  if (o.motivo === "choque") {
    const c = o.con;
    if (!c) return "Ese horario ya está ocupado en la web.";
    const quien = c.tipo === "fijo" ? `el turno fijo de ${c.nombre}` : c.tipo === "bloqueo" ? `“${c.nombre || "horario bloqueado"}”` : `${c.clase ? "la clase" : c.web ? "la reserva por la web" : "la reserva"} de ${c.nombre}`;
    return `Se cruza con ${quien}, de ${minutosAHora(c.desde)} a ${minutosAHora(c.hasta)}, que entró mientras no había conexión.`;
  }
  if (o.motivo === "duplicado") return `Alguien ya anotó un cobro de ${o.tabla === "fijo_cobros" ? "este turno" : "esta clase"}: ${comoQuedo(o)}.`;
  if (o.motivo === "borrado") return "Alguien lo borró de la web mientras no había conexión.";
  if (o.motivo === "cancelado" || o.motivo === "cambiado") return `Cambió mientras no había conexión: ${comoQuedo(o)}.`;
  return `La web no lo aceptó: ${mensajeAmigable(new Error(o.detalle || ""))}`;
}

/* =================== Ventana =================== */
let ventana = null;
export function abrirPendientes() {
  if (ventana) return;
  const m = modal({ titulo: "Cambios sin subir", contenido: `<div class="sinc-lista"></div>`, alCerrar: () => { dejar(); ventana = null; } });
  ventana = m;
  const pintar = (s) => {
    const cola = s.cola;
    const conexion = s.sesionVencida ? "Tu sesión venció. Al ingresar de nuevo se suben solos."
      : s.enLinea ? "Hay conexión con la web." : "No hay conexión. Podés seguir trabajando: se sube solo cuando vuelva, con el panel abierto.";
    m.nodo.innerHTML = `<div class="sinc-lista">
      <p class="texto-suave" style="margin:0">${conexion}${s.copiaDe ? ` Datos guardados ${hoyAR(new Date(s.copiaDe)) === hoyAR() ? "a las" : "el"} ${hora(s.copiaDe)}.` : ""}</p>
      ${s.sesionVencida ? `<a class="btn btn--primario btn--bloque" href="login.html?volver=admin.html">Ingresar</a>` : ""}
      ${cola.map((o) => fila(o, cola)).join("") || `<div class="vacio">✓ Está todo subido.</div>`}
      ${s.enLinea && !s.pendientes ? "" : `<button type="button" class="btn btn--secundario btn--bloque" data-probar>Probar ahora</button>`}</div>`;
  };
  const dejar = Sinc.escucharSinc(pintar);
  m.nodo.onclick = (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    const o = Sinc.estadoSinc().cola.find((x) => x.n === Number(b.dataset.n));
    if ("probar" in b.dataset) return conBoton(b, async () => { if (!(await Sinc.probarAhora()).enLinea) toast("Todavía no hay conexión.", "error"); });
    if (!o) return;
    if (b.dataset.que === "horario") return elegirHorario(o);
    if (b.dataset.que === "forzar") return conBoton(b, () => Sinc.reintentar(o.n, { forzar: true }));
    if (b.dataset.que === "reintentar") return conBoton(b, () => Sinc.reintentar(o.n));
    if (b.dataset.que === "descartar") return descartar(o);
  };
}

function fila(o, cola) {
  const t = queEs(o);
  const frena = o.estado !== "conflicto" && frenadaPor(o, cola);
  const boton = (que, texto, clase = "secundario") => `<button type="button" class="btn btn--${clase} btn--chico" data-que="${que}" data-n="${o.n}">${texto}</button>`;
  let botones = "";
  if (o.estado === "conflicto") {
    if (o.motivo === "choque" && o.tabla === "reservas") botones = boton("horario", "Elegir otro horario", "primario");
    else if (o.motivo === "choque" && o.tabla === "turnos_fijos") botones = boton("reintentar", "Probar de nuevo", "primario");
    else if (o.motivo === "choque") botones = boton("forzar", "Marcar ocupado igual", "primario");
    else if (["cambiado", "cancelado", "duplicado"].includes(o.motivo)) botones = boton("forzar", "Guardar lo que anoté", "primario");
    else if (o.motivo === "rechazado") botones = boton("reintentar", "Probar de nuevo", "primario");
    const cel = o.motivo === "choque" && o.resumen?.celular;
    if (cel) botones += `<a class="btn btn--fantasma btn--chico" href="https://wa.me/${escapar(cel)}" target="_blank" rel="noopener">WhatsApp ${escapar(celularLegible(cel))}</a>`;
    botones += boton("descartar", o.motivo === "choque" || o.motivo === "rechazado" || o.motivo === "borrado" ? "Descartar" : "Dejar lo de la web", "fantasma");
  }
  return `<article class="sinc-item ${o.estado === "conflicto" ? "sinc-item--revisar" : ""}">
    <div class="sinc-item__cab"><strong>${escapar(t.que)}</strong><small>anotado ${hora(o.creado)}</small></div>
    <span>${escapar([t.quien, t.cuando].filter(Boolean).join(" · "))}</span>
    ${o.estado === "conflicto" ? `<p>${escapar(porQue(o))}</p><div class="ag-acciones">${botones}</div>` : frena ? `<p class="texto-suave">Espera a que revises “${escapar(queEs(frena).que)}”.</p>` : ""}
  </article>`;
}

async function descartar(o) {
  const atados = dependientes(o, Sinc.estadoSinc().cola).length;
  const texto = ["cambiado", "cancelado", "duplicado"].includes(o.motivo) ? "¿Dejar lo que figura en la web y borrar lo que anotaste?" : "¿Descartar este cambio? No se va a subir a la web.";
  if (await confirmar(texto + (atados ? ` También se ${atados === 1 ? "descarta otro cambio que depende" : `descartan otros ${atados} cambios que dependen`} de este.` : ""), { si: "Descartar", peligro: true })) await Sinc.descartar(o.n);
}

/** Otro horario para un turno que no entró: se mantienen el nombre, el precio y lo que pagó. */
function elegirHorario(o) {
  const v = o.valores, r = o.resumen;
  const inicio = v.inicio || r.inicio, dur = Math.round((new Date(v.fin || r.fin) - new Date(inicio)) / 60000);
  const hoy = hoyAR();
  const st = { fecha: [T.diaDeTurno(inicio), hoy].sort()[1], inicio: null, pedido: 0 };
  const dias = Array.from({ length: 28 }, (_, i) => sumarDias(hoy, i));
  if (!dias.includes(st.fecha)) dias.push(st.fecha);
  const m = modal({
    titulo: "Elegir otro horario",
    contenido: `<form class="form carga-clases"><p class="texto-suave" style="margin:0"><b>${escapar(r.nombre || "")}</b> · ${duracionTexto(dur)}. Se mantiene todo lo demás que anotaste.</p>
      <div class="campo"><label for="sh-dia">Día</label><select id="sh-dia">${dias.map((f) => `<option value="${f}" ${f === st.fecha ? "selected" : ""}>${etiquetaDia(f, true)}</option>`).join("")}</select></div>
      <div class="horarios horarios--carga" id="sh-horas"></div>
      <div class="carga-clases__pie"><button class="btn btn--primario btn--bloque btn--grande" type="submit" disabled>Elegí un horario</button></div></form>`,
  });
  const cont = m.nodo.querySelector("#sh-horas"), guardar = m.nodo.querySelector("[type=submit]");
  const pintar = async () => {
    const n = ++st.pedido;
    let hs;
    try { hs = await T.horariosParaMover(st.fecha, dur, o.id); } catch (e) { cont.innerHTML = `<p class="texto-suave">${escapar(mensajeAmigable(e))}</p>`; return; }
    if (n !== st.pedido) return;
    cont.innerHTML = hs.map((h) => `<button type="button" class="horario ${h.inicio === st.inicio ? "horario--elegido" : h.libre ? "horario--libre" : "horario--ocupado"}" data-ini="${h.inicio}" ${h.libre ? "" : "disabled"}>${minutosAHora(h.inicio)}<small>${h.libre ? "a " + minutosAHora(h.fin) : "ocupado"}</small></button>`).join("") || `<p class="texto-suave">No quedan horarios este día.</p>`;
    guardar.disabled = st.inicio === null;
    guardar.textContent = st.inicio === null ? "Elegí un horario" : `Guardar · ${etiquetaDia(st.fecha)} ${minutosAHora(st.inicio)} a ${minutosAHora(st.inicio + dur)}`;
  };
  m.nodo.querySelector("#sh-dia").onchange = (e) => { st.fecha = e.target.value; st.inicio = null; pintar(); };
  cont.onclick = (e) => { const b = e.target.closest("[data-ini]"); if (b && !b.disabled) { st.inicio = Number(b.dataset.ini); pintar(); } };
  m.nodo.querySelector("form").onsubmit = (e) => {
    e.preventDefault();
    conBoton(guardar, async () => {
      const queda = await Sinc.reintentar(o.n, { valores: T.rangoISO(st.fecha, st.inicio, dur) });
      m.cerrar();
      toast(!queda ? "Listo, quedó en el horario nuevo." : queda.estado === "conflicto" ? "Ese horario también se ocupó. Elegí otro." : "Guardado. Se sube cuando vuelva internet.", queda?.estado === "conflicto" ? "error" : "ok");
    });
  };
  pintar();
}
