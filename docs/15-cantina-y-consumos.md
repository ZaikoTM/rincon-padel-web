# Cantina, artículos deportivos y consumos

- **Pública:** `cantina.html` muestra los productos activos con su precio. Nadie puede pedir desde la web.
- **Panel → Consumos:** Anotar, Pedidos, Deben y Productos. También hay un botón "Consumos" en cada turno de la Agenda.
- **Tablas:** `cantina_productos` (lectura pública de los activos), `consumos` (cuentas), `consumo_items` y `consumo_pagos` (solo admin). Migraciones, en orden: `20261221020000_consumos_cantina.sql`, `20261221030000_snacks_y_pelotas.sql`, `20261222010000_cambios_cantina.sql` y `20261222030000_destino_y_paga_despues.sql`. Para reemplazar un producto se oculta el viejo y se agrega el nuevo: lo ya anotado no cambia.
- **Precio:** cada ítem guarda una copia del precio y la promo. Cambiar la lista no toca lo ya anotado.
- **División:** cada ítem se reparte entre las personas de `para` (vacío = todas). Lo que deben entre todos suma siempre lo que falta de la cuenta. Reglas en `js/padel/consumos.js`, con tests.
- **Una cuenta por turno:** su id sale del turno (o del turno fijo y la fecha), así dos dispositivos no la duplican.
- **Caja e Informes:** cuentan por el día del consumo, igual que los turnos. "Cuánto gastó cada uno" suma cancha y cantina; los turnos fijos van a lo que pagaron ese día o, sin cobrar, a precio de lista.
- **Imágenes:** dibujos propios en `js/componentes/iconosCatalogo.js`; si el producto tiene `imagen_url`, se usa esa. Al subir una foto, el fondo blanco liso se saca solo; con cualquier otro fondo se marca el borde a mano (`js/componentes/contornoFoto.js`). Un PNG transparente queda como está. Las fotos que manda el club van sin fondo en `assets/cantina/` y se suman como un dibujo más.

## Quién pidió y productos a mano

- Al anotar se elige **¿Quién lo pide?**: todo el turno, alguien de la cuenta o un nombre escrito en el momento. El que se suma ocupa un lugar sin nombre; si no quedan, se agrega y no paga lo que se compartió antes (`sumarPersona`, `guardarSumados`). Quien no juega puede tener su cuenta aparte.
- **Algo que no está en la lista**: nombre, precio y cantidad a mano. El consumo queda sin `producto_id`. Con la tilde se guarda también en el menú (eso necesita internet).

## Anotar, pedidos y a quién transfirieron

- **Anotar:** arriba va lo más pedido del último tiempo (`masPedidos`), con buscador y botones + y −. "Anotar y cobrar" pasa directo al pago.
- **Torneos:** desde Consumos → En un torneo o desde la ficha del torneo se elige al inscripto (o se escribe un nombre) y se abre el menú. Tocar "Debe $…" abre su cuenta. La lista de inscriptos necesita internet; sin conexión se escribe el nombre.
- **Pedidos:** todas las cuentas del período con su estado (`estadoCuenta`): sin pagar, paga después (`consumos.paga_despues`), pagó una parte o pagado. Se filtra por estado, tipo, forma, a quién se transfirió y texto.
- **Pago combinado:** al cobrar, "Combinado" reparte el monto entre dos formas o más. Se guarda un renglón de `consumo_pagos` por forma (`cobrarVarios`), así la Caja, los filtros y los totales suman cada parte donde va. No lleva SQL. En "Deben", si junta varias cuentas, se reparte entre ellas (`repartirEnPartes`).
- **A quién transfirieron:** se pregunta con transferencia y Mercado Pago (`js/componentes/elegirDestino.js`). Se guarda en `consumo_pagos.destino`, `reservas.saldo_destino` y `reservas.sena_destino`; los nombres ya usados se ofrecen primero. La Caja suma por persona.
