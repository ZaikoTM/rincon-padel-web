/**
 * Álbumes de torneos anteriores, armados con las fotos del Instagram del club (@rinconpadel.vg).
 * Las fotos están en assets/torneos/<slug>-01.webp (y -01-chica.webp), en el orden de los grupos: [título, cantidad].
 */
export const ALBUMES_ANTERIORES = [
  {"slug": "suma-12-octubre-2026", "nombre": "Torneo Suma 12", "fecha": "Octubre 2026", "portada": 9, "grupos": [["Partidos", 13], ["Premios", 4]]},
  {"slug": "principiantes-octubre-2026", "nombre": "Torneo Principiantes", "fecha": "Octubre 2026", "portada": 13, "grupos": [["Partidos", 17], ["Premios", 2]]},
  {"slug": "septima-mixto-septiembre-2026", "nombre": "Torneo 7ma Mixto", "fecha": "Septiembre 2026", "portada": 9, "grupos": [["", 11]]},
  {"slug": "suma-13-femenino-agosto-2026", "nombre": "Suma 13 Femenino", "fecha": "Agosto 2026", "portada": 11, "grupos": [["Partidos", 11], ["Premios", 4]]},
  {"slug": "suma-13-agosto-2026", "nombre": "Torneo Suma 13", "fecha": "7 y 8 de agosto 2026", "portada": 7, "grupos": [["Partidos", 6], ["Premios", 3]]},
  {"slug": "septima-julio-2026", "nombre": "Torneo 7ma", "fecha": "Julio 2026", "portada": 3, "grupos": [["Partidos", 12], ["Premios", 4]]},
  {"slug": "suma-12-julio-2026", "nombre": "Torneo Suma 12", "fecha": "4 y 5 de julio 2026", "portada": 1, "grupos": [["Partidos", 12], ["Premios", 3]]},
  {"slug": "septima-junio-2026", "nombre": "Torneo 7ma", "fecha": "5 al 7 de junio 2026", "portada": 4, "grupos": [["Viernes", 4], ["Sábado", 7], ["Domingo", 6], ["Premios", 2]]},
  {"slug": "suma-12-25-de-mayo-2026", "nombre": "Torneo Suma 12", "fecha": "23 al 25 de mayo 2026", "portada": 12, "grupos": [["Sábado", 9], ["Domingo", 4], ["Fase final", 4], ["Premios", 2]]},
  {"slug": "suma-12-mayo-2026", "nombre": "Torneo Suma 12", "fecha": "1 al 3 de mayo 2026", "portada": 26, "grupos": [["Viernes", 6], ["Sábado", 10], ["Domingo", 11], ["Premios", 4], ["Sorteos", 11]]},
  {"slug": "suma-13-marzo-2026", "nombre": "Torneo Suma 13", "fecha": "21 al 23 de marzo 2026", "portada": 2, "grupos": [["Sábado", 9], ["Domingo", 7], ["Lunes", 12], ["Sorteo de premios", 7]]},
];

/** Una lista de fotos lista para la galería y el visor. */
export function fotosDeAlbum(a) {
  let n = 0;
  return a.grupos.flatMap(([grupo, cantidad]) => Array.from({ length: cantidad }, () => {
    const base = `assets/torneos/${a.slug}-${String(++n).padStart(2, "0")}`;
    return { src: `${base}.webp`, chica: `${base}-chica.webp`, tipo: "foto", album: a.slug, titulo: a.nombre, bajada: [grupo, a.fecha].filter(Boolean).join(" · "), grupo, alt: `Rincón Pádel Villaguay – ${a.nombre}, ${[grupo, a.fecha].filter(Boolean).join(", ").toLowerCase()}` };
  }));
}
