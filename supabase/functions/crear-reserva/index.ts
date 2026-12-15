/**
 * crear-reserva — la usan la web (y en el futuro el bot de WhatsApp).
 * 1) Valida y retiene el horario (función SQL crear_reserva_pendiente: anti doble reserva).
 * 2) Crea el pago de la seña en Mercado Pago (Checkout Pro) a nombre de "Rincón Pádel".
 * Variables: MP_ACCESS_TOKEN (misma cuenta que NikaMed), SITE_URL (https://rinconpadel.com.ar).
 */
import { corsHeaders, json, error, usarOrigen } from "../_shared/cors.ts";
import { admin, usuarioDe } from "../_shared/supabase.ts";
import { fechaHora } from "../_shared/mensajes.ts";

const MP_TOKEN = Deno.env.get("MP_ACCESS_TOKEN")!;
const SITE_URL = (Deno.env.get("SITE_URL") ?? "").replace(/\/$/, "");
const FUNCIONES_URL = `${Deno.env.get("SUPABASE_URL")}/functions/v1`;

Deno.serve(async (req) => {
  usarOrigen(req);
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  try {
    const { inicio, duracion_min, nombre, celular } = await req.json();
    if (!inicio || !duracion_min || !nombre?.trim() || !/^549\d{10}$/.test(celular ?? "")) return error("Faltan datos de la reserva.");
    if (String(nombre).trim().split(/\s+/).filter((p: string) => /^[\p{L}'.-]{2,}$/u.test(p)).length < 2) return error("Poné tu nombre y apellido.");
    const usuario = await usuarioDe(req);

    const { data: r, error: e } = await admin.rpc("crear_reserva_pendiente", {
      p_inicio: inicio, p_duracion: Number(duracion_min), p_nombre: nombre.trim().slice(0, 80), p_celular: celular, p_perfil: usuario?.id ?? null, p_canal: "web",
    });
    if (e) return error(e.message.replace(/^.*?: /, ""), 409);

    const titulo = `Rincón Pádel – Seña turno ${duracion_min === 90 ? "1:30 h" : "2 h"} – ${fechaHora(r.inicio, r.fin)}`;
    const preferencia = {
      items: [{ id: r.id, title: titulo, quantity: 1, currency_id: "ARS", unit_price: Number(r.sena) }],
      payer: { name: nombre.trim() },
      external_reference: `RP-${r.id}`,
      statement_descriptor: "RINCONPADEL",
      notification_url: `${FUNCIONES_URL}/webhook-mercadopago`,
      back_urls: {
        success: `${SITE_URL}/reserva.html?id=${r.id}`,
        pending: `${SITE_URL}/reserva.html?id=${r.id}`,
        failure: `${SITE_URL}/reserva.html?id=${r.id}&status=failure`,
      },
      auto_return: "approved",
      binary_mode: true,
      expires: true,
      expiration_date_to: r.vence_retencion,
      metadata: { sistema: "rincon-padel", reserva_id: r.id },
    };
    const res = await fetch("https://api.mercadopago.com/checkout/preferences", {
      method: "POST",
      headers: { Authorization: `Bearer ${MP_TOKEN}`, "Content-Type": "application/json" },
      body: JSON.stringify(preferencia),
    });
    const mp = await res.json();
    if (!res.ok) {
      await admin.from("reservas").update({ estado: "expirada" }).eq("id", r.id);
      console.error("MP", mp);
      return error("No se pudo iniciar el pago. Probá de nuevo.", 502);
    }
    await admin.from("reservas").update({ mp_preference_id: mp.id }).eq("id", r.id);
    return json({ reserva: { id: r.id, inicio: r.inicio, fin: r.fin, sena: r.sena, vence_retencion: r.vence_retencion }, urlPago: mp.init_point });
  } catch (ex) {
    console.error(ex);
    return error("Error inesperado.", 500);
  }
});
