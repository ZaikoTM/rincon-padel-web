/**
 * Página de una reserva: en modo real es la vuelta de Mercado Pago (back_url) y espera la confirmación del webhook.
 * En modo demo simula el checkout.
 */
import { HTML_EXITO } from "../animaciones.js";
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
      <div class="texto-suave">${duracionTexto(r.duracion_min)} · ${escapar(r.nombre || "")}</div>
      <div>Seña: <strong>${formatoPesos(r.sena)}</strong> ${r.sena_pagada ? '<span class="estado estado--ok">pagada</span>' : ""}</div>
      <div>A pagar en la cancha: <strong>${formatoPesos(saldo)}</strong></div>
    </div>`;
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

  if (r.estado === "confirmada" || r.estado === "jugada") {
    const texto = `🎾 ¡Reservé cancha en Rincón Pádel!\n📅 ${fechaHoraTexto(r.inicio, r.fin)}\n📍 ${CLUB.direccion}, ${CLUB.ciudad}\n¡Nos vemos en la cancha! 💚`;
    const agenda = linkGoogleCalendar({
      titulo: "Pádel en Rincón Pádel",
      inicio: r.inicio, fin: r.fin,
      detalle: `Turno de ${duracionTexto(r.duracion_min)}. Saldo a pagar en la cancha: ${formatoPesos(r.precio_total - (r.sena_pagada ? r.sena : 0))}.`,
      lugar: `Rincón Pádel, ${CLUB.direccion}, ${CLUB.ciudad}`,
    });
    cont.innerHTML =
      `<div class="sonido-esquina">${htmlBotonSonido()}</div>` +
      cabecera(HTML_EXITO, "¡Turno reservado!", "Te esperamos en Rincón Pádel. Guardá esta pantalla como comprobante.") +
      detalle(r) +
      `<div class="compartir-turno tarjeta">
        <strong>¿Jugás con amigos? Avisales 👇</strong>
        <div class="acciones-fila">
          <button class="btn btn--wsp" type="button" id="comp-turno">Compartir "Nos vemos en la cancha"</button>
          <a class="btn btn--fantasma" href="${escapar(agenda)}" target="_blank" rel="noopener">📅 Agregar a Google Calendar</a>
        </div>
      </div>
      <div class="acciones-fila" style="justify-content:center"><a class="btn btn--fantasma" href="mi-cuenta.html">Mis reservas</a><a class="btn btn--primario" href="turnos.html">Reservar otro</a></div>`;
    $("#comp-turno").onclick = async () => {
      if (navigator.share) {
        try { await navigator.share({ title: "Rincón Pádel", text: texto, url: `${CLUB.sitio}/turnos.html` }); return; } catch (e) { if (e.name === "AbortError") return; }
      }
      window.open(`https://wa.me/?text=${encodeURIComponent(texto + "\n" + CLUB.sitio)}`, "_blank", "noopener");
    };
    // Sonido solo la primera vez que se ve la confirmación de esta reserva.
    const clave = "rp-sono-" + r.id;
    if (!sessionStorage.getItem(clave)) { sessionStorage.setItem(clave, "1"); sonarConfirmacion(); }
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
    cont.innerHTML = cabecera("⏳", "Esperando la confirmación del pago…", "Esto tarda unos segundos. No cierres esta pantalla.") + detalle(r);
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
