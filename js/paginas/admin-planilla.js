/**
 * Panel → Torneos → Planilla de inscripción.
 * Una casilla por jugador de cada pareja: monto editable, forma de pago (transferencia, efectivo o
 * combinado con el monto de cada método), estado pagó / no pagó y la recaudación del torneo.
 * Cada cambio se guarda solo.
 */
import * as P from "../servicios/planilla.js";
import { nombrePareja, actualizarInscripcion, senaPorJugador, pideSena, marcarBajaDevuelta } from "../servicios/torneos.js";
import { formatoPesos } from "../padel/tiempo.js";
import { $, escapar, toast, conBoton } from "../ui.js";

const vista = { categoria: "todas", filtro: "todos", buscar: "" };

export async function planilla(contenedor, ctx) {
  const t = ctx.torneo;
  contenedor.innerHTML = `<div class="tarjeta vacio">Cargando planilla…</div>`;
  let pagos;
  try {
    pagos = await P.listarPagos(t.id);
  } catch (e) {
    const falta = /inscripcion_pagos|relation|schema cache/i.test(e.message || "");
    contenedor.innerHTML = `<div class="tarjeta vacio">${falta ? "Falta crear la tabla de la planilla en Supabase: corré la migración <code>20261220010000_planilla_inscripcion.sql</code> en el SQL Editor." : escapar(e.message || "No se pudo cargar la planilla.")}</div>`;
    return;
  }
  if (vista.torneo !== t.id) Object.assign(vista, { torneo: t.id, categoria: "todas", filtro: "todos", buscar: "" });
  const casillas = P.armarPlanilla(ctx.insc, pagos, t.precio_inscripcion);
  const sena = pideSena(t) ? senaPorJugador(t) : 0;
  const bajas = ctx.bajas || [];
  const porClave = new Map(casillas.map((c) => [c.clave, c]));
  const colas = new Map(); // guardado en orden por casilla (evita filas duplicadas)

  contenedor.innerHTML = `
    <div class="planilla">
      <section class="tarjeta planilla__resumen" id="pl-resumen" aria-live="polite"></section>
      <div class="planilla__filtros">
        <div class="subpestanas" id="pl-cat" style="margin:0">${[["todas", "Todas"], ...t.categorias.map((c) => [c, c])].map(([k, v]) => `<button data-cat="${escapar(k)}" aria-selected="${vista.categoria === k}">${escapar(v)}</button>`).join("")}</div>
        <div class="subpestanas" id="pl-filtro" style="margin:0">${[["todos", "Todos"], ["debe", "No pagaron"], ["pago", "Pagaron"]].map(([k, v]) => `<button data-filtro="${k}" aria-selected="${vista.filtro === k}">${v}</button>`).join("")}</div>
        <input class="campo-fecha planilla__buscar" id="pl-buscar" type="search" placeholder="Buscar jugador…" value="${escapar(vista.buscar)}" aria-label="Buscar jugador">
      </div>
      <p class="texto-suave" style="margin:0;font-size:.85rem">Tocá cómo pagó cada jugador. <strong>Combinado</strong> = parte por transferencia y parte en efectivo. El monto se puede cambiar (descuentos, invitados). Todo se guarda solo y solo lo ve el admin.</p>
      ${sena ? `<p class="aviso" style="margin:0;font-size:.85rem">💵 Este torneo pide <strong>seña de ${formatoPesos(sena)} por jugador</strong>. Si se dan de baja después del cierre, lo que pagaron hasta la seña queda para el club (abajo, en Bajas).</p>` : ""}
      <div id="pl-lista" class="planilla__lista"></div>
      <section id="pl-bajas"></section>
    </div>`;

  const lista = $("#pl-lista", contenedor);
  pintarLista();
  pintarResumen();
  pintarBajas();

  /* ---------- Pintado ---------- */
  function visibles() {
    const q = vista.buscar.trim().toLowerCase();
    return casillas.filter((c) => (vista.categoria === "todas" || c.inscripcion.categoria === vista.categoria)
      && (vista.filtro === "todos" || (vista.filtro === "pago" ? P.estado(c.pago) === "pago" : P.estado(c.pago) !== "pago"))
      && (!q || `${c.nombre} ${c.companero}`.toLowerCase().includes(q)));
  }

  function pintarLista() {
    const vis = visibles();
    if (!casillas.length) { lista.innerHTML = `<div class="tarjeta vacio">Todavía no hay parejas inscriptas en este torneo.</div>`; return; }
    if (!vis.length) { lista.innerHTML = `<div class="tarjeta vacio">No hay jugadores con ese filtro.</div>`; return; }
    // Agrupadas por pareja (las dos casillas juntas).
    const grupos = [];
    for (const c of vis) {
      let g = grupos.find((x) => x.inscripcion.id === c.inscripcion.id);
      if (!g) grupos.push((g = { inscripcion: c.inscripcion, casillas: [] }));
      g.casillas.push(c);
    }
    lista.innerHTML = grupos.map(({ inscripcion: i, casillas: cs }) => `
      <div class="planilla__pareja" data-insc="${i.id}">
        <div class="planilla__pareja-cab">
          <span><strong>${escapar(nombrePareja(i))}</strong> <span class="texto-suave">· ${escapar(i.categoria)}</span></span>
          ${i.pago_confirmado ? `<span class="estado estado--ok">Inscripción confirmada</span>` : `<button class="btn btn--secundario btn--chico" data-confirmar="${i.id}">Confirmar inscripción</button>`}
        </div>
        <div class="planilla__casillas">${cs.map(htmlCasilla).join("")}</div>
      </div>`).join("");
  }

  function htmlCasilla(c) {
    const p = c.pago;
    const id = c.clave.replace(/[^a-z0-9]/gi, "");
    return `<div class="planilla__casilla" data-clave="${c.clave}">
      <div class="planilla__casilla-cab">
        <span class="planilla__nombre">${escapar(c.nombre)}</span>
        <span class="planilla__estado" data-estado></span>
      </div>
      <div class="planilla__fila">
        <label class="planilla__monto" for="m-${id}">Monto <span>$</span><input id="m-${id}" type="number" inputmode="numeric" min="0" step="500" data-campo="monto" value="${p.monto}"></label>
        <span class="planilla__guardado texto-suave" data-guardado></span>
      </div>
      <div class="planilla__formas" role="group" aria-label="Forma de pago de ${escapar(c.nombre)}">
        <button type="button" data-forma="">No pagó</button>
        ${Object.entries(P.FORMAS).map(([k, v]) => `<button type="button" data-forma="${k}">${v}</button>`).join("")}
      </div>
      <div class="planilla__combinado" data-combinado hidden>
        <label>Transferencia <span>$</span><input type="number" inputmode="numeric" min="0" step="500" data-campo="monto_transferencia" value="${p.monto_transferencia}"></label>
        <label>Efectivo <span>$</span><input type="number" inputmode="numeric" min="0" step="500" data-campo="monto_efectivo" value="${p.monto_efectivo}"></label>
      </div>
      <input class="planilla__nota" type="text" maxlength="140" data-campo="nota" placeholder="Nota (opcional): ej. pagó el compañero" value="${escapar(p.nota || "")}" aria-label="Nota">
    </div>`;
  }

  /** Refresca una casilla ya dibujada sin redibujar (no se pierde el foco del input). */
  function actualizarCasilla(c) {
    const nodo = lista.querySelector(`[data-clave="${c.clave}"]`);
    if (!nodo) return;
    const p = c.pago;
    const e = P.estado(p);
    const badge = nodo.querySelector("[data-estado]");
    badge.className = `planilla__estado estado ${e === "pago" ? "estado--ok" : e === "parcial" ? "estado--pendiente" : "estado--cancelada"}`;
    const seno = sena && e === "parcial" && P.cobrado(p) >= Math.min(sena, p.monto);
    badge.textContent = e === "pago" ? `Pagó ✔ ${P.FORMAS[p.forma] ? "· " + P.FORMAS[p.forma] : ""}` : seno ? `Señó ✔ · falta ${formatoPesos(P.falta(p))}` : e === "parcial" ? `Falta ${formatoPesos(P.falta(p))}` : sena ? `No pagó · seña ${formatoPesos(Math.min(sena, p.monto))}` : "No pagó";
    nodo.classList.toggle("planilla__casilla--pago", e === "pago");
    for (const b of nodo.querySelectorAll("[data-forma]")) b.setAttribute("aria-pressed", String((b.dataset.forma || null) === (p.forma || null)));
    nodo.querySelector("[data-combinado]").hidden = p.forma !== "combinado";
    for (const inp of nodo.querySelectorAll("input[data-campo]")) {
      if (document.activeElement === inp) continue;
      const v = p[inp.dataset.campo];
      inp.value = v ?? "";
    }
  }

  function pintarResumen() {
    const todo = P.resumen(casillas);
    const porCat = t.categorias.map((cat) => [cat, P.resumen(casillas.filter((c) => c.inscripcion.categoria === cat))]).filter(([, r]) => r.jugadores);
    const pct = todo.esperado ? Math.round((todo.recaudado / todo.esperado) * 100) : 0;
    const retenido = bajas.reduce((a, b) => a + (Number(b.sena_retenida) || 0), 0);
    const devolver = bajas.filter((b) => !b.devuelto).reduce((a, b) => a + (Number(b.a_devolver) || 0), 0);
    $("#pl-resumen", contenedor).innerHTML = `
      <div class="seccion__titulo" style="margin-bottom:8px"><h3 style="margin:0">Recaudación del torneo</h3>
        <span class="texto-suave" style="font-size:.85rem">${todo.pagaron} de ${todo.jugadores} jugadores pagaron${todo.parciales ? ` · ${todo.parciales} con pago parcial` : ""}</span></div>
      <div class="stats">
        <div class="stat"><div class="stat__valor">${formatoPesos(todo.recaudado + retenido)}</div><div class="stat__etiqueta">Recaudado${retenido ? ` (incluye ${formatoPesos(retenido)} de señas por bajas tardías)` : ""}</div></div>
        <div class="stat"><div class="stat__valor planilla__valor--neutro">${formatoPesos(todo.transferencia)}</div><div class="stat__etiqueta">Por transferencia</div></div>
        <div class="stat"><div class="stat__valor planilla__valor--neutro">${formatoPesos(todo.efectivo)}</div><div class="stat__etiqueta">En efectivo</div></div>
        <div class="stat"><div class="stat__valor planilla__valor--pendiente">${formatoPesos(todo.pendiente)}</div><div class="stat__etiqueta">Pendiente de cobro</div></div>
        ${devolver ? `<div class="stat"><div class="stat__valor planilla__valor--pendiente">${formatoPesos(devolver)}</div><div class="stat__etiqueta">A devolver por bajas</div></div>` : ""}
      </div>
      <div class="planilla__barra" role="img" aria-label="${pct}% cobrado de ${formatoPesos(todo.esperado)}"><span style="width:${pct}%"></span></div>
      <div class="texto-suave" style="font-size:.8rem">${pct}% cobrado de ${formatoPesos(todo.esperado)} esperados</div>
      ${porCat.length > 1 ? `<div class="tabla-envoltura" style="margin-top:10px"><table class="tabla planilla__tabla"><thead><tr><th>Categoría</th><th class="num">Pagaron</th><th class="num">Transf.</th><th class="num">Efectivo</th><th class="num">Recaudado</th><th class="num">Pendiente</th></tr></thead><tbody>
        ${porCat.map(([cat, r]) => `<tr><td>${escapar(cat)}</td><td class="num">${r.pagaron}/${r.jugadores}</td><td class="num">${formatoPesos(r.transferencia)}</td><td class="num">${formatoPesos(r.efectivo)}</td><td class="num"><strong>${formatoPesos(r.recaudado)}</strong></td><td class="num">${formatoPesos(r.pendiente)}</td></tr>`).join("")}
      </tbody></table></div>` : ""}`;
  }

  /** Bajas con plata de por medio: seña retenida (baja tardía) o lo que hay que devolver. */
  function pintarBajas() {
    const nodo = $("#pl-bajas", contenedor);
    if (!bajas.length) { nodo.innerHTML = ""; return; }
    nodo.innerHTML = `<h3 style="margin:16px 0 6px">Bajas</h3>
      <div class="lista">${bajas.map((b) => `<div class="item"><div class="item__principal">
          <span class="item__titulo">${escapar(b.jugador1)} / ${escapar(b.jugador2)} <span class="texto-suave">· ${escapar(b.categoria)}</span></span>
          <span class="item__sub">${b.tardia ? "Baja <strong>después del cierre</strong>" : "Baja antes del cierre"} · pagaron ${formatoPesos(b.cobrado)}${Number(b.sena_retenida) ? ` · <strong>seña retenida ${formatoPesos(b.sena_retenida)}</strong>` : ""}${Number(b.a_devolver) ? ` · a devolver ${formatoPesos(b.a_devolver)}` : ""}</span></div>
        ${Number(b.a_devolver) ? `<div class="item__acciones"><button class="btn ${b.devuelto ? "btn--secundario" : "btn--primario"} btn--chico" data-devuelto="${b.id}">${b.devuelto ? "Devuelto ✔" : "Marcar devuelto"}</button></div>` : ""}</div>`).join("")}</div>`;
    nodo.onclick = async (e) => {
      const bt = e.target.closest("[data-devuelto]");
      if (!bt) return;
      const b = bajas.find((x) => x.id === bt.dataset.devuelto);
      await conBoton(bt, () => marcarBajaDevuelta(b.id, !b.devuelto));
      b.devuelto = !b.devuelto;
      pintarBajas();
      pintarResumen();
    };
  }

  /* ---------- Guardado ---------- */
  function guardar(c) {
    const nodo = lista.querySelector(`[data-clave="${c.clave}"] [data-guardado]`);
    if (nodo) nodo.textContent = "Guardando…";
    const previa = colas.get(c.clave) || Promise.resolve();
    const tarea = previa.then(async () => {
      const fila = await P.guardarPago(c.pago);
      if (fila?.id) c.pago.id = fila.id;
    });
    const marca = tarea.catch(() => {});
    colas.set(c.clave, marca);
    tarea.then(() => {
      if (colas.get(c.clave) === marca && nodo && nodo.isConnected) nodo.textContent = "Guardado ✔";
    }).catch((e) => {
      if (nodo) nodo.textContent = "No se guardó";
      toast(`No se pudo guardar el pago de ${c.nombre}: ${e.message}`, "error");
    });
  }

  function cambiar(c, cambios) {
    c.pago = P.normalizar({ ...c.pago, ...cambios });
    actualizarCasilla(c);
    pintarResumen();
    guardar(c);
  }

  for (const c of casillas) actualizarCasilla(c);

  /* ---------- Eventos ---------- */
  $("#pl-cat", contenedor).onclick = (e) => { const b = e.target.closest("[data-cat]"); if (!b) return; vista.categoria = b.dataset.cat; marcar("#pl-cat", b); redibujar(); };
  $("#pl-filtro", contenedor).onclick = (e) => { const b = e.target.closest("[data-filtro]"); if (!b) return; vista.filtro = b.dataset.filtro; marcar("#pl-filtro", b); redibujar(); };
  $("#pl-buscar", contenedor).oninput = (e) => { vista.buscar = e.target.value; redibujar(); };
  function marcar(sel, b) { for (const x of $(sel, contenedor).children) x.setAttribute("aria-selected", String(x === b)); }
  function redibujar() { pintarLista(); for (const c of visibles()) actualizarCasilla(c); }

  lista.onclick = async (e) => {
    const bc = e.target.closest("[data-confirmar]");
    if (bc) {
      await conBoton(bc, () => actualizarInscripcion(bc.dataset.confirmar, { pago_confirmado: true }));
      const i = ctx.insc.find((x) => x.id === bc.dataset.confirmar);
      if (i) i.pago_confirmado = true;
      bc.outerHTML = `<span class="estado estado--ok">Inscripción confirmada</span>`;
      toast("Inscripción confirmada.");
      return;
    }
    const bf = e.target.closest("[data-forma]");
    if (!bf) return;
    const c = porClave.get(bf.closest("[data-clave]").dataset.clave);
    const forma = bf.dataset.forma || null;
    const extra = {};
    if (forma === "combinado" && c.pago.forma !== "combinado") {
      // Arranca con lo que ya había entrado; si no había nada, todo por transferencia para ajustar.
      const ya = P.cobrado(c.pago);
      extra.monto_transferencia = ya ? c.pago.monto_transferencia : c.pago.monto;
      extra.monto_efectivo = ya ? c.pago.monto_efectivo : 0;
    }
    cambiar(c, { forma, ...extra });
    if (forma === "combinado") lista.querySelector(`[data-clave="${c.clave}"] [data-campo="monto_efectivo"]`)?.focus();
  };

  // Montos: se recalcula mientras escribe y se guarda al salir del campo.
  lista.oninput = (e) => {
    const inp = e.target.closest("input[data-campo]");
    if (!inp || inp.dataset.campo === "nota") return;
    const c = porClave.get(inp.closest("[data-clave]").dataset.clave);
    const v = Math.max(0, Math.round(Number(inp.value) || 0));
    const p = { ...c.pago, [inp.dataset.campo]: v };
    // Combinado: al escribir el efectivo, la transferencia completa el resto (después se puede corregir a mano).
    if (p.forma === "combinado" && inp.dataset.campo === "monto_efectivo") p.monto_transferencia = Math.max(p.monto - v, 0);
    c.pago = P.normalizar(p);
    c.sucio = true;
    actualizarCasilla(c);
    pintarResumen();
  };
  lista.addEventListener("change", (e) => {
    const inp = e.target.closest("input[data-campo]");
    if (!inp) return;
    const c = porClave.get(inp.closest("[data-clave]").dataset.clave);
    if (inp.dataset.campo === "nota") { if ((c.pago.nota || "") === inp.value.trim()) return; c.pago = { ...c.pago, nota: inp.value }; guardar(c); return; }
    if (c.sucio) { c.sucio = false; actualizarCasilla(c); guardar(c); }
  });
}
