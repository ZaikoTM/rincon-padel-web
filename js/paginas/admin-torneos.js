/**
 * Panel de torneos: crear/editar, inscripciones, zonas, fixture, resultados y llave.
 */
import { montarLayout } from "../nav.js";
import { requerirSesion, celularLegible, normalizarCelular } from "../auth.js";
import * as S from "../servicios/torneos.js";
import { ESTADOS_TORNEO, etiquetaTorneo, rangoFechas } from "../componentes/tarjetaTorneo.js";
import { dibujarLlave } from "../componentes/llave.js";
import { resultadoTexto, FORMATOS_PARTIDO, formatoPartido, formatoDePartido } from "../padel/resultados.js";
import { subirImagen } from "../servicios/archivos.js";
import { abrirGaleria } from "../componentes/galeria.js";
import { fechaHoraTexto } from "../padel/mensajes.js";
import { hoyAR, sumarDias, formatoPesos } from "../padel/tiempo.js";
import { torneoTerminado } from "../padel/vigencia.js";
import { $, $$, escapar, modal, conBoton, toast, confirmar, cargando, datosFormulario } from "../ui.js";
import { planilla as pintarPlanilla } from "./admin-planilla.js";
import { nuevaEnTorneo } from "../componentes/cuentaConsumo.js";
import { abrirCancelarEvento, abrirMotivoEvento, deshacerEvento, htmlCancelado } from "../componentes/cancelarEvento.js";
import { cancelacionDeTorneo, objetivoDeTorneo } from "../servicios/cancelarEventos.js";
import { elegirResultado } from "../componentes/selectorResultado.js";

montarLayout();
const raiz = $("#admin-torneos");
const ctx = { torneo: null, insc: [], zonas: [], partidos: [], categoria: null, seccion: "inscripciones" };

(async function iniciar() {
  if (!(await requerirSesion({ admin: true }))) return;
  const id = new URLSearchParams(location.search).get("id");
  if (id) abrirTorneo(id);
  else lista();
})();

/* ---------------- Lista ---------------- */
async function lista() {
  history.replaceState(null, "", "admin-torneos.html");
  cargando(raiz);
  const torneos = (await S.listarTorneos({ incluirBorradores: true })).reverse();
  raiz.innerHTML = `<div class="acciones-fila" style="justify-content:flex-start;margin:0 0 14px"><button class="btn btn--primario" id="nuevo">+ Nuevo torneo</button></div>
    <div class="lista">${torneos.length ? torneos.map((t) => `<div class="item"><div class="item__principal"><span class="item__titulo">${escapar(t.nombre)}</span>
      <span class="item__sub">${rangoFechas(t)} · ${t.categorias.join(", ")}</span></div>
      <div class="item__acciones"><span class="estado estado--${etiquetaTorneo(t).estado}">${etiquetaTorneo(t).texto}</span><button class="btn btn--secundario btn--chico" data-abrir="${t.id}">Gestionar</button></div></div>`).join("") : `<div class="tarjeta vacio">Todavía no hay torneos.</div>`}</div>`;
  $("#nuevo").onclick = () => formTorneo();
  raiz.onclick = (e) => { const b = e.target.closest("[data-abrir]"); if (b) abrirTorneo(b.dataset.abrir); };
}

function formTorneo(t = null) {
  const hoy = hoyAR();
  const cierreLocal = t?.cierre_inscripcion ? new Date(new Date(t.cierre_inscripcion).getTime() - 3 * 3600000).toISOString().slice(0, 16) : "";
  const m = modal({
    titulo: t ? "Editar torneo" : "Nuevo torneo",
    contenido: `<form class="form" id="f-torneo">
      <div class="campo"><label>Nombre</label><input name="nombre" required value="${escapar(t?.nombre || "")}" placeholder="Ej. Open de Verano"></div>
      <div class="fila-2">
        <div class="campo"><label>Desde</label><input type="date" name="fecha_inicio" required value="${t?.fecha_inicio || sumarDias(hoy, 14)}"></div>
        <div class="campo"><label>Hasta</label><input type="date" name="fecha_fin" required value="${t?.fecha_fin || sumarDias(hoy, 16)}"></div>
      </div>
      <div class="campo"><label>Categorías (separadas por coma)</label><input name="categorias" required value="${escapar((t?.categorias || ["7C", "6C", "7D"]).join(", "))}"></div>
      <div class="fila-2">
        <div class="campo"><label>Inscripción por jugador ($)</label><input type="number" name="precio_inscripcion" min="0" step="1000" value="${t?.precio_inscripcion ?? 15000}"></div>
        <div class="campo"><label>Cupo por categoría (parejas)</label><input type="number" name="limite_parejas" min="0" step="1" value="${t?.limite_parejas || ""}" placeholder="Sin límite"></div>
      </div>
      <fieldset class="campo campo-sena"><legend>Seña de inscripción (opcional)</legend>
        <div class="fila-2">
          <div class="campo"><label>¿Pide seña?</label><select name="sena_modo">
            <option value="">No, sin seña</option>
            ${Object.entries(S.MODOS_SENA).map(([k, v]) => `<option value="${k}" ${t?.sena_modo === k ? "selected" : ""}>${v}</option>`).join("")}</select></div>
          <div class="campo" data-sena-valor><label data-sena-etiqueta>Valor</label><input type="number" name="sena_valor" min="0" step="500" value="${Number(t?.sena_valor) || ""}"></div>
        </div>
        <small class="texto-suave" data-sena-texto></small>
      </fieldset>
      <div class="fila-2">
        <div class="campo"><label>Cierre de inscripción</label><input type="datetime-local" name="cierre_local" value="${cierreLocal}"></div>
        <div class="campo"><label>Estado</label><select name="estado">${Object.entries(ESTADOS_TORNEO).map(([k, v]) => `<option value="${k}" ${(t?.estado || "borrador") === k ? "selected" : ""}>${v}</option>`).join("")}</select></div>
      </div>
      <div class="campo"><label>Formato de partido</label><select name="formato_partido">${Object.entries(FORMATOS_PARTIDO).map(([k, f]) => `<option value="${k}" ${(t?.formato_partido || "tradicional") === k ? "selected" : ""}>${f.nombre}</option>`).join("")}</select></div>
      <div class="fila-2">
        <div class="campo"><label>Zonas de 4</label><select name="formato_zonas">
          <option value="gp" ${(t?.formato_zonas || "gp") === "gp" ? "selected" : ""}>Ganadores vs ganadores / perdedores vs perdedores</option>
          <option value="todos" ${t?.formato_zonas === "todos" ? "selected" : ""}>Todos contra todos</option></select></div>
        <div class="campo"><label>Duración partido (min)</label><input type="number" name="duracion_partido_min" min="10" max="240" step="1" value="${t?.duracion_partido_min || 75}"></div>
      </div>
      <label style="display:flex;gap:8px;align-items:center"><input type="checkbox" name="ventaja_primero" ${t?.ventaja_primero === false ? "" : "checked"}> El 1º de cada zona de 4 arranca la llave una ronda más adelante</label>
      <div class="campo"><label>Flyer del torneo</label>
        <div class="flyer-previa" id="flyer-previa">${t?.afiche_url ? `<img src="${escapar(t.afiche_url)}" alt="Flyer">` : `<span class="texto-suave">Sin flyer</span>`}</div>
        <input type="file" name="flyer" accept="image/*,.heic,.heif">
        ${t?.afiche_url ? `<label style="display:flex;gap:8px;align-items:center;font-size:.85rem"><input type="checkbox" name="quitar_flyer"> Quitar flyer</label>` : ""}
      </div>
      <div class="campo"><label>Descripción, premios, reglas</label><textarea name="descripcion" rows="4">${escapar(t?.descripcion || "")}</textarea></div>
      <button class="btn btn--primario btn--bloque" type="submit">Guardar</button></form>`,
  });
  const f = m.nodo.querySelector("#f-torneo");
  const pintarSena = () => {
    const modo = f.sena_modo.value;
    f.querySelector("[data-sena-valor]").hidden = !modo || modo === "completa";
    f.querySelector("[data-sena-etiqueta]").textContent = modo === "porcentaje" ? "Porcentaje (%)" : "Monto por jugador ($)";
    const sena = S.senaPorJugador({ sena_modo: modo || null, sena_valor: f.sena_valor.value, precio_inscripcion: f.precio_inscripcion.value });
    f.querySelector("[data-sena-texto]").textContent = modo
      ? `Seña ${formatoPesos(sena)} por jugador. Si se dan de baja antes del cierre se devuelve; después del cierre no. Se cobra a mano y se anota en la Planilla.`
      : "Sin seña: como siempre.";
    if (modo && !f.cierre_local.value) f.querySelector("[data-sena-texto]").textContent += " ⚠️ Poné un cierre de inscripción: es lo que define si la baja es tardía.";
  };
  for (const n of ["sena_modo", "sena_valor", "precio_inscripcion", "cierre_local"]) f[n].addEventListener("input", pintarSena);
  pintarSena();
  let flyerListo = null; // la foto ya convertida (HEIC del iPhone → JPEG) para no convertirla dos veces
  f.flyer.onchange = async () => {
    const a = f.flyer.files[0];
    flyerListo = null;
    if (!a) return;
    try {
      const { asegurarCompatible } = await import("../servicios/archivos.js");
      flyerListo = await asegurarCompatible(a);
      $("#flyer-previa").innerHTML = `<img src="${URL.createObjectURL(flyerListo)}" alt="Flyer">`;
    } catch (err) { toast(err.message, "error"); }
  };
  f.onsubmit = (e) => {
    e.preventDefault();
    const d = datosFormulario(f);
    conBoton(e.submitter, async () => {
      let afiche_url = d.quitar_flyer ? "" : t?.afiche_url || "";
      if (f.flyer.files[0]) afiche_url = await subirImagen(flyerListo || f.flyer.files[0], "flyers", { maximo: 1400 });
      const cierre_inscripcion = d.cierre_local ? new Date(d.cierre_local + ":00-03:00").toISOString() : null;
      delete d.flyer; delete d.quitar_flyer; delete d.cierre_local;
      // Sin seña y sin la columna todavía (migración sin correr): no se manda, así no falla.
      if (!d.sena_modo && !(t && "sena_modo" in t)) { delete d.sena_modo; delete d.sena_valor; }
      const g = await S.guardarTorneo({ ...(t || {}), ...d, afiche_url, cierre_inscripcion, ventaja_primero: !!d.ventaja_primero });
      m.cerrar();
      toast("Torneo guardado.");
      abrirTorneo(g.id);
    });
  };
}

