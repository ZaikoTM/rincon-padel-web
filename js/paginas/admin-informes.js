/**
 * Panel → Informes: resumen de un mes (comparado con el anterior), para leer, descargar (CSV) o imprimir/guardar en PDF.
 */
import { cobrosFijosEntre } from "../servicios/cobrosFijos.js";
import { comoTurno } from "../padel/cobrosFijos.js";
import { calcularEstadisticas } from "../servicios/estadisticas.js";
import { repo } from "../datos/index.js";
import { hoyAR, sumarDias, aISO, formatoPesos } from "../padel/tiempo.js";
import { INICIO_COBROS } from "../padel/periodos.js";
import { textoSaldo, formaSena, textoForma } from "../padel/pagos.js";
import { celularLegible } from "../auth.js";
import { escapar, cargando, toast } from "../ui.js";
import { cartelError } from "../errores.js";
import { cuentasEntre } from "../servicios/consumos.js";
import { totalesCantina } from "../padel/consumos.js";

const MESES = ["Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio", "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"];
const DIAS = ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"];
const ESTADO = { confirmada: "Confirmada", jugada: "Jugada", ausente: "No vino", cancelada: "Cancelada", pendiente_pago: "Sin pagar", vencida: "Vencida" };

const pct = (x) => (x == null ? "—" : `${Math.round(x * 100)} %`);
const horas = (h) => `${Math.round(h * 10) / 10} h`.replace(".", ",");
const ultimoDia = (mes) => { const [y, m] = mes.split("-").map(Number); return `${mes}-${String(new Date(Date.UTC(y, m, 0)).getUTCDate()).padStart(2, "0")}`; };
const mesAnterior = (mes) => { const [y, m] = mes.split("-").map(Number); return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, "0")}`; };
const nombreMes = (mes) => { const [y, m] = mes.split("-").map(Number); return `${MESES[m - 1]} ${y}`; };

function delta(act, ant, { dinero = false, porcentaje = false } = {}) {
  if (ant == null || act == null || (ant === 0 && act === 0)) return "";
  if (ant === 0) return `<span class="inf-delta inf-delta--sube">nuevo</span>`;
  const d = porcentaje ? Math.round((act - ant) * 100) : Math.round(((act - ant) / Math.abs(ant)) * 100);
  if (d === 0) return `<span class="inf-delta">= mes anterior</span>`;
  const txt = porcentaje ? `${d > 0 ? "+" : ""}${d} pts` : `${d > 0 ? "+" : ""}${d} %`;
  return `<span class="inf-delta ${d > 0 ? "inf-delta--sube" : "inf-delta--baja"}" title="Mes anterior: ${dinero ? formatoPesos(ant) : porcentaje ? pct(ant) : ant}">${d > 0 ? "▲" : "▼"} ${txt}</span>`;
}

const tarjeta = (titulo, valor, extra = "") => `<div class="inf-kpi"><span class="inf-kpi__t">${titulo}</span><strong>${valor}</strong>${extra}</div>`;

/** Barras horizontales simples: un solo color, valor escrito al lado (no solo color). */
function barras(filas) {
  const max = Math.max(...filas.map((f) => f.valor || 0), 0.0001);
  return `<div class="inf-barras">${filas.map((f) => `
    <div class="inf-barra"><span class="inf-barra__et">${escapar(f.etiqueta)}</span>
      <span class="inf-barra__pista"><i style="width:${Math.max(0, ((f.valor || 0) / max) * 100)}%"></i></span>
      <span class="inf-barra__v">${f.texto}</span></div>`).join("")}</div>`;
}

export async function pestañaInformes(panel) {
  const hoy = hoyAR();
  let mes = hoy.slice(0, 7);
  panel.innerHTML = `
    <section class="seccion informe" style="margin-top:0" id="informe">
      <div class="seccion__titulo"><h2>Informes</h2>
        <div class="informe__acciones">
          <label class="inf-mes"><span class="sr-only">Mes</span><input type="month" id="inf-mes" value="${mes}" max="${hoy.slice(0, 7)}"></label>
          <button class="btn btn--fantasma btn--chico" id="inf-csv" type="button">⬇️ Descargar CSV</button>
          <button class="btn btn--primario btn--chico" id="inf-imprimir" type="button">🖨️ Imprimir / PDF</button>
          <button class="btn btn--fantasma btn--chico" id="inf-respaldo" type="button" title="Todas las tablas del club en un archivo .json">💾 Descargar copia de los datos</button>
        </div></div>
      <p class="texto-suave informe__ayuda" style="margin-top:-6px;font-size:.88rem">Resumen del mes comparado con el anterior. El CSV trae todos los turnos y clases del mes, y los turnos fijos cobrados (se abre con Excel o Google Sheets). Para guardarlo en PDF, tocá Imprimir y elegí "Guardar como PDF".</p>
      <div id="inf-cuerpo"></div>
    </section>`;
  const cuerpo = panel.querySelector("#inf-cuerpo");
  let datos = null;

  async function pintar() {
    cargando(cuerpo, "Armando el informe…", { filas: 4 });
    try {
      const desde = `${mes}-01`;
      const hasta = mes === hoy.slice(0, 7) ? hoy : ultimoDia(mes);
      const ma = mesAnterior(mes);
      const cantinaDe = async (d, h) => totalesCantina(await cuentasEntre(d < INICIO_COBROS ? INICIO_COBROS : d, h));
      const [e, ea, reservas, perfiles, cantina, cantinaAnt, cobrosFijos] = await Promise.all([
        calcularEstadisticas(desde, hasta),
        calcularEstadisticas(`${ma}-01`, ultimoDia(ma)),
        repo.listar("reservas", { gte: { inicio: aISO(desde, 0) }, lt: { inicio: aISO(sumarDias(hasta, 1), 180) }, orden: "inicio" }),
        repo.listar("perfiles").catch(() => []),
        cantinaDe(desde, hasta),
        cantinaDe(`${ma}-01`, ultimoDia(ma)),
        cobrosFijosEntre(desde, hasta),
      ]);
      const nuevos = (lista, d, h) => lista.filter((p) => p.creado_en && p.creado_en >= aISO(d, 0) && p.creado_en < aISO(sumarDias(h, 1), 0)).length;
      const nuevosMes = nuevos(perfiles, desde, hasta), nuevosAnt = nuevos(perfiles, `${ma}-01`, ultimoDia(ma));
      datos = { reservas, cobrosFijos };
      const parcial = mes === hoy.slice(0, 7);
      const dSemana = [1, 2, 3, 4, 5, 6, 0].map((d) => ({ etiqueta: DIAS[d], valor: e.porDiaSemana[d] || 0, texto: pct(e.porDiaSemana[d]) }));
      const torneosCobrado = e.torneos.reduce((s, t) => s + t.recaudado, 0);
      cuerpo.innerHTML = `
        <h3 class="inf-titulo">${escapar(nombreMes(mes))}${parcial ? ` <small class="texto-suave">(hasta hoy, ${e.dias} días)</small>` : ""}</h3>
        <div class="inf-kpis">
          ${tarjeta("Cobrado de turnos", formatoPesos(e.ingresos.cobrado), delta(e.ingresos.cobrado, ea.ingresos.cobrado, { dinero: true }))}
          ${tarjeta("Cobrado de cantina", formatoPesos(cantina.cobrado), delta(cantina.cobrado, cantinaAnt.cobrado, { dinero: true }))}
          ${tarjeta("Ocupación de la cancha", pct(e.ocupacion), delta(e.ocupacion, ea.ocupacion, { porcentaje: true }))}
          ${tarjeta("Turnos jugados", String(e.turnos.cantidad - e.turnos.ausentes), delta(e.turnos.cantidad - e.turnos.ausentes, ea.turnos.cantidad - ea.turnos.ausentes))}
          ${tarjeta("Horas de cancha ocupada", horas(e.horasOcupadas), delta(e.horasOcupadas, ea.horasOcupadas))}
          ${tarjeta("Clases", String(e.clases.cantidad), delta(e.clases.cantidad, ea.clases.cantidad))}
          ${tarjeta("Cuentas nuevas", String(nuevosMes), delta(nuevosMes, nuevosAnt))}
        </div>

        <div class="inf-grilla">
          <div class="tarjeta inf-bloque"><h4>Plata</h4>
            <table class="inf-tabla"><tbody>
              <tr><td>Señas cobradas</td><td>${formatoPesos(e.ingresos.senas)}</td></tr>
              <tr><td>Saldos cobrados en cancha</td><td>${formatoPesos(e.ingresos.saldos)}</td></tr>
              <tr><td>Turnos fijos cobrados</td><td>${formatoPesos(e.ingresos.fijos)}</td></tr>
              <tr class="inf-tabla__total"><td>Total cobrado de turnos</td><td>${formatoPesos(e.ingresos.cobrado)}</td></tr>
              ${e.ingresos.formas.map((f) => `<tr class="inf-tabla__detalle"><td>${f.texto}</td><td>${formatoPesos(f.monto)}</td></tr>`).join("")}
              <tr><td>Turnos sin marcar como cobrados</td><td class="inf-alerta">${formatoPesos(e.ingresos.pendiente)}</td></tr>
              <tr><td>Valor de los turnos fijos (${e.ingresos.fijosCantidad})</td><td>${formatoPesos(e.ingresos.fijosEstimado)}</td></tr>
              ${e.torneos.length ? `<tr><td>Inscripciones de torneos confirmadas</td><td>${formatoPesos(torneosCobrado)}</td></tr>` : ""}
              <tr class="inf-tabla__total"><td>Cantina cobrada</td><td>${formatoPesos(cantina.cobrado)}</td></tr>
              ${cantina.formas.map((f) => `<tr class="inf-tabla__detalle"><td>${f.texto}</td><td>${formatoPesos(f.monto)}</td></tr>`).join("")}
              <tr><td>Cantina sin cobrar</td><td class="inf-alerta">${formatoPesos(cantina.pendiente)}</td></tr>
            </tbody></table>
            <p class="texto-suave inf-nota">${desde < INICIO_COBROS ? "La plata cuenta desde el 21/12/2026. " : ""}Lo cobrado de clases se ve en Caja y en Cobro de clases.</p>
          </div>
          <div class="tarjeta inf-bloque"><h4>Turnos</h4>
            <table class="inf-tabla"><tbody>
              <tr><td>Reservados por la web</td><td>${e.turnos.web}</td></tr>
              <tr><td>Agendados desde el Panel</td><td>${e.turnos.manual}</td></tr>
              <tr><td>No vinieron</td><td>${e.turnos.ausentes}</td></tr>
              <tr><td>Cancelados</td><td>${e.turnos.canceladas}</td></tr>
              <tr><td>Días de lluvia</td><td>${e.cancelaciones.diasLluvia.length}</td></tr>
              <tr><td>Suspendidos por lluvia</td><td>${e.cancelaciones.porLluvia}</td></tr>
              <tr><td>Con aviso de que no venían (otros motivos)</td><td>${e.cancelaciones.otros}</td></tr>
              <tr><td>Horas de turnos fijos</td><td>${horas(e.porTipo.fijos)}</td></tr>
              <tr><td>Horas de clases</td><td>${horas(e.porTipo.clases)}</td></tr>
              <tr><td>Horas bloqueadas (torneos, eventos)</td><td>${horas(e.porTipo.bloqueos)}</td></tr>
            </tbody></table>
          </div>
        </div>

        <div class="tarjeta inf-bloque"><h4>Ocupación por día de la semana</h4>${barras(dSemana)}</div>

        <div class="inf-grilla">
          <div class="tarjeta inf-bloque"><h4>Clientes que más jugaron</h4>
            ${e.frecuentes.length ? `<table class="inf-tabla"><thead><tr><th>Jugador</th><th>Turnos</th><th>Total</th></tr></thead><tbody>
              ${e.frecuentes.map((c) => `<tr><td>${escapar(c.nombre || "—")}${c.fijo ? ' <span class="chip chip--mini">fijo</span>' : ""}</td><td>${c.veces}</td><td>${formatoPesos(c.monto)}</td></tr>`).join("")}
            </tbody></table>` : `<p class="texto-suave">Sin turnos este mes.</p>`}
          </div>
          <div class="tarjeta inf-bloque"><h4>Torneos</h4>
            ${e.torneos.length ? `<table class="inf-tabla"><thead><tr><th>Torneo</th><th>Parejas</th><th>Confirmadas</th><th>Cobrado</th></tr></thead><tbody>
              ${e.torneos.map((t) => `<tr><td>${escapar(t.nombre)}</td><td>${t.parejas}</td><td>${t.confirmadas}</td><td>${formatoPesos(t.recaudado)}</td></tr>`).join("")}
            </tbody></table>` : `<p class="texto-suave">No hubo torneos este mes.</p>`}
          </div>
        </div>
        ${cantina.productos.length ? `<div class="tarjeta inf-bloque"><h4>Lo más vendido en la cantina</h4><table class="inf-tabla"><thead><tr><th>Producto</th><th>Cantidad</th><th>Total</th></tr></thead><tbody>
          ${cantina.productos.slice(0, 12).map((p) => `<tr><td>${escapar(p.nombre)}</td><td>${p.cantidad}</td><td>${formatoPesos(p.monto)}</td></tr>`).join("")}</tbody></table></div>` : ""}
        <p class="texto-suave inf-nota">Generado el ${new Date().toLocaleString("es-AR", { timeZone: "America/Argentina/Buenos_Aires" })} · Rincón Pádel</p>`;
    } catch (err) {
      cartelError(cuerpo, err, { titulo: "No pudimos armar el informe", reintentar: pintar });
    }
  }

  panel.querySelector("#inf-mes").onchange = (ev) => { if (ev.target.value) { mes = ev.target.value; pintar(); } };
  panel.querySelector("#inf-imprimir").onclick = () => {
    document.body.classList.add("imprimiendo-informe");
    const fin = () => { document.body.classList.remove("imprimiendo-informe"); window.removeEventListener("afterprint", fin); };
    window.addEventListener("afterprint", fin);
    window.print();
    setTimeout(fin, 1500);
  };
  panel.querySelector("#inf-respaldo").onclick = (e) => descargarRespaldo(e.currentTarget);
  panel.querySelector("#inf-csv").onclick = () => {
    if (!datos) return;
    const cols = ["Fecha", "Hora", "Duración (min)", "Tipo", "Nombre", "Celular", "Estado", "Canal", "Precio", "Seña", "Seña pagada", "Saldo cobrado", "Forma de pago de la seña", "Forma de pago del saldo"];
    const fechaHora = (iso) => {
      const d = new Date(iso);
      return [d.toLocaleDateString("es-AR", { timeZone: "America/Argentina/Buenos_Aires" }), d.toLocaleTimeString("es-AR", { timeZone: "America/Argentina/Buenos_Aires", hour: "2-digit", minute: "2-digit", hour12: false })];
    };
    const filas = datos.reservas.map((r) => [
      ...fechaHora(r.inicio), r.duracion_min, r.tipo === "clase" ? "Clase" : "Turno", r.nombre || "", r.celular ? celularLegible(r.celular) : "",
      ESTADO[r.estado] || r.estado, r.canal === "admin" ? "Panel" : "Web", r.precio_total ?? "", r.sena ?? "", r.sena_pagada ? "Sí" : "No", r.saldo_cobrado ? "Sí" : "No",
      r.sena_pagada && r.tipo !== "clase" ? textoForma(formaSena(r)) : "", r.saldo_cobrado && r.tipo !== "clase" ? textoSaldo(r) || "Sin detallar" : "",
    ]);
    for (const c of datos.cobrosFijos) filas.push([
      ...fechaHora(aISO(c.fecha, c.hora || 0)), c.duracion_min, "Turno fijo", c.nombre, "", "Cobrado", "Panel", c.monto, "", "No", "Sí", "", textoSaldo(comoTurno(c)) || "Sin detallar",
    ]);
    const celda = (v) => { const s = String(v ?? ""); return /[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
    const csv = "\ufeff" + [cols, ...filas].map((f) => f.map(celda).join(";")).join("\r\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    a.download = `rincon-padel-turnos-${mes}.csv`;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 3000);
    toast(`Descargado: ${filas.length} turnos y clases de ${nombreMes(mes)}.`);
  };
  pintar();
}

/* ---------- Copia manual de todos los datos (además de la automática diaria de GitHub) ---------- */
const TABLAS_RESPALDO = ["config_club", "tarifas", "encargados", "reservas", "turnos_fijos", "bloqueos", "torneos", "categorias", "inscripciones", "zonas", "partidos",
  "jugadores", "perfiles", "profesores", "horarios_clase", "precios_clases", "fotos_clases", "alumnos", "alumno_grupos", "alumno_grupo_miembros", "alumno_planes", "alumno_semanas", "ejercicios", "videos_profes", "clases_guardadas", "clase_cobros",
  "cantina_productos", "consumos", "consumo_items", "consumo_pagos", "cancelaciones", "fijo_cobros",
  "consultas", "alertas_turno", "avisos", "publicaciones", "resenas", "disponibles", "inscripcion_pagos", "inscripcion_bajas", "espera_torneo"];

async function descargarRespaldo(boton) {
  const original = boton.textContent;
  boton.disabled = true;
  const copia = { club: "Rincón Pádel", creado: new Date().toISOString(), tablas: {}, errores: {} };
  try {
    for (const [i, t] of TABLAS_RESPALDO.entries()) {
      boton.textContent = `Copiando ${i + 1}/${TABLAS_RESPALDO.length}…`;
      try { copia.tablas[t] = await repo.listar(t, {}); } catch (e) { copia.errores[t] = e.message || String(e); }
    }
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([JSON.stringify(copia, null, 1)], { type: "application/json" }));
    a.download = `rincon-padel-copia-${hoyAR()}.json`;
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    const total = Object.values(copia.tablas).reduce((s, l) => s + l.length, 0);
    toast(`Copia descargada: ${total} registros. Guardala en un lugar privado (tiene celulares).`);
  } catch (e) {
    toast(e.message || "No se pudo hacer la copia.", "error");
  } finally {
    boton.disabled = false; boton.textContent = original;
  }
}
