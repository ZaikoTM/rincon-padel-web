/**
 * RINCÓN PÁDEL — Service Worker
 * - Archivos estáticos (css/js/íconos): cache primero, se actualizan en segundo plano.
 * - Páginas HTML: red primero (siempre lo último), cache si no hay internet.
 * - Supabase / Mercado Pago: nunca se cachean.
 */
const VERSION = "rp-v45";
const ESTATICOS = [
  "/", "/index.html", "/turnos.html", "/torneos.html", "/clases.html", "/club.html", "/ranking.html", "/disponibles.html",
  "/calendario.html", "/galeria.html", "/mi-cuenta.html", "/bienvenida.html", "/offline.html",
  "/css/base.css", "/css/componentes.css", "/css/marca.css",
  "/js/nav.js", "/js/ui.js", "/js/animaciones.js", "/js/instalar.js", "/js/errores.js", "/js/club-info.js",
  "/assets/logo.webp", "/assets/icons/icon-192.png", "/assets/icons/icon-192-any.png", "/js/vendor/supabase.js",
];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => Promise.allSettled(ESTATICOS.map((u) => c.add(u)))).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin) return;

  // HTML, JS, CSS y JSON: primero la red (así nunca se mezclan versiones), la copia guardada solo sin conexión.
  if (e.request.mode === "navigate" || /\.(html|js|mjs|css|json)$/.test(url.pathname)) {
    e.respondWith(
      fetch(e.request)
        .then((r) => {
          if (r.ok) { const copia = r.clone(); caches.open(VERSION).then((c) => c.put(e.request, copia)); }
          return r;
        })
        .catch(() => caches.match(e.request).then((r) => r || (e.request.mode === "navigate" ? caches.match("/offline.html") : Response.error())))
    );
    return;
  }

  e.respondWith(
    caches.match(e.request).then((enCache) => {
      const red = fetch(e.request)
        .then((r) => {
          if (r.ok) {
            const copia = r.clone();
            caches.open(VERSION).then((c) => c.put(e.request, copia));
          }
          return r;
        })
        .catch(() => enCache);
      return enCache || red;
    })
  );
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
