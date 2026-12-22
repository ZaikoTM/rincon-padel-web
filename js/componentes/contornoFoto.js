/**
 * Sacarle el fondo a la foto de un producto marcando el contorno: se pasa el dedo por el borde o se tocan
 * las esquinas. Lo de afuera queda transparente. Devuelve un PNG, la foto original si se elige no recortar,
 * o null si se cancela.
 */
import { modal, toast } from "../ui.js";

const MAXIMO = 1600;

export function marcarContorno(img, original) {
  return new Promise((resolve) => {
    const escala = Math.min(1, MAXIMO / Math.max(img.naturalWidth, img.naturalHeight));
    const w = Math.round(img.naturalWidth * escala), h = Math.round(img.naturalHeight * escala);
    let salida = null, puntos = [], trazos = [], mueve = -1, dedo = null;

    const nodo = document.createElement("div");
    nodo.className = "contorno";
    nodo.innerHTML = `<p class="texto-suave">Pasá el dedo por el borde del producto, o tocá sus esquinas una por una. Podés levantar el dedo y seguir. Los puntos se arrastran.</p>
      <div class="contorno__area"><canvas width="${w}" height="${h}" aria-label="Foto del producto para marcar el contorno"></canvas></div>
      <div class="acciones-fila"><button type="button" class="btn btn--fantasma btn--chico" data-deshacer>↶ Deshacer</button><button type="button" class="btn btn--fantasma btn--chico" data-entera>Usar sin recortar</button></div>
      <button type="button" class="btn btn--primario btn--bloque" data-listo>Sacar el fondo</button>`;
    const m = modal({ titulo: "Marcá el producto", contenido: nodo, alCerrar: () => resolve(salida) });
    const lienzo = nodo.querySelector("canvas"), x = lienzo.getContext("2d");
    // Cuántos píxeles de la foto entran en uno de la pantalla.
    const zoom = () => w / (lienzo.getBoundingClientRect().width || w);
    const trazar = (c) => { c.beginPath(); puntos.forEach(([a, b], i) => (i ? c.lineTo(a, b) : c.moveTo(a, b))); };

    function pintar() {
      const z = zoom();
      x.drawImage(img, 0, 0, w, h);
      if (puntos.length > 2) {
        x.save(); x.beginPath(); x.rect(0, 0, w, h);
        puntos.forEach(([a, b], i) => (i ? x.lineTo(a, b) : x.moveTo(a, b))); x.closePath();
        x.fillStyle = "rgba(0,0,0,.55)"; x.fill("evenodd"); x.restore();
      }
      trazar(x); x.lineWidth = 2.5 * z; x.strokeStyle = "#5be33a"; x.stroke();
      for (const [a, b] of puntos) { x.beginPath(); x.arc(a, b, 4 * z, 0, 7); x.fillStyle = "#fff"; x.fill(); x.lineWidth = 1.5 * z; x.stroke(); }
      if (dedo) {
        // Lupa en la esquina de enfrente: el dedo tapa justo el borde que se está marcando.
        const r = 52 * z, cx = dedo[0] < w / 2 ? w - r - 6 * z : r + 6 * z, cy = r + 6 * z, s = r / 2.5;
        x.save(); x.beginPath(); x.arc(cx, cy, r, 0, 7); x.fillStyle = "#111"; x.fill(); x.clip();
        x.drawImage(img, (dedo[0] - s) / escala, (dedo[1] - s) / escala, (2 * s) / escala, (2 * s) / escala, cx - r, cy - r, 2 * r, 2 * r);
        x.restore(); x.beginPath(); x.arc(cx, cy, r, 0, 7); x.lineWidth = 2 * z; x.stroke();
        x.beginPath(); x.arc(cx, cy, 3 * z, 0, 7); x.fillStyle = "#5be33a"; x.fill();
      }
    }
    const lugar = (e) => { const r = lienzo.getBoundingClientRect(), z = zoom(); return [Math.max(0, Math.min(w, (e.clientX - r.left) * z)), Math.max(0, Math.min(h, (e.clientY - r.top) * z))]; };
    const lejos = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]);

    lienzo.addEventListener("pointerdown", (e) => {
      if (!e.isPrimary) return;
      e.preventDefault(); lienzo.setPointerCapture(e.pointerId);
      dedo = lugar(e);
      trazos.push(puntos.slice());
      mueve = puntos.findIndex((p) => lejos(p, dedo) < 14 * zoom());
      if (mueve < 0) puntos.push(dedo); else puntos[mueve] = dedo;
      pintar();
    });
    lienzo.addEventListener("pointermove", (e) => {
      if (!dedo || !e.isPrimary) return;
      dedo = lugar(e);
      if (mueve >= 0) puntos[mueve] = dedo;
      else if (lejos(puntos[puntos.length - 1], dedo) > 14 * zoom()) puntos.push(dedo);
      pintar();
    });
    const soltar = () => { dedo = null; mueve = -1; pintar(); };
    lienzo.addEventListener("pointerup", soltar);
    lienzo.addEventListener("pointercancel", soltar);
    nodo.querySelector("[data-deshacer]").onclick = () => { puntos = trazos.pop() || []; pintar(); };
    nodo.querySelector("[data-entera]").onclick = () => { salida = original; m.cerrar(); };
    nodo.querySelector("[data-listo]").onclick = () => {
      if (puntos.length < 3) return toast("Marcá todo el borde del producto primero.", "error");
      const c = document.createElement("canvas"); c.width = w; c.height = h;
      const y = c.getContext("2d");
      trazar(y); y.closePath(); y.fill();
      y.globalCompositeOperation = "source-in"; y.drawImage(img, 0, 0, w, h);
      c.toBlob((b) => { salida = b; m.cerrar(); }, "image/png");
    };
    requestAnimationFrame(pintar);
  });
}
