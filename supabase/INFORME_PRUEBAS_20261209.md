# Informe de pruebas — rama `fix/seguridad-estabilidad` (9 dic 2026)

Entorno: rama de Supabase **pruebas-seguridad** (`fjynfizaymevpixhzmyu`), separada de producción. Producción **no** se modificó en este trabajo.
Usuarios de prueba: anon, asesora_ana, asesora_bea, cobranza_jhon, cobranza_yuli, despacho, supervisora, admin. Datos de prueba: 3 chats (uno con 601 mensajes), 7 405 casos de cobranza, pedido, pago y etiqueta de prueba.

## Ticket 1 — Acceso público (migración `t1_cerrar_acceso_publico`)
| Rol | cobranza_prioridad | tmp_restaurar_* | pagos | chats | comprobante de chat ajeno |
|---|---|---|---|---|---|
| anon (antes) | **5 filas** | **1 fila** | — | — | — |
| anon (después) | denegado | denegado | denegado | denegado | denegado |
| asesora Ana | 0 | denegado | 1 (sus chats) | 2 | — (el suyo: sí) |
| asesora Bea | 0 | denegado | 0 | 1 | **bloqueada** |
| cobranza Jhon / Yuli | 5 | denegado | 1 | 3 | sí |
| despacho / supervisora / admin | 5 | denegado | 1 | 3 | sí |

- Las 65 funciones SECURITY DEFINER dejan de ser ejecutables por anon (solo `email_login` queda para el inicio de sesión).
- Comprobantes nuevos → bucket privado `comprobantes/{chat}/…`, visibles solo con enlace temporal para quien puede ver ese chat.
- Pendiente para el despliegue: `comprobantes-migrar` copia los 94 comprobantes históricos (primero en modo `seco`). **Límite conocido:** esos 94 son fotos que mandó el cliente por WhatsApp y siguen también en `media/entrantes` (público). Cerrar ese bucket implica cambiar webhook, agente y la pantalla de chat a enlaces firmados: ticket aparte.

## Ticket 2 — Estado por conversación (`index.html`)
| Prueba | Producción hoy | Rama |
|---|---|---|
| Abrir A (lento) → B; A responde último | B muestra **600 mensajes de A** | B conserva sus 3 mensajes |
| Modo de B | copiloto | copiloto |
| Borrador de B | se conserva | se conserva |
| Borrador de A al volver | **se pierde** | se recupera |
| Nota interna enviada en B y cambio a A | **la nota aparece en A** | no aparece en A |
| Chat de 601 mensajes | carga los 600 **más antiguos** (el último no se ve) | abre con los 100 más recientes; botón “Cargar anteriores” → 200, 300… 601, sin duplicados |
| Temporizador del pedido | seguía consultando otro chat | se detiene al cambiar de chat, salir de Chats, pestaña oculta o chat inexistente |

## Ticket 3 — Cobranza (`cobranza.html` + migración `t3`)
| Prueba | Producción hoy | Rama |
|---|---|---|
| 5 refrescos simultáneos | 15 consultas (5 cargas solapadas) | 6 consultas (1 carga + 1 vuelta extra) |
| HTTP 500 en avance | total se **borra** (`[]`) | conserva el último total y muestra aviso con la hora del dato + “Reintentar” |
| Caso inexistente / ajeno / celular inválido | texto genérico | “No encontré ese cliente…”, “Este cliente no es de tu cartera.”, “…no tiene un celular válido” (códigos P0002 / 42501 / 22023) |
| Caso válido | abre chat | abre chat |
| Medianoche Lima | — | T-5 (00:10 Lima) cuenta hoy, T-4 (23:50 Lima de ayer) no |

Métricas de `cobranza_avance_hoy` / bandeja:
- Producción antes del arreglo de RLS: **3 526 ms** promedio (pg_stat_statements). Producción después: **23 ms**.
- Rama con 7 400 casos: avance 0,9–5 ms; bandeja (1 000 filas) ~40 ms. Usa índices `cobranza_casos_cobrado_idx` y de gestiones por fecha.

## Ticket 4 — Guardado idempotente (migración `t4` + `index.html`)
- `guardar_pedido_chat(clave, …)`: pedido + adelanto + estado del chat en una transacción. La clave se genera al abrir el formulario y se reusa en cada reintento.
- Misma clave 3 veces (doble clic / reintento tras perder conexión) → 1 pedido, 1 adelanto, respuestas 2 y 3 con `repetido: true`.
- Fallo parcial (N.º de operación ya usado) → todo se revierte; reintento con el dato corregido y la misma clave → éxito.
- Asesora en chat ajeno → `chat_ajeno` (pedido y etiqueta).
- `poner_etiqueta`: dos pestañas agregando la misma etiqueta → 1 relación; la pantalla se actualiza solo con la lista que devuelve la base.
- Sincronización con Unbox System: paso aparte y reintentable. El pedido muestra “✓ En Unbox System” o el error con botón **↻ Reintentar envío** (`reintentar_envio_erp`: solo reenvía si está confirmado y aún no tiene N.º de Unbox System; probado: 1 reenvío, error limpiado; asesora ajena bloqueada).

## Ticket 5 — Verificación
- Arranque: los 22 bloques de `index.html` cargan **sin errores**; `recargar`, `abrir`, `enviar`, `entrar`, `visibles`, `cargarPostventa` definidos (regresión del TDZ de `_abrirCobranza`).
- Pruebas automatizadas en `pruebas/` (jsdom + Supabase simulado) y matriz SQL por rol en la rama (`pruebas.matriz`).
- **Falta antes de publicar** (requiere tu visto bueno): prueba manual con una asesora, la supervisora y cobranza en la rama, y las integraciones reales (WhatsApp, Shopify, Unbox System) que no se pueden simular sin enviar mensajes a clientes.

## Límites de la rama de pruebas
- La rama no reproduce los triggers de `pedidos` de producción (numeración, envío a Unbox System, etiquetas automáticas, “no retrocede si pagado”). La RPC hace los mismos INSERT/UPDATE que hacía la pantalla, así que en producción esos triggers se disparan igual que hoy; se verifican en la prueba manual.
- Las pruebas del navegador usan Supabase simulado: validan la lógica de la pantalla, no la red real.

## Despliegue propuesto (en orden)
1. Guardar `pg_get_functiondef` actuales (ya hecho para `cobranza_conversacion`).
2. Aplicar en producción: t1 → t3 → t4.
3. Aplicar también `reintentar_envio_erp` (incluida en t4).
4. Publicar `index.html` + `cobranza.html` (merge de la rama a `main`).
5. `comprobantes-migrar` en modo `seco`, luego real.
6. Vigilar `errores_web` y logs 15 min.

## Reversión
- Base: `supabase/rollback/20261209_revertir_t1_t3_t4.sql` (restaura políticas y permisos exactos de hoy) + `cobranza_conversacion_prod_20261209.sql`.
- Frontend: `git revert -m 1 <merge>` en `main`; GitHub Pages sirve la versión anterior en ~1 min.
- No se borra ningún dato (comprobantes copiados, columna `comprobante_ruta` y tabla `operaciones_idem` quedan sin uso).
