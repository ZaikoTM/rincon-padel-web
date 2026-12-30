/**
 * Panel → Alumnos: alumnos y grupos del profe, con plan de trabajo, progreso y seguimiento semana a semana.
 * Todo es privado (solo administradores).
 */
import * as A from "../servicios/alumnos.js";
import { listarCategorias } from "../servicios/torneos.js";
import { normalizarCelular, celularLegible } from "../auth.js";
import { hoyAR, sumarDias } from "../padel/tiempo.js";
import { $, escapar, modal, conBoton, toast, confirmar, cargando, datosFormulario } from "../ui.js";
import { cartelError } from "../errores.js";
import { nombreLargo } from "../padel/categorias.js";
import * as Cobros from "../servicios/cobrosClases.js";
import { listarClasesFijas } from "../servicios/clases.js";
import { motivosDeReservas } from "../servicios/cancelaciones.js";
import { abrirMotivo, claseCancelada, escucharCancelacion } from "../componentes/motivoCancelacion.js";
import { abrirFoto, avatarAlumno, pintarFotos } from "../componentes/fotoAlumno.js";
import { listarEjercicios } from "../servicios/ejercicios.js";
import { listarVideos, videosDeEjercicio } from "../servicios/videosProfes.js";
import { verVideo } from "../componentes/videosProfes.js";
import { bloqueCierre, elegirEjercicios, escucharCierre, filasEjercicios, leerCierre, verCierre, verEjercicio } from "../componentes/ejercicio.js";
import { hayQueRepasar, nivelDe, publicoDe, repasar } from "../padel/armarClase.js";
import { bloqueRepaso } from "../componentes/repaso.js";
import { guardarClase } from "../servicios/clasesGuardadas.js";
import { claveClase } from "../padel/cobrosClases.js";
import { abrirCobroClase, bloqueCobrosAlumno, bloqueCobrosGrupo, escucharCobros, resumenCobroClase } from "../componentes/cobroClase.js";

const WSP = `<svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true"><path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm0 18.2a8.2 8.2 0 0 1-4.2-1.1l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2Zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8-.2-.1-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.2-.4.3-.4.8-1.3.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.2 5.2 0 0 0 1.1 2.7 11.8 11.8 0 0 0 4.5 4c1.7.7 2.3.8 3.2.6.5-.1 1.5-.6 1.7-1.2.2-.6.2-1.1.2-1.2-.1-.1-.3-.2-.6-.3Z"/></svg>`;

const st = { vista: "alumnos", buscar: "", alumnos: [], grupos: [], miembros: [], categorias: [], planes: [], semanas: [], clases: [], fijas: [], ejercicios: [], videos: [] };
let panelRef = null;

const fechaLarga = (f) => new Date(f + "T12:00:00-03:00").toLocaleDateString("es-AR", { day: "numeric", month: "short", timeZone: "America/Argentina/Buenos_Aires" });
const semanaTxt = (lunes) => `Semana del ${fechaLarga(lunes)} al ${fechaLarga(sumarDias(lunes, 6))}`;
const fechaHoraClase = (iso) => new Date(iso).toLocaleString("es-AR", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "America/Argentina/Buenos_Aires" });

export async function pestañaAlumnos(panel) {
  panelRef = panel;
  cargando(panel);
  try {
    await recargar();
  } catch (e) {
    cartelError(panel, e, { titulo: "No se pudieron cargar los alumnos", reintentar: () => pestañaAlumnos(panel) });
    return;
  }
  const abrir = new URLSearchParams(location.hash.split("?")[1] || "");
  if (abrir.get("alumno")) return ficha({ alumno_id: abrir.get("alumno") });
  if (abrir.get("grupo")) return ficha({ grupo_id: abrir.get("grupo") });
  lista();
}

async function recargar() {
  const [alumnos, grupos, miembros, categorias, planes, semanas, clases, fijas, ejercicios, videos] = await Promise.all([
    A.listarAlumnos(), A.listarGrupos(), A.listarMiembros(), listarCategorias().catch(() => []),
    import("../datos/index.js").then(({ repo }) => repo.listar("alumno_planes")),
    import("../datos/index.js").then(({ repo }) => repo.listar("alumno_semanas")),
    import("../datos/index.js").then(({ repo }) => repo.listar("reservas", { eq: { tipo: "clase" }, gte: { inicio: new Date(Date.now() - 864e5).toISOString() }, orden: "inicio" })),
    listarClasesFijas().catch(() => []),
    listarEjercicios().catch((e) => { console.warn("[ejercicios]", e); return []; }), // la ficha se ve igual sin ellos
    listarVideos().catch((e) => { console.warn("[videos]", e); return []; }),
  ]);
  Object.assign(st, { alumnos, grupos, miembros, categorias: categorias.map((c) => c.codigo), planes, semanas, fijas, ejercicios, videos });
  const deFijas = [...alumnos.map((a) => ({ alumno_id: a.id })), ...grupos.map((g) => ({ grupo_id: g.id }))].flatMap((d) => (fijas.length ? A.semanasDeFijas(d, st) : []));
  st.clases = [...clases, ...deFijas.filter((r) => new Date(r.inicio) > new Date())].filter((r) => r.estado === "confirmada").sort((a, b) => new Date(a.inicio) - new Date(b.inicio));
}

/* =================== LISTA =================== */
function resumenDe(dueno) {
  const deEste = (x) => (dueno.alumno_id ? x.alumno_id === dueno.alumno_id : x.grupo_id === dueno.grupo_id);
  const plan = st.planes.filter(deEste).find((p) => p.estado === "activo");
  const ultima = st.semanas.filter(deEste).sort((a, b) => b.semana.localeCompare(a.semana))[0];
  const proxima = st.clases.filter(deEste).find((r) => new Date(r.inicio) > new Date());
  return { plan, ultima, proxima };
}

function tarjeta(dueno, fila, titulo, sub, extra = "") {
  const { plan, ultima, proxima } = resumenDe(dueno);
  const av = Math.round(A.avancePlan(plan) * 100);
  const attr = dueno.alumno_id ? `data-alumno="${dueno.alumno_id}"` : `data-grupo="${dueno.grupo_id}"`;
  return `<button type="button" class="al-card" ${attr}>
    ${avatarAlumno(fila, titulo, { grupo: !!dueno.grupo_id })}
    <span class="al-card__info">
      <strong>${escapar(titulo)}</strong>
      <span class="al-card__sub">${sub}</span>
      ${plan ? `<span class="al-plan"><span class="al-plan__titulo">📋 ${escapar(plan.titulo)}</span>
        <span class="al-barra" role="progressbar" aria-valuenow="${av}" aria-valuemin="0" aria-valuemax="100" aria-label="Avance del plan"><span style="width:${av}%"></span></span>
        <small>${av}%</small></span>` : `<span class="al-card__sub texto-suave">Sin plan activo</span>`}
      ${ultima?.trabajar ? `<span class="al-card__sem">🎯 ${escapar(ultima.trabajar.slice(0, 90))}${ultima.trabajar.length > 90 ? "…" : ""}</span>` : ""}
      ${extra}
    </span>
    <span class="al-card__lado">${proxima ? `<span class="al-prox">Próxima<br><b>${escapar(fechaHoraClase(proxima.inicio))}</b></span>` : ""}<span class="al-flecha" aria-hidden="true">›</span></span>
  </button>`;
}

