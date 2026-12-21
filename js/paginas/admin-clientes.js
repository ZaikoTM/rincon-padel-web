/**
 * Panel → Clientes (solo admin): registro de todas las personas que pidieron turno, por la web o agendadas a mano.
 */
import { listarClientes, guardarCelular } from "../servicios/clientes.js";
import { diaDeTurno } from "../servicios/turnos.js";
import { normalizarCelular, celularLegible } from "../auth.js";
import { etiquetaDia, hoyAR } from "../padel/tiempo.js";
import { $, escapar, modal, conBoton, toast, cargando, datosFormulario } from "../ui.js";
import { cartelError } from "../errores.js";

const st = { clientes: [], filtro: "todos", orden: "turnos", buscar: "" };
let panelRef = null;

const ZONA = "America/Argentina/Buenos_Aires";
const fechaCorta = (iso) => new Date(iso).toLocaleDateString("es-AR", { timeZone: ZONA, day: "2-digit", month: "2-digit", year: "numeric" });
const diaTurno = (iso) => diaDeTurno(iso).split("-").reverse().join("/");
const horaTurno = (iso) => new Date(iso).toLocaleTimeString("es-AR", { timeZone: ZONA, hour: "2-digit", minute: "2-digit", hour12: false });
const mesDe = (iso) => new Date(iso).toLocaleDateString("en-CA", { timeZone: ZONA }).slice(0, 7);
const sinTildes = (t) => String(t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const plural = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;
const iniciales = (n) => n.split(/\s+/).slice(0, 2).map((p) => p[0] || "").join("").toUpperCase();
const comoPidio = (c) => [c.fijo && "Turno fijo", c.web && "Web", c.panel && "Panel"].filter(Boolean).join(" y ");

const FILTROS = { todos: () => true, con: (c) => c.celular, sin: (c) => !c.celular };
const ORDENES = {
  turnos: (a, b) => b.turnos - a.turnos || a.nombre.localeCompare(b.nombre, "es"),
  reciente: (a, b) => (a.ultimoPedido < b.ultimoPedido ? 1 : -1),
  nombre: (a, b) => a.nombre.localeCompare(b.nombre, "es"),
};

export async function pestañaClientes(panel) {
  panelRef = panel;
  cargando(panel);
  try {
    st.clientes = await listarClientes();
  } catch (e) {
    cartelError(panel, e, { titulo: "No se pudieron cargar los clientes", reintentar: () => pestañaClientes(panel) });
    return;
  }
  pintar();
}

function visibles() {
  const palabras = sinTildes(st.buscar).split(/\s+/).filter(Boolean);
  return st.clientes.filter(FILTROS[st.filtro]).filter((c) => {
    const texto = sinTildes([c.nombre, ...c.otrosNombres].join(" "));
    const numeros = String(c.celular || "");
    const buscados = st.buscar.replace(/\D/g, "");
    return palabras.every((p) => texto.includes(p)) || (buscados.length >= 3 && !/[a-z]/i.test(st.buscar) && numeros.includes(buscados));
  }).sort(ORDENES[st.orden]);
}

function pintar() {
  const todos = st.clientes, mes = hoyAR().slice(0, 7);
  const chip = (k, texto) => `<button type="button" class="rk-chip${k === st.filtro ? " rk-chip--activa" : ""}" data-filtro="${k}" aria-pressed="${k === st.filtro}">${texto}</button>`;
  panelRef.innerHTML = `
    <section class="jg">
      <div class="al-cabecera">
        <div><h2 style="margin:0">Clientes</h2><p class="texto-suave" style="margin:2px 0 0;font-size:.88rem">Todos los que pidieron turno, por la web o agendados por vos. Se suman solos y solo los ves vos.</p></div>
        <div class="al-cabecera__btns"><button type="button" class="btn btn--fantasma btn--chico" id="cl-csv">⬇️ Descargar lista</button></div>
      </div>
      <div class="al-stats" style="margin-top:12px">
        <div><b>${todos.length}</b><span>personas</span></div>
        <div><b>${todos.filter((c) => c.celular).length}</b><span>con WhatsApp</span></div>
        <div><b>${todos.filter((c) => c.turnos > 1).length}</b><span>con más de un turno</span></div>
        <div><b>${todos.filter((c) => mesDe(c.primerPedido) === mes).length}</b><span>nuevos este mes</span></div>
      </div>
      <div class="jg-filtros">
        <div class="rk-chips" id="cl-filtros">${chip("todos", "Todos")}${chip("con", "Con WhatsApp")}${chip("sin", "Sin celular")}</div>
        <div class="campo" style="margin:0"><select id="cl-orden" aria-label="Ordenar"><option value="turnos">Más turnos primero</option><option value="reciente">Último pedido primero</option><option value="nombre">Por apellido (A a Z)</option></select></div>
        <div class="campo" style="margin:0"><input type="search" id="cl-buscar" placeholder="Buscar por nombre o celular…" value="${escapar(st.buscar)}" aria-label="Buscar cliente"></div>
      </div>
      <div class="jg-lista" id="cl-lista"></div>
    </section>`;
  $("#cl-orden").value = st.orden;
  $("#cl-orden").onchange = (e) => { st.orden = e.target.value; pintarLista(); };
  $("#cl-buscar").oninput = (e) => { st.buscar = e.target.value; pintarLista(); };
  $("#cl-filtros").onclick = (e) => { const b = e.target.closest("[data-filtro]"); if (b) { st.filtro = b.dataset.filtro; pintar(); } };
  $("#cl-csv").onclick = descargar;
  $("#cl-lista").onclick = (e) => { const b = e.target.closest("[data-celular]"); if (b) formCelular(st.clientes.find((c) => c.id === b.dataset.celular)); };
  pintarLista();
}

function pintarLista() {
  const lista = visibles();
  $("#cl-lista").innerHTML = lista.map(fila).join("") || `<div class="tarjeta vacio al-vacio"><strong>${st.clientes.length ? "No hay clientes con ese filtro" : "Todavía nadie pidió turno"}</strong></div>`;
}

function fila(c) {
  const fechas = [
    c.proximoTurno && `Próximo: ${escapar(etiquetaDia(diaDeTurno(c.proximoTurno)))} ${horaTurno(c.proximoTurno)}`,
    c.ultimoTurno && `Último: ${diaTurno(c.ultimoTurno)}`,
    !c.proximoTurno && !c.ultimoTurno && `Pidió el ${fechaCorta(c.ultimoPedido)}`,
  ].filter(Boolean);
  const otros = [c.ausentes && `${c.ausentes} sin venir`, c.canceladas && plural(c.canceladas, "cancelado", "cancelados"), c.sinPagar && `${c.sinPagar} sin pagar la seña`].filter(Boolean);
  return `<div class="jg-fila">
    <span class="al-avatar al-avatar--chico" aria-hidden="true">${escapar(iniciales(c.nombre))}</span>
    <span class="jg-fila__info">
      <strong>${escapar(c.nombre)}</strong>
      <span class="jg-fila__cats"><span class="chip">${plural(c.turnos, "turno", "turnos")}</span>${c.fijo ? `<span class="chip">Fijo</span>` : ""}</span>
      <small class="texto-suave">${c.celular ? escapar(celularLegible(c.celular)) : "Sin celular"} · ${fechas.join(" · ")}</small>
      ${otros.length ? `<small class="texto-suave">${otros.join(" · ")}</small>` : ""}
      ${c.otrosNombres.length ? `<small class="texto-suave">También figura como ${escapar(c.otrosNombres.join(", "))}</small>` : ""}
    </span>
    <span class="item__acciones">
      ${c.celular ? `<a class="btn btn--secundario btn--chico" href="https://wa.me/${escapar(c.celular)}" target="_blank" rel="noopener" aria-label="WhatsApp de ${escapar(c.nombre)}">WhatsApp</a>`
        : `<button type="button" class="btn btn--fantasma btn--chico" data-celular="${escapar(c.id)}">+ Celular</button>`}
    </span>
  </div>`;
}

function formCelular(c) {
  const m = modal({
    titulo: `Celular de ${c.nombre}`,
    contenido: `<form class="form" id="f-cel">
      <div class="campo"><label for="cl-cel">Celular</label><input id="cl-cel" name="celular" type="tel" inputmode="tel" required autocomplete="off" placeholder="3455454907"></div>
      <button class="btn btn--primario btn--bloque" type="submit">Guardar</button></form>`,
  });
  const f = m.nodo.querySelector("#f-cel");
  f.celular.focus();
  f.onsubmit = (e) => {
    e.preventDefault();
    const cel = normalizarCelular(datosFormulario(f).celular);
    if (!cel) return toast("Revisá el celular: característica sin 0 y número sin 15.", "error");
    conBoton(e.submitter, async () => {
      await guardarCelular(c, cel);
      m.cerrar();
      toast("Celular guardado.");
      st.clientes = await listarClientes();
      pintar();
    });
  };
}

/** Descarga lo que se está viendo (con el filtro y la búsqueda) para Excel o Google Sheets. */
function descargar() {
  const lista = visibles();
  if (!lista.length) return toast("No hay clientes para descargar.", "error");
  const cols = ["Apellido y nombre", "Celular", "WhatsApp", "Turnos", "Último turno", "Próximo turno", "Primer pedido", "Último pedido", "No vino", "Cancelados", "Sin pagar la seña", "Cómo pidió", "También figura como"];
  const filas = lista.map((c) => [
    c.nombre, c.celular ? celularLegible(c.celular) : "", c.celular ? `https://wa.me/${c.celular}` : "", c.turnos,
    c.ultimoTurno ? diaTurno(c.ultimoTurno) : "", c.proximoTurno ? diaTurno(c.proximoTurno) : "", fechaCorta(c.primerPedido), fechaCorta(c.ultimoPedido),
    c.ausentes, c.canceladas, c.sinPagar, comoPidio(c), c.otrosNombres.join(", "),
  ]);
  // Los nombres los escribe la gente: si empiezan como una fórmula, Excel los tiene que leer como texto.
  const celda = (v) => { let s = String(v ?? ""); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return /[;"\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  const csv = "\ufeff" + [cols, ...filas].map((x) => x.map(celda).join(";")).join("\r\n");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  a.download = `rincon-padel-clientes-${hoyAR()}.csv`;
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 3000);
  toast(`Descargado: ${plural(lista.length, "cliente", "clientes")}.`);
}
