/** Panel → Eventos: los "Próximos eventos" de Inicio (flyer, fecha, horario, detalle y link). */
import { listarEventosAdmin, listarEventosDeCancha, guardarEvento, actualizarEvento, borrarEvento, moverEvento } from "../servicios/eventos.js";
import { horarioEvento } from "../componentes/proximosEventos.js";
import { listarTorneos } from "../servicios/torneos.js";
import { torneoTerminado } from "../padel/vigencia.js";
import { achicarImagen } from "../servicios/archivos.js";
import { recortarFoto } from "../componentes/recortarFoto.js";
import { abrirCancelarEvento, botonesCancelado, escucharCancelado, htmlCancelado } from "../componentes/cancelarEvento.js";
import { eventosCancelados, objetivoDeBloqueo, objetivoDeEvento } from "../servicios/cancelarEventos.js";
import { repo } from "../datos/index.js";
import { hoyAR, etiquetaDia, minutosAHora, sumarDias } from "../padel/tiempo.js";
import { escapar, conBoton, toast, confirmar, cargando, modal, datosFormulario, urlImagenSegura } from "../ui.js";

const img = (u) => (u && u.startsWith("/") ? u : urlImagenSegura(u));
const FORMATOS = { original: "Como está (sin recortar)", "4/5": "Vertical 4:5 (como en Inicio)", "9/16": "Historia 9:16", "1/1": "Cuadrado 1:1" };
const HORAS = []; for (let m = 480; m <= 1590; m += 30) HORAS.push(m);
const textoHora = (m) => (m === 1590 ? "02:30 (cierre)" : minutosAHora(m % 1440) + (m >= 1440 ? " (madrugada)" : ""));

