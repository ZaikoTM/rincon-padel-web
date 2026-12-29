/**
 * Sitemap de torneos (para Google): /sitemap-torneos.xml → esta función (vercel.json).
 * Lee los torneos publicados de Supabase con la clave pública (solo lo que ya es público en la web).
 * Si Supabase no responde, devuelve un sitemap vacío válido (no rompe nada).
 */
const SUPABASE_URL = "https://lrwadohtbpdjnfduiqlv.supabase.co";
const CLAVE_PUBLICA = "sb_publishable_k0WfBRm4nTdQ7ypvZ3fb7A_dwLPL1Q5";
const SITIO = "https://rinconpadel.com.ar";

const escaparXml = (s) => String(s).replace(/[<>&'"]/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", "'": "&apos;", '"': "&quot;" })[c]);

export default async function handler(req, res) {
  let torneos = [];
  try {
    const r = await fetch(`${SUPABASE_URL}/rest/v1/torneos?select=slug,afiche_url,fecha_inicio,fecha_fin,estado,creado_en&estado=not.in.(borrador,cancelado)&order=fecha_inicio.desc&limit=200`, {
      headers: { apikey: CLAVE_PUBLICA, Authorization: `Bearer ${CLAVE_PUBLICA}` },
    });
    if (r.ok) torneos = await r.json();
  } catch {}
  // Día en Argentina con el corte de las 06:00 (misma regla que js/padel/vigencia.js).
  const hoy = new Date(Date.now() - 9 * 3600000).toISOString().slice(0, 10);
  const urls = (Array.isArray(torneos) ? torneos : []).filter((t) => t && t.slug).map((t) => {
    const vigente = t.estado !== "finalizado" && (t.fecha_fin || t.fecha_inicio || "") >= hoy;
    const lastmod = vigente ? hoy : (t.fecha_fin || t.fecha_inicio || hoy);
    return `  <url><loc>${SITIO}/torneo.html?t=${escaparXml(encodeURIComponent(t.slug))}</loc><lastmod>${lastmod}</lastmod><changefreq>${vigente ? "daily" : "monthly"}</changefreq><priority>${vigente ? "0.8" : "0.4"}</priority>${/^https:\/\//.test(t.afiche_url || "") ? `<image:image><image:loc>${escaparXml(t.afiche_url)}</image:loc></image:image>` : ""}</url>`;
  });
  res.setHeader("Content-Type", "application/xml; charset=utf-8");
  res.setHeader("Cache-Control", "public, max-age=0, s-maxage=3600, stale-while-revalidate=86400");
  res.status(200).send(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n${urls.join("\n")}\n</urlset>\n`);
}
