/**
 * Dibujo del flyer de turnos libres para historias (1080×1920): negro y verde, letra grande y mucho aire.
 * Abajo queda un recuadro blanco del tamaño del sticker "Enlace" de Instagram, para pegar el sticker encima
 * (Instagram no permite links dentro de la imagen). En el flyer nunca se escribe la dirección de la página.
 */
import { columnasParejas } from "../padel/flyerTurnos.js";

export const W = 1080, H = 1920;
export const VERDE = "#5be33a";
const M = "Montserrat, system-ui, sans-serif";
export const STICKER = { y: 1420, w: 660, h: 138, r: 42 };
const PRECIOS_Y = 1592;
/** Pelotitas sobre el césped: x, y, radio. */
const PELOTAS = [[128, 1742, 34], [452, 1762, 32], [507, 1784, 34], [968, 1768, 35], [742, 1846, 40]];

/** crossOrigin: las fotos de los torneos están en Supabase y sin esto el navegador no deja exportar el dibujo. */
export const cargar = (src) => new Promise((ok) => { const i = new Image(); if (/^https?:/.test(src)) i.crossOrigin = "anonymous"; i.onload = () => ok(i); i.onerror = () => ok(null); i.src = src; });

const FOTO_CANCHA = "assets/fotos/cancha-flyer.webp";

let base = null;
const fondos = new Map();
/**
 * Logo, tipografía y fondo; cada cosa se prepara una sola vez.
 * @param {string} tipo "cesped", "cancha" o la dirección de una foto propia ya encuadrada.
 */
export async function prepararFlyer(tipo = "cesped") {
  base ||= Promise.all([
    cargar("assets/logo.png"),
    ...[500, 600, 700, 800, 900].map((p) => document.fonts?.load(`${p} 60px Montserrat`, "Áá¡0").catch(() => null)),
  ]);
  const [logo] = await base;
  if (!fondos.has(tipo)) {
    const foto = tipo === "cesped" ? null : await cargar(tipo === "cancha" ? FOTO_CANCHA : tipo);
    // Si la foto no abre va el césped, sin guardarlo: la próxima vez se vuelve a probar.
    if (tipo !== "cesped" && !foto) return { logo, fondo: dibujarFondo(null) };
    fondos.set(tipo, dibujarFondo(foto));
  }
  return { logo, fondo: fondos.get(tipo) };
}

/** Azar con semilla: el fondo sale siempre igual. */
function azar(semilla) {
  let s = semilla;
  return () => ((s = (s * 16807) % 2147483647) / 2147483647);
}

function dibujarFondo(foto) {
  const lienzo = document.createElement("canvas");
  lienzo.width = W; lienzo.height = H;
  const c = lienzo.getContext("2d"), r = azar(7);
  if (foto) { fondoConFoto(c, foto); return lienzo; }
  const lineal = (x0, y0, x1, y1, ...cortes) => { const g = c.createLinearGradient(x0, y0, x1, y1); cortes.forEach(([p, col]) => g.addColorStop(p, col)); return g; };
  const luz = (x, y, radio, color) => { const g = c.createRadialGradient(x, y, 0, x, y, radio); g.addColorStop(0, color); g.addColorStop(1, "rgba(0,0,0,0)"); c.fillStyle = g; c.fillRect(0, 0, W, H); };

  c.fillStyle = lineal(0, 0, 0, H, [0, "#050805"], [.5, "#07130a"], [.72, "#0c2a12"], [1, "#14501f"]);
  c.fillRect(0, 0, W, H);
  luz(150, 620, 760, "rgba(46,150,40,.34)");
  luz(1060, 1180, 640, "rgba(91,227,58,.20)");

  pisoDeCesped(c, r, lineal);
  // Bordes más oscuros, para que la vista vaya al centro.
  const v = c.createRadialGradient(W / 2, 1000, 700, W / 2, 1000, 1250);
  v.addColorStop(0, "rgba(0,0,0,0)"); v.addColorStop(1, "rgba(0,0,0,.5)");
  c.fillStyle = v; c.fillRect(0, 0, W, H);
  return lienzo;
}

/**
 * Una sola foto de punta a punta, oscurecida para que se lea el texto y con un toque de verde.
 * claro = la franja del medio queda casi sin oscurecer, para que se vea la gente.
 * Ahí la foto va más abajo, para que el título no tape las caras; lo que falta arriba (cielo) se completa espejado.
 */
