/** Clases: profe con foto y contacto, calendario de días y horarios para reservar (como Turnos). */
import { HTML_EXITO } from "../animaciones.js";
import { montarLayout } from "../nav.js";
import { listarProfes, listarHorariosClase, clasesDelDia, reservarClase, agendaDelProfe } from "../servicios/clases.js";
import { obtenerPerfil, normalizarCelular, nombreCompletoValido, celularLegible } from "../auth.js";
import { hoyAR, sumarDias, partesDia, etiquetaDia, minutosAHora, formatoPesos, diaSemana } from "../padel/tiempo.js";
import { centrarEnTira } from "../atras.js";
import { $, escapar, modal, conBoton, cargando, toast } from "../ui.js";
import { cartelError } from "../errores.js";
import { montarCarrusel } from "../componentes/carrusel.js";
import { listarFotosClases } from "../servicios/fotosClases.js";
import { listarPreciosClases, GRUPOS } from "../servicios/preciosClases.js";

montarLayout();
$("#compartir-flyer-clases")?.addEventListener("click", async (e) => {
  const b = e.currentTarget;
  b.disabled = true;
  try {
    const { abrirFlyersClases } = await import("../componentes/compartirFlyersClases.js");
    await abrirFlyersClases({ precios: estado.precios, profe: estado.profe });
  } catch (err) {
    console.warn(err);
    toast("No pudimos abrir el flyer. Probá de nuevo.", "error");
  } finally { b.disabled = false; }
});
const DIAS_VISIBLES = 14;
const estado = { esAdmin: false, profes: [], horarios: [], profe: null, fecha: hoyAR(), agenda: {}, precios: [] };
const agendadas = (f) => (estado.agenda[f] || []).filter((c) => f !== hoyAR() || c.fin > minutosAhora());
const minutosAhora = () => { const d = new Date(new Date().toLocaleString("en-US", { timeZone: "America/Argentina/Buenos_Aires" })); return d.getHours() * 60 + d.getMinutes(); };

(async function iniciar() {
  cargando($("#profes"));
  pintarPrecios();
  try {
    [estado.profes, estado.horarios] = await Promise.all([listarProfes(), listarHorariosClase()]);
    if (!estado.profes.length) {
      $("#profes").innerHTML = `<div class="tarjeta vacio">Pronto vas a ver acá a los profes del club.</div>`;
      $("#calendario-clases").classList.add("oculto");
      return;
    }
    estado.profe = estado.profes[0];
    await cargarAgenda();
    // Arrancar en el primer día que el profe da clases
    const tieneClase = (f) => estado.horarios.some((h) => h.profesor_id === estado.profe.id && Number(h.dia_semana) === diaSemana(f));
    for (let i = 0; i < DIAS_VISIBLES; i++) {
      const f = sumarDias(hoyAR(), i);
      if ((tieneClase(f) && (await clasesDelDia(estado.profe.id, f, estado.horarios)).some((c) => c.libre)) || agendadas(f).length) { estado.fecha = f; break; }
    }
    pintarProfes();
    pintarDias();
    pintarHorarios();
  } catch (e) {
    cartelError($("#profes"), e, { titulo: "No pudimos cargar esta parte", reintentar: () => location.reload() });
  }
})();

async function cargarAgenda() {
  estado.agenda = await agendaDelProfe(estado.profe.id, DIAS_VISIBLES).catch(() => ({}));
}

function avatar(p) {
  const foto = p.foto_url
    ? `<img class="profe__foto" src="${escapar(p.foto_url)}" alt="${escapar(p.nombre)}" loading="lazy">`
    : `<div class="profe__foto profe__foto--inicial" aria-hidden="true">🏸</div>`;
  if (!estado.esAdmin) return foto;
  const texto = p.foto_url ? "Cambiar foto" : "Poner foto";
  return `<div class="profe__marco">${foto}
    <label class="profe__cambiar" title="${texto}">📷<input type="file" class="sr-only" accept="image/*,.heic,.heif" data-foto-profe="${p.id}" aria-label="${texto} de ${escapar(p.nombre)}"></label></div>`;
}

