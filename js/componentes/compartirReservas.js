/**
 * "Compartir reservas": link directo a Turnos para pegar en historias de Instagram o WhatsApp,
 * y el flyer 9:16 con los horarios del día (libres, ocupados o todos), completo o desde una hora en adelante.
 * También arma el mismo aviso escrito, para WhatsApp.
 * Qué dice el flyer: padel/flyerTurnos.js. Cómo se dibuja: flyerReservas.js.
 */
import { CLUB } from "../config.js";
import * as T from "../servicios/turnos.js";
import { hoyAR, sumarDias, minutosAHora, horaAMinutos, minutosDesde } from "../padel/tiempo.js";
import { REGLAS_POR_DEFECTO } from "../padel/disponibilidad.js";
import { textosFlyer, conTextosPropios, libresDesde, ratosOcupados, horaCorta, finalesLibres, tarifasPara, textosPrecios, textoWhatsApp } from "../padel/flyerTurnos.js";
import { W, H, prepararFlyer, dibujarFlyerReservas } from "./flyerReservas.js";
import { recortarFoto } from "./recortarFoto.js";
import { esAdmin } from "../auth.js";
import { modal, toast, escapar } from "../ui.js";

/** Link corto (vercel.json lo lleva a Turnos). Fuera del dominio propio ese atajo no existe. */
export const linkReservas = () => (CLUB.sitio ? `${CLUB.sitio}/reservar` : `${location.origin}/turnos.html`);

async function copiar(texto, dentroDe = document.body) {
  try {
    await navigator.clipboard.writeText(texto);
  } catch {
    const t = document.createElement("textarea");
    t.value = texto; dentroDe.appendChild(t); t.select();
    try { document.execCommand("copy"); } catch {}
    t.remove();
  }
}

export async function copiarLinkReservas() {
  await copiar(linkReservas());
  toast("Link copiado. Pegalo en el sticker \"Enlace\" de tu historia.");
}

/**
 * Estilos de esta ventana. Van acá y no en marca.css porque la ventana se baja recién al tocar el botón:
 * si la página quedó abierta desde antes de una publicación, marca.css es la vieja y la ventana se desarmaba.
 */
const ESTILOS = `<style>
.cr, .cr .campo, .cr-opciones { grid-template-columns: minmax(0, 1fr); }
.cr > *, .cr .campo > * { min-width: 0; max-width: 100%; }
.cr .segmentado { display: grid; grid-auto-flow: column; grid-auto-columns: minmax(0, 1fr); width: 100%; border-radius: 22px; }
.cr .segmentado button { min-width: 0; min-height: 40px; padding: 8px 6px; border-radius: 18px; line-height: 1.2; }
.cr #cr-modo { grid-auto-flow: row; grid-template-columns: repeat(2, minmax(0, 1fr)); }
#cr-modo [data-v="liberado"] { grid-column: 1 / -1; }
.cr-opciones { display: grid; gap: 14px; }
.cr-rango { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
.cr-aviso { margin: 8px 0 0; font-size: .85rem; color: #ffcf5c; }
.cr-aviso:empty { display: none; }
.cr-textos summary { cursor: pointer; font-weight: 700; color: var(--verde); }
.cr-textos .campo { margin: 10px 0 0; }
#cr-texto { resize: vertical; font-size: 1rem; }
.cr-botones { grid-template-columns: repeat(2, minmax(0, 1fr)); }
.cr-botones .btn { min-width: 0; padding-inline: 10px; }
.cr [hidden] { display: none !important; }
</style>`;

