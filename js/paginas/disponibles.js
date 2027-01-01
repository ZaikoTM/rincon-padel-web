/**
 * Jugadores disponibles para turnos: "¿Querés jugar y no tenés compañero? Acá podés conseguir."
 * Se publica con cuenta; el aviso se borra solo al pasar el horario o antes, cuando quiera quien lo publicó.
 */
import { montarLayout } from "../nav.js";
import { normalizarCelular, celularLegible, obtenerPerfil } from "../auth.js";
import { hoyAR, sumarDias, partesDia, etiquetaDia, minutosAHora } from "../padel/tiempo.js";
import { $, escapar, modal, conBoton, toast, cargando } from "../ui.js";
import { cartelError } from "../errores.js";
import { listarJugadoresPublicos } from "../servicios/jugadores.js";
import { abrirPerfilJugador, buscarFicha } from "../componentes/perfilJugador.js";
import {
  POSICIONES, BUSCA, CATEGORIAS_DISPONIBLES, nombreCategoria, listarDisponibles, publicarDisponible,
  borrarAviso, avisosConCodigo, listarMisAvisos, linkWhatsApp, esFalta, textoFaltan, textoConseguimos,
} from "../servicios/disponibles.js";
import { confirmarYBorrar, conseguimosUno } from "../componentes/misAvisos.js";

montarLayout();

const DIAS = 14;
const APERTURA = 480, CIERRE = 1590;
const params = new URLSearchParams(location.search);
const estado = { avisos: [], mios: new Set(), dia: "", cat: "", pos: "", jugadores: [] };
listarJugadoresPublicos().then((l) => { estado.jugadores = l; if (estado.avisos.length) pintarLista(); }).catch(() => {});

/* Opciones de hora cada 30 min (después de medianoche se muestra "00:30 (madrugada)"). */
const horas = (desde, hasta) => {
  const r = [];
  for (let m = desde; m <= hasta; m += 30) r.push(m);
  return r;
};
const textoHora = (m) => minutosAHora(m % 1440) + (m >= 1440 ? " (madrugada)" : "");
const duracionTxt = (min) => (min === 60 ? "1 h" : min === 90 ? "1:30 h" : min === 120 ? "2 h" : `${Math.floor(min / 60)}:${String(min % 60).padStart(2, "0")} h`);
const diaTexto = (f) => (f === hoyAR() ? "Hoy" : f === sumarDias(hoyAR(), 1) ? "Mañana" : etiquetaDia(f, true));

/* ---------------- Filtros ---------------- */
function pintarFiltros() {
  const hoy = hoyAR();
  const cuenta = (f) => estado.avisos.filter((a) => a.fecha === f).length;
  $("#disp-dias").innerHTML = `<button class="dia" data-f="" aria-pressed="${estado.dia === ""}">Todos<strong>${estado.avisos.length}</strong>avisos</button>` +
    Array.from({ length: DIAS }, (_, i) => {
      const f = sumarDias(hoy, i), p = partesDia(f), n = cuenta(f);
      return `<button class="dia ${n ? "dia--con" : ""}" data-f="${f}" aria-pressed="${estado.dia === f}">${i === 0 ? "Hoy" : i === 1 ? "Mañana" : p.corto}<strong>${p.numero}</strong>${n ? `<span class="dia__badge">${n} 🙋</span>` : p.mes}</button>`;
    }).join("");
  const sel = $("#disp-cat");
  if (sel.options.length === 1) sel.insertAdjacentHTML("beforeend", CATEGORIAS_DISPONIBLES.map((c) => `<option value="${c}">${escapar(nombreCategoria(c))}</option>`).join(""));
}
$("#disp-dias").onclick = (e) => {
  const b = e.target.closest("[data-f]");
  if (!b) return;
  estado.dia = b.dataset.f;
  pintarFiltros();
  pintarLista();
};
$("#disp-cat").onchange = (e) => { estado.cat = e.target.value; pintarLista(); };
$("#disp-pos").onchange = (e) => { estado.pos = e.target.value; pintarLista(); };