export async function pestañaEventos(panel) {
  panel.innerHTML = `
    <section>
      <div class="seccion__titulo"><h2>Próximos eventos</h2><button class="btn btn--primario btn--chico" id="ev-nuevo">+ Evento</button></div>
      <p class="texto-suave">Se muestran en Inicio, debajo de "Libres hoy", con su flyer. Los que ya pasaron se ocultan solos. Si además querés que la cancha figure ocupada en Turnos, usá Agenda → "Marcar ocupado".</p>
      <div id="ev-lista" class="lista"></div>
    </section>
    <section class="seccion" id="ev-cancha" hidden><h2>Marcados en la Agenda</h2>
      <p class="texto-suave">Ocupan la cancha y se ven en Próximos torneos.</p><div class="lista"></div></section>
    <section class="seccion" id="ev-cancelados" hidden><h2>Cancelados</h2><div class="lista"></div></section>`;
  const lista = panel.querySelector("#ev-lista");
  let datos = { proximos: [], pasados: [] };
  let torneos = [];
  listarTorneos().then((t) => { torneos = t.filter((x) => !torneoTerminado(x)); }).catch(() => {});

  const item = (e, i, total, pasado) => `<div class="tarjeta ev-admin ${pasado ? "ev-admin--pasado" : ""} ${e.activo ? "" : "ev-admin--oculto"}" data-id="${e.id}">
      ${img(e.imagen_url) ? `<img class="ev-admin__img" src="${escapar(img(e.imagen_url))}" alt="" loading="lazy">` : `<span class="ev-admin__img" aria-hidden="true"></span>`}
      <div style="flex:1;min-width:0;display:grid;gap:4px">
        <strong>${escapar(e.titulo)}</strong>
        <span class="item__sub">${escapar(etiquetaDia(e.fecha, true))} · ${escapar(horarioEvento(e))}${pasado ? " · YA PASÓ" : ""}${e.activo ? "" : " · OCULTO"}</span>
        <div class="chips">
          ${pasado ? "" : `<button class="btn btn--fantasma btn--chico" data-a="subir" ${i === 0 ? "disabled" : ""} aria-label="Mover antes">↑</button>
          <button class="btn btn--fantasma btn--chico" data-a="bajar" ${i === total - 1 ? "disabled" : ""} aria-label="Mover después">↓</button>`}
          <button class="btn btn--fantasma btn--chico" data-a="editar">✏️ Editar</button>
          ${pasado ? "" : `<button class="btn btn--fantasma btn--chico" data-a="cancelar">Cancelar</button>`}
          <button class="btn btn--fantasma btn--chico" data-a="ocultar">${e.activo ? "🙈 Ocultar" : "👁️ Mostrar"}</button>
          <button class="btn btn--fantasma btn--peligro-suave btn--chico" data-a="borrar" aria-label="Borrar ${escapar(e.titulo)}">🗑️</button>
        </div>
      </div></div>`;

  async function pintar() {
    cargando(lista, "Cargando eventos…", { filas: 2 });
    const hoy = hoyAR();
    const [todos, cancha, cancelados] = await Promise.all([listarEventosAdmin(), listarEventosDeCancha().catch((e) => { console.warn(e); return []; }),
      eventosCancelados(sumarDias(hoy, -30), "2999-12-31").catch((e) => { console.warn(e); return []; })]);
    // Lo cancelado va en su lista, con "Deshacer", y no como un evento oculto más.
    const fuera = new Set(cancelados.flatMap((c) => c.guardado?.eventos || []));
    datos = { proximos: todos.proximos.filter((e) => e.activo || !fuera.has(e.id)), pasados: todos.pasados };
    const { proximos, pasados } = datos;
    pintarCancha(cancha);
    pintarCancelados(cancelados);
    lista.innerHTML = (proximos.length ? proximos.map((e, i) => item(e, i, proximos.length, false)).join("") : `<div class="tarjeta vacio">No hay eventos próximos. Tocá "+ Evento" para cargar uno.</div>`)
      + (pasados.length ? `<details style="margin-top:10px"><summary class="texto-suave">Eventos pasados (${pasados.length})</summary><div class="lista" style="margin-top:8px">${pasados.map((e) => item(e, 0, 1, true)).join("")}</div></details>` : "");
  }

  function pintarCancha(cancha) {
    const sec = panel.querySelector("#ev-cancha"), cont = sec.querySelector(".lista");
    sec.hidden = !cancha.length;
    cont.innerHTML = cancha.map((e) => `<div class="tarjeta ev-admin">
      ${img(e.imagen_url) ? `<img class="ev-admin__img" src="${escapar(img(e.imagen_url))}" alt="" loading="lazy">` : `<span class="ev-admin__img" aria-hidden="true"></span>`}
      <div style="flex:1;min-width:0;display:grid;gap:4px"><strong>${escapar(e.titulo)}</strong><span class="item__sub">${escapar(etiquetaDia(e.fecha, true))} · ${escapar(horarioEvento(e))}</span>
        <div class="chips"><button class="btn btn--secundario btn--chico" data-cancelar="${escapar(e.id)}">Cancelar evento</button></div></div></div>`).join("");
    cont.onclick = (ev) => {
      const b = ev.target.closest("[data-cancelar]");
      if (b) conBoton(b, async () => abrirCancelarEvento(await objetivoDeBloqueo(await repo.obtener("bloqueos", "id", b.dataset.cancelar)), pintar));
    };
  }

  /** Un torneo de varios días tiene una fila por jornada: se muestra una sola vez. */
  function pintarCancelados(filas) {
    const sec = panel.querySelector("#ev-cancelados"), cont = sec.querySelector(".lista");
    const lista = filas.filter((c, i) => c.tipo !== "torneo" || !c.torneo_id || filas.findIndex((x) => x.tipo === "torneo" && x.torneo_id === c.torneo_id) === i).sort((a, b) => (a.fecha < b.fecha ? 1 : -1));
    sec.hidden = !lista.length;
    cont.innerHTML = lista.map((c) => `<div class="item"><div class="item__principal"><span class="item__titulo">${escapar(c.nombre)}</span>
      <span class="item__sub">${escapar(etiquetaDia(c.fecha, true))} · ${htmlCancelado(c)}</span></div><div class="item__acciones">${botonesCancelado(c)}</div></div>`).join("");
    cont.onclick = (ev) => { const b = ev.target.closest("button"); if (b) escucharCancelado(b, lista, pintar); };
  }

  function formEvento(e = {}) {
    let imagen; // undefined = no cambia, null = quitar, Blob = nueva
    const todoDia = e.id ? e.desde === null : false;
    const m = modal({
      titulo: e.id ? "Editar evento" : "Nuevo evento",
      contenido: `<form class="form" id="ev-f">
        ${torneos.length && !e.id ? `<div class="campo"><label for="ev-torneo">¿Es un torneo de la web? <span class="texto-suave">(opcional, completa los datos)</span></label><select id="ev-torneo"><option value="">No</option>${torneos.map((t) => `<option value="${t.id}">${escapar(t.nombre)}</option>`).join("")}</select></div>` : ""}
        <div class="campo"><label for="ev-titulo">Título</label><input id="ev-titulo" name="titulo" maxlength="80" required value="${escapar(e.titulo || "")}" placeholder="Ej. Torneo Principiantes Libres"></div>
        <div class="campo"><label for="ev-sub">Bajada <span class="texto-suave">(opcional)</span></label><input id="ev-sub" name="subtitulo" maxlength="140" value="${escapar(e.subtitulo || "")}" placeholder="Ej. 8ª Caballeros · $25.000 por jugador"></div>
        <div class="fila-2">
          <div class="campo"><label for="ev-fecha">Fecha</label><input id="ev-fecha" name="fecha" type="date" required min="${e.id ? "" : hoyAR()}" value="${escapar(e.fecha || hoyAR())}"></div>
          <div class="campo"><label for="ev-fin">Hasta el día <span class="texto-suave">(si dura varios)</span></label><input id="ev-fin" name="fecha_fin" type="date" value="${escapar(e.fecha_fin || "")}"></div>
        </div>
        <label class="check"><input type="checkbox" name="todo_el_dia" id="ev-todo" ${todoDia ? "checked" : ""}> Todo el día</label>
        <div class="fila-2" id="ev-horas" ${todoDia ? "hidden" : ""}>
          <div class="campo"><label for="ev-desde">Desde</label><select id="ev-desde" name="desde">${HORAS.slice(0, -1).map((h) => `<option value="${h}" ${h === (e.desde ?? 1200) ? "selected" : ""}>${textoHora(h)}</option>`).join("")}</select></div>
          <div class="campo"><label for="ev-hasta">Hasta</label><select id="ev-hasta" name="hasta"><option value="">Sin hora de fin</option>${HORAS.slice(1).map((h) => `<option value="${h}" ${h === e.hasta ? "selected" : ""}>${textoHora(h)}</option>`).join("")}</select></div>
        </div>
        <div class="campo"><label for="ev-detalle">Detalle <span class="texto-suave">(equipos, premios, precio…)</span></label><textarea id="ev-detalle" name="detalle" rows="4" maxlength="1200">${escapar(e.detalle || "")}</textarea></div>
        <div class="campo"><label for="ev-enlace">Link del botón <span class="texto-suave">(opcional)</span></label><input id="ev-enlace" name="enlace" maxlength="200" value="${escapar(e.enlace || "")}" placeholder="torneo.html?t=… o https://instagram.com/…"></div>
        <input type="hidden" name="torneo_id" value="${escapar(e.torneo_id || "")}">
        <fieldset class="campo pf-publico"><legend>Flyer</legend>
          <div style="display:flex;gap:12px;align-items:center;flex-wrap:wrap">
            <img class="ev-prev" id="ev-prev" src="${escapar(img(e.imagen_url) || "assets/logo.webp")}" alt="Vista previa del flyer">
            <div style="display:grid;gap:8px;flex:1;min-width:180px">
              <label for="ev-formato">Formato</label><select id="ev-formato">${Object.entries(FORMATOS).map(([k, v]) => `<option value="${k}">${v}</option>`).join("")}</select>
              <label class="btn btn--secundario btn--chico" style="cursor:pointer">📷 Elegir imagen<input type="file" accept="image/*,.heic,.heif" id="ev-archivo" hidden></label>
              ${e.imagen_url ? `<button type="button" class="btn btn--fantasma btn--chico" id="ev-quitar">Quitar flyer</button>` : ""}
            </div>
          </div>
        </fieldset>
        <button class="btn btn--primario btn--bloque" type="submit">Guardar evento</button></form>`,
    });
    const f = m.nodo.querySelector("#ev-f");
    const prev = f.querySelector("#ev-prev");
    f.querySelector("#ev-todo").onchange = (ev) => { f.querySelector("#ev-horas").hidden = ev.target.checked; };
    f.querySelector("#ev-torneo")?.addEventListener("change", (ev) => {
      const t = torneos.find((x) => x.id === ev.target.value);
      if (!t) return;
      f.titulo.value = t.nombre; f.fecha.value = t.fecha_inicio; f.torneo_id.value = t.id;
      if (t.fecha_fin && t.fecha_fin !== t.fecha_inicio) f.fecha_fin.value = t.fecha_fin;
      f.enlace.value = `torneo.html?t=${t.slug}`;
      if (t.precio_inscripcion && !f.subtitulo.value) f.subtitulo.value = `${(t.categorias || []).join(", ")} · Inscripción $${Number(t.precio_inscripcion).toLocaleString("es-AR")} por jugador`;
      if (t.afiche_url && imagen === undefined && !e.imagen_url) { prev.src = t.afiche_url; f.dataset.afiche = t.afiche_url; }
    });
    f.querySelector("#ev-quitar")?.addEventListener("click", () => { imagen = null; prev.src = "assets/logo.webp"; toast("El flyer se quita al guardar."); });
    f.querySelector("#ev-archivo").onchange = async (ev) => {
      const archivo = ev.target.files[0]; ev.target.value = "";
      if (!archivo) return;
      try {
        const formato = f.querySelector("#ev-formato").value;
        let blob;
        if (formato === "original") blob = await achicarImagen(archivo, 1600, 0.85);
        else { const [a, b] = formato.split("/").map(Number); blob = await recortarFoto(archivo, { aspecto: a / b, ancho: 1200, titulo: "Encuadrá el flyer", textoListo: "Listo" }); }
        if (!blob) return;
        imagen = blob; prev.src = URL.createObjectURL(blob);
      } catch (err) { toast(err.message || "No se pudo abrir la imagen.", "error"); }
    };
    f.onsubmit = (ev) => {
      ev.preventDefault();
      conBoton(ev.submitter, async () => {
        const d = { ...datosFormulario(f), todo_el_dia: f.todo_el_dia.checked };
        await guardarEvento(d, e.id, imagen === undefined && f.dataset.afiche && !e.imagen_url ? f.dataset.afiche : imagen);
        m.cerrar(); toast("Evento guardado. Ya se ve en Inicio."); pintar();
      });
    };
  }

  panel.querySelector("#ev-nuevo").onclick = () => formEvento();
  lista.onclick = async (ev) => {
    const b = ev.target.closest("button[data-a]");
    if (!b) return;
    const id = b.closest("[data-id]").dataset.id;
    const e = [...datos.proximos, ...datos.pasados].find((x) => x.id === id);
    if (!e) return;
    try {
      if (b.dataset.a === "editar") return formEvento(e);
      if (b.dataset.a === "cancelar") return conBoton(b, async () => abrirCancelarEvento(await objetivoDeEvento(e), pintar));
      if (b.dataset.a === "subir" || b.dataset.a === "bajar") await moverEvento(id, b.dataset.a === "subir" ? -1 : 1);
      else if (b.dataset.a === "ocultar") await actualizarEvento(id, { activo: !e.activo });
      else if (b.dataset.a === "borrar") {
        if (!(await confirmar(`¿Borrar el evento "${e.titulo}"?`, { peligro: true, si: "Borrar" }))) return;
        await borrarEvento(id); toast("Evento borrado.");
      }
      pintar();
    } catch (err) { console.warn(err); toast(err.message || "No se pudo guardar.", "error"); }
  };
  pintar().catch((err) => { console.warn(err); lista.innerHTML = `<div class="tarjeta vacio">No se pudieron cargar los eventos.</div>`; });
}
