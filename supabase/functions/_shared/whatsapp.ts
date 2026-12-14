/**
 * Envío de avisos por WhatsApp a los encargados.
 * Proveedor actual: CallMeBot (gratis). Cada encargado activa su número una vez y recibe una clave (apikey)
 * que se carga en el panel → Configuración → Encargados.
 * Para pasar a WhatsApp Cloud API de Meta, solo hay que cambiar enviarWhatsApp().
 */
import { admin } from "./supabase.ts";

async function enviarWhatsApp(telefono: string, apikey: string, texto: string) {
  const url = `https://api.callmebot.com/whatsapp.php?phone=${encodeURIComponent("+" + telefono)}&apikey=${encodeURIComponent(apikey)}&text=${encodeURIComponent(texto)}`;
  const res = await fetch(url);
  const cuerpo = await res.text();
  if (!res.ok || /error/i.test(cuerpo.slice(0, 300))) throw new Error(`CallMeBot ${res.status}: ${cuerpo.slice(0, 200)}`);
}

export async function avisarEncargados(texto: string, tipo = "nueva_reserva") {
  const { data: encargados } = await admin.from("encargados").select("*").eq("activo", true);
  for (const e of encargados ?? []) {
    let estado = "enviado", err: string | null = null;
    try {
      if (!e.callmebot_apikey) throw new Error("Falta la clave de CallMeBot");
      await enviarWhatsApp(e.whatsapp, e.callmebot_apikey, texto);
    } catch (ex) {
      estado = "error";
      err = String((ex as Error).message ?? ex);
    }
    await admin.from("avisos").insert({ tipo, destinatario: `${e.nombre} (${e.whatsapp})`, mensaje: texto, estado, error: err });
  }
}
