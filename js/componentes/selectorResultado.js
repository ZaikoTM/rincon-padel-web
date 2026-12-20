/**
 * Cargar un resultado tocando botones (sin escribir "4-2 3-4 7-5").
 * Marcador arriba con las dos parejas; abajo, los resultados posibles del set que toca,
 * agrupados por quién lo ganó ("Gana Fernández – Fernández: 4-0 4-1 4-2 4-3").
 * Si quedan 1 a 1 aparece el desempate. Devuelve el texto del resultado o null si se cancela.
 */
import { FORMATOS_PARTIDO, validarSets, ganador, resultadoTexto } from "../padel/resultados.js";
import { modal, escapar } from "../ui.js";

/** Resultados posibles de un set desde el lado del ganador: [[4,0],[4,1]…]. */
export function opcionesSet(formato, esDesempate) {
  const f = FORMATOS_PARTIDO[formato] || FORMATOS_PARTIDO.tradicional;
  if (esDesempate) {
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

export function elegirResultado({ formato = "tradicional", nombre1, nombre2, sets: iniciales = null, titulo = "Cargar resultado" } = {}) {
  const f = FORMATOS_PARTIDO[formato] || FORMATOS_PARTIDO.tradicional;
  const corto = [apellidos(nombre1), apellidos(nombre2)];
  let sets = Array.isArray(iniciales) ? iniciales.map((s) => [...s]) : [];
  let activo = Math.min(sets.length, 2);
  let aMano = false;

  return new Promise((resolve) => {
    let listo = false;
    const m = modal({ titulo, contenido: `<div class="sel-res" id="sel-res"></div>`, alCerrar: () => { if (!listo) resolve(null); } });
    const raiz = m.nodo.querySelector("#sel-res");

    const necesitaDesempate = () => sets.length >= 2 && sets.slice(0, 2).filter(([a, b]) => a > b).length === 1;
    const totalSets = () => (necesitaDesempate() ? 3 : 2);
    const valido = () => { try { validarSets(sets, formato); return true; } catch { return false; } };
    const nombreSet = (i) => (i === 2 ? (f.desempate === 10 ? "Súper tie-break" : "Tie-break") : `Set ${i + 1}`);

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
        <div class="sel-res__marcador">
          <div class="sel-res__cab"><span></span>${Array.from({ length: total }, (_, i) => `<span>${i === 2 ? "TB" : i + 1}</span>`).join("")}</div>
          <div class="sel-res__fila ${gana === 1 ? "sel-res__fila--gana" : ""}"><span class="sel-res__nombre">${escapar(nombre1)}</span>${celdas(0)}</div>
          <div class="sel-res__fila ${gana === 2 ? "sel-res__fila--gana" : ""}"><span class="sel-res__nombre">${escapar(nombre2)}</span>${celdas(1)}</div>
        </div>
        ${aMano ? `<div class="campo"><label for="sel-res-txt">Resultado (games de la pareja de arriba primero)</label><input id="sel-res-txt" placeholder="${f.ejemplo}" value="${escapar(resultadoTexto(sets))}" autocomplete="off"></div>
          <p class="sel-res__error" id="sel-res-err" role="alert"></p>`
        : activo < total ? `<p class="sel-res__paso">${nombreSet(activo)}: tocá el resultado</p><div class="sel-res__opciones">${grupo(0)}${grupo(1)}</div>`
        : ""}
        ${ok ? `<div class="sel-res__final">🏆 Gana <strong>${escapar(gana === 1 ? nombre1 : nombre2)}</strong> · ${resultadoTexto(sets)}</div>` : ""}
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
      const chip = e.target.closest("[data-a]");
      if (chip) {
        sets[activo] = [Number(chip.dataset.a), Number(chip.dataset.b)];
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
      if (b.dataset.accion === "borrar") { sets = []; activo = 0; aMano = false; return pintar(); }
      if (b.dataset.accion === "mano") {
        if (aMano) {
          // Volver a botones con lo que escribió, si se entiende.
          const txt = raiz.querySelector("#sel-res-txt")?.value || "";
          const leidos = txt.trim().split(/[\s,;/]+/).filter(Boolean).map((p) => p.split("-").map(Number)).filter((x) => x.length === 2 && x.every(Number.isFinite));
          sets = leidos.slice(0, 3);
          activo = Math.min(sets.length, 2);
        }
        aMano = !aMano;
        return pintar();
      }
      if (b.dataset.accion === "confirmar") {
        let texto = resultadoTexto(sets);
        if (aMano) {
          texto = raiz.querySelector("#sel-res-txt").value;
          const leidos = texto.trim().split(/[\s,;/]+/).filter(Boolean).map((p) => p.split("-").map(Number));
          try { validarSets(leidos, formato); } catch (err) { raiz.querySelector("#sel-res-err").textContent = err.message; return; }
        }
        listo = true;
        m.cerrar();
        resolve(texto);
      }
    });
    pintar();
  });
}