const BAJA = 230;
export function fondoConFoto(c, foto, claro = false) {
  const esc = Math.max(W / foto.width, H / foto.height);
  const x = (W - foto.width * esc) / 2, alto = foto.height * esc, y = (H - alto) / 2 + (claro ? BAJA : 0);
  c.drawImage(foto, x, y, foto.width * esc, alto);
  if (y > 0) { c.save(); c.translate(0, 2 * y); c.scale(1, -1); c.drawImage(foto, x, y, foto.width * esc, alto); c.restore(); c.drawImage(foto, x, y, foto.width * esc, alto); }
  const g = c.createLinearGradient(0, 0, 0, H);
  const cortes = claro ? [[0, .74], [.46, .68], [.52, .15], [.68, .15], [.76, .62], [1, .74]] : [[0, .66], [.5, .7], [1, .62]];
  cortes.forEach(([p, a]) => g.addColorStop(p, `rgba(2,8,4,${a})`));
  c.fillStyle = g; c.fillRect(0, 0, W, H);
  const luz = c.createRadialGradient(W / 2, 270, 20, W / 2, 270, W);
  luz.addColorStop(0, "rgba(91,227,58,.24)"); luz.addColorStop(1, "rgba(91,227,58,0)");
  c.fillStyle = luz; c.fillRect(0, 0, W, H);
}

function pisoDeCesped(c, r, lineal) {
  // Césped: textura que aparece de a poco hacia abajo.
  for (let i = 0; i < 52000; i++) {
    const y = 1230 + (H - 1230) * Math.sqrt(r()), fuerza = (y - 1230) / (H - 1230);
    c.fillStyle = r() > .5 ? `rgba(150,240,120,${.13 * fuerza})` : `rgba(0,12,2,${.3 * fuerza})`;
    c.fillRect(r() * W, y, 2, 2 + 4 * fuerza);
  }
  // Línea de la cancha en perspectiva.
  c.fillStyle = lineal(0, 1880, 700, 1480, [0, "rgba(255,255,255,.85)"], [.75, "rgba(255,255,255,.5)"], [1, "rgba(255,255,255,0)"]);
  c.beginPath(); c.moveTo(0, 1838); c.lineTo(700, 1500); c.lineTo(716, 1508); c.lineTo(0, 1880); c.fill();
  // Sombras largas de la estructura.
  c.fillStyle = "rgba(0,10,2,.42)";
  c.beginPath(); c.moveTo(0, 1535); c.lineTo(W, 1840); c.lineTo(W, 1885); c.lineTo(0, 1562); c.fill();
  c.fillStyle = "rgba(0,10,2,.26)";
  c.beginPath(); c.moveTo(520, 1500); c.lineTo(W, 1610); c.lineTo(W, 1634); c.lineTo(480, 1508); c.fill();
  PELOTAS.forEach(([x, y, radio]) => pelota(c, x, y, radio, true));
}

function pelota(c, x, y, radio, sombra = false) {
  c.save();
  if (sombra) {
    c.save(); c.translate(x - radio * 1.3, y + radio * .62); c.rotate(.1); c.scale(1, .3);
    const s = c.createRadialGradient(0, 0, radio * .4, 0, 0, radio * 1.9);
    s.addColorStop(0, "rgba(0,8,0,.75)"); s.addColorStop(1, "rgba(0,8,0,0)");
    c.fillStyle = s; c.beginPath(); c.arc(0, 0, radio * 1.9, 0, 7); c.fill(); c.restore();
  }
  const g = c.createRadialGradient(x + radio * .35, y - radio * .4, radio * .1, x, y, radio);
  g.addColorStop(0, "#f4ff9a"); g.addColorStop(.55, "#cdee3f"); g.addColorStop(1, "#7fa516");
  c.beginPath(); c.arc(x, y, radio, 0, 7); c.fillStyle = g; c.fill(); c.clip();
  c.strokeStyle = "rgba(255,255,255,.9)"; c.lineWidth = Math.max(2, radio * .12);
  c.beginPath(); c.arc(x - radio * 1.15, y - radio * .35, radio, 0, 7); c.stroke();
  c.beginPath(); c.arc(x + radio * 1.15, y + radio * .35, radio, 0, 7); c.stroke();
  c.restore();
}

