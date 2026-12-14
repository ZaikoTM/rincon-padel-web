/**
 * Envío de avisos por WhatsApp a los encargados.
 * Proveedor actual: CallMeBot (gratis). Cada encargado activa su número una vez y recibe una clave (apikey)
 * que se carga en el panel → Configuración → Encargados.
 * Para pasar a WhatsApp Cloud API de Meta, solo hay que cambiar enviarWhatsApp().
 */
import { admin } from "./supabase.ts";
import { avisarPorPush, pushListo } from "./push.ts";

async function enviarWhatsApp(telefono: string, apikey: string, texto: string) {
  const url = `https://api.callmebot.com/whatsapp.php?phone=${encodeURIComponent("+" + telefono)}&apikey=${encodeURIComponent(apikey)}&text=${encodeURIComponent(texto)}`;
  const res = await fetch(url);
  const cuerpo = await res.text();
  if (!res.ok || /error/i.test(cuerpo.slice(0, 300))) throw new Error(`CallMeBot ${res.status}: ${cuerpo.slice(0, 200)}`);
}

export async function avisarEncargados(texto: string, tipo = "nueva_reserva") {
  // 1) Notificación push al celular de los administradores (gratis, la web instalada).
  if (pushListo()) {
    const titulo = tipo === "nueva_reserva" ? "🎾 Nueva reserva pagada" : "🔔 Rincón Pádel";
    let estado = "enviado", err: string | null = null;
    try {
      const r = await avisarPorPush({ titulo, cuerpo: texto, url: "/admin.html#agenda", etiqueta: `rp-${tipo}-${Date.now()}` });
      if (!r.ok) { estado = "error"; err = r.error ? "No se pudo enviar a ningún dispositivo" : "Ningún celular tiene las notificaciones activadas"; }
    } catch (ex) {
      estado = "error";
      err = String((ex as Error).message ?? ex);
    }
    await admin.from("avisos").insert({ tipo, destinatario: "Notificación en el celular (admins)", mensaje: texto, estado, error: err });
  }
  // 2) WhatsApp por CallMeBot, para los encargados que tengan su clave.
  const { data: encargados } = await admin.from("encargados").select("*").eq("activo", true);
  for (const e of encargados ?? []) {
    if (!e.callmebot_apikey) continue;
    let estado = "enviado", err: string | null = null;
    try {
      await enviarWhatsApp(e.whatsapp, e.callmebot_apikey, texto);
    } catch (ex) {
      estado = "error";
      err = String((ex as Error).message ?? ex);
    }
    await admin.from("avisos").insert({ tipo, destinatario: `${e.nombre} · WhatsApp`, mensaje: texto, estado, error: err });
  }
}

/**
 * WhatsApp AL JUGADOR con su turno confirmado. Se llama SOLO cuando Mercado Pago aprobó la seña
 * (webhook-mercadopago), nunca antes.
 *
 * CallMeBot no sirve para esto (solo manda mensajes a tu propio número). Hace falta WhatsApp Cloud API de Meta:
 *   - WA_TOKEN: token permanente de la app de Meta (secreto de Supabase, nunca en el front).
 *   - WA_PHONE_ID: id del número de WhatsApp Business del club.
 *   - WA_PLANTILLA: nombre de la plantilla aprobada (ej. "turno_confirmado"), idioma es_AR,
 *     con 3 variables en el cuerpo: {{1}} nombre, {{2}} día y hora, {{3}} saldo a pagar en la cancha.
 * Mientras no estén cargados, no envía nada y deja anotado el aviso como "sin configurar".
 */
// deno-lint-ignore no-explicit-any
export async function avisarJugador(r: any, diaHora: string, saldo: string) {
  if (!r?.celular) return;
  const token = Deno.env.get("WA_TOKEN");
  const phoneId = Deno.env.get("WA_PHONE_ID");
  // Apagado hasta que el club tenga WhatsApp Business (decisión 14/12/2026): sin claves no hace nada.
  if (!token || !phoneId) return;
  const plantilla = Deno.env.get("WA_PLANTILLA") || "turno_confirmado";
  const nombre = String(r.nombre || "").split(" ")[0] || "jugador";
  const texto = `¡Hola ${nombre}! Tu turno en Rincón Pádel está confirmado: ${diaHora}. Saldo a pagar en la cancha: ${saldo}. ¡Nos vemos en la cancha! 🎾`;
  let estado = "enviado", err: string | null = null;
  try {
    if (!token || !phoneId) {
      estado = "sin_configurar";
      throw new Error("Falta configurar WhatsApp Cloud API (WA_TOKEN y WA_PHONE_ID).");
    }
    const res = await fetch(`https://graph.facebook.com/v21.0/${phoneId}/messages`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        messaging_product: "whatsapp",
        to: r.celular,
        type: "template",
        template: {
          name: plantilla,
          language: { code: "es_AR" },
          components: [{ type: "body", parameters: [nombre, diaHora, saldo].map((t) => ({ type: "text", text: t })) }],
        },
      }),
    });
    if (!res.ok) throw new Error(`WhatsApp ${res.status}: ${(await res.text()).slice(0, 200)}`);
  } catch (ex) {
    if (estado !== "sin_configurar") estado = "error";
    err = String((ex as Error).message ?? ex);
  }
  await admin.from("avisos").insert({ tipo: "turno_confirmado_jugador", destinatario: `${r.nombre} (${r.celular})`, mensaje: texto, estado, error: err });
}
