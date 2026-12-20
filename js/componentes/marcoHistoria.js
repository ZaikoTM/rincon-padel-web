/**
 * Marco de Rincón Pádel para compartir una foto en historias de Instagram (1080×1920).
 * Fondo negro con la misma foto desenfocada, la foto entera con borde verde neón, logo arriba
 * y abajo el nombre del torneo, "Villaguay" y el Instagram del club.
 */
import { toast } from "../ui.js";

const ANCHO = 1080, ALTO = 1920, VERDE = "#5be33a";
const FUENTE = '"Montserrat", system-ui, sans-serif';

async function bitmapDe(src) {
  if (src instanceof Blob) return createImageBitmap(src);
  const r = await fetch(src, { mode: "cors", cache: "force-cache" });
  if (!r.ok) throw new Error("No se pudo bajar la foto.");
  return createImageBitmap(await r.blob());
}

function redondeado(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
}

function textoAjustado(g, texto, x, y, maxAncho, tam, peso = 800) {
  let t = tam;
  do { g.font = `${peso} ${t}px ${FUENTE}`; t -= 2; } while (g.measureText(texto).width > maxAncho && t > 22);
  g.fillText(texto, x, y);
}

/** Devuelve un Blob JPG 1080×1920 con la foto enmarcada. */
/**
 * resultado (opcional): { etapa: "Zona B · 4ª fecha", filas: [{ nombre, sets: [4, 3, 7], gano: true }, …] }
 * → debajo de la foto va el marcador del partido, estilo transmisión.
 */
/**
 * estilo: "marco" (foto enmarcada sobre fondo desenfocado, el de siempre) o
 * "fondo" (la foto original a pantalla completa, logo arriba y el resultado abajo; sin foto repetida).
 */
export async function fotoConMarco(src, { titulo = "", subtitulo = "", resultado = null, estilo = "marco" } = {}) {
  try { await document.fonts?.load(`800 40px "Montserrat"`); } catch { /* sin fuente: usa la del sistema */ }
  const [foto, logo] = await Promise.all([bitmapDe(src), bitmapDe("assets/logo.png").catch(() => null)]);
  const c = document.createElement("canvas");
  c.width = ANCHO; c.height = ALTO;
  const g = c.getContext("2d");
  g.fillStyle = "#0a0a0a"; g.fillRect(0, 0, ANCHO, ALTO);
  if (estilo === "fondo") return fotoDeFondo(c, g, foto, logo, { titulo, subtitulo, resultado });
  // Fondo: la foto cubriendo todo, desenfocada y oscura.
  const cubre = Math.max(ANCHO / foto.width, ALTO / foto.height);
  g.save(); g.filter = "blur(46px) brightness(.35)";
  g.drawImage(foto, (ANCHO - foto.width * cubre) / 2, (ALTO - foto.height * cubre) / 2, foto.width * cubre, foto.height * cubre);
  g.restore();
  // Degradés arriba y abajo para que se lean el logo y los textos.
  const arriba = g.createLinearGradient(0, 0, 0, 380); arriba.addColorStop(0, "rgba(0,0,0,.85)"); arriba.addColorStop(1, "rgba(0,0,0,0)");
  g.fillStyle = arriba; g.fillRect(0, 0, ANCHO, 380);
  const abajo = g.createLinearGradient(0, ALTO - 520, 0, ALTO); abajo.addColorStop(0, "rgba(0,0,0,0)"); abajo.addColorStop(1, "rgba(0,0,0,.9)");
  g.fillStyle = abajo; g.fillRect(0, ALTO - 520, ANCHO, 520);

  // Logo
  if (logo) { const L = 210; g.drawImage(logo, (ANCHO - L) / 2, 70, L, L); }

  // Foto entera dentro de la zona central, con borde neón.
  const zona = resultado ? { x: 70, y: 310, w: ANCHO - 140, h: 1010 } : { x: 70, y: 330, w: ANCHO - 140, h: 1180 };
  const entra = Math.min(zona.w / foto.width, zona.h / foto.height);
  const w = foto.width * entra, h = foto.height * entra;
  const x = (ANCHO - w) / 2, y = zona.y + (zona.h - h) / 2;
  g.save();
  g.shadowColor = "rgba(91,227,58,.55)"; g.shadowBlur = 40;
  redondeado(g, x - 8, y - 8, w + 16, h + 16, 34); g.fillStyle = VERDE; g.fill();
  g.restore();
  g.save(); redondeado(g, x, y, w, h, 28); g.clip();
  g.imageSmoothingQuality = "high"; g.drawImage(foto, x, y, w, h);
  g.restore();

  if (resultado) {
    dibujarMarcador(g, resultado, titulo, Math.max(y + h + 50, 1370));
    g.textAlign = "center"; g.fillStyle = "rgba(255,255,255,.75)"; g.font = `700 34px ${FUENTE}`;
    g.fillText("@rinconpadel.vg  ·  rinconpadel.com.ar", ANCHO / 2, ALTO - 70);
    return new Promise((ok, mal) => c.toBlob((b) => (b ? ok(b) : mal(new Error("No se pudo armar la imagen"))), "image/jpeg", 0.92));
  }

  // Textos
  g.textAlign = "center"; g.textBaseline = "alphabetic";
  const base = Math.max(y + h + 110, ALTO - 330);
  if (titulo) { g.fillStyle = "#fff"; textoAjustado(g, titulo.toUpperCase(), ANCHO / 2, base, ANCHO - 140, 60, 900); }
  g.fillStyle = VERDE; textoAjustado(g, subtitulo || "RINCÓN PÁDEL · VILLAGUAY", ANCHO / 2, base + 70, ANCHO - 160, 38, 800);
  g.fillStyle = "rgba(255,255,255,.75)"; g.font = `700 34px ${FUENTE}`;
  g.fillText("@rinconpadel.vg  ·  rinconpadel.com.ar", ANCHO / 2, ALTO - 90);
  return new Promise((ok, mal) => c.toBlob((b) => (b ? ok(b) : mal(new Error("No se pudo armar la imagen"))), "image/jpeg", 0.92));
}

