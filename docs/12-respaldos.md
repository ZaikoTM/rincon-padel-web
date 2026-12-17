# Copias de seguridad

Hay **dos copias**, que se complementan:

## 1. Automática todos los días (GitHub Actions, gratis)

El archivo `.github/workflows/respaldo.yml` exporta la base de datos de Supabase todos los días a las **03:00** (hora Argentina). La copia queda **cifrada** y se guarda **30 días** en GitHub → pestaña **Actions** → "Respaldo diario" → cada ejecución → *Artifacts*.

### Activarla (una sola vez, 5 minutos)

1. **Cadena de conexión de Supabase**: Supabase → tu proyecto → botón **Connect** (arriba) → pestaña *Connection string* → elegí **Session pooler** → copiala. Reemplazá `[YOUR-PASSWORD]` por la contraseña de la base de datos (si no la recordás: Project Settings → Database → *Reset database password*; eso no afecta a la web).
2. GitHub → repo `rincon-padel-web` → **Settings → Secrets and variables → Actions → New repository secret**:
   - `SUPABASE_DB_URL` = la cadena del paso 1.
   - `RESPALDO_CLAVE` = una frase larga inventada por vos (ej. 5 palabras). **Guardala** (en el celu, en un papel): sin ella la copia no se puede abrir.
3. GitHub → **Actions** → "Respaldo diario" → **Run workflow** para probarla. Tiene que terminar en verde ✅.

> No pegues esas claves en el chat ni en ningún archivo del proyecto: solo en los secretos de GitHub.
>
> GitHub pausa las tareas programadas si el repo pasa 60 días sin cambios. Si eso pasa, entrá a Actions y tocá "Enable workflow".

### Qué incluye

- Todo el esquema `public` (turnos, reservas, torneos, inscripciones, jugadores, clases, alumnos, reseñas, configuración…).
- `auth` (las cuentas de usuarios, para que puedan seguir entrando).
- `storage` (la lista de archivos). **Las fotos en sí** quedan en Supabase Storage; para copiarlas, Supabase → Storage → bucket `publico` → descargar carpetas.

### Restaurar (solo si pasó algo grave)

1. Descargá el artefacto del día que quieras desde Actions y descomprimí el zip.
2. Descifrá: `gpg -o respaldo.dump -d rinconpadel-AAAA-MM-DD_HHMM.dump.gpg` (pide la RESPALDO_CLAVE).
3. Restaurá **en un proyecto de Supabase nuevo o vacío** (nunca encima del que funciona sin pedir ayuda):
   `pg_restore --no-owner --no-privileges --clean --if-exists -d "CADENA_DE_CONEXION" respaldo.dump`

## 2. Manual desde el Panel (cuando quieras)

Panel → **Informes** → **"⬇️ Descargar copia de los datos"**: baja un archivo `.json` con todas las tablas del club (incluye celulares: guardalo en un lugar privado). Sirve para tener una copia en tu compu o para revisar datos.

## 3. Supabase

El plan gratis de Supabase **no** guarda copias que puedas restaurar vos. El plan Pro (USD 25/mes) suma copias diarias de 7 días con un clic para restaurar. Con la copia automática de GitHub no hace falta por ahora.
