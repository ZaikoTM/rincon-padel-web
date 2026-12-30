/**
 * RINCÓN PÁDEL — paginas/admin-armar.js
 * Panel → Armar clase (solo admin): propone una clase según el alumno, los minutos y qué trabajar; y guarda las que se repiten.
 */
import { $, cargando, conBoton, confirmar, escapar, modal, toast } from "../ui.js";
import { cartelError } from "../errores.js";
import * as A from "../servicios/alumnos.js";
import { DIFICULTAD, PUBLICOS, TIPOS, paraQuien, personas, svgCancha, tipoDe } from "../padel/ejercicios.js";
import { MINUTOS, armarClase, candidatos, hayQueRepasar, motivo, nivelDe, publicoDe, repasar, tituloClase, totalMin, yaVistos } from "../padel/armarClase.js";
import { listarEjercicios } from "../servicios/ejercicios.js";
import { listarVideos, videosDeEjercicio } from "../servicios/videosProfes.js";
import { borrarClase, guardarClase, listarClasesGuardadas } from "../servicios/clasesGuardadas.js";
import { mosaicoEjercicio, verEjercicio } from "../componentes/ejercicio.js";
import { verVideo } from "../componentes/videosProfes.js";
import { bloqueRepaso } from "../componentes/repaso.js";
import { hoyAR } from "../padel/tiempo.js";

const vacia = () => ({ vista: "armar", quien: "", minutos: 60, cuantos: 1, publico: "adultos", nivel: "", golpes: [], lista: null, titulo: "", trabajar: "", guardada: null });
const st = { ...vacia(), ejercicios: [], videos: [], alumnos: [], grupos: [], miembros: [], mias: [] };
let semanas = [], planes = [], panel;
const nombreGolpe = (k) => A.GOLPES.find(([g]) => g === k)?.[1] || "Varios golpes";
const ejercicio = (id) => st.ejercicios.find((e) => e.id === id);
const dueno = () => { const [t, id] = st.quien.split(":"); return id ? (t === "a" ? { alumno_id: id } : { grupo_id: id }) : null; };
const ficha = (d = dueno()) => d && (d.alumno_id ? st.alumnos.find((a) => a.id === d.alumno_id) : st.grupos.find((g) => g.id === d.grupo_id));
const nombre = () => { const f = ficha(); return f ? (dueno().alumno_id ? A.nombreAlumno(f) : f.nombre) : ""; };
const planActivo = () => planes.find((p) => p.estado === "activo");
const repaso = () => repasar(semanas, st.ejercicios, hoyAR());
const pedido = () => ({ publico: st.publico, nivel: st.nivel, cuantos: st.cuantos, golpes: st.golpes, repaso: repaso(), vistos: yaVistos(semanas, A.clasesPrevistas(planActivo())), nombreGolpe });

export async function pestañaArmar(p) {
  panel = p;
  cargando(panel);
  try {
    const [ejercicios, videos, alumnos, grupos, miembros, mias] = await Promise.all([listarEjercicios(), listarVideos().catch((e) => { console.warn("[videos]", e); return []; }), A.listarAlumnos(), A.listarGrupos(), A.listarMiembros(), listarClasesGuardadas()]);
    Object.assign(st, { ejercicios, videos, alumnos, grupos, miembros, mias });
    const q = new URLSearchParams(location.hash.split("?")[1] || ""), pide = q.get("alumno") ? "a:" + q.get("alumno") : q.get("grupo") ? "g:" + q.get("grupo") : null;
    if (pide) { Object.assign(st, vacia()); await elegirQuien(pide); history.replaceState(null, "", "#armar"); }
    else await elegirQuien(ficha() ? st.quien : "", false);
  } catch (e) { return cartelError(panel, e, { titulo: "No se pudo abrir Armar clase", reintentar: () => pestañaArmar(panel) }); }
  panel.onclick = tocar;
  pintar();
}

