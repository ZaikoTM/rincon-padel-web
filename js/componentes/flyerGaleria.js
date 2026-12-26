/**
 * Dibujo del flyer que invita a ver las fotos (1080×1920). Es el mismo diseño del flyer de turnos:
 * de ahí salen el fondo, el logo, las letras y el recuadro para el sticker "Enlace".
 */
import { W, H, VERDE, STICKER, texto, dibujarSticker, fondoConFoto } from "./flyerReservas.js";

/** Una foto de punta a punta, clara en el medio para que se vea la gente. */
export function fondoDeFoto(foto) {
  const lienzo = document.createElement("canvas");
  lienzo.width = W; lienzo.height = H;
  fondoConFoto(lienzo.getContext("2d"), foto, true);
  return lienzo;
}

/** Hasta 3 fotos iguales en una fila, con borde fino negro como los cuadritos de horarios. */
function dibujarFotos(c, fotos, y0, y1) {
  const n = fotos.length, sep = 16, h = y1 - y0;
  const w = Math.min((944 - sep * (n - 1)) / n, n === 1 ? 640 : 464);
  const x0 = (W - (w * n + sep * (n - 1))) / 2;
  fotos.forEach((foto, i) => {
    const x = x0 + i * (w + sep), marco = () => { c.beginPath(); c.roundRect ? c.roundRect(x, y0, w, h, 24) : c.rect(x, y0, w, h); };
    c.save(); c.shadowColor = "rgba(0,0,0,.5)"; c.shadowBlur = 24; c.shadowOffsetY = 8;
    marco(); c.fillStyle = "#0b130d"; c.fill(); c.restore();
    const esc = Math.max(w / foto.width, h / foto.height), aw = w / esc, ah = h / esc;
    c.save(); marco(); c.clip(); c.imageSmoothingQuality = "high";
    c.drawImage(foto, (foto.width - aw) / 2, (foto.height - ah) / 2, aw, ah, x, y0, w, h);
    c.restore();
    marco(); c.lineWidth = 3; c.strokeStyle = "#000"; c.stroke();
  });
}

/**
 * @param {object} t         textos de textosFlyerFotos() con lo que escribió la persona
 * @param {HTMLImageElement[]} [o.fotos]  las que van en la fila
 * @param {boolean} [o.fotoDeFondo]  el fondo es una foto del álbum: la frase va abajo para no tapar a la gente
 */
export function dibujarFlyerGaleria(lienzo, { logo, fondo }, t, { fotos = [], fotoDeFondo = false, stickerConTexto = true } = {}) {
  const c = lienzo.getContext("2d");
  c.drawImage(fondo, 0, 0);
  c.textAlign = "center"; c.textBaseline = "alphabetic";
  if (logo) c.drawImage(logo, W / 2 - 110, 160, 220, 220);
  const compacto = fotos.length > 0 || fotoDeFondo, y0 = compacto ? 525 : 610;
  t.titulo.forEach((linea, i) => texto(c, linea, y0 + i * 124, { px: 126, peso: 900, color: i === 1 ? VERDE : "#fff", inclinado: true }));
  let y = y0 + 248;
  if (t.fecha) { y += compacto ? 70 : 118; texto(c, t.fecha, y, { px: compacto ? 46 : 58, peso: 700, color: VERDE }); }
  if (t.bajada) { y += compacto ? 58 : 80; texto(c, t.bajada, y, { px: compacto ? 42 : 48, peso: 500 }); }
  if (fotos.length) {
    if (t.frase) texto(c, t.frase, STICKER.y - 40, { px: 42, peso: 700 });
    dibujarFotos(c, fotos, y + 38, STICKER.y - (t.frase ? 104 : 42));
  } else if (fotoDeFondo) texto(c, t.frase || t.cierre, STICKER.y - 44, { px: 46, peso: 700 });
  else texto(c, t.frase || t.cierre, y + 130, { px: 50, peso: 700 });
  dibujarSticker(c, stickerConTexto && "mirá las fotos!");
}
