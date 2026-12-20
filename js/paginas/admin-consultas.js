/**
 * Panel → Consultas (eventos y preguntas del asistente), Alertas de turnos y Registro de cambios.
 */
import { listarConsultas, marcarConsulta, borrarConsulta, listarAlertas, marcarAlerta, textoFranja, listarRegistro, resumenCambio } from "../servicios/consultas.js";
import { horariosDelDia } from "../servicios/turnos.js";
import { celularLegible } from "../auth.js";
import { etiquetaDia, hoyAR, minutosAHora } from "../padel/tiempo.js";
import { $, escapar, conBoton, toast, confirmar, cargando } from "../ui.js";
import { cartelError } from "../errores.js";
import { servidor } from "../datos/index.js";

const fechaCorta = (iso) => new Date(iso).toLocaleString("es-AR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", timeZone: "America/Argentina/Buenos_Aires" });
const ESTADO = { nueva: "Nueva", respondida: "Respondida", archivada: "Archivada" };

export async function pestañaConsultas(panel) {
  panel.innerHTML = `
    <section class="seccion" style="margin-top:0"><div class="seccion__titulo"><h2>Lista de espera de turnos</h2></div>
      <p class="texto-suave" style="margin-top:-6px;font-size:.88rem">Jugadores anotados por si se libera un horario. Cuando se libera, la web lo detecta sola: a los que activaron la notificación 🔔 les llega al celular, y a vos te llega el aviso. Con "¡Hay lugar!", escribiles por WhatsApp con un toque.</p>
      <div id="co-alertas" class="lista"></div></section>
    <section class="seccion"><div class="seccion__titulo"><h2>Consultas</h2>
      <div class="chips" id="co-filtro" role="group" aria-label="Filtrar consultas">
        <button class="chip-btn" aria-pressed="true" data-f="activas">Pendientes</button>
        <button class="chip-btn" aria-pressed="false" data-f="evento">Eventos</button>
        <button class="chip-btn" aria-pressed="false" data-f="asistente">Asistente</button>
        <button class="chip-btn" aria-pressed="false" data-f="todas">Todas</button>
      </div></div>
      <div id="co-lista" class="lista"></div></section>`;
  let filtro = "activas";
  $("#co-filtro").onclick = (e) => {
    const b = e.target.closest("[data-f]");
    if (!b) return;
    filtro = b.dataset.f;
    $("#co-filtro").querySelectorAll("[data-f]").forEach((x) => x.setAttribute("aria-pressed", x === b));
    pintarConsultas(filtro);
  };
  servidor.revisarListaEspera?.();
  pintarAlertas();
  pintarConsultas(filtro);
}

async function pintarAlertas() {
  const cont = $("#co-alertas");
  cargando(cont, "Buscando alertas…", { filas: 2 });
  try {
    const hoy = hoyAR();
    const lista = (await listarAlertas()).filter((a) => a.estado === "activa" && a.fecha >= hoy);
    if (!lista.length) { cont.innerHTML = `<div class="tarjeta vacio">No hay alertas activas.</div>`; return; }
    // ¿Hay lugar en la franja que pidió?
    const cache = new Map();
    const libres = async (fecha, dur) => {
      const k = fecha + "|" + dur;
      if (!cache.has(k)) cache.set(k, await horariosDelDia(fecha, dur));
      return cache.get(k);
    };
    const filas = [];
    for (const a of lista) {
      const hs = (await libres(a.fecha, a.duracion_min)).filter((h) => h.libre && h.inicio >= a.desde_min && h.inicio <= a.hasta_min - a.duracion_min);
      filas.push({ a, hs });
    }
    filas.sort((x, y) => (y.hs.length ? 1 : 0) - (x.hs.length ? 1 : 0) || (x.a.fecha < y.a.fecha ? -1 : 1));
    cont.innerHTML = filas.map(({ a, hs }) => {
      const msg = encodeURIComponent(`¡Hola ${a.nombre}! Te escribimos de Rincón Pádel: se liberó un horario el ${etiquetaDia(a.fecha, true)}${hs.length ? ` a las ${minutosAHora(hs[0].inicio)}` : ""}. Reservalo en https://rinconpadel.com.ar/turnos.html?fecha=${a.fecha} 🎾`);
      return `
      <div class="item">
        <div class="item__principal">
          <span class="item__titulo">${escapar(a.nombre)} · ${escapar(etiquetaDia(a.fecha, true))}</span>
          <span class="item__sub">De ${escapar(textoFranja(a))} · ${a.duracion_min === 120 ? "2 h" : a.duracion_min === 60 ? "1 h" : "1:30 h"} · ${escapar(celularLegible(a.celular))}${a.push_endpoint ? " · 🔔 con notificación" : ""}</span>
          ${hs.length ? `<span class="item__sub texto-verde"><strong>¡Hay lugar!</strong> ${hs.slice(0, 5).map((h) => minutosAHora(h.inicio)).join(", ")}</span>` : `<span class="item__sub">Todavía está todo ocupado.</span>`}
        </div>
        <div class="item__acciones">
          <a class="btn btn--wsp btn--chico" href="https://wa.me/${escapar(a.celular)}?text=${msg}" target="_blank" rel="noopener" data-avisar="${a.id}">Avisar</a>
          <button class="btn btn--fantasma btn--chico" data-cerrar-alerta="${a.id}">Quitar</button>
        </div>
      </div>`;
    }).join("");
    cont.onclick = async (e) => {
      const av = e.target.closest("[data-avisar]");
      if (av) { await marcarAlerta(av.dataset.avisar, "avisada"); setTimeout(pintarAlertas, 800); return; }
      const b = e.target.closest("[data-cerrar-alerta]");
      if (b) await conBoton(b, async () => { await marcarAlerta(b.dataset.cerrarAlerta, "cancelada"); toast("Alerta quitada."); pintarAlertas(); });
    };
  } catch (e) {
    cartelError(cont, e, { titulo: "No pudimos cargar las alertas", reintentar: pintarAlertas });
  }
}