/** Trae lo que ya hizo y, si se pide, acomoda el nivel y si es para niños. La clase armada no se toca. */
async function elegirQuien(quien, acomodar = true) {
  st.quien = quien;
  const d = dueno(), f = ficha(d);
  if (!f) { st.quien = ""; semanas = []; planes = []; return; }
  [semanas, planes] = await Promise.all([A.semanasDe(d), A.planesDe(d)]);
  if (!acomodar) return;
  st.nivel = nivelDe(f.nivel);
  const son = d.alumno_id ? 1 : st.miembros.filter((m) => m.grupo_id === f.id).length;
  st.cuantos = Math.min(6, son) || 4;
  st.publico = publicoDe(d.grupo_id ? [f.nombre, f.descripcion] : st.miembros.filter((m) => m.alumno_id === f.id).map((m) => st.grupos.find((g) => g.id === m.grupo_id)?.nombre));
}

const seg = (k, ops) => `<div class="segmentado ar-seg" role="group">${ops.map(([v, x]) => `<button type="button" data-k="${k}" data-v="${v}" aria-pressed="${String(st[k]) === String(v)}">${escapar(x)}</button>`).join("")}</div>`;

function pintar() {
  if (!panel.isConnected) return;
  panel.innerHTML = `<section class="al" id="ar">
    <div class="al-cabecera"><div><h2 style="margin:0">Armar clase</h2><p class="texto-suave" style="margin:2px 0 0;font-size:.88rem">Privado: solo lo ven los administradores.</p></div>
      <div class="segmentado"><button type="button" data-k="vista" data-v="armar" aria-pressed="${st.vista === "armar"}">Armar</button><button type="button" data-k="vista" data-v="mias" aria-pressed="${st.vista === "mias"}">Mis clases (${st.mias.length})</button></div></div>
    ${st.vista === "mias" ? vistaMias() : vistaArmar()}</section>`;
  const quien = $("#ar-quien");
  if (quien) quien.onchange = async () => { quien.disabled = true; try { await elegirQuien(quien.value, !st.lista); } catch (e) { console.warn("[armar]", e); toast("No se pudo traer lo que hizo. Revisá la conexión.", "error"); st.quien = ""; semanas = []; planes = []; } pintar(); };
  panel.querySelectorAll("[data-min]").forEach((i) => { i.oninput = () => { st.lista[Number(i.dataset.min)].min = Number(i.value) || null; $("#ar-total").textContent = `${totalMin(st.lista)} min`; }; });
  for (const k of ["titulo", "trabajar"]) if ($(`#ar-${k}`)) $(`#ar-${k}`).oninput = (e) => { st[k] = e.target.value; };
}

function vistaArmar() {
  const r = repaso(), op = (v, x) => `<option value="${v}" ${v === st.quien ? "selected" : ""}>${escapar(x)}</option>`;
  const alumnos = st.alumnos.filter((a) => a.activo !== false || `a:${a.id}` === st.quien);
  return `<div class="tarjeta ar-form">
      <div class="campo"><label for="ar-quien">Para quién</label><select id="ar-quien"><option value="">Nadie en particular</option>
        ${alumnos.length ? `<optgroup label="Alumnos">${alumnos.map((a) => op("a:" + a.id, A.nombreAlumno(a))).join("")}</optgroup>` : ""}${st.grupos.length ? `<optgroup label="Grupos">${st.grupos.map((g) => op("g:" + g.id, g.nombre)).join("")}</optgroup>` : ""}</select></div>
      ${hayQueRepasar(r) ? bloqueRepaso(r, nombreGolpe) : ""}
      <div class="ar-opciones"><div class="campo"><label>Minutos</label>${seg("minutos", MINUTOS.map((m) => [m, m]))}</div>
        <div class="campo"><label>Alumnos</label>${seg("cuantos", [[1, "Individual"], [2, 2], [3, 3], [4, 4], [5, 5], [6, "6 o más"]])}</div>
        <div class="campo"><label>Es para</label>${seg("publico", Object.entries(PUBLICOS))}</div>
        <div class="campo ar-nivel"><label>Nivel</label>${seg("nivel", [["", "Todos"], ...DIFICULTAD.map((x) => [x, x])])}</div></div>
      <div class="campo"><label>Qué querés trabajar <small class="texto-suave">(uno o varios; si no elegís, sale variada)</small></label>
        <div class="chips">${A.GOLPES.map(([k, x]) => `<button type="button" class="chip-btn" data-golpe="${k}" aria-pressed="${st.golpes.includes(k)}">${escapar(x)}${r.golpes.some((g) => g.golpe === k) ? " ⚠" : ""}</button>`).join("")}</div></div>
      <button type="button" class="btn btn--${st.lista ? "secundario" : "primario"} btn--bloque" data-proponer>${st.lista ? "Proponer otra" : "Proponer clase"}</button>
    </div>
    ${st.lista ? vistaClase() : ""}`;
}

