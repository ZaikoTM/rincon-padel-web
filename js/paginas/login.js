/** Página de login / registro. */
import { montarLayout } from "../nav.js";
import { ingresar, ingresarConGoogle, ingresarConTokenGoogle, GOOGLE_CLIENT_ID, registrarse, recuperarClave, entrarComoAdminDemo, esDemo, obtenerPerfil } from "../auth.js";
import { $, $$, conBoton, toast, datosFormulario } from "../ui.js";

montarLayout();

const volver = new URLSearchParams(location.search).get("volver") || "mi-cuenta.html";
const destino = /^[\w\-./?=&%]+$/.test(volver) && !volver.includes("//") ? volver : "mi-cuenta.html";

if (esDemo) {
  $$("[data-solo-real]").forEach((n) => n.classList.add("oculto"));
  $("#caja-demo").classList.remove("oculto");
  $("#aviso-login").innerHTML = `<div class="aviso aviso--info" style="margin-bottom:14px">Modo demo: no hace falta contraseña. Tus datos quedan solo en este navegador.</div>`;
} else {
  $("#li-pass").required = true;
  $("#re-pass").required = true;
}

const errUrl = new URLSearchParams(location.hash.slice(1)).get("error_description") || new URLSearchParams(location.search).get("error_description");
if (errUrl) $("#aviso-login").innerHTML = `<div class="aviso aviso--error" style="margin-bottom:14px">No se pudo ingresar con Google. Probá de nuevo o usá tu email.</div>`;

$$(".subpestanas [data-tab]").forEach((b) =>
  b.addEventListener("click", () => {
    $$(".subpestanas [data-tab]").forEach((x) => x.setAttribute("aria-selected", x === b));
    $$("[data-panel]").forEach((p) => p.classList.toggle("oculto", p.dataset.panel !== b.dataset.tab));
  })
);

/** Al ingresar se ve la animación de entrada (js/cabecera.js) en la página que sigue. */
const conEntrada = () => { try { sessionStorage.setItem("rp-entrada", "ingreso"); } catch {} };
const entrar = (a) => { conEntrada(); location.href = a; };

$("#form-ingresar").onsubmit = (e) => {
  e.preventDefault();
  const d = datosFormulario(e.target);
  conBoton(e.submitter, async () => {
    await ingresar(d.email, d.password);
    await obtenerPerfil(true);
    entrar(destino);
  });
};

$("#form-registro").onsubmit = (e) => {
  e.preventDefault();
  const d = datosFormulario(e.target);
  conBoton(e.submitter, async () => {
    const { necesitaConfirmar } = await registrarse(d);
    if (necesitaConfirmar) {
      $("#aviso-login").innerHTML = `<div class="aviso aviso--ok" style="margin-bottom:14px">¡Listo! Te mandamos un email para confirmar la cuenta. Después ingresá.</div>`;
      return;
    }
    entrar(destino);
  });
};

$("#btn-olvide").onclick = (e) => {
  const email = $("#li-email").value;
  if (!email) return toast("Escribí tu email arriba y tocá de nuevo.", "info");
  conBoton(e.currentTarget, async () => {
    await recuperarClave(email);
    toast("Te mandamos un email para cambiar la contraseña.");
  });
};

$("#btn-admin-demo").onclick = async () => {
  await entrarComoAdminDemo();
  entrar("admin.html");
};

$("#btn-google").onclick = (e) => conBoton(e.currentTarget, () => { conEntrada(); return ingresarConGoogle(destino); });
if (!esDemo) montarBotonGoogle();

/**
 * Botón oficial de Google (Google Identity Services, como en NikaMed): abre un popup a nombre de
 * "Rincón Pádel" y le pasa el token a Supabase. Si el script de Google no carga, queda el botón
 * propio (redirección clásica) como respaldo.
 */
function montarBotonGoogle() {
  const s = document.createElement("script");
  s.src = "https://accounts.google.com/gsi/client";
  s.async = true;
  s.onload = () => {
    const g = window.google?.accounts?.id;
    const caja = $("#google-oficial");
    if (!g || !caja) return;
    g.initialize({
      client_id: GOOGLE_CLIENT_ID,
      ux_mode: "popup",
      auto_select: false,
      cancel_on_tap_outside: true,
      context: "signin",
      callback: async ({ credential }) => {
        try {
          caja.setAttribute("aria-busy", "true");
          await ingresarConTokenGoogle(credential);
          entrar(destino);
        } catch (err) {
          console.warn("[RinconPadel] Google", err);
          caja.removeAttribute("aria-busy");
          toast("No se pudo ingresar con Google. Probá de nuevo o usá tu email.", "error");
        }
      },
    });
    const ancho = Math.min(400, Math.max(220, Math.round($("#btn-google").getBoundingClientRect().width) || 320));
    g.renderButton(caja, { type: "standard", theme: "outline", size: "large", shape: "pill", text: "continue_with", logo_alignment: "center", width: ancho, locale: "es-419" });
    caja.classList.remove("oculto");
    $("#btn-google").classList.add("oculto");
  };
  s.onerror = () => console.warn("[RinconPadel] No cargó el botón de Google; queda el ingreso clásico.");
  document.head.appendChild(s);
}

// Mostrar / ocultar contraseña
document.addEventListener("click", (e) => {
  const b = e.target.closest("[data-ver]");
  if (!b) return;
  const i = document.getElementById(b.dataset.ver);
  const ver = i.type === "password";
  i.type = ver ? "text" : "password";
  b.setAttribute("aria-label", ver ? "Ocultar contraseña" : "Mostrar contraseña");
  b.classList.toggle("activo", ver);
});

// Medidor de contraseña
const NIVELES_CLAVE = [["", 0], ["Muy débil", 20], ["Débil", 40], ["Aceptable", 65], ["Fuerte", 85], ["Muy fuerte", 100]];
$("#re-pass").addEventListener("input", (e) => {
  const v = e.target.value;
  let p = 0;
  if (v.length >= 8) p++;
  if (v.length >= 12) p++;
  if (/[a-z]/.test(v) && /[A-Z]/.test(v)) p++;
  if (/\d/.test(v)) p++;
  if (/[^\w]/.test(v)) p++;
  p = v ? Math.max(1, p) : 0;
  const [txt, ancho] = NIVELES_CLAVE[p];
  const barra = $("#fuerza-barra");
  barra.style.width = ancho + "%";
  barra.dataset.n = p;
  $("#fuerza-texto").textContent = v ? `Contraseña: ${txt}${v.length < 8 ? " (mínimo 8 caracteres)" : ""}` : "";
});

if (location.hash === "#demo" && esDemo) $("#caja-demo").scrollIntoView({ behavior: "smooth" });
