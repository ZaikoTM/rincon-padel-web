/** Aviso "No hay torneos próximos" con la copa que se dibuja sola. `texto` es HTML propio, no de usuarios. */
export const htmlSinTorneos = (texto) => `<div class="tarjeta vacio sin-torneos"><svg viewBox="0 0 120 110" aria-hidden="true">
  <path pathLength="1" d="M38 16H82V44C82 60 72 70 60 70S38 60 38 44Z"/><path pathLength="1" d="M38 24H22C22 42 28 50 40 52"/><path pathLength="1" d="M82 24H98C98 42 92 50 80 52"/><path pathLength="1" d="M60 70V88M42 96H78M48 88H72"/>
  <g class="sin-torneos__bola"><circle cx="60" cy="40" r="10"/><path d="M53 33Q58 40 53 47M67 33Q62 40 67 47"/></g></svg><p>${texto}</p></div>`;