/** Un ejercicio desde la ficha: abre con la mano del alumno y los entrenadores que explican lo mismo. */
function abrirEjercicio(b, alCambiar, mano) {
  const ej = st.ejercicios.find((x) => x.id === b.dataset.ejercicio);
  if (ej) verEjercicio(ej, { sub: b.dataset.detalle, golpes: A.GOLPES, mano: mano || "diestro", alCambiar, videos: videosDeEjercicio(ej, st.videos),
    alVerVideo: (id) => { const v = st.videos.find((x) => x.id === id); if (v) verVideo(v, { alCambiar: recargar }); } });
}

function lista() {
  const q = st.buscar.trim().toLowerCase();
  const alumnos = st.alumnos.filter((a) => !q || `${A.nombreAlumno(a)} ${a.celular || ""} ${a.categoria || ""}`.toLowerCase().includes(q));
  const grupos = st.grupos.filter((g) => !q || g.nombre.toLowerCase().includes(q));
  const activos = alumnos.filter((a) => a.activo !== false), inactivos = alumnos.filter((a) => a.activo === false);
  const gruposDe = (id) => st.miembros.filter((m) => m.alumno_id === id).map((m) => st.grupos.find((g) => g.id === m.grupo_id)?.nombre).filter(Boolean);
  const subAlumno = (a) => [a.categoria ? nombreLargo(a.categoria) : "", a.nivel || "", a.mano === "zurdo" ? "Zurdo" : "", a.celular ? celularLegible(a.celular) : "", ...gruposDe(a.id)].filter(Boolean).map(escapar).join(" · ") || "Sin datos";
  panelRef.innerHTML = `
    <section class="al">
      <div class="al-cabecera">
        <div><h2 style="margin:0">Alumnos y grupos</h2><p class="texto-suave" style="margin:2px 0 0;font-size:.88rem">Privado: solo lo ven los administradores.</p></div>
        <div class="al-cabecera__btns"><button class="btn btn--primario btn--chico" id="al-nuevo">+ Alumno</button><button class="btn btn--secundario btn--chico" id="al-nuevo-grupo">+ Grupo</button></div>
      </div>
      <div class="al-stats">
        <div><b>${st.alumnos.filter((a) => a.activo !== false).length}</b><span>alumnos</span></div>
        <div><b>${st.grupos.length}</b><span>grupos</span></div>
        <div><b>${st.planes.filter((p) => p.estado === "activo").length}</b><span>planes activos</span></div>
        <div><b>${st.clases.filter((r) => (r.alumno_id || r.grupo_id) && new Date(r.inicio) > new Date() && new Date(r.inicio) < new Date(Date.now() + 7 * 864e5)).length}</b><span>clases esta semana</span></div>
      </div>
      <div class="al-barra-herr">
        <div class="segmentado" id="al-vista">
          <button type="button" data-v="alumnos" aria-pressed="${st.vista === "alumnos"}">Alumnos (${st.alumnos.length})</button>
          <button type="button" data-v="grupos" aria-pressed="${st.vista === "grupos"}">Grupos (${st.grupos.length})</button>
        </div>
        <div class="campo" style="margin:0"><input type="search" id="al-buscar" placeholder="Buscar por nombre, celular o categoría…" value="${escapar(st.buscar)}" aria-label="Buscar alumno"></div>
      </div>
      <div class="al-lista">
      ${st.vista === "alumnos"
        ? (activos.map((a) => tarjeta({ alumno_id: a.id }, a, A.nombreAlumno(a), subAlumno(a))).join("") ||
            `<div class="tarjeta vacio al-vacio"><span aria-hidden="true">🎾</span><strong>${q ? "No hay alumnos con ese nombre" : "Todavía no cargaste alumnos"}</strong><span class="texto-suave">Cargá cada alumno con su nombre, celular y categoría. Después le armás un plan y anotás qué trabajan cada semana.</span></div>`) +
          (inactivos.length ? `<details class="al-inactivos"><summary>Alumnos que ya no vienen (${inactivos.length})</summary>${inactivos.map((a) => tarjeta({ alumno_id: a.id }, a, A.nombreAlumno(a), subAlumno(a))).join("")}</details>` : "")
        : grupos.map((g) => {
            const n = st.miembros.filter((m) => m.grupo_id === g.id).length;
            return tarjeta({ grupo_id: g.id }, g, g.nombre, [g.nivel || "", `${n} alumno${n === 1 ? "" : "s"}`, g.descripcion || ""].filter(Boolean).map(escapar).join(" · "));
          }).join("") ||
          `<div class="tarjeta vacio al-vacio"><span aria-hidden="true">👥</span><strong>${q ? "No hay grupos con ese nombre" : "Todavía no hay grupos"}</strong><span class="texto-suave">Ej. "Niños principiantes" o "Niños avanzados". El grupo tiene sus alumnos, su plan y su seguimiento.</span></div>`}
      </div>
    </section>`;
  pintarFotos(panelRef);
  $("#al-nuevo").onclick = () => formAlumno();
  $("#al-nuevo-grupo").onclick = () => formGrupo();
  $("#al-vista").onclick = (e) => { const b = e.target.closest("[data-v]"); if (b) { st.vista = b.dataset.v; lista(); } };
  const input = $("#al-buscar");
  input.oninput = () => { st.buscar = input.value; const pos = input.selectionStart; lista(); const n = $("#al-buscar"); n.focus(); n.setSelectionRange(pos, pos); };
  panelRef.querySelector(".al-lista").onclick = (e) => {
    const b = e.target.closest("[data-alumno],[data-grupo]");
    if (!b) return;
    ficha(b.dataset.alumno ? { alumno_id: b.dataset.alumno } : { grupo_id: b.dataset.grupo });
  };
}

