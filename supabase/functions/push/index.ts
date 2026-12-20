/**
 * push — notificaciones Web Push.
 * Administradores (avisos de reservas):
 *   { accion: "suscribir", suscripcion, dispositivo } | { accion: "desuscribir", endpoint } | { accion: "probar" }
 *   { accion: "enviar_novedad", titulo, cuerpo, url } → manda una novedad a todos los jugadores suscriptos
 *   { accion: "contar_novedades" } → cuántos dispositivos tienen activadas las novedades
 * Cualquiera (sin cuenta):
 *   { accion: "clave" } → clave pública VAPID
 *   { accion: "novedades_alta", suscripcion, dispositivo } | { accion: "novedades_baja", endpoint }
 *   { accion: "espera_alta", suscripcion, dispositivo } → guarda el dispositivo para avisarle de su lista de espera
 *   { accion: "espera_enviar" } → revisa la lista de espera y manda los avisos pendientes (idempotente)
 */
import { corsHeaders, json, error, usarOrigen } from "../_shared/cors.ts";
import { admin, usuarioDe, esAdmin } from "../_shared/supabase.ts";
import { avisarPorPush, avisarNovedad, avisarEndpoint, pushListo, VAPID_PUBLIC } from "../_shared/push.ts";

// deno-lint-ignore no-explicit-any
const suscripcionValida = (s: any) =>
  s?.endpoint && s?.keys?.p256dh && s?.keys?.auth && /^https:\/\//.test(s.endpoint) && String(s.endpoint).length < 1000 &&
  String(s.keys.p256dh).length < 200 && String(s.keys.auth).length < 100;
const texto = (v: unknown, max: number) => String(v ?? "").trim().slice(0, max);

Deno.serve(async (req) => {
  usarOrigen(req);
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (!pushListo()) return error("Falta configurar las notificaciones (claves VAPID).", 503);
  const body = await req.json().catch(() => ({}));
  const usuario = await usuarioDe(req).catch(() => null);

  if (body.accion === "clave") return json({ clave: VAPID_PUBLIC });

  // ---------- Novedades para jugadores (no hace falta cuenta) ----------
  if (body.accion === "novedades_alta") {
    const s = body.suscripcion;
    if (!suscripcionValida(s)) return error("Suscripción inválida.");
    const { data: existe } = await admin.from("push_suscripciones").select("id").eq("endpoint", s.endpoint).maybeSingle();
    const { error: e } = existe
      ? await admin.from("push_suscripciones").update({ novedades: true, p256dh: s.keys.p256dh, auth: s.keys.auth }).eq("id", existe.id)
      : await admin.from("push_suscripciones").insert({
        perfil_id: usuario?.id ?? null, endpoint: s.endpoint, p256dh: s.keys.p256dh, auth: s.keys.auth,
        dispositivo: texto(body.dispositivo, 80) || null, admin: false, novedades: true,
      });
    if (e) return error(e.message, 500);
    await avisarNovedad({ titulo: "Rincón Pádel 🎾", cuerpo: "¡Listo! Te vamos a avisar de torneos nuevos, horarios liberados y eventos del club.", url: "/", etiqueta: "rp-novedades-alta" }, s.endpoint);
    return json({ ok: true });
  }

  if (body.accion === "novedades_baja") {
    const endpoint = texto(body.endpoint, 1000);
    const { data: fila } = await admin.from("push_suscripciones").select("id, admin").eq("endpoint", endpoint).maybeSingle();
    if (fila?.admin) await admin.from("push_suscripciones").update({ novedades: false }).eq("id", fila.id);
    else if (fila) await admin.from("push_suscripciones").delete().eq("id", fila.id);
    return json({ ok: true });
  }

  // ---------- Lista de espera (turnos y torneos) ----------
  if (body.accion === "espera_alta") {
    const s = body.suscripcion;
    if (!suscripcionValida(s)) return error("Suscripción inválida.");
    const { data: existe } = await admin.from("push_suscripciones").select("id").eq("endpoint", s.endpoint).maybeSingle();
    const { error: e } = existe
      ? await admin.from("push_suscripciones").update({ p256dh: s.keys.p256dh, auth: s.keys.auth }).eq("id", existe.id)
      : await admin.from("push_suscripciones").insert({
        perfil_id: usuario?.id ?? null, endpoint: s.endpoint, p256dh: s.keys.p256dh, auth: s.keys.auth,
        dispositivo: texto(body.dispositivo, 80) || null, admin: false, novedades: false,
      });
    if (e) return error(e.message, 500);
    return json({ ok: true });
  }

  if (body.accion === "espera_enviar") return json(await enviarListaEspera());

  // ---------- Solo administradores ----------
  if (!(await esAdmin(usuario?.id))) return error("Solo administradores.", 403);

  if (body.accion === "suscribir") {
    const s = body.suscripcion;
    if (!suscripcionValida(s)) return error("Suscripción inválida.");
    const { error: e } = await admin.from("push_suscripciones").upsert({
      perfil_id: usuario!.id, endpoint: s.endpoint, p256dh: s.keys.p256dh, auth: s.keys.auth,
      dispositivo: texto(body.dispositivo, 80) || null, admin: true,
    }, { onConflict: "endpoint" });
    if (e) return error(e.message, 500);
    await avisarPorPush({ titulo: "Rincón Pádel", cuerpo: "✅ Listo: en este dispositivo te van a llegar las reservas nuevas.", url: "/admin.html#agenda", etiqueta: "rp-alta" }, usuario!.id);
    return json({ ok: true });
  }

  if (body.accion === "desuscribir") {
    const endpoint = texto(body.endpoint, 1000);
    const { data: fila } = await admin.from("push_suscripciones").select("id, novedades").eq("endpoint", endpoint).eq("perfil_id", usuario!.id).maybeSingle();
    if (fila?.novedades) await admin.from("push_suscripciones").update({ admin: false }).eq("id", fila.id);
    else if (fila) await admin.from("push_suscripciones").delete().eq("id", fila.id);
    return json({ ok: true });
  }

  if (body.accion === "probar") {
    const r = await avisarPorPush({ titulo: "🔔 Prueba de Rincón Pádel", cuerpo: "Si ves esto, las notificaciones de reservas funcionan.", url: "/admin.html#agenda", etiqueta: "rp-prueba" }, usuario!.id);
    if (!r.ok) return error("No hay dispositivos activados o no se pudo enviar. Activá las notificaciones de nuevo.");
    return json(r);
  }

  if (body.accion === "contar_novedades") {
    const { count } = await admin.from("push_suscripciones").select("id", { count: "exact", head: true }).eq("novedades", true);
    return json({ total: count ?? 0 });
  }

  if (body.accion === "enviar_novedad") {
    const titulo = texto(body.titulo, 60), cuerpo = texto(body.cuerpo, 180);
    let url = texto(body.url, 200) || "/";
    if (!url.startsWith("/")) url = "/";
    if (!titulo || !cuerpo) return error("Falta el título o el texto.");
    const r = await avisarNovedad({ titulo, cuerpo, url, etiqueta: `rp-novedad-${Date.now()}` });
    return json(r);
  }
  return error("Acción desconocida.");
});

