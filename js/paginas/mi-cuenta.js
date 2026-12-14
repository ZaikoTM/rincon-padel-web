/** Mi cuenta: reservas del jugador y datos personales. */
import { montarLayout } from "../nav.js";
import { requerirSesion, actualizarPerfil, salir, cambiarClave, celularLegible, esDemo } from "../auth.js";
import { misReservas, puedeCancelar, cancelarReserva } from "../servicios/turnos.js";
import { fechaHoraTexto } from "../padel/mensajes.js";
import { formatoPesos, duracionTexto } from "../padel/tiempo.js";
import { $, escapar, conBoton, toast, confirmar, cargando, datosFormulario } from "../ui.js";

montarLayout();

const ESTADOS = { confirmada: "Confirmada", pendiente_pago: "Falta pagar", cancelada: "Cancelada", expirada: "Vencida", jugada: "Jugada", ausente: "Ausente" };

(async function iniciar() {
  const perfil = await requerirSesion();
  if (!perfil) return;

  const f = $("#form-perfil");
  f.nombre.value = perfil.nombre || "";
  f.apellido.value = perfil.apellido || "";
  f.celular.value = celularLegible(perfil.celular);
  $("#pf-email").value = perfil.email || "";
  f.onsubmit = (e) => {
    e.preventDefault();
    conBoton(e.submitter, async () => {
      await actualizarPerfil(datosFormulario(f));
      toast("Datos guardados.");
    });
  };
  $("#btn-salir").onclick = async () => {
    await salir();
    location.href = "index.html";
  };

  if (new URLSearchParams(location.search).has("cambiar-clave") && !esDemo) {
    $("#cambiar-clave").innerHTML = `
      <form class="tarjeta form" id="form-clave" style="margin-bottom:16px">
        <h3>Elegí tu nueva contraseña</h3>
        <div class="campo"><label for="nc">Nueva contraseña (mínimo 8)</label><input id="nc" name="password" type="password" minlength="8" required autocomplete="new-password"></div>
        <button class="btn btn--primario" type="submit">Cambiar contraseña</button>
      </form>`;
    $("#form-clave").onsubmit = (e) => {
      e.preventDefault();
      conBoton(e.submitter, async () => {
        await cambiarClave(e.target.password.value);
        $("#cambiar-clave").innerHTML = `<div class="aviso aviso--ok" style="margin-bottom:16px">Contraseña cambiada.</div>`;
      });
    };
  }

  pintarReservas(perfil);
})();

async function pintarReservas(perfil) {
  const cont = $("#mis-reservas");
  cargando(cont);
  try {
    const lista = await misReservas(perfil);
    if (!lista.length) {
      cont.innerHTML = `<div class="tarjeta vacio">Todavía no tenés reservas. <a href="turnos.html">Reservá tu primer turno</a>.</div>`;
      return;
    }
    const ahora = new Date().toISOString();
    cont.innerHTML = lista
      .map((r) => {
        const futura = r.inicio > ahora;
        return `
        <div class="item">
          <div class="item__principal">
            <span class="item__titulo">${escapar(fechaHoraTexto(r.inicio, r.fin))}</span>
            <span class="item__sub">${duracionTexto(r.duracion_min)} · Seña ${formatoPesos(r.sena)} ${r.sena_pagada ? "pagada" : ""} · Resto ${formatoPesos(r.precio_total - (r.sena_pagada ? r.sena : 0))}</span>
          </div>
          <div class="item__acciones">
            <span class="estado estado--${r.estado}">${ESTADOS[r.estado] || r.estado}</span>
            ${r.estado === "pendiente_pago" ? `<a class="btn btn--primario btn--chico" href="reserva.html?id=${r.id}">Pagar</a>` : ""}
            ${futura && puedeCancelar(r) ? `<button class="btn btn--fantasma btn--chico" data-cancelar="${r.id}">Cancelar</button>` : ""}
          </div>
        </div>`;
      })
      .join("");
    cont.onclick = async (e) => {
      const b = e.target.closest("[data-cancelar]");
      if (!b) return;
      const r = lista.find((x) => x.id === b.dataset.cancelar);
      const ok = await confirmar(`¿Cancelar el turno del ${fechaHoraTexto(r.inicio, r.fin)}? El club se va a comunicar por la seña.`, { si: "Sí, cancelar", peligro: true });
      if (!ok) return;
      await conBoton(b, async () => {
        await cancelarReserva(r);
        toast("Reserva cancelada.");
        pintarReservas(perfil);
      });
    };
  } catch (e) {
    cont.innerHTML = `<div class="aviso aviso--error">${escapar(e.message)}</div>`;
  }
}
