# Pruebas del navegador (sin tocar producción)
Simulan Supabase y cargan las páginas reales con jsdom.
```
npm i jsdom@24
node t_chats.js        # ticket 2: A→B con A respondiendo tarde, borradores, nota, 601 mensajes paginados
node t_cobranza.js     # ticket 3: refrescos sin solaparse, HTTP 500 conserva total, errores de cobranza_conversacion
node t_arranque.js ../index.html   # regresión del arranque (recargar/TDZ): ningún error al cargar los 22 bloques
```
