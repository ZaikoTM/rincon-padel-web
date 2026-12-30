/** Mi cuenta: perfil del jugador (foto, redes, categoría), reservas e historial de torneos. */
import { montarLayout } from "../nav.js";
import { requerirSesion, obtenerPerfil, actualizarPerfil, salir, cambiarClave, celularLegible, esDemo } from "../auth.js";
import { misReservas, puedeCancelar, cancelarReserva, horariosParaMiCambio, moverMiReserva, diaDeTurno } from "../servicios/turnos.js";
import { listarCategorias, historialDe, obtenerRanking } from "../servicios/torneos.js";
import { miJugador, reclamarJugador, listarJugadoresPublicos, nombreJugador, ascensosDe } from "../servicios/jugadores.js";
import { nombreLargo } from "../padel/categorias.js";
import { elegirYSubirFotoPerfil } from "../servicios/archivos.js";
import { torneoTerminado } from "../padel/vigencia.js";
import { NOMBRE_INSTANCIA, nivelJugador, claveJugador } from "../padel/ranking.js";
import { fechaHoraTexto } from "../padel/mensajes.js";
import { formatoPesos, duracionTexto, hoyAR, sumarDias, partesDia, etiquetaDia, minutosAHora } from "../padel/tiempo.js";
import { $, escapar, conBoton, toast, confirmar, cargando, datosFormulario, htmlAvatar, modal } from "../ui.js";
import { cartelError } from "../errores.js";
import { animarContadores } from "../animaciones.js";
import { estadisticasTorneos, estadisticasReservas, logrosJugador } from "../padel/estadisticasJugador.js";
import { htmlResumen, htmlForma, htmlDesglose, htmlLogros, htmlAscensos } from "../componentes/statsJugador.js";
import { repo } from "../datos/index.js";

montarLayout();

const ESTADOS = { confirmada: "Confirmada", pendiente_pago: "Falta pagar", cancelada: "Cancelada", expirada: "Vencida", jugada: "Jugada", ausente: "Ausente" };
const POSICION = { drive: "Drive", reves: "Revés", ambos: "Drive y revés" };
const FOTO_MAX_MB = 25;
let historialActual = null;
let ultimoNivel = null;

