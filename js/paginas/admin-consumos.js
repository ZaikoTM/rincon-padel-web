/**
 * Panel → Consumos (solo admin): cuentas, historial, quiénes deben y los productos con sus precios
 * (cantina y artículos deportivos).
 */
import * as S from "../servicios/consumos.js";
import { deudasPorPersona, movimientos, totalesCantina } from "../padel/consumos.js";
import { abrirCuentaConsumo, deDonde, momento, nuevaDePersona, nuevaEnTorneo, pedirPago, resumenConsumo } from "../componentes/cuentaConsumo.js";
import { DIBUJOS, imagenProducto } from "../componentes/iconosCatalogo.js";
import { subirImagenProducto } from "../servicios/archivos.js";
import { FORMAS_PAGO, textoForma } from "../padel/pagos.js";
import { htmlPeriodo, periodoInicial, tocarPeriodo } from "../componentes/filtroPeriodo.js";
import { rangoDe } from "../padel/periodos.js";
import { formatoPesos, hoyAR } from "../padel/tiempo.js";
import { cargando, confirmar, conBoton, escapar, modal, toast } from "../ui.js";
import { cartelError, mensajeAmigable } from "../errores.js";

const st = { vista: "cuentas", periodo: periodoInicial("dia"), abiertos: new Set(), buscar: "", ver: "todo" };
let cont = null, pedido = 0;

export async function pestañaConsumos(panel) {
  st.periodo.ancla = S.hoyDeTurnos(); // a la 1 de la mañana sigue siendo la noche de ayer
  panel.innerHTML = `<section class="cob cn-panel">
    <div class="al-cabecera"><div><h2 style="margin:0">Consumos</h2><p class="texto-suave" style="margin:2px 0 0;font-size:.88rem">Cantina y artículos: anotá, dividí la cuenta y marcá quién pagó. Solo lo ves vos.</p></div>
      <div class="al-cabecera__btns"><button type="button" class="btn btn--primario btn--chico" data-persona>+ A una persona</button><button type="button" class="btn btn--secundario btn--chico" data-torneo>🏆 En un torneo</button></div></div>
    <div class="segmentado cn-vistas" role="group" aria-label="Qué ver">${[["cuentas", "Cuentas"], ["historial", "Historial"], ["deben", "Deben"], ["menu", "Productos"]].map(([k, t]) => `<button type="button" data-vista="${k}">${t}</button>`).join("")}</div>
    <div id="cn-cuerpo"></div></section>`;
  cont = panel.querySelector("#cn-cuerpo");
  panel.querySelector("[data-persona]").onclick = () => nuevaDePersona(() => ver());
  panel.querySelector("[data-torneo]").onclick = () => nuevaEnTorneo({ alCambiar: () => ver() });
  panel.querySelector(".cn-vistas").onclick = (e) => { const b = e.target.closest("[data-vista]"); if (b) { st.vista = b.dataset.vista; ver(true); } };
  await ver(true);
}
/** Llegaron datos nuevos (volvió la conexión): se actualiza sin parpadeos, salvo que haya una ventana abierta. */
export const refrescarConsumos = () => { if (cont?.isConnected && !document.querySelector("dialog[open]")) ver(); };

async function ver(conCarga = false) {
  const n = ++pedido;
  cont.parentElement.querySelectorAll("[data-vista]").forEach((b) => b.setAttribute("aria-pressed", b.dataset.vista === st.vista));
  if (conCarga) cargando(cont);
  try {
    const pintar = await { cuentas: verCuentas, historial: verHistorial, deben: verDeudas, menu: verMenu }[st.vista]();
    if (n === pedido && cont.isConnected) pintar();
  } catch (e) {
    if (n === pedido) cartelError(cont, e, { titulo: "No se pudieron cargar los consumos", reintentar: () => ver(true) });
  }
}