/* ---------------- Lista ---------------- */
function tarjeta(a, mios) {
  const mio = mios.has(a.id);
  const hoy = hoyAR();
  // Reservar desde el inicio del rango (o la próxima media hora si ya empezó hoy).
  let inicio = a.desde;
  if (a.fecha === hoy) {
    const ahora = new Date().toLocaleTimeString("en-GB", { timeZone: "America/Argentina/Buenos_Aires", hour: "2-digit", minute: "2-digit", hour12: false });
    const [h, m] = ahora.split(":").map(Number);
    const minAhora = (h < 3 ? h + 24 : h) * 60 + m;
    if (minAhora > inicio) inicio = Math.ceil(minAhora / 30) * 30;
  }
  const falta = esFalta(a);
  const puedeReservar = !a.con_turno && (inicio + 90 <= a.hasta || inicio < a.hasta);
  const posCls = a.posicion === "drive" ? "disp-pos--drive" : a.posicion === "reves" ? "disp-pos--reves" : "";
  return `<article class="disp-card ${mio ? "disp-card--mio" : ""} ${falta ? "disp-card--falta" : ""}">
    ${falta ? `<div class="disp-falta__cinta"><span>🔥 ${escapar(textoFaltan(a.faltan))}</span>${a.con_turno ? `<span class="disp-falta__ok">✔ Cancha reservada</span>` : ""}</div>` : ""}
    <div class="disp-card__cab">
      <span class="disp-avatar" aria-hidden="true">${escapar(a.nombre.trim().charAt(0).toUpperCase())}</span>
      <div class="disp-card__quien">
        <h3>${escapar(a.nombre)}${mio ? ' <span class="disp-tag">Tu aviso</span>' : ""}</h3>
        <p><span class="disp-cat">${escapar(nombreCategoria(a.categoria))}</span><span class="disp-pos ${posCls}">${escapar(POSICIONES[a.posicion] || a.posicion)}</span></p>
      </div>
    </div>
    ${falta
      ? `<p class="disp-card__hora">🎾 <strong>${escapar(diaTexto(a.fecha))}</strong> partido a las <strong>${minutosAHora(a.desde % 1440)}</strong> <span class="texto-suave">(${duracionTxt(a.hasta - a.desde)})</span></p>`
      : `<p class="disp-card__hora">🕒 <strong>${escapar(diaTexto(a.fecha))}</strong> de ${minutosAHora(a.desde % 1440)} a ${minutosAHora(a.hasta % 1440)}</p>
    <p class="disp-card__busca">${escapar(BUSCA[a.busca]?.corto || "")}</p>`}
    ${a.nota ? `<p class="disp-card__nota">“${escapar(a.nota)}”</p>` : ""}
    <div class="disp-card__acciones">
      ${mio
        ? `${falta ? `<button type="button" class="btn btn--primario btn--chico" data-conseguimos="${a.id}">${textoConseguimos(a.faltan)}</button>` : ""}<button type="button" class="btn btn--fantasma btn--chico" data-borrar="${a.id}">🗑️ Borrar mi aviso</button>`
        : `<a class="btn btn--primario btn--chico" href="${escapar(linkWhatsApp(a, diaTexto(a.fecha).toLowerCase()))}" target="_blank" rel="noopener">${falta ? "🙋 Me sumo" : "💬 WhatsApp"}</a>`}
      ${puedeReservar ? `<a class="btn btn--secundario btn--chico" href="turnos.html?fecha=${a.fecha}&hora=${inicio}">🎾 Reservar turno</a>` : ""}
      ${buscarFicha(estado.jugadores, a.nombre) ? `<button type="button" class="btn btn--fantasma btn--chico" data-perfil="${escapar(a.nombre)}">👤 Ver perfil</button>` : ""}
    </div>
  </article>`;
}