/** Diseño "foto de fondo": la foto cubre toda la historia, logo arriba y resultado (o título) abajo. */
function fotoDeFondo(c, g, foto, logo, { titulo, subtitulo, resultado }) {
  const cubre = Math.max(ANCHO / foto.width, ALTO / foto.height);
  g.imageSmoothingQuality = "high";
  g.drawImage(foto, (ANCHO - foto.width * cubre) / 2, (ALTO - foto.height * cubre) / 2, foto.width * cubre, foto.height * cubre);
  // Sombras suaves arriba y abajo, solo lo justo para que se lean el logo y el marcador.
  const arriba = g.createLinearGradient(0, 0, 0, 420); arriba.addColorStop(0, "rgba(0,0,0,.7)"); arriba.addColorStop(1, "rgba(0,0,0,0)");
  g.fillStyle = arriba; g.fillRect(0, 0, ANCHO, 420);
  const abajo = g.createLinearGradient(0, ALTO - 760, 0, ALTO); abajo.addColorStop(0, "rgba(0,0,0,0)"); abajo.addColorStop(.55, "rgba(0,0,0,.55)"); abajo.addColorStop(1, "rgba(0,0,0,.9)");
  g.fillStyle = abajo; g.fillRect(0, ALTO - 760, ANCHO, 760);
  if (logo) {
    const L = 200;
    g.save(); g.shadowColor = "rgba(0,0,0,.6)"; g.shadowBlur = 30;
    g.drawImage(logo, (ANCHO - L) / 2, 70, L, L);
    g.restore();
  }
  g.textAlign = "center"; g.textBaseline = "alphabetic";
  if (resultado) {
    const alto = 92 + (resultado.filas || []).length * 108 + 18;
    dibujarMarcador(g, resultado, titulo, ALTO - 150 - alto);
  } else {
    if (titulo) { g.fillStyle = "#fff"; textoAjustado(g, titulo.toUpperCase(), ANCHO / 2, ALTO - 260, ANCHO - 140, 60, 900); }
    g.textAlign = "center"; g.fillStyle = VERDE; textoAjustado(g, subtitulo || "RINCÓN PÁDEL · VILLAGUAY", ANCHO / 2, ALTO - 190, ANCHO - 160, 38, 800);
  }
  g.textAlign = "center"; g.fillStyle = "rgba(255,255,255,.8)"; g.font = `700 34px ${FUENTE}`;
  g.fillText("@rinconpadel.vg  ·  rinconpadel.com.ar", ANCHO / 2, ALTO - 70);
  return new Promise((ok, mal) => c.toBlob((b) => (b ? ok(b) : mal(new Error("No se pudo armar la imagen"))), "image/jpeg", 0.92));
}

