/**
 * RINCÓN PÁDEL — componentes/ejercicio.js
 * "Cómo hacerlo" (solo Panel): ver un ejercicio, editarlo, dibujar la jugada y elegir los de una clase.
 */
import * as E from "../servicios/ejercicios.js";
import { DIFICULTAD, FLECHAS, PUBLICOS, PUNTOS, TIPOS, ejerciciosDeClase, enPalabras, espejar, idYoutube, limpiarEsquema, limpiarCierre, limpiarElegidos, paraQuien, personas, referencias, renglones, svgCancha, tipoDe } from "../padel/ejercicios.js";
import { conBoton, confirmar, datosFormulario, escapar, modal, toast } from "../ui.js";
import { mensajeAmigable } from "../errores.js";
import { filaVideo, ponerYoutube } from "./videosProfes.js";

const ancho = (m) => m.nodo.closest("dialog").classList.add("modal--ancho");
const detalle = ({ parte, min }) => [parte, min ? `${min} min` : ""].filter(Boolean).join(" · ");

/** Cómo quedó un ejercicio de una clase que ya se dio. */
const estado = (x) => x.hecho === false ? `<span class="ej-marca ej-marca--no">No se hizo</span>` : x.puntaje ? `<span class="ej-marca">${x.puntaje}/10</span>` : x.hecho ? `<span class="ej-marca">Hecho</span>` : "";

/** Los ejercicios de una clase como renglones que se tocan. */
export function filasEjercicios(clase, biblioteca) {
  const lista = ejerciciosDeClase(clase, biblioteca);
  return lista.length ? `<div class="ej-filas">${lista.map((x) => `<button type="button" class="ej-fila${estado(x) ? " ej-fila--dada" : ""}" data-ejercicio="${escapar(x.ejercicio.id)}" data-detalle="${escapar(detalle(x))}"><span><b>${escapar(x.ejercicio.nombre)}</b><small>${escapar(detalle(x))}</small>${x.nota ? `<small class="ej-fila__nota">${escapar(x.nota)}</small>` : ""}</span>${estado(x)}<span class="ej-fila__ir">Cómo hacerlo ›</span></button>`).join("")}</div>` : "";
}

/** Un ejercicio como mosaico, con su dibujo. */
export const mosaicoEjercicio = (e, sub) => `<button type="button" class="mos-carta" data-ejercicio="${escapar(e.id)}">
    <span class="mos-dibujo">${e.esquema?.length ? svgCancha(e.esquema, e.nombre) : `<i aria-hidden="true">🎾</i>`}</span>
    <span class="mos-txt"><b>${escapar(e.nombre)}</b><small>${escapar(sub)}</small>${personas(e) ? `<small class="mos-personas">👥 ${personas(e)}</small>` : ""}</span>${e.favorito ? `<span class="mos-fav" role="img" aria-label="Favorito" title="Favorito">★</span>` : ""}${e.video_url || e.video_archivo ? `<span class="mos-video" role="img" aria-label="Con video" title="Con video">▶</span>` : ""}</button>`;

const bloque = (titulo, texto, tag = "ul") => {
  const r = renglones(texto);
  return r.length ? `<section class="ej-bloque"><h4>${titulo}</h4><${tag}>${r.map((x) => `<li>${escapar(x)}</li>`).join("")}</${tag}></section>` : "";
};

const meta = (titulo, texto) => (renglones(texto).length ? `<section class="ej-bloque ej-bloque--meta"><h4>${titulo}</h4>${renglones(texto).map((x) => `<p>${escapar(x)}</p>`).join("")}</section>` : "");
const textoFav = (e) => (e.favorito ? "★ Favorito" : "☆ Hacer favorito");