/* El admin puede cambiar la foto del profe desde acá: la elige, la mueve y la acerca dentro del círculo. */
obtenerPerfil().then((perfil) => {
  if (perfil?.rol !== "admin") return;
  estado.esAdmin = true;
  // El flyer con las clases ocupadas y libres del día es para el club.
  const b = $("#compartir-dia-clases");
  b.hidden = false;
  b.onclick = () => import("../componentes/compartirClases.js").then((m) => m.abrirCompartirClases({ fecha: estado.fecha }))
    .catch((err) => { console.warn(err); toast("No pudimos abrir el flyer. Probá de nuevo.", "error"); });
  if (estado.profe) pintarProfes();
}).catch(() => {});
$("#profes").addEventListener("change", async (e) => {
  const input = e.target.closest("[data-foto-profe]");
  const archivo = input?.files[0];
  if (!archivo) return;
  input.value = "";
  const p = estado.profes.find((x) => x.id === input.dataset.fotoProfe);
  try {
    const { cambiarFotoProfe } = await import("../componentes/fotoProfe.js");
    const url = await cambiarFotoProfe(p, archivo);
    if (!url) return;
    p.foto_url = url;
    pintarProfes();
    toast("Foto del profe guardada.");
  } catch (err) {
    console.warn(err);
    toast(err.message || "No se pudo guardar la foto.", "error");
  }
});

function pintarProfes() {
  const cont = $("#profes");
  cont.innerHTML = estado.profes
    .map((p) => {
      const msg = encodeURIComponent(`Hola ${p.nombre}! Te escribo desde la web de Rincón Pádel por clases.`);
      const sel = estado.profes.length > 1 && p.id === estado.profe.id;
      return `<article class="tarjeta profe ${sel ? "profe--elegido" : ""}" ${estado.profes.length > 1 ? `data-profe="${p.id}" role="button" tabindex="0"` : ""}>
        ${avatar(p)}
        <div class="profe__cuerpo">
          <h2 style="margin:0">${escapar(p.nombre)}</h2>
          ${p.descripcion ? `<p class="texto-suave" style="margin:0">${escapar(p.descripcion)}</p>` : ""}
          <div class="chips">
            ${p.precio_clase && !estado.precios.length ? `<span class="chip">${formatoPesos(p.precio_clase)} por clase</span>` : ""}
            <span class="chip">Se paga al profe</span>
          </div>
          ${p.whatsapp ? `<div><a class="btn btn--wsp btn--chico" href="https://wa.me/${escapar(p.whatsapp)}?text=${msg}" target="_blank" rel="noopener">WhatsApp · ${celularLegible(p.whatsapp)}</a></div>` : ""}
        </div>
      </article>`;
    })
    .join("");
  cont.onclick = async (e) => {
    const a = e.target.closest("[data-profe]");
    if (!a || e.target.closest("a, .profe__cambiar")) return;
    estado.profe = estado.profes.find((p) => p.id === a.dataset.profe);
    await cargarAgenda();
    pintarProfes();
    pintarDias();
    pintarHorarios();
  };
}

function pintarDias() {
  const hoy = hoyAR();
  const cont = $("#dias-clase");
  const tiene = (f) => estado.horarios.some((h) => h.profesor_id === estado.profe.id && Number(h.dia_semana) === diaSemana(f)) || agendadas(f).length > 0;
  cont.innerHTML = Array.from({ length: DIAS_VISIBLES }, (_, i) => {
    const f = sumarDias(hoy, i);
    const p = partesDia(f);
    const nombre = i === 0 ? "Hoy" : i === 1 ? "Mañana" : p.corto;
    return `<button class="dia ${tiene(f) ? "dia--con-clase" : "dia--sin-clase"}" data-fecha="${f}" aria-pressed="${f === estado.fecha}">${nombre}<strong>${p.numero}</strong>${p.mes}</button>`;
  }).join("");
  cont.onclick = (e) => {
    const b = e.target.closest("[data-fecha]");
    if (!b) return;
    estado.fecha = b.dataset.fecha;
    cont.querySelectorAll(".dia").forEach((x) => x.setAttribute("aria-pressed", x === b));
    pintarHorarios();
  };
  centrarEnTira(cont.querySelector('[aria-pressed="true"]'));
}

