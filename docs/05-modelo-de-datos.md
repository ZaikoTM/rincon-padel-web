# Modelo de datos (borrador)

Un solo club (Rincón Pádel). Entre paréntesis, la fase en la que aparece.

## Base y turnos (fases 1–4)
```
perfiles (1)           id (= usuario Supabase Auth), nombre, apellido, celular (único), email,
                       categoria_id?, foto_url, rol (jugador|admin)
config_club (2)        nombre, direccion, whatsapp, minutos_retencion_pago (10),
                       porcentaje_sena (50), horas_minimas_cancelacion
canchas (2)            id, nombre, tipo (techada/descubierta…), activa, orden
horarios_apertura (2)  id, dia_semana (0–6), abre, cierra        ← y excepciones por fecha (feriados)
tarifas (2)            id, duracion_min (90|120), precio ($20.000|$25.000), vigente_desde,
                       franja? (si hubiera precio distinto por horario)
reservas (2/3)         id, cancha_id, inicio (timestamptz), fin, duracion_min,
                       perfil_id? , nombre_contacto, celular_contacto,
                       canal (web|whatsapp|admin), estado (pendiente_pago|confirmada|jugada|
                       ausente|cancelada|expirada), precio_total, sena, saldo_cobrado (bool),
                       vence_retencion (timestamptz), turno_fijo_id?, notas
                       ⛔ EXCLUDE: misma cancha + rango horario superpuesto (si estado activo)
bloqueos (2)           id, cancha_id? (null = todas), inicio, fin, motivo (torneo|clase|mantenimiento)
pagos (3)              id, reserva_id? / inscripcion_id?, proveedor (mercadopago|efectivo|transferencia),
                       mp_preference_id, mp_payment_id, monto, estado, creado_en
encargados (3)         id, nombre, whatsapp (E.164), recibe_avisos (bool), proveedor_clave (secreto, solo servidor)
turnos_fijos (4)       id, cancha_id, dia_semana, hora, duracion_min, perfil_id/nombre, desde, hasta
alertas_turno (4)      id, perfil_id/celular, fecha, desde, hasta, duracion_min
```

## Torneos y ranking (fases 5–7)
```
categorias (5)         id, codigo (7C, 6D, S10C…), genero (C|D|Mixto), tipo (nivel|suma), orden
torneos (5)            id, slug, nombre, fecha_inicio, fecha_fin, afiche_url,
                       estado (borrador|inscripcion|en_curso|finalizado), es_puntuable, precio
torneo_categorias (5)  id, torneo_id, categoria_id, cupo
inscripciones (5)      id, torneo_categoria_id, jugador1_id, jugador2_id, estado_pago, disponibilidad
zonas (6)              id, torneo_categoria_id, nombre
zona_parejas (6)       zona_id, inscripcion_id, posicion_final
partidos (6)           id, torneo_categoria_id, fase, zona_id?, llave_pos?, pareja1_id, pareja2_id,
                       cancha_id, inicio, estado, sets jsonb ([[6,4],[3,6],[10,8]]), ganador_id,
                       siguiente_partido_id?, siguiente_slot?
tabla_puntos (7)       instancia, puntos
ranking_movimientos(7) jugador_id, categoria_id, torneo_id, puntos, anio
```

Cambios respecto al proyecto anterior: parejas por id de jugador, resultado por sets, llave enlazada partido→siguiente (cualquier tamaño), ranking calculado desde movimientos, y los partidos de torneo **ocupan canchas** en la misma agenda que los turnos.

## Fotos privadas de alumnos y grupos

`alumnos.foto` y `alumno_grupos.foto` guardan la ruta dentro del depósito privado `alumnos` de Storage (solo administradores).
Se bajan con la sesión del administrador (`js/servicios/fotosPrivadas.js`): no tienen dirección web. No usarlas fuera del Panel.
