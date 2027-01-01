/**
 * RINCÓN PÁDEL — Service Worker
 * - Panel completo guardado en el dispositivo: abre aunque no haya internet (ver tests/sw.test.js).
 * - HTML, JS y CSS: red primero (siempre lo último). Si no responde a tiempo, la copia guardada.
 * - Imágenes y tipografías: copia primero, se actualizan en segundo plano.
 * - Supabase / Mercado Pago: nunca se cachean acá (los datos del panel los guarda js/offline/).
 * Cambiar VERSION en cada publicación.
 */
const VERSION = "rp-v101";
const ESPERA = 2500; // más que esto y se usa la copia

/* Todo lo que necesita el panel. Se baja entero al instalar: si falta algo, no se instala y sigue la versión anterior. */
const PANEL = [
  "/admin.html",
  "/assets/fuentes/iconos.woff2",
  "/assets/fuentes/inter.woff2",
  "/assets/fuentes/montserrat.woff2",
  "/css/base.css",
  "/css/componentes.css",
  "/css/marca.css",
  "/index.html",
  "/js/albumes-anteriores.js",
  "/js/animaciones.js",
  "/js/asistente.js",
  "/js/atras.js",
  "/js/auth.js",
  "/js/bienvenida-estado.js",
  "/js/cabecera.js",
  "/js/club-info.js",
  "/js/componentes/avisoNovedades.js",
  "/js/componentes/campanita.js",
  "/js/componentes/cancelarEvento.js",
  "/js/componentes/cargaSubida.js",
  "/js/componentes/cobrarSaldo.js",
  "/js/componentes/cobroClase.js",
  "/js/componentes/compartirClases.js",
  "/js/componentes/compartirDisponibles.js",
  "/js/componentes/compartirFlyer.js",
  "/js/componentes/compartirReservas.js",
  "/js/componentes/contornoFoto.js",
  "/js/componentes/cuentaConsumo.js",
  "/js/componentes/ejercicio.js",
  "/js/componentes/elegirDestino.js",
  "/js/componentes/elegirPago.js",
  "/js/componentes/estadoSinc.js",
  "/js/componentes/filtroPeriodo.js",
  "/js/componentes/flyerClases.js",
  "/js/componentes/flyerHorariosClases.js",
  "/js/componentes/flyerReservas.js",
  "/js/componentes/fotoAlumno.js",
  "/js/componentes/fotoProfe.js",
  "/js/componentes/galeria.js",
  "/js/componentes/iconos.js",
  "/js/componentes/iconosCatalogo.js",
  "/js/entrada.js",
  "/js/componentes/mapa.js",
  "/js/componentes/marcoHistoria.js",
  "/js/componentes/menuAdmin.js",
  "/js/componentes/misAvisos.js",
  "/js/componentes/mosaicoTorneo.js",
  "/js/componentes/motivoCancelacion.js",
  "/js/componentes/pelota.js",
  "/js/componentes/proximosEventos.js",
  "/js/componentes/recortarFoto.js",
  "/js/componentes/sinTorneos.js",
  "/js/componentes/tarjetaTorneo.js",
  "/js/componentes/ticketTurno.js",
  "/js/componentes/ventanaFlyer.js",
  "/js/config.js",
  "/js/datos/demo.js",
  "/js/datos/index.js",
  "/js/datos/supabase.js",
  "/js/errores.js",
  "/js/instalar.js",
  "/js/nav.js",
  "/js/offline/almacen.js",
  "/js/offline/reglas.js",
  "/js/offline/sinc.js",
  "/js/padel/albumes.js",
  "/js/padel/cancelaciones.js",
  "/js/padel/categorias.js",
  "/js/padel/clases.js",
  "/js/padel/clientes.js",
  "/js/padel/cobrosClases.js",
  "/js/padel/cobrosFijos.js",
  "/js/padel/consumos.js",
  "/js/padel/disponibilidad.js",
  "/js/padel/ejercicios.js",
  "/js/padel/fixture.js",
  "/js/padel/flyerHorariosClases.js",
  "/js/padel/flyerTurnos.js",
  "/js/padel/llaves.js",
  "/js/padel/mensajes.js",
  "/js/padel/misTickets.js",
  "/js/padel/ocupacion.js",
  "/js/padel/pagos.js",
  "/js/padel/periodos.js",
  "/js/padel/ranking.js",
  "/js/padel/resultados.js",
  "/js/padel/ticket.js",
  "/js/padel/sinCobrar.js",
  "/js/padel/tiempo.js",
  "/js/padel/vigencia.js",
  "/js/padel/zonas.js",
  "/js/paginas/admin-alumnos.js",
  "/js/paginas/admin-caja.js",
  "/js/paginas/admin-cancelaciones.js",
  "/js/paginas/admin-clases.js",
  "/js/paginas/admin-clientes.js",
  "/js/paginas/admin-cobros.js",
  "/js/paginas/admin-consultas.js",
  "/js/paginas/admin-consumos.js",
  "/js/paginas/admin-difusion.js",
  "/js/paginas/admin-disponibles.js",
  "/js/paginas/admin-eventos.js",
  "/js/paginas/admin-flyers-clases.js",
  "/js/paginas/admin-fotos-clases.js",
  "/js/paginas/admin-fotos-pagina.js",
  "/js/paginas/admin-informes.js",
  "/js/paginas/admin-jugadores.js",
  "/js/paginas/admin-ocupacion.js",
  "/js/paginas/admin-precios-clases.js",
  "/js/paginas/admin-resenas.js",
  "/js/paginas/admin-sin-cobrar.js",
  "/js/paginas/admin.js",
  "/js/paginas/inicio.js",
  "/js/paginas/login.js",
  "/js/paginas/simple.js",
  "/js/push.js",
  "/js/servicios/alumnos.js",
  "/js/servicios/archivos.js",
  "/js/servicios/caja.js",
  "/js/servicios/cancelaciones.js",
  "/js/servicios/cancelarEventos.js",
  "/js/servicios/clases.js",
  "/js/servicios/clientes.js",
  "/js/servicios/club.js",
  "/js/servicios/cobrosClases.js",
  "/js/servicios/cobrosFijos.js",
  "/js/servicios/consultas.js",
  "/js/servicios/consumos.js",
  "/js/servicios/destinos.js",
  "/js/servicios/disponibles.js",
  "/js/servicios/ejercicios.js",
  "/js/servicios/videosProfes.js",
  "/js/componentes/videosProfes.js",
  "/js/paginas/admin-ejercicios.js",
  "/js/paginas/admin-armar.js",
  "/js/padel/armarClase.js",
  "/js/paginas/admin-plan.js",
  "/js/padel/planes.js",
  "/js/componentes/elegirEjercicio.js",
  "/js/servicios/clasesGuardadas.js",
  "/js/componentes/repaso.js",
  "/js/servicios/estadisticas.js",
  "/js/servicios/eventos.js",
  "/js/servicios/fotosClases.js",
  "/js/servicios/fotosPrivadas.js",
  "/js/servicios/jugadores.js",
  "/js/servicios/ocupacion.js",
  "/js/servicios/planilla.js",
  "/js/servicios/preciosClases.js",
  "/js/servicios/resenas.js",
  "/js/servicios/torneos.js",
  "/js/servicios/turnos.js",
  "/js/supabaseClient.js",
  "/js/ui.js",
  "/js/vendor/qrcode.js",
  "/js/vendor/supabase.js",
  "/login.html",
  "/offline.html",
];
/* El resto de la web: lo que se pueda. */
const ESTATICOS = [
  "/", "/turnos.html", "/alquiler-cancha-padel-villaguay.html", "/torneos.html", "/clases.html", "/club.html", "/cantina.html", "/ranking.html", "/disponibles.html",
  "/calendario.html", "/galeria.html", "/mi-cuenta.html", "/bienvenida.html",
  "/js/paginas/inicio.js", "/js/paginas/simple.js", "/js/paginas/login.js",
  // Fotos de los productos: se ven en Consumos también sin internet.
  "/assets/cantina/agua.webp",
  "/assets/cantina/andes-ipa.webp",
  "/assets/cantina/budweiser.webp",
  "/assets/cantina/chizitos.webp",
  "/assets/cantina/coca-125.webp",
  "/assets/cantina/cono-papas.webp",
  "/assets/cantina/corona.webp",
  "/assets/cantina/cubregrip.webp",
  "/assets/cantina/empanadas.webp",
  "/assets/cantina/fanta-125.webp",
  "/assets/cantina/fernet-coca.webp",
  "/assets/cantina/gaseosa-vaso-chico.webp",
  "/assets/cantina/gaseosa-vaso.webp",
  "/assets/cantina/heineken.webp",
  "/assets/cantina/imperial-ipa.webp",
  "/assets/cantina/mani-jamon.webp",
  "/assets/cantina/mani-manteca.webp",
  "/assets/cantina/miga-doble.webp",
  "/assets/cantina/miga-simple.webp",
  "/assets/cantina/palitos.webp",
  "/assets/cantina/papas-asado.webp",
  "/assets/cantina/papas-cheddar-panceta.webp",
  "/assets/cantina/papas-cheddar.webp",
  "/assets/cantina/papas-clasicas.webp",
  "/assets/cantina/papas-porcion.webp",
  "/assets/cantina/papas-provenzal.webp",
  "/assets/cantina/pebete.webp",
  "/assets/cantina/pelotas-od-pro.webp",
  "/assets/cantina/pelotas-winar.webp",
  "/assets/cantina/pizza-especial.webp",
  "/assets/cantina/pizza.webp",
  "/assets/cantina/pizzetas.webp",
  "/assets/cantina/santa-fe.webp",
  "/assets/cantina/sprite-125.webp",
  "/assets/cantina/stella.webp",
  "/assets/cantina/tostados.webp",
  "/assets/logo.webp", "/assets/logo-chico.webp", "/assets/icons/icon-192.png", "/assets/icons/icon-192-any.png",
];

