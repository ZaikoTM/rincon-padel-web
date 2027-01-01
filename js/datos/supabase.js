/**
 * RINCÓN PÁDEL — datos/supabase.js
 * Backend real: Supabase (Postgres + Auth + Edge Functions).
 * Misma interfaz que datos/demo.js. La seguridad la dan las políticas RLS (supabase/migrations).
 */
import { getSupabase } from "../supabaseClient.js";
import { esErrorDeRed } from "../offline/reglas.js";

const sb = () => getSupabase();

function aplicar(q, f = {}) {
  for (const [k, v] of Object.entries(f.eq || {})) q = q.eq(k, v);
  for (const [k, v] of Object.entries(f.neq || {})) q = q.neq(k, v);
  for (const [k, v] of Object.entries(f.gte || {})) q = q.gte(k, v);
  for (const [k, v] of Object.entries(f.gt || {})) q = q.gt(k, v);
  for (const [k, v] of Object.entries(f.lt || {})) q = q.lt(k, v);
  for (const [k, v] of Object.entries(f.lte || {})) q = q.lte(k, v);
  for (const [k, v] of Object.entries(f.in || {})) q = q.in(k, v);
  if (f.orden) q = q.order(f.orden, { ascending: !f.desc });
  if (f.limite) q = q.limit(f.limite);
  return q;
}

/** `corte` es un AbortSignal opcional: corta el pedido si la conexión no responde. */
const conCorte = (q, corte) => (corte ? q.abortSignal(corte) : q);

function chequear({ data, error, status }) {
  if (error) throw Object.assign(new Error(error.message), { codigo: error.code, status });
  return data;
}

/* Lista de espera: cuando se libera algo (cancelación, baja, horario liberado), la base marca a quién
   avisar y la función "push" manda las notificaciones. Se pide una vez, un ratito después del cambio. */
const TABLAS_LIBERAN = new Set(["reservas", "bloqueos", "turnos_fijos", "inscripciones", "torneos"]);
let esperaTimer = 0;
function revisarListaEspera(tabla) {
  if (tabla && !TABLAS_LIBERAN.has(tabla)) return;
  clearTimeout(esperaTimer);
  esperaTimer = setTimeout(() => { funcion("push", { accion: "espera_enviar" }).catch(() => {}); }, 1500);
}

export const repo = {
  async listar(tabla, filtro, corte) { return chequear(await conCorte(aplicar(sb().from(tabla).select("*"), filtro), corte)); },
  async obtener(tabla, campo, valor, corte) { return chequear(await conCorte(sb().from(tabla).select("*").eq(campo, valor), corte).maybeSingle()); },
  async insertar(tabla, fila, corte) { return chequear(await conCorte(sb().from(tabla).insert(fila).select(), corte).single()); },
  /** Inserta sin pedir la fila de vuelta (para tablas que el público puede escribir pero no leer). */
  async insertarSinLeer(tabla, fila) { chequear(await sb().from(tabla).insert(fila)); },
  async insertarVarios(tabla, filas) { return chequear(await sb().from(tabla).insert(filas).select()); },
  async actualizar(tabla, id, cambios, campo = "id", corte) {
    const r = chequear(await conCorte(sb().from(tabla).update(cambios).eq(campo, id).select(), corte).single());
    revisarListaEspera(tabla);
    return r;
  },
  async borrar(tabla, id, campo = "id", corte) { chequear(await conCorte(sb().from(tabla).delete().eq(campo, id), corte)); revisarListaEspera(tabla); },
  async borrarDonde(tabla, eq) {
    let q = sb().from(tabla).delete();
    for (const [k, v] of Object.entries(eq)) q = q.eq(k, v);
    chequear(await q);
    revisarListaEspera(tabla);
  },
};

function traducir(error) {
  const m = (error && error.message) || "";
  if (/Invalid login credentials/i.test(m)) return new Error("Email o contraseña incorrectos.");
  if (/already registered/i.test(m)) return new Error("Ya hay una cuenta con ese email. Probá ingresar.");
  if (/Password should be at least/i.test(m)) return new Error("La contraseña tiene que tener al menos 8 caracteres.");
  if (/Email not confirmed/i.test(m)) return new Error("Todavía no confirmaste tu email. Revisá tu correo.");
  if (/perfiles_celular_key|duplicate key.*celular/i.test(m)) return new Error("Ese celular ya está registrado en otra cuenta.");
  return new Error(m || "Ocurrió un error. Probá de nuevo.");
}

/* Perfil guardado en el dispositivo: sin internet no se puede consultar, y sin él la web creería que no hay
   nadie ingresado. Solo vale mientras siga guardada la sesión de esa misma persona; los permisos los da la base. */
