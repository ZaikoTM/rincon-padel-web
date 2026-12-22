/**
 * Página pública de un torneo: info, inscripción por pasos, inscriptos, zonas, partidos, grilla y llave.
 * Referencia funcional: PadelCalendar (capturas en docs/referencias/torneos-*.png).
 */
import { HTML_EXITO } from "../animaciones.js";
import { linkGoogleCalendarDias } from "../calendario.js";
import { fotosDeTorneos } from "../servicios/club.js";
import { htmlMiniaturas } from "../componentes/miniaturas.js";
import { CLUB } from "../config.js";
import { montarLayout } from "../nav.js";
import * as S from "../servicios/torneos.js";
import { torneoTerminado } from "../padel/vigencia.js";
import { etiquetaTorneo, rangoFechas } from "../componentes/tarjetaTorneo.js";
import { obtenerPerfil, esAdmin, normalizarCelular, celularLegible } from "../auth.js";
import { resultadoTexto, FORMATOS_PARTIDO } from "../padel/resultados.js";
import { abrirGaleria } from "../componentes/galeria.js";
import { formatoPesos } from "../padel/tiempo.js";
import { fechaHoraTexto } from "../padel/mensajes.js";
import { $, $$, escapar, conBoton, cargando, toast, modal } from "../ui.js";
import { textoInvitacion } from "../componentes/tarjetaTorneo.js";
import { cartelError } from "../errores.js";
import { dibujarLlave } from "../componentes/llave.js";

montarLayout();

const cont = $("#torneo");
const slug = new URLSearchParams(location.search).get("t");
const ctx = { torneo: null, inscriptos: [], zonas: [], partidos: [], categoria: null, busqueda: "", fotos: [], espera: [], esAdmin: false };

const fmtDia = new Intl.DateTimeFormat("es-AR", { timeZone: "America/Argentina/Buenos_Aires", weekday: "short", day: "2-digit", month: "2-digit" });
const fmtHora = new Intl.DateTimeFormat("es-AR", { timeZone: "America/Argentina/Buenos_Aires", hour: "2-digit", minute: "2-digit", hour12: false });

(async function iniciar() {
  cargando(cont);
  try {
    ctx.torneo = slug ? await S.obtenerTorneo(slug) : null;
    if (!ctx.torneo) {
      cont.innerHTML = `<div class="tarjeta vacio">No encontramos el torneo. <a href="torneos.html">Ver torneos</a></div>`;
      return;
    }
    document.title = `${ctx.torneo.nombre} · Torneo de pádel en Villaguay · Rincón Pádel`;
    datosParaGoogle(ctx.torneo);
    const [admin] = await Promise.all([esAdmin().catch(() => false), recargar()]);
    ctx.esAdmin = admin; // subir una foto propia al resultado: solo el admin
    pintar();
  } catch (e) {
    cartelError(cont, e, { titulo: "No pudimos cargar esta parte", reintentar: () => location.reload() });
  }
})();

async function recargar() {
  const t = ctx.torneo;
  [ctx.inscriptos, ctx.zonas, ctx.partidos, ctx.fotos, ctx.espera] = await Promise.all([
    S.listarInscriptos(t.id), S.listarZonas(t.id), S.listarPartidos(t.id),
    fotosDeTorneos(1000).then((l) => l.filter((f) => f.torneo_id === t.id)).catch(() => []),
    t.limite_parejas ? S.listarEspera(t.id) : Promise.resolve([]),
  ]);
  if (!ctx.categoria) ctx.categoria = t.categorias[0];
}

const pareja = (id) => ctx.inscriptos.find((i) => i.id === id);
const nombre = (id) => (id ? S.nombrePareja(pareja(id)) || "Pareja" : "A definir");
const nombreEn = (p, k) => (p["pareja" + k] ? nombre(p["pareja" + k]) : S.lugarVacio(p, k));
const formato = () => FORMATOS_PARTIDO[ctx.torneo.formato_partido] || FORMATOS_PARTIDO.tradicional;

// Resultados en vivo: se actualiza sola cada 20 segundos (menos mientras alguien se está inscribiendo).
let tabActual = null;
setInterval(async () => {
  if (!ctx.torneo || document.hidden || tabActual === "inscribirse" || document.querySelector("dialog[open]")) return;
  try {
    const antes = JSON.stringify(ctx.partidos);
    await recargar();
    if (JSON.stringify(ctx.partidos) !== antes && tabActual) abrir(tabActual);
  } catch {}
}, 20000);

