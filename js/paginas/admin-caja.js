/**
 * Panel → Caja (solo admin): cuánto se recaudó en un período, turnos y clases por separado y juntos.
 */
import { cajaDe } from "../servicios/caja.js";
import { htmlPeriodo, periodoInicial, tocarPeriodo } from "../componentes/filtroPeriodo.js";
import { nombreMes, rangoDe } from "../padel/periodos.js";
import { etiquetaDia, formatoPesos, hoyAR } from "../padel/tiempo.js";
import { cargando, escapar } from "../ui.js";
import { cartelError } from "../errores.js";

const st = periodoInicial("dia");
let pedido = 0;

export async function pestañaCaja(panel) {
  panel.innerHTML = `<section class="cob"><h2 style="margin:0">Caja</h2>
    <p class="texto-suave" style="margin:2px 0 0;font-size:.88rem">Cada turno y cada clase cuenta el día en que se juega, no el día del pago.</p>
    <div id="cj-filtro"></div><div id="cj-res"></div></section>`;
  const filtro = panel.querySelector("#cj-filtro"), res = panel.querySelector("#cj-res");
  const ver = async () => {
    const n = ++pedido;
    filtro.innerHTML = htmlPeriodo(st);
    cargando(res);
    try {
      const c = await cajaDe(rangoDe(st, hoyAR()));
      if (n === pedido) res.innerHTML = pintar(c);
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
        ${fila("Clases", plural(c.clases.cantidad, "cobro anotado", "cobros anotados"), c.clases)}
      </tbody><tfoot>${fila("Total", "", c)}</tfoot></table>
      <p class="cj-nota">Las clases se ven alumno por alumno en <a href="#cobros">Cobro de clases</a>. Los turnos fijos no tienen cobro anotado y no suman.</p></div>
      <div class="tarjeta"><h3>Turnos por forma de pago</h3>
        ${t.formas.length ? `<div class="lista-datos">${t.formas.map((f) => `<div><span>${f.texto}</span><b>${formatoPesos(f.monto)}</b></div>`).join("")}</div>
        <p class="cj-nota">Son ${formatoPesos(t.senas)} de señas y ${formatoPesos(t.saldos)} de saldos. Las señas de la web entran por Mercado Pago.${t.formas.some((f) => f.id === "sin_detallar") ? " “Sin detallar” se completa desde la Agenda, tocando “Saldo cobrado”." : ""}</p>` : `<p class="cj-nota">No hay turnos cobrados en este período.</p>`}</div>
    </div>
    ${c.dias.length > 1 ? desglose(c.dias) : ""}`;
}

/** Lo recaudado día por día; si son muchos días, mes por mes. */
function desglose(dias) {
  const porMes = dias.length > 31;
  const grupos = new Map();
  for (const d of dias) {
    const k = porMes ? d.dia.slice(0, 7) : d.dia;
    const g = grupos.get(k) || { turnos: 0, clases: 0 };
    g.turnos += d.turnos; g.clases += d.clases;
    grupos.set(k, g);
  }
  return `<div class="tarjeta" style="margin-top:10px"><table class="cj-tabla"><thead><tr><th>${porMes ? "Mes por mes" : "Día por día"}</th><th>Turnos</th><th>Clases</th><th>Total</th></tr></thead><tbody>
    ${[...grupos].map(([k, g]) => `<tr><td>${escapar(porMes ? nombreMes(k) : etiquetaDia(k))}</td><td>${formatoPesos(g.turnos)}</td><td>${formatoPesos(g.clases)}</td><td><b>${formatoPesos(g.turnos + g.clases)}</b></td></tr>`).join("")}
  </tbody></table></div>`;
}