/* ---------------- Abrir / cerrar inscripciones con un toque ---------------- */
const inscripcionAbierta = (t) => t.estado === "inscripcion" && !(t.cierre_inscripcion && new Date(t.cierre_inscripcion) <= new Date());
function botonInscripcion(t) {
  if (torneoTerminado(t) || ["en_curso", "cancelado"].includes(t.estado)) return "";
  if (inscripcionAbierta(t)) return `<button class="btn btn--primario btn--chico" id="btn-inscripcion" data-accion="cerrar">🔒 Cerrar inscripciones</button>`;
  return `<button class="btn btn--secundario btn--chico" id="btn-inscripcion" data-accion="abrir">🔓 ${t.estado === "borrador" ? "Abrir" : "Reabrir"} inscripciones</button>`;
}
async function cambiarInscripcion(t, boton) {
  const cerrar = boton.dataset.accion === "cerrar";
  const texto = cerrar
    ? `¿Cerrar las inscripciones de "${t.nombre}" ahora? Nadie más se va a poder inscribir desde la web (vos sí podés agregar parejas).${S.pideSena(t) ? " Desde este momento, las bajas pierden la seña." : ""}`
    : `¿${t.estado === "borrador" ? "Abrir" : "Reabrir"} las inscripciones de "${t.nombre}"? Se van a poder inscribir desde la web hasta que las cierres${t.estado === "borrador" ? " (el torneo pasa a estar publicado)" : ""}.`;
  if (!(await confirmar(texto, { si: cerrar ? "Cerrar inscripciones" : "Abrir inscripciones" }))) return;
  await conBoton(boton, async () => {
    const cambios = cerrar ? { cierre_inscripcion: new Date().toISOString() } : { estado: "inscripcion", cierre_inscripcion: null };
    ctx.torneo = { ...t, ...(await S.actualizarTorneo(t.id, cambios)) };
    toast(cerrar ? "Inscripciones cerradas." : "Inscripciones abiertas.");
    pintarTorneo();
  });
}

/* ---------------- Torneo ---------------- */
async function abrirTorneo(id) {
  history.replaceState(null, "", `admin-torneos.html?id=${id}`);
  cargando(raiz);
  ctx.torneo = await S.obtenerTorneoPorId(id);
  if (!ctx.torneo) return lista();
  if (!ctx.categoria || !ctx.torneo.categorias.includes(ctx.categoria)) ctx.categoria = ctx.torneo.categorias[0];
  await recargar();
  pintarTorneo();
}

async function recargar() {
  const t = ctx.torneo;
  [ctx.insc, ctx.zonas, ctx.partidos, ctx.espera, ctx.bajas, ctx.baja] = await Promise.all([S.listarInscripcionesAdmin(t.id), S.listarZonas(t.id), S.listarPartidos(t.id),
    t.limite_parejas ? S.listarEsperaAdmin(t.id) : [], S.listarBajas(t.id),
    t.estado === "cancelado" ? cancelacionDeTorneo(t.id).catch(() => null) : null]);
  // Lugares "2º Zona A" de la llave: si la zona ya terminó, se completan con la pareja.
  const cambios = await S.resolverOrigenesLlave(t.id, ctx.zonas, ctx.partidos).catch(() => 0);
  if (cambios) ctx.partidos = await S.listarPartidos(t.id);
}

const nombre = (id) => (id ? S.nombrePareja(ctx.insc.find((i) => i.id === id)) || "Pareja" : "A definir");

/** Un torneo que ya se jugó no se cancela; si pasó la fecha sin ningún resultado (llovió y se anota después), sí. */
const sePuedeCancelar = (t) => !["cancelado", "finalizado"].includes(t.estado) && (!torneoTerminado(t) || !ctx.partidos.some((p) => p.sets?.length));

function pintarTorneo() {
  const t = ctx.torneo, cancelado = t.estado === "cancelado";
  const secciones = [["inscripciones", "Inscripciones"], ["zonas", "Zonas"], ["fixture", "Horarios"], ["resultados", "Resultados"], ["llave", "Llave"], ["planilla", "💰 Planilla"]];
  raiz.innerHTML = `
    <div class="tarjeta" style="display:grid;gap:8px;margin-bottom:14px">
      <div style="display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap;align-items:center">
        <div><h2 style="margin:0">${escapar(t.nombre)}</h2><div class="texto-suave">${rangoFechas(t)} · <span class="estado estado--${etiquetaTorneo(t).estado}">${etiquetaTorneo(t).texto}</span></div>
          <div class="texto-suave" style="font-size:.85rem">${escapar((FORMATOS_PARTIDO[t.formato_partido] || FORMATOS_PARTIDO.tradicional).nombre)} · Zonas de 4: ${t.formato_zonas === "todos" ? "todos contra todos" : "ganadores/perdedores"}${t.limite_parejas ? ` · Cupo ${t.limite_parejas} por categoría` : ""}${t.cierre_inscripcion ? ` · Cierra ${escapar(fechaHoraTexto(t.cierre_inscripcion))}` : ""}</div></div>
        <div class="chips"><button class="btn btn--fantasma btn--chico" id="volver">← Torneos</button><button class="btn btn--secundario btn--chico" id="cantina">🍺 Anotar consumo</button>${botonInscripcion(t)}${cancelado ? "" : `<button class="btn btn--fantasma btn--chico" id="editar">Editar</button>`}${sePuedeCancelar(t) ? `<button class="btn btn--fantasma btn--chico" id="cancelar-torneo">Cancelar torneo</button>` : ""}<button class="btn btn--fantasma btn--chico btn--peligro-suave" id="eliminar-torneo">Eliminar</button><a class="btn btn--secundario btn--chico" href="torneo.html?t=${encodeURIComponent(t.slug)}" target="_blank">Ver página</a><a class="btn btn--primario btn--chico" href="compartir.html?t=${encodeURIComponent(t.slug)}&cat=${encodeURIComponent(ctx.categoria || "")}">📤 Compartir</a></div>
      </div>
      ${cancelado ? `<div class="aviso aviso--info"><div style="display:grid;gap:8px"><span><strong>Torneo cancelado.</strong> ${ctx.baja ? `${htmlCancelado(ctx.baja)}.` : ""} No se ve en Próximos torneos y sus horarios quedaron libres. Los inscriptos, pagos y resultados siguen acá.</span>
        <span class="acciones-fila" style="justify-content:flex-start">${ctx.baja ? `<button class="btn btn--secundario btn--chico" id="ce-motivo">Cambiar motivo</button><button class="btn btn--primario btn--chico" id="ce-deshacer">Deshacer: sí se juega</button>` : ""}</span></div></div>` : ""}
    </div>
    <div class="subpestanas" id="sel-cat">${t.categorias.map((c) => `<button data-cat="${escapar(c)}" aria-selected="${c === ctx.categoria}">${escapar(c)} (${ctx.insc.filter((i) => i.categoria === c).length})</button>`).join("")}</div>
    <div class="subpestanas" id="sel-sec">${secciones.map(([k, v]) => `<button data-sec="${k}" aria-selected="${k === ctx.seccion}">${v}</button>`).join("")}</div>
    <div id="seccion"></div>`;
  $("#volver").onclick = lista;
  $("#cantina").onclick = () => nuevaEnTorneo({ torneo: { id: t.id, nombre: t.nombre }, alCambiar: () => {} });
  $("#editar")?.addEventListener("click", () => formTorneo(t));
  const reabrir = () => abrirTorneo(t.id);
  $("#cancelar-torneo")?.addEventListener("click", (e) => conBoton(e.currentTarget, async () => abrirCancelarEvento({ ...(await objetivoDeTorneo(t)), entero: true }, reabrir)));
  $("#ce-motivo")?.addEventListener("click", () => abrirMotivoEvento(ctx.baja, reabrir));
  $("#ce-deshacer")?.addEventListener("click", (e) => deshacerEvento(e.currentTarget, ctx.baja, reabrir));
  $("#btn-inscripcion")?.addEventListener("click", (e) => cambiarInscripcion(t, e.currentTarget));
  $("#eliminar-torneo").onclick = async (e) => {
    if (!(await confirmar(`¿Eliminar "${t.nombre}"? Se borran sus inscripciones, zonas, partidos, resultados y los bloqueos de cancha. No se puede deshacer.`, { peligro: true, si: "Eliminar torneo" }))) return;
    conBoton($("#eliminar-torneo"), async () => { await S.eliminarTorneoCompleto(t); toast("Torneo eliminado."); ctx.torneo = null; lista(); });
  };
  $("#sel-cat").onclick = (e) => { const b = e.target.closest("[data-cat]"); if (b) { ctx.categoria = b.dataset.cat; pintarTorneo(); } };
  $("#sel-sec").onclick = (e) => { const b = e.target.closest("[data-sec]"); if (b) { ctx.seccion = b.dataset.sec; pintarTorneo(); } };
  ({ inscripciones, zonas, fixture, resultados, llave, planilla: () => pintarPlanilla($("#seccion"), ctx) })[ctx.seccion]();
}

async function refrescar(msg) {
  await recargar();
  if (msg) toast(msg);
  pintarTorneo();
}

