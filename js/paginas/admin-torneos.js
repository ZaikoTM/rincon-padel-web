/**
 * Panel de torneos: crear/editar, inscripciones, zonas, fixture, resultados y llave.
 */
import { montarLayout } from "../nav.js";
import { requerirSesion, celularLegible, normalizarCelular } from "../auth.js";
import * as S from "../servicios/torneos.js";
import { ESTADOS_TORNEO, rangoFechas } from "../componentes/tarjetaTorneo.js";
import { dibujarLlave } from "../componentes/llave.js";
import { resultadoTexto, FORMATOS_PARTIDO } from "../padel/resultados.js";
import { subirImagen } from "../servicios/archivos.js";
import { abrirGaleria } from "../componentes/galeria.js";
import { fechaHoraTexto } from "../padel/mensajes.js";
import { hoyAR, sumarDias, formatoPesos } from "../padel/tiempo.js";
import { $, $$, escapar, modal, conBoton, toast, confirmar, cargando, datosFormulario } from "../ui.js";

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
      <div class="item__acciones"><span class="estado estado--${t.estado}">${ESTADOS_TORNEO[t.estado]}</span><button class="btn btn--secundario btn--chico" data-abrir="${t.id}">Gestionar</button></div></div>`).join("") : `<div class="tarjeta vacio">Todavía no hay torneos.</div>`}</div>`;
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
        <div class="campo"><label>Inscripción por pareja ($)</label><input type="number" name="precio_inscripcion" min="0" step="1000" value="${t?.precio_inscripcion ?? 30000}"></div>
        <div class="campo"><label>Cupo por categoría (parejas)</label><input type="number" name="limite_parejas" min="0" step="1" value="${t?.limite_parejas || ""}" placeholder="Sin límite"></div>
      </div>
      <div class="fila-2">
        <div class="campo"><label>Cierre de inscripción</label><input type="datetime-local" name="cierre_local" value="${cierreLocal}"></div>
        <div class="campo"><label>Estado</label><select name="estado">${Object.entries(ESTADOS_TORNEO).map(([k, v]) => `<option value="${k}" ${(t?.estado || "borrador") === k ? "selected" : ""}>${v}</option>`).join("")}</select></div>
      </div>
      <div class="campo"><label>Formato de partido</label><select name="formato_partido">${Object.entries(FORMATOS_PARTIDO).map(([k, f]) => `<option value="${k}" ${(t?.formato_partido || "tradicional") === k ? "selected" : ""}>${f.nombre}</option>`).join("")}</select></div>
      <div class="fila-2">
        <div class="campo"><label>Zonas de 4</label><select name="formato_zonas">
          <option value="gp" ${(t?.formato_zonas || "gp") === "gp" ? "selected" : ""}>Ganadores vs ganadores / perdedores vs perdedores</option>
          <option value="todos" ${t?.formato_zonas === "todos" ? "selected" : ""}>Todos contra todos</option></select></div>
        <div class="campo"><label>Duración partido (min)</label><input type="number" name="duracion_partido_min" min="30" step="5" value="${t?.duracion_partido_min || 75}"></div>
      </div>
      <label style="display:flex;gap:8px;align-items:center"><input type="checkbox" name="ventaja_primero" ${t?.ventaja_primero === false ? "" : "checked"}> El 1º de cada zona de 4 arranca la llave una ronda más adelante</label>
      <div class="campo"><label>Flyer del torneo</label>
        <div class="flyer-previa" id="flyer-previa">${t?.afiche_url ? `<img src="${escapar(t.afiche_url)}" alt="Flyer">` : `<span class="texto-suave">Sin flyer</span>`}</div>
        <input type="file" name="flyer" accept="image/*">
        ${t?.afiche_url ? `<label style="display:flex;gap:8px;align-items:center;font-size:.85rem"><input type="checkbox" name="quitar_flyer"> Quitar flyer</label>` : ""}
      </div>
      <div class="campo"><label>Descripción, premios, reglas</label><textarea name="descripcion" rows="4">${escapar(t?.descripcion || "")}</textarea></div>
      <button class="btn btn--primario btn--bloque" type="submit">Guardar</button></form>`,
  });
  const f = m.nodo.querySelector("#f-torneo");
  f.flyer.onchange = () => {
    const a = f.flyer.files[0];
    if (a) $("#flyer-previa").innerHTML = `<img src="${URL.createObjectURL(a)}" alt="Flyer">`;
  };
  f.onsubmit = (e) => {
    e.preventDefault();
    const d = datosFormulario(f);
    conBoton(e.submitter, async () => {
      let afiche_url = d.quitar_flyer ? "" : t?.afiche_url || "";
      if (f.flyer.files[0]) afiche_url = await subirImagen(f.flyer.files[0], "flyers", { maximo: 1400 });
      const cierre_inscripcion = d.cierre_local ? new Date(d.cierre_local + ":00-03:00").toISOString() : null;
      delete d.flyer; delete d.quitar_flyer; delete d.cierre_local;
      const g = await S.guardarTorneo({ ...(t || {}), ...d, afiche_url, cierre_inscripcion, ventaja_primero: !!d.ventaja_primero });
      m.cerrar();
      toast("Torneo guardado.");
      abrirTorneo(g.id);
    });
  };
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
  [ctx.insc, ctx.zonas, ctx.partidos] = await Promise.all([S.listarInscripcionesAdmin(t.id), S.listarZonas(t.id), S.listarPartidos(t.id)]);
}

const nombre = (id) => (id ? S.nombrePareja(ctx.insc.find((i) => i.id === id)) || "Pareja" : "A definir");

function pintarTorneo() {
  const t = ctx.torneo;
  const secciones = [["inscripciones", "Inscripciones"], ["zonas", "Zonas"], ["fixture", "Horarios"], ["resultados", "Resultados"], ["llave", "Llave"]];
  raiz.innerHTML = `
    <div class="tarjeta" style="display:grid;gap:8px;margin-bottom:14px">
      <div style="display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap;align-items:center">
        <div><h2 style="margin:0">${escapar(t.nombre)}</h2><div class="texto-suave">${rangoFechas(t)} · <span class="estado estado--${t.estado}">${ESTADOS_TORNEO[t.estado]}</span></div>
          <div class="texto-suave" style="font-size:.85rem">${escapar((FORMATOS_PARTIDO[t.formato_partido] || FORMATOS_PARTIDO.tradicional).nombre)} · Zonas de 4: ${t.formato_zonas === "todos" ? "todos contra todos" : "ganadores/perdedores"}${t.limite_parejas ? ` · Cupo ${t.limite_parejas} por categoría` : ""}${t.cierre_inscripcion ? ` · Cierra ${escapar(fechaHoraTexto(t.cierre_inscripcion))}` : ""}</div></div>
        <div class="chips"><button class="btn btn--fantasma btn--chico" id="volver">← Torneos</button><button class="btn btn--fantasma btn--chico" id="editar">Editar</button><a class="btn btn--secundario btn--chico" href="torneo.html?t=${encodeURIComponent(t.slug)}" target="_blank">Ver página</a></div>
      </div>
    </div>
    <div class="subpestanas" id="sel-cat">${t.categorias.map((c) => `<button data-cat="${escapar(c)}" aria-selected="${c === ctx.categoria}">${escapar(c)} (${ctx.insc.filter((i) => i.categoria === c).length})</button>`).join("")}</div>
    <div class="subpestanas" id="sel-sec">${secciones.map(([k, v]) => `<button data-sec="${k}" aria-selected="${k === ctx.seccion}">${v}</button>`).join("")}</div>
    <div id="seccion"></div>`;
  $("#volver").onclick = lista;
  $("#editar").onclick = () => formTorneo(t);
  $("#sel-cat").onclick = (e) => { const b = e.target.closest("[data-cat]"); if (b) { ctx.categoria = b.dataset.cat; pintarTorneo(); } };
  $("#sel-sec").onclick = (e) => { const b = e.target.closest("[data-sec]"); if (b) { ctx.seccion = b.dataset.sec; pintarTorneo(); } };
  ({ inscripciones, zonas, fixture, resultados, llave })[ctx.seccion]();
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
      <span class="item__sub">${i.celular1 ? `<a href="https://wa.me/${escapar(i.celular1)}" target="_blank" rel="noopener">${celularLegible(i.celular1)}</a>` : ""}${i.celular2 ? ` · <a href="https://wa.me/${escapar(i.celular2)}" target="_blank" rel="noopener">${celularLegible(i.celular2)}</a>` : ""}${i.disponibilidad ? ` · 🕒 ${escapar(i.disponibilidad)}` : ""}</span></div>
      <div class="item__acciones">
        <button class="btn ${i.pago_confirmado ? "btn--secundario" : "btn--primario"} btn--chico" data-pago="${i.id}">${i.pago_confirmado ? "Confirmada ✔" : "Confirmar"}</button>
        <button class="btn btn--fantasma btn--chico" data-borrar="${i.id}">Borrar</button></div></div>`).join("") || `<div class="tarjeta vacio">Sin inscriptos en ${escapar(ctx.categoria)}.</div>`}</div>`;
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
    } else if (b.dataset.borrar && (await confirmar("¿Borrar esta inscripción?", { peligro: true, si: "Borrar" }))) {
      await S.borrarInscripcion(b.dataset.borrar);
      refrescar("Inscripción borrada.");
    }
  };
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
      <div class="chips"><button class="btn btn--primario btn--chico" id="armar">${zs.length ? "Volver a sortear zonas" : "Sortear zonas"}</button></div>
      ${zs.length ? `<p class="texto-suave" style="margin:0;font-size:.85rem">Tocá una pareja para moverla de zona. Con "Editar posiciones" definís a mano quién pasa.</p>` : ""}
    </div>
    ${tablas.map(({ zona, tabla, clasifican, manual, terminada }) => `<div class="tarjeta" style="margin-bottom:10px">
      <div class="seccion__titulo" style="margin-bottom:8px"><h3 style="margin:0">${escapar(zona.nombre)} <span class="chip">${zona.formato === "gp" ? "Ganadores/perdedores" : "Todos contra todos"}</span>${manual ? ' <span class="chip">Posiciones a mano</span>' : ""}</h3>
        <button class="btn btn--fantasma btn--chico" data-posiciones="${zona.id}">Editar posiciones</button></div>
      <div class="lista">${tabla.map((f) => `<button class="item enlace-zona ${f.posicion <= clasifican && terminada ? "item--pasa" : ""}" data-mover="${f.pareja}" data-zona="${zona.id}" style="cursor:pointer;color:inherit;font:inherit;text-align:left">${f.posicion}. ${escapar(nombre(f.pareja))} <span class="texto-suave">PG ${f.pg} · DS ${f.ds} · DG ${f.dg}</span>${f.posicion <= clasifican && terminada ? ` <span class="estado estado--ok">Pasa${f.posicion === 1 && zona.formato === "gp" && t.ventaja_primero !== false ? " con ventaja" : ""}</span>` : ""}</button>`).join("")}</div></div>`).join("")}`;
  $("#armar").onclick = async (e) => {
    if (zs.length && !(await confirmar("Se borran las zonas y los partidos de esta categoría (con sus resultados). ¿Seguir?", { peligro: true, si: "Sí, sortear de nuevo" }))) return;
    conBoton(e.currentTarget, async () => {
      const r = await S.generarZonas(ctx.torneo, ctx.categoria);
      refrescar(`${r.zonas} zonas y ${r.partidos} partidos generados.`);
    });
  };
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
  const sinHorario = ctx.partidos.filter((p) => !p.inicio && !p.bye && p.pareja1 && p.pareja2 && !p.sets).length;
  const dias = [];
  for (let f = t.fecha_inicio; f <= (t.fecha_fin || t.fecha_inicio); f = sumarDias(f, 1)) dias.push(f);
  const programados = ctx.partidos.filter((p) => p.inicio).sort((a, b) => (a.inicio > b.inicio ? 1 : -1));
  $("#seccion").innerHTML = `
    <form class="tarjeta form" id="f-fix">
      <p style="margin:0">Hay <strong>${sinHorario}</strong> partidos sin horario (todas las categorías). Elegí los horarios de cada día del torneo: se asignan partidos de ${t.duracion_partido_min || 75} min y la cancha queda bloqueada en Turnos.</p>
      ${dias.map((d, i) => `<div class="fila-2" style="grid-template-columns:1.2fr 1fr 1fr;align-items:end">
        <div class="campo"><label>Día</label><input type="date" name="fecha${i}" value="${d}"></div>
        <div class="campo"><label>Desde</label><input type="time" name="desde${i}" value="${i === 0 ? "18:00" : "09:00"}"></div>
        <div class="campo"><label>Hasta</label><input type="time" name="hasta${i}" value="${i === 0 ? "00:30" : "23:59"}"></div></div>`).join("")}
      <label style="display:flex;gap:8px;align-items:center"><input type="checkbox" name="reprogramar"> Reprogramar también los que ya tienen horario</label>
      <button class="btn btn--primario" type="submit">Asignar horarios</button>
    </form>
    <section class="seccion"><h3>Cronograma</h3><div class="lista">${programados.map((p) => `<div class="item"><div class="item__principal"><span class="item__titulo">${escapar(fechaHoraTexto(p.inicio, p.fin))}</span><span class="item__sub">${escapar(p.categoria)} · ${escapar(nombre(p.pareja1))} vs ${escapar(nombre(p.pareja2))}</span></div></div>`).join("") || `<div class="vacio">Sin partidos programados.</div>`}</div></section>`;
  $("#f-fix").onsubmit = (e) => {
    e.preventDefault();
    const d = datosFormulario(e.target);
    const jornadas = dias.map((_, i) => ({ fecha: d["fecha" + i], desde: d["desde" + i], hasta: d["hasta" + i] === "23:59" ? "00:00" : d["hasta" + i] })).filter((j) => j.fecha && j.desde && j.hasta);
    conBoton(e.submitter, async () => {
      const r = await S.programarFixture(t, jornadas, { reprogramar: !!d.reprogramar });
      await refrescar(r.sinLugar.length ? `Se programaron ${r.asignados.length}. Faltan lugares para ${r.sinLugar.length} partidos: ampliá los horarios.` : `Se programaron ${r.asignados.length} partidos.`);
    });
  };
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
  $("#seccion").innerHTML = `<p class="texto-suave">${escapar(f.nombre)}. Escribí el resultado así: <strong>${f.ejemplo}</strong> (games de la pareja de arriba primero).
    Durante el partido podés marcarlo <strong>En vivo</strong> y actualizar el marcador: lo ven todos en la página del torneo.</p>
    <div class="lista">${lista.map((p) => {
      const listo = p.pareja1 && p.pareja2;
      return `<form class="item ${p.en_vivo ? "item--vivo" : ""}" data-partido="${p.id}"><div class="item__principal">
        <span class="item__sub">${escapar(S.etapaPartido(p, ctx.zonas))}${p.inicio ? " · " + escapar(fechaHoraTexto(p.inicio, p.fin)) : ""}${p.en_vivo ? ` · <span class="en-vivo-chip">EN VIVO ${escapar(p.marcador_vivo || "")}</span>` : ""}</span>
        <span class="item__titulo">${escapar(p.pareja1 ? nombre(p.pareja1) : S.lugarVacio(p, 1))}</span><span class="item__titulo">${escapar(p.pareja2 ? nombre(p.pareja2) : S.lugarVacio(p, 2))}</span></div>
        <div class="item__acciones" style="align-items:center">
          ${listo ? `<input name="res" placeholder="${f.ejemplo}" value="${escapar(resultadoTexto(p.sets))}" style="width:130px;padding:8px 10px;background:var(--superficie-2);border:1px solid var(--borde);border-radius:8px;color:var(--texto)">
          <button class="btn btn--primario btn--chico" type="submit">${p.sets ? "Corregir" : "Guardar"}</button>
          ${p.sets ? `<button class="btn btn--fantasma btn--chico" type="button" data-borrar="${p.id}">Borrar</button>` : `<button class="btn btn--vivo btn--chico" type="button" data-vivo="${p.id}">${p.en_vivo ? "Marcador" : "En vivo"}</button>`}
          <button class="btn btn--fantasma btn--chico" type="button" data-fotos="${p.id}">📷 ${(p.fotos || []).length || ""}</button>` : `<span class="texto-suave" style="font-size:.85rem">Esperando ronda anterior</span>`}
        </div></form>`;
    }).join("") || `<div class="tarjeta vacio">No hay partidos en ${escapar(ctx.categoria)} todavía.</div>`}</div>`;
  $$("#seccion form[data-partido]").forEach((fm) =>
    fm.addEventListener("submit", (e) => {
      e.preventDefault();
      const p = ctx.partidos.find((x) => x.id === fm.dataset.partido);
      conBoton(e.submitter, async () => {
        await S.cargarResultado(p, fm.res.value, ctx.partidos, ctx.torneo);
        await refrescar("Resultado guardado.");
      });
    })
  );
  $("#seccion").addEventListener("click", async (e) => {
    const b = e.target.closest("button[type=button]");
    if (!b) return;
    const p = ctx.partidos.find((x) => x.id === (b.dataset.borrar || b.dataset.vivo || b.dataset.fotos));
    if (b.dataset.borrar) { await S.borrarResultado(p); refrescar("Resultado borrado."); }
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
      <label class="btn btn--primario btn--bloque" style="margin-top:12px">Subir fotos<input type="file" accept="image/*" multiple hidden id="fotos-input"></label>`;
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
      if (v) abrirGaleria(fotos.map((src) => ({ src, alt: "" })), Number(v.dataset.ver));
      if (q) pintar(await S.quitarFotoPartido(actual, fotos[Number(q.dataset.quitar)]));
    };
  };
  const m = modal({ titulo: "Fotos del partido", contenido: "", alCerrar: () => refrescar() });
  pintar(p);
}

/* ---------------- Llave ---------------- */
function llave() {
  const rondas = S.rondasDeLlave(ctx.partidos, ctx.categoria);
  $("#seccion").innerHTML = `<div class="tarjeta" style="display:grid;gap:10px;margin-bottom:14px">
      <p style="margin:0">Cuando terminen las zonas, generá la llave con los que pasan de cada zona. Se evita que dos parejas de la misma zona se crucen temprano.
      ${ctx.torneo.ventaja_primero === false ? "" : "Los 1º de zonas de 4 arrancan una ronda más adelante."}</p>
      <p class="texto-suave" style="margin:0;font-size:.85rem">Para cambiar a mano quién juega un partido, tocá "Cambiar" en ese partido.</p>
      <div class="chips"><button class="btn btn--primario btn--chico" id="gen">${rondas.length ? "Regenerar llave" : "Generar llave"}</button></div></div>
    ${dibujarLlave(rondas, nombre, { editable: true })}`;
  $("#gen").onclick = async (e) => {
    if (rondas.length && !(await confirmar("Se borra la llave actual con sus resultados. ¿Seguir?", { peligro: true, si: "Regenerar" }))) return;
    conBoton(e.currentTarget, async () => {
      const r = await S.generarLlaveDesdeZonas(ctx.torneo, ctx.categoria);
      refrescar(`Llave generada: ${r.partidos} partidos.${r.sinBye ? ` Atención: ${r.sinBye} primeros no pudieron arrancar más adelante por la cantidad de parejas; ajustalo a mano si hace falta.` : ""} Cargá los horarios en "Horarios".`);
    });
  };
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
