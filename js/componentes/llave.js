/**
 * Dibujo del cuadro eliminatorio (página pública y panel).
 * Cada ronda es una columna; los partidos se alinean con los dos que los alimentan
 * y se unen con líneas. En el celular se desliza de costado, ronda por ronda.
 */
import { escapar } from "../ui.js";

const fmtDia = new Intl.DateTimeFormat("es-AR", { timeZone: "America/Argentina/Buenos_Aires", weekday: "short", day: "2-digit", month: "2-digit" });
const fmtHora = new Intl.DateTimeFormat("es-AR", { timeZone: "America/Argentina/Buenos_Aires", hour: "2-digit", minute: "2-digit", hour12: false });

function partidoHTML(p, nombreDe, editable) {
  const sets = p.sets || [];
  const fila = (id, k) => {
    const gano = p.ganador && p.ganador === id;
    const texto = id ? nombreDe(id) : p["etiqueta" + k] || (p.bye ? "Pasa directo" : "A definir");
    return `<div class="llave__pareja ${gano ? "llave__pareja--gano" : ""} ${id ? "" : "llave__pareja--vacia"}">
      <span class="llave__nombre" title="${escapar(texto)}">${escapar(texto)}</span>
      <span class="llave__sets">${sets.map((s) => `<b class="${s[k - 1] > s[2 - k] ? "gana" : ""}">${s[k - 1]}</b>`).join("")}</span></div>`;
  };
  const cab = p.en_vivo
    ? `<div class="partido__cab partido__cab--vivo"><span>● EN VIVO</span><span>${escapar(p.marcador_vivo || "")}</span></div>`
    : p.bye ? `<div class="partido__cab partido__cab--tenue"><span>Libre</span><span></span></div>`
    : p.inicio ? `<div class="partido__cab"><span>${fmtDia.format(new Date(p.inicio))}</span><span>${fmtHora.format(new Date(p.inicio))}</span></div>`
    : `<div class="partido__cab partido__cab--tenue"><span>Horario a definir</span><span></span></div>`;
  // Lugar sin partido (llaves desparejas): se deja el hueco para que el cuadro siga alineado.
  if (p.bye && !p.pareja1 && !p.pareja2 && !p.etiqueta1 && !p.etiqueta2) return `<div class="llave__partido llave__partido--bye llave__partido--hueco" aria-hidden="true"></div>`;
  const titulo = p.nombre_partido && !p.bye ? `<div class="llave__nombre-partido">${escapar(p.nombre_partido)}</div>` : "";
  return `<div class="llave__partido ${p.en_vivo ? "llave__partido--vivo" : ""} ${p.bye ? "llave__partido--bye" : ""}">${titulo}${cab}${fila(p.pareja1, 1)}${fila(p.pareja2, 2)}${editable && !p.bye ? `<button class="llave__editar" data-editar-llave="${p.id}">Cambiar</button>` : ""}</div>`;
}

export function dibujarLlave(rondas, nombreDe, { editable = false } = {}) {
  if (!rondas.length) return `<div class="tarjeta vacio">La llave todavía no está armada.</div>`;
  const final = rondas[rondas.length - 1].partidos[0];
  const campeon = final && final.ganador ? nombreDe(final.ganador) : null;
  const columnas = rondas.map((r, i) => {
    const ultima = i === rondas.length - 1;
    return `<div class="llave__ronda"><h4>${escapar(r.nombre)}</h4><div class="llave__col">${r.partidos
      .map((p) => `<div class="llave__slot ${ultima ? "" : "llave__slot--sale"} ">${i > 0 ? '<i class="llave__entrada"></i>' : ""}${partidoHTML(p, nombreDe, editable)}</div>`)
      .join("")}</div></div>`;
  }).join("");
  const copa = `<div class="llave__ronda llave__ronda--campeon"><h4>Campeón</h4><div class="llave__col"><div class="llave__slot"><i class="llave__entrada"></i>
    <div class="llave__campeon ${campeon ? "" : "llave__campeon--vacio"}"><span class="llave__copa">🏆</span><span>${escapar(campeon || "A definir")}</span></div></div></div></div>`;
  return `<div class="llave-envoltura"><p class="llave__ayuda">Deslizá para ver todas las rondas →</p><div class="llave">${columnas}${copa}</div></div>`;
}
