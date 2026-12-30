/**
 * RINCÓN PÁDEL — servicios/alumnos.js
 * Alumnos y grupos del profe (privado, solo admin): ficha, planes de trabajo,
 * seguimiento semana a semana y evaluación por golpe.
 */
import { repo } from "../datos/index.js";
import { borrarArchivo } from "./fotosPrivadas.js";
import { aISO, hoyAR, sumarDias, diaSemana } from "../padel/tiempo.js";
import { limpiarCierre } from "../padel/ejercicios.js";
import { fechasDeFija, partesClase } from "../padel/clases.js";

export const NIVELES = ["Inicial", "Intermedio", "Avanzado", "Competencia"];
export const GOLPES = [
  ["derecha", "Derecha"], ["reves", "Revés"], ["volea", "Volea"], ["bandeja", "Bandeja"], ["vibora", "Víbora"],
  ["remate", "Remate"], ["saque", "Saque"], ["globo", "Globo"], ["pared", "Salida de pared"], ["tactica", "Táctica y posición"],
];

const txt = (v) => String(v ?? "").trim();
export const nombreAlumno = (a) => `${txt(a?.apellido)} ${txt(a?.nombre)}`.trim();
export const porNombre = (a, b) => nombreAlumno(a).localeCompare(nombreAlumno(b), "es");

/** Lunes (YYYY-MM-DD) de la semana de una fecha. */
export function lunesDe(fecha = hoyAR()) {
  const d = diaSemana(fecha); // 0 domingo
  return sumarDias(fecha, d === 0 ? -6 : 1 - d);
}

/* ---------- Alumnos ---------- */
export const listarAlumnos = async () => (await repo.listar("alumnos")).sort(porNombre);
export async function guardarAlumno(a) {
  if (!txt(a.nombre)) throw new Error("Poné el nombre del alumno.");
  const datos = {
    nombre: txt(a.nombre), apellido: txt(a.apellido), celular: a.celular || null, categoria: a.categoria || null,
    nivel: a.nivel || null, mano: a.mano || null, objetivo: txt(a.objetivo), notas: txt(a.notas), activo: a.activo !== false,
  };
  return a.id ? repo.actualizar("alumnos", a.id, datos) : repo.insertar("alumnos", datos);
}
/** Con el alumno se va también su foto: primero el archivo, para que no quede guardado sin dueño. */
export async function borrarAlumno(a) { await borrarArchivo(a.foto); return repo.borrar("alumnos", a.id); }

/* ---------- Grupos ---------- */
export const listarGrupos = async () => (await repo.listar("alumno_grupos")).sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));
export const listarMiembros = () => repo.listar("alumno_grupo_miembros");
export async function guardarGrupo(g) {
  if (!txt(g.nombre)) throw new Error("Poné el nombre del grupo.");
  const datos = { nombre: txt(g.nombre), descripcion: txt(g.descripcion), nivel: g.nivel || null, activo: g.activo !== false };
  return g.id ? repo.actualizar("alumno_grupos", g.id, datos) : repo.insertar("alumno_grupos", datos);
}
export async function borrarGrupo(g) { await borrarArchivo(g.foto); return repo.borrar("alumno_grupos", g.id); }
export async function sumarAlGrupo(grupoId, alumnoId) {
  const ya = (await listarMiembros()).some((m) => m.grupo_id === grupoId && m.alumno_id === alumnoId);
  if (!ya) await repo.insertarSinLeer("alumno_grupo_miembros", { grupo_id: grupoId, alumno_id: alumnoId });
}
export const quitarDelGrupo = (grupoId, alumnoId) => repo.borrarDonde("alumno_grupo_miembros", { grupo_id: grupoId, alumno_id: alumnoId });

/* ---------- Planes y semanas (de un alumno o de un grupo) ---------- */
// dueno = { alumno_id } o { grupo_id }
const esDe = (dueno) => (x) => (dueno.alumno_id ? x.alumno_id === dueno.alumno_id : x.grupo_id === dueno.grupo_id);
const columnas = (dueno) => ({ alumno_id: dueno.alumno_id || null, grupo_id: dueno.alumno_id ? null : dueno.grupo_id || null });

