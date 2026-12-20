/**
 * Cargar un resultado tocando botones (sin escribir "4-2 3-4 7-5").
 * Arriba se elige el formato de ESTE partido (sets a 4 o 6 games; si quedan 1 a 1: tie-break a 7,
 * súper tie-break a 10 o tercer set). Arranca con el formato del torneo o el que ya tenía el partido.
 * Marcador con las dos parejas; abajo, los resultados posibles del set que toca,
 * agrupados por quién lo ganó ("Gana Fernández – Fernández: 4-0 4-1 4-2 4-3").
 * Devuelve { texto, formato } o null si se cancela.
 */
import { formatoPartido, claveFormato, GAMES_POR_SET, DESEMPATES, validarSets, setValidoEnFormato, detectarFormato, ganador, resultadoTexto } from "../padel/resultados.js";
import { modal, escapar } from "../ui.js";

/** Resultados posibles de un set desde el lado del ganador: [[4,0],[4,1]…]. */
export function opcionesSet(formato, esDesempate) {
  const f = formatoPartido(formato);
  if (esDesempate && !f.tercerSet) {
    const d = f.desempate;
    const l = [];
    for (let b = 0; b <= d - 2; b++) l.push([d, b]);
    l.push([d + 1, d - 1], [d + 2, d]);
    return l;
  }
  const g = f.games;
  if (g === 4) return [[4, 0], [4, 1], [4, 2], [4, 3]];
  const l = [];
  for (let b = 0; b <= g - 2; b++) l.push([g, b]);
  l.push([g + 1, g - 1], [g + 1, g]);
  return l;
}

const apellidos = (nombre) => String(nombre || "").split("/").map((j) => j.trim().split(/\s+/)[0]).filter(Boolean).join(" – ") || nombre;
const leerTexto = (txt) => String(txt || "").trim().split(/[\s,;/]+/).filter(Boolean).map((p) => p.split("-").map(Number)).filter((x) => x.length === 2 && x.every(Number.isFinite));

