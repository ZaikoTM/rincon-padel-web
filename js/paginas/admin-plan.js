/**
 * RINCÓN PÁDEL — paginas/admin-plan.js
 * Panel → Armar plan (solo admin): un plan modelo de 4 u 8 clases según edad, nivel y cuántos son.
 * Se corrige lo que haga falta y se guarda en la ficha del alumno o del grupo.
 */
import { $, cargando, conBoton, confirmar, escapar, modal, toast } from "../ui.js";
import { cartelError } from "../errores.js";
import * as A from "../servicios/alumnos.js";
import { DIFICULTAD, PUBLICOS, TIPOS, personas, svgCancha, tipoDe } from "../padel/ejercicios.js";
import { hayQueRepasar, motivo, nivelDe, publicoDe, repasar, totalMin } from "../padel/armarClase.js";
import { CANTIDADES, EDADES, ETAPAS, MODELOS, armarPlan, clasesParaFicha, minutosDe, siguienteNumero } from "../padel/planes.js";
import { listarEjercicios } from "../servicios/ejercicios.js";
import { listarVideos, videosDeEjercicio } from "../servicios/videosProfes.js";
import { verEjercicio } from "../componentes/ejercicio.js";
import { elegirEjercicio } from "../componentes/elegirEjercicio.js";
import { verVideo } from "../componentes/videosProfes.js";
import { bloqueRepaso } from "../componentes/repaso.js";
import { hoyAR } from "../padel/tiempo.js";

const vacio = () => ({ quien: "", edad: "adultos", nivel: "Principiante", cantidad: 8, cuantos: 1, minutos: 60, reforzar: [], plan: null, tocado: false, abierta: null, solapa: "clases", opciones: false, modelos: null });
const st = { ...vacio(), ejercicios: [], videos: [], alumnos: [], grupos: [], miembros: [] };
let semanas = [], planes = [], panel;
const nombreGolpe = (k) => A.GOLPES.find(([g]) => g === k)?.[1] || "Varios golpes";
const ejercicio = (id) => st.ejercicios.find((e) => e.id === id);
const dueno = () => { const [t, id] = st.quien.split(":"); return id ? (t === "a" ? { alumno_id: id } : { grupo_id: id }) : null; };
const ficha = (d = dueno()) => d && (d.alumno_id ? st.alumnos.find((a) => a.id === d.alumno_id) : st.grupos.find((g) => g.id === d.grupo_id));
const nombre = () => { const f = ficha(); return f ? (dueno().alumno_id ? A.nombreAlumno(f) : f.nombre) : ""; };
const repaso = () => repasar(semanas, st.ejercicios, hoyAR());
const armar = () => { st.plan = armarPlan(st.ejercicios, { edad: st.edad, nivel: st.nivel, cantidad: st.cantidad, cuantos: st.cuantos, minutos: st.minutos, reforzar: st.reforzar, repaso: repaso() }); st.tocado = false; };

export async function pestañaPlan(p) {
  panel = p;
  cargando(panel);
  try {
    const [ejercicios, videos, alumnos, grupos, miembros] = await Promise.all([listarEjercicios(), listarVideos().catch((e) => { console.warn("[videos]", e); return []; }), A.listarAlumnos(), A.listarGrupos(), A.listarMiembros()]);
    Object.assign(st, { ejercicios, videos, alumnos, grupos, miembros });
    const q = new URLSearchParams(location.hash.split("?")[1] || ""), pide = q.get("alumno") ? "a:" + q.get("alumno") : q.get("grupo") ? "g:" + q.get("grupo") : null;
    if (pide) { Object.assign(st, vacio()); await elegirQuien(pide); history.replaceState(null, "", "#plan"); }
    else await elegirQuien(ficha() ? st.quien : "", false);
    if (!st.tocado) armar();
  } catch (e) { return cartelError(panel, e, { titulo: "No se pudo abrir Armar plan", reintentar: () => pestañaPlan(panel) }); }
  panel.onclick = tocar;
  pintar();
}