function pintarLista() {
  const cont = $("#disp-lista");
  const mios = estado.mios;
  const lista = estado.avisos.filter((a) => (!estado.dia || a.fecha === estado.dia) && (!estado.cat || a.categoria === estado.cat) && (!estado.pos || a.posicion === estado.pos || a.posicion === "cualquiera"));
  if (!lista.length) {
    const filtrando = estado.dia || estado.cat || estado.pos;
    cont.innerHTML = `<div class="vacio disp-vacio">
      <div style="font-size:2rem" aria-hidden="true">🎾</div>
      <p><strong>${filtrando ? "No hay jugadores disponibles con ese filtro." : "Todavía no hay jugadores disponibles."}</strong></p>
      <p class="texto-suave">Sé el primero: publicá cuándo podés jugar y te escriben.</p>
      <div class="disp-hero__botones" style="justify-content:center"><button class="btn btn--primario" type="button" data-quiero>🙋 Quiero jugar</button><button class="btn btn--secundario" type="button" data-falta>🔥 Nos falta uno</button></div>
    </div>`;
    return;
  }
  const faltan = lista.filter(esFalta);
  const resto = lista.filter((a) => !esFalta(a));
  const porDia = new Map();
  for (const a of resto) (porDia.get(a.fecha) || porDia.set(a.fecha, []).get(a.fecha)).push(a);
  cont.innerHTML = (faltan.length ? `
    <section class="disp-dia disp-dia--falta">
      <h2>🔥 Falta uno <span class="disp-dia__n">${faltan.length} ${faltan.length === 1 ? "partido" : "partidos"}</span></h2>
      <p class="texto-suave" style="margin:-4px 0 10px">Partidos armados a los que les falta gente. Tocá "Me sumo" y arreglá por WhatsApp.</p>
      <div class="disp-grilla">${faltan.map((a) => tarjeta(a, mios)).join("")}</div>
    </section>` : "") + [...porDia].map(([f, as]) => `
    <section class="disp-dia">
      <h2>${escapar(diaTexto(f))}${f !== hoyAR() && f !== sumarDias(hoyAR(), 1) ? "" : ` <small class="texto-suave">${escapar(etiquetaDia(f, true))}</small>`} <span class="disp-dia__n">${as.length} ${as.length === 1 ? "jugador" : "jugadores"}</span></h2>
      <div class="disp-grilla">${as.map((a) => tarjeta(a, mios)).join("")}</div>
    </section>`).join("");
}

$("#disp-lista").addEventListener("click", async (e) => {
  const bp = e.target.closest("[data-perfil]");
  if (bp) { const j = buscarFicha(estado.jugadores, bp.dataset.perfil); if (j) abrirPerfilJugador(j); return; }
  if (e.target.closest("[data-quiero]")) return abrirFormulario();
  if (e.target.closest("[data-falta]")) return abrirFormulario({ falta: true });
  const bo = e.target.closest("[data-borrar]");
  if (bo) { if (await confirmarYBorrar(bo.dataset.borrar, bo)) await cargar(); return; }
  const cs = e.target.closest("[data-conseguimos]");
  if (cs && (await conseguimosUno(estado.avisos.find((x) => x.id === cs.dataset.conseguimos), cs))) await cargar();
});

