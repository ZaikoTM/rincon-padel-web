/** Galería general: álbum por torneo + fotos del club. */
import { montarLayout } from "../nav.js";
import { CLUB } from "../config.js";
import { ALBUMES_ANTERIORES, fotosDeAlbum } from "../albumes-anteriores.js";
import { rangoFechas } from "../componentes/tarjetaTorneo.js";
import { fotosDeTorneos } from "../servicios/club.js";
import { abrirGaleria } from "../componentes/galeria.js";
import { htmlMiniaturas } from "../componentes/miniaturas.js";
import { esAdmin } from "../auth.js";
import { $, escapar, cargando } from "../ui.js";
import { cartelError } from "../errores.js";

montarLayout();

const cont = $("#galeria");
const params = new URLSearchParams(location.search);
const tituloPagina = document.title;

async function iniciar() {
  cargando(cont, "Cargando fotos…");
  try {
    const deTorneos = await fotosDeTorneos(1000);
    const delClub = (CLUB.galeria || []).map((g) => ({ src: g.src, chica: g.chica, alt: g.alt, tipo: "foto", album: "club" }));
    // Cada álbum: los torneos cargados en la web, los anteriores (del Instagram del club) y las fotos de la cancha.
    const albumes = new Map();
    for (const f of deTorneos) {
      if (!f.slug) { delClub.push({ ...f, album: "club" }); continue; }
      if (!albumes.has(f.slug)) albumes.set(f.slug, { nombre: f.torneo, fechas: f.fechas, fecha: f.fechas ? rangoFechas(f.fechas) : "", portada: 1, fotos: [] });
      albumes.get(f.slug).fotos.push(f);
    }
    for (const a of ALBUMES_ANTERIORES) if (!albumes.has(a.slug)) albumes.set(a.slug, { nombre: a.nombre, fecha: a.fecha, portada: a.portada, fotos: fotosDeAlbum(a) });
    if (delClub.length) albumes.set("club", { nombre: "La cancha", fecha: "Buenos Aires y Cinto", portada: 1, fotos: delClub });
    const todas = [...albumes.values()].flatMap((a) => a.fotos);
    const pedido = params.get("album");
    let actual = albumes.has(pedido) ? pedido : "todo";

    const cuantas = (n) => `${n} ${n === 1 ? "foto" : "fotos"}`;
    const portadas = () => `<div class="album-tapas">${[...albumes].map(([k, a], i) => {
      const f = a.fotos[a.portada - 1] || a.fotos[0];
      const video = f.tipo === "video";
      return `<a class="album-tapa" href="galeria.html?album=${encodeURIComponent(k)}" data-album="${escapar(k)}" style="animation-delay:${Math.min(i, 12) * 40}ms">
        ${video ? `<video src="${escapar(f.src)}#t=0.5" muted playsinline preload="metadata"></video>` : `<img src="${escapar(i ? f.chica || f.src : f.src)}" alt="${escapar(f.alt || a.nombre)}" ${i > 3 ? 'loading="lazy"' : ""} decoding="async">`}
        <span class="album-tapa__cantidad">${cuantas(a.fotos.length)}</span>
        <span class="album-tapa__pie"><strong>${escapar(a.nombre)}</strong><small>${escapar(a.fecha || "")}</small></span></a>`;
    }).join("")}</div>`;
    /** Un álbum: título, fecha y sus fotos, separadas por día si el torneo duró varios. */
    const unAlbum = (a) => {
      let desde = 0;
      const grupos = a.fotos.reduce((g, f) => { const u = g.at(-1); if (u && u.nombre === (f.grupo || "")) u.fotos.push(f); else g.push({ nombre: f.grupo || "", fotos: [f] }); return g; }, []);
      return `<div class="album-cabecera"><h2>${escapar(a.nombre)}</h2><p>${escapar([a.fecha, cuantas(a.fotos.length)].filter(Boolean).join(" · "))}</p></div>${grupos.map((g) => {
        const html = `${g.nombre && grupos.length > 1 ? `<h3 class="album-dia">${escapar(g.nombre)}</h3>` : ""}${htmlMiniaturas(g.fotos, desde)}`;
        desde += g.fotos.length;
        return html;
      }).join("")}`;
    };

    const pintar = () => {
      const a = albumes.get(actual);
      $("#albumes").innerHTML = a ? `<button class="chip-btn" type="button" data-album="todo">‹ Todos los álbumes</button>` : "";
      cont.innerHTML = a ? unAlbum(a) : albumes.size ? portadas() : `<div class="tarjeta vacio">Todavía no hay fotos.</div>`;
      document.title = a ? `${a.nombre}${a.fecha ? ` · ${a.fecha}` : ""} · Fotos · Rincón Pádel` : tituloPagina;
    };
    const abrir = (k, guardar = true) => {
      actual = albumes.has(k) ? k : "todo";
      if (guardar) history.pushState(null, "", actual === "todo" ? "galeria.html" : `galeria.html?album=${encodeURIComponent(actual)}`);
      pintar();
      if (guardar) scrollTo({ top: 0 });
    };
    cont.onclick = (e) => {
      const p = e.target.closest("a[data-album]");
      if (p) { if (e.ctrlKey || e.metaKey || e.shiftKey) return; e.preventDefault(); return abrir(p.dataset.album); }
      const b = e.target.closest("[data-i]");
      if (b) abrirGaleria(albumes.get(actual).fotos, Number(b.dataset.i));
    };
    window.onpopstate = () => {
      const k = new URLSearchParams(location.search).get("album");
      if ((albumes.has(k) ? k : "todo") !== actual) abrir(k, false); // al cerrar una foto con "Atrás" no se vuelve a dibujar
    };
    $("#albumes").onclick = (e) => {
      const b = e.target.closest("[data-album]");
      if (!b) return;
      abrir(b.dataset.album);
    };
    pintar();
    // Armar el flyer del álbum es cosa del club: los jugadores no ven el botón.
    const compartir = $("#btn-compartir-album");
    compartir.onclick = async () => {
      const { abrirCompartirGaleria } = await import("../componentes/compartirGaleria.js");
      const a = albumes.get(actual);
      abrirCompartirGaleria({ slug: actual, nombre: a ? a.nombre : "Todo", fechas: a?.fechas, fotos: a ? a.fotos : todas });
    };
    esAdmin().catch(() => false).then((si) => { compartir.hidden = !si || !todas.length; });
  } catch (e) {
    cartelError(cont, e, { titulo: "No pudimos cargar la galería", reintentar: iniciar });
  }
}
iniciar();
