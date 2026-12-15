/** notificar-encargados — la usa el panel al cargar una reserva manual. Solo admins. */
import { corsHeaders, json, error, usarOrigen } from "../_shared/cors.ts";
import { admin, usuarioDe, esAdmin } from "../_shared/supabase.ts";
import { mensajeNuevaReserva } from "../_shared/mensajes.ts";
import { avisarEncargados } from "../_shared/whatsapp.ts";

Deno.serve(async (req) => {
  usarOrigen(req);
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  const usuario = await usuarioDe(req);
  if (!(await esAdmin(usuario?.id))) return error("Solo administradores.", 403);
  const { reserva_id } = await req.json();
  const { data: r } = await admin.from("reservas").select("*").eq("id", reserva_id).maybeSingle();
  if (!r) return error("Reserva no encontrada.", 404);
  await avisarEncargados(mensajeNuevaReserva(r));
  return json({ ok: true });
});
