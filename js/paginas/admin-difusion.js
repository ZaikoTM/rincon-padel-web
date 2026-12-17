/**
 * Panel → Avisos y QR:
 *  1) Mandar una novedad (push) al celu de los jugadores que activaron los avisos.
 *  2) Links cortos del club y QR (con logo) para descargar, compartir o imprimir y pegar en la cancha.
 */
import qrcode from "../vendor/qrcode.js";
import { enviarNovedad, contarNovedades } from "../push.js";
import { esDemo } from "../datos/index.js";
import { escapar, conBoton, toast, confirmar } from "../ui.js";

const SITIO = "https://rinconpadel.com.ar";
const LINKS = [
  { id: "r", corto: "/r", destino: "turnos.html", titulo: "Reservá tu turno", sub: "Horarios libres y seña online" },
  { id: "j", corto: "/jugar", destino: "disponibles.html", titulo: "¿No tenés compañero?", sub: "Quiero jugar: encontrá con quién" },
  { id: "t", corto: "/t", destino: "torneos.html", titulo: "Torneos", sub: "Inscripción, cruces y resultados" },
  { id: "c", corto: "/clases", destino: "clases.html", titulo: "Clases de pádel", sub: "Precios y horarios" },
  { id: "w", corto: "/", destino: "index.html", titulo: "Rincón Pádel", sub: "Toda la info del club" },
];
const PLANTILLAS = [
  { t: "🏆 ¡Nuevo torneo!", c: "Ya está abierta la inscripción. Mirá categorías, fecha y cupos.", u: "/torneos.html" },
  { t: "🎾 Se liberó un horario", c: "Hay un turno libre para hoy. ¡Reservalo antes que otro!", u: "/turnos.html" },
  { t: "🙋 Faltan jugadores", c: "Hay jugadores buscando compañero para hoy. Sumate.", u: "/disponibles.html" },
  { t: "🔥 Evento en el club", c: "Este finde hay evento en Rincón Pádel. Mirá los detalles.", u: "/calendario.html" },
];

export async function pestañaDifusion(panel) {
  panel.innerHTML = `
    <section>
      <div class="seccion__titulo"><h2>Mandar un aviso al celu</h2><span class="chip" id="nv-total">…</span></div>
      <p class="texto-suave">Les llega como notificación a los jugadores que tocaron <strong>"Activar avisos"</strong> en la web (Inicio, Torneos o Mi cuenta). Usalo para novedades importantes: no más de 2 o 3 por semana.</p>
      <div class="chips" id="nv-plantillas">${PLANTILLAS.map((p, i) => `<button type="button" class="chip" data-p="${i}">${escapar(p.t)}</button>`).join("")}</div>
      <form class="tarjeta form" id="nv-form" style="margin-top:10px">
        <div class="campo"><label for="nv-titulo">Título</label><input id="nv-titulo" name="titulo" maxlength="60" required placeholder="Ej. 🏆 ¡Nuevo torneo!"></div>
        <div class="campo"><label for="nv-cuerpo">Texto</label><textarea id="nv-cuerpo" name="cuerpo" rows="2" maxlength="180" required placeholder="Ej. Abrió la inscripción del torneo de 7ma. Cupos limitados."></textarea></div>
        <div class="campo"><label for="nv-url">Al tocar el aviso abre</label><select id="nv-url" name="url">
          <option value="/">Inicio</option><option value="/turnos.html">Turnos</option><option value="/torneos.html">Torneos</option>
          <option value="/calendario.html">Calendario</option><option value="/disponibles.html">Quiero jugar</option><option value="/clases.html">Clases</option><option value="/club.html">El club</option></select></div>
        <button class="btn btn--primario btn--bloque" type="submit">📣 Enviar aviso</button>
      </form>
    </section>
    <section class="seccion">
      <div class="seccion__titulo"><h2>Links cortos y QR</h2></div>
      <p class="texto-suave">Links fáciles de decir o escribir, y su QR con el logo. Descargá el cartel para imprimir y pegarlo en la cancha, la cantina o el mostrador.</p>
      <div class="qr-grilla">${LINKS.map((l) => `<div class="tarjeta qr-item" data-id="${l.id}">
        <canvas class="qr-item__qr" width="220" height="220" aria-label="QR de ${escapar(SITIO + l.corto)}"></canvas>
        <div class="qr-item__info"><strong>${escapar(l.titulo)}</strong><code>${escapar(SITIO.replace("https://", "") + (l.corto === "/" ? "" : l.corto))}</code></div>
        <div class="chips">
          <button type="button" class="btn btn--fantasma btn--chico" data-a="copiar">🔗 Copiar link</button>
          <button type="button" class="btn btn--secundario btn--chico" data-a="qr">⬇️ QR</button>
          <button type="button" class="btn btn--primario btn--chico" data-a="cartel">🖨️ Cartel para imprimir</button>
        </div></div>`).join("")}</div>
    </section>`;

  // ---- Avisos ----
  const f = panel.querySelector("#nv-form");
  if (!esDemo) contarNovedades().then((r) => { panel.querySelector("#nv-total").textContent = `${r.total} ${r.total === 1 ? "celu" : "celus"} con avisos`; }).catch(() => { panel.querySelector("#nv-total").textContent = "sin datos"; });
  else panel.querySelector("#nv-total").textContent = "demo";
  panel.querySelector("#nv-plantillas").onclick = (e) => {
    const b = e.target.closest("[data-p]");
    if (!b) return;
    const p = PLANTILLAS[b.dataset.p];
    f.titulo.value = p.t; f.cuerpo.value = p.c; f.url.value = p.u;
    f.cuerpo.focus();
  };
  f.onsubmit = (e) => {
    e.preventDefault();
    const datos = { titulo: f.titulo.value.trim(), cuerpo: f.cuerpo.value.trim(), url: f.url.value };
    conBoton(e.submitter, async () => {
      if (esDemo) throw new Error("Los avisos funcionan en la web real, no en la demo.");
      if (!(await confirmar(`¿Mandar "${datos.titulo}" a todos los que activaron los avisos?`, { si: "Enviar" }))) return;
      const r = await enviarNovedad(datos);
      toast(r.ok ? `Aviso enviado a ${r.ok} ${r.ok === 1 ? "celu" : "celus"}.` : "Todavía nadie activó los avisos.");
      f.reset();
    });
  };

  // ---- QR ----
  panel.querySelectorAll(".qr-item").forEach((n) => {
    const l = LINKS.find((x) => x.id === n.dataset.id);
    dibujarQR(n.querySelector("canvas"), SITIO + l.corto, 220);
  });
  panel.querySelector(".qr-grilla").onclick = async (e) => {
    const b = e.target.closest("[data-a]");
    if (!b) return;
    const l = LINKS.find((x) => x.id === b.closest("[data-id]").dataset.id);
    const url = SITIO + l.corto;
    if (b.dataset.a === "copiar") {
      try { await navigator.clipboard.writeText(url); toast("Link copiado: " + url); } catch { prompt("Copiá el link:", url); }
    } else if (b.dataset.a === "qr") {
      const c = document.createElement("canvas");
      await dibujarQR(c, url, 1024);
      descargar(c, `qr-rincon-padel-${l.id}.png`);
    } else {
      const c = await cartel(l, url);
      descargar(c, `cartel-qr-rincon-padel-${l.id}.png`);
      imprimir(c);
    }
  };
}

