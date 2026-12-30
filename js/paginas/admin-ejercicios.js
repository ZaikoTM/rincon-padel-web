/**
 * RINCÓN PÁDEL — paginas/admin-ejercicios.js
 * Panel → Ejercicios y Panel → Videos (solo admin): la biblioteca del profe y los entrenadores explicando, en mosaicos.
 */
import { $, cargando, escapar } from "../ui.js";
import { cartelError } from "../errores.js";
import { GOLPES } from "../servicios/alumnos.js";
import { DIFICULTAD, PUBLICOS, TIPOS, filtrarEjercicios, porNivel, tipoDe } from "../padel/ejercicios.js";
import { listarEjercicios } from "../servicios/ejercicios.js";
import { TEMAS, listarVideos, nombreTema, porTema, videosDeEjercicio } from "../servicios/videosProfes.js";
import { formEjercicio, mosaicoEjercicio, verEjercicio } from "../componentes/ejercicio.js";
import { formVideo, mosaicoVideo, verVideo } from "../componentes/videosProfes.js";

const st = { ejercicios: [], videos: [], tipo: "calor", golpe: "", publico: "", nivel: "", cuantos: "", fav: "", buscar: "", tema: "volea", quien: "", buscarV: "" };
const nombreGolpe = (k) => GOLPES.find(([g]) => g === k)?.[1] || "Varios golpes";
const chips = (k, ops) => `<div class="chips">${ops.map(([v, x]) => `<button type="button" class="chip-btn" data-k="${k}" data-v="${v}" aria-pressed="${st[k] === v}">${escapar(x)}</button>`).join("")}</div>`;
const vacio = (t, s) => `<div class="tarjeta vacio al-vacio"><strong>${t}</strong><span class="texto-suave">${s}</span></div>`;
const seccion = (titulo, cuerpo) => `<section class="mos-grupo"><h3>${escapar(titulo)}</h3><div class="mos">${cuerpo}</div></section>`;

async function traer(panel, reintentar) {
  cargando(panel);
  try {
    [st.ejercicios, st.videos] = await Promise.all([listarEjercicios(), listarVideos().catch((e) => { console.warn("[videos]", e); return []; })]);
    return true;
  } catch (e) { cartelError(panel, e, { titulo: "No se pudieron cargar los ejercicios", reintentar }); return false; }
}
/** Vuelve a dibujar sin perder el lugar del cursor en el buscador. */
function buscador(clave, pintar) {
  const i = $("#mos-buscar");
  i.oninput = () => { st[clave] = i.value; const pos = i.selectionStart; pintar(); const n = $("#mos-buscar"); n.focus(); n.setSelectionRange(pos, pos); };
}
const abrirVideo = (id, alCambiar) => { const v = st.videos.find((x) => x.id === id); if (v) verVideo(v, { alCambiar }); };

export async function pestañaEjercicios(panel) {
  if (!(await traer(panel, () => pestañaEjercicios(panel)))) return;
  const refrescar = async () => { st.ejercicios = await listarEjercicios(); if ($("#mos-ejercicios")) pintar(); };
  const mosaico = (e) => mosaicoEjercicio(e, [PUBLICOS[e.publico], e.golpe ? nombreGolpe(e.golpe) : ""].filter(Boolean).join(" · ") || "Para todos");
  function pintar() {
    const q = st.buscar.trim().toLowerCase();
    const visibles = filtrarEjercicios(st.ejercicios, st).filter((e) => !st.fav || e.favorito);
    const deTipo = visibles.filter((e) => tipoDe(e) === st.tipo);
    const golpes = GOLPES.filter(([k]) => deTipo.some((e) => e.golpe === k));
    if (st.golpe && !golpes.some(([k]) => k === st.golpe)) st.golpe = "";
    const lista = q ? visibles.filter((e) => `${e.nombre} ${nombreGolpe(e.golpe)} ${TIPOS[tipoDe(e)].nombre} ${e.objetivo || ""} ${e.idea}`.toLowerCase().includes(q)) : deTipo.filter((e) => st.tipo !== "golpes" || !st.golpe || e.golpe === st.golpe);
    panel.innerHTML = `<section class="al" id="mos-ejercicios">
      <div class="al-cabecera"><div><h2 style="margin:0">Ejercicios</h2><p class="texto-suave" style="margin:2px 0 0;font-size:.88rem">Privado: solo lo ven los administradores.</p></div>
        <div class="al-cabecera__btns"><button type="button" class="btn btn--primario btn--chico" data-nuevo>+ Ejercicio</button></div></div>
      <div class="mos-tipos" role="group" aria-label="Tipo de ejercicio">${Object.entries(TIPOS).map(([k, t]) => `<button type="button" data-k="tipo" data-v="${k}" aria-pressed="${!q && st.tipo === k}"><i aria-hidden="true">${t.icono}</i><b>${t.nombre}</b><small>${visibles.filter((e) => tipoDe(e) === k).length}</small></button>`).join("")}</div>
      <div class="mos-filtros">${chips("publico", [["", "Todos"], ...Object.entries(PUBLICOS)])}${chips("nivel", [["", "Todos los niveles"], ...DIFICULTAD.map((x) => [x, x])])}${chips("cuantos", [["", "Cualquier cantidad"], ["1", "Individual"], ["2", "2 alumnos"], ["3", "3"], ["4", "4"], ["6", "6 o más"]])}<div class="chips"><button type="button" class="chip-btn" data-k="fav" data-v="${st.fav ? "" : "si"}" aria-pressed="${Boolean(st.fav)}">★ Favoritos</button></div>
        <div class="campo"><input type="search" id="mos-buscar" placeholder="Buscar un ejercicio…" aria-label="Buscar un ejercicio" value="${escapar(st.buscar)}"></div></div>
      ${!q && st.tipo === "golpes" && golpes.length > 1 ? `<div class="mos-golpes">${chips("golpe", [["", "Todos los golpes"], ...golpes])}</div>` : ""}
      ${porNivel(lista).map((g) => seccion(g.nivel, g.ejercicios.map(mosaico).join(""))).join("") || vacio(st.ejercicios.length ? "No hay ejercicios así" : "Todavía no hay ejercicios", st.ejercicios.length ? st.fav ? "Abrí un ejercicio y tocá Hacer favorito para tenerlo a mano acá." : "Probá con otro tipo, otro nivel o sacando un filtro." : "Cargá qué hacés, cómo lo explicás, qué corregir, un dibujo y un video.")}
    </section>`;
    buscador("buscar", pintar);
  }
  panel.onclick = (e) => {
    const b = e.target.closest("button");
    if (!b || !$("#mos-ejercicios")) return;
    if (b.dataset.k) { st[b.dataset.k] = b.dataset.v; if (b.dataset.k === "tipo") { st.buscar = ""; st.golpe = ""; } return pintar(); }
    if ("nuevo" in b.dataset) return formEjercicio({ tipo: st.tipo }, { golpes: GOLPES, alGuardar: refrescar });
    const ej = st.ejercicios.find((x) => x.id === b.dataset.ejercicio);
    if (ej) verEjercicio(ej, { golpes: GOLPES, videos: videosDeEjercicio(ej, st.videos), alCambiar: refrescar, alVerVideo: (id) => abrirVideo(id, async () => { st.videos = await listarVideos(); }) });
  };
  pintar();
}

