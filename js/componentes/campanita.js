/**
 * Campanita de notificaciones del admin (nuevas reservas, señas pagadas, inscripciones, consultas, alertas).
 * Solo se monta para administradores. Revisa cada minuto mientras la pestaña está a la vista.
 */
import { listarNotificaciones, marcarNotificacionesLeidas } from "../servicios/consultas.js";
import { escapar } from "../ui.js";

const ICONO = { reserva: "📅", pago: "💸", cancelacion: "❌", inscripcion: "🏆", consulta: "💬", alerta: "🔔" };
const hace = (iso) => {
  const m = Math.round((Date.now() - new Date(iso)) / 60000);
  if (m < 1) return "recién";
  if (m < 60) return `hace ${m} min`;
  const h = Math.round(m / 60);
  if (h < 24) return `hace ${h} h`;
  return new Date(iso).toLocaleDateString("es-AR", { day: "numeric", month: "short" });
};

export function montarCampanita(dondeAntesDe) {
  if (!dondeAntesDe || document.querySelector(".campanita")) return;
  const caja = document.createElement("div");
  caja.className = "campanita";
  caja.innerHTML = `
    <button type="button" class="campanita__btn" aria-label="Notificaciones" aria-expanded="false" aria-haspopup="true">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 8a6 6 0 1 1 12 0c0 7 3 8 3 8H3s3-1 3-8"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/></svg>
      <span class="campanita__num" hidden>0</span>
    </button>
    <div class="campanita__panel" hidden role="region" aria-label="Notificaciones">
      <div class="campanita__cab"><strong>Notificaciones</strong><button type="button" class="enlace-boton" data-leer>Marcar todas como leídas</button></div>
      <div class="campanita__lista" aria-live="polite"></div>
    </div>`;
  dondeAntesDe.parentNode.insertBefore(caja, dondeAntesDe);
  const btn = caja.querySelector(".campanita__btn");
  const num = caja.querySelector(".campanita__num");
  const panel = caja.querySelector(".campanita__panel");
  const listaEl = caja.querySelector(".campanita__lista");
  let lista = [];
  let anterior = null;

  async function cargar() {
    try {
      lista = await listarNotificaciones(30);
    } catch (e) {
      console.warn("[RinconPadel] notificaciones", e);
      return;
    }
    const sinLeer = lista.filter((n) => !n.leida).length;
    num.hidden = !sinLeer;
    num.textContent = sinLeer > 9 ? "9+" : String(sinLeer);
    btn.setAttribute("aria-label", sinLeer ? `Notificaciones: ${sinLeer} sin leer` : "Notificaciones");
    if (anterior !== null && sinLeer > anterior) {
      btn.classList.remove("campanita__btn--sonar");
      void btn.offsetWidth;
      btn.classList.add("campanita__btn--sonar");
    }
    anterior = sinLeer;
    pintar();
  }

  function pintar() {
    listaEl.innerHTML = lista.length
      ? lista.map((n) => `
        <a class="campanita__item ${n.leida ? "" : "campanita__item--nueva"}" href="${escapar(n.enlace || "admin.html")}">
          <span class="campanita__ico" aria-hidden="true">${ICONO[n.tipo] || "•"}</span>
          <span class="campanita__txt"><strong>${escapar(n.titulo)}</strong><span>${escapar(n.detalle || "")}</span></span>
          <time>${escapar(hace(n.creado_en))}</time>
        </a>`).join("")
      : `<p class="campanita__vacio">No hay notificaciones todavía.</p>`;
  }

  const abrir = (si) => {
    panel.hidden = !si;
    btn.setAttribute("aria-expanded", String(si));
  };
  btn.onclick = (e) => {
    e.stopPropagation();
    abrir(panel.hidden);
  };
  caja.querySelector("[data-leer]").onclick = async () => {
    await marcarNotificacionesLeidas(lista);
    await cargar();
  };
  document.addEventListener("click", (e) => { if (!caja.contains(e.target)) abrir(false); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !panel.hidden) { abrir(false); btn.focus(); } });

  cargar();
  setInterval(() => { if (document.visibilityState === "visible") cargar(); }, 60000);
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") cargar(); });
}
