# Rincón Pádel — Página web

Web de **turnos, torneos y clases** de Rincón Pádel, inspirada en PadelCalendar, Clubo y ATC Sports, con la forma de trabajo de NikaMed.

Tecnología: **HTML + CSS + JavaScript** (sin frameworks), **Supabase** (base de datos, login, funciones) y **Vercel** (hosting).

## Estado (14/12/2026)

| Sección | Estado |
|---|---|
| Turnos: grilla de horarios libres (08:00 a 00:30), 1:30 h / 2 h | ✅ Hecho |
| Reserva con seña del 50 % por Mercado Pago ("Rincón Pádel") | ✅ Hecho (en demo el pago se simula) |
| Aviso por WhatsApp a los encargados en cada reserva | ✅ Hecho (CallMeBot; falta activar las claves) |
| Mis reservas / cancelar con 24 h | ✅ Hecho |
| Panel: agenda, reservas manuales, turnos fijos, bloqueos, caja, precios, encargados | ✅ Hecho |
| Torneos: lista, inscripción en 4 pasos, inscriptos, partidos, grilla, zonas, llave | ✅ Hecho |
| Torneos admin: sorteo de zonas, horarios automáticos, resultados, llave | ✅ Hecho |
| Clases: profes con foto y WhatsApp, horarios reservables | ✅ Hecho |
| Ranking | ⏳ Próxima fase |
| Bot de WhatsApp para reservar | ⏳ Fase 8 (la API ya está preparada) |
| Conectar Supabase real + Mercado Pago + subir a GitHub/Vercel | ⏳ Necesita a Estanislao (ver `docs/08-puesta-en-marcha.md`) |

## Probarla ya (modo demo, sin cuentas)

Mientras `js/config.js` no tenga los datos de Supabase, la web funciona en **modo demo**: todo se guarda en el navegador.

```bash
# desde la carpeta RinconPadelpagina
npx serve -l 5173 .          # o: python -m http.server 5173
# abrir http://localhost:5173
```

- Para entrar al panel: **Ingresar → "Entrar como admin (demo)"**.
- El pago de la seña se simula con un botón.
- Panel → Configuración → "Reiniciar datos de prueba" vuelve todo a cero.

Tests de las reglas (horarios, zonas, llaves, resultados, fixture): `npm test`

## Documentación

| Archivo | Qué tiene |
|---|---|
| [docs/01-analisis-proyecto-anterior.md](docs/01-analisis-proyecto-anterior.md) | Qué había en el proyecto viejo y qué se reutilizó |
| [docs/02-referencias-competencia.md](docs/02-referencias-competencia.md) | Qué hace PadelCalendar (capturas en `docs/referencias/`) |
| [docs/03-plan-por-fases.md](docs/03-plan-por-fases.md) | Roadmap: Turnos → Torneos → Clases → Ranking → Bot de WhatsApp |
| [docs/04-stack-y-arquitectura.md](docs/04-stack-y-arquitectura.md) | Tecnologías y estructura de carpetas |
| [docs/05-modelo-de-datos.md](docs/05-modelo-de-datos.md) | Tablas de la base |
| [docs/06-preguntas-abiertas.md](docs/06-preguntas-abiertas.md) | Decisiones tomadas y preguntas pendientes |
| [docs/07-sistema-de-reservas.md](docs/07-sistema-de-reservas.md) | Reservas con seña, avisos a encargados, API para el bot |
| [docs/08-puesta-en-marcha.md](docs/08-puesta-en-marcha.md) | **Paso a paso para publicarla** (Supabase, Mercado Pago, WhatsApp, GitHub, Vercel) |

## Estructura

```
index.html  turnos.html  reserva.html  torneos.html  torneo.html  clases.html
login.html  mi-cuenta.html  admin.html  admin-torneos.html  ranking.html  offline.html
css/            base.css (colores, tipografía) · componentes.css
js/config.js    datos públicos del club y de Supabase  ← completar al publicar
js/padel/       reglas puras + tests: disponibilidad, zonas, llaves, resultados, fixture
js/servicios/   casos de uso: turnos, torneos, clases
js/datos/       backend: supabase.js (real) · demo.js (navegador)
js/paginas/     un archivo por página
js/componentes/ tarjeta de torneo, llave
supabase/       migrations/ (tablas + seguridad) · functions/ (Mercado Pago, WhatsApp)
assets/         logo e íconos
```


## Novedades v3 (14/12/2026)
- **Inicio de club**: portada con foto de la cancha, descripción, características, galería con visor, Instagram (íconos, mosaico y publicaciones reales si se cargan en `CLUB.instagramPosts` de `js/config.js`). Textos del club en `js/config.js` (`CLUB.ciudad`, `CLUB.direccion`, `CLUB.descripcion`).
- **Turnos**: se toca el horario de inicio y después se elige 1:30 h o 2 h (solo las que entran), con precio y seña.
- **Clases**: calendario de días + horarios del profe (libre/ocupado). Clases fijas desde Panel → Turnos fijos → Tipo "Clase fija". Las clases ocupan la cancha en Turnos y al revés.
- **Torneos**: inscripción queda pendiente hasta que el admin la confirma; cupo por categoría; cierre de inscripción; flyer subido desde el panel; formato tradicional o americano a 4 games con tie-break; zonas de 4 ganadores/perdedores (pasan 3, el 1º con ventaja) y zonas de 3 (pasan 2); posiciones editables a mano; llave editable; resultados en vivo (la página se actualiza sola cada 20 s) y fotos por partido.
- `serve.json` desactiva las "URLs limpias" de `npx serve` (sacaban el `?t=` de los links de torneos).
- Probar en local: `npm run dev` → http://localhost:5173

## Novedades v4 (14/12/2026)
- Inicio: datos rápidos en la portada, "Cómo reservar" en 3 pasos, secciones que aparecen al bajar.
- **Cómo llegar:** mapa de Google (Buenos Aires y Cinto, Villaguay) con botones "Cómo llegar" y "Abrir en Google Maps". Dirección también en el pie.
- **Fotos de los torneos:** junta las fotos subidas en el panel y las de los partidos.
- **Instagram:** publicaciones cargadas desde el panel (carrusel con el reproductor oficial) o feed automático con behold.so (`CLUB.instagramFeedUrl`).
- Panel → nueva pestaña **Club e Instagram**. Migración `20261214200000_publicaciones.sql`.