function pintar() {
  const t = ctx.torneo;
  const hayZonas = ctx.zonas.length > 0;
  const hayLlave = ctx.partidos.some((p) => p.fase === "llave");
  // Fotos, cruces, zonas y llaves siempre a mano: antes de empezar muestran qué va a aparecer ahí.
  const tabs = [
    ...(S.estadoInscripcion(t, ctx.inscriptos).abierta ? [["inscribirse", "✍️ Inscribirse"]] : []),
    ["inscriptos", `👥 Inscriptos (${ctx.inscriptos.length})`],
    ["partidos", hayZonas ? "🎾 Cruces y resultados" : "🎾 Cruces"],
    ...(hayZonas ? [["grilla", "🕒 Horarios"]] : []),
    ["zonas", "📋 Zonas"],
    ["llaves", "🏆 Llaves"],
    ["fotos", `📸 Fotos${ctx.fotos.length ? ` (${ctx.fotos.length})` : ""}`],
    ["info", "ℹ️ Info"],
  ];
  const pedida = location.hash.slice(1);
  const activa = tabs.some(([k]) => k === pedida) ? pedida : hayZonas ? "partidos" : hayLlave ? "llaves" : tabs[0][0];

  const ins = S.estadoInscripcion(t, ctx.inscriptos);
  cont.innerHTML = `
    <section class="torneo-cab ${t.afiche_url ? "torneo-cab--flyer" : ""}">
      ${t.afiche_url ? `<button class="torneo-cab__flyer" id="ver-flyer" aria-label="Ver flyer"><img src="${escapar(t.afiche_url)}" alt="Flyer de ${escapar(t.nombre)}"></button>` : ""}
      <div class="tarjeta tarjeta--destacada" style="display:grid;gap:8px">
        <span class="estado estado--${etiquetaTorneo(t).estado}" style="justify-self:start">${etiquetaTorneo(t).texto}</span>
        <h1 style="margin:0;font-size:clamp(1.5rem,5vw,2.2rem)">${escapar(t.nombre)}</h1>
        <div class="texto-suave">${rangoFechas(t)} · Rincón Pádel</div>
        <div class="chips">${t.categorias.map((c) => `<span class="chip">${escapar(c)}</span>`).join("")}</div>
        <div class="texto-suave" style="font-size:.9rem">${t.precio_inscripcion ? `Inscripción ${formatoPesos(t.precio_inscripcion)} por jugador · ` : ""}${escapar(formato().nombre)}</div>
        ${t.estado === "cancelado" ? `<div class="aviso aviso--info">Este torneo se canceló. Si estabas anotado, escribile al club.</div>` : ""}
        ${t.estado === "inscripcion" && !torneoTerminado(t) ? `<div style="font-size:.9rem">${ins.abierta ? `${t.cierre_inscripcion ? `Inscripción hasta el <strong>${escapar(fechaHoraTexto(t.cierre_inscripcion))}</strong>` : "Inscripción abierta"}${t.limite_parejas ? ` · Cupo ${t.limite_parejas} parejas por categoría` : ""}` : `<span class="texto-suave">${escapar(ins.motivo)}</span>`}</div>` : ""}
        ${ctx.partidos.some((p) => p.en_vivo) ? `<div><span class="en-vivo-chip">● Hay partidos en vivo</span></div>` : ""}
        <div class="link-torneo">
          <span class="link-torneo__url" title="${escapar(enlaceTorneo())}">${escapar(enlaceTorneo().replace(/^https?:\/\//, ""))}</span>
          <button class="btn btn--primario btn--chico" type="button" id="btn-copiar-link">🔗 Copiar link</button>
          <button class="btn btn--secundario btn--chico" type="button" id="btn-compartir-link">📲 Compartir</button>
        </div>
        <div class="acciones-fila">${ins.abierta ? `<button class="btn btn--primario btn--chico btn-invitar" type="button" id="btn-invitar">📣 Invitar a inscribirse</button>` : ""}<a class="btn btn--secundario btn--chico" href="compartir.html?t=${encodeURIComponent(t.slug)}">📤 Compartir ${hayZonas ? "cruces y horarios" : "en historias"}</a>
          <a class="btn btn--fantasma btn--chico" ${t.estado === "cancelado" ? "hidden" : ""} target="_blank" rel="noopener" href="${escapar(linkGoogleCalendarDias({ titulo: `${t.nombre} · Rincón Pádel`, desde: t.fecha_inicio, hasta: t.fecha_fin || t.fecha_inicio, detalle: `Torneo de pádel en Rincón Pádel. Categorías: ${t.categorias.join(", ")}. Info y horarios: ${CLUB.sitio}/torneo.html?t=${t.slug}`, lugar: `Rincón Pádel, ${CLUB.direccion}, ${CLUB.ciudad}` }))}">📅 Agregar a Google Calendar</a></div>
      </div>
    </section>
    <div class="subpestanas pestanas-torneo" role="tablist" id="tabs-torneo">
      ${tabs.map(([k, txt]) => `<button role="tab" data-tab="${k}" aria-selected="${k === activa}">${txt}</button>`).join("")}
    </div>
    <div id="panel-torneo"></div>`;
  $$("#tabs-torneo [data-tab]").forEach((b) =>
    b.addEventListener("click", () => {
      $$("#tabs-torneo [data-tab]").forEach((x) => x.setAttribute("aria-selected", x === b));
      history.replaceState(null, "", "#" + b.dataset.tab);
      abrir(b.dataset.tab);
    })
  );
  $("#ver-flyer")?.addEventListener("click", () => abrirGaleria([{ src: t.afiche_url, alt: t.nombre }]));
  $("#btn-invitar")?.addEventListener("click", abrirInvitacion);
  $("#btn-copiar-link").addEventListener("click", copiarLinkTorneo);
  $("#btn-compartir-link").addEventListener("click", compartirLinkTorneo);
  abrir(activa);
}

/** Link público del torneo (sirve para cualquier torneo). */
const enlaceTorneo = () => `${CLUB.sitio || location.origin}/torneo.html?t=${encodeURIComponent(ctx.torneo.slug)}`;
const textoLink = () => `🎾 ${ctx.torneo.nombre} en Rincón Pádel: cruces, horarios, zonas y resultados acá 👉 ${enlaceTorneo()}`;

async function copiarLinkTorneo() {
  try {
    await navigator.clipboard.writeText(enlaceTorneo());
    toast("Link copiado. Pegalo en WhatsApp, Instagram o donde quieras.");
  } catch {
    // Sin permiso de portapapeles: se muestra el link para copiarlo a mano.
    modal({ titulo: "Link del torneo", contenido: `<p style="margin-top:0">Mantené apretado para copiarlo:</p><input readonly value="${escapar(enlaceTorneo())}" style="width:100%;padding:10px;background:var(--superficie-2);border:1px solid var(--borde);border-radius:8px;color:var(--texto)" onfocus="this.select()">` });
  }
}

/** Menú de compartir del celular (WhatsApp, Instagram, etc.); en la compu, opciones a mano. */
async function compartirLinkTorneo() {
  if (navigator.share) {
    try { await navigator.share({ title: ctx.torneo.nombre, text: textoLink(), url: enlaceTorneo() }); return; }
    catch (e) { if (e?.name === "AbortError") return; }
  }
  const m = modal({
    titulo: "Compartir torneo",
    contenido: `<div style="display:grid;gap:10px">
      <input readonly value="${escapar(enlaceTorneo())}" aria-label="Link del torneo" style="width:100%;padding:10px;background:var(--superficie-2);border:1px solid var(--borde);border-radius:8px;color:var(--texto)">
      <a class="btn btn--wsp btn--bloque" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(textoLink())}">WhatsApp</a>
      <button class="btn btn--primario btn--bloque" type="button" data-copiar>🔗 Copiar link</button>
      <p class="texto-suave" style="margin:0;font-size:.85rem">Para Instagram: copiá el link y pegalo en tu historia con el sticker de "Enlace", o en un mensaje directo.</p>
    </div>`,
  });
  m.nodo.querySelector("[data-copiar]").onclick = copiarLinkTorneo;
}

function abrir(tab) {
  tabActual = tab;
  ({ inscribirse, inscriptos, partidos, grilla, zonas, llaves, fotos, info })[tab]();
}

/** Álbum del torneo: fotos y videos subidos desde el panel y de los partidos. */
const vacioTorneo = (ico, titulo, texto) => `<div class="tarjeta vacio-torneo"><span aria-hidden="true">${ico}</span><strong>${titulo}</strong><p>${texto}</p></div>`;

function fotos() {
  const panel = $("#panel-torneo");
  if (!ctx.fotos.length) {
    panel.innerHTML = vacioTorneo("📸", "Las fotos se suben durante el torneo", "Volvé a mirar mientras se juega: acá van a estar las fotos y videos para descargar y compartir.");
    return;
  }
  panel.innerHTML = `<p class="texto-suave" style="margin-top:0">Tocá una foto para verla grande, descargarla o compartirla. <a href="galeria.html?album=${encodeURIComponent(ctx.torneo.slug)}">Ver en la galería →</a></p>${htmlMiniaturas(ctx.fotos)}`;
  panel.onclick = (e) => {
    const b = e.target.closest(".galeria-grid [data-i]");
    if (b) abrirGaleria(ctx.fotos, Number(b.dataset.i));
  };
}