export function elegirResultado({ formato: formatoInicial = "tradicional", nombre1, nombre2, sets: iniciales = null, titulo = "Cargar resultado" } = {}) {
  const corto = [apellidos(nombre1), apellidos(nombre2)];
  let formato = formatoPartido(formatoInicial).clave;
  let sets = Array.isArray(iniciales) ? iniciales.map((s) => [...s]) : [];
  // Si el resultado guardado no entra en el formato (ej. se jugó tercer set), se elige solo el que corresponde.
  if (sets.length) { try { validarSets(sets, formato); } catch { formato = detectarFormato(sets, formato) || formato; } }
  let activo = Math.min(sets.length, 2);
  let aMano = false;
  let aviso = "";

  return new Promise((resolve) => {
    let listo = false;
    const m = modal({ titulo, contenido: `<div class="sel-res" id="sel-res"></div>`, alCerrar: () => { if (!listo) resolve(null); } });
    m.nodo.closest("dialog")?.classList.add("modal--resultado");
    const raiz = m.nodo.querySelector("#sel-res");

    const f = () => formatoPartido(formato);
    const necesitaDesempate = () => sets.length >= 2 && sets.slice(0, 2).filter(([a, b]) => a > b).length === 1;
    const totalSets = () => (necesitaDesempate() ? 3 : 2);
    const valido = () => { try { validarSets(sets, formato); return true; } catch { return false; } };
    const nombreSet = (i) => (i === 2 && !f().tercerSet ? (f().desempate === 10 ? "Súper tie-break" : "Tie-break") : `Set ${i + 1}`);

    /** Al cambiar de formato se quedan los sets que siguen valiendo y se sigue desde el primero que no. */
    function cambiarFormato(nuevo) {
      formato = nuevo;
      const k = sets.findIndex((s, i) => !setValidoEnFormato(s, i, formato));
      if (k >= 0) sets = sets.slice(0, k);
      activo = Math.min(sets.length, 2);
      if (activo === 2 && !necesitaDesempate()) activo = 3;
      aviso = "";
    }

    function selectorFormato() {
      const actual = f();
      const boton = (attr, v, txt, on) => `<button type="button" ${attr}="${v}" aria-pressed="${on}">${txt}</button>`;
      return `<div class="sel-res__formato">
          <div class="sel-res__formato-fila"><span>Sets a</span><div class="segmentado">${GAMES_POR_SET.map((g) => boton("data-games", g, `${g} games`, actual.games === g)).join("")}</div></div>
          <div class="sel-res__formato-fila"><span>Si quedan 1 a 1</span><div class="segmentado">${Object.entries(DESEMPATES).map(([k, d]) => boton("data-desempate", k, d.corto, actual.tipoDesempate === k)).join("")}</div></div>
        </div>`;
    }

    function pintar() {
      if (!necesitaDesempate() && sets.length > 2) sets = sets.slice(0, 2);
      const total = totalSets();
      const ok = valido();
      const gana = ok ? ganador(sets) : 0;
      const celdas = (k) => Array.from({ length: total }, (_, i) => {
        const s = sets[i];
        const v = s ? s[k] : "";
        const gano = s && s[k] > s[1 - k];
        return `<button type="button" class="sel-res__celda ${i === activo && !aMano ? "sel-res__celda--activa" : ""} ${gano ? "sel-res__celda--gano" : ""}" data-set="${i}" aria-label="${nombreSet(i)}">${v === "" ? "·" : v}</button>`;
      }).join("");
      const opciones = opcionesSet(formato, activo === 2);
      const grupo = (k) => `<div class="sel-res__grupo">
          <div class="sel-res__gana">Gana <strong>${escapar(corto[k])}</strong></div>
          <div class="sel-res__chips">${opciones.map(([a, b]) => {
            const par = k === 0 ? [a, b] : [b, a];
            const elegido = sets[activo] && sets[activo][0] === par[0] && sets[activo][1] === par[1];
            return `<button type="button" class="sel-res__chip ${elegido ? "sel-res__chip--elegido" : ""}" data-a="${par[0]}" data-b="${par[1]}" aria-label="${escapar(corto[0])} ${par[0]}, ${escapar(corto[1])} ${par[1]}"><b>${par[0]}</b><span>–</span><b>${par[1]}</b></button>`;
          }).join("")}</div></div>`;
      raiz.innerHTML = `
        ${selectorFormato()}
        <div class="sel-res__marcador">
          <div class="sel-res__cab"><span></span>${Array.from({ length: total }, (_, i) => `<span>${i === 2 && !f().tercerSet ? "TB" : i + 1}</span>`).join("")}</div>
          <div class="sel-res__fila ${gana === 1 ? "sel-res__fila--gana" : ""}"><span class="sel-res__nombre">${escapar(nombre1)}</span>${celdas(0)}</div>
          <div class="sel-res__fila ${gana === 2 ? "sel-res__fila--gana" : ""}"><span class="sel-res__nombre">${escapar(nombre2)}</span>${celdas(1)}</div>
        </div>
        ${aviso ? `<p class="sel-res__aviso" role="status">${escapar(aviso)}</p>` : ""}
        ${aMano ? `<div class="campo"><label for="sel-res-txt">Resultado (games de la pareja de arriba primero)</label><input id="sel-res-txt" placeholder="${f().ejemplo}" value="${escapar(resultadoTexto(sets))}" autocomplete="off"></div>
          <p class="sel-res__error" id="sel-res-err" role="alert"></p>`
        : activo < total ? `<p class="sel-res__paso">${nombreSet(activo)}: tocá el resultado</p><div class="sel-res__opciones">${grupo(0)}${grupo(1)}</div>`
        : ""}
        ${ok ? `<div class="sel-res__final">🏆 Gana <strong>${escapar(gana === 1 ? nombre1 : nombre2)}</strong> · ${resultadoTexto(sets)}<div class="sel-res__final-formato">${escapar(f().nombre)}</div></div>` : ""}
        <div class="acciones-fila" style="justify-content:space-between;flex-wrap:wrap">
          <span style="display:flex;gap:6px">
            <button type="button" class="btn btn--fantasma btn--chico" data-accion="borrar" ${sets.length ? "" : "disabled"}>↺ Empezar de nuevo</button>
            <button type="button" class="btn btn--fantasma btn--chico" data-accion="mano">${aMano ? "Elegir con botones" : "✍️ Escribir a mano"}</button>
          </span>
          <button type="button" class="btn btn--primario" data-accion="confirmar" ${ok || aMano ? "" : "disabled"}>Confirmar resultado</button>
        </div>`;
      if (aMano) raiz.querySelector("#sel-res-txt")?.focus();
    }

    raiz.addEventListener("click", (e) => {
      const g = e.target.closest("[data-games]");
      if (g) {
        if (aMano) sets = leerTexto(raiz.querySelector("#sel-res-txt")?.value).slice(0, 3);
        cambiarFormato(claveFormato(Number(g.dataset.games), f().tipoDesempate));
        return pintar();
      }
      const d = e.target.closest("[data-desempate]");
      if (d) {
        if (aMano) sets = leerTexto(raiz.querySelector("#sel-res-txt")?.value).slice(0, 3);
        cambiarFormato(claveFormato(f().games, d.dataset.desempate));
        return pintar();
      }
      const chip = e.target.closest("[data-a]");
      if (chip) {
        sets[activo] = [Number(chip.dataset.a), Number(chip.dataset.b)];
        aviso = "";
        // Avanza al próximo set vacío (o termina).
        activo += 1;
        if (activo === 2 && !necesitaDesempate()) activo = 3;
        while (activo < totalSets() && sets[activo]) activo += 1;
        return pintar();
      }
      const celda = e.target.closest("[data-set]");
      if (celda) { aMano = false; activo = Math.min(Number(celda.dataset.set), sets.length); return pintar(); }
      const b = e.target.closest("[data-accion]");
      if (!b) return;
      if (b.dataset.accion === "borrar") { sets = []; activo = 0; aMano = false; aviso = ""; return pintar(); }
      if (b.dataset.accion === "mano") {
        if (aMano) {
          // Volver a botones con lo que escribió, si se entiende.
          sets = leerTexto(raiz.querySelector("#sel-res-txt")?.value).slice(0, 3);
          activo = Math.min(sets.length, 2);
        }
        aMano = !aMano;
        return pintar();
      }
      if (b.dataset.accion === "confirmar") {
        let texto = resultadoTexto(sets);
        if (aMano) {
          texto = raiz.querySelector("#sel-res-txt").value;
          const leidos = leerTexto(texto);
          try {
            validarSets(leidos, formato);
          } catch (err) {
            // ¿Entra en otro formato? (ej. escribió "4-1 0-4 2-4": fue tercer set, no tie-break). Se lo cambia y se le muestra.
            const otro = detectarFormato(leidos, formato);
            if (otro) {
              formato = otro;
              sets = leidos;
              aMano = false;
              activo = 3;
              aviso = `Ese resultado es de ${formatoPartido(otro).nombre}: cambié el formato. Revisalo y confirmá.`;
              return pintar();
            }
            raiz.querySelector("#sel-res-err").textContent = `${err.message} Si se jugó distinto, cambiá el formato arriba.`;
            return;
          }
        }
        listo = true;
        m.cerrar();
        resolve({ texto, formato });
      }
    });
    pintar();
  });
}