/* =================== FORMULARIOS =================== */
function formAlumno(a = {}, alGuardar) {
  const m = modal({
    titulo: a.id ? "Editar alumno" : "Nuevo alumno",
    contenido: `<form class="form" id="f-alumno">
      <div class="fila-2">
        <div class="campo"><label>Nombre</label><input name="nombre" required autocomplete="off" value="${escapar(a.nombre || "")}"></div>
        <div class="campo"><label>Apellido</label><input name="apellido" autocomplete="off" value="${escapar(a.apellido || "")}"></div>
      </div>
      <div class="fila-2">
        <div class="campo"><label>Celular</label><input name="celular" type="tel" inputmode="tel" placeholder="3455454907" value="${escapar(a.celular ? celularLegible(a.celular) : "")}"></div>
        <div class="campo"><label>Categoría</label><select name="categoria"><option value="">Sin categoría</option>${st.categorias.map((c) => `<option value="${escapar(c)}" ${c === a.categoria ? "selected" : ""}>${escapar(nombreLargo(c))}</option>`).join("")}</select></div>
      </div>
      <div class="campo"><label>Nivel</label><div class="segmentado" id="fa-nivel">${A.NIVELES.map((n) => `<button type="button" data-n="${n}" aria-pressed="${n === a.nivel}">${n}</button>`).join("")}</div></div>
      <div class="campo"><label>Juega con</label><div class="segmentado" id="fa-mano">${[["diestro", "Derecha"], ["zurdo", "Zurda"]].map(([k, x]) => `<button type="button" data-m="${k}" aria-pressed="${k === a.mano}">${x}</button>`).join("")}</div></div>
      ${st.grupos.length ? `<div class="campo"><label>Grupos</label><div class="chips">${st.grupos.map((g) => `<label class="chip-check"><input type="checkbox" name="grupo" value="${g.id}" ${a.id && st.miembros.some((x) => x.alumno_id === a.id && x.grupo_id === g.id) ? "checked" : ""}> ${escapar(g.nombre)}</label>`).join("")}</div></div>` : ""}
      <div class="campo"><label>Objetivo general</label><textarea name="objetivo" rows="2" placeholder="Ej. Pasar a 6ª, mejorar la defensa">${escapar(a.objetivo || "")}</textarea></div>
      <div class="campo"><label>Notas privadas</label><textarea name="notas" rows="2" placeholder="Lesiones, horarios que puede, etc.">${escapar(a.notas || "")}</textarea></div>
      ${a.id ? `<label style="display:flex;gap:8px;align-items:center"><input type="checkbox" name="activo" ${a.activo === false ? "" : "checked"}> Sigue viniendo a clases</label>` : ""}
      <button class="btn btn--primario btn--bloque" type="submit">${a.id ? "Guardar cambios" : "Agregar alumno"}</button>
    </form>`,
  });
  const f = m.nodo.querySelector("#f-alumno");
  let nivel = a.nivel || null;
  m.nodo.querySelector("#fa-nivel").onclick = (e) => {
    const b = e.target.closest("[data-n]");
    if (!b) return;
    nivel = nivel === b.dataset.n ? null : b.dataset.n;
    m.nodo.querySelectorAll("#fa-nivel [data-n]").forEach((x) => x.setAttribute("aria-pressed", x.dataset.n === nivel));
  };
  let mano = a.mano || null;
  m.nodo.querySelector("#fa-mano").onclick = (e) => {
    const b = e.target.closest("[data-m]");
    if (!b) return;
    mano = mano === b.dataset.m ? null : b.dataset.m;
    m.nodo.querySelectorAll("#fa-mano [data-m]").forEach((x) => x.setAttribute("aria-pressed", x.dataset.m === mano));
  };
  f.nombre.focus();
  f.onsubmit = (e) => {
    e.preventDefault();
    const d = datosFormulario(f);
    const cel = d.celular ? normalizarCelular(d.celular) : null;
    if (d.celular && !cel) return toast("Revisá el celular: característica sin 0 y número sin 15.", "error");
    const elegidos = [...f.querySelectorAll('input[name="grupo"]:checked')].map((x) => x.value);
    conBoton(e.submitter, async () => {
      const g = await A.guardarAlumno({ ...a, ...d, celular: cel, nivel, mano, activo: a.id ? !!f.activo?.checked : true });
      for (const gr of st.grupos) {
        const esta = st.miembros.some((x) => x.alumno_id === g.id && x.grupo_id === gr.id);
        if (elegidos.includes(gr.id) && !esta) await A.sumarAlGrupo(gr.id, g.id);
        if (!elegidos.includes(gr.id) && esta) await A.quitarDelGrupo(gr.id, g.id);
      }
      m.cerrar();
      toast(a.id ? "Alumno actualizado." : `¡${g.nombre} agregado!`);
      await recargar();
      alGuardar ? alGuardar(g) : lista();
    });
  };
}

function formGrupo(g = {}, alGuardar) {
  const miembros = new Set(st.miembros.filter((x) => x.grupo_id === g.id).map((x) => x.alumno_id));
  const m = modal({
    titulo: g.id ? "Editar grupo" : "Nuevo grupo",
    contenido: `<form class="form" id="f-grupo">
      <div class="campo"><label>Nombre del grupo</label><input name="nombre" required placeholder="Ej. Niños principiantes" value="${escapar(g.nombre || "")}"></div>
      <div class="campo"><label>Nivel</label><select name="nivel"><option value="">—</option>${A.NIVELES.map((n) => `<option ${n === g.nivel ? "selected" : ""}>${n}</option>`).join("")}</select></div>
      <div class="campo"><label>Descripción</label><input name="descripcion" placeholder="Ej. Miércoles y viernes 18 h" value="${escapar(g.descripcion || "")}"></div>
      <div class="campo"><label>Alumnos del grupo</label>
        ${st.alumnos.length ? `<div class="al-elegir">${st.alumnos.filter((a) => a.activo !== false || miembros.has(a.id)).map((a) => `<label class="chip-check"><input type="checkbox" name="miembro" value="${a.id}" ${miembros.has(a.id) ? "checked" : ""}> ${escapar(A.nombreAlumno(a))}</label>`).join("")}</div>`
          : `<p class="texto-suave" style="margin:0">Todavía no hay alumnos cargados. Podés sumarlos después.</p>`}
      </div>
      <button class="btn btn--primario btn--bloque" type="submit">${g.id ? "Guardar cambios" : "Crear grupo"}</button>
    </form>`,
  });
  const f = m.nodo.querySelector("#f-grupo");
  f.nombre.focus();
  f.onsubmit = (e) => {
    e.preventDefault();
    const d = datosFormulario(f);
    const elegidos = new Set([...f.querySelectorAll('input[name="miembro"]:checked')].map((x) => x.value));
    conBoton(e.submitter, async () => {
      const nuevo = await A.guardarGrupo({ ...g, ...d });
      for (const id of elegidos) if (!miembros.has(id)) await A.sumarAlGrupo(nuevo.id, id);
      for (const id of miembros) if (!elegidos.has(id)) await A.quitarDelGrupo(nuevo.id, id);
      m.cerrar();
      toast(g.id ? "Grupo actualizado." : "Grupo creado.");
      await recargar();
      if (alGuardar) alGuardar(nuevo);
      else { st.vista = "grupos"; lista(); }
    });
  };
}

function formPlan(dueno, p = {}, alGuardar) {
  const objetivos = (p.objetivos || []).map((o) => ({ ...o }));
  const m = modal({
    titulo: p.id ? "Editar plan" : "Nuevo plan de trabajo",
    contenido: `<form class="form" id="f-plan">
      <div class="campo"><label>Título</label><input name="titulo" required placeholder="Ej. Bloque defensa — diciembre" value="${escapar(p.titulo || "")}"></div>
      <div class="campo"><label>Objetivo del plan</label><textarea name="objetivo" rows="2" placeholder="Qué queremos lograr">${escapar(p.objetivo || "")}</textarea></div>
      <div class="fila-2">
        <div class="campo"><label>Desde</label><input type="date" name="desde" value="${p.desde || hoyAR()}"></div>
        <div class="campo"><label>Hasta (opcional)</label><input type="date" name="hasta" value="${p.hasta || sumarDias(hoyAR(), 28)}"></div>
      </div>
      <div class="campo"><label>Objetivos concretos <small class="texto-suave">(se van tildando cuando se logran)</small></label>
        <div id="fp-objs" class="al-objs-edit"></div>
        <div class="al-obj-nuevo"><input id="fp-obj" placeholder="Ej. Salida de pared de revés" autocomplete="off"><button type="button" class="btn btn--secundario btn--chico" id="fp-agregar">Agregar</button></div>
        <div class="chips al-sugerencias">${A.GOLPES.slice(0, 10).map(([, n]) => `<button type="button" class="chip-btn" data-sug="${escapar(n)}">+ ${escapar(n)}</button>`).join("")}</div>
      </div>
      <button class="btn btn--primario btn--bloque" type="submit">${p.id ? "Guardar plan" : "Crear plan"}</button>
    </form>`,
  });
  const f = m.nodo.querySelector("#f-plan");
  const pintarObjs = () => {
    m.nodo.querySelector("#fp-objs").innerHTML = objetivos.length
      ? objetivos.map((o, i) => `<div class="al-obj-fila"><span>${o.hecho ? "✅" : "⬜"} ${escapar(o.texto)}</span><button type="button" class="enlace-boton" data-quitar="${i}" aria-label="Quitar">✕</button></div>`).join("")
      : `<p class="texto-suave" style="margin:0;font-size:.85rem">Agregá 3 a 6 objetivos medibles.</p>`;
  };
  const agregar = (t) => { t = t.trim(); if (t && !objetivos.some((o) => o.texto === t)) objetivos.push({ texto: t, hecho: false }); pintarObjs(); };
  m.nodo.querySelector("#fp-agregar").onclick = () => { const i = m.nodo.querySelector("#fp-obj"); agregar(i.value); i.value = ""; i.focus(); };
  m.nodo.querySelector("#fp-obj").onkeydown = (e) => { if (e.key === "Enter") { e.preventDefault(); m.nodo.querySelector("#fp-agregar").click(); } };
  m.nodo.querySelector(".al-sugerencias").onclick = (e) => { const b = e.target.closest("[data-sug]"); if (b) agregar(b.dataset.sug); };
  m.nodo.querySelector("#fp-objs").onclick = (e) => { const b = e.target.closest("[data-quitar]"); if (b) { objetivos.splice(Number(b.dataset.quitar), 1); pintarObjs(); } };
  pintarObjs();
  f.onsubmit = (e) => {
    e.preventDefault();
    const pendiente = m.nodo.querySelector("#fp-obj").value;
    if (pendiente.trim()) agregar(pendiente);
    const d = datosFormulario(f);
    if (d.hasta && d.desde && d.hasta < d.desde) return toast("La fecha de fin es anterior al inicio.", "error");
    conBoton(e.submitter, async () => {
      await A.guardarPlan(dueno, { ...p, ...d, objetivos });
      m.cerrar();
      toast(p.id ? "Plan actualizado." : "Plan creado.");
      alGuardar();
    });
  };
}

