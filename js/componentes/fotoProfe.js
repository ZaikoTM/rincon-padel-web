/**
 * RINCÓN PÁDEL — componentes/fotoProfe.js
 * Foto del profe (solo admin): elegir una imagen, moverla y acercarla dentro del círculo, subirla y guardarla.
 * La usan la página Clases (botón sobre el círculo) y Panel → Clases.
 */
import { recortarFoto } from "./recortarFoto.js";
import { conCarga } from "./cargaSubida.js";
import { guardarProfe } from "../servicios/clases.js";
import { servidor } from "../datos/index.js";

/** Abre el editor circular. Devuelve la foto ya encuadrada (Blob) o null si se cancela. */
export const encuadrarFotoProfe = (archivo) => recortarFoto(archivo, { titulo: "Encuadrá la foto del profe", ancho: 600 });

export const subirFotoProfe = (blob) => conCarga(() => servidor.subirImagen(blob, "profes"), "Subiendo foto…");

/** Elegir → encuadrar → subir → guardar. Devuelve la nueva dirección de la foto o null si se cancela. */
export async function cambiarFotoProfe(profe, archivo) {
  const blob = await encuadrarFotoProfe(archivo);
  if (!blob) return null;
  const foto_url = await subirFotoProfe(blob);
  await guardarProfe({ ...profe, foto_url });
  return foto_url;
}