function selectorCategoria(onCambio, conTodas = false) {
  const cats = conTodas ? ["Todas", ...ctx.torneo.categorias] : ctx.torneo.categorias;
  return `<div class="subpestanas" id="sel-cat" role="tablist" aria-label="Categoría">${cats
    .map((c) => `<button role="tab" data-cat="${escapar(c)}" aria-selected="${c === (ctx.categoria || "Todas")}">${escapar(c)}</button>`)
    .join("")}</div>`;
}
function enlazarCategoria(repintar) {
  $("#sel-cat").onclick = (e) => {
    const b = e.target.closest("[data-cat]");
    if (!b) return;
    ctx.categoria = b.dataset.cat === "Todas" ? null : b.dataset.cat;
    repintar();
  };
}

/* ---------------- Info ---------------- */
function info() {
  const t = ctx.torneo;
  $("#panel-torneo").innerHTML = `<div class="tarjeta" style="display:grid;gap:10px">
    <p style="white-space:pre-line;margin:0">${escapar(t.descripcion || "Sin descripción.")}</p>
    ${t.precio_inscripcion ? `<div>Inscripción: <strong>${formatoPesos(t.precio_inscripcion)}</strong> por jugador</div>` : ""}
    <div class="texto-suave">Partidos: ${escapar(formato().nombre)}. Duración estimada ${t.duracion_partido_min || 75} min.</div>
    <div class="texto-suave">${t.formato_zonas === "todos" ? "Zonas: todos contra todos, pasan los 2 primeros." : `Zonas de 4: 1º vs 4º y 2º vs 3º, después ganadores vs ganadores y perdedores vs perdedores. Pasan 3${t.ventaja_primero === false ? "" : " (el 1º arranca la llave una ronda más adelante)"}. Zonas de 3: todos contra todos, pasan 2.`}</div>
    ${t.limite_parejas ? `<div>Cupo: <strong>${t.limite_parejas}</strong> parejas por categoría</div>` : ""}
    ${t.cierre_inscripcion ? `<div>Cierre de inscripción: <strong>${escapar(fechaHoraTexto(t.cierre_inscripcion))}</strong></div>` : ""}
    ${htmlSena(t)}
    ${t.limite_parejas ? `<div class="texto-suave">Si una categoría se llena, te podés anotar en la <strong>lista de espera</strong>: si se baja una pareja, entra la primera de la lista y le avisamos.</div>` : ""}
  </div>`;
}

/** Condiciones de la seña (solo torneos que la piden). */
function htmlSena(t) {
  if (!S.pideSena(t)) return "";
  const sena = S.senaPorJugador(t);
  const total = sena >= Number(t.precio_inscripcion || 0);
  return `<div class="aviso aviso--sena"><strong>💵 ${total ? "Se abona la inscripción completa" : `Seña de ${formatoPesos(sena)} por jugador`}</strong> para confirmar el lugar.
    Si se dan de baja <strong>antes del cierre</strong>${t.cierre_inscripcion ? ` (${escapar(fechaHoraTexto(t.cierre_inscripcion))})` : ""}, se devuelve. <strong>Después del cierre, ${total ? "la inscripción" : "la seña"} no se devuelve.</strong></div>`;
}


function htmlCrucesPosibles(torneo, zonas, partidos, nombreDe) {
  const { cruces, ronda, siguiente } = S.crucesPosibles(torneo, zonas, partidos);
  if (!cruces.length) return "";
  const lado = (x) => (x ? `<span class="cruce__lado"><b>${escapar(x.etiqueta)}</b>${x.pareja ? `<small>${escapar(nombreDe(x.pareja))}</small>` : ""}</span>` : `<span class="cruce__lado cruce__lado--libre">Pasa directo${siguiente ? " a " + escapar(siguiente.toLowerCase()) : ""}</span>`);
  return `<section class="tarjeta cruces-posibles"><h3>Posibles cruces de ${escapar(ronda.toLowerCase())}</h3>
    <p class="texto-suave" style="margin:0 0 10px;font-size:.85rem">Así se arma la llave según cómo terminen las zonas. Los nombres aparecen cuando cada zona se completa.</p>
    <div class="cruces">${cruces.map((c) => `<div class="cruce">${lado(c.a)}<span class="cruce__vs">vs</span>${lado(c.b)}</div>`).join("")}</div></section>`;
}

