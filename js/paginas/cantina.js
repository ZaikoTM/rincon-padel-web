/** Cantina y artículos deportivos: lista de precios para todo el mundo (se edita en Panel → Consumos → Productos). */
import { montarLayout } from "../nav.js";
import { CATEGORIAS, menuPublico } from "../servicios/consumos.js";
import { imagenProducto } from "../componentes/iconosCatalogo.js";
import { formatoPesos } from "../padel/tiempo.js";
import { $, cargando, escapar } from "../ui.js";
import { cartelError } from "../errores.js";

montarLayout();
const cont = $("#catalogo");

const producto = (p) => `<article class="ct-prod">${imagenProducto(p, "ct-prod__img")}
  <div class="ct-prod__txt"><h3>${escapar(p.nombre)}</h3>
    ${p.detalle || p.sabores?.length ? `<p>${escapar([p.detalle, (p.sabores || []).join(", ")].filter(Boolean).join(" · "))}</p>` : ""}
    <strong class="ct-prod__precio">${p.precio ? formatoPesos(p.precio) : "Gratis"}${p.promo_cantidad ? "<small> c/u</small>" : ""}</strong>
    ${p.promo_cantidad ? `<span class="ct-prod__promo">${p.promo_cantidad} por ${formatoPesos(p.promo_precio)}</span>` : ""}</div></article>`;

async function iniciar() {
  cargando(cont, "Cargando precios…", { filas: 4 });
  try {
    const productos = await menuPublico();
    const rubros = CATEGORIAS.map(([id, nombre]) => ({ id, nombre, lista: productos.filter((p) => p.categoria === id) })).filter((r) => r.lista.length);
    $("#ct-atajos").innerHTML = rubros.length > 1 ? rubros.map((r) => `<a class="chip-btn" href="#${r.id}">${r.nombre}</a>`).join("") : "";
    cont.innerHTML = rubros.map((r) => `<section class="seccion ct-rubro" id="${r.id}"><div class="seccion__titulo"><h2>${r.nombre}</h2></div><div class="ct-grilla">${r.lista.map(producto).join("")}</div></section>`).join("")
      || `<div class="tarjeta vacio">Estamos actualizando la lista de precios. Consultanos en el club.</div>`;
    if (location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView();
  } catch (e) {
    cartelError(cont, e, { titulo: "No pudimos cargar los precios", reintentar: iniciar });
  }
}
iniciar();
