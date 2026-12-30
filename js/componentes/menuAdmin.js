/**
 * Menú del Panel del club: secciones agrupadas por tema, con íconos.
 * Compu: columna lateral fija. Celu: accesos rápidos + "Más" con todas las secciones.
 * Arriba, lo que se hace todos los días y un buscador de secciones.
 */
import { ICONOS } from "./iconos.js";

const svg = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
const I = {
  agenda: ICONOS.turnos,
  clientes: svg('<rect x="4.5" y="3.5" width="15" height="17" rx="2.5"/><circle cx="12" cy="9.5" r="2.5"/><path d="M8 16.5c.4-2.2 2-3.3 4-3.3s3.6 1.1 4 3.3"/><path d="M2.5 8h3M2.5 12h3M2.5 16h3"/>'),
  consultas: svg('<path d="M4 5.5h16v10H9l-5 4v-14Z"/><path d="M8 9.5h8M8 12.5h5"/>'),
  fijos: svg('<rect x="3.5" y="5" width="17" height="15" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/><path d="M15.5 14.5a3.5 3.5 0 1 1-1-2.5"/><path d="M15.5 11.5v2.5H13"/>'),
  bloqueos: svg('<circle cx="12" cy="12" r="8.5"/><path d="m6 6 12 12"/>'),
  clases: ICONOS.clases,
  cobros: svg('<rect x="3" y="6" width="18" height="12" rx="2.5"/><circle cx="12" cy="12" r="2.6"/><path d="M6.5 9.5v5M17.5 9.5v5"/>'),
  alumnos: svg('<circle cx="9" cy="8.5" r="3.3"/><path d="M3 19.5c.6-3.3 3-5 6-5s5.4 1.7 6 5"/><circle cx="17" cy="9" r="2.5"/><path d="M16.5 14.6c2.3.1 4 1.5 4.5 4.4"/>'),
  plan: svg('<rect x="4" y="4" width="6.5" height="6.5" rx="1.5"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.5"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.5"/><path d="m13.8 17 2.2 2.2 4.2-4.6"/>'),
  armar: svg('<path d="M4 6h9M4 12h9M4 18h6"/><path d="M17.5 4.5v6M14.5 7.5h6"/><path d="m14.5 17.5 2 2 4-4.5"/>'),
  ejercicios: svg('<rect x="5" y="4" width="14" height="17" rx="2.5"/><path d="M9 4V2.8h6V4"/><path d="m8.3 10 1.2 1.2 2-2.2M8.3 15.5l1.2 1.2 2-2.2M13.8 10.5h2.4M13.8 16h2.4"/>'),
  videos: svg('<rect x="3" y="5" width="18" height="14" rx="3"/><path d="m10.2 9.2 5 2.8-5 2.8z"/>'),
  torneos: ICONOS.torneos,
  club: ICONOS.club,
  jugadores: svg('<circle cx="12" cy="7.5" r="3.5"/><path d="M5 20.5c.8-4 3.6-6 7-6s6.2 2 7 6"/><path d="m17.5 3.5 1 2 2.2.3-1.6 1.5.4 2.2-2-1-2 1 .4-2.2-1.6-1.5 2.2-.3z" stroke-width="1.3"/>'),
  caja: svg('<rect x="3" y="6.5" width="18" height="12" rx="2.5"/><circle cx="12" cy="12.5" r="2.6"/><path d="M6.5 10v5M17.5 10v5"/>'),
  consumos: svg('<path d="M5 8h11v10a2.5 2.5 0 0 1-2.5 2.5h-6A2.5 2.5 0 0 1 5 18V8Z"/><path d="M16 10.5h2a2.2 2.2 0 0 1 2.2 2.2v2.1A2.2 2.2 0 0 1 18 17h-2"/><path d="M8.8 11.5v5M12.2 11.5v5"/><path d="M5 8a2.4 2.4 0 0 1 2.2-3.4 3.2 3.2 0 0 1 6 0A2.4 2.4 0 0 1 16 8"/>'),
  estadisticas: ICONOS.ranking,
  ocupacion: svg('<rect x="3.5" y="4.5" width="17" height="15" rx="2.5"/><path d="M3.5 9.5h17M3.5 14.5h17M9.2 4.5v15M14.8 4.5v15"/><path d="M10.5 12h3M16 17h3M5 7h2.8"/>'),
  config: svg('<circle cx="12" cy="12" r="3"/><path d="M12 3v2.5M12 18.5V21M3 12h2.5M18.5 12H21M5.6 5.6l1.8 1.8M16.6 16.6l1.8 1.8M5.6 18.4l1.8-1.8M16.6 7.4l1.8-1.8"/>'),
  disponibles: svg('<circle cx="9" cy="7.5" r="3"/><path d="M3.5 19c.6-3.4 2.8-5.2 5.5-5.2s4.9 1.8 5.5 5.2"/><path d="M17.5 6v6M14.5 9h6"/>'),
  resenas: svg('<path d="m12 3.5 2.6 5.3 5.8.8-4.2 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8-4.2-4.1 5.8-.8z"/>'),
  cancelaciones: svg('<path d="M7 15.5a4 4 0 0 1-.4-8A5.5 5.5 0 0 1 17 8.6a3.5 3.5 0 0 1 .3 6.9H7Z"/><path d="m8.5 18-.8 2M12.4 18l-.8 2M16.3 18l-.8 2"/>'),
  informes: svg('<path d="M6 3.5h9l3.5 3.5v13.5H6z"/><path d="M14.5 3.5V7.5h4"/><path d="M9 17v-3M12 17v-5M15 17v-2"/>'),
  eventos: svg('<rect x="3.5" y="5" width="17" height="15" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/><path d="m12 12.5 1.1 2.2 2.4.3-1.7 1.7.4 2.4-2.2-1.2-2.2 1.2.4-2.4-1.7-1.7 2.4-.3z" stroke-width="1.3"/>'),
  difusion: svg('<path d="M4 10v4h3l6 4V6L7 10H4Z"/><path d="M16.5 9a4 4 0 0 1 0 6M19 6.5a7.5 7.5 0 0 1 0 11"/>'),
  registro: svg('<path d="M6 3.5h9l3.5 3.5v13.5H6z"/><path d="M14.5 3.5V7.5h4M9 11h6M9 14h6M9 17h4"/>'),
  mas: svg('<rect x="4" y="4" width="6.5" height="6.5" rx="1.6"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.6"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.6"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.6"/>'),
};

