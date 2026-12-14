# Ingresar con Google (Rincón Pádel)

El botón "Continuar con Google" ya está en `login.html`. En modo demo avisa que todavía no está activo.
Para que funcione en la web real hay que hacer estos pasos **una sola vez**. No toca nada de NikaMed: se crea un cliente nuevo, solo para Rincón Pádel.

> Ninguna clave secreta va en el código ni en el chat. El "Client secret" de Google se pega **solo** en Supabase.

## 1. Google Cloud: proyecto y pantalla de consentimiento

1. Entrá a https://console.cloud.google.com/ con la cuenta del club.
2. Arriba, en el selector de proyectos: **Proyecto nuevo** → nombre `Rincon Padel` → Crear. (No uses el proyecto de Nika: así cada web muestra su propio nombre y logo.)
3. Menú → **Google Auth Platform** (o "APIs y servicios → Pantalla de consentimiento de OAuth") → **Comenzar**.
   - Nombre de la app: **Rincón Pádel**
   - Correo de asistencia: el del club.
   - Público: **Externo**.
   - Contacto del desarrollador: tu email.
4. En **Desarrollo de la marca (Branding)**:
   - Logotipo: subí `assets/icons/icon-512.png` (cuadrado, 120×120 o más).
   - Página principal: `https://rinconpadel.com.ar`
   - Política de privacidad: `https://rinconpadel.com.ar/privacidad.html`
   - Condiciones del servicio: `https://rinconpadel.com.ar/terminos.html`
   - Dominios autorizados: `rinconpadel.com.ar` y `supabase.co`
5. En **Público**: tocá **Publicar app** (pasa de "Prueba" a "En producción"). Con los permisos básicos (email y perfil) no hace falta revisión larga. El logo se muestra después de que Google verifique la marca (unos días).

## 2. Google Cloud: credenciales

1. **Clientes** → **Crear cliente** → tipo **Aplicación web** → nombre `Rincón Pádel web`.
2. **Orígenes de JavaScript autorizados**:
   - `https://rinconpadel.com.ar`
   - `http://localhost:5173` (para probar en tu PC)
3. **URI de redireccionamiento autorizados** (una sola):
   - `https://lrwadohtbpdjnfduiqlv.supabase.co/auth/v1/callback`
4. Crear. Copiá el **ID de cliente** y el **Secreto del cliente** (no los pegues en el chat).

## 3. Supabase

1. Supabase → tu proyecto → **Authentication → Sign In / Providers → Google** → activar.
2. Pegá el **Client ID** y el **Client Secret** → Save.
3. **Authentication → URL Configuration**:
   - Site URL: `https://rinconpadel.com.ar`
   - Redirect URLs: agregá `https://rinconpadel.com.ar/**` y `http://localhost:5173/**`
4. Corré en el SQL Editor la migración `supabase/migrations/20261214230000_cuentas_jugadores.sql` (si todavía no la corriste). Hace que el registro con Google cree el perfil con nombre, apellido y foto de Google.

## 4. Cómo queda para el jugador

- Toca **Continuar con Google**, elige su cuenta y vuelve a la web ya ingresado.
- La primera vez, en **Mi cuenta** le aparece "Falta tu celular" para que lo cargue (Google no lo comparte y lo necesitamos para reservas y avisos por WhatsApp).
- Si ya tenía cuenta con el mismo email, Supabase une las dos.

## Notas

- En la pantalla de Google puede decir "ir a lrwadohtbpdjnfduiqlv.supabase.co". Para que diga `rinconpadel.com.ar` hace falta el "Custom domain" de Supabase (plan pago). Es opcional.
- Si algo falla, la web muestra "No se pudo ingresar con Google. Probá de nuevo o usá tu email."