function vistaClase() {
  const p = pedido(), quien = nombre();
  return `<div class="tarjeta ar-clase" id="ar-clase">
    <div class="al-bloque__tit"><h3>La clase</h3><b id="ar-total" class="ar-total">${totalMin(st.lista)} min</b></div>
    <div class="ar-lista">${st.lista.map((x, i) => {
      const e = ejercicio(x.id), m = motivo(e, p), t = TIPOS[tipoDe(e)];
      return `<article class="ar-item"><button type="button" class="ar-item__ver" data-ver="${e.id}" aria-label="Ver ${escapar(e.nombre)}"><span class="ar-item__dib">${e.esquema?.length ? svgCancha(e.esquema, e.nombre) : `<i aria-hidden="true">${t.icono}</i>`}</span>
          <span class="ar-item__txt"><small>${escapar(x.parte || t.nombre)}</small><b>${escapar(e.nombre)}</b>${personas(e) ? `<small class="mos-personas">👥 ${personas(e)}</small>` : ""}${m ? `<em>${escapar(m)}</em>` : ""}</span></button>
        <div class="ar-item__acc"><label class="ar-min"><input type="number" min="1" max="180" inputmode="numeric" data-min="${i}" value="${x.min || ""}" aria-label="Minutos de ${escapar(e.nombre)}"> min</label>
          <button type="button" class="enlace-suave" data-cambiar="${i}">Cambiar</button>
          ${i ? `<button type="button" class="ar-ico" data-subir="${i}" aria-label="Subir ${escapar(e.nombre)}" title="Subir">↑</button>` : ""}<button type="button" class="ar-ico" data-sacar="${i}" aria-label="Quitar ${escapar(e.nombre)}" title="Quitar">✕</button></div></article>`;
    }).join("") || `<p class="texto-suave" style="margin:0">No hay ejercicios así. Sumá uno o cambiá lo que elegiste arriba.</p>`}</div>
    <button type="button" class="enlace-suave ar-sumar" data-sumar>+ Ejercicio</button>
    <div class="campo"><label for="ar-titulo">Título</label><input id="ar-titulo" autocomplete="off" value="${escapar(st.titulo)}"></div>
    <div class="campo"><label for="ar-trabajar">Qué me quiero acordar <small class="texto-suave">(opcional)</small></label><textarea id="ar-trabajar" rows="2" placeholder="Ej. Insistir con llegar antes a la bola alta">${escapar(st.trabajar)}</textarea></div>
    <div class="ar-pie"><button type="button" class="btn btn--primario" data-dejar ${quien ? "" : "disabled"}>${quien ? `Dejarla en las próximas de ${escapar(quien)}` : "Elegí un alumno para dejársela"}</button>
      <button type="button" class="btn btn--secundario" data-guardar>${st.guardada ? "Guardar cambios en Mis clases" : "Guardar en Mis clases"}</button></div>
    ${quien && !planActivo() ? `<p class="texto-suave ar-nota">Todavía no tiene un plan: se crea uno con esta clase y después le ponés los objetivos.</p>` : ""}
  </div>`;
}

