/**
 * RINCÓN PÁDEL — offline/almacen.js
 * Guarda en el dispositivo (IndexedDB) la copia de los datos del panel y la cola de cambios sin subir.
 *   tablas:    { tabla, filas, desde, en }   copia de cada tabla
 *   consultas: { clave, datos, en }          última respuesta de otras consultas
 *   cola:      un cambio pendiente por fila, en orden (clave autonumérica `n`)
 */
const NOMBRE = "rp-panel";
let abierta = null;

function abrir() {
  abierta ||= new Promise((ok, mal) => {
    const p = indexedDB.open(NOMBRE, 1);
    p.onupgradeneeded = () => {
      p.result.createObjectStore("tablas", { keyPath: "tabla" });
      p.result.createObjectStore("consultas", { keyPath: "clave" });
      p.result.createObjectStore("cola", { keyPath: "n", autoIncrement: true });
    };
    p.onsuccess = () => {
      const db = p.result;
      db.onversionchange = () => { db.close(); abierta = null; };
      db.onclose = () => { abierta = null; };
      ok(db);
    };
    p.onerror = () => mal(p.error);
    p.onblocked = () => mal(new Error("almacén bloqueado"));
  }).catch((e) => { abierta = null; throw e; });
  return abierta;
}

/** Corre `fn(store)` en una transacción y espera a que quede escrita de verdad en el disco. */
async function usar(store, modo, fn) {
  const db = await abrir();
  return new Promise((ok, mal) => {
    const t = db.transaction(store, modo, modo === "readwrite" ? { durability: "strict" } : undefined);
    const pedido = fn(t.objectStore(store));
    t.oncomplete = () => ok(pedido?.result);
    t.onabort = t.onerror = () => mal(t.error || new Error("No se pudo guardar en el dispositivo."));
  });
}

export const leer = (store, clave) => usar(store, "readonly", (s) => s.get(clave));
export const leerTodo = (store) => usar(store, "readonly", (s) => s.getAll());
export const guardar = (store, valor) => usar(store, "readwrite", (s) => s.put(valor));
export const quitar = (store, clave) => usar(store, "readwrite", (s) => s.delete(clave));

/** Lee, cambia y vuelve a guardar un registro sin que otra pestaña se meta en el medio. */
export const modificar = (store, clave, fn) => usar(store, "readwrite", (s) => {
  const p = s.get(clave);
  p.onsuccess = () => { const nuevo = fn(p.result); if (nuevo) s.put(nuevo); };
});

/** Se queda con las `max` consultas más nuevas. */
export async function podarConsultas(max = 60) {
  const todas = await leerTodo("consultas");
  for (const c of todas.sort((a, b) => b.en - a.en).slice(max)) await quitar("consultas", c.clave);
}

/** Al cerrar sesión se borran las copias. La cola no: son cambios que todavía no están en la web. */
export async function borrarCopias() {
  await usar("tablas", "readwrite", (s) => s.clear());
  await usar("consultas", "readwrite", (s) => s.clear());
}