export function verEjercicio(ej, { sub = "", golpes = [], mano = "diestro", videos = [], alVerVideo, alCambiar }) {
  const yt = idYoutube(ej.video_url), esquema = limpiarEsquema(ej.esquema);
  const golpe = golpes.find(([k]) => k === ej.golpe)?.[1];
  let archivo = null;
  const m = modal({
    titulo: ej.nombre,
    alCerrar: () => archivo && URL.revokeObjectURL(archivo),
    contenido: `<p class="texto-suave ej-sub">${escapar([sub, golpe, paraQuien(ej)].filter(Boolean).join(" · "))}</p>
      <div class="segmentado ej-mano" role="group" aria-label="Mano del alumno">${[["diestro", "Diestro"], ["zurdo", "Zurdo"]].map(([k, x]) => `<button type="button" data-mano="${k}">${x}</button>`).join("")}</div>
      <div class="ej-ver${esquema.length ? "" : " ej-ver--solo"}">
        ${esquema.length ? `<div class="ej-dibujo"><div data-dibujo></div><div class="ej-refs">${referencias(esquema)}</div></div>` : ""}
        <div class="ej-textos">${personas(ej) ? `<p class="ej-personas">👥 <b>${personas(ej)}</b></p>` : ""}${meta("🎯 Objetivo", ej.objetivo)}${meta("🏁 Qué queremos lograr", ej.lograr)}${renglones(ej.idea).length ? `<section class="ej-bloque ej-bloque--idea"><h4>De qué se trata</h4>${renglones(ej.idea).map((x) => `<p>${escapar(x)}</p>`).join("")}</section>` : ""}<div data-zurdo hidden>${bloque("Qué cambia con un zurdo", ej.zurdo)}</div>${bloque("Qué hago yo", ej.hacer, "ol")}${bloque("Cómo se lo explico", ej.explicar)}${bloque("Qué mirar y cómo corregirlo", ej.corregir)}
          ${yt || ej.video_archivo ? `<section class="ej-bloque"><h4>Video de muestra</h4><div class="ej-video">
            ${ej.video_archivo ? `<button type="button" class="btn btn--secundario btn--chico" data-video="archivo">▶ Ver mi video</button>` : ""}
            ${yt ? `<button type="button" class="btn btn--secundario btn--chico" data-video="yt">▶ Ver video de YouTube</button>` : ""}</div></section>` : ""}
          ${videos.length ? `<details class="vp-tema"><summary><b>Entrenadores que lo explican</b><small>${videos.length} video${videos.length === 1 ? "" : "s"}</small></summary><div class="ej-filas">${videos.map(filaVideo).join("")}</div></details>` : ""}
        </div></div>
      <div class="acciones-fila"><button type="button" class="btn btn--fantasma btn--chico" data-borrar>Borrar</button><button type="button" class="btn btn--secundario btn--chico ej-fav" data-favorito aria-pressed="${Boolean(ej.favorito)}">${textoFav(ej)}</button><button type="button" class="btn btn--primario btn--chico" data-editar>Editar</button></div>`,
  });
  ancho(m);
  const ponerMano = (k) => {
    m.nodo.querySelectorAll("[data-mano]").forEach((b) => b.setAttribute("aria-pressed", b.dataset.mano === k));
    if (esquema.length) m.nodo.querySelector("[data-dibujo]").innerHTML = svgCancha(k === "zurdo" ? espejar(esquema) : esquema, ej.nombre);
    m.nodo.querySelector("[data-zurdo]").hidden = k !== "zurdo" || !renglones(ej.zurdo).length;
  };
  ponerMano(mano === "zurdo" ? "zurdo" : "diestro");
  m.nodo.onclick = async (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    if (b.dataset.videoprofe) return alVerVideo(b.dataset.videoprofe);
    if (b.dataset.mano) return ponerMano(b.dataset.mano);
    if ("favorito" in b.dataset) return conBoton(b, async () => {
      ej = await E.marcarFavorito(ej.id, !ej.favorito);
      setTimeout(() => { b.textContent = textoFav(ej); b.setAttribute("aria-pressed", Boolean(ej.favorito)); });
      alCambiar();
    });
    if ("editar" in b.dataset) { m.cerrar(); return formEjercicio(ej, { golpes, alGuardar: alCambiar }); }
    if ("borrar" in b.dataset) {
      if (!(await confirmar(`¿Borrar "${ej.nombre}"? Se va de todas las clases que lo usan.`, { si: "Borrar", peligro: true }))) return;
      try { await E.borrarEjercicio(ej); } catch (err) { return toast(mensajeAmigable(err), "error", 6000); }
      m.cerrar();
      toast("Ejercicio borrado.");
      return alCambiar();
    }
    const caja = m.nodo.querySelector(".ej-video");
    if (b.dataset.video === "yt") return ponerYoutube(b, yt, ej.nombre);
    if (b.dataset.video === "archivo") {
      try { archivo = await E.abrirVideo(ej.video_archivo); } catch (err) { console.warn("[ejercicios]", err); return toast("No se pudo abrir el video. Revisá la conexión.", "error"); }
      if (!caja.isConnected) return URL.revokeObjectURL(archivo);
      const v = document.createElement("video");
      Object.assign(v, { src: archivo, controls: true, playsInline: true, autoplay: true });
      b.replaceWith(v);
    }
  };
}

