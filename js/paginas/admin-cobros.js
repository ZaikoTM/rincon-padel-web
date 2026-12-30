/**
 * Panel → Cobro de clases (solo admin): lo cobrado y lo que falta por semana o por mes, alumno por alumno.
 */
import * as S from "../servicios/cobrosClases.js";
import { listarAlumnos, nombreAlumno } from "../servicios/alumnos.js";
import { falto, formasDeCobros, porAlumno, repartoCobro, textoPago, totales, transferidoEnClases } from "../padel/cobrosClases.js";
import { abrirCobroClase, cobrarTodo, escucharCobros, filaCobro } from "../componentes/cobroClase.js";
import { avatarAlumno, pintarFotos } from "../componentes/fotoAlumno.js";
import { SIN_DETALLAR, totalesPorDestino } from "../padel/pagos.js";
import { etiquetaDia, formatoPesos, hoyAR, minutosAHora } from "../padel/tiempo.js";
import { htmlPeriodo, periodoInicial, tocarPeriodo } from "../componentes/filtroPeriodo.js";
import { rangoDe } from "../padel/periodos.js";
import { $, escapar, toast, cargando } from "../ui.js";
import { cartelError } from "../errores.js";

const st = { periodo: periodoInicial("mes"), filtro: "todos", abiertos: new Set() };
let panelRef = null, datos = null, pedido = 0;

const rango = () => rangoDe(st.periodo, hoyAR());

export async function pestañaCobros(panel) {
  panelRef = panel;
  if (!panel.querySelector(".cob")) cargando(panel);
  const r = rango(), n = ++pedido;
  try {
    const [cobros, pendientes, alumnos] = await Promise.all([S.cobrosPeriodo(r), S.cobrosPendientes(), listarAlumnos()]);
    const sinAnotar = await S.clasesSinRegistrar(r.desde, r.hasta, cobros);
    if (n !== pedido || !location.hash.startsWith("#cobros")) return;
    datos = { cobros, pendientes, sinAnotar, nombres: new Map(alumnos.map((a) => [a.id, nombreAlumno(a)])), fichas: new Map(alumnos.map((a) => [a.id, a])) };
  } catch (e) {
    if (n !== pedido) return;
    cartelError(panel, e, { titulo: "No se pudieron cargar los cobros", reintentar: () => pestañaCobros(panel) });
    return;
  }
  pintar(r);
}

