/**
 * RINCÓN PÁDEL — datos/index.js
 * Elige el backend: Supabase si está configurado en js/config.js, si no, el modo demo (localStorage).
 */
import { supabaseConfigurado } from "../config.js";
import * as demo from "./demo.js";
import * as real from "./supabase.js";

const backend = supabaseConfigurado() ? real : demo;

// En el panel, offline/sinc.js se pone en el medio (copia local y cola de pendientes). El resto de la web va directo.
export const repoDirecto = backend.repo;
let repoActivo = backend.repo;
export const usarRepo = (r) => { repoActivo = r; };
export const repo = Object.fromEntries(Object.keys(backend.repo).map((k) => [k, (...a) => repoActivo[k](...a)]));
export const authBackend = backend.auth;
// Toda subida de fotos/videos muestra el círculo de carga mientras se sube.
export const servidor = Object.create(backend.servidor, {
  subirImagen: {
    value: async (blob, ...resto) => {
      const { conCarga } = await import("../componentes/cargaSubida.js");
      const texto = blob?.type?.startsWith("video/") ? "Subiendo video…" : "Subiendo foto…";
      return conCarga(() => backend.servidor.subirImagen(blob, ...resto), texto);
    },
  },
});
export const esDemo = !supabaseConfigurado();
