/**
 * Panel → Jugadores (solo admin): fichas de los jugadores del club con sus categorías
 * (una por rama), celular, ascensos / descensos y la cuenta de usuario asociada.
 */
import * as J from "../servicios/jugadores.js";
import { repo } from "../datos/index.js";
import { normalizarCelular, celularLegible } from "../auth.js";
import { $, escapar, modal, conBoton, toast, confirmar, cargando, datosFormulario } from "../ui.js";
import { cartelError } from "../errores.js";
import { ramaDe, nombreLargo, RAMAS, NIVELES, categoriaEnRama, planRecategorizar } from "../padel/categorias.js";

const st = { jugadores: [], perfiles: [], rama: "todos", cat: "", buscar: "", elegidos: null }; // elegidos: Set de ids mientras se recategoriza a varios
let panelRef = null;
const iniciales = (j) => (((j.apellido || "")[0] || "") + ((j.nombre || "")[0] || "")).toUpperCase() || "?";
const nombrePerfil = (p) => (p ? `${p.apellido || ""} ${p.nombre || ""}`.trim() || p.email || "Usuario" : "");

export async function pestañaJugadores(panel) {
  panelRef = panel;
  cargando(panel);
  try {
    await recargar();
  } catch (e) {
    cartelError(panel, e, { titulo: "No se pudieron cargar los jugadores", reintentar: () => pestañaJugadores(panel) });
    return;
  }
  pintar();
}

async function recargar() {
  const [jugadores, perfiles] = await Promise.all([J.listarJugadores(), repo.listar("perfiles").catch(() => [])]);
  Object.assign(st, { jugadores, perfiles });
}

const conCategoria = (j) => ["C", "D"].some((r) => categoriaEnRama(j.categorias, r));
const perfilDe = (id) => st.perfiles.find((p) => p.id === id);

