/**
 * RINCÓN PÁDEL — atras.js
 * "Atrás" del celular o del navegador con una ventana o una foto abierta: la cierra y te deja en la misma página.
 *
 * Al abrir se suma un paso al historial (el de abajo queda marcado con rpBase). Si la ventana se cierra con la ✕ ese paso
 * no se quita en el momento (podría cortar una ida a pagar o a ingresar): se saltea solo cuando tocan "Atrás".
 * En el panel no se usa: ahí las secciones van con # y se maneja aparte.
 */
const abiertas = [];
const enPanel = /\/admin(-torneos)?\.html$/.test(globalThis.location?.pathname || "");

/** Avisar que se abrió una ventana. Devuelve la función que hay que llamar al cerrarla. */
export function alAbrirVentana(cerrar) {
  if (enPanel) return () => {};
  const paso = { cerrar };
  try {
    // Si quedó el paso de una ventana ya cerrada, se usa ese mismo.
    if (abiertas.length || !history.state?.rpVentana) {
      history.replaceState({ ...history.state, rpBase: true }, "");
      history.pushState({ rpVentana: true }, "");
    }
  } catch { return () => {}; }
  abiertas.push(paso);
  return () => { const i = abiertas.indexOf(paso); if (i >= 0) abiertas.splice(i, 1); };
}

if (!enPanel && globalThis.addEventListener) addEventListener("popstate", () => {
  if (!history.state?.rpBase) return;
  const { rpBase, ...resto } = history.state;
  history.replaceState(Object.keys(resto).length ? resto : null, "");
  if (abiertas.length) abiertas.at(-1).cerrar();
  else history.back();
});

/** Centra un botón dentro de su tira horizontal (días, categorías) sin mover la página hacia abajo. */
export function centrarEnTira(boton) {
  const tira = boton?.parentElement;
  if (!tira) return;
  const b = boton.getBoundingClientRect(), t = tira.getBoundingClientRect();
  tira.scrollLeft += b.left + b.width / 2 - (t.left + t.width / 2);
}
