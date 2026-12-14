/**
 * Página Turnos: días, duración, grilla de horarios y reserva con seña.
 */
import { montarLayout } from "../nav.js";
import { obtenerReglas, opcionesDelDia, reservar, sena } from "../servicios/turnos.js";
import { obtenerPerfil, normalizarCelular, celularLegible, esDemo } from "../auth.js";
import { hoyAR, sumarDias, partesDia, etiquetaDia, minutosAHora, formatoPesos, duracionTexto } from "../padel/tiempo.js";
import { $, escapar, modal, conBoton, cargando } from "../ui.js";

montarLayout();

const DIAS_VISIBLES = 14;
const params = new URLSearchParams(location.search);
const estado = {
  fecha: params.get("fecha") || hoyAR(),
  duracion: Number(params.get("dur")) || 90,
  reglas: null,
};

function pintarDias() {
  const hoy = hoyAR();
  const cont = $("#dias");
  cont.innerHTML = Array.from({ length: DIAS_VISIBLES }, (_, i) => {
    const f = sumarDias(hoy, i);
    const p = partesDia(f);
    const nombre = i === 0 ? "Hoy" : i === 1 ? "Mañana" : p.corto;
    return `<button class="dia" data-fecha="${f}" aria-pressed="${f === estado.fecha}">${nombre}<strong>${p.numero}</strong>${p.mes}</button>`;
  }).join("");
  cont.onclick = (e) => {
    const b = e.target.closest("[data-fecha]");
    if (!b) return;
    estado.fecha = b.dataset.fecha;
    cont.querySelectorAll(".dia").forEach((x) => x.setAttribute("aria-pressed", x === b));
    pintarHorarios();
  };
  cont.querySelector('[aria-pressed="true"]')?.scrollIntoView({ inline: "center", block: "nearest" });
}

async function pintarHorarios() {
  const cont = $("#horarios");
  $("#titulo-dia").textContent = etiquetaDia(estado.fecha, true);
  const ds = estado.reglas.duraciones;
  $("#nota-precio").innerHTML = ds
    .map((d) => `<span><strong>${duracionTexto(d.minutos)}</strong> ${formatoPesos(d.precio)} <span class="texto-suave">· seña ${formatoPesos(sena(d.precio, estado.reglas.porcentajeSena))}</span></span>`)
    .join("") + `<span class="texto-suave">El resto se paga en la cancha.</span>`;
  cargando(cont, "Buscando horarios…");
  try {
    estado.horarios = await opcionesDelDia(estado.fecha);
    const horarios = estado.horarios;
    if (!horarios.length) {
      cont.innerHTML = `<div class="vacio">No quedan horarios para este día.</div>`;
      return;
    }
    const libres = horarios.filter((h) => h.libre).length;
    const etiqueta = (h) => {
      const ok = h.opciones.filter((o) => o.libre);
      if (ok.length === h.opciones.length) return ok.map((o) => duracionTexto(o.minutos)).join(" o ");
      return "solo " + ok.map((o) => duracionTexto(o.minutos)).join(" o ");
    };
    cont.innerHTML = `
      <p class="texto-suave" style="margin-top:0">${libres ? `${libres} horario${libres > 1 ? "s" : ""} para empezar a jugar` : "Día completo"}</p>
      <div class="horarios">${horarios
        .map((h) =>
          h.libre
            ? `<button class="horario horario--libre ${h.opciones.every((o) => o.libre) ? "" : "horario--parcial"}" data-inicio="${h.inicio}">${minutosAHora(h.inicio)}<small>${etiqueta(h)}</small></button>`
            : `<div class="horario" aria-label="${minutosAHora(h.inicio)} ocupado">${minutosAHora(h.inicio)}<small>ocupado</small></div>`
        )
        .join("")}</div>`;
    cont.onclick = (e) => {
      const b = e.target.closest("[data-inicio]");
      if (b) abrirReserva(Number(b.dataset.inicio));
    };
    const pedida = params.get("hora");
    if (pedida) {
      params.delete("hora");
      if (cont.querySelector(`[data-inicio="${pedida}"]`)) abrirReserva(Number(pedida));
    }
  } catch (e) {
    cont.innerHTML = `<div class="aviso aviso--error">No se pudieron cargar los horarios: ${escapar(e.message)}</div>`;
  }
}