/* ---------------- Inscripciones ---------------- */
function inscripciones() {
  const lista = ctx.insc.filter((i) => i.categoria === ctx.categoria);
  const conf = lista.filter((i) => i.pago_confirmado).length;
  const cupo = ctx.torneo.limite_parejas;
  $("#seccion").innerHTML = `
    <div class="seccion__titulo"><h3 style="margin:0">${lista.length}${cupo ? `/${cupo}` : ""} parejas · ${conf} confirmadas · ${lista.length - conf} por confirmar</h3><button class="btn btn--primario btn--chico" id="agregar">+ Agregar pareja</button></div>
    <p class="texto-suave" style="margin-top:0;font-size:.9rem">Los jugadores se inscriben desde la web y quedan <strong>pendientes</strong>. Confirmalas cuando paguen: solo las confirmadas entran en el sorteo de zonas.</p>
    <div class="lista">${lista.map((i) => `<div class="item"><div class="item__principal">
      <span class="item__titulo">${escapar(S.nombrePareja(i))}</span>
      <span class="item__sub">${i.celular1 || i.celular2 ? `<span title="Los celulares solo los ve el admin" aria-label="Solo admin">🔒 </span>` : ""}${i.celular1 ? `<a href="https://wa.me/${escapar(i.celular1)}" target="_blank" rel="noopener">${celularLegible(i.celular1)}</a>` : ""}${i.celular2 ? ` · <a href="https://wa.me/${escapar(i.celular2)}" target="_blank" rel="noopener">${celularLegible(i.celular2)}</a>` : ""}${i.disponibilidad ? ` · 🕒 ${escapar(i.disponibilidad)}` : ""}</span></div>
      <div class="item__acciones">
        <button class="btn ${i.pago_confirmado ? "btn--secundario" : "btn--primario"} btn--chico" data-pago="${i.id}">${i.pago_confirmado ? "Confirmada ✔" : "Confirmar"}</button>
        <button class="btn btn--fantasma btn--chico" data-editar-insc="${i.id}">Editar</button>
        <button class="btn btn--fantasma btn--chico btn--peligro-suave" data-borrar="${i.id}">Dar de baja</button></div></div>`).join("") || `<div class="tarjeta vacio">Sin inscriptos en ${escapar(ctx.categoria)}.</div>`}</div>
    ${htmlEsperaAdmin()}`;
  $("#agregar").onclick = () => {
    const m = modal({ titulo: `Agregar pareja (${ctx.categoria})`, contenido: `<form class="form" id="f-p">
      <div class="campo"><label>Jugador 1</label><input name="jugador1" required></div><div class="campo"><label>Celular 1</label><input name="celular1" type="tel"></div>
      <div class="campo"><label>Jugador 2</label><input name="jugador2" required></div><div class="campo"><label>Celular 2</label><input name="celular2" type="tel"></div>
      <label style="display:flex;gap:8px;align-items:center"><input type="checkbox" name="pago" checked> Inscripción confirmada</label>
      <button class="btn btn--primario btn--bloque" type="submit">Agregar</button></form>` });
    const f = m.nodo.querySelector("#f-p");
    f.onsubmit = (e) => {
      e.preventDefault();
      const d = datosFormulario(f);
      conBoton(e.submitter, async () => {
        const insc = await S.inscribir({ comoAdmin: true, torneo: { ...ctx.torneo, estado: "inscripcion" }, categoria: ctx.categoria, jugador1: d.jugador1, celular1: normalizarCelular(d.celular1), jugador2: d.jugador2, celular2: normalizarCelular(d.celular2) });
        if (d.pago) await S.actualizarInscripcion(insc.id, { pago_confirmado: true });
        m.cerrar();
        refrescar("Pareja agregada.");
      });
    };
  };
  $("#seccion").onclick = async (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    if (b.dataset.pago) {
      const i = ctx.insc.find((x) => x.id === b.dataset.pago);
      await conBoton(b, () => S.actualizarInscripcion(i.id, { pago_confirmado: !i.pago_confirmado }));
      refrescar();
    } else if (b.dataset.quitarEspera) {
      if (!(await confirmar("¿Sacar a esta pareja de la lista de espera?", { si: "Sacar" }))) return;
      await conBoton(b, () => S.quitarDeEspera(b.dataset.quitarEspera));
      refrescar("Sacada de la lista de espera.");
    } else if (b.dataset.editarInsc) {
      editarInscripcion(ctx.insc.find((x) => x.id === b.dataset.editarInsc));
    } else if (b.dataset.borrar) {
      const i = ctx.insc.find((x) => x.id === b.dataset.borrar);
      const enZona = ctx.zonas.some((z) => (z.parejas || []).includes(i.id));
      const t = ctx.torneo;
      const tardia = t.cierre_inscripcion && new Date(t.cierre_inscripcion) < new Date();
      const textoSena = S.pideSena(t)
        ? (tardia ? ` Es una baja DESPUÉS del cierre: la seña (${formatoPesos(S.senaPorJugador(t))} por jugador) no se devuelve y queda anotada en la Planilla.` : " Es antes del cierre: si pagaron seña, se devuelve (queda anotado en la Planilla).")
        : "";
      const textoEspera = ctx.espera?.some((e) => e.categoria === i.categoria && e.estado === "esperando") && t.estado === "inscripcion" ? " Entra sola la primera pareja de la lista de espera." : "";
      if (!(await confirmar(`¿Dar de baja a ${S.nombrePareja(i)}?${enZona ? " Ya está en una zona: sus partidos quedan sin rival, conviene volver a sortear o moverla." : ""}${textoSena}${textoEspera}`, { peligro: true, si: "Dar de baja" }))) return;
      await S.borrarInscripcion(i.id);
      refrescar("Pareja dada de baja.");
    }
  };
}

/** Lista de espera de la categoría (con WhatsApp). Las que entraron solas también se muestran. */
function htmlEsperaAdmin() {
  const lista = (ctx.espera || []).filter((e) => e.categoria === ctx.categoria && e.estado !== "cancelada");
  if (!lista.length) return "";
  const esperando = lista.filter((e) => e.estado === "esperando");
  const entraron = lista.filter((e) => e.estado === "inscripta");
  const wsp = (e, txt) => `<a class="btn btn--wsp btn--chico" target="_blank" rel="noopener" href="https://wa.me/${escapar(e.celular1)}?text=${encodeURIComponent(txt)}">WhatsApp</a>`;
  const link = `${location.origin}/torneo.html?t=${encodeURIComponent(ctx.torneo.slug)}`;
  return `<h3 style="margin:18px 0 6px">⏳ Lista de espera (${esperando.length})</h3>
    <p class="texto-suave" style="margin:0 0 8px;font-size:.85rem">Cuando se baja una pareja (o subís el cupo) y la inscripción sigue abierta, entra sola la primera de la lista, pendiente de pago.</p>
    <div class="lista">${esperando.map((e, n) => `<div class="item"><div class="item__principal">
        <span class="item__titulo">${n + 1}. ${escapar(e.jugador1)} y ${escapar(e.jugador2)}</span>
        <span class="item__sub">🔒 ${escapar(celularLegible(e.celular1))}${e.push_endpoint ? " · 🔔 con notificación" : ""}${e.disponibilidad ? ` · 🕒 ${escapar(e.disponibilidad)}` : ""}</span></div>
      <div class="item__acciones">${wsp(e, `¡Hola! Te escribimos de Rincón Pádel por la lista de espera de ${ctx.torneo.nombre} (${e.categoria}).`)}
        <button class="btn btn--fantasma btn--chico" data-quitar-espera="${e.id}">Sacar</button></div></div>`).join("") || `<div class="tarjeta vacio">Nadie esperando.</div>`}
    ${entraron.map((e) => `<div class="item"><div class="item__principal"><span class="item__titulo">✅ ${escapar(e.jugador1)} y ${escapar(e.jugador2)}</span><span class="item__sub">Entró de la lista de espera${e.entro_en ? ` el ${escapar(fechaHoraTexto(e.entro_en))}` : ""}</span></div>
      <div class="item__acciones">${wsp(e, `¡Hola! Te escribimos de Rincón Pádel: se liberó un lugar y ya están inscriptos en ${ctx.torneo.nombre} (${e.categoria}). Para confirmar, aboná la inscripción. ${link}`)}</div></div>`).join("")}</div>`;
}

function editarInscripcion(i) {
  const m = modal({ titulo: "Editar pareja", contenido: `<form class="form" id="f-ei">
    <div class="campo"><label>Jugador 1 (apellido y nombre)</label><input name="jugador1" required autocapitalize="words" value="${escapar(i.jugador1)}"></div>
    <div class="campo"><label>Celular 1</label><input name="celular1" type="tel" inputmode="tel" value="${escapar(celularLegible(i.celular1) || "")}"></div>
    <div class="campo"><label>Jugador 2 (apellido y nombre)</label><input name="jugador2" required autocapitalize="words" value="${escapar(i.jugador2)}"></div>
    <div class="campo"><label>Celular 2</label><input name="celular2" type="tel" inputmode="tel" value="${escapar(celularLegible(i.celular2) || "")}"></div>
    <div class="campo"><label>Categoría</label><select name="categoria">${ctx.torneo.categorias.map((c) => `<option ${c === i.categoria ? "selected" : ""}>${escapar(c)}</option>`).join("")}</select></div>
    <div class="campo"><label>Disponibilidad</label><input name="disponibilidad" value="${escapar(i.disponibilidad || "")}"></div>
    <label style="display:flex;gap:8px;align-items:center"><input type="checkbox" name="pago" ${i.pago_confirmado ? "checked" : ""}> Inscripción confirmada</label>
    <button class="btn btn--primario btn--bloque" type="submit">Guardar cambios</button></form>` });
  const f = m.nodo.querySelector("#f-ei");
  f.onsubmit = (e) => {
    e.preventDefault();
    const d = datosFormulario(f);
    conBoton(e.submitter, async () => {
      await S.actualizarInscripcion(i.id, { jugador1: S.nombrePropio(d.jugador1), jugador2: S.nombrePropio(d.jugador2), celular1: d.celular1 ? normalizarCelular(d.celular1) : null, celular2: d.celular2 ? normalizarCelular(d.celular2) : null, categoria: d.categoria, disponibilidad: d.disponibilidad || "", pago_confirmado: !!d.pago });
      m.cerrar();
      refrescar("Pareja actualizada.");
    });
  };
}


