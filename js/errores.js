/**
 * RINCÓN PÁDEL — errores.js
 * Convierte errores técnicos en mensajes claros para la gente, y muestra carteles
 * amigables cuando algo falla o no hay conexión.
 */

const REGLAS = [
  [/failed to fetch|networkerror|network request failed|load failed|err_internet|fetch.*abort/i, "No hay conexión con el servidor. Revisá tu internet y probá de nuevo."],
  [/timeout|timed out|tard[oó] demasiado/i, "El servidor tardó demasiado en responder. Probá de nuevo en un ratito."],
  [/jwt expired|invalid jwt|refresh token|session.*(expired|missing)/i, "Tu sesión venció. Ingresá de nuevo para seguir."],
  [/row-level security|permission denied|not authorized|forbidden|42501/i, "No tenés permiso para hacer eso. Si sos del club, ingresá con tu cuenta de administrador."],
  [/reservas_sin_superposicion|exclusion constraint|conflicting key value/i, "Ese horario se acaba de ocupar. Elegí otro, por favor."],
  [/clase_cobros.*schema cache|relation .*clase_cobros.* does not exist/i, "Falta activar el cobro de clases en la base de datos (paso de SQL en Supabase)."],
  [/'precio' column of 'turnos_fijos'/i, "Falta activar el precio propio de los turnos fijos en la base de datos (paso de SQL en Supabase)."],
  [/bucket not found|'foto' column/i, "Falta activar las fotos privadas en la base de datos (paso de SQL en Supabase). No se guardó nada."],
  [/fijo_cobros.*schema cache|relation .*fijo_cobros.* does not exist/i, "Falta activar el cobro de turnos fijos en la base de datos (paso de SQL en Supabase)."],
  [/'(guardado|torneo_id)' column of 'cancelaciones'|cancelaciones_tipo_check|torneos_estado_check/i, "Falta activar la cancelación de eventos en la base de datos (paso de SQL en Supabase). No se cambió nada."],
  [/(cantina_productos|consumos|consumo_items|consumo_pagos).*schema cache|relation .*(cantina_productos|consumo).* does not exist/i, "Falta activar los consumos en la base de datos (paso de SQL en Supabase)."],
  [/violates foreign key/i, "No se puede borrar porque tiene otros datos asociados."],
  [/duplicate key|already exists|unique constraint/i, "Eso ya estaba cargado."],
  [/quota|storage.*full|sin espacio/i, "No queda espacio para guardar. Borrá alguna foto vieja o avisá al club."],
  [/payload too large|entity too large|exceeded the maximum allowed size/i, "El archivo es muy pesado. Probá con una foto más chica."],
  [/rate limit|too many requests|429/i, "Hiciste muchos intentos seguidos. Esperá un minuto y probá de nuevo."],
  [/mercadopago|mercado pago/i, "No pudimos conectar con Mercado Pago. Probá de nuevo en unos minutos."],
];

/** Mensaje amigable para un error. Los mensajes que ya escribimos en castellano se dejan igual. */
export function mensajeAmigable(error) {
  const m = String((error && (error.message || error.error_description || error)) || "");
  const sinInternet = typeof navigator !== "undefined" && navigator.onLine === false;
  const AVISO = "Estás sin internet. Cuando vuelva la conexión, probá de nuevo.";
  if (sinInternet && (!m || REGLAS[0][0].test(m) || REGLAS[1][0].test(m))) return AVISO;
  for (const [re, texto] of REGLAS) if (re.test(m)) return texto;
  // Errores técnicos en inglés o códigos de base de datos: mensaje genérico.
  if (!m || /^[A-Z0-9_]+$|\b(the|is|of|for|cannot|undefined|null|object|function|property|syntax|unexpected)\b/i.test(m)) {
    if (sinInternet) return AVISO;
    return "Algo salió mal. Probá de nuevo y, si sigue pasando, avisanos por WhatsApp.";
  }
  return m;
}

/** Cartel de error con botón para reintentar, para usar dentro de una sección de la página. */
export function cartelError(contenedor, error, { titulo = "No pudimos cargar esta parte", reintentar = null } = {}) {
  console.error(error);
  const id = "reint-" + Math.random().toString(36).slice(2, 8);
  contenedor.innerHTML = `<div class="cartel-error" role="alert">
    <div class="cartel-error__icono" aria-hidden="true">🎾</div>
    <div><strong>${escaparTexto(titulo)}</strong><p>${escaparTexto(mensajeAmigable(error))}</p>
    ${reintentar ? `<button class="btn btn--secundario btn--chico" id="${id}">Reintentar</button>` : ""}</div></div>`;
  if (reintentar) document.getElementById(id).onclick = reintentar;
}

function escaparTexto(s) {
  return String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
}

/** Avisos globales: sin conexión y errores que nadie atrapó. Se llama una vez por página. */
export function instalarAvisosGlobales(toast) {
  if (window.__avisosRP) return;
  window.__avisosRP = true;
  const banda = document.createElement("div");
  banda.className = "banda-offline";
  banda.setAttribute("role", "status");
  banda.textContent = "📡 Sin conexión: lo que ves puede no estar actualizado.";
  document.body.appendChild(banda);
  const estado = () => banda.classList.toggle("banda-offline--visible", navigator.onLine === false);
  window.addEventListener("offline", estado);
  window.addEventListener("online", () => { estado(); toast("Volvió la conexión."); });
  estado();
  let ultimo = 0;
  const avisar = (e) => {
    const ahora = Date.now();
    if (ahora - ultimo < 4000) return; // un solo cartel aunque fallen varias cosas juntas
    ultimo = ahora;
    toast(mensajeAmigable(e), "error", 6000);
  };
  window.addEventListener("unhandledrejection", (ev) => { console.error(ev.reason); avisar(ev.reason); });
  window.addEventListener("error", (ev) => { if (ev.error) { console.error(ev.error); avisar(ev.error); } });
}