const vistaMias = () => (st.mias.length ? `<div class="mos ar-mias">${st.mias.map((c) => {
  const lista = c.ejercicios.filter((x) => ejercicio(x.id));
  return `<article class="ar-mia"><b>${escapar(c.titulo)}</b><small>${escapar([`${totalMin(lista)} min`, paraQuien(c)].filter(Boolean).join(" · "))}</small>
    <ol>${lista.map((x) => `<li>${escapar(ejercicio(x.id).nombre)}</li>`).join("")}</ol>
    <div class="ar-mia__acc"><button type="button" class="btn btn--primario btn--chico" data-usar="${c.id}">Usar</button><button type="button" class="enlace-suave" data-borrar="${c.id}">Borrar</button></div></article>`;
}).join("")}</div>` : `<div class="tarjeta vacio al-vacio"><strong>Todavía no guardaste ninguna clase</strong><span class="texto-suave">Armá una y tocá "Guardar en Mis clases". También podés guardar una que ya diste desde la ficha del alumno.</span></div>`);

/** Elegir un ejercicio en mosaicos, con lo que más conviene primero. */
function elegir(tipo, titulo, alElegir) {
  const ya = st.lista.map((x) => ejercicio(x.id)).filter(Boolean), p = pedido();
  const m = modal({ titulo, contenido: `<div id="ar-elegir"></div>` });
  m.nodo.closest("dialog").classList.add("modal--ancho");
  const caja = m.nodo.querySelector("#ar-elegir");
  const dibujar = () => {
    const lista = candidatos(st.ejercicios, tipo, p, ya, false);
    caja.innerHTML = `<div class="mos-golpes"><div class="chips">${Object.entries(TIPOS).map(([k, t]) => `<button type="button" class="chip-btn" data-tipo="${k}" aria-pressed="${k === tipo}">${t.nombre}</button>`).join("")}</div></div>
      <p class="texto-suave ar-nota">Primero, los que más le convienen.</p>
      ${lista.length ? `<div class="mos">${lista.map((e) => mosaicoEjercicio(e, [e.nivel, motivo(e, p) || (e.golpe ? nombreGolpe(e.golpe) : "")].filter(Boolean).join(" · "))).join("")}</div>` : `<p class="texto-suave">No hay más ejercicios de este tipo.</p>`}`;
  };
  caja.onclick = (e) => {
    const b = e.target.closest("button");
    if (b?.dataset.tipo) { tipo = b.dataset.tipo; return dibujar(); }
    if (b?.dataset.ejercicio) { m.cerrar(); alElegir(b.dataset.ejercicio, tipo); pintar(); }
  };
  dibujar();
}

async function refrescarEjercicios() {
  [st.ejercicios, st.videos] = await Promise.all([listarEjercicios(), listarVideos()]);
  if (st.lista) st.lista = st.lista.filter((x) => ejercicio(x.id));
  if ($("#ar")) pintar();
}

async function dejarla() {
  const d = dueno(), quien = nombre(), clase = { titulo: st.titulo, trabajar: st.trabajar, ejercicios: st.lista };
  planes = await A.planesDe(d); // por si cambió en otra pantalla
  const plan = planActivo(), clases = A.conClasePrevista(A.clasesPrevistas(plan), clase);
  if (plan) await A.actualizarPlan(plan.id, { clases });
  else { const nuevo = await A.guardarPlan(d, { titulo: "Plan de trabajo" }); await A.actualizarPlan(nuevo.id, { clases }); }
  toast(`Listo: está en las próximas clases de ${quien}.`);
  const destino = d.alumno_id ? `alumno=${d.alumno_id}` : `grupo=${d.grupo_id}`;
  Object.assign(st, vacia());
  location.hash = `#alumnos?${destino}`;
}

