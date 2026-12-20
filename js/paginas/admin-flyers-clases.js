/**
 * Panel → Clases → Flyers para historias: elegís el modelo (clases, precios adultos o pack niños),
 * la foto de fondo (fotos del club o las de la galería de clases que vas subiendo) y lo compartís o descargás.
 * Los precios salen de "Precios de las clases" y el WhatsApp del profe de "Profes y horarios".
 */
import { dibujarFlyerClase, canvasABlob, MODELOS } from "../componentes/flyerClases.js";
import { listarPreciosClases } from "../servicios/preciosClases.js";
import { listarFotosClases } from "../servicios/fotosClases.js";
import { listarProfes } from "../servicios/clases.js";
import { escapar, toast } from "../ui.js";
import { asegurarCompatible } from "../servicios/archivos.js";

const FIJAS = [
  { id: "f-cancha-2", url: "assets/fotos/cancha-2.webp", mini: "assets/fotos/cancha-2-chica.webp", pie: "Cancha", x: 100 },
  { id: "f-cancha-1", url: "assets/fotos/cancha-1.webp", mini: "assets/fotos/cancha-1-chica.webp", pie: "Cancha (red)", x: 100 },
  { id: "f-cancha-3", url: "assets/fotos/cancha-3.webp", mini: "assets/fotos/cancha-3.webp", pie: "Cancha de frente" },
  { id: "f-hero", url: "assets/fotos/hero.webp", mini: "assets/fotos/hero-chica.webp", pie: "El club" },
  { id: "f-profe", url: "assets/fotos/clases-profe.webp", mini: "assets/fotos/clases-profe-chica.webp", pie: "Profe con alumnos" },
];
const FOTO_INICIAL = { clases: "f-cancha-2", adultos: "f-cancha-1", ninos: "f-profe" };
const NOMBRE_ARCHIVO = { clases: "rincon-padel-clases.jpg", adultos: "rincon-padel-clases-adultos.jpg", ninos: "rincon-padel-pack-ninos.jpg" };