function pintar(r) {
  const { cobros, pendientes, sinAnotar, nombres, fichas } = datos;
  const recargar = () => pestañaCobros(panelRef);
  const hoy = hoyAR();
  const t = totales(cobros, hoy);
  const deuda = totales(pendientes, hoy).pendiente;
  const destinos = totalesPorDestino([], transferidoEnClases(cobros));
  const alumnos = porAlumno(cobros, hoy, (id) => nombres.get(id));
  const visibles = alumnos.filter((a) => st.filtro === "todos" || a.pendiente > 0);
  const chip = (k, texto) => `<button type="button" class="rk-chip${k === st.filtro ? " rk-chip--activa" : ""}" data-filtro="${k}" aria-pressed="${k === st.filtro}">${texto}</button>`;
  panelRef.innerHTML = `
    <section class="cob">
      <div class="al-cabecera">
        <div><h2 style="margin:0">Cobro de clases</h2><p class="texto-suave" style="margin:2px 0 0;font-size:.88rem">Cuenta el día de la clase, no el día del pago. Solo lo ves vos.</p></div>
        <div class="al-cabecera__btns"><button type="button" class="btn btn--secundario btn--chico" data-pack-nuevo>+ Pack mensual</button><button type="button" class="btn btn--fantasma btn--chico" id="cb-csv">⬇️ Descargar</button></div>
      </div>
      ${htmlPeriodo(st.periodo)}
      <div class="al-stats">
        <div><b>${formatoPesos(t.cobrado)}</b><span>cobrado</span></div>
        <div><b class="cob-debe">${formatoPesos(t.pendiente)}</b><span>por cobrar</span></div>
        <div><b>${sinAnotar.length}</b><span>clases sin anotar</span></div>
        <div><b class="cob-debe">${formatoPesos(deuda)}</b><span>deuda total al día de hoy</span></div>
      </div>
      ${t.cobrado ? `<div class="tarjeta al-bloque"><div class="al-bloque__tit"><h3>Cómo te pagaron</h3></div>
        <div class="lista-datos">${formasDeCobros(cobros).map((f) => `<div><span>${escapar(f.texto)}</span><b>${formatoPesos(f.monto)}</b></div>`).join("")}</div>
        ${destinos.length ? `<h3 style="margin:14px 0 0">A quién le transfirieron</h3><div class="lista-datos">${destinos.map((d) => `<div><span>${escapar(d.nombre)}</span><b>${formatoPesos(d.monto)}</b></div>`).join("")}</div>` : ""}
        ${cobros.some((c) => repartoCobro(c)[SIN_DETALLAR]) ? `<p class="texto-suave" style="margin:0;font-size:.82rem">"Sin detallar" son cobros sin forma de pago anotada. Tocá "✓ Cobrada" en cada uno para completarla.</p>` : ""}</div>` : ""}
      ${sinAnotar.length ? `<div class="tarjeta al-bloque"><div class="al-bloque__tit"><h3>Clases dadas sin anotar el cobro</h3></div><div class="cob-lista">
        ${sinAnotar.map((c, i) => `<div class="cob-item"><span class="cob-item__txt"><b>${escapar(etiquetaDia(c.fecha))} ${minutosAHora(c.inicio)}</b><small>${escapar(c.nombre)}</small></span><button type="button" class="btn btn--primario btn--chico" data-anotar="${i}">Anotar cobro</button></div>`).join("")}</div></div>` : ""}
      <div class="rk-chips" style="margin:14px 0 10px">${chip("todos", `Todos (${alumnos.length})`)}${chip("deben", `Deben (${alumnos.filter((a) => a.pendiente > 0).length})`)}</div>
      <div class="cob-alumnos">${visibles.map((a) => `<details class="tarjeta cob-alumno" data-clave="${escapar(a.clave)}" ${st.abiertos.has(a.clave) ? "open" : ""}>
        <summary>${avatarAlumno(fichas.get(a.alumno_id), a.nombre, { clase: "al-avatar--chico" })}<span class="cob-item__txt"><b>${escapar(a.nombre)}</b><small>${a.clases} clase${a.clases === 1 ? "" : "s"}</small></span>
          <span class="cob-chips">${a.cobrado ? `<span class="ag-plata ag-plata--ok">Cobrado ${formatoPesos(a.cobrado)}</span>` : ""}${a.pendiente ? `<span class="ag-plata ag-plata--cobrar">Debe ${formatoPesos(a.pendiente)}</span>` : ""}</span></summary>
        <div class="cob-lista">${a.cobros.map((c) => filaCobro(c, a.cobros)).join("")}</div>
        <div class="cob-alumno__pie">${a.cobros.filter((c) => !c.cobrado && c.fecha <= hoy).length > 1 ? `<button type="button" class="btn btn--primario btn--chico" data-cobrar-todo="${escapar(a.clave)}">Cobré todo (${formatoPesos(a.pendiente)})</button>` : ""}${a.alumno_id && nombres.has(a.alumno_id) ? `<a class="enlace-suave" href="#alumnos?alumno=${a.alumno_id}">Ver ficha</a>` : ""}</div>
      </details>`).join("") || `<div class="tarjeta vacio al-vacio"><strong>${alumnos.length ? "Nadie debe clases en este período" : "No hay cobros anotados en este período"}</strong></div>`}</div>
    </section>`;
  pintarFotos(panelRef);
  $("#cb-csv").onclick = () => descargar(r, alumnos);
  panelRef.querySelectorAll(".cob-alumno").forEach((d) => d.addEventListener("toggle", () => (d.open ? st.abiertos.add(d.dataset.clave) : st.abiertos.delete(d.dataset.clave))));
  panelRef.querySelector(".cob").onclick = async (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    const d = b.dataset;
    if (await escucharCobros(b, { cobros, alCambiar: recargar })) return;
    const toque = tocarPeriodo(b, st.periodo);
    if (toque) return toque === "cambio" ? recargar() : undefined;
    if (d.filtro) { st.filtro = d.filtro; return pintar(r); }
    if (d.anotar) return abrirCobroClase(sinAnotar[d.anotar], recargar);
    if (d.cobrarTodo) {
      const a = alumnos.find((x) => x.clave === d.cobrarTodo);
      return cobrarTodo(b, a.cobros.filter((c) => c.fecha <= hoy), recargar, a.nombre);
    }
  };
}

function descargar(r, alumnos) {
  const filas = alumnos.flatMap((a) => a.cobros.map((c) => [c.fecha.split("-").reverse().join("/"), a.nombre, c.tipo, falto(c) ? "" : c.con_pack ? "Incluida en el pack" : c.cobrado ? "Cobrada" : "Sin cobrar", c.monto, c.cobrado && !c.con_pack && !falto(c) ? textoPago(c) || "Sin detallar" : ""]));
  if (!filas.length) return toast("No hay cobros para descargar.", "error");
  // Si un nombre empieza como una fórmula, Excel lo tiene que leer como texto.
  const celda = (v) => { let s = String(v ?? ""); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return /[;"\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  const csv = "\ufeff" + [["Fecha", "Alumno", "Tipo de clase", "Estado", "Monto", "Forma de pago"], ...filas].map((x) => x.map(celda).join(";")).join("\r\n");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  a.download = `rincon-padel-cobros-clases-${r.desde}-a-${r.hasta > hoyAR() ? hoyAR() : r.hasta}.csv`;
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 3000);
}