async function pintarHorarios() {
  const cont = $("#horarios-clase");
  $("#titulo-dia-clase").textContent = etiquetaDia(estado.fecha, true);
  cargando(cont, "Buscando horarios…");
  try {
    const clases = await clasesDelDia(estado.profe.id, estado.fecha, estado.horarios);
    // Clases ya agendadas que no coinciden con un horario reservable (cargadas por el admin o clases fijas).
    const yaAgendadas = agendadas(estado.fecha).filter((c) => !clases.some((x) => x.inicio === c.inicio));
    const htmlAgendadas = yaAgendadas.length ? `<div class="clases-agendadas">
        <p class="clases-agendadas__tit">Clases de ${escapar(estado.profe.nombre)} este día</p>
        <div class="horarios">${yaAgendadas.map((c) => `<div class="horario horario--clase">${minutosAHora(c.inicio)}<small>Clase · a ${minutosAHora(c.fin)}</small></div>`).join("")}</div>
        <p class="texto-suave" style="font-size:.85rem;margin:8px 0 0">¿Querés sumarte o buscar otro horario? Escribile al profe por WhatsApp.</p>
      </div>` : "";
    if (!clases.length && yaAgendadas.length) {
      cont.innerHTML = htmlAgendadas;
      return;
    }
    if (!clases.length) {
      const tenia = estado.horarios.some((h) => h.profesor_id === estado.profe.id && Number(h.dia_semana) === diaSemana(estado.fecha));
      cont.innerHTML = tenia ? `<div class="vacio">Las clases de este día ya pasaron. Elegí otro día marcado con <span class="texto-verde">●</span>.</div>` : `<div class="vacio">${escapar(estado.profe.nombre)} no tiene clases este día. Elegí un día marcado con <span class="texto-verde">●</span> o escribile por WhatsApp para coordinar otro horario.</div>`;
      return;
    }
    const libres = clases.filter((c) => c.libre).length;
    cont.innerHTML = htmlAgendadas + `<p class="texto-suave" style="margin-top:${htmlAgendadas ? "16px" : "0"}">${libres ? `${libres} clase${libres > 1 ? "s" : ""} libre${libres > 1 ? "s" : ""}` : "Todas las clases de este día están ocupadas"}</p>
      <div class="horarios">${clases
        .map((c, i) =>
          c.libre
            ? `<button class="horario horario--libre" data-i="${i}">${minutosAHora(c.inicio)}<small>${c.fin - c.inicio} min</small></button>`
            : `<div class="horario">${minutosAHora(c.inicio)}<small>ocupado</small></div>`
        )
        .join("")}</div>`;
    cont.onclick = (e) => {
      const b = e.target.closest("[data-i]");
      if (b) abrirReserva(estado.profe, clases[Number(b.dataset.i)]);
    };
  } catch (e) {
    cartelError(cont, e, { titulo: "No pudimos cargar esta parte", reintentar: () => location.reload() });
  }
}

