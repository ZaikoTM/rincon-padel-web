/**
 * ¿Hay que mostrarle la bienvenida (armar perfil) a este usuario?
 * Sí, si le falta el celular o el apellido, o si es nuevo y todavía no la completó ni la salteó.
 */
const clave = (p) => `rp-bienvenida-${p.id}`;

export function necesitaBienvenida(perfil) {
  if (!perfil || !perfil.id || perfil.rol === "admin") return false;
  if (sessionStorage.getItem(clave(perfil))) return false; // la salteó en esta visita
  if (!perfil.celular || !perfil.apellido) return true;
  if (localStorage.getItem(clave(perfil))) return false;
  // Cuenta "nueva": todavía no eligió posición ni categoría.
  return !perfil.posicion && !perfil.categoria;
}

export function marcarBienvenidaHecha(perfil) {
  localStorage.setItem(clave(perfil), "hecha");
}

/** "Completar después": no vuelve a aparecer en esta visita; si ya tiene celular, no aparece más. */
export function omitirBienvenida(perfil) {
  sessionStorage.setItem(clave(perfil), "omitida");
  if (perfil.celular && perfil.apellido) localStorage.setItem(clave(perfil), "omitida");
}
