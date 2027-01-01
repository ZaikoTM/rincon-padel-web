/**
 * Mis avisos de "Quiero jugar" / "Falta uno" (los de la cuenta), para cerrarlos o borrarlos.
 * Se usa en Inicio y en Mi cuenta. Si no hay ninguno, el lugar queda oculto.
 */
import { listarMisAvisos, borrarAviso, actualizarFaltaUno, esFalta, textoFaltan, textoConseguimos, BUSCA } from "../servicios/disponibles.js";
import { hoyAR, sumarDias, etiquetaDia, minutosAHora } from "../padel/tiempo.js";
import { escapar, conBoton, toast, confirmar } from "../ui.js";

const dia = (f) => (f === hoyAR() ? "Hoy" : f === sumarDias(hoyAR(), 1) ? "Mañana" : etiquetaDia(f, true));
const hora = (m) => minutosAHora(m % 1440);

/** Confirma y borra. Devuelve true si se borró. */
export async function confirmarYBorrar(id, boton) {
  if (!(await confirmar("¿Borrar tu aviso? Ya no te van a ver en la lista.", { si: "Borrar", peligro: true }))) return false;
  let listo = false;
  await conBoton(boton, async () => { await borrarAviso(id); listo = true; toast("Listo, borramos tu aviso."); });
  return listo;
}

/** Uno menos: si ya no falta nadie, el aviso se cierra. Devuelve true si se guardó. */
export async function conseguimosUno(aviso, boton) {
  const quedan = Math.max(0, (Number(aviso.faltan) || 1) - 1);
  let listo = false;
  await conBoton(boton, async () => {
    await actualizarFaltaUno(aviso.id, quedan);
    listo = true;
    toast(quedan ? `Listo: ahora ${textoFaltan(quedan).toLowerCase()}.` : "¡Buenísimo! Cerramos el aviso. A jugar 🎾");
  });
  return listo;
}

const fila = (a) => `<li class="mi-aviso">
  <div class="mi-aviso__txt"><strong>${escapar(dia(a.fecha))} ${esFalta(a) ? `a las ${hora(a.desde)}` : `de ${hora(a.desde)} a ${hora(a.hasta)}`}</strong>
    <small>${a.oculto ? "El club lo ocultó: no se ve en la lista" : escapar(esFalta(a) ? textoFaltan(a.faltan) : BUSCA[a.busca]?.corto || "")}</small></div>
  <div class="mi-aviso__acciones">
    ${esFalta(a) && !a.oculto ? `<button type="button" class="btn btn--primario btn--chico" data-aviso-uno="${a.id}">${textoConseguimos(a.faltan)}</button>` : ""}
    <button type="button" class="btn btn--secundario btn--chico" data-aviso-borrar="${a.id}">🗑️ Borrar</button>
  </div></li>`;

/** Pinta mis avisos en `cont`. `alPintar(cantidad)` avisa cuántos hay. */
export async function montarMisAvisos(cont, { alPintar = () => {} } = {}) {
  const avisos = await listarMisAvisos();
  cont.hidden = !avisos.length;
  cont.innerHTML = avisos.length ? `<div class="mis-avisos">
    <div class="mis-avisos__tit"><strong>🙋 ${avisos.length === 1 ? "Tu aviso para jugar" : "Tus avisos para jugar"}</strong><a href="disponibles.html">Ver la lista →</a></div>
    <ul>${avisos.map(fila).join("")}</ul></div>` : "";
  cont.onclick = async (e) => {
    const b = e.target.closest("[data-aviso-borrar]"), u = e.target.closest("[data-aviso-uno]");
    if (!b && !u) return;
    const listo = b ? await confirmarYBorrar(b.dataset.avisoBorrar, b) : await conseguimosUno(avisos.find((a) => a.id === u.dataset.avisoUno), u);
    if (listo) await montarMisAvisos(cont, { alPintar });
  };
  alPintar(avisos.length);
}