async function abrirReserva(profe, clase) {
  const perfil = await obtenerPerfil().catch(() => null);
  const m = modal({
    titulo: `Clase con ${profe.nombre}`,
    contenido: `<div class="tarjeta tarjeta--destacada" style="margin-bottom:14px">
        <div style="font:800 1.2rem var(--fuente-titulos)">${escapar(etiquetaDia(clase.fecha, true))}</div>
        <div class="texto-verde" style="font:800 1.5rem var(--fuente-titulos)">${minutosAHora(clase.inicio)} – ${minutosAHora(clase.fin)}</div>
        <div class="texto-suave">${resumenPrecio(profe)}se paga directamente al profe</div>
      </div>
      <form class="form" id="f-clase">
        <div class="campo"><label>Apellido y nombre</label><input name="nombre" required placeholder="Ej. Pérez Juan" value="${escapar(perfil ? `${perfil.apellido || ""} ${perfil.nombre}`.trim() : "")}"></div>
        <div class="campo"><label>Celular (WhatsApp)</label><input name="celular" type="tel" required placeholder="3455454907" value="${escapar(perfil ? celularLegible(perfil.celular) : "")}"></div>
        <button class="btn btn--primario btn--bloque" type="submit">Reservar clase</button>
      </form>`,
  });
  const f = m.nodo.querySelector("#f-clase");
  f.onsubmit = (e) => {
    e.preventDefault();
    if (!nombreCompletoValido(f.nombre.value)) { f.nombre.focus(); return toast("Poné tu apellido y nombre.", "error"); }
    const cel = normalizarCelular(f.celular.value);
    if (!cel) { f.celular.focus(); return toast("Revisá el celular (ej. 3455454907).", "error"); }
    conBoton(e.submitter, async () => {
      await reservarClase({ profe, fecha: clase.fecha, inicio: clase.inicio, fin: clase.fin, nombre: f.nombre.value.trim(), celular: cel, perfilId: perfil?.id });
      const msg = encodeURIComponent(`Hola ${profe.nombre}! Reservé una clase en Rincón Pádel el ${etiquetaDia(clase.fecha, true)} a las ${minutosAHora(clase.inicio)}. Soy ${f.nombre.value.trim()}.`);
      m.nodo.innerHTML = `<div class="centrado">${HTML_EXITO}<h3>¡Clase reservada!</h3><p class="texto-suave">La cancha queda reservada para tu clase. Avisale al profe para coordinar.</p>
        ${profe.whatsapp ? `<a class="btn btn--wsp btn--bloque" href="https://wa.me/${escapar(profe.whatsapp)}?text=${msg}" target="_blank" rel="noopener">Avisar por WhatsApp</a>` : ""}</div>`;
      pintarHorarios();
    });
  };
}

/* Carrusel de fotos: la del Profe con sus alumnos queda primera; después las que sube el admin. */
(async () => {
  const nodo = document.getElementById("carrusel-clases");
  if (!nodo) return;
  const car = montarCarrusel(nodo);
  try {
    const fotos = await listarFotosClases();
    if (!fotos.length) return;
    nodo.querySelector(".carrusel__pista").insertAdjacentHTML("beforeend", fotos.map((f) => `
      <figure class="carrusel__slide" aria-roledescription="foto">
        <img src="${escapar(f.url)}" alt="${escapar(f.pie || "Clases en Rincón Pádel")}" loading="lazy" width="1600" height="900">
        ${f.pie ? `<figcaption>${escapar(f.pie)}</figcaption>` : ""}
      </figure>`).join(""));
    car.actualizar();
  } catch (e) {
    console.warn("fotos de clases", e);
  }
})();

/** Precios de las clases (los edita el admin en Panel → Clases). */
async function pintarPrecios() {
  const sec = $("#precios-clases");
  try {
    estado.precios = await listarPreciosClases();
  } catch (e) {
    console.warn(e);
    estado.precios = [];
  }
  if (!estado.precios.length) return sec.classList.add("oculto");
  $("#precios-clases-lista").innerHTML = Object.entries(GRUPOS).map(([g, titulo]) => {
    const lista = estado.precios.filter((p) => p.grupo === g);
    if (!lista.length) return "";
    return `<div class="tarjeta precios-clases__grupo">
      <h3>${titulo}</h3>
      <ul>${lista.map((p) => `<li class="${p.detalle ? "precio-clase--destacado" : ""}">
        <div><b>${escapar(p.nombre)}</b>${p.detalle ? `<small>${escapar(p.detalle)}</small>` : ""}</div>
        <div class="precio-clase__valor"><strong>${formatoPesos(p.precio)}</strong>${p.unidad ? `<small>${escapar(p.unidad)}</small>` : ""}</div>
      </li>`).join("")}</ul></div>`;
  }).join("");
  sec.classList.remove("oculto");
  if (estado.profes.length) pintarProfes();
}

function resumenPrecio(profe) {
  const adultos = estado.precios.filter((p) => p.grupo === "adultos");
  if (adultos.length) {
    const max = Math.max(...adultos.map((p) => p.precio)), min = Math.min(...adultos.map((p) => p.precio));
    return `${min === max ? formatoPesos(max) : `Adultos ${formatoPesos(min)} a ${formatoPesos(max)} por persona`} · `;
  }
  return profe.precio_clase ? `${formatoPesos(profe.precio_clase)} · ` : "";
}
