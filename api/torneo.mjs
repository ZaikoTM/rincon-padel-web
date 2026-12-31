/**
 * Link para compartir un torneo: /torneo/<slug> → esta función (vercel.json).
 * WhatsApp, Instagram y Facebook no ejecutan JavaScript: acá leen el nombre, la fecha y el flyer del torneo.
 * A las personas las lleva a torneo.html?t=<slug> (conserva #inscribirse).
 */
const SUPABASE_URL = "https://lrwadohtbpdjnfduiqlv.supabase.co";
const CLAVE_PUBLICA = "sb_publishable_k0WfBRm4nTdQ7ypvZ3fb7A_dwLPL1Q5";
const SITIO = "https://rinconpadel.com.ar";

const escapar = (s) => String(s ?? "").replace(/[<>&'"]/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", "'": "&#39;", '"': "&quot;" })[c]);
const fecha = (iso) => {
  const d = new Date(`${iso}T12:00:00Z`);
  return isNaN(d) ? "" : d.toLocaleDateString("es-AR", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
};

export function paginaTorneo(slug, t) {
  const id = encodeURIComponent(slug);
  const destino = `/torneo.html?t=${id}`;
  const titulo = t ? `${t.nombre} · Torneo de pádel en Villaguay` : "Torneo de pádel en Villaguay · Rincón Pádel";
  const dia = t && fecha(t.fecha_inicio);
  const desc = `${dia ? `${dia[0].toUpperCase()}${dia.slice(1)}. ` : ""}Inscripción, horarios, resultados y llaves en Rincón Pádel.`;
  const flyer = /^https:\/\//.test(t?.afiche_url || "") ? t.afiche_url : "";
  return `<!DOCTYPE html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapar(titulo)}</title>
<meta name="description" content="${escapar(desc)}">
<link rel="canonical" href="${SITIO}${destino}">
<link rel="icon" href="/favicon.ico" sizes="48x48"><link rel="icon" href="/assets/icons/favicon-192.png" type="image/png" sizes="192x192">
<meta property="og:url" content="${SITIO}/torneo/${id}">
<meta property="og:type" content="website"><meta property="og:locale" content="es_AR"><meta property="og:site_name" content="Rincón Pádel">
<meta property="og:title" content="${escapar(titulo)}">
<meta property="og:description" content="${escapar(desc)}">
<meta property="og:image" content="${escapar(flyer || `${SITIO}/assets/og/torneos-de-padel-villaguay.jpg`)}">
<meta name="twitter:card" content="summary_large_image">
<noscript><meta http-equiv="refresh" content="0;url=${destino}"></noscript>
<style>body{background:#0a0a0a;color:#fff;font-family:sans-serif;text-align:center;padding:40vh 16px}a{color:#5be33a}</style>
<script>location.replace(${JSON.stringify(destino).replace(/</g, "\\u003c")} + location.hash)</script>
</head><body><a href="${destino}">Ver el torneo</a></body></html>
`;
}

export default async function handler(req, res) {
  const slug = String(req.query?.slug || "").slice(0, 200);
  let t = null;
  try {
    const r = await fetch(`${SUPABASE_URL}/rest/v1/torneos?select=nombre,fecha_inicio,afiche_url&slug=eq.${encodeURIComponent(slug)}&estado=neq.borrador&limit=1`, {
      headers: { apikey: CLAVE_PUBLICA, Authorization: `Bearer ${CLAVE_PUBLICA}` },
      signal: AbortSignal.timeout(4000),
    });
    if (r.ok) [t = null] = await r.json();
  } catch {}
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.setHeader("Cache-Control", `public, max-age=0, s-maxage=${t ? 300 : 30}`);
  res.status(200).send(paginaTorneo(slug, t));
}