export function formEjercicio(ej = {}, { golpes = [], alGuardar }) {
  let esquema = limpiarEsquema(ej.esquema), herr = "alumno", desde = null, video; // video: archivo nuevo, false = sacarlo
  const area = (nombre, titulo, ayuda) => `<div class="campo"><label>${titulo} <small class="texto-suave">(uno por renglón)</small></label><textarea name="${nombre}" rows="4" placeholder="${ayuda}">${escapar(ej[nombre] || "")}</textarea></div>`;
  const m = modal({
    titulo: ej.id ? "Editar ejercicio" : "Nuevo ejercicio",
    contenido: `<form class="form" id="f-ej">
      <div class="fila-2"><div class="campo"><label>Nombre</label><input name="nombre" required autocomplete="off" placeholder="Ej. Rulo a la reja" value="${escapar(ej.nombre || "")}"></div>
        <div class="campo"><label>Golpe</label><select name="golpe"><option value="">Varios</option>${golpes.map(([k, x]) => `<option value="${k}" ${k === ej.golpe ? "selected" : ""}>${escapar(x)}</option>`).join("")}</select></div></div>
      <div class="fila-2"><div class="campo"><label>Para quién</label><select name="publico"><option value="">Niños y adultos</option>${Object.entries(PUBLICOS).map(([k, x]) => `<option value="${k}" ${k === ej.publico ? "selected" : ""}>${x}</option>`).join("")}</select></div>
        <div class="campo"><label>Nivel</label><select name="nivel"><option value="">Todos</option>${DIFICULTAD.map((x) => `<option ${x === ej.nivel ? "selected" : ""}>${x}</option>`).join("")}</select></div></div>
      <div class="campo"><label>Momento de la clase</label><select name="tipo">${Object.entries(TIPOS).map(([k, t]) => `<option value="${k}" ${k === tipoDe(ej) ? "selected" : ""}>${t.nombre}</option>`).join("")}</select></div>
      <div class="fila-2"><div class="campo"><label>Alumnos, como mínimo</label><input name="personas_min" type="number" min="1" max="30" inputmode="numeric" placeholder="1" value="${ej.personas_min || ""}"></div>
        <div class="campo"><label>Alumnos, como máximo <small class="texto-suave">(vacío: o más)</small></label><input name="personas_max" type="number" min="1" max="30" inputmode="numeric" value="${ej.personas_max || ""}"></div></div>
      <div class="campo"><label>Objetivo</label><textarea name="objetivo" rows="2" placeholder="Ej. Contestar un globo sin perder la red">${escapar(ej.objetivo || "")}</textarea></div>
      <div class="campo"><label>Qué queremos lograr</label><textarea name="lograr" rows="2" placeholder="Ej. 7 de 10 bandejas profundas">${escapar(ej.lograr || "")}</textarea></div>
      ${area("idea", "De qué se trata", "Qué es y para qué le sirve al alumno")}${area("hacer", "Qué hago yo", "Me paro del otro lado de la red")}${area("explicar", "Cómo se lo explico", "Ponete de perfil y esperala")}${area("corregir", "Qué mirar y cómo corregirlo", "Le pega muy bajo: que la busque antes")}${area("zurdo", "Qué cambia con un zurdo", "El dibujo se da vuelta solo")}
      <div class="campo"><label>Dibujo de la jugada <small class="texto-suave">(para un diestro; con un zurdo se da vuelta solo)</small></label>
        <div class="chips" id="fe-herr">${Object.entries({ ...PUNTOS, ...FLECHAS }).map(([k, x]) => `<button type="button" class="chip-btn" data-h="${k}">${x}</button>`).join("")}</div>
        <small class="texto-suave" id="fe-ayuda" aria-live="polite"></small>
        <div id="fe-cancha" class="ej-editor"></div>
        <div class="al-plan-act__acc"><button type="button" class="enlace-suave" id="fe-deshacer">Deshacer</button><button type="button" class="enlace-suave" id="fe-limpiar">Borrar dibujo</button></div></div>
      <div class="campo"><label>Video de YouTube</label><input name="video_url" type="url" placeholder="https://youtu.be/…" value="${escapar(ej.video_url || "")}"></div>
      <div class="campo"><label>O un video tuyo <small class="texto-suave">(privado, hasta 50 MB)</small></label><input type="file" id="fe-video" accept="video/mp4,video/quicktime,video/webm">
        ${ej.video_archivo ? `<label class="chip-check"><input type="checkbox" id="fe-sacar"> Sacar el video que ya tiene</label>` : ""}</div>
      <button class="btn btn--primario btn--bloque" type="submit">Guardar ejercicio</button>
    </form>`,
  });
  ancho(m);
  const $m = (s) => m.nodo.querySelector(s), f = $m("#f-ej"), cancha = $m("#fe-cancha");
  const pintar = () => {
    cancha.innerHTML = svgCancha(desde ? [...esquema, { t: "cono", ...desde }] : esquema);
    m.nodo.querySelectorAll("[data-h]").forEach((b) => b.setAttribute("aria-pressed", b.dataset.h === herr));
    $m("#fe-ayuda").textContent = PUNTOS[herr] ? "Tocá la cancha para ponerlo." : desde ? "Ahora tocá hasta dónde llega." : "Tocá desde dónde sale.";
  };
  $m("#fe-herr").onclick = (e) => { const b = e.target.closest("[data-h]"); if (b) { herr = b.dataset.h; desde = null; pintar(); } };
  cancha.onclick = (e) => {
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(cancha.querySelector("svg").getScreenCTM().inverse());
    if (PUNTOS[herr]) esquema.push({ t: herr, x: p.x, y: p.y });
    else if (!desde) desde = { x: p.x, y: p.y };
    else { esquema.push({ t: herr, ...desde, x2: p.x, y2: p.y }); desde = null; }
    esquema = limpiarEsquema(esquema);
    pintar();
  };
  $m("#fe-deshacer").onclick = () => { desde ? (desde = null) : esquema.pop(); pintar(); };
  $m("#fe-limpiar").onclick = () => { esquema = []; desde = null; pintar(); };
  pintar();
  f.onsubmit = (e) => {
    e.preventDefault();
    video = $m("#fe-video").files[0] || ($m("#fe-sacar")?.checked ? false : undefined);
    conBoton(e.submitter, async () => {
      await E.guardarEjercicio({ ...ej, ...datosFormulario(f), esquema }, video);
      m.cerrar();
      toast("Ejercicio guardado.");
      alGuardar();
    });
  };
}

