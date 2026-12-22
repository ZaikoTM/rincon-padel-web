/**
 * Cuenta de la cantina: ventana para anotar lo que consumieron, dividirlo y marcar quién pagó.
 */
import * as S from "../servicios/consumos.js";
import { listarTorneos } from "../servicios/torneos.js";
import { torneoTerminado } from "../padel/vigencia.js";
import { claveJugador } from "../padel/ranking.js";
import { conImportes, esGenerico, quienesPagan } from "../padel/consumos.js";
import { imagenProducto } from "./iconosCatalogo.js";
import { FORMAS_PAGO, textoForma } from "../padel/pagos.js";
import { etiquetaDia, formatoPesos, minutosAHora } from "../padel/tiempo.js";
import { confirmar, conBoton, escapar, modal, toast } from "../ui.js";
import { cartelError, mensajeAmigable } from "../errores.js";

/** "21/12 22:15" (hora de Argentina). */
export const momento = (iso) => new Date(iso).toLocaleString("es-AR", { timeZone: "America/Argentina/Buenos_Aires", day: "numeric", month: "numeric", hour: "2-digit", minute: "2-digit", hour12: false }).replace(",", "");
const horaDe = (iso) => (iso ? ` <small>${momento(iso).split(" ")[1]}</small>` : "");
const plata = (n) => (n ? formatoPesos(n) : "Gratis");
export const deDonde = (c) => [c.tipo === "torneo" ? `🏆 ${c.torneo_nombre || "Torneo"}` : c.tipo === "turno" ? `🎾 ${c.clase ? "Clase" : "Turno"}${c.hora == null ? "" : ` ${minutosAHora(c.hora)}`}` : "👤 Suelto", etiquetaDia(c.fecha)].join(" · ");

/** Etiquetas de la cuenta para la Agenda y las listas. Vacío si no consumieron. */
export function resumenConsumo(c) {
  if (!c?.items.length && !c?.pagado) return "";
  return `<span class="ag-plata ${c.falta ? "ag-plata--cobrar" : "ag-plata--ok"}">🍺 ${formatoPesos(c.total)}${c.falta ? ` · falta ${formatoPesos(c.falta)}` : " ✓"}</span>${c.sinSubir ? `<span class="estado estado--sin-subir">⏳ Sin subir</span>` : ""}`;
}

/** Pregunta cuánto y cómo pagó. `alCobrar(monto, forma)` guarda; si solo paga una parte, se cambia el monto. */
export function pedirPago({ titulo, quien, monto, fijo = false, alCobrar }) {
  const m = modal({
    titulo,
    contenido: `<div class="cobro">
      <p class="cobro__monto"><strong>${formatoPesos(monto)}</strong><span>${escapar(quien)}</span></p>
      ${fijo ? "" : `<div class="campo"><label for="cn-monto">Cuánto paga ahora ($) <small class="texto-suave">si paga con dos formas, cobrá una parte y después la otra</small></label><input id="cn-monto" inputmode="numeric" value="${monto.toLocaleString("es-AR")}"></div>`}
      <p class="cobro__pregunta" id="cn-como">¿Cómo te pagó?</p>
      <div class="cobro__formas" role="group" aria-labelledby="cn-como">${FORMAS_PAGO.map((f) => `<button type="button" class="cobro__forma" data-forma="${f.id}"><span aria-hidden="true">${f.icono}</span>${f.texto}</button>`).join("")}</div>
    </div>`,
  });
  let yendo = false;
  m.nodo.querySelector(".cobro__formas").onclick = async (e) => {
    const b = e.target.closest("[data-forma]");
    if (!b || yendo) return;
    const pone = fijo ? monto : Number(m.nodo.querySelector("#cn-monto").value.replace(/\D/g, ""));
    if (!pone) return toast("Poné cuánto paga.", "error");
    if (pone > monto) return toast(`Lo que falta es ${formatoPesos(monto)}. Poné ese monto o menos.`, "error");
    yendo = true;
    if (await conBoton(b, async () => { await alCobrar(pone, b.dataset.forma); return true; })) { m.cerrar(); toast("¡Cobrado!"); }
    yendo = false;
  };
}

