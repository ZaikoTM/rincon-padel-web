/**
 * RINCÓN PÁDEL — componentes/videosProfes.js
 * "Videos" (solo Panel): entrenadores explicando cada golpe, con lo que enseñan, cómo contarlo y las notas del profe.
 */
import * as V from "../servicios/videosProfes.js";
import { idYoutube, renglones } from "../padel/ejercicios.js";
import { conBoton, confirmar, datosFormulario, escapar, modal, toast } from "../ui.js";
import { mensajeAmigable } from "../errores.js";

const sub = (v) => [v.entrenador, v.minutos ? `${v.minutos} min` : ""].filter(Boolean).join(" · ");

/** Cambia el botón por el reproductor y un enlace para abrirlo afuera. */
export function ponerYoutube(boton, id, nombre) {
  const f = document.createElement("iframe"), a = document.createElement("a");
  Object.assign(f, { src: `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0`, title: `Video: ${nombre}`, allow: "autoplay; encrypted-media; picture-in-picture; fullscreen", allowFullscreen: true, referrerPolicy: "strict-origin-when-cross-origin" });
  Object.assign(a, { href: `https://www.youtube.com/watch?v=${id}`, target: "_blank", rel: "noopener", textContent: "Abrir en YouTube", className: "enlace-suave" });
  boton.replaceWith(f, a);
}

export const filaVideo = (v) => `<button type="button" class="vp-fila" data-videoprofe="${escapar(v.id)}">
  <span class="vp-tapa"><img src="https://i.ytimg.com/vi/${idYoutube(v.video_url) || ""}/mqdefault.jpg" alt="" loading="lazy" width="112" height="63"><i aria-hidden="true">▶</i></span>
  <span class="vp-fila__txt"><b>${escapar(v.titulo)}</b><small>${escapar(sub(v))}</small></span>${v.visto ? `<span class="ej-marca">Visto</span>` : ""}</button>`;

/** El mismo video como mosaico, con la tapa grande. */
export const mosaicoVideo = (v) => `<button type="button" class="mos-carta" data-videoprofe="${escapar(v.id)}">
  <span class="vp-tapa vp-tapa--grande"><img src="https://i.ytimg.com/vi/${idYoutube(v.video_url) || ""}/mqdefault.jpg" alt="" loading="lazy" width="320" height="180"><i aria-hidden="true">▶</i></span>
  <span class="mos-txt"><b>${escapar(v.titulo)}</b><small>${escapar(sub(v))}</small></span>${v.visto ? `<span class="mos-video">✓ Visto</span>` : ""}</button>`;

const bloque = (titulo, texto) => renglones(texto).length ? `<section class="ej-bloque"><h4>${titulo}</h4><ul>${renglones(texto).map((x) => `<li>${escapar(x)}</li>`).join("")}</ul></section>` : "";

export function verVideo(v, { alCambiar }) {
  const m = modal({
    titulo: v.titulo,
    contenido: `<p class="texto-suave ej-sub">${escapar([sub(v), V.nombreTema(v.golpe)].filter(Boolean).join(" · "))}</p>
      <div class="ej-video vp-video"><button type="button" class="vp-grande" data-ver aria-label="Ver el video"><img src="https://i.ytimg.com/vi/${idYoutube(v.video_url) || ""}/hqdefault.jpg" alt=""><i aria-hidden="true">▶</i></button></div>
      <div class="ej-textos vp-textos">${bloque("Qué explica", v.aprender)}${bloque("Cómo contárselo al alumno", v.explicar)}
        <form class="ej-bloque vp-notas"><h4>Mis notas</h4><textarea name="notas" rows="3" aria-label="Mis notas" placeholder="Qué te sirvió y qué querés probar en la próxima clase">${escapar(v.notas || "")}</textarea>
          <label class="chip-check"><input type="checkbox" name="visto" ${v.visto ? "checked" : ""}> Ya lo vi</label>
          <button type="submit" class="btn btn--primario btn--chico">Guardar notas</button></form></div>
      <div class="acciones-fila"><button type="button" class="btn btn--fantasma btn--chico" data-borrar>Borrar</button><button type="button" class="btn btn--secundario btn--chico" data-editar>Editar</button></div>`,
  });
  m.nodo.closest("dialog").classList.add("modal--ancho");
  m.nodo.onclick = async (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    if ("ver" in b.dataset) return ponerYoutube(b, idYoutube(v.video_url), v.titulo);
    if ("editar" in b.dataset) { m.cerrar(); return formVideo(v, { alGuardar: alCambiar }); }
    if (!("borrar" in b.dataset) || !(await confirmar(`¿Borrar "${v.titulo}" de tu lista? También se borran tus notas.`, { si: "Borrar", peligro: true }))) return;
    try { await V.borrarVideo(v.id); } catch (err) { return toast(mensajeAmigable(err), "error", 6000); }
    m.cerrar();
    toast("Video borrado.");
    alCambiar();
  };
  const f = m.nodo.querySelector("form");
  f.onsubmit = (e) => {
    e.preventDefault();
    conBoton(f.querySelector("[type=submit]"), async () => {
      await V.anotarVideo(v.id, { visto: f.visto.checked, notas: f.notas.value });
      toast("Notas guardadas.");
      await alCambiar();
    });
  };
}

export function formVideo(v = {}, { alGuardar }) {
  const area = (n, t, a) => `<div class="campo"><label>${t} <small class="texto-suave">(uno por renglón)</small></label><textarea name="${n}" rows="4" placeholder="${a}">${escapar(v[n] || "")}</textarea></div>`;
  const m = modal({
    titulo: v.id ? "Editar video" : "Nuevo video",
    contenido: `<form class="form"><div class="campo"><label>Enlace de YouTube</label><input name="video_url" type="url" required placeholder="https://youtu.be/…" value="${escapar(v.video_url || "")}"></div>
      <div class="campo"><label>Título</label><input name="titulo" required autocomplete="off" placeholder="Ej. Cómo defender el rincón" value="${escapar(v.titulo || "")}"></div>
      <div class="fila-2"><div class="campo"><label>Entrenador</label><input name="entrenador" autocomplete="off" placeholder="Ej. Rodri Ovide" value="${escapar(v.entrenador || "")}"></div>
        <div class="campo"><label>Tema</label><select name="golpe"><option value="">Otros temas</option>${V.TEMAS.map(([k, x]) => `<option value="${k}" ${k === v.golpe ? "selected" : ""}>${escapar(x)}</option>`).join("")}</select></div></div>
      <div class="campo"><label>Cuántos minutos dura <small class="texto-suave">(opcional)</small></label><input name="minutos" type="number" min="1" max="600" inputmode="numeric" value="${v.minutos || ""}"></div>
      ${area("aprender", "Qué explica", "Lo más importante del video")}${area("explicar", "Cómo contárselo al alumno", "Con tus palabras")}
      <button class="btn btn--primario btn--bloque" type="submit">Guardar video</button></form>`,
  });
  const f = m.nodo.querySelector("form");
  f.onsubmit = (e) => {
    e.preventDefault();
    conBoton(f.querySelector("[type=submit]"), async () => {
      await V.guardarVideo({ ...v, ...datosFormulario(f) });
      m.cerrar();
      toast("Video guardado.");
      await alGuardar();
    });
  };
}
