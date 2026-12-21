/**
 * Tarjetas para compartir (estilo flashcard) con el logo de Rincón Pádel:
 * invitación a inscribirse (con el flyer), cronograma del día, llave, zonas, inscriptos y campeones.
 * Formato historia de Instagram (1080×1920) o publicación (1080×1350).
 * Se dibujan en un <canvas>: se pueden compartir (WhatsApp, Instagram), descargar o imprimir.
 */
import { nombreLargo } from "../padel/categorias.js";
import { montarLayout } from "../nav.js";
import * as S from "../servicios/torneos.js";
import { resultadoTexto } from "../padel/resultados.js";
import { CLUB } from "../config.js";
import { rangoFechas, textoInvitacion } from "../componentes/tarjetaTorneo.js";
import { formatoPesos } from "../padel/tiempo.js";
import { fechaHoraTexto } from "../padel/mensajes.js";
import { $, escapar, toast, cargando } from "../ui.js";

montarLayout();
const raiz = $("#compartir");
const VERDE = "#5be33a";
const fmtDia = new Intl.DateTimeFormat("es-AR", { timeZone: "America/Argentina/Buenos_Aires", weekday: "long", day: "numeric", month: "long" });
const fmtHora = new Intl.DateTimeFormat("es-AR", { timeZone: "America/Argentina/Buenos_Aires", hour: "2-digit", minute: "2-digit", hour12: false });
/** Día de torneo (AR) de un partido: lo jugado antes de las 6 de la mañana cuenta para el día anterior. */
function diaClave(iso) {
  const local = new Date(new Date(iso).getTime() - 3 * 3600000);
  if (local.getUTCHours() < 6) local.setUTCDate(local.getUTCDate() - 1);
  return local.toISOString().slice(0, 10);
}

const st = { fase: "todas", apellidos: true, torneo: null, insc: [], zonas: [], partidos: [], tipo: "cronograma", categoria: "", dia: "", ronda: "todas", formato: "historia", fondo: "neon", titulo: "", pagina: 0, paginas: 1 };
const imagenes = {};

/** Foto de la cancha sin logo (el logo ya va en el flyer); si no está, usa la de siempre. */
const cargarFondoCancha = async () => (await cargarImagen("assets/fotos/cancha-flyer.webp")) || (await cargarImagen("assets/fotos/cancha-flyer.jpg")) || cargarImagen("assets/fotos/cancha-2.webp");
const cargarImagen = (src, cors = false) => new Promise((ok) => { if (!src) return ok(null); const i = new Image(); if (cors) i.crossOrigin = "anonymous"; i.onload = () => ok(i); i.onerror = () => ok(null); i.src = src; });
const TIPOS = [["flyer", "🖼️ Flyer del torneo"], ["invitacion", "📣 Invitación"], ["inscriptos", "👥 Parejas anotadas"], ["cronograma", "🕒 Horarios"], ["zonas", "📋 Zonas"], ["llave", "🏆 Llave"], ["resultados", "🎾 Resultados"], ["campeones", "🥇 Campeones"]];

(async function iniciar() {
  cargando(raiz);
  const q = new URLSearchParams(location.search);
  try {
    st.torneo = await S.obtenerTorneo(q.get("t") || "");
    if (!st.torneo) throw new Error("No encontramos ese torneo.");
    [st.insc, st.zonas, st.partidos] = await Promise.all([S.listarInscriptos(st.torneo.id), S.listarZonas(st.torneo.id), S.listarPartidos(st.torneo.id)]);
  } catch (e) {
    raiz.innerHTML = `<div class="tarjeta vacio">😕 ${escapar(e.message || "No pudimos cargar el torneo.")} <a href="torneos.html">Ver torneos</a></div>`;
    return;
  }
  [imagenes.logo, imagenes.foto, imagenes.flyer] = await Promise.all([cargarImagen("assets/logo.png"), cargarFondoCancha(), cargarImagen(st.torneo.afiche_url, true)]);
  try { await Promise.all(["900 60px Montserrat", "800 40px Montserrat", "700 30px Inter", "400 30px Inter"].map((f) => document.fonts.load(f))); } catch {}
  const cats = st.torneo.categorias;
  st.categoria = cats.includes(q.get("cat")) ? q.get("cat") : cats[0];
  st.tipo = TIPOS.some(([k]) => k === q.get("tipo")) ? q.get("tipo") : S.estadoInscripcion(st.torneo).abierta && !st.zonas.length ? "invitacion" : st.partidos.length ? "cronograma" : "inscriptos";
  const dias = diasConPartidos();
  st.dia = dias.find((d) => d >= hoy()) || dias[dias.length - 1] || "";
  armarUI();
})();

const hoy = () => new Date(Date.now() - 3 * 3600000).toISOString().slice(0, 10);
const pareja = (id) => st.insc.find((i) => i.id === id);
/** Apellido de "Apellido Nombre" (en toda la web los nombres van con el apellido primero). */
const apellido = (j) => String(j || "").trim().split(/\s+/)[0] || "";
/** En las tarjetas, por defecto solo los apellidos: "Piñero – Piñero". */
const nombre = (id) => {
  if (!id) return "A definir";
  const i = pareja(id);
  if (!i) return "Pareja";
  return st.apellidos ? `${apellido(i.jugador1)} – ${apellido(i.jugador2)}` : S.nombrePareja(i);
};
const lado = (p, k) => (p["pareja" + k] ? nombre(p["pareja" + k]) : S.lugarVacio(p, k));
function diasConPartidos() {
  return [...new Set(st.partidos.filter((p) => p.inicio && !p.bye).map((p) => diaClave(p.inicio)))].sort();
}
const rondasCat = () => S.rondasDeLlave(st.partidos, st.categoria);

