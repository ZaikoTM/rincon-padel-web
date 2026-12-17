/**
 * Flyers de clases para historias de Instagram (1080×1920), con la foto que elija el admin de fondo.
 * Tres modelos: "clases" (general), "adultos" (precios de adultos) y "ninos" (pack de niños).
 * Los precios salen de Panel → Clases → Precios, así que si cambian, el flyer sale actualizado.
 */
export const ANCHO = 1080, ALTO = 1920;
export const MODELOS = {
  clases: "Clases en general",
  adultos: "Precios adultos",
  ninos: "Pack niños",
};

const VERDE = "#5be33a", VERDE_CLARO = "#9dff7a", AZUL = "#2f8cff";
const FUENTE = '"Montserrat", system-ui, sans-serif';
const WHATSAPP_CLUB = "5493455454907";

/* ---------- utilidades de dibujo ---------- */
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

// Sin cursiva: letra recta, más limpia y profesional.
const fuente = (tam, peso = 800) => `${peso} ${tam}px ${FUENTE}`;

/** Achica la letra hasta que el texto entre en maxAncho. Devuelve el tamaño usado. */
function ajustar(g, texto, maxAncho, tam, peso = 800, italica = false, minimo = 20) {
  let t = tam;
  g.font = fuente(t, peso, italica);
  while (g.measureText(texto).width > maxAncho && t > minimo) { t -= 2; g.font = fuente(t, peso, italica); }
  return t;
}

const pesos = (n) => "$" + Math.round(Number(n) || 0).toLocaleString("es-AR");

function celularLegible(e164) {
  const d = String(e164 || "").replace(/\D/g, "").replace(/^549/, "");
  return d.length === 10 ? `${d.slice(0, 3)} ${d.slice(3, 6)}-${d.slice(6)}` : String(e164 || "");
}

/** Texto centrado con espacio entre letras (dibujado letra por letra: funciona igual en iPhone y Android). */
function espaciado(g, texto, cx, y, sep) {
  const letras = [...texto];
  const anchos = letras.map((l) => g.measureText(l).width);
  let x = cx - (anchos.reduce((a, b) => a + b, 0) + sep * (letras.length - 1)) / 2;
  g.save(); g.textAlign = "left";
  letras.forEach((l, i) => { g.fillText(l, x, y); x += anchos[i] + sep; });
  g.restore();
}

/**
 * Bloque de título: etiqueta chica verde arriba, palabra fuerte en blanco (900) y palabra liviana
 * espaciada (300). Sin degradés ni cursiva. Devuelve la Y donde termina.
 */
function titulo(g, { etiqueta, fuerte, liviano }, y) {
  const cx = ANCHO / 2;
  g.save(); g.textBaseline = "alphabetic"; g.textAlign = "center";
  if (etiqueta) {
    g.font = fuente(30, 700); g.fillStyle = VERDE;
    const sep = 9, ancho = [...etiqueta].reduce((a, l) => a + g.measureText(l).width + sep, -sep);
    espaciado(g, etiqueta, cx, y, sep);
    g.fillRect(cx - ancho / 2 - 86, y - 12, 60, 3); g.fillRect(cx + ancho / 2 + 26, y - 12, 60, 3);
    y += 30;
  }
  const t = ajustar(g, fuerte, 900, 196, 900, false, 80);
  y += t * .78;
  g.shadowColor = "rgba(0,0,0,.65)"; g.shadowBlur = 34; g.shadowOffsetY = 8;
  g.fillStyle = "#fff"; g.fillText(fuerte, cx, y);
  g.shadowColor = "rgba(0,0,0,.55)"; g.shadowBlur = 20; g.shadowOffsetY = 4;
  if (liviano) {
    let tl = 84, sep = 22;
    g.font = fuente(tl, 300);
    const medir = () => [...liviano].reduce((a, l) => a + g.measureText(l).width + sep, -sep);
    while (medir() > 880 && tl > 40) { tl -= 2; sep = tl * .26; g.font = fuente(tl, 300); }
    y += tl + 26;
    g.fillStyle = "#fff"; espaciado(g, liviano, cx, y, sep);
  }
  g.restore();
  return y;
}