export async function planesDe(dueno) {
  return (await repo.listar("alumno_planes")).filter(esDe(dueno)).sort((a, b) => (a.estado === b.estado ? (b.desde || "").localeCompare(a.desde || "") : a.estado === "activo" ? -1 : 1));
}
export async function guardarPlan(dueno, p) {
  if (!txt(p.titulo)) throw new Error("Poné un título al plan.");
  const objetivos = (p.objetivos || []).map((o) => ({ texto: txt(o.texto), hecho: !!o.hecho })).filter((o) => o.texto);
  const datos = { ...columnas(dueno), titulo: txt(p.titulo), objetivo: txt(p.objetivo), desde: p.desde || hoyAR(), hasta: p.hasta || null, objetivos, estado: p.estado || "activo" };
  return p.id ? repo.actualizar("alumno_planes", p.id, datos) : repo.insertar("alumno_planes", datos);
}
export const actualizarPlan = (id, cambios) => repo.actualizar("alumno_planes", id, cambios);
export const borrarPlan = (id) => repo.borrar("alumno_planes", id);
/** Próximas clases del plan: en orden y sin fecha. Al darse, pasan a "Semana a semana" y salen de acá. */
export const clasesPrevistas = (p) => (Array.isArray(p?.clases) ? p.clases : []);
/** La lista con una clase nueva (sin posición) o corregida (con posición). */
export function conClasePrevista(clases, c, i = null) {
  const clase = { titulo: txt(c.titulo), trabajar: txt(c.trabajar), ...(txt(c.objetivo) ? { objetivo: txt(c.objetivo) } : {}), ...(txt(c.lograr) ? { lograr: txt(c.lograr) } : {}), ...(c.ejercicios?.length ? { ejercicios: c.ejercicios } : {}) };
  if (!clase.titulo) throw new Error("Poné un título a la clase.");
  return i == null ? [...clases, clase] : clases.map((x, n) => (n === i ? clase : x));
}
export const sinClasePrevista = (clases, i) => clases.filter((_, n) => n !== i);
/** Lo que queda escrito en la semana cuando la clase se da: el título y el detalle. */
export const textoDeClasePrevista = (c) => [txt(c.titulo), txt(c.trabajar), txt(c.objetivo) && `Objetivo: ${txt(c.objetivo)}`, txt(c.lograr) && `Qué queremos lograr: ${txt(c.lograr)}`].filter(Boolean).join("\n");
export const avancePlan = (p) => {
  const obj = p?.objetivos || [];
  return obj.length ? obj.filter((o) => o.hecho).length / obj.length : 0;
};

export async function semanasDe(dueno) {
  return (await repo.listar("alumno_semanas")).filter(esDe(dueno)).sort((a, b) => b.semana.localeCompare(a.semana) || (b.creado_en || "").localeCompare(a.creado_en || ""));
}
export async function guardarSemana(dueno, s) {
  const cierre = limpiarCierre(s.cierre);
  if (!txt(s.trabajar) && !txt(s.hecho) && !s.evaluacion && !cierre && !s.ejercicios?.length) throw new Error("Escribí qué van a trabajar o cómo le fue.");
  const evaluacion = s.evaluacion && Object.keys(s.evaluacion).length ? s.evaluacion : null;
  const datos = { ...columnas(dueno), plan_id: s.plan_id || null, semana: lunesDe(s.semana || hoyAR()), trabajar: txt(s.trabajar), hecho: txt(s.hecho), evaluacion, ...(s.ejercicios ? { ejercicios: s.ejercicios } : {}), ...(cierre || s.cierre ? { cierre } : {}) };
  return s.id ? repo.actualizar("alumno_semanas", s.id, datos) : repo.insertar("alumno_semanas", datos);
}
export const borrarSemana = (id) => repo.borrar("alumno_semanas", id);

/** Progreso por golpe: primera y última evaluación de cada golpe (en orden de semanas). */
export function progresoGolpes(semanas) {
  const orden = [...semanas].filter((s) => s.evaluacion).sort((a, b) => a.semana.localeCompare(b.semana));
  return GOLPES.map(([clave, nombre]) => {
    const vals = orden.filter((s) => s.evaluacion[clave] != null).map((s) => ({ semana: s.semana, valor: Number(s.evaluacion[clave]) }));
    return { clave, nombre, valores: vals, primero: vals[0]?.valor ?? null, ultimo: vals.at(-1)?.valor ?? null };
  }).filter((g) => g.valores.length);
}

/** De quién es una clase fija: el alumno o el grupo con ese nombre (si hay dos iguales, no se adivina). */
export function duenoDeFija(fija, alumnos, grupos) {
  const nombre = partesClase(fija.nombre).alumno.toLowerCase(), es = (x) => String(x || "").trim().toLowerCase() === nombre;
  if (!nombre) return {};
  const as = alumnos.filter((a) => es(nombreAlumno(a))), gs = grupos.filter((g) => es(g.nombre));
  if (as.length === 1) return { alumno_id: as[0].id };
  return !as.length && gs.length === 1 ? { grupo_id: gs[0].id } : {};
}

/** Las clases fijas de un alumno o grupo, una fila por semana con la misma forma que una reserva: el último año y las próximas 4 semanas. */
export function semanasDeFijas(dueno, { fijas, alumnos, grupos }) {
  const hoy = hoyAR();
  return fijas.filter((f) => { const d = duenoDeFija(f, alumnos, grupos); return dueno.alumno_id ? d.alumno_id === dueno.alumno_id : d.grupo_id === dueno.grupo_id && !!d.grupo_id; })
    .flatMap((f) => fechasDeFija(f, [f.desde, sumarDias(hoy, -365)].sort()[1], sumarDias(hoy, 27)).map((o) => ({
      ...dueno, id: `${f.id}:${o.fecha}`, tipo: "clase", nombre: f.nombre, celular: f.celular, inicio: aISO(o.fecha, o.desde), fin: aISO(o.fecha, o.hasta),
      duracion_min: o.hasta - o.desde, estado: o.cancelada ? "cancelada" : "confirmada", fija: { ...o, ref: f },
    })));
}

/** Clases (reservas tipo clase) de un alumno o grupo: pasadas, futuras y canceladas. */
export async function clasesDe(dueno) {
  const lista = await repo.listar("reservas", { eq: { tipo: "clase", ...(dueno.alumno_id ? { alumno_id: dueno.alumno_id } : { grupo_id: dueno.grupo_id }) }, orden: "inicio" });
  return lista.filter((r) => ["confirmada", "jugada", "cancelada"].includes(r.estado));
}
