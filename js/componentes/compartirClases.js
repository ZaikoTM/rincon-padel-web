/**
 * "Compartir clases del día": flyer 9:16 con las clases ocupadas y los horarios que quedan libres, y el mismo aviso escrito.
 * Los libres salen de los huecos reales de la cancha (turnos, fijos, torneos y otras clases ya descontados).
 * Qué dice: padel/flyerHorariosClases.js. Cómo se dibuja: flyerHorariosClases.js.
 */
import { CLUB } from "../config.js";
import * as T from "../servicios/turnos.js";
import { listarProfes } from "../servicios/clases.js";
import { listarPreciosClases } from "../servicios/preciosClases.js";
import { hoyAR, sumarDias, minutosAHora } from "../padel/tiempo.js";
import { conTextosPropios, fechaLarga } from "../padel/flyerTurnos.js";
import { clasesOcupadas, iniciosSugeridos, preciosDelGrupo, textosClases, textoWhatsAppClases } from "../padel/flyerHorariosClases.js";
import { W, H, prepararFlyer } from "./flyerReservas.js";
import { dibujarFlyerHorariosClases } from "./flyerHorariosClases.js";
import { recortarFoto } from "./recortarFoto.js";
import { ESTILOS, segmentado, copiar, descargarLienzo, compartirLienzo, fondoGuardado, guardarFondo, comoTexto } from "./ventanaFlyer.js";
import { modal, toast } from "../ui.js";

const DIAS_VISIBLES = 14;
const DURACION = 60;
const CLAVE_FONDO = "rp-flyer-fondo"; // el mismo fondo que eligió para los turnos
const linkPagina = () => (CLUB.sitio ? `${CLUB.sitio}/clases` : `${location.origin}/clases.html`);