/** Puntaje del 1 al 10 tocando un número. Si se toca el mismo, se saca. */
export const puntos = (valor, nombre, etiqueta) => `<div class="ej-puntos" role="group" aria-label="${etiqueta}"><input type="hidden" name="${nombre}" value="${valor || ""}">${Array.from({ length: 10 }, (_, i) => `<button type="button" data-punto="${i + 1}" aria-pressed="${valor === i + 1}"${valor > i ? ` class="lleno"` : ""}>${i + 1}</button>`).join("")}</div>`;
function tocarPunto(b) {
  const caja = b.closest(".ej-puntos"), input = caja.querySelector("input"), v = Number(input.value) === Number(b.dataset.punto) ? 0 : Number(b.dataset.punto);
  input.value = v || "";
  caja.querySelectorAll("button").forEach((x) => { x.setAttribute("aria-pressed", Number(x.dataset.punto) === v); x.classList.toggle("lleno", Number(x.dataset.punto) <= v); });
  return v || null;
}

const opinion = (valor, nombre, titulo) => `<div class="ej-opinion"><div class="ej-opinion__cab"><strong>${titulo}</strong><span class="ej-opinion__nota"><b>${valor || "–"}</b><small>${enPalabras(valor)}</small></span></div>${puntos(valor, nombre, titulo)}</div>`;