/** QR con corrección alta (H) y el logo en el centro, sobre fondo blanco. */
async function dibujarQR(canvas, texto, tam) {
  const q = qrcode(0, "H");
  q.addData(texto); q.make();
  const n = q.getModuleCount(), margen = 4, celda = tam / (n + margen * 2);
  canvas.width = canvas.height = tam;
  const g = canvas.getContext("2d");
  g.fillStyle = "#fff"; g.fillRect(0, 0, tam, tam);
  g.fillStyle = "#0a0a0a";
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) g.fillRect(Math.floor((c + margen) * celda), Math.floor((r + margen) * celda), Math.ceil(celda), Math.ceil(celda));
  const logo = await cargarImg("assets/logo.png").catch(() => null);
  if (logo) {
    const L = tam * 0.22, x = (tam - L) / 2;
    g.fillStyle = "#0a0a0a"; g.beginPath(); g.arc(tam / 2, tam / 2, L * 0.62, 0, Math.PI * 2); g.fill();
    g.drawImage(logo, x, x, L, L);
  }
  return canvas;
}

const cargarImg = (src) => new Promise((ok, mal) => { const i = new Image(); i.onload = () => ok(i); i.onerror = mal; i.src = src; });

/** Cartel A4 (1240×1754 px, 150 dpi) negro y verde con logo, título, QR y link. */
async function cartel(l, url) {
  const W = 1240, H = 1754, V = "#5be33a", F = '"Montserrat", system-ui, sans-serif';
  try { await document.fonts?.load(`900 40px "Montserrat"`); } catch { /* fuente del sistema */ }
  const c = document.createElement("canvas"); c.width = W; c.height = H;
  const g = c.getContext("2d");
  g.fillStyle = "#0a0a0a"; g.fillRect(0, 0, W, H);
  g.strokeStyle = V; g.lineWidth = 10; g.strokeRect(40, 40, W - 80, H - 80);
  const logo = await cargarImg("assets/logo.png").catch(() => null);
  if (logo) g.drawImage(logo, (W - 260) / 2, 110, 260, 260);
  g.textAlign = "center"; g.fillStyle = "#fff"; g.font = `900 92px ${F}`;
  g.fillText(l.titulo.toUpperCase(), W / 2, 500, W - 160);
  g.fillStyle = V; g.font = `700 46px ${F}`; g.fillText(l.sub, W / 2, 575, W - 160);
  const qr = await dibujarQR(document.createElement("canvas"), url, 760);
  g.fillStyle = "#fff"; g.fillRect((W - 800) / 2, 650, 800, 800);
  g.drawImage(qr, (W - 760) / 2, 670, 760, 760);
  g.fillStyle = "#fff"; g.font = `800 58px ${F}`; g.fillText(url.replace("https://", ""), W / 2, 1560, W - 160);
  g.fillStyle = "rgba(255,255,255,.7)"; g.font = `600 36px ${F}`; g.fillText("Escaneá con la cámara del celu · @rinconpadel.vg", W / 2, 1640, W - 160);
  return c;
}

function descargar(canvas, nombre) {
  canvas.toBlob((b) => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(b); a.download = nombre;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }, "image/png");
}

function imprimir(canvas) {
  const w = window.open("", "_blank");
  if (!w) return toast("Se descargó el cartel. Abrilo e imprimilo en A4.");
  w.document.write(`<!doctype html><title>Cartel Rincón Pádel</title><style>@page{size:A4;margin:0}html,body{margin:0;background:#0a0a0a}img{width:100%;height:auto;display:block}</style><img src="${canvas.toDataURL("image/png")}" onload="setTimeout(()=>print(),300)">`);
  w.document.close();
}