/* ---------------- Inscripción por pasos ---------------- */
async function inscribirse() {
  const t = ctx.torneo;
  const perfil = await obtenerPerfil().catch(() => null);
  const datos = {
    categoria: null,
    jugador1: perfil ? `${perfil.apellido || ""} ${perfil.nombre}`.trim() : "",
    n1: perfil?.nombre || "", a1: perfil?.apellido || "", n2: "", a2: "",
    celular1: perfil ? celularLegible(perfil.celular) : "",
    jugador2: "", celular2: "", disponibilidad: "",
  };
  let paso = 1;
  const panel = $("#panel-torneo");
  const pasos = ["Categoría", "Jugador 1", "Jugador 2", "Disponibilidad"];

  const pintarPaso = () => {
    const barra = `<div class="pasos">${pasos.map((p, i) => `<span class="${i + 1 === paso ? "activo" : i + 1 < paso ? "hecho" : ""}">${i + 1}. ${p}</span>`).join("")}</div>`;
    let cuerpo = "";
    if (paso === 1) {
      cuerpo = `<h3>Elegí la categoría</h3><div class="grilla-tarjetas" style="grid-template-columns:repeat(auto-fit,minmax(130px,1fr))">${t.categorias
        .map((c) => {
          const n = ctx.inscriptos.filter((i) => i.categoria === c).length;
          const lleno = t.limite_parejas && n >= t.limite_parejas;
          const enEspera = ctx.espera.filter((e) => e.categoria === c).length;
          return `<button class="tarjeta cat-opcion ${lleno ? "cat-opcion--espera" : ""}" data-cat="${escapar(c)}" ${lleno ? 'data-espera="1"' : ""} type="button"><strong style="font:800 1.4rem var(--fuente-titulos)">${escapar(c)}</strong><span class="texto-suave" style="font-size:.8rem">${lleno ? `Cupo completo · ⏳ Lista de espera${enEspera ? ` (${enEspera})` : ""}` : `${n}${t.limite_parejas ? `/${t.limite_parejas}` : ""} pareja${n === 1 ? "" : "s"}`}</span></button>`;
        })
        .join("")}</div>`;
    } else if (paso === 2 || paso === 3) {
      const k = paso === 2 ? 1 : 2;
      const nom = datos["n" + k], ape = datos["a" + k];
      cuerpo = `<h3>Jugador ${k}</h3>
        <div class="fila-2">
          <div class="campo"><label>Apellido</label><input name="apellido" required autocomplete="${k === 1 ? "family-name" : "off"}" autocapitalize="words" value="${escapar(ape || "")}"></div>
          <div class="campo"><label>Nombre</label><input name="nombre" required autocomplete="${k === 1 ? "given-name" : "off"}" autocapitalize="words" value="${escapar(nom || "")}"></div>
        </div>
        <div class="campo"><label>Celular (WhatsApp)${k === 2 ? " — opcional" : ""}</label><input name="celular" type="tel" ${k === 1 ? "required" : ""} placeholder="3455454907" value="${escapar(datos["celular" + k])}"></div>`;
    } else {
      cuerpo = `<h3>¿Cuándo pueden jugar?</h3>
        <div class="campo"><label>Disponibilidad / restricciones horarias</label><textarea name="disp" rows="3" placeholder="Ej. viernes después de las 20, sábado todo el día">${escapar(datos.disponibilidad)}</textarea></div>
        <div class="aviso">Revisá que esté todo bien: <strong>${escapar(datos.jugador1)}</strong> y <strong>${escapar(datos.jugador2)}</strong> en categoría <strong>${escapar(datos.categoria)}</strong>${t.precio_inscripcion ? ` · Inscripción ${formatoPesos(t.precio_inscripcion)} por jugador (se abona al club)` : ""}</div>
        ${datos.espera ? `<div class="aviso aviso--espera"><strong>⏳ ${escapar(datos.categoria)} tiene el cupo completo.</strong> Se anotan en la <strong>lista de espera</strong>: si se baja una pareja, entran solos (los primeros de la lista) y les avisamos.</div>
          <label class="disp-acepto"><input type="checkbox" name="push" checked> <span>🔔 Avisarme con una <strong>notificación en este celular</strong> cuando entremos.</span></label>` : ""}
        ${S.pideSena(t) ? htmlSena(t) + `<label class="disp-acepto"><input type="checkbox" name="acepto_sena" required> <span>Entendemos que ${S.senaPorJugador(t) >= Number(t.precio_inscripcion || 0) ? "la inscripción" : "la seña"} no se devuelve si nos damos de baja después del cierre.</span></label>` : ""}`;
    }
    panel.innerHTML = `<form class="tarjeta form" id="f-insc">${barra}${cuerpo}
      <div class="acciones-fila" style="justify-content:space-between">
        ${paso > 1 ? `<button type="button" class="btn btn--fantasma" id="atras">Atrás</button>` : "<span></span>"}
        ${paso > 1 ? `<button type="submit" class="btn btn--primario">${paso === 4 ? (datos.espera ? "Anotarnos en la lista de espera" : "Confirmar inscripción") : "Siguiente"}</button>` : ""}
      </div></form>`;
    const f = $("#f-insc");
    $("#atras")?.addEventListener("click", () => { paso--; pintarPaso(); });
    f.querySelectorAll("[data-cat]").forEach((b) => b.addEventListener("click", () => { datos.categoria = b.dataset.cat; datos.espera = !!b.dataset.espera; paso = 2; pintarPaso(); }));
    f.onsubmit = (e) => {
      e.preventDefault();
      if (paso === 2 || paso === 3) {
        const k = paso === 2 ? 1 : 2;
        const cel = f.celular.value.trim();
        if (cel && !normalizarCelular(cel)) return toast("Revisá el celular (ej. 3455454907).", "error");
        const n = S.nombrePropio(f.nombre.value), a = S.nombrePropio(f.apellido.value);
        if (!n || !a) return toast("Completá nombre y apellido.", "error");
        datos["n" + k] = n; datos["a" + k] = a;
        datos["jugador" + k] = S.nombrePropio(`${a} ${n}`); // siempre "Apellido Nombre"
        datos["celular" + k] = cel;
        paso++;
        return pintarPaso();
      }
      datos.disponibilidad = f.disp.value.trim();
      if (f.acepto_sena && !f.acepto_sena.checked) return toast("Para inscribirse tienen que aceptar las condiciones de la seña.", "error");
      if (datos.espera) {
        return conBoton(e.submitter, async () => {
          let pushEndpoint = null;
          if (f.push?.checked) { try { pushEndpoint = await (await import("../push.js")).activarAvisoEspera(); } catch {} }
          const r = await S.anotarEspera({
            torneo: t, categoria: datos.categoria, jugador1: datos.jugador1, celular1: normalizarCelular(datos.celular1),
            jugador2: datos.jugador2, celular2: datos.celular2 ? normalizarCelular(datos.celular2) : null, disponibilidad: datos.disponibilidad, pushEndpoint,
          });
          await recargar();
          panel.innerHTML = `<div class="tarjeta centrado">${HTML_EXITO}<h2>¡Están en la lista de espera!</h2>
            <p class="texto-suave">Puesto <strong>${r.puesto}</strong> en ${escapar(datos.categoria)}. Si se baja una pareja, entran solos y les avisamos${pushEndpoint && pushEndpoint !== "demo" ? " con una notificación en este celular" : ""}. El club también les escribe por WhatsApp.</p>
            <button class="btn btn--primario" id="ver-insc">Ver inscriptos</button></div>`;
          $("#ver-insc").onclick = () => { location.hash = "inscriptos"; pintar(); };
        });
      }
      conBoton(e.submitter, async () => {
        await S.inscribir({
          torneo: t, categoria: datos.categoria, jugador1: datos.jugador1, celular1: normalizarCelular(datos.celular1),
          jugador2: datos.jugador2, celular2: datos.celular2 ? normalizarCelular(datos.celular2) : null,
          disponibilidad: datos.disponibilidad, perfilId: perfil?.id,
        });
        await recargar();
        panel.innerHTML = `<div class="tarjeta centrado">${HTML_EXITO}<h2>¡Inscripción enviada!</h2>
          <p class="texto-suave">Tu inscripción quedó <strong>pendiente</strong>. El club la confirma cuando se abone y ahí aparece como confirmada en la lista.</p>
          <button class="btn btn--primario" id="ver-insc">Ver inscriptos</button></div>`;
        $("#ver-insc").onclick = () => { location.hash = "inscriptos"; pintar(); };
      });
    };
  };
  pintarPaso();
}

