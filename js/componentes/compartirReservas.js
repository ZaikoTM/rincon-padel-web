/**
 * "Compartir reservas": link directo a Turnos para pegar en historias de Instagram o WhatsApp,
 * y una imagen 9:16 "Reservá tu cancha" (con los horarios libres del día, opcional).
 */
import { CLUB } from "../config.js";
import * as T from "../servicios/turnos.js";
import { hoyAR, sumarDias, minutosAHora, formatoPesos, duracionTexto } from "../padel/tiempo.js";
import { modal, toast, escapar } from "../ui.js";

export const linkReservas = () => `${CLUB.sitio || location.origin}/turnos.html`;
const textoCorto = () => linkReservas().replace(/^https?:\/\//, "");
const W = 1080, H = 1920, VERDE = "#5be33a";
const cargar = (src) => new Promise((ok) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = src; });

export async function copiarLinkReservas() {
  try {
    await navigator.clipboard.writeText(linkReservas());
  } catch {
    const t = document.createElement("textarea");
    t.value = linkReservas(); document.body.appendChild(t); t.select();
    try { document.execCommand("copy"); } catch {}
    t.remove();
  }
  toast("Link copiado. Pegalo en el sticker \"Enlace\" de tu historia.");
}

export function abrirCompartirReservas() {
  const st = { dia: "hoy" };
  const m = modal({
    titulo: "Compartir reservas",
    contenido: `<div class="form cr">
      <div class="campo" style="margin:0"><label>Link para reservar</label>
        <div class="cr-link"><input readonly value="${escapar(linkReservas())}" aria-label="Link de reservas"><button class="btn btn--primario btn--chico" type="button" id="cr-copiar">Copiar</button></div>
        <small class="texto-suave">En Instagram: historia → sticker <b>Enlace</b> → pegá el link. Abre directo los horarios libres.</small></div>
      <div class="campo" style="margin:0"><label>Imagen para historias</label>
        <div class="segmentado" id="cr-dia">
          <button type="button" data-d="hoy" aria-pressed="true">Libres hoy</button>
          <button type="button" data-d="manana" aria-pressed="false">Libres mañana</button>
          <button type="button" data-d="no" aria-pressed="false">Sin horarios</button></div></div>
      <div class="cr-vista"><canvas id="cr-lienzo" width="${W}" height="${H}" aria-label="Vista previa de la imagen"></canvas></div>
      <div class="cr-botones">
        <button class="btn btn--primario" type="button" id="cr-compartir">📲 Compartir imagen</button>
        <button class="btn btn--secundario" type="button" id="cr-descargar">⬇ Descargar</button>
      </div>
    </div>`,
  });
  const $m = (s) => m.nodo.querySelector(s);
  const lienzo = $m("#cr-lienzo");
  $m("#cr-copiar").onclick = copiarLinkReservas;
  $m("#cr-dia").onclick = (e) => {
    const b = e.target.closest("[data-d]"); if (!b) return;
    st.dia = b.dataset.d;
    m.nodo.querySelectorAll("#cr-dia [data-d]").forEach((x) => x.setAttribute("aria-pressed", x === b));
    dibujar(lienzo, st.dia);
  };
  const blob = () => new Promise((ok) => lienzo.toBlob(ok, "image/png"));
  const nombre = () => `rincon-padel-reservas-${st.dia === "no" ? "" : (st.dia === "hoy" ? hoyAR() : sumarDias(hoyAR(), 1)) + "-"}historia.png`.replace("--", "-");
  const descargar = async () => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(await blob()); a.download = nombre();
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    toast("Imagen descargada.");
  };
  $m("#cr-descargar").onclick = descargar;
  $m("#cr-compartir").onclick = async () => {
    const texto = `🎾 Reservá tu cancha en Rincón Pádel: ${linkReservas()}`;
    try {
      const archivo = new File([await blob()], nombre(), { type: "image/png" });
      if (navigator.canShare && navigator.canShare({ files: [archivo] })) { await navigator.share({ files: [archivo], text: texto }); return; }
    } catch (e) { if (e && e.name === "AbortError") return; }
    await descargar();
    await copiarLinkReservas();
  };
  dibujar(lienzo, st.dia);
}

function rr(c, x, y, w, h, r) { c.beginPath(); c.roundRect ? c.roundRect(x, y, w, h, r) : c.rect(x, y, w, h); }
const F = (peso, px, fam) => `${peso} ${px}px ${fam === "M" ? "Montserrat" : "Inter"}, system-ui, sans-serif`;

