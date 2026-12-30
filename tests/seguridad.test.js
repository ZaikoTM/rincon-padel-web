import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";

const raiz = new URL("../", import.meta.url);
const leer = (r) => readFileSync(new URL(r, raiz), "utf8");

test("los archivos públicos no tienen claves secretas", () => {
  const archivos = readdirSync(new URL("js/", raiz), { recursive: true }).map(String)
    .filter((f) => f.endsWith(".js") && !f.includes("vendor")).map((f) => `js/${f}`);
  archivos.push("sw.js", ...readdirSync(raiz).filter((f) => f.endsWith(".html")));
  for (const f of archivos) assert.doesNotMatch(leer(f), /sb_secret_\w|service_role|APP_USR-\w|GOCSPX-|PRIVATE KEY|eyJ[\w-]{20,}\.[\w-]{20,}/, f);
});

test("la última versión de reserva_publica no entrega celular ni datos del pago", () => {
  const dir = "supabase/migrations/";
  const sql = readdirSync(new URL(dir, raiz)).sort().map((f) => leer(dir + f)).join("\n");
  const ultima = sql.split("function public.reserva_publica").at(-1).split("$$;")[0];
  assert.doesNotMatch(ultima, /to_jsonb|celular|mp_payment/);
});
