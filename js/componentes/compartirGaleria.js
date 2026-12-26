/**
 * "Compartir fotos": link directo a un álbum de la galería y el flyer 9:16 para historias que invita a verlo.
 * Hermana de compartirReservas.js. Qué dice el flyer: padel/flyerFotos.js. Cómo se dibuja: flyerGaleria.js.
 */
import { CLUB } from "../config.js";
import { textosFlyerFotos, textoWhatsAppFotos, linkAlbum } from "../padel/flyerFotos.js";
import { conTextosPropios } from "../padel/flyerTurnos.js";
import { W, H, prepararFlyer, cargar } from "./flyerReservas.js";
import { dibujarFlyerGaleria, fondoDeFoto } from "./flyerGaleria.js";
import { recortarFoto } from "./recortarFoto.js";
import { ESTILOS, segmentado, copiar, descargarLienzo, compartirLienzo, fondoGuardado, guardarFondo, comoTexto } from "./ventanaFlyer.js";
import { modal, toast, escapar } from "../ui.js";

const CLAVE_FONDO = "rp-flyer-fondo-fotos";
const MAX_FOTOS = 3;

const ESTILOS_FOTOS = `<style>
.cg-fotos { display: grid; grid-auto-flow: column; grid-auto-columns: 74px; gap: 8px; overflow-x: auto; padding: 4px 2px 8px; }
.cg-fotos button { position: relative; padding: 0; border: 2px solid transparent; border-radius: 12px; aspect-ratio: 3 / 4; overflow: hidden; background: #111; cursor: pointer; opacity: .6; }
.cg-fotos img { width: 100%; height: 100%; object-fit: cover; display: block; }
.cg-fotos [aria-pressed="true"] { border-color: var(--verde); opacity: 1; }
.cg-fotos span { position: absolute; top: 4px; right: 4px; width: 22px; height: 22px; display: grid; place-items: center; border-radius: 50%; background: var(--verde); color: #07120a; font-weight: 800; font-size: .8rem; }
</style>`;

