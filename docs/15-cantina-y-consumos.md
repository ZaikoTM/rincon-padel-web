# Cantina, artículos deportivos y consumos

- **Pública:** `cantina.html` muestra los productos activos con su precio. Nadie puede pedir desde la web.
- **Panel → Consumos:** Cuentas, Historial, Deben y Productos. También hay un botón "Consumos" en cada turno de la Agenda.
- **Tablas:** `cantina_productos` (lectura pública de los activos), `consumos` (cuentas), `consumo_items` y `consumo_pagos` (solo admin). Migraciones, en orden: `20261221020000_consumos_cantina.sql`, `20261221030000_snacks_y_pelotas.sql` y `20261222010000_cambios_cantina.sql`. Para reemplazar un producto se oculta el viejo y se agrega el nuevo: lo ya anotado no cambia.
- **Precio:** cada ítem guarda una copia del precio y la promo. Cambiar la lista no toca lo ya anotado.
- **División:** cada ítem se reparte entre las personas de `para` (vacío = todas). Lo que deben entre todos suma siempre lo que falta de la cuenta. Reglas en `js/padel/consumos.js`, con tests.
- **Una cuenta por turno:** su id sale del turno (o del turno fijo y la fecha), así dos dispositivos no la duplican.
- **Caja e Informes:** cuentan por el día del consumo, igual que los turnos. "Cuánto gastó cada uno" suma cancha y cantina; los turnos fijos van a precio de lista.
- **Imágenes:** dibujos propios en `js/componentes/iconosCatalogo.js`; si el producto tiene `imagen_url`, se usa esa. Al subir una foto, el fondo blanco liso se saca solo; con cualquier otro fondo se marca el borde a mano (`js/componentes/contornoFoto.js`). Un PNG transparente queda como está. Las fotos que manda el club van sin fondo en `assets/cantina/` y se suman como un dibujo más.

## Quién pidió y productos a mano

- Al anotar se elige **¿Quién lo pide?**: todo el turno, alguien de la cuenta o un nombre escrito en el momento. El que se suma ocupa un lugar sin nombre; si no quedan, se agrega y no paga lo que se compartió antes (`sumarPersona`, `guardarSumados`). Quien no juega puede tener su cuenta aparte.
- **Algo que no está en la lista**: nombre, precio y cantidad a mano. El consumo queda sin `producto_id`. Con la tilde se guarda también en el menú (eso necesita internet).