/** El cierre de la clase, dentro del formulario de la semana. Todo opcional. */
export function bloqueCierre(cierre, grupo) {
  const c = cierre || {}, quien = grupo ? "el grupo" : "el alumno";
  return `<div class="ej-cierre">${opinion(c.profe, "cierre_profe", "Cómo la vi yo")}${opinion(c.alumno, "cierre_alumno", `Cómo la vio ${quien}`)}
    <div class="campo"><label>Qué dijo ${quien}</label><textarea name="cierre_dijo" rows="2" placeholder="Ej. Se sintió cómodo con la víbora">${escapar(c.dijo || "")}</textarea></div>
    <div class="campo"><label>Qué tiene que mejorar</label><textarea name="cierre_mejorar" rows="2" placeholder="Ej. Llegar antes a la bola alta">${escapar(c.mejorar || "")}</textarea></div></div>`;
}
export function escucharCierre(caja) {
  caja.addEventListener("click", (e) => {
    const b = e.target.closest("[data-punto]");
    if (!b) return;
    const v = tocarPunto(b), nota = b.closest(".ej-opinion").querySelector(".ej-opinion__nota");
    nota.innerHTML = `<b>${v || "–"}</b><small>${enPalabras(v)}</small>`;
  });
}
export const leerCierre = (d) => ({ profe: d.cierre_profe, alumno: d.cierre_alumno, dijo: d.cierre_dijo, mejorar: d.cierre_mejorar });
export function verCierre(cierre, grupo) {
  const c = limpiarCierre(cierre);
  if (!c) return "";
  const quien = grupo ? "El grupo" : "El alumno";
  const nota = (v, x) => (v ? `<span class="ej-nota"><b>${v}</b><span>${x}<small>${enPalabras(v)}</small></span></span>` : "");
  return `<div class="ej-cierre-ver">${nota(c.profe, "Cómo la vi yo")}${nota(c.alumno, `Cómo la vio ${quien.toLowerCase()}`)}
    ${c.dijo ? `<p><b>${quien} dijo:</b> ${escapar(c.dijo)}</p>` : ""}${c.mejorar ? `<p><b>A mejorar:</b> ${escapar(c.mejorar)}</p>` : ""}</div>`;
}

/** Los campos para elegir un ejercicio, en qué parte va y cuántos minutos. */
const camposEjercicio = (e, i, biblioteca) => `<select data-k="id" aria-label="Ejercicio"><option value="">Elegí un ejercicio…</option>${biblioteca.map((b) => `<option value="${escapar(b.id)}" ${b.id === e.id ? "selected" : ""}>${escapar(b.nombre)}${personas(b) ? ` (${personas(b)})` : ""}</option>`).join("")}</select>
  <input data-k="parte" placeholder="Ej. Entrada en calor" aria-label="Parte de la clase" value="${escapar(e.parte || "")}">
  <input data-k="min" type="number" min="1" max="180" inputmode="numeric" placeholder="min" aria-label="Minutos" value="${e.min || ""}">
  <button type="button" class="enlace-boton" data-sacar="${i}" aria-label="Quitar">✕</button>`;

