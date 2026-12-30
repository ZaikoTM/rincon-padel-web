/** Ticket del turno confirmado: en pantalla (sale como impreso y cae el sello) y como imagen 1080×1440 para compartir. */
import { CLUB } from "../config.js";
import { datosTicket, textoTicket } from "../padel/ticket.js";
import { compartirLienzo, descargarLienzo } from "./ventanaFlyer.js";
import { $, escapar, conBoton } from "../ui.js";

const ciudad = () => CLUB.ciudad.split(",")[0];

/** `celular`: a quién va el botón de WhatsApp (sin eso, se elige el contacto). */
export function htmlTicket(r, { celular = "" } = {}) {
  const t = datosTicket(r);
  return `<div class="ticket-ranura"><article class="ticket" aria-label="Ticket ${t.clase ? "de la clase" : "del turno"}">
      <header class="ticket__cab"><img src="assets/logo-chico.webp" alt="" width="52" height="52"><strong>Rincón <span class="texto-neon">Pádel</span></strong></header>
      ${t.clase ? `<p class="ticket__tipo">Clase de pádel</p>` : ""}
      <p class="ticket__dia">${escapar(t.dia)}</p>
      <div class="ticket__horas"><p><small>Empieza</small>${t.desde}</p><i aria-hidden="true"></i><p><small>Termina</small>${t.hasta}</p></div>
      ${t.profe ? `<div class="ticket__par"><p class="ticket__dato"><small>Duración</small>${t.duracion}</p><p class="ticket__dato"><small>Profe</small>${escapar(t.profe)}</p></div>` : `<p class="ticket__dato"><small>Duración</small>${t.duracion}</p>`}
      ${t.nombre ? `<p class="ticket__dato"><small>${t.quien}</small>${escapar(t.nombre)}</p>` : ""}
      <span class="ticket__sello" aria-label="Confirmado">Confirmado</span>
      <div class="ticket__corte" aria-hidden="true"></div>
      <dl class="ticket__precios">${t.precios.map(([k, v]) => `<div><dt>${escapar(k)}</dt><dd>${escapar(v)}</dd></div>`).join("")}</dl>
      <p class="ticket__lugar">${escapar(CLUB.direccion)}, ${escapar(ciudad())}</p>
    </article></div>
    <div class="ticket-acciones">
      <button class="btn btn--primario btn--bloque" type="button" id="tk-compartir">Compartir ticket</button>
      <a class="btn btn--wsp" id="tk-wsp" target="_blank" rel="noopener" href="https://wa.me/${celular}?text=${encodeURIComponent(textoTicket(r, CLUB))}">WhatsApp</a>
      <button class="btn btn--fantasma" type="button" id="tk-bajar">Descargar</button>
    </div>`;
}

export function conectarTicket(r) {
  // Se arma antes de tocar: algunos celulares no dejan compartir si el dibujo tarda.
  let lienzo = null;
  const armar = async () => (lienzo ||= await dibujarTicket(r));
  armar().catch(() => {});
  const archivo = `${r.tipo === "clase" ? "clase" : "turno"}-rincon-padel-${r.inicio.slice(0, 10)}.png`;
  $("#tk-compartir").onclick = (e) => conBoton(e.currentTarget, async () => compartirLienzo(await armar(), archivo, textoTicket(r, CLUB)));
  $("#tk-bajar").onclick = (e) => conBoton(e.currentTarget, async () => descargarLienzo(await armar(), archivo));
}

const ANCHO = 1080, ALTO = 1440, VERDE = "#5be33a";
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
  const X = 80, Y = 80, W = 920, H = 1280, R = 44, M = 30, corte = 926;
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
  if (t.clase) texto("Clase de pádel", izq, Y + 232, 700, 30, VERDE);
  texto(t.dia, izq, Y + 290, 800, 54, "#fff", "left", der - izq);
  // Las dos horas del mismo tamaño: la de inicio en verde y la de fin en blanco.
  const tituloChico = (s, x, y, lado) => texto(s, x, y, 700, 30, "#a8b3a4", lado);
  letra(900, 100);
  const tamHora = Math.floor((100 * 350) / Math.max(g.measureText(t.desde).width, g.measureText(t.hasta).width));
  tituloChico("Empieza", izq, Y + 374); tituloChico("Termina", der, Y + 374, "right");
  g.save(); g.shadowColor = "rgba(91,227,58,.45)"; g.shadowBlur = 30; texto(t.desde, izq - 4, Y + 494, 900, tamHora, VERDE); g.restore();
  texto(t.hasta, der + 4, Y + 494, 900, tamHora, "#fff", "right");
  const medio = (izq + g.measureText(t.desde).width + der - g.measureText(t.hasta).width) / 2;
  g.save(); g.translate(medio, Y + 446); g.strokeStyle = VERDE; g.lineWidth = 7; g.lineCap = g.lineJoin = "round"; g.beginPath();
  g.moveTo(-20, 0); g.lineTo(20, 0); g.moveTo(4, -17); g.lineTo(21, 0); g.lineTo(4, 17); g.stroke(); g.restore();
  tituloChico("Duración", izq, Y + 578); texto(t.duracion, izq, Y + 634, 800, 52, "#fff");
  if (t.profe) { tituloChico("Profe", der, Y + 578, "right"); texto(t.profe, der, Y + 634, 800, 52, "#fff", "right", 480); }
  if (t.nombre) { tituloChico(t.quien, izq, Y + 706); texto(t.nombre, izq, Y + 762, 800, 48, "#fff", "left", der - izq); }

  // Sello
  g.save(); g.translate(der - 118, Y + 122); g.rotate(0.14);
  g.strokeStyle = VERDE; g.lineWidth = 6; g.beginPath(); g.roundRect ? g.roundRect(-140, -40, 280, 80, 16) : g.rect(-140, -40, 280, 80); g.stroke();
  texto("CONFIRMADO", 0, 13, 900, 35, VERDE, "center"); g.restore();

  g.save(); g.setLineDash([16, 14]); g.strokeStyle = "rgba(255,255,255,.28)"; g.lineWidth = 4;
  g.beginPath(); g.moveTo(X + M + 22, corte); g.lineTo(X + W - M - 22, corte); g.stroke(); g.restore();

  const filas = t.precios, cuatro = filas.length > 3, alto = cuatro ? 66 : 82, y0 = corte + (cuatro ? 76 : 90 + (3 - filas.length) * 30);
  filas.forEach(([k, v], i) => {
    const ultima = i === filas.length - 1;
    texto(k, izq, y0 + i * alto, ultima ? 800 : 600, 38, ultima ? "#fff" : "#b5b5b5");
    texto(v, der, y0 + i * alto, 900, ultima ? 54 : 42, ultima ? VERDE : "#fff", "right");
  });
  texto(`${CLUB.direccion}, ${ciudad()}`, izq, Y + H - 98, 700, 36, "#fff", "left", der - izq);
  texto("@rinconpadel.vg", izq, Y + H - 48, 600, 32, "#b5b5b5");
  return c;
}
