/** Clases: profe con foto y contacto, calendario de días y horarios para reservar (como Turnos). */
import { montarLayout } from "../nav.js";
import { listarProfes, listarHorariosClase, reservarClase, diasDelProfe } from "../servicios/clases.js";
import { tiposDeClase, nombreConTipo } from "../padel/clases.js";
import { porFranja } from "../padel/franjas.js";
import { franjaHtml } from "../componentes/franja.js";
import { htmlPeloteo, picarEnHorarios } from "../componentes/pelota.js";
import { obtenerPerfil, normalizarCelular, nombreCompletoValido, celularLegible } from "../auth.js";
import { hoyAR, partesDia, etiquetaDia, minutosAHora, formatoPesos } from "../padel/tiempo.js";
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
const estado = { esAdmin: false, profes: [], horarios: [], profe: null, fecha: hoyAR(), dias: [], aPedido: false, precios: [] };
const elDia = () => estado.dias.find((d) => d.fecha === estado.fecha);

let preciosListos = null;

(async function iniciar() {
  $("#horarios-clase").innerHTML = htmlPeloteo("Buscando clases libres…");
  preciosListos = pintarPrecios();
  try {
    [estado.profes, estado.horarios] = await Promise.all([listarProfes(), listarHorariosClase()]);
    if (!estado.profes.length) {
      $("#profes").innerHTML = `<div class="tarjeta vacio">Pronto vas a ver acá a los profes del club.</div>`;
      $("#calendario-clases").classList.add("oculto");
      return;
    }
    // Arranca con un profe que ya tenga horarios cargados, si hay.
    estado.profe = estado.profes.find((p) => estado.horarios.some((h) => h.profesor_id === p.id)) || estado.profes[0];
    await abrirProfe();
  } catch (e) {
    $("#horarios-clase").innerHTML = "";
    cartelError($("#horarios-clase"), e, { titulo: "No pudimos cargar los horarios", reintentar: () => location.reload() });
  }
})();

/** Trae los próximos días del profe elegido y abre el primero con lugar. */
async function abrirProfe() {
  await traerDias();
  estado.fecha = (estado.dias.find((d) => d.libres) || estado.dias.find((d) => d.agendadas.length) || estado.dias[0]).fecha;
  pintarProfes();
  pintarElegirProfe();
  pintarDias();
  pintarHorarios();
}
async function traerDias() {
  const { dias, aPedido } = await diasDelProfe(estado.profe.id, DIAS_VISIBLES, estado.horarios);
  Object.assign(estado, { dias, aPedido });
}

function pintarElegirProfe() {
  const cont = $("#elegir-profe");
  cont.classList.toggle("oculto", estado.profes.length < 2);
  cont.innerHTML = estado.profes.map((p) => `<button type="button" data-id="${p.id}" aria-pressed="${p.id === estado.profe.id}">${escapar(p.nombre)}</button>`).join("");
  cont.onclick = (e) => {
    const b = e.target.closest("[data-id]");
    if (!b || b.dataset.id === estado.profe.id) return;
    estado.profe = estado.profes.find((p) => p.id === b.dataset.id);
    $("#horarios-clase").innerHTML = htmlPeloteo("Buscando clases libres…");
    abrirProfe().catch((err) => cartelError($("#horarios-clase"), err, { titulo: "No pudimos cargar los horarios", reintentar: () => location.reload() }));
  };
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
      return `<article class="tarjeta profe">
        ${avatar(p)}
        <div class="profe__cuerpo">
          <h2 style="margin:0">${escapar(p.nombre)}</h2>
          ${p.descripcion ? `<p class="texto-suave" style="margin:0">${escapar(p.descripcion)}</p>` : ""}
          ${p.precio_clase && !estado.precios.length ? `<div class="chips"><span class="chip">${formatoPesos(p.precio_clase)} por clase</span></div>` : ""}
        </div>
      </article>`;
    })
    .join("");
}

