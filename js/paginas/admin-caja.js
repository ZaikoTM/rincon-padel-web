/**
 * Panel → Caja (solo admin): cuánto se recaudó en un período (turnos, clases, cantina y artículos) y cuánto gastó cada turno y cada cliente.
 */
import { cajaDe } from "../servicios/caja.js";
import { htmlPeriodo, periodoInicial, tocarPeriodo } from "../componentes/filtroPeriodo.js";
import { nombreMes, rangoDe } from "../padel/periodos.js";
import { etiquetaDia, formatoPesos, hoyAR, minutosAHora } from "../padel/tiempo.js";
import { cargando, escapar } from "../ui.js";
import { cartelError } from "../errores.js";

const st = periodoInicial("dia");
const gasto = { vista: "turno", todos: false };
let pedido = 0;

export async function pestañaCaja(panel) {
  panel.innerHTML = `<section class="cob"><h2 style="margin:0">Caja</h2>
    <p class="texto-suave" style="margin:2px 0 0;font-size:.88rem">Cada turno, clase o consumo cuenta el día en que fue, no el día del pago.</p>
    <div id="cj-filtro"></div><div id="cj-res"></div></section>`;
  const filtro = panel.querySelector("#cj-filtro"), res = panel.querySelector("#cj-res");
  const ver = async () => {
    const n = ++pedido;
    filtro.innerHTML = htmlPeriodo(st);
    cargando(res);
    try {
      const c = await cajaDe(rangoDe(st, hoyAR()));
      if (n !== pedido) return;
      res.innerHTML = pintar(c);
      montarGasto(res.querySelector("#cj-gasto"), c);
    } catch (e) {
      if (n === pedido) cartelError(res, e, { titulo: "No se pudo cargar la caja", reintentar: ver });
    }
  };
  filtro.onclick = (e) => {
    const b = e.target.closest("button");
    if (b && tocarPeriodo(b, st) === "cambio") ver();
  };
  await ver();
}

function pintar(c) {
  const t = c.turnos;
  const fila = (nombre, detalle, x) => `<tr><td>${nombre}<small>${detalle}</small></td><td>${formatoPesos(x.cobrado)}</td><td class="${x.pendiente ? "cj-debe" : ""}">${formatoPesos(x.pendiente)}</td></tr>`;
  const plural = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;
  return `<div class="stats">
      <div class="stat"><div class="stat__valor">${formatoPesos(c.cobrado)}</div><div class="stat__etiqueta">Recaudado</div></div>
      <div class="stat"><div class="stat__valor" style="color:var(--naranja)">${formatoPesos(c.pendiente)}</div><div class="stat__etiqueta">Por cobrar, hasta hoy</div></div>
    </div>
    <div class="cj-grilla">
      <div class="tarjeta"><table class="cj-tabla"><thead><tr><th></th><th>Cobrado</th><th>Por cobrar</th></tr></thead><tbody>
        ${fila("Turnos", plural(t.cantidad, "turno", "turnos"), t)}
        ${fila("Turnos fijos", plural(c.fijos.cantidad, "turno", "turnos"), c.fijos)}
        ${fila("Cantina y artículos", plural(c.cantina.cantidad, "cuenta", "cuentas"), c.cantina)}
        ${fila("Clases", plural(c.clases.cantidad, "cobro anotado", "cobros anotados"), c.clases)}
      </tbody><tfoot>${fila("Total", "", c)}</tfoot></table>
      <p class="cj-nota">Las clases se ven alumno por alumno en <a href="#cobros">Cobro de clases</a> y la cantina, cuenta por cuenta en <a href="#consumos">Consumos</a>. Los turnos fijos se cobran desde la Agenda, cada semana por separado; sin cobrar cuentan desde el 29/12.</p></div>
      <div class="tarjeta"><h3>Turnos por forma de pago</h3>
        ${t.formas.length ? `<div class="lista-datos">${t.formas.map((f) => `<div><span>${f.texto}</span><b>${formatoPesos(f.monto)}</b></div>`).join("")}</div>
        <p class="cj-nota">Son ${formatoPesos(t.senas)} de señas, ${formatoPesos(t.saldos)} de saldos y ${formatoPesos(c.fijos.cobrado)} de turnos fijos. Las señas de la web entran por Mercado Pago.${t.formas.some((f) => f.id === "sin_detallar") ? " “Sin detallar” se completa desde la Agenda, tocando “Saldo cobrado”." : ""}</p>` : `<p class="cj-nota">No hay turnos cobrados en este período.</p>`}</div>
      ${c.clases.formas.length ? `<div class="tarjeta"><h3>Clases por forma de pago</h3>
        <div class="lista-datos">${c.clases.formas.map((f) => `<div><span>${f.texto}</span><b>${formatoPesos(f.monto)}</b></div>`).join("")}</div></div>` : ""}
      ${c.destinos.length ? `<div class="tarjeta"><h3>A quién le transfirieron</h3>
        <div class="lista-datos">${c.destinos.map((d) => `<div><span>${escapar(d.nombre)} <small class="texto-suave">${plural(d.cantidad, "pago", "pagos")}</small></span><b>${formatoPesos(d.monto)}</b></div>`).join("")}</div>
        <p class="cj-nota">Suma turnos, clases y cantina, donde se anotó a quién.</p></div>` : ""}
      ${c.cantina.cantidad ? `<div class="tarjeta"><h3>Cantina y artículos por forma de pago</h3>
        ${c.cantina.formas.length ? `<div class="lista-datos">${c.cantina.formas.map((f) => `<div><span>${f.texto}</span><b>${formatoPesos(f.monto)}</b></div>`).join("")}</div>` : `<p class="cj-nota">Todavía no se cobró nada.</p>`}
        ${c.cantina.categorias.length > 1 ? `<h3 style="margin-top:14px">Vendido por rubro</h3><div class="lista-datos">${c.cantina.categorias.map((k) => `<div><span>${{ bebida: "Bebidas", comida: "Comidas", snack: "Snacks", deporte: "Artículos deportivos" }[k.id]}</span><b>${formatoPesos(k.monto)}</b></div>`).join("")}</div>` : ""}
        <h3 style="margin-top:14px">Lo más vendido</h3><div class="lista-datos">${c.cantina.productos.slice(0, 8).map((p) => `<div><span>${p.cantidad} × ${escapar(p.nombre)}</span><b>${formatoPesos(p.monto)}</b></div>`).join("")}</div></div>` : ""}
    </div>
    <div class="tarjeta" style="margin-top:10px" id="cj-gasto"></div>
    ${c.dias.length > 1 ? desglose(c.dias) : ""}`;
}

