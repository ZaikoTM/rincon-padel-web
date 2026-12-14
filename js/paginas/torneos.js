/** Lista de torneos. */
import { montarLayout } from "../nav.js";
import { listarTorneos } from "../servicios/torneos.js";
import { tarjetaTorneo } from "../componentes/tarjetaTorneo.js";
import { $, escapar, cargando } from "../ui.js";
import { cartelError } from "../errores.js";

montarLayout();

(async () => {
  const cont = $("#torneos"), hist = $("#torneos-historicos");
  cargando(cont);
  try {
    const todos = await listarTorneos();
    const activos = todos.filter((t) => t.estado !== "finalizado");
    const finalizados = todos.filter((t) => t.estado === "finalizado").reverse();
    cont.innerHTML = activos.length ? activos.map(tarjetaTorneo).join("") : `<div class="tarjeta vacio">No hay torneos abiertos por ahora. Seguinos en Instagram para enterarte del próximo.</div>`;
    hist.innerHTML = finalizados.length ? finalizados.map(tarjetaTorneo).join("") : `<div class="vacio">Todavía no hay torneos finalizados.</div>`;
  } catch (e) {
    cartelError(cont, e, { titulo: "No pudimos cargar esta parte", reintentar: () => location.reload() });
  }
})();