export function seccionFlyersClases(contenedor) {
  contenedor.innerHTML = `
    <div class="seccion__titulo"><h2>Flyers para historias</h2></div>
    <p class="texto-suave">Elegí el modelo y la foto de fondo. Los precios salen de "Precios de las clases": si los cambiás, el flyer sale actualizado.</p>
    <div class="ff">
      <div class="ff__controles">
        <div class="chips ff__modelos">${Object.entries(MODELOS).map(([k, t], i) =>
          `<button type="button" class="chip-btn" data-modelo="${k}" aria-pressed="${i === 0}">${t}</button>`).join("")}</div>
        <h3 class="ff__sub">Foto de fondo</h3>
        <div class="ff__fotos" id="ff-fotos"><div class="texto-suave">Cargando fotos…</div></div>
        <label class="btn btn--fantasma btn--chico" style="cursor:pointer;justify-self:start">📷 Usar otra foto (sin subirla)<input type="file" accept="image/*,.heic,.heif" id="ff-archivo" hidden></label>
        <div class="campo"><label for="ff-x">Mover foto ↔</label><input type="range" id="ff-x" min="0" max="100" value="100"></div>
        <div class="campo"><label for="ff-y">Mover foto ↕</label><input type="range" id="ff-y" min="0" max="100" value="50"></div>
        <div class="evento-acciones">
          <button type="button" class="btn btn--primario btn--chico" id="ff-compartir">📲 Compartir en Instagram</button>
          <button type="button" class="btn btn--secundario btn--chico" id="ff-descargar">⬇️ Descargar</button>
        </div>
      </div>
      <div class="ff__vista"><img id="ff-img" alt="Vista previa del flyer" width="1080" height="1920"><div class="ff__cargando" id="ff-cargando">Armando…</div></div>
    </div>`;

  const $ = (s) => contenedor.querySelector(s);
  const estado = { modelo: "clases", fotoId: FOTO_INICIAL.clases, x: 100, y: 50, fotos: [...FIJAS], propia: null, precios: [], profe: null, elegidaAMano: false };
  let ultimoCanvas = null, turno = 0, espera;

  // Al elegir foto, vuelve al encuadre sugerido (las de la cancha corridas a la derecha para que no se vea la marca de agua).
  function encuadreInicial() {
    const f = estado.fotos.find((x) => x.id === estado.fotoId);
    estado.x = f?.x ?? 50; estado.y = 50;
    contenedor.querySelector("#ff-x").value = estado.x; contenedor.querySelector("#ff-y").value = 50;
  }
  const fotoActual = () => (estado.fotoId === "propia" ? estado.propia : estado.fotos.find((f) => f.id === estado.fotoId)?.url) || FIJAS[0].url;

  function pintarFotos() {
    $("#ff-fotos").innerHTML = estado.fotos.map((f) => `
      <button type="button" class="ff__foto ${f.id === estado.fotoId ? "activo" : ""}" data-foto="${escapar(f.id)}" title="${escapar(f.pie || "Foto de clases")}" aria-pressed="${f.id === estado.fotoId}">
        <img src="${escapar(f.mini || f.url)}" alt="" loading="lazy"><span>${escapar(f.pie || "Galería de clases")}</span></button>`).join("")
      + (estado.propia ? `<button type="button" class="ff__foto ${estado.fotoId === "propia" ? "activo" : ""}" data-foto="propia" aria-pressed="${estado.fotoId === "propia"}"><img src="${estado.propiaUrl}" alt=""><span>Tu foto</span></button>` : "");
  }

  async function dibujar() {
    const mio = ++turno;
    $("#ff-cargando").hidden = false;
    try {
      const c = await dibujarFlyerClase(estado.modelo, {
        foto: fotoActual(), posicion: { x: estado.x / 100, y: estado.y / 100 },
        precios: estado.precios, profe: estado.profe || undefined,
      });
      if (mio !== turno) return;
      ultimoCanvas = c;
      $("#ff-img").src = c.toDataURL("image/jpeg", 0.8);
    } catch (err) {
      console.warn(err);
      toast("No se pudo armar el flyer con esa foto. Probá con otra.", "error");
    } finally {
      if (mio === turno) $("#ff-cargando").hidden = true;
    }
  }
  const redibujar = (ms = 120) => { clearTimeout(espera); espera = setTimeout(dibujar, ms); };

  contenedor.querySelector(".ff__modelos").onclick = (e) => {
    const b = e.target.closest("[data-modelo]");
    if (!b) return;
    estado.modelo = b.dataset.modelo;
    contenedor.querySelectorAll("[data-modelo]").forEach((x) => x.setAttribute("aria-pressed", x === b));
    if (!estado.elegidaAMano) { estado.fotoId = FOTO_INICIAL[estado.modelo]; encuadreInicial(); pintarFotos(); }
    redibujar(0);
  };
  $("#ff-fotos").onclick = (e) => {
    const b = e.target.closest("[data-foto]");
    if (!b) return;
    estado.fotoId = b.dataset.foto; estado.elegidaAMano = true;
    encuadreInicial();
    pintarFotos(); redibujar(0);
  };
  $("#ff-x").oninput = (e) => { estado.x = +e.target.value; redibujar(); };
  $("#ff-y").oninput = (e) => { estado.y = +e.target.value; redibujar(); };
  $("#ff-archivo").onchange = async (e) => {
    let archivo = e.target.files[0];
    e.target.value = "";
    if (!archivo) return;
    try { archivo = await asegurarCompatible(archivo); } catch (err) { return toast(err.message, "error"); }
    if (estado.propiaUrl) URL.revokeObjectURL(estado.propiaUrl);
    estado.propia = archivo; estado.propiaUrl = URL.createObjectURL(archivo);
    estado.fotoId = "propia"; estado.elegidaAMano = true; encuadreInicial();
    pintarFotos(); redibujar(0);
  };

  async function exportar(soloDescargar, boton) {
    if (!ultimoCanvas) return;
    const original = boton.textContent;
    boton.disabled = true; boton.textContent = "Preparando…";
    try {
      const blob = await canvasABlob(ultimoCanvas, "image/jpeg", 0.93);
      const archivo = new File([blob], NOMBRE_ARCHIVO[estado.modelo], { type: "image/jpeg" });
      if (!soloDescargar && navigator.canShare?.({ files: [archivo] })) {
        try { await navigator.share({ files: [archivo], text: "Clases de pádel en Rincón Pádel, Villaguay 🎾 rinconpadel.com.ar/clases" }); return; }
        catch (e) { if (e?.name === "AbortError") return; }
      }
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob); a.download = archivo.name;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 4000);
      toast("Flyer descargado (1080×1920): subilo a tu historia.");
    } catch (err) {
      console.warn(err);
      toast("No se pudo preparar el flyer.", "error");
    } finally {
      boton.disabled = false; boton.textContent = original;
    }
  }
  $("#ff-compartir").onclick = (e) => exportar(false, e.currentTarget);
  $("#ff-descargar").onclick = (e) => exportar(true, e.currentTarget);

  (async () => {
    const [precios, galeria, profes] = await Promise.all([
      listarPreciosClases().catch(() => []),
      listarFotosClases({ todas: true }).catch(() => []),
      listarProfes().catch(() => []),
    ]);
    estado.precios = precios;
    if (!precios.length) toast("No se pudieron cargar los precios de las clases: revisá Precios de las clases.", "error");
    const p = profes[0];
    if (p) estado.profe = { nombre: p.nombre, whatsapp: p.whatsapp };
    // Primero las de la galería de clases (las más nuevas arriba), después las fijas del club.
    estado.fotos = [...galeria.slice().reverse().map((f) => ({ id: `g-${f.id}`, url: f.url, pie: f.pie || "Galería de clases" })), ...FIJAS];
    pintarFotos();
    dibujar();
  })();
}
