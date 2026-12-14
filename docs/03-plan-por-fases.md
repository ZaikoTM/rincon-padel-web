# Plan por fases

Decisiones de Estanislao (14/12/2026):
- La web es **solo de Rincón Pádel** (un club).
- Orden: **Turnos primero, Torneos después**. Las dos tienen que estar completas antes de pasar a lo demás.
- Turnos: el jugador ve los horarios libres y **reserva y paga una seña del 50 %** desde la web, como Clubo o ATC Sports.
- A futuro, un **bot de WhatsApp** que muestre horarios libres y reserve. La API se diseña desde el inicio pensando en eso.
- Se reutiliza el repo **github.com/ZaikoTM/rincon-padel-web**, borrando lo viejo (Python).

Regla: cada fase es chica, termina **publicada** y se prueba en el celular antes de seguir.

| Fase | Nombre | Duración estimada | Resultado visible |
|---|---|---|---|
| 0 | Planificación | ahora | Documentación aprobada |
| 1 | Base del proyecto | 1 semana | Web publicada con diseño, pestañas y login |
| 2 | Turnos: grilla y panel del club | 1–2 semanas | Grilla de horarios libres; el club carga reservas a mano |
| 3 | Turnos: reserva online con seña | 2 semanas | El jugador reserva y paga el 50 % con Mercado Pago |
| 4 | Turnos: gestión completa | 1 semana | Cancelaciones, turnos fijos, cobro del saldo, recordatorios |
| 5 | Torneos: publicación e inscripción | 2 semanas | Crear torneo, inscribirse, ver inscriptos |
| 6 | Torneos: zonas, fixture y llaves | 2 semanas | Torneo completo en la web, resultados en vivo |
| 7 | Ranking | 1 semana | Ranking por categoría |
| 8 | Bot de WhatsApp | 2 semanas | Consultar horarios y reservar por WhatsApp |
| 9 | Extras | a definir | Clases, perfiles/H2H, app instalable con push, Super 8, clima |

Las fases 1 a 6 son el objetivo principal (**Turnos + Torneos completos**).

> **Estado 14/12/2026:** fases 1 a 6 programadas y probadas en modo demo, más **Clases** (pedido de Estanislao: profes con foto, WhatsApp y horarios reservables). Falta conectar las cuentas reales (ver `08-puesta-en-marcha.md`). Siguiente: Ranking y bot de WhatsApp.

---

## Fase 1 — Base del proyecto
- Limpiar el repo `rincon-padel-web` (se borra lo de Python en un commit nuevo; el historial queda guardado).
- Estructura HTML/CSS/JS como NikaMed, proyecto Supabase nuevo, deploy automático en Vercel.
- Diseño base: tema oscuro/claro, negro + verde, logo, pestañas **Turnos · Torneos · Ranking · Clases**, mobile first.
- Login del jugador (nombre, celular, email) y roles: jugador / admin.
- ✅ Listo cuando: entrás desde el celular, te logueás y ves tu perfil.

## Fase 2 — Turnos: grilla y panel del club
- Configuración del club: canchas, horario de apertura por día, duraciones (1:30 h y 2 h) y precios.
- Página **Turnos**: elegís día y duración, ves los horarios libres por cancha (estilo PadelCalendar/ATC).
- **Panel de admin**: grilla del día con todas las canchas; crear reserva manual (por teléfono o presencial), bloquear horarios (mantenimiento, torneo, clase), cancelar.
- ✅ Listo cuando: el club maneja su agenda desde la web y los jugadores ven lo libre en tiempo real.

## Fase 3 — Turnos: reserva online con seña
- El jugador elige horario → confirma → paga **50 %** con **Mercado Pago**.
- El horario queda **retenido unos minutos** mientras paga; si no paga, se libera solo.
- Mercado Pago avisa el pago (webhook) → la reserva pasa a **confirmada** → comprobante en pantalla.
- Imposible que dos personas reserven la misma cancha a la misma hora (lo controla la base).
- **Aviso por WhatsApp a los encargados** (Augusto y Horacio) con cada reserva confirmada.
- ✅ Listo cuando: un jugador reserva y paga de punta a punta desde el celular.

## Fase 4 — Turnos: gestión completa
- "Mis reservas": ver, cancelar según la política del club.
- Admin: marcar saldo cobrado en el club, ver ingresos del día/semana, **turnos fijos** semanales.
- Recordatorio antes del turno, **alerta de turnos** ("avisame si se libera").

## Fase 5 — Torneos: publicación e inscripción
- Admin: crear torneo (fechas, afiche, categorías, cupo, precio).
- Lista de torneos con tarjetas (chips de categorías, estado) y página propia de cada torneo.
- Inscripción de pareja con validación de categoría; ver inscriptos; pago confirmado (a mano o Mercado Pago, se reutiliza lo de la Fase 3).
- Las canchas usadas por el torneo se **bloquean automáticamente** en Turnos.

## Fase 6 — Torneos: zonas, fixture y llaves
- Zonas de 3/4 (lógica del proyecto viejo, mejorada), con ajuste manual.
- Fixture automático con las canchas y horarios del club.
- Carga de resultados (2 sets + súper tie-break), tabla de posiciones, llave de cualquier tamaño, actualización en vivo.

## Fase 7 — Ranking
- Puntos por instancia, ranking por categoría y año, PTS, G/P, efectividad, buscador.

## Fase 8 — Bot de WhatsApp
- WhatsApp Business Cloud API (Meta) conectado a las **mismas funciones** que usa la web (ver `07-sistema-de-reservas.md`).
- "¿Qué turnos hay mañana a la noche?" → lista de horarios → elige → link de pago de la seña → confirmación.

## Clases (hecho, adelantado)
- Profes con foto, descripción, precio y WhatsApp. Horarios semanales de clase que se ofrecen solo si la cancha está libre; al reservar ocupan la cancha y se avisa a los encargados. La clase se paga al profe (supuesto: sin seña online).

## Fase 9 — Extras
- Perfiles de jugador e H2H, app instalable con notificaciones push, Super 8, calendario con clima y feriados, galería de fotos, partido en vivo.
