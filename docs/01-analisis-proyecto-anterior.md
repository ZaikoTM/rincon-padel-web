# Análisis del proyecto anterior

Carpeta: `C:\Users\Augusto\Desktop\Programacion\Proyecto 4 - Torneos Rincon Padel`

## Qué hay

| Archivo | Descripción |
|---|---|
| `app.py` (≈3.000 líneas, 155 KB) | Toda la app en **un solo archivo de Streamlit**: UI, lógica, base de datos y admin |
| `generarzonasexcel.py` | Script que arma un Excel "simulador" del torneo (carga de resultados, posiciones, llaves) |
| `Torneo_Rincon_Padel.xlsx` | Excel generado: hojas *Cronograma y Resultados*, *Posiciones Automáticas*, *Llaves Lunes* |
| `torneos_padel.db` | SQLite viejo (casi vacío: 1 torneo de prueba) |
| `assets/logo_rincon.png` | Logo del club (**6,7 MB**, hay que optimizarlo) |
| `.streamlit/config.toml` | Tema oscuro, color primario `#00C853` (verde) |
| `.streamlit/secrets.toml` | Credenciales de Supabase y admin (**no se copia**; ver nota de seguridad) |
| `db_manager.py` | Vacío |
| `RinconPadel_Web/` | Carpeta vacía |

Stack: Streamlit + pandas + SQLAlchemy + psycopg2 contra **Supabase (Postgres)**.

## Funcionalidades que existían

- **Navegación** (sidebar): Torneos y Eventos · Jugadores · Ranking · Mi Panel · Admin.
- **Jugadores**: registro con DNI, celular, contraseña, categoría actual/anterior, foto; login; estado de cuenta "Pendiente"; perfil; comparativa **H2H**.
- **Torneos**: calendario, inscripción de parejas (con validación de categoría), clasificación por zonas, llave final, grilla de horarios, partidos jugados.
- **Admin**: gestión de torneo, configuración, fotos (con marca de agua), carga de puntos de ranking, administración de socios, **control de partido en vivo** (banner en la home), modo mantenimiento.
- **Ranking** oficial por categoría.
- Links de **WhatsApp** con mensaje armado.

## Por qué no terminó de funcionar (diagnóstico)

1. **Streamlit no está hecho para una web pública con muchos usuarios**: recarga todo el script en cada clic, es lento en celular, la navegación no tiene URLs propias (no se puede compartir el link de un torneo) y el diseño es limitado.
2. **Un archivo gigante**: UI + SQL + reglas mezclados → difícil de arreglar sin romper otra cosa. El historial de git lo muestra: 7 commits seguidos de "solución definitiva" a la conexión con la base.
3. **Base de datos frágil**: las tablas se crean con `CREATE TABLE IF NOT EXISTS` + `ALTER TABLE` al arrancar la app; parejas y ganadores se guardan **como texto** ("Pérez - Gómez") en vez de referenciar jugadores → no se puede calcular bien ranking ni historial.
4. **Llave fija de 16** (octavos → final) y zonas solo de 3 o 4; no se adapta a otra cantidad de parejas.
5. **Tabla de posiciones incompleta**: no parsea sets/games (está comentado en el código), solo suma 3 pts al ganador y 1 al perdedor.
6. **Seguridad**: contraseñas con SHA-256 sin sal; el admin es un usuario/clave fijo en secrets; mezcla de estilos de parámetros SQL (`%s` y `:nombre`).
7. **Fotos guardadas dentro de la base** (BYTEA) → base pesada y lenta.

## Qué se reutiliza

| Se reutiliza | Cómo |
|---|---|
| **Reglas de negocio** | Se pasan a TypeScript y se prueban: armado de zonas de 3/4 maximizando las de 4; todos contra todos; asignación de horarios en slots de 1h15; avance de ganadores en la llave; validación de categoría (no podés jugar una categoría más baja que la tuya). |
| **Formato de resultado** | 2 sets + **súper tie-break** (del Excel). Desempate por sets y games. |
| **Modelo de datos** | Las mismas entidades (jugadores, torneos, inscripciones, zonas, partidos, ranking, fotos) pero normalizadas. Ver `05-modelo-de-datos.md`. |
| **Identidad visual** | Tema oscuro + verde `#00C853` + logo (optimizado a WebP/SVG). |
| **Ideas de producto** | H2H, partido en vivo, marca de agua en fotos, modo mantenimiento, link de WhatsApp. |
| **Cuenta de Supabase** | Si querés, usamos un **proyecto nuevo** de Supabase (base limpia). |

**No se reutiliza**: el código de Streamlit/UI, la conexión SQLAlchemy, el SQLite.

## Nota de seguridad

`.streamlit/secrets.toml` está en el `.gitignore`, así que en principio no se subió a GitHub. No copié esas claves a la carpeta nueva: el proyecto nuevo usará variables de entorno propias.
