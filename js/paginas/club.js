/** Página "El club": servicios, cómo llegar, reseñas, eventos, reglas y preguntas frecuentes. */
import { montarLayout } from "../nav.js";
import { CLUB } from "../config.js";
import { SERVICIOS, REGLAS, FAQ, CONTACTOS, RESENAS } from "../club-info.js";
import { obtenerPerfil, celularLegible } from "../auth.js";
import { enviarConsultaEvento } from "../servicios/consultas.js";
import { $, escapar, conBoton, datosFormulario } from "../ui.js";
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

// Reseñas
$("#btn-resena").href = RESENAS.link;
$("#btn-ver-resenas").href = RESENAS.link;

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
  if (!f.nombre.value) f.nombre.value = `${p.nombre || ""} ${p.apellido || ""}`.trim();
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