/** Trae lo que ya hizo y, si se pide, acomoda edad, nivel y cuántos son. */
async function elegirQuien(quien, acomodar = true) {
  st.quien = quien;
  const d = dueno(), f = ficha(d);
  if (!f) { st.quien = ""; semanas = []; planes = []; return; }
  [semanas, planes] = await Promise.all([A.semanasDe(d), A.planesDe(d)]);
  if (!acomodar) return;
  const suyos = d.grupo_id ? [f.nombre, f.descripcion] : st.miembros.filter((m) => m.alumno_id === f.id).map((m) => st.grupos.find((g) => g.id === m.grupo_id)?.nombre);
  const son = d.alumno_id ? 1 : st.miembros.filter((m) => m.grupo_id === f.id).length;
  Object.assign(st, { nivel: nivelDe(f.nivel) || "Principiante", cuantos: Math.min(6, son) || 4, edad: publicoDe(suyos) === "ninos" ? "medianos" : "adultos", reforzar: repaso().golpes.map((g) => g.golpe).filter((g) => g !== "tactica").slice(0, 2) }); // lo flojo entra solo
}

const seg = (k, ops) => `<div class="segmentado ar-seg" role="group">${ops.map(([v, x]) => `<button type="button" data-k="${k}" data-v="${v}" aria-pressed="${String(st[k]) === String(v)}">${escapar(x)}</button>`).join("")}</div>`;
const chips = (k, ops) => `<div class="chips pl-chips">${ops.map(([v, x]) => `<button type="button" class="chip-btn" data-k="${k}" data-v="${v}" aria-pressed="${String(st[k]) === String(v)}">${escapar(x)}</button>`).join("")}</div>`;

function pintar() {
  if (!panel.isConnected) return;
  panel.innerHTML = `<section class="al" id="pl">
    <div class="al-cabecera"><div><h2 style="margin:0">Armar plan</h2><p class="texto-suave" style="margin:2px 0 0;font-size:.88rem">Privado: solo lo ven los administradores.</p></div></div>
    ${vistaOpciones()}${vistaPlan()}</section>`;
  $(".pl-opciones").ontoggle = (e) => { st.opciones = e.target.open; };
  $(".pl-modelos").ontoggle = (e) => { if (e.target.open !== (st.modelos ?? !st.quien)) st.modelos = e.target.open; };
  const quien = $("#pl-quien");
  quien.onchange = async () => {
    quien.disabled = true;
    const tocado = st.tocado;
    try { await elegirQuien(quien.value, !tocado); } catch (e) { console.warn("[plan]", e); toast("No se pudo traer lo que hizo. Revisá la conexión.", "error"); st.quien = ""; semanas = []; planes = []; }
    if (!tocado) armar();
    pintar();
  };
}

function vistaOpciones() {
  const r = repaso(), op = (v, x) => `<option value="${v}" ${v === st.quien ? "selected" : ""}>${escapar(x)}</option>`;
  const alumnos = st.alumnos.filter((a) => a.activo !== false || `a:${a.id}` === st.quien);
  return `<div class="tarjeta ar-form">
    <div class="campo"><label for="pl-quien">Para quién</label><select id="pl-quien"><option value="">Nadie en particular (ver los modelos)</option>
      ${alumnos.length ? `<optgroup label="Alumnos">${alumnos.map((a) => op("a:" + a.id, A.nombreAlumno(a))).join("")}</optgroup>` : ""}${st.grupos.length ? `<optgroup label="Grupos">${st.grupos.map((g) => op("g:" + g.id, g.nombre)).join("")}</optgroup>` : ""}</select></div>
    ${hayQueRepasar(r) ? bloqueRepaso(r, nombreGolpe) : ""}
    <details class="pl-mas pl-modelos"${st.modelos ?? !st.quien ? " open" : ""}><summary>Los 6 planes modelo</summary><div class="pl-modelos__lista">${Object.keys(PUBLICOS).flatMap((pub) => DIFICULTAD.map((n) => `<button type="button" data-modelo="${pub}|${n}" aria-pressed="${EDADES[st.edad].publico === pub && st.nivel === n}"><b>${escapar(MODELOS[pub][n].titulo)}</b><small>${escapar(PUBLICOS[pub])} · ${n}</small></button>`)).join("")}</div></details>
    <div class="ar-opciones">
      <div class="campo"><label>Clases</label>${seg("cantidad", CANTIDADES.map((n) => [n, `${n} clases`]))}</div>
      <div class="campo"><label>Son</label>${seg("cuantos", [[1, "Individual"], [2, 2], [3, 3], [4, 4], [5, 5], [6, "6+"]])}</div>
      <div class="campo ar-nivel"><label>Nivel</label>${seg("nivel", DIFICULTAD.map((x) => [x, x]))}</div></div>
    <details class="pl-mas pl-opciones"${st.opciones ? " open" : ""}><summary>Edad, minutos y golpes a reforzar <small>${escapar([EDADES[st.edad].nombre, `${st.minutos} min`, ...st.reforzar.map(nombreGolpe)].join(" · "))}</small></summary>
      <div class="ar-opciones"><div class="campo"><label>Edad</label>${chips("edad", Object.entries(EDADES).map(([k, e]) => [k, e.nombre]))}</div>
      <div class="campo"><label>Minutos</label>${seg("minutos", minutosDe(st.edad).map((m) => [m, m]))}</div>
      <div class="campo"><label>Reforzar</label><div class="chips pl-chips">${A.GOLPES.filter(([k]) => k !== "tactica").map(([k, x]) => `<button type="button" class="chip-btn" data-golpe="${k}" aria-pressed="${st.reforzar.includes(k)}">${escapar(x)}</button>`).join("")}</div></div></div></details>
  </div>`;
}

