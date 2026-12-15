/** reservar-clase — reserva una clase (ocupa la cancha, sin seña online) y avisa a los encargados. */
import { corsHeaders, json, error, usarOrigen } from "../_shared/cors.ts";
import { admin, usuarioDe } from "../_shared/supabase.ts";
import { mensajeNuevaReserva } from "../_shared/mensajes.ts";
import { avisarEncargados } from "../_shared/whatsapp.ts";

Deno.serve(async (req) => {
  usarOrigen(req);
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  try {
    const { profesor_id, inicio, fin, nombre, celular } = await req.json();
    if (!profesor_id || !inicio || !fin || !nombre?.trim() || !/^549\d{10}$/.test(celular ?? "")) return error("Faltan datos.");
    if (String(nombre).trim().split(/\s+/).filter((p: string) => /^[\p{L}'.-]{2,}$/u.test(p)).length < 2) return error("Poné tu nombre y apellido.");
    const usuario = await usuarioDe(req);
    const { data: r, error: e } = await admin.rpc("reservar_clase", {
      p_profesor: profesor_id, p_inicio: inicio, p_fin: fin, p_nombre: nombre.trim().slice(0, 80), p_celular: celular, p_perfil: usuario?.id ?? null,
    });
    if (e) return error(e.message.replace(/^.*?: /, ""), 409);
    await avisarEncargados(mensajeNuevaReserva(r), "nueva_clase");
    return json({ id: r.id, inicio: r.inicio, fin: r.fin });
  } catch (ex) {
    console.error(ex);
    return error("Error inesperado.", 500);
  }
});
