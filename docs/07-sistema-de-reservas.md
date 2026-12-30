# Sistema de reservas de turnos (estilo Clubo / ATC Sports)

## Reglas confirmadas
| Regla | Valor |
|---|---|
| Turno corto | **1:30 h — $20.000** |
| Turno largo | **2:00 h — $25.000** |
| Seña para reservar | **50 %** del valor ($10.000 / $12.500), online |
| Saldo | El otro 50 % se paga **en la cancha** |
| Inicio de turnos | **Libre, cada 30 min**: depende de la duración elegida y de lo ya reservado (no hay horarios fijos) |
| Último inicio | **00:30** (termina 02:00 si es de 1:30 h, 02:30 si es de 2 h) |
| No se presenta | La seña **no se devuelve** |
| Cancelación | Turnos fijos: con **24 h** de anticipación |
| Turnos fijos | Ya existen; Estanislao pasa la lista para cargarlos |
| Canchas | **1 cancha** |
| Horario reservable | Inicios de **08:00 a 00:30, todos los días** (lunes a domingo) |
| Medio de pago | **Mercado Pago, misma cuenta que NikaMed**, pero el cobro tiene que decir **Rincón Pádel** |
| Canales | Web ahora, **bot de WhatsApp** más adelante, reservas manuales del admin |

Los precios se guardan en la base (tabla `tarifas`), así el admin los cambia sin tocar código.

## Flujo del jugador (web)
1. Entra a **Turnos**, elige día y duración (1:30 / 2 h).
2. Ve los horarios libres por cancha (verde = libre, gris = ocupado).
3. Toca un horario → resumen: cancha, día, hora, precio, seña.
4. Si no está logueado, se loguea o deja nombre + celular.
5. Se crea la reserva en estado **`pendiente_pago`** y el horario queda **retenido 10 min**.
6. Paga la seña en **Mercado Pago** (Checkout Pro: tarjeta, dinero en cuenta, etc.).
7. Mercado Pago avisa al servidor (webhook) → reserva **`confirmada`** → pantalla de éxito + comprobante.
8. Si no paga en 10 min → **`expirada`** y el horario vuelve a estar libre.

## Aviso por WhatsApp a los encargados
Cada vez que una reserva queda **confirmada** (pago aprobado o carga manual), el servidor manda un WhatsApp a los encargados de la cancha:

| Encargado | WhatsApp | Formato internacional |
|---|---|---|
| Augusto | 345 545-4907 | 5493455454907 |
| Horacio | 345 540-2187 | 5493455402187 |

Los números se guardan en la tabla `encargados` de la base (solo la lee el servidor), **no** en el código de la página. Se pueden agregar o quitar encargados desde el panel.

Mensaje de ejemplo:
> 🎾 *Nueva reserva — Rincón Pádel*
> Sáb 20/12 · 21:00 a 22:30 (1:30 h)
> Juan Pérez · 345 5xx-xxxx
> Seña pagada: $10.000 · Saldo en cancha: $10.000

Opciones para enviarlo:
| Opción | Costo | Pros | Contras |
|---|---|---|---|
| **CallMeBot** (Fase 3) | Gratis | Se activa en 2 minutos: cada encargado manda un mensaje al bot y recibe su clave | Servicio de terceros sin garantía; sirve solo para avisos a números propios |
| **WhatsApp Cloud API de Meta** (Fase 8) | Mensajes de plantilla tipo "utility", unos pocos centavos de dólar cada uno | Oficial, confiable, es la misma vía que usará el bot de reservas | Requiere número dedicado, cuenta de Meta Business verificada y plantillas aprobadas |

Propuesta: arrancar con **CallMeBot** y pasar a **Cloud API** cuando se haga el bot (Fase 8), sin cambiar nada más: el envío está en una sola función (`notificar-encargados`). Como respaldo, el aviso también queda en el panel de admin.

## Flujo del admin
- Grilla del día con todas las canchas y estados (libre, retenido, confirmado, bloqueado, turno fijo).
- Crear reserva manual (sin seña online, con nota "pagó en efectivo/transferencia").
- Bloquear horarios (torneo, clase, mantenimiento).
- Cancelar / mover reservas; marcar saldo cobrado.
- Turnos fijos semanales (ej. "Martes 21:00, cancha 1, Pérez").
- Resumen de caja: señas cobradas online, saldos cobrados.

## Estados de una reserva
`pendiente_pago` → `confirmada` → `jugada` (o `ausente`)
`pendiente_pago` → `expirada`
`confirmada` → `cancelada` (con o sin devolución de seña, según política)