const dibujo = (e) => (e.esquema?.length ? svgCancha(e.esquema, e.nombre) : `<i aria-hidden="true">${TIPOS[tipoDe(e)].icono}</i>`);
const deClase = (c) => c.ejercicios.filter((x) => ejercicio(x.id));

/** El plan entero entra en una pantalla: mosaicos chicos, y el detalle solo de la clase que se toca. */
function vistaPlan() {
  const p = st.plan, quien = nombre();
  const solapas = { clases: ["Clases", vistaClases], lograr: ["Qué queremos lograr", () => `<ul class="pl-objs">${p.objetivos.map((o) => `<li>${escapar(o)}</li>`).join("")}</ul>`], consejos: ["Consejos para la edad", () => `<ul class="pl-objs">${EDADES[st.edad].consejos.map((x) => `<li>${escapar(x)}</li>`).join("")}</ul>`] };
  return `<div class="pl tarjeta">
    <header class="pl-tapa"><div><h3>${escapar(p.titulo)}</h3><p>${escapar(p.objetivo)}</p></div>
      <div class="pl-tapa__acc"><button type="button" class="btn btn--primario btn--chico" data-guardar ${quien ? "" : "disabled"}>${quien ? "Guardar en su ficha" : "Elegí un alumno para guardarlo"}</button><button type="button" class="enlace-suave" data-textos>Editar textos</button></div></header>
    <div class="pl-solapas" role="group">${Object.entries(solapas).map(([k, [x]]) => `<button type="button" data-solapa="${k}" aria-pressed="${st.solapa === k}">${x}</button>`).join("")}</div>
    ${solapas[st.solapa][1]()}</div>`;
}

function vistaClases() {
  const { clases } = st.plan, c = clases[st.abierta];
  return `<div class="pl-clases">${clases.map((x, i) => `<button type="button" class="pl-clase pl-e${x.etapa}" data-clase="${i}" aria-expanded="${i === st.abierta}"${i === st.abierta ? ` aria-controls="pl-detalle"` : ""}>
      <i>${i + 1}</i><span><b>${escapar(x.titulo)}</b><small>${ETAPAS[x.etapa].nombre}</small></span></button>`).join("")}</div>
    ${c ? vistaDetalle(c) : `<p class="texto-suave pl-pista">Tocá una clase para ver qué se trabaja y sus ejercicios.</p>`}`;
}