/** Tarjeta de vidrio oscuro con borde neón. */
function tarjeta(g, x, y, w, h, { r = 34, color = VERDE, brillo = 26, fondo = "rgba(6,14,26,.78)" } = {}) {
  g.save();
  g.shadowColor = color; g.shadowBlur = brillo;
  redondeado(g, x, y, w, h, r); g.fillStyle = fondo; g.fill();
  g.shadowBlur = 0;
  const borde = g.createLinearGradient(x, y, x + w, y + h);
  borde.addColorStop(0, color); borde.addColorStop(.5, "rgba(255,255,255,.25)"); borde.addColorStop(1, color);
  g.lineWidth = 4; g.strokeStyle = borde; g.stroke();
  // Reflejo arriba
  const ref = g.createLinearGradient(0, y, 0, y + h * .45);
  ref.addColorStop(0, "rgba(255,255,255,.10)"); ref.addColorStop(1, "rgba(255,255,255,0)");
  redondeado(g, x + 4, y + 4, w - 8, h * .45, r - 4); g.fillStyle = ref; g.fill();
  g.restore();
}

/** Línea de luz horizontal (separador). */
function lineaLuz(g, cx, y, w, color = VERDE) {
  g.save();
  const d = g.createLinearGradient(cx - w / 2, 0, cx + w / 2, 0);
  d.addColorStop(0, "rgba(91,227,58,0)"); d.addColorStop(.5, color); d.addColorStop(1, "rgba(91,227,58,0)");
  g.shadowColor = color; g.shadowBlur = 18; g.fillStyle = d;
  g.fillRect(cx - w / 2, y - 2, w, 4);
  g.restore();
}

/** Tilde verde dentro de un círculo. */
function tilde(g, cx, cy, r = 26) {
  g.save();
  g.shadowColor = VERDE; g.shadowBlur = 16;
  g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.fillStyle = VERDE; g.fill();
  g.shadowBlur = 0;
  g.beginPath(); g.moveTo(cx - r * .45, cy + r * .02); g.lineTo(cx - r * .1, cy + r * .38); g.lineTo(cx + r * .48, cy - r * .34);
  g.lineWidth = r * .24; g.lineCap = "round"; g.lineJoin = "round"; g.strokeStyle = "#06210a"; g.stroke();
  g.restore();
}