## Cómo se evita la doble reserva
En Postgres (Supabase) una **restricción de exclusión** sobre `(cancha, rango horario)` para reservas activas: la base rechaza cualquier reserva que se superponga, aunque dos personas toquen el mismo horario en el mismo segundo. No depende del código de la página.

## API pensada para la web y para el bot de WhatsApp
Toda la lógica de reservas vive en el servidor (funciones de Postgres + Supabase Edge Functions), no en la página. La web y el bot llaman a las mismas funciones:

| Función | Qué hace | La usa |
|---|---|---|
| `disponibilidad(fecha, duracion)` | Devuelve horarios libres por cancha | Web, bot |
| `crear-reserva` | Valida, retiene el horario 10 min y crea el link de pago de Mercado Pago | Web, bot |
| `webhook-mercadopago` | Recibe el pago y confirma la reserva | Mercado Pago |
| `cancelar-reserva` | Cancela según política | Web, bot, admin |
| `mis-reservas(celular)` | Lista reservas del jugador | Web, bot |
| `liberar-vencidas` (automática cada minuto) | Pasa a `expirada` lo no pagado | Sistema |
| `notificar-encargados` | WhatsApp a Augusto y Horacio con cada reserva confirmada | Sistema (webhook, admin) |

El bot (Fase 8) solo traduce el chat a estas llamadas: "mañana 21hs 2 horas" → `disponibilidad` → el jugador elige → `crear-reserva` → se le manda el link de pago por WhatsApp. Por eso el jugador se identifica por **celular**, que es lo que tiene el bot.

NikaMed ya cobra las suscripciones premium con Mercado Pago usando las Edge Functions `crear-preferencia` y `webhook-mercadopago`: se copian y se adaptan (en vez de activar premium, confirman la reserva). Se usa **la misma cuenta de Mercado Pago que NikaMed**. Para que el jugador vea que paga a Rincón Pádel y para no mezclar los cobros:
- Título del ítem: `Rincón Pádel – Seña turno 1:30 h – Sáb 20/12 21:00`.
- `statement_descriptor`: `RINCONPADEL` (lo que aparece en el resumen de la tarjeta).
- `external_reference`: `RP-<id de reserva>`, para distinguirlo de los pagos de NikaMed.
- `notification_url`: apunta al webhook **del proyecto Supabase de Rincón Pádel**, no al de NikaMed.
- `back_urls`: vuelven a la web de Rincón Pádel.

## Pendiente de definir (ver 06-preguntas-abiertas.md)
- Si un turno **no fijo** se puede cancelar y con cuánta anticipación (propuesta: 24 h igual que los fijos, con la seña como crédito).
- Lista de turnos fijos actuales.

## Con 1 cancha, cómo se ve la grilla
Como hay una sola cancha, la página de Turnos muestra **una lista por día** (como PadelCalendar): botones con las horas de inicio libres para la duración elegida. Los inicios van cada 30 min y solo se muestran los que **entran completos** antes de la próxima reserva. Si un turno de 1:30 empieza 19:00, ocupa hasta 20:30 y la grilla ya no ofrece 19:30 ni 20:00 para nadie. El modelo igual soporta más canchas si algún día se agregan.

## Implementado (14/12/2026)
- Web: `turnos.html` → `reserva.html` (comprobante / espera del pago) → `mi-cuenta.html` (mis reservas, cancelar con 24 h).
- Panel: `admin.html` (agenda, reserva manual, "cobré el saldo", "no vino", turnos fijos con "no viene esta semana" y su motivo, día de lluvia (tabla `cancelaciones`, estadísticas en Panel → Lluvia y cancelaciones), bloqueos, caja, precios, encargados, avisos enviados).
- Base: `supabase/migrations/20261214120000_esquema_inicial.sql` (restricción de exclusión anti doble reserva, funciones `crear_reserva_pendiente`, `ocupacion_publica`, `cancelar_mi_reserva`, `reservar_clase`).
- Servidor: `supabase/functions/crear-reserva`, `webhook-mercadopago`, `notificar-encargados`, `reservar-clase`.
- Si un pago llega tarde y el horario ya se ocupó, la reserva queda como `pago_sin_turno` y se avisa a los encargados para devolver o reubicar.
- Cobro de turnos fijos: Agenda → "Cobré el turno". Cada fecha se cobra aparte (tabla `fijo_cobros`, id = turno fijo + fecha). Suman en Caja, Estadísticas e Informes; sin cobrar cuentan como deuda desde el 29/12/2026.