function htmlCrucesPosibles(torneo, zonas, partidos, nombreDe) {
  const { cruces, ronda, siguiente } = S.crucesPosibles(torneo, zonas, partidos);
  if (!cruces.length) return "";
  const lado = (x) => (x ? `<span class="cruce__lado"><b>${escapar(x.etiqueta)}</b>${x.pareja ? `<small>${escapar(nombreDe(x.pareja))}</small>` : ""}</span>` : `<span class="cruce__lado cruce__lado--libre">Pasa directo${siguiente ? " a " + escapar(siguiente.toLowerCase()) : ""}</span>`);
  return `<section class="tarjeta cruces-posibles"><h3>Posibles cruces de ${escapar(ronda.toLowerCase())}</h3>
    <p class="texto-suave" style="margin:0 0 10px;font-size:.85rem">Así se arma la llave según cómo terminen las zonas. Los nombres aparecen cuando cada zona se completa.</p>
    <div class="cruces">${cruces.map((c) => `<div class="cruce">${lado(c.a)}<span class="cruce__vs">vs</span>${lado(c.b)}</div>`).join("")}</div></section>`;
}

/* ---------------- Zonas ---------------- */
function zonas() {
  const t = ctx.torneo;
  const zs = ctx.zonas.filter((z) => z.categoria === ctx.categoria);
  const tablas = S.tablasDeZonas(zs, ctx.partidos);
  const confirmadas = ctx.insc.filter((i) => i.categoria === ctx.categoria && i.pago_confirmado).length;
  $("#seccion").innerHTML = `
    <div class="tarjeta" style="display:grid;gap:10px;margin-bottom:14px">
      <p style="margin:0">Se arman con las <strong>${confirmadas}</strong> parejas confirmadas, en zonas de 4 y de 3 (máximo de zonas de 4).</p>
      <ul class="texto-suave" style="margin:0;padding-left:18px;font-size:.88rem">
        ${t.formato_zonas === "todos"
          ? "<li>Zonas de 4: todos contra todos, pasan 1º y 2º.</li>"
          : `<li>Zonas de 4: 1º vs 4º y 2º vs 3º; después ganadores vs ganadores y perdedores vs perdedores. Pasan 3: el ganador del partido de ganadores${t.ventaja_primero === false ? "" : " (con ventaja: arranca una ronda más adelante)"}, el perdedor de ese partido y el ganador del de perdedores.</li>`}
        <li>Zonas de 3: todos contra todos, pasan 1º y 2º.</li>
      </ul>
      <div class="chips"><button class="btn btn--primario btn--chico" id="armar">${zs.length ? "Volver a sortear zonas" : "🎲 Sortear zonas"}</button><button class="btn btn--secundario btn--chico" id="armar-mano">${zs.length ? "✋ Rearmar a mano" : "✋ Armar a mano"}</button>${zs.length ? `<button class="btn btn--fantasma btn--chico btn--peligro-suave" id="borrar-zonas">Borrar zonas</button>` : ""}</div>
      ${zs.length ? `<p class="texto-suave" style="margin:0;font-size:.85rem">Tocá una pareja para moverla de zona. Con "Editar posiciones" definís a mano quién pasa.</p>` : ""}
    </div>
    ${tablas.map(({ zona, tabla, clasifican, manual, terminada }) => `<div class="tarjeta" style="margin-bottom:10px">
      <div class="seccion__titulo" style="margin-bottom:8px"><h3 style="margin:0">${escapar(zona.nombre)} <span class="chip">${zona.formato === "gp" ? "Ganadores/perdedores" : "Todos contra todos"}</span>${manual ? ' <span class="chip">Posiciones a mano</span>' : ""}</h3>
        <button class="btn btn--fantasma btn--chico" data-posiciones="${zona.id}">Editar posiciones</button></div>
      <div class="lista">${tabla.map((f) => `<button class="item enlace-zona ${f.posicion <= clasifican && terminada ? "item--pasa" : ""}" data-mover="${f.pareja}" data-zona="${zona.id}" style="cursor:pointer;color:inherit;font:inherit;text-align:left">${f.posicion}. ${escapar(nombre(f.pareja))} <span class="texto-suave">PG ${f.pg} · DS ${f.ds} · DG ${f.dg}</span>${f.posicion <= clasifican && terminada ? ` <span class="estado estado--ok">Pasa${f.posicion === 1 && zona.formato === "gp" && t.ventaja_primero !== false ? " con ventaja" : ""}</span>` : ""}</button>`).join("")}</div></div>`).join("")}
    ${zs.length ? htmlCrucesPosibles(t, zs, ctx.partidos, nombre) : ""}`;
  $("#armar").onclick = async (e) => {
    if (zs.length && !(await confirmar("Se borran las zonas y los partidos de esta categoría (con sus resultados y la llave). ¿Seguir?", { peligro: true, si: "Sí, sortear de nuevo" }))) return;
    conBoton($("#armar"), () => previaZonas());
  };
  $("#armar-mano").onclick = async () => {
    if (zs.length && !(await confirmar("Al guardar se reemplazan las zonas y los partidos de esta categoría (con sus resultados y la llave). ¿Seguir?", { peligro: true, si: "Sí, armar a mano" }))) return;
    editorZonas(zs.length ? zs.map((z) => ({ nombre: z.nombre, parejas: [...z.parejas] })) : null);
  };
  $("#borrar-zonas")?.addEventListener("click", async (e) => {
    if (!(await confirmar(`¿Borrar las zonas de ${ctx.categoria}? Se borran también sus partidos, resultados y la llave.`, { peligro: true, si: "Borrar zonas" }))) return;
    conBoton($("#borrar-zonas"), async () => { await S.borrarZonas(ctx.torneo, ctx.categoria); refrescar("Zonas borradas."); });
  });
  $("#seccion").addEventListener("click", (e) => {
    const bp = e.target.closest("[data-posiciones]");
    if (bp) return editarPosiciones(tablas.find((x) => x.zona.id === bp.dataset.posiciones));
    const b = e.target.closest("[data-mover]");
    if (!b) return;
    const origen = zs.find((z) => z.id === b.dataset.zona);
    const otras = zs.filter((z) => z.id !== origen.id);
    const m = modal({ titulo: "Mover pareja", contenido: `<p>${escapar(nombre(b.dataset.mover))}</p><div class="lista">${otras.map((z) => `<button class="btn btn--fantasma" data-destino="${z.id}">A ${escapar(z.nombre)}</button>`).join("")}</div><p class="texto-suave" style="font-size:.85rem">Se regeneran los partidos de las dos zonas.</p>` });
    m.nodo.onclick = async (ev) => {
      const d = ev.target.closest("[data-destino]");
      if (!d) return;
      await S.moverPareja(ctx.torneo, origen, zs.find((z) => z.id === d.dataset.destino), b.dataset.mover);
      m.cerrar();
      refrescar("Pareja movida.");
    };
  });
}

/** Sorteo con vista previa: se puede volver a sortear o ajustar a mano antes de guardar. */
async function previaZonas() {
  editorZonas(await S.sortearZonas(ctx.torneo, ctx.categoria), { sorteo: true });
}

const LETRAS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
/**
 * Editor de zonas: cada pareja confirmada se asigna a una zona con un toque.
 * `inicial` = zonas de partida (sorteo o las actuales); null = arranca vacío para armar a mano.
 */
function editorZonas(inicial, { sorteo = false } = {}) {
  const parejas = ctx.insc.filter((i) => i.categoria === ctx.categoria && i.pago_confirmado).map((i) => i.id);
  if (parejas.length < 2) return toast("Hacen falta al menos 2 parejas confirmadas.", "error");
  const asignacion = new Map(); // pareja → índice de zona
  let cantidad = inicial?.length || Math.max(1, Math.round(parejas.length / 4));
  (inicial || []).forEach((z, i) => z.parejas.forEach((p) => parejas.includes(p) && asignacion.set(p, i)));
  const m = modal({ titulo: `Zonas de ${ctx.categoria}`, contenido: `<div id="ez"></div>` });
  m.nodo.closest("dialog").classList.add("modal--ancho");
  const pintar = () => {
    const zonasArm = Array.from({ length: cantidad }, (_, i) => parejas.filter((p) => asignacion.get(p) === i));
    const sueltas = parejas.filter((p) => !asignacion.has(p) || asignacion.get(p) >= cantidad);
    const chip = (p) => `<div class="ez-pareja"><span>${escapar(nombre(p))}</span>
      <div class="ez-botones" role="group" aria-label="Zona de ${escapar(nombre(p))}">${Array.from({ length: cantidad }, (_, i) => `<button type="button" data-p="${p}" data-z="${i}" aria-pressed="${asignacion.get(p) === i}">${LETRAS[i]}</button>`).join("")}${asignacion.has(p) ? `<button type="button" class="ez-quitar" data-p="${p}" data-z="-1" aria-label="Sacar de la zona">✕</button>` : ""}</div></div>`;
    m.nodo.querySelector("#ez").innerHTML = `
      <p class="texto-suave" style="margin-top:0">${sorteo ? "Este es el sorteo. Podés sortear otra vez o mover parejas tocando la letra de la zona." : "Tocá la letra de la zona para cada pareja."} Zonas de 3 o 4 parejas.</p>
      <div class="ez-herr">
        <span>Zonas:</span>
        <button type="button" class="btn btn--fantasma btn--chico" id="ez-menos" ${cantidad <= 1 ? "disabled" : ""} aria-label="Una zona menos">−</button>
        <b>${cantidad}</b>
        <button type="button" class="btn btn--fantasma btn--chico" id="ez-mas" ${cantidad >= Math.floor(parejas.length / 2) ? "disabled" : ""} aria-label="Una zona más">+</button>
        <span class="ez-herr__sep"></span>
        <button type="button" class="btn btn--secundario btn--chico" id="ez-sortear">🎲 Sortear</button>
        <button type="button" class="btn btn--fantasma btn--chico" id="ez-vaciar">Vaciar</button>
      </div>
      ${sueltas.length ? `<div class="ez-sueltas"><strong>Sin zona (${sueltas.length})</strong>${sueltas.map(chip).join("")}</div>` : ""}
      <div class="ez-zonas">${zonasArm.map((z, i) => `<div class="ez-zona ${z.length && (z.length < 3 || z.length > 4) ? "ez-zona--aviso" : ""}">
        <div class="ez-zona__cab"><strong>Zona ${LETRAS[i]}</strong><span class="chip">${z.length} pareja${z.length === 1 ? "" : "s"}</span></div>
        ${z.map(chip).join("") || `<p class="texto-suave" style="margin:0;font-size:.85rem">Vacía</p>`}
      </div>`).join("")}</div>
      <div class="acciones-fila carga-clases__pie" style="justify-content:flex-end;margin-top:12px">
        <button class="btn btn--fantasma" type="button" id="ez-cancelar">Cancelar</button>
        <button class="btn btn--primario" type="button" id="ez-ok" ${sueltas.length ? "disabled" : ""}>${sueltas.length ? `Faltan ${sueltas.length} parejas` : "Confirmar zonas"}</button></div>`;
  };
  m.nodo.onclick = async (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    if (b.dataset.p) {
      const z = Number(b.dataset.z);
      z < 0 ? asignacion.delete(b.dataset.p) : asignacion.set(b.dataset.p, z);
      return pintar();
    }
    if (b.id === "ez-mas") { cantidad++; return pintar(); }
    if (b.id === "ez-menos") { cantidad--; for (const [p, z] of asignacion) if (z >= cantidad) asignacion.delete(p); return pintar(); }
    if (b.id === "ez-vaciar") { asignacion.clear(); return pintar(); }
    if (b.id === "ez-cancelar") return m.cerrar();
    if (b.id === "ez-sortear") {
      try {
        const zs = await S.sortearZonas(ctx.torneo, ctx.categoria);
        asignacion.clear(); cantidad = zs.length;
        zs.forEach((z, i) => z.parejas.forEach((p) => asignacion.set(p, i)));
        pintar();
      } catch (err) { toast(err.message, "error"); }
      return;
    }
    if (b.id === "ez-ok") {
      const zonasFinal = Array.from({ length: cantidad }, (_, i) => ({ nombre: `Zona ${LETRAS[i]}`, parejas: parejas.filter((p) => asignacion.get(p) === i) })).filter((z) => z.parejas.length);
      if (zonasFinal.some((z) => z.parejas.length < 2)) return toast("Cada zona necesita al menos 2 parejas.", "error");
      if (zonasFinal.some((z) => z.parejas.length > 4) && !(await confirmar("Hay zonas de más de 4 parejas: se juegan todos contra todos. ¿Seguir?", { si: "Seguir" }))) return;
      conBoton(b, async () => {
        const r = await S.guardarZonas(ctx.torneo, ctx.categoria, zonasFinal);
        m.cerrar();
        refrescar(`Zonas confirmadas: ${r.zonas} zonas y ${r.partidos} partidos.`);
      });
    }
  };
  pintar();
}