/** Abre la cuenta. Llama a `alCambiar` al cerrar, si algo cambió. */
export async function abrirCuentaConsumo(cuentaInicial, alCambiar = () => {}) {
  let cuenta = cuentaInicial, menu = null, gente = [], ocupado = false, cambio = false;
  let agregando = !cuenta.items.length, itemAbierto = null;
  let quien = ""; // id de quien pide lo que se está tocando; vacío = para todos
  let antes = null; // la gente que había, si se sumó alguien que se guarda recién al anotar
  const carrito = new Map(); // "producto|sabor|quien" → { producto, sabor, quien, cantidad }
  const paraTodos = cuenta.tipo === "turno" ? (cuenta.clase ? "Toda la clase" : "Todo el turno") : "Toda la cuenta";
  const nombreDe = (id) => cuenta.personas.find((p) => p.id === id)?.nombre || paraTodos;
  const m = modal({
    titulo: cuenta.nombre || "Cuenta",
    contenido: `<div class="cn"><p class="texto-suave cn-de">${escapar(deDonde(cuenta))}</p><div class="cn-cuerpo"><p class="texto-suave">Cargando…</p></div>
      <datalist id="cn-gente"></datalist></div>`,
    alCerrar: async () => {
      // Lo que quedó tocado sin confirmar se anota igual: no se pierde ninguna cerveza.
      if (carrito.size) {
        const n = unidades();
        try { await anotar(); toast(`Se ${n === 1 ? "anotó 1 consumo" : `anotaron ${n} consumos`}.`); } catch (e) { toast(`No se pudo anotar: ${mensajeAmigable(e)}`, "error", 7000); }
      }
      if (cambio) alCambiar();
    },
  });
  const cuerpo = m.nodo.querySelector(".cn-cuerpo");
  const unidades = () => [...carrito.values()].reduce((s, x) => s + x.cantidad, 0);

  const claveDe = (x) => `${x.producto.id || x.producto.nombre + x.producto.precio}|${x.sabor || ""}|${x.quien || ""}`;
  async function anotar() {
    cambio = true;
    if (antes) { await S.guardarSumados(cuenta, cuenta.personas, antes); antes = null; }
    await S.agregarItems(cuenta, [...carrito.values()], (x) => carrito.delete(claveDe(x)));
  }
  async function recargar() {
    const nueva = await S.abrirCuenta(cuenta.id);
    if (nueva) cuenta = { ...nueva, clase: cuenta.clase };
    pintar();
  }
  /** Hace un cambio y vuelve a leer la cuenta. De a uno, para que dos toques seguidos no se pisen. */
  async function hacer(boton, fn) {
    if (ocupado) return;
    ocupado = true;
    cambio = true;
    const correr = async () => { await fn(); await recargar(); };
    if (boton) await conBoton(boton, correr);
    else try { await correr(); } catch (e) { toast(mensajeAmigable(e), "error", 5000); pintar(); }
    ocupado = false;
  }

  const htmlMenu = () => {
    const cuantos = (p, sabor = "") => carrito.get(claveDe({ producto: p, sabor, quien }))?.cantidad || 0;
    const globo = (n) => (n ? `<b class="cn-globo">${n}</b>` : "");
    const producto = (p) => {
      const promo = p.promo_cantidad ? `${p.promo_cantidad} por ${formatoPesos(p.promo_precio)}` : "";
      if (!p.sabores?.length) return `<button type="button" class="cn-prod" data-mas="${p.id}">${globo(cuantos(p))}${imagenProducto(p, "cn-prod__img")}<span class="cn-prod__txt"><b>${escapar(p.nombre).replace(/ (L|ml)$/, "&nbsp;$1")}</b><span>${plata(p.precio)}${p.detalle ? ` · ${escapar(p.detalle)}` : ""}</span>${promo ? `<span>${promo}</span>` : ""}</span></button>`;
      return `<div class="cn-prod cn-prod--sabores"><div class="cn-prod__cab">${imagenProducto(p, "cn-prod__img")}<span class="cn-prod__txt"><b>${escapar(p.nombre)}</b><span>${plata(p.precio)} c/u${promo ? ` · ${promo}, mezclando gustos` : ""}</span></span></div>
        ${p.sabores.map((s) => `<div class="cn-sabor"><button type="button" class="cn-sabor__uno" data-mas="${p.id}" data-sabor="${escapar(s)}">${globo(cuantos(p, s))}${escapar(s)}</button>${p.promo_cantidad ? `<button type="button" class="cn-sabor__pack" data-mas="${p.id}" data-sabor="${escapar(s)}" data-n="${p.promo_cantidad}" aria-label="Sumar ${p.promo_cantidad} de ${escapar(s)}">+${p.promo_cantidad}</button>` : ""}</div>`).join("")}</div>`;
    };
    const activos = menu.filter((p) => p.activo !== false);
    const chip = (id, t) => `<button type="button" class="chip-btn" data-quien="${id}" aria-pressed="${id === quien}">${escapar(t)}</button>`;
    const pide = `<div class="cn-pide"><h4 class="cn-tit">¿Quién lo pide?</h4><div class="cn-quienes">${chip("", paraTodos)}${cuenta.personas.map((p) => chip(p.id, p.nombre)).join("")}<button type="button" class="chip-btn" data-persona>+ Escribir nombre</button></div>
      <div class="cn-rubros" role="group" aria-label="Ir a">${S.CATEGORIAS.filter(([k]) => activos.some((p) => p.categoria === k)).map(([k, t]) => `<button type="button" class="chip-btn" data-rubro="${k}">${t.replace("Artículos deportivos", "Artículos")}</button>`).join("")}</div></div>
      <button type="button" class="btn btn--secundario btn--bloque" data-libre>✏️ Algo que no está en la lista</button>`;
    return pide + S.CATEGORIAS.map(([k, t]) => { const ps = activos.filter((p) => p.categoria === k); return ps.length ? `<h4 class="cn-tit" data-de="${k}">${t}</h4><div class="cn-menu">${ps.map(producto).join("")}</div>` : ""; }).join("");
  };

  const htmlItem = (i) => {
    const ps = cuenta.personas, entre = quienesPagan(i, ps), todos = entre.length === ps.length;
    const cada = formatoPesos(i.importe / (entre.length || 1));
    const reparto = !ps.length ? paraTodos : entre.length === 1 ? escapar(entre[0].nombre) : !i.importe ? (todos ? paraTodos : entre.map((p) => escapar(p.nombre)).join(", ")) : `${todos ? `Entre los ${ps.length}` : entre.length > 3 ? `Entre ${entre.length} de ${ps.length}` : `Entre ${entre.map((p) => escapar(p.nombre)).join(", ")}`} · ${cada} cada uno`;
    const abierto = itemAbierto === i.id;
    return `<div class="cn-item"><div class="cn-item__fila">
        <span class="cn-item__txt"><b>${escapar(i.nombre)}${i.sabor ? ` <small>${escapar(i.sabor)}</small>` : ""}</b>${horaDe(i.creado_en)}</span>
        <span class="cn-cant"><button type="button" data-cant="${i.id}" data-a="${i.cantidad - 1}" aria-label="Uno menos">−</button><b>${i.cantidad}</b><button type="button" data-cant="${i.id}" data-a="${i.cantidad + 1}" aria-label="Uno más">+</button></span>
        <span class="cn-item__monto">${plata(i.importe)}</span></div>
      ${`<button type="button" class="cn-reparto" data-abrir="${i.id}" aria-expanded="${abierto}">👤 ${reparto} <span aria-hidden="true">${abierto ? "▴" : "▾"}</span></button>`}
      ${abierto ? `<div class="cn-quienes"><button type="button" class="chip-btn" data-para="" aria-pressed="${todos}">${paraTodos}</button>${ps.map((p) => `<button type="button" class="chip-btn" data-para="${p.id}" aria-pressed="${!todos && entre.includes(p)}">${escapar(p.nombre)}</button>`).join("")}<button type="button" class="chip-btn" data-persona>+ Escribir nombre</button></div>` : ""}</div>`;
  };

  const htmlDividir = () => {
    const ps = cuenta.personas, n = ps.length;
    const opciones = [2, 3, 4, 5, 6];
    return `<h4 class="cn-tit">¿Entre cuántos se divide?</h4>
      <div class="cn-entre"><button type="button" class="chip-btn" data-entre="0" aria-pressed="${!n}">No dividir</button>${opciones.map((k) => `<button type="button" class="chip-btn" data-entre="${k}" aria-pressed="${k === n}">${k}</button>`).join("")}
        <button type="button" class="chip-btn" data-entre="${Math.max(n, 1) + 1}" aria-label="Sumar una persona">${n > 6 ? `${n} · ` : ""}+1</button></div>
      ${n ? `<div class="cn-personas">${ps.map((p, i) => `<div class="cn-persona ${p.toca && !p.debe ? "cn-persona--ok" : ""}">
          <input list="cn-gente" data-nombre="${p.id}" value="${esGenerico(p.nombre) ? "" : escapar(p.nombre)}" placeholder="${escapar(p.nombre || `Jugador ${i + 1}`)}" aria-label="Nombre de ${escapar(p.nombre)}" autocomplete="off">
          ${p.debe ? `<button type="button" class="btn btn--primario btn--chico" data-cobrar="${p.id}">Cobrar ${formatoPesos(p.debe)}</button>` : `<span class="cn-persona__ok">${p.toca ? "✓ Pagó" : "No consumió"}</span>`}
          ${p.pagado || n < 2 ? "" : `<button type="button" class="cn-x" data-sacar="${p.id}" aria-label="Sacar a ${escapar(p.nombre)} de la cuenta">✕</button>`}
          <small>Le toca ${formatoPesos(p.toca)}${p.pagado ? ` · pagó ${formatoPesos(p.pagado)}${p.pagado > p.toca ? ` (${formatoPesos(p.pagado - p.toca)} de más)` : ""}` : ""}</small></div>`).join("")}</div>
        <p class="texto-suave cn-ayuda">Tocá 👤 en un consumo para elegir de quién es. Con el nombre puesto, si queda debiendo figura a su nombre en “Deben”.${cuenta.items.some((i) => i.para?.length) ? ` <button type="button" class="enlace-suave" data-igual>Dividir todo en partes iguales</button>` : ""}</p>` : ""}`;
  };

  const htmlPagos = () => (cuenta.pagos.length ? `<h4 class="cn-tit">Cobrado</h4><div class="cob-lista">${cuenta.pagos.map((p) => `<div class="cob-item"><span class="cob-item__txt"><b>${escapar(cuenta.personas.find((x) => x.id === p.persona)?.nombre || p.nombre || "La cuenta")}</b><small>${textoForma(p.forma)}${p.creado_en ? ` · ${momento(p.creado_en)}` : ""}</small></span><span class="cob-item__monto">${formatoPesos(p.monto)}</span><button type="button" class="enlace-suave" data-deshacer="${p.id}">Deshacer</button></div>`).join("")}</div>` : "");

  function pintar() {
    const c = cuenta, n = unidades();
    const enCarrito = conImportes([...carrito].map(([id, x]) => ({ id, producto_id: x.producto.id, nombre: x.producto.nombre, precio: x.producto.precio, promo_cantidad: x.producto.promo_cantidad, promo_precio: x.producto.promo_precio, cantidad: x.cantidad }))).reduce((s, i) => s + i.importe, 0);
    // Qué se tocó y para quién, para revisar antes de anotar.
    const tocado = [...carrito].map(([k, x]) => `<button type="button" class="cn-tocado" data-quitar="${escapar(k)}" aria-label="Sacar ${escapar(x.producto.nombre)}">${x.cantidad} ${escapar(x.producto.nombre)}${x.sabor ? ` ${escapar(x.sabor)}` : ""} <small>${escapar(nombreDe(x.quien))}</small> ✕</button>`).join("");
    const pie = agregando
      ? `${tocado ? `<div class="cn-tocados">${tocado}</div>` : ""}<button type="button" class="btn btn--primario btn--bloque btn--grande" data-anotar ${n ? "" : "disabled"}>${n ? `Anotar ${n} · ${plata(enCarrito)}` : "Tocá lo que consumieron"}</button>
         ${n || c.items.length ? `<button type="button" class="btn btn--fantasma btn--chico btn--bloque" data-volver>${n ? "Borrar lo que toqué" : "Volver a la cuenta"}</button>` : ""}`
      : `<div class="cob-total"><span>Total <b>${formatoPesos(c.total)}</b></span>${c.pagado ? `<span class="ag-plata ag-plata--ok">Cobrado ${formatoPesos(c.pagado)}</span>` : ""}${c.falta ? `<span class="ag-plata ag-plata--cobrar">Falta ${formatoPesos(c.falta)}</span>` : ""}${c.deMas ? `<span class="ag-plata ag-plata--cobrar">Cobraste ${formatoPesos(c.deMas)} de más</span>` : ""}</div>
         ${c.falta ? `<button type="button" class="btn btn--${c.personas.length ? "secundario" : "primario"} btn--bloque" data-cobrar="">Cobrar todo junto · ${formatoPesos(c.falta)}</button>` : ""}`;
    cuerpo.innerHTML = `${agregando ? htmlMenu() : `<div class="cn-items">${c.items.map(htmlItem).join("") || `<p class="texto-suave">Todavía no hay consumos.</p>`}</div>
        <button type="button" class="btn btn--secundario btn--bloque" data-agregar>+ Agregar consumo</button>
        ${c.items.length ? htmlDividir() : ""}${htmlPagos()}
        ${c.nueva ? "" : `<button type="button" class="enlace-suave cn-borrar" data-borrar>Borrar esta cuenta</button>`}`}
      <div class="carga-clases__pie cn-pie">${pie}</div>`;
  }

  function pintarAca() { 
    const fila = () => cuerpo.querySelector(".cn-pide .cn-quienes");
    const arriba = m.nodo.scrollTop, corrida = fila()?.scrollLeft || 0;
    pintar();
    m.nodo.scrollTop = arriba;
    if (fila()) fila().scrollLeft = corrida;
  }
  function tocar({ producto, sabor, cantidad }) {
    const x = { producto, sabor, quien, cantidad: 0 }, k = claveDe(x);
    if (!carrito.has(k)) carrito.set(k, x);
    carrito.get(k).cantidad += cantidad;
    pintarAca();
  }
  /** Alguien que no es del turno: su propia cuenta, así no entra en la división. */
  async function abrirAparte(nombre) {
    const torneo = cuenta.tipo === "torneo" ? { id: cuenta.torneo_id, nombre: cuenta.torneo_nombre } : null;
    const nueva = await cuentaDeHoy(nombre, gente, torneo);
    m.cerrar();
    abrirCuentaConsumo(nueva, alCambiar);
  }

  cuerpo.onclick = async (e) => {
    const b = e.target.closest("button");
    if (!b || ocupado) return;
    const d = b.dataset;
    if (d.mas) {
      tocar({ producto: menu.find((p) => p.id === d.mas), sabor: d.sabor || null, cantidad: Number(d.n) || 1 });
      return;
    }
    if (d.rubro) {
      const fijo = cuerpo.querySelector(".cn-pide");
      m.nodo.scrollBy({ top: cuerpo.querySelector(`[data-de="${d.rubro}"]`).getBoundingClientRect().top - fijo.getBoundingClientRect().bottom, behavior: "smooth" });
      return;
    }
    if ("quien" in d) { quien = d.quien; return pintarAca(); }
    if (d.quitar) { carrito.delete(d.quitar); return pintarAca(); }
    if ("libre" in d) return pedirProducto({ para: nombreDe(quien), alListo: (producto, cantidad) => { if (producto.id && !menu.some((p) => p.id === producto.id)) menu.push(producto); tocar({ producto, sabor: null, cantidad }); } });
    if ("persona" in d) {
      const item = agregando ? null : cuenta.items.find((x) => x.id === itemAbierto);
      return pedirPersona({ gente, cuenta, aparte: abrirAparte, alListo: (nombre) => {
        const { personas, id } = S.conPersona(cuenta, { nombre, celular: S.celularDe(nombre, gente) });
        if (item) return hacer(null, async () => { await S.asignarItem(item.id, [id]); await S.guardarSumados({ ...cuenta, items: cuenta.items.filter((i) => i !== item) }, personas, cuenta.personas); });
        antes ||= cuenta.personas; cuenta = { ...cuenta, personas }; quien = id;
        pintarAca();
      } });
    }
    if ("volver" in d) { carrito.clear(); agregando = !cuenta.items.length; return pintar(); }
    if ("agregar" in d) { agregando = true; quien = ""; pintar(); m.nodo.scrollTop = 0; return; }
    if ("anotar" in d) return hacer(b, async () => { await anotar(); agregando = false; });
    if (d.abrir) { itemAbierto = itemAbierto === d.abrir ? null : d.abrir; return pintar(); }
    if (d.cant) {
      const i = cuenta.items.find((x) => x.id === d.cant);
      if (!Number(d.a) && !(await confirmar(`¿Sacar ${i.nombre} de la cuenta?`, { si: "Sacar" }))) return;
      return hacer(null, () => S.cambiarCantidad(i.id, Number(d.a)));
    }
    if ("para" in d) {
      const i = cuenta.items.find((x) => x.id === itemAbierto), ids = cuenta.personas.map((p) => p.id);
      const antes = (i.para || []).filter((x) => ids.includes(x));
      let para = !d.para ? [] : antes.includes(d.para) ? antes.filter((x) => x !== d.para) : [...antes, d.para];
      if (para.length === ids.length) para = [];
      return hacer(null, () => S.asignarItem(i.id, para));
    }
    if (d.entre) return hacer(null, () => S.dividirEntre(cuenta, Number(d.entre)));
    if (d.sacar) return hacer(null, () => S.guardarPersonas(cuenta, cuenta.personas.filter((p) => p.id !== d.sacar)));
    if ("igual" in d) return hacer(b, () => S.dividirTodoIgual(cuenta));
    if ("cobrar" in d) {
      const p = cuenta.personas.find((x) => x.id === d.cobrar);
      return pedirPago({
        titulo: "Cobrar consumos", quien: p?.nombre || cuenta.nombre || "Toda la cuenta", monto: p ? p.debe : cuenta.falta,
        alCobrar: async (monto, forma) => { cambio = true; await S.cobrar(cuenta, { persona: p?.id || null, nombre: p?.nombre || cuenta.nombre, monto, forma }); await recargar(); },
      });
    }
    if (d.deshacer) {
      if (await confirmar("¿Deshacer este cobro? Vuelve a figurar por cobrar.", { si: "Deshacer" })) hacer(null, () => S.deshacerPago(d.deshacer));
      return;
    }
    if ("borrar" in d) {
      if (!(await confirmar(`¿Borrar la cuenta de ${cuenta.nombre} con todo lo anotado${cuenta.pagado ? `, incluido lo que ya cobraste (${formatoPesos(cuenta.pagado)})` : ""}?`, { si: "Borrar", peligro: true }))) return;
      cambio = true;
      if (await conBoton(b, async () => { await S.borrarCuenta(cuenta); return true; })) { m.cerrar(); toast("Cuenta borrada."); }
    }
  };
  cuerpo.onchange = (e) => {
    const id = e.target.dataset.nombre;
    if (!id) return;
    const nombre = e.target.value.trim(), k = cuenta.personas.findIndex((p) => p.id === id);
    const personas = cuenta.personas.map((p, i) => (i === k ? { ...p, nombre: nombre || `Jugador ${k + 1}`, celular: nombre ? S.celularDe(nombre, gente) : null } : p));
    // Se guarda sin redibujar: se puede seguir escribiendo el siguiente nombre.
    cambio = true;
    cuenta = { ...cuenta, personas };
    S.guardarPersonas(cuenta, personas).catch((err) => toast(mensajeAmigable(err), "error", 5000));
  };

  try {
    menu = await S.listarMenu();
    pintar();
  } catch (e) { return cartelError(cuerpo, e, { titulo: "No se pudo abrir la cantina" }); }
  gente = await S.personasConocidas();
  const lista = m.nodo.querySelector("#cn-gente");
  if (lista) lista.innerHTML = opcionesGente(gente);
}
const opcionesGente = (gente) => gente.map((p) => `<option value="${escapar(p.nombre)}"></option>`).join("");