function pintar() {
  const q = st.buscar.trim().toLowerCase();
  const todos = st.jugadores;
  const cats = [...new Set(todos.flatMap((j) => j.categorias || []))].sort((a, b) => ramaDe(a).localeCompare(ramaDe(b)) || parseInt(b) - parseInt(a));
  const lista = todos.filter((j) =>
    (st.rama === "todos" || (j.categorias || []).some((c) => ramaDe(c) === st.rama)) &&
    (!st.cat || (j.categorias || []).includes(st.cat)) &&
    (!q || `${J.nombreJugador(j)} ${j.apellido} ${j.nombre} ${j.celular || ""}`.toLowerCase().includes(q)));
  const pedidos = todos.filter((j) => j.solicitud_perfil_id && !j.perfil_id);
  const activos = lista.filter((j) => j.activo !== false), inactivos = lista.filter((j) => j.activo === false);

  panelRef.innerHTML = `
    <section class="jg">
      <div class="al-cabecera">
        <div><h2 style="margin:0">Jugadores</h2><p class="texto-suave" style="margin:2px 0 0;font-size:.88rem">Aparecen en el Ranking con su categoría. Los celulares solo los ves vos.</p></div>
        <div class="al-cabecera__btns">${todos.some(conCategoria) ? `<button class="btn btn--fantasma btn--chico" id="jg-varios" aria-pressed="${!!st.elegidos}">${st.elegidos ? "Cancelar" : "⇅ Recategorizar varios"}</button>` : ""}<button class="btn btn--primario btn--chico" id="jg-nuevo">+ Jugador</button></div>
      </div>
      <div class="al-stats">
        <div><b>${todos.filter((j) => j.activo !== false).length}</b><span>jugadores</span></div>
        <div><b>${todos.filter((j) => (j.categorias || []).some((c) => ramaDe(c) === "C")).length}</b><span>caballeros</span></div>
        <div><b>${todos.filter((j) => (j.categorias || []).some((c) => ramaDe(c) === "D")).length}</b><span>damas</span></div>
        <div><b>${todos.filter((j) => j.perfil_id).length}</b><span>con cuenta</span></div>
      </div>
      ${pedidos.length ? `<div class="tarjeta jg-pedidos"><h3>🔔 Pedidos para asociar cuenta (${pedidos.length})</h3>
        ${pedidos.map((j) => { const p = perfilDe(j.solicitud_perfil_id); return `<div class="jg-pedido">
          <span><b>${escapar(nombrePerfil(p) || "Un usuario")}</b>${p?.celular ? ` <small class="texto-suave">${escapar(celularLegible(p.celular))}</small>` : ""} dice que es <b>${escapar(J.nombreJugador(j))}</b></span>
          <span class="item__acciones"><button class="btn btn--primario btn--chico" data-aprobar="${j.id}">Aprobar</button><button class="btn btn--fantasma btn--chico" data-rechazar="${j.id}">Rechazar</button></span></div>`; }).join("")}</div>` : ""}
      <div class="jg-filtros">
        <div class="rk-chips">${[["todos", "Todos"], ["C", "♂ Caballeros"], ["D", "♀ Damas"]].map(([k, n]) => `<button class="rk-chip${k === st.rama ? " rk-chip--activa" : ""}" data-rama="${k}" aria-pressed="${k === st.rama}">${n}</button>`).join("")}</div>
        <div class="campo" style="margin:0"><select id="jg-cat" aria-label="Categoría"><option value="">Todas las categorías</option>${cats.map((c) => `<option value="${c}" ${c === st.cat ? "selected" : ""}>${escapar(nombreLargo(c))}</option>`).join("")}</select></div>
        <div class="campo" style="margin:0"><input type="search" id="jg-buscar" placeholder="Buscar por nombre o celular…" value="${escapar(st.buscar)}" aria-label="Buscar jugador"></div>
      </div>
      <div class="jg-lista">
        ${activos.map(fila).join("") || `<div class="tarjeta vacio al-vacio"><span aria-hidden="true">🎾</span><strong>${q || st.cat || st.rama !== "todos" ? "No hay jugadores con ese filtro" : "Todavía no cargaste jugadores"}</strong><span class="texto-suave">Los que se anotan a un torneo se agregan solos. También podés cargarlos a mano.</span></div>`}
        ${inactivos.length ? `<details class="al-inactivos"><summary>Jugadores dados de baja (${inactivos.length})</summary>${inactivos.map(fila).join("")}</details>` : ""}
      </div>
      ${st.elegidos ? `<div class="jg-barra"><strong id="jg-cuantos" aria-live="polite"></strong>
        <span class="item__acciones"><button class="btn btn--fantasma btn--chico" id="jg-todos"></button><button class="btn btn--primario btn--chico" id="jg-mover">⇅ Recategorizar</button></span></div>` : ""}
    </section>`;

  $("#jg-nuevo").onclick = () => formJugador();
  $("#jg-varios")?.addEventListener("click", () => { st.elegidos = st.elegidos ? null : new Set(); pintar(); });
  if (st.elegidos) enlazarSeleccion(activos.filter(conCategoria));
  panelRef.querySelector(".jg-filtros .rk-chips").onclick = (e) => { const b = e.target.closest("[data-rama]"); if (b) { st.rama = b.dataset.rama; st.cat = ""; pintar(); } };
  $("#jg-cat").onchange = (e) => { st.cat = e.target.value; pintar(); };
  const input = $("#jg-buscar");
  input.oninput = () => { st.buscar = input.value; const pos = input.selectionStart; pintar(); const n = $("#jg-buscar"); n.focus(); n.setSelectionRange(pos, pos); };
  panelRef.querySelector(".jg").onclick = async (e) => {
    const b = e.target.closest("button[data-editar],button[data-recategorizar],button[data-aprobar],button[data-rechazar]");
    if (!b) return;
    const d = b.dataset;
    const j = st.jugadores.find((x) => x.id === (d.editar || d.recategorizar || d.aprobar || d.rechazar));
    if (d.editar) return formJugador(j);
    if (d.recategorizar) return formRecategorizar([j]);
    if (d.aprobar) {
      if (st.jugadores.some((x) => x.perfil_id === j.solicitud_perfil_id)) return toast("Esa cuenta ya está asociada a otro jugador.", "error");
      await J.asociarCuenta(j.id, j.solicitud_perfil_id); toast("Cuenta asociada."); await recargar(); return pintar();
    }
    if (d.rechazar && (await confirmar("¿Rechazar este pedido?", { si: "Rechazar" }))) { await J.rechazarPedido(j.id); await recargar(); pintar(); }
  };
}