/** Marcador del partido debajo de la foto: torneo y etapa arriba, una fila por pareja con sus games. */
function dibujarMarcador(g, { etapa = "", filas = [] }, titulo, y0) {
  const x = 70, w = ANCHO - 140, filaH = 108;
  const alto = 92 + filas.length * filaH + 18;
  g.save();
  g.shadowColor = "rgba(91,227,58,.35)"; g.shadowBlur = 30;
  redondeado(g, x, y0, w, alto, 30); g.fillStyle = "rgba(10,12,10,.94)"; g.fill();
  g.restore();
  redondeado(g, x, y0, w, alto, 30); g.strokeStyle = "rgba(91,227,58,.55)"; g.lineWidth = 3; g.stroke();
  g.textBaseline = "alphabetic"; g.textAlign = "left";
  g.fillStyle = VERDE; g.font = `800 30px ${FUENTE}`;
  const cab = [titulo, etapa].filter(Boolean).join("  ·  ").toUpperCase();
  textoAjustado(g, cab, x + 34, y0 + 58, w - 68, 30, 800);
  const nSets = Math.max(...filas.map((f) => f.sets.length), 0);
  const caja = 84, sep = 12;
  filas.forEach((f, i) => {
    const yy = y0 + 92 + i * filaH;
    if (i > 0) { g.fillStyle = "rgba(255,255,255,.08)"; g.fillRect(x + 30, yy - 4, w - 60, 2); }
    const anchoSets = nSets * (caja + sep);
    g.fillStyle = f.gano ? "#fff" : "rgba(255,255,255,.72)";
    const nombre = (f.gano ? "🏆 " : "") + f.nombre;
    textoAjustado(g, nombre, x + 34, yy + 66, w - 68 - anchoSets - 10, 44, f.gano ? 900 : 700);
    f.sets.forEach((v, k) => {
      const otro = filas[1 - i]?.sets[k];
      const ganoSet = Number(v) > Number(otro);
      const cx = x + w - 30 - (nSets - k) * (caja + sep) + sep;
      redondeado(g, cx, yy + 10, caja, caja, 18);
      g.fillStyle = ganoSet ? VERDE : "rgba(255,255,255,.08)"; g.fill();
      g.fillStyle = ganoSet ? "#061003" : "rgba(255,255,255,.8)"; g.font = `900 50px ${FUENTE}`; g.textAlign = "center";
      g.fillText(String(v), cx + caja / 2, yy + 72);
      g.textAlign = "left";
    });
  });
}

/** Arma la historia y la comparte (celu) o la descarga (compu). */
export async function compartirConMarco(src, { titulo = "", nombreArchivo = "rincon-padel-historia.jpg", soloDescargar = false, resultado = null, blob: hecho = null } = {}) {
  const blob = hecho || (await fotoConMarco(src, { titulo, resultado }));
  const archivo = new File([blob], nombreArchivo, { type: "image/jpeg" });
  if (!soloDescargar && navigator.canShare?.({ files: [archivo] })) {
    try { await navigator.share({ files: [archivo], text: `${titulo ? titulo + " · " : ""}Rincón Pádel, Villaguay 🎾` }); return "compartido"; }
    catch (e) { if (e?.name === "AbortError") return "cancelado"; }
  }
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob); a.download = archivo.name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  toast("Historia descargada (1080×1920): subila a tu Instagram y etiquetá a @rinconpadel.vg.");
  return "descargado";
}