/* ---------------- Inscriptos ---------------- */
function inscriptos() {
  const panel = $("#panel-torneo");
  const repintar = () => {
    const lista = ctx.inscriptos.filter((i) => i.categoria === ctx.categoria);
    const lim = ctx.torneo.limite_parejas;
    const conf = lista.filter((i) => i.pago_confirmado).length;
    panel.innerHTML = selectorCategoria() + `<p class="texto-suave" style="margin-top:0">${lista.length}${lim ? ` de ${lim}` : ""} parejas · ${conf} confirmadas</p>${lim ? `<div class="cupo" style="margin:-6px 0 12px"><span style="width:${Math.min(100, (lista.length / lim) * 100)}%"></span></div>` : ""}` + (lista.length
      ? `<div class="lista">${lista.map((i, n) => `<div class="item"><div class="item__principal"><span class="item__titulo">${n + 1}. ${escapar(i.jugador1)} <span class="texto-suave">y</span> ${escapar(i.jugador2)}</span><span class="item__sub">Categoría ${escapar(i.categoria)}</span></div>${i.pago_confirmado ? `<span class="estado estado--ok">Confirmada</span>` : `<span class="estado estado--pendiente">Pendiente de confirmación</span>`}</div>`).join("")}</div>`
      : `<div class="tarjeta vacio">Todavía no hay parejas en ${escapar(ctx.categoria)}.</div>`) + htmlEspera();
    enlazarCategoria(repintar);
  };
  if (!ctx.categoria) ctx.categoria = ctx.torneo.categorias[0];
  repintar();
}

function htmlEspera() {
  const lista = ctx.espera.filter((e) => e.categoria === ctx.categoria);
  if (!lista.length) return "";
  return `<h3 style="margin:18px 0 8px">⏳ Lista de espera</h3>
    <div class="lista">${lista.map((e) => `<div class="item"><div class="item__principal"><span class="item__titulo">${e.puesto}. ${escapar(e.jugador1)} <span class="texto-suave">y</span> ${escapar(e.jugador2)}</span><span class="item__sub">Entran si se baja una pareja</span></div><span class="estado estado--pendiente">En espera</span></div>`).join("")}</div>`;
}

/* ---------------- Partidos ---------------- */
function tarjetaPartido(p) {
  const fase = S.etapaPartido(p, ctx.zonas);
  const g = p.ganador;
  const vivo = p.en_vivo && !p.sets;
  const parcial = vivo ? String(p.marcador_vivo || "").split(/\s+/).filter(Boolean).map((x) => x.split("-")) : [];
  const fila = (id, k) => {
    const sets = vivo ? parcial.map((x) => x[k - 1] ?? "") : (p.sets || []).map((s) => s[k - 1]);
    return `<div class="llave__pareja ${g && g === id ? "llave__pareja--gano" : ""} ${id ? "" : "llave__pareja--vacia"}"><span>${escapar(nombreEn(p, k))}</span><span>${sets.join(" ")}</span></div>`;
  };
  const fotos = p.fotos || [];
  return `<div class="llave__partido ${vivo ? "llave__partido--vivo" : ""}">
    <div class="partido__cab ${vivo ? "partido__cab--vivo" : ""}"><span>${vivo ? "● EN VIVO · " : ""}${escapar(p.categoria)} · ${escapar(fase)}</span><span>${p.inicio ? `${fmtDia.format(new Date(p.inicio))} ${fmtHora.format(new Date(p.inicio))}` : "Sin horario"}</span></div>
    ${fila(p.pareja1, 1)}${fila(p.pareja2, 2)}
    ${p.sets || vivo ? "" : `<div class="partido__pie">Sin resultado</div>`}
    ${fotos.length ? `<div class="partido__fotos">${fotos.map((u, i) => `<button data-fotos="${p.id}" data-i="${i}" aria-label="Ver foto"><img src="${escapar(u)}" alt="" loading="lazy"></button>`).join("")}</div>` : ""}
    ${p.sets && p.pareja1 && p.pareja2 && (fotos.length || ctx.esAdmin) ? `<div class="partido__compartir"><button class="btn btn--secundario btn--chico" type="button" data-foto-res="${p.id}">📸 ${fotos.length ? "Resultado con la foto" : "Subir con mi foto"}</button></div>` : ""}
  </div>`;
}

/**
 * Resultado del partido con foto: si el partido ya tiene fotos subidas, arranca con esa foto en el marco
 * (se puede elegir otra del partido o subir una propia). Compartir en Instagram, descargar con marco
 * o descargar la foto original sin marco. Funciona sin cuenta.
 */