function formSemana(dueno, planes, s = {}, alGuardar) {
  const evaluacion = { ...(s.evaluacion || {}) };
  const activo = planes.find((p) => p.estado === "activo");
  const m = modal({
    titulo: s.id ? "Editar semana" : "Semana de trabajo",
    contenido: `<form class="form fs" id="f-semana">
      <div class="fs-pasos" role="group" aria-label="Pasos">${["Qué trabajamos", "Ejercicios", "La clase"].map((x, i) => `<button type="button" data-paso="${i}"><b>${i + 1}</b>${x}</button>`).join("")}</div>
      <section data-parte="0">
        <div class="fila-2">
          <div class="campo"><label>Semana</label><input type="date" name="semana" value="${s.semana || A.lunesDe()}"><small class="texto-suave" id="fs-txt"></small></div>
          ${planes.length ? `<div class="campo"><label>Plan</label><select name="plan_id"><option value="">Sin plan</option>${planes.map((p) => `<option value="${p.id}" ${(s.plan_id || activo?.id) === p.id ? "selected" : ""}>${escapar(p.titulo)}</option>`).join("")}</select></div>` : ""}
        </div>
        <div class="campo"><label>🎯 Qué vamos a trabajar</label><textarea name="trabajar" rows="7" placeholder="Ej. Bandeja cruzada, salida de pared de revés y juego de red">${escapar(s.trabajar || "")}</textarea></div>
      </section>
      <section data-parte="1"><p class="texto-suave fs-ayuda">Tocá ✓ si lo hicieron o ✕ si no. El puntaje y el comentario son opcionales.</p><div id="fs-ejercicios" class="ej-elegir"></div></section>
      <section data-parte="2">
        ${bloqueCierre(s.cierre, !!dueno.grupo_id)}
        <div class="campo"><label>📝 Cómo le fue <small class="texto-suave">(tus notas)</small></label><textarea name="hecho" rows="3" placeholder="Qué salió bien, qué hay que repetir">${escapar(s.hecho || "")}</textarea></div>
        <details class="al-eval" ${Object.keys(evaluacion).length ? "open" : ""}><summary>📈 Evaluar golpes (1 a 10, opcional)</summary>
          <div class="al-eval__grilla">${A.GOLPES.map(([k, n]) => `<label class="al-eval__fila"><span>${escapar(n)}</span>
            <input type="range" min="0" max="10" step="1" data-g="${k}" value="${evaluacion[k] ?? 0}" aria-label="${escapar(n)}">
            <b data-v="${k}">${evaluacion[k] ?? "—"}</b></label>`).join("")}</div>
          <p class="texto-suave" style="font-size:.8rem;margin:6px 0 0">Dejá en 0 los golpes que no evaluaste.</p>
        </details>
      </section>
      <div class="fs-pie"><button class="btn btn--secundario" type="button" data-siguiente>Siguiente</button><button class="btn btn--primario" type="submit">Guardar</button></div>
    </form>`,
  });
  const f = m.nodo.querySelector("#f-semana");
  const elegidos = elegirEjercicios(m.nodo.querySelector("#fs-ejercicios"), s.ejercicios, st.ejercicios, { dada: true });
  escucharCierre(m.nodo.querySelector(".ej-cierre"));
  let paso = 0;
  const irA = (n) => {
    paso = n;
    f.querySelectorAll("[data-parte]").forEach((x) => { x.hidden = Number(x.dataset.parte) !== n; });
    f.querySelectorAll("[data-paso]").forEach((x) => x.setAttribute("aria-pressed", Number(x.dataset.paso) === n));
    f.querySelector("[data-siguiente]").hidden = n === 2;
    m.nodo.scrollTop = 0;
  };
  f.querySelector(".fs-pasos").onclick = (e) => { const b = e.target.closest("[data-paso]"); if (b) irA(Number(b.dataset.paso)); };
  f.querySelector("[data-siguiente]").onclick = () => irA(paso + 1);
  irA(s.ejercicios?.length ? 1 : 0); // si la clase ya tiene ejercicios, se va directo a marcarlos
  const txt = () => { m.nodo.querySelector("#fs-txt").textContent = f.semana.value ? semanaTxt(A.lunesDe(f.semana.value)) : ""; };
  f.semana.oninput = txt; txt();
  m.nodo.querySelector(".al-eval__grilla").oninput = (e) => {
    const r = e.target.closest("[data-g]");
    if (!r) return;
    const v = Number(r.value);
    if (v) evaluacion[r.dataset.g] = v; else delete evaluacion[r.dataset.g];
    m.nodo.querySelector(`[data-v="${r.dataset.g}"]`).textContent = v || "—";
  };
  f.onsubmit = (e) => {
    e.preventDefault();
    const d = datosFormulario(f);
    conBoton(e.submitter, async () => {
      await A.guardarSemana(dueno, { ...s, ...d, evaluacion, ejercicios: elegidos(), cierre: leerCierre(d) });
      m.cerrar();
      toast("Semana guardada.");
      alGuardar();
    });
  };
}

/** Una de las próximas clases del plan: todavía no tiene fecha. */
function formClasePrevista(plan, i, alGuardar) {
  const clases = A.clasesPrevistas(plan), c = i == null ? {} : clases[i];
  const m = modal({
    titulo: i == null ? "Próxima clase" : "Editar clase",
    contenido: `<form class="form" id="f-prevista">
      <div class="campo"><label>Título</label><input name="titulo" required autocomplete="off" placeholder="Ej. Clase 3: revés y rulo" value="${escapar(c.titulo || "")}"></div>
      <div class="campo"><label>Objetivo <small class="texto-suave">(opcional)</small></label><input name="objetivo" autocomplete="off" value="${escapar(c.objetivo || "")}"></div>
      <div class="campo"><label>Qué queremos lograr <small class="texto-suave">(opcional)</small></label><input name="lograr" autocomplete="off" value="${escapar(c.lograr || "")}"></div>
      <div class="campo"><label>Ejercicios</label><div id="fp-ejercicios" class="ej-elegir"></div></div>
      <div class="campo"><label>Qué vamos a hacer</label><textarea name="trabajar" rows="10" placeholder="Entrada en calor, bloques y cierre">${escapar(c.trabajar || "")}</textarea></div>
      <button class="btn btn--primario btn--bloque" type="submit">Guardar clase</button>
    </form>`,
  });
  const f = m.nodo.querySelector("#f-prevista");
  const elegidos = elegirEjercicios(m.nodo.querySelector("#fp-ejercicios"), c.ejercicios, st.ejercicios);
  f.onsubmit = (e) => {
    e.preventDefault();
    conBoton(e.submitter, async () => {
      await A.actualizarPlan(plan.id, { clases: A.conClasePrevista(clases, { ...datosFormulario(f), ejercicios: elegidos() }, i) });
      m.cerrar();
      toast("Clase guardada.");
      alGuardar();
    });
  };
}