function editarPosiciones({ zona, tabla, clasifican }) {
  const opciones = (sel) => zona.parejas.map((p) => `<option value="${p}" ${p === sel ? "selected" : ""}>${escapar(nombre(p))}</option>`).join("");
  const m = modal({
    titulo: `Posiciones · ${zona.nombre}`,
    contenido: `<form class="form" id="f-pos">
      <p class="texto-suave" style="margin:0">Definí el orden final de la zona. Sirve para corregir un empate o una situación especial.</p>
      ${tabla.map((f, i) => `<div class="campo"><label>${i + 1}º puesto</label><select name="p${i}">${opciones(f.pareja)}</select></div>`).join("")}
      <div class="campo"><label>Cuántos pasan a la llave</label><input type="number" name="clasifican" min="0" max="${zona.parejas.length}" value="${clasifican}"></div>
      <div class="acciones-fila" style="justify-content:space-between">
        <button class="btn btn--fantasma" type="button" id="pos-auto">Volver a automático</button>
        <button class="btn btn--primario" type="submit">Guardar</button>
      </div></form>`,
  });
  const f = m.nodo.querySelector("#f-pos");
  m.nodo.querySelector("#pos-auto").onclick = async () => {
    await S.guardarPosicionesZona(zona, null, null);
    m.cerrar();
    refrescar("La zona vuelve a calcularse con los resultados.");
  };
  f.onsubmit = (e) => {
    e.preventDefault();
    const d = datosFormulario(f);
    const orden = tabla.map((_, i) => d["p" + i]);
    if (new Set(orden).size !== orden.length) return toast("Cada pareja tiene que aparecer una sola vez.", "error");
    conBoton(e.submitter, async () => {
      await S.guardarPosicionesZona(zona, orden, d.clasifican);
      m.cerrar();
      refrescar("Posiciones guardadas.");
    });
  };
}

/* ---------------- Fixture / horarios ---------------- */
function fixture() {
  const t = ctx.torneo;
  const sinHorario = ctx.partidos.filter((p) => !p.inicio && !p.bye && !p.sets && ((p.pareja1 && p.pareja2) || p.zona_ronda === 2 || p.fase === "llave")).length;
  const dur = Number(t.duracion_partido_min) || 75;
  const dias = [];
  for (let f = t.fecha_inicio; f <= (t.fecha_fin || t.fecha_inicio); f = sumarDias(f, 1)) dias.push(f);
  const programados = ctx.partidos.filter((p) => p.inicio).sort((a, b) => (a.inicio > b.inicio ? 1 : -1));
  const pendientes = ctx.partidos
    .filter((p) => !p.inicio && !p.bye && !p.sets && p.categoria === ctx.categoria)
    .sort((a, b) => (a.fase === b.fase ? (a.ronda ?? 0) - (b.ronda ?? 0) || (a.pos ?? 0) - (b.pos ?? 0) : a.fase === "llave" ? 1 : -1));
  const vs = (p) => `${escapar(p.pareja1 ? nombre(p.pareja1) : S.lugarVacio(p, 1))} vs ${escapar(p.pareja2 ? nombre(p.pareja2) : S.lugarVacio(p, 2))}`;
  $("#seccion").innerHTML = `
    <form class="tarjeta form" id="f-fix">
      <p style="margin:0"><strong>🎲 Automático:</strong> hay <strong>${sinHorario}</strong> partidos sin horario (todas las categorías). Elegí los horarios de cada día del torneo y cuánto dura cada partido: se asignan uno detrás de otro y la cancha queda bloqueada en Turnos.</p>
      <div class="campo" style="max-width:320px"><label>Duración de cada partido (minutos)</label>
        <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap"><input type="number" name="duracion" min="10" max="240" step="1" value="${dur}" required style="max-width:110px">
        ${[30, 40, 45, 60].map((n) => `<button type="button" class="btn btn--chico ${n === dur ? "btn--secundario" : "btn--fantasma"}" data-dur="${n}">${n}</button>`).join("")}</div>
        <small class="texto-suave">Se guarda en el torneo y se usa también en "Poner horario".</small></div>
      ${dias.map((d, i) => `<div class="fila-fix">
        <div class="campo"><label>Día</label><input type="date" name="fecha${i}" value="${d}"></div>
        <div class="campo"><label>Desde</label><input type="time" name="desde${i}" value="${i === 0 ? "18:00" : "09:00"}"></div>
        <div class="campo"><label>Hasta</label><input type="time" name="hasta${i}" value="${i === 0 ? "00:30" : "23:59"}"></div></div>`).join("")}
      <label style="display:flex;gap:8px;align-items:center"><input type="checkbox" name="reprogramar"> Reprogramar también los que ya tienen horario</label>
      <button class="btn btn--primario" type="submit">Asignar horarios</button>
    </form>
    <section class="seccion"><div class="seccion__titulo"><h3 style="margin:0">Avisar a las parejas por WhatsApp</h3><button class="btn btn--secundario btn--chico" id="avisar">Ver avisos</button></div>
      <p class="texto-suave" style="margin-top:0;font-size:.88rem">Cuando confirmes los horarios, mandale a cada pareja el día y la hora de su próximo partido. Se abre WhatsApp con el mensaje listo; solo tocás Enviar.</p></section>
    <section class="seccion"><div class="seccion__titulo"><h3 style="margin:0">✋ Horarios a mano · ${escapar(ctx.categoria)}</h3></div>
      <p class="texto-suave" style="margin-top:0;font-size:.88rem">Si preferís no sortear, poné el día y la hora de cada partido a mano. Tocá "Poner horario".</p>
      <div class="lista">${pendientes.map((p) => `<div class="item"><div class="item__principal"><span class="item__titulo">${escapar(S.etapaPartido(p, ctx.zonas))}</span><span class="item__sub">${vs(p)}</span></div>
        <div class="item__acciones"><button class="btn btn--secundario btn--chico" data-horario="${p.id}">🕒 Poner horario</button></div></div>`).join("") || `<div class="vacio">${ctx.partidos.some((p) => p.categoria === ctx.categoria) ? "Todos los partidos de esta categoría ya tienen horario." : "Todavía no hay partidos: primero armá las zonas."}</div>`}</div></section>
    <section class="seccion"><h3>Cronograma</h3><div class="lista">${programados.map((p) => `<div class="item"><div class="item__principal"><span class="item__titulo">${escapar(fechaHoraTexto(p.inicio, p.fin))}</span><span class="item__sub">${escapar(p.categoria)} · ${escapar(S.etapaPartido(p, ctx.zonas))} · ${vs(p)}</span></div>
      <div class="item__acciones"><button class="btn btn--fantasma btn--chico" data-horario="${p.id}">Cambiar horario</button></div></div>`).join("") || `<div class="vacio">Sin partidos programados.</div>`}</div></section>`;
  $("#seccion").onclick = (e) => {
    const d = e.target.closest("[data-dur]");
    if (d) {
      $("#f-fix").duracion.value = d.dataset.dur;
      $("#f-fix").querySelectorAll("[data-dur]").forEach((x) => { x.classList.toggle("btn--secundario", x === d); x.classList.toggle("btn--fantasma", x !== d); });
      return;
    }
    const b = e.target.closest("[data-horario]");
    if (b) formHorarioPartido(ctx.partidos.find((x) => x.id === b.dataset.horario));
  };
  $("#avisar").onclick = avisosWhatsApp;
  $("#f-fix").onsubmit = (e) => {
    e.preventDefault();
    const d = datosFormulario(e.target);
    const jornadas = dias.map((_, i) => ({ fecha: d["fecha" + i], desde: d["desde" + i], hasta: d["hasta" + i] === "23:59" ? "00:00" : d["hasta" + i] })).filter((j) => j.fecha && j.desde && j.hasta);
    const minutos = Number(d.duracion);
    if (!(minutos >= 10 && minutos <= 240)) return toast("Poné una duración entre 10 y 240 minutos.", "error");
    conBoton(e.submitter, async () => {
      if (minutos !== dur) ctx.torneo = { ...t, ...((await S.guardarDuracionPartidos(t, minutos)) || {}), duracion_partido_min: minutos };
      const r = await S.programarFixture(ctx.torneo, jornadas, { reprogramar: !!d.reprogramar, duracion: minutos });
      await refrescar(r.sinLugar.length ? `Se programaron ${r.asignados.length}. Faltan lugares para ${r.sinLugar.length} partidos: ampliá los horarios.` : `Se programaron ${r.asignados.length} partidos.`);
    });
  };
}

