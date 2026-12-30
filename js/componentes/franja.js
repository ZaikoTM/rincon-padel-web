/** Dibujo de una franja (mañana, tarde o noche) con sus horarios: lo usan Turnos y Clases. */
const ICONO_FRANJA = {
  manana: '<circle cx="12" cy="15" r="4"/><path d="M12 5v3M4 15h2M18 15h2M6.3 9.3l1.5 1.5M17.7 9.3l-1.5 1.5M3 20h18"/>',
  tarde: '<circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.5 1.5M16.9 16.9l1.5 1.5M18.4 5.6l-1.5 1.5M7.1 16.9l-1.5 1.5"/>',
  noche: '<path d="M20 14A8 8 0 1 1 10 4a6.5 6.5 0 0 0 10 10z"/>',
};
/** Mañana, tarde o noche. En pantallas anchas el CSS lo desarma y queda la grilla entera (css/marca.css, "Turnos"). */
export function franjaHtml(f, celda) {
  const libres = f.horarios.filter((h) => h.libre);
  // En el celular van de a tres: los que sobran se ensanchan para que la última fila quede completa.
  const ubicacion = new Map([[libres.at(-1), "horario--ultimo"], [libres.at(-2), "horario--anteultimo"]]);
  return `<section class="franja" aria-label="${f.nombre}">
    <div class="franja__cab"><svg viewBox="0 0 24 24" aria-hidden="true">${ICONO_FRANJA[f.id]}</svg>${f.nombre}<small>${f.libres ? `${f.libres} libre${f.libres > 1 ? "s" : ""}` : "Completo"}</small></div>
    <div class="franja__grilla franja__grilla--resto${f.libres % 3}">${f.horarios.map((h) => celda(h).replace('class="horario', `class="${ubicacion.get(h) || ""} horario`)).join("")}</div>
    ${f.ocupado.length ? `<p class="franja__ocupado">${f.ocupado.join(" · ")}</p>` : ""}</section>`;
}
