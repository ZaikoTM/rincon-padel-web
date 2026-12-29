/**
 * Cuenta de la cantina: ventana para anotar lo que consumieron, dividirlo y marcar quién pagó.
 */
import * as S from "../servicios/consumos.js";
import { listarInscripcionesAdmin, listarTorneos } from "../servicios/torneos.js";
import { torneoTerminado } from "../padel/vigencia.js";
import { claveJugador } from "../padel/ranking.js";
import { conImportes, esGenerico, masPedidos, quienesPagan } from "../padel/consumos.js";
import { pedirDestino } from "./elegirDestino.js";
import { imagenProducto } from "./iconosCatalogo.js";
import { FORMAS_PAGO, textoForma } from "../padel/pagos.js";
import { etiquetaDia, formatoPesos, minutosAHora } from "../padel/tiempo.js";
import { confirmar, conBoton, escapar, modal, toast } from "../ui.js";
import { cartelError, mensajeAmigable } from "../errores.js";

/** "21/12 22:15" (hora de Argentina). */
export const momento = (iso) => new Date(iso).toLocaleString("es-AR", { timeZone: "America/Argentina/Buenos_Aires", day: "numeric", month: "numeric", hour: "2-digit", minute: "2-digit", hour12: false }).replace(",", "");
const horaDe = (iso) => (iso ? ` <small>${momento(iso).split(" ")[1]}</small>` : "");
const plano = (t) => String(t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
const plata = (n) => (n ? formatoPesos(n) : "Gratis");
export const deDonde = (c) => [c.tipo === "torneo" ? `🏆 ${c.torneo_nombre || "Torneo"}` : c.tipo === "turno" ? `🎾 ${c.clase ? "Clase" : "Turno"}${c.hora == null ? "" : ` ${minutosAHora(c.hora)}`}` : "👤 Suelto", etiquetaDia(c.fecha)].join(" · ");

/** Etiquetas de la cuenta para la Agenda y las listas. Vacío si no consumieron. */
export function resumenConsumo(c) {
  if (!c?.items.length && !c?.pagado) return "";
  return `<span class="ag-plata ${c.falta ? "ag-plata--cobrar" : "ag-plata--ok"}">🍺 ${formatoPesos(c.total)}${c.falta ? ` · falta ${formatoPesos(c.falta)}` : " ✓"}</span>${c.sinSubir ? `<span class="estado estado--sin-subir">⏳ Sin subir</span>` : ""}`;
}

/**
 * Pregunta cuánto y cómo pagó: una sola forma con un toque, o "Combinado" para repartir el monto entre varias.
 * `alCobrar([{ forma, monto, destino }])` guarda; si solo paga una parte, se cambia el monto (salvo que sea `fijo`).
 */
export function pedirPago({ titulo, quien, monto, fijo = false, alCobrar }) {
  const m = modal({
    titulo,
    contenido: `<div class="cobro">
      <p class="cobro__monto"><strong>${formatoPesos(monto)}</strong><span>${escapar(quien)}</span></p>
      ${fijo ? "" : `<div class="campo"><label for="cn-monto">Cuánto paga ahora ($) <small class="texto-suave">si paga solo una parte, cambialo</small></label><input id="cn-monto" inputmode="numeric" autocomplete="off" value="${monto.toLocaleString("es-AR")}"></div>`}
      <p class="cobro__pregunta" id="cn-como">¿Cómo te pagó?</p>
      <div class="cobro__formas" role="group" aria-labelledby="cn-como">${FORMAS_PAGO.map((f) => `<button type="button" class="cobro__forma" data-forma="${f.id}"><span aria-hidden="true">${f.icono}</span>${f.texto}</button>`).join("")}
        <button type="button" class="cobro__forma cobro__forma--mixto" data-mixto aria-expanded="false"><span aria-hidden="true">➗</span>Combinado (dos formas o más)</button></div>
      <form class="form cobro__mixto" hidden>
        <p class="texto-suave">Poné una parte y tocá la otra forma: se completa sola con lo que falta.</p>
        ${FORMAS_PAGO.map((f) => `<div class="campo cobro__fila"><label for="cn-pago-${f.id}">${f.icono} ${f.texto}</label><input id="cn-pago-${f.id}" name="${f.id}" inputmode="numeric" autocomplete="off" placeholder="0"></div>`).join("")}
        <p class="cobro__falta" role="status"></p>
        <button class="btn btn--primario btn--bloque" type="submit">Cobrar</button>
      </form>
    </div>`,
  });
  const $m = (s) => m.nodo.querySelector(s), form = $m("form"), campo = $m("#cn-monto");
  const numero = (i) => Number(i.value.replace(/\D/g, ""));
  const conPuntos = (i) => { i.value = numero(i) ? numero(i).toLocaleString("es-AR") : ""; };
  const pone = () => (fijo ? monto : numero(campo));
  const partes = () => FORMAS_PAGO.map((f) => ({ forma: f.id, monto: numero(form.elements[f.id]) })).filter((p) => p.monto > 0);
  const resto = () => pone() - partes().reduce((s, p) => s + p.monto, 0);
  const revisar = () => {
    const dif = resto();
    $m(".cobro__falta").textContent = dif === 0 ? `✓ Suma justo ${formatoPesos(pone())}.` : dif > 0 ? `Faltan ${formatoPesos(dif)}.` : `Sobran ${formatoPesos(-dif)}.`;
    form.querySelector("[type=submit]").disabled = dif !== 0 || !partes().length;
  };
  let yendo = false;
  async function cobrar(boton, pagos) {
    if (yendo) return;
    if (!pone()) return toast("Poné cuánto paga.", "error");
    if (pone() > monto) return toast(`Lo que falta es ${formatoPesos(monto)}. Poné ese monto o menos.`, "error");
    yendo = true;
    try {
      // Cada forma puede haber ido a la cuenta de una persona distinta.
      const listos = [];
      for (const p of pagos) {
        const destino = await pedirDestino(p.forma);
        if (destino === undefined) return;
        listos.push({ ...p, destino });
      }
      if (await conBoton(boton, async () => { await alCobrar(listos); return true; })) { m.cerrar(); toast("¡Cobrado!"); }
    } finally { yendo = false; }
  }
  m.nodo.querySelectorAll("[data-forma]").forEach((b) => { b.onclick = () => cobrar(b, [{ forma: b.dataset.forma, monto: pone() }]); });
  $m("[data-mixto]").onclick = (e) => {
    form.hidden = !form.hidden;
    e.currentTarget.setAttribute("aria-expanded", String(!form.hidden));
    if (!form.hidden) { form.elements.efectivo.focus(); form.scrollIntoView({ block: "nearest" }); }
  };
  if (campo) campo.oninput = () => { conPuntos(campo); revisar(); };
  form.oninput = (e) => { conPuntos(e.target); revisar(); };
  // Al pasar a la otra forma, se completa con lo que falta (queda seleccionado: si paga con tres, se escribe encima).
  form.addEventListener("focusin", (e) => {
    const i = e.target;
    if (!i.matches("input") || i.value || !partes().length || resto() <= 0) return;
    i.value = resto().toLocaleString("es-AR");
    i.select();
    revisar();
  });
  form.onsubmit = (e) => { e.preventDefault(); cobrar(form.querySelector("[type=submit]"), partes()); };
  revisar();
}

/** Abre la cuenta. Llama a `alCambiar` al cerrar, si algo cambió. */
export async function abrirCuentaConsumo(cuentaInicial, alCambiar = () => {}, { anotar: directo = false } = {}) {
  let cuenta = cuentaInicial, menu = null, gente = [], ocupado = false, cambio = false;
  let agregando = directo || !cuenta.items.length, itemAbierto = null;
  let quien = ""; // id de quien pide lo que se está tocando; vacío = para todos
  let rubro = "top", buscar = "", recientes = [];
  const abiertos = new Set(); // productos con los gustos a la vista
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

  const cuantos = (p, sabor = "") => carrito.get(claveDe({ producto: p, sabor, quien }))?.cantidad || 0;
  const pasos = (p, n, sabor = "") => `<span class="cn-cant">${n ? `<button type="button" data-menos="${p.id}" data-sabor="${escapar(sabor)}" aria-label="Uno menos de ${escapar(sabor || p.nombre)}">−</button><b>${n}</b>` : ""}<button type="button" class="cn-mas" data-mas="${p.id}" data-sabor="${escapar(sabor)}" aria-label="Sumar ${escapar(sabor || p.nombre)}">+</button></span>`;
  function htmlProducto(p) {
    const promo = p.promo_cantidad ? `${p.promo_cantidad} por ${formatoPesos(p.promo_precio)}` : "";
    const nombre = `<b>${escapar(p.nombre).replace(/ (L|ml)$/, "&nbsp;$1")}</b>`;
    if (!p.sabores?.length) {
      const n = cuantos(p);
      return `<div class="cn-prod${n ? " cn-prod--si" : ""}"><button type="button" class="cn-prod__toca" data-mas="${p.id}">${imagenProducto(p, "cn-prod__img")}<span class="cn-prod__txt">${nombre}${p.detalle || promo ? `<span>${escapar(p.detalle || promo)}</span>` : ""}</span></button>
        <div class="cn-prod__pie"><span>${plata(p.precio)}</span>${pasos(p, n)}</div></div>`;
    }
    const n = p.sabores.reduce((t, x) => t + cuantos(p, x), 0), abierto = abiertos.has(p.id) || n > 0;
    return `<div class="cn-prod${n ? " cn-prod--si" : ""}${abierto ? " cn-prod--sabores" : ""}"><button type="button" class="cn-prod__toca" data-gustos="${p.id}" aria-expanded="${abierto}">${imagenProducto(p, "cn-prod__img")}<span class="cn-prod__txt">${nombre}<span>${promo ? `${promo}${abierto ? ", mezclando gustos" : ""}` : ""}</span></span></button>
      ${abierto ? p.sabores.map((x) => `<div class="cn-sabor"><button type="button" class="cn-sabor__uno" data-mas="${p.id}" data-sabor="${escapar(x)}">${escapar(x)}</button>${p.promo_cantidad ? `<button type="button" class="cn-sabor__pack" data-mas="${p.id}" data-sabor="${escapar(x)}" data-n="${p.promo_cantidad}" aria-label="Sumar ${p.promo_cantidad} de ${escapar(x)}">+${p.promo_cantidad}</button>` : ""}${pasos(p, cuantos(p, x), x)}</div>`).join("")
        : `<div class="cn-prod__pie"><span>${plata(p.precio)}</span><span class="cn-elegir">Elegir gusto ▾</span></div>`}</div>`;
  }
  /** Los productos a la vista: lo buscado, lo más pedido o un rubro. Así no hay que recorrer toda la lista. */
  const htmlLista = () => {
    const activos = menu.filter((p) => p.activo !== false), q = plano(buscar);
    const lista = q ? activos.filter((p) => q.split(/\s+/).every((x) => plano(`${p.nombre} ${p.detalle} ${(p.sabores || []).join(" ")}`).includes(x)))
      : rubro === "top" ? masPedidos(activos, recientes) : activos.filter((p) => p.categoria === rubro);
    const otra = q ? `✏️ Anotar “${escapar(buscar.trim())}” a mano` : "✏️ Otra cosa, con precio a mano";
    return `<div class="cn-menu">${lista.map(htmlProducto).join("")}</div><button type="button" class="btn btn--secundario btn--bloque cn-otra" data-libre>${otra}</button>`;
  };
  const htmlMenu = () => {
    const chip = (id, t) => `<button type="button" class="chip-btn" data-quien="${id}" aria-pressed="${id === quien}">${escapar(t)}</button>`;
    const rubros = [["top", "⭐ Más pedido"], ...S.CATEGORIAS.filter(([k]) => menu.some((p) => p.activo !== false && p.categoria === k))];
    const solo = cuenta.tipo !== "turno" && !cuenta.personas.length; // la cuenta es de una sola persona: no hace falta preguntar
    return `<div class="cn-pide">
        <div class="cn-quienes" role="group" aria-label="¿Quién lo pide?"><span class="cn-para">${solo ? "Para" : "Pide"}</span>${chip("", solo && cuenta.nombre ? cuenta.nombre : paraTodos)}${cuenta.personas.map((p) => chip(p.id, p.nombre)).join("")}<button type="button" class="chip-btn" data-persona>+ ${solo ? "Otra persona" : "Nombre"}</button></div>
        <input type="search" class="cn-buscar" placeholder="🔍 Buscar producto…" aria-label="Buscar producto" value="${escapar(buscar)}" autocomplete="off">
        <div class="cn-rubros" role="group" aria-label="Rubro">${rubros.map(([k, t]) => `<button type="button" class="chip-btn" data-rubro="${k}" aria-pressed="${!buscar && k === rubro}">${t.replace("Artículos deportivos", "Artículos")}</button>`).join("")}</div></div>
      <div class="cn-lista">${htmlLista()}</div>`;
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

  const htmlPagos = () => (cuenta.pagos.length ? `<h4 class="cn-tit">Cobrado</h4><div class="cob-lista">${cuenta.pagos.map((p) => `<div class="cob-item"><span class="cob-item__txt"><b>${escapar(cuenta.personas.find((x) => x.id === p.persona)?.nombre || p.nombre || "La cuenta")}</b><small>${textoForma(p.forma)}${p.destino ? ` a ${escapar(p.destino)}` : ""}${p.creado_en ? ` · ${momento(p.creado_en)}` : ""}</small></span><span class="cob-item__monto">${formatoPesos(p.monto)}</span><button type="button" class="enlace-suave" data-deshacer="${p.id}">Deshacer</button></div>`).join("")}</div>` : "");

  function pintar() {
    const c = cuenta, n = unidades();
    const enCarrito = conImportes([...carrito].map(([id, x]) => ({ id, producto_id: x.producto.id, nombre: x.producto.nombre, precio: x.producto.precio, promo_cantidad: x.producto.promo_cantidad, promo_precio: x.producto.promo_precio, cantidad: x.cantidad }))).reduce((s, i) => s + i.importe, 0);
    // Qué se tocó y para quién, para revisar antes de anotar.
    const tocado = [...carrito].map(([k, x]) => `<button type="button" class="cn-tocado" data-quitar="${escapar(k)}" aria-label="Sacar ${escapar(x.producto.nombre)}">${x.cantidad} ${escapar(x.producto.nombre)}${x.sabor ? ` ${escapar(x.sabor)}` : ""} <small>${escapar(nombreDe(x.quien))}</small> ✕</button>`).join("");
    const pie = agregando
      ? `${tocado ? `<div class="cn-tocados">${tocado}</div>` : ""}<div class="cn-listo"><button type="button" class="btn btn--primario btn--grande" data-anotar ${n ? "" : "disabled"}>${n ? `Anotar ${n} · ${plata(enCarrito)}` : "Tocá lo que pidieron"}</button>${n && enCarrito ? `<button type="button" class="btn btn--secundario btn--grande" data-anotar="cobrar">Anotar y cobrar</button>` : ""}</div>
         ${n || c.items.length ? `<button type="button" class="enlace-suave" data-volver>${n ? "Borrar lo que toqué" : "Volver a la cuenta"}</button>` : ""}`
      : `<div class="cob-total"><span>Total <b>${formatoPesos(c.total)}</b></span>${c.pagado ? `<span class="ag-plata ag-plata--ok">Cobrado ${formatoPesos(c.pagado)}</span>` : ""}${c.falta ? `<span class="ag-plata ag-plata--cobrar">Falta ${formatoPesos(c.falta)}</span>` : ""}${c.deMas ? `<span class="ag-plata ag-plata--cobrar">Cobraste ${formatoPesos(c.deMas)} de más</span>` : ""}</div>
         ${c.falta ? `<button type="button" class="btn btn--${c.personas.length ? "secundario" : "primario"} btn--bloque" data-cobrar="">Cobrar todo junto · ${formatoPesos(c.falta)}</button>
           <button type="button" class="btn btn--fantasma btn--bloque" data-despues aria-pressed="${!!c.paga_despues}">${c.paga_despues ? "🕒 Anotado para pagar después ✓" : "🕒 Paga después"}</button>` : ""}`;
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
  const productoDe = (id) => menu.find((p) => p.id === id);
  function tocar({ producto, sabor, cantidad }) {
    const x = { producto, sabor, quien, cantidad: 0 }, k = claveDe(x);
    if (!carrito.has(k)) carrito.set(k, x);
    carrito.get(k).cantidad += cantidad;
    if (carrito.get(k).cantidad <= 0) carrito.delete(k);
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
      tocar({ producto: productoDe(d.mas), sabor: d.sabor || null, cantidad: Number(d.n) || 1 });
      return;
    }
    if (d.rubro) { rubro = d.rubro; buscar = ""; pintar(); m.nodo.scrollTop = 0; return; }
    if (d.gustos) { if (!abiertos.delete(d.gustos)) abiertos.add(d.gustos); return pintarAca(); }
    if (d.menos) return tocar({ producto: productoDe(d.menos), sabor: d.sabor || null, cantidad: -1 });
    if ("quien" in d) { quien = d.quien; return pintarAca(); }
    if (d.quitar) { carrito.delete(d.quitar); return pintarAca(); }
    if ("libre" in d) return pedirProducto({ para: nombreDe(quien), nombre: buscar.trim(), alListo: (producto, cantidad) => { if (producto.id && !menu.some((p) => p.id === producto.id)) menu.push(producto); buscar = ""; tocar({ producto, sabor: null, cantidad }); } });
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
    if ("agregar" in d) { agregando = true; quien = ""; buscar = ""; rubro = "top"; pintar(); m.nodo.scrollTop = 0; return; }
    if ("anotar" in d) {
      const pide = [...new Set([...carrito.values()].map((x) => x.quien))]; // si todo es de una sola persona, se le cobra a ella
      await hacer(b, async () => { await anotar(); agregando = false; });
      if (d.anotar === "cobrar" && !agregando && cuenta.falta) cuerpo.querySelector(`[data-cobrar="${pide.length === 1 ? pide[0] : ""}"]`)?.click();
      return;
    }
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
        alCobrar: async (pagos) => { cambio = true; await S.cobrarVarios(pagos.map((x) => ({ cuenta, persona: p?.id || null, nombre: p?.nombre || cuenta.nombre, ...x }))); await recargar(); },
      });
    }
    if ("despues" in d) return hacer(b, () => S.marcarDespues(cuenta, !cuenta.paga_despues));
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
  cuerpo.oninput = (e) => {
    if (!e.target.matches(".cn-buscar")) return;
    buscar = e.target.value;
    // Se redibuja solo la lista: el cursor sigue en el buscador.
    cuerpo.querySelector(".cn-lista").innerHTML = htmlLista();
    cuerpo.querySelectorAll("[data-rubro]").forEach((b) => b.setAttribute("aria-pressed", !buscar && b.dataset.rubro === rubro));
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
    [menu, recientes] = await Promise.all([S.listarMenu(), S.itemsRecientes()]);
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
function pedirProducto({ para, nombre: inicial = "", alListo }) {
  const m = modal({
    titulo: "Algo que no está en la lista",
    contenido: `<form class="form"><p class="texto-suave" style="margin:0">👤 Para: <b>${escapar(para)}</b></p>
      <div class="campo"><label for="cn-l-nombre">¿Qué es?</label><input id="cn-l-nombre" required maxlength="60" autocomplete="off" placeholder="Ej. Alfajor de maicena" value="${escapar(inicial)}"></div>
      <div class="fila-2"><div class="campo"><label for="cn-l-precio">Precio de cada uno ($)</label><input id="cn-l-precio" inputmode="numeric" required autocomplete="off" placeholder="Ej. 1.500"></div>
        <div class="campo"><label for="cn-l-cant">Cantidad</label><input id="cn-l-cant" type="number" inputmode="numeric" min="1" max="99" value="1" required></div></div>
      <div class="campo"><label for="cn-l-cat">Rubro</label><select id="cn-l-cat">${S.CATEGORIAS.map(([k, t]) => `<option value="${k}" ${k === "comida" ? "selected" : ""}>${t}</option>`).join("")}</select></div>
      <label class="cn-guardar"><input type="checkbox" id="cn-l-guardar"> <span>Guardarlo en la lista de precios <small class="texto-suave">lo van a ver todos en la página de la cantina</small></span></label>
      <button class="btn btn--primario btn--bloque btn--grande" type="submit">Sumar</button></form>`,
  });
  const $m = (s) => m.nodo.querySelector(s), precio = $m("#cn-l-precio");
  const monto = () => Number(precio.value.replace(/\D/g, ""));
  precio.oninput = () => { precio.value = precio.value.replace(/\D/g, "") && monto().toLocaleString("es-AR"); };
  $m(inicial ? "#cn-l-precio" : "#cn-l-nombre").focus();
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
export function nuevaDePersona(alCambiar) {
  const m = modal({
    titulo: "Anotar a una persona",
    contenido: `<form class="form">
      <div class="campo"><label for="cn-quien">¿A nombre de quién?</label><input id="cn-quien" list="cn-gente-nueva" required autocomplete="off" placeholder="Apellido y nombre"><datalist id="cn-gente-nueva"></datalist></div>
      <button class="btn btn--primario btn--bloque btn--grande" type="submit">Seguir</button></form>`,
  });
  const $m = (s) => m.nodo.querySelector(s);
  let gente = [];
  S.personasConocidas().then((g) => { gente = g; const l = $m("#cn-gente-nueva"); if (l) l.innerHTML = opcionesGente(g); });
  $m("#cn-quien").focus();
  $m("form").onsubmit = (e) => {
    e.preventDefault();
    const nombre = $m("#cn-quien").value.trim();
    if (!nombre) return toast("Poné a nombre de quién va.", "error");
    conBoton(e.submitter || $m("[type=submit]"), async () => {
      const cuenta = await cuentaDeHoy(nombre, gente, null);
      m.cerrar();
      abrirCuentaConsumo(cuenta, alCambiar, { anotar: true });
    });
  };
}
/** Alguien compra y paga en el momento: sin nombre, una cuenta por venta. */
export const ventaRapida = (alCambiar) => abrirCuentaConsumo(S.cuentaDePersona({ nombre: "Venta rápida" }), alCambiar);

/**
 * Consumo en un torneo: los inscriptos a la vista, se toca el jugador y se anota. Al cerrar su cuenta se vuelve
 * a la lista, para seguir con el próximo. Sin `torneo`, arranca en el que se está jugando.
 */
export async function nuevaEnTorneo({ torneo = null, alCambiar }) {
  let torneos = [];
  if (!torneo) {
    const hoy = S.hoyDeTurnos();
    torneos = (await listarTorneos().catch(() => [])).filter((t) => !torneoTerminado(t)).sort((a, b) => a.fecha_inicio.localeCompare(b.fecha_inicio));
    torneo = torneos.find((t) => t.fecha_inicio <= hoy) || torneos[0] || null;
  }
  let jugadores = [], cuentas = [], buscar = "", cambio = false, pedido = 0;
  const m = modal({
    titulo: "Consumo en el torneo",
    contenido: `<div class="cn-torneo">
      ${torneos.length ? `<select id="cn-torneo" aria-label="Torneo">${torneos.map((t) => `<option value="${t.id}" ${t.id === torneo?.id ? "selected" : ""}>🏆 ${escapar(t.nombre)}</option>`).join("")}<option value="">Otro torneo o evento…</option></select>` : torneo ? `<p style="margin:0">🏆 <b>${escapar(torneo.nombre)}</b></p>` : ""}
      <input id="cn-evento" maxlength="90" autocomplete="off" placeholder="Nombre del torneo o evento" aria-label="Nombre del torneo o evento" ${torneo ? "hidden" : ""}>
      <input type="search" id="cn-quien" autocomplete="off" placeholder="🔍 Buscar o escribir un nombre…" aria-label="Buscar o escribir un nombre">
      <div class="cn-jugadores" aria-live="polite"></div></div>`,
    alCerrar: () => { if (cambio) alCambiar(); },
  });
  const $m = (s) => m.nodo.querySelector(s);
  const cual = () => torneo || { id: null, nombre: $m("#cn-evento").value.trim() };
  const cuentaDe = (nombre) => cuentas.find((c) => c.tipo === "torneo" && c.torneo_nombre === cual().nombre && claveJugador(c.nombre) === claveJugador(nombre));

  function pintar() {
    const q = plano(buscar), escrito = buscar.trim();
    // Los que ya tienen algo anotado hoy van primero; también los que no están inscriptos.
    const vistos = new Set(jugadores.map((j) => claveJugador(j.nombre)));
    const otros = cuentas.filter((c) => c.tipo === "torneo" && c.torneo_nombre === cual().nombre && !vistos.has(claveJugador(c.nombre))).map((c) => ({ nombre: c.nombre, dato: "" }));
    const lista = [...jugadores, ...otros].map((j) => ({ ...j, cuenta: cuentaDe(j.nombre) }))
      .filter((j) => q.split(/\s+/).every((x) => plano(`${j.nombre} ${j.dato}`).includes(x)))
      .sort((a, b) => !!b.cuenta - !!a.cuenta || a.nombre.localeCompare(b.nombre, "es"));
    const exacto = lista.some((j) => claveJugador(j.nombre) === claveJugador(escrito));
    $m(".cn-jugadores").innerHTML = `${escrito && !exacto ? `<button type="button" class="btn btn--primario btn--bloque" data-jugador="${escapar(escrito)}">Anotar a “${escapar(escrito)}”</button>` : ""}
      ${lista.map((j) => `<button type="button" class="cn-jugador" data-jugador="${escapar(j.nombre)}"><span><b>${escapar(j.nombre)}</b>${j.dato ? `<small>${escapar(j.dato)}</small>` : ""}</span>${j.cuenta?.items.length ? `<span class="ag-plata ${j.cuenta.falta ? "ag-plata--cobrar" : "ag-plata--ok"}">${j.cuenta.falta ? `Debe ${formatoPesos(j.cuenta.falta)}` : `${formatoPesos(j.cuenta.total)} ✓`}</span>` : `<span class="cn-jugador__mas" aria-hidden="true">+</span>`}</button>`).join("")}
      ${lista.length || escrito ? "" : `<p class="texto-suave">Todavía no hay inscriptos cargados. Escribí el nombre arriba.</p>`}`;
  }
  async function cargar() {
    const n = ++pedido, hoy = S.hoyDeTurnos();
    const [insc, cs] = await Promise.all([torneo?.id ? listarInscripcionesAdmin(torneo.id).catch(() => []) : [], S.cuentasEntre(hoy, hoy).catch(() => [])]);
    if (n !== pedido || !m.nodo.isConnected) return;
    const mapa = new Map();
    for (const i of insc) for (const [yo, cel, con] of [[i.jugador1, i.celular1, i.jugador2], [i.jugador2, i.celular2, i.jugador1]]) {
      const k = claveJugador(yo || "");
      if (k && !mapa.has(k)) mapa.set(k, { nombre: yo.trim(), celular: cel || null, dato: [i.categoria, con ? `con ${con.trim()}` : ""].filter(Boolean).join(" · ") });
    }
    jugadores = [...mapa.values()]; cuentas = cs;
    pintar();
  }
  $m("#cn-quien").oninput = (e) => { buscar = e.target.value; pintar(); };
  $m("#cn-evento").onchange = pintar;
  if (torneos.length) $m("#cn-torneo").onchange = (e) => {
    torneo = torneos.find((t) => t.id === e.target.value) || null;
    $m("#cn-evento").hidden = !!torneo;
    if (!torneo) $m("#cn-evento").focus();
    cargar();
  };
  $m(".cn-jugadores").onclick = async (e) => {
    const b = e.target.closest("[data-jugador]");
    if (!b) return;
    if (!cual().nombre) { toast("Poné el nombre del torneo o evento.", "error"); return $m("#cn-evento").focus(); }
    const nombre = b.dataset.jugador, verCuenta = !!e.target.closest(".ag-plata"); // tocar lo que debe abre la cuenta; el resto, a anotar
    await conBoton(b, async () => {
      const gente = jugadores.some((j) => claveJugador(j.nombre) === claveJugador(nombre)) ? jugadores : await S.personasConocidas();
      const cuenta = await cuentaDeHoy(nombre, gente, { id: cual().id, nombre: cual().nombre });
      abrirCuentaConsumo(cuenta, () => { cambio = true; buscar = ""; const q = $m("#cn-quien"); if (q) q.value = ""; if (m.nodo.isConnected) cargar(); else alCambiar(); },
        { anotar: !verCuenta });
    });
  };
  $m(".cn-jugadores").innerHTML = `<p class="texto-suave">Cargando jugadores…</p>`;
  cargar();
}
