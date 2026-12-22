/** Calendario mensual: torneos, partidos con horario, feriados y clima (próximos 16 días). */
import { montarLayout } from "../nav.js";
import { CLUB } from "../config.js";
import { listarTorneos, listarPartidos, listarInscriptos, nombrePareja, lugarVacio } from "../servicios/torneos.js";
import { pronostico, nivelLluvia } from "../clima.js";
import { linkGoogleCalendar, linkGoogleCalendarDias } from "../calendario.js";
import { hoyAR, etiquetaDia } from "../padel/tiempo.js";
import { $, escapar, cargando, modal } from "../ui.js";
import { cartelError } from "../errores.js";
import { servidor } from "../datos/index.js";

montarLayout();

const MESES = ["Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio", "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"];
const DIAS = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"];
const TZ = "America/Argentina/Buenos_Aires";
const fechaAR = (iso) => new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date(iso));
const horaAR = (iso) => new Intl.DateTimeFormat("es-AR", { timeZone: TZ, hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date(iso));
const lugar = `Rincón Pádel, ${CLUB.direccion}, ${CLUB.ciudad}`;

const params = new URLSearchParams(location.search);
const hoy = hoyAR();
const estado = {
  eventos: [],
  anio: Number((params.get("mes") || hoy).slice(0, 4)),
  mes: Number((params.get("mes") || hoy).slice(5, 7)) - 1,
  elegido: params.get("dia") || hoy,
  torneos: [], partidos: [], parejas: new Map(), feriados: new Map(), clima: null,
};

/** Feriados de Argentina (API pública y gratis). Si falla, el calendario sigue sin feriados. */
async function feriados(anio) {
  const clave = `rp-feriados-${anio}`;
  try {
    const g = JSON.parse(localStorage.getItem(clave) || "null");
    if (g) return g;
    const r = await fetch(`https://date.nager.at/api/v3/PublicHolidays/${anio}/AR`);
    if (!r.ok) return [];
    const lista = (await r.json()).map((f) => [f.date, f.localName]);
    localStorage.setItem(clave, JSON.stringify(lista));
    return lista;
  } catch {
    return [];
  }
}

async function cargar() {
  const cont = $("#cal");
  cargando(cont, "Armando el calendario…", { filas: 4 });
  try {
    estado.torneos = (await listarTorneos()).filter((t) => t.estado !== "borrador");
    const activos = estado.torneos.filter((t) => (t.fecha_fin || t.fecha_inicio) >= `${estado.anio - 1}-01-01`);
    const res = await Promise.all(activos.map(async (t) => {
      const [ps, ins] = await Promise.all([listarPartidos(t.id), listarInscriptos(t.id)]);
      ins.forEach((i) => estado.parejas.set(i.id, i));
      return ps.filter((p) => p.inicio && !p.bye).map((p) => ({ ...p, torneo: t }));
    }));
    estado.partidos = res.flat();
    pintar();
    // Eventos con nombre público que ocupan la cancha (CPV, torneos externos…).
    servidor.ocupacion(new Date(Date.now() - 60 * 864e5).toISOString(), new Date(Date.now() + 240 * 864e5).toISOString())
      .then((o) => { estado.eventos = (o.bloqueos || []).filter((b) => b.etiqueta && !b.torneo_id); pintar(); }).catch(() => {});
    Promise.all([feriados(estado.anio), feriados(estado.anio + 1)]).then((a) => { estado.feriados = new Map(a.flat()); pintar(); });
    pronostico().then((c) => { if (c) { estado.clima = c; pintar(); } });
  } catch (e) {
    cartelError(cont, e, { titulo: "No pudimos cargar el calendario", reintentar: cargar });
  }
}

const eventosDelDia = (f) => estado.eventos.filter((b) => fechaAR(b.inicio) === f);
const torneosDelDia = (f) => estado.torneos.filter((t) => f >= t.fecha_inicio && f <= (t.fecha_fin || t.fecha_inicio));
const partidosDelDia = (f) => estado.partidos.filter((p) => fechaAR(p.inicio) === f).sort((a, b) => (a.inicio < b.inicio ? -1 : 1));

function pintar() {
  const { anio, mes } = estado;
  $("#cal-titulo").textContent = `${MESES[mes]} ${anio}`;
  const primero = new Date(Date.UTC(anio, mes, 1));
  const offset = (primero.getUTCDay() + 6) % 7; // lunes primero
  const diasMes = new Date(Date.UTC(anio, mes + 1, 0)).getUTCDate();
  const celdas = [];
  for (let i = 0; i < offset; i++) celdas.push(`<div class="cal__celda cal__celda--vacia" aria-hidden="true"></div>`);
  for (let d = 1; d <= diasMes; d++) {
    const f = `${anio}-${String(mes + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
    const ts = torneosDelDia(f), ps = partidosDelDia(f), evs = eventosDelDia(f);
    const fer = estado.feriados.get(f);
    const c = estado.clima?.dias.get(f);
    const partes = [ts.length ? `${ts.length} torneo${ts.length > 1 ? "s" : ""}` : "", ps.length ? `${ps.length} partido${ps.length > 1 ? "s" : ""}` : "", fer ? `feriado: ${fer}` : "", c ? `${c.lluvia}% de lluvia` : ""].filter(Boolean);
    celdas.push(`
      <button class="cal__celda ${f === hoy ? "cal__celda--hoy" : ""} ${f < hoy ? "cal__celda--pasado" : ""} ${fer ? "cal__celda--feriado" : ""} ${ts.length || evs.length ? "cal__celda--torneo" : ""}" data-f="${f}" aria-pressed="${f === estado.elegido}" aria-label="${escapar(etiquetaDia(f, true))}${partes.length ? ": " + escapar(partes.join(", ")) : ""}">
        <span class="cal__num">${d}</span>
        ${c ? `<span class="cal__clima cal__clima--${nivelLluvia(c.lluvia)}">${c.icono}<small>${c.lluvia}%</small></span>` : ""}
        <span class="cal__marcas">${ts.slice(0, 2).map((t) => `<i class="cal__torneo">${escapar(t.nombre)}</i>`).join("")}${evs.slice(0, 1).map((b) => `<i class="cal__torneo cal__evento">${escapar(b.etiqueta)}</i>`).join("")}${ps.length ? `<i class="cal__partidos">🎾 ${ps.length}</i>` : ""}</span>
      </button>`);
  }
  $("#cal").innerHTML = `<div class="cal__cab">${DIAS.map((d) => `<span>${d}</span>`).join("")}</div><div class="cal__grilla">${celdas.join("")}</div>`;
  pintarDia();
}

function pintarDia() {
  const f = estado.elegido;
  const ts = torneosDelDia(f), ps = partidosDelDia(f), evs = eventosDelDia(f);
  const fer = estado.feriados.get(f), c = estado.clima?.dias.get(f);
  const nombre = (id, p, k) => (id ? nombrePareja(estado.parejas.get(id)) || "Pareja" : p ? lugarVacio(p, k) : "A definir");
  $("#cal-dia").innerHTML = `
    <h2>${escapar(etiquetaDia(f, true))}</h2>
    ${fer ? `<p class="cal-dia__feriado">🗓️ Feriado: ${escapar(fer)}</p>` : ""}
    ${c ? `<p class="cal-dia__clima">${c.icono} ${escapar(c.texto)} · ${c.min}° a ${c.max}° · <strong>${c.lluvia}% de lluvia</strong></p>` : ""}
    ${evs.map((b) => `
      <div class="item">
        ${b.imagen_url ? `<button type="button" class="evento-dia__flyer" data-flyer="${escapar(b.id)}" aria-label="Ver flyer de ${escapar(b.etiqueta)}"><img src="${escapar(b.imagen_url)}" alt="" loading="lazy"></button>` : ""}
        <div class="item__principal"><span class="item__titulo">📣 ${escapar(b.etiqueta)}</span><span class="item__sub">Cancha ocupada desde las ${horaAR(b.inicio)} hasta las ${horaAR(b.fin)}</span></div>
        ${b.imagen_url || b.detalle ? `<div class="item__acciones"><button type="button" class="btn btn--secundario btn--chico" data-flyer="${escapar(b.id)}">Ver flyer y equipos</button></div>` : ""}
      </div>`).join("")}
    ${ts.map((t) => `
      <div class="item item--linea">
        <div class="item__principal"><span class="item__titulo">🏆 ${escapar(t.nombre)}</span><span class="item__sub">${escapar(t.categorias.join(", "))}</span></div>
        <div class="item__acciones">
          <a class="btn btn--fantasma btn--chico" href="torneo.html?t=${encodeURIComponent(t.slug)}">Ver</a>
          <a class="btn btn--fantasma btn--chico" target="_blank" rel="noopener" aria-label="Agregar ${escapar(t.nombre)} a Google Calendar" href="${escapar(linkGoogleCalendarDias({ titulo: `${t.nombre} · Rincón Pádel`, desde: t.fecha_inicio, hasta: t.fecha_fin || t.fecha_inicio, detalle: `${CLUB.sitio}/torneo.html?t=${t.slug}`, lugar }))}">📅</a>
        </div>
      </div>`).join("")}
    ${ps.length ? `<h3 class="historial__sub">Partidos</h3>${ps.map((p) => `
      <div class="item item--linea">
        <div class="item__principal"><span class="item__titulo">${escapar(horaAR(p.inicio))} · ${escapar(nombre(p.pareja1, p, 1))} vs ${escapar(nombre(p.pareja2, p, 2))}</span>
        <span class="item__sub">${escapar(p.torneo.nombre)} · ${escapar(p.categoria)} · ${p.fase === "zona" ? "Zona" : escapar(p.ronda_nombre || "Llave")}</span></div>
        <div class="item__acciones"><a class="btn btn--fantasma btn--chico" target="_blank" rel="noopener" aria-label="Agregar partido a Google Calendar" href="${escapar(linkGoogleCalendar({ titulo: `Pádel: ${nombre(p.pareja1)} vs ${nombre(p.pareja2)}`, inicio: p.inicio, fin: p.fin || new Date(new Date(p.inicio).getTime() + 75 * 60000).toISOString(), detalle: `${p.torneo.nombre} · ${p.categoria}`, lugar }))}">📅</a></div>
      </div>`).join("")}` : ""}
    ${!ts.length && !ps.length && !evs.length ? `<p class="texto-suave">No hay torneos ni partidos este día. <a href="turnos.html?fecha=${f}">Reservá un turno →</a></p>` : ""}`;
}

$("#cal-dia").addEventListener("click", async (e) => {
  const b = e.target.closest("[data-flyer]");
  if (!b) return;
  const ev = estado.eventos.find((x) => String(x.id) === b.dataset.flyer);
  if (!ev) return;
  const fl = ev.imagen_url ? await import("../componentes/compartirFlyer.js") : null;
  const m = modal({
    titulo: ev.etiqueta,
    contenido: `${ev.imagen_url ? `<img class="evento-flyer" src="${escapar(ev.imagen_url)}" alt="Flyer: ${escapar(ev.etiqueta)}">${fl.BOTONES_FLYER}` : ""}${ev.detalle ? `<div class="evento-detalle">${escapar(ev.detalle)}</div>` : ""}<p class="texto-suave">Cancha ocupada desde las ${horaAR(ev.inicio)} hasta las ${horaAR(ev.fin)}. ¡Vení a alentar!</p>`,
  });
  if (fl) fl.conectarBotonesFlyer(m.nodo, { url: ev.imagen_url, nombre: ev.etiqueta, texto: `${ev.etiqueta} · Rincón Pádel, Villaguay` });
});
$("#cal-ant").onclick = () => mover(-1);
$("#cal-sig").onclick = () => mover(1);
$("#cal-hoy").onclick = () => { estado.anio = Number(hoy.slice(0, 4)); estado.mes = Number(hoy.slice(5, 7)) - 1; estado.elegido = hoy; pintar(); };
function mover(n) {
  const d = new Date(Date.UTC(estado.anio, estado.mes + n, 1));
  estado.anio = d.getUTCFullYear();
  estado.mes = d.getUTCMonth();
  history.replaceState(null, "", `calendario.html?mes=${estado.anio}-${String(estado.mes + 1).padStart(2, "0")}`);
  pintar();
  if (!estado.feriados.size || ![...estado.feriados.keys()].some((k) => k.startsWith(String(estado.anio)))) {
    feriados(estado.anio).then((l) => { l.forEach(([k, v]) => estado.feriados.set(k, v)); pintar(); });
  }
}
$("#cal").onclick = (e) => {
  const b = e.target.closest("[data-f]");
  if (!b) return;
  estado.elegido = b.dataset.f;
  $("#cal").querySelectorAll("[data-f]").forEach((x) => x.setAttribute("aria-pressed", x === b));
  pintarDia();
  if (matchMedia("(max-width: 900px)").matches) $("#cal-dia").scrollIntoView({ behavior: "smooth", block: "start" });
};

cargar();
