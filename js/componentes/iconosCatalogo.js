/**
 * Imágenes de los productos de la cantina y los artículos deportivos, todas con fondo transparente: fotos del club
 * e ilustraciones en assets/cantina, y dibujos SVG para el resto. Si el producto tiene su propia imagen, se muestra esa.
 */
import { escapar, urlImagenSegura } from "../ui.js";

const svg = (dentro) => `<svg viewBox="0 0 96 96" aria-hidden="true" focusable="false">${dentro}</svg>`;
const brillo = (d, o = 0.35) => `<path d="${d}" fill="none" stroke="#fff" stroke-opacity="${o}" stroke-width="3" stroke-linecap="round"/>`;

/** Botella de litro: vidrio, etiqueta del cuello y del cuerpo. */
const botella = ({ vidrio, sombra, etiqueta, franja, tapa }) => svg(`
  <path d="M41 14h14v14c0 7 11 10 11 23v33a7 7 0 0 1-7 7H37a7 7 0 0 1-7-7V51c0-13 11-16 11-23z" fill="${vidrio}"/>
  <path d="M55 14v14c0 7 11 10 11 23v33a7 7 0 0 1-7 7h-6c4-2 5-5 5-9V52c0-12-9-15-9-24V14z" fill="${sombra}"/>
  <rect x="40" y="5" width="16" height="9" rx="2.5" fill="${tapa}"/><path d="M43 6v7M48 6v7M53 6v7" stroke="#000" stroke-opacity=".25" stroke-width="1.6"/>
  <path d="M41 21h14v7l1.4 4H39.600l1.4-4z" fill="${etiqueta}"/>
  <rect x="30" y="54" width="36" height="25" fill="${etiqueta}"/><path d="M30 60h36M30 73h36" stroke="${franja}" stroke-width="3"/><ellipse cx="48" cy="66.5" rx="11" ry="4" fill="${franja}"/>
  ${brillo("M35 50c.5-4 2-7 4.5-10")}`);

