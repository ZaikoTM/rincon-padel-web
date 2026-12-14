// CORS para que la web pueda llamar a las funciones.
const ORIGEN = Deno.env.get("SITE_URL") ?? "*";

export const corsHeaders = {
  "Access-Control-Allow-Origin": ORIGEN,
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

export function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
}

export function error(mensaje: string, status = 400) {
  return json({ error: mensaje }, status);
}