/* ---------------- Controles ---------------- */
function armarUI() {
  const t = st.torneo;
  const dias = diasConPartidos();
  if (st.tipo !== "resultados" && !st.dia && dias.length) st.dia = dias.find((d) => d >= hoy()) || dias[dias.length - 1];
  const etDia = (d) => fmtDia.format(new Date(d + "T15:00:00Z"));
  raiz.innerHTML = `
    <div class="compartir">
      <div class="compartir__previa"><canvas id="lienzo" aria-label="Vista previa de la tarjeta"></canvas>
        <div class="compartir__paginas" id="paginas" hidden><button class="btn btn--fantasma btn--chico" id="pag-ant">←</button><span id="pag-txt"></span><button class="btn btn--fantasma btn--chico" id="pag-sig">→</button></div>
      </div>
      <form class="tarjeta form compartir__opciones" id="f-comp" onsubmit="return false">
        <div class="campo"><label class="paso-et"><span>1</span>¿Qué querés compartir?</label><div class="tipos-comp" id="c-tipo">
          ${TIPOS.map(([k, v]) => `<button type="button" data-v="${k}" aria-pressed="${k === st.tipo}">${v}</button>`).join("")}</div></div>
        <div class="fila-2">
          <div class="campo" id="w-cat"><label>Categoría</label><select id="c-cat">${st.tipo === "cronograma" || st.tipo === "resultados" ? `<option value="">Todas</option>` : ""}${t.categorias.map((c) => `<option ${c === st.categoria ? "selected" : ""}>${escapar(c)}</option>`).join("")}</select></div>
          <div class="campo" id="w-dia"><label>Día</label><select id="c-dia">${st.tipo === "resultados" && dias.length ? `<option value="" ${!st.dia ? "selected" : ""}>Todos los días</option>` : ""}${dias.length ? dias.map((d) => `<option value="${d}" ${d === st.dia ? "selected" : ""}>${escapar(etDia(d))}</option>`).join("") : `<option value="">Sin horarios cargados</option>`}</select></div>
          <div class="campo" id="w-fase"><label>Partidos</label><select id="c-fase">${[["todas", "Zonas y llave final"], ["zona", "Solo zonas"], ["llave", "Solo llave final"]].map(([k, v]) => `<option value="${k}" ${st.fase === k ? "selected" : ""}>${v}</option>`).join("")}</select></div>
          <div class="campo" id="w-ronda"><label>Ronda</label><select id="c-ronda"><option value="todas">Toda la llave</option>${rondasCat().map((r, i) => `<option value="${i}" ${String(i) === st.ronda ? "selected" : ""}>${escapar(r.nombre)}</option>`).join("")}</select></div>
        </div>
        <div class="fila-2">
          <div class="campo"><label class="paso-et"><span>2</span>Formato</label><div class="segmentado" id="c-formato"><button type="button" data-v="historia" aria-pressed="${st.formato === "historia"}">Historia 9:16</button><button type="button" data-v="post" aria-pressed="${st.formato === "post"}">Publicación 4:5</button></div></div>
          <div class="campo"><label class="paso-et"><span>3</span>Fondo</label><div class="segmentado" id="c-fondo">${[["neon", "Negro"], ["foto", "Cancha"], ["verde", "Verde"]].map(([k, v]) => `<button type="button" data-v="${k}" aria-pressed="${k === st.fondo}">${v}</button>`).join("")}</div></div>
        </div>
        <label style="display:flex;gap:8px;align-items:center"><input type="checkbox" id="c-apellidos" ${st.apellidos ? "checked" : ""}> Mostrar solo los apellidos de los jugadores</label>
        <div class="campo"><label for="c-titulo">Texto destacado <span class="texto-suave">(opcional)</span></label><input id="c-titulo" maxlength="60" placeholder="${st.tipo === "invitacion" ? "Ej. ¡Quedan pocos lugares!" : "Ej. ¡Arranca el torneo!"}" value="${escapar(st.titulo)}"></div>
        <div class="compartir__acciones">
          <button type="button" class="btn btn--primario btn--bloque" id="b-compartir">📤 Compartir (Instagram, WhatsApp…)</button>
          <button type="button" class="btn btn--wsp" id="b-wa">WhatsApp</button>
          <button type="button" class="btn btn--secundario" id="b-descargar">⬇ Descargar</button>
          <button type="button" class="btn btn--fantasma" id="b-imprimir">🖨 Imprimir</button>
        </div>
        <p class="texto-suave" style="margin:0;font-size:.8rem">Para subirla a tu historia: tocá <b>Compartir</b> y elegí Instagram → Historia. En la compu, descargala y subila desde el celular.</p>
      </form>
    </div>`;
  const seg = (id, campo, rearmar = false) => ($(id).onclick = (e) => {
    const b = e.target.closest("[data-v]");
    if (!b) return;
    st[campo] = b.dataset.v;
    st.pagina = 0;
    if (rearmar) {
      if (campo === "tipo" && st.tipo !== "cronograma" && st.tipo !== "resultados" && !st.categoria) st.categoria = st.torneo.categorias[0];
      return armarUI();
    }
    $(id).querySelectorAll("[data-v]").forEach((x) => x.setAttribute("aria-pressed", x === b));
    dibujar();
  });
  seg("#c-tipo", "tipo", true);
  seg("#c-formato", "formato");
  seg("#c-fondo", "fondo");
  $("#c-cat").onchange = (e) => { st.categoria = e.target.value; st.ronda = "todas"; st.pagina = 0; armarUI(); };
  $("#c-dia").onchange = (e) => { st.dia = e.target.value; st.pagina = 0; dibujar(); };
  $("#c-fase").onchange = (e) => { st.fase = e.target.value; st.pagina = 0; dibujar(); };
  $("#c-ronda").onchange = (e) => { st.ronda = e.target.value; st.pagina = 0; dibujar(); };
  $("#c-titulo").oninput = (e) => { st.titulo = e.target.value; dibujar(); };
  $("#c-apellidos").onchange = (e) => { st.apellidos = e.target.checked; dibujar(); };
  $("#w-dia").hidden = !["cronograma", "resultados"].includes(st.tipo) || !dias.length;
  $("#w-fase").hidden = !["cronograma", "resultados"].includes(st.tipo);
  $("#w-cat").hidden = st.tipo === "invitacion" || st.tipo === "flyer";
  $("#w-ronda").hidden = st.tipo !== "llave";
  $("#pag-ant").onclick = () => { st.pagina = Math.max(0, st.pagina - 1); dibujar(); };
  $("#pag-sig").onclick = () => { st.pagina = Math.min(st.paginas - 1, st.pagina + 1); dibujar(); };
  $("#b-descargar").onclick = descargar;
  $("#b-compartir").onclick = () => compartir();
  $("#b-wa").onclick = () => compartir(true);
  $("#b-imprimir").onclick = imprimir;
  dibujar();
}