async function tocar(e) {
  const b = e.target.closest("button");
  if (!b || !$("#ar")) return;
  const d = b.dataset;
  if (d.k) { st[d.k] = ["minutos", "cuantos"].includes(d.k) ? Number(d.v) : d.v; return pintar(); }
  if (d.golpe) { st.golpes = st.golpes.includes(d.golpe) ? st.golpes.filter((g) => g !== d.golpe) : [...st.golpes, d.golpe]; return pintar(); }
  if ("proponer" in d) {
    const propio = st.titulo && st.titulo !== st.sugerido; // si lo escribió, se respeta
    st.lista = armarClase(st.ejercicios, st.minutos, pedido(), (st.lista || []).map((x) => x.id));
    st.sugerido = tituloClase(st.golpes, nombreGolpe);
    if (!propio) st.titulo = st.sugerido;
    pintar();
    return $("#ar-clase").scrollIntoView({ behavior: "smooth", block: "start" });
  }
  if (d.ver || d.ejercicio) {
    const ej = ejercicio(d.ver || d.ejercicio);
    return ej && verEjercicio(ej, { golpes: A.GOLPES, mano: dueno()?.alumno_id ? ficha()?.mano || "diestro" : "diestro", videos: videosDeEjercicio(ej, st.videos), alCambiar: refrescarEjercicios, alVerVideo: (id) => { const v = st.videos.find((x) => x.id === id); if (v) verVideo(v, { alCambiar: refrescarEjercicios }); } });
  }
  if (d.cambiar) { const i = Number(d.cambiar); return elegir(tipoDe(ejercicio(st.lista[i].id)), "Cambiar ejercicio", (id, tipo) => { st.lista[i] = { id, parte: TIPOS[tipo].nombre, min: st.lista[i].min }; }); }
  if ("sumar" in d) return elegir("golpes", "Sumar ejercicio", (id, tipo) => { st.lista.push({ id, parte: TIPOS[tipo].nombre, min: 10 }); });
  if (d.subir) { const i = Number(d.subir); st.lista.splice(i - 1, 0, st.lista.splice(i, 1)[0]); return pintar(); }
  if (d.sacar) { st.lista.splice(Number(d.sacar), 1); return pintar(); }
  if ("dejar" in d) return st.lista.length ? conBoton(b, dejarla) : toast("Sumá al menos un ejercicio.", "error");
  if ("guardar" in d) return conBoton(b, async () => {
    const eraNueva = !st.guardada, fila = await guardarClase({ id: st.guardada, titulo: st.titulo, trabajar: st.trabajar, ejercicios: st.lista, publico: st.publico, nivel: st.nivel });
    st.guardada = fila.id;
    st.mias = await listarClasesGuardadas();
    toast(eraNueva ? "Guardada en Mis clases." : "Cambios guardados.");
    pintar();
  });
  if (d.usar) {
    const c = st.mias.find((x) => x.id === d.usar);
    Object.assign(st, { vista: "armar", guardada: c.id, titulo: c.titulo, sugerido: "", trabajar: c.trabajar, publico: c.publico || "adultos", nivel: c.nivel || "", golpes: [], lista: c.ejercicios.filter((x) => ejercicio(x.id)).map((x) => ({ ...x })) });
    pintar();
    return $("#ar").scrollIntoView({ block: "start" });
  }
  if (d.borrar) {
    const c = st.mias.find((x) => x.id === d.borrar);
    if (!(await confirmar(`¿Borrar "${c.titulo}" de Mis clases? Las que ya les dejaste a tus alumnos no se tocan.`, { si: "Borrar", peligro: true }))) return;
    await conBoton(b, async () => { await borrarClase(c.id); if (st.guardada === c.id) st.guardada = null; st.mias = await listarClasesGuardadas(); toast("Clase borrada."); pintar(); });
  }
}