/** Dentro del formulario de una clase: elegir los ejercicios. Con `dada`, un renglón por ejercicio para marcar cómo salió; se abre uno a la vez. */
export function elegirEjercicios(caja, inicial, biblioteca, { dada = false } = {}) {
  const lista = limpiarElegidos(inicial).filter((e) => biblioteca.some((b) => b.id === e.id));
  let abierto = null, cambiando = null;
  const renglon = (e, i) => {
    const nombre = biblioteca.find((b) => b.id === e.id)?.nombre || "Ejercicio nuevo", esta = abierto === i;
    const resumen = [e.hecho === false ? "No se hizo" : "", e.puntaje ? `${e.puntaje}/10` : "", e.nota].filter(Boolean).join(" · ") || detalle(e);
    return `<div class="ej-dado${esta ? " ej-dado--abierto" : ""}" data-i="${i}"><div class="ej-dado__cab">
        <button type="button" class="ej-dado__nombre" data-abrir aria-expanded="${esta}"><b>${escapar(nombre)}</b><small>${escapar(resumen)}</small></button>
        ${[[true, "✓", "Lo hicimos"], [false, "✕", "No lo hicimos"]].map(([v, x, t]) => `<button type="button" class="ej-tilde${v ? "" : " ej-tilde--no"}" data-hecho="${v}" aria-pressed="${e.hecho === v}" aria-label="${t}: ${escapar(nombre)}" title="${t}">${x}</button>`).join("")}</div>
      ${esta ? `<div class="ej-dado__cuerpo">${cambiando === i ? `<div class="ej-elegido">${camposEjercicio(e, i, biblioteca)}</div>` : ""}
        ${e.hecho === false ? "" : `<span class="ej-dado__et">¿Cómo le salió?</span>${puntos(e.puntaje, "", "Puntaje")}`}
        <textarea data-k="nota" rows="2" placeholder="${e.hecho === false ? "Por qué no se hizo (opcional)" : "Qué notaste (opcional)"}" aria-label="Comentario">${escapar(e.nota || "")}</textarea>
        ${cambiando === i ? "" : `<button type="button" class="enlace-suave" data-cambiar>Cambiar o quitar ejercicio</button>`}</div>` : ""}</div>`;
  };
  const pintar = () => {
    caja.innerHTML = lista.map((e, i) => (dada ? renglon(e, i) : `<div class="ej-elegido" data-i="${i}">${camposEjercicio(e, i, biblioteca)}</div>`)).join("")
      + (biblioteca.length ? `<button type="button" class="enlace-suave" data-sumar>+ Ejercicio</button>` : `<p class="texto-suave" style="margin:0">Todavía no hay ejercicios. Cargalos en la sección Ejercicios.</p>`);
  };
  caja.oninput = (e) => { const f = e.target.closest("[data-i]"); if (f && e.target.dataset.k) lista[Number(f.dataset.i)][e.target.dataset.k] = e.target.value; };
  caja.onclick = (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    const i = Number(b.closest("[data-i]")?.dataset.i), x = lista[i];
    if (b.dataset.punto) { // si le pone puntaje, es que lo hicieron
      x.puntaje = tocarPunto(b);
      if (x.puntaje) { x.hecho = true; b.closest("[data-i]").querySelector('[data-hecho="true"]').setAttribute("aria-pressed", "true"); }
      return;
    }
    if (b.dataset.hecho) { const v = b.dataset.hecho === "true"; x.hecho = x.hecho === v ? null : v; abierto = x.hecho == null ? null : i; cambiando = null; }
    else if ("abrir" in b.dataset) { abierto = abierto === i ? null : i; cambiando = null; }
    else if ("cambiar" in b.dataset) cambiando = i;
    else if ("sumar" in b.dataset) { lista.push({ id: "", parte: "", min: "" }); abierto = cambiando = lista.length - 1; }
    else if (b.dataset.sacar) { lista.splice(Number(b.dataset.sacar), 1); abierto = cambiando = null; }
    else return;
    pintar();
  };
  pintar();
  return () => limpiarElegidos(lista);
}