function fila(j) {
  const p = perfilDe(j.perfil_id);
  const eligiendo = st.elegidos && j.activo !== false;
  const elegible = eligiendo && conCategoria(j);
  const tag = elegible ? "label" : "div";
  return `<${tag} class="jg-fila${j.activo === false ? " jg-fila--baja" : ""}${elegible ? " jg-fila--elegir" : ""}">
    ${elegible ? `<input type="checkbox" data-elegir="${j.id}" ${st.elegidos.has(j.id) ? "checked" : ""} aria-label="Elegir a ${escapar(J.nombreJugador(j))}">` : ""}
    <span class="al-avatar al-avatar--chico" aria-hidden="true">${escapar(iniciales(j))}</span>
    <span class="jg-fila__info">
      <strong>${escapar(J.nombreJugador(j))}</strong>
      <span class="jg-fila__cats">${(j.categorias || []).map((c) => `<span class="chip rk-jug__cat rk-jug__cat--${ramaDe(c)}">${escapar(nombreLargo(c))}</span>`).join("") || `<span class="texto-suave">Sin categoría</span>`}</span>
      <small class="texto-suave">${j.celular ? `🔒 <a href="https://wa.me/${escapar(j.celular)}" target="_blank" rel="noopener">${escapar(celularLegible(j.celular))}</a>` : "Sin celular"} · ${p ? `👤 ${escapar(nombrePerfil(p))}` : "Sin cuenta"}</small>
    </span>
    ${eligiendo ? "" : `<span class="item__acciones">
      ${conCategoria(j) ? `<button class="btn btn--secundario btn--chico" data-recategorizar="${j.id}" title="Ascender o descender de categoría">⇅ Recategorizar</button>` : ""}
      <button class="btn btn--fantasma btn--chico" data-editar="${j.id}">Editar</button>
    </span>`}
  </${tag}>`;
}

/** Modo "Recategorizar varios": tildes en la lista y barra con la cantidad. `visibles`: los que se ven con el filtro. */
function enlazarSeleccion(visibles) {
  const todosPuestos = () => visibles.length > 0 && visibles.every((j) => st.elegidos.has(j.id));
  const barra = () => {
    const n = st.elegidos.size;
    $("#jg-cuantos").textContent = n ? `${n} ${n === 1 ? "elegido" : "elegidos"}` : "Tildá los jugadores";
    $("#jg-todos").textContent = todosPuestos() ? "Destildar todos" : `Elegir todos (${visibles.length})`;
    $("#jg-todos").disabled = !visibles.length;
    $("#jg-mover").disabled = !n;
  };
  const poner = (id, si) => (si ? st.elegidos.add(id) : st.elegidos.delete(id));
  panelRef.querySelector(".jg-lista").onchange = (e) => { const c = e.target.closest("[data-elegir]"); if (c) { poner(c.dataset.elegir, c.checked); barra(); } };
  $("#jg-todos").onclick = () => {
    const si = !todosPuestos();
    visibles.forEach((j) => poner(j.id, si));
    panelRef.querySelectorAll("[data-elegir]").forEach((c) => { c.checked = st.elegidos.has(c.dataset.elegir); });
    barra();
  };
  $("#jg-mover").onclick = () => formRecategorizar(st.jugadores.filter((j) => st.elegidos.has(j.id)));
  barra();
}

