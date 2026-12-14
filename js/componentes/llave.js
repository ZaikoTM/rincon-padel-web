/** Dibujo del cuadro eliminatorio (página pública y panel). */
import { escapar } from "../ui.js";

const fmtDia = new Intl.DateTimeFormat("es-AR", { timeZone: "America/Argentina/Buenos_Aires", weekday: "short", day: "2-digit", month: "2-digit" });
const fmtHora = new Intl.DateTimeFormat("es-AR", { timeZone: "America/Argentina/Buenos_Aires", hour: "2-digit", minute: "2-digit", hour12: false });

export function dibujarLlave(rondas, nombreDe, { editable = false } = {}) {
  if (!rondas.length) return `<div class="tarjeta vacio">La llave todavía no está armada.</div>`;
  return `<div class="llave">${rondas.map((r) => `<div class="llave__ronda"><h4>${escapar(r.nombre)}</h4>${r.partidos.map((p) => {
    const fila = (id, k) => `<div class="llave__pareja ${p.ganador && p.ganador === id ? "llave__pareja--gano" : ""} ${id ? "" : "llave__pareja--vacia"}"><span>${escapar(id ? nombreDe(id) : p.bye ? "—" : "A definir")}</span><span>${(p.sets || []).map((s) => s[k - 1]).join(" ")}</span></div>`;
    const cab = p.en_vivo ? `<div class="partido__cab partido__cab--vivo"><span>● EN VIVO</span><span>${escapar(p.marcador_vivo || "")}</span></div>`
      : p.inicio ? `<div class="partido__cab"><span>${fmtDia.format(new Date(p.inicio))}</span><span>${fmtHora.format(new Date(p.inicio))}</span></div>` : "";
    return `<div class="llave__partido ${p.en_vivo ? "llave__partido--vivo" : ""}">${cab}${fila(p.pareja1, 1)}${fila(p.pareja2, 2)}${editable && !p.bye ? `<button class="llave__editar" data-editar-llave="${p.id}">Cambiar</button>` : ""}</div>`;
  }).join("")}</div>`).join("")}</div>`;
}

