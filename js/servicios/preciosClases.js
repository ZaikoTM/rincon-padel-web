/** Precios de las clases (tabla precios_clases). Los edita el admin en Panel → Clases. */
import { repo, esDemo } from "../datos/index.js";

const TABLA = "precios_clases";
export const GRUPOS = { adultos: "Adultos", ninos: "Niños" };

/** Valores iniciales (los mismos que carga la migración). Solo se usan en modo demo. */
const INICIALES = [
  { grupo: "adultos", nombre: "Individual", precio: 15000, unidad: "por clase", orden: 1 },
  { grupo: "adultos", nombre: "2 personas", precio: 12000, unidad: "c/u por clase", orden: 2 },
  { grupo: "adultos", nombre: "3 personas", precio: 8000, unidad: "c/u por clase", orden: 3 },
  { grupo: "ninos", nombre: "Clase", precio: 7500, unidad: "por clase", orden: 4 },
  { grupo: "ninos", nombre: "Pack mensual", precio: 50000, unidad: "por mes", detalle: "8 clases en el mes garantizadas", orden: 5 },
];

const normalizar = (p) => ({ ...p, precio: Number(p.precio) || 0, orden: Number(p.orden) || 0, activo: p.activo !== false });

export async function listarPreciosClases({ todos = false } = {}) {
  let lista = await repo.listar(TABLA, { orden: "orden" });
  if (esDemo && !lista.length && !localStorage.getItem("rp-precios-clases-sembrado")) {
    for (const p of INICIALES) await repo.insertar(TABLA, { detalle: null, activo: true, ...p });
    localStorage.setItem("rp-precios-clases-sembrado", "1");
    lista = await repo.listar(TABLA, { orden: "orden" });
  }
  return lista.map(normalizar).filter((p) => todos || p.activo).sort((a, b) => a.orden - b.orden);
}

function limpiar(d) {
  return {
    grupo: d.grupo === "ninos" ? "ninos" : "adultos",
    nombre: String(d.nombre || "").trim().slice(0, 60),
    precio: Math.max(0, Math.round(Number(String(d.precio).replace(/[^\d]/g, "")) || 0)),
    unidad: String(d.unidad || "").trim().slice(0, 40) || null,
    detalle: String(d.detalle || "").trim().slice(0, 120) || null,
  };
}

export async function guardarPrecioClase(d, id) {
  const datos = limpiar(d);
  if (!datos.nombre) throw new Error("Poné un nombre (por ejemplo: Individual).");
  if (id) return repo.actualizar(TABLA, id, datos);
  const lista = await listarPreciosClases({ todos: true });
  return repo.insertar(TABLA, { ...datos, activo: true, orden: lista.reduce((m, p) => Math.max(m, p.orden), 0) + 1 });
}

export const actualizarPrecioClase = (id, cambios) => repo.actualizar(TABLA, id, cambios);
export const borrarPrecioClase = (id) => repo.borrar(TABLA, id);

export async function moverPrecioClase(id, dir) {
  const lista = await listarPreciosClases({ todos: true });
  const i = lista.findIndex((p) => p.id === id), j = i + dir;
  if (i < 0 || j < 0 || j >= lista.length) return;
  [lista[i], lista[j]] = [lista[j], lista[i]];
  await Promise.all(lista.map((p, k) => (p.orden === k + 1 ? null : repo.actualizar(TABLA, p.id, { orden: k + 1 }))));
}