const CLAVE_PERFIL = "rp-perfil-guardado";
export function haySesionGuardada() {
  try {
    const clave = Object.keys(localStorage).find((k) => /^sb-.*-auth-token$/.test(k));
    return clave ? JSON.parse(localStorage.getItem(clave))?.user?.id || null : null;
  } catch { return null; }
}
function perfilGuardado() {
  try {
    const p = JSON.parse(localStorage.getItem(CLAVE_PERFIL));
    return p && p.id === haySesionGuardada() ? p : null;
  } catch { return null; }
}
const conLimite = (promesa, ms) => new Promise((ok, mal) => {
  const t = setTimeout(() => mal(Object.assign(new Error("Failed to fetch (tiempo agotado)"), { sinRed: true })), ms);
  promesa.then(ok, mal).finally(() => clearTimeout(t));
});

export const auth = {
  esDemo: false,
  async sesion() { return (await sb().auth.getSession()).data.session; },
  async perfil() {
    const guardado = perfilGuardado();
    if (guardado && navigator.onLine === false) return guardado;
    try {
      const p = await conLimite((async () => {
        const s = await this.sesion();
        // Sin red no se puede renovar la sesión, pero sigue guardada: no es lo mismo que haber salido.
        if (!s) return haySesionGuardada() ? guardado : null;
        return chequear(await sb().from("perfiles").select("*").eq("id", s.user.id).maybeSingle());
      })(), guardado ? 3500 : 30000);
      if (p) try { localStorage.setItem(CLAVE_PERFIL, JSON.stringify(p)); } catch {}
      return p;
    } catch (e) {
      if (guardado && esErrorDeRed(e)) return guardado;
      throw e;
    }
  },
  async ingresar(email, password) {
    const { error } = await sb().auth.signInWithPassword({ email: email.trim(), password });
    if (error) throw traducir(error);
  },
  async registrarse({ nombre, apellido, celular, email, password }) {
    const { data, error } = await sb().auth.signUp({
      email: email.trim(), password,
      options: { data: { nombre, apellido, celular }, emailRedirectTo: `${location.origin}/mi-cuenta.html` },
    });
    if (error) throw traducir(error);
    return { necesitaConfirmar: !data.session };
  },
  async recuperarClave(email) {
    const { error } = await sb().auth.resetPasswordForEmail(email.trim(), { redirectTo: `${location.origin}/mi-cuenta.html?cambiar-clave=1` });
    if (error) throw traducir(error);
  },
  async cambiarClave(password) {
    const { error } = await sb().auth.updateUser({ password });
    if (error) throw traducir(error);
  },
  async actualizarPerfil(cambios) {
    const s = await this.sesion();
    const { error } = await sb().from("perfiles").update(cambios).eq("id", s.user.id);
    if (error) throw traducir(error);
  },
  async salir() {
    // Primero en este navegador (no depende de la red); después, si se puede, en el servidor.
    localStorage.removeItem(CLAVE_PERFIL);
    const { error } = await sb().auth.signOut({ scope: "local" });
    if (error) console.warn("[RinconPadel] signOut", error);
  },
  /** Login / registro con Google. Vuelve a la web ya con la sesión iniciada. */
  async ingresarConGoogle(destino = "mi-cuenta.html") {
    const { error } = await sb().auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: `${location.origin}/${destino}`, queryParams: { prompt: "select_account" } },
    });
    if (error) throw traducir(error);
  },
  /** Ingreso con el botón oficial de Google (popup): Google muestra "Rincón Pádel", no la dirección de Supabase. */
  async ingresarConTokenGoogle(token) {
    const { error } = await sb().auth.signInWithIdToken({ provider: "google", token });
    if (error) throw traducir(error);
  },
};

async function funcion(nombre, body) {
  const { data, error } = await sb().functions.invoke(nombre, { body });
  if (error) {
    let msg = error.message;
    try { msg = (await error.context.json()).error || msg; } catch {}
    throw new Error(msg);
  }
  return data;
}