export function abrirCompartirClases({ fecha } = {}) {
  const hoy = hoyAR(), manana = sumarDias(hoy, 1);
  const dias = Array.from({ length: DIAS_VISIBLES }, (_, i) => sumarDias(hoy, i));
  const st = {
    fecha: dias.includes(fecha) ? fecha : hoy, modo: "ambas", cada: "hora", grupo: "adultos", destino: "whatsapp",
    libres: new Set(), stickerConTexto: true, titulo: "", frase: "", ...fondoGuardado(CLAVE_FONDO),
  };
  const nombreDia = (f) => (f === hoy ? "Hoy, " : f === manana ? "Mañana, " : "") + fechaLarga(f).toLowerCase();
  const m = modal({
    titulo: "Compartir clases del día",
    contenido: `${ESTILOS}<style>
      .cc-horas { display: grid; grid-template-columns: repeat(auto-fill, minmax(68px, 1fr)); gap: 6px; margin-top: 8px; }
      .cc-horas button { min-height: 40px; padding: 6px 4px; border-radius: 10px; border: 1px solid #333; background: transparent; color: #9a9a9a; font: inherit; font-weight: 700; cursor: pointer; }
      .cc-horas button[aria-pressed="true"] { background: var(--verde); border-color: var(--verde); color: #07120a; }
    </style><div class="form cr">
      <div class="campo" style="margin:0"><label for="cc-dia">Día</label>
        <select id="cc-dia">${dias.map((f) => `<option value="${f}" ${f === st.fecha ? "selected" : ""}>${nombreDia(f)}</option>`).join("")}</select></div>
      <div class="campo" style="margin:0"><label>Qué mostrar</label>
        ${segmentado("ver", [["ambas", "Ocupadas y libres"], ["ocupadas", "Solo ocupadas"], ["libres", "Solo libres"]])}</div>
      <div class="campo" style="margin:0" id="cc-campo-libres"><label>Horarios libres que ofrecés</label>
        ${segmentado("cada", [["hora", "Cada hora"], ["media", "Cada media hora"]])}
        <div class="cc-horas" id="cc-horas" role="group" aria-label="Horarios libres"></div>
        <small class="texto-suave" id="cc-ayuda">Tocá un horario para sacarlo o sumarlo.</small></div>
      <p class="cr-aviso" id="cc-aviso" role="status" style="margin:0"></p>
      <div class="cr-vista"><canvas id="cr-lienzo" width="${W}" height="${H}" role="img" aria-label="Vista previa de la imagen"></canvas></div>
      <div class="cr-botones">
        <button class="btn btn--primario" type="button" id="cr-compartir">📲 Compartir imagen</button>
        <button class="btn btn--secundario" type="button" id="cr-descargar">⬇ Descargar</button>
      </div>
      <div class="campo" style="margin:0"><label>Link para reservar</label>
        ${segmentado("destino", [["whatsapp", "WhatsApp del profe"], ["pagina", "Página de clases"]])}
        <div class="cr-link" style="margin-top:8px"><input readonly id="cc-link" aria-label="Link para reservar"><button class="btn btn--primario btn--chico" type="button" id="cr-copiar">Copiar</button></div>
        <small class="texto-suave">En Instagram: subí la imagen → sticker <b>Enlace</b> → pegá el link → poné el sticker sobre el recuadro blanco.</small></div>
      <div class="campo" style="margin:0"><label>Precios</label>
        ${segmentado("grupo", [["adultos", "Adultos"], ["ninos", "Niños"], ["no", "Sin precios"]])}</div>
      <div class="campo" style="margin:0"><label>Fondo</label>
        ${segmentado("fondo", [["cesped", "Césped verde"], ["cancha", "Mi cancha"], ["propia", "Otra foto"]], st.fondo)}
        <input type="file" id="cr-foto" accept="image/*,.heic,.heif" hidden></div>
      <details class="cr-textos"><summary>Cambiar título y frase</summary>
        <div class="campo"><label for="cr-titulo">Título (hasta 3 renglones)</label><textarea id="cr-titulo" rows="3" maxlength="60"></textarea></div>
        <div class="campo"><label for="cr-frase">Frase</label><input id="cr-frase" maxlength="45" placeholder="Ej.: ¡Quedan pocos lugares!"></div>
        <small class="texto-suave">Si los dejás vacíos, el título se arma solo.</small></details>
      <div class="campo" style="margin:0"><label>Recuadro para el enlace</label>
        ${segmentado("sticker", [["si", "Con “reservá acá!”"], ["no", "Vacío"]])}</div>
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
  const fondoElegido = () => (st.fondo === "propia" ? st.foto : st.fondo);
  const link = () => (st.destino === "whatsapp" && st.profe?.whatsapp
    ? `https://wa.me/${st.profe.whatsapp}?text=${encodeURIComponent("Hola! Quiero reservar una clase de pádel.")}` : linkPagina());

  function habilitar(si) {
    ["#cr-compartir", "#cr-descargar", "#cr-copiar-texto"].forEach((b) => { $m(b).disabled = !si; });
    if (!si) { $m("#cr-texto").value = ""; $m("#cr-whatsapp").removeAttribute("href"); }
  }

  let pedido = 0;
  async function cargarDia() {
    const yo = ++pedido;
    st.horarios = null; // que nada del día anterior quede mezclado con el nuevo
    $m("#cc-aviso").textContent = "";
    habilitar(false);
    try {
      const [recursos, horarios, ocupados, precios, profes] = await Promise.all([
        prepararFlyer(fondoElegido()),
        T.horariosDelDia(st.fecha, DURACION),
        T.ocupacionDia(st.fecha),
        st.precios || listarPreciosClases().catch(() => null),
        st.profes || listarProfes().catch(() => null),
      ]);
      if (yo !== pedido) return;
      Object.assign(st, { recursos, horarios, precios, profes, ocupadas: clasesOcupadas(ocupados), profe: profes?.find((p) => p.whatsapp) });
    } catch {
      // Sin horarios no se publica nada: un flyer que diga "completas" sería falso.
      if (yo === pedido) $m("#cc-aviso").textContent = "No pudimos traer los horarios. Revisá la conexión y volvé a elegir el día.";
      return;
    }
    $m('#cr-destino [data-v="whatsapp"]').disabled = !st.profe;
    if (!st.profe) { st.destino = "pagina"; marcar("destino", "pagina"); }
    if (!st.precios) toast("No pudimos traer los precios: el flyer sale sin ellos.", "error");
    sugerir();
  }
  const sugerir = () => { st.libres = new Set(iniciosSugeridos(st.horarios, st.cada)); pintarHoras(); dibujar(); };
  function pintarHoras() {
    const libres = st.horarios.filter((h) => h.libre);
    $m("#cc-horas").innerHTML = libres.map((h) => `<button type="button" data-inicio="${h.inicio}" aria-pressed="${st.libres.has(h.inicio)}">${minutosAHora(h.inicio)}</button>`).join("");
    $m("#cc-ayuda").textContent = libres.length ? "Tocá un horario para sacarlo o sumarlo." : "Ese día no quedan horarios libres para una clase.";
  }
  function dibujar() {
    if (!st.horarios) return;
    $m("#cc-campo-libres").hidden = st.modo === "ocupadas";
    $m("#cc-link").value = link();
    const textos = textosClases({ fecha: st.fecha, hoy, manana, modo: st.modo, ocupadas: st.ocupadas, libres: [...st.libres], quedan: st.horarios.some((h) => h.libre) });
    $m("#cr-titulo").placeholder = textos.titulo.join("\n");
    $m("#cc-aviso").textContent = textos.vacio;
    $m(".cr-vista").hidden = !!textos.vacio;
    habilitar(!textos.vacio);
    if (textos.vacio) return;
    const precios = preciosDelGrupo(st.precios, st.grupo);
    const finales = conTextosPropios(textos, st);
    dibujarFlyerHorariosClases(lienzo, st.recursos, finales, { stickerConTexto: st.stickerConTexto, precios });
    const escrito = textoWhatsAppClases(finales, { precios, frase: st.frase, link: link() });
    $m("#cr-texto").value = escrito;
    $m("#cr-whatsapp").href = `https://wa.me/?text=${encodeURIComponent(escrito)}`;
  }

  const marcar = (grupo, v) => m.nodo.querySelectorAll(`#cr-${grupo} [data-v]`).forEach((x) => x.setAttribute("aria-pressed", x.dataset.v === v));
  const alElegir = (grupo, hacer) => {
    $m(`#cr-${grupo}`).onclick = (e) => {
      const b = e.target.closest("[data-v]"); if (!b || b.disabled) return;
      marcar(grupo, b.dataset.v);
      hacer(b.dataset.v);
    };
  };
  $m("#cc-dia").onchange = (e) => { st.fecha = e.target.value; cargarDia(); };
  alElegir("ver", (v) => { st.modo = v; dibujar(); });
  alElegir("cada", (v) => { st.cada = v; if (st.horarios) sugerir(); });
  alElegir("grupo", (v) => { st.grupo = v; dibujar(); });
  alElegir("destino", (v) => { st.destino = v; dibujar(); });
  alElegir("sticker", (v) => { st.stickerConTexto = v === "si"; dibujar(); });
  $m("#cc-horas").onclick = (e) => {
    const b = e.target.closest("[data-inicio]"); if (!b) return;
    const inicio = Number(b.dataset.inicio);
    if (!st.libres.delete(inicio)) st.libres.add(inicio);
    b.setAttribute("aria-pressed", st.libres.has(inicio));
    dibujar();
  };
  const cambiarFondo = async (fondo, foto = st.foto) => {
    Object.assign(st, { fondo, foto });
    marcar("fondo", fondo);
    guardarFondo(CLAVE_FONDO, st);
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

  const copiarLink = async () => { await copiar(link(), m.nodo); toast("Link copiado. Pegalo en el sticker \"Enlace\" de tu historia."); };
  const nombre = () => `rincon-padel-clases-${st.fecha}-historia.png`;
  $m("#cr-copiar").onclick = copiarLink;
  $m("#cr-copiar-texto").onclick = async () => { await copiar($m("#cr-texto").value, m.nodo); toast("Texto copiado. Pegalo en WhatsApp."); };
  $m("#cr-descargar").onclick = () => descargarLienzo(lienzo, nombre());
  $m("#cr-compartir").onclick = async () => {
    const como = await compartirLienzo(lienzo, nombre(), `🎾 Reservá tu clase en Rincón Pádel: ${link()}`);
    if (como === "descargado") await copiarLink();
  };
  cargarDia();
}