/* ---------------- Dibujo ---------------- */
function rr(c, x, y, w, h, r) {
  c.beginPath();
  c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r);
  c.closePath();
}
function recortar(c, txt, ancho) {
  txt = String(txt ?? "");
  if (c.measureText(txt).width <= ancho) return txt;
  while (txt.length > 1 && c.measureText(txt + "…").width > ancho) txt = txt.slice(0, -1);
  return txt + "…";
}
function lineas(c, txt, ancho, max) {
  const palabras = String(txt).split(" ");
  const out = [];
  let l = "";
  for (const p of palabras) {
    const prueba = l ? l + " " + p : p;
    if (c.measureText(prueba).width > ancho && l) { out.push(l); l = p; } else l = prueba;
  }
  if (l) out.push(l);
  if (out.length > max) { out.length = max; out[max - 1] = recortar(c, out[max - 1] + "…", ancho); }
  return out;
}
const F = (peso, px, fam = "Inter") => `${peso} ${px}px ${fam === "M" ? "Montserrat" : "Inter"}, system-ui, sans-serif`;

/** Cada contenido es una lista de bloques {alto, dibujar(c, x, y, ancho)} que se reparten en páginas. */
function bloques() {
  const t = st.torneo;
  const B = [];
  const titulo = (txt) => B.push({ alto: 64, dibujar(c, x, y, w) { c.fillStyle = VERDE; c.font = F(800, 30, "M"); c.fillText(txt.toUpperCase(), x, y + 42); c.fillStyle = "rgba(91,227,58,.35)"; c.fillRect(x, y + 56, w, 2); } });
  const partido = (p, arriba) => B.push({
    alto: 150,
    dibujar(c, x, y, w) {
      rr(c, x, y, w, 136, 22); c.fillStyle = "rgba(20,22,20,.92)"; c.fill(); c.strokeStyle = p.en_vivo ? "#ff4d4d" : "rgba(255,255,255,.10)"; c.lineWidth = 2; c.stroke();
      c.fillStyle = p.en_vivo ? "#ff4d4d" : VERDE; c.font = F(700, 24);
      c.fillText(recortar(c, p.en_vivo ? `● EN VIVO ${p.marcador_vivo || ""}` : arriba, w - 48), x + 24, y + 36);
      const sets = p.sets || [];
      [1, 2].forEach((k) => {
        const gano = p.ganador && p.ganador === p["pareja" + k];
        const yy = y + 36 + k * 42;
        c.font = F(gano ? 700 : 400, 30);
        c.fillStyle = p["pareja" + k] ? (gano ? VERDE : "#f2f2f2") : "#8a8a8a";
        const anchoSets = sets.length * 46;
        c.fillText(recortar(c, lado(p, k), w - 60 - anchoSets), x + 24, yy);
        sets.forEach((s, i) => {
          const sx = x + w - 24 - (sets.length - i) * 46;
          c.fillStyle = s[k - 1] > s[2 - k] ? (gano ? "rgba(91,227,58,.22)" : "rgba(255,255,255,.12)") : "rgba(255,255,255,.05)";
          rr(c, sx, yy - 28, 40, 38, 8); c.fill();
          c.fillStyle = s[k - 1] > s[2 - k] ? (gano ? VERDE : "#fff") : "#888"; c.font = F(700, 24); c.textAlign = "center"; c.fillText(String(s[k - 1]), sx + 20, yy - 1); c.textAlign = "left";
        });
      });
    },
  });

  if (st.tipo === "cronograma") {
    const ps = st.partidos.filter((p) => p.inicio && !p.bye && diaClave(p.inicio) === st.dia && (!st.categoria || p.categoria === st.categoria) && (st.fase === "todas" || p.fase === st.fase)).sort((a, b) => (a.inicio > b.inicio ? 1 : -1));
    for (const p of ps) {
      B.push({
        alto: 150,
        dibujar(c, x, y, w) {
          rr(c, x, y, w, 136, 22); c.fillStyle = "rgba(20,22,20,.92)"; c.fill(); c.strokeStyle = "rgba(255,255,255,.10)"; c.lineWidth = 2; c.stroke();
          rr(c, x, y, 190, 136, 22); c.fillStyle = "rgba(91,227,58,.14)"; c.fill();
          c.fillStyle = VERDE; c.font = F(900, 50, "M"); c.textAlign = "center"; c.fillText(fmtHora.format(new Date(p.inicio)), x + 95, y + (p.sets ? 72 : 84));
          if (p.sets) { c.fillStyle = "#d8d8d8"; c.font = F(700, 22); c.fillText(recortar(c, resultadoTexto(p.sets), 170), x + 95, y + 110); }
          c.textAlign = "left";
          c.fillStyle = "#9a9a9a"; c.font = F(700, 22); c.fillText(recortar(c, `${p.categoria} · ${S.etapaPartido(p, st.zonas)}`.toUpperCase(), w - 250), x + 222, y + 34);
          [1, 2].forEach((k) => {
            const gano = p.ganador && p.ganador === p["pareja" + k];
            c.font = F(gano ? 700 : 500, 29); c.fillStyle = gano ? VERDE : "#f2f2f2";
            c.fillText(recortar(c, (k === 2 ? "vs " : "") + lado(p, k) + (gano ? "  ✓" : ""), w - 250), x + 222, y + 34 + k * 40);
          });
        },
      });
    }
    if (!ps.length) B.push(vacio("Todavía no hay partidos con horario para ese día."));
  } else if (st.tipo === "resultados") {
    const ps = st.partidos.filter((p) => p.sets && p.sets.length && !p.bye && (!st.categoria || p.categoria === st.categoria) && (st.fase === "todas" || p.fase === st.fase) && (!st.dia || (p.inicio && diaClave(p.inicio) === st.dia)))
      .sort((a, b) => ((a.inicio || "") < (b.inicio || "") ? 1 : -1));
    for (const p of ps) partido(p, `${st.categoria ? "" : p.categoria + " · "}${S.etapaPartido(p, st.zonas)}${p.inicio ? " · " + fmtHora.format(new Date(p.inicio)) : ""}`);
    if (!ps.length) B.push(vacio("Todavía no hay resultados cargados con esos filtros."));
  } else if (st.tipo === "llave") {
    const rondas = rondasCat();
    const elegidas = st.ronda === "todas" ? rondas : rondas.filter((_, i) => String(i) === st.ronda);
    for (const r of elegidas) {
      const ps = r.partidos.filter((p) => !p.bye);
      if (!ps.length) continue;
      if (elegidas.length > 1 || st.ronda !== "todas") titulo(r.nombre);
      for (const p of ps) partido(p, p.inicio ? `${r.nombre} · ${fmtDia.format(new Date(p.inicio)).split(",")[0]} ${fmtHora.format(new Date(p.inicio))}` : r.nombre);
    }
    if (!rondas.length) B.push(vacio("La llave de esta categoría todavía no está armada."));
  } else if (st.tipo === "zonas") {
    const tablas = S.tablasDeZonas(st.zonas.filter((z) => z.categoria === st.categoria), st.partidos);
    for (const { zona, tabla, clasifican, terminada } of tablas) {
      const alto = 84 + tabla.length * 52 + 16;
      B.push({
        alto: alto + 18,
        dibujar(c, x, y, w) {
          rr(c, x, y, w, alto, 22); c.fillStyle = "rgba(20,22,20,.92)"; c.fill(); c.strokeStyle = "rgba(255,255,255,.10)"; c.lineWidth = 2; c.stroke();
          c.fillStyle = VERDE; c.font = F(800, 32, "M"); c.fillText(zona.nombre.toUpperCase(), x + 26, y + 54);
          tabla.forEach((f, i) => {
            const yy = y + 84 + i * 52 + 34;
            const pasa = terminada && f.posicion <= clasifican;
            c.fillStyle = pasa ? VERDE : "#8a8a8a"; c.font = F(800, 28, "M"); c.fillText(`${f.posicion}`, x + 26, yy);
            c.fillStyle = pasa ? VERDE : "#f2f2f2"; c.font = F(pasa ? 700 : 400, 28); c.fillText(recortar(c, nombre(f.pareja), w - 200), x + 70, yy);
            if (f.pj) { c.fillStyle = "#9a9a9a"; c.font = F(700, 22); c.textAlign = "right"; c.fillText(`${f.pg}/${f.pj} PG`, x + w - 26, yy); c.textAlign = "left"; }
          });
        },
      });
    }
    if (!tablas.length) B.push(vacio("Las zonas de esta categoría todavía no están armadas."));
  } else if (st.tipo === "inscriptos") {
    const lista = st.insc.filter((i) => i.categoria === st.categoria);
    lista.forEach((i, n) => B.push({
      alto: 76,
      dibujar(c, x, y, w) {
        rr(c, x, y, w, 64, 16); c.fillStyle = "rgba(20,22,20,.9)"; c.fill();
        c.fillStyle = VERDE; c.font = F(800, 26, "M"); c.fillText(String(n + 1).padStart(2, "0"), x + 22, y + 42);
        c.fillStyle = "#f2f2f2"; c.font = F(600, 28); c.fillText(recortar(c, st.apellidos ? nombre(i.id) : `${i.jugador1} y ${i.jugador2}`, w - 110), x + 80, y + 42);
      },
    }));
    if (!lista.length) B.push(vacio("Todavía no hay parejas inscriptas en esta categoría."));
  } else if (st.tipo === "campeones") {
    const rondas = rondasCat();
    const final = rondas.length ? rondas[rondas.length - 1].partidos[0] : null;
    if (final?.ganador) {
      const sub = final.pareja1 === final.ganador ? final.pareja2 : final.pareja1;
      B.push({
        alto: 620,
        dibujar(c, x, y, w) {
          const g = c.createRadialGradient(x + w / 2, y + 120, 20, x + w / 2, y + 160, 480);
          g.addColorStop(0, "rgba(91,227,58,.35)"); g.addColorStop(1, "rgba(91,227,58,0)");
          c.fillStyle = g; c.fillRect(x, y, w, 600);
          c.textAlign = "center"; c.font = "190px serif"; c.fillText("🏆", x + w / 2, y + 220);
          c.fillStyle = VERDE; c.font = F(900, 56, "M"); c.fillText("CAMPEONES", x + w / 2, y + 320);
          c.fillStyle = "#fff"; c.font = F(800, 44, "M");
          const p = pareja(final.ganador);
          lineas(c, p ? `${p.jugador1} y ${p.jugador2}` : nombre(final.ganador), w - 60, 3).forEach((l, i) => c.fillText(l, x + w / 2, y + 395 + i * 56));
          c.fillStyle = "#9a9a9a"; c.font = F(400, 28);
          c.fillText(recortar(c, `Final: ${resultadoTexto(final.sets)} · Subcampeones: ${nombre(sub)}`, w - 40), x + w / 2, y + 590);
          c.textAlign = "left";
        },
      });
    } else B.push(vacio("La final de esta categoría todavía no se jugó."));
  }
  return B;
}
const vacio = (txt) => ({ alto: 220, dibujar(c, x, y, w) { rr(c, x, y, w, 200, 22); c.fillStyle = "rgba(20,22,20,.9)"; c.fill(); c.fillStyle = "#bdbdbd"; c.font = F(600, 32); c.textAlign = "center"; lineas(c, txt, w - 80, 3).forEach((l, i) => c.fillText(l, x + w / 2, y + 90 + i * 42)); c.textAlign = "left"; } });