/** Cuánto gastó cada turno o cada cliente: cancha + cantina, esté cobrado o no. */
function montarGasto(cont, c) {
  const MAX = 15;
  const pintarGasto = () => {
    const turno = gasto.vista === "turno";
    const filas = turno ? c.porTurno : c.porCliente;
    const chip = (k, t) => `<button type="button" class="rk-chip${k === gasto.vista ? " rk-chip--activa" : ""}" data-gasto="${k}" aria-pressed="${k === gasto.vista}">${t}</button>`;
    const total = (campo) => filas.reduce((s, f) => s + f[campo], 0);
    const quien = (f) => (turno
      ? `${escapar(f.nombre || "Sin nombre")}<small>${etiquetaDia(f.fecha)}${f.hora == null ? "" : ` · ${minutosAHora(f.hora)}`}${f.fijo ? " · fijo" : ""}</small>`
      : `${escapar(f.nombre)}<small>${f.turnos ? `${f.turnos} ${f.turnos === 1 ? "turno" : "turnos"}` : "solo cantina"}</small>`);
    const jugados = c.porTurno.length;
    cont.innerHTML = `<h3 style="margin:0 0 8px">Cuánto gastó cada uno</h3>
      <div class="rk-chips" style="margin-bottom:8px">${chip("turno", "Por turno")}${chip("cliente", "Por cliente")}</div>
      ${filas.length ? `<div class="cj-ancha"><table class="cj-tabla"><thead><tr><th>${turno ? "Turno" : "Cliente"}</th><th>Cancha</th><th>Cantina</th><th>Total</th></tr></thead><tbody>
        ${(gasto.todos ? filas : filas.slice(0, MAX)).map((f) => `<tr><td>${quien(f)}</td><td>${formatoPesos(f.cancha)}</td><td>${formatoPesos(f.cantina)}</td><td><b>${formatoPesos(f.total)}</b></td></tr>`).join("")}
      </tbody><tfoot><tr><td>Total</td><td>${formatoPesos(total("cancha"))}</td><td>${formatoPesos(total("cantina"))}</td><td>${formatoPesos(total("total"))}</td></tr></tfoot></table></div>
      ${filas.length > MAX && !gasto.todos ? `<button type="button" class="btn btn--fantasma btn--chico" data-gasto-todos>Ver los ${filas.length}</button>` : ""}
      <p class="cj-nota">${turno && jugados ? `En promedio, cada turno gasta ${formatoPesos(total("total") / jugados)}. ` : ""}Es lo consumido, esté cobrado o no. En los turnos fijos sin cobrar, la cancha va a su precio o a la tarifa normal.${turno ? "" : " La cantina de un turno figura a nombre de quien reservó."}</p>`
    : `<p class="cj-nota">No hubo turnos ni consumos en este período.</p>`}`;
  };
  cont.onclick = (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    if (b.dataset.gasto) gasto.vista = b.dataset.gasto; else gasto.todos = true;
    pintarGasto();
  };
  pintarGasto();
}

/** Lo recaudado día por día; si son muchos días, mes por mes. */
function desglose(dias) {
  const porMes = dias.length > 31;
  const grupos = new Map();
  for (const d of dias) {
    const k = porMes ? d.dia.slice(0, 7) : d.dia;
    const g = grupos.get(k) || { turnos: 0, clases: 0, cantina: 0 };
    g.turnos += d.turnos; g.clases += d.clases; g.cantina += d.cantina;
    grupos.set(k, g);
  }
  return `<div class="tarjeta cj-ancha" style="margin-top:10px"><table class="cj-tabla"><thead><tr><th>${porMes ? "Mes por mes" : "Día por día"}</th><th>Turnos</th><th>Cantina</th><th>Clases</th><th>Total</th></tr></thead><tbody>
    ${[...grupos].map(([k, g]) => `<tr><td>${escapar(porMes ? nombreMes(k) : etiquetaDia(k))}</td><td>${formatoPesos(g.turnos)}</td><td>${formatoPesos(g.cantina)}</td><td>${formatoPesos(g.clases)}</td><td><b>${formatoPesos(g.turnos + g.clases + g.cantina)}</b></td></tr>`).join("")}
  </tbody></table></div>`;
}
