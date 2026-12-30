/**
 * Página Turnos: días, duración, grilla de horarios y reserva con seña.
 */
import { montarLayout } from "../nav.js";
import { obtenerReglas, opcionesDelDia, reservar, sena, horariosLiberados } from "../servicios/turnos.js";
import { obtenerPerfil, normalizarCelular, nombreCompletoValido, celularLegible, esDemo } from "../auth.js";
import { hoyAR, sumarDias, partesDia, etiquetaDia, minutosAHora, formatoPesos, duracionTexto } from "../padel/tiempo.js";
import { centrarEnTira } from "../atras.js";
import { $, escapar, modal, conBoton } from "../ui.js";
import { porFranja } from "../padel/franjas.js";
import { htmlPeloteo } from "../componentes/pelota.js";
import { cartelError } from "../errores.js";
import { pronostico, nivelLluvia, lluviaDelTurno } from "../clima.js";

montarLayout();
document.getElementById("btn-compartir-turnos")?.addEventListener("click", () => import("../componentes/compartirReservas.js").then((m) => m.abrirCompartirReservas()));

const DIAS_VISIBLES = 14;
const params = new URLSearchParams(location.search);
const estado = {
  fecha: params.get("fecha") || hoyAR(),
  duracion: Number(params.get("dur")) || 90,
  reglas: null,
  liberados: [],
};

/** Cartel "Se liberaron horarios": turnos fijos que esta semana no vienen. */
async function pintarLiberados() {
  try {
    estado.liberados = await horariosLiberados(hoyAR(), DIAS_VISIBLES);
  } catch {
    estado.liberados = [];
  }
  const cont = $("#liberados");
  if (!cont) return;
  if (!estado.liberados.length) { cont.hidden = true; return; }
  cont.hidden = false;
  cont.innerHTML = `<div class="liberados"><strong>🎾 ¡Se liberaron horarios!</strong>
    <div class="liberados__lista">${estado.liberados.slice(0, 6).map((l) => `<button class="chip-btn" data-fecha="${l.fecha}" data-hora="${l.desde}">${escapar(etiquetaDia(l.fecha))} · ${minutosAHora(l.desde)} a ${minutosAHora(l.hasta)}</button>`).join("")}</div></div>`;
  cont.onclick = (e) => {
    const b = e.target.closest("[data-fecha]");
    if (!b) return;
    estado.fecha = b.dataset.fecha;
    params.set("hora", b.dataset.hora);
    pintarDias();
    pintarHorarios();
  };
  pintarDias();
  pintarHorarios();
}

/** Clima: se pide aparte y no frena la carga de horarios. */
function cargarClima() {
  return pronostico().then((c) => {
    if (!c) return;
    estado.clima = c;
    pintarClimaDias();
    pintarClimaDia();
    pintarLluviaHorarios();
  });
}
/** Se actualiza solo: cada 5 minutos con la página a la vista (se vuelve a pedir si pasaron 15) y al volver a ella. */
function mantenerClima() {
  setInterval(() => { if (!document.hidden) cargarClima(); }, 5 * 60000);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) cargarClima(); });
}

/** El botón del asistente se esconde mientras pasa por encima del pronóstico (la franja de abajo de la pantalla). */
function despejarClima() {
  if (!("IntersectionObserver" in window)) return;
  const mirar = () => {
    const alto = Math.max(0, innerHeight - 90);
    const ob = new IntersectionObserver(([x]) => document.body.classList.toggle("clima-debajo", x.isIntersecting), { rootMargin: `-${alto}px 0px 0px 0px` });
    ob.observe($("#clima-dia"));
    return ob;
  };
  let ob = mirar();
  addEventListener("resize", () => { ob.disconnect(); ob = mirar(); });
}