/** @param {{slug:string, nombre:string, fechas?:object, fotos:object[]}} album  fotos = las del álbum (los videos no se dibujan) */
export function abrirCompartirGaleria(album) {
  const link = linkAlbum(album.slug, CLUB.sitio, location.origin);
  const fotos = album.fotos.filter((f) => f.tipo !== "video");
  const st = { modo: fotos.length ? "fotos" : "texto", elegidas: fotos.slice(0, MAX_FOTOS).map((_, i) => i), stickerConTexto: true, titulo: "", frase: "", ...fondoGuardado(CLAVE_FONDO) };
  const m = modal({
    titulo: "Compartir fotos",
    contenido: `${ESTILOS}${ESTILOS_FOTOS}<div class="form cr">
      <div class="campo" style="margin:0"><label>Link a las fotos</label>
        <div class="cr-link"><input readonly value="${escapar(link)}" aria-label="Link a las fotos"><button class="btn btn--primario btn--chico" type="button" id="cr-copiar">Copiar</button></div>
        <small class="texto-suave">En Instagram: subí la imagen → sticker <b>Enlace</b> → pegá el link → poné el sticker sobre el recuadro blanco.</small></div>
      ${fotos.length ? `<div class="campo" style="margin:0"><label>Fotos en el flyer</label>
        ${segmentado("fotos", [["fotos", "En fila"], ["fondo", "De fondo"], ["texto", "Sin fotos"]])}</div>
      <div class="campo" style="margin:0" id="cg-campo-fotos"><label id="cg-ayuda"></label><div class="cg-fotos" id="cg-fotos" role="group" aria-labelledby="cg-ayuda"></div></div>` : ""}
      <div class="campo" style="margin:0" id="cg-campo-fondo"><label>Fondo</label>
        ${segmentado("fondo", [["cesped", "Césped verde"], ["cancha", "Mi cancha"], ["propia", "Otra foto"]], st.fondo)}
        <input type="file" id="cr-foto" accept="image/*,.heic,.heif" hidden></div>
      <details class="cr-textos"><summary>Cambiar título y frase</summary>
        <div class="campo"><label for="cr-titulo">Título (hasta 3 renglones)</label><textarea id="cr-titulo" rows="3" maxlength="60"></textarea></div>
        <div class="campo"><label for="cr-frase">Frase</label><input id="cr-frase" maxlength="45" placeholder="Ej.: ¡Gracias a todos por venir!"></div>
        <small class="texto-suave">Si los dejás vacíos, el título se arma solo.</small></details>
      <div class="campo" style="margin:0"><label>Recuadro para el enlace</label>
        ${segmentado("sticker", [["si", "Con “mirá las fotos!”"], ["no", "Vacío"]])}</div>
      <div class="cr-vista"><canvas id="cr-lienzo" width="${W}" height="${H}" role="img" aria-label="Vista previa de la imagen"></canvas></div>
      <div class="cr-botones">
        <button class="btn btn--primario" type="button" id="cr-compartir" disabled>📲 Compartir imagen</button>
        <button class="btn btn--secundario" type="button" id="cr-descargar" disabled>⬇ Descargar</button>
      </div>
      <div class="campo" style="margin:0"><label for="cr-texto">Texto para WhatsApp</label>
        <textarea id="cr-texto" rows="8" readonly></textarea></div>
      <div class="cr-botones">
        <button class="btn btn--primario" type="button" id="cr-copiar-texto">Copiar texto</button>
        <a class="btn btn--secundario" id="cr-whatsapp" target="_blank" rel="noopener">💬 Abrir WhatsApp</a>
      </div>
    </div>`,
  });
  const $m = (s) => m.nodo.querySelector(s);
  const lienzo = $m("#cr-lienzo");
  const textos = textosFlyerFotos(album);
  $m("#cr-titulo").placeholder = textos.titulo.join("\n");

  const bajadas = new Map(); // cada foto se baja una sola vez
  const bajar = async (i) => {
    if (!bajadas.has(i)) bajadas.set(i, cargar(fotos[i].src));
    const foto = await bajadas.get(i);
    if (!foto) bajadas.delete(i); // para volver a probar la próxima
    return foto;
  };
  const botones = (si) => ["#cr-compartir", "#cr-descargar"].forEach((b) => { $m(b).disabled = !si; });

  let turno = 0;
  /** Baja lo que haga falta para lo elegido y dibuja. */
  async function preparar() {
    const yo = ++turno, { modo } = st;
    botones(false);
    const elegidas = modo === "texto" ? [] : st.elegidas;
    const [recursos, ...imagenes] = await Promise.all([
      prepararFlyer(modo === "fondo" ? "cesped" : st.fondo === "propia" ? st.foto : st.fondo),
      ...elegidas.map(bajar),
    ]);
    if (yo !== turno) return;
    if (imagenes.includes(null)) toast("Alguna foto no se pudo bajar. Revisá la conexión y tocala de nuevo.", "error");
    const buenas = imagenes.filter(Boolean);
    const deFondo = modo === "fondo" && buenas.length > 0;
    st.recursos = deFondo ? { ...recursos, fondo: fondoDeFoto(buenas[0]) } : recursos;
    st.dibujo = { fotos: deFondo ? [] : buenas, fotoDeFondo: deFondo };
    dibujar();
    botones(true);
  }
  function dibujar() {
    if (st.recursos) dibujarFlyerGaleria(lienzo, st.recursos, conTextosPropios(textos, st), { ...st.dibujo, stickerConTexto: st.stickerConTexto });
    const escrito = textoWhatsAppFotos(album, { link, frase: st.frase });
    $m("#cr-texto").value = escrito;
    $m("#cr-whatsapp").href = `https://wa.me/?text=${encodeURIComponent(escrito)}`;
  }
  function pintarMiniaturas() {
    $m("#cg-campo-fondo").hidden = st.modo === "fondo";
    if (!fotos.length) return;
    $m("#cg-campo-fotos").hidden = st.modo === "texto";
    $m("#cg-ayuda").textContent = st.modo === "fondo" ? "Tocá la foto que va de fondo" : `Tocá para elegir, hasta ${MAX_FOTOS}`;
    $m("#cg-fotos").querySelectorAll("button").forEach((b, i) => {
      const lugar = st.elegidas.indexOf(i);
      b.setAttribute("aria-pressed", lugar >= 0);
      b.querySelector("span").hidden = lugar < 0;
      b.querySelector("span").textContent = st.modo === "fondo" ? "✓" : lugar + 1;
    });
  }

  const copiarLink = async () => { await copiar(link, m.nodo); toast("Link copiado. Pegalo en el sticker \"Enlace\" de tu historia."); };
  $m("#cr-copiar").onclick = copiarLink;
  $m("#cr-copiar-texto").onclick = async () => { await copiar($m("#cr-texto").value, m.nodo); toast("Texto copiado. Pegalo en WhatsApp."); };

  const marcar = (grupo, v) => m.nodo.querySelectorAll(`#cr-${grupo} [data-v]`).forEach((x) => x.setAttribute("aria-pressed", x.dataset.v === v));
  const alElegir = (grupo, hacer) => {
    $m(`#cr-${grupo}`).onclick = (e) => {
      const b = e.target.closest("[data-v]"); if (!b) return;
      marcar(grupo, b.dataset.v);
      hacer(b.dataset.v);
    };
  };
  if (fotos.length) {
    $m("#cg-fotos").innerHTML = fotos.map((f, i) => `<button type="button" data-i="${i}" aria-label="Foto ${i + 1}"><img src="${escapar(f.chica || f.src)}" alt="" loading="lazy" decoding="async"><span hidden></span></button>`).join("");
    $m("#cg-fotos").onclick = (e) => {
      const b = e.target.closest("[data-i]"); if (!b) return;
      const i = Number(b.dataset.i);
      if (st.modo === "fondo") st.elegidas = [i];
      else if (st.elegidas.includes(i)) {
        if (st.elegidas.length === 1) return toast("Dejá al menos una, o elegí “Sin fotos”.");
        st.elegidas = st.elegidas.filter((x) => x !== i);
      } else if (st.elegidas.length === MAX_FOTOS) return toast(`Entran hasta ${MAX_FOTOS}. Tocá una elegida para sacarla.`);
      else st.elegidas = [...st.elegidas, i];
      pintarMiniaturas();
      preparar();
    };
    alElegir("fotos", (v) => {
      // Al ir y volver de "De fondo" (una sola) no se pierden las que había elegido para la fila.
      if (v === "fondo") { st.fila = st.elegidas; st.elegidas = st.elegidas.slice(0, 1); }
      else if (st.modo === "fondo") st.elegidas = st.fila;
      st.modo = v;
      pintarMiniaturas();
      preparar();
    });
  }
  const cambiarFondo = (fondo, foto = st.foto) => {
    Object.assign(st, { fondo, foto });
    marcar("fondo", fondo);
    guardarFondo(CLAVE_FONDO, st);
    return preparar();
  };
  alElegir("fondo", (v) => {
    if (v !== "propia") return cambiarFondo(v);
    marcar("fondo", st.fondo); // recién cambia cuando la foto está encuadrada
    $m("#cr-foto").click();
  });
  $m("#cr-foto").onchange = async (e) => {
    const archivo = e.target.files[0]; e.target.value = "";
    if (!archivo) return;
    try {
      const recorte = await recortarFoto(archivo, { titulo: "Encuadrá el fondo", aspecto: W / H, ancho: W });
      if (recorte) await cambiarFondo("propia", await comoTexto(recorte));
    } catch (err) { toast(err.message || "No se pudo usar esa foto.", "error"); }
  };
  $m("#cr-titulo").oninput = (e) => { st.titulo = e.target.value; dibujar(); };
  $m("#cr-frase").oninput = (e) => { st.frase = e.target.value; dibujar(); };
  alElegir("sticker", (v) => { st.stickerConTexto = v === "si"; dibujar(); });

  const nombre = `rincon-padel-fotos-${album.slug}-historia.png`;
  $m("#cr-descargar").onclick = () => descargarLienzo(lienzo, nombre);
  $m("#cr-compartir").onclick = async () => {
    const como = await compartirLienzo(lienzo, nombre, `📷 Mirá las fotos en Rincón Pádel: ${link}`);
    if (como === "descargado") await copiarLink();
  };
  pintarMiniaturas();
  preparar();
}