/** La cuenta de hoy de una persona (suelta o en un torneo); si no tiene, una nueva. */
async function cuentaDeHoy(nombre, gente, torneo) {
  const hoy = S.hoyDeTurnos();
  const ya = (await S.cuentasEntre(hoy, hoy)).find((c) => c.tipo === (torneo ? "torneo" : "persona") && claveJugador(c.nombre) === claveJugador(nombre) && (!torneo || c.torneo_nombre === torneo.nombre));
  return ya || S.cuentaDePersona({ nombre, celular: S.celularDe(nombre, gente), torneo });
}

/** Escribir quién pidió algo. `aparte(nombre)` le abre una cuenta propia. */
function pedirPersona({ gente, cuenta, alListo, aparte }) {
  const m = modal({
    titulo: "¿Quién lo pidió?",
    contenido: `<form class="form"><div class="campo"><label for="cn-pidio">Nombre</label><input id="cn-pidio" list="cn-gente-pidio" required maxlength="80" autocomplete="off" placeholder="Ej. Fede"><datalist id="cn-gente-pidio">${opcionesGente(gente)}</datalist></div>
      <button class="btn btn--primario btn--bloque btn--grande" type="submit">Va a su nombre</button>
      ${cuenta.tipo === "turno" ? `<button class="btn btn--fantasma btn--bloque" type="button" data-aparte>No juega en este turno: abrirle una cuenta aparte</button>` : ""}</form>`,
  });
  const campo = m.nodo.querySelector("#cn-pidio");
  const leer = () => { const n = campo.value.trim(); if (!n) toast("Escribí el nombre.", "error"); return n; };
  campo.focus();
  m.nodo.querySelector("form").onsubmit = (e) => { e.preventDefault(); const n = leer(); if (n) { m.cerrar(); alListo(n); } };
  const b = m.nodo.querySelector("[data-aparte]");
  if (b) b.onclick = () => { const n = leer(); if (n) conBoton(b, async () => { await aparte(n); m.cerrar(); }); };
}