/** Muñequitos (1, 2 o 3 personas). */
function personas(g, cx, cy, n, tam = 30, color = VERDE) {
  const sep = tam * 1.25;
  g.save(); g.fillStyle = color; g.shadowColor = color; g.shadowBlur = 12;
  for (let i = 0; i < n; i++) {
    const x = cx + (i - (n - 1) / 2) * sep;
    g.beginPath(); g.arc(x, cy - tam * .55, tam * .36, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.ellipse(x, cy + tam * .45, tam * .55, tam * .5, 0, Math.PI, 0); g.fill();
  }
  g.restore();
}

/** Ícono de ubicación. */
function pin(g, cx, cy, s = 30) {
  g.save(); g.fillStyle = "#fff";
  g.beginPath(); g.arc(cx, cy - s * .2, s * .5, Math.PI * .85, Math.PI * .15);
  g.lineTo(cx, cy + s * .75); g.closePath(); g.fill();
  g.beginPath(); g.arc(cx, cy - s * .2, s * .2, 0, Math.PI * 2); g.fillStyle = "#0b1a2c"; g.fill();
  g.restore();
}

/* ---------- partes comunes ---------- */
function fondo(g, foto, { x = .5, y = .5 } = {}) {
  g.fillStyle = "#050b14"; g.fillRect(0, 0, ANCHO, ALTO);
  if (foto) {
    const esc = Math.max(ANCHO / foto.width, ALTO / foto.height);
    const w = foto.width * esc, h = foto.height * esc;
    g.save(); g.filter = "saturate(1.15) contrast(1.05) brightness(.62)";
    g.imageSmoothingQuality = "high";
    g.drawImage(foto, (ANCHO - w) * x, (ALTO - h) * y, w, h);
    g.restore();
  }
  // Velo azul noche, más oscuro arriba y abajo para que se lea todo.
  const velo = g.createLinearGradient(0, 0, 0, ALTO);
  velo.addColorStop(0, "rgba(3,8,18,.94)");
  velo.addColorStop(.22, "rgba(4,12,28,.62)");
  velo.addColorStop(.5, "rgba(4,12,28,.42)");
  velo.addColorStop(.74, "rgba(4,10,22,.70)");
  velo.addColorStop(1, "rgba(2,6,14,.97)");
  g.fillStyle = velo; g.fillRect(0, 0, ANCHO, ALTO);
  // Viñeta lateral
  const vin = g.createRadialGradient(ANCHO / 2, ALTO / 2, ALTO * .25, ANCHO / 2, ALTO / 2, ALTO * .75);
  vin.addColorStop(0, "rgba(0,0,0,0)"); vin.addColorStop(1, "rgba(0,0,0,.55)");
  g.fillStyle = vin; g.fillRect(0, 0, ANCHO, ALTO);
  // Luces neón (como las luces de cancha de los otros flyers)
  g.save(); g.globalCompositeOperation = "lighter";
  const halo = g.createRadialGradient(ANCHO / 2, 200, 10, ANCHO / 2, 200, 520);
  halo.addColorStop(0, "rgba(91,227,58,.30)"); halo.addColorStop(1, "rgba(91,227,58,0)");
  g.fillStyle = halo; g.fillRect(0, 0, ANCHO, 800);
  const haloAbajo = g.createRadialGradient(ANCHO / 2, ALTO + 80, 10, ANCHO / 2, ALTO + 80, 700);
  haloAbajo.addColorStop(0, "rgba(47,140,255,.35)"); haloAbajo.addColorStop(1, "rgba(47,140,255,0)");
  g.fillStyle = haloAbajo; g.fillRect(0, ALTO - 700, ANCHO, 700);
  const rayos = [
    [-40, 380, 340, -40, AZUL], [ANCHO + 40, 380, ANCHO - 340, -40, AZUL],
    [-40, 1180, 260, 1500, VERDE], [ANCHO + 40, 1180, ANCHO - 260, 1500, VERDE],
  ];
  for (const [x1, y1, x2, y2, c] of rayos) {
    g.strokeStyle = c; g.lineWidth = 5; g.shadowColor = c; g.shadowBlur = 30; g.globalAlpha = .55;
    g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke();
    g.lineWidth = 2; g.globalAlpha = .9; g.strokeStyle = "#fff"; g.shadowBlur = 8; g.stroke();
  }
  g.restore();
}

function encabezado(g, logo) {
  const L = 220, cx = ANCHO / 2, cy = 70 + L / 2;
  g.save();
  g.shadowColor = VERDE; g.shadowBlur = 50;
  g.beginPath(); g.arc(cx, cy, L / 2 + 10, 0, Math.PI * 2); g.fillStyle = "#050b14"; g.fill();
  g.shadowBlur = 24; g.lineWidth = 6; g.strokeStyle = VERDE; g.stroke();
  g.restore();
  if (logo) {
    g.save(); g.beginPath(); g.arc(cx, cy, L / 2, 0, Math.PI * 2); g.clip();
    g.drawImage(logo, cx - L / 2, cy - L / 2, L, L); g.restore();
  }
}

function pie(g, { link }) {
  const x = 60, y = 1668, w = ANCHO - 120, h = 182;
  tarjeta(g, x, y, w, h, { r: 30, color: AZUL, brillo: 22, fondo: "rgba(5,12,24,.86)" });
  g.save();
  pin(g, x + 70, y + 74, 46);
  g.textAlign = "left"; g.textBaseline = "alphabetic"; g.fillStyle = "#fff";
  ajustar(g, "COMPLEJO RINCÓN PÁDEL", w - 150, 44, 900); g.fillText("COMPLEJO RINCÓN PÁDEL", x + 120, y + 72);
  g.fillStyle = "rgba(255,255,255,.82)"; ajustar(g, "Buenos Aires y Cinto · Villaguay", w - 150, 34, 600);
  g.fillText("Buenos Aires y Cinto · Villaguay", x + 120, y + 116);
  g.fillStyle = VERDE; ajustar(g, `@rinconpadel.vg  ·  ${link}`, w - 150, 30, 800);
  g.fillText(`@rinconpadel.vg  ·  ${link}`, x + 120, y + 158);
  g.restore();
}

/** Botón verde grande "Reservá…" con el WhatsApp abajo. */
function llamada(g, y, texto, whatsapp) {
  const w = 820, h = 112, x = (ANCHO - w) / 2;
  g.save();
  g.shadowColor = VERDE; g.shadowBlur = 40;
  redondeado(g, x, y, w, h, h / 2);
  const d = g.createLinearGradient(x, y, x + w, y + h);
  d.addColorStop(0, "#7cff55"); d.addColorStop(.45, VERDE); d.addColorStop(1, "#2fa516");
  g.fillStyle = d; g.fill();
  g.shadowBlur = 0;
  g.textAlign = "center"; g.textBaseline = "middle"; g.fillStyle = "#04150a";
  ajustar(g, texto, w - 80, 50, 900, false); g.fillText(texto, ANCHO / 2, y + h / 2 + 2);
  g.restore();
  if (whatsapp) {
    g.save(); g.textAlign = "center"; g.fillStyle = "#fff";
    const t = `WhatsApp ${celularLegible(whatsapp)}`;
    ajustar(g, t, 860, 44, 800); g.fillText(t, ANCHO / 2, y + h + 70);
    g.restore();
  }
}

/* ---------- modelos ---------- */
function modeloClases(g, { precios, profe }) {
  let y = titulo(g, { etiqueta: "VILLAGUAY · ENTRE RÍOS", fuerte: "CLASES", liviano: "DE PÁDEL" }, 390) + 62;
  g.save(); g.textAlign = "center"; g.fillStyle = "#fff";
  const sub = `con el ${profe.nombre}`;
  ajustar(g, sub, 860, 44, 500); g.fillText(sub, ANCHO / 2, y);
  g.restore();
  lineaLuz(g, ANCHO / 2, y + 40, 760);

  const adultos = precios.filter((p) => p.grupo === "adultos" && p.precio > 0);
  const items = [
    "Adultos y niños",
    adultos.length > 1 ? "Individuales, de a 2 o de a 3" : "Individuales y grupales",
    "Todos los niveles: arrancá de cero",
    "¿No tenés paleta? Te prestamos",
  ];
  const cx = 80, cw = ANCHO - 160, ch = 80 * items.length + 40, cy = y + 70;
  tarjeta(g, cx, cy, cw, ch);
  g.save(); g.textAlign = "left"; g.textBaseline = "middle"; g.fillStyle = "#fff";
  items.forEach((t, i) => {
    const fy = cy + 20 + 40 + i * 80;
    tilde(g, cx + 66, fy, 25);
    ajustar(g, t, cw - 150, 44, 700); g.fillText(t, cx + 116, fy + 2);
  });
  g.restore();

  // Mensaje protagonista (sin precios: están en los flyers de adultos y de niños).
  let yBoton = cy + ch + 84;
  g.save(); g.textAlign = "center"; g.fillStyle = "#fff";
  g.shadowColor = "rgba(0,0,0,.6)"; g.shadowBlur = 18;
  ajustar(g, "Vos elegís el horario.", 900, 62, 800); g.fillText("Vos elegís el horario.", ANCHO / 2, yBoton);
  g.fillStyle = "rgba(255,255,255,.88)";
  ajustar(g, "Consultanos y armamos tu clase", 880, 40, 500); g.fillText("Consultanos y armamos tu clase", ANCHO / 2, yBoton + 60);
  g.fillText("a tu medida y a tu ritmo.", ANCHO / 2, yBoton + 110);
  g.restore();
  yBoton += 142;
  llamada(g, yBoton, "CONSULTÁ TU HORARIO", profe.whatsapp);
}

function modeloAdultos(g, { precios, profe }) {
  let y = titulo(g, { etiqueta: "PRECIOS POR CLASE", fuerte: "CLASES", liviano: "ADULTOS" }, 390) + 58;
  g.save(); g.textAlign = "center"; g.fillStyle = "#fff";
  const sub = `con el ${profe.nombre}`;
  ajustar(g, sub, 860, 44, 500); g.fillText(sub, ANCHO / 2, y);
  g.restore();
  lineaLuz(g, ANCHO / 2, y + 36, 760);

  const lista = precios.filter((p) => p.grupo === "adultos").slice(0, 4);
  const alto = lista.length > 3 ? 160 : 180, sep = 22;
  let ty = y + 66;
  for (const p of lista) {
    const x = 70, w = ANCHO - 140;
    tarjeta(g, x, ty, w, alto, { r: 32 });
    const n = Math.min(3, Number((String(p.nombre).match(/\d+/) || [])[0]) || (/indiv/i.test(p.nombre) ? 1 : 0));
    const izq = x + 44;
    if (n) personas(g, izq + 52, ty + alto / 2 + 4, n, n === 3 ? 30 : 34);
    const tx = n ? izq + 140 : izq;
    g.save(); g.textAlign = "left"; g.textBaseline = "alphabetic";
    g.fillStyle = "#fff"; ajustar(g, String(p.nombre).toUpperCase(), 330, 44, 800);
    g.fillText(String(p.nombre).toUpperCase(), tx, ty + alto / 2 - (p.detalle ? 8 : 0) + 4);
    if (p.detalle) { g.fillStyle = "rgba(255,255,255,.75)"; ajustar(g, p.detalle, 330, 26, 600); g.fillText(p.detalle, tx, ty + alto / 2 + 36); }
    g.textAlign = "right";
    g.shadowColor = VERDE; g.shadowBlur = 24; g.fillStyle = VERDE_CLARO;
    ajustar(g, pesos(p.precio), 400, 92, 900, false); g.fillText(pesos(p.precio), x + w - 44, ty + alto / 2 + 18);
    g.shadowBlur = 0; g.fillStyle = "rgba(255,255,255,.82)";
    if (p.unidad) { ajustar(g, p.unidad, 400, 30, 700); g.fillText(p.unidad, x + w - 46, ty + alto / 2 + 62); }
    g.restore();
    ty += alto + sep;
  }
  llamada(g, ty + 28, "RESERVÁ TU CLASE", profe.whatsapp);
}

function modeloNinos(g, { precios, profe }) {
  let y = titulo(g, { etiqueta: "CLASES PARA CHICOS", fuerte: "PACK", liviano: "NIÑOS" }, 390) + 62;
  g.save(); g.textAlign = "center"; g.fillStyle = "#fff";
  const sub = `con el ${profe.nombre}`;
  ajustar(g, sub, 860, 44, 500); g.fillText(sub, ANCHO / 2, y);
  g.restore();
  lineaLuz(g, ANCHO / 2, y + 36, 760);

  const ninos = precios.filter((p) => p.grupo === "ninos");
  const pack = ninos.find((p) => /pack|mes/i.test(`${p.nombre} ${p.unidad || ""}`)) || ninos[0];
  const otros = ninos.filter((p) => p !== pack);

  let ty = y + 84;
  if (pack) {
    const x = 90, w = ANCHO - 180, h = 380;
    tarjeta(g, x, ty, w, h, { r: 40, brillo: 40 });
    // Cinta
    g.save();
    const cw = 420, chh = 64, cx = (ANCHO - cw) / 2;
    redondeado(g, cx, ty - chh / 2, cw, chh, chh / 2); g.fillStyle = VERDE; g.shadowColor = VERDE; g.shadowBlur = 24; g.fill();
    g.shadowBlur = 0; g.fillStyle = "#04150a"; g.textAlign = "center"; g.textBaseline = "middle";
    const cinta = String(pack.nombre).toUpperCase();
    ajustar(g, cinta, cw - 50, 34, 900, false); g.fillText(cinta, ANCHO / 2, ty + 2);
    g.restore();
    g.save(); g.textAlign = "center";
    g.shadowColor = VERDE; g.shadowBlur = 36; g.fillStyle = VERDE_CLARO;
    ajustar(g, pesos(pack.precio), w - 80, 190, 900, false); g.fillText(pesos(pack.precio), ANCHO / 2, ty + 210);
    g.shadowBlur = 0; g.fillStyle = "#fff";
    if (pack.unidad) { ajustar(g, pack.unidad.toUpperCase(), w - 80, 44, 800); g.fillText(pack.unidad.toUpperCase(), ANCHO / 2, ty + 268); }
    if (pack.detalle) { g.fillStyle = "rgba(255,255,255,.9)"; ajustar(g, pack.detalle, w - 90, 38, 700, false); g.fillText(pack.detalle, ANCHO / 2, ty + 330); }
    g.restore();
    ty += h + 40;
  }
  for (const p of otros.slice(0, 2)) {
    const x = 150, w = ANCHO - 300, h = 120;
    tarjeta(g, x, ty, w, h, { r: 30, color: AZUL, brillo: 18 });
    g.save(); g.textBaseline = "middle";
    const nombre = /^clase$/i.test(p.nombre) ? "Clase individual" : p.nombre;
    g.textAlign = "left"; g.fillStyle = "#fff"; ajustar(g, nombre, 340, 38, 700); g.fillText(nombre, x + 40, ty + h / 2);
    g.textAlign = "right"; g.fillStyle = VERDE_CLARO; g.shadowColor = VERDE; g.shadowBlur = 16;
    ajustar(g, pesos(p.precio), 300, 60, 900, false); g.fillText(pesos(p.precio), x + w - 40, ty + h / 2 + 2);
    g.restore();
    ty += h + 24;
  }
  llamada(g, ty + 26, "¡ANOTALOS YA!", profe.whatsapp);
}

/**
 * Dibuja el flyer y devuelve el canvas.
 * @param {"clases"|"adultos"|"ninos"} modelo
 * @param {{ foto: string|Blob|ImageBitmap|null, posicion?: {x:number,y:number}, precios: any[], profe?: {nombre?:string, whatsapp?:string}, logo?: string, link?: string }} datos
 */
/** Las páginas cargan Montserrat 600–900; los títulos nuevos usan también 300 y 500. */
let pesosExtra;
function asegurarPesosFuente() {
  if (pesosExtra) return pesosExtra;
  pesosExtra = new Promise((listo) => {
    if (typeof document === "undefined") return listo();
    const l = document.createElement("link");
    l.rel = "stylesheet";
    l.href = "https://fonts.googleapis.com/css2?family=Montserrat:wght@300;500&display=swap";
    l.onload = l.onerror = () => listo();
    setTimeout(listo, 2500);
    document.head.appendChild(l);
  });
  return pesosExtra;
}

export async function dibujarFlyerClase(modelo, datos) {
  await asegurarPesosFuente();
  try { await Promise.all([document.fonts?.load(fuente(80, 900)), document.fonts?.load(fuente(80, 300)), document.fonts?.load(fuente(40, 500)), document.fonts?.load(fuente(40, 700)), document.fonts?.load(fuente(40, 600))]); } catch { /* usa la del sistema */ }
  const fotoSrc = datos.foto;
  const [foto, logo] = await Promise.all([
    !fotoSrc ? null : (fotoSrc instanceof ImageBitmap ? fotoSrc : bitmapDe(fotoSrc).catch(() => null)),
    bitmapDe(datos.logo || "assets/logo.png").catch(() => null),
  ]);
  const profe = { nombre: datos.profe?.nombre || "Profe Augusto", whatsapp: datos.profe?.whatsapp || WHATSAPP_CLUB };
  if (!/profe/i.test(profe.nombre)) profe.nombre = `Profe ${profe.nombre.split(" ")[0]}`;
  const precios = (datos.precios || []).map((p) => ({ ...p, precio: Number(p.precio) || 0 }));
  const c = document.createElement("canvas");
  c.width = ANCHO; c.height = ALTO;
  const g = c.getContext("2d");
  fondo(g, foto, datos.posicion);
  encabezado(g, logo);
  const ctx = { precios, profe };
  if (modelo === "adultos") modeloAdultos(g, ctx);
  else if (modelo === "ninos") modeloNinos(g, ctx);
  else modeloClases(g, ctx);
  pie(g, { link: datos.link || "rinconpadel.com.ar/clases" });
  return c;
}

export function canvasABlob(c, tipo = "image/png", calidad = 0.95) {
  return new Promise((ok, mal) => c.toBlob((b) => (b ? ok(b) : mal(new Error("No se pudo armar la imagen"))), tipo, calidad));
}