function fotoConResultado(p) {
  const ap = (k) => { const i = ctx.inscriptos.find((x) => x.id === p["pareja" + k]); return i ? [i.jugador1, i.jugador2].map((j) => String(j || "").trim().split(/\s+/)[0]).join(" – ") : nombreEn(p, k); };
  const resultado = {
    etapa: `${p.categoria} · ${S.etapaPartido(p, ctx.zonas)}`,
    filas: [1, 2].map((k) => ({ nombre: ap(k), sets: (p.sets || []).map((s) => s[k - 1]), gano: !!p.ganador && p.ganador === p["pareja" + k] })),
  };
  const fotos = p.fotos || [];
  const base = `rincon-padel-${[ap(1), ap(2)].join("-vs-")}`.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 70);
  let blob = null, original = null; // original: URL de la foto del partido o File propio
  let estilo = "marco"; // "marco": foto enmarcada (el de siempre) · "fondo": foto de fondo con logo y resultado
  const m = modal({
    titulo: "Resultado con foto",
    contenido: `<div class="foto-res">
      <p class="texto-suave" style="margin:0;font-size:.9rem"><strong>${escapar(nombreEn(p, 1))}</strong> vs <strong>${escapar(nombreEn(p, 2))}</strong> · ${escapar(resultadoTexto(p.sets))}</p>
      ${fotos.length > 1 ? `<div class="foto-res__minis" id="fr-minis">${fotos.map((u, i) => `<button type="button" data-i="${i}" aria-label="Usar foto ${i + 1}" aria-pressed="${i === 0}"><img src="${escapar(u)}" alt="" loading="lazy"></button>`).join("")}</div>` : ""}
      <div class="foto-res__estilos" id="fr-estilos" role="group" aria-label="Diseño de la historia">
        <button type="button" data-estilo="marco" aria-pressed="true">🖼️ Foto con marco</button>
        <button type="button" data-estilo="fondo" aria-pressed="false">🌄 Foto de fondo</button>
      </div>
      <div class="foto-res__previa" id="fr-previa"><span class="texto-suave">${fotos.length ? "Armando la imagen…" : "Elegí una foto del partido 👇"}</span></div>
      <div class="foto-res__acciones" id="fr-acciones" hidden>
        <button class="btn btn--primario btn--bloque" type="button" id="fr-compartir">📲 Compartir en Instagram</button>
        <div class="acciones-fila">
          <button class="btn btn--secundario" type="button" id="fr-descargar">⬇ Descargar con marco</button>
          <button class="btn btn--fantasma" type="button" id="fr-original">⬇ Descargar foto sin marco</button>
        </div>
      </div>
      ${ctx.esAdmin ? `<label class="btn ${fotos.length ? "btn--fantasma" : "btn--primario"} btn--bloque" style="cursor:pointer">📷 ${fotos.length ? "Usar otra foto" : "Elegir foto"}<input type="file" accept="image/*,.heic,.heif" id="fr-archivo" hidden></label>` : ""}
      <p class="texto-suave" style="margin:0;font-size:.8rem">Sale en tamaño historia (1080×1920) con el logo y el marco de Rincón Pádel. Etiquetá a @rinconpadel.vg 🎾</p>
    </div>`,
  });
  const nodo = m.nodo;
  const previa = nodo.querySelector("#fr-previa");
  const armar = async (fuente) => {
    original = fuente;
    blob = null;
    nodo.querySelector("#fr-acciones").hidden = true;
    previa.innerHTML = `<span class="texto-suave">Armando la imagen…</span>`;
    const pedido = estilo;
    try {
      const { fotoConMarco } = await import("../componentes/marcoHistoria.js");
      const hecho = await fotoConMarco(fuente, { titulo: ctx.torneo.nombre, resultado, estilo: pedido });
      if (original !== fuente || estilo !== pedido) return; // eligieron otra mientras se armaba
      blob = hecho;
      previa.innerHTML = `<img alt="Vista previa de la historia" src="${URL.createObjectURL(blob)}">`;
      nodo.querySelector("#fr-acciones").hidden = false;
    } catch (err) {
      if (original !== fuente || estilo !== pedido) return;
      previa.innerHTML = `<span class="texto-suave">${typeof fuente === "string" ? `No pudimos cargar la foto del partido.${ctx.esAdmin ? " Probá con «Usar otra foto»." : " Probá de nuevo en un rato."}` : "No pudimos usar esa foto. Probá con otra."}</span>`;
      console.warn("[RinconPadel] foto resultado", err);
    }
  };
  nodo.querySelector("#fr-estilos").addEventListener("click", (e) => {
    const b = e.target.closest("[data-estilo]");
    if (!b || b.dataset.estilo === estilo) return;
    estilo = b.dataset.estilo;
    nodo.querySelectorAll("#fr-estilos [data-estilo]").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
    if (original) armar(original);
  });
  nodo.querySelector("#fr-minis")?.addEventListener("click", (e) => {
    const b = e.target.closest("[data-i]");
    if (!b) return;
    nodo.querySelectorAll("#fr-minis [data-i]").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
    armar(fotos[Number(b.dataset.i)]);
  });
  if (ctx.esAdmin) nodo.querySelector("#fr-archivo").onchange = async (e) => {
    const elegido = e.target.files[0];
    if (!elegido) return;
    nodo.querySelectorAll("#fr-minis [data-i]").forEach((x) => x.setAttribute("aria-pressed", "false"));
    let archivo = elegido;
    try {
      const { asegurarCompatible } = await import("../servicios/archivos.js");
      archivo = await asegurarCompatible(elegido); // fotos HEIC del iPhone → JPEG si hace falta
    } catch (err) { console.warn("[RinconPadel] foto resultado", err); }
    armar(archivo);
  };
  const enviar = async (soloDescargar) => {
    if (!blob) return;
    const { compartirConMarco } = await import("../componentes/marcoHistoria.js");
    await compartirConMarco(null, { blob, titulo: ctx.torneo.nombre, soloDescargar, nombreArchivo: `${base}-historia${estilo === "fondo" ? "-fondo" : ""}.jpg` });
  };
  nodo.querySelector("#fr-compartir").onclick = () => enviar(false);
  nodo.querySelector("#fr-descargar").onclick = () => enviar(true);
  nodo.querySelector("#fr-original").onclick = async (e) => {
    const b = e.currentTarget;
    if (!original) return;
    b.disabled = true;
    try {
      const archivo = typeof original === "string" ? await fetch(original, { mode: "cors" }).then((r) => { if (!r.ok) throw new Error("descarga"); return r.blob(); }) : original;
      const ext = (archivo.type.split("/")[1] || "jpg").replace("jpeg", "jpg");
      const url = URL.createObjectURL(archivo);
      const a = document.createElement("a");
      a.href = url; a.download = `${base}.${ext}`;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
    } catch {
      window.open(original, "_blank", "noopener");
    } finally { b.disabled = false; }
  };
  if (fotos.length) armar(fotos[0]);
}

function enlazarFotos(panel) {
  // El panel se repinta (pestañas, en vivo): el listener se engancha una sola vez.
  if (panel.dataset.fotosEnlazadas) return;
  panel.dataset.fotosEnlazadas = "1";
  panel.addEventListener("click", (e) => {
    const fr = e.target.closest("[data-foto-res]");
    if (fr) return fotoConResultado(ctx.partidos.find((x) => x.id === fr.dataset.fotoRes));
    const b = e.target.closest("[data-fotos]");
    if (!b) return;
    const p = ctx.partidos.find((x) => x.id === b.dataset.fotos);
    const ap = (k) => { const i = ctx.inscriptos.find((x) => x.id === p["pareja" + k]); return i ? [i.jugador1, i.jugador2].map((j) => String(j || "").trim().split(/\s+/)[0]).join(" – ") : nombreEn(p, k); };
    const etapa = `${p.categoria} · ${S.etapaPartido(p, ctx.zonas)}`;
    const resultado = p.pareja1 && p.pareja2 ? { etapa, filas: [1, 2].map((k) => ({ nombre: ap(k), sets: (p.sets || []).map((s) => s[k - 1]), gano: !!p.ganador && p.ganador === p["pareja" + k] })) } : null;
    const partido = `${nombreEn(p, 1)} vs ${nombreEn(p, 2)}`;
    const detalle = [ctx.torneo?.nombre, etapa, resultadoTexto(p.sets)].filter(Boolean).join(" · ");
    abrirGaleria((p.fotos || []).map((src) => ({ src, alt: `${partido} · ${detalle}`, partido, detalle, resultado, torneo: ctx.torneo?.nombre })), Number(b.dataset.i));
  });
}

function partidos() {
  const panel = $("#panel-torneo");
  if (!ctx.partidos.some((p) => !p.bye)) {
    panel.innerHTML = vacioTorneo("🎾", "Los cruces se publican al cerrar la inscripción", "Cuando se armen las zonas vas a ver acá contra quién jugás, a qué hora, y los resultados en vivo.");
    return;
  }
  enlazarFotos(panel);
  const repintar = () => {
    const q = ctx.busqueda.toLowerCase();
    let lista = ctx.partidos.filter((p) => !p.bye && (!ctx.categoria || p.categoria === ctx.categoria));
    const enVivo = lista.filter((p) => p.en_vivo && !p.sets);
    if (q) lista = lista.filter((p) => `${nombreEn(p, 1)} ${nombreEn(p, 2)}`.toLowerCase().includes(q));
    lista.sort((a, b) => (a.inicio || "9") > (b.inicio || "9") ? 1 : -1);
    panel.innerHTML = selectorCategoria(null, true) +
      (enVivo.length ? `<section class="vivo-ahora"><h3>En vivo ahora</h3><div class="grilla-partidos">${enVivo.map(tarjetaPartido).join("")}</div></section>` : "") +
      `<div class="campo" style="margin-bottom:12px"><input id="buscar" placeholder="Buscar jugador…" value="${escapar(ctx.busqueda)}"></div>` +
      (lista.length ? `<div class="grilla-partidos">${lista.map(tarjetaPartido).join("")}</div>` : `<div class="tarjeta vacio">No hay partidos para mostrar.</div>`);
    enlazarCategoria(repintar);
    const b = $("#buscar");
    b.oninput = () => { ctx.busqueda = b.value; clearTimeout(b._t); b._t = setTimeout(() => { repintar(); $("#buscar").focus(); $("#buscar").setSelectionRange(99, 99); }, 250); };
  };
  repintar();
}