function vistaDetalle(c) {
  const lista = deClase(c);
  return `<section class="pl-detalle pl-e${c.etapa}" id="pl-detalle">
    <div class="pl-detalle__cab"><h4>Clase ${st.abierta + 1}: ${escapar(c.titulo)}</h4><small>${totalMin(lista)} min</small>
      <button type="button" class="btn btn--secundario btn--chico" data-cambiar-clase="${st.abierta}">Cambiar</button><button type="button" class="enlace-suave" data-ocultar>Ocultar</button></div>
    <div class="pl-detalle__dos"><dl>${[["Qué trabajamos", c.trabajar], ["Objetivo", c.objetivo], ["Qué queremos lograr", c.lograr]].map(([k, v]) => `<div><dt>${k}</dt><dd>${escapar(v)}</dd></div>`).join("")}</dl>
      <div class="pl-minis">${lista.map((x) => { const e = ejercicio(x.id); return `<button type="button" class="pl-mini" data-ver="${e.id}"><span class="pl-mini__dib">${dibujo(e)}</span><span>${escapar(e.nombre)}</span><em>${x.min || "–"} min</em></button>`; }).join("")}</div></div>
  </section>`;
}

function abrirEjercicio(id) {
  const ej = ejercicio(id);
  if (ej) verEjercicio(ej, { golpes: A.GOLPES, mano: dueno()?.alumno_id ? ficha()?.mano || "diestro" : "diestro", videos: videosDeEjercicio(ej, st.videos), alCambiar: refrescar, alVerVideo: (v) => { const x = st.videos.find((y) => y.id === v); if (x) verVideo(x, { alCambiar: refrescar }); } });
}
async function refrescar() {
  [st.ejercicios, st.videos] = await Promise.all([listarEjercicios(), listarVideos().catch(() => st.videos)]);
  if ($("#pl")) pintar();
}

/** Una clase del plan: todo se puede cambiar. Lo que se cambia queda en el plan que está en pantalla. */
function verClase(i) {
  const c = st.plan.clases[i], m = modal({ titulo: `Clase ${i + 1} de ${st.plan.clases.length}`, contenido: `<div id="pl-ver" class="pl-ver"></div>`, alCerrar: () => { if ($("#pl")) pintar(); } });
  m.nodo.closest("dialog").classList.add("modal--ancho");
  const caja = m.nodo.querySelector("#pl-ver"), cambio = () => { st.tocado = true; };
  const pedido = () => ({ publico: EDADES[st.edad].publico, nivel: st.nivel, cuantos: st.cuantos, golpes: c.golpes, repaso: repaso(), nombreGolpe });
  const elegir = (tipo, titulo, alElegir) => elegirEjercicio({ ejercicios: st.ejercicios, tipo, titulo, pedido: pedido(), ya: deClase(c).map((x) => ejercicio(x.id)), nombreGolpe, alElegir: (id, t) => { alElegir(id, t); cambio(); dibujar(); } });
  const campo = (k, x, filas = 2) => `<div class="campo"><label for="pl-${k}">${x}</label><textarea id="pl-${k}" rows="${filas}" data-campo="${k}">${escapar(c[k])}</textarea></div>`;
  function dibujar() {
    const vistos = new Set(st.plan.clases.slice(0, i).flatMap((x) => x.ejercicios.map((e) => e.id))), p = pedido();
    c.ejercicios = deClase(c);
    caja.innerHTML = `<div class="campo"><label for="pl-titulo">Título</label><input id="pl-titulo" data-campo="titulo" autocomplete="off" value="${escapar(c.titulo)}"></div>
      <div class="pl-campos">${campo("trabajar", "Qué trabajamos", 3)}${campo("objetivo", "Objetivo", 3)}${campo("lograr", "Qué queremos lograr", 3)}</div>
      <div class="al-bloque__tit"><h3>Ejercicios</h3><b class="ar-total" id="pl-total">${totalMin(c.ejercicios)} min</b></div>
      <div class="ar-lista">${c.ejercicios.map((x, n) => { const e = ejercicio(x.id), aviso = vistos.has(e.id) ? "Vuelve: subile la dificultad" : motivo(e, p); return `<article class="ar-item"><button type="button" class="ar-item__ver" data-ver="${e.id}" aria-label="Ver ${escapar(e.nombre)}"><span class="ar-item__dib">${dibujo(e)}</span>
        <span class="ar-item__txt"><small>${escapar(x.parte || TIPOS[tipoDe(e)].nombre)}</small><b>${escapar(e.nombre)}</b>${personas(e) ? `<small class="mos-personas">👥 ${personas(e)}</small>` : ""}${aviso ? `<em>${escapar(aviso)}</em>` : ""}</span></button>
        <div class="ar-item__acc"><label class="ar-min"><input type="number" min="1" max="180" inputmode="numeric" data-min="${n}" value="${x.min || ""}" aria-label="Minutos de ${escapar(e.nombre)}"> min</label>
          <button type="button" class="enlace-suave" data-cambiar="${n}">Cambiar</button>${n ? `<button type="button" class="ar-ico" data-subir="${n}" aria-label="Subir ${escapar(e.nombre)}" title="Subir">↑</button>` : ""}<button type="button" class="ar-ico" data-sacar="${n}" aria-label="Quitar ${escapar(e.nombre)}" title="Quitar">✕</button></div></article>`; }).join("") || `<p class="texto-suave" style="margin:0">Sin ejercicios todavía.</p>`}</div>
      <button type="button" class="enlace-suave ar-sumar" data-sumar>+ Ejercicio</button>
      <button type="button" class="btn btn--primario btn--bloque" data-listo>Listo</button>`;
  }
  caja.oninput = (e) => {
    const d = e.target.dataset;
    if (d.campo) c[d.campo] = e.target.value;
    else if (d.min) { c.ejercicios[Number(d.min)].min = Number(e.target.value) || null; caja.querySelector("#pl-total").textContent = `${totalMin(c.ejercicios)} min`; }
    cambio();
  };
  caja.onclick = (e) => {
    const d = e.target.closest("button")?.dataset, l = c.ejercicios;
    if (!d) return;
    if (d.ver) return abrirEjercicio(d.ver);
    if (d.cambiar) { const n = Number(d.cambiar); return elegir(tipoDe(ejercicio(l[n].id)), "Cambiar ejercicio", (id, t) => { l[n] = { id, parte: TIPOS[t].nombre, min: l[n].min }; }); }
    if ("sumar" in d) return elegir("golpes", "Sumar ejercicio", (id, t) => { l.push({ id, parte: TIPOS[t].nombre, min: 10 }); });
    if (d.subir) { const n = Number(d.subir); l.splice(n - 1, 0, l.splice(n, 1)[0]); cambio(); return dibujar(); }
    if (d.sacar) { l.splice(Number(d.sacar), 1); cambio(); return dibujar(); }
    if ("listo" in d) { if (!c.titulo.trim()) return toast("Poné un título a la clase.", "error"); m.cerrar(); }
  };
  dibujar();
}

