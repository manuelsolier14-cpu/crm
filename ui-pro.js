/* =====================================================================
   UI PRO — interfaz sin emojis
   Cambia los emojis de la interfaz (menús, botones, títulos, avisos)
   por íconos de línea, y quita los que son solo adorno.
   NO toca el contenido de los mensajes (burbujas del chat, plantillas,
   respuestas rápidas, sugerencias del bot, cuadro de emojis del chat):
   lo que se le envía al cliente queda igual.
   ===================================================================== */
(function () {
  'use strict';
  const P = {
    check: '<path d="M20 6 9 17l-5-5"/>',
    checkc: '<circle cx="12" cy="12" r="9"/><path d="m8.5 12 2.5 2.5 4.5-5"/>',
    x: '<path d="M18 6 6 18M6 6l12 12"/>',
    xc: '<circle cx="12" cy="12" r="9"/><path d="m15 9-6 6M9 9l6 6"/>',
    alerta: '<path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/><path d="M12 9v4M12 17h.01"/>',
    prohibido: '<circle cx="12" cy="12" r="9"/><path d="m5.7 5.7 12.6 12.6"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 16v-4M12 8h.01"/>',
    idea: '<path d="M9 18h6M10 22h4"/><path d="M12 2a7 7 0 0 0-4 12.7V17h8v-2.3A7 7 0 0 0 12 2z"/>',
    caja: '<path d="M21 8 12 3 3 8v8l9 5 9-5z"/><path d="m3 8 9 5 9-5M12 13v8"/>',
    camion: '<path d="M14 18V6a1 1 0 0 0-1-1H3a1 1 0 0 0-1 1v11a1 1 0 0 0 1 1h1"/><path d="M14 9h4l4 4v4a1 1 0 0 1-1 1h-1"/><circle cx="7" cy="18" r="2"/><circle cx="17" cy="18" r="2"/><path d="M9 18h6"/>',
    moto: '<circle cx="5.5" cy="17.5" r="3"/><circle cx="18.5" cy="17.5" r="3"/><path d="M8.5 17.5h7l-3-7H9M15 6h2l3.5 8.5"/>',
    portapapeles: '<rect x="8" y="2" width="8" height="4" rx="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><path d="M9 12h6M9 16h4"/>',
    recibo: '<path d="M4 2v20l3-2 3 2 2-2 2 2 3-2 3 2V2l-3 2-3-2-2 2-2-2-3 2z"/><path d="M8 8h8M8 12h8M8 16h5"/>',
    chat: '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>',
    sobre: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/>',
    dinero: '<rect x="2" y="6" width="20" height="12" rx="2"/><circle cx="12" cy="12" r="2.5"/><path d="M6 12h.01M18 12h.01"/>',
    tarjeta: '<rect x="2" y="5" width="20" height="14" rx="2"/><path d="M2 10h20M6 15h4"/>',
    banco: '<path d="M3 21h18M5 21V10M19 21V10M9 21V10M15 21V10M2 10l10-6 10 6"/>',
    calendario: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>',
    telefono: '<path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.4 1.8.7 2.7a2 2 0 0 1-.5 2.1L8 9.8a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.7.7a2 2 0 0 1 1.7 2z"/>',
    celular: '<rect x="6" y="2" width="12" height="20" rx="2"/><path d="M11 18h2"/>',
    sincel: '<rect x="6" y="2" width="12" height="20" rx="2"/><path d="M3 3l18 18"/>',
    usuario: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
    equipo: '<circle cx="9" cy="8" r="4"/><path d="M2 21a7 7 0 0 1 14 0"/><path d="M17 4a4 4 0 0 1 0 8M22 21a7 7 0 0 0-4-6.3"/>',
    bot: '<rect x="4" y="8" width="16" height="12" rx="3"/><path d="M12 8V4M9 14h.01M15 14h.01"/>',
    campana: '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.9 1.9 0 0 0 3.4 0"/>',
    reloj: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    tienda: '<path d="M3 9 4.5 4h15L21 9"/><path d="M3 9a3 3 0 0 0 6 0 3 3 0 0 0 6 0 3 3 0 0 0 6 0"/><path d="M5 12v9h14v-9M10 21v-5h4v5"/>',
    edificio: '<rect x="4" y="2" width="16" height="20" rx="1"/><path d="M9 22v-4h6v4M8 6h.01M12 6h.01M16 6h.01M8 10h.01M12 10h.01M16 10h.01M8 14h.01M12 14h.01M16 14h.01"/>',
    bolsa: '<path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z"/><path d="M3 6h18M16 10a4 4 0 0 1-8 0"/>',
    carrito: '<circle cx="9" cy="20" r="1.5"/><circle cx="18" cy="20" r="1.5"/><path d="M2 3h3l2.7 12.4a2 2 0 0 0 2 1.6h8.6a2 2 0 0 0 2-1.5L22 8H6"/>',
    casa: '<path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z"/>',
    pin: '<path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0z"/><circle cx="12" cy="10" r="3"/>',
    mapa: '<path d="m3 6 6-3 6 3 6-3v15l-6 3-6-3-6 3z"/><path d="M9 3v15M15 6v15"/>',
    camara: '<path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3z"/><circle cx="12" cy="13" r="3.5"/>',
    imagen: '<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-5-5L5 21"/>',
    mic: '<rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 10a7 7 0 0 0 14 0M12 17v5"/>',
    video: '<rect x="2" y="6" width="14" height="12" rx="2"/><path d="m22 8-6 4 6 4z"/>',
    archivo: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M8 13h8M8 17h5"/>',
    clip: '<path d="m21 11-8.5 8.5a5 5 0 0 1-7-7L14 4a3.5 3.5 0 0 1 5 5l-8.5 8.5a2 2 0 0 1-3-3L15 7"/>',
    lapiz: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>',
    nota: '<path d="M4 4h16v12l-4 4H4z"/><path d="M16 20v-4h4M8 9h8M8 13h5"/>',
    basura: '<path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14M10 11v5M14 11v5"/>',
    guardar: '<path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/><path d="M17 21v-8H7v8M7 3v5h8"/>',
    descargar: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3"/>',
    subir: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M17 8l-5-5-5 5M12 3v12"/>',
    recargar: '<path d="M21 12a9 9 0 1 1-3-6.7L21 8"/><path d="M21 3v5h-5"/>',
    repetir: '<path d="m17 2 4 4-4 4"/><path d="M3 11v-1a4 4 0 0 1 4-4h14M7 22l-4-4 4-4"/><path d="M21 13v1a4 4 0 0 1-4 4H3"/>',
    mezclar: '<path d="M16 3h5v5M4 20 21 3M21 16v5h-5M15 15l6 6M4 4l5 5"/>',
    buscar: '<circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/>',
    fuego: '<path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.4-.5-2-1-3-1.1-2.1-.2-4 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.2.4-2.3 1-3.3.3 1.6 1.2 2.8 2.5 2.8z"/>',
    rayo: '<path d="M13 2 3 14h9l-1 8 10-12h-9z"/>',
    estrella: '<path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1 6.2L12 17.3 6.5 20.2l1-6.2L3 9.6l6.2-.9z"/>',
    chispa: '<path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z"/><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z"/>',
    diana: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>',
    trofeo: '<path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6M18 9h1.5a2.5 2.5 0 0 0 0-5H18M4 22h16M10 14.7V17c0 .6-.5 1-1 1.2C7.9 18.8 7 20.2 7 22M14 14.7V17c0 .6.5 1 1 1.2 1.1.5 2 2 2 3.8"/><path d="M18 2H6v7a6 6 0 0 0 12 0z"/>',
    cohete: '<path d="M4.5 16.5c-1.5 1.3-2 5-2 5s3.7-.5 5-2c.7-.8.7-2.1-.1-2.9a2.2 2.2 0 0 0-2.9-.1z"/><path d="m12 15-3-3a22 22 0 0 1 2-3.9A12.9 12.9 0 0 1 22 2c0 2.7-.8 7.5-6 11a22.4 22.4 0 0 1-4 2z"/><path d="M9 12H4s.6-3 2-4c1.6-1.1 5 0 5 0M12 15v5s3-.6 4-2c1.1-1.6 0-5 0-5"/>',
    regalo: '<rect x="3" y="8" width="18" height="4" rx="1"/><path d="M12 8v13M19 12v7a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-7M7.5 8a2.5 2.5 0 0 1 0-5C10 3 12 8 12 8s2-5 4.5-5a2.5 2.5 0 0 1 0 5"/>',
    ticket: '<path d="M2 9a3 3 0 0 0 0 6v2a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-2a3 3 0 0 0 0-6V7a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2z"/><path d="M13 5v2M13 17v2M13 11v2"/>',
    llave: '<circle cx="7.5" cy="15.5" r="5.5"/><path d="m21 2-9.6 9.6M15.5 7.5l3 3L22 7l-3-3"/>',
    candado: '<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
    audifonos: '<path d="M3 14h3a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-7a9 9 0 0 1 18 0v7a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3"/>',
    globo: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/>',
    megafono: '<path d="m3 11 18-5v12L3 14z"/><path d="M11.6 16.8a3 3 0 1 1-5.8-1.6"/>',
    libro: '<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20V2H6.5A2.5 2.5 0 0 0 4 4.5z"/><path d="M4 19.5A2.5 2.5 0 0 0 6.5 22H20v-5"/>',
    matraz: '<path d="M9 3h6M10 3v6.5L4.5 19a1.5 1.5 0 0 0 1.3 2h12.4a1.5 1.5 0 0 0 1.3-2L14 9.5V3"/><path d="M7 15h10"/>',
    balanza: '<path d="M12 3v18M7 21h10M5 7h14M5 7l-3 7a4 4 0 0 0 6 0zM19 7l-3 7a4 4 0 0 0 6 0z"/>',
    play: '<path d="m6 4 14 8-14 8z"/>',
    pausa: '<rect x="6" y="4" width="4" height="16" rx="1"/><rect x="14" y="4" width="4" height="16" rx="1"/>',
    stop: '<rect x="5" y="5" width="14" height="14" rx="2"/>',
    sol: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
    luna: '<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>',
    contraste: '<circle cx="12" cy="12" r="9"/><path d="M12 3a9 9 0 0 1 0 18z" fill="currentColor" stroke="none"/>',
    nieve: '<path d="M12 2v20M4.9 4.9l14.2 14.2M2 12h20M4.9 19.1 19.1 4.9"/>',
    templado: '<path d="M12 2v2M4.9 4.9l1.4 1.4M2 12h2M17 6a5 5 0 0 0-9.6 3"/><path d="M17.5 19H9a4 4 0 1 1 .9-7.9 5 5 0 0 1 9.6 1.4A3.3 3.3 0 0 1 17.5 19z"/>',
    grafico: '<path d="M3 3v18h18"/><path d="M7 16v-4M12 16V8M17 16v-7"/>',
    baja: '<path d="M3 3v18h18"/><path d="m7 9 4 4 3-3 6 6"/>',
    sube: '<path d="M3 3v18h18"/><path d="m7 15 4-4 3 3 6-6"/>',
    bandera: '<path d="M4 22V4a1 1 0 0 1 .4-.8A6 6 0 0 1 8 2c3 0 5 2 8 2a6 6 0 0 0 4-1.5V15a6 6 0 0 1-4 1.5c-3 0-5-2-8-2a6 6 0 0 0-4 1.5"/>',
    dni: '<rect x="2" y="5" width="20" height="14" rx="2"/><circle cx="8.5" cy="11" r="2.5"/><path d="M5 16a3.5 3.5 0 0 1 7 0M15 10h4M15 14h3"/>',
    numeral: '<path d="M4 9h16M4 15h16M10 3 8 21M16 3l-2 18"/>',
    cuadros: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
    responder: '<path d="M9 14 4 9l5-5"/><path d="M4 9h11a5 5 0 0 1 0 10h-1"/>',
    enviar: '<path d="m22 2-7 20-4-9-9-4z"/><path d="M22 2 11 13"/>',
    menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
    plegar: '<path d="M11 17 6 12l5-5M18 17l-5-5 5-5"/>',
    ojo: '<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
    engrane: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 0 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 0 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 0 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 0 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
    boton: '<rect x="3" y="7" width="18" height="10" rx="5"/><circle cx="8" cy="12" r="2"/>',
    silencio: '<path d="M5 12h14"/>',
    mano: '<path d="M18 11V6a2 2 0 0 0-4 0v5M14 10V4a2 2 0 0 0-4 0v6M10 10.5V6a2 2 0 0 0-4 0v8"/><path d="M18 8a2 2 0 1 1 4 0v6a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.9-6-2.4l-3.6-3.6a2 2 0 0 1 2.8-2.8L7 15"/>',
    mas: '<path d="M12 5v14M5 12h14"/>',
    menos: '<path d="M5 12h14"/>',
    cara: '<circle cx="12" cy="12" r="9"/><path d="M8 14s1.5 2 4 2 4-2 4-2M9 9h.01M15 9h.01"/>',
    corona: '<path d="m2 7 5 5 5-8 5 8 5-5-2 12H4z"/>',
    hoja: '<path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.5 19 2c1 2 2 4.2 2 8 0 5.5-4.8 10-10 10z"/><path d="M2 21c0-3 1.9-5.4 5.1-6"/>',
    pulgar: '<path d="M7 10v12M15 5.9 14 10h5.8a2 2 0 0 1 2 2.3l-1.4 8a2 2 0 0 1-2 1.7H7V10l4-8a3 3 0 0 1 4 3.9z"/>',
  };
  // emoji (sin selector de variante) → ícono
  const MAPA = {
    '✅': 'checkc', '✔': 'check', '☑': 'checkc', '✓': 'check', '✗': 'x', '✘': 'x',
    '❌': 'xc', '✖': 'x', '✕': 'x', '×': 'x', '⛔': 'prohibido', '🚫': 'prohibido', '🔇': 'silencio',
    '⚠': 'alerta', '❗': 'alerta', '‼': 'alerta', '🚨': 'alerta', '❓': 'info', 'ℹ': 'info', '💡': 'idea',
    '📦': 'caja', '🚚': 'camion', '🛵': 'moto', '🚛': 'camion', '📋': 'portapapeles', '🧾': 'recibo',
    '💬': 'chat', '🗨': 'chat', '📩': 'sobre', '📧': 'sobre', '✉': 'sobre', '📨': 'sobre',
    '💰': 'dinero', '💵': 'dinero', '💸': 'dinero', '🪙': 'dinero', '💳': 'tarjeta', '🏦': 'banco',
    '📅': 'calendario', '📆': 'calendario', '🗓': 'calendario',
    '📞': 'telefono', '☎': 'telefono', '📱': 'celular', '📲': 'celular', '📵': 'sincel',
    '👤': 'usuario', '🙋': 'usuario', '👩': 'usuario', '👨': 'usuario', '🧑': 'usuario', '👥': 'equipo',
    '🤖': 'bot', '🔔': 'campana', '🔕': 'campana',
    '⏰': 'reloj', '⏳': 'reloj', '⌛': 'reloj', '⏱': 'reloj', '🕐': 'reloj', '🕑': 'reloj', '🕒': 'reloj', '🕓': 'reloj', '🕔': 'reloj', '🕕': 'reloj',
    '🏪': 'tienda', '🏬': 'edificio', '🏢': 'edificio', '🛍': 'bolsa', '🛒': 'carrito', '🏠': 'casa', '🏡': 'casa',
    '📍': 'pin', '🗺': 'mapa', '📷': 'camara', '📸': 'camara', '🖼': 'imagen', '🎤': 'mic', '🎙': 'mic', '🎬': 'video', '📹': 'video', '🎥': 'video',
    '📄': 'archivo', '📃': 'archivo', '📑': 'archivo', '📎': 'clip', '✏': 'lapiz', '✍': 'lapiz', '📝': 'nota', '🗒': 'nota',
    '🗑': 'basura', '💾': 'guardar', '⬇': 'descargar', '📥': 'descargar', '📤': 'subir', '⬆': 'subir',
    '🔄': 'recargar', '🔃': 'recargar', '↻': 'recargar', '↺': 'recargar', '🔁': 'repetir', '🔀': 'mezclar',
    '🔎': 'buscar', '🔍': 'buscar', '🔥': 'fuego', '⚡': 'rayo', '⭐': 'estrella', '🌟': 'estrella', '✨': 'chispa',
    '🎯': 'diana', '🏆': 'trofeo', '🥇': 'trofeo', '🚀': 'cohete', '🎁': 'regalo', '🎫': 'ticket', '🎟': 'ticket',
    '🔑': 'llave', '🔒': 'candado', '🔐': 'candado', '🎧': 'audifonos', '🌐': 'globo', '📣': 'megafono', '📢': 'megafono',
    '📚': 'libro', '📘': 'libro', '📖': 'libro', '🧪': 'matraz', '⚖': 'balanza',
    '▶': 'play', '⏯': 'play', '⏸': 'pausa', '⏹': 'stop', '⏺': 'stop',
    '☀': 'sol', '🌞': 'sol', '🌤': 'templado', '⛅': 'templado', '🌙': 'luna', '🌗': 'contraste', '🧊': 'nieve', '❄': 'nieve',
    '📊': 'grafico', '📈': 'sube', '📉': 'baja', '🚩': 'bandera', '🪪': 'dni', '🔢': 'numeral', '🔲': 'cuadros',
    '↩': 'responder', '➤': 'enviar', '☰': 'menu', '⇤': 'plegar', '👁': 'ojo', '⚙': 'engrane', '🔘': 'boton',
    '✋': 'mano', '👍': 'pulgar', '➕': 'mas', '➖': 'menos', '😊': 'cara', '🙂': 'cara', '😀': 'cara', '😁': 'cara', '👑': 'corona', '🌿': 'hoja', '🍃': 'hoja', '🎩': 'corona', '🎵': 'audifonos', '🎶': 'audifonos',
  };
  // puntos de color
  const PUNTOS = { '🔴': '#E5484D', '🟠': '#F07A1A', '🟡': '#E5B000', '🟢': '#0FA968', '🔵': '#2F6FEB', '🟣': '#7C5CFC', '⚫': '#3A3F3C', '⚪': '#C9CFCB', '🟤': '#9A6B4B' };
  // signos tipográficos: solo se vuelven ícono cuando van solos o al inicio
  const GLIFOS = new Set(['✓', '✗', '✘', '✕', '×', '↻', '↺', '☰', '⇤', '➤']);

  const EMO = /(?:[#*0-9]\uFE0F?\u20E3)|(?:(?![\u00A9\u00AE\u2122])\p{Extended_Pictographic}|\p{Regional_Indicator})(?:\uFE0F|[\u{1F3FB}-\u{1F3FF}]|\u200D(?:\p{Extended_Pictographic})\uFE0F?)*/gu;
  const HAY = /[\p{Extended_Pictographic}\u2713\u2715\u2717\u2718\u00D7\u21BB\u21BA\u2630\u21E4\u27A4\uFE0F]/u;

  // Zonas con contenido del cliente o de mensajes: se dejan tal cual
  const RESPETAR = [
    '.m', '.prev-wa', '.tpl .tx', '.sim', '.wa-prev', '.listo-msg', '#sug .sg', '#pop', '#pop-emo', '.it .ult', '.rr-txt', '.rr-p', '.rr-paso .tx',
    '.btn.plantilla span', '.msg', '.burbuja', '.burb', '.bubble', 'textarea', 'input', 'script', 'style', 'code', 'pre',
    '[contenteditable]', '[data-emoji-ok]', '.emoji-ok',
  ].join(',');

  const NS = 'http://www.w3.org/2000/svg';
  function icono(nombre) {
    const s = document.createElementNS(NS, 'svg');
    s.setAttribute('viewBox', '0 0 24 24');
    s.setAttribute('class', 'ux-i ux-' + nombre);
    s.setAttribute('aria-hidden', 'true');
    s.innerHTML = P[nombre] || '';
    return s;
  }
  function punto(color) {
    const s = document.createElement('span');
    s.className = 'ux-punto'; s.style.background = color; s.setAttribute('aria-hidden', 'true');
    return s;
  }
  const base = (e) => e.replace(/[\uFE0F\u200D\u{1F3FB}-\u{1F3FF}]/gu, '').replace(/\u20E3/g, '');
  const primerCaracter = (e) => [...base(e)][0] || '';

  // Texto plano (atributos, opciones de listas, ventanas del navegador): solo se limpia
  function limpiar(t) {
    if (!t || !HAY.test(t)) return t;
    return t.replace(EMO, '').replace(/[\uFE0F\u200D]/g, '').replace(/\s{2,}/g, ' ').replace(/^\s+|\s+$/g, (m) => (m.includes('\n') ? m : '')).replace(/^[\s·:,-]+(?=\S)/, '');
  }

  function respetar(el) { return !el || el.closest(RESPETAR); }

  function procesarTexto(nodo) {
    const t = nodo.nodeValue;
    if (!t || !HAY.test(t)) return;
    const padre = nodo.parentElement;
    if (!padre || respetar(padre)) return;
    const tag = padre.tagName;
    if (tag === 'OPTION' || tag === 'OPTGROUP' || tag === 'TITLE' || padre.closest('select,svg')) { const n = limpiar(t); if (n !== t) nodo.nodeValue = n; return; }
    // Partes: emojis y glifos
    const partes = []; let i = 0; let m;
    const re = new RegExp(EMO.source + '|[\u2713\u2715\u2717\u2718\u00D7\u21BB\u21BA\u2630\u21E4\u27A4]', 'gu');
    while ((m = re.exec(t))) { if (m.index > i) partes.push({ txt: t.slice(i, m.index) }); partes.push({ emo: m[0] }); i = m.index + m[0].length; }
    if (i < t.length) partes.push({ txt: t.slice(i) });
    const soloEmojis = partes.every((p) => p.emo || !p.txt.trim());
    let cambio = false;
    const frag = document.createDocumentFragment();
    let antesTexto = false;
    partes.forEach((p, k) => {
      if (p.txt !== undefined) { if (p.txt) { frag.appendChild(document.createTextNode(p.txt)); if (p.txt.trim()) antesTexto = true; } return; }
      const c = primerCaracter(p.emo);
      const esGlifo = GLIFOS.has(c) && !/\uFE0F/.test(p.emo);
      if (esGlifo && antesTexto && !soloEmojis) { frag.appendChild(document.createTextNode(p.emo)); return; }
      cambio = true;
      if (PUNTOS[c]) { frag.appendChild(punto(PUNTOS[c])); return; }
      const n = MAPA[c];
      if (n) frag.appendChild(icono(n));
      // un espacio pegado al emoji eliminado sobra
      const sig = partes[k + 1];
      if (sig && sig.txt && /^ /.test(sig.txt) && (!n || !antesTexto)) sig.txt = sig.txt.replace(/^ /, '');
      if (!n && frag.lastChild && frag.lastChild.nodeType === 3 && / $/.test(frag.lastChild.nodeValue) && (!sig || !sig.txt || /^[\s.,;:!?)]/.test(sig.txt))) frag.lastChild.nodeValue = frag.lastChild.nodeValue.replace(/ $/, '');
    });
    if (!cambio) return;
    // Un ícono solo y grande (pantallas vacías): se muestra dentro de un círculo
    padre.classList.add('ux-con-icono');
    if (soloEmojis && padre.childNodes.length === 1) {
      const fs = parseFloat(getComputedStyle(padre).fontSize) || 14;
      if (fs >= 26) padre.classList.add('ux-heroe');
      else padre.classList.add('ux-solo');
    }
    const iconos = [...frag.childNodes].filter((x) => x.nodeType === 1);
    nodo.replaceWith(frag);
    const cs = getComputedStyle(padre);
    if (/flex|grid/.test(cs.display) && parseFloat(cs.columnGap) > 0) padre.classList.add('ux-gap');
    iconos.forEach((ic) => {
      let sig = ic.nextSibling;
      while (sig && sig.nodeType === 3 && !sig.nodeValue.trim()) sig = sig.nextSibling;
      if (!sig) { ic.classList.add('ux-fin'); }
    });
  }

  const ATRS = ['title', 'placeholder', 'aria-label', 'alt', 'data-tip'];
  function procesarAtributos(el) {
    for (const a of ATRS) {
      const v = el.getAttribute && el.getAttribute(a);
      if (v && HAY.test(v)) { const n = limpiar(v); if (n !== v) el.setAttribute(a, n); }
    }
  }

  function procesar(raiz) {
    if (!raiz) return;
    if (raiz.nodeType === 3) { procesarTexto(raiz); return; }
    if (raiz.nodeType !== 1) return;
    if (raiz.closest && raiz.closest('script,style')) return;
    procesarAtributos(raiz);
    raiz.querySelectorAll && raiz.querySelectorAll('[title],[placeholder],[aria-label],[alt]').forEach(procesarAtributos);
    const w = document.createTreeWalker(raiz, NodeFilter.SHOW_TEXT, {
      acceptNode: (n) => (HAY.test(n.nodeValue) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT),
    });
    const lista = []; let n;
    while ((n = w.nextNode())) lista.push(n);
    lista.forEach(procesarTexto);
  }

  // Ventanas del navegador y título de la pestaña
  ['alert', 'confirm', 'prompt'].forEach((f) => {
    const orig = window[f];
    if (typeof orig !== 'function') return;
    window[f] = function (msg, ...r) { return orig.call(window, typeof msg === 'string' ? limpiar(msg) : msg, ...r); };
  });

  let pendientes = new Set(), programado = false;
  function vaciar() {
    programado = false;
    const l = [...pendientes]; pendientes = new Set();
    l.forEach((n) => { if (n.isConnected) procesar(n); });
  }
  function encolar(n) { pendientes.add(n); if (!programado) { programado = true; queueMicrotask(vaciar); } }

  function arrancar() {
    procesar(document.body);
    new MutationObserver((muts) => {
      for (const m of muts) {
        if (m.type === 'childList') m.addedNodes.forEach(encolar);
        else if (m.type === 'characterData') encolar(m.target);
        else if (m.type === 'attributes') encolar(m.target);
      }
    }).observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATRS });
  }
  window.UXPRO = { limpiar, procesar, icono };
  if (document.body) arrancar(); else document.addEventListener('DOMContentLoaded', arrancar);
})();