/* ---------------- Grilla (cronograma por día, una cancha) ---------------- */
function grilla() {
  const lista = ctx.partidos.filter((p) => p.inicio && !p.bye).sort((a, b) => (a.inicio > b.inicio ? 1 : -1));
  const porDia = {};
  for (const p of lista) (porDia[fmtDia.format(new Date(p.inicio))] ||= []).push(p);
  const colores = Object.fromEntries(ctx.torneo.categorias.map((c, i) => [c, `hsl(${(105 + i * 67) % 360} 70% 55%)`]));
  $("#panel-torneo").innerHTML = Object.keys(porDia).length
    ? `<div class="chips" style="margin-bottom:12px">${ctx.torneo.categorias.map((c) => `<span class="chip" style="color:${colores[c]};border-color:${colores[c]}">${escapar(c)}</span>`).join("")}</div>` +
      Object.entries(porDia).map(([dia, ps]) => `<h3 style="margin-top:18px">${escapar(dia)}</h3><div class="lista">${ps.map((p) => {
        const zona = ctx.zonas.find((z) => z.id === p.zona_id);
        return `<div class="item" style="border-left:4px solid ${colores[p.categoria]}"><div class="item__principal">
          <span class="item__titulo">${fmtHora.format(new Date(p.inicio))} · ${escapar(p.categoria)} ${escapar(S.etapaPartido(p, ctx.zonas))}</span>
          <span class="item__sub">${escapar(nombreEn(p, 1))} vs ${escapar(nombreEn(p, 2))}${p.sets ? ` · <strong class="texto-verde">${resultadoTexto(p.sets)}</strong>` : p.en_vivo ? ` · <span class="en-vivo-chip">EN VIVO ${escapar(p.marcador_vivo || "")}</span>` : ""}</span></div></div>`;
      }).join("")}</div>`).join("")
    : `<div class="tarjeta vacio">Todavía no hay horarios publicados.</div>`;
}

/* ---------------- Zonas ---------------- */
function zonas() {
  const panel = $("#panel-torneo");
  if (!ctx.zonas.length) {
    panel.innerHTML = vacioTorneo("📋", "Las zonas todavía no están armadas", "Se arman cuando cierra la inscripción. Vas a ver tu zona, la tabla de posiciones y quién pasa a la llave.");
    return;
  }
  const t = ctx.torneo;
  const linea = (p) => `<div class="item__sub">${escapar(nombreEn(p, 1))} vs ${escapar(nombreEn(p, 2))} · ${p.sets ? `<strong class="texto-verde">${resultadoTexto(p.sets)}</strong>` : p.en_vivo ? `<span class="en-vivo-chip">EN VIVO ${escapar(p.marcador_vivo || "")}</span>` : p.inicio ? fechaHoraTexto(p.inicio, p.fin) : "a programar"}</div>`;
  const repintar = () => {
    const zs = ctx.zonas.filter((z) => z.categoria === ctx.categoria);
    const tablas = S.tablasDeZonas(zs, ctx.partidos);
    panel.innerHTML = selectorCategoria() + (tablas.length ? tablas.map(({ zona, tabla, partidos, clasifican, terminada }) => {
      const pasa = (f) => terminada && f.posicion <= clasifican;
      const etiqueta = (f) => (!pasa(f) ? (terminada ? '<span class="texto-suave" style="font-size:.75rem">Eliminada</span>' : "") : `<span class="estado estado--ok">${f.posicion === 1 && zona.formato === "gp" && t.ventaja_primero !== false ? "Pasa con ventaja" : "Pasa"}</span>`);
      if (zona.formato === "gp") {
        const r1 = partidos.filter((p) => p.zona_ronda === 1);
        const r2 = partidos.filter((p) => p.zona_ronda === 2).sort((a, b) => (a.zona_cruce === "ganadores" ? -1 : 1) - (b.zona_cruce === "ganadores" ? -1 : 1));
        return `<section class="tarjeta" style="margin-bottom:14px">
          <h3>${escapar(zona.nombre)} <span class="chip">Ganadores / perdedores</span></h3>
          <div class="lista">${tabla.map((f) => `<div class="item ${pasa(f) ? "item--pasa" : ""}"><span class="item__titulo">${f.posicion}. ${escapar(nombre(f.pareja))}</span>${etiqueta(f)}</div>`).join("")}</div>
          <div class="zona-gp"><div class="zona-gp__ronda">Primera ronda</div>${r1.map(linea).join("")}
          <div class="zona-gp__ronda">Segunda ronda</div>${r2.map((p) => `<div class="item__sub"><strong>${p.zona_cruce === "ganadores" ? "Ganadores" : "Perdedores"}:</strong></div>${linea(p)}`).join("")}</div>
        </section>`;
      }
      return `<section class="tarjeta" style="margin-bottom:14px">
        <h3>${escapar(zona.nombre)}</h3>
        <div class="tabla-contenedor"><table class="tabla">
          <thead><tr><th>#</th><th>Pareja</th><th class="num">PJ</th><th class="num">PG</th><th class="num">DS</th><th class="num">DG</th><th class="num">Pts</th></tr></thead>
          <tbody>${tabla.map((f) => `<tr class="${f.posicion <= clasifican ? "clasifica" : ""}"><td>${f.posicion}</td><td>${escapar(nombre(f.pareja))}</td><td class="num">${f.pj}</td><td class="num">${f.pg}</td><td class="num">${f.ds > 0 ? "+" : ""}${f.ds}</td><td class="num">${f.dg > 0 ? "+" : ""}${f.dg}</td><td class="num"><strong>${f.pts}</strong></td></tr>`).join("")}</tbody>
        </table></div>
        <div class="lista" style="margin-top:10px">${partidos.map(linea).join("")}</div>
      </section>`;
    }).join("") + htmlCrucesPosibles(t, zs, ctx.partidos, nombre) : `<div class="tarjeta vacio">Las zonas de ${escapar(ctx.categoria)} todavía no están armadas.</div>`)
      + `<p class="texto-suave" style="font-size:.8rem">PG: ganados · DS: diferencia de sets · DG: diferencia de games · Pts: 2 por ganado, 1 por jugado.</p>`;
    enlazarCategoria(repintar);
  };
  if (!ctx.categoria) ctx.categoria = ctx.torneo.categorias[0];
  repintar();
}