/* ---------- Lista de espera: manda lo pendiente y lo marca como enviado (primero marca, así no se repite) ---------- */
const DIAS = ["dom", "lun", "mar", "mié", "jue", "vie", "sáb"];
const hora = (m: number) => `${String(Math.floor(m / 60) % 24).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
const dia = (f: string) => { const d = new Date(f + "T12:00:00Z"); return `${DIAS[d.getUTCDay()]} ${f.slice(8, 10)}/${f.slice(5, 7)}`; };

async function enviarListaEspera() {
  await admin.rpc("revisar_lista_espera_completa").then(({ error: e }) => e && console.warn("revisar_lista_espera", e.message));
  let turnos = 0, torneos = 0;

  const { data: alertas } = await admin.from("alertas_turno").update({ push_enviado: true })
    .eq("push_enviado", false).eq("estado", "activa").not("liberada_en", "is", null).select("*");
  for (const a of alertas ?? []) {
    const cuando = `${dia(a.fecha)} a las ${hora(a.hora_libre)}`;
    const url = `/turnos.html?fecha=${a.fecha}&hora=${a.hora_libre}`;
    if (a.push_endpoint) {
      const r = await avisarEndpoint({ titulo: "🎾 ¡Se liberó tu horario!", cuerpo: `${cuando}. Reservalo rápido antes que otro.`, url, etiqueta: `rp-espera-${a.id}` }, a.push_endpoint);
      turnos += r.ok;
    }
    await avisarPorPush({ titulo: "🔔 Se liberó un horario", cuerpo: `${a.nombre} esperaba ${cuando}. Avisale por WhatsApp.`, url: "/admin.html#consultas", etiqueta: `rp-espera-admin-${a.id}` });
  }

  const { data: entradas } = await admin.from("espera_torneo").update({ push_enviado: true })
    .eq("push_enviado", false).eq("estado", "inscripta").select("*, torneos(nombre, slug)");
  for (const e of entradas ?? []) {
    // deno-lint-ignore no-explicit-any
    const t = (e as any).torneos ?? {};
    if (e.push_endpoint) {
      const r = await avisarEndpoint({ titulo: "✅ ¡Entraron al torneo!", cuerpo: `Se liberó un lugar en ${e.categoria} de ${t.nombre ?? "el torneo"}: ${e.jugador1} y ${e.jugador2} ya están inscriptos.`, url: `/torneo.html?t=${encodeURIComponent(t.slug ?? "")}#inscriptos`, etiqueta: `rp-espera-t-${e.id}` }, e.push_endpoint);
      torneos += r.ok;
    }
    await avisarPorPush({ titulo: "✅ Entró de la lista de espera", cuerpo: `${e.jugador1} y ${e.jugador2} · ${e.categoria} (${t.nombre ?? ""}). Avisales por WhatsApp.`, url: `/admin-torneos.html?id=${e.torneo_id}`, etiqueta: `rp-espera-t-admin-${e.id}` });
  }
  return { ok: true, turnos, torneos };
}
