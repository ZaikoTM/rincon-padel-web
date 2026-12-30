/** Lista de torneos. */
import { htmlSinTorneos } from "../componentes/sinTorneos.js";
import { montarLayout } from "../nav.js";
import { listarTorneos } from "../servicios/torneos.js";
import { separarTorneos } from "../padel/vigencia.js";
import { tarjetaTorneo } from "../componentes/tarjetaTorneo.js";
import { montarEventosDeCancha } from "../componentes/proximosEventos.js";
import { $, escapar, cargando } from "../ui.js";
import { cartelError } from "../errores.js";

montarLayout();

(async () => {
  const cont = $("#torneos"), hist = $("#torneos-historicos");
  cargando(cont);
  try {
    const [torneos, eventos] = await Promise.all([listarTorneos(), montarEventosDeCancha($("#eventos-cancha"))]);
    const { proximos, historicos } = separarTorneos(torneos);
    cont.innerHTML = proximos.length ? proximos.map(tarjetaTorneo).join("") : eventos ? "" : htmlSinTorneos("No hay torneos próximos por ahora. Seguinos en Instagram para enterarte del próximo.");
    hist.innerHTML = historicos.length ? historicos.map(tarjetaTorneo).join("") : `<div class="vacio">Todavía no hay torneos finalizados.</div>`;
  } catch (e) {
    cartelError(cont, e, { titulo: "No pudimos cargar esta parte", reintentar: () => location.reload() });
  }
})();
