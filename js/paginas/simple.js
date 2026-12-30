import { montarLayout } from "../nav.js";
montarLayout();

// Página no encontrada: el peloteo sigue mientras elegís a dónde ir.
const cancha = document.querySelector("[data-peloteo]");
if (cancha) import("../componentes/pelota.js").then((m) => { cancha.innerHTML = m.htmlPeloteo("", { espera: false }); });
