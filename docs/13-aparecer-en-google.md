# Aparecer en Google ("pádel Villaguay")

Para aparecer arriba cuando alguien busca **"pádel Villaguay"** o **"cancha de pádel"** cerca, lo que más pesa es la **ficha de Google Maps (Perfil de Empresa)** y las **reseñas**. La web ayuda a que Google entienda todo bien y muestre los torneos.

## Cómo aparece hoy (revisado el 29/12/2026)
- "rincón pádel villaguay": la web sale primera y el Instagram segundo.
- "pádel villaguay": la ficha de Maps sale primera del mapa; la web, más abajo.
- "alquiler cancha de pádel villaguay": sale la ficha, la web no. Por eso existe `alquiler-cancha-padel-villaguay.html`.
- La ficha **ya existe** ("Rincon Padel Villaguay", 5,0 con 2 reseñas): no crear otra, reclamarla. Dice que abre a las 12 y otra dirección (Calle Int. A B Cinto 771): hay que corregirla.
- Si cambian los precios de los turnos, cambiarlos también en `alquiler-cancha-padel-villaguay.html` e `index.html` (`tests/google.test.js` avisa si no coinciden con `js/config.js`).

## Fotos y vista previa al compartir (rp-v73)
- `assets/og/*.jpg`: imagen que muestra WhatsApp o Facebook según la página. El mapa del sitio (`sitemap.xml`) lista esas fotos y las de la cancha.
- `/torneo/<slug>` (`api/torneo.mjs`): link para compartir un torneo con su nombre y flyer. Los botones de compartir ya lo usan (`enlaceTorneo` en `js/config.js`).
- La foto de clases con chicos y las fotos de jugadores NO se listan en el mapa de imágenes: antes hay que tener permiso.

## Lo que ya hace la web (hecho, no tenés que tocar nada)
- Cada página tiene título y descripción con "pádel" + "Villaguay".
- Ficha del club para Google (datos estructurados): dirección, ubicación en el mapa, horario 08:00 a 02:30, teléfono, precios de los turnos ($20.000 y $25.000), servicios (cantina, parrilla, duchas…), Instagram y el botón "Reservar".
- Nombre del sitio para Google: **Rincón Pádel** (para que aparezca así y no "rinconpadel.com.ar").
- Cada torneo se publica como **evento deportivo** con su propia dirección. Además hay un **mapa de torneos automático** (`/sitemap-torneos.xml`): cada torneo que cargás aparece solo, sin tocar nada.
- Preguntas frecuentes marcadas para Google, mapa del sitio (`/sitemap.xml`) y robots (no muestra Panel, Mi cuenta, Login ni páginas internas).

## Lo que tenés que hacer vos (una sola vez, gratis)

### Paso 1. Perfil de Empresa de Google (lo MÁS importante) ⏱ 15 min + verificación
1. Entrá a **business.google.com** con la cuenta de Google del club → **Agregar empresa**.
   - Antes buscá "Rincón Pádel Villaguay" en Google Maps: si ya existe una ficha, tocá **"¿Sos el propietario?"** y reclamala en vez de crear otra.
2. Nombre: **Rincón Pádel** (exactamente así, sin agregar palabras como "Villaguay" o "mejor cancha": Google lo penaliza).
3. Categoría principal: **Club de pádel**. Secundarias: *Cancha de pádel* / *Instalación deportiva*.
4. Dirección: **Buenos Aires y Cinto, Villaguay, Entre Ríos** y ajustá el pin donde está la cancha.
5. Teléfono (el mismo que usan para turnos), sitio web **https://rinconpadel.com.ar** y horario: todos los días 08:00 a 02:30.
6. **Verificación**: casi siempre Google pide un **video corto**. Grabalo de un tirón, sin cortes:
   - Arrancá afuera: la calle, la esquina y el cartel o la entrada del club.
   - Entrá y mostrá la cancha, la iluminación, la cantina.
   - Mostrá algo que pruebe que lo manejás vos: abrir con la llave, la caja, el tablero de luces.
   - Si te ofrece otra opción (código por SMS, mail o carta), también sirve.
   - La revisión tarda de unos días a un par de semanas. No cambies el nombre ni la dirección mientras tanto.
7. Cuando esté verificada, completá:
   - **Fotos**: 10 o más (cancha de día y de noche, cantina, parrilla, torneos, el logo como foto de perfil y una portada).
   - **Servicios**: Alquiler de cancha, Clases de pádel, Torneos.
   - **Link de reservas**: `https://rinconpadel.com.ar/r`
   - **Descripción**: podés copiar la del inicio de la web.

### Paso 2. Google Search Console (para que Google lea la web rápido) ⏱ 10 min
1. Entrá a **search.google.com/search-console** → **Agregar propiedad** → elegí **Dominio** → escribí `rinconpadel.com.ar`.
2. Google te da un texto que empieza con `google-site-verification=…`. Copialo.
3. En **Vercel** → proyecto rincon-padel-web → **Settings → Domains** → `rinconpadel.com.ar` → **DNS Records** → **Add**:
   tipo **TXT**, nombre **@**, valor: el texto que copiaste. Guardá.
4. Volvé a Search Console y tocá **Verificar** (si falla, esperá 10 minutos y probá de nuevo).
5. En el menú **Sitemaps**, agregá estos dos, uno por vez:
   - `sitemap.xml`
   - `sitemap-torneos.xml`
6. En **Inspección de URLs** pegá `https://rinconpadel.com.ar/` y tocá **Solicitar indexación**. Repetí con `/turnos.html` y `/torneos.html`.

Listo. En 1 a 3 semanas Google empieza a mostrar la web; la ficha de Maps aparece apenas se verifica.

### Paso 3. Hábitos que suben el puesto (lo que más mueve la aguja)
- **Reseñas en Google**: pedilas después de cada torneo y cada clase (el botón está en la página *El club*). Respondé todas, también las malas. Es el factor nº 1 para Maps.
- Poné **rinconpadel.com.ar** en la bio de Instagram, en cada flyer y en el estado de WhatsApp.
- Cargá cada torneo en la web (aparece solo en Google como evento).
- Subí fotos nuevas a la ficha de Google cada tanto (Google premia las fichas activas).
- Usá en la ficha "Novedades" cuando haya torneo: un post con el flyer y el link al torneo.

## Para revisar que funciona
- Buscá en Google: `site:rinconpadel.com.ar` → muestra las páginas que ya leyó.
- Probá la ficha del club en **search.google.com/test/rich-results** con `https://rinconpadel.com.ar/`.
