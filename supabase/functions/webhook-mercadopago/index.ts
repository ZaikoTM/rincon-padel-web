/**
 * webhook-mercadopago — Mercado Pago avisa acá cuando se paga una seña.
 * Solo procesa pagos con external_reference "RP-..." (los de NikaMed van a su propio webhook).
 * Si el pago está aprobado: confirma la reserva y avisa a los encargados por WhatsApp.
 * Variables: MP_ACCESS_TOKEN, MP_WEBHOOK_SECRET (opcional, para validar la firma).
 */
import { admin } from "../_shared/supabase.ts";
import { mensajeNuevaReserva, fechaHora } from "../_shared/mensajes.ts";
import { avisarEncargados, avisarJugador } from "../_shared/whatsapp.ts";

const MP_TOKEN = Deno.env.get("MP_ACCESS_TOKEN")!;
const SECRETO = Deno.env.get("MP_WEBHOOK_SECRET");

async function firmaValida(req: Request, dataId: string) {
  if (!SECRETO) return true;
  const firma = req.headers.get("x-signature") ?? "";
  const requestId = req.headers.get("x-request-id") ?? "";
  const partes = Object.fromEntries(firma.split(",").map((p) => p.trim().split("=")));
  const manifiesto = `id:${dataId.toLowerCase()};request-id:${requestId};ts:${partes.ts};`;
  const clave = await crypto.subtle.importKey("raw", new TextEncoder().encode(SECRETO), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", clave, new TextEncoder().encode(manifiesto));
  const hex = [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, "0")).join("");
  return hex === partes.v1;
}

Deno.serve(async (req) => {
  try {
    const url = new URL(req.url);
    const cuerpo = req.method === "POST" ? await req.json().catch(() => ({})) : {};
    const tipo = cuerpo.type ?? url.searchParams.get("type") ?? url.searchParams.get("topic");
    const dataId = String(cuerpo.data?.id ?? url.searchParams.get("data.id") ?? url.searchParams.get("id") ?? "");
    if (tipo !== "payment" || !dataId) return new Response("ignorado", { status: 200 });
    if (!(await firmaValida(req, dataId))) return new Response("firma inválida", { status: 401 });

    const res = await fetch(`https://api.mercadopago.com/v1/payments/${dataId}`, { headers: { Authorization: `Bearer ${MP_TOKEN}` } });
    const pago = await res.json();
    const ref: string = pago.external_reference ?? "";
    if (!ref.startsWith("RP-")) return new Response("no es de Rincón Pádel", { status: 200 });
    const id = ref.slice(3);

    const { data: r } = await admin.from("reservas").select("*").eq("id", id).maybeSingle();
    if (!r) return new Response("reserva no encontrada", { status: 200 });
    if (pago.status !== "approved") return new Response("pago no aprobado", { status: 200 });
    if (r.estado === "confirmada" && r.mp_payment_id) return new Response("ya procesado", { status: 200 });

    // Si la retención venció pero el horario sigue libre, se confirma igual. Si no, queda para devolver.
    let nuevoEstado = "confirmada";
    if (r.estado !== "pendiente_pago") {
      const { data: choque } = await admin.from("reservas").select("id")
        .in("estado", ["pendiente_pago", "confirmada", "jugada"]).neq("id", r.id).lt("inicio", r.fin).gt("fin", r.inicio).limit(1);
      nuevoEstado = choque && choque.length ? "pago_sin_turno" : "confirmada";
    }
    const { data: act, error: e } = await admin.from("reservas")
      .update({ estado: nuevoEstado, sena_pagada: true, mp_payment_id: String(pago.id) }).eq("id", r.id).select().single();
    if (e) {
      // Violación de superposición: alguien tomó el horario mientras tanto
      await admin.from("reservas").update({ estado: "pago_sin_turno", sena_pagada: true, mp_payment_id: String(pago.id) }).eq("id", r.id);
      await avisarEncargados(`⚠️ *Rincón Pádel*: llegó un pago de seña (${pago.id}) de ${r.nombre} pero el horario ya estaba ocupado. Hay que devolverlo o reubicarlo.`, "pago_sin_turno");
      return new Response("pago sin turno", { status: 200 });
    }
    if (nuevoEstado === "confirmada") {
      await avisarEncargados(mensajeNuevaReserva(act));
      // Recién ahora (seña aprobada) le llega el WhatsApp al jugador.
      const saldo = Number(act.precio_total) - Number(act.sena || 0);
      await avisarJugador(act, fechaHora(act.inicio, act.fin), "$" + Math.round(saldo).toLocaleString("es-AR"));
    }
    else await avisarEncargados(`⚠️ *Rincón Pádel*: pago de seña de ${r.nombre} llegó tarde y el horario ya estaba ocupado. Revisar en el panel.`, "pago_sin_turno");
    return new Response("ok", { status: 200 });
  } catch (ex) {
    console.error(ex);
    return new Response("error", { status: 500 });
  }
});
