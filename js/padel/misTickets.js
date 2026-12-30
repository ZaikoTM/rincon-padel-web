/**
 * Nombre de las reservas hechas en este dispositivo, para el ticket.
 * La base no lo entrega a quien solo tiene el enlace (es un dato personal), así que lo guarda el navegador de quien reservó.
 */
const CLAVE = "rp-mis-tickets", MAXIMO = 20;
const leer = () => { try { return JSON.parse(localStorage.getItem(CLAVE)) || []; } catch { return []; } };

export function guardarMiTicket(id, nombre) {
  if (!id || !nombre) return;
  try { localStorage.setItem(CLAVE, JSON.stringify([{ id, nombre }, ...leer().filter((t) => t.id !== id)].slice(0, MAXIMO))); } catch { /* sin espacio o modo privado: el ticket sale sin nombre */ }
}
export const conMiNombre = (r) => (r && !r.nombre ? { ...r, nombre: leer().find((t) => t.id === r.id)?.nombre || "" } : r);