export const GRUPOS = [
  { titulo: "Todos los días", items: [
    { tab: "agenda", texto: "Agenda", ayuda: "Turnos del día", claves: "reservas turnos cancha cobrar saldo seña" },
    { tab: "consumos", texto: "Consumos", ayuda: "Cantina y artículos: anotar, cobrar y precios", claves: "cantina buffet bebidas comida pedidos deben productos precios cerveza torneo" },
    { tab: "caja", texto: "Caja", ayuda: "Cuánto recaudaste por día, semana o mes", claves: "plata recaudación pagos transferencias efectivo mercado pago cuánto gastó" },
    { tab: "consultas", texto: "Consultas", ayuda: "Mensajes y eventos", claves: "whatsapp mensajes cumpleaños" },
  ] },
  { titulo: "Turnos", items: [
    { tab: "fijos", texto: "Turnos fijos", ayuda: "Los de todas las semanas", claves: "semanal" },
    { tab: "bloqueos", texto: "Bloqueos", ayuda: "Horarios cerrados", claves: "cerrar cancha feriado mantenimiento" },
    { tab: "clientes", texto: "Clientes", ayuda: "Quiénes pidieron turno y su WhatsApp", claves: "teléfono celular contacto" },
    { tab: "disponibles", texto: "Quiero jugar", ayuda: "Avisos de jugadores disponibles", claves: "falta uno" },
    { tab: "cancelaciones", texto: "Lluvia y cancelaciones", ayuda: "Días de lluvia, turnos y eventos que no se jugaron", claves: "suspender motivo" },
  ] },
  { titulo: "Clases", items: [
    { tab: "clases", texto: "Clases", ayuda: "Clases programadas", claves: "profesor" },
    { tab: "alumnos", texto: "Alumnos", ayuda: "Fichas, grupos y planes", claves: "niños escuela" },
    { tab: "armar", texto: "Armar clase", ayuda: "Te propone la clase y guarda las tuyas", claves: "planificar mis clases guardadas repasar flojo proponer" },
    { tab: "plan", texto: "Armar plan", ayuda: "Planes de 4 y 8 clases, según edad y nivel", claves: "planificar modelo objetivos programa mes" },
    { tab: "ejercicios", texto: "Ejercicios", ayuda: "Entrada en calor, golpes, jugadas y juegos", claves: "calentamiento biblioteca planificar cómo hacerlo táctica" },
    { tab: "videos", texto: "Videos", ayuda: "Entrenadores explicando cada golpe", claves: "aprender ovide pratto brea youtube" },
    { tab: "cobros", texto: "Cobro de clases", ayuda: "Lo cobrado y lo que falta, por alumno", claves: "pack plata" },
  ] },
  { titulo: "Torneos y jugadores", items: [
    { href: "admin-torneos.html", icono: "torneos", texto: "Torneos", ayuda: "Inscripciones, zonas y llave", claves: "fixture resultados parejas planilla" },
    { tab: "jugadores", texto: "Jugadores", ayuda: "Categorías, ascensos y cuentas", claves: "ranking recategorizar" },
    { tab: "eventos", texto: "Eventos", ayuda: "Próximos eventos de Inicio, con flyer", claves: "flyer" },
  ] },
  { titulo: "La web", items: [
    { tab: "club", texto: "Club e Instagram", ayuda: "Info, fotos y publicaciones", claves: "galería fotos" },
    { tab: "resenas", texto: "Reseñas", ayuda: "Aprobar y responder", claves: "opiniones estrellas" },
    { tab: "difusion", texto: "Avisos y QR", ayuda: "Avisos al celu de los jugadores, links y QR", claves: "notificaciones push compartir" },
  ] },
  { titulo: "Números y ajustes", items: [
    { tab: "ocupacion", texto: "Ocupación", ayuda: "Horas llenas, horas muertas y turnos perdidos", claves: "mapa de calor franjas libres lluvia faltazos ingreso por hora promocionar" },
    { tab: "estadisticas", texto: "Estadísticas", ayuda: "Turnos, cobros y clientes", claves: "gráficos tendencias" },
    { tab: "informes", texto: "Informes", ayuda: "Resumen del mes, exportar e imprimir", claves: "excel csv" },
    { tab: "config", texto: "Configuración", ayuda: "Precios, horarios y avisos", claves: "tarifas seña" },
    { tab: "registro", texto: "Registro", ayuda: "Quién cambió qué", claves: "historial cambios" },
  ] },
];
/** Lo que más se hace, a un toque desde cualquier sección. */
const ACCIONES = [["agendar", "＋", "Agendar"], ["anotar", "🍺", "Anotar"], ["pedidos", "🧾", "Pedidos"], ["deben", "💵", "Deben"]];
const RAPIDOS = ["agenda", "consumos", "caja", "clases"];
const plano = (t) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const todos = GRUPOS.flatMap((g) => g.items.map((i) => ({ ...i, grupo: g.titulo })));
export const TABS = todos.filter((i) => i.tab).map((i) => i.tab);

