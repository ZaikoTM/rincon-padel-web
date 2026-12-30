/**
 * RINCÓN PÁDEL — padel/armarClase.js
 * Reglas puras para armar una clase: qué quedó flojo, qué ejercicio conviene en cada parte y cuántos minutos.
 */
import { DIFICULTAD, TIPOS, alcanzan, limpiarElegidos, personas, sobran, tipoDe } from "./ejercicios.js";

export const FLOJO = 5; // de acá para abajo hay que repasarlo
export const MINUTOS = [45, 60, 90, 120];
const ARMADO = {
  45: [["calor", 10], ["golpes", 15], ["jugadas", 10], ["juegos", 10]],
  60: [["calor", 10], ["golpes", 15], ["golpes", 10], ["jugadas", 15], ["juegos", 10]],
  90: [["calor", 10], ["golpes", 20], ["golpes", 15], ["jugadas", 15], ["jugadas", 15], ["juegos", 15]],
  120: [["calor", 15], ["golpes", 20], ["golpes", 20], ["jugadas", 20], ["jugadas", 20], ["juegos", 25]],
};

/** El nivel de un alumno o grupo, dicho como el de los ejercicios. */
export const nivelDe = (n) => ({ Inicial: "Principiante", Intermedio: "Intermedio", Avanzado: "Avanzado", Competencia: "Avanzado" })[n] || "";
/** Un grupo que se llama "Niños…" es de niños. */
export const publicoDe = (nombres) => (nombres.some((n) => /niñ|nene|infantil|escuelita/i.test(n || "")) ? "ninos" : "adultos");

/**
 * Lo que quedó flojo, mirando solo la última vez de cada cosa: si después salió bien, deja de aparecer.
 * `semanas`: las del alumno o del grupo. Primero lo más bajo; lo que no se llegó a hacer, al final.
 */
export function repasar(semanas, biblioteca, hasta = "9999") {
  const orden = [...semanas].filter((s) => s.semana <= hasta).sort((a, b) => a.semana.localeCompare(b.semana) || (a.creado_en || "").localeCompare(b.creado_en || ""));
  const ej = new Map(), golpes = new Map();
  for (const s of orden) {
    for (const e of limpiarElegidos(Array.isArray(s.ejercicios) ? s.ejercicios : [])) {
      if (e.puntaje) ej.set(e.id, { puntaje: e.puntaje, nota: e.nota || "", semana: s.semana });
      else if (e.hecho === false) { if (!(ej.get(e.id)?.puntaje)) ej.set(e.id, { pendiente: true, nota: e.nota || "", semana: s.semana }); }
      else if (e.hecho && ej.get(e.id)?.pendiente) ej.delete(e.id);
    }
    for (const [k, v] of Object.entries(s.evaluacion || {})) if (Number(v)) golpes.set(k, { golpe: k, puntaje: Number(v), semana: s.semana });
  }
  return {
    ejercicios: [...ej].filter(([, x]) => x.pendiente || x.puntaje <= FLOJO).flatMap(([id, x]) => { const ejercicio = biblioteca.find((b) => b.id === id); return ejercicio ? [{ ejercicio, ...x }] : []; }).sort((a, b) => (a.puntaje || 11) - (b.puntaje || 11)),
    golpes: [...golpes.values()].filter((g) => g.puntaje <= FLOJO).sort((a, b) => a.puntaje - b.puntaje),
    mejorar: orden.map((s) => s.cierre?.mejorar).filter(Boolean).at(-1) || "",
  };
}
export const hayQueRepasar = (r) => Boolean(r.ejercicios.length || r.golpes.length || r.mejorar);

/** Los ejercicios que ya hizo en sus dos últimas semanas o que tiene en las próximas clases: conviene variar. */
export function yaVistos(semanas, previstas = []) {
  const ultimas = [...semanas].sort((a, b) => b.semana.localeCompare(a.semana)).slice(0, 2);
  return new Set([...ultimas, ...previstas].flatMap((c) => (Array.isArray(c.ejercicios) ? c.ejercicios : []).filter((e) => e.hecho !== false).map((e) => e.id)));
}