/** Escribe centrado en x según lo que se ve (no según el ancho teórico de las letras). */
function centrado(c, t, x, y) {
  const m = c.measureText(t);
  c.fillText(t, x + (m.actualBoundingBoxLeft - m.actualBoundingBoxRight) / 2, y);
}

/** Texto centrado que se achica si no entra. inclinado = cursiva hecha a mano (la tipografía no trae cursiva). */
export function texto(c, t, y, { px, peso = 700, color = "#fff", ancho = 920, inclinado = false }) {
  c.font = `${peso} ${px}px ${M}`;
  const mide = c.measureText(t).width;
  if (mide > ancho) { px = Math.floor(px * ancho / mide); c.font = `${peso} ${px}px ${M}`; }
  c.save(); c.translate(W / 2, y);
  // La inclinación gira sobre la mitad de la altura de las mayúsculas (.35 del cuerpo), así el centro no se corre.
  if (inclinado) c.transform(1, 0, -.2, 1, -.2 * .35 * px, 0);
  c.fillStyle = color; centrado(c, t, 0, 0); c.restore();
}

/** El recuadro blanco para pegar el sticker "Enlace"; t = lo que dice, vacío = sin nada. */
export function dibujarSticker(c, t) {
  const { y, w, h, r } = STICKER, x = (W - w) / 2, medio = y + h / 2;
  c.save(); c.shadowColor = "rgba(0,0,0,.45)"; c.shadowBlur = 36; c.shadowOffsetY = 10;
  c.beginPath(); c.roundRect ? c.roundRect(x, y, w, h, r) : c.rect(x, y, w, h);
  c.fillStyle = "#fff"; c.fill(); c.restore();
  if (!t) return;
  c.font = `600 56px ${M}`;
  const mide = c.measureText(t).width, icono = 66, bola = 33, aire = 22;
  let cx = (W - (icono + aire + mide + aire + bola * 2)) / 2;
  // Ícono de eslabones
  c.save(); c.translate(cx + icono / 2, medio); c.rotate(-Math.PI / 4);
  c.strokeStyle = "#1fa52a"; c.lineWidth = 8; c.lineCap = "round";
  for (const s of [-1, 1]) {
    c.save(); c.scale(s, 1); c.beginPath();
    c.moveTo(4, -15); c.lineTo(19, -15); c.arc(19, 0, 15, -Math.PI / 2, Math.PI / 2); c.lineTo(8, 15); c.stroke(); c.restore();
  }
  c.beginPath(); c.moveTo(-11, 0); c.lineTo(11, 0); c.stroke(); c.restore();
  cx += icono + aire;
  c.textAlign = "left"; c.fillStyle = "#0c120d"; c.fillText(t, cx, medio + 19); c.textAlign = "center";
  pelota(c, cx + mide + aire + bola, medio, bola);
}

/**
 * Todos los horarios en cuadritos con borde fino negro, entre y0 e y1, siempre en un rectángulo completo:
 * si la última fila tiene menos horarios, se ensanchan hasta ocupar todo el renglón.
 * Libres: verde con número negro. Ocupados: apagados y tachados. Ratos ("19:00 a 20:30"): blancos, el verde queda para lo libre.
 */
