// CORS para que la web pueda llamar a las funciones.
// Acepta el dominio principal (SITE_URL), su versión con www y la dirección de Vercel,
// así la web sigue andando mientras se cambia de dominio. Se pueden sumar más en ORIGENES_EXTRA (separados por coma).
const SITE = (Deno.env.get("SITE_URL") ?? "").replace(/\/$/, "");
const PERMITIDOS = new Set(
  [
    SITE,
    SITE.replace("://", "://www."),
    "https://rincon-padel-web.vercel.app",
    ...(Deno.env.get("ORIGENES_EXTRA") ?? "").split(","),
  ].map((x) => x.trim().replace(/\/$/, "")).filter(Boolean),
);

export const corsHeaders: Record<string, string> = {
  "Access-Control-Allow-Origin": SITE || "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin",
};

/** Responde con el origen de quien llama si es uno de los permitidos. Llamarla al empezar cada pedido. */
export function usarOrigen(req: Request) {
  const o = req.headers.get("origin");
  if (!SITE) corsHeaders["Access-Control-Allow-Origin"] = "*";
  else if (o && PERMITIDOS.has(o)) corsHeaders["Access-Control-Allow-Origin"] = o;
  else corsHeaders["Access-Control-Allow-Origin"] = SITE;
}

export function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
}

export function error(mensaje: string, status = 400) {
  return json({ error: mensaje }, status);
}
