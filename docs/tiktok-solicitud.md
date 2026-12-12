# TikTok en CRM UNBOX: solicitud y pasos

Todo lo técnico ya está listo en la rama `tiktok-mensajes` (apagado). Aquí está lo que hay que pegar en TikTok y el orden de los pasos.

## Datos que se repiten en todos los formularios

| Campo | Valor |
|---|---|
| Empresa | GRUPO FAST-UNBOX PERU S.A.C. |
| RUC | 20615304850 |
| País | Perú |
| Dirección | Jr. Río Majes Mz. K Lt. 5B, Coop. Mariscal Luzuriaga, San Juan de Lurigancho, Lima |
| Web | https://unboxperu.com |
| Rubro | E-commerce / Retail (health & wellness products) |
| Nombre de la app | CRM UNBOX |
| Ícono | el logo de Unbox (cuadrado, PNG o JPG) |
| URL de términos | https://manuelsolier14-cpu.github.io/crm/terminos.html |
| URL de privacidad | https://manuelsolier14-cpu.github.io/crm/privacidad.html |
| URL de redirección (Advertiser redirect URL) | https://manuelsolier14-cpu.github.io/crm/ |
| URL del webhook | https://vqkeoibwqzlyudbuonxv.supabase.co/functions/v1/tiktok-mensajes |
| Permisos (TikTok Accounts) | user.info.basic, user.info.username, user.info.profile, user.info.stats, user.account.type, user.insights, message.list.read, message.list.send, message.list.manage |

Nota: las páginas de términos y privacidad con la parte de TikTok tienen que estar publicadas antes de enviar la solicitud (se publican al pasar la rama a `main`, o solo esos dos archivos).

## Descripción de la app (en inglés, TikTok revisa en inglés)

> CRM UNBOX is the internal customer service and sales tool of GRUPO FAST-UNBOX PERU S.A.C., an online store in Peru. It brings the direct messages customers send to our TikTok business account into the same inbox we use for WhatsApp, Messenger and Instagram, so our sales team can answer questions about products, prices and delivery in one place.

## Caso de uso para Business Messaging API (en inglés)

> We sell health and wellness products online in Peru and run TikTok ads and organic content. Customers who see our videos send us direct messages asking about prices, how to use the products, delivery times and payment on delivery. Today we can only answer from the TikTok app on one phone, so messages get lost or answered late.
>
> With the Business Messaging API, CRM UNBOX will:
> 1. Receive the direct messages that customers start with our own TikTok business account (webhook DIRECT_MESSAGE).
> 2. Show each conversation in our team's inbox, assigned to one sales advisor.
> 3. Let the advisor reply with text or a product image, and let our assistant suggest or send answers to common questions (price, stock, delivery), always inside the 48-hour window after the customer's last message and never more than allowed before the customer replies.
>
> We only reply to conversations the customer started. We do not send marketing or unsolicited messages, and we do not message users who have not written to us. Only our own business account is connected; the tool is not offered to other companies.

## Manejo de datos (en inglés)

> - Data we receive: conversation ID, the customer's TikTok user ID and display name, message text, images and timestamps, plus basic profile data of our own business account.
> - Purpose: only to read and answer customer messages and to register orders the customer asks for.
> - Storage: Supabase (PostgreSQL) with row-level security; access tokens are stored server-side only and never shown in the browser. Data is encrypted in transit (HTTPS).
> - Access: only authorized employees of GRUPO FAST-UNBOX PERU S.A.C. with their own login.
> - Sharing: we do not sell or share TikTok data. AI providers process message text only to suggest replies to the customer.
> - Retention and deletion: data is kept while needed to serve the customer or meet legal obligations. Any customer can ask for deletion as described at https://manuelsolier14-cpu.github.io/crm/eliminar-datos.html, and we disconnect and delete tokens if the account is disconnected.
> - Compliance: Peruvian Personal Data Protection Law No. 29733 and TikTok's developer terms.

## Pasos (los que solo puedes hacer tú van marcados)

1. **Tú:** que la cuenta de TikTok de Unbox sea cuenta de empresa (Business) y que los mensajes directos estén abiertos a todos (Configuración y privacidad → Privacidad → Mensajes directos → Todos).
2. **Tú:** entrar a TikTok API for Business (business-api.tiktok.com/portal) con tu cuenta y registrarte como desarrollador con los datos de la empresa de la tabla. Esto acepta los términos de TikTok, por eso lo haces tú.
3. **Tú:** crear la app "CRM UNBOX" pegando la descripción, los enlaces y la URL de redirección de la tabla, y marcar los permisos de "TikTok Accounts".
4. **Tú:** pedir acceso a Business Messaging API pegando el caso de uso y el manejo de datos. TikTok tarda unos días en revisar.
5. **Tú:** cuando la aprueben, copiar el App ID y el Secret de la app y pegármelos en el chat (yo los guardo como secretos del servidor y no quedan en ningún archivo).
6. **Yo, con tu sí:** subir la función `tiktok-mensajes`, la tabla y la renovación automática del acceso, y el cambio del bot (`agente`), y registrar el webhook.
7. **Tú:** en el CRM → Conexiones → TikTok → "Conectar TikTok", entrar con la cuenta de Unbox y autorizar.
8. **Yo, con tu sí:** prender la recepción (`tiktok_activo = si`) y probar con un mensaje tuyo desde otra cuenta.

## Límites que pone TikTok

- Solo responde a quien escribió primero, y hasta 48 h después de su último mensaje.
- Máximo 10 mensajes seguidos antes de que el cliente vuelva a escribir.
- Solo texto o una imagen (JPG o PNG de hasta 3 MB) por mensaje; no videos, audios ni PDF. El bot convierte los botones en opciones numeradas.
- El acceso se renueva solo cada 6 h; si pasan 30 días sin renovarse hay que volver a conectar la cuenta (el CRM avisa 3 días antes).
- No funciona para cuentas de la Unión Europea, Suiza ni Reino Unido.
