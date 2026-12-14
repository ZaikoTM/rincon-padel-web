# Puesta en marcha (para publicar la web)

Todo esto lo hace Estanislao (son cuentas suyas). Nada se publicó ni se conectó todavía.

**Dominio:** `rinconpadel.com.ar` (ya pagado en NIC Argentina). La web queda en **https://rinconpadel.com.ar** y `www.rinconpadel.com.ar` redirige ahí.

**Orden recomendado:** 1 Supabase → 2 Funciones (Mercado Pago) → 3 WhatsApp → 4 GitHub → 5 Vercel + dominio → 6 Datos reales. Se puede hacer todo en una tarde; lo único que tarda es la delegación del dominio (de minutos a 48 h).

## 1. Supabase (base de datos y login) — 10 min
Se reutiliza el **proyecto viejo de Rincón Pádel** (decisión de Estanislao, 14/12/2026):
1. Exportar lo que se quiera guardar: Table Editor → cada tabla → **Export → Export to CSV**.
2. SQL Editor → pegar y correr `supabase/herramientas/vaciar-proyecto-viejo.sql` (borra las tablas viejas; no toca usuarios ni archivos). Al final tiene que mostrar `0`.
3. **SQL Editor** → pegar y ejecutar `supabase/instalar-todo.sql` (junta todo lo de abajo en un solo archivo) — **HECHO 14/12/2026** en el proyecto `lrwadohtbpdjnfduiqlv`. Equivale a correr, en este orden:
   1. `supabase/migrations/20261214120000_esquema_inicial.sql`
   2. `supabase/migrations/20261214180000_club_clases_torneos.sql` (clases fijas, torneos configurables, en vivo, fotos y el bucket público `publico` de Storage para flyers y fotos)
   3. `supabase/migrations/20261214200000_publicaciones.sql` (publicaciones de Instagram y fotos del club que se cargan desde el panel)
   4. `supabase/migrations/20261214210000_turnos_fijos_del_club.sql` (los 7 turnos fijos semanales del club; los celulares se completan desde el panel)

   Después, si el proyecto viejo tenía usuarios: correr `supabase/herramientas/perfiles-usuarios-existentes.sql`.

   Las clases no vienen cargadas: el admin las carga desde Panel → Clases → **+ Cargar clases**.
   Crea todas las tablas, la seguridad, la regla anti doble reserva, los precios ($20.000 / $25.000) y los encargados (Augusto y Horacio).
4. **Settings → API**: copiar `Project URL` y `anon public key` en `js/config.js` → `SUPABASE.url` y `SUPABASE.anonKey`. (La anon key es pública por diseño.)
5. **Authentication → URL Configuration**:
   - **Site URL**: `https://rinconpadel.com.ar`
   - **Redirect URLs** (agregar las tres): `https://rinconpadel.com.ar/**`, `https://www.rinconpadel.com.ar/**` y la de prueba de Vercel `https://rincon-padel-web.vercel.app/**` (o como se llame el proyecto en Vercel).
   Sirven para los links de "recuperar contraseña" y confirmar email.
6. Crear tu cuenta desde la web (Ingresar → Crear cuenta) y hacerte admin en el SQL Editor:
   ```sql
   update public.perfiles set rol = 'admin' where email = 'TU_EMAIL';
   ```

