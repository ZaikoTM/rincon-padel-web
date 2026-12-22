/** Página "El club": servicios, cómo llegar, reseñas, eventos, reglas y preguntas frecuentes. */
import { montarLayout } from "../nav.js";
import { CLUB } from "../config.js";
import { SERVICIOS, REGLAS, FAQ, CONTACTOS, RESENAS } from "../club-info.js";
import { obtenerPerfil, celularLegible } from "../auth.js";
import { enviarConsultaEvento } from "../servicios/consultas.js";
import { $, escapar, conBoton, datosFormulario, modal, toast, confirmar } from "../ui.js";
import { listarAprobadas, miResena, guardarResena, borrarResena, promedio, estrellasTexto } from "../servicios/resenas.js";
import { HTML_EXITO } from "../animaciones.js";
import { hoyAR } from "../padel/tiempo.js";

montarLayout();

const normal = (t) => String(t || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

// Servicios
$("#lista-servicios").innerHTML = SERVICIOS.map((s) => `
  <article class="servicio">
    <span class="servicio__icono" aria-hidden="true">${s.icono}</span>
    <h3>${escapar(s.titulo)}</h3>
    <p>${escapar(s.texto)}</p>
    ${s.enlace ? `<a class="servicio__link" href="${s.enlace}">${s.accion} →</a>` : ""}
  </article>`).join("");

// Reglas
$("#lista-reglas").innerHTML = REGLAS.map((r) => `<li>${escapar(r)}</li>`).join("");

// Cómo llegar (el mapa se carga cuando está por verse)
const m = CLUB.mapa || {};
const lugar = CLUB.direccion ? `${CLUB.direccion}, ${CLUB.ciudad}` : CLUB.ciudad || "";
const destino = m.lat ? `${m.lat},${m.lng}` : lugar;
$("#ubi-direccion").textContent = CLUB.direccion || CLUB.nombre;
$("#ubi-ciudad").textContent = CLUB.ciudad || "";
$("#ubi-como-llegar").href = `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(destino)}`;
$("#ubi-abrir").href = m.link || `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(destino)}`;
const contMapa = $("#mapa");
const cargarMapa = () => {
  contMapa.innerHTML = `<iframe title="Mapa: ${escapar(lugar)}" src="https://www.google.com/maps?q=${encodeURIComponent(destino)}&z=16&hl=es&output=embed" loading="lazy" referrerpolicy="no-referrer-when-downgrade" allowfullscreen></iframe>`;
};
if ("IntersectionObserver" in window) {
  const io = new IntersectionObserver((e) => { if (e.some((x) => x.isIntersecting)) { io.disconnect(); cargarMapa(); } }, { rootMargin: "300px" });
  io.observe(contMapa);
} else cargarMapa();

// Reseñas: las de la web (aprobadas por el admin) + link a Google.
$("#btn-resena").href = RESENAS.link;
const fechaCorta = (iso) => new Date(iso).toLocaleDateString("es-AR", { day: "numeric", month: "short", year: "numeric", timeZone: "America/Argentina/Buenos_Aires" });
let mia = null;

async function pintarResenas() {
  const cont = $("#lista-resenas");
  try {
    const [lista, perfil] = await Promise.all([listarAprobadas(), obtenerPerfil().catch(() => null)]);
    mia = perfil ? await miResena(perfil.id).catch(() => null) : null;
    const p = promedio(lista);
    if (p) $("#resenas-resumen").innerHTML = `<span class="resenas-promedio"><span class="resena__estrellas" aria-hidden="true">${estrellasTexto(p)}</span> ${p.toFixed(1).replace(".", ",")} de 5</span> · ${lista.length} ${lista.length === 1 ? "reseña" : "reseñas"} de jugadores`;
    $("#btn-mi-resena").textContent = mia ? "✏️ Editar mi reseña" : "✍️ Escribir mi reseña";
    const aviso = mia && mia.estado !== "aprobada"
      ? `<div class="aviso" style="grid-column:1/-1">${mia.estado === "pendiente" ? "⏳ Tu reseña está en revisión: la vas a ver acá cuando la aprueben." : "Tu reseña no se publicó. Podés editarla y mandarla de nuevo."}</div>`
      : "";
    cont.innerHTML = aviso + lista.map((r) => `
      <article class="resena ${mia && r.id === mia.id ? "resena--mia" : ""}">
        <div class="resena__cab"><b>${escapar(r.nombre)}</b><span class="resena__estrellas" aria-label="${r.estrellas} de 5 estrellas">${estrellasTexto(r.estrellas)}</span></div>
        <p>${escapar(r.texto)}</p>
        <small>${fechaCorta(r.creado_en)}</small>
        ${r.respuesta ? `<div class="resena__respuesta"><b>Rincón Pádel:</b> ${escapar(r.respuesta)}</div>` : ""}
      </article>`).join("");
  } catch (e) {
    console.warn("reseñas", e);
  }
}

$("#btn-mi-resena").onclick = async () => {
  const perfil = await obtenerPerfil().catch(() => null);
  if (!perfil) {
    location.href = "login.html?volver=" + encodeURIComponent("club.html?resena=1");
    return;
  }
  let estrellas = mia?.estrellas || 0;
  const m = modal({
    titulo: mia ? "Editar mi reseña" : "Mi reseña de Rincón Pádel",
    contenido: `<form class="form" id="f-resena">
      <div class="campo"><label>¿Cuántas estrellas?</label>
        <div class="estrellas-elegir" role="radiogroup" aria-label="Estrellas">${[1, 2, 3, 4, 5].map((n) => `<button type="button" role="radio" data-n="${n}" aria-checked="${n <= estrellas}" aria-label="${n} estrella${n > 1 ? "s" : ""}">★</button>`).join("")}</div></div>
      <div class="campo"><label for="r-texto">Tu opinión</label><textarea id="r-texto" rows="4" maxlength="500" placeholder="¿Qué te gustó? ¿Qué mejorarías?">${escapar(mia?.texto || "")}</textarea><small class="texto-suave">Se publica con tu nombre y la inicial del apellido, después de que el club la revise.</small></div>
      <button class="btn btn--primario btn--bloque" type="submit">${mia ? "Guardar cambios" : "Enviar reseña"}</button>
      ${mia ? `<button class="btn btn--fantasma btn--bloque" type="button" id="r-borrar" style="margin-top:8px">Borrar mi reseña</button>` : ""}
    </form>`,
  });
  const f = m.nodo.querySelector("#f-resena");
  const marcar = () => f.querySelectorAll("[data-n]").forEach((b) => b.setAttribute("aria-checked", Number(b.dataset.n) <= estrellas));
  f.querySelector(".estrellas-elegir").onclick = (e) => { const b = e.target.closest("[data-n]"); if (b) { estrellas = Number(b.dataset.n); marcar(); } };
  f.onsubmit = (e) => {
    e.preventDefault();
    conBoton(e.submitter, async () => {
      await guardarResena(perfil, { estrellas, texto: f.querySelector("#r-texto").value }, mia);
      m.cerrar();
      toast("¡Gracias! Tu reseña se publica cuando el club la revise.");
      pintarResenas();
    });
  };
  f.querySelector("#r-borrar")?.addEventListener("click", async (e) => {
    if (!(await confirmar("¿Borrar tu reseña?", { si: "Borrar", peligro: true }))) return;
    await conBoton(e.target, async () => { await borrarResena(mia.id); m.cerrar(); toast("Reseña borrada."); pintarResenas(); });
  });
};
pintarResenas().then(() => {
  if (new URLSearchParams(location.search).has("resena")) {
    history.replaceState(null, "", "club.html#resenas");
    document.getElementById("resenas")?.scrollIntoView({ block: "start" });
    $("#btn-mi-resena").click();
  }
});

// Preguntas frecuentes
function pintarFaq(filtro = "") {
  const f = normal(filtro).trim();
  const lista = f ? FAQ.filter((x) => normal(x.p + " " + x.r + " " + x.claves).includes(f)) : FAQ;
  $("#lista-faq").innerHTML = lista.length
    ? lista.map((x, i) => `
      <details class="faq__item" ${f && i === 0 ? "open" : ""}>
        <summary>${escapar(x.p)}</summary>
        <div class="faq__resp"><p>${escapar(x.r)}</p>${x.enlace ? `<a href="${escapar(x.enlace)}" ${x.enlace.startsWith("http") ? 'target="_blank" rel="noopener"' : ""}>Ver más →</a>` : ""}</div>
      </details>`).join("")
    : `<div class="tarjeta vacio">No encontramos esa pregunta. Probá con otra palabra o escribinos.</div>`;
}
pintarFaq();
$("#faq-buscar").addEventListener("input", (e) => pintarFaq(e.target.value));

const mensajeWsp = encodeURIComponent("Hola! Tengo una consulta sobre Rincón Pádel: ");
$("#faq-contactos").innerHTML =
  `<button class="btn btn--secundario btn--chico" type="button" data-abrir-asistente>💬 Preguntar al asistente</button>` +
  CONTACTOS.map((c) => `<a class="btn btn--wsp btn--chico" href="https://wa.me/${c.whatsapp}?text=${mensajeWsp}" target="_blank" rel="noopener">WhatsApp ${escapar(c.nombre)}</a>`).join("");

// Datos estructurados para Google (preguntas frecuentes)
$("#ld-faq").textContent = JSON.stringify({
  "@context": "https://schema.org",
  "@type": "FAQPage",
  mainEntity: FAQ.map((x) => ({ "@type": "Question", name: x.p, acceptedAnswer: { "@type": "Answer", text: x.r } })),
});

// Formulario de eventos
const f = $("#form-evento");
f.fecha.min = hoyAR();
obtenerPerfil().then((p) => {
  if (!p) return;
  if (!f.nombre.value) f.nombre.value = `${p.apellido || ""} ${p.nombre || ""}`.trim();
  if (!f.celular.value && p.celular) f.celular.value = celularLegible(p.celular);
}).catch(() => {});

f.onsubmit = (e) => {
  e.preventDefault();
  conBoton(e.submitter, async () => {
    const perfil = await obtenerPerfil().catch(() => null);
    const d = datosFormulario(f);
    const c = await enviarConsultaEvento(d, perfil);
    const texto = encodeURIComponent(`Hola! Soy ${c.nombre}. Quiero consultar por un evento en Rincón Pádel el ${c.fecha.split("-").reverse().join("/")}${c.personas ? ` para ${c.personas} personas` : ""}. ${c.mensaje || ""}`);
    f.outerHTML = `<div class="tarjeta centrado" id="evento-ok">${HTML_EXITO}<h3>¡Consulta enviada!</h3>
      <p class="texto-suave">El club ya la recibió y te va a responder por WhatsApp. Si querés acelerar, escribiles directo:</p>
      <div class="acciones-fila" style="justify-content:center">${CONTACTOS.map((x) => `<a class="btn btn--wsp btn--chico" href="https://wa.me/${x.whatsapp}?text=${texto}" target="_blank" rel="noopener">WhatsApp ${escapar(x.nombre)}</a>`).join("")}</div></div>`;
  });
};