self.addEventListener("install", (e) => {
  const pedir = (u) => new Request(u, { cache: "reload" }); // sin pasar por la caché del navegador
  e.waitUntil((async () => {
    const c = await caches.open(VERSION);
    await c.addAll(PANEL.map(pedir));
    await Promise.allSettled(ESTATICOS.map((u) => c.add(pedir(u))));
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim())
  );
});

/* Páginas que se abrieron desde la copia: el resto de sus archivos también sale de ahí, para no mezclar versiones ni esperar de más. */
const desdeCopia = new Set();
const guardadas = async (pedido, opciones) => (await caches.open(VERSION)).match(pedido, opciones);

function conLimite(pedido, ms) {
  const corte = new AbortController();
  const t = setTimeout(() => corte.abort(), ms);
  return fetch(pedido, { signal: corte.signal }).finally(() => clearTimeout(t));
}

async function redPrimero(e) {
  const pagina = e.request.mode === "navigate";
  const cliente = pagina ? e.resultingClientId : e.clientId;
  const copia = () => guardadas(e.request, { ignoreSearch: pagina });
  if (!pagina && desdeCopia.has(cliente)) {
    const c = await copia();
    if (c) return c;
  }
  try {
    const guardada = await copia();
    const r = await (guardada ? conLimite(e.request, ESPERA) : fetch(e.request));
    if (r.status >= 500 && guardada) throw new Error("servidor caído");
    // Los del panel se guardan solo al instalar, todos juntos: así la copia nunca mezcla dos versiones.
    if (r.ok && !r.redirected && !PANEL.includes(new URL(e.request.url).pathname)) {
      const c = r.clone();
      e.waitUntil(caches.open(VERSION).then((k) => k.put(e.request, c)).catch(() => {}));
    }
    return r;
  } catch (err) {
    if (cliente) desdeCopia.add(cliente);
    return (await copia()) || (pagina && (await guardadas("/offline.html"))) || Response.error();
  }
}

/** Copia primero; si no hay, la red (con límite, para que una tipografía no frene la página). */
async function copiaPrimero(e, cache, ms) {
  const c = await caches.open(cache);
  const enCache = await c.match(e.request);
  const red = conLimite(e.request, ms).then((r) => {
    if (r.ok || r.type === "opaque") { const copia = r.clone(); c.put(e.request, copia).catch(() => {}); }
    return r;
  });
  if (enCache) { e.waitUntil(red.catch(() => {})); return enCache; }
  return red.catch(() => Response.error());
}

self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET") return;
  if (url.origin !== location.origin || url.pathname.startsWith("/api/")) return;
  if (e.request.mode === "navigate" || /\.(html|js|mjs|css|json)$/.test(url.pathname)) return e.respondWith(redPrimero(e));
  e.respondWith(copiaPrimero(e, VERSION, 60000));
});

/* Notificaciones push (reservas nuevas para el administrador). */
self.addEventListener("push", (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch { d = { cuerpo: e.data && e.data.text() }; }
  e.waitUntil(
    self.registration.showNotification(d.titulo || "Rincón Pádel", {
      body: d.cuerpo || "",
      icon: "/assets/icons/icon-192-any.png",
      badge: "/assets/icons/favicon-32.png",
      tag: d.etiqueta || undefined,
      renotify: Boolean(d.etiqueta),
      vibrate: [80, 40, 80],
      data: { url: d.url || "/admin.html#agenda" },
    })
  );
});

self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const destino = new URL(e.notification.data?.url || "/admin.html#agenda", self.location.origin).href;
  e.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((ventanas) => {
      for (const v of ventanas) {
        if (v.url.startsWith(self.location.origin) && "focus" in v) { v.navigate(destino); return v.focus(); }
      }
      return self.clients.openWindow(destino);
    })
  );
});
