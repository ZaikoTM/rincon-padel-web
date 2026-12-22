# Íconos, tipografías y fotos de la página

- **Íconos:** en el código se escriben emojis, y `assets/fuentes/iconos.woff2` los dibuja con trazo propio. En WhatsApp y en las imágenes para compartir siguen saliendo como emoji. Si se usa uno nuevo, `npm test` avisa; se suma con `herramientas/iconos/hacer-iconos.py`.
- **Tipografías:** Inter y Montserrat están en `assets/fuentes`, no se piden a Google.
- **Portada y fotos de la cancha:** Panel → Club e Instagram → Fotos de la página. Se guardan en la tabla `publicaciones` con el título `[portada] …` o `[cancha] …` (sin SQL nuevo) y no aparecen en la galería de torneos.
- **Foto del Profe:** Panel → Clases → Editar en su ficha. Mientras no haya, se ve una paleta.
- **Fotos de siempre** (si no hay subidas): portada en `index.html`, con versión vertical para el celular; las de la cancha en `js/config.js`.