function subtitulo() {
  const t = st.torneo;
  const cat = st.categoria ? `Categoría ${st.categoria}` : "Todas las categorías";
  if (st.tipo === "invitacion") return { tag: "INSCRIPCIONES ABIERTAS", sub: rangoFechas(t) };
  if (st.tipo === "cronograma") return { tag: st.fase === "llave" ? "HORARIOS · LLAVE FINAL" : st.fase === "zona" ? "HORARIOS · ZONAS" : "HORARIOS", sub: `${st.dia ? fmtDia.format(new Date(st.dia + "T15:00:00Z")) : ""} · ${cat}` };
  if (st.tipo === "llave") { const r = rondasCat()[Number(st.ronda)]; return { tag: "LLAVE", sub: `${cat}${st.ronda !== "todas" && r ? " · " + r.nombre : ""}` }; }
  if (st.tipo === "zonas") return { tag: "ZONAS", sub: cat };
  if (st.tipo === "resultados") return { tag: "RESULTADOS", sub: `${st.dia ? fmtDia.format(new Date(st.dia + "T15:00:00Z")) + " · " : ""}${cat}` };
  if (st.tipo === "inscriptos") return { tag: "INSCRIPTOS", sub: `${cat} · ${st.insc.filter((i) => i.categoria === st.categoria).length} parejas` };
  return { tag: "CAMPEONES", sub: cat };
}