## 2. Funciones del servidor (Mercado Pago y WhatsApp)
Con la Supabase CLI (como en NikaMed):
```bash
supabase link --project-ref <ref-del-proyecto>
supabase secrets set MP_ACCESS_TOKEN=<access token de producción de la cuenta de NikaMed> SITE_URL=https://rinconpadel.com.ar
supabase functions deploy crear-reserva webhook-mercadopago notificar-encargados reservar-clase
```
- Es **la misma cuenta de Mercado Pago que NikaMed**. Cada pago sale como "Rincón Pádel – Seña turno…" y con `RINCONPADEL` en el resumen de la tarjeta. Los avisos de pago de Rincón Pádel van a su propio webhook, así que NikaMed no se entera de estos pagos ni al revés.
- Opcional: en Mercado Pago → Tus integraciones → Webhooks, copiar la "clave secreta" y cargarla como `MP_WEBHOOK_SECRET` para validar la firma.
- **No pegues las claves en el chat**: cargalas directamente con el comando de arriba.
- **URLs de Mercado Pago** (no hay que cargarlas a mano en Mercado Pago, las arma la función en cada pago):
  - Vuelta después de pagar (`back_urls`): `https://rinconpadel.com.ar/reserva.html?id=…` → salen de `SITE_URL`.
  - Aviso de pago (webhook, `notification_url`): `https://<ref-del-proyecto>.supabase.co/functions/v1/webhook-mercadopago` → es la dirección de Supabase, **no cambia con el dominio**.
  - Si en algún momento cambiás de dominio, solo hay que volver a correr `supabase secrets set SITE_URL=…` (no hace falta volver a desplegar).
- `SITE_URL` también decide desde qué página se permite llamar a las funciones (CORS). Por eso tiene que ser exactamente `https://rinconpadel.com.ar`, sin barra al final. Mientras probás con la dirección de Vercel, podés poner esa y cambiarla cuando el dominio ande.

## 3. Aviso por WhatsApp a los encargados (CallMeBot, gratis)
Cada encargado (Augusto 345 545-4907 y Horacio 345 540-2187), desde su celular:
1. Entra a callmebot.com → sección **WhatsApp API** y sigue los pasos: agendar el número del bot y mandarle el mensaje de activación que indica la página.
2. Recibe una **apikey** por WhatsApp.
3. En la web: **Panel → Configuración → Encargados → Editar** y pega su clave.

Desde ese momento les llega un WhatsApp con cada reserva confirmada (y con cada clase reservada). En el panel, "Avisos enviados" muestra si salió bien o el error.
Más adelante (Fase 8, bot de WhatsApp) se pasa a la API oficial de Meta cambiando un solo archivo: `supabase/functions/_shared/whatsapp.ts`.

## 4. GitHub (repo `ZaikoTM/rincon-padel-web`)
Se reutiliza el repo del proyecto viejo. Desde la carpeta `RinconPadelpagina`:
```bash
git init
git remote add origin https://github.com/ZaikoTM/rincon-padel-web.git
git fetch origin
git checkout -b main
git reset --soft origin/main        # mantiene el historial viejo
git add -A
git commit -m "Nueva web de Rincón Pádel (HTML + Supabase): turnos, torneos y clases"
git push origin main
```
Este commit borra los archivos de Python (app.py, etc.) y deja la web nueva. El historial viejo sigue guardado en GitHub por si hace falta.
(Si preferís que lo haga yo, conectá GitHub en claude.ai y avisame.)

## 5. Vercel (publicar) y dominio rinconpadel.com.ar

### 5.1 Publicar en Vercel
1. vercel.com → entrar con GitHub → **Add New → Project** → importar `rincon-padel-web`.
2. Framework: **Other**. Sin build command. Output: la raíz. **Deploy**.
3. Queda andando en una dirección de prueba tipo `https://rincon-padel-web.vercel.app`. Probala entera antes del dominio.
4. Cada `git push` vuelve a publicar solo.

### 5.2 Conectar el dominio en Vercel
1. En el proyecto: **Settings → Domains → Add** → escribir `rinconpadel.com.ar` → elegir la opción recomendada (que `www` redirija al dominio sin www).
2. Vercel muestra que falta configurar el DNS. Para un `.com.ar` lo más simple es **usar los nameservers de Vercel** (NIC Argentina no tiene un editor de registros DNS, solo delega):
   - `ns1.vercel-dns.com`
   - `ns2.vercel-dns.com`

