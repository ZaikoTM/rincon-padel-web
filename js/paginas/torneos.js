/** Lista de torneos. */
import { montarLayout } from "../nav.js";
import { listarTorneos } from "../servicios/torneos.js";
import { separarTorneos } from "../padel/vigencia.js";
import { tarjetaTorneo } from "../componentes/tarjetaTorneo.js";
import { $, escapar, cargando } from "../ui.js";
import { cartelError } from "../errores.js";

montarLayout();

(async () => {
  const cont = $("#torneos"), hist = $("#torneos-historicos");
  cargando(cont);
  try {
    const { proximos, historicos } = separarTorneos(await listarTorneos());
    cont.innerHTML = proximos.length ? proximos.map(tarjetaTorneo).join("") : `<div class="tarjeta vacio">No hay torneos próximos por ahora. Seguinos en Instagram para enterarte del próximo.</div>`;
    hist.innerHTML = historicos.length ? historicos.map(tarjetaTorneo).join("") : `<div class="vacio">Todavía no hay torneos finalizados.</div>`;
  } catch (e) {
    cartelError(cont, e, { titulo: "No pudimos cargar esta parte", reintentar: () => location.reload() });
  }
})();