/* ---------- Cuentas ---------- */
async function verCuentas() {
  const r = rangoDe(st.periodo, hoyAR());
  const guardadas = await S.cuentasEntre(r.desde, r.hasta);
  // De un día se ven todos los turnos, hayan consumido o no: se toca el turno y se anota.
  const turnos = st.periodo.modo === "dia" ? await S.turnosConCuenta(r.desde, guardadas) : [];
  const vistos = new Set(turnos.map((c) => c.id));
  const otras = guardadas.filter((c) => !vistos.has(c.id)).sort((a, b) => b.fecha.localeCompare(a.fecha) || (b.hora ?? 9999) - (a.hora ?? 9999));
  const cuentas = [...turnos, ...otras], t = totalesCantina(guardadas);
  return () => {
    const tarjeta = (c) => `<button type="button" class="tarjeta cn-cuenta" data-cuenta="${c.id}">
      <span class="cob-item__txt"><b>${escapar(c.nombre || "Sin nombre")}</b><small>${escapar(deDonde(c))}</small>${c.items.length ? `<small>${c.items.map((i) => `${i.cantidad} ${escapar(i.nombre)}`).join(", ")}</small>` : ""}</span>
      <span class="cob-chips">${resumenConsumo(c) || `<span>+ Anotar</span>`}</span></button>`;
    cont.innerHTML = `${htmlPeriodo(st.periodo)}
      <div class="al-stats cn-stats"><div><b>${formatoPesos(t.vendido)}</b><span>vendido</span></div><div><b>${formatoPesos(t.cobrado)}</b><span>cobrado</span></div><div><b class="cob-debe">${formatoPesos(t.pendiente)}</b><span>por cobrar</span></div></div>
      ${turnos.length ? `<h3 class="cn-tit">Turnos del día</h3><div class="cob-alumnos">${turnos.map(tarjeta).join("")}</div>` : ""}
      ${otras.length ? `<h3 class="cn-tit">${turnos.length ? "Personas y torneos" : "Cuentas"}</h3><div class="cob-alumnos">${otras.map(tarjeta).join("")}</div>` : ""}
      ${cuentas.length ? "" : `<div class="tarjeta vacio al-vacio"><strong>No hay consumos en este período</strong></div>`}`;
    cont.onclick = (e) => {
      const b = e.target.closest("button");
      if (!b) return;
      if (b.dataset.cuenta) return abrirCuentaConsumo(cuentas.find((c) => c.id === b.dataset.cuenta), () => ver());
      if (tocarPeriodo(b, st.periodo) === "cambio") { if (b.dataset.periodo) st.periodo.ancla = S.hoyDeTurnos(); ver(true); }
    };
  };
}