function editarTextos() {
  const p = st.plan, m = modal({ titulo: "Título y objetivos", contenido: `<form class="form" id="f-pl">
    <div class="campo"><label for="pl-t">Título</label><input id="pl-t" required autocomplete="off" value="${escapar(p.titulo)}"></div>
    <div class="campo"><label for="pl-o">Objetivo del plan</label><textarea id="pl-o" rows="3">${escapar(p.objetivo)}</textarea></div>
    <div class="campo"><label for="pl-l">Qué queremos lograr <small class="texto-suave">(uno por renglón)</small></label><textarea id="pl-l" rows="9">${escapar(p.objetivos.join("\n"))}</textarea></div>
    <button class="btn btn--primario btn--bloque">Listo</button></form>` });
  m.nodo.querySelector("#f-pl").onsubmit = (e) => {
    e.preventDefault();
    const v = (id) => m.nodo.querySelector(id).value.trim();
    if (!v("#pl-t")) return toast("Poné un título al plan.", "error");
    Object.assign(p, { titulo: v("#pl-t"), objetivo: v("#pl-o"), objetivos: v("#pl-l").split("\n").map((x) => x.trim()).filter(Boolean) });
    st.tocado = true;
    m.cerrar();
    pintar();
  };
}

/** Si ya tiene un plan en marcha, se elige: sumarle estas clases o empezar uno nuevo. */
const queHacer = (activo, quien) => new Promise((ok) => {
  let r = "";
  const faltan = A.clasesPrevistas(activo).length;
  const m = modal({ titulo: "Ya tiene un plan", alCerrar: () => ok(r), contenido: `<p>${escapar(quien)} está con “${escapar(activo.titulo)}”${faltan ? `, con ${faltan} ${faltan === 1 ? "clase" : "clases"} por dar` : ""}.</p>
    <div class="pl-elegir"><button type="button" class="btn btn--primario btn--bloque" data-r="sumar">Sumar estas clases al que tiene</button><p class="texto-suave ar-nota">Van después de las que faltan, con los objetivos nuevos.</p>
    <button type="button" class="btn btn--secundario btn--bloque" data-r="nuevo">Empezar el plan nuevo</button><p class="texto-suave ar-nota">El actual queda en planes anteriores, con todo lo escrito. Lo podés reactivar.</p></div>` });
  m.nodo.onclick = (e) => { const b = e.target.closest("[data-r]"); if (b) { r = b.dataset.r; m.cerrar(); } };
});