/** Algo que no está en la lista: se escribe el nombre y el precio. Si se quiere, queda guardado para la próxima. */
function pedirProducto({ para, alListo }) {
  const m = modal({
    titulo: "Algo que no está en la lista",
    contenido: `<form class="form"><p class="texto-suave" style="margin:0">👤 Para: <b>${escapar(para)}</b></p>
      <div class="campo"><label for="cn-l-nombre">¿Qué es?</label><input id="cn-l-nombre" required maxlength="60" autocomplete="off" placeholder="Ej. Alfajor de maicena"></div>
      <div class="fila-2"><div class="campo"><label for="cn-l-precio">Precio de cada uno ($)</label><input id="cn-l-precio" inputmode="numeric" required autocomplete="off" placeholder="Ej. 1.500"></div>
        <div class="campo"><label for="cn-l-cant">Cantidad</label><input id="cn-l-cant" type="number" inputmode="numeric" min="1" max="99" value="1" required></div></div>
      <div class="campo"><label for="cn-l-cat">Rubro</label><select id="cn-l-cat">${S.CATEGORIAS.map(([k, t]) => `<option value="${k}" ${k === "comida" ? "selected" : ""}>${t}</option>`).join("")}</select></div>
      <label class="cn-guardar"><input type="checkbox" id="cn-l-guardar"> <span>Guardarlo en la lista de precios <small class="texto-suave">lo van a ver todos en la página de la cantina</small></span></label>
      <button class="btn btn--primario btn--bloque btn--grande" type="submit">Sumar</button></form>`,
  });
  const $m = (s) => m.nodo.querySelector(s), precio = $m("#cn-l-precio");
  const monto = () => Number(precio.value.replace(/\D/g, ""));
  precio.oninput = () => { precio.value = precio.value.replace(/\D/g, "") && monto().toLocaleString("es-AR"); };
  $m("#cn-l-nombre").focus();
  $m("form").onsubmit = (e) => {
    e.preventDefault();
    const nombre = $m("#cn-l-nombre").value.trim(), cantidad = Math.min(99, Math.max(1, Math.round(Number($m("#cn-l-cant").value)) || 1));
    if (!nombre || !precio.value) return toast("Poné qué es y el precio.", "error");
    conBoton(e.submitter || $m("[type=submit]"), async () => {
      let producto = { id: null, nombre, precio: monto(), categoria: $m("#cn-l-cat").value };
      if ($m("#cn-l-guardar").checked) {
        try {
          const nuevo = await S.guardarProducto(producto, await S.listarMenu());
          if (nuevo?.id) producto = nuevo;
        } catch (err) { toast(`Se suma a la cuenta, pero no quedó en la lista de precios: ${mensajeAmigable(err)}`, "error", 7000); }
      }
      m.cerrar();
      alListo(producto, cantidad);
    });
  };
}