function pintarDias() {
  const cont = $("#dias-clase");
  cont.innerHTML = estado.dias.map((d, i) => {
    const p = partesDia(d.fecha);
    const nombre = i === 0 ? "Hoy" : i === 1 ? "Mañana" : p.corto;
    const estadoDia = d.libres ? `${d.libres} libre${d.libres > 1 ? "s" : ""}` : d.clases.length || d.agendadas.length ? "Completo" : "Sin clases";
    return `<button type="button" class="dia ${d.libres ? "dia--con" : "dia--sin-clase"}" data-fecha="${d.fecha}" aria-pressed="${d.fecha === estado.fecha}">${nombre}<strong>${p.numero}</strong>${p.mes}<span class="dia__libres">${estadoDia}</span></button>`;
  }).join("");
  cont.onclick = (e) => {
    const b = e.target.closest("[data-fecha]");
    if (b) elegirDia(b.dataset.fecha);
  };
  centrarEnTira(cont.querySelector('[aria-pressed="true"]'));
}

function elegirDia(fecha) {
  estado.fecha = fecha;
  $("#dias-clase").querySelectorAll(".dia").forEach((x) => x.setAttribute("aria-pressed", x.dataset.fecha === fecha));
  centrarEnTira($("#dias-clase").querySelector('[aria-pressed="true"]'));
  pintarHorarios();
}

/** En pantallas anchas, cuántos por fila para que la última no quede con uno suelto. */
function columnas(n) {
  if (n <= 10) return Math.max(n, 4);
  const lugar = (c) => (n % c ? c - (n % c) : 0);
  return [10, 9, 8, 7, 6].reduce((mejor, c) => (lugar(c) < lugar(mejor) ? c : mejor));
}

function pintarHorarios() {
  const cont = $("#horarios-clase");
  const { clases, agendadas, libres } = elDia();
  $("#titulo-dia-clase").textContent = etiquetaDia(estado.fecha, true);
  const partes = [];
  if (libres) {
    partes.push(`<div class="horarios horarios--franjas" style="--columnas:${columnas(clases.length)}">${porFranja(clases).map((f) => franjaHtml(f, (c) => c.libre
      ? `<button type="button" class="horario horario--libre" data-ini="${c.inicio}">${minutosAHora(c.inicio)}<small>a ${minutosAHora(c.fin)}</small></button>`
      : `<div class="horario" aria-label="${minutosAHora(c.inicio)} ocupado">${minutosAHora(c.inicio)}<small>a ${minutosAHora(c.fin)} ocupado</small></div>`)).join("")}</div>`);
    if (estado.aPedido) partes.push(`<p class="texto-suave cl-nota">En estos horarios la cancha está libre. Elegí uno y se lo pedís a ${escapar(estado.profe.nombre)} por WhatsApp.</p>`);
  } else {
    const otro = estado.dias.find((d) => d.libres && d.fecha > estado.fecha) || estado.dias.find((d) => d.libres);
    partes.push(`<div class="vacio"><p style="margin:0 0 12px">${clases.length || agendadas.length ? "No quedan clases libres este día." : `${escapar(estado.profe.nombre)} no da clases este día.`}</p>
      ${otro ? `<button type="button" class="btn btn--primario" data-ir="${otro.fecha}">Ver ${escapar(etiquetaDia(otro.fecha, true).toLowerCase())}</button>` : ""}</div>`);
  }
  if (agendadas.length) partes.push(`<p class="cl-dadas"><strong>Clases ya reservadas:</strong> ${agendadas.map((c) => `<span class="chip">${minutosAHora(c.inicio)} a ${minutosAHora(c.fin)}</span>`).join(" ")}</p>`);
  if (estado.profe.whatsapp) {
    const msg = encodeURIComponent(`Hola ${estado.profe.nombre}! Quiero consultar por otro horario para una clase en Rincón Pádel.`);
    partes.push(`<div class="cl-otro"><p><strong>¿Buscás otro horario?</strong><br><span class="texto-suave">Consultalo por WhatsApp.</span></p>
      <a class="btn btn--wsp cl-wsp" href="https://wa.me/${escapar(estado.profe.whatsapp)}?text=${msg}" target="_blank" rel="noopener"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3a9 9 0 0 0-7.8 13.5L3 21l4.6-1.2A9 9 0 1 0 12 3z"/><path d="M8.6 8.2c.3-.6.9-.6 1.2 0l.7 1.4c.1.3 0 .6-.2.8l-.5.6a6 6 0 0 0 3.2 3.2l.6-.5c.2-.2.5-.3.8-.2l1.4.7c.6.3.6.9 0 1.2-3 1.700-8.900-4.200-7.200-7.200z"/></svg>${celularLegible(estado.profe.whatsapp)}</a></div>`);
  }
  cont.innerHTML = partes.join("");
  picarEnHorarios(cont.querySelector(".horarios--franjas"));
  cont.onclick = (e) => {
    const ir = e.target.closest("[data-ir]");
    if (ir) return elegirDia(ir.dataset.ir);
    const b = e.target.closest("[data-ini]");
    if (b) abrirReserva(estado.profe, clases.find((c) => c.inicio === Number(b.dataset.ini)));
  };
}