export const servidor = {
  /** RPC pública: solo horarios ocupados, sin nombres ni teléfonos. */
  async ocupacion(desdeISO, hastaISO) {
    const data = chequear(await sb().rpc("ocupacion_publica", { p_desde: desdeISO, p_hasta: hastaISO }));
    return data; // { reservas, bloqueos, fijos }
  },
  /** Edge Function: valida, retiene el horario y crea el pago de Mercado Pago. */
  async crearReserva(datos) { return funcion("crear-reserva", datos); },
  async cancelarMiReserva(id) { chequear(await sb().rpc("cancelar_mi_reserva", { p_id: id })); revisarListaEspera(); },
  async moverMiReserva(id, inicioISO) { const r = chequear(await sb().rpc("mover_mi_reserva", { p_id: id, p_inicio: inicioISO })); revisarListaEspera(); return r; },
  /** Revisa la lista de espera y manda los avisos pendientes (lo usa el Panel al abrir). */
  revisarListaEspera() { revisarListaEspera(); },
  /** Lista de espera de torneos (cupo lleno). */
  async anotarEsperaTorneo(d) {
    return chequear(await sb().rpc("anotar_espera_torneo", {
      p_torneo: d.torneo_id, p_categoria: d.categoria, p_jugador1: d.jugador1, p_celular1: d.celular1,
      p_jugador2: d.jugador2, p_celular2: d.celular2, p_disponibilidad: d.disponibilidad || "", p_push_endpoint: d.push_endpoint || null,
    }));
  },
  async listarEsperaTorneo(torneoId) {
    return chequear(await sb().from("espera_torneo_publica").select("*").eq("torneo_id", torneoId).order("creado_en"));
  },
  async actualizarFaltaUno(id, codigo, faltan) { return chequear(await sb().rpc("actualizar_falta_uno", { p_id: id, p_codigo: codigo, p_faltan: faltan })); },
  async inscribir(d) {
    const id = chequear(await sb().rpc("inscribir_pareja", {
      p_torneo: d.torneo_id, p_categoria: d.categoria, p_jugador1: d.jugador1, p_celular1: d.celular1,
      p_jugador2: d.jugador2, p_celular2: d.celular2, p_disponibilidad: d.disponibilidad,
    }));
    return { id, ...d };
  },
  async reservarClase(datos) { return funcion("reservar-clase", datos); },
  async reclamarJugador(id) { return chequear(await sb().rpc("reclamar_jugador", { p_jugador: id })); },
  async miJugador() { return chequear(await sb().rpc("mi_jugador")); },
  /** Jugadores disponibles (vista pública, sin código ni datos internos). */
  async listarDisponibles(desdeFecha) {
    return chequear(await sb().from("disponibles_publicos").select("*").gte("fecha", desdeFecha).order("fecha").order("desde"));
  },
  async publicarDisponible(d) {
    return chequear(await sb().rpc("publicar_disponible", {
      p_nombre: d.nombre, p_fecha: d.fecha, p_desde: d.desde, p_hasta: d.hasta, p_categoria: d.categoria,
      p_posicion: d.posicion, p_celular: d.celular, p_busca: d.busca, p_nota: d.nota || null, p_dispositivo: d.dispositivo || null,
      p_faltan: d.busca === "falta" ? Number(d.faltan) || 1 : null, p_con_turno: d.busca === "falta" && !!d.con_turno,
    }));
  },
  /** Mis avisos (los de la cuenta). */
  async misDisponibles() { return chequear(await sb().rpc("mis_disponibles")); },
  async borrarMiDisponible(id) { return chequear(await sb().rpc("borrar_mi_disponible", { p_id: id })); },
  async actualizarMiFaltaUno(id, faltan) { return chequear(await sb().rpc("actualizar_mi_falta_uno", { p_id: id, p_faltan: faltan })); },
  async borrarDisponible(id, codigo) { return chequear(await sb().rpc("borrar_disponible", { p_id: id, p_codigo: codigo })); },
  async confirmarPagoDemo() { throw new Error("Solo disponible en modo demo."); },
  async obtenerReservaPublica(id) {
    return chequear(await sb().rpc("reserva_publica", { p_id: id }));
  },
  async notificarEncargados(reserva) { return funcion("notificar-encargados", { reserva_id: reserva.id }); },
  /** Notificaciones push del admin: clave / suscribir / desuscribir / probar. */
  async push(accion, extra = {}) { return funcion("push", { accion, ...extra }); },
  /** Sube una imagen al bucket público "publico" de Supabase Storage y devuelve su URL. */
  async subirImagen(blob, carpeta = "varios", extension = "jpg") {
    const ruta = `${carpeta}/${crypto.randomUUID()}.${extension}`;
    chequear(await sb().storage.from("publico").upload(ruta, blob, { contentType: blob.type || "image/jpeg", upsert: false, cacheControl: "31536000" }));
    return sb().storage.from("publico").getPublicUrl(ruta).data.publicUrl;
  },
  /** Fotos de alumnos: depósito privado "alumnos" (solo admin). Se guarda y se devuelve la ruta, nunca una dirección pública. */
  async subirFotoPrivada(blob, carpeta) {
    const ruta = `${carpeta}/${crypto.randomUUID()}.jpg`;
    chequear(await sb().storage.from("alumnos").upload(ruta, blob, { contentType: "image/jpeg", upsert: false, cacheControl: "0" }));
    return ruta;
  },
  async bajarFotoPrivada(ruta) { return chequear(await sb().storage.from("alumnos").download(ruta)); },
  async borrarFotoPrivada(ruta) { chequear(await sb().storage.from("alumnos").remove([ruta])); },
  /** Videos de ejercicios: depósito privado "ejercicios" (solo admin), igual que las fotos de alumnos. */
  async subirVideoPrivado(blob, extension) {
    const ruta = `${crypto.randomUUID()}.${extension}`;
    chequear(await sb().storage.from("ejercicios").upload(ruta, blob, { contentType: blob.type, upsert: false, cacheControl: "0" }));
    return ruta;
  },
  async bajarVideoPrivado(ruta) { return chequear(await sb().storage.from("ejercicios").download(ruta)); },
  async borrarVideoPrivado(ruta) { chequear(await sb().storage.from("ejercicios").remove([ruta])); },
  async reiniciarDemo() {},
};