const item = (i, clase) => i.href
  ? `<a class="${clase}" href="${i.href}" title="${i.ayuda}" data-busca="${plano(`${i.texto} ${i.ayuda} ${i.claves}`)}">${I[i.icono]}<span class="pm-txt"><b>${i.texto}</b><small>${i.ayuda}</small></span><span class="pm-ext" aria-hidden="true">→</span></a>`
  : `<button type="button" class="${clase}" title="${i.ayuda}" data-busca="${plano(`${i.texto} ${i.ayuda} ${i.claves}`)}" role="tab" data-tab="${i.tab}" aria-selected="false">${I[i.tab]}<span class="pm-txt"><b>${i.texto}</b><small>${i.ayuda}</small></span></button>`;

/** Dibuja el menú dentro de `nodo`. Llama a `alElegir(tab)` al tocar una sección y a `alHacer(accion)` en un acceso directo. */
export function montarMenuAdmin(nodo, alElegir, alHacer) {
  nodo.innerHTML = `
    <div class="pm-rapido" role="tablist" aria-label="Secciones más usadas">
      ${RAPIDOS.map((t) => { const i = todos.find((x) => x.tab === t); return `<button type="button" role="tab" data-tab="${t}" aria-selected="false">${I[t]}<span>${i.texto}</span></button>`; }).join("")}
      <button type="button" class="pm-mas" role="tab" aria-expanded="false" aria-controls="pm-lista">${I.mas}<span>Más</span></button>
    </div>
    <div class="pm-acciones" role="group" aria-label="Accesos directos">${ACCIONES.map(([k, ico, t]) => `<button type="button" data-accion="${k}"><span aria-hidden="true">${ico}</span>${t}</button>`).join("")}</div>
    <div class="pm-actual" aria-live="polite"></div>
    <nav class="pm-lista" id="pm-lista" aria-label="Secciones del panel">
      <input type="search" class="pm-buscar" placeholder="🔍 Buscar sección…" aria-label="Buscar una sección del panel" autocomplete="off">
      ${GRUPOS.map((g) => `<div class="pm-grupo"><div class="pm-grupo__titulo">${g.titulo}</div>${g.items.map((i) => item(i, "pm-item")).join("")}</div>`).join("")}
      <p class="pm-nada texto-suave" hidden>No hay una sección con ese nombre.</p>
    </nav>`;
  const mas = nodo.querySelector(".pm-mas");
  const abrirLista = (si) => { nodo.classList.toggle("pm--abierto", si); mas.setAttribute("aria-expanded", si); };
  mas.onclick = () => abrirLista(!nodo.classList.contains("pm--abierto"));
  const buscador = nodo.querySelector(".pm-buscar"), items = [...nodo.querySelectorAll(".pm-item")];
  const filtrar = () => {
    const palabras = plano(buscador.value).split(/\s+/);
    items.forEach((i) => { i.hidden = !palabras.every((p) => i.dataset.busca.includes(p)); });
    nodo.querySelectorAll(".pm-grupo").forEach((g) => { g.hidden = !g.querySelector(".pm-item:not([hidden])"); });
    nodo.querySelector(".pm-nada").hidden = items.some((i) => !i.hidden);
  };
  buscador.oninput = filtrar;
  buscador.onkeydown = (e) => { if (e.key === "Enter" && buscador.value.trim()) items.find((i) => !i.hidden)?.click(); };
  nodo.addEventListener("click", (e) => {
    const b = e.target.closest("[data-tab], [data-accion], [data-volver]");
    if (!b) return;
    abrirLista(false);
    if (buscador.value) { buscador.value = ""; filtrar(); }
    if (b.dataset.accion) return alHacer(b.dataset.accion);
    alElegir(b.dataset.tab || "agenda");
  });
  return {
    marcar(tab) {
      nodo.querySelectorAll("[data-tab]").forEach((x) => x.setAttribute("aria-selected", x.dataset.tab === tab));
      // En una tablet acostada el menú no entra entero: se acomoda para que se vea la sección abierta.
      const activo = nodo.querySelector(".pm-item[aria-selected='true']");
      if (activo?.offsetHeight && nodo.scrollHeight > nodo.clientHeight) nodo.scrollTop += activo.getBoundingClientRect().top - nodo.getBoundingClientRect().top - nodo.clientHeight / 2;
      const i = todos.find((x) => x.tab === tab);
      const fueraDeRapidos = !RAPIDOS.includes(tab);
      mas.classList.toggle("pm-mas--activo", fueraDeRapidos);
      nodo.querySelector(".pm-actual").innerHTML = fueraDeRapidos && i ? `<button type="button" data-volver aria-label="Volver a la Agenda">←</button>${I[tab]}<span><small>${i.grupo}</small> ${i.texto}</span>` : "";
    },
  };
}
