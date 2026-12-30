/** Ticket del turno confirmado: en pantalla (sale como impreso y cae el sello) y como imagen 1080×1350 para compartir. */
import { CLUB } from "../config.js";
import { datosTicket, textoTicket } from "../padel/ticket.js";
import { compartirLienzo, descargarLienzo } from "./ventanaFlyer.js";
import { $, escapar, conBoton } from "../ui.js";

const ciudad = () => CLUB.ciudad.split(",")[0];

export function htmlTicket(r) {
  const t = datosTicket(r);
  return `<div class="ticket-ranura"><article class="ticket" aria-label="Ticket del turno">
      <header class="ticket__cab"><img src="assets/logo-chico.webp" alt="" width="52" height="52"><strong>Rincón <span class="texto-neon">Pádel</span></strong></header>
      <p class="ticket__dia">${escapar(t.dia)}</p>
      <p class="ticket__hora">${t.desde}<small>a ${t.hasta}</small></p>
      <p class="ticket__dato">${t.duracion}${t.nombre ? ` · ${escapar(t.nombre)}` : ""}</p>
      <span class="ticket__sello" aria-label="Turno confirmado">Confirmado</span>
      <div class="ticket__corte" aria-hidden="true"></div>
      <dl class="ticket__precios">${t.precios.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join("")}</dl>
      <p class="ticket__lugar">${escapar(CLUB.direccion)}, ${escapar(ciudad())}</p>
    </article></div>
    <div class="ticket-acciones">
      <button class="btn btn--primario btn--bloque" type="button" id="tk-compartir">Compartir ticket</button>
      <a class="btn btn--wsp" id="tk-wsp" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(textoTicket(r, CLUB))}">WhatsApp</a>
      <button class="btn btn--fantasma" type="button" id="tk-bajar">Descargar</button>
    </div>`;
}

export function conectarTicket(r) {
  // Se arma antes de tocar: algunos celulares no dejan compartir si el dibujo tarda.
  let lienzo = null;
  const armar = async () => (lienzo ||= await dibujarTicket(r));
  armar().catch(() => {});
  const archivo = `turno-rincon-padel-${r.inicio.slice(0, 10)}.png`;
  $("#tk-compartir").onclick = (e) => conBoton(e.currentTarget, async () => compartirLienzo(await armar(), archivo, textoTicket(r, CLUB)));
  $("#tk-bajar").onclick = (e) => conBoton(e.currentTarget, async () => descargarLienzo(await armar(), archivo));
}

const ANCHO = 1080, ALTO = 1350, VERDE = "#5be33a";
const cargarImagen = (src) => new Promise((ok) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = src; });

export async function dibujarTicket(r) {
  const t = datosTicket(r);
  const [logo] = await Promise.all([cargarImagen("assets/logo.webp"), ...[600, 700, 800, 900].map((p) => document.fonts?.load(`${p} 40px "Montserrat"`).catch(() => {}))]);
  const c = document.createElement("canvas");
  c.width = ANCHO; c.height = ALTO;
  const g = c.getContext("2d");
  const letra = (peso, tam) => { g.font = `${peso} ${tam}px "Montserrat", system-ui, sans-serif`; };
  const texto = (s, x, y, peso, tam, color, lado = "left", max = 0) => {
    letra(peso, tam);
    while (max && g.measureText(s).width > max && tam > 24) letra(peso, (tam -= 2));
    g.fillStyle = color; g.textAlign = lado; g.fillText(s, x, y);
  };

  g.fillStyle = "#0a0a0a"; g.fillRect(0, 0, ANCHO, ALTO);
  const luz = g.createRadialGradient(540, 420, 40, 540, 420, 820);
  luz.addColorStop(0, "rgba(91,227,58,.20)"); luz.addColorStop(1, "rgba(91,227,58,0)");
  g.fillStyle = luz; g.fillRect(0, 0, ANCHO, ALTO);

  // Papel, con las dos muescas en la línea de corte.
  const X = 80, Y = 80, W = 920, H = 1190, R = 44, M = 30, corte = 830;
  const papel = new Path2D();
  papel.moveTo(X + R, Y);
  papel.arcTo(X + W, Y, X + W, Y + R, R);
  papel.lineTo(X + W, corte - M); papel.arc(X + W, corte, M, -Math.PI / 2, Math.PI / 2, true);
  papel.arcTo(X + W, Y + H, X + W - R, Y + H, R);
  papel.arcTo(X, Y + H, X, Y + H - R, R);
  papel.lineTo(X, corte + M); papel.arc(X, corte, M, Math.PI / 2, -Math.PI / 2, true);
  papel.arcTo(X, Y, X + R, Y, R);
  papel.closePath();
  g.save(); g.shadowColor = "rgba(91,227,58,.5)"; g.shadowBlur = 50; g.fillStyle = "#111411"; g.fill(papel); g.restore();
  g.strokeStyle = VERDE; g.lineWidth = 4; g.stroke(papel);

  const izq = X + 64, der = X + W - 64;
  if (logo) g.drawImage(logo, izq, Y + 52, 132, 132);
  texto("RINCÓN", izq + 160, Y + 112, 900, 50, "#fff");
  texto("PÁDEL", izq + 160, Y + 166, 900, 50, VERDE);
  texto(t.dia, izq, Y + 296, 700, 50, "#fff", "left", der - izq);
  g.save(); g.shadowColor = "rgba(91,227,58,.45)"; g.shadowBlur = 34; texto(t.desde, izq - 8, Y + 486, 900, 200, VERDE); g.restore();
  texto(`a ${t.hasta} · ${t.duracion}`, izq, Y + 574, 800, 54, "#fff");
  if (t.nombre) texto(t.nombre, izq, Y + 648, 600, 38, "#b5b5b5", "left", der - izq);

  // Sello
  g.save(); g.translate(der - 118, Y + 122); g.rotate(0.14);
  g.strokeStyle = VERDE; g.lineWidth = 6; g.beginPath(); g.roundRect ? g.roundRect(-140, -40, 280, 80, 16) : g.rect(-140, -40, 280, 80); g.stroke();
  texto("CONFIRMADO", 0, 13, 900, 35, VERDE, "center"); g.restore();

  g.save(); g.setLineDash([16, 14]); g.strokeStyle = "rgba(255,255,255,.28)"; g.lineWidth = 4;
  g.beginPath(); g.moveTo(X + M + 22, corte); g.lineTo(X + W - M - 22, corte); g.stroke(); g.restore();

  const filas = t.precios, alto = 82, y0 = corte + 90 + (3 - filas.length) * 30;
  filas.forEach(([k, v], i) => {
    const ultima = i === filas.length - 1;
    texto(k, izq, y0 + i * alto, ultima ? 800 : 600, 38, ultima ? "#fff" : "#b5b5b5");
    texto(v, der, y0 + i * alto, 900, ultima ? 54 : 42, ultima ? VERDE : "#fff", "right");
  });
  texto(`${CLUB.direccion}, ${ciudad()}`, izq, Y + H - 98, 700, 36, "#fff", "left", der - izq);
  texto("@rinconpadel.vg", izq, Y + H - 48, 600, 32, "#b5b5b5");
  return c;
}
