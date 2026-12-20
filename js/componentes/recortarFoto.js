/**
 * RINCÓN PÁDEL — componentes/recortarFoto.js
 * Editor de fotos: mover (arrastrar), zoom (barra, rueda o pellizco) y recorte.
 * Por defecto: foto de perfil circular, Blob JPEG 512×512. Con { aspecto, ancho } recorta rectangular
 * (ej. aspecto 16/9, ancho 1600 → 1600×900). Devuelve null si se cancela.
 */
import { modal } from "../ui.js";
import { asegurarCompatible } from "../servicios/archivos.js";

const SALIDA = 512;

function abrirImagen(archivo) {
  return new Promise((res, rej) => {
    const url = URL.createObjectURL(archivo);
    const i = new Image();
    i.onload = () => res({ img: i, url });
    i.onerror = () => { URL.revokeObjectURL(url); rej(new Error("No se pudo abrir la imagen.")); };
    i.src = url;
  });
}

export async function recortarFoto(archivo, { titulo = "Ajustá tu foto", aspecto = 1, ancho = SALIDA, redondo = aspecto === 1, textoListo = "Usar esta foto" } = {}) {
  archivo = await asegurarCompatible(archivo); // fotos HEIC del iPhone → JPEG si hace falta
  if (!archivo || !(archivo.type?.startsWith("image/") || !archivo.type)) throw new Error("Elegí una imagen (foto).");
  const { img, url } = await abrirImagen(archivo);

  return new Promise((resolve) => {
    let listo = false;
    const nodo = document.createElement("div");
    nodo.className = "recorte";
    nodo.innerHTML = `
      <p class="texto-suave recorte__ayuda">Arrastrá para mover y usá la barra (o pellizcá) para acercar.</p>
      <div class="recorte__area${redondo ? "" : " recorte__area--rect"}" style="aspect-ratio:${aspecto}" tabindex="0" aria-label="Vista de la foto. Flechas para mover, más y menos para zoom.">
        <canvas class="recorte__lienzo"></canvas>
        <div class="recorte__mascara${redondo ? "" : " recorte__mascara--rect"}" aria-hidden="true"></div>
      </div>
      <div class="recorte__zoom">
        <button type="button" class="recorte__z" data-z="-1" aria-label="Alejar">−</button>
        <input type="range" min="1" max="4" step="0.01" value="1" aria-label="Zoom">
        <button type="button" class="recorte__z" data-z="1" aria-label="Acercar">+</button>
      </div>
      <div class="recorte__extra">
        <button type="button" class="enlace-suave" data-girar>↻ Girar</button>
        <button type="button" class="enlace-suave" data-centrar>Centrar</button>
      </div>
      <div class="acciones-fila">
        <button type="button" class="btn btn--fantasma" data-cancelar>Cancelar</button>
        <button type="button" class="btn btn--primario" data-listo>${textoListo}</button>
      </div>`;
    const m = modal({
      titulo,
      contenido: nodo,
      alCerrar: () => { URL.revokeObjectURL(url); if (!listo) resolve(null); },
    });
    m.nodo.closest("dialog").classList.add("modal--recorte");

    const area = nodo.querySelector(".recorte__area");
    const lienzo = nodo.querySelector("canvas");
    const ctx = lienzo.getContext("2d");
    const barra = nodo.querySelector('input[type="range"]');
    const est = { zoom: 1, x: 0, y: 0, giro: 0 }; // x,y: desplazamiento del centro en px del área
    let lado = 300; // ancho del área en px
    const altoArea = () => lado / aspecto;
    const dpr = Math.min(2, window.devicePixelRatio || 1);

    const anchoImg = () => (est.giro % 180 ? img.naturalHeight : img.naturalWidth);
    const altoImg = () => (est.giro % 180 ? img.naturalWidth : img.naturalHeight);
    // Escala base: la imagen cubre toda el área con zoom 1.
    const base = () => Math.max(lado / anchoImg(), altoArea() / altoImg());

    function limitar() {
      const s = base() * est.zoom;
      const mx = Math.max(0, (anchoImg() * s - lado) / 2);
      const my = Math.max(0, (altoImg() * s - altoArea()) / 2);
      est.x = Math.max(-mx, Math.min(mx, est.x));
      est.y = Math.max(-my, Math.min(my, est.y));
    }

    function dibujar(c, L) {
      const k = L / lado;
      const s = base() * est.zoom * k;
      const A = L / aspecto;
      c.save();
      c.fillStyle = "#111";
      c.fillRect(0, 0, L, A);
      c.translate(L / 2 + est.x * k, A / 2 + est.y * k);
      c.rotate((est.giro * Math.PI) / 180);
      c.drawImage(img, (-img.naturalWidth * s) / 2, (-img.naturalHeight * s) / 2, img.naturalWidth * s, img.naturalHeight * s);
      c.restore();
    }

    function pintar() {
      limitar();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      dibujar(ctx, lienzo.width);
      barra.value = est.zoom;
    }

    function medir() {
      lado = Math.round(area.getBoundingClientRect().width) || 300;
      lienzo.width = Math.round(lado * dpr);
      lienzo.height = Math.round((lado / aspecto) * dpr);
      pintar();
    }

    function zoomEn(nuevo, cx = 0, cy = 0) {
      nuevo = Math.max(1, Math.min(4, nuevo));
      const f = nuevo / est.zoom;
      // Mantiene fijo el punto bajo el cursor (cx, cy relativos al centro).
      est.x = cx - (cx - est.x) * f;
      est.y = cy - (cy - est.y) * f;
      est.zoom = nuevo;
      pintar();
    }

    // Arrastre y pellizco con Pointer Events.
    const punteros = new Map();
    let pinza = null;
    area.addEventListener("pointerdown", (e) => {
      area.setPointerCapture(e.pointerId);
      punteros.set(e.pointerId, { x: e.clientX, y: e.clientY });
      area.classList.add("recorte__area--mueve");
      if (punteros.size === 2) {
        const [a, b] = [...punteros.values()];
        pinza = { d: Math.hypot(a.x - b.x, a.y - b.y), z: est.zoom };
      }
    });
    area.addEventListener("pointermove", (e) => {
      const prev = punteros.get(e.pointerId);
      if (!prev) return;
      const act = { x: e.clientX, y: e.clientY };
      punteros.set(e.pointerId, act);
      if (punteros.size === 2 && pinza) {
        const [a, b] = [...punteros.values()];
        const r = area.getBoundingClientRect();
        const cx = (a.x + b.x) / 2 - r.left - lado / 2;
        const cy = (a.y + b.y) / 2 - r.top - altoArea() / 2;
        zoomEn(pinza.z * (Math.hypot(a.x - b.x, a.y - b.y) / pinza.d), cx, cy);
      } else if (punteros.size === 1) {
        est.x += act.x - prev.x;
        est.y += act.y - prev.y;
        pintar();
      }
    });
    const soltar = (e) => {
      punteros.delete(e.pointerId);
      if (punteros.size < 2) pinza = null;
      if (!punteros.size) area.classList.remove("recorte__area--mueve");
    };
    area.addEventListener("pointerup", soltar);
    area.addEventListener("pointercancel", soltar);
    area.addEventListener("wheel", (e) => {
      e.preventDefault();
      const r = area.getBoundingClientRect();
      zoomEn(est.zoom * (e.deltaY < 0 ? 1.08 : 1 / 1.08), e.clientX - r.left - lado / 2, e.clientY - r.top - altoArea() / 2);
    }, { passive: false });
    area.addEventListener("keydown", (e) => {
      const paso = 12;
      const t = { ArrowLeft: [paso, 0], ArrowRight: [-paso, 0], ArrowUp: [0, paso], ArrowDown: [0, -paso] }[e.key];
      if (t) { e.preventDefault(); est.x += t[0]; est.y += t[1]; pintar(); }
      else if (e.key === "+" || e.key === "=") { e.preventDefault(); zoomEn(est.zoom * 1.1); }
      else if (e.key === "-") { e.preventDefault(); zoomEn(est.zoom / 1.1); }
    });
    barra.addEventListener("input", () => zoomEn(Number(barra.value)));
    nodo.querySelectorAll("[data-z]").forEach((b) => (b.onclick = () => zoomEn(est.zoom * (b.dataset.z > 0 ? 1.2 : 1 / 1.2))));
    nodo.querySelector("[data-girar]").onclick = () => { est.giro = (est.giro + 90) % 360; est.x = est.y = 0; pintar(); };
    nodo.querySelector("[data-centrar]").onclick = () => { est.x = est.y = 0; est.zoom = 1; pintar(); };
    nodo.querySelector("[data-cancelar]").onclick = () => m.cerrar();
    nodo.querySelector("[data-listo]").onclick = () => {
      const c = document.createElement("canvas");
      c.width = ancho;
      c.height = Math.round(ancho / aspecto);
      dibujar(c.getContext("2d"), ancho);
      c.toBlob((blob) => { listo = true; m.cerrar(); resolve(blob); }, "image/jpeg", 0.86);
    };

    const ro = new ResizeObserver(medir);
    ro.observe(area);
    requestAnimationFrame(() => { medir(); area.focus({ preventScroll: true }); });
  });
}
