/**
 * RINCÓN PÁDEL — Service Worker
 * - Archivos estáticos (css/js/íconos): cache primero, se actualizan en segundo plano.
 * - Páginas HTML: red primero (siempre lo último), cache si no hay internet.
 * - Supabase / Mercado Pago: nunca se cachean.
 */
const VERSION = "rp-v3";
const ESTATICOS = [
  "/", "/index.html", "/turnos.html", "/torneos.html", "/clases.html", "/offline.html",
  "/css/base.css", "/css/componentes.css", "/css/marca.css", "/assets/logo.webp", "/assets/icons/icon-192.png", "/js/vendor/supabase.js",
];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(ESTATICOS)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin) return;

  if (e.request.mode === "navigate" || url.pathname.endsWith(".html")) {
    e.respondWith(
      fetch(e.request)
        .then((r) => {
          const copia = r.clone();
          caches.open(VERSION).then((c) => c.put(e.request, copia));
          return r;
        })
        .catch(() => caches.match(e.request).then((r) => r || caches.match("/offline.html")))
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
