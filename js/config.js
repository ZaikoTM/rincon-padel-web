/**
 * RINCÓN PÁDEL — config.js
 * Configuración pública de la web (se ve en el navegador: no poner secretos acá).
 * Los números de los encargados, claves de Mercado Pago, etc. van en el servidor (Supabase).
 */

export const SUPABASE = {
  // Completar con los datos del proyecto Supabase nuevo (Settings → API).
  // La "anon key" es pública por diseño; la seguridad la dan las reglas RLS de la base.
  url: "https://lrwadohtbpdjnfduiqlv.supabase.co",
  anonKey: "sb_publishable_k0WfBRm4nTdQ7ypvZ3fb7A_dwLPL1Q5", // clave "publishable" (pública)
};

export const CLUB = {
  nombre: "Rincón Pádel",
  // Dirección pública de la web (dominio comprado en NIC Argentina).
  sitio: "https://rinconpadel.com.ar",
  instagram: "https://www.instagram.com/rinconpadel.vg/",
  whatsapp: "", // número público de contacto del club (formato 549XXXXXXXXXX). Vacío = no se muestra el botón.
  canchas: 1,
  // Datos del club que se muestran en el inicio (editables).
  ciudad: "Villaguay, Entre Ríos",
  direccion: "Buenos Aires y Cinto",
  // Ubicación en Google Maps (link que pasó Estanislao) y coordenadas del lugar para el mapa del inicio.
  mapa: {
    link: "https://maps.app.goo.gl/DMEYubxTcY3QnzX3A",
    lat: -31.8747216,
    lng: -59.0238063,
  },
  descripcion:
    "Rincón Pádel es una cancha panorámica de vidrio con césped sintético azul, iluminación para jugar de noche y un espacio al aire libre con mesas y sombra para quedarse después del partido. Turnos todos los días, torneos durante todo el año y clases para todos los niveles.",
  caracteristicas: [
    { icono: "vidrio", titulo: "Cancha panorámica", texto: "Paredes de vidrio y vista completa del juego." },
    { icono: "cesped", titulo: "Césped sintético azul", texto: "Superficie pareja y rápida, en muy buen estado." },
    { icono: "luz", titulo: "Iluminación nocturna", texto: "Se juega hasta las 2 de la mañana." },
    { icono: "mesa", titulo: "Espacio al aire libre", texto: "Mesas y sombra para el tercer tiempo." },
  ],
  galeria: [
    { src: "assets/fotos/hero.webp", chica: "assets/fotos/hero-chica.webp", avif: "assets/fotos/hero-960.avif", alt: "Cancha de pádel panorámica de Rincón Pádel Villaguay, con el espacio de mesas" },
    { src: "assets/fotos/cancha-1.webp", chica: "assets/fotos/cancha-1-chica.webp", avif: "assets/fotos/cancha-1-chica.avif", alt: "Red y césped azul de la cancha de pádel de Rincón Pádel Villaguay" },
    { src: "assets/fotos/cancha-3.webp", chica: "assets/fotos/cancha-3-chica.webp", avif: "assets/fotos/cancha-3-chica.avif", alt: "Vista de la cancha de pádel desde la red en Rincón Pádel Villaguay" },
    { src: "assets/fotos/cancha-2.webp", chica: "assets/fotos/cancha-2-chica.webp", avif: "assets/fotos/cancha-2-chica.avif", alt: "Lateral de vidrio de la cancha de pádel y mesas al aire libre en Rincón Pádel Villaguay" },
  ],
  // Fotos del Instagram del club que se ven en la Galería (no en Inicio). Sin chicos; publicar solo con el OK de Estanislao.
  fotosInstagram: [
    { src: "assets/galeria/torneo-de-padel-principiantes-villaguay.webp", chica: "assets/galeria/torneo-de-padel-principiantes-villaguay-chica.webp", titulo: "Torneo Principiantes", bajada: "Octubre 2026", alt: "Rincón Pádel Villaguay – Torneo de Principiantes, octubre 2026" },
    { src: "assets/galeria/jugadores-torneo-principiantes-villaguay.webp", chica: "assets/galeria/jugadores-torneo-principiantes-villaguay-chica.webp", titulo: "Torneo Principiantes", bajada: "Octubre 2026", alt: "Rincón Pádel Villaguay – jugadores del Torneo de Principiantes, octubre 2026" },
    { src: "assets/galeria/torneo-principiantes-de-noche-villaguay.webp", chica: "assets/galeria/torneo-principiantes-de-noche-villaguay-chica.webp", titulo: "Torneo Principiantes", bajada: "De noche · octubre 2026", alt: "Rincón Pádel Villaguay – Torneo de Principiantes de noche, octubre 2026" },
    { src: "assets/galeria/torneo-suma-12-octubre-villaguay.webp", chica: "assets/galeria/torneo-suma-12-octubre-villaguay-chica.webp", titulo: "Suma 12", bajada: "Octubre 2026", alt: "Rincón Pádel Villaguay – torneo de pádel Suma 12, octubre 2026" },
    { src: "assets/galeria/premios-torneo-suma-12-villaguay.webp", chica: "assets/galeria/premios-torneo-suma-12-villaguay-chica.webp", titulo: "Suma 12", bajada: "Premios · octubre 2026", alt: "Rincón Pádel Villaguay – entrega de premios del torneo Suma 12, octubre 2026" },
    { src: "assets/galeria/torneo-de-padel-femenino-villaguay.webp", chica: "assets/galeria/torneo-de-padel-femenino-villaguay-chica.webp", titulo: "Suma 13 Femenino", bajada: "Agosto 2026", alt: "Rincón Pádel Villaguay – torneo de pádel Suma 13 Femenino, agosto 2026" },
    { src: "assets/galeria/padel-femenino-de-noche-villaguay.webp", chica: "assets/galeria/padel-femenino-de-noche-villaguay-chica.webp", titulo: "Suma 13 Femenino", bajada: "De noche · agosto 2026", alt: "Rincón Pádel Villaguay – torneo Suma 13 Femenino de noche, agosto 2026" },
    { src: "assets/galeria/premios-torneo-suma-13-villaguay.webp", chica: "assets/galeria/premios-torneo-suma-13-villaguay-chica.webp", titulo: "Suma 13", bajada: "Premios · agosto 2026", alt: "Rincón Pádel Villaguay – premios del torneo Suma 13, agosto 2026" },
    { src: "assets/galeria/torneo-suma-12-mayo-villaguay.webp", chica: "assets/galeria/torneo-suma-12-mayo-villaguay-chica.webp", titulo: "Suma 12", bajada: "Mayo 2026", alt: "Rincón Pádel Villaguay – torneo de pádel Suma 12, mayo 2026" },
    { src: "assets/galeria/entrega-de-premios-padel-villaguay.webp", chica: "assets/galeria/entrega-de-premios-padel-villaguay-chica.webp", titulo: "Suma 12", bajada: "Premios · mayo 2026", alt: "Rincón Pádel Villaguay – entrega de premios del torneo Suma 12, mayo 2026" },
  ],
  // Feed de Instagram del inicio: publicaciones elegidas por Estanislao (14/12/2026), con su foto y texto.
  // Para sumar más sin tocar código: Panel → Club e Instagram → pegar el link.
  instagramPosts: [
    { url: "https://www.instagram.com/p/Dg1IxzqNQZI/", imagen: "assets/instagram/post-01.webp", fecha: "12 de diciembre", texto: "¡Arrancamos con las clases de pádel en Rincón Pádel! Para todas las edades y niveles: niños, jóvenes y adultos. Consultas al WhatsApp 3455454907." },
    { url: "https://www.instagram.com/p/DgjMtbGP-QZ/", imagen: "assets/instagram/post-02.webp", fecha: "4 de diciembre", texto: "¿Tenés ganas de empezar a tomar clases de pádel? Consultanos al WhatsApp 3455454907." },
    { url: "https://www.instagram.com/p/DfkRZZGEVqg/", imagen: "assets/instagram/post-03.webp", fecha: "10 de noviembre", texto: "Jornada infantil de pádel: ¡qué día increíble vivimos! Gracias a los chicos, mamás y papás que la compartieron con nosotros." },
    { url: "https://www.instagram.com/p/Det_MCoEWSe/", imagen: "assets/instagram/post-04.webp", fecha: "20 de octubre", texto: "Torneo Suma 12: campeones Checola y Romero, que vencieron en la final a Rodríguez y Maceyra por 6-3 y 6-4." },
    { url: "https://www.instagram.com/p/DeIh6EyDdJR/", imagen: "assets/instagram/post-05.webp", fecha: "5 de octubre", texto: "Torneo de Principiantes: campeones Enríquez y Escalada, que vencieron en la final a Fler y Rodríguez por 6-3 y 7-6." },
    { url: "https://www.instagram.com/p/Dc_xPJvmil2/", imagen: "assets/instagram/post-06.webp", fecha: "7 de septiembre", texto: "Torneo 7ma Mixto: campeones Benjamín Loskin y Micaela Sauan. ¡Gracias a todos los que vinieron a jugar y a mirar!" },
    { url: "https://www.instagram.com/p/DcuLlu1mkYR/", imagen: "assets/instagram/post-07.webp", fecha: "31 de agosto", texto: "Primer Torneo Suma 13 Femenino: campeonas Camila Gauna y Eli Capellino. ¡Felicitaciones por el nivel demostrado!" },
  ],
  instagramFeedUrl: "",
};

/** Reglas de turnos confirmadas por Estanislao (14/12/2026). La fuente final será la base de datos. */
export const TURNOS = {
  primerInicio: "08:00",
  ultimoInicio: "00:30", // del día siguiente: un turno de 2 h que empieza 00:30 termina 02:30
  pasoMinutos: 30,
  porcentajeSena: 50,
  duraciones: [
    { minutos: 90, etiqueta: "1:30 h", precio: 20000 },
    { minutos: 120, etiqueta: "2 h", precio: 25000 },
  ],
};

/** Link para compartir un torneo: muestra el nombre y el flyer en WhatsApp (api/torneo.mjs). En la PC de prueba, el link directo. */
export const enlaceTorneo = (slug) => {
  const local = /^(localhost|127\.0\.0\.1)$/.test(globalThis.location?.hostname || "");
  return local ? `${location.origin}/torneo.html?t=${encodeURIComponent(slug)}` : `${CLUB.sitio}/torneo/${encodeURIComponent(slug)}`;
};

export const supabaseConfigurado = () => Boolean(SUPABASE.url && SUPABASE.anonKey);