/* ---------------- Llaves ---------------- */
function llaves() {
  const panel = $("#panel-torneo");
  if (!ctx.partidos.some((p) => p.fase === "llave")) {
    panel.innerHTML = vacioTorneo("🏆", "La llave se arma al terminar las zonas", "Acá vas a seguir los cuartos, semis y la final de cada categoría hasta los campeones.");
    return;
  }
  const repintar = () => {
    panel.innerHTML = selectorCategoria() + dibujarLlave(S.rondasDeLlave(ctx.partidos, ctx.categoria), nombre);
    enlazarCategoria(repintar);
  };
  if (!ctx.categoria) ctx.categoria = ctx.torneo.categorias[0];
  repintar();
}

/** "Invitar a inscribirse": comparte el flyer con un texto armado y el link de inscripción. */
async function abrirInvitacion() {
  const t = ctx.torneo;
  const enlace = `${CLUB.sitio || location.origin}/torneo.html?t=${encodeURIComponent(t.slug)}#inscribirse`;
  const m = modal({
    titulo: "Invitar a inscribirse",
    contenido: `
      <div class="invitar">
        ${t.afiche_url ? `<img class="invitar__flyer" src="${escapar(t.afiche_url)}" alt="Flyer de ${escapar(t.nombre)}">` : ""}
        <label class="invitar__et" for="inv-texto">Mensaje (lo podés editar)</label>
        <textarea id="inv-texto" rows="7">${escapar(textoInvitacion(t, enlace))}</textarea>
        <div class="invitar__acciones">
          <button class="btn btn--primario btn--bloque" type="button" data-inv="compartir">📤 Compartir ${t.afiche_url ? "flyer y mensaje" : "mensaje"}</button>
          <a class="btn btn--wsp" target="_blank" rel="noopener" data-inv="wa" href="#">WhatsApp</a>
          <a class="btn btn--secundario" href="compartir.html?t=${encodeURIComponent(t.slug)}&tipo=invitacion">📱 Historia de Instagram</a>
          ${t.afiche_url ? `<button class="btn btn--fantasma" type="button" data-inv="descargar">⬇ Descargar flyer</button>` : ""}
          <button class="btn btn--fantasma" type="button" data-inv="copiar">🔗 Copiar link</button>
        </div>
      </div>`,
  });
  const texto = () => m.nodo.querySelector("#inv-texto").value;
  const archivoFlyer = async () => {
    if (!t.afiche_url) return null;
    const r = await fetch(t.afiche_url, { mode: "cors" });
    const blob = await r.blob();
    const ext = (blob.type.split("/")[1] || "jpg").replace("jpeg", "jpg");
    return new File([blob], `flyer-${t.slug}.${ext}`, { type: blob.type || "image/jpeg" });
  };
  m.nodo.onclick = async (e) => {
    const b = e.target.closest("[data-inv]");
    if (!b) return;
    const a = b.dataset.inv;
    if (a === "wa") { b.href = `https://wa.me/?text=${encodeURIComponent(texto())}`; return; }
    if (a === "copiar") {
      try { await navigator.clipboard.writeText(enlace); toast("Link copiado."); } catch { toast(enlace, "info", 6000); }
      return;
    }
    if (a === "descargar") {
      await conBoton(b, async () => {
        const f = await archivoFlyer();
        const url = URL.createObjectURL(f);
        const el = Object.assign(document.createElement("a"), { href: url, download: f.name });
        document.body.appendChild(el); el.click(); el.remove();
        setTimeout(() => URL.revokeObjectURL(url), 4000);
      });
      return;
    }
    if (a === "compartir") {
      try {
        const f = await archivoFlyer().catch(() => null);
        if (f && navigator.canShare?.({ files: [f] })) return await navigator.share({ files: [f], text: texto(), title: t.nombre });
        if (navigator.share) return await navigator.share({ text: texto(), title: t.nombre });
      } catch (err) {
        if (err?.name === "AbortError") return;
      }
      window.open(`https://wa.me/?text=${encodeURIComponent(texto())}`, "_blank", "noopener");
    }
  };
}

/** Datos estructurados (SportsEvent) para que Google muestre el torneo como evento. */
function datosParaGoogle(t) {
  try {
    const url = `https://rinconpadel.com.ar/torneo.html?t=${encodeURIComponent(t.slug)}`;
    const desc = (t.descripcion || `Torneo de pádel ${t.categorias?.join(", ") || ""} en Rincón Pádel, Villaguay, Entre Ríos.`).slice(0, 300);
    document.querySelector('meta[name="description"]')?.setAttribute("content", desc);
    // Dirección única de este torneo para Google (canonical) y para compartir (og:url).
    let can = document.querySelector('link[rel="canonical"]');
    if (!can) { can = document.createElement("link"); can.rel = "canonical"; document.head.append(can); }
    can.href = url;
    document.querySelector('meta[property="og:url"]')?.setAttribute("content", url);
    document.querySelector('meta[property="og:title"]')?.setAttribute("content", `${t.nombre} · Torneo de pádel en Villaguay`);
    document.querySelector('meta[property="og:description"]')?.setAttribute("content", desc);
    const ld = {
      "@context": "https://schema.org", "@type": "SportsEvent", name: t.nombre, url, description: desc, sport: "Padel",
      startDate: t.fecha_inicio, endDate: t.fecha_fin || t.fecha_inicio,
      eventStatus: `https://schema.org/${t.estado === "cancelado" ? "EventCancelled" : "EventScheduled"}`, eventAttendanceMode: "https://schema.org/OfflineEventAttendanceMode",
      image: [t.afiche_url ? new URL(t.afiche_url, location.href).href : "https://rinconpadel.com.ar/assets/og-rinconpadel.jpg"],
      location: { "@type": "SportsActivityLocation", name: "Rincón Pádel", address: { "@type": "PostalAddress", streetAddress: "Buenos Aires y Cinto", addressLocality: "Villaguay", addressRegion: "Entre Ríos", addressCountry: "AR" } },
      organizer: { "@type": "Organization", name: "Rincón Pádel", url: "https://rinconpadel.com.ar/" },
      ...(t.precio_inscripcion ? { offers: { "@type": "Offer", price: t.precio_inscripcion, priceCurrency: "ARS", url, availability: S.estadoInscripcion(t).abierta ? "https://schema.org/InStock" : "https://schema.org/SoldOut" } } : {}),
    };
    const s = document.createElement("script");
    s.type = "application/ld+json"; s.textContent = JSON.stringify(ld);
    document.head.append(s);
  } catch (e) { console.warn(e); }
}
