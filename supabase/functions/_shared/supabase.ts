import { createClient } from "npm:@supabase/supabase-js@2";

/** Cliente con service role (salta RLS). Solo en el servidor. */
export const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
  auth: { persistSession: false },
});

/** Usuario que hace la llamada (o null si es anónimo). */
export async function usuarioDe(req: Request) {
  const token = (req.headers.get("Authorization") ?? "").replace("Bearer ", "");
  if (!token) return null;
  const { data } = await admin.auth.getUser(token);
  return data.user ?? null;
}

export async function esAdmin(userId: string | undefined) {
  if (!userId) return false;
  const { data } = await admin.from("perfiles").select("rol").eq("id", userId).maybeSingle();
  return data?.rol === "admin";
}
