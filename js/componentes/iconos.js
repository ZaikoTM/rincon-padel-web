/**
 * RINCÓN PÁDEL — componentes/iconos.js
 * Íconos SVG de línea (se pintan con currentColor / CSS).
 */
const svg = (d, extra = "") => `<svg viewBox="0 0 24 24" aria-hidden="true" ${extra}>${d}</svg>`;

export const ICONOS = {
  inicio: svg('<path d="M3 11.5 12 4l9 7.5"/><path d="M5.5 10v10h13V10"/><path d="M10 20v-5h4v5"/>'),
  turnos: svg('<rect x="3.5" y="5" width="17" height="15" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/><path d="m9 15 2 2 4-4"/>'),
  torneos: svg('<path d="M8 4h8v5a4 4 0 0 1-8 0V4Z"/><path d="M8 6H5v1.5A3.5 3.5 0 0 0 8.5 11M16 6h3v1.5A3.5 3.5 0 0 1 15.5 11"/><path d="M12 13v4M8.5 20h7M10 17h4v3h-4z"/>'),
  ranking: svg('<path d="M4 20h16"/><rect x="5" y="12" width="3.5" height="8" rx="1"/><rect x="10.25" y="6" width="3.5" height="14" rx="1"/><rect x="15.5" y="9.5" width="3.5" height="10.5" rx="1"/>'),
  clases: svg('<circle cx="9.5" cy="9" r="5"/><path d="m13 12.5 6.5 6.5"/><path d="m18 17.5 2-2"/><circle cx="18" cy="5" r="1.6"/>'),
  instagram: svg('<rect x="3.5" y="3.5" width="17" height="17" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.2" cy="6.8" r=".6"/>'),
  vidrio: svg('<rect x="3" y="4" width="18" height="16" rx="1.5"/><path d="M9 4v16M15 4v16M3 12h18"/><path d="m5 7 2-1.5M11 7l2-1.5" stroke-opacity=".6"/>'),
  cesped: svg('<path d="M3 20h18"/><path d="M5 20c0-4 1-7 2-9M9 20c0-5 1-9 3-12M13 20c0-4 1.5-7 3-9M17 20c0-3 1-5 2-6"/>'),
  luz: svg('<path d="M8 21h8M12 17v4"/><path d="M6 3h12l-2 6H8L6 3Z"/><path d="M9 12.5 8 15M15 12.5l1 2.5M12 12.5V15"/>'),
  club: svg('<path d="M3 21h18"/><path d="M5 21V10l7-5 7 5v11"/><path d="M10 21v-6h4v6"/><path d="M12 5V2.5l3 1.2-3 1.3"/>'),
  cantina: svg('<path d="M5 8h11v10.5A2.5 2.5 0 0 1 13.5 21h-6A2.5 2.5 0 0 1 5 18.5V8Z"/><path d="M16 11h1.5a2.5 2.5 0 0 1 2.5 2.5v1a2.5 2.5 0 0 1-2.5 2.5H16"/><path d="M9 12v5M12 12v5"/><path d="M5 8a2.5 2.5 0 0 1 2.6-3 3.2 3.2 0 0 1 5.8 0A2.5 2.5 0 0 1 16 8"/>'),
  mesa: svg('<path d="M4 3h16l-8 4-8-4Z"/><path d="M12 7v13M6 14h12M8 14l-2 6M16 14l2 6"/>'),
  ubicacion: svg('<path d="M12 21s7-6.2 7-11.5A7 7 0 0 0 5 9.5C5 14.8 12 21 12 21Z"/><circle cx="12" cy="9.5" r="2.5"/>'),
  reloj: svg('<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>'),
  foto: svg('<rect x="3" y="6" width="18" height="14" rx="2.5"/><path d="M8.5 6 10 4h4l1.5 2"/><circle cx="12" cy="13" r="3.5"/>'),
  whatsapp: svg('<path d="M4 20l1.3-3.9A8 8 0 1 1 8 19l-4 1Z"/><path d="M9 9.5c.3 2 2.5 4.2 4.5 4.5l1-1.2 2 1-.4 1.4c-3.5.3-7.6-3.8-7.3-7.3l1.4-.4 1 2L9 9.5Z"/>'),
  camara: svg('<path d="M15 10l5-3v10l-5-3"/><rect x="3" y="6" width="12" height="12" rx="2"/>'),
};
