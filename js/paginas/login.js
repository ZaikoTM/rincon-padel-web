/** Página de login / registro. */
import { montarLayout } from "../nav.js";
import { ingresar, registrarse, recuperarClave, entrarComoAdminDemo, esDemo, obtenerPerfil } from "../auth.js";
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

$$(".subpestanas [data-tab]").forEach((b) =>
  b.addEventListener("click", () => {
    $$(".subpestanas [data-tab]").forEach((x) => x.setAttribute("aria-selected", x === b));
    $$("[data-panel]").forEach((p) => p.classList.toggle("oculto", p.dataset.panel !== b.dataset.tab));
  })
);

$("#form-ingresar").onsubmit = (e) => {
  e.preventDefault();
  const d = datosFormulario(e.target);
  conBoton(e.submitter, async () => {
    await ingresar(d.email, d.password);
    await obtenerPerfil(true);
    location.href = destino;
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
    location.href = destino;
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
  location.href = "admin.html";
};

if (location.hash === "#demo" && esDemo) $("#caja-demo").scrollIntoView({ behavior: "smooth" });
