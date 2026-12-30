/**
 * RINCÓN PÁDEL — componentes/fotoAlumno.js
 * Foto privada de un alumno o grupo (solo Panel): el círculo con la foto o las iniciales, verla grande,
 * ponerla (cámara, galería del celular o una que ya está en la web), cambiarla y sacarla.
 */
import * as F from "../servicios/fotosPrivadas.js";
import { recortarFoto } from "./recortarFoto.js";
import { conCarga } from "./cargaSubida.js";
import { confirmar, escapar, modal, toast } from "../ui.js";
import { mensajeAmigable } from "../errores.js";

const iniciales = (n) => n.split(/\s+/).filter(Boolean).slice(0, 2).map((x) => x[0].toUpperCase()).join("") || "?";

/** El círculo. Después de ponerlo en la página hay que llamar a pintarFotos. */
export function avatarAlumno(fila, nombre, { grupo = false, clase = "" } = {}) {
  const ruta = fila?.foto, lista = ruta && F.fotoYaBajada(ruta);
  return `<span class="al-avatar${grupo ? " al-avatar--grupo" : ""}${clase ? " " + clase : ""}" aria-hidden="true"${ruta && !lista ? ` data-foto-privada="${escapar(ruta)}"` : ""}>${lista ? `<img src="${lista}" alt="">` : grupo ? "👥" : escapar(iniciales(nombre))}</span>`;
}

/** Baja y muestra las fotos que falten. Si una no se puede bajar (sin internet), quedan las iniciales. */
export function pintarFotos(raiz) {
  raiz.querySelectorAll("[data-foto-privada]").forEach(async (n) => {
    const ruta = n.dataset.fotoPrivada;
    n.removeAttribute("data-foto-privada");
    try {
      const img = new Image();
      img.alt = "";
      img.src = await F.bajarFoto(ruta);
      await img.decode();
      n.replaceChildren(img);
    } catch (e) { console.warn("[fotos]", e); }
  });
}

/** Al tocar la foto de la ficha: si tiene, se ve grande; si no, se elige una. */
export async function abrirFoto({ tabla, fila, nombre, alCambiar }) {
  if (!fila.foto) return elegirFoto({ tabla, fila, nombre, alCambiar });
  let url;
  try { url = await conCarga(() => F.bajarFoto(fila.foto), "Abriendo foto…"); } catch (e) { console.warn("[fotos]", e); }
  const m = modal({
    titulo: nombre,
    contenido: `${url ? `<img class="fa-grande" src="${url}" alt="Foto de ${escapar(nombre)}">` : `<p>No se pudo abrir la foto. Revisá la conexión y probá de nuevo.</p>`}
      <p class="texto-suave fa-nota">🔒 Solo la ven los administradores, acá en el panel.</p>
      <div class="acciones-fila"><button type="button" class="btn btn--fantasma" data-sacar>Sacar foto</button><button type="button" class="btn btn--primario" data-cambiar>Cambiar foto</button></div>`,
  });
  m.nodo.querySelector("[data-cambiar]").onclick = () => { m.cerrar(); elegirFoto({ tabla, fila, nombre, alCambiar }); };
  m.nodo.querySelector("[data-sacar]").onclick = async () => {
    if (!(await confirmar(`¿Sacar la foto de ${nombre}? Se borra del todo.`, { si: "Sacar foto", peligro: true }))) return;
    try { await conCarga(() => F.quitarFoto(tabla, fila), "Borrando foto…"); } catch (e) { console.warn("[fotos]", e); return toast(mensajeAmigable(e), "error", 6000); }
    m.cerrar();
    toast("Foto borrada.");
    alCambiar();
  };
}

function elegirFoto({ tabla, fila, nombre, alCambiar }) {
  const grupo = tabla === "alumno_grupos";
  const m = modal({ titulo: `Foto de ${nombre}`, contenido: `<div class="fa-elegir"></div>` });
  const caja = m.nodo.querySelector(".fa-elegir");
  let albumes = null;

  const usar = async (traer) => {
    try {
      const archivo = await traer();
      // Del alumno, un cuadrado para el círculo; del grupo, apaisada para que entren todos.
      const blob = await recortarFoto(archivo, grupo ? { titulo: "Ajustá la foto del grupo", aspecto: 4 / 3, ancho: 1200 } : { titulo: "Ajustá la foto", ancho: 720 });
      if (!blob) return;
      await F.ponerFoto(tabla, fila, blob);
      m.cerrar();
      toast("Foto guardada. Solo la ven los administradores.");
      alCambiar();
    } catch (e) { console.warn("[fotos]", e); toast(mensajeAmigable(e), "error", 6000); }
  };

  const inicio = () => {
    const entrada = (texto, extra = "") => `<label class="btn btn--secundario btn--bloque">${texto}<input type="file" class="sr-only" accept="image/*,.heic,.heif"${extra}></label>`;
    caja.innerHTML = `${matchMedia("(pointer: coarse)").matches ? entrada("📷 Sacar una foto ahora", ` capture="environment"`) : ""}
      ${entrada("🖼️ Subir una foto mía")}
      <button type="button" class="btn btn--secundario btn--bloque" data-web>🏆 Elegir una de la web</button>
      <p class="texto-suave fa-nota">🔒 Queda privada: solo la ven los administradores, acá en el panel. No sale en la web, en los tickets ni en los flyers.</p>`;
    caja.querySelectorAll("input").forEach((i) => (i.onchange = () => { const a = i.files[0]; i.value = ""; if (a) usar(async () => a); }));
    caja.querySelector("[data-web]").onclick = async () => {
      try { albumes ||= await conCarga(F.albumesDeLaWeb, "Buscando fotos…"); verAlbumes(); } catch (e) { toast(mensajeAmigable(e), "error"); }
    };
  };
  const grilla = (volver, titulo, items) => {
    caja.innerHTML = `<div class="fa-cab"><button type="button" class="volver"><span aria-hidden="true">‹</span> ${volver}</button><b>${escapar(titulo)}</b></div><div class="fa-grilla">${items}</div>`;
    m.nodo.scrollTop = 0;
  };
  const ficha = (i, f, pie = "") => `<button type="button" data-i="${i}" aria-label="${escapar(pie || f.alt || "Foto")}"><img src="${escapar(f.chica || f.src)}" alt="" loading="lazy" decoding="async">${pie ? `<span>${escapar(pie)}</span>` : ""}</button>`;
  const alTocar = (fn) => { caja.querySelector(".fa-grilla").onclick = (e) => { const b = e.target.closest("[data-i]"); if (b) fn(Number(b.dataset.i)); }; };
  const verAlbumes = () => {
    grilla("Volver", "Elegí un álbum", albumes.map((a, i) => ficha(i, a.fotos[(a.portada || 1) - 1] || a.fotos[0], [a.nombre, a.fecha].filter(Boolean).join(" · "))).join(""));
    caja.querySelector(".volver").onclick = inicio;
    alTocar((i) => verFotos(albumes[i]));
  };
  const verFotos = (a) => {
    grilla("Álbumes", a.nombre, a.fotos.map((f, i) => ficha(i, f)).join(""));
    caja.querySelector(".volver").onclick = verAlbumes;
    alTocar((i) => usar(() => conCarga(() => F.copiarDeLaWeb(a.fotos[i].src), "Abriendo foto…")));
  };
  inicio();
}
