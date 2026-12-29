/** Galería general: álbum por torneo + fotos del club. */
import { montarLayout } from "../nav.js";
import { CLUB } from "../config.js";
import { fotosDeTorneos } from "../servicios/club.js";
import { abrirGaleria } from "../componentes/galeria.js";
import { htmlMiniaturas } from "../componentes/miniaturas.js";
import { esAdmin } from "../auth.js";
import { $, escapar, cargando } from "../ui.js";
import { cartelError } from "../errores.js";

montarLayout();

const cont = $("#galeria");
const params = new URLSearchParams(location.search);

async function iniciar() {
  cargando(cont, "Cargando fotos…");
  try {
    const deTorneos = await fotosDeTorneos(1000);
    const delClub = (CLUB.galeria || []).map((g) => ({ src: g.src, chica: g.chica, alt: g.alt, tipo: "foto", album: "club" }));
    const anteriores = (CLUB.fotosInstagram || []).map((g) => ({ ...g, tipo: "foto", album: "torneos-anteriores" }));
    const todas = [...deTorneos.map((f) => ({ ...f, album: f.slug || "club" })), ...anteriores, ...delClub];
    const albumes = new Map([["todo", { nombre: "Todo", n: todas.length }]]);
    for (const f of deTorneos) if (f.slug && !albumes.has(f.slug)) albumes.set(f.slug, { nombre: f.torneo, fechas: f.fechas, n: 0 });
    if (anteriores.length) albumes.set("torneos-anteriores", { nombre: "Torneos anteriores", n: 0 });
    for (const f of todas) if (albumes.has(f.album) && f.album !== "todo") albumes.get(f.album).n++;
    albumes.set("club", { nombre: "El club", n: todas.filter((f) => f.album === "club").length });
    let actual = albumes.has(params.get("album")) ? params.get("album") : "todo";

    // "Todo": cada torneo con su título. Se ordena igual que el visor para que cada toque abra su foto.
    const secciones = [...albumes].filter(([k]) => k !== "todo").map(([k, a]) => ({ nombre: a.nombre, fotos: todas.filter((f) => f.album === k) })).filter((s) => s.fotos.length);
    todas.splice(0, todas.length, ...secciones.flatMap((s) => s.fotos));
    const porAlbum = () => {
      let desde = 0;
      return secciones.map((s) => {
        const html = `<section class="galeria-album"><h2 class="galeria-album__titulo">${escapar(s.nombre)}<small>${s.fotos.length} ${s.fotos.length === 1 ? "foto" : "fotos"}</small></h2>${htmlMiniaturas(s.fotos, desde)}</section>`;
        desde += s.fotos.length;
        return html;
      }).join("");
    };

    const pintar = () => {
      $("#albumes").innerHTML = [...albumes].filter(([, a]) => a.n).map(([k, a]) => `<button class="chip-btn" data-album="${escapar(k)}" aria-pressed="${k === actual}">${escapar(a.nombre)}<small>${a.n}</small></button>`).join("");
      const lista = actual === "todo" ? todas : todas.filter((f) => f.album === actual);
      cont.innerHTML = lista.length ? (actual === "todo" ? porAlbum() : htmlMiniaturas(lista)) : `<div class="tarjeta vacio">Todavía no hay fotos en este álbum.</div>`;
      cont.onclick = (e) => {
        const b = e.target.closest("[data-i]");
        if (b) abrirGaleria(lista, Number(b.dataset.i));
      };
    };
    $("#albumes").onclick = (e) => {
      const b = e.target.closest("[data-album]");
      if (!b) return;
      actual = b.dataset.album;
      history.replaceState(null, "", actual === "todo" ? "galeria.html" : `galeria.html?album=${encodeURIComponent(actual)}`);
      pintar();
    };
    pintar();
    // Armar el flyer del álbum es cosa del club: los jugadores no ven el botón.
    const compartir = $("#btn-compartir-album");
    compartir.onclick = async () => {
      const { abrirCompartirGaleria } = await import("../componentes/compartirGaleria.js");
      abrirCompartirGaleria({ slug: actual, ...albumes.get(actual), fotos: actual === "todo" ? todas : todas.filter((f) => f.album === actual) });
    };
    esAdmin().catch(() => false).then((si) => { compartir.hidden = !si || !todas.length; });
  } catch (e) {
    cartelError(cont, e, { titulo: "No pudimos cargar la galería", reintentar: iniciar });
  }
}
iniciar();
