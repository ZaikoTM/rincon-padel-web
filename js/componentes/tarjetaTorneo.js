import { nombreLargo } from "../padel/categorias.js";
import { fechaHoraTexto } from "../padel/mensajes.js";
/** Tarjeta de torneo (lista de torneos e inicio), estilo PadelCalendar con estética Rincón Pádel. */
import { escapar } from "../ui.js";
import { partesDia, formatoPesos } from "../padel/tiempo.js";
import { torneoTerminado } from "../padel/vigencia.js";

export const ESTADOS_TORNEO = {
  borrador: "Borrador",
  inscripcion: "Inscripciones abiertas",
  en_curso: "En juego",
  finalizado: "Finalizado",
};

/** Etiqueta del torneo: si ya pasó su fecha es "Finalizado", aunque nadie lo haya marcado en el panel. */
export function etiquetaTorneo(t) {
  if (t.estado === "cancelado") return { estado: "cancelada", texto: "Cancelado" }; // se cancela con su botón, no desde "Editar"
  const estado = torneoTerminado(t) ? "finalizado" : t.estado;
  const cerrada = estado === "inscripcion" && t.cierre_inscripcion && new Date(t.cierre_inscripcion) <= new Date();
  return { estado, texto: cerrada ? "Inscripción cerrada" : ESTADOS_TORNEO[estado] || estado };
}

export function rangoFechas(t) {
  const a = partesDia(t.fecha_inicio);
  if (!t.fecha_fin || t.fecha_fin === t.fecha_inicio) return `${a.corto} ${a.numero} ${a.mes}`;
  const b = partesDia(t.fecha_fin);
  return a.mes === b.mes ? `${a.numero} al ${b.numero} de ${a.mes}` : `${a.numero} ${a.mes} al ${b.numero} ${b.mes}`;
}

export function tarjetaTorneo(t) {
  const p = partesDia(t.fecha_inicio);
  const et = etiquetaTorneo(t);
  const url = `torneo.html?t=${encodeURIComponent(t.slug)}`;
  return `
  <article class="tarjeta torneo-card ${et.estado === "inscripcion" ? "tarjeta--destacada" : ""}">
    <a class="torneo-card__afiche" href="${url}" aria-label="${escapar(t.nombre)}">
      ${t.afiche_url ? `<img src="${escapar(t.afiche_url)}" alt="" loading="lazy">` : `<span class="torneo-card__copa" aria-hidden="true">🏆</span>`}
      <span class="torneo-card__fecha"><small>${p.mes}</small><strong>${p.numero}</strong></span>
    </a>
    <div class="torneo-card__cuerpo">
      <div><span class="estado estado--${et.estado}">${et.texto}</span></div>
      <h3 style="margin:0"><a href="${url}" style="color:inherit">${escapar(t.nombre)}</a></h3>
      <div class="chips">${(t.categorias || []).map((c) => `<span class="chip">${escapar(c)}</span>`).join("")}</div>
      <div class="texto-suave" style="font-size:.9rem">${rangoFechas(t)}${t.precio_inscripcion ? ` · Inscripción ${formatoPesos(t.precio_inscripcion)} por jugador` : ""}${t.formato_partido === "americano4" ? " · Americano a 4 games" : ""}</div>
      <div class="chips">
        ${et.estado === "inscripcion" && !(t.cierre_inscripcion && new Date(t.cierre_inscripcion) < new Date()) ? `<a class="btn btn--primario btn--chico" href="${url}#inscribirse">Inscribirse</a><a class="btn btn--fantasma btn--chico" href="${url}#inscriptos">Ver inscriptos</a>` : `<a class="btn btn--secundario btn--chico" href="${url}">${et.estado === "finalizado" ? "Ver resultados" : "Ver torneo"}</a>`}
      </div>
    </div>
  </article>`;
}

/** Texto de invitación para acompañar la imagen. */
export function textoInvitacion(t, enlace) {
  return [
    `🎾 ¡Se viene el ${t.nombre} en Rincón Pádel!`,
    `📅 ${rangoFechas(t)}`,
    `🏷️ Categorías: ${t.categorias.map(nombreLargo).join(", ")}`,
    t.precio_inscripcion ? `💵 Inscripción: ${formatoPesos(t.precio_inscripcion)} por jugador` : "",
    t.cierre_inscripcion ? `⏳ Inscripciones hasta el ${fechaHoraTexto(t.cierre_inscripcion)}` : "",
    `👉 Anotate acá: ${enlace}`,
  ].filter(Boolean).join("\n");
}