export function abrirCompartirReservas() {
  const st = { dia: "hoy", desde: null, modo: "libres", liberado: null, stickerConTexto: true, titulo: "", frase: "", ...fondoGuardado() };
  const m = modal({
    titulo: "Compartir reservas",
    contenido: `${ESTILOS}<div class="form cr">
      <div class="campo" style="margin:0"><label>Link para reservar</label>
        <div class="cr-link"><input readonly value="${escapar(linkReservas())}" aria-label="Link de reservas"><button class="btn btn--primario btn--chico" type="button" id="cr-copiar">Copiar</button></div>
        <small class="texto-suave">En Instagram: subí la imagen → sticker <b>Enlace</b> → pegá el link → poné el sticker sobre el recuadro blanco.</small></div>
      <div class="campo" style="margin:0"><label>Imagen para historias</label>
        ${segmentado("dia", [["hoy", "Hoy"], ["manana", "Mañana"], ["no", "Sin horarios"]])}</div>
      <div class="cr-opciones" id="cr-de-horarios">
        <div class="campo" style="margin:0"><label>Qué mostrar</label>
          ${segmentado("modo", [["libres", "Disponibles"], ["ocupados", "Ocupados"], ["completo", "Completo"], ["hora", "Solo la hora"], ["liberado", "Se liberó un turno"]])}</div>
        <div class="campo" style="margin:0" id="cr-campo-desde"><label for="cr-desde">Publicar desde</label><select id="cr-desde"></select></div>
        <div id="cr-liberado" hidden>
          <div class="cr-rango">
            <div class="campo" style="margin:0"><label for="cr-lib-desde">Se liberó desde</label><select id="cr-lib-desde"></select></div>
            <div class="campo" style="margin:0"><label for="cr-lib-hasta">Hasta</label><select id="cr-lib-hasta"></select></div>
          </div>
          <p class="cr-aviso" id="cr-lib-aviso" role="status"></p>
        </div>
      </div>
      <div class="campo" style="margin:0"><label>Fondo</label>
        ${segmentado("fondo", [["cesped", "Césped verde"], ["cancha", "Mi cancha"], ["propia", "Otra foto"]], st.fondo)}
        <input type="file" id="cr-foto" accept="image/*,.heic,.heif" hidden></div>
      <details class="cr-textos"><summary>Cambiar título y frase</summary>
        <div class="campo"><label for="cr-titulo">Título (hasta 3 renglones)</label><textarea id="cr-titulo" rows="3" maxlength="60"></textarea></div>
        <div class="campo"><label for="cr-frase">Frase</label><input id="cr-frase" maxlength="45" placeholder="Ej.: ¡Te esperamos en la cancha!"></div>
        <small class="texto-suave">Si los dejás vacíos, el título se arma solo.</small></details>
      <div class="campo" style="margin:0"><label>Recuadro para el enlace</label>
        ${segmentado("sticker", [["si", "Con “reservá acá!”"], ["no", "Vacío"]])}</div>
      <div class="cr-vista"><canvas id="cr-lienzo" width="${W}" height="${H}" role="img" aria-label="Vista previa de la imagen"></canvas></div>
      <div class="cr-botones">
        <button class="btn btn--primario" type="button" id="cr-compartir">📲 Compartir imagen</button>
        <button class="btn btn--secundario" type="button" id="cr-descargar">⬇ Descargar</button>
      </div>
      <div class="campo" style="margin:0"><label for="cr-texto">Texto para WhatsApp</label>
        <textarea id="cr-texto" rows="7" readonly></textarea></div>
      <div class="cr-botones">
        <button class="btn btn--primario" type="button" id="cr-copiar-texto">Copiar texto</button>
        <a class="btn btn--secundario" id="cr-whatsapp" target="_blank" rel="noopener">💬 Abrir WhatsApp</a>
      </div>
    </div>`,
  });
  const $m = (s) => m.nodo.querySelector(s);
  const lienzo = $m("#cr-lienzo");
  const fechaDe = (dia) => (dia === "manana" ? sumarDias(hoyAR(), 1) : hoyAR());

  let turno = 0;
  /** Trae los horarios del día elegido, arma el selector de hora y dibuja. */
  async function cargarDia() {
    const yo = ++turno, { dia } = st;
    st.horarios = null; // que nada del día anterior quede mezclado con el nuevo
    $m("#cr-texto").value = "";
    $m("#cr-whatsapp").removeAttribute("href");
    botones(false);
    try {
      const [recursos, reglas, horarios, ocupados] = await Promise.all([
        prepararFlyer(fondoElegido()),
        T.obtenerReglas().catch(() => null),
        dia === "no" ? [] : T.horariosDelDia(fechaDe(dia), 90),
        dia === "no" ? [] : T.ocupacionDia(fechaDe(dia)),
      ]);
      if (yo !== turno) return;
      Object.assign(st, { recursos, horarios, ocupados, fecha: fechaDe(dia), tarifas: reglas?.duraciones, precios: textosPrecios(reglas?.duraciones), jornada: jornadaDe(reglas) });
    } catch {
      // Sin horarios no se publica nada: un flyer que diga "completos" sería falso.
      if (yo === turno) toast("No pudimos traer los horarios. Revisá la conexión y probá de nuevo.", "error");
      return;
    }
    $m("#cr-de-horarios").hidden = dia === "no";
    armarDesde();
    dibujar();
  }
  /** Horas para "Publicar desde": las libres, o todas si el flyer también muestra lo ocupado. */
  function armarDesde() {
    const unSolo = st.modo === "liberado";
    $m("#cr-campo-desde").hidden = unSolo;
    $m("#cr-liberado").hidden = !unSolo;
    if (unSolo) {
      armarLiberado();
      return;
    }
    const conOcupados = st.modo === "ocupados" || st.modo === "completo";
    const horas = conOcupados ? st.horarios : libresDesde(st.horarios);
    // La hora elegida se mantiene al cambiar de día o de modo; si no está, pasa a la siguiente.
    if (st.desde !== null) st.desde = horas.find((h) => h.inicio >= st.desde)?.inicio ?? null;
    $m("#cr-desde").innerHTML = `<option value="">${conOcupados ? "Todo el día" : "Todos los libres"}</option>` +
      horas.map((h) => `<option value="${h.inicio}">Desde las ${minutosAHora(h.inicio)}</option>`).join("");
    $m("#cr-desde").value = st.desde ?? "";
  }
  /** "Se liberó": solo inicios libres y, para cada uno, solo finales que no pisan otro turno. */
  function armarLiberado(desde = st.liberado?.desde, largo = st.liberado ? st.liberado.hasta - st.liberado.desde : 90) {
    const inicios = libresDesde(st.horarios).map((h) => h.inicio);
    if (!inicios.includes(desde)) desde = inicios[0];
    const finales = desde === undefined ? [] : finalesLibres(desde, st.ocupados);
    st.liberado = finales.length ? { desde, hasta: finales.includes(desde + largo) ? desde + largo : finales[0] } : null;
    const opciones = (horas) => horas.map((h) => `<option value="${h}">${minutosAHora(h)}</option>`).join("");
    $m("#cr-lib-desde").innerHTML = opciones(inicios);
    $m("#cr-lib-hasta").innerHTML = opciones(finales);
    if (st.liberado) { $m("#cr-lib-desde").value = st.liberado.desde; $m("#cr-lib-hasta").value = st.liberado.hasta; }
    $m("#cr-lib-aviso").textContent = st.liberado ? "" : "No hay turnos libres ese día. Si te cancelaron uno, liberalo primero en la Agenda.";
  }
  const fondoElegido = () => (st.fondo === "propia" ? st.foto : st.fondo);
  const dibujar = () => {
    if (!st.recursos || !st.horarios) return;
    const ahora = st.dia === "hoy" ? minutosDesde(hoyAR(), new Date().toISOString()) : null;
    const ratos = ratosOcupados(st.ocupados, { desde: st.desde ?? ahora });
    let { precios } = st;
    if (st.modo === "liberado" && st.dia !== "no") {
      botones(!!st.liberado);
      if (!st.liberado) { $m("#cr-texto").value = ""; $m("#cr-whatsapp").removeAttribute("href"); return; }
      precios = textosPrecios(tarifasPara(st.tarifas, st.liberado.hasta - st.liberado.desde));
    } else botones(true);
    const textos = textosFlyer({ ...st, ratos });
    $m("#cr-titulo").placeholder = textos.titulo.join("\n");
    dibujarFlyerReservas(lienzo, st.recursos, conTextosPropios(textos, st), { ...st, precios });
    const escrito = textoWhatsApp({ ...st, precios, ratos, link: linkReservas() });
    $m("#cr-texto").value = escrito;
    $m("#cr-whatsapp").href = `https://wa.me/?text=${encodeURIComponent(escrito)}`;
  };
  const botones = (si) => ["#cr-compartir", "#cr-descargar", "#cr-copiar-texto"].forEach((b) => { $m(b).disabled = !si; });

  $m("#cr-copiar").onclick = copiarLinkReservas;
  $m("#cr-desde").onchange = (e) => { st.desde = e.target.value === "" ? null : Number(e.target.value); dibujar(); };
  $m("#cr-copiar-texto").onclick = async () => { await copiar($m("#cr-texto").value, m.nodo); toast("Texto copiado. Pegalo en WhatsApp."); };
  $m("#cr-lib-desde").onchange = (e) => { armarLiberado(Number(e.target.value)); dibujar(); };
  $m("#cr-lib-hasta").onchange = (e) => { st.liberado.hasta = Number(e.target.value); dibujar(); };
  // Anunciar que se liberó un turno es cosa del club: los jugadores no ven esa opción.
  esAdmin().catch(() => false).then((si) => { $m('#cr-modo [data-v="liberado"]').hidden = !si; });
  const marcar = (grupo, v) => m.nodo.querySelectorAll(`#cr-${grupo} [data-v]`).forEach((x) => x.setAttribute("aria-pressed", x.dataset.v === v));
  const alElegir = (grupo, hacer) => {
    $m(`#cr-${grupo}`).onclick = (e) => {
      const b = e.target.closest("[data-v]"); if (!b) return;
      marcar(grupo, b.dataset.v);
      hacer(b.dataset.v);
    };
  };
  alElegir("dia", (v) => { st.dia = v; cargarDia(); });
  alElegir("modo", (v) => { st.modo = v; if (st.horarios) { armarDesde(); dibujar(); } });
  const cambiarFondo = async (fondo, foto = st.foto) => {
    Object.assign(st, { fondo, foto });
    marcar("fondo", fondo);
    guardarFondo(st);
    const recursos = await prepararFlyer(fondoElegido());
    if (st.fondo === fondo && st.foto === foto) { st.recursos = recursos; dibujar(); }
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

  const blob = () => new Promise((ok) => lienzo.toBlob(ok, "image/png"));
  const nombre = () => `rincon-padel-reservas-${st.dia === "no" ? "" : `${fechaDe(st.dia)}-`}historia.png`;
  const descargar = async () => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(await blob()); a.download = nombre();
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    toast("Imagen descargada.");
  };
  $m("#cr-descargar").onclick = descargar;
  $m("#cr-compartir").onclick = async () => {
    const texto = `🎾 Reservá tu cancha en Rincón Pádel: ${linkReservas()}`;
    try {
      const archivo = new File([await blob()], nombre(), { type: "image/png" });
      if (navigator.canShare && navigator.canShare({ files: [archivo] })) { await navigator.share({ files: [archivo], text: texto }); return; }
    } catch (e) { if (e && e.name === "AbortError") return; }
    await descargar();
    await copiarLinkReservas();
  };
  $m('#cr-modo [data-v="liberado"]').hidden = true;
  cargarDia();
}