function pintarClimaDia() {
  const cont = $("#clima-dia");
  const c = estado.clima?.dias.get(estado.fecha);
  if (!cont) return;
  if (!c) { cont.hidden = true; return; }
  const n = nivelLluvia(c.lluvia);
  const tira = cont.dataset.fecha === estado.fecha ? cont.querySelector(".clima-horas") : null;
  const corrida = tira ? tira.scrollLeft : 0;
  const detalle = [c.detalle, `${c.min}° a ${c.max}°.`, n ? "Si llueve y no se puede jugar, te devolvemos la seña." : ""].filter(Boolean).join(" ");
  const hora = new Date(estado.clima.actualizado).toLocaleTimeString("es-AR", { timeZone: "America/Argentina/Buenos_Aires", hour: "2-digit", minute: "2-digit", hour12: false });
  cont.hidden = false;
  cont.dataset.fecha = estado.fecha;
  cont.className = `clima-dia clima-dia--${n}`;
  cont.innerHTML = `<div class="clima-dia__cab"><span class="clima-dia__icono" aria-hidden="true">${c.icono}</span>
      <div><strong>${escapar(c.titulo)}</strong><span>${escapar(detalle)}</span></div></div>
    <ul class="clima-horas" tabindex="0" aria-label="Probabilidad de lluvia hora por hora">${c.horas.map((x) => {
      const nivel = nivelLluvia(x.lluvia);
      return `<li class="clima-hora clima-hora--${nivel}"><b>${x.h % 24} h</b><span class="clima-hora__ico" aria-hidden="true">${x.icono}</span><strong>${x.lluvia}%</strong><span class="clima-hora__temp">${x.temp}°</span></li>`;
    }).join("")}</ul>
    <p class="clima-dia__pie">El % es la probabilidad de lluvia de cada hora. Actualizado ${hora}, se renueva solo. Datos: <a href="https://open-meteo.com/" target="_blank" rel="noopener">Open-Meteo</a></p>`;
  if (corrida) cont.querySelector(".clima-horas").scrollLeft = corrida;
}

/** Marca de lluvia en cada horario libre con más del 60%, según las horas que se jugarían. */
function pintarLluviaHorarios() {
  const dia = estado.clima?.dias.get(estado.fecha);
  document.querySelectorAll("#horarios .horario[data-inicio]").forEach((b) => {
    b.querySelector(".horario__lluvia")?.remove();
    const p = lluviaDelTurno(dia, Number(b.dataset.inicio));
    if (nivelLluvia(p) === 2) b.insertAdjacentHTML("beforeend", `<span class="horario__lluvia" title="${p}% de probabilidad de lluvia">🌧️ ${p}%</span>`);
  });
}
const esLiberado = (inicio) => estado.liberados.some((l) => l.fecha === estado.fecha && inicio >= l.desde && inicio < l.hasta);

function climaChip(f) {
  const c = estado.clima?.dias.get(f);
  return c ? `<span class="dia__clima dia__clima--${nivelLluvia(c.lluvia)}" title="${escapar(c.titulo)}">${c.icono} ${c.lluvia}%</span>` : "";
}
/** Cambia solo el clima de cada día: no mueve la tira ni el foco cuando se actualiza. */
function pintarClimaDias() {
  document.querySelectorAll("#dias .dia").forEach((b) => {
    b.querySelector(".dia__clima")?.remove();
    b.insertAdjacentHTML("beforeend", climaChip(b.dataset.fecha));
  });
}

function pintarDias() {
  const hoy = hoyAR();
  const cont = $("#dias");
  cont.innerHTML = Array.from({ length: DIAS_VISIBLES }, (_, i) => {
    const f = sumarDias(hoy, i);
    const p = partesDia(f);
    const nombre = i === 0 ? "Hoy" : i === 1 ? "Mañana" : p.corto;
    return `<button class="dia" data-fecha="${f}" aria-pressed="${f === estado.fecha}">${nombre}<strong>${p.numero}</strong>${p.mes}${climaChip(f)}</button>`;
  }).join("");
  cont.onclick = (e) => {
    const b = e.target.closest("[data-fecha]");
    if (!b) return;
    estado.fecha = b.dataset.fecha;
    cont.querySelectorAll(".dia").forEach((x) => x.setAttribute("aria-pressed", x === b));
    pintarHorarios();
  };
  centrarEnTira(cont.querySelector('[aria-pressed="true"]'));
}