async function abrirReserva(inicio) {
  const perfil = await obtenerPerfil().catch(() => null);
  const h = estado.horarios.find((x) => x.inicio === inicio);
  if (!h) return;
  const pct = estado.reglas.porcentajeSena;
  let elegida = h.opciones.find((o) => o.libre && o.minutos === estado.duracion) || h.opciones.find((o) => o.libre);
  const proximo = () => "No entra: la cancha está ocupada";
  const m = modal({
    titulo: `Reservar · ${etiquetaDia(estado.fecha, true)}`,
    contenido: `
      <p class="texto-suave" style="margin-top:0">Empezás a las <strong class="texto-verde">${minutosAHora(inicio)}</strong>. Elegí cuánto tiempo querés jugar:</p>
      <div class="opciones-duracion" role="radiogroup" aria-label="Duración">
        ${h.opciones
          .map((o) => `<button type="button" class="opcion-duracion" role="radio" data-min="${o.minutos}" ${o.libre ? "" : "disabled"} aria-checked="${o === elegida}">
            <span class="opcion-duracion__dur">${duracionTexto(o.minutos)}</span>
            <span class="opcion-duracion__hora">${minutosAHora(inicio)} – ${minutosAHora(o.fin)}</span>
            <span class="opcion-duracion__precio">${formatoPesos(o.precio)}</span>
            <span class="opcion-duracion__sena">${o.libre ? `Seña ${formatoPesos(sena(o.precio, pct))}` : escapar(proximo(o))}</span>
          </button>`)
          .join("")}
      </div>
      <form class="form" id="form-reserva" style="margin-top:14px">
        <div class="campo"><label for="rv-nombre">Nombre y apellido</label>
          <input id="rv-nombre" name="nombre" required autocomplete="name" value="${escapar(perfil ? `${perfil.nombre} ${perfil.apellido || ""}`.trim() : "")}"></div>
        <div class="campo"><label for="rv-cel">Celular (WhatsApp)</label>
          <input id="rv-cel" name="celular" type="tel" inputmode="tel" required placeholder="Ej. 3455454907" value="${escapar(perfil ? celularLegible(perfil.celular) : "")}"></div>
        <div class="aviso" id="rv-resumen"></div>
        ${perfil ? "" : `<p class="texto-suave" style="font-size:.85rem;margin:0"><a href="login.html?volver=turnos.html">Ingresá</a> para ver y cancelar tus reservas desde "Mi cuenta".</p>`}
        <button class="btn btn--primario btn--bloque" type="submit" id="rv-pagar"></button>
        ${esDemo ? `<p class="texto-suave centrado" style="font-size:.8rem;margin:0">Modo demo: el pago se simula.</p>` : ""}
      </form>`,
  });
  const resumen = () => {
    const monto = sena(elegida.precio, pct);
    m.nodo.querySelector("#rv-resumen").innerHTML = `<strong>${duracionTexto(elegida.minutos)}</strong> de ${minutosAHora(inicio)} a ${minutosAHora(elegida.fin)}. Pagás ahora la <strong>seña de ${formatoPesos(monto)}</strong> y los <strong>${formatoPesos(elegida.precio - monto)}</strong> restantes en la cancha. Si no te presentás, la seña no se devuelve. El horario queda guardado ${estado.reglas.minutosRetencion} minutos mientras pagás.`;
    m.nodo.querySelector("#rv-pagar").textContent = `Pagar seña ${formatoPesos(monto)} con Mercado Pago`;
    m.nodo.querySelectorAll(".opcion-duracion").forEach((b) => b.setAttribute("aria-checked", Number(b.dataset.min) === elegida.minutos));
  };
  m.nodo.querySelector(".opciones-duracion").onclick = (e) => {
    const b = e.target.closest(".opcion-duracion:not([disabled])");
    if (!b) return;
    elegida = h.opciones.find((o) => o.minutos === Number(b.dataset.min));
    estado.duracion = elegida.minutos;
    resumen();
  };
  resumen();
  const form = m.nodo.querySelector("#form-reserva");
  form.onsubmit = (e) => {
    e.preventDefault();
    const nombre = form.nombre.value.trim();
    const celular = normalizarCelular(form.celular.value);
    if (!celular) {
      form.celular.setCustomValidity("Poné característica + número, sin 0 ni 15 (ej. 3455454907).");
      form.celular.reportValidity();
      form.celular.oninput = () => form.celular.setCustomValidity("");
      return;
    }
    conBoton(form.querySelector("button[type=submit]"), async () => {
      const { urlPago } = await reservar({ fecha: estado.fecha, inicio, duracion: elegida.minutos, nombre, celular, perfilId: perfil?.id });
      location.href = urlPago;
    }).then(() => pintarHorarios());
  };
}

(async function iniciar() {
  estado.reglas = await obtenerReglas();
  if (!estado.reglas.duraciones.some((d) => d.minutos === estado.duracion)) estado.duracion = estado.reglas.duraciones[0].minutos;
  pintarDias();
  pintarHorarios();
})();
