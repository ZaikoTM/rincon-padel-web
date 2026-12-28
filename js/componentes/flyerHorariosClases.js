/**
 * Dibujo del flyer de clases del día para historias (1080×1920). Mismo estilo que el de turnos (flyerReservas.js):
 * ocupadas en blanco, libres en verde, el recuadro para el sticker "Enlace" y los precios abajo.
 */
import { columnasParejas } from "../padel/flyerTurnos.js";
import { W, VERDE, STICKER, texto, dibujarSticker, dibujarGrilla } from "./flyerReservas.js";

const M = "Montserrat, system-ui, sans-serif";
const PRECIOS_Y = 1584;
const ROTULO = 64; // renglón de "Ocupadas" / "Libres"

export function dibujarFlyerHorariosClases(lienzo, { logo, fondo }, t, { stickerConTexto = true, precios = [] } = {}) {
  const c = lienzo.getContext("2d");
  c.drawImage(fondo, 0, 0);
  c.textAlign = "center"; c.textBaseline = "alphabetic";
  if (logo) c.drawImage(logo, W / 2 - 110, 160, 220, 220);

  const y0 = 525;
  t.titulo.forEach((linea, i) => texto(c, linea, y0 + i * 124, { px: 126, peso: 900, color: i === 1 ? VERDE : "#fff", inclinado: true }));
  const yFecha = y0 + (t.titulo.length - 1) * 124 + 70;
  texto(c, t.fecha, yFecha, { px: 46, peso: 700, color: VERDE });
  if (t.frase) texto(c, t.frase, STICKER.y - 40, { px: 42, peso: 700 });

  const ambas = t.ocupadas.length > 0 && t.libres.length > 0;
  const bloques = [
    { rotulo: "Ocupadas", color: "#fff", horas: t.ocupadas, cols: ambas ? columnasRangos(t.ocupadas.length) : columnasParejas(t.ocupadas.length, true) },
    { rotulo: "Libres", color: VERDE, horas: t.libres, cols: columnasParejas(t.libres.length) },
  ].filter((b) => b.horas.length).map((b) => ({ ...b, filas: Math.ceil(b.horas.length / b.cols) }));
  const arriba = yFecha + 26, abajo = STICKER.y - (t.frase ? 96 : 34);
  const rotulos = ambas ? ROTULO * 2 : 0;
  const filas = bloques.reduce((n, b) => n + b.filas, 0);
  const alto = Math.min(ambas ? 112 : 120, (abajo - arriba - rotulos) / filas);
  let y = arriba + (abajo - arriba - rotulos - alto * filas) / 2;
  for (const b of bloques) {
    if (ambas) { texto(c, b.rotulo, y + 48, { px: 44, peso: 800, color: b.color }); y += ROTULO; }
    dibujarGrilla(c, b.horas.map((h) => ({ texto: h, libre: true })), b.cols, y, y + b.filas * alto);
    y += b.filas * alto;
  }
  dibujarSticker(c, stickerConTexto && "reservá acá!");
  if (precios.length) dibujarPreciosClases(c, precios);
}

const columnasRangos = (n) => (n === 1 ? 1 : n <= 6 ? 2 : 3);

/** Franja oscura con cada precio en dos renglones: para cuántos es y cuánto sale. */
function dibujarPreciosClases(c, precios) {
  const aire = 30, h = 116;
  const mide = (t, f) => { c.font = `${f} ${M}`; return c.measureText(t).width; };
  const anchos = precios.map((p) => Math.max(mide(p.nombre, "600 32px"), mide(p.valor, "800 46px")) + aire * 2);
  const w = anchos.reduce((a, b) => a + b, 0), esc = Math.min(1, 980 / w);
  c.save(); c.translate(W / 2, PRECIOS_Y + h / 2); c.scale(esc, esc);
  c.beginPath(); c.roundRect ? c.roundRect(-w / 2, -h / 2, w, h, 26) : c.rect(-w / 2, -h / 2, w, h);
  c.fillStyle = "rgba(4,10,6,.78)"; c.fill();
  c.lineWidth = 3; c.strokeStyle = "#000"; c.stroke();
  let x = -w / 2;
  precios.forEach((p, i) => {
    if (i) { c.fillStyle = "rgba(91,227,58,.6)"; c.fillRect(x - 1.5, -30, 3, 60); }
    const medio = x + anchos[i] / 2;
    c.font = `600 32px ${M}`; c.fillStyle = VERDE; c.fillText(p.nombre, medio, -12);
    c.font = `800 46px ${M}`; c.fillStyle = "#fff"; c.fillText(p.valor, medio, 36);
    x += anchos[i];
  });
  c.restore();
}