/* ---------------- Publicar ---------------- */
async function abrirFormulario({ falta = false } = {}) {
  const perfil = await obtenerPerfil().catch(() => null);
  if (!perfil) return pedirCuenta(falta);
  const hoy = hoyAR();
  const dias = Array.from({ length: DIAS }, (_, i) => sumarDias(hoy, i));
  const st = { posicion: falta ? "cualquiera" : "", busca: falta ? "falta" : "pareja", faltan: 1 };
  const guardado = (() => { try { return JSON.parse(localStorage.getItem("rp-disp-datos")) || {}; } catch { return {}; } })();
  const miNombre = `${perfil.apellido || ""} ${perfil.nombre || ""}`.trim() || guardado.nombre || "";
  const miCelular = perfil.celular || guardado.celular;
  const m = modal({
    titulo: falta ? "Nos falta uno" : "Quiero jugar",
    contenido: `<form id="f-disp" class="form" novalidate>
      <p class="texto-suave" style="margin-top:0" data-intro>${falta ? "Publicá tu partido: día, hora y cuántos faltan. Los que quieran sumarse te escriben por WhatsApp." : "Contá cuándo podés jugar. Te ven los demás jugadores y te escriben por WhatsApp para armar el partido."}</p>
      <div class="campo"><label for="d-nombre">Apellido y nombre</label><input id="d-nombre" name="nombre" maxlength="60" autocomplete="name" required value="${escapar(miNombre)}" placeholder="Ej. Pérez Juan"></div>
      <div class="campo"><label for="d-cel">WhatsApp</label><input id="d-cel" name="celular" inputmode="tel" autocomplete="tel" required value="${escapar(miCelular ? celularLegible(miCelular) : "")}" placeholder="Ej. 345 545-4907"><small class="texto-suave">Con código de área, sin 0 ni 15.</small></div>
      <div class="campo"><label for="d-dia">Día</label><select id="d-dia" name="fecha">${dias.map((f, i) => `<option value="${f}" ${f === (estado.dia || hoy) ? "selected" : ""}>${i === 0 ? "Hoy · " : i === 1 ? "Mañana · " : ""}${escapar(etiquetaDia(f, true))}</option>`).join("")}</select></div>
      <div class="campo" data-solo-falta><label>¿Cuántos les faltan?</label><div class="segmentado" id="d-faltan">${[1, 2, 3].map((n) => `<button type="button" data-faltan="${n}" aria-pressed="${n === 1}">${n === 1 ? "Falta 1" : `Faltan ${n}`}</button>`).join("")}</div></div>
      <div class="form-fila">
        <div class="campo"><label for="d-desde" data-et-desde>Desde</label><select id="d-desde" name="desde">${horas(APERTURA, CIERRE - 60).map((h) => `<option value="${h}" ${h === 1080 ? "selected" : ""}>${textoHora(h)}</option>`).join("")}</select></div>
        <div class="campo" data-solo-falta><label for="d-dur">Duración</label><select id="d-dur" name="duracion"><option value="60">1 h</option><option value="90" selected>1:30 h</option><option value="120">2 h</option></select></div>
        <div class="campo" data-solo-rango><label for="d-hasta">Hasta</label><select id="d-hasta" name="hasta">${horas(APERTURA + 60, CIERRE).map((h) => `<option value="${h}" ${h === 1260 ? "selected" : ""}>${textoHora(h)}</option>`).join("")}</select></div>
      </div>
      <div class="campo"><label for="d-cat">Categoría</label><select id="d-cat" name="categoria" required><option value="">Elegí tu categoría</option>${CATEGORIAS_DISPONIBLES.map((c) => `<option value="${c}" ${c === guardado.categoria ? "selected" : ""}>${escapar(nombreCategoria(c))}</option>`).join("")}</select></div>
      <div class="campo"><label>Posición</label><div class="segmentado" id="d-pos">${Object.entries(POSICIONES).map(([k, v]) => `<button type="button" data-pos="${k}" aria-pressed="false">${v}</button>`).join("")}</div></div>
      <div class="campo"><label>¿Qué buscás?</label><div class="disp-busca" id="d-busca">${Object.entries(BUSCA).map(([k, v]) => `<button type="button" data-busca="${k}" aria-pressed="${k === st.busca}">${v.largo}</button>`).join("")}</div></div>
      <label class="disp-acepto" data-solo-falta><input type="checkbox" name="con_turno"> <span>Ya tenemos la cancha reservada</span></label>
      <div class="campo"><label for="d-nota">Algo más (opcional)</label><input id="d-nota" name="nota" maxlength="140" placeholder="Ej. Juego hace 1 año, me adapto a cualquier horario"></div>
      <label class="disp-acepto"><input type="checkbox" name="acepto" required> <span>Acepto que <strong>mi nombre y mi WhatsApp se vean públicamente</strong> en esta sección hasta que pase el horario. Lo puedo borrar antes cuando quiera.</span></label>
      <button class="btn btn--primario btn--bloque" type="submit">Publicar mi aviso</button>
    </form>`,
  });
  const f = m.nodo.querySelector("#f-disp");
  if (guardado.posicion) { st.posicion = guardado.posicion; f.querySelector(`[data-pos="${guardado.posicion}"]`)?.setAttribute("aria-pressed", "true"); }
  f.querySelector("#d-pos").onclick = (e) => {
    const b = e.target.closest("[data-pos]"); if (!b) return;
    st.posicion = b.dataset.pos;
    f.querySelectorAll("[data-pos]").forEach((x) => x.setAttribute("aria-pressed", x === b));
  };
  // "Falta uno": hora del partido + duración + cuántos faltan (en vez de un rango).
  const modoFalta = () => {
    const es = st.busca === "falta";
    f.querySelectorAll("[data-solo-falta]").forEach((n) => { n.hidden = !es; });
    f.querySelectorAll("[data-solo-rango]").forEach((n) => { n.hidden = es; });
    f.querySelector("[data-et-desde]").textContent = es ? "Hora del partido" : "Desde";
    m.nodo.closest("dialog")?.querySelector("h3")?.replaceChildren(document.createTextNode(es ? "Nos falta uno" : "Quiero jugar"));
  };
  f.querySelector("#d-busca").onclick = (e) => {
    const b = e.target.closest("[data-busca]"); if (!b) return;
    st.busca = b.dataset.busca;
    f.querySelectorAll("[data-busca]").forEach((x) => x.setAttribute("aria-pressed", x === b));
    modoFalta();
  };
  f.querySelector("#d-faltan").onclick = (e) => {
    const b = e.target.closest("[data-faltan]"); if (!b) return;
    st.faltan = Number(b.dataset.faltan);
    f.querySelectorAll("[data-faltan]").forEach((x) => x.setAttribute("aria-pressed", x === b));
  };
  modoFalta();
  // Viene de "Me falta uno" en Mi cuenta: día, hora y duración del turno ya cargados.
  if (falta && params.get("hora")) {
    if (params.get("fecha")) f.fecha.value = params.get("fecha");
    f.desde.value = params.get("hora");
    if (params.get("dur")) f.duracion.value = params.get("dur");
    if (params.get("turno")) f.con_turno.checked = true;
  }
  f.desde.onchange = () => { if (Number(f.hasta.value) < Number(f.desde.value) + 60) f.hasta.value = String(Math.min(CIERRE, Number(f.desde.value) + 120)); };
  f.onsubmit = (e) => {
    e.preventDefault();
    const nombre = f.nombre.value.trim().replace(/\s+/g, " ");
    const celular = normalizarCelular(f.celular.value);
    const desde = Number(f.desde.value);
    const hasta = st.busca === "falta" ? Math.min(CIERRE, desde + Number(f.duracion.value)) : Number(f.hasta.value);
    if (nombre.length < 2) return toast("Poné tu nombre.", "error");
    if (!celular) return toast("Revisá el WhatsApp: código de área + número (ej. 345 545-4907).", "error");
    if (hasta - desde < 60) return toast("El rango tiene que ser de al menos 1 hora.", "error");
    if (!f.categoria.value) return toast("Elegí tu categoría.", "error");
    if (!st.posicion) return toast("Elegí tu posición.", "error");
    if (!f.acepto.checked) return toast("Para publicar tenés que aceptar que se vea tu WhatsApp.", "error");
    conBoton(e.submitter, async () => {
      const datos = { nombre, celular, fecha: f.fecha.value, desde, hasta, categoria: f.categoria.value, posicion: st.posicion, busca: st.busca, nota: f.nota.value.trim(), faltan: st.faltan, con_turno: f.con_turno.checked };
      await publicarDisponible(datos);
      localStorage.setItem("rp-disp-datos", JSON.stringify({ nombre, celular, categoria: datos.categoria, posicion: datos.posicion }));
      m.cerrar();
      estado.dia = datos.fecha;
      await cargar();
      avisoPublicado();
    });
  };
  setTimeout(() => f.nombre.focus(), 40);
}