export async function pestañaVideos(panel) {
  if (!(await traer(panel, () => pestañaVideos(panel)))) return;
  const refrescar = async () => { st.videos = await listarVideos(); if ($("#mos-videos")) pintar(); };
  function pintar() {
    const q = st.buscarV.trim().toLowerCase(), temas = porTema(st.videos), vistos = st.videos.filter((v) => v.visto).length;
    if (!temas.some((t) => t.clave === st.tema)) st.tema = temas[0]?.clave ?? "";
    const quienes = [...new Set(st.videos.map((v) => v.entrenador).filter(Boolean))].map((n) => [n, st.videos.filter((v) => v.entrenador === n).length]).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "es"));
    const todos = Boolean(q || st.quien);
    const lista = todos ? st.videos.filter((v) => (!st.quien || v.entrenador === st.quien) && (!q || `${v.titulo} ${v.entrenador} ${nombreTema(v.golpe)} ${v.aprender}`.toLowerCase().includes(q))) : temas.find((t) => t.clave === st.tema)?.videos || [];
    panel.innerHTML = `<section class="al" id="mos-videos">
      <div class="al-cabecera"><div><h2 style="margin:0">Videos</h2><p class="texto-suave" style="margin:2px 0 0;font-size:.88rem">Entrenadores explicando cada golpe, para que aprendas vos.${st.videos.length ? ` Viste ${vistos} de ${st.videos.length}.` : ""}</p></div>
        <div class="al-cabecera__btns"><button type="button" class="btn btn--primario btn--chico" data-nuevo>+ Video</button></div></div>
      <div class="mos-filtros"><div class="campo"><select id="mos-quien" aria-label="Entrenador"><option value="">Todos los entrenadores</option>${quienes.map(([n, c]) => `<option value="${escapar(n)}" ${n === st.quien ? "selected" : ""}>${escapar(n)} (${c})</option>`).join("")}</select></div>
        <div class="campo"><input type="search" id="mos-buscar" placeholder="Buscar por golpe o palabra…" aria-label="Buscar un video" value="${escapar(st.buscarV)}"></div></div>
      ${todos ? "" : `<div class="mos-golpes"><div class="chips">${temas.map((t) => `<button type="button" class="chip-btn" data-k="tema" data-v="${t.clave}" aria-pressed="${t.clave === st.tema}">${escapar(t.nombre)} (${t.videos.length})</button>`).join("")}</div></div>`}
      ${porTema(lista).map((t) => seccion(t.nombre, t.videos.map(mosaicoVideo).join(""))).join("") || vacio(st.videos.length ? "No hay videos con esa búsqueda" : "Todavía no hay videos", "Pegá el enlace de YouTube y anotá qué aprendiste.")}
    </section>`;
    buscador("buscarV", pintar);
    $("#mos-quien").onchange = (e) => { st.quien = e.target.value; pintar(); };
  }
  panel.onclick = (e) => {
    const b = e.target.closest("button");
    if (!b || !$("#mos-videos")) return;
    if (b.dataset.k) { st[b.dataset.k] = b.dataset.v; return pintar(); }
    if ("nuevo" in b.dataset) return formVideo({ golpe: TEMAS.some(([k]) => k === st.tema) ? st.tema : "" }, { alGuardar: refrescar });
    if (b.dataset.videoprofe) abrirVideo(b.dataset.videoprofe, refrescar);
  };
  pintar();
}
