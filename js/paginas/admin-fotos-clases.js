/**
 * Panel → Clases → Fotos con alumnos: subir, encuadrar (mover y zoom), poner pie, ordenar, ocultar y borrar.
 * La foto del Profe con sus alumnos queda siempre primera en la página; estas se muestran después.
 */
import { listarFotosClases, agregarFotoClase, reemplazarImagen, actualizarFotoClase, borrarFotoClase, moverFotoClase } from "../servicios/fotosClases.js";
import { recortarFoto } from "../componentes/recortarFoto.js";
import { escapar, conBoton, toast, confirmar, cargando, modal } from "../ui.js";

const ENCUADRE = { aspecto: 16 / 9, ancho: 1600, titulo: "Encuadrá la foto", textoListo: "Listo" };

export function seccionFotosClases(contenedor) {
  contenedor.innerHTML = `
    <div class="seccion__titulo"><h2>Fotos con alumnos</h2>
      <label class="btn btn--primario btn--chico" style="cursor:pointer">📷 Subir foto<input type="file" accept="image/*,.heic,.heif" id="fc-archivo" hidden></label></div>
    <p class="texto-suave">Se ven en el carrusel de la página Clases, después de la foto del Profe con sus alumnos. Al subir, podés moverla y hacer zoom para encuadrarla.</p>
    <div id="fc-lista" class="fc-lista"></div>`;
  const lista = contenedor.querySelector("#fc-lista");

  async function pintar() {
    cargando(lista, "Cargando fotos…", { filas: 2 });
    const fotos = await listarFotosClases({ todas: true });
    lista.innerHTML = `
      <div class="fc-item fc-item--fija"><img src="assets/fotos/clases-profe-chica.webp" alt=""><div class="fc-item__info"><b>1. El Profe Augusto con sus alumnos</b><small class="texto-suave">Foto fija, siempre primera.</small></div></div>
      ${fotos.map((f, i) => `
      <div class="fc-item ${f.activo === false ? "fc-item--oculta" : ""}" data-id="${f.id}">
        <img src="${escapar(f.url)}" alt="" loading="lazy">
        <div class="fc-item__info">
          <b>${i + 2}. ${f.pie ? escapar(f.pie) : '<span class="texto-suave">Sin texto</span>'}</b>
          ${f.activo === false ? '<small class="texto-suave">Oculta en la web</small>' : ""}
          <div class="fc-item__acciones">
            <button class="btn btn--fantasma btn--chico" data-a="subir" ${i === 0 ? "disabled" : ""} aria-label="Mover antes">↑</button>
            <button class="btn btn--fantasma btn--chico" data-a="bajar" ${i === fotos.length - 1 ? "disabled" : ""} aria-label="Mover después">↓</button>
            <button class="btn btn--fantasma btn--chico" data-a="pie">✏️ Texto</button>
            <button class="btn btn--fantasma btn--chico" data-a="encuadre">✂️ Encuadre</button>
            <button class="btn btn--fantasma btn--chico" data-a="ocultar">${f.activo === false ? "👁️ Mostrar" : "🙈 Ocultar"}</button>
            <button class="btn btn--fantasma btn--peligro-suave btn--chico" data-a="borrar">🗑️</button>
          </div>
        </div>
      </div>`).join("")}`;
    lista._fotos = fotos;
  }

  function pedirPie(inicial = "") {
    return new Promise((res) => {
      let ok = false;
      const m = modal({
        titulo: "Texto de la foto",
        contenido: `<form class="form" id="fc-f"><div class="campo"><label for="fc-pie">Texto que se ve abajo de la foto (opcional)</label><input id="fc-pie" maxlength="120" value="${escapar(inicial)}" placeholder="Ej. Grupo de los martes"></div><button class="btn btn--primario btn--bloque" type="submit">Guardar</button></form>`,
        alCerrar: () => { if (!ok) res(null); },
      });
      const f = m.nodo.querySelector("#fc-f");
      f.onsubmit = (e) => { e.preventDefault(); ok = true; const v = f.querySelector("#fc-pie").value; m.cerrar(); res(v); };
      setTimeout(() => f.querySelector("#fc-pie").focus(), 40);
    });
  }

  contenedor.querySelector("#fc-archivo").onchange = async (e) => {
    const archivo = e.target.files[0];
    e.target.value = "";
    if (!archivo) return;
    try {
      const blob = await recortarFoto(archivo, ENCUADRE);
      if (!blob) return;
      const pie = await pedirPie();
      if (pie === null) return;
      toast("Subiendo foto…");
      await agregarFotoClase(blob, pie);
      toast("Foto agregada al carrusel de Clases.");
      pintar();
    } catch (err) {
      console.warn(err);
      toast(err.message || "No se pudo subir la foto.", "error");
    }
  };

  lista.onclick = async (e) => {
    const b = e.target.closest("[data-a]");
    if (!b) return;
    const id = b.closest("[data-id]").dataset.id;
    const f = lista._fotos.find((x) => x.id === id);
    const a = b.dataset.a;
    if (a === "subir" || a === "bajar") return conBoton(b, async () => { await moverFotoClase(id, a === "subir" ? -1 : 1); pintar(); });
    if (a === "ocultar") return conBoton(b, async () => { await actualizarFotoClase(id, { activo: f.activo === false }); pintar(); });
    if (a === "pie") {
      const pie = await pedirPie(f.pie || "");
      if (pie !== null) { await actualizarFotoClase(id, { pie: pie.trim() || null }); toast("Texto guardado."); pintar(); }
      return;
    }
    if (a === "encuadre") {
      try {
        const r = await fetch(f.url);
        const archivo = new File([await r.blob()], "foto.jpg", { type: "image/jpeg" });
        const blob = await recortarFoto(archivo, ENCUADRE);
        if (!blob) return;
        await conBoton(b, async () => { await reemplazarImagen(f, blob); toast("Encuadre guardado."); pintar(); });
      } catch (err) {
        console.warn(err);
        toast("No se pudo abrir la foto para encuadrarla.", "error");
      }
      return;
    }
    if (a === "borrar" && (await confirmar("¿Borrar esta foto del carrusel?", { si: "Borrar", peligro: true }))) {
      conBoton(b, async () => { await borrarFotoClase(id); toast("Foto borrada."); pintar(); });
    }
  };

  pintar().catch((err) => { lista.innerHTML = `<div class="vacio">No se pudieron cargar las fotos.</div>`; console.warn(err); });
}