export function dibujarGrilla(c, lista, cols, y0, y1) {
  const filas = Math.ceil(lista.length / cols), rangos = lista[0].texto.length > 5;
  const alto = Math.min(rangos ? 124 : 120, (y1 - y0) / filas), aire = Math.min(16, alto * .16);
  const paso = rangos ? (cols === 1 ? 600 : cols === 2 ? 468 : 944 / cols) : Math.min(260, 944 / cols);
  const sep = cols > 4 ? 12 : 16, h = alto - aire, radio = Math.min(20, h * .26);
  const px = Math.floor(Math.min(rangos ? 58 : 64, h * .7, (paso - sep) * (rangos ? .13 : .29)));
  const arriba = y0 + (y1 - y0 - filas * alto) / 2;
  lista.forEach(({ texto: hora, libre }, i) => {
    const fila = Math.floor(i / cols), enFila = Math.min(cols, lista.length - fila * cols);
    const pasoFila = paso * cols / enFila, ancho = pasoFila - sep;
    const x = W / 2 + ((i % cols) - (enFila - 1) / 2) * pasoFila, y = arriba + fila * alto + aire / 2;
    const activo = libre || rangos;
    c.save();
    if (activo) { c.shadowColor = "rgba(0,0,0,.5)"; c.shadowBlur = 18; c.shadowOffsetY = 6; }
    c.beginPath(); c.roundRect ? c.roundRect(x - ancho / 2, y, ancho, h, radio) : c.rect(x - ancho / 2, y, ancho, h);
    const g = c.createLinearGradient(0, y, 0, y + h);
    const [claro, oscuro] = !activo ? ["#1b241d", "#151c16"] : rangos ? ["#ffffff", "#e9efe9"] : ["#74f552", "#4fd62f"];
    g.addColorStop(0, claro); g.addColorStop(1, oscuro);
    c.fillStyle = g; c.fill(); c.restore();
    c.lineWidth = 3; c.strokeStyle = "#000"; c.stroke();
    c.font = `800 ${px}px ${M}`; c.fillStyle = activo ? "#07120a" : "rgba(255,255,255,.42)";
    centrado(c, hora, x, y + h / 2 + px * .35);
    if (!activo) { const w = c.measureText(hora).width + 12; c.fillRect(x - w / 2, y + h / 2 - 2, w, 4); }
  });
}

/** Los precios debajo del recuadro, en una franja oscura para que se lean sobre cualquier fondo. */
function dibujarPrecios(c, precios) {
  c.font = `800 44px ${M}`;
  const aire = 34, anchos = precios.map((p) => c.measureText(p).width + aire * 2);
  const w = anchos.reduce((a, b) => a + b, 0), h = 86, esc = Math.min(1, 960 / w);
  c.save(); c.translate(W / 2, PRECIOS_Y + h / 2); c.scale(esc, esc);
  c.beginPath(); c.roundRect ? c.roundRect(-w / 2, -h / 2, w, h, 26) : c.rect(-w / 2, -h / 2, w, h);
  c.fillStyle = "rgba(4,10,6,.78)"; c.fill();
  c.lineWidth = 3; c.strokeStyle = "#000"; c.stroke();
  let x = -w / 2;
  precios.forEach((p, i) => {
    if (i) { c.fillStyle = "rgba(91,227,58,.6)"; c.fillRect(x - 1.5, -20, 3, 40); }
    c.fillStyle = "#fff"; centrado(c, p, x + anchos[i] / 2, 15);
    x += anchos[i];
  });
  c.restore();
}

/** Dibuja el flyer con los textos de textosFlyer(). */
export function dibujarFlyerReservas(lienzo, { logo, fondo }, t, { stickerConTexto = true, precios = [] } = {}) {
  const c = lienzo.getContext("2d");
  c.drawImage(fondo, 0, 0);
  c.textAlign = "center"; c.textBaseline = "alphabetic";
  if (logo) c.drawImage(logo, W / 2 - 110, 160, 220, 220);

  const n = t.lista.length;
  const cols = n ? columnasParejas(n, t.lista[0].texto.length > 5) : 1;
  const filas = Math.ceil(n / cols);
  const y0 = filas ? 525 : 565;
  t.titulo.forEach((linea, i) => texto(c, linea, y0 + i * 124, { px: 126, peso: 900, color: i === 1 ? VERDE : "#fff", inclinado: true }));
  let y = y0 + 248;
  if (t.fecha) { y += filas ? 70 : 84; texto(c, t.fecha, y, { px: filas ? 46 : 42, peso: 700, color: VERDE }); }
  if (t.bajada) { y += filas ? 58 : 98; texto(c, t.bajada, y, { px: filas ? 42 : 50, peso: 500 }); }
  if (t.grande) { y += 186; texto(c, t.grande, y, { px: 190, peso: 900 }); }
  if (filas) {
    // Con horarios, la frase solo va si la escribieron: queda entre la grilla y el recuadro del enlace.
    if (t.frase) texto(c, t.frase, STICKER.y - 40, { px: 42, peso: 700 });
    dibujarGrilla(c, t.lista, cols, y + 26, STICKER.y - (t.frase ? 96 : 34));
  } else texto(c, t.frase || t.cierre, y + 112, { px: 50, peso: 700 });
  dibujarSticker(c, stickerConTexto && "reservá acá!");
  if (precios.length) dibujarPrecios(c, precios);
}
