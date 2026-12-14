/**
 * RINCÓN PÁDEL — asistente.js
 * Asistente de preguntas del club. Responde con la información de club-info.js (sin IA ni costos).
 * Si no sabe, ofrece escribirle por WhatsApp a Horacio o Augusto con la pregunta ya escrita.
 * Se carga recién cuando alguien toca el botón, para no frenar la página.
 */
import { FAQ, CONTACTOS } from "./club-info.js";
import { escapar } from "./ui.js";

const normal = (t) => String(t || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9ñ ]/g, " ");
const VACIAS = new Set("club rincon padel el la los las un una unos unas de del al a y o que en es se me mi tu te por para con como cual cuales hay hola buenas buen dia tardes noches quiero queria saber puedo pueden tienen tiene hacer donde cuando cuanto esta estan son lo le les su sus si no ya".split(" "));
const raiz = (p) => p.slice(0, 5);
const palabras = (t) => normal(t).split(/\s+/).filter((p) => p.length > 2 && !VACIAS.has(p)).map(raiz);

const INDICE = FAQ.map((x) => ({ x, claves: new Set([...palabras(x.claves), ...palabras(x.p)]) }));

/** Devuelve la mejor respuesta o null si no está seguro. Exportada para las pruebas. */
export function responder(pregunta) {
  const t = normal(pregunta).trim();
  if (!t) return null;
  if (/^(hola|buenas|buen dia|buenas tardes|buenas noches|que tal)\b/.test(t) && t.split(" ").length <= 3) {
    return { saludo: true, r: "¡Hola! Soy el asistente de Rincón Pádel. Preguntame por turnos, precios, torneos, clases, servicios o cómo llegar." };
  }
  if (/^(gracias|genial|perfecto|listo|dale|ok)\b/.test(t)) return { saludo: true, r: "¡De nada! Te esperamos en la cancha. 🎾" };
  const ps = palabras(t);
  if (!ps.length) return null;
  let mejor = null, puntaje = 0;
  for (const it of INDICE) {
    const n = ps.filter((p) => it.claves.has(p)).length;
    const s = n / Math.max(2, ps.length * 0.8);
    if (n && s > puntaje) { puntaje = s; mejor = it.x; }
  }
  return puntaje >= 0.34 ? mejor : null;
}

const SUGERENCIAS = ["¿Cuánto sale la cancha?", "¿Qué pasa si llueve?", "¿Tienen parrilla?", "¿Dan clases?", "¿Dónde queda?"];

let panel = null;
let perfilCache;

export function abrirAsistente() {
  if (panel) { panel.hidden = false; panel.querySelector("input").focus(); return; }
  panel = document.createElement("section");
  panel.className = "asistente";
  panel.setAttribute("role", "dialog");
  panel.setAttribute("aria-label", "Asistente de Rincón Pádel");
  panel.innerHTML = `
    <header class="asistente__cab">
      <img src="assets/icons/favicon-32.png" alt="" width="28" height="28">
      <div><strong>Asistente Rincón Pádel</strong><span><i></i>Responde al instante</span></div>
      <button type="button" class="asistente__cerrar" aria-label="Cerrar asistente">✕</button>
    </header>
    <div class="asistente__msgs" aria-live="polite"></div>
    <div class="asistente__sug">${SUGERENCIAS.map((s) => `<button type="button" data-sug>${escapar(s)}</button>`).join("")}</div>
    <form class="asistente__form">
      <input type="text" maxlength="300" placeholder="Escribí tu pregunta…" aria-label="Tu pregunta" autocomplete="off">
      <button type="submit" class="btn btn--primario" aria-label="Enviar">➤</button>
    </form>`;
  document.body.appendChild(panel);
  const msgs = panel.querySelector(".asistente__msgs");
  const input = panel.querySelector("input");

  const agregar = (quien, html) => {
    const d = document.createElement("div");
    d.className = `asistente__msg asistente__msg--${quien}`;
    d.innerHTML = html;
    msgs.appendChild(d);
    msgs.scrollTop = msgs.scrollHeight;
    return d;
  };
  const escribiendo = () => agregar("bot", `<span class="asistente__puntos"><i></i><i></i><i></i></span>`);

  const preguntar = async (texto) => {
    const q = texto.trim();
    if (!q) return;
    agregar("yo", escapar(q));
    input.value = "";
    const tipeo = escribiendo();
    await new Promise((r) => setTimeout(r, 450));
    tipeo.remove();
    const res = responder(q);
    if (res) {
      const link = res.enlace ? ` <a href="${escapar(res.enlace)}" ${res.enlace.startsWith("http") ? 'target="_blank" rel="noopener"' : ""}>Ver más →</a>` : "";
      agregar("bot", `${escapar(res.r)}${link}`);
      if (!res.saludo) agregar("bot", `<span class="asistente__chico">¿Te sirvió? Si necesitás algo más, escribime otra pregunta.</span>`);
      return;
    }
    const msg = encodeURIComponent(`Hola! Les escribo desde la web de Rincón Pádel. Mi consulta: ${q}`);
    agregar("bot", `Esa no la sé responder, pero los encargados te contestan por WhatsApp:
      <div class="asistente__wsp">${CONTACTOS.map((c) => `<a class="btn btn--wsp btn--chico" href="https://wa.me/${c.whatsapp}?text=${msg}" target="_blank" rel="noopener">Escribir a ${escapar(c.nombre)}</a>`).join("")}</div>`);
    // Guarda la pregunta para que el club vea qué conviene sumar (no frena si falla).
    try {
      const [{ guardarPreguntaAsistente }, { obtenerPerfil }] = await Promise.all([import("./servicios/consultas.js"), import("./auth.js")]);
      if (perfilCache === undefined) perfilCache = await obtenerPerfil().catch(() => null);
      await guardarPreguntaAsistente(q, perfilCache);
    } catch (e) {
      console.warn("[RinconPadel] No se guardó la pregunta del asistente", e);
    }
  };

  agregar("bot", "¡Hola! 👋 Soy el asistente de Rincón Pádel. ¿En qué te ayudo?");
  panel.querySelector(".asistente__cerrar").onclick = cerrar;
  panel.addEventListener("keydown", (e) => { if (e.key === "Escape") cerrar(); });
  panel.querySelector(".asistente__sug").onclick = (e) => {
    const b = e.target.closest("[data-sug]");
    if (b) preguntar(b.textContent);
  };
  panel.querySelector("form").onsubmit = (e) => { e.preventDefault(); preguntar(input.value); };
  input.focus();
}

function cerrar() {
  if (!panel) return;
  panel.hidden = true;
  document.querySelector(".asistente-boton")?.focus();
}
