/**
 * Compartir "¿Querés jugar y no tenés compañero?": link a Jugadores disponibles + imagen 9:16 para historias,
 * con los jugadores disponibles de los próximos días (opcional) o solo la invitación.
 */
import { CLUB } from "../config.js";
import { listarDisponibles, nombreCategoria, POSICIONES } from "../servicios/disponibles.js";
import { hoyAR, sumarDias, etiquetaDia, minutosAHora } from "../padel/tiempo.js";
import { modal, toast, escapar } from "../ui.js";

export const linkDisponibles = () => `${CLUB.sitio || location.origin}/disponibles.html`;
const textoCorto = () => linkDisponibles().replace(/^https?:\/\//, "");
const W = 1080, H = 1920, VERDE = "#5be33a";
const cargar = (src) => new Promise((ok) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = src; });
const F = (peso, px, fam) => `${peso} ${px}px ${fam === "M" ? "Montserrat" : "Inter"}, system-ui, sans-serif`;
function rr(c, x, y, w, h, r) { c.beginPath(); c.roundRect ? c.roundRect(x, y, w, h, r) : c.rect(x, y, w, h); }

async function copiarLink() {
  try { await navigator.clipboard.writeText(linkDisponibles()); } catch {
    const t = document.createElement("textarea"); t.value = linkDisponibles(); document.body.appendChild(t); t.select();
    try { document.execCommand("copy"); } catch {}
    t.remove();
  }
  toast("Link copiado. Pegalo en el sticker \"Enlace\" de tu historia.");
}

export function abrirCompartirDisponibles() {
  const st = { modo: "jugadores", avisos: null };
  const m = modal({
    titulo: "Compartir \"Quiero jugar\"",
    contenido: `<div class="form cr">
      <div class="campo" style="margin:0"><label>Link</label>
        <div class="cr-link"><input readonly value="${escapar(linkDisponibles())}" aria-label="Link de jugadores disponibles"><button class="btn btn--primario btn--chico" type="button" id="cd-copiar">Copiar</button></div>
        <small class="texto-suave">En Instagram: historia → sticker <b>Enlace</b> → pegá el link. Abre directo la lista de jugadores disponibles.</small></div>
      <div class="campo" style="margin:0"><label>Imagen para historias</label>
        <div class="segmentado" id="cd-modo">
          <button type="button" data-m="jugadores" aria-pressed="true">Con jugadores disponibles</button>
          <button type="button" data-m="invitacion" aria-pressed="false">Solo invitación</button></div></div>
      <div class="cr-vista"><canvas id="cd-lienzo" width="${W}" height="${H}" aria-label="Vista previa de la imagen"></canvas></div>
      <div class="cr-botones">
        <button class="btn btn--primario" type="button" id="cd-compartir">📲 Compartir en Instagram</button>
        <button class="btn btn--secundario" type="button" id="cd-descargar">⬇ Descargar</button>
      </div>
    </div>`,
  });
  const $m = (s) => m.nodo.querySelector(s);
  const lienzo = $m("#cd-lienzo");
  $m("#cd-copiar").onclick = copiarLink;
  $m("#cd-modo").onclick = (e) => {
    const b = e.target.closest("[data-m]"); if (!b) return;
    st.modo = b.dataset.m;
    m.nodo.querySelectorAll("#cd-modo [data-m]").forEach((x) => x.setAttribute("aria-pressed", x === b));
    dibujar(lienzo, st);
  };
  const blob = () => new Promise((ok) => lienzo.toBlob(ok, "image/png"));
  const nombre = () => `rincon-padel-quiero-jugar-${hoyAR()}.png`;
  const descargar = async () => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(await blob()); a.download = nombre();
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    toast("Imagen descargada en tamaño historia (1080×1920).");
  };
  $m("#cd-descargar").onclick = descargar;
  $m("#cd-compartir").onclick = async () => {
    const texto = `🎾 ¿Querés jugar y no tenés compañero? Encontrá jugadores en Rincón Pádel: ${linkDisponibles()}`;
    try {
      const archivo = new File([await blob()], nombre(), { type: "image/png" });
      if (navigator.canShare && navigator.canShare({ files: [archivo] })) { await navigator.share({ files: [archivo], text: texto }); return; }
    } catch (e) { if (e && e.name === "AbortError") return; }
    await descargar();
    await copiarLink();
  };
  dibujar(lienzo, st);
}