function formHorarioPartido(p) {
  const durTorneo = Number(ctx.torneo.duracion_partido_min) || 75;
  const dur = p.inicio && p.fin ? Math.round((new Date(p.fin) - new Date(p.inicio)) / 60000) || durTorneo : durTorneo;
  let fecha = ctx.torneo.fecha_inicio, hora = "18:00";
  // Sin horario: propone el final del último partido programado (para cargar el cronograma en orden, rápido).
  const ultimo = ctx.partidos.filter((x) => x.fin && x.id !== p.id).sort((a, b) => (a.fin > b.fin ? -1 : 1))[0];
  if (!p.inicio && ultimo) {
    const loc = new Date(new Date(ultimo.fin).getTime() - 3 * 3600000);
    hora = loc.toISOString().slice(11, 16);
    if (loc.getUTCHours() < 6) loc.setUTCDate(loc.getUTCDate() - 1);
    fecha = loc.toISOString().slice(0, 10);
  }
  if (p.inicio) {
    const loc = new Date(new Date(p.inicio).getTime() - 3 * 3600000);
    if (loc.getUTCHours() < 6) loc.setUTCDate(loc.getUTCDate() - 1);
    fecha = loc.toISOString().slice(0, 10);
    hora = new Date(new Date(p.inicio).getTime() - 3 * 3600000).toISOString().slice(11, 16);
  }
  const m = modal({ titulo: "Horario del partido", contenido: `<form class="form" id="f-hp">
    <p style="margin:0"><strong>${escapar(p.pareja1 ? nombre(p.pareja1) : S.lugarVacio(p, 1))}</strong> vs <strong>${escapar(p.pareja2 ? nombre(p.pareja2) : S.lugarVacio(p, 2))}</strong></p>
    <div class="fila-2"><div class="campo"><label>Día</label><input type="date" name="fecha" value="${fecha}" required></div>
    <div class="campo"><label>Hora</label><input type="time" name="hora" step="300" value="${hora}" required></div></div>
    <div class="campo"><label>Duración (minutos)</label><input type="number" name="duracion" min="10" max="240" step="1" value="${dur}" required></div>
    <p class="texto-suave" style="margin:0;font-size:.85rem">Si el horario cae fuera de las jornadas del torneo, bloqueá la cancha desde el panel.</p>
    <div class="acciones-fila" style="justify-content:space-between">
      ${p.inicio ? `<button class="btn btn--fantasma" type="button" id="hp-quitar">Dejar sin horario</button>` : "<span></span>"}
      <button class="btn btn--primario" type="submit">Guardar</button></div></form>` });
  const f = m.nodo.querySelector("#f-hp");
  m.nodo.querySelector("#hp-quitar")?.addEventListener("click", async () => { await S.cambiarHorarioPartido(p, null); m.cerrar(); refrescar("El partido quedó sin horario."); });
  f.onsubmit = (e) => {
    e.preventDefault();
    const d = datosFormulario(f);
    const minutos = Number(d.duracion);
    if (!(minutos >= 10 && minutos <= 240)) return toast("Poné una duración entre 10 y 240 minutos.", "error");
    conBoton(e.submitter, async () => { await S.cambiarHorarioPartido(p, d.fecha, d.hora, minutos); m.cerrar(); refrescar("Horario cambiado."); });
  };
}

function formParejasPartido(p) {
  const parejas = ctx.insc.filter((i) => i.categoria === ctx.categoria);
  const ops = (sel) => `<option value="">A definir</option>${parejas.map((i) => `<option value="${i.id}" ${i.id === sel ? "selected" : ""}>${escapar(S.nombrePareja(i))}</option>`).join("")}`;
  const m = modal({
    titulo: `Cambiar cruce · ${S.etapaPartido(p, ctx.zonas)}`,
    contenido: `<form class="form" id="f-cruce">
      <div class="campo"><label>Pareja de arriba</label><select name="p1">${ops(p.pareja1)}</select></div>
      <div class="campo"><label>Pareja de abajo</label><select name="p2">${ops(p.pareja2)}</select></div>
      <p class="texto-suave" style="margin:0;font-size:.85rem">Si el partido ya tiene resultado, borralo antes.</p>
      <button class="btn btn--primario btn--bloque" type="submit">Guardar cruce</button></form>`,
  });
  m.nodo.querySelector("#f-cruce").onsubmit = (ev) => {
    ev.preventDefault();
    const d = datosFormulario(ev.target);
    if (d.p1 && d.p1 === d.p2) return toast("Elegí dos parejas distintas.", "error");
    conBoton(ev.submitter, async () => { await S.editarParejasPartido(p, d.p1, d.p2); m.cerrar(); refrescar("Cruce actualizado."); });
  };
}


/** Lista de mensajes de WhatsApp: a cada pareja, su próximo partido con día, hora y rival. */
function avisosWhatsApp() {
  const t = ctx.torneo;
  const ahora = new Date().toISOString();
  const claveEnviados = `rp-avisos-${t.id}`;
  const enviados = new Set(JSON.parse(localStorage.getItem(claveEnviados) || "[]"));
  const proximos = [];
  for (const i of ctx.insc) {
    const p = ctx.partidos
      .filter((x) => x.inicio && !x.sets && !x.bye && (x.pareja1 === i.id || x.pareja2 === i.id) && x.fin > ahora)
      .sort((a, b) => (a.inicio > b.inicio ? 1 : -1))[0];
    if (p) proximos.push({ i, p });
  }
  proximos.sort((a, b) => (a.p.inicio > b.p.inicio ? 1 : -1));
  const enlace = `${location.origin}/torneo.html?t=${encodeURIComponent(t.slug)}`;
  const texto = ({ i, p }, jugador) => {
    const rival = p.pareja1 === i.id ? p.pareja2 : p.pareja1;
    return `¡Hola ${jugador.split(" ")[0]}! 🎾 Te escribimos de Rincón Pádel.\n\nTu partido del torneo *${t.nombre}* (${i.categoria} · ${S.etapaPartido(p, ctx.zonas)}) es el *${fechaHoraTexto(p.inicio)}*${rival ? ` contra ${nombre(rival)}` : ""}.\n\nPor favor llegá 15 minutos antes. Cronograma y resultados: ${enlace}\n\n¡Te esperamos!`;
  };
  const filas = proximos.flatMap(({ i, p }) =>
    [[i.jugador1, i.celular1], [i.jugador2, i.celular2]].map(([jug, cel]) => ({ i, p, jug, cel, id: `${p.id}|${p.inicio}|${cel || jug}` }))
  );
  const m = modal({
    titulo: "Avisos por WhatsApp",
    contenido: filas.length
      ? `<p class="texto-suave" style="margin-top:0">${proximos.length} parejas con partido programado. Tocá cada botón: se abre WhatsApp con el mensaje escrito.</p>
        <div class="lista">${filas.map((f) => `<div class="item"><div class="item__principal"><span class="item__titulo">${escapar(f.jug)}</span>
          <span class="item__sub">${escapar(fechaHoraTexto(f.p.inicio))} · ${escapar(f.i.categoria)} · ${escapar(S.etapaPartido(f.p, ctx.zonas))}</span></div>
          <div class="item__acciones">${f.cel ? `<a class="btn ${enviados.has(f.id) ? "btn--fantasma" : "btn--primario"} btn--chico" target="_blank" rel="noopener" data-aviso="${escapar(f.id)}" href="https://wa.me/${escapar(f.cel)}?text=${encodeURIComponent(texto(f, f.jug))}">${enviados.has(f.id) ? "Enviado ✔" : "Enviar"}</a>` : `<span class="texto-suave" style="font-size:.8rem">Sin celular</span>`}</div></div>`).join("")}</div>`
      : `<div class="vacio">Todavía no hay partidos con horario. Programalos arriba y después volvé acá.</div>`,
  });
  m.nodo.addEventListener("click", (e) => {
    const a = e.target.closest("[data-aviso]");
    if (!a) return;
    enviados.add(a.dataset.aviso);
    localStorage.setItem(claveEnviados, JSON.stringify([...enviados]));
    a.textContent = "Enviado ✔";
    a.classList.replace("btn--primario", "btn--fantasma");
  });
}