/* ---------- Historial ---------- */
const sinTildes = (t) => String(t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
async function verHistorial() {
  const r = rangoDe(st.periodo, hoyAR());
  const todos = movimientos(await S.cuentasEntre(r.desde, r.hasta));
  let cuantos = 60;
  const elegidos = () => {
    const q = sinTildes(st.buscar).trim();
    return todos.filter((m) => (st.ver === "todo" || m.tipo === st.ver || m.forma === st.ver) && (!q || sinTildes(`${m.quien} ${m.que} ${m.cuenta.nombre} ${deDonde(m.cuenta)}`).includes(q)));
  };
  return () => {
    const chip = (k, t) => `<button type="button" class="rk-chip${k === st.ver ? " rk-chip--activa" : ""}" data-ver="${k}" aria-pressed="${k === st.ver}">${t}</button>`;
    cont.innerHTML = `${htmlPeriodo(st.periodo)}
      <div class="campo" style="margin-bottom:10px"><input type="search" id="cn-buscar" placeholder="Buscar persona o producto…" aria-label="Buscar persona o producto" value="${escapar(st.buscar)}"></div>
      <div class="rk-chips">${chip("todo", "Todo")}${chip("consumo", "Consumos")}${chip("pago", "Pagos")}${FORMAS_PAGO.map((f) => chip(f.id, f.texto)).join("")}</div>
      <div id="cn-movs"></div>`;
    const lista = cont.querySelector("#cn-movs");
    const pintarLista = () => {
      const filas = elegidos(), suma = (tipo) => filas.filter((m) => m.tipo === tipo).reduce((s, m) => s + m.monto, 0);
      lista.innerHTML = `<div class="al-cabecera" style="margin:12px 0 8px"><p class="cob-total" style="margin:0"><span>Consumido <b>${formatoPesos(suma("consumo"))}</b></span><span>Pagado <b>${formatoPesos(suma("pago"))}</b></span></p>${filas.length ? `<button type="button" class="btn btn--fantasma btn--chico" data-csv>⬇️ Descargar</button>` : ""}</div>
        ${filas.length ? `<div class="tarjeta cob-lista">${filas.slice(0, cuantos).map((m) => `<button type="button" class="cob-item cn-mov" data-cuenta="${m.cuenta.id}"><span class="cn-mov__hora">${m.en ? momento(m.en).replace(" ", "<br>") : ""}</span><span class="cob-item__txt"><b>${m.tipo === "pago" ? `💵 Pagó con ${textoForma(m.forma).toLowerCase().replace("mercado pago", "Mercado Pago").replace("otro", "otra forma")}` : escapar(m.que)}</b><small>${escapar(m.quien)} · ${escapar(deDonde(m.cuenta))}</small></span><span class="cob-item__monto ${m.tipo === "pago" ? "cn-mov--pago" : ""}">${formatoPesos(m.monto)}</span></button>`).join("")}</div>` : `<div class="tarjeta vacio al-vacio"><strong>No hay movimientos con ese filtro</strong></div>`}
        ${filas.length > cuantos ? `<button type="button" class="btn btn--fantasma btn--bloque" data-mas>Ver más (${filas.length - cuantos})</button>` : ""}`;
    };
    pintarLista();
    cont.querySelector("#cn-buscar").oninput = (e) => { st.buscar = e.target.value; cuantos = 60; pintarLista(); };
    cont.onclick = (e) => {
      const b = e.target.closest("button");
      if (!b) return;
      if (b.dataset.cuenta) return abrirCuentaConsumo(todos.find((m) => m.cuenta.id === b.dataset.cuenta).cuenta, () => ver());
      if ("csv" in b.dataset) return descargar(elegidos(), r);
      if ("mas" in b.dataset) { cuantos += 200; return pintarLista(); }
      if (b.dataset.ver) {
        st.ver = b.dataset.ver;
        cont.querySelectorAll("[data-ver]").forEach((x) => { const si = x.dataset.ver === st.ver; x.classList.toggle("rk-chip--activa", si); x.setAttribute("aria-pressed", si); });
        return pintarLista();
      }
      if (tocarPeriodo(b, st.periodo) === "cambio") { if (b.dataset.periodo) st.periodo.ancla = S.hoyDeTurnos(); ver(true); }
    };
  };
}
function descargar(filas, r) {
  // Si un nombre empieza como una fórmula, Excel lo tiene que leer como texto.
  const celda = (v) => { let s = String(v ?? ""); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return /[;"\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  const datos = filas.map((m) => { const [dia, hora] = m.en ? momento(m.en).split(" ") : ["", ""]; return [dia, hora, m.tipo === "pago" ? "Pago" : "Consumo", m.quien, m.cuenta.nombre, deDonde(m.cuenta), m.que, m.cantidad || "", m.forma ? textoForma(m.forma) : "", m.monto]; });
  const csv = "\ufeff" + [["Día", "Hora", "Movimiento", "Quién", "Cuenta de", "De dónde", "Qué", "Cantidad", "Forma de pago", "Monto"], ...datos].map((x) => x.map(celda).join(";")).join("\r\n");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  a.download = `rincon-padel-consumos-${r.desde}-a-${r.hasta > hoyAR() ? hoyAR() : r.hasta}.csv`;
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 3000);
}

/* ---------- Deben ---------- */
async function verDeudas() {
  const cuentas = await S.cuentasPorCobrar();
  const deudas = deudasPorPersona(cuentas);
  const total = deudas.reduce((s, d) => s + d.debe, 0);
  return () => {
    const mensaje = (d) => encodeURIComponent(`¡Hola! Te paso lo pendiente de la cantina de Rincón Pádel: ${formatoPesos(d.debe)} (${d.partes.map((p) => `${p.cuenta.fecha.split("-").reverse().slice(0, 2).join("/")}: ${formatoPesos(p.debe)}`).join(", ")}). ¡Gracias!`);
    cont.innerHTML = `<div class="al-stats cn-stats"><div><b class="cob-debe">${formatoPesos(total)}</b><span>por cobrar en total</span></div><div><b>${deudas.length}</b><span>${deudas.length === 1 ? "persona debe" : "personas deben"}</span></div></div>
      <div class="cob-alumnos">${deudas.map((d) => `<details class="tarjeta cob-alumno" data-clave="${escapar(d.clave)}" ${st.abiertos.has(d.clave) ? "open" : ""}>
        <summary><span class="cob-item__txt"><b>${escapar(d.nombre)}</b><small>${d.partes.length === 1 ? escapar(deDonde(d.partes[0].cuenta)) : `${d.partes.length} consumos`}</small></span><span class="cob-chips"><span class="ag-plata ag-plata--cobrar">Debe ${formatoPesos(d.debe)}</span></span></summary>
        <div class="cob-lista">${d.partes.map((p) => `<div class="cob-item"><span class="cob-item__txt"><b>${escapar(deDonde(p.cuenta))}</b><small>${p.lugar ? `${escapar(p.lugar)} · ` : ""}${p.cuenta.items.map((i) => `${i.cantidad} ${escapar(i.nombre)}`).join(", ")}</small></span><span class="cob-item__monto">${formatoPesos(p.debe)}</span><button type="button" class="btn btn--fantasma btn--chico" data-cuenta="${p.cuenta.id}">Ver</button></div>`).join("")}</div>
        <div class="cob-alumno__pie"><button type="button" class="btn btn--primario btn--chico" data-cobrar="${escapar(d.clave)}">Cobrar ${formatoPesos(d.debe)}</button>${d.celular ? `<a class="btn btn--wsp btn--chico" href="https://wa.me/${escapar(d.celular)}?text=${mensaje(d)}" target="_blank" rel="noopener">Recordarle por WhatsApp</a>` : ""}</div>
      </details>`).join("") || `<div class="tarjeta vacio al-vacio"><strong>Nadie debe nada de la cantina 🎉</strong></div>`}</div>`;
    cont.querySelectorAll("details").forEach((d) => d.addEventListener("toggle", () => (d.open ? st.abiertos.add(d.dataset.clave) : st.abiertos.delete(d.dataset.clave))));
    cont.onclick = (e) => {
      const b = e.target.closest("button");
      if (!b) return;
      if (b.dataset.cuenta) return abrirCuentaConsumo(cuentas.find((c) => c.id === b.dataset.cuenta), () => ver());
      if (!b.dataset.cobrar) return;
      const d = deudas.find((x) => x.clave === b.dataset.cobrar);
      const pendientes = [...d.partes];
      pedirPago({
        titulo: "Cobrar lo que debe", quien: d.nombre, monto: d.debe, fijo: true,
        // Si se corta en el medio, al reintentar sigue con las que faltan.
        alCobrar: async (_, forma) => {
          while (pendientes.length) { const p = pendientes[0]; await S.cobrar(p.cuenta, { persona: p.persona, nombre: p.nombre, monto: p.debe, forma }); pendientes.shift(); }
          ver();
        },
      });
    };
  };
}

/* ---------- Productos ---------- */
async function verMenu() {
  const menu = await S.listarMenu();
  return () => {
    const fila = (p) => `<div class="cob-item ${p.activo === false ? "cn-oculto" : ""}">${imagenProducto(p, "cn-prod__img")}<span class="cob-item__txt"><b>${escapar(p.nombre)}</b><small>${escapar([p.detalle, (p.sabores || []).join(", "), p.promo_cantidad ? `${p.promo_cantidad} por ${formatoPesos(p.promo_precio)}` : ""].filter(Boolean).join(" · "))}</small></span>
      <span class="cob-item__monto">${p.precio ? formatoPesos(p.precio) : "Gratis"}</span>
      <button type="button" class="cob-pago" data-activo="${p.id}" aria-pressed="${p.activo !== false}">${p.activo === false ? "Oculto" : "✓ Activo"}</button>
      <button type="button" class="btn btn--fantasma btn--chico" data-editar="${p.id}">Editar</button></div>`;
    cont.innerHTML = `<p class="texto-suave" style="margin:12px 0">Es la lista que ve la gente en <a href="cantina.html" target="_blank" rel="noopener">la página de Cantina</a>. Si cambiás un precio, lo que ya anotaste queda con el precio de ese momento.</p>
      <button type="button" class="btn btn--primario btn--chico" data-nuevo>+ Agregar producto</button>
      ${S.CATEGORIAS.map(([k, t]) => `<div class="tarjeta" style="margin-top:12px"><h3 style="margin:0 0 6px">${t}</h3><div class="cob-lista">${menu.filter((p) => p.categoria === k).map(fila).join("") || `<p class="texto-suave">Sin productos.</p>`}</div></div>`).join("")}`;
    cont.onclick = (e) => {
      const b = e.target.closest("button");
      if (!b) return;
      if ("nuevo" in b.dataset) return formProducto(null, menu);
      if (b.dataset.editar) return formProducto(menu.find((p) => p.id === b.dataset.editar), menu);
      if (b.dataset.activo) conBoton(b, async () => { await S.activarProducto(b.dataset.activo, b.getAttribute("aria-pressed") !== "true"); ver(); });
    };
  };
}

function formProducto(p, menu) {
  const valor = (x) => (x == null ? "" : Number(x).toLocaleString("es-AR"));
  const m = modal({
    titulo: p ? "Editar producto" : "Producto nuevo",
    contenido: `<form class="form">
      <div class="pr-imagen"><span id="pr-vista"></span><div>
        <label class="btn btn--secundario btn--chico" for="pr-foto">🖼️ Subir mi imagen</label><input class="sr-only" type="file" id="pr-foto" accept="image/*,.heic,.heif">
        <button type="button" class="enlace-suave" id="pr-sin-foto">Usar un dibujo</button>
        <small class="texto-suave">El fondo blanco liso se saca solo. Con otro fondo, marcás el borde con el dedo.</small></div></div>
      <div class="campo" id="pr-dibujos"><label for="pr-icono">Dibujo</label><select id="pr-icono" name="icono"><option value="">Según la categoría</option>${Object.entries(DIBUJOS).map(([k, [t]]) => `<option value="${k}" ${k === p?.icono ? "selected" : ""}>${escapar(t)}</option>`).join("")}</select></div>
      <div class="campo"><label for="pr-nombre">Nombre</label><input id="pr-nombre" name="nombre" required maxlength="60" autocomplete="off" value="${escapar(p?.nombre || "")}"></div>
      <div class="fila-2"><div class="campo"><label for="pr-cat">Categoría</label><select id="pr-cat" name="categoria">${S.CATEGORIAS.map(([k, t]) => `<option value="${k}" ${k === (p?.categoria || "bebida") ? "selected" : ""}>${t}</option>`).join("")}</select></div>
        <div class="campo"><label for="pr-precio">Precio ($)</label><input id="pr-precio" name="precio" inputmode="numeric" required placeholder="0 = gratis" value="${valor(p?.precio)}"></div></div>
      <div class="campo"><label for="pr-detalle">Aclaración (opcional)</label><input id="pr-detalle" name="detalle" maxlength="60" placeholder="Ej. 4 unidades" value="${escapar(p?.detalle || "")}"></div>
      <div class="campo"><label for="pr-sabores">Gustos o colores, separados por coma (opcional)</label><input id="pr-sabores" name="sabores" placeholder="Ej. Carne, Pollo" value="${escapar((p?.sabores || []).join(", "))}"></div>
      <div class="fila-2"><div class="campo"><label for="pr-pc">Promo: cantidad (opcional)</label><input id="pr-pc" name="promo_cantidad" inputmode="numeric" placeholder="Ej. 6" value="${valor(p?.promo_cantidad)}"></div>
        <div class="campo"><label for="pr-pp">Promo: precio ($)</label><input id="pr-pp" name="promo_precio" inputmode="numeric" placeholder="Ej. 7.500" value="${valor(p?.promo_precio)}"></div></div>
      <button class="btn btn--primario btn--bloque" type="submit">Guardar</button>
      ${p ? `<button type="button" class="enlace-suave" data-borrar>Borrar de la lista</button>` : ""}</form>`,
  });
  const f = m.nodo.querySelector("form");
  let imagen = p?.imagen_url || null;
  const vista = () => {
    m.nodo.querySelector("#pr-vista").innerHTML = imagenProducto({ imagen_url: imagen, icono: f.icono.value, categoria: f.categoria.value });
    m.nodo.querySelector("#pr-dibujos").hidden = m.nodo.querySelector("#pr-sin-foto").hidden = false;
    if (imagen) m.nodo.querySelector("#pr-dibujos").hidden = true; else m.nodo.querySelector("#pr-sin-foto").hidden = true;
  };
  vista();
  f.icono.onchange = f.categoria.onchange = vista;
  m.nodo.querySelector("#pr-sin-foto").onclick = () => { imagen = null; vista(); };
  m.nodo.querySelector("#pr-foto").onchange = async (e) => {
    const archivo = e.target.files[0];
    e.target.value = "";
    if (!archivo) return;
    try { imagen = (await subirImagenProducto(archivo)) || imagen; vista(); } catch (err) { toast(mensajeAmigable(err), "error", 6000); }
  };
  const numero = (campo) => { const t = f.elements[campo].value.replace(/\D/g, ""); return t === "" ? null : Number(t); };
  f.onsubmit = (e) => {
    e.preventDefault();
    const datos = { id: p?.id, nombre: f.nombre.value, categoria: f.categoria.value, icono: f.icono.value, imagen_url: imagen, detalle: f.detalle.value, precio: numero("precio"), promo_cantidad: numero("promo_cantidad"), promo_precio: numero("promo_precio"),
      sabores: [...new Set(f.sabores.value.split(",").map((s) => s.trim()).filter(Boolean))] };
    if (!datos.nombre.trim()) return toast("Poné el nombre.", "error");
    if (datos.precio === null) return toast("Poné el precio (0 si es gratis).", "error");
    if ((datos.promo_cantidad === null) !== (datos.promo_precio === null) || datos.promo_cantidad === 1 || datos.promo_cantidad === 0) return toast("Para la promo hacen falta la cantidad (2 o más) y el precio.", "error");
    conBoton(e.submitter, async () => { await S.guardarProducto(datos, menu); m.cerrar(); toast("Guardado. Ya se ve en la web."); ver(); });
  };
  const borrar = f.querySelector("[data-borrar]");
  if (borrar) borrar.onclick = async () => {
    if (!(await confirmar(`¿Borrar ${p.nombre} de la lista? Lo ya anotado no cambia. Si es por un tiempo, mejor ocultalo.`, { si: "Borrar", peligro: true }))) return;
    conBoton(borrar, async () => { await S.borrarProducto(p.id); m.cerrar(); toast("Producto borrado."); ver(); });
  };
}