/** Para publicar hace falta la cuenta: así el aviso es suyo y lo borra cuando quiera. */
function pedirCuenta(falta) {
  // Después de ingresar vuelve acá con el formulario abierto (y el turno cargado, si venía de Mi cuenta).
  const p = new URLSearchParams(falta ? { falta: "1" } : { quiero: "1" });
  if (falta) for (const k of ["fecha", "hora", "dur", "turno"]) if (params.get(k)) p.set(k, params.get(k));
  modal({
    titulo: falta ? "Nos falta uno" : "Quiero jugar",
    contenido: `<p>Para publicar, <strong>ingresá con tu cuenta</strong>. Así el aviso queda a tu nombre y lo borrás cuando quieras, desde cualquier celular o compu.</p>
      <p class="texto-suave">Podés entrar con Google en un toque. Si no tenés cuenta, la creás ahí mismo.</p>
      <a class="btn btn--primario btn--bloque" href="login.html?volver=${encodeURIComponent(`disponibles.html?${p}`)}">Ingresar o crear cuenta</a>`,
  });
}

function avisoPublicado() {
  modal({
    titulo: "¡Listo, ya estás en la lista!",
    contenido: `<p>Los jugadores que busquen ese horario te van a ver y te escriben por WhatsApp. Cuando arreglen, <strong>reserven la cancha</strong> desde Turnos.</p>
      <p class="texto-suave">¿Ya conseguiste? Borrá tu aviso cuando quieras desde acá, desde Inicio o desde Mi cuenta. Si no, se borra solo cuando pasa el horario.</p>
      <div class="evento-acciones"><a class="btn btn--primario btn--chico" href="turnos.html">🎾 Ir a Turnos</a></div>`,
  });
}