(async function iniciar() {
  let perfil = await requerirSesion();
  if (!perfil) return;

  pintarCabecera(perfil);
  llenarFormulario(perfil);

  const f = $("#form-perfil");
  f.onsubmit = (e) => {
    e.preventDefault();
    conBoton(e.submitter, async () => {
      await actualizarPerfil({ ...datosFormulario(f), perfil_publico: f.perfil_publico.checked, publico_redes: f.publico_redes.checked });
      perfil = await obtenerPerfil();
      pintarCabecera(perfil);
      llenarFormulario(perfil);
      pintarHistorial(perfil);
      toast("Datos guardados.");
    });
  };
  $("#btn-salir").onclick = async (e) => {
    const b = e.currentTarget;
    const { cerrarSesion, puedeSalir } = await import("../nav.js");
    if (!(await puedeSalir())) return;
    b.disabled = true;
    await cerrarSesion();
    location.href = "index.html";
  };

  // Foto de perfil (delegado: la cabecera se vuelve a pintar).
  $("#perfil-cabecera").addEventListener("change", async (e) => {
    if (e.target.id !== "pf-foto") return;
    const archivo = e.target.files && e.target.files[0];
    e.target.value = "";
    if (!archivo) return;
    if (archivo.size > FOTO_MAX_MB * 1024 * 1024) return toast(`La foto pesa demasiado (máximo ${FOTO_MAX_MB} MB).`, "error");
    const etiqueta = $("#pf-foto-btn");
    try {
      const url = await elegirYSubirFotoPerfil(archivo, `perfiles/${perfil.id}`, () => {
        etiqueta.classList.add("cargando");
        etiqueta.lastChild.textContent = "Subiendo…";
      });
      if (!url) return;
      await actualizarPerfil({ foto_url: url });
      perfil = await obtenerPerfil();
      pintarCabecera(perfil);
      montarAvatarHeader(perfil);
      toast("¡Foto actualizada!");
    } catch (err) {
      toast(err.message || "No se pudo subir la foto.", "error");
      pintarCabecera(perfil);
    }
  });
  $("#perfil-cabecera").addEventListener("click", async (e) => {
    if (!e.target.closest("#pf-foto-quitar")) return;
    const ok = await confirmar("¿Quitar tu foto de perfil?", { si: "Quitar" });
    if (!ok) return;
    await actualizarPerfil({ foto_url: null });
    perfil = await obtenerPerfil();
    pintarCabecera(perfil);
    montarAvatarHeader(perfil);
  });

  if (new URLSearchParams(location.search).has("cambiar-clave") && !esDemo) {
    $("#cambiar-clave").innerHTML = `
      <form class="tarjeta form" id="form-clave" style="margin-bottom:16px">
        <h2 style="font-size:1.1rem">Elegí tu nueva contraseña</h2>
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

  cargarCategorias(perfil);
  pintarReservas(perfil);
  pintarHistorial(perfil);
  pintarFicha(perfil);
})();

function montarAvatarHeader(perfil) {
  const a = document.querySelector("#btn-cuenta .avatar");
  if (a) a.outerHTML = htmlAvatar(perfil);
}

function nombreCompleto(p) {
  return `${p.apellido || ""} ${p.nombre || ""}`.trim();
}



function pintarCabecera(p, historial = historialActual, nivel = ultimoNivel) {
  const cont = $("#perfil-cabecera");
  const redes = [
    p.celular ? `<a class="red red--wsp" href="https://wa.me/${escapar(p.celular)}" target="_blank" rel="noopener">WhatsApp ${escapar(celularLegible(p.celular))}</a>` : "",
    p.instagram ? `<a class="red red--ig" href="https://instagram.com/${encodeURIComponent(p.instagram)}" target="_blank" rel="noopener">@${escapar(p.instagram)}</a>` : "",
    p.facebook ? `<a class="red red--fb" href="${escapar(p.facebook)}" target="_blank" rel="noopener">Facebook</a>` : "",
  ].filter(Boolean).join("");
  const r = historial && historial.resumen;
  cont.innerHTML = `
    <div class="perfil-jugador__foto">
      ${htmlAvatar(p, "avatar-grande")}
      <label class="perfil-jugador__cambiar" id="pf-foto-btn">
        <input type="file" id="pf-foto" accept="image/*,.heic,.heif" class="sr-only">
        <span aria-hidden="true">📷</span><span>${p.foto_url ? "Cambiar foto" : "Subir foto"}</span>
      </label>
      ${p.foto_url ? `<button type="button" class="enlace-suave" id="pf-foto-quitar">Quitar</button>` : ""}
    </div>
    <div class="perfil-jugador__info">
      <h2 class="perfil-jugador__nombre">${escapar(nombreCompleto(p) || "Jugador")}</h2>
      ${p.apodo ? `<p class="perfil-jugador__apodo">@${escapar(p.apodo)}</p>` : ""}
      <div class="perfil-jugador__chips">
        ${p.categoria ? `<span class="chip chip--verde">Categoría ${escapar(p.categoria)}</span>` : `<span class="chip chip--gris">Sin categoría</span>`}
        ${p.posicion ? `<span class="chip chip--gris">${POSICION[p.posicion] || ""}</span>` : ""}
        ${nivel ? `<span class="chip chip--nivel chip--nivel-${nivel.nivel.id}" title="Nivel según tu puesto en el ranking de tu categoría">${nivel.nivel.icono} ${nivel.nivel.nombre}</span>` : ""}
      </div>
      ${nivel && nivel.posicion ? `<p class="perfil-jugador__puesto">Puesto <strong>#${nivel.posicion}</strong> de ${nivel.total} en ${escapar(nivel.categoria)}${nivel.faltan ? ` · te faltan <strong>${nivel.faltan} pts</strong> para subir un puesto` : nivel.posicion === 1 ? " · ¡estás primero!" : ""}</p>` : ""}
      ${p.sobre_mi ? `<p class="perfil-jugador__sobre">${escapar(p.sobre_mi)}</p>` : ""}
      ${redes ? `<div class="perfil-jugador__redes">${redes}</div>` : `<p class="texto-suave" style="font-size:.85rem;margin:6px 0 0">Completá tus datos y redes más abajo.</p>`}
    </div>
    ${r ? `
    <dl class="perfil-jugador__numeros">
      <div><dt>Torneos</dt><dd data-contar="${r.torneos}">0</dd></div>
      <div><dt>Partidos</dt><dd data-contar="${r.pj}">0</dd></div>
      <div><dt>Ganados</dt><dd data-contar="${r.pg}">0</dd></div>
      <div><dt>Efectividad</dt><dd ${r.pj ? `data-contar="${Math.round(r.efectividad * 100)}" data-sufijo="%"` : ""}>${r.pj ? "0%" : "–"}</dd></div>
      <div><dt>Títulos</dt><dd data-contar="${r.titulos}">0</dd></div>
      <div><dt>Puntos</dt><dd data-contar="${r.puntos}">0</dd></div>
    </dl>` : ""}`;
  if (r) animarContadores(cont);
}

function llenarFormulario(perfil) {
  const f = $("#form-perfil");
  f.nombre.value = perfil.nombre || "";
  f.apellido.value = perfil.apellido || "";
  f.celular.value = celularLegible(perfil.celular);
  f.apodo.value = perfil.apodo || "";
  f.instagram.value = perfil.instagram ? "@" + perfil.instagram : "";
  f.facebook.value = perfil.facebook || "";
  f.posicion.value = perfil.posicion || "";
  f.sobre_mi.value = perfil.sobre_mi || "";
  f.perfil_publico.checked = perfil.perfil_publico !== false;
  f.publico_redes.checked = perfil.publico_redes === true;
  f.categoria.value = perfil.categoria || "";
  $("#pf-email").value = perfil.email || "";
  $("#falta-celular").innerHTML = perfil.celular ? "" : `
    <div class="aviso aviso--info" style="margin-bottom:14px">📱 <strong>Falta tu celular.</strong> Cargalo en <a href="#form-perfil">Mis datos</a> para poder reservar y recibir los avisos del club por WhatsApp.</div>`;
  if (!perfil.celular) f.celular.focus({ preventScroll: true });
}

async function cargarCategorias(perfil) {
  const sel = $("#pf-cat");
  try {
    const cats = await listarCategorias();
    const nombres = cats.map((c) => c.nombre || c.codigo || c.id).filter(Boolean);
    if (perfil.categoria && !nombres.includes(perfil.categoria)) nombres.push(perfil.categoria);
    sel.innerHTML = `<option value="">Todavía no sé</option>` + nombres.map((n) => `<option value="${escapar(n)}">${escapar(n)}</option>`).join("");
    sel.value = perfil.categoria || "";
  } catch (e) {
    console.warn("[RinconPadel] categorías", e);
  }
}


async function pintarHistorial(perfil) {
  const cont = $("#mi-historial");
  cargando(cont, "Buscando tus torneos…");
  try {
    const [h, ranking] = await Promise.all([historialDe(nombreCompleto(perfil)), obtenerRanking().catch(() => ({}))]);
    historialActual = h;
    const cat = perfil.categoria || (h.torneos[0] && h.torneos[0].categoria);
    const lista = (cat && ranking[cat]) || [];
    const nivel = cat ? { ...nivelJugador(lista, claveJugador(nombreCompleto(perfil))), categoria: cat } : null;
    ultimoNivel = nivel;
    pintarCabecera(perfil, h, nivel);
    pintarCategoria(lista, nivel, cat);
    pintarEstadisticas(perfil, h);
    if (!h.torneos.length) {
      cont.innerHTML = `<div class="tarjeta vacio">Todavía no jugaste torneos con el nombre <strong>${escapar(nombreCompleto(perfil))}</strong>. <a href="torneos.html">Mirá los próximos torneos</a>.</div>`;
      return;
    }
    const terminados = new Set(h.torneos.filter((t) => torneoTerminado(t.torneo)).map((t) => t.torneo.id));
    const proximos = h.partidos.filter((p) => !p.jugado && !terminados.has(p.torneoId));
    const jugados = h.partidos.filter((p) => p.jugado);
    cont.innerHTML = `
      ${proximos.length ? `
        <h3 class="historial__sub">Próximos partidos</h3>
        <div class="lista">${proximos.map(itemPartido).join("")}</div>` : ""}
      <h3 class="historial__sub">Torneos</h3>
      <div class="lista">${h.torneos.map(itemTorneo).join("")}</div>
      ${jugados.length ? `
        <h3 class="historial__sub">Partidos jugados</h3>
        <div class="lista" id="hist-jugados">${jugados.slice(0, 10).map(itemPartido).join("")}</div>
        ${jugados.length > 10 ? `<button class="btn btn--fantasma btn--chico" id="hist-mas" type="button" style="margin-top:10px">Ver los ${jugados.length} partidos</button>` : ""}` : ""}`;
    const mas = $("#hist-mas");
    if (mas) mas.onclick = () => { $("#hist-jugados").innerHTML = jugados.map(itemPartido).join(""); mas.remove(); };
  } catch (e) {
    pintarEstadisticas(perfil, null);
    cartelError(cont, e, { titulo: "No pudimos cargar tu historial", reintentar: () => pintarHistorial(perfil) });
  }
}

/** Jugadores de tu categoría cerca tuyo en el ranking: para buscar compañero o rival. */
function pintarCategoria(lista, nivel, cat) {
  const cont = $("#mi-categoria");
  if (!cont) return;
  if (!cat || !lista.length) { cont.innerHTML = ""; return; }
  const yo = nivel && nivel.jugador;
  const companeros = new Set((historialActual?.torneos || []).map((t) => claveJugador(t.companero)));
  const otros = lista.filter((j) => j === yo || !companeros.has(j.clave));
  const k = yo ? otros.indexOf(yo) : 0;
  const cerca = otros.slice(Math.max(0, k - 3), k + 4).filter((j) => j !== yo).slice(0, 6);
  if (!cerca.length) { cont.innerHTML = ""; return; }
  cont.innerHTML = `
    <h3 class="historial__sub">Jugadores de tu nivel en ${escapar(cat)}</h3>
    <p class="texto-suave" style="font-size:.85rem;margin:0 0 8px">Ideal para armar pareja o desafiar a alguien. Salen del ranking de los torneos del club.</p>
    <div class="cerca">${cerca.map((j) => `
      <a class="cerca__item" href="ranking.html?cat=${encodeURIComponent(cat)}&q=${encodeURIComponent(j.nombre)}">
        <span class="cerca__pos">#${j.posicion}</span>
        <span class="cerca__nombre">${escapar(j.nombre)}</span>
        <span class="cerca__pts">${j.puntos} pts</span>
      </a>`).join("")}</div>`;
}

function itemTorneo(t) {
  const fecha = t.torneo.fecha_inicio ? new Date(t.torneo.fecha_inicio + "T12:00:00").toLocaleDateString("es-AR", { day: "numeric", month: "short", year: "numeric" }) : "";
  const inst = t.instancia
    ? `<span class="estado ${t.instancia === "campeon" ? "estado--confirmada" : ""}">${t.instancia === "campeon" ? "🏆 " : ""}${NOMBRE_INSTANCIA[t.instancia]}</span>`
    : `<span class="estado">${torneoTerminado(t.torneo) ? "Terminado" : "En juego"}</span>`;
  return `
    <a class="item item--enlace" href="torneo.html?t=${encodeURIComponent(t.slug)}">
      <div class="item__principal">
        <span class="item__titulo">${escapar(t.torneo.nombre)}</span>
        <span class="item__sub">${escapar(fecha)} · Cat. ${escapar(t.categoria)} · con ${escapar(t.companero)}${t.puntos ? ` · <strong class="texto-verde">+${t.puntos} pts</strong>` : ""}</span>
      </div>
      <div class="item__acciones">${inst}</div>
    </a>`;
}

function itemPartido(p) {
  const cuando = p.inicio ? fechaHoraTexto(p.inicio) : "Horario a definir";
  const res = p.jugado
    ? `<span class="resultado-chip ${p.gano ? "resultado-chip--g" : "resultado-chip--p"}" aria-label="${p.gano ? "Ganado" : "Perdido"}">${p.gano ? "G" : "P"}</span><span class="sets">${p.sets.map(([a, b]) => `${a}-${b}`).join(" ")}</span>`
    : `<span class="estado">${escapar(cuando)}</span>`;
  return `
    <div class="item">
      <div class="item__principal">
        <span class="item__titulo">vs ${escapar(p.rival)}</span>
        <span class="item__sub">${escapar(p.torneo)} · ${escapar(p.instancia)} · con ${escapar(p.companero)}${p.jugado && p.inicio ? ` · ${escapar(cuando)}` : ""}</span>
      </div>
      <div class="item__acciones">${res}</div>
    </div>`;
}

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
    // "Falta uno" con el horario del turno ya cargado (los turnos después de medianoche cuentan como del día anterior).
    const linkFaltaUno = (r) => {
      const p = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone: "America/Argentina/Buenos_Aires", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date(r.inicio)).map((x) => [x.type, x.value]));
      let fecha = `${p.year}-${p.month}-${p.day}`, min = Number(p.hour) * 60 + Number(p.minute);
      if (min < 480) { const d = new Date(fecha + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() - 1); fecha = d.toISOString().slice(0, 10); min += 1440; }
      return `disponibles.html?falta&fecha=${fecha}&hora=${min}&dur=${r.duracion_min}&turno=1`;
    };
    cont.innerHTML = lista
      .map((r) => {
        const futura = r.inicio > ahora;
        return `
        <div class="item">
          <div class="item__principal">
            <span class="item__titulo">${escapar(fechaHoraTexto(r.inicio, r.fin))}</span>
            <span class="item__sub">${r.tipo === "clase" ? `${escapar(r.nombre)} · Se paga al profe` : `${duracionTexto(r.duracion_min)} · Seña ${formatoPesos(r.sena)} ${r.sena_pagada ? "pagada" : ""} · Resto ${formatoPesos(r.precio_total - (r.sena_pagada ? r.sena : 0))}`}</span>
          </div>
          <div class="item__acciones">
            <span class="estado estado--${r.estado}">${ESTADOS[r.estado] || r.estado}</span>
            ${r.estado === "pendiente_pago" ? `<a class="btn btn--primario btn--chico" href="reserva.html?id=${r.id}">Pagar</a>` : ""}
            ${r.estado === "confirmada" && ["turno", "clase"].includes(r.tipo || "turno") ? `<a class="btn btn--secundario btn--chico" href="reserva.html?id=${r.id}">Ver ticket</a>` : ""}
            ${futura && puedeCancelar(r) && (r.tipo || "turno") === "turno" ? `<button class="btn btn--secundario btn--chico" data-mover="${r.id}">Cambiar horario</button>` : ""}
            ${futura && puedeCancelar(r) ? `<button class="btn btn--fantasma btn--chico" data-cancelar="${r.id}">Cancelar</button>` : ""}
            ${futura && r.estado === "confirmada" && (r.tipo || "turno") === "turno" ? `<a class="btn btn--fantasma btn--chico" href="${linkFaltaUno(r)}">🔥 Me falta uno</a>` : ""}
          </div>
        </div>`;
      })
      .join("");
    cont.onclick = async (e) => {
      const bm = e.target.closest("[data-mover]");
      if (bm) return abrirCambioHorario(lista.find((x) => x.id === bm.dataset.mover), () => pintarReservas(perfil));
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
    cartelError(cont, e, { titulo: "No pudimos cargar esta parte", reintentar: () => location.reload() });
  }
}


/** Ficha de jugador del club: ver la mía o decir "este soy yo". */
async function pintarFicha(perfil) {
  const cont = $("#mi-ficha");
  if (!cont || perfil.rol === "admin") return;
  let mio;
  try { mio = await miJugador(); } catch { return; }
  const cats = (j) => (j.categorias || []).map((c) => `<span class="chip">${escapar(nombreLargo(c))}</span>`).join(" ");
  if (mio?.asociado) {
    cont.innerHTML = `<div class="tarjeta mi-ficha"><span aria-hidden="true">🎾</span><div><strong>Sos ${escapar(nombreJugador(mio.asociado))} en el ranking</strong><div class="chips" style="margin-top:6px">${cats(mio.asociado) || `<span class="texto-suave">Sin categoría todavía</span>`}</div>
      <small class="texto-suave">Las categorías las actualiza el club cuando ascendés.</small></div></div>`;
    return;
  }
  if (mio?.pendiente) {
    cont.innerHTML = `<div class="tarjeta mi-ficha"><span aria-hidden="true">⏳</span><div><strong>Pediste ser ${escapar(nombreJugador(mio.pendiente))}</strong><br><small class="texto-suave">El club lo tiene que aprobar. Te avisamos acá cuando esté.</small></div></div>`;
    return;
  }
  const lista = await listarJugadoresPublicos().catch(() => []);
  const libres = lista.filter((j) => !j.tiene_cuenta && j.activo !== false);
  if (!libres.length) return;
  cont.innerHTML = `<details class="tarjeta mi-ficha mi-ficha--buscar"><summary><strong>¿Ya jugaste en el club? Buscate en la lista de jugadores</strong></summary>
    <p class="texto-suave" style="font-size:.88rem">Así tus torneos, tu categoría y tus puntos quedan en tu cuenta.</p>
    <div class="campo" style="margin:0 0 8px"><input type="search" id="mf-buscar" placeholder="Escribí tu apellido…" aria-label="Buscar mi nombre"></div>
    <div id="mf-lista" class="mf-lista"></div></details>`;
  const pintarLista = (q) => {
    const t = q.trim().toLowerCase();
    const r = t.length < 2 ? [] : libres.filter((j) => `${nombreJugador(j)} ${j.apellido} ${j.nombre}`.toLowerCase().includes(t)).slice(0, 8);
    $("#mf-lista").innerHTML = t.length < 2 ? "" : r.map((j) => `<div class="mf-item"><span><b>${escapar(nombreJugador(j))}</b> ${cats(j)}</span><button class="btn btn--primario btn--chico" data-soy="${j.id}">Soy yo</button></div>`).join("") || `<p class="texto-suave" style="margin:0">No aparecés. Cuando juegues tu primer torneo te sumamos.</p>`;
  };
  $("#mf-buscar").oninput = (e) => pintarLista(e.target.value);
  $("#mf-lista").onclick = (e) => {
    const b = e.target.closest("[data-soy]");
    if (!b) return;
    conBoton(b, async () => {
      const r = await reclamarJugador(b.dataset.soy);
      toast(r === "asociado" ? "¡Listo! Tu cuenta quedó asociada." : "Pedido enviado. El club lo va a aprobar.");
      pintarFicha(perfil);
    });
  };
}

/* ---------- Mis estadísticas: turnos, clases y torneos ---------- */
const DIAS = ["domingos", "lunes", "martes", "miércoles", "jueves", "viernes", "sábados"];

async function pintarEstadisticas(perfil, historial) {
  const cont = $("#mis-estadisticas");
  if (!cont) return;
  const [reservas, mio] = await Promise.all([
    repo.listar("reservas", { eq: { perfil_id: perfil.id }, orden: "inicio", desc: true, limite: 500 }).catch(() => []),
    perfil.rol === "admin" ? null : miJugador().catch(() => null),
  ]);
  const ascensos = mio?.asociado ? await ascensosDe(mio.asociado.id) : [];
  const r = estadisticasReservas(reservas);
  const t = estadisticasTorneos(historial || { torneos: [], partidos: [] });
  const logros = logrosJugador(t, ascensos);
  const caja = (titulo, valor, sub = "") => `<div class="stat-jugador"><dt>${titulo}</dt><dd>${valor}</dd>${sub ? `<small>${sub}</small>` : ""}</div>`;
  const nombres = (lista) => lista.map((x) => `${escapar(x.nombre)} <span class="texto-suave">(${x.veces})</span>`).join("<br>");
  cont.innerHTML = `
    <h3 class="historial__sub">En la cancha</h3>
    <dl class="stats-jugador">
      ${caja("Turnos jugados", r.turnos)}
      ${caja("Horas de pádel", String(r.horas).replace(".", ","))}
      ${caja("Clases tomadas", r.clases)}
      ${caja("Próximas reservas", r.proximos)}
    </dl>
    ${r.turnos ? `<p class="texto-suave stats-jugador__nota">Jugás más los <strong>${DIAS[r.diaFavorito]}</strong>${r.horaFavorita ? `, sobre todo a las <strong>${r.horaFavorita}</strong>` : ""}.</p>` : `<p class="texto-suave stats-jugador__nota">Cuando juegues tus turnos reservados con tu cuenta, acá vas a ver tus horas en la cancha. <a href="turnos.html">Reservar</a></p>`}
    <h3 class="historial__sub">En torneos</h3>
    ${t.pj || t.torneos ? `
    ${htmlResumen(t)}
    ${htmlForma(t)}
    ${htmlDesglose(t)}
    <div class="stats-listas">
      ${t.companeros.length ? `<div class="tarjeta"><h4>Compañeros más frecuentes</h4><p>${nombres(t.companeros)}</p></div>` : ""}
      ${t.rivales.length ? `<div class="tarjeta"><h4>Rivales más enfrentados</h4><p>${nombres(t.rivales)}</p></div>` : ""}
      ${t.mejorResultado ? `<div class="tarjeta"><h4>Mejor resultado</h4><p>${escapar(NOMBRE_INSTANCIA[t.mejorResultado.instancia] || t.mejorResultado.instancia)} · ${escapar(t.mejorResultado.torneo?.nombre ?? t.mejorResultado.torneo)}${t.mejorResultado.puntos ? ` <span class="texto-suave">(${t.mejorResultado.puntos} pts)</span>` : ""}</p></div>` : ""}
      ${t.duplaDeOro && t.duplaDeOro.veces > 1 ? `<div class="tarjeta"><h4>Dupla de oro</h4><p>${escapar(t.duplaDeOro.nombre)} <span class="texto-suave">(${t.duplaDeOro.veces} ganados juntos)</span></p></div>` : ""}
    </div>` : `<p class="texto-suave stats-jugador__nota">Cuando juegues un torneo del club con tu nombre y apellido, acá vas a ver tus partidos, victorias, derrotas, rachas y logros. <a href="torneos.html">Ver torneos</a></p>`}
    ${ascensos.length ? `<h3 class="historial__sub">Mis ascensos</h3>${htmlAscensos(ascensos)}` : ""}
    ${perfil.rol === "admin" ? "" : `<h3 class="historial__sub">Mis logros</h3>${htmlLogros(logros)}`}`;
}

/* ---------- Cambiar el horario de un turno (hasta 24 h antes; la seña pasa al nuevo horario) ---------- */
function abrirCambioHorario(reserva, alTerminar) {
  if (!reserva) return;
  let fecha = diaDeTurno(reserva.inicio);
  if (fecha < hoyAR()) fecha = hoyAR();
  const dias = Array.from({ length: 14 }, (_, i) => sumarDias(hoyAR(), i));
  const m = modal({
    titulo: "Cambiar horario",
    contenido: `<p class="texto-suave" style="margin-top:0">Turno actual: <strong>${escapar(fechaHoraTexto(reserva.inicio, reserva.fin))}</strong> · ${duracionTexto(reserva.duracion_min)}. Elegí otro día y horario libre: la seña ${reserva.sena_pagada ? "que pagaste " : ""}pasa al nuevo turno.</p>
      <div class="dias" id="cm-dias" role="group" aria-label="Día">${dias.map((f) => { const p = partesDia(f); return `<button type="button" class="dia" data-fecha="${f}" aria-pressed="${f === fecha}">${p.corto}<strong>${p.numero}</strong>${p.mes}</button>`; }).join("")}</div>
      <h3 id="cm-titulo" style="margin:14px 0 8px"></h3>
      <div id="cm-horarios"></div>`,
  });
  const nodo = m.nodo;
  async function pintar() {
    const cont = nodo.querySelector("#cm-horarios");
    nodo.querySelector("#cm-titulo").textContent = etiquetaDia(fecha, true);
    cargando(cont, "Buscando horarios…");
    try {
      const hs = (await horariosParaMiCambio(fecha, reserva)).filter((h) => h.libre);
      cont.innerHTML = hs.length
        ? `<div class="horarios">${hs.map((h) => `<button type="button" class="horario horario--libre" data-inicio="${h.inicio}">${minutosAHora(h.inicio)}<small>a ${minutosAHora(h.inicio + reserva.duracion_min)}</small></button>`).join("")}</div>`
        : `<div class="tarjeta vacio">No hay horarios libres de ${duracionTexto(reserva.duracion_min)} este día. Probá otro.</div>`;
    } catch (e) {
      cartelError(cont, e, { titulo: "No pudimos cargar los horarios", reintentar: pintar });
    }
  }
  nodo.querySelector("#cm-dias").onclick = (e) => {
    const b = e.target.closest("[data-fecha]");
    if (!b) return;
    fecha = b.dataset.fecha;
    nodo.querySelectorAll("#cm-dias .dia").forEach((x) => x.setAttribute("aria-pressed", x === b));
    pintar();
  };
  nodo.querySelector("#cm-horarios").onclick = async (e) => {
    const b = e.target.closest("[data-inicio]");
    if (!b) return;
    const inicio = Number(b.dataset.inicio);
    const ok = await confirmar(`¿Pasar tu turno al ${etiquetaDia(fecha, true)} a las ${minutosAHora(inicio)}?`, { si: "Sí, cambiar" });
    if (!ok) return;
    await conBoton(b, async () => {
      await moverMiReserva(reserva, fecha, inicio);
      m.cerrar();
      toast("¡Listo! Tu turno cambió de horario.");
      alTerminar();
    });
  };
  nodo.querySelector('#cm-dias [aria-pressed="true"]')?.scrollIntoView({ inline: "center", block: "nearest" });
  pintar();
}
