# Referencias: qué hace PadelCalendar

Capturas en `docs/referencias/padelcalendar-01..08.png` (14/12/2026). También tomamos como referencia **Clubo** y **ATC Sports** (reserva y pago de canchas por club).

## Estructura general
- Una sola página con 4 pestañas arriba: **Turnos · Torneos · Ranking · Clases**.
- Tema oscuro, acento verde, tarjetas redondeadas. Botón flotante de **WhatsApp** y botón "ya!".
- Abajo, siempre: **Super 8**, bot de WhatsApp "¿No encontrás dónde jugar?", **Torneos históricos**, política de privacidad.

## Turnos (capturas 01, 02)
- Filtro por **ciudad** y vista por **Días** o por **Complejos**.
- Acordeón por día (Lunes 14-12 (Hoy), Martes…). Dentro, grilla de horarios cada 30 min.
- Colores: naranja = libre, verde = libre en otro estado (p. ej. confirmado/precio distinto), gris "—" = ocupado/no disponible.
- "Última actualización" + banner **"Alerta de turnos"**: te avisan cuando se libera un horario.
- En PadelCalendar el turno **no se reserva en la web**: te deriva al complejo. Clubo/ATC sí reservan y cobran.

## Torneos (capturas 03–06)
- **Calendario mensual** (Lun, Mar, Mié, Jue, Vie–Dom agrupado) con:
  - partidos de liga/equipos (hora, equipo vs equipo),
  - torneos de fin de semana,
  - **pronóstico de lluvia (%)** por día,
  - **feriados** marcados en rojo,
  - leyenda: Amistoso, Zona, Llaves, Torneos, Feriado.
- **Tarjeta de torneo**: afiche, fecha, club, estado (ACTIVO / INSCRIPCIONES ABIERTAS), chips de **categorías** (7C, S10C, 6D… C = caballeros, D = damas, S = suma), botones *Inscribirse*, *Ver inscriptos*, *Ver torneo/resultados* o *Ver web* (torneos externos).
- "Ver torneo por equipos" (liga por equipos).
- **"Ya! Para jugar hoy y esta semana"**: carrusel por día con Super 8, desafíos x3, partidos donde falta uno; botones que abren WhatsApp con mensaje armado (Quiero armar un turno, Busco dónde jugar, Falta uno…).

## Ranking (captura 07)
- Pestañas **Buscador** / **Rankings**.
- Filtro por año (2026 / Todos), por **circuito** (Global, Open Padel, Oeste, Liga Femenina) y por **categoría** (2C, 3C… S10C…).
- Tabla: posición, jugador (con ícono de ficha), **PTS**, **G/P**, **Efectividad %** con barrita. Columnas ordenables.

## Clases (captura 08)
- Buscador por nombre/nota.
- Tarjeta por profe: foto o inicial, nombre, ciudad: club, botón **Contactar por WhatsApp**.

## Super 8
- Armar un americano (individual o por parejas) con **tabla en vivo**.

## Lo que vamos a hacer mejor / distinto
- Reserva real del turno (opcional, por fases) y panel para el club.
- URLs propias por torneo, jugador y categoría (para compartir en WhatsApp/Instagram con vista previa).
- Resultados y llaves **en tiempo real** sin recargar.
- Instalable como app en el celular (PWA) y notificaciones.