function bloquePrevistas(plan) {
  const clases = A.clasesPrevistas(plan);
  return `<div class="al-previstas">
    <div class="al-previstas__tit"><h4>🎾 Próximas clases <small class="texto-suave">(sin fecha)</small></h4><span class="al-previstas__acc"><button type="button" class="enlace-suave" data-armar>Armar clase</button><button type="button" class="enlace-suave" data-prevista-nueva>+ Clase</button></span></div>
    ${clases.map((c, i) => `<details class="al-prevista"${i ? "" : " open"}><summary>${escapar(c.titulo)}</summary>
      ${c.objetivo || c.lograr ? `<div class="pl-metas">${c.objetivo ? `<p><b>Objetivo</b>${escapar(c.objetivo)}</p>` : ""}${c.lograr ? `<p><b>Qué queremos lograr</b>${escapar(c.lograr)}</p>` : ""}</div>` : ""}
      ${filasEjercicios(c, st.ejercicios)}
      ${c.trabajar ? (filasEjercicios(c, st.ejercicios) ? `<details class="ej-escrito"><summary>Ver la clase escrita</summary><p>${escapar(c.trabajar)}</p></details>` : `<p>${escapar(c.trabajar)}</p>`) : ""}
      <div class="al-plan-act__acc"><button type="button" class="enlace-suave" data-prevista-dada="${i}">Ya la dimos</button><button type="button" class="enlace-suave" data-prevista-editar="${i}">Editar</button>${filasEjercicios(c, st.ejercicios) ? `<button type="button" class="enlace-suave" data-prevista-mia="${i}">Guardar en Mis clases</button>` : ""}<button type="button" class="enlace-suave" data-prevista-borrar="${i}">Borrar</button></div></details>`).join("")
      || `<p class="texto-suave al-previstas__vacio">Dejá anotado lo que viene. Cuando den la clase, pasa a "Semana a semana" con su fecha.</p>`}
  </div>`;
}

/** Sumar alumnos a un grupo: buscador, selección múltiple y alta rápida de un alumno nuevo. */
function formAgregarAlGrupo(grupo, alGuardar) {
  const yaEstan = new Set(st.miembros.filter((x) => x.grupo_id === grupo.id).map((x) => x.alumno_id));
  const elegidos = new Set();
  let q = "", cambio = false;
  const m = modal({
    titulo: `Agregar alumnos a ${grupo.nombre}`,
    alCerrar: () => { if (cambio) alGuardar(); },
    contenido: `<div class="form al-agregar">
      <div class="campo" style="margin:0"><input type="search" id="ag-buscar" placeholder="Buscar por nombre o celular…" aria-label="Buscar alumno" autocomplete="off"></div>
      <div class="al-agregar__lista" id="ag-lista" role="group" aria-label="Alumnos"></div>
      <details class="al-agregar__nuevo" id="ag-nuevo-det"><summary>+ Crear un alumno nuevo</summary>
        <form id="ag-nuevo" class="al-agregar__nuevo-form">
          <div class="fila-2"><div class="campo"><label>Nombre</label><input name="nombre" required autocomplete="off"></div><div class="campo"><label>Apellido</label><input name="apellido" autocomplete="off"></div></div>
          <div class="campo"><label>Celular (opcional)</label><input name="celular" type="tel" inputmode="tel" placeholder="3455454907"></div>
          <button class="btn btn--secundario btn--bloque" type="submit">Crear y sumar al grupo</button>
        </form></details>
      <div class="carga-clases__pie"><button class="btn btn--primario btn--bloque btn--grande" id="ag-guardar" disabled>Elegí alumnos</button></div>
    </div>`,
  });
  const $m = (sel) => m.nodo.querySelector(sel);
  const pintar = () => {
    const t = q.trim().toLowerCase();
    const lista = st.alumnos.filter((a) => (a.activo !== false || elegidos.has(a.id)) && (!t || `${A.nombreAlumno(a)} ${a.celular || ""}`.toLowerCase().includes(t)));
    $m("#ag-lista").innerHTML = lista.map((a) => {
      const esta = yaEstan.has(a.id);
      return `<label class="al-agregar__fila${esta ? " al-agregar__fila--ya" : ""}"><input type="checkbox" value="${a.id}" ${esta || elegidos.has(a.id) ? "checked" : ""} ${esta ? "disabled" : ""}>
        ${avatarAlumno(a, A.nombreAlumno(a), { clase: "al-avatar--chico" })}
        <span class="al-agregar__txt"><b>${escapar(A.nombreAlumno(a))}</b><small>${[a.celular ? celularLegible(a.celular) : "", a.categoria ? nombreLargo(a.categoria) : "", esta ? "Ya está en el grupo" : ""].filter(Boolean).map(escapar).join(" · ") || "&nbsp;"}</small></span></label>`;
    }).join("") || `<p class="texto-suave" style="margin:8px 4px">${st.alumnos.length ? "No hay alumnos con ese nombre." : "Todavía no cargaste alumnos."} Crealo abajo.</p>`;
    pintarFotos($m("#ag-lista"));
    const b = $m("#ag-guardar");
    b.disabled = !elegidos.size;
    b.textContent = elegidos.size ? `Agregar ${elegidos.size} alumno${elegidos.size === 1 ? "" : "s"} al grupo` : "Elegí alumnos";
  };
  $m("#ag-buscar").oninput = (e) => { q = e.target.value; pintar(); };
  $m("#ag-lista").onchange = (e) => { const c = e.target.closest("input[type=checkbox]"); if (!c) return; c.checked ? elegidos.add(c.value) : elegidos.delete(c.value); pintar(); };
  if (!st.alumnos.length) $m("#ag-nuevo-det").open = true;
  $m("#ag-nuevo").onsubmit = (e) => {
    e.preventDefault();
    const f = e.target, d = datosFormulario(f);
    const cel = d.celular ? normalizarCelular(d.celular) : null;
    if (d.celular && !cel) return toast("Revisá el celular: característica sin 0 y número sin 15.", "error");
    conBoton(e.submitter, async () => {
      const nuevo = await A.guardarAlumno({ nombre: d.nombre.trim(), apellido: d.apellido.trim(), celular: cel, activo: true });
      await A.sumarAlGrupo(grupo.id, nuevo.id);
      st.alumnos.push(nuevo); st.alumnos.sort(A.porNombre);
      st.miembros.push({ grupo_id: grupo.id, alumno_id: nuevo.id });
      yaEstan.add(nuevo.id);
      cambio = true;
      f.reset();
      toast(`${nuevo.nombre} creado y sumado al grupo.`);
      pintar();
    });
  };
  $m("#ag-guardar").onclick = (e) => conBoton(e.currentTarget, async () => {
    for (const id of elegidos) await A.sumarAlGrupo(grupo.id, id);
    toast(`${elegidos.size === 1 ? "Alumno agregado" : elegidos.size + " alumnos agregados"} al grupo.`);
    cambio = true;
    m.cerrar();
  });
  pintar();
  setTimeout(() => $m("#ag-buscar").focus(), 50);
}