### 5.3 Delegar el dominio en NIC Argentina
1. Entrar a **nic.ar** con tu clave fiscal (o Mi Argentina) → **Mis dominios** → `rinconpadel.com.ar`.
2. Ir a **Delegaciones** (o "Delegar") → cargar los dos servidores de arriba (`ns1.vercel-dns.com` y `ns2.vercel-dns.com`). Las IP no hacen falta. Confirmar.
3. Esperar: suele tardar de minutos a unas horas (como máximo 48 h). En Vercel → Domains aparece **Valid Configuration** cuando está listo, y Vercel pone el certificado HTTPS solo.

> Si más adelante querés mail con el dominio (ej. `turnos@rinconpadel.com.ar`), los registros del proveedor de mail (MX, etc.) se cargan en Vercel → Domains → `rinconpadel.com.ar` → **DNS Records**.

### 5.4 Cuando el dominio ya anda
- [ ] Supabase → Authentication → Site URL = `https://rinconpadel.com.ar` (paso 1.5).
- [ ] `supabase secrets set SITE_URL=https://rinconpadel.com.ar` (si probaste antes con la de Vercel).
- [ ] Hacer una reserva de prueba y pagar la seña: al terminar, Mercado Pago tiene que volver a `rinconpadel.com.ar/reserva.html`.
- [ ] Probar "Olvidé mi contraseña": el mail tiene que traer un link a `rinconpadel.com.ar`.
- [ ] Compartir el link por WhatsApp y ver que salga la vista previa con la foto de la cancha.
- [ ] (Opcional) Google Search Console → agregar `rinconpadel.com.ar` y enviar `https://rinconpadel.com.ar/sitemap.xml`.
- [ ] Poner el link en la bio de Instagram y bajar la app vieja `rinconpadel.streamlit.app`.

### Qué ya quedó preparado en el código para el dominio
- `js/config.js` → `CLUB.sitio = "https://rinconpadel.com.ar"`.
- Vista previa al compartir (Open Graph): imagen `assets/og-rinconpadel.jpg` (1200×630, foto de la cancha + logo) y direcciones con el dominio en todas las páginas.
- Páginas públicas con `canonical`; las privadas (panel, mi cuenta, login, reserva) con `noindex` para que Google no las muestre.
- `robots.txt` y `sitemap.xml` con el dominio.
- `vercel.json`: `www.rinconpadel.com.ar` → `rinconpadel.com.ar` (redirección permanente).
- Si algún día cambia el dominio, buscar `rinconpadel.com.ar` en todo el proyecto y reemplazarlo (HTML, `robots.txt`, `sitemap.xml`, `vercel.json`, `js/config.js`).

## 6. Cargar datos reales
- **Turnos fijos** actuales: Panel → Turnos fijos.
- **Profes**: Panel → Clases (foto, WhatsApp, precio y horarios).
- **WhatsApp del club** para el botón flotante: `js/config.js` → `CLUB.whatsapp`.
- Primer torneo: Panel → Torneos → Nuevo torneo.

## Qué falta probar con las cuentas reales
- Pago real de punta a punta con Mercado Pago (en demo está simulado).
- Envío real de WhatsApp por CallMeBot.
- Las Edge Functions no se pudieron ejecutar acá (no hay Supabase real); la base de datos sí se probó en un Postgres local: anti doble reserva, turnos fijos, rango 08:00–00:30, permisos y cancelación con 24 h.


## Instagram en el inicio

Hay dos formas, se pueden usar juntas:

1. **Sin cuentas extra (ya funciona):** Panel → **Club e Instagram** → pegar el link de cada publicación (en Instagram: ⋯ → Copiar enlace). Se ven en el inicio con el reproductor oficial de Instagram (fotos, carrusel, video y texto). Ahí también se suben fotos de los torneos.
2. **Feed completo y automático (opcional):** Instagram no deja leer todo el perfil sin una conexión autorizada por el dueño de la cuenta. La forma más simple es **behold.so**: crear cuenta, conectar @rinconpadel.vg (tiene que ser cuenta profesional o de creador), crear un feed tipo **JSON** y copiar su URL en `js/config.js` → `CLUB.instagramFeedUrl`. Esa URL no es una clave secreta. Desde ahí, cada publicación nueva aparece sola en el inicio.
