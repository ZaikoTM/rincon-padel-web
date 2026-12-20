/**
 * Notificaciones push (Web Push, gratis) al celular/compu de los administradores.
 * Secretos: VAPID_PUBLIC_KEY y VAPID_PRIVATE_KEY (se generan una vez; la privada nunca va al front).
 */
import webpush from "npm:web-push@3.6.7";
import { admin } from "./supabase.ts";

export const VAPID_PUBLIC = Deno.env.get("VAPID_PUBLIC_KEY") ?? "";
const VAPID_PRIVATE = Deno.env.get("VAPID_PRIVATE_KEY") ?? "";
const CONTACTO = Deno.env.get("VAPID_CONTACTO") ?? "https://rinconpadel.com.ar";

export const pushListo = () => Boolean(VAPID_PUBLIC && VAPID_PRIVATE);
if (pushListo()) webpush.setVapidDetails(CONTACTO, VAPID_PUBLIC, VAPID_PRIVATE);

type Aviso = { titulo: string; cuerpo: string; url?: string; etiqueta?: string };

// deno-lint-ignore no-explicit-any
async function enviarA(s: any, aviso: Aviso) {
  await webpush.sendNotification(
    { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
    JSON.stringify(aviso),
    { TTL: 60 * 60 * 12, urgency: "high" },
  );
}

/** Manda el aviso a todos los dispositivos de administradores. Devuelve cuántos salieron bien. */
export async function avisarPorPush(aviso: Aviso, soloPerfil?: string): Promise<{ ok: number; error: number }> {
  if (!pushListo()) return { ok: 0, error: 0 };
  let q = admin.from("push_suscripciones").select("*").eq("admin", true);
  if (soloPerfil) q = q.eq("perfil_id", soloPerfil);
  const { data: subs } = await q;
  return enviarATodas(subs ?? [], aviso);
}

/** Novedad del club a todos los que activaron "Avisos de novedades" (o solo a un endpoint, para la bienvenida). */
export async function avisarNovedad(aviso: Aviso, soloEndpoint?: string): Promise<{ ok: number; error: number }> {
  if (!pushListo()) return { ok: 0, error: 0 };
  let q = admin.from("push_suscripciones").select("*").eq("novedades", true);
  if (soloEndpoint) q = q.eq("endpoint", soloEndpoint);
  const { data: subs } = await q;
  return enviarATodas(subs ?? [], aviso);
}

/** Aviso a UN dispositivo (lista de espera: el jugador que activó el aviso). */
export async function avisarEndpoint(aviso: Aviso, endpoint: string): Promise<{ ok: number; error: number }> {
  if (!pushListo() || !endpoint) return { ok: 0, error: 0 };
  const { data: subs } = await admin.from("push_suscripciones").select("*").eq("endpoint", endpoint);
  return enviarATodas(subs ?? [], aviso);
}

// deno-lint-ignore no-explicit-any
async function enviarATodas(subs: any[], aviso: Aviso): Promise<{ ok: number; error: number }> {
  let ok = 0, error = 0;
  for (const s of subs) {
    try {
      await enviarA(s, aviso);
      ok++;
    } catch (ex) {
      error++;
      // 404/410: el dispositivo ya no existe (desinstaló, cambió de navegador): se borra.
      const codigo = (ex as { statusCode?: number }).statusCode;
      if (codigo === 404 || codigo === 410) await admin.from("push_suscripciones").delete().eq("id", s.id);
      else console.warn("push", codigo, String((ex as Error).message ?? ex));
    }
  }
  return { ok, error };
}