/* =================== FICHA =================== */
async function ficha(dueno) {
  const alumno = dueno.alumno_id ? st.alumnos.find((a) => a.id === dueno.alumno_id) : null;
  const grupo = dueno.grupo_id ? st.grupos.find((g) => g.id === dueno.grupo_id) : null;
  if (!alumno && !grupo) { toast("No se encontró.", "error"); return lista(); }
  history.replaceState(null, "", `#alumnos?${dueno.alumno_id ? "alumno=" + alumno.id : "grupo=" + grupo.id}`);
  cargando(panelRef);
  const [planes, semanas, propias, cobros] = await Promise.all([
    A.planesDe(dueno), A.semanasDe(dueno), A.clasesDe(dueno),
    (alumno ? Cobros.cobrosDeAlumno(alumno.id) : Cobros.cobrosDeGrupo(grupo.id)).catch((e) => { console.warn("[cobros]", e); return null; }), // null: la ficha se ve igual
  ]);
  const titulo = alumno ? A.nombreAlumno(alumno) : grupo.nombre;
  const clases = [...propias, ...A.semanasDeFijas(dueno, st)].sort((a, b) => new Date(a.inicio) - new Date(b.inicio));
  const miembros = grupo ? st.miembros.filter((x) => x.grupo_id === grupo.id).map((x) => st.alumnos.find((a) => a.id === x.alumno_id)).filter(Boolean).sort(A.porNombre) : [];
  const susGrupos = alumno ? st.miembros.filter((x) => x.alumno_id === alumno.id).map((x) => st.grupos.find((g) => g.id === x.grupo_id)).filter(Boolean) : [];
  const activo = planes.find((p) => p.estado === "activo");
  const anteriores = planes.filter((p) => p !== activo);
  const progreso = A.progresoGolpes(semanas);
  const repaso = repasar(semanas, st.ejercicios, hoyAR());
  const ahora = new Date();
  const enPie = clases.filter((r) => r.estado !== "cancelada");
  const canceladas = clases.filter((r) => r.estado === "cancelada").reverse();
  const motivos = await motivosDeReservas(canceladas.filter((r) => !r.fija)).catch((e) => { console.warn("[cancelaciones]", e); return new Map(); });
  const futuras = enPie.filter((r) => new Date(r.inicio) > ahora);
  const pasadas = enPie.filter((r) => new Date(r.inicio) <= ahora).reverse();
  const estaSemana = A.lunesDe();
  const semanaActual = semanas.find((s) => s.semana === estaSemana);
  const av = Math.round(A.avancePlan(activo) * 100);
  const cobrosDe = (r) => (cobros || []).filter((c) => claveClase(c) === (r.fija ? "f:" : "r:") + r.id);
  const filaClase = (r, pasada) => `<div class="al-clase${pasada ? " al-clase--pasada" : ""}"><b>${escapar(fechaHoraClase(r.inicio))}</b><span>${r.duracion_min} min${r.fija ? " · Fija" : ""}</span>
    <span class="cob-chips">${resumenCobroClase(cobrosDe(r))}</span><button type="button" class="enlace-suave" data-cobro-clase="${r.id}">${cobrosDe(r).length ? "Ver cobro" : "Anotar cobro"}</button><button type="button" class="enlace-suave" data-${r.fija ? "nosedio" : "suspender"}="${r.id}">${r.fija && !pasada ? "Cancelar solo esta" : "Cancelar clase"}</button></div>`;
  const filaCancelada = (r) => `<div class="al-clase al-clase--pasada"><b>${escapar(fechaHoraClase(r.inicio))}</b>${r.fija ? `<span class="ag-motivo">Clase fija, no se da</span>` : claseCancelada(r, motivos.get(r.id))}</div>`;

  panelRef.innerHTML = `
    <section class="al al-ficha">
      <button type="button" class="volver" id="al-volver"><span aria-hidden="true">‹</span> Alumnos</button>
      <div class="al-ficha__cab tarjeta">
        <button type="button" class="al-foto" data-foto aria-label="${(alumno || grupo).foto ? "Ver la foto" : "Poner una foto"}">${avatarAlumno(alumno || grupo, titulo, { grupo: !!grupo, clase: "al-avatar--grande" })}<span class="al-foto__cam" aria-hidden="true">📷</span></button>
        <div class="al-ficha__datos">
          <h2>${escapar(titulo)}</h2>
          <div class="chips">
            ${alumno?.categoria ? `<span class="chip">${escapar(nombreLargo(alumno.categoria))}</span>` : ""}
            ${(alumno?.nivel || grupo?.nivel) ? `<span class="chip">${escapar(alumno?.nivel || grupo?.nivel)}</span>` : ""}
            ${susGrupos.map((g) => `<button type="button" class="chip chip--link" data-ir-grupo="${g.id}">👥 ${escapar(g.nombre)}</button>`).join("")}
            ${grupo ? `<span class="chip">${miembros.length} alumno${miembros.length === 1 ? "" : "s"}</span>` : ""}
            ${alumno?.activo === false ? `<span class="chip">Ya no viene</span>` : ""}
          </div>
          ${alumno?.objetivo ? `<p class="al-ficha__obj">🏁 ${escapar(alumno.objetivo)}</p>` : ""}
          ${grupo?.descripcion ? `<p class="al-ficha__obj">${escapar(grupo.descripcion)}</p>` : ""}
          ${alumno?.notas ? `<p class="texto-suave al-ficha__notas">🔒 ${escapar(alumno.notas)}</p>` : ""}
        </div>
        <div class="al-ficha__acc">
          ${alumno?.celular ? `<a class="btn btn--wsp btn--chico" href="https://wa.me/${escapar(alumno.celular)}" target="_blank" rel="noopener">${WSP} ${escapar(celularLegible(alumno.celular))}</a>` : ""}
          <button class="btn btn--fantasma btn--chico" data-foto>${(alumno || grupo).foto ? "Ver foto" : "Poner foto"}</button>
          <button class="btn btn--fantasma btn--chico" id="al-editar">Editar</button>
          <button class="btn btn--fantasma btn--chico" id="al-borrar">Borrar</button>
        </div>
      </div>

      ${grupo ? `<div class="tarjeta al-bloque"><div class="al-bloque__tit"><h3>Alumnos del grupo <small class="texto-suave">(${miembros.length})</small></h3><button class="btn btn--primario btn--chico" id="al-agregar-miembros">+ Agregar alumnos</button></div>
        ${miembros.length ? `<div class="al-miembros">${miembros.map((a) => `<span class="al-miembro-wrap"><button type="button" class="al-miembro" data-ir-alumno="${a.id}">${avatarAlumno(a, A.nombreAlumno(a), { clase: "al-avatar--chico" })}${escapar(A.nombreAlumno(a))}${a.categoria ? `<small>${escapar(a.categoria)}</small>` : ""}</button><button type="button" class="al-miembro__quitar" data-quitar-miembro="${a.id}" aria-label="Quitar a ${escapar(A.nombreAlumno(a))} del grupo" title="Quitar del grupo">✕</button></span>`).join("")}</div>` : `<button type="button" class="al-vacio-mini al-vacio-mini--boton" id="al-agregar-vacio"><span aria-hidden="true">👥</span><span><b>Este grupo todavía no tiene alumnos.</b> Tocá acá para sumar alumnos que ya cargaste o crear uno nuevo.</span></button>`}
      </div>` : ""}

      ${hayQueRepasar(repaso) ? `${bloqueRepaso(repaso, (k) => A.GOLPES.find(([g]) => g === k)?.[1] || k, `<button type="button" class="btn btn--primario btn--chico" data-armar>Armar una clase con esto</button>`)}` : ""}

      <div class="al-grid">
        <div class="tarjeta al-bloque">
          <div class="al-bloque__tit"><h3>📋 Plan de trabajo</h3><span class="al-previstas__acc"><button class="btn btn--primario btn--chico" data-armar-plan>Armar plan</button><button class="enlace-suave" id="al-plan-nuevo">+ En blanco</button></span></div>
          ${activo ? `<div class="al-plan-act">
              <div class="al-plan-act__cab"><strong>${escapar(activo.titulo)}</strong><span class="texto-suave">${fechaLarga(activo.desde)}${activo.hasta ? " → " + fechaLarga(activo.hasta) : ""}</span></div>
              ${activo.objetivo ? `<p class="al-plan-act__obj">${escapar(activo.objetivo)}</p>` : ""}
              <div class="al-avance"><span class="al-barra al-barra--grande"><span style="width:${av}%"></span></span><b>${av}%</b></div>
              <ul class="al-objs" data-plan="${activo.id}">${(activo.objetivos || []).map((o, i) => `<li><label><input type="checkbox" data-obj="${i}" ${o.hecho ? "checked" : ""}> <span>${escapar(o.texto)}</span></label></li>`).join("") || `<li class="texto-suave">Sin objetivos. Editá el plan para sumarlos.</li>`}</ul>
              <div class="al-plan-act__acc"><button class="enlace-suave" data-editar-plan="${activo.id}">Editar plan</button><button class="enlace-suave" data-terminar-plan="${activo.id}">Marcar terminado</button></div>
              ${bloquePrevistas(activo)}
            </div>` : `<div class="al-vacio-mini"><span aria-hidden="true">📋</span><span>Sin plan activo. Creá uno con objetivos concretos para ir midiendo el avance, o empezá por <button type="button" class="enlace-suave" data-armar>armar una clase</button>.</span></div>`}
          ${anteriores.length ? `<details class="al-anteriores"><summary>Planes anteriores (${anteriores.length})</summary>${anteriores.map((p) => `<div class="al-ant"><span><b>${escapar(p.titulo)}</b><small>${fechaLarga(p.desde)}${p.hasta ? " → " + fechaLarga(p.hasta) : ""} · ${Math.round(A.avancePlan(p) * 100)}% logrado</small></span>
            <span><button class="enlace-suave" data-editar-plan="${p.id}">Ver</button>${p.estado === "terminado" ? `<button class="enlace-suave" data-reactivar-plan="${p.id}">Reactivar</button>` : ""}<button class="enlace-suave" data-borrar-plan="${p.id}">Borrar</button></span></div>`).join("")}</details>` : ""}
        </div>

        <div class="tarjeta al-bloque">
          <div class="al-bloque__tit"><h3>📈 Progreso por golpe</h3></div>
          ${progreso.length ? `<div class="al-prog">${progreso.map((g) => {
            const d = g.ultimo - g.primero;
            return `<div class="al-prog__fila"><span class="al-prog__nom">${escapar(g.nombre)}</span>
              <span class="al-prog__barra" title="${g.valores.map((v) => fechaLarga(v.semana) + ": " + v.valor).join(" · ")}"><span class="al-prog__ini" style="left:${g.primero * 10}%"></span><span class="al-prog__val" style="width:${g.ultimo * 10}%"></span></span>
              <b>${g.ultimo}</b><small class="al-prog__delta ${d > 0 ? "sube" : d < 0 ? "baja" : ""}">${g.valores.length > 1 ? (d > 0 ? "▲ +" + d : d < 0 ? "▼ " + d : "=") : ""}</small></div>`;
          }).join("")}</div>
          <p class="texto-suave" style="font-size:.78rem;margin:8px 0 0">La barra muestra la última evaluación; la marca, la primera. Se actualiza al evaluar en cada semana.</p>`
            : `<div class="al-vacio-mini"><span aria-hidden="true">📈</span><span>Todavía no hay evaluaciones. Al cargar una semana, abrí "Evaluar golpes" y puntuá de 1 a 10.</span></div>`}
        </div>
      </div>

      <div class="tarjeta al-bloque">
        <div class="al-bloque__tit"><h3>🗓️ Semana a semana</h3><button class="btn btn--primario btn--chico" id="al-semana-nueva">+ Semana</button></div>
        ${semanas.length ? `<ol class="al-timeline">${semanas.map((s) => {
          const plan = planes.find((p) => p.id === s.plan_id);
          const ev = s.evaluacion ? A.GOLPES.filter(([k]) => s.evaluacion[k]).map(([k, n]) => `<span class="al-ev">${escapar(n)} <b>${s.evaluacion[k]}</b></span>`).join("") : "";
          return `<li class="al-sem${s.semana === estaSemana ? " al-sem--actual" : ""}">
            <div class="al-sem__cab"><strong>${semanaTxt(s.semana)}</strong>${s.semana === estaSemana ? `<span class="estado estado--confirmada">Esta semana</span>` : ""}${plan ? `<small class="texto-suave">· ${escapar(plan.titulo)}</small>` : ""}
              <span class="al-sem__acc">${filasEjercicios(s, st.ejercicios) ? `<button class="enlace-suave" data-sem-mia="${s.id}">Guardar en Mis clases</button>` : ""}<button class="enlace-suave" data-editar-sem="${s.id}">Editar</button><button class="enlace-suave" data-borrar-sem="${s.id}">Borrar</button></span></div>
            ${s.trabajar ? `<div class="al-sem__txt"><span class="al-sem__et">🎯 A trabajar</span>${filasEjercicios(s, st.ejercicios) ? `<p>${escapar(s.trabajar.split("\n")[0])}</p>${s.trabajar.includes("\n") ? `<details class="ej-escrito"><summary>Ver la clase escrita</summary><p>${escapar(s.trabajar.split("\n").slice(1).join("\n").trim())}</p></details>` : ""}` : `<p>${escapar(s.trabajar)}</p>`}</div>` : ""}
            ${s.hecho ? `<div class="al-sem__txt"><span class="al-sem__et">📝 Cómo le fue</span><p>${escapar(s.hecho)}</p></div>` : s.semana <= estaSemana ? `<button class="enlace-suave al-sem__falta" data-editar-sem="${s.id}">+ Anotar cómo le fue</button>` : ""}
            ${filasEjercicios(s, st.ejercicios)}
            ${verCierre(s.cierre, !!grupo)}
            ${ev ? `<div class="al-sem__ev">${ev}</div>` : ""}
          </li>`;
        }).join("")}</ol>` : `<div class="al-vacio-mini"><span aria-hidden="true">🗓️</span><span>Anotá qué van a trabajar esta semana y, después de la clase, cómo le fue. Queda todo el historial acá.</span></div>`}
      </div>

      ${cobros ? (alumno ? bloqueCobrosAlumno(cobros) : bloqueCobrosGrupo(cobros)) : ""}

      <div class="tarjeta al-bloque">
        <div class="al-bloque__tit"><h3>🎾 Clases</h3><a class="btn btn--secundario btn--chico" href="#clases">Cargar clases</a></div>
        ${futuras.length ? `<div class="al-clases">${futuras.map((r) => filaClase(r)).join("")}</div>` : `<p class="texto-suave" style="margin:0">No tiene clases próximas. Al cargar clases, elegí ${alumno ? "este alumno" : "este grupo"} en la lista.</p>`}
        ${pasadas.length ? `<details class="al-anteriores"><summary>Clases anteriores (${pasadas.length})</summary><div class="al-clases">${pasadas.map((r) => filaClase(r, true)).join("")}</div></details>` : ""}
        ${canceladas.length ? `<details class="al-anteriores"><summary>Clases canceladas (${canceladas.length})</summary><div class="al-clases">${canceladas.map(filaCancelada).join("")}</div></details>` : ""}
      </div>
    </section>`;

  pintarFotos(panelRef);
  const volverAFicha = async () => { await recargar(); ficha(dueno); };
  $("#al-volver").onclick = () => { history.replaceState(null, "", "#alumnos"); lista(); };
  $("#al-editar").onclick = () => (alumno ? formAlumno(alumno, volverAFicha) : formGrupo(grupo, volverAFicha));
  $("#al-borrar").onclick = async () => {
    const msg = alumno ? `¿Borrar a ${titulo} con su plan y todo su seguimiento? Sus clases quedan cargadas. Si solo dejó de venir, mejor editalo y destildá "Sigue viniendo".` : `¿Borrar el grupo "${titulo}" con su plan y seguimiento? Los alumnos no se borran.`;
    if (!(await confirmar(msg, { si: "Borrar", peligro: true }))) return;
    await (alumno ? A.borrarAlumno(alumno) : A.borrarGrupo(grupo));
    toast("Borrado.");
    await recargar();
    history.replaceState(null, "", "#alumnos");
    lista();
  };
  $("#al-plan-nuevo").onclick = async () => {
    if (activo && !(await confirmar(`Ya hay un plan activo ("${activo.titulo}"). Si creás uno nuevo, el actual pasa a "terminado". ¿Seguir?`, { si: "Crear nuevo" }))) return;
    formPlan(dueno, {}, async () => { if (activo) await A.actualizarPlan(activo.id, { estado: "terminado" }); volverAFicha(); });
  };
  $("#al-semana-nueva").onclick = () => formSemana(dueno, planes, {}, volverAFicha);
  if (grupo) {
    const agregar = () => formAgregarAlGrupo(grupo, volverAFicha);
    $("#al-agregar-miembros").onclick = agregar;
    if ($("#al-agregar-vacio")) $("#al-agregar-vacio").onclick = agregar;
  }

  panelRef.querySelector(".al-ficha").onclick = async (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    const d = b.dataset;
    if (await escucharCobros(b, { cobros: cobros || [], alumno, alCambiar: volverAFicha })) return;
    if (escucharCancelacion(b, clases, volverAFicha)) return;
    const clase = clases.find((r) => r.id === (d.cobroClase || d.nosedio));
    if (d.cobroClase) return abrirCobroClase(clase.fija ? Cobros.claseDeFijo(clase.fija.ref, clase.fija.fecha, clase.fija.desde) : Cobros.claseDeReserva(clase), volverAFicha);
    if (d.nosedio) return abrirMotivo({ ...clase.fija, fijo: true }, clase.fija.fecha, volverAFicha);
    if ("foto" in d) return abrirFoto({ tabla: alumno ? "alumnos" : "alumno_grupos", fila: alumno || grupo, nombre: titulo, alCambiar: volverAFicha });
    if (d.ejercicio) return abrirEjercicio(b, volverAFicha, alumno?.mano);
    if (d.irGrupo) return ficha({ grupo_id: d.irGrupo });
    if (d.irAlumno) return ficha({ alumno_id: d.irAlumno });
    if (d.quitarMiembro) {
      const a = st.alumnos.find((x) => x.id === d.quitarMiembro);
      if (!(await confirmar(`¿Quitar a ${A.nombreAlumno(a)} de "${grupo.nombre}"? El alumno no se borra.`, { si: "Quitar" }))) return;
      await A.quitarDelGrupo(grupo.id, d.quitarMiembro);
      toast("Quitado del grupo.");
      return volverAFicha();
    }
    if (d.editarPlan) return formPlan(dueno, planes.find((p) => p.id === d.editarPlan), volverAFicha);
    if (d.terminarPlan) { await A.actualizarPlan(d.terminarPlan, { estado: "terminado" }); toast("Plan terminado. ¡Bien ahí!"); return volverAFicha(); }
    if (d.reactivarPlan) {
      if (activo) await A.actualizarPlan(activo.id, { estado: "terminado" });
      await A.actualizarPlan(d.reactivarPlan, { estado: "activo" });
      return volverAFicha();
    }
    if (d.borrarPlan && (await confirmar("¿Borrar este plan? Las semanas cargadas no se borran.", { si: "Borrar", peligro: true }))) { await A.borrarPlan(d.borrarPlan); return volverAFicha(); }
    if ("armarPlan" in d) { location.hash = `#plan?${alumno ? "alumno=" + alumno.id : "grupo=" + grupo.id}`; return; }
    if ("armar" in d) { location.hash = `#armar?${alumno ? "alumno=" + alumno.id : "grupo=" + grupo.id}`; return; }
    if (d.previstaMia || d.semMia) return conBoton(b, async () => {
      const c = d.semMia ? semanas.find((s) => s.id === d.semMia) : A.clasesPrevistas(activo)[Number(d.previstaMia)];
      const publico = publicoDe(grupo ? [grupo.nombre, grupo.descripcion] : susGrupos.map((g) => g.nombre));
      // De una semana ya dada no se copian las notas: son de ese alumno.
      await guardarClase({ titulo: c.titulo || c.trabajar.split("\n")[0].slice(0, 70) || "Clase", trabajar: d.semMia ? "" : c.trabajar, ejercicios: c.ejercicios, publico, nivel: nivelDe((alumno || grupo).nivel) });
      toast("Guardada en Mis clases, dentro de Armar clase.");
    });
    if ("previstaNueva" in d) return formClasePrevista(activo, null, volverAFicha);
    if (d.previstaEditar) return formClasePrevista(activo, Number(d.previstaEditar), volverAFicha);
    if (d.previstaBorrar) {
      const i = Number(d.previstaBorrar), previstas = A.clasesPrevistas(activo);
      if (!(await confirmar(`¿Borrar "${previstas[i].titulo}" del plan?`, { si: "Borrar", peligro: true }))) return;
      await A.actualizarPlan(activo.id, { clases: A.sinClasePrevista(previstas, i) });
      return volverAFicha();
    }
    if (d.previstaDada) {
      const i = Number(d.previstaDada), previstas = A.clasesPrevistas(activo);
      return formSemana(dueno, planes, { trabajar: A.textoDeClasePrevista(previstas[i]), ejercicios: previstas[i].ejercicios, plan_id: activo.id }, async () => {
        await A.actualizarPlan(activo.id, { clases: A.sinClasePrevista(previstas, i) });
        volverAFicha();
      });
    }
    if (d.editarSem) return formSemana(dueno, planes, semanas.find((s) => s.id === d.editarSem), volverAFicha);
    if (d.borrarSem && (await confirmar("¿Borrar las notas de esta semana?", { si: "Borrar", peligro: true }))) { await A.borrarSemana(d.borrarSem); return volverAFicha(); }
  };
  const objs = panelRef.querySelector(".al-objs[data-plan]");
  if (objs) objs.onchange = async (e) => {
    const c = e.target.closest("[data-obj]");
    if (!c) return;
    const nuevos = activo.objetivos.map((o, i) => (i === Number(c.dataset.obj) ? { ...o, hecho: c.checked } : o));
    activo.objetivos = nuevos;
    const pct = Math.round(A.avancePlan(activo) * 100);
    panelRef.querySelector(".al-avance .al-barra span").style.width = pct + "%";
    panelRef.querySelector(".al-avance b").textContent = pct + "%";
    try {
      await A.actualizarPlan(activo.id, { objetivos: nuevos });
      if (c.checked) toast(pct === 100 ? "¡Plan completo! 🏆" : "¡Objetivo logrado! 💪");
    } catch (err) {
      toast(err.message || "No se pudo guardar.", "error");
    }
  };
}
