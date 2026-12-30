/**
 * Página de una reserva: en modo real es la vuelta de Mercado Pago (back_url) y espera la confirmación del webhook.
 * En modo demo simula el checkout.
 */
import { htmlTicket, conectarTicket } from "../componentes/ticketTurno.js";
import { htmlPeloteo } from "../componentes/pelota.js";
import { precioDelTipo, partesClase, nombreConTipo } from "../padel/clases.js";
import { listarProfes } from "../servicios/clases.js";
import { listarPreciosClases } from "../servicios/preciosClases.js";
import { sonarConfirmacion, htmlBotonSonido, conectarBotonSonido } from "../sonidos.js";
import { linkGoogleCalendar } from "../calendario.js";
import { CLUB } from "../config.js";
import { montarLayout } from "../nav.js";
import { obtenerReserva, confirmarPagoDemo } from "../servicios/turnos.js";
import { esDemo } from "../auth.js";
import { fechaHoraTexto } from "../padel/mensajes.js";
import { formatoPesos, duracionTexto } from "../padel/tiempo.js";
import { $, escapar, conBoton, cargando } from "../ui.js";
import { cartelError } from "../errores.js";

montarLayout();
conectarBotonSonido();

const params = new URLSearchParams(location.search);
const id = params.get("id") || params.get("external_reference")?.replace(/^RP-/, "");
const cont = $("#reserva");
let intentos = 0;

function cabecera(icono, titulo, sub) {
  return `<div class="centrado" style="margin-bottom:16px">${icono.startsWith("<") ? icono : `<div style="font-size:3rem">${icono}</div>`}<h1>${titulo}</h1>${sub ? `<p class="texto-suave">${sub}</p>` : ""}</div>`;
}

function detalle(r) {
  const saldo = r.precio_total - (r.sena_pagada ? r.sena : 0);
  return `
    <div class="tarjeta tarjeta--destacada" style="display:grid;gap:6px">
      <div style="font:800 1.2rem var(--fuente-titulos)">${escapar(fechaHoraTexto(r.inicio, r.fin))}</div>
      <div class="texto-suave">${duracionTexto(r.duracion_min)}${r.nombre ? ` · ${escapar(r.nombre)}` : ""}</div>
      <div>Seña: <strong>${formatoPesos(r.sena)}</strong> ${r.sena_pagada ? '<span class="estado estado--ok">pagada</span>' : ""}</div>
      <div>A pagar en la cancha: <strong>${formatoPesos(saldo)}</strong></div>
    </div>`;
}

/** Clase reservada: sin seña, solo el ticket. */
async function pintarClase(r) {
  const c = partesClase(r.nombre);
  const [precios, profes] = await Promise.all([listarPreciosClases().catch(() => []), listarProfes().catch(() => [])]);
  r.valor = precioDelTipo(precios, c.tipo);
  const profe = profes.find((p) => p.id === r.profesor_id || p.nombre === c.profe);
  const agenda = linkGoogleCalendar({
    titulo: `Clase de pádel${c.profe ? ` con ${c.profe}` : ""}`, inicio: r.inicio, fin: r.fin,
    detalle: "La clase se paga directamente al profe.", lugar: `Rincón Pádel, ${CLUB.direccion}, ${CLUB.ciudad}`,
  });
  const aviso = encodeURIComponent(`Hola ${c.profe || ""}! Reservé una clase en Rincón Pádel: ${fechaHoraTexto(r.inicio, r.fin)}.${c.alumno ? ` Soy ${nombreConTipo(c.alumno, c.tipo)}.` : ""}`);
  cont.innerHTML =
    `<h1 class="ticket-titulo">¡Clase reservada!</h1><p class="texto-suave centrado">Guardá el ticket y avisale al profe.</p>` +
    htmlTicket(r) +
    `<div class="ticket-otros">
      ${profe?.whatsapp ? `<a class="btn btn--wsp btn--chico" href="https://wa.me/${escapar(profe.whatsapp)}?text=${aviso}" target="_blank" rel="noopener">Avisar al profe</a>` : ""}
      <a class="btn btn--fantasma btn--chico" href="${escapar(agenda)}" target="_blank" rel="noopener">📅 Agregar a Google Calendar</a>
      <a class="btn btn--fantasma btn--chico" href="clases.html">Reservar otra</a>
      ${htmlBotonSonido()}
    </div>`;
  conectarTicket(r);
  sonarUnaVez(r.id);
}

/** Sonido solo la primera vez que se ve la confirmación de esta reserva. */
function sonarUnaVez(reservaId) {
  const clave = "rp-sono-" + reservaId;
  if (!sessionStorage.getItem(clave)) { sessionStorage.setItem(clave, "1"); sonarConfirmacion(); }
}

