/**
 * Panel → Jugadores (solo admin): fichas de los jugadores del club con sus categorías
 * (una por rama), celular, ascensos y la cuenta de usuario asociada.
 */
import * as J from "../servicios/jugadores.js";
import { repo } from "../datos/index.js";
import { normalizarCelular, celularLegible } from "../auth.js";
import { $, escapar, modal, conBoton, toast, confirmar, cargando, datosFormulario } from "../ui.js";
import { cartelError } from "../errores.js";
import { ramaDe, nombreLargo, RAMAS } from "../padel/categorias.js";

const st = { jugadores: [], perfiles: [], rama: "todos", cat: "", buscar: "" };
let panelRef = null;
const NIVELES_CAT = [8, 7, 6, 5, 4, 3, 2, 1];
const iniciales = (j) => (((j.nombre || "")[0] || "") + ((j.apellido || "")[0] || "")).toUpperCase() || "?";
const nombrePerfil = (p) => (p ? `${p.nombre || ""} ${p.apellido || ""}`.trim() || p.email || "Usuario" : "");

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
        <div class="al-cabecera__btns"><button class="btn btn--primario btn--chico" id="jg-nuevo">+ Jugador</button></div>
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
    </section>`;

  $("#jg-nuevo").onclick = () => formJugador();
  panelRef.querySelector(".jg-filtros .rk-chips").onclick = (e) => { const b = e.target.closest("[data-rama]"); if (b) { st.rama = b.dataset.rama; st.cat = ""; pintar(); } };
  $("#jg-cat").onchange = (e) => { st.cat = e.target.value; pintar(); };
  const input = $("#jg-buscar");
  input.oninput = () => { st.buscar = input.value; const pos = input.selectionStart; pintar(); const n = $("#jg-buscar"); n.focus(); n.setSelectionRange(pos, pos); };
  panelRef.querySelector(".jg").onclick = async (e) => {
    const b = e.target.closest("button[data-editar],button[data-ascender],button[data-aprobar],button[data-rechazar]");
    if (!b) return;
    const d = b.dataset;
    const j = st.jugadores.find((x) => x.id === (d.editar || d.ascender || d.aprobar || d.rechazar));
    if (d.editar) return formJugador(j);
    if (d.ascender) return ascender(j);
    if (d.aprobar) {
      if (st.jugadores.some((x) => x.perfil_id === j.solicitud_perfil_id)) return toast("Esa cuenta ya está asociada a otro jugador.", "error");
      await J.asociarCuenta(j.id, j.solicitud_perfil_id); toast("Cuenta asociada."); await recargar(); return pintar();
    }
    if (d.rechazar && (await confirmar("¿Rechazar este pedido?", { si: "Rechazar" }))) { await J.rechazarPedido(j.id); await recargar(); pintar(); }
  };
}

function fila(j) {
  const p = perfilDe(j.perfil_id);
  return `<div class="jg-fila${j.activo === false ? " jg-fila--baja" : ""}">
    <span class="al-avatar al-avatar--chico" aria-hidden="true">${escapar(iniciales(j))}</span>
    <span class="jg-fila__info">
      <strong>${escapar(J.nombreJugador(j))}</strong>
      <span class="jg-fila__cats">${(j.categorias || []).map((c) => `<span class="chip rk-jug__cat rk-jug__cat--${ramaDe(c)}">${escapar(nombreLargo(c))}</span>`).join("") || `<span class="texto-suave">Sin categoría</span>`}</span>
      <small class="texto-suave">${j.celular ? `🔒 <a href="https://wa.me/${escapar(j.celular)}" target="_blank" rel="noopener">${escapar(celularLegible(j.celular))}</a>` : "Sin celular"} · ${p ? `👤 ${escapar(nombrePerfil(p))}` : "Sin cuenta"}</small>
    </span>
    <span class="item__acciones">
      ${(j.categorias || []).some((c) => J.ascender(c)) ? `<button class="btn btn--secundario btn--chico" data-ascender="${j.id}" title="Subir de categoría">⬆ Ascender</button>` : ""}
      <button class="btn btn--fantasma btn--chico" data-editar="${j.id}">Editar</button>
    </span>
  </div>`;
}

async function ascender(j) {
  const opciones = (j.categorias || []).filter((c) => J.ascender(c));
  let cat = opciones[0];
  if (opciones.length > 1) {
    cat = await new Promise((ok) => {
      const m = modal({ titulo: `Ascender a ${J.nombreJugador(j)}`, alCerrar: () => ok(null), contenido: `<div class="form">${opciones.map((c) => `<button class="btn btn--fantasma btn--bloque" data-c="${c}">${escapar(nombreLargo(c))} → ${escapar(nombreLargo(J.ascender(c)))}</button>`).join("")}</div>` });
      m.nodo.onclick = (e) => { const b = e.target.closest("[data-c]"); if (b) { ok(b.dataset.c); m.cerrar(); } };
    });
    if (!cat) return;
  } else if (!(await confirmar(`¿Ascender a ${J.nombreJugador(j)} de ${nombreLargo(cat)} a ${nombreLargo(J.ascender(cat))}? Sus puntos en ${nombreLargo(cat)} quedan en ese ranking.`, { si: "Ascender" }))) return;
  const nuevas = j.categorias.map((c) => (c === cat ? J.ascender(c) : c));
  await J.actualizarJugador(j.id, { categorias: J.normalizarCategorias(nuevas) });
  toast(`¡${j.nombre} ahora es ${nombreLargo(J.ascender(cat))}! 🎉`);
  await recargar(); pintar();
}

function selectorCategoria(rama, actual) {
  return `<div class="campo"><label>${RAMAS[rama]}</label><div class="segmentado jg-cat" data-rama="${rama}">
    <button type="button" data-v="" aria-pressed="${!actual}">—</button>
    ${NIVELES_CAT.map((n) => `<button type="button" data-v="${n}${rama}" aria-pressed="${actual === n + rama}">${n}ª</button>`).join("")}</div></div>`;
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