async function abrirReserva(profe, clase) {
  const [perfil] = await Promise.all([obtenerPerfil().catch(() => null), preciosListos]);
  const tipos = tiposDeClase(estado.precios);
  const pedir = estado.aPedido;
  const m = modal({
    titulo: `Clase con ${profe.nombre}`,
    contenido: `<div class="cl-resumen"><span>${escapar(etiquetaDia(clase.fecha, true))}</span><strong>${minutosAHora(clase.inicio)} <i>a</i> ${minutosAHora(clase.fin)}</strong></div>
      <form class="form" id="f-clase">
        ${tipos.length ? `<fieldset class="cl-tipos"><legend>¿Cuántos van a la clase?</legend>${tipos.map((t, i) => `<label><input type="radio" name="tipo" value="${escapar(t.nombre)}" ${i ? "" : "checked"}><span><b>${escapar(t.nombre)}</b><small>${formatoPesos(t.precio)}${t.cadaUno ? " c/u" : ""}</small></span></label>`).join("")}</fieldset>` : ""}
        <div class="campo"><label for="cl-nombre">Apellido y nombre</label><input id="cl-nombre" name="nombre" required maxlength="50" autocomplete="name" placeholder="Ej. Pérez Juan" value="${escapar(perfil ? `${perfil.apellido || ""} ${perfil.nombre}`.trim() : "")}"></div>
        <div class="campo"><label for="cl-cel">WhatsApp</label><input id="cl-cel" name="celular" type="tel" inputmode="tel" autocomplete="tel" required placeholder="3455454907" value="${escapar(perfil ? celularLegible(perfil.celular) : "")}"></div>
        <button class="btn ${pedir ? "btn--wsp" : "btn--primario"} btn--bloque btn--grande" type="submit">${pedir ? "Pedir por WhatsApp" : "Reservar clase"}</button>
        <p class="texto-suave centrado" style="font-size:.88rem;margin:0">${pedir ? "El profe te confirma por WhatsApp." : "Sin seña. La clase se le paga al profe."}</p>
      </form>`,
  });
  const f = m.nodo.querySelector("#f-clase");
  f.onsubmit = (e) => {
    e.preventDefault();
    const nombre = f.nombre.value.trim();
    if (!nombreCompletoValido(nombre)) { f.nombre.focus(); return toast("Poné tu apellido y nombre.", "error"); }
    const cel = normalizarCelular(f.celular.value);
    if (!cel) { f.celular.focus(); return toast("Revisá el WhatsApp (ej. 3455454907).", "error"); }
    const conTipo = nombreConTipo(nombre, tipos.length ? f.tipo.value : "");
    if (pedir) {
      const msg = `Hola ${profe.nombre}! Quiero una clase en Rincón Pádel el ${etiquetaDia(clase.fecha, true).toLowerCase()} de ${minutosAHora(clase.inicio)} a ${minutosAHora(clase.fin)}. ¿Podés? Soy ${conTipo}. Mi WhatsApp: ${celularLegible(cel)}.`;
      open(`https://wa.me/${profe.whatsapp || ""}?text=${encodeURIComponent(msg)}`, "_blank", "noopener");
      return m.cerrar();
    }
    conBoton(e.submitter, async () => {
      try {
        const r = await reservarClase({ profe, fecha: clase.fecha, inicio: clase.inicio, fin: clase.fin, nombre: conTipo, celular: cel, perfilId: perfil?.id });
        location.href = `reserva.html?id=${r.id}`;
      } catch (err) {
        // Si justo lo tomó otra persona, la grilla de atrás queda al día.
        traerDias().then(() => { pintarDias(); pintarHorarios(); }).catch(() => {});
        throw err;
      }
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
        <img class="carrusel__fondo" src="${escapar(f.url)}" alt="" aria-hidden="true" loading="lazy">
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