/** Los ejercicios de un tipo, del que más conviene al que menos. Nunca mezcla niños con adultos. Si no alcanzan los alumnos, no se propone; si sobran, va más abajo. `variar`: que no se repita el golpe en la misma clase. */
export function candidatos(biblioteca, tipo, { publico = "", nivel = "", cuantos = 0, golpes = [], repaso = null, vistos = new Set(), extra = () => 0 } = {}, ya = [], variar = true) {
  const n = DIFICULTAD.indexOf(nivel), usados = ya.map((e) => e.golpe).filter(Boolean);
  const puntos = (e) => {
    const lejos = n < 0 || !e.nivel ? 0 : Math.abs(DIFICULTAD.indexOf(e.nivel) - n);
    const flojo = repaso?.ejercicios.some((x) => x.ejercicio.id === e.id), golpeFlojo = repaso?.golpes.some((g) => g.golpe === e.golpe);
    return (golpes.includes(e.golpe) ? 50 : 0) + (flojo ? 40 : vistos.has(e.id) ? -25 : 0) + (golpeFlojo ? 12 : 0) + (e.favorito ? 10 : 0) - lejos * 22 - (sobran(e, cuantos) ? 45 : 0) - (variar && usados.includes(e.golpe) ? 30 : 0) + extra(e);
  };
  return biblioteca.filter((e) => tipoDe(e) === tipo && alcanzan(e, cuantos) && (!publico || !e.publico || e.publico === publico) && !ya.some((x) => x.id === e.id))
    .map((e) => [e, puntos(e)]).sort((a, b) => b[1] - a[1] || a[0].nombre.localeCompare(b[0].nombre, "es")).map(([e]) => e);
}

/** Por qué se propone, en pocas palabras. */
export function motivo(e, { golpes = [], nivel = "", cuantos = 0, repaso = null, nombreGolpe = (k) => k } = {}) {
  if (!alcanzan(e, cuantos)) return `Faltan alumnos: es para ${personas(e).toLowerCase()}`;
  const f = repaso?.ejercicios.find((x) => x.ejercicio.id === e.id);
  if (f) return f.pendiente ? "Quedó sin hacer" : `Quedó flojo: ${f.puntaje}/10`;
  if (e.golpe && golpes.includes(e.golpe)) return `Trabaja ${nombreGolpe(e.golpe).toLowerCase()}`;
  const g = repaso?.golpes.find((x) => x.golpe === e.golpe);
  if (g) return `Refuerza ${nombreGolpe(e.golpe).toLowerCase()}: ${g.puntaje}/10`;
  if (e.favorito) return "Favorito";
  if (nivel && e.nivel && e.nivel !== nivel) return `Es de nivel ${e.nivel.toLowerCase()}`;
  return sobran(e, cuantos) ? "Se turnan" : "";
}

/** Una clase completa: entrada en calor, golpes, jugadas y juegos. `pedido.armado`: otro reparto de minutos; `pedido.extra`: puntos de más o de menos para un ejercicio. `evitar`: los de la propuesta anterior, para que salga otra. */
export function armarClase(biblioteca, minutos, pedido = {}, evitar = []) {
  const ya = [];
  return (pedido.armado?.[minutos] || ARMADO[minutos] || ARMADO[60]).flatMap(([tipo, min]) => {
    const lista = candidatos(biblioteca, tipo, pedido, ya), e = lista.find((x) => !evitar.includes(x.id)) || lista[0];
    if (!e) return [];
    ya.push(e);
    return [{ id: e.id, parte: TIPOS[tipo].nombre, min }];
  });
}
export const totalMin = (lista) => lista.reduce((t, e) => t + (Number(e.min) || 0), 0);
/** Un título para no tener que escribirlo. */
export const tituloClase = (golpes, nombreGolpe) => (golpes.length ? `Clase de ${golpes.map((g) => nombreGolpe(g).toLowerCase()).join(", ").replace(/, ([^,]*)$/, " y $1")}` : "Clase completa");