/** El fondo elegido (y la foto propia, ya encuadrada) queda guardado en este dispositivo. */
const CLAVE_FONDO = "rp-flyer-fondo";
function fondoGuardado() {
  try {
    const { fondo, foto } = JSON.parse(localStorage.getItem(CLAVE_FONDO)) || {};
    if (fondo === "cancha" || (fondo === "propia" && foto)) return { fondo, foto: foto || null };
  } catch { /* sin guardado: césped */ }
  return { fondo: "cesped", foto: null };
}
function guardarFondo({ fondo, foto }) {
  try { localStorage.setItem(CLAVE_FONDO, JSON.stringify({ fondo, foto })); } catch { /* sin lugar: vale solo por esta vez */ }
}
const comoTexto = (blob) => new Promise((ok, mal) => { const l = new FileReader(); l.onload = () => ok(l.result); l.onerror = () => mal(new Error("No se pudo leer la foto.")); l.readAsDataURL(blob); });

/** Botones de opción única; arranca elegido el indicado o el primero. */
const segmentado = (id, opciones, elegido = opciones[0][0]) =>
  `<div class="segmentado" id="cr-${id}">${opciones.map(([v, t]) => `<button type="button" data-v="${v}" aria-pressed="${v === elegido}">${t}</button>`).join("")}</div>`;

/** "8 a 2:30 hs": del primer inicio a la hora en que termina el último turno. */
function jornadaDe(reglas) {
  const r = { ...REGLAS_POR_DEFECTO, ...reglas };
  const largo = Math.max(90, ...(r.duraciones || []).map((d) => d.minutos));
  return `${horaCorta(horaAMinutos(r.primerInicio)).replace(" hs", "")} a ${horaCorta(horaAMinutos(r.ultimoInicio) + largo)}`;
}
