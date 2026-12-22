# Panel sin conexión

El panel (admin.html) funciona igual con o sin internet. El resto de la web abre desde la copia, pero reservar o inscribirse necesita conexión.

- **Leer:** primero la web; si no contesta en 6 s, la copia guardada en el dispositivo (IndexedDB `rp-panel`). La copia se renueva al abrir, cada 5 minutos y al volver la conexión. Reservas: últimos 120 días y todas las futuras.
- **Guardar:** si no hay conexión, el cambio queda en una cola y se sube solo, en orden, con el panel abierto. Cada fila nueva lleva su id desde el dispositivo: reintentar no duplica.
- **Choques:** antes de subir se compara con cómo está la web. Si alguien tomó el horario o cambió lo mismo, queda "para revisar" en el cartel de arriba. Nunca se pisa ni se descarta solo.

Sin internet se puede: agendar, mover, eliminar y cobrar turnos; marcar "no vino"; cargar y cobrar clases, packs; marcar o liberar horarios; "no viene esta semana" con su motivo, deshacerlo y marcar un día de lluvia; cancelar un evento o torneo desde la Agenda y deshacerlo; fichas de alumnos; anotar, dividir y cobrar consumos.
Necesita internet: el resto de la gestión de torneos, fotos, precios y productos, turnos fijos nuevos, planes y seguimiento de alumnos, avisos y configuración.

Archivos: `js/offline/reglas.js` (reglas, con tests), `js/offline/sinc.js` (cola y copia), `js/offline/almacen.js` (IndexedDB), `js/componentes/estadoSinc.js` (cartel).

**Al publicar:** cambiar `VERSION` en `sw.js`. Si el panel suma archivos, `npm test` avisa cuáles faltan en la lista `PANEL` (`node tests/sw.test.js --lista` la arma).