const HIELO = (x, y, g) => `<rect x="${x}" y="${y}" width="13" height="13" rx="3" transform="rotate(${g} ${x + 6} ${y + 6})" fill="#fff" fill-opacity=".38" stroke="#fff" stroke-opacity=".6" stroke-width="1.5"/>`;
/** Vaso con bebida; `k` lo achica para el vaso chico. */
const vaso = ({ liquido, sombra, espuma, sorbete, k = 1 }) => svg(`<g transform="translate(${48 - 48 * k} ${90 - 90 * k}) scale(${k})">
  ${sorbete ? `<path d="M55 34 62 6l10-2" fill="none" stroke="${sorbete}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>` : ""}
  <path d="M24 16h48l-6 70a5 5 0 0 1-5 4H35a5 5 0 0 1-5-4z" fill="#dff1ff" fill-opacity=".2"/>
  <path d="M25.7 30h44.600l-4.9 54a4 4 0 0 1-4 3.500H34.600a4 4 0 0 1-4-3.500z" fill="${liquido}"/><path d="M58 30h12.300l-4.9 54a4 4 0 0 1-4 3.500H52z" fill="${sombra}"/>
  ${HIELO(33, 36, -12)}${HIELO(50, 42, 16)}${HIELO(37, 54, 8)}
  ${espuma ? `<path d="M25 24c4-6 9-5 12-2 4-5 10-5 13-1 4-4 9-4 11 0 5-2 9 0 10 4l-.7 9H25.900z" fill="${espuma}"/>` : ""}
  <path d="M24 16h48l-6 70a5 5 0 0 1-5 4H35a5 5 0 0 1-5-4z" fill="none" stroke="#eaf6ff" stroke-opacity=".75" stroke-width="2.5" stroke-linejoin="round"/>${brillo("M32 42l3 36", 0.5)}</g>`);

/** Bolsa de snack cerrada arriba y abajo, con la comida asomando en el frente. */
const bolsa = ({ color, sombra, onda = "#fff", dentro }) => svg(`
  <path d="M19 11h58l-2 9c4 18 4 40 0 58l3 9H18l3-9c-4-18-4-40 0-58z" fill="${color}"/>
  <path d="M66 11h11l-2 9c4 18 4 40 0 58l3 9H62c7-22 9-52 4-76z" fill="${sombra}"/>
  <path d="M21 20h54c1 4 1.700 8 2.200 12-12 9-24-3-36 3-8 4-16 4-22.400 1C19.300 30 20 25 21 20z" fill="${onda}"/>
  <path d="M19 11h58l-1.500 7h-55z" fill="#e8ebee"/><path d="M19.500 80h57l1.500 7H18z" fill="${sombra}"/>
  <path d="M25 11v7M31 11v7M37 11v7M43 11v7M49 11v7M55 11v7M61 11v7M67 11v7M72 11v7" stroke="#000" stroke-opacity=".18" stroke-width="1.400"/>
  <path d="M25 81v5M31 81v5M37 81v5M43 81v5M49 81v5M55 81v5M61 81v5M67 81v5M72 81v5" stroke="#000" stroke-opacity=".22" stroke-width="1.400"/>
  ${dentro}${brillo("M24 42c-1 10-1 20 0 29", 0.45)}`);
const papa = (x, y, g, k = 1) => `<g transform="translate(${x} ${y}) rotate(${g}) scale(${k})"><path d="M-13 1c0-8 7-12 14-11s13 5 12 11-8 10-14 9-12-3-12-9z" fill="#f7c843" stroke="#d1942a" stroke-width="1.600"/><path d="M-8-1c3-5 9-6 14-3M-4 5c4 2 8 1 11-2" stroke="#fff0b0" stroke-width="2.200" stroke-linecap="round" fill="none"/></g>`;

/** Tubo transparente con dos pelotas y tapa. */
const tubo = ({ tapa, sombraTapa, franja }) => svg(`
  <path d="M30 17h36v66c0 5-8 8-18 8s-18-3-18-8z" fill="#dff1ff" fill-opacity=".28"/>
  ${[33, 66].map((y) => `<circle cx="48" cy="${y}" r="16" fill="#d3ea2f"/><path d="M33.500 ${y + 6}a16 16 0 0 0 29 0 17 17 0 0 1-29 0z" fill="#a5bd14"/><path d="M38 ${y - 12}c6 6 6 18 0 24M58 ${y - 12}c-6 6-6 18 0 24" stroke="#fff" stroke-width="2.400" fill="none"/>`).join("")}
  <path d="M30 44c8 4 28 4 36 0v11c-8 4-28 4-36 0z" fill="${franja}"/><path d="M36 51c7 1.800 17 1.800 24 0" stroke="#fff" stroke-width="2.500" stroke-linecap="round" fill="none"/>
  <path d="M30 17v66c0 5 8 8 18 8s18-3 18-8V17" fill="none" stroke="#eaf6ff" stroke-opacity=".8" stroke-width="2.200"/>
  <path d="M27 8c0-2 9-4 21-4s21 2 21 4v9c0 3-9 5-21 5s-21-2-21-5z" fill="${tapa}"/><path d="M60 4.800c5 .8 9 2 9 3.200v9c0 1.700-3.500 3.200-9 4.200z" fill="${sombraTapa}"/><ellipse cx="48" cy="8.500" rx="17" ry="2.800" fill="#fff" fill-opacity=".3"/>
  ${brillo("M35 27v13M35 60v18", 0.6)}`);

/** Foto que pasó el club (sin fondo) o ilustración propia en alta calidad. */
const foto = (archivo) => `<img src="/assets/cantina/${archivo}.webp" alt="" decoding="async">`;

export const DIBUJOS = {
  cerveza_roja: ["Budweiser (foto)", foto("budweiser")],
  cerveza_clara: ["Corona (foto)", foto("corona")],
  cerveza_verde: ["Stella Artois (foto)", foto("stella")],
  andes_ipa: ["Andes IPA (foto)", foto("andes-ipa")],
  santa_fe: ["Santa Fe (foto)", foto("santa-fe")],
  heineken: ["Heineken (foto)", foto("heineken")],
  imperial_ipa: ["Imperial IPA (foto)", foto("imperial-ipa")],
  cerveza: ["Cerveza (otra marca)", botella({ vidrio: "#9a4d17", sombra: "#6f3410", etiqueta: "#f7f3ea", franja: "#c98a1c", tapa: "#d9a62f" })],
  fernet: ["Fernet con Coca (foto)", foto("fernet-coca")],
  cola_botella: ["Coca 1,25 L (foto)", foto("coca-125")],
  sprite_botella: ["Sprite 1,25 L (foto)", foto("sprite-125")],
  fanta_botella: ["Fanta 1,25 L (foto)", foto("fanta-125")],
  cola_vaso: ["Gaseosa, vaso grande", foto("gaseosa-vaso")],
  cola_vaso_chico: ["Gaseosa, vaso chico", foto("gaseosa-vaso-chico")],
  agua: ["Agua", foto("agua")],
  pizza: ["Pizza", foto("pizza")],
  pizza_especial: ["Pizza especial", foto("pizza-especial")],
  empanada: ["Empanadas", foto("empanadas")],
  papas: ["Cono de papas fritas", foto("cono-papas")],
  papas_porcion: ["Porción de papas fritas", foto("papas-porcion")],
  tostado: ["Tostados", foto("tostados")],
  pizzeta: ["Pizzetas", foto("pizzetas")],
  pebete: ["Pebete", foto("pebete")],
  miga_simple: ["Sándwich de miga simple", foto("miga-simple")],
  miga_doble: ["Sándwich de miga doble", foto("miga-doble")],
  grip: ["Cubregrip WINar (foto)", foto("cubregrip")],
  pelotas: ["Pelotas", svg([[32, 34], [64, 38], [46, 66]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="21" fill="#d3ea2f"/><path d="M${x - 19} ${y + 8}a21 21 0 0 0 38 0 22 22 0 0 1-38 0z" fill="#a5bd14"/><path d="M${x - 14} ${y - 15}c8 8 8 22 0 30M${x + 14} ${y - 15}c-8 8-8 22 0 30" stroke="#fff" stroke-width="3" fill="none"/>`).join(""))],
  papas_clasicas: ["Papas clásicas (foto)", foto("papas-clasicas")],
  papas_asado: ["Papas asado criollo (foto)", foto("papas-asado")],
  papas_cheddar: ["Papas cheddar (foto)", foto("papas-cheddar")],
  papas_cheddar_panceta: ["Papas cheddar, panceta y verdeo (foto)", foto("papas-cheddar-panceta")],
  papas_provenzal: ["Papas provenzal (foto)", foto("papas-provenzal")],
  mani_jamon: ["Maní sabor jamón (foto)", foto("mani-jamon")],
  mani_manteca: ["Maní con manteca (foto)", foto("mani-manteca")],
  palitos: ["Palitos salados (foto)", foto("palitos")],
  chizitos: ["Chizitos (foto)", foto("chizitos")],
  pelotas_od_pro: ["Tubo OD PRO Luxury (foto)", foto("pelotas-od-pro")],
  pelotas_winar: ["Tubo WINar (foto)", foto("pelotas-winar")],
  tubo_pelotas: ["Tubo de pelotas (tapa negra)", tubo({ tapa: "#30363c", sombraTapa: "#1c2024", franja: "#e2373f" })],
  paleta: ["Paleta", svg(`<g transform="rotate(35 48 48)"><path d="M43 58h10v32a4 4 0 0 1-4 4h-2a4 4 0 0 1-4-4z" fill="#22262a"/><path d="M43 68l10 5M43 76l10 5M43 84l10 5" stroke="#5be33a" stroke-width="2"/><path d="M48 2c17 0 27 12 27 27 0 17-14 23-19 34H40C35 52 21 46 21 29 21 14 31 2 48 2z" fill="#16191c" stroke="#5be33a" stroke-width="4"/><path d="M42 56h12l-6-8z" fill="#5be33a"/>${[[38, 18], [48, 16], [58, 18], [34, 28], [43, 27], [53, 27], [62, 28], [39, 38], [48, 37], [57, 38]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="2.4" fill="#e9f7e4"/>`).join("")}</g>`)],
  ropa: ["Ropa", svg(`<path d="M34 12 10 24l8 22 10-4v42a4 4 0 0 0 4 4h32a4 4 0 0 0 4-4V42l10 4 8-22-24-12c-3 8-25 8-28 0z" fill="#49c62c"/><path d="M62 12l24 12-8 22-10-4v42a4 4 0 0 1-4 4h-8V20c3-2 5-4 6-8z" fill="#2f9518"/><path d="M34 12c3 8 25 8 28 0" stroke="#dff7d8" stroke-width="4" fill="none"/>`)],
  comida: ["Comida (general)", svg(`<ellipse cx="48" cy="56" rx="38" ry="30" fill="#b9c1c8"/><ellipse cx="48" cy="52" rx="38" ry="30" fill="#f4f6f8"/><ellipse cx="48" cy="51" rx="25" ry="19" fill="#dfe4e8"/><path d="M33 52c1-11 8-16 15-16s14 5 15 16z" fill="#e39a3f"/><path d="M39 45c2-3 5-5 8-5" stroke="#ffd592" stroke-width="3" stroke-linecap="round" fill="none"/>`)],
  bebida: ["Bebida (general)", vaso({ liquido: "#ff9f2e", sombra: "#e07d10", sorbete: "#5be33a" })],
  snack: ["Snack (general)", bolsa({ color: "#f08a24", sombra: "#c4660f", dentro: papa(38, 52, -20) + papa(57, 57, 25) + papa(44, 69, 5) })],
  deporte: ["Artículo (general)", svg(`<path d="M16 34h64l-5 50a6 6 0 0 1-6 5H27a6 6 0 0 1-6-5z" fill="#2b3036"/><path d="M62 34h18l-5 50a6 6 0 0 1-6 5H55z" fill="#1b1f23"/><path d="M34 42V24a14 14 0 0 1 28 0v18" fill="none" stroke="#5be33a" stroke-width="5" stroke-linecap="round"/><circle cx="47" cy="65" r="13" fill="#d3ea2f"/><path d="M39 55c5 5 5 15 0 20M55 55c-5 5-5 15 0 20" stroke="#fff" stroke-width="2.5" fill="none"/>`)],
};

const dibujo = (p) => (DIBUJOS[p.icono] || DIBUJOS[p.categoria] || DIBUJOS.comida)[1];

/** Imagen de un producto: la propia si tiene, si no el dibujo. En la página pública se baja recién al acercarse; en la cuenta no, porque se redibuja con cada toque. */
export function imagenProducto(p, clase = "prod-img") {
  const url = urlImagenSegura(p.imagen_url);
  return `<span class="${clase}">${url ? `<img src="${escapar(url)}" alt="" loading="lazy" decoding="async" data-dibujo="${escapar(p.icono || p.categoria || "")}">` : clase === "ct-prod__img" ? dibujo(p).replace("<img ", `<img loading="lazy" `) : dibujo(p)}</span>`;
}

// Si la imagen propia no llega (sin internet, borrada), queda el dibujo.
document.addEventListener("error", (e) => {
  const img = e.target;
  if (img.tagName === "IMG" && img.dataset.dibujo !== undefined) img.parentElement.innerHTML = dibujo({ icono: img.dataset.dibujo, categoria: img.dataset.dibujo });
}, true);