/** Ascender o descender a uno o varios jugadores: se elige la categoría, se ve el cambio y se confirma. */
function formRecategorizar(jugadores) {
  const uno = jugadores.length === 1 ? jugadores[0] : null;
  const ramas = ["C", "D"].filter((r) => jugadores.some((j) => categoriaEnRama(j.categorias, r)));
  let rama = ramas.includes(st.rama) ? st.rama : ramas[0], destino = null;
  const m = modal({ titulo: uno ? `Recategorizar a ${J.nombreJugador(uno)}` : `Recategorizar ${jugadores.length} jugadores`, contenido: `<div class="form" id="f-recat"></div>` });
  const f = m.nodo.querySelector("#f-recat");
  const plan = (d) => planRecategorizar(jugadores, rama, d);

  const pintarForm = () => {
    const actual = uno && categoriaEnRama(uno.categorias, rama);
    const { cambios, sinCambio } = destino ? plan(destino) : { cambios: [], sinCambio: [] };
    const paso = (d, texto) => {
      const c = plan(d).cambios;
      return `<button type="button" class="btn btn--fantasma jg-paso" data-destino="${d}" aria-pressed="${destino === d}" ${c.length ? "" : "disabled"}>${texto}<small>${uno ? (c.length ? `a ${escapar(nombreLargo(c[0].a))}` : d === "subir" ? "ya está en la más alta" : "ya está en la más baja") : "una categoría cada uno"}</small></button>`;
    };
    const marcada = uno && cambios.length ? parseInt(cambios[0].a) : destino;
    const tipos = new Set(cambios.map((c) => c.tipo));
    const verbo = tipos.size > 1 ? "Recategorizar" : tipos.has("descenso") ? "Descender" : tipos.has("ascenso") ? "Ascender" : "Elegí la categoría";
    f.innerHTML = `
      ${ramas.length > 1 ? `<div class="campo"><label>Rama</label><div class="segmentado">${ramas.map((r) => `<button type="button" data-rama-recat="${r}" aria-pressed="${r === rama}">${RAMAS[r]}</button>`).join("")}</div></div>` : ""}
      ${uno ? `<p style="margin:0">Hoy está en <b>${escapar(nombreLargo(actual))}</b>.</p>` : ""}
      <div class="jg-pasos">${paso("subir", "⬆ Ascender")}${paso("bajar", "⬇ Descender")}</div>
      <div class="campo"><label>${uno ? "O elegí la categoría" : "O pasalos a todos a la misma"}</label><div class="segmentado jg-cat">
        ${NIVELES.map((n) => `<button type="button" data-destino="${n}" aria-pressed="${marcada === n}" ${uno && parseInt(actual) === n ? `disabled title="Categoría actual"` : ""}>${n}ª</button>`).join("")}</div></div>
      ${destino ? `<div class="jg-plan" aria-live="polite">
        ${cambios.length ? `<ul>${cambios.map((c) => `<li><span aria-hidden="true">${c.tipo === "ascenso" ? "⬆️" : "⬇️"}</span> ${uno ? "" : `<b>${escapar(J.nombreJugador(c.jugador))}</b> `}${escapar(nombreLargo(c.de))} → <b>${escapar(nombreLargo(c.a))}</b><span class="sr-only"> (${c.tipo})</span></li>`).join("")}</ul>` : `<p>Ninguno de los elegidos cambia de categoría.</p>`}
        ${sinCambio.length && cambios.length ? `<p class="texto-suave">Quedan igual: ${sinCambio.map((j) => escapar(J.nombreJugador(j))).join(", ")}.</p>` : ""}
      </div>` : ""}
      <p class="texto-suave" style="margin:0;font-size:.85rem">Queda en el historial de su perfil. Los puntos que ya sumó siguen en el ranking de la categoría anterior. Si te equivocás, volvelo atrás dentro de las 24 h y el cambio se borra del historial.</p>
      <button type="button" class="btn btn--primario btn--bloque" id="recat-ok" ${cambios.length ? "" : "disabled"}>${verbo}${cambios.length ? (uno ? ` a ${escapar(nombreLargo(cambios[0].a))}` : ` a ${cambios.length} ${cambios.length === 1 ? "jugador" : "jugadores"}`) : ""}</button>`;
    f.querySelector("#recat-ok").onclick = (e) => conBoton(e.currentTarget, () => aplicar(cambios));
  };

  const aplicar = async (cambios) => {
    let hechos = 0;
    try {
      for (const c of cambios) {
        await J.actualizarJugador(c.jugador.id, { categorias: J.normalizarCategorias(c.categorias) });
        hechos++;
        st.elegidos?.delete(c.jugador.id); // si se corta la conexión, quedan tildados solo los que faltan
      }
    } catch (e) {
      if (!hechos) throw e;
      console.warn("[RinconPadel]", e);
      toast(`Se cambiaron ${hechos} de ${cambios.length}. Los que faltan quedaron tildados: probá de nuevo.`, "error", 6000);
    }
    if (hechos === cambios.length) {
      st.elegidos = null;
      const [c] = cambios;
      toast(uno ? `${uno.nombre} ${c.tipo === "ascenso" ? "ascendió" : "descendió"} a ${nombreLargo(c.a)}${c.tipo === "ascenso" ? " 🎉" : "."}` : `${hechos} ${hechos === 1 ? "jugador recategorizado" : "jugadores recategorizados"}.`);
    }
    m.cerrar();
    await recargar(); pintar();
  };

  f.onclick = (e) => {
    const b = e.target.closest("[data-destino],[data-rama-recat]");
    if (!b) return;
    if (b.dataset.ramaRecat) { rama = b.dataset.ramaRecat; destino = null; }
    else destino = Number(b.dataset.destino) || b.dataset.destino;
    const foco = b.dataset.ramaRecat ? `[data-rama-recat="${rama}"]` : `[data-destino="${b.dataset.destino}"]`;
    pintarForm();
    f.querySelector(foco)?.focus();
  };
  pintarForm();
}

function selectorCategoria(rama, actual) {
  return `<div class="campo"><label>${RAMAS[rama]}</label><div class="segmentado jg-cat" data-rama="${rama}">
    <button type="button" data-v="" aria-pressed="${!actual}">—</button>
    ${NIVELES.map((n) => `<button type="button" data-v="${n}${rama}" aria-pressed="${actual === n + rama}">${n}ª</button>`).join("")}</div></div>`;
}