const ICONO_FRANJA = {
  manana: '<circle cx="12" cy="15" r="4"/><path d="M12 5v3M4 15h2M18 15h2M6.3 9.3l1.5 1.5M17.7 9.3l-1.5 1.5M3 20h18"/>',
  tarde: '<circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.5 1.5M16.9 16.9l1.5 1.5M18.4 5.6l-1.5 1.5M7.1 16.9l-1.5 1.5"/>',
  noche: '<path d="M20 14A8 8 0 1 1 10 4a6.5 6.5 0 0 0 10 10z"/>',
};
/** Mañana, tarde o noche. En pantallas anchas el CSS lo desarma y queda la grilla entera (css/marca.css, "Turnos"). */
function franjaHtml(f, celda) {
  const libres = f.horarios.filter((h) => h.libre);
  // En el celular van de a tres: los que sobran se ensanchan para que la última fila quede completa.
  const ubicacion = new Map([[libres.at(-1), "horario--ultimo"], [libres.at(-2), "horario--anteultimo"]]);
  return `<section class="franja" aria-label="${f.nombre}">
    <div class="franja__cab"><svg viewBox="0 0 24 24" aria-hidden="true">${ICONO_FRANJA[f.id]}</svg>${f.nombre}<small>${f.libres ? `${f.libres} libre${f.libres > 1 ? "s" : ""}` : "Completo"}</small></div>
    <div class="franja__grilla franja__grilla--resto${f.libres % 3}">${f.horarios.map((h) => celda(h).replace('class="horario', `class="${ubicacion.get(h) || ""} horario`)).join("")}</div>
    ${f.ocupado.length ? `<p class="franja__ocupado">${f.ocupado.join(" · ")}</p>` : ""}</section>`;
}

async function pintarHorarios() {
  const cont = $("#horarios");
  $("#titulo-dia").textContent = etiquetaDia(estado.fecha, true);
  pintarClimaDia();
  const ds = estado.reglas.duraciones;
  $("#nota-precio").innerHTML = ds
    .map((d) => `<span><strong>${duracionTexto(d.minutos)}</strong> ${formatoPesos(d.precio)} <span class="texto-suave">· seña ${formatoPesos(sena(d.precio, estado.reglas.porcentajeSena))}</span></span>`)
    .join("") + `<span class="texto-suave">El resto se paga en la cancha.</span>`;
  cont.innerHTML = htmlPeloteo("Buscando horarios…");
  try {
    estado.horarios = await opcionesDelDia(estado.fecha);
    const horarios = estado.horarios;
    if (!horarios.length) {
      cont.innerHTML = `<div class="vacio">No quedan horarios para este día.</div>`;
      return;
    }
    const libres = horarios.filter((h) => h.libre).length;
    const etiqueta = (h) => {
      const ok = h.opciones.filter((o) => o.libre);
      if (ok.length === h.opciones.length) return ok.map((o) => duracionTexto(o.minutos)).join(" o ");
      return "solo " + ok.map((o) => duracionTexto(o.minutos)).join(" o ");
    };
    cont.innerHTML = `
      ${eventosHtml(horarios)}
      <p class="texto-suave" style="margin-top:0">${libres ? `${libres} horario${libres > 1 ? "s" : ""} para empezar a jugar` : "Día completo"}</p>
      <div class="horarios horarios--franjas">${porFranja(horarios).map((f) => franjaHtml(f, (h) =>
          h.libre
            ? `<button class="horario horario--libre ${h.opciones.every((o) => o.libre) ? "" : "horario--parcial"} ${esLiberado(h.inicio) ? "horario--liberado" : ""}" data-inicio="${h.inicio}">${minutosAHora(h.inicio)}<small${!esLiberado(h.inicio) && h.opciones.every((o) => o.libre) ? ' class="horario__comun"' : ""}>${esLiberado(h.inicio) ? "¡Se liberó!" : etiqueta(h)}</small></button>`
            : h.evento
              ? `<div class="horario horario--evento" aria-label="${minutosAHora(h.inicio)} ocupado por ${escapar(h.evento.nombre)}" title="${escapar(h.evento.nombre)}">${minutosAHora(h.inicio)}<small>${h.evento.torneo ? "🏆 Torneo" : "Evento"}</small></div>`
            : h.clase
              ? `<div class="horario horario--clase" aria-label="${minutosAHora(h.inicio)} clase">${minutosAHora(h.inicio)}<small>Clase</small></div>`
              : `<div class="horario" aria-label="${minutosAHora(h.inicio)} ocupado">${minutosAHora(h.inicio)}<small>ocupado</small></div>`
        )).join("")}</div>
      <div class="alerta-turno ${libres ? "" : "alerta-turno--destacada"}">
        <span aria-hidden="true">🔔</span>
        <p>${libres ? "¿No está el horario que querés?" : "¿Querías jugar este día?"} <strong>Anotate en la lista de espera</strong> y te avisamos apenas se libere.</p>
        <button class="btn btn--secundario btn--chico" type="button" id="btn-alerta">⏳ Lista de espera</button>
      </div>`;
    pintarLluviaHorarios();
    pintarCruces(estado.fecha);
    cont.onclick = (e) => {
      if (e.target.closest("#btn-alerta")) return abrirAlerta();
      const ce = e.target.closest("[data-compartir-evento]");
      if (ce) return compartirEvento(ce, eventosVisibles[Number(ce.dataset.compartirEvento)]);
      const ev = e.target.closest("[data-evento]");
      if (ev) return abrirEvento(eventosVisibles[Number(ev.dataset.evento)]);
      const b = e.target.closest("[data-inicio]");
      if (b) abrirReserva(Number(b.dataset.inicio));
    };
    const pedida = params.get("hora");
    if (pedida) {
      params.delete("hora");
      if (cont.querySelector(`[data-inicio="${pedida}"]`)) abrirReserva(Number(pedida));
    }
  } catch (e) {
    cartelError(cont, e, { titulo: "No se pudieron cargar los horarios", reintentar: () => location.reload() });
  }
}

async function abrirReserva(inicio) {
  const perfil = await obtenerPerfil().catch(() => null);
  const h = estado.horarios.find((x) => x.inicio === inicio);
  if (!h) return;
  const pct = estado.reglas.porcentajeSena;
  let elegida = h.opciones.find((o) => o.libre && o.minutos === estado.duracion) || h.opciones.find((o) => o.libre);
  const proximo = () => "No entra: la cancha está ocupada";
  const m = modal({
    titulo: `Reservar · ${etiquetaDia(estado.fecha, true)}`,
    contenido: `
      <p class="texto-suave" style="margin-top:0">Empezás a las <strong class="texto-verde">${minutosAHora(inicio)}</strong>. Elegí cuánto tiempo querés jugar:</p>
      <div class="opciones-duracion" role="radiogroup" aria-label="Duración">
        ${h.opciones
          .map((o) => `<button type="button" class="opcion-duracion" role="radio" data-min="${o.minutos}" ${o.libre ? "" : "disabled"} aria-checked="${o === elegida}">
            <span class="opcion-duracion__dur">${duracionTexto(o.minutos)}</span>
            <span class="opcion-duracion__hora">${minutosAHora(inicio)} – ${minutosAHora(o.fin)}</span>
            <span class="opcion-duracion__precio">${formatoPesos(o.precio)}</span>
            <span class="opcion-duracion__sena">${o.libre ? `Seña ${formatoPesos(sena(o.precio, pct))}` : escapar(proximo(o))}</span>
          </button>`)
          .join("")}
      </div>
      <form class="form" id="form-reserva" style="margin-top:14px">
        <div class="campo"><label for="rv-nombre">Apellido y nombre</label>
          <input id="rv-nombre" name="nombre" required minlength="5" maxlength="80" autocomplete="name" aria-describedby="rv-falta" placeholder="Ej. Pérez Juan" value="${escapar(perfil ? `${perfil.apellido || ""} ${perfil.nombre}`.trim() : "")}"></div>
        <div class="campo"><label for="rv-cel">Celular (WhatsApp)</label>
          <input id="rv-cel" name="celular" type="tel" inputmode="tel" required autocomplete="tel" aria-describedby="rv-falta" placeholder="Ej. 3455454907" value="${escapar(perfil ? celularLegible(perfil.celular) : "")}"></div>
        <div class="aviso" id="rv-resumen"></div>
        ${perfil ? "" : `<p class="texto-suave" style="font-size:.85rem;margin:0"><a href="login.html?volver=turnos.html">Ingresá</a> para ver y cancelar tus reservas desde "Mi cuenta".</p>`}
        <p class="rv-falta" id="rv-falta" role="status"></p>
        <button class="btn btn--primario btn--bloque" type="submit" id="rv-pagar"></button>
        ${esDemo ? `<p class="texto-suave centrado" style="font-size:.8rem;margin:0">Modo demo: el pago se simula.</p>` : ""}
      </form>`,
  });
  const resumen = () => {
    const monto = sena(elegida.precio, pct);
    m.nodo.querySelector("#rv-resumen").innerHTML = `<strong>${duracionTexto(elegida.minutos)}</strong> de ${minutosAHora(inicio)} a ${minutosAHora(elegida.fin)}. Pagás ahora la <strong>seña de ${formatoPesos(monto)}</strong> y los <strong>${formatoPesos(elegida.precio - monto)}</strong> restantes en la cancha. La seña solo se devuelve si no se puede jugar por lluvia o mal clima (<a href="terminos.html#cancelaciones" target="_blank">ver condiciones</a>). El horario queda guardado ${estado.reglas.minutosRetencion} minutos mientras pagás.`;
    m.nodo.querySelector("#rv-pagar").textContent = `Pagar seña ${formatoPesos(monto)} con Mercado Pago`;
    m.nodo.querySelectorAll(".opcion-duracion").forEach((b) => b.setAttribute("aria-checked", Number(b.dataset.min) === elegida.minutos));
  };
  m.nodo.querySelector(".opciones-duracion").onclick = (e) => {
    const b = e.target.closest(".opcion-duracion:not([disabled])");
    if (!b) return;
    elegida = h.opciones.find((o) => o.minutos === Number(b.dataset.min));
    estado.duracion = elegida.minutos;
    resumen();
  };
  resumen();
  const form = m.nodo.querySelector("#form-reserva");
  // Nombre y apellido + celular son obligatorios: sin eso no se puede pagar.
  const validar = () => {
    const faltan = [];
    if (!nombreCompletoValido(form.nombre.value)) faltan.push("tu apellido y nombre");
    if (!normalizarCelular(form.celular.value)) faltan.push("un celular válido (ej. 3455454907)");
    const ok = faltan.length === 0;
    const btn = form.querySelector("#rv-pagar");
    btn.disabled = !ok;
    btn.setAttribute("aria-disabled", String(!ok));
    form.querySelector("#rv-falta").textContent = ok ? "" : `Para continuar completá ${faltan.join(" y ")}.`;
    return ok;
  };
  form.nombre.addEventListener("input", validar);
  form.celular.addEventListener("input", validar);
  validar();
  form.onsubmit = (e) => {
    e.preventDefault();
    if (!validar()) {
      (!nombreCompletoValido(form.nombre.value) ? form.nombre : form.celular).focus();
      return;
    }
    const nombre = form.nombre.value.trim().replace(/\s+/g, " ");
    const celular = normalizarCelular(form.celular.value);
    conBoton(form.querySelector("button[type=submit]"), async () => {
      const { urlPago } = await reservar({ fecha: estado.fecha, inicio, duracion: elegida.minutos, nombre, celular, perfilId: perfil?.id });
      location.href = urlPago;
    }).then(() => pintarHorarios());
  };
}

(async function iniciar() {
  estado.reglas = await obtenerReglas();
  if (!estado.reglas.duraciones.some((d) => d.minutos === estado.duracion)) estado.duracion = estado.reglas.duraciones[0].minutos;
  pintarDias();
  pintarHorarios();
  pintarLiberados();
  cargarClima();
  mantenerClima();
  despejarClima();
})();

/** "Avisame si se libera": el jugador deja nombre, celular y una franja horaria. */
async function abrirAlerta() {
  const perfil = await obtenerPerfil().catch(() => null);
  const pasos = [];
  for (let m = 8 * 60; m <= 26 * 60; m += 30) pasos.push(m);
  const opcion = (m, sel) => `<option value="${m}" ${m === sel ? "selected" : ""}>${minutosAHora(m)}</option>`;
  const m = modal({
    titulo: "Lista de espera",
    contenido: `
      <form class="form" id="form-alerta">
        <p class="texto-suave" style="margin:0">Para el <strong>${escapar(etiquetaDia(estado.fecha, true))}</strong>. Si alguien cancela o se libera un horario en esa franja, te avisamos al toque: notificación en este celular y WhatsApp del club.</p>
        <div class="campo"><label for="al-nombre">Apellido y nombre</label><input id="al-nombre" name="nombre" required autocomplete="name" placeholder="Ej. Pérez Juan" value="${escapar(perfil ? `${perfil.apellido || ""} ${perfil.nombre || ""}`.trim() : "")}"></div>
        <div class="campo"><label for="al-cel">Celular (WhatsApp)</label><input id="al-cel" name="celular" type="tel" inputmode="tel" required autocomplete="tel" value="${escapar(perfil?.celular ? celularLegible(perfil.celular) : "")}" placeholder="Ej. 3455454907"></div>
        <div class="fila-2">
          <div class="campo"><label for="al-desde">Desde</label><select id="al-desde" name="desde">${pasos.slice(0, -1).map((x) => opcion(x, 18 * 60)).join("")}</select></div>
          <div class="campo"><label for="al-hasta">Hasta</label><select id="al-hasta" name="hasta">${pasos.slice(1).map((x) => opcion(x, 23 * 60)).join("")}</select></div>
        </div>
        <div class="campo"><label for="al-dur">Quiero jugar</label><select id="al-dur" name="duracion"><option value="90" ${estado.duracion === 90 ? "selected" : ""}>1:30 h</option><option value="120" ${estado.duracion === 120 ? "selected" : ""}>2 h</option></select></div>
        <label class="disp-acepto"><input type="checkbox" name="push" checked> <span>🔔 Avisarme también con una <strong>notificación en este celular</strong> (llega aunque tengas la web cerrada).</span></label>
        <button class="btn btn--primario btn--bloque" type="submit">Anotarme en la lista</button>
      </form>`,
  });
  m.nodo.querySelector("#form-alerta").onsubmit = (e) => {
    e.preventDefault();
    const f = e.target;
    conBoton(e.submitter, async () => {
      const { crearAlertaTurno } = await import("../servicios/consultas.js");
      const { HTML_EXITO } = await import("../animaciones.js");
      // El aviso al celular es opcional: si no se puede, igual queda anotado (lo avisa el club por WhatsApp).
      let pushEndpoint = null, motivoPush = "";
      if (f.push.checked) {
        try { pushEndpoint = await (await import("../push.js")).activarAvisoEspera(); } catch (ex) { motivoPush = ex.message || ""; }
      }
      await crearAlertaTurno({ nombre: f.nombre.value, celular: f.celular.value, fecha: estado.fecha, desde: Number(f.desde.value), hasta: Number(f.hasta.value), duracion: Number(f.duracion.value), pushEndpoint }, perfil);
      m.nodo.innerHTML = `<div class="centrado">${HTML_EXITO}<h3>¡Estás en la lista de espera!</h3><p class="texto-suave">Si se libera un horario el ${escapar(etiquetaDia(estado.fecha, true))} entre las ${minutosAHora(Number(f.desde.value))} y las ${minutosAHora(Number(f.hasta.value))}, ${pushEndpoint && pushEndpoint !== "demo" ? "te llega una notificación a este celular y el club te escribe por WhatsApp" : "el club te escribe por WhatsApp"}. El primero que reserva se lo queda.</p>${motivoPush ? `<p class="texto-suave" style="font-size:.85rem">${escapar(motivoPush)}</p>` : ""}</div>`;
    });
  };
}

/** Aviso arriba de los horarios cuando la cancha está ocupada por un torneo o evento. */
let eventosVisibles = [];
function eventosHtml(horarios) {
  const vistos = new Map();
  for (const h of horarios) if (h.evento && !vistos.has(h.evento.nombre + h.evento.desde)) vistos.set(h.evento.nombre + h.evento.desde, h.evento);
  eventosVisibles = [...vistos.values()];
  return eventosVisibles.map((ev, i) => `<div class="evento-dia${ev.torneo ? " evento-dia--torneo" : ""}">
      ${ev.imagen_url ? `<button type="button" class="evento-dia__flyer" data-evento="${i}" aria-label="Ver flyer de ${escapar(ev.nombre)}"><img src="${escapar(ev.imagen_url)}" alt="" loading="lazy"></button>` : `<span class="evento-dia__ico" aria-hidden="true">${ev.torneo ? "🏆" : "📣"}</span>`}
      <span class="evento-dia__texto"><b>${escapar(ev.nombre)}</b><small>Cancha ocupada de ${minutosAHora(Math.max(ev.desde, 0) % 1440)} a ${ev.hasta >= 1590 ? "cierre" : minutosAHora(ev.hasta % 1440)}${ev.torneo ? " · ¡Vení a alentar!" : ""}</small>
        ${ev.imagen_url || ev.detalle ? `<span class="evento-dia__botones"><button type="button" class="btn btn--secundario btn--chico" data-evento="${i}">Ver flyer y equipos</button>${ev.imagen_url ? `<button type="button" class="btn btn--primario btn--chico" data-compartir-evento="${i}">📲 Compartir</button>` : ""}</span>` : ""}
        ${ev.torneo_id ? `<span class="evento-dia__cruces" data-cruces="${escapar(ev.torneo_id)}"></span>` : ""}
      </span>
    </div>`).join("");
}

/** Compartir el flyer directo desde el aviso (historia 1080×1920). */
async function compartirEvento(boton, ev) {
  const original = boton.textContent;
  boton.disabled = true; boton.textContent = "Preparando…";
  try {
    const { compartirFlyer } = await import("../componentes/compartirFlyer.js");
    await compartirFlyer({ url: ev.imagen_url, nombre: ev.nombre, texto: `${ev.nombre} · Rincón Pádel, Villaguay` });
  } catch (e) {
    console.warn(e);
    const { toast } = await import("../ui.js");
    toast("No pudimos preparar el flyer. Probá de nuevo.", "error");
  } finally {
    boton.disabled = false; boton.textContent = original;
  }
}

/** Modal con el flyer y el detalle (equipos, jugadores) de un evento. */
async function abrirEvento(ev) {
  const fl = ev.imagen_url ? await import("../componentes/compartirFlyer.js") : null;
  const m = modal({
    titulo: ev.nombre,
    contenido: `${ev.imagen_url ? `<img class="evento-flyer" src="${escapar(ev.imagen_url)}" alt="Flyer: ${escapar(ev.nombre)}">${fl.BOTONES_FLYER}` : ""}
      ${ev.detalle ? `<div class="evento-detalle">${escapar(ev.detalle)}</div>` : ""}
      <p class="texto-suave">Cancha ocupada de ${minutosAHora(Math.max(ev.desde, 0) % 1440)} a ${ev.hasta >= 1590 ? "cierre" : minutosAHora(ev.hasta % 1440)}. ¡Vení a alentar!</p>`,
  });
  if (fl) fl.conectarBotonesFlyer(m.nodo, { url: ev.imagen_url, nombre: ev.nombre, texto: `${ev.nombre} · Rincón Pádel, Villaguay` });
}

/** Cruces del día de un torneo (quién juega contra quién y a qué hora). */
async function pintarCruces(fecha) {
  const nodos = document.querySelectorAll("[data-cruces]");
  if (!nodos.length) return;
  const { listarPartidos, listarInscriptos, nombrePareja, lugarVacio, obtenerTorneoPorId } = await import("../servicios/torneos.js");
  for (const nodo of nodos) {
    try {
      const id = nodo.dataset.cruces;
      const [partidos, inscriptos, torneo] = await Promise.all([listarPartidos(id), listarInscriptos(id), obtenerTorneoPorId(id).catch(() => null)]);
      const parejas = new Map(inscriptos.map((i) => [i.id, i]));
      const fechaAR = (iso) => new Date(iso).toLocaleDateString("en-CA", { timeZone: "America/Argentina/Buenos_Aires" });
      const hora = (iso) => new Date(iso).toLocaleTimeString("es-AR", { timeZone: "America/Argentina/Buenos_Aires", hour: "2-digit", minute: "2-digit", hour12: false });
      const del = partidos.filter((p) => p.inicio && fechaAR(p.inicio) === fecha && !p.bye).sort((a, b) => (a.inicio < b.inicio ? -1 : 1));
      const link = torneo?.slug ? `<a href="torneo.html?t=${encodeURIComponent(torneo.slug)}">Ver torneo →</a>` : "";
      if (!del.length) { nodo.innerHTML = `<small class="texto-suave">Los cruces y horarios se publican cuando se arme el fixture. ${link}</small>`; continue; }
      const nom = (p, k) => (p["pareja" + k] ? nombrePareja(parejas.get(p["pareja" + k])) || "Pareja" : lugarVacio(p, k));
      nodo.innerHTML = `<b class="evento-dia__sub">Cruces del día</b><ul class="cruces">${del.map((p) => `<li><time>${hora(p.inicio)}</time><span>${escapar(nom(p, 1))} <i>vs</i> ${escapar(nom(p, 2))}</span>${p.categoria ? `<small>${escapar(p.categoria)}</small>` : ""}</li>`).join("")}</ul>${link}`;
    } catch (e) {
      console.warn("cruces", e);
    }
  }
}
