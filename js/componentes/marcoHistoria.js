/**
 * Marco de Rincón Pádel para compartir una foto en historias de Instagram (1080×1920).
 * Fondo negro con la misma foto desenfocada, la foto entera con borde verde neón, logo arriba
 * y abajo el nombre del torneo, "Villaguay" y el Instagram del club.
 */
import { toast } from "../ui.js";

const ANCHO = 1080, ALTO = 1920, VERDE = "#5be33a";
const FUENTE = '"Montserrat", system-ui, sans-serif';

async function bitmapDe(src) {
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
export async function fotoConMarco(src, { titulo = "", subtitulo = "" } = {}) {
  try { await document.fonts?.load(`800 40px "Montserrat"`); } catch { /* sin fuente: usa la del sistema */ }
  const [foto, logo] = await Promise.all([bitmapDe(src), bitmapDe("assets/logo.png").catch(() => null)]);
  const c = document.createElement("canvas");
  c.width = ANCHO; c.height = ALTO;
  const g = c.getContext("2d");
  g.fillStyle = "#0a0a0a"; g.fillRect(0, 0, ANCHO, ALTO);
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
  const zona = { x: 70, y: 330, w: ANCHO - 140, h: 1180 };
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

  // Textos
  g.textAlign = "center"; g.textBaseline = "alphabetic";
  const base = Math.max(y + h + 110, ALTO - 330);
  if (titulo) { g.fillStyle = "#fff"; textoAjustado(g, titulo.toUpperCase(), ANCHO / 2, base, ANCHO - 140, 60, 900); }
  g.fillStyle = VERDE; textoAjustado(g, subtitulo || "RINCÓN PÁDEL · VILLAGUAY", ANCHO / 2, base + 70, ANCHO - 160, 38, 800);
  g.fillStyle = "rgba(255,255,255,.75)"; g.font = `700 34px ${FUENTE}`;
  g.fillText("@rinconpadel.vg  ·  rinconpadel.com.ar", ANCHO / 2, ALTO - 90);
  return new Promise((ok, mal) => c.toBlob((b) => (b ? ok(b) : mal(new Error("No se pudo armar la imagen"))), "image/jpeg", 0.92));
}

/** Arma la historia y la comparte (celu) o la descarga (compu). */
export async function compartirConMarco(src, { titulo = "", nombreArchivo = "rincon-padel-historia.jpg", soloDescargar = false } = {}) {
  const blob = await fotoConMarco(src, { titulo });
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