async function guardar(b) {
  const d = dueno(), quien = nombre(), p = st.plan;
  if (p.clases.some((c) => !c.titulo.trim())) return toast("Hay una clase sin título.", "error");
  planes = await A.planesDe(d); // por si cambió en otra pantalla
  const activo = planes.find((x) => x.estado === "activo"), modo = activo ? await queHacer(activo, quien) : "nuevo";
  if (!modo) return;
  await conBoton(b, async () => {
    const limpias = (desde) => clasesParaFicha(p, desde).reduce((l, c) => A.conClasePrevista(l, c), []);
    const objetivos = p.objetivos.map((texto) => ({ texto, hecho: false }));
    if (modo === "sumar") {
      const ya = A.clasesPrevistas(activo), suyos = activo.objetivos || [];
      const dadas = semanas.filter((s) => s.plan_id === activo.id).map((s) => ({ titulo: s.trabajar || "" }));
      await A.actualizarPlan(activo.id, { clases: [...ya, ...limpias(siguienteNumero([...ya, ...dadas]))], objetivos: [...suyos, ...objetivos.filter((o) => !suyos.some((x) => x.texto === o.texto))] });
    } else {
      const nuevo = await A.guardarPlan(d, { titulo: p.titulo, objetivo: p.objetivo, objetivos });
      await A.actualizarPlan(nuevo.id, { clases: limpias(1) });
      if (activo) await A.actualizarPlan(activo.id, { estado: "terminado" });
    }
    toast(`Listo: el plan está en la ficha de ${quien}.`);
    Object.assign(st, vacio());
    location.hash = `#alumnos?${d.alumno_id ? `alumno=${d.alumno_id}` : `grupo=${d.grupo_id}`}`;
  });
}

async function tocar(e) {
  const b = e.target.closest("button");
  if (!b || !$("#pl")) return;
  const d = b.dataset;
  if (d.k || d.golpe || d.modelo) {
    const [publico, nivel] = (d.modelo || "").split("|");
    if (d.modelo ? EDADES[st.edad].publico === publico && st.nivel === nivel : d.k && String(st[d.k]) === d.v) return;
    if (st.tocado && !(await confirmar("Si cambiás esto se arma el plan de nuevo y se pierde lo que corregiste.", { si: "Armar de nuevo" }))) return;
    if (d.modelo) {
      if (EDADES[st.edad].publico !== publico) st.edad = publico === "ninos" ? "medianos" : "adultos";
      st.nivel = nivel;
    } else if (d.k) st[d.k] = ["cantidad", "cuantos", "minutos"].includes(d.k) ? Number(d.v) : d.v;
    else st.reforzar = st.reforzar.includes(d.golpe) ? st.reforzar.filter((g) => g !== d.golpe) : [...st.reforzar, d.golpe];
    if (!minutosDe(st.edad).includes(st.minutos)) st.minutos = 60;
    if (st.abierta >= st.cantidad) st.abierta = null;
    armar();
    return pintar();
  }
  if (d.clase || "ocultar" in d) {
    st.abierta = d.clase && Number(d.clase) !== st.abierta ? Number(d.clase) : null;
    pintar();
    return $("#pl-detalle")?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }
  if (d.solapa) { st.solapa = d.solapa; return pintar(); }
  if (d.cambiarClase) return verClase(Number(d.cambiarClase));
  if (d.ejercicio || d.ver) return abrirEjercicio(d.ejercicio || d.ver);
  if ("textos" in d) return editarTextos();
  if ("guardar" in d) return guardar(b).catch((err) => { console.warn("[plan]", err); toast(err.message || "No se pudo guardar.", "error"); });
}