/* ---------------- Resultados, en vivo y fotos ---------------- */
function resultados() {
  const f = FORMATOS_PARTIDO[ctx.torneo.formato_partido] || FORMATOS_PARTIDO.tradicional;
  const lista = ctx.partidos
    .filter((p) => p.categoria === ctx.categoria && !p.bye)
    .sort((a, b) => {
      if (a.fase !== b.fase) return a.fase === "zona" ? -1 : 1;
      if (a.fase === "llave") return a.ronda - b.ronda || a.pos - b.pos;
      return (a.zona_ronda || 0) - (b.zona_ronda || 0) || ((a.inicio || "9") > (b.inicio || "9") ? 1 : -1);
    });
  $("#seccion").innerHTML = `<p class="texto-suave">${escapar(f.nombre)}. Tocá <strong>Cargar resultado</strong> y elegí cómo salió cada set (también se puede escribir a mano).
    Si un partido se jugó distinto (a 6 games, con tercer set o súper tie-break), cambiá el formato arriba en la misma ventana: vale solo para ese partido.
    Durante el partido podés marcarlo <strong>En vivo</strong> y actualizar el marcador: lo ven todos en la página del torneo.</p>
    <div class="lista">${lista.map((p) => {
      const listo = p.pareja1 && p.pareja2;
      return `<form class="item ${p.en_vivo ? "item--vivo" : ""}" data-partido="${p.id}"><div class="item__principal">
        <span class="item__sub">${escapar(S.etapaPartido(p, ctx.zonas))}${p.inicio ? " · " + escapar(fechaHoraTexto(p.inicio, p.fin)) : ""}${p.en_vivo ? ` · <span class="en-vivo-chip">EN VIVO ${escapar(p.marcador_vivo || "")}</span>` : ""}</span>
        <span class="item__titulo">${escapar(p.pareja1 ? nombre(p.pareja1) : S.lugarVacio(p, 1))}</span><span class="item__titulo">${escapar(p.pareja2 ? nombre(p.pareja2) : S.lugarVacio(p, 2))}</span></div>
        <div class="item__acciones" style="align-items:center">
          ${listo ? `${p.sets ? `<span class="resultado-chip">${escapar(resultadoTexto(p.sets))}</span>${p.formato_resultado ? `<span class="chip" title="Formato de este partido">${escapar(formatoPartido(p.formato_resultado).nombre)}</span>` : ""}` : ""}
          <button class="btn ${p.sets ? "btn--secundario" : "btn--primario"} btn--chico" type="button" data-cargar="${p.id}">${p.sets ? "✏️ Editar resultado" : "🎾 Cargar resultado"}</button>
          ${p.sets ? `<span class="estado estado--ok">Confirmado ✔</span><button class="btn btn--fantasma btn--chico" type="button" data-borrar="${p.id}">Borrar resultado</button>` : `<button class="btn btn--vivo btn--chico" type="button" data-vivo="${p.id}">${p.en_vivo ? "Marcador" : "En vivo"}</button>`}
          <button class="btn btn--fantasma btn--chico" type="button" data-fotos="${p.id}">📷 ${(p.fotos || []).length || ""}</button>` : `<span class="texto-suave" style="font-size:.85rem">Esperando ronda anterior</span>`}
          ${p.sets ? "" : `<button class="btn btn--fantasma btn--chico" type="button" data-cruce="${p.id}">Cambiar cruce</button>`}
          <button class="btn btn--fantasma btn--chico" type="button" data-horario="${p.id}">🕒 Horario</button>
          ${p.fase === "zona" ? `<button class="btn btn--fantasma btn--chico btn--peligro-suave" type="button" data-eliminar="${p.id}">Eliminar partido</button>` : ""}
        </div></form>`;
    }).join("") || `<div class="tarjeta vacio">No hay partidos en ${escapar(ctx.categoria)} todavía.</div>`}</div>`;
  $("#seccion").addEventListener("click", async (e) => {
    const b = e.target.closest("button[type=button]");
    if (!b) return;
    const p = ctx.partidos.find((x) => x.id === (b.dataset.cargar || b.dataset.borrar || b.dataset.vivo || b.dataset.fotos || b.dataset.cruce || b.dataset.horario || b.dataset.eliminar));
    if (!p) return;
    if (b.dataset.cargar) {
      const r = await elegirResultado({ formato: formatoDePartido(p, ctx.torneo), nombre1: nombre(p.pareja1), nombre2: nombre(p.pareja2), sets: p.sets, titulo: p.sets ? "Editar resultado" : "Cargar resultado" });
      if (!r) return;
      await conBoton(b, async () => {
        await S.cargarResultado(p, r.texto, ctx.partidos, ctx.torneo, r.formato);
        await refrescar("Resultado confirmado.");
      });
      return;
    }
    if (b.dataset.borrar) {
      if (!(await confirmar("¿Borrar el resultado de este partido? Vuelve a quedar sin jugar.", { peligro: true, si: "Borrar resultado" }))) return;
      await S.borrarResultado(p, ctx.partidos); refrescar("Resultado borrado.");
    }
    if (b.dataset.cruce) formParejasPartido(p);
    if (b.dataset.horario) formHorarioPartido(p);
    if (b.dataset.eliminar) {
      if (!(await confirmar(`¿Eliminar el partido ${nombre(p.pareja1)} vs ${nombre(p.pareja2)}?`, { peligro: true, si: "Eliminar partido" }))) return;
      await conBoton(b, () => S.eliminarPartido(p)); refrescar("Partido eliminado.");
    }
    if (b.dataset.vivo) enVivo(p);
    if (b.dataset.fotos) fotosPartido(p);
  });
}

function enVivo(p) {
  const m = modal({
    titulo: "Marcador en vivo",
    contenido: `<form class="form" id="f-vivo">
      <p style="margin:0"><strong>${escapar(nombre(p.pareja1))}</strong> vs <strong>${escapar(nombre(p.pareja2))}</strong></p>
      <div class="campo"><label>Marcador (games de la pareja de arriba primero)</label><input name="marcador" value="${escapar(p.marcador_vivo || "")}" placeholder="Ej. 6-4 2-1"></div>
      <p class="texto-suave" style="margin:0;font-size:.85rem">Se ve en la página del torneo con el cartel EN VIVO y se actualiza sola. Al guardar el resultado final se quita.</p>
      <div class="acciones-fila" style="justify-content:space-between">
        ${p.en_vivo ? `<button class="btn btn--fantasma" type="button" id="vivo-quitar">Quitar en vivo</button>` : "<span></span>"}
        <button class="btn btn--primario" type="submit">${p.en_vivo ? "Actualizar" : "Empezar en vivo"}</button>
      </div></form>`,
  });
  m.nodo.querySelector("#vivo-quitar")?.addEventListener("click", async () => { await S.quitarEnVivo(p); m.cerrar(); refrescar(); });
  m.nodo.querySelector("#f-vivo").onsubmit = (e) => {
    e.preventDefault();
    conBoton(e.submitter, async () => { await S.marcarEnVivo(p, e.target.marcador.value); m.cerrar(); refrescar("Marcador actualizado."); });
  };
}

function fotosPartido(p) {
  const pintar = (actual) => {
    const fotos = actual.fotos || [];
    m.nodo.innerHTML = `<p style="margin-top:0"><strong>${escapar(nombre(actual.pareja1))}</strong> vs <strong>${escapar(nombre(actual.pareja2))}</strong></p>
      <div class="fotos-admin">${fotos.map((u, i) => `<div><img src="${escapar(u)}" alt="" data-ver="${i}"><button class="btn btn--fantasma btn--chico" data-quitar="${i}">Quitar</button></div>`).join("") || `<span class="texto-suave">Todavía no hay fotos.</span>`}</div>
      <label class="btn btn--primario btn--bloque" style="margin-top:12px">Subir fotos<input type="file" accept="image/*,.heic,.heif" multiple hidden id="fotos-input"></label>`;
    m.nodo.querySelector("#fotos-input").onchange = async (e) => {
      const archivos = [...e.target.files];
      if (!archivos.length) return;
      const etiqueta = e.target.closest("label");
      etiqueta.textContent = "Subiendo…";
      try {
        const urls = [];
        for (const a of archivos) urls.push(await subirImagen(a, "partidos", { maximo: 1280 }));
        const nuevo = await S.agregarFotosPartido(actual, urls);
        toast(`${urls.length} foto${urls.length > 1 ? "s" : ""} subida${urls.length > 1 ? "s" : ""}.`);
        pintar(nuevo);
      } catch (err) {
        toast(err.message, "error");
        pintar(actual);
      }
    };
    m.nodo.onclick = async (e) => {
      const q = e.target.closest("[data-quitar]");
      const v = e.target.closest("[data-ver]");
      if (v) abrirGaleria(fotos.map((src) => ({ src, partido: `${nombre(actual.pareja1)} vs ${nombre(actual.pareja2)}`, detalle: [ctx.torneo.nombre, `${actual.categoria} · ${S.etapaPartido(actual, ctx.zonas)}`, resultadoTexto(actual.sets)].filter(Boolean).join(" · "), torneo: ctx.torneo.nombre })), Number(v.dataset.ver));
      if (q) pintar(await S.quitarFotoPartido(actual, fotos[Number(q.dataset.quitar)]));
    };
  };
  const m = modal({ titulo: "Fotos del partido", contenido: "", alCerrar: () => refrescar() });
  pintar(p);
}

/* ---------------- Llave ---------------- */
/** Vista previa de la llave: se guarda recién al tocar "Confirmar llave". */
async function previaLlave() {
  const plan = await S.planLlave(ctx.torneo, ctx.categoria);
  const filas = plan.filas.map((f, i) => ({ ...f, id: "previa-" + i }));
  const rondasPrevia = S.rondasDeLlave(filas, ctx.categoria);
  const m = modal({ titulo: `Llave de ${ctx.categoria}`, contenido: `<p class="texto-suave" style="margin-top:0">${plan.clasificados} parejas clasificadas · ${plan.partidos} partidos.${plan.sinBye ? ` Atención: ${plan.sinBye} primeros no pueden arrancar más adelante por la cantidad de parejas.` : ""} Revisá los cruces y confirmá. Después podés cambiar cualquier partido con "Cambiar".</p>
    <div style="overflow-x:auto">${dibujarLlave(rondasPrevia, nombre)}</div>
    <div class="acciones-fila carga-clases__pie" style="justify-content:space-between;margin-top:12px">
      <button class="btn btn--fantasma" type="button" id="pl-no">Cancelar</button>
      <button class="btn btn--primario" type="button" id="pl-ok">Confirmar llave</button></div>` });
  m.nodo.querySelector("#pl-no").onclick = () => m.cerrar();
  m.nodo.querySelector("#pl-ok").onclick = (e) => conBoton(e.currentTarget, async () => {
    await S.guardarLlave(ctx.torneo, ctx.categoria, plan.filas);
    m.cerrar();
    refrescar(`Llave confirmada: ${plan.partidos} partidos. Cargá los horarios en "Horarios".`);
  });
}

