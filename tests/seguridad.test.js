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

test("las fotos de alumnos van a un depósito privado y no salen del panel", () => {
  const sql = leer("supabase/migrations/20261230030000_fotos_privadas_alumnos.sql");
  assert.match(sql, /'alumnos', 'alumnos', false/);
  assert.match(sql, /as restrictive for all to public/);
  assert.doesNotMatch(leer("js/datos/supabase.js"), /from\("alumnos"\)\.(getPublicUrl|createSignedUrl)/);
  // Solo el panel puede usarlas: nada de la web pública, los tickets ni los flyers.
  const permitidos = new Set(["paginas/admin-alumnos.js", "paginas/admin-cobros.js", "componentes/cobroClase.js", "componentes/fotoAlumno.js", "servicios/alumnos.js"]);
  const usan = readdirSync(new URL("js/", raiz), { recursive: true }).map((f) => String(f).replaceAll("\\", "/"))
    .filter((f) => f.endsWith(".js") && !f.includes("vendor") && /from ["'][^"']*(fotoAlumno|fotosPrivadas)\.js/.test(leer(`js/${f}`)));
  assert.deepEqual(usan.filter((f) => !permitidos.has(f)), []);
});

test("la última versión de reserva_publica no entrega celular ni datos del pago", () => {
  const dir = "supabase/migrations/";
  const sql = readdirSync(new URL(dir, raiz)).sort().map((f) => leer(dir + f)).join("\n");
  const ultima = sql.split("function public.reserva_publica").at(-1).split("$$;")[0];
  assert.doesNotMatch(ultima, /to_jsonb|celular|mp_payment/);
});
