/**
 * Círculo de carga a pantalla completa mientras se sube (o se prepara) una foto o video.
 * conCarga(fn, texto): muestra el cartel mientras corre fn. Si hay varias subidas seguidas,
 * queda uno solo hasta que terminan todas.
 */
let nodo = null, activos = 0, ocultar = null;

function asegurarNodo() {
  if (nodo) return nodo;
  if (!document.getElementById("carga-subida-estilos")) {
    const st = document.createElement("style");
    st.id = "carga-subida-estilos";
    st.textContent = `
.carga-subida { position: fixed; inset: 0; z-index: 10000; display: grid; place-items: center; background: rgba(0,0,0,.62); backdrop-filter: blur(2px); opacity: 0; transition: opacity .15s; pointer-events: none; }
.carga-subida--visible { opacity: 1; pointer-events: auto; }
.carga-subida__caja { display: grid; justify-items: center; gap: 14px; background: #141414; border: 1px solid rgba(91,227,58,.35); border-radius: 18px; padding: 22px 26px; min-width: 200px; box-shadow: 0 0 30px rgba(91,227,58,.18); }
.carga-subida__circulo { width: 54px; height: 54px; border-radius: 50%; border: 5px solid rgba(91,227,58,.2); border-top-color: #5be33a; animation: carga-subida-girar .8s linear infinite; }
.carga-subida__texto { color: #f2f2f2; font: 600 .95rem "Inter", system-ui, sans-serif; text-align: center; }
@keyframes carga-subida-girar { to { transform: rotate(360deg); } }`;
    document.head.appendChild(st);
  }
  nodo = document.createElement("div");
  nodo.className = "carga-subida";
  nodo.setAttribute("role", "status");
  nodo.setAttribute("aria-live", "polite");
  nodo.innerHTML = `<div class="carga-subida__caja"><div class="carga-subida__circulo" aria-hidden="true"></div><div class="carga-subida__texto"></div></div>`;
  return nodo;
}

export function mostrarCarga(texto = "Subiendo foto…") {
  const n = asegurarNodo();
  // Dentro de un <dialog> abierto (top layer) el cartel tiene que ir adentro para verse encima.
  const dialogo = [...document.querySelectorAll("dialog[open]")].pop();
  const padre = dialogo || document.body;
  if (n.parentNode !== padre) padre.appendChild(n);
  n.querySelector(".carga-subida__texto").textContent = texto;
  clearTimeout(ocultar);
  activos++;
  requestAnimationFrame(() => n.classList.add("carga-subida--visible"));
  let cerrado = false;
  return () => {
    if (cerrado) return;
    cerrado = true;
    activos = Math.max(0, activos - 1);
    if (activos) return;
    ocultar = setTimeout(() => { n.classList.remove("carga-subida--visible"); setTimeout(() => { if (!activos) n.remove(); }, 200); }, 120);
  };
}

export async function conCarga(fn, texto) {
  const cerrar = mostrarCarga(texto);
  try { return await fn(); } finally { cerrar(); }
}
