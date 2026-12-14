/**
 * RINCÓN PÁDEL — supabaseClient.js
 * Única responsabilidad: crear el cliente de Supabase y exponerlo.
 * El SDK se carga desde nuestro dominio (js/vendor/supabase.js), igual que en NikaMed,
 * con un <script> clásico ANTES de los módulos.
 */
import { SUPABASE, supabaseConfigurado } from "./config.js";

let cliente = null;

export function getSupabase() {
  if (cliente) return cliente;
  if (!supabaseConfigurado()) return null;
  if (!window.supabase || typeof window.supabase.createClient !== "function") {
    console.error("[RinconPadel] No se cargó js/vendor/supabase.js");
    return null;
  }
  cliente = window.supabase.createClient(SUPABASE.url, SUPABASE.anonKey, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
  });
  return cliente;
}