let turno = 0;
async function dibujar(lienzo, dia) {
  const yo = ++turno;
  const fecha = dia === "manana" ? sumarDias(hoyAR(), 1) : hoyAR();
  const [foto, logo, reglas, horarios] = await Promise.all([
    cargar("assets/fotos/cancha-flyer.webp").then((i) => i || cargar("assets/fotos/cancha-2.webp")),
    cargar("assets/logo.png"),
    T.obtenerReglas().catch(() => null),
    dia === "no" ? [] : T.horariosDelDia(fecha, 90).catch(() => []),
    document.fonts?.ready,
  ]);
  if (yo !== turno) return;
  const c = lienzo.getContext("2d");
  c.fillStyle = "#070807"; c.fillRect(0, 0, W, H);
  if (foto) {
    const esc = Math.max(W / foto.width, H / foto.height);
    c.drawImage(foto, (W - foto.width * esc) / 2, (H - foto.height * esc) / 2, foto.width * esc, foto.height * esc);
    const g = c.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, "rgba(0,0,0,.55)"); g.addColorStop(.45, "rgba(0,0,0,.72)"); g.addColorStop(1, "rgba(0,0,0,.92)");
    c.fillStyle = g; c.fillRect(0, 0, W, H);
  }
  const glow = c.createRadialGradient(W / 2, 260, 20, W / 2, 260, W);
  glow.addColorStop(0, "rgba(91,227,58,.28)"); glow.addColorStop(1, "rgba(91,227,58,0)");
  c.fillStyle = glow; c.fillRect(0, 0, W, H);

  // Logo
  if (logo) { c.save(); c.shadowColor = "rgba(91,227,58,.8)"; c.shadowBlur = 40; c.drawImage(logo, W / 2 - 130, 130, 260, 260); c.restore(); }
  c.textAlign = "center"; c.fillStyle = "#fff";
  c.font = F(900, 66, "M"); c.fillText("RINCÓN PÁDEL", W / 2, 470);

  // Título
  c.save(); c.shadowColor = "rgba(91,227,58,.9)"; c.shadowBlur = 34; c.fillStyle = VERDE;
  c.font = F(900, 128, "M"); c.fillText("RESERVÁ", W / 2, 660); c.fillText("TU CANCHA", W / 2, 790);
  c.restore();
  c.fillStyle = "#e8e8e8"; c.font = F(600, 40);
  c.fillText("Todos los días · de 08:00 a 02:30", W / 2, 870);

  let y = 940;
  const libres = (horarios || []).filter((h) => h.libre);
  if (dia !== "no") {
    const titulo = dia === "manana" ? "LIBRES MAÑANA" : "LIBRES HOY";
    c.fillStyle = "#fff"; c.font = F(800, 40, "M"); c.fillText(titulo, W / 2, y + 40);
    y += 76;
    if (libres.length) {
      const lista = libres.slice(0, 12), cols = 4, cw = 210, ch = 92, gap = 18;
      const filas = Math.ceil(lista.length / cols), x0 = (W - (cols * cw + (cols - 1) * gap)) / 2;
      lista.forEach((h, i) => {
        const fx = x0 + (i % cols) * (cw + gap), fy = y + Math.floor(i / cols) * (ch + gap);
        rr(c, fx, fy, cw, ch, 22); c.fillStyle = "rgba(91,227,58,.14)"; c.fill();
        c.lineWidth = 3; c.strokeStyle = "rgba(91,227,58,.85)"; c.stroke();
        c.fillStyle = VERDE; c.font = F(800, 46, "M"); c.fillText(minutosAHora(h.inicio), fx + cw / 2, fy + 62);
      });
      y += filas * (ch + gap);
      if (libres.length > 12) { c.fillStyle = "#cfcfcf"; c.font = F(600, 32); c.fillText(`y ${libres.length - 12} horarios más`, W / 2, y + 30); y += 50; }
    } else {
      c.fillStyle = "#cfcfcf"; c.font = F(600, 36); c.fillText("¡Completo! Mirá los otros días en la web.", W / 2, y + 40); y += 70;
    }
    y += 20;
  }

  // Precios
  const durs = reglas?.duraciones || [];
  if (durs.length) {
    const txt = durs.map((d) => `${duracionTexto(d.minutos)} ${formatoPesos(d.precio)}`).join("   ·   ");
    c.fillStyle = "#fff"; c.font = F(700, 40); c.fillText(txt, W / 2, Math.max(y + 50, 1500));
    c.fillStyle = "#bdbdbd"; c.font = F(500, 30); c.fillText("Seña online con Mercado Pago · el resto en la cancha", W / 2, Math.max(y + 100, 1550));
  }

  // CTA
  const cy = 1640, cw = 820, ch = 120;
  c.save(); c.shadowColor = "rgba(91,227,58,.8)"; c.shadowBlur = 40;
  rr(c, (W - cw) / 2, cy, cw, ch, 60);
  const g2 = c.createLinearGradient(0, cy, 0, cy + ch); g2.addColorStop(0, "#7dff58"); g2.addColorStop(1, "#3fb823");
  c.fillStyle = g2; c.fill(); c.restore();
  c.fillStyle = "#06140a"; c.font = F(900, 46, "M"); c.fillText("👆 TOCÁ EL ENLACE", W / 2, cy + 76);
  c.fillStyle = "#fff"; c.font = F(700, 38); c.fillText(textoCorto(), W / 2, cy + 190);
  c.fillStyle = "#9a9a9a"; c.font = F(500, 30); c.fillText(`${CLUB.direccion || ""} · ${String(CLUB.ciudad || "").split(",")[0]}`, W / 2, cy + 240);
  c.textAlign = "left";
}