/** Llave a mano: el admin elige quién juega cada cruce de la primera ronda. */
async function editorLlave(inicial) {
  const parejas = ctx.insc.filter((i) => i.categoria === ctx.categoria && i.pago_confirmado);
  const todas = parejas.length ? parejas : ctx.insc.filter((i) => i.categoria === ctx.categoria);
  if (todas.length < 2) return toast("Hacen falta al menos 2 parejas.", "error");
  const sugeridos = await S.clasificadosSugeridos(ctx.torneo, ctx.categoria);
  const potencia = (n) => { let x = 1; while (x < n) x *= 2; return x; };
  let cruces = inicial || sugeridos || Array.from({ length: Math.max(1, potencia(Math.min(todas.length, 32)) / 2) }, () => [null, null]);
  // Lugares por posición de zona ("2º Zona A"): sirven para armar la llave antes de que terminen las zonas.
  const zonasCat = ctx.zonas.filter((z) => z.categoria === ctx.categoria).sort((a, b) => a.nombre.localeCompare(b.nombre));
  const refs = zonasCat.flatMap((z) => (z.parejas || []).map((_, i) => ({ valor: `${S.REF_ZONA}${z.nombre}#${i + 1}`, texto: `${i + 1}º ${z.nombre}` })));
  const textoLugar = (v) => (v && v.startsWith(S.REF_ZONA) ? S.textoOrigen(v.slice(S.REF_ZONA.length)) : S.nombrePareja(todas.find((i) => i.id === v)) || "");
  const extra = { zonas: ctx.zonas, partidos: ctx.partidos };
  const m = modal({ titulo: `Llave de ${ctx.categoria} a mano`, contenido: `<div id="el"></div>` });
  m.nodo.closest("dialog").classList.add("modal--ancho");
  const ops = (sel) => `<option value="">— Vacío (el otro pasa directo) —</option>
    ${refs.length ? `<optgroup label="Posición de zona (se completa sola)">${refs.map((r) => `<option value="${escapar(r.valor)}" ${r.valor === sel ? "selected" : ""}>${escapar(r.texto)}</option>`).join("")}</optgroup>` : ""}
    <optgroup label="Pareja">${todas.map((i) => `<option value="${i.id}" ${i.id === sel ? "selected" : ""}>${escapar(S.nombrePareja(i))}</option>`).join("")}</optgroup>`;
  const pintar = () => {
    const usadas = cruces.flat().filter(Boolean);
    const repetidas = new Set(usadas.filter((x, i) => usadas.indexOf(x) !== i));
    let previa = "";
    try {
      const plan = S.planLlaveManual(ctx.torneo, ctx.categoria, cruces, extra);
      previa = `<div class="el-previa">${dibujarLlave(S.rondasDeLlave(plan.filas.map((f, i) => ({ ...f, id: "pv-" + i })), ctx.categoria), nombre)}</div>`;
    } catch (err) {
      previa = `<p class="texto-suave el-aviso">${escapar(err.message)}</p>`;
    }
    const tam = [1, 2, 4, 8, 16].filter((n) => n <= Math.max(1, potencia(todas.length) / 2) || n === cruces.length);
    m.nodo.querySelector("#el").innerHTML = `
      <p class="texto-suave" style="margin-top:0">Elegí quién juega cada partido de la primera ronda, de arriba hacia abajo. Podés poner una pareja o una <strong>posición de zona</strong> ("2º Zona A"), que se completa sola cuando la zona termina, así la llave y sus horarios quedan listos desde antes.
      Si dejás un lugar <strong>vacío</strong>, la otra pareja pasa directo a la ronda siguiente; un partido con los dos lugares vacíos no se juega (así un 1º puede entrar recién en cuartos o semis).</p>
      <div class="ez-herr"><span>Partidos en la primera ronda:</span>
        <div class="segmentado" id="el-tam">${tam.map((n) => `<button type="button" data-n="${n}" aria-pressed="${n === cruces.length}">${n}</button>`).join("")}</div>
        <span class="ez-herr__sep"></span>
        ${sugeridos ? `<button type="button" class="btn btn--secundario btn--chico" id="el-sug">Usar los clasificados de zonas</button>` : ""}
        <button type="button" class="btn btn--fantasma btn--chico" id="el-vaciar">Vaciar</button>
      </div>
      <div class="el-cruces">${cruces.map(([a, b], i) => `<div class="el-cruce">
        <span class="el-cruce__n">${i + 1}</span>
        <select data-i="${i}" data-l="0" class="${repetidas.has(a) ? "el-rep" : ""}" aria-label="Partido ${i + 1}, pareja de arriba">${ops(a)}</select>
        <span class="el-cruce__vs">vs</span>
        <select data-i="${i}" data-l="1" class="${repetidas.has(b) ? "el-rep" : ""}" aria-label="Partido ${i + 1}, pareja de abajo">${ops(b)}</select>
      </div>`).join("")}</div>
      ${usadas.length ? `<p class="texto-suave" style="font-size:.85rem">En la llave (${usadas.length}): ${usadas.map((v) => escapar(textoLugar(v))).join(", ")}</p>` : ""}
      <h4 style="margin:14px 0 6px">Vista previa</h4>${previa}
      <div class="acciones-fila carga-clases__pie" style="justify-content:flex-end;margin-top:12px">
        <button class="btn btn--fantasma" type="button" id="el-cancelar">Cancelar</button>
        <button class="btn btn--primario" type="button" id="el-ok">Confirmar llave</button></div>`;
  };
  m.nodo.onchange = (e) => {
    const sel = e.target.closest("select[data-i]");
    if (!sel) return;
    cruces = cruces.map((c) => [...c]);
    cruces[Number(sel.dataset.i)][Number(sel.dataset.l)] = sel.value || null;
    pintar();
  };
  m.nodo.onclick = (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    if (b.dataset.n) {
      const n = Number(b.dataset.n);
      cruces = Array.from({ length: n }, (_, i) => [...(cruces[i] || [null, null])]);
      return pintar();
    }
    if (b.id === "el-sug") { cruces = sugeridos.map((c) => [...c]); return pintar(); }
    if (b.id === "el-vaciar") { cruces = cruces.map(() => [null, null]); return pintar(); }
    if (b.id === "el-cancelar") return m.cerrar();
    if (b.id === "el-ok") {
      let plan;
      try { plan = S.planLlaveManual(ctx.torneo, ctx.categoria, cruces, extra); } catch (err) { return toast(err.message, "error"); }
      conBoton(b, async () => {
        await S.guardarLlave(ctx.torneo, ctx.categoria, plan.filas);
        m.cerrar();
        refrescar(`Llave guardada: ${plan.partidos} partidos. Cargá los horarios en "Horarios".`);
      });
    }
  };
  pintar();
}

function llave() {
  const rondas = S.rondasDeLlave(ctx.partidos, ctx.categoria);
  $("#seccion").innerHTML = `<div class="tarjeta" style="display:grid;gap:10px;margin-bottom:14px">
      <p style="margin:0">Cuando terminen las zonas, generá la llave con los que pasan de cada zona. Se evita que dos parejas de la misma zona se crucen temprano.
      ${ctx.torneo.ventaja_primero === false ? "" : "Los 1º de zonas de 4 arrancan una ronda más adelante."}</p>
      <p class="texto-suave" style="margin:0;font-size:.85rem">Con "Armar a mano" elegís vos los cruces, también antes de que terminen las zonas ("2º Zona A vs 2º Zona C"). Para cambiar quién juega un partido puntual, tocá "Cambiar" en ese partido. Si rearmás la llave, cada partido conserva su horario.</p>
      <div class="chips"><button class="btn btn--primario btn--chico" id="gen">${rondas.length ? "Regenerar automática" : "🎲 Generar automática"}</button><button class="btn btn--secundario btn--chico" id="gen-mano">${rondas.length ? "✋ Rearmar a mano" : "✋ Armar a mano"}</button>${rondas.length ? `<button class="btn btn--fantasma btn--chico btn--peligro-suave" id="borrar-llave">Borrar llave</button>` : ""}</div></div>
    ${dibujarLlave(rondas, nombre, { editable: true })}`;
  $("#gen").onclick = async (e) => {
    if (rondas.length && !(await confirmar("Se borra la llave actual con sus resultados. ¿Seguir?", { peligro: true, si: "Regenerar" }))) return;
    conBoton($("#gen"), () => previaLlave());
  };
  $("#gen-mano").onclick = async () => {
    if (rondas.length && !(await confirmar("Al guardar se reemplaza la llave actual con sus resultados. ¿Seguir?", { peligro: true, si: "Armar a mano" }))) return;
    const lugar = (p, k) => (p["origen" + k] ? S.REF_ZONA + p["origen" + k] : p["pareja" + k]);
    conBoton($("#gen-mano"), () => editorLlave(rondas.length ? rondas[0].partidos.map((p) => [lugar(p, 1), lugar(p, 2)]) : null));
  };
  $("#borrar-llave")?.addEventListener("click", async (e) => {
    if (!(await confirmar(`¿Borrar la llave de ${ctx.categoria} con sus resultados? Las zonas no se tocan.`, { peligro: true, si: "Borrar llave" }))) return;
    conBoton($("#borrar-llave"), async () => { await S.borrarLlave(ctx.torneo, ctx.categoria); refrescar("Llave borrada."); });
  });
  $("#seccion").addEventListener("click", (e) => {
    const b = e.target.closest("[data-editar-llave]");
    if (!b) return;
    const p = ctx.partidos.find((x) => x.id === b.dataset.editarLlave);
    const parejas = ctx.insc.filter((i) => i.categoria === ctx.categoria);
    const ops = (sel) => `<option value="">A definir</option>${parejas.map((i) => `<option value="${i.id}" ${i.id === sel ? "selected" : ""}>${escapar(S.nombrePareja(i))}</option>`).join("")}`;
    const m = modal({
      titulo: `Cambiar partido · ${p.ronda_nombre}`,
      contenido: `<form class="form" id="f-llave">
        <div class="campo"><label>Pareja de arriba</label><select name="p1">${ops(p.pareja1)}</select></div>
        <div class="campo"><label>Pareja de abajo</label><select name="p2">${ops(p.pareja2)}</select></div>
        <p class="texto-suave" style="margin:0;font-size:.85rem">Si el partido ya tiene resultado, borralo antes desde "Resultados".</p>
        <button class="btn btn--primario btn--bloque" type="submit">Guardar</button></form>`,
    });
    m.nodo.querySelector("#f-llave").onsubmit = (ev) => {
      ev.preventDefault();
      const d = datosFormulario(ev.target);
      conBoton(ev.submitter, async () => { await S.editarParejasPartido(p, d.p1, d.p2); m.cerrar(); refrescar("Partido actualizado."); });
    };
  });
}