/** Pregunta a nombre de quién va. Si esa persona ya tiene una cuenta de hoy, sigue en la misma. */
async function pedirNombre({ titulo, torneos = null, torneo = null, alCambiar }) {
  const m = modal({
    titulo,
    contenido: `<form class="form">
      ${torneos ? `<div class="campo"><label for="cn-torneo">Torneo</label><select id="cn-torneo">${torneos.map((t) => `<option value="${t.id}">${escapar(t.nombre)}</option>`).join("")}<option value="">Otro torneo o evento</option></select></div>
        <div class="campo" id="cn-otro" ${torneos.length ? "hidden" : ""}><label for="cn-evento">Nombre del torneo o evento</label><input id="cn-evento" maxlength="90" autocomplete="off" placeholder="Ej. CPV"></div>` : torneo ? `<p style="margin:0">🏆 <b>${escapar(torneo.nombre)}</b></p>` : ""}
      <div class="campo"><label for="cn-quien">¿A nombre de quién?</label><input id="cn-quien" list="cn-gente-nueva" required autocomplete="off" placeholder="${torneos || torneo ? "Una persona, una pareja o una mesa" : "Apellido y nombre"}"><datalist id="cn-gente-nueva"></datalist></div>
      <button class="btn btn--primario btn--bloque btn--grande" type="submit">Seguir</button></form>`,
  });
  const $m = (s) => m.nodo.querySelector(s);
  let gente = [];
  S.personasConocidas().then((g) => { gente = g; const l = $m("#cn-gente-nueva"); if (l) l.innerHTML = opcionesGente(g); });
  if (torneos) $m("#cn-torneo").onchange = (e) => { $m("#cn-otro").hidden = !!e.target.value; };
  $m("#cn-quien").focus();
  $m("form").onsubmit = (e) => {
    e.preventDefault();
    const nombre = $m("#cn-quien").value.trim();
    if (!nombre) return toast("Poné a nombre de quién va.", "error");
    let cual = torneo;
    if (torneos) {
      const t = torneos.find((x) => x.id === $m("#cn-torneo").value);
      cual = t ? { id: t.id, nombre: t.nombre } : { id: null, nombre: $m("#cn-evento").value.trim() };
      if (!cual.nombre) return toast("Poné el nombre del torneo o evento.", "error");
    }
    conBoton(e.submitter || $m("[type=submit]"), async () => {
      const cuenta = await cuentaDeHoy(nombre, gente, cual);
      m.cerrar();
      abrirCuentaConsumo(cuenta, alCambiar);
    });
  };
}
export const nuevaDePersona = (alCambiar) => pedirNombre({ titulo: "Anotar a una persona", alCambiar });
/** Consumo en un torneo. Sin `torneo`, se elige entre los que no terminaron. */
export async function nuevaEnTorneo({ torneo = null, alCambiar }) {
  if (torneo) return pedirNombre({ titulo: "Consumo en el torneo", torneo, alCambiar });
  const torneos = (await listarTorneos().catch(() => [])).filter((t) => !torneoTerminado(t));
  return pedirNombre({ titulo: "Consumo en un torneo", torneos, alCambiar });
}
