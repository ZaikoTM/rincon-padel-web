/**
 * RINCÓN PÁDEL — servicios/fotosPrivadas.js
 * Fotos de alumnos y grupos: PRIVADAS (hay menores). Se guardan en un depósito que solo abre un administrador
 * con la sesión iniciada y se bajan con esa sesión: no tienen dirección web, así que no hay enlace que copiar.
 * No usarlas en tickets, flyers ni en nada que se comparta.
 */
import { repo, servidor } from "../datos/index.js";
import { fotosDeTorneos } from "./club.js";
import { listarFotosClases } from "./fotosClases.js";
import { albumesDeFotos } from "../padel/albumes.js";
import { ALBUMES_ANTERIORES, fotosDeAlbum } from "../albumes-anteriores.js";
import { conCarga } from "../componentes/cargaSubida.js";

const bajadas = new Map(); // ruta → dirección temporal, que solo vale en esta pestaña

export const fotoYaBajada = (ruta) => (typeof bajadas.get(ruta) === "string" ? bajadas.get(ruta) : null);
export async function bajarFoto(ruta) {
  if (!bajadas.has(ruta)) {
    const pedido = servidor.bajarFotoPrivada(ruta).then((blob) => {
      const url = URL.createObjectURL(blob);
      bajadas.set(ruta, url);
      return url;
    });
    pedido.catch(() => bajadas.delete(ruta)); // si falló, se vuelve a intentar la próxima vez
    bajadas.set(ruta, pedido);
  }
  return bajadas.get(ruta);
}
function olvidar(ruta) {
  const url = fotoYaBajada(ruta);
  if (url) URL.revokeObjectURL(url);
  bajadas.delete(ruta);
}

/** Borra el archivo. Si falla se avisa: una foto de un chico no puede quedar guardada sin que nadie lo sepa. */
export async function borrarArchivo(ruta) {
  if (!ruta) return;
  await servidor.borrarFotoPrivada(ruta);
  olvidar(ruta);
}

/** Guarda la foto (ya recortada) de un alumno o grupo y borra la anterior. `tabla`: alumnos | alumno_grupos. */
export function ponerFoto(tabla, fila, blob) {
  return conCarga(async () => {
    const ruta = await servidor.subirFotoPrivada(blob, tabla === "alumnos" ? "alumno" : "grupo");
    // Primero se va la anterior: si algo falla, no queda ninguna foto guardada sin dueño.
    try { await borrarArchivo(fila.foto); await repo.actualizar(tabla, fila.id, { foto: ruta }); } catch (e) {
      await servidor.borrarFotoPrivada(ruta).catch((x) => console.warn("[fotos]", x));
      throw e;
    }
  }, "Guardando foto…");
}

export async function quitarFoto(tabla, fila) {
  await borrarArchivo(fila.foto);
  await repo.actualizar(tabla, fila.id, { foto: null });
}

/** Las fotos que ya están en la web, por álbum: clases, torneos y club. Sin videos. */
export async function albumesDeLaWeb() {
  const [clases, torneos] = await Promise.all([listarFotosClases().catch(() => []), fotosDeTorneos(1000).catch(() => [])]);
  const cargados = albumesDeFotos(torneos.filter((f) => f.tipo === "foto"));
  return [
    { nombre: "Clases", fotos: [{ src: "assets/fotos/clases-profe.webp", chica: "assets/fotos/clases-profe-chica.webp", alt: "El profe con alumnos" }, ...clases.map((f) => ({ src: f.url, alt: f.pie || "Foto de clases" }))] },
    ...cargados,
    ...ALBUMES_ANTERIORES.filter((a) => !cargados.some((c) => c.slug === a.slug)).map((a) => ({ nombre: a.nombre, fecha: a.fecha, portada: a.portada, fotos: fotosDeAlbum(a) })),
  ].filter((a) => a.fotos.length);
}

/** Copia una foto de la web para guardarla aparte. La original queda como está. */
export async function copiarDeLaWeb(src) {
  const r = await fetch(src);
  if (!r.ok) throw new Error("No se pudo abrir esa foto. Probá con otra.");
  return r.blob();
}