/* Avisos viejos, publicados sin cuenta: el link que guardaron sigue sirviendo. */
async function borrarConCodigo(idInicial = "", codigoInicial = "") {
  const m = modal({
    titulo: "Borrar mi aviso",
    contenido: `<form id="f-borrar" class="form">
      <div class="campo"><label for="b-aviso">Tu aviso</label><select id="b-aviso" name="id" required><option value="">Elegí tu aviso</option>${estado.avisos.map((a) => `<option value="${a.id}" ${a.id === idInicial ? "selected" : ""}>${escapar(a.nombre)} · ${escapar(diaTexto(a.fecha))} ${minutosAHora(a.desde % 1440)} a ${minutosAHora(a.hasta % 1440)}</option>`).join("")}</select></div>
      <div class="campo"><label for="b-cod">Código</label><input id="b-cod" name="codigo" maxlength="6" autocomplete="off" style="text-transform:uppercase;letter-spacing:.2em" value="${escapar(codigoInicial)}" required></div>
      <button class="btn btn--peligro btn--bloque" type="submit">Borrar aviso</button></form>`,
  });
  const f = m.nodo.querySelector("#f-borrar");
  f.onsubmit = (e) => {
    e.preventDefault();
    if (!f.id.value || !f.codigo.value.trim()) return toast("Elegí el aviso y poné el código.", "error");
    conBoton(e.submitter, async () => {
      await borrarAviso(f.id.value, f.codigo.value.trim().toUpperCase());
      m.cerrar();
      toast("Listo, borramos tu aviso.");
      await cargar();
    });
  };
}

$("#btn-quiero-jugar").onclick = () => abrirFormulario();
$("#btn-falta-uno").onclick = () => abrirFormulario({ falta: true });
$("#btn-compartir-disp").onclick = () => import("../componentes/compartirDisponibles.js").then((m) => m.abrirCompartirDisponibles());

async function cargar() {
  const cont = $("#disp-lista");
  if (!estado.avisos.length) cargando(cont, "Buscando jugadores…");
  try {
    const [avisos, mios] = await Promise.all([listarDisponibles(), listarMisAvisos()]);
    estado.avisos = avisos;
    estado.mios = new Set([...mios.map((a) => a.id), ...Object.keys(avisosConCodigo())]);
    if (estado.dia && estado.dia < hoyAR()) estado.dia = "";
    pintarFiltros();
    pintarLista();
  } catch (e) {
    cartelError(cont, e, { titulo: "No pudimos cargar los jugadores", reintentar: cargar });
  }
}

await cargar();
if (params.get("borrar")) {
  const id = params.get("borrar"), c = params.get("c") || "";
  history.replaceState(null, "", location.pathname);
  if (estado.avisos.some((a) => a.id === id)) borrarConCodigo(id, c);
  else toast("Ese aviso ya no está (se borró o ya pasó el horario).");
} else if (params.get("quiero") !== null) {
  abrirFormulario();
} else if (params.get("falta") !== null) {
  abrirFormulario({ falta: true });
}