function dibujar() {
  const W = 1080, H = st.formato === "historia" ? 1920 : 1350;
  const lienzo = $("#lienzo");
  lienzo.width = W; lienzo.height = H;
  const c = lienzo.getContext("2d");
  c.textBaseline = "alphabetic";
  // Fondo
  c.fillStyle = st.fondo === "verde" ? "#0b2a07" : "#070807"; c.fillRect(0, 0, W, H);
  if (st.fondo === "foto" && imagenes.foto) {
    const im = imagenes.foto, esc = Math.max(W / im.width, H / im.height);
    c.drawImage(im, (W - im.width * esc) / 2, (H - im.height * esc) / 2, im.width * esc, im.height * esc);
    c.fillStyle = "rgba(0,0,0,.74)"; c.fillRect(0, 0, W, H);
  }
  const glow = c.createRadialGradient(W * 0.15, 80, 10, W * 0.15, 80, W * 0.9);
  glow.addColorStop(0, st.fondo === "verde" ? "rgba(91,227,58,.45)" : "rgba(91,227,58,.28)"); glow.addColorStop(1, "rgba(91,227,58,0)");
  c.fillStyle = glow; c.fillRect(0, 0, W, H);
  c.strokeStyle = "rgba(91,227,58,.10)"; c.lineWidth = 3; // líneas de cancha de fondo
  c.strokeRect(40, H * 0.55, W - 80, H * 0.6);
  c.beginPath(); c.moveTo(W / 2, H * 0.55); c.lineTo(W / 2, H); c.stroke();

  const M = 70;
  // Encabezado: logo + marca
  if (imagenes.logo) c.drawImage(imagenes.logo, M, M, 130, 130);
  c.font = F(900, 54, "M"); c.fillStyle = "#fff"; c.fillText("RINCÓN", M + 156, M + 66);
  const anchoR = c.measureText("RINCÓN ").width;
  c.fillStyle = VERDE; c.fillText("PÁDEL", M + 156 + anchoR, M + 66);
  c.fillStyle = "#a8a8a8"; c.font = F(600, 26); c.fillText("Villaguay · @rinconpadel.vg", M + 158, M + 108);

  if (st.tipo === "flyer" && imagenes.flyer) {
    dibujarFlyer(c, W, H, M);
    st.paginas = 1; st.pagina = 0;
    $("#paginas").hidden = true;
    return;
  }
  if (st.tipo === "invitacion" || st.tipo === "flyer") {
    dibujarInvitacion(c, W, H, M);
    st.paginas = 1; st.pagina = 0;
    $("#paginas").hidden = true;
    return;
  }

  // Título
  const { tag, sub } = subtitulo();
  let y = M + 200;
  c.font = F(800, 26, "M");
  const anchoTag = c.measureText(tag).width + 44;
  rr(c, M, y, anchoTag, 52, 26); c.fillStyle = VERDE; c.fill();
  c.fillStyle = "#061003"; c.fillText(tag, M + 22, y + 36);
  y += 80;
  c.fillStyle = "#fff"; c.font = F(900, st.formato === "historia" ? 76 : 64, "M");
  const lin = lineas(c, st.torneo.nombre.toUpperCase(), W - 2 * M, 2);
  lin.forEach((l, i) => c.fillText(l, M, y + 70 + i * (st.formato === "historia" ? 84 : 72)));
  y += 70 + (lin.length - 1) * (st.formato === "historia" ? 84 : 72) + 22;
  c.fillStyle = "#cfcfcf"; c.font = F(600, 32); c.fillText(recortar(c, sub.charAt(0).toUpperCase() + sub.slice(1), W - 2 * M), M, y + 30);
  y += 56;
  if (st.titulo.trim()) {
    c.fillStyle = VERDE; c.font = F(800, 38, "M");
    lineas(c, st.titulo.trim(), W - 2 * M, 2).forEach((l, i) => c.fillText(l, M, y + 44 + i * 46));
    y += 44 + (st.titulo.length > 30 ? 46 : 0) + 10;
  }
  y += 24;

  // Contenido paginado (si no entra, se achica hasta 80 % y después se pasa a otra página)
  const pie = 140;
  const disponible = H - pie - y;
  const B = bloques();
  const total = B.reduce((s, b) => s + b.alto, 0);
  let escala = total > disponible ? Math.max(0.8, disponible / total) : 1;
  const paginas = [[]];
  let usado = 0;
  for (const b of B) {
    if (usado + b.alto * escala > disponible && paginas[paginas.length - 1].length) { paginas.push([]); usado = 0; }
    paginas[paginas.length - 1].push(b);
    usado += b.alto * escala;
  }
  st.paginas = paginas.length;
  st.pagina = Math.min(st.pagina, st.paginas - 1);
  c.save();
  c.translate(M, y);
  c.scale(escala, escala);
  let yy = 0;
  for (const b of paginas[st.pagina]) { b.dibujar(c, 0, yy, (W - 2 * M) / escala); yy += b.alto; }
  c.restore();

  // Pie
  c.fillStyle = "rgba(91,227,58,.5)"; c.fillRect(M, H - pie + 20, W - 2 * M, 2);
  c.fillStyle = "#fff"; c.font = F(700, 28); c.fillText("Reservá tu turno en", M, H - pie + 70);
  c.fillStyle = VERDE; c.font = F(800, 32, "M"); c.fillText(CLUB.sitio ? CLUB.sitio.replace(/^https?:\/\//, "") : "rinconpadel.com.ar", M, H - pie + 110);
  c.fillStyle = "#a8a8a8"; c.font = F(600, 26); c.textAlign = "right";
  c.fillText(st.paginas > 1 ? `${st.pagina + 1}/${st.paginas}` : CLUB.direccion || "", W - M, H - pie + 110);
  c.textAlign = "left";

  const pg = $("#paginas");
  pg.hidden = st.paginas < 2;
  $("#pag-txt").textContent = `Página ${st.pagina + 1} de ${st.paginas}`;
}

/** El flyer del torneo tal cual, lo más grande posible, con el marco y el logo del club. */
function dibujarFlyer(c, W, H, M) {
  const fly = imagenes.flyer;
  const top = M + 170, pie = 150;
  const altoMax = H - top - pie, anchoMax = W - 2 * M;
  const esc = Math.min(anchoMax / fly.width, altoMax / fly.height);
  const w = fly.width * esc, h = fly.height * esc, x = (W - w) / 2, y = top + (altoMax - h) / 2;
  c.save(); c.shadowColor = "rgba(91,227,58,.55)"; c.shadowBlur = 40;
  rr(c, x - 8, y - 8, w + 16, h + 16, 30); c.fillStyle = VERDE; c.fill(); c.restore();
  c.save(); rr(c, x, y, w, h, 24); c.clip(); c.drawImage(fly, x, y, w, h); c.restore();
  c.fillStyle = "rgba(91,227,58,.5)"; c.fillRect(M, H - pie + 20, W - 2 * M, 2);
  c.fillStyle = "#fff"; c.font = F(700, 28); c.fillText("Info e inscripción en", M, H - pie + 70);
  c.fillStyle = VERDE; c.font = F(800, 32, "M"); c.fillText(CLUB.sitio ? CLUB.sitio.replace(/^https?:\/\//, "") : "rinconpadel.com.ar", M, H - pie + 110);
}

/** Tarjeta "¡Anotate!": el flyer del torneo bien grande + datos y dónde inscribirse. */
function dibujarInvitacion(c, W, H, M) {
  const t = st.torneo;
  const historia = H > 1500;
  const fly = imagenes.flyer;
  let y = M + 175;
  if (fly) {
    // Reserva lugar para píldora, ¡ANOTATE!, datos, categorías y botón de abajo.
    const filasDatos = 1 + (t.precio_inscripcion ? 1 : 0) + (t.cierre_inscripcion ? 1 : 0);
    const reserva = 80 + (historia ? 140 : 116) + filasDatos * 58 + (historia ? 170 : 0) + 200 + (st.titulo.trim() ? 50 : 0);
    const altoMax = Math.max(260, H - y - reserva);
    const anchoMax = W - 2 * M;
    const esc = Math.min(anchoMax / fly.width, altoMax / fly.height);
    const w = fly.width * esc, h = fly.height * esc, x = (W - w) / 2;
    c.save();
    c.shadowColor = "rgba(91,227,58,.55)"; c.shadowBlur = 50;
    rr(c, x, y, w, h, 28); c.fillStyle = "#000"; c.fill();
    c.restore();
    c.save(); rr(c, x, y, w, h, 28); c.clip(); c.drawImage(fly, x, y, w, h); c.restore();
    c.strokeStyle = "rgba(91,227,58,.8)"; c.lineWidth = 4; rr(c, x, y, w, h, 28); c.stroke();
    y += h + 50;
  } else {
    c.fillStyle = "#fff"; c.font = F(900, historia ? 96 : 80, "M");
    const lin = lineas(c, t.nombre.toUpperCase(), W - 2 * M, 4);
    lin.forEach((l, i) => c.fillText(l, M, y + 100 + i * (historia ? 104 : 88)));
    y += 100 + lin.length * (historia ? 104 : 88) + 20;
    c.font = "160px serif"; c.fillText("🏆", W - M - 170, y + 40);
  }
  // Píldora
  c.font = F(800, 26, "M");
  const tag = "INSCRIPCIONES ABIERTAS";
  const anchoTag = c.measureText(tag).width + 48;
  rr(c, M, y, anchoTag, 54, 27); c.fillStyle = VERDE; c.fill();
  c.fillStyle = "#061003"; c.fillText(tag, M + 24, y + 37);
  y += 54 + 26;
  // ¡ANOTATE!
  c.fillStyle = "#fff"; c.font = F(900, historia ? 118 : 96, "M");
  c.fillText("¡ANOTATE!", M, y + (historia ? 100 : 82));
  if (st.titulo.trim()) { c.fillStyle = VERDE; c.font = F(800, 36, "M"); c.fillText(recortar(c, st.titulo.trim(), W - 2 * M), M, y + (historia ? 150 : 128)); y += 50; }
  y += historia ? 140 : 116;
  // Datos
  const datos = [
    ["📅", rangoFechas(t)],
    ...(t.precio_inscripcion ? [["💵", `Inscripción ${formatoPesos(t.precio_inscripcion)} por jugador`]] : []),
    ...(t.cierre_inscripcion ? [["⏳", `Cierra el ${fechaHoraTexto(t.cierre_inscripcion)}`]] : []),
  ];
  for (const [ico, txt] of datos) {
    c.font = "38px serif"; c.fillText(ico, M, y + 38);
    c.fillStyle = "#eaeaea"; c.font = F(700, 36); c.fillText(recortar(c, txt.charAt(0).toUpperCase() + txt.slice(1), W - 2 * M - 70), M + 66, y + 38);
    y += 58;
  }
  // Pie con CTA
  const pie = 170;
  const yb = H - pie - 10;
  // Categorías como fichas grandes (ocupan el espacio libre cuando no hay flyer).
  const cats = (t.categorias || []).map(nombreLargo);
  const altoCat = fly ? 56 : 76;
  if (cats.length && y + (fly ? 54 : 90) + altoCat <= yb - 20) {
    y += fly ? 14 : 40;
    const alto = altoCat, sep = 14;
    c.font = F(800, fly ? 24 : 28, "M"); c.fillStyle = "rgba(255,255,255,.55)";
    c.fillText("CATEGORÍAS", M, y + 24); y += fly ? 40 : 50;
    c.font = F(800, fly ? 28 : 34, "M");
    let x = M;
    for (const nom of cats) {
      const w = c.measureText(nom).width + (fly ? 44 : 56);
      if (x + w > W - M) { x = M; y += alto + sep; }
      if (y + alto > yb - 20) break;
      rr(c, x, y, w, alto, alto / 2);
      c.fillStyle = "rgba(91,227,58,.14)"; c.fill();
      c.strokeStyle = "rgba(91,227,58,.9)"; c.lineWidth = 3; c.stroke();
      c.fillStyle = "#e9ffe2"; c.fillText(nom, x + (fly ? 22 : 28), y + alto / 2 + (fly ? 10 : 12));
      x += w + sep;
    }
    y += alto;
    if (!fly && t.limite_parejas && y + 120 < yb) {
      c.fillStyle = VERDE; c.font = F(900, 44, "M");
      c.fillText(`¡CUPO LIMITADO: ${t.limite_parejas} PAREJAS!`.slice(0, 40), M, y + 90);
      y += 110;
    }
  }
  // Sin flyer: cancha de pádel en neón para llenar el espacio libre.
  if (!fly && yb - y > 300) dibujarCanchaNeon(c, M, y + 50, W - 2 * M, yb - y - 100);
  rr(c, M, yb, W - 2 * M, 130, 30);
  const g = c.createLinearGradient(M, yb, W - M, yb);
  g.addColorStop(0, "#6dff47"); g.addColorStop(1, "#38b51f");
  c.fillStyle = g; c.fill();
  c.fillStyle = "#061003"; c.font = F(900, 38, "M"); c.textAlign = "center";
  c.fillText("INSCRIBITE EN LA WEB", W / 2, yb + 56);
  c.font = F(700, 30);
  c.fillText(`${(CLUB.sitio || "rinconpadel.com.ar").replace(/^https?:\/\//, "")} → Torneos`, W / 2, yb + 100);
  c.textAlign = "left";
}

/** Cancha de pádel vista en perspectiva, con líneas en neón y una pelota. */
function dibujarCanchaNeon(c, x, y, w, h) {
  const alto = Math.min(h, w * 1.05);
  const y0 = y + (h - alto) / 2;
  const arriba = w * 0.56, abajo = w;
  const cx = x + w / 2;
  const P = (fx, fy) => { // fx -1..1 (ancho), fy 0..1 (fondo → frente)
    const ancho = arriba + (abajo - arriba) * fy;
    return [cx + (fx * ancho) / 2, y0 + fy * alto];
  };
  c.save();
  // Piso
  c.beginPath(); [P(-1, 0), P(1, 0), P(1, 1), P(-1, 1)].forEach(([px, py], i) => (i ? c.lineTo(px, py) : c.moveTo(px, py))); c.closePath();
  const g = c.createLinearGradient(0, y0, 0, y0 + alto);
  g.addColorStop(0, "rgba(91,227,58,.05)"); g.addColorStop(1, "rgba(91,227,58,.16)");
  c.fillStyle = g; c.fill();
  c.shadowColor = "rgba(91,227,58,.9)"; c.shadowBlur = 24;
  c.strokeStyle = "rgba(124,255,90,.95)"; c.lineWidth = 5; c.stroke();
  const linea = (a, b) => { c.beginPath(); c.moveTo(...a); c.lineTo(...b); c.stroke(); };
  c.lineWidth = 4;
  // Líneas de saque y central
  linea(P(-1, 0.2), P(1, 0.2)); linea(P(-1, 0.8), P(1, 0.8));
  linea(P(0, 0.2), P(0, 0.8));
  // Red
  c.strokeStyle = "#ffffff"; c.lineWidth = 6; c.shadowColor = "rgba(255,255,255,.7)";
  const [rx1, ry] = P(-1.04, 0.5), [rx2] = P(1.04, 0.5);
  linea([rx1, ry], [rx2, ry]);
  c.lineWidth = 2; c.strokeStyle = "rgba(255,255,255,.45)";
  linea([rx1, ry - 26], [rx2, ry - 26]);
  for (let i = 0; i <= 24; i++) { const xx = rx1 + ((rx2 - rx1) * i) / 24; linea([xx, ry - 26], [xx, ry]); }
  // Pelota
  const [bx, by] = P(0.42, 0.66);
  c.shadowColor = "rgba(220,255,80,.9)"; c.shadowBlur = 30;
  c.beginPath(); c.arc(bx, by, 26, 0, Math.PI * 2); c.fillStyle = "#e4ff3d"; c.fill();
  c.shadowBlur = 0; c.strokeStyle = "rgba(255,255,255,.85)"; c.lineWidth = 3;
  c.beginPath(); c.arc(bx - 30, by, 26, -0.6, 0.6); c.stroke();
  c.beginPath(); c.arc(bx + 30, by, 26, Math.PI - 0.6, Math.PI + 0.6); c.stroke();
  c.restore();
}

/* ---------------- Exportar ---------------- */
const nombreArchivo = () => `rincon-padel-${st.torneo.slug}-${st.tipo}${st.categoria ? "-" + st.categoria : ""}${st.paginas > 1 ? "-" + (st.pagina + 1) : ""}.png`.toLowerCase();
const comoBlob = () => new Promise((ok) => $("#lienzo").toBlob(ok, "image/png"));
const enlaceTorneo = () => `${CLUB.sitio || location.origin}/torneo.html?t=${encodeURIComponent(st.torneo.slug)}`;

async function descargar() {
  const blob = await comoBlob();
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = nombreArchivo();
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  toast("Imagen descargada.");
}

async function compartir(soloWhatsApp = false) {
  const texto = st.tipo === "invitacion" || st.tipo === "flyer" ? textoInvitacion(st.torneo, enlaceTorneo()) : `${st.torneo.nombre} · ${subtitulo().tag.toLowerCase()} · ${enlaceTorneo()}`;
  try {
    const blob = await comoBlob();
    const archivo = new File([blob], nombreArchivo(), { type: "image/png" });
    if (navigator.canShare && navigator.canShare({ files: [archivo] })) {
      await navigator.share({ files: [archivo], text: texto, title: st.torneo.nombre });
      return;
    }
  } catch (e) {
    if (e && e.name === "AbortError") return; // el usuario cerró el menú de compartir
  }
  if (soloWhatsApp || !navigator.share) {
    // En la compu no se pueden mandar imágenes directo: se descarga y se abre WhatsApp con el link.
    await descargar();
    window.open(`https://wa.me/?text=${encodeURIComponent(texto)}`, "_blank", "noopener");
    toast("Se descargó la imagen: adjuntala en el chat de WhatsApp.");
  } else {
    try { await navigator.share({ text: texto, url: enlaceTorneo() }); } catch {}
  }
}

async function imprimir() {
  const url = $("#lienzo").toDataURL("image/png");
  const v = window.open("", "_blank");
  if (!v) return toast("Tu navegador bloqueó la ventana. Probá con Descargar.", "error");
  v.document.write(`<!doctype html><title>${escapar(st.torneo.nombre)}</title><style>@page{margin:8mm}body{margin:0;display:grid;place-items:center}img{max-width:100%;max-height:100vh}</style><img src="${url}" onload="setTimeout(()=>print(),200)">`);
  v.document.close();
}