async function pintarConsultas(filtro) {
  const cont = $("#co-lista");
  cargando(cont, "Cargando consultas…", { filas: 2 });
  try {
    let lista = await listarConsultas();
    if (filtro === "activas") lista = lista.filter((c) => c.estado === "nueva");
    else if (filtro !== "todas") lista = lista.filter((c) => c.tipo === filtro);
    if (!lista.length) { cont.innerHTML = `<div class="tarjeta vacio">No hay consultas ${filtro === "activas" ? "pendientes" : "acá"}. 🎉</div>`; return; }
    cont.innerHTML = lista.map((c) => {
      const msg = encodeURIComponent(`¡Hola ${c.nombre.split(" ")[0]}! Te escribimos de Rincón Pádel por tu consulta${c.tipo === "evento" && c.fecha ? ` del evento para el ${c.fecha.split("-").reverse().join("/")}` : ""}.`);
      return `
      <div class="item ${c.estado === "nueva" ? "item--nuevo" : ""}">
        <div class="item__principal">
          <span class="item__titulo">${c.tipo === "evento" ? "🎉 Evento" : c.tipo === "asistente" ? "💬 Asistente" : "✉️ Consulta"} · ${escapar(c.nombre)}</span>
          <span class="item__sub">${escapar(fechaCorta(c.creado_en))}${c.fecha ? ` · para el ${escapar(c.fecha.split("-").reverse().join("/"))}` : ""}${c.personas ? ` · ${c.personas} personas` : ""}${c.celular ? ` · ${escapar(celularLegible(c.celular))}` : ""}</span>
          ${c.mensaje ? `<span class="item__texto">${escapar(c.mensaje)}</span>` : ""}
        </div>
        <div class="item__acciones">
          <span class="estado ${c.estado === "nueva" ? "estado--pendiente_pago" : ""}">${ESTADO[c.estado] || c.estado}</span>
          ${c.celular ? `<a class="btn btn--wsp btn--chico" href="https://wa.me/${escapar(c.celular)}?text=${msg}" target="_blank" rel="noopener">Responder</a>` : ""}
          ${c.estado === "nueva" ? `<button class="btn btn--fantasma btn--chico" data-estado="respondida" data-id="${c.id}">Listo</button>` : ""}
          <button class="btn btn--peligro-suave btn--chico" data-borrar="${c.id}" aria-label="Borrar consulta">Borrar</button>
        </div>
      </div>`;
    }).join("");
    cont.onclick = async (e) => {
      const b = e.target.closest("[data-estado]");
      if (b) return conBoton(b, async () => { await marcarConsulta(b.dataset.id, b.dataset.estado); pintarConsultas(filtro); });
      const d = e.target.closest("[data-borrar]");
      if (d && (await confirmar("¿Borrar esta consulta?", { si: "Borrar", peligro: true }))) {
        await borrarConsulta(d.dataset.borrar);
        toast("Consulta borrada.");
        pintarConsultas(filtro);
      }
    };
  } catch (e) {
    cartelError(cont, e, { titulo: "No pudimos cargar las consultas", reintentar: () => pintarConsultas(filtro) });
  }
}

export async function pestañaRegistro(panel) {
  panel.innerHTML = `<section class="seccion" style="margin-top:0"><div class="seccion__titulo"><h2>Registro de cambios</h2></div>
    <p class="texto-suave" style="margin-top:-6px;font-size:.88rem">Todo lo que crea, edita o borra un administrador queda anotado acá. Nadie lo puede modificar.</p>
    <div id="rg-lista" class="lista"></div></section>`;
  const cont = $("#rg-lista");
  cargando(cont, "Cargando registro…");
  try {
    const lista = await listarRegistro();
    if (!lista.length) { cont.innerHTML = `<div class="tarjeta vacio">Todavía no hay cambios registrados.${"" }</div>`; return; }
    cont.innerHTML = lista.map((r) => {
      const { titulo, detalle } = resumenCambio(r);
      const icono = { insert: "➕", update: "✏️", delete: "🗑️" }[r.accion] || "•";
      return `<div class="item"><div class="item__principal">
        <span class="item__titulo">${icono} ${escapar(titulo)}</span>
        <span class="item__sub">${escapar(fechaCorta(r.creado_en))}${detalle ? ` · ${escapar(detalle)}` : ""}</span>
      </div></div>`;
    }).join("");
  } catch (e) {
    cartelError(cont, e, { titulo: "No pudimos cargar el registro", reintentar: () => pestañaRegistro(panel) });
  }
}
