/** Panel → Clases → Precios de las clases: editar valores, agregar, ordenar, ocultar y borrar. */
import { listarPreciosClases, guardarPrecioClase, actualizarPrecioClase, borrarPrecioClase, moverPrecioClase, GRUPOS } from "../servicios/preciosClases.js";
import { formatoPesos } from "../padel/tiempo.js";
import { escapar, conBoton, toast, confirmar, cargando, modal, datosFormulario } from "../ui.js";

export function seccionPreciosClases(contenedor) {
  contenedor.innerHTML = `
    <div class="seccion__titulo"><h2>Precios de las clases</h2><button class="btn btn--primario btn--chico" id="pc-nuevo">+ Precio</button></div>
    <p class="texto-suave">Se muestran en la página Clases. Cuando quieras aumentar, tocá ✏️ y cambiá el valor: se actualiza al instante en la web.</p>
    <div id="pc-lista" class="lista"></div>`;
  const lista = contenedor.querySelector("#pc-lista");
  let precios = [];

  async function pintar() {
    cargando(lista, "Cargando precios…", { filas: 2 });
    precios = await listarPreciosClases({ todos: true });
    lista.innerHTML = precios.length ? Object.entries(GRUPOS).map(([g, titulo]) => {
      const delGrupo = precios.filter((p) => p.grupo === g);
      if (!delGrupo.length) return "";
      return `<h3 style="margin:8px 0 0">${titulo}</h3>` + delGrupo.map((p) => {
        const i = precios.indexOf(p);
        return `<div class="item pc-item ${p.activo ? "" : "pc-item--oculto"}" data-id="${p.id}">
          <div class="item__principal"><b>${escapar(p.nombre)}</b> · <span class="pc-precio">${formatoPesos(p.precio)}</span> <span class="texto-suave">${escapar(p.unidad || "")}</span>
            ${p.detalle ? `<div class="item__sub">${escapar(p.detalle)}</div>` : ""}${p.activo ? "" : '<div class="item__sub">Oculto en la web</div>'}</div>
          <div class="chips">
            <button class="btn btn--fantasma btn--chico" data-a="subir" ${i === 0 ? "disabled" : ""} aria-label="Mover antes">↑</button>
            <button class="btn btn--fantasma btn--chico" data-a="bajar" ${i === precios.length - 1 ? "disabled" : ""} aria-label="Mover después">↓</button>
            <button class="btn btn--fantasma btn--chico" data-a="editar" aria-label="Editar ${escapar(p.nombre)}">✏️ Editar</button>
            <button class="btn btn--fantasma btn--chico" data-a="ocultar">${p.activo ? "🙈 Ocultar" : "👁️ Mostrar"}</button>
            <button class="btn btn--fantasma btn--peligro-suave btn--chico" data-a="borrar" aria-label="Borrar ${escapar(p.nombre)}">🗑️</button>
          </div></div>`;
      }).join("");
    }).join("") : `<div class="tarjeta vacio">No hay precios cargados. Tocá "+ Precio".</div>`;
  }

  function formPrecio(p = {}) {
    const m = modal({
      titulo: p.id ? `Editar · ${p.nombre}` : "Nuevo precio",
      contenido: `<form class="form" id="pc-f">
        <div class="campo"><label for="pc-grupo">Para</label><select id="pc-grupo" name="grupo">${Object.entries(GRUPOS).map(([v, t]) => `<option value="${v}" ${p.grupo === v ? "selected" : ""}>${t}</option>`).join("")}</select></div>
        <div class="campo"><label for="pc-nombre">Nombre</label><input id="pc-nombre" name="nombre" maxlength="60" required value="${escapar(p.nombre || "")}" placeholder="Ej. Individual, 2 personas, Pack mensual"></div>
        <div class="campo"><label for="pc-precio">Precio ($)</label><input id="pc-precio" name="precio" type="number" inputmode="numeric" min="0" step="500" required value="${p.precio ?? ""}"></div>
        <div class="campo"><label for="pc-unidad">Aclaración del precio</label><input id="pc-unidad" name="unidad" maxlength="40" value="${escapar(p.unidad || "")}" placeholder="Ej. por clase, c/u por clase, por mes"></div>
        <div class="campo"><label for="pc-detalle">Detalle (opcional)</label><input id="pc-detalle" name="detalle" maxlength="120" value="${escapar(p.detalle || "")}" placeholder="Ej. 8 clases en el mes garantizadas"></div>
        <button class="btn btn--primario btn--bloque" type="submit">Guardar</button></form>`,
    });
    const f = m.nodo.querySelector("#pc-f");
    f.onsubmit = (e) => {
      e.preventDefault();
      conBoton(e.submitter, async () => {
        await guardarPrecioClase(datosFormulario(f), p.id);
        m.cerrar(); toast("Precio guardado."); pintar();
      });
    };
    setTimeout(() => f.querySelector(p.id ? "#pc-precio" : "#pc-nombre").focus(), 40);
  }

  contenedor.querySelector("#pc-nuevo").onclick = () => formPrecio();
  lista.onclick = async (e) => {
    const b = e.target.closest("button[data-a]");
    if (!b) return;
    const p = precios.find((x) => x.id === b.closest("[data-id]").dataset.id);
    if (!p) return;
    try {
      if (b.dataset.a === "editar") return formPrecio(p);
      if (b.dataset.a === "subir" || b.dataset.a === "bajar") await moverPrecioClase(p.id, b.dataset.a === "subir" ? -1 : 1);
      else if (b.dataset.a === "ocultar") await actualizarPrecioClase(p.id, { activo: !p.activo });
      else if (b.dataset.a === "borrar") {
        if (!(await confirmar(`¿Borrar el precio "${p.nombre}"?`, { peligro: true, si: "Borrar" }))) return;
        await borrarPrecioClase(p.id); toast("Precio borrado.");
      }
      pintar();
    } catch (err) { console.warn(err); toast(err.message || "No se pudo guardar.", "error"); }
  };
  pintar().catch((e) => { console.warn(e); lista.innerHTML = `<div class="tarjeta vacio">No se pudieron cargar los precios.</div>`; });
}