function formJugador(j = {}) {
  const cats = { C: (j.categorias || []).find((c) => ramaDe(c) === "C") || "", D: (j.categorias || []).find((c) => ramaDe(c) === "D") || "" };
  const libres = st.perfiles.filter((p) => p.id === j.perfil_id || !st.jugadores.some((x) => x.perfil_id === p.id));
  const m = modal({
    titulo: j.id ? "Editar jugador" : "Nuevo jugador",
    contenido: `<form class="form" id="f-jug">
      <div class="fila-2">
        <div class="campo"><label>Nombre</label><input name="nombre" required autocomplete="off" value="${escapar(j.nombre || "")}"></div>
        <div class="campo"><label>Apellido</label><input name="apellido" autocomplete="off" value="${escapar(j.apellido || "")}"></div>
      </div>
      <div class="campo"><label>Celular <small class="texto-suave">(solo lo ves vos)</small></label><input name="celular" type="tel" inputmode="tel" placeholder="3455454907" value="${escapar(j.celular ? celularLegible(j.celular) : "")}"></div>
      <p class="texto-suave" style="margin:0;font-size:.85rem">Una categoría por rama. Si juega en las dos, elegí ambas.</p>
      ${selectorCategoria("C", cats.C)}
      ${selectorCategoria("D", cats.D)}
      <div class="campo"><label>Cuenta en la web</label><select name="perfil_id"><option value="">Sin cuenta asociada</option>${libres.map((p) => `<option value="${p.id}" ${p.id === j.perfil_id ? "selected" : ""}>${escapar(nombrePerfil(p))}${p.celular ? " · " + escapar(celularLegible(p.celular)) : p.email ? " · " + escapar(p.email) : ""}</option>`).join("")}</select>
        <small class="texto-suave">Si el jugador ya se creó usuario, asocialo acá. También puede pedirlo él desde Mi cuenta.</small></div>
      <div class="campo"><label>Notas privadas</label><input name="notas" value="${escapar(j.notas || "")}" placeholder="Opcional"></div>
      ${j.id ? `<label style="display:flex;gap:8px;align-items:center"><input type="checkbox" name="activo" ${j.activo === false ? "" : "checked"}> Sigue jugando en el club</label>
        <p class="texto-suave jg-torneos" style="margin:0;font-size:.85rem">Buscando torneos…</p>` : ""}
      <button class="btn btn--primario btn--bloque" type="submit">${j.id ? "Guardar cambios" : "Agregar jugador"}</button>
      ${j.id ? `<button class="btn btn--fantasma btn--bloque" type="button" id="jg-borrar" style="color:var(--rojo)">Borrar jugador</button>` : ""}
    </form>`,
  });
  const f = m.nodo.querySelector("#f-jug");
  m.nodo.querySelectorAll(".jg-cat").forEach((g) => {
    g.onclick = (e) => { const b = e.target.closest("[data-v]"); if (!b) return; cats[g.dataset.rama] = b.dataset.v; g.querySelectorAll("[data-v]").forEach((x) => x.setAttribute("aria-pressed", x === b)); };
  });
  if (j.id) J.inscripcionesDe(j).then((ins) => {
    const n = m.nodo.querySelector(".jg-torneos");
    if (n) n.textContent = ins.length ? `Jugó ${ins.length} torneo${ins.length === 1 ? "" : "s"} en el club.` : "Todavía no jugó torneos en el club.";
  }).catch(() => {});
  m.nodo.querySelector("#jg-borrar")?.addEventListener("click", async () => {
    if (!(await confirmar(`¿Borrar a ${J.nombreJugador(j)}? Sus inscripciones y resultados de torneos no se borran. Si solo dejó de venir, destildá "Sigue jugando".`, { si: "Borrar", peligro: true }))) return;
    await J.borrarJugador(j.id); m.cerrar(); toast("Jugador borrado."); await recargar(); pintar();
  });
  f.onsubmit = (e) => {
    e.preventDefault();
    const d = datosFormulario(f);
    const cel = d.celular ? normalizarCelular(d.celular) : null;
    if (d.celular && !cel) return toast("Revisá el celular: característica sin 0 y número sin 15.", "error");
    conBoton(e.submitter, async () => {
      await J.guardarJugador({ ...j, ...d, celular: cel, categorias: [cats.C, cats.D].filter(Boolean), perfil_id: d.perfil_id || null, activo: j.id ? !!f.activo?.checked : true }, st.jugadores);
      m.cerrar();
      toast(j.id ? "Jugador actualizado." : `¡${d.nombre} agregado!`);
      await recargar(); pintar();
    });
  };
  if (!j.id) f.nombre.focus();
}