let turno = 0;
async function dibujar(lienzo, st) {
  const yo = ++turno;
  if (st.modo === "jugadores" && !st.avisos) st.avisos = await listarDisponibles().catch(() => []);
  const [foto, logo] = await Promise.all([
    cargar("assets/fotos/cancha-flyer.webp").then((i) => i || cargar("assets/fotos/cancha-2.webp")),
    cargar("assets/logo.png"),
    document.fonts?.ready,
  ]);
  if (yo !== turno) return;
  const c = lienzo.getContext("2d");
  c.fillStyle = "#070807"; c.fillRect(0, 0, W, H);
  if (foto) {
    const esc = Math.max(W / foto.width, H / foto.height);
    c.drawImage(foto, (W - foto.width * esc) / 2, (H - foto.height * esc) / 2, foto.width * esc, foto.height * esc);
    const g = c.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, "rgba(0,0,0,.6)"); g.addColorStop(.45, "rgba(0,0,0,.78)"); g.addColorStop(1, "rgba(0,0,0,.93)");
    c.fillStyle = g; c.fillRect(0, 0, W, H);
  }
  const glow = c.createRadialGradient(W / 2, 240, 20, W / 2, 240, W);
  glow.addColorStop(0, "rgba(91,227,58,.28)"); glow.addColorStop(1, "rgba(91,227,58,0)");
  c.fillStyle = glow; c.fillRect(0, 0, W, H);

  if (logo) { c.save(); c.shadowColor = "rgba(91,227,58,.8)"; c.shadowBlur = 40; c.drawImage(logo, W / 2 - 110, 110, 220, 220); c.restore(); }
  c.textAlign = "center";
  c.fillStyle = "#fff"; c.font = F(900, 58, "M"); c.fillText("RINCÓN PÁDEL", W / 2, 390);

  c.fillStyle = "#fff"; c.font = F(900, 92, "M");
  c.fillText("¿QUERÉS JUGAR", W / 2, 540);
  c.fillText("Y NO TENÉS", W / 2, 645);
  c.save(); c.shadowColor = "rgba(91,227,58,.9)"; c.shadowBlur = 34; c.fillStyle = VERDE;
  c.font = F(900, 108, "M"); c.fillText("COMPAÑERO?", W / 2, 765); c.restore();
  c.fillStyle = "#e8e8e8"; c.font = F(600, 44); c.fillText("Acá podés conseguir 🙋", W / 2, 845);

  let y = 920;
  const avisos = st.modo === "jugadores" ? (st.avisos || []).slice(0, 5) : [];
  if (avisos.length) {
    c.fillStyle = "#fff"; c.font = F(800, 40, "M"); c.fillText("ESTÁN DISPONIBLES", W / 2, y + 30);
    y += 60;
    const hoy = hoyAR();
    for (const a of avisos) {
      const dia = a.fecha === hoy ? "Hoy" : a.fecha === sumarDias(hoy, 1) ? "Mañana" : etiquetaDia(a.fecha);
      rr(c, 90, y, W - 180, 112, 26); c.fillStyle = "rgba(91,227,58,.12)"; c.fill();
      c.lineWidth = 3; c.strokeStyle = "rgba(91,227,58,.7)"; c.stroke();
      c.textAlign = "left";
      c.fillStyle = "#fff"; c.font = F(800, 40, "M");
      const nom = a.nombre.length > 18 ? a.nombre.slice(0, 17) + "…" : a.nombre;
      c.fillText(nom, 125, y + 50);
      c.fillStyle = "#cfcfcf"; c.font = F(600, 30);
      c.fillText(`${nombreCategoria(a.categoria)} · ${POSICIONES[a.posicion] || ""}`, 125, y + 92);
      c.textAlign = "right";
      c.fillStyle = VERDE; c.font = F(800, 38, "M"); c.fillText(dia, W - 125, y + 50);
      c.fillStyle = "#fff"; c.font = F(700, 32); c.fillText(`${minutosAHora(a.desde % 1440)} a ${minutosAHora(a.hasta % 1440)}`, W - 125, y + 92);
      c.textAlign = "center";
      y += 128;
    }
    const resto = (st.avisos || []).length - avisos.length;
    if (resto > 0) { c.fillStyle = "#cfcfcf"; c.font = F(600, 32); c.fillText(`y ${resto} jugador${resto > 1 ? "es" : ""} más en la web`, W / 2, y + 30); }
  } else {
    // Cómo funciona (3 pasos)
    const pasos = [["1", "Publicá tu horario", "día, hora, categoría y posición"], ["2", "Arreglen por WhatsApp", "te escriben o escribís vos"], ["3", "Reserven la cancha", "con un toque, desde la web"]];
    y += 10;
    for (const [n, t, s] of pasos) {
      rr(c, 110, y, W - 220, 150, 28); c.fillStyle = "rgba(255,255,255,.07)"; c.fill();
      c.beginPath(); c.arc(190, y + 75, 44, 0, Math.PI * 2); c.fillStyle = VERDE; c.fill();
      c.fillStyle = "#06140a"; c.font = F(900, 50, "M"); c.fillText(n, 190, y + 93);
      c.textAlign = "left";
      c.fillStyle = "#fff"; c.font = F(800, 42, "M"); c.fillText(t, 260, y + 68);
      c.fillStyle = "#cfcfcf"; c.font = F(500, 32); c.fillText(s, 260, y + 112);
      c.textAlign = "center";
      y += 172;
    }
  }

  const cy = 1600, cw = 820, ch = 120;
  c.save(); c.shadowColor = "rgba(91,227,58,.8)"; c.shadowBlur = 40;
  rr(c, (W - cw) / 2, cy, cw, ch, 60);
  const g2 = c.createLinearGradient(0, cy, 0, cy + ch); g2.addColorStop(0, "#7dff58"); g2.addColorStop(1, "#3fb823");
  c.fillStyle = g2; c.fill(); c.restore();
  c.fillStyle = "#06140a"; c.font = F(900, 46, "M"); c.fillText("👆 TOCÁ EL ENLACE", W / 2, cy + 76);
  c.fillStyle = "#fff"; c.font = F(700, 38); c.fillText(textoCorto(), W / 2, cy + 190);
  c.fillStyle = "#9a9a9a"; c.font = F(500, 30); c.fillText("Sin cuenta · gratis · vence solo cuando pasa el horario", W / 2, cy + 240);
  c.textAlign = "left";
}
