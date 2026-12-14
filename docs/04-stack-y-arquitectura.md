# Stack y arquitectura

Decisión de Estanislao (14/12/2026): **la página es HTML, como NikaMed**, no Python. Revisé `campus-nika` para copiar la forma de trabajo que ya te funciona.

## Cómo está hecho NikaMed (lo que vamos a replicar)

- Páginas **HTML sueltas** (`index.html`, `campus.html`, `liga.html`, …) + `styles.css` + JavaScript **sin framework ni compilación** (archivos en `js/`).
- **Supabase** cargado como script (con copia propia en `js/vendor/` por si falla el CDN) y un único `supabaseClient.js`.
- **Supabase Edge Functions** (Deno/TypeScript) para lo que no puede ir en el navegador: `enviar-push`, `crear-preferencia` + `webhook-mercadopago`, `verify-admin`.
- Migraciones SQL en `supabase/migrations/` con fecha en el nombre.
- **Vercel** como hosting estático, con `vercel.json` para cache y headers.
- **PWA**: `manifest.json` + `sw.js` (offline, instalable, push) + `pwa-update.js`.
- Tests con `node --test tests/*.test.js`.

## Stack de Rincón Pádel

| Capa | Tecnología |
|---|---|
| Páginas | **HTML5** (una página por sección) |
| Estilos | **CSS propio** con variables (tema oscuro/claro, verde `#00C853`), mobile first. Partido en varios archivos chicos, no uno de 180 KB |
| Lógica | **JavaScript moderno con módulos** (`<script type="module">`, `import/export`), sin framework ni build |
| Base de datos, login, archivos, tiempo real | **Supabase** (proyecto nuevo, limpio) |
| Lógica de servidor | **Supabase Edge Functions** (push, Mercado Pago, tareas de admin) |
| Hosting | **Vercel** (deploy automático desde GitHub) |
| App en el celular | PWA: `manifest.json` + `sw.js` + Web Push |
| Tests | `node --test` para las reglas de pádel (zonas, llaves, resultados, ranking) |
| Repo | `github.com/ZaikoTM/rincon-padel-web` (se borra lo de Python en un commit nuevo) |
| Pagos | **Mercado Pago Checkout Pro** para la seña del 50 % (se reutiliza lo de NikaMed) |
| Bot (futuro) | WhatsApp Business Cloud API → mismas funciones de reserva que la web |

Costo inicial: $0 (planes gratis de Vercel y Supabase) + dominio si querés uno propio.

## Mejoras respecto a NikaMed (para que no crezca desordenado)

1. **Módulos ES**: cada archivo exporta funciones; nada de variables globales sueltas.
2. **Archivos chicos**: ningún HTML ni JS de más de ~500 líneas (en Nika `campus.html` pesa 412 KB e `index.html` 285 KB).
3. **Reglas de pádel separadas de la pantalla** (`js/padel/`), sin tocar el DOM, así se pueden testear.
4. **Componentes reutilizables** hechos con JS (tarjeta de torneo, grilla de turnos, tabla de ranking, chip de categoría) en `js/componentes/`.
5. Seguridad con **Row Level Security** de Supabase desde la primera tabla.
6. Fotos y afiches en **Supabase Storage**, no dentro de la base.

## Estructura de carpetas propuesta

```
RinconPadelpagina/
├── README.md
├── docs/                         ← documentación (esta carpeta)
│   └── referencias/              ← capturas de PadelCalendar
├── index.html                    ← inicio (resumen: próximos torneos, turnos de hoy)
├── turnos.html                   ← grilla + reserva
├── reserva.html                  ← resumen, pago de seña y comprobante
├── mis-reservas.html
├── torneos.html                  ← lista + calendario
├── torneo.html                   ← un torneo (torneo.html?t=open-diciembre-2026)
├── ranking.html
├── clases.html
├── jugador.html                  ← perfil público + H2H
├── mi-cuenta.html
├── login.html
├── admin/
│   ├── index.html                ← panel del club
│   ├── torneos.html              ← crear/editar torneo, zonas, fixture, resultados
│   └── turnos.html               ← agenda del día, reservas manuales, bloqueos, caja
├── css/
│   ├── base.css                  ← variables, tema, tipografía
│   ├── componentes.css           ← tarjetas, chips, botones, tablas
│   └── paginas/                  ← estilos propios de cada página
├── js/
│   ├── supabaseClient.js         ← igual que en Nika
│   ├── auth.js                   ← login, sesión, guardia de admin
│   ├── nav.js                    ← header con pestañas Turnos/Torneos/Ranking/Clases
│   ├── componentes/              ← tarjetaTorneo.js, grillaTurnos.js, tablaRanking.js…
│   ├── paginas/                  ← un archivo por página (torneos.js, ranking.js…)
│   ├── padel/                    ← reglas puras, sin DOM
│   │   ├── disponibilidad.js (horarios libres a partir de canchas, apertura y reservas)
│   │   ├── zonas.js              (armado de zonas 3/4)
│   │   ├── fixture.js            (horarios y canchas)
│   │   ├── llaves.js             (cuadro eliminatorio de cualquier tamaño)
│   │   ├── resultados.js         (2 sets + súper tie-break)
│   │   └── ranking.js
│   └── vendor/                   ← supabase-js local
├── assets/                       ← logo (optimizado), íconos, imágenes
├── manifest.json
├── sw.js
├── vercel.json
├── package.json                  ← solo para tests (node --test)
├── tests/
└── supabase/
    ├── migrations/               ← cambios de base versionados
    ├── functions/                ← crear-reserva, webhook-mercadopago, cancelar-reserva…
    └── seed.sql                  ← datos de prueba
```
