/**
 * push — alta/baja de notificaciones en el celular de un administrador, y aviso de prueba.
 * Body: { accion: "clave" } → clave pública VAPID (para suscribirse)
 *       { accion: "suscribir", suscripcion, dispositivo } | { accion: "desuscribir", endpoint } | { accion: "probar" }
 */
import { corsHeaders, json, error, usarOrigen } from "../_shared/cors.ts";
import { admin, usuarioDe, esAdmin } from "../_shared/supabase.ts";
import { avisarPorPush, pushListo, VAPID_PUBLIC } from "../_shared/push.ts";

Deno.serve(async (req) => {
  usarOrigen(req);
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  const usuario = await usuarioDe(req);
  if (!(await esAdmin(usuario?.id))) return error("Solo administradores.", 403);
  if (!pushListo()) return error("Falta configurar las notificaciones (claves VAPID).", 503);
  const body = await req.json().catch(() => ({}));

  if (body.accion === "clave") return json({ clave: VAPID_PUBLIC });

  if (body.accion === "suscribir") {
    const s = body.suscripcion;
    if (!s?.endpoint || !s?.keys?.p256dh || !s?.keys?.auth || !/^https:\/\//.test(s.endpoint)) return error("Suscripción inválida.");
    const { error: e } = await admin.from("push_suscripciones").upsert({
      perfil_id: usuario!.id, endpoint: s.endpoint, p256dh: s.keys.p256dh, auth: s.keys.auth,
      dispositivo: String(body.dispositivo ?? "").slice(0, 80) || null,
    }, { onConflict: "endpoint" });
    if (e) return error(e.message, 500);
    await avisarPorPush({ titulo: "Rincón Pádel", cuerpo: "✅ Listo: en este dispositivo te van a llegar las reservas nuevas.", url: "/admin.html#agenda", etiqueta: "rp-alta" }, usuario!.id);
    return json({ ok: true });
  }

  if (body.accion === "desuscribir") {
    await admin.from("push_suscripciones").delete().eq("endpoint", String(body.endpoint ?? "")).eq("perfil_id", usuario!.id);
    return json({ ok: true });
  }

  if (body.accion === "probar") {
    const r = await avisarPorPush({ titulo: "🔔 Prueba de Rincón Pádel", cuerpo: "Si ves esto, las notificaciones de reservas funcionan.", url: "/admin.html#agenda", etiqueta: "rp-prueba" }, usuario!.id);
    if (!r.ok) return error("No hay dispositivos activados o no se pudo enviar. Activá las notificaciones de nuevo.");
    return json(r);
  }
  return error("Acción desconocida.");
});