async function pintar() {
  if (!id) {
    cont.innerHTML = cabecera("🤔", "No encontramos la reserva", "Volvé a la página de turnos.") + `<a class="btn btn--primario btn--bloque" href="turnos.html">Ver turnos</a>`;
    return;
  }
  if (!intentos) cargando(cont);
  const r = await obtenerReserva(id);
  if (!r) {
    cont.innerHTML = cabecera("🤔", "No encontramos la reserva") + `<a class="btn btn--primario btn--bloque" href="turnos.html">Ver turnos</a>`;
    return;
  }

  if (r.tipo === "clase" && ["confirmada", "jugada"].includes(r.estado)) return pintarClase(r);

  if (r.estado === "confirmada" || r.estado === "jugada") {
    const agenda = linkGoogleCalendar({
      titulo: "Pádel en Rincón Pádel",
      inicio: r.inicio, fin: r.fin,
      detalle: `Turno de ${duracionTexto(r.duracion_min)}. Saldo a pagar en la cancha: ${formatoPesos(r.precio_total - (r.sena_pagada ? r.sena : 0))}.`,
      lugar: `Rincón Pádel, ${CLUB.direccion}, ${CLUB.ciudad}`,
    });
    cont.innerHTML =
      `<h1 class="ticket-titulo">¡Turno reservado!</h1><p class="texto-suave centrado">Compartilo con los que juegan y guardalo como comprobante.</p>` +
      htmlTicket(r) +
      `<div class="ticket-otros">
        <a class="btn btn--fantasma btn--chico" href="${escapar(agenda)}" target="_blank" rel="noopener">📅 Agregar a Google Calendar</a>
        <a class="btn btn--fantasma btn--chico" href="mi-cuenta.html">Mis reservas</a>
        <a class="btn btn--fantasma btn--chico" href="turnos.html">Reservar otro</a>
        ${htmlBotonSonido()}
      </div>`;
    conectarTicket(r);
    sonarUnaVez(r.id);
    return;
  }

  if (r.estado === "pendiente_pago") {
    const restante = Math.max(0, new Date(r.vence_retencion).getTime() - Date.now());
    const min = Math.floor(restante / 60000), seg = Math.floor((restante % 60000) / 1000);
    if (esDemo) {
      cont.innerHTML =
        cabecera("💳", "Pagá la seña", `Tenés ${min}:${String(seg).padStart(2, "0")} min para pagar antes de que se libere el horario.`) +
        detalle(r) +
        `<div class="tarjeta" style="margin-top:14px;display:grid;gap:10px">
          <div class="texto-suave" style="font-size:.85rem">Simulación de Mercado Pago — "Rincón Pádel – Seña turno"</div>
          <button class="btn btn--primario btn--bloque" id="pagar-demo">Pagar ${formatoPesos(r.sena)} (simulado)</button>
          <a class="btn btn--fantasma btn--bloque" href="turnos.html">Cancelar</a>
        </div>`;
      $("#pagar-demo").onclick = (e) => conBoton(e.currentTarget, async () => { await confirmarPagoDemo(r.id); await pintar(); });
      return;
    }
    const st = params.get("status") || params.get("collection_status");
    if (st === "rejected" || st === "failure") {
      cont.innerHTML = cabecera("⚠️", "El pago no se aprobó", "Podés volver a intentar mientras el horario siga guardado.") + detalle(r) +
        `<a class="btn btn--primario btn--bloque" style="margin-top:14px" href="turnos.html">Volver a turnos</a>`;
      return;
    }
    cont.innerHTML = cabecera(htmlPeloteo("Esperando la confirmación del pago…"), "Ya casi está", "Esto tarda unos segundos. No cierres esta pantalla.") + detalle(r);
    if (intentos++ < 40) setTimeout(pintar, 3000);
    return;
  }

  if (r.estado === "expirada") {
    cont.innerHTML = cabecera("⌛", "Se venció el tiempo para pagar", "El horario se liberó. Si pagaste igual, escribinos y lo resolvemos.") +
      `<a class="btn btn--primario btn--bloque" href="turnos.html">Elegir otro horario</a>`;
    return;
  }
  cont.innerHTML = cabecera("❌", "Reserva cancelada") + detalle(r) + `<a class="btn btn--primario btn--bloque" style="margin-top:14px" href="turnos.html">Ver turnos</a>`;
}

pintar().catch((e) => (cartelError(cont, e, { titulo: "No pudimos cargar esta parte", reintentar: () => location.reload() })));
