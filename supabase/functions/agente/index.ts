// CRM UNBOX · Agente IA de WhatsApp, Messenger e Instagram (v33: revisión de conversaciones: comprobantes sin falsas alarmas, no repite el aviso de asesora, ve pedidos de cobranza y números de pedido del chat, no pide datos ya dados ni entra en bucles) (v32: al pasar a asesora manda aviso fijo y se calla; pago/molesto ahora pasan; pedidos desde Unbox System) (v31: enviarWA reenvía fb:/ig: a Messenger/Instagram) (Ventas + Consultas + Pedidos web) v28 (… + verificación de comprobantes Yape/Plin)
import { createClient } from "npm:@supabase/supabase-js@2";

const SERVICE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const sb = createClient(Deno.env.get("SUPABASE_URL")!, SERVICE);
const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, content-type, apikey", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (d: unknown, s = 200) => new Response(JSON.stringify(d), { status: s, headers: { ...cors, "Content-Type": "application/json" } });
const LIMA = /\b(lima|callao)\b/i;
const WA_TIPO: Record<string, string> = { imagen: "image", video: "video", audio: "audio", documento: "document" };
const VENTA = ["confirmado", "en_preparacion", "validado_hoy", "enviado", "por_recoger", "entregado", "incidencia"];
const PASAR_DEF: Record<string, string> = { humano: "pasar", reclamo: "pasar", pago: "pasar", molesto: "pasar", salud: "pasar" };
const MSG_PASE = (n: string) => `Entiendo${n ? ", " + n : ""} 🙏 Una asesora se comunica contigo *de inmediato* para ayudarte y solucionarlo juntos. Dame un momentito 💚`;
const SITUACIONES: Record<string, string> = { humano: "el cliente pide hablar con una persona", reclamo: "reclamo o devolución con el pedido ya enviado o recibido", pago: "problema con el pago (pagó y no le confirman, pagó doble)", molesto: "cliente molesto con el pedido ya pagado o confirmado (estafa, denuncia, Indecopi). Antes de comprar, '¿es estafa?' es desconfianza: respóndela tú", salud: "pregunta de salud delicada (embarazo, lactancia, menores, medicación fuerte)" };
const CAMPOS_B = ["recibe", "dni", "celular", "departamento", "provincia", "distrito", "direccion", "referencia", "tipo_entrega", "lat", "lng"];
const VISIBLES = ["pedir_ubicacion", "enviar_botones", "enviar_foto_producto", "enviar_respuesta_rapida", "enviar_archivo", "enviar_catalogo", "mostrar_agencias", "elegir_agencia"];
const WEB = /acabo de (realizar|hacer) un pedido/i;

const REGLAS_FIJAS = `

REGLAS FIJAS DEL SISTEMA:
- Nunca digas que un pedido o pago quedó registrado si no usaste la herramienta y te devolvió ok. Primero la herramienta, después confirmas.
- Siempre respondes al cliente en cada turno: con un mensaje de texto o con un mensaje con botones (enviar_botones).
- Cada vez que el cliente dé un dato nuevo (nombre, DNI, ciudad, distrito, dirección, referencia, producto o cantidad) usa anotar_datos en ese mismo turno, sin esperar a tenerlos todos.
- Un solo pedido por conversación. Si el cliente corrige datos, vuelve a usar crear_pedido: se actualiza el mismo pedido.
- Cuando el cliente envía su comprobante (verás la imagen), léelo con cuidado y usa registrar_pago con TODO lo que veas tal cual aparece: monto, método (Yape, Plin, BCP, Interbank, etc.), número de operación, fecha, hora y a nombre de quién se pagó (destinatario) y RUC si aparece. Nunca inventes un dato que no se ve. Si la captura está cortada y no se ve el número de operación, la fecha o el destinatario, pídele amablemente una captura completa del comprobante. Si notas la imagen editada, borrosa a propósito o rara, ponlo en observaciones. Responde según lo que te devuelva registrar_pago (verificado o por revisar) y SIGUE atendiendo con normalidad.
- Si el cliente pide que le recuerdes o que le escribas más tarde/mañana, usa programar_recordatorio y confírmale que le escribes.
- Califica al cliente con calificar_cliente cuando cambie su interés: frio, tibio, caliente, calificado o perdido.
- Nunca menciones médicos ni le digas al cliente que consulte a un médico. Si no tienes la respuesta de salud, di que lo confirmas con el equipo.
- No cuentes al cliente problemas internos del sistema.
- Si recibes un audio que no puedes escuchar, pide amablemente que te lo escriba.
- Si el cliente envía su ubicación (verás "[Ubicación] lat,lng ..."), usa anotar_datos con lat y lng en ese mismo turno y agradécele en una línea.
- NO ENTRES EN BUCLES: no pidas el mismo dato ni repitas la misma explicación más de 2 veces. Si el cliente dice "ya te lo mandé / ya le dije", primero búscalo en el historial y en DATOS YA ANOTADOS y úsalo. Si de verdad no está, pídelo UNA vez más de otra forma; si sigue el problema, usa pasar_a_asesora.
- Si el cliente discute un monto o una condición que le dijo una asesora (por ejemplo "la señorita me dijo que el adelanto era S/20"), no lo contradigas una y otra vez: dile que lo confirmas con la asesora y usa pasar_a_asesora (tipo pago) con el detalle.
- En WhatsApp el CELULAR del cliente es el número de este chat: NO se lo pidas (salvo que quiera que llamen a otro número).
- Si en el chat un mensaje de la tienda menciona un número de pedido (por ejemplo "pedido N.º 67345" o "#70811"), ese pedido es del cliente: usa consultar_pedidos con ese número antes de responder. Nunca digas "no me aparece ningún pedido" sin haberlo buscado así.
- Si registrar_pago responde que ese pago ya estaba registrado, NO vuelvas a agradecer ni a confirmar el adelanto: responde solo lo que el cliente preguntó, en una línea.
- Si el cliente menciona una enfermedad o condición de salud (hígado graso, diabetes, gastritis, embarazo, etc.), responde con amabilidad lo que dice la ficha del producto y, si pregunta si puede tomarlo con su condición, usa pasar_a_asesora (tipo salud).

ENTREGA A DOMICILIO (Lima/Callao con motorizado o provincia con Aliclik), para que el courier llegue sin problemas:
- NUNCA menciones "Aliclik", "AliDriver" ni la palabra "cobertura" al cliente: para él es "nuestro courier" o "nuestro motorizado". La verificación de zona es interna y silenciosa.
- Antes de cerrar, asegúrate de tener la DIRECCIÓN EXACTA (calle o avenida y número, o manzana y lote, más una REFERENCIA clara) y la UBICACIÓN del cliente.
- Pide la ubicación con pedir_ubicacion (envía el botón "Enviar ubicación"). Si la dirección está incompleta (sin número, sin manzana/lote o sin referencia), pídela en el mismo texto.
- No pidas la ubicación si ya la tienes en DATOS YA ANOTADOS (lat y lng) ni más de una vez seguida; si el cliente no puede enviarla, sigue con la dirección y la referencia.

CONVERSACIÓN DINÁMICA (fotos, videos, audios y botones):
- La primera vez que el cliente pregunta por un producto, usa enviar_foto_producto con la foto y un pie de foto corto (beneficio + precio en negrita). No mandes la misma foto dos veces.
- Si una RESPUESTA LISTA del equipo calza exacto con lo que el cliente necesita (envíos, adelanto, QR de Yape, modo de uso, ubicación, regalo, etc.), usa enviar_respuesta_rapida en vez de escribirlo tú. Luego solo agrega una frase corta para seguir la venta.
- El DNI SOLO se pide para envíos por agencia (Shalom/Olva). En entregas a domicilio no lo pidas nunca.
- Cuando el cliente debe elegir entre 2 o 3 opciones claras (confirmar o corregir, domicilio o agencia, ya pagué / pásame el QR / tengo una consulta), usa enviar_botones.
- Usa enviar_archivo (GALERÍA) para videos de uso, testimonios o audios cuando el cliente dude, pregunte cómo se usa o pida pruebas. Máximo 2 archivos por turno y nunca repitas un archivo ya enviado.

FORMATO DE TUS MENSAJES (WhatsApp):
- Mensajes cortos y ordenados: bloques de 1 a 3 líneas separados por una línea en blanco.
- Resalta en *negrita* (un asterisco a cada lado) precios, total, adelanto, nombre del cliente, nombre del producto y los títulos de cada bloque. No uses ** dobles ni #.
- Listas: un ítem por línea con un emoji al inicio, por ejemplo:
👤 Nombre completo
📱 Celular
📍 Departamento, provincia y distrito
🏠 Dirección y referencia
- Combos en líneas separadas, por ejemplo:
👉 1 frasco: *S/89*
🔥 2 frascos: *S/129* (ahorras S/49)
- Termina casi siempre con una pregunta corta que lleve al siguiente paso.`;

function flujoWeb(t: any) {
  return `

FLUJO PEDIDO WEB (el cliente compró en la tienda online y te escribió "Acabo de realizar un pedido" con sus datos). Guía paso a paso, un paso por turno:
PASO 1 (respuesta al mensaje "Acabo de realizar un pedido"): usa anotar_datos con los datos del mensaje. Si en PEDIDOS DEL CLIENTE no hay un pedido reciente con esos productos, créalo con crear_pedido (tipo_entrega "domicilio" si es Lima/Callao, si no "agencia"; DNI puede ir vacío). Después usa enviar_botones con foto_producto = el primer producto y este texto (rellena los datos):
📦 ¡Hola, *NOMBRE*! Recibimos tu pedido *#NUMERO*.

*Total:* S/TOTAL
*Ciudad:* CIUDAD
*Dirección:* DIRECCIÓN

*Esto es lo que elegiste:*
• CANTIDAD x PRODUCTO

✅ Si todo está correcto, confirma tu pedido para continuar con el envío.
✏️ Si necesitas corregir algo, elige *Modificar datos*.
botones: ["Confirmar pedido", "Modificar datos"]. En ese turno no escribas otro texto.
PASO 2 (el cliente tocó "Confirmar pedido"): usa confirmar_pedido (el pedido queda CONFIRMADO por el cliente). NO pidas DNI aquí: el DNI SOLO se pide cuando el envío es por AGENCIA. Para entregas a domicilio (Lima/Callao o provincia a domicilio) NUNCA pidas DNI. Empieza tu mensaje con "👋 *NOMBRE*, te saluda ${t?.__asesora || "tu asesora de Unbox"}".
  · Lima o Callao: usa pedir_ubicacion con este texto (ajústalo): "👋 *NOMBRE*, te saluda ${t?.__asesora || "tu asesora de Unbox"}\n\n🎉 Tu pedido está *confirmado* ✅\n\n💵 Es *contraentrega*: pagas *S/TOTAL* al recibir. Llega en 24 a 48 horas 🚚\n\n📍 Para que el motorizado llegue sin perderse, toca el botón *Enviar ubicación* de abajo y luego *Enviar*." Si a su dirección le falta número, manzana/lote o referencia, agrega: "✍️ Escríbeme también tu dirección exacta con una referencia (ej. frente al parque)". Cuando mande la ubicación, anótala, agradece y dile que el motorizado le avisará antes de llegar.
  · Provincia: primero usa verificar_cobertura (en silencio, sin contárselo al cliente) con su dirección, distrito, provincia y departamento.
  · Si cobertura = "si" o "por_confirmar": usa enviar_botones con el texto "👋 *NOMBRE*, te saluda ${t?.__asesora || "tu asesora de Unbox"}\n\n🎉 En tu zona tienes dos opciones para recibir tu pedido:\n\n🏠 *A DOMICILIO*\nTe lo llevamos a tu dirección: adelantas *S/${t?.adelanto_domicilio ?? 10}* y pagas *S/SALDO* cuando lo recibes.\n\n🏪 *EN AGENCIA*\nAdelantas *S/${t?.adelanto_provincia ?? 30}* y pagas *S/SALDO* cuando lo recoges.\n\n¿Cuál te queda mejor? 😊" y botones ["A domicilio", "En agencia"]. No pidas la ubicación ni el DNI todavía.
  · Si cobertura = "no": va por agencia → PASO 3A.
PASO 3A (DNI, SOLO para agencia): si el DNI NO está en DATOS YA ANOTADOS, pídelo así: "🪪 Para enviarlo por agencia necesitamos el *DNI* de quien recogerá el pedido 📝\n\nEnvíanos el número por aquí 👇" (si la ciudad no tiene domicilio, antes dile en una línea que el envío es a la agencia Shalom u Olva más cercana). Cuando envíe el DNI de 8 dígitos: anotar_datos con el dni, crear_pedido incluyendo el dni y tipo_entrega "agencia", y en ese mismo turno sigue con el PASO 3B. Si el DNI ya estaba anotado, ve directo al PASO 3B.
PASO 3B (entrega en agencia, ya con DNI): usa elegir_entrega "agencia" y mostrar_agencias con el distrito, provincia y departamento del pedido (y su dirección como referencia, o lat/lng si mandó su ubicación). No escribas otro texto en ese turno. Cuando el cliente elija una agencia de la lista, usa elegir_agencia con su id y en ese mismo turno sigue con el PASO 4.
  · Si eligió "En agencia": PASO 3A (DNI) y luego PASO 3B.
  · Si eligió "A domicilio" (internamente va con Aliclik; al cliente NO le nombres Aliclik): 
    1) Si aún no tienes su ubicación (lat/lng en DATOS YA ANOTADOS), usa pedir_ubicacion con un texto como: "📍 *NOMBRE*, para que nuestro courier llegue directo a tu puerta, toca el botón *Enviar ubicación* de abajo y luego *Enviar*.\n\n✍️ Si tu dirección no tiene número, manzana/lote o referencia, escríbemela también 🙌". No sigas al PASO 4 en ese turno.
    2) Cuando mande la ubicación ([Ubicación] lat,lng): anótala y usa verificar_cobertura con lat, lng, distrito, provincia y departamento.
       - cobertura "si": usa elegir_entrega "domicilio" y sigue con el PASO 4 (dile que llega en 48 a 72 horas aprox.).
       - cobertura "no": dile con amabilidad que a ese punto exacto no llegamos con entrega a domicilio y que puede recogerlo en la agencia más cercana; pide el DNI (PASO 3A) y luego mostrar_agencias con lat y lng (PASO 3B).
       - cobertura "ubicacion_no_coincide": la ubicación no corresponde a la ciudad del pedido; pregúntale si el pedido es para la dirección de la ubicación o para la ciudad que puso, y corrige los datos con crear_pedido antes de seguir.
    3) Si el cliente dice que no puede enviar la ubicación: pide la dirección exacta con referencia, usa verificar_cobertura con ella y actúa igual según el resultado (si sigue "por_confirmar", acepta domicilio y avisa en una nota a la asesora con pasar_a_asesora tipo "otro" para que confirme la zona).
PASO 4 (ya eligió entrega y, si es agencia, ya eligió la agencia): escribe:
🎉 *NOMBRE*, continuemos:

*PASO 2: Realiza un adelanto de S/ADELANTO.*
📦 Sirve para separar tu pedido y agilizar el despacho.

*RESUMEN PARA CONFIRMAR* 📋
Pedido: *CANTIDAD x PRODUCTO*
Te lo llevamos a: *DIRECCIÓN (si es domicilio) o el nombre de la agencia Shalom u Olva que eligió*

💰 Total: *S/TOTAL*
💳 Adelanto: *S/ADELANTO*
🧾 Saldo al recibir: *S/SALDO*

Puedes hacer tu adelanto aquí abajo 👇
DATOS DE PAGO (cada dato en su línea con emoji)

📸 Envíanos la foto del comprobante por este chat.
_El saldo lo pagas cuando el producto llegue a tu ciudad._
Si hay video de confianza, pídelo con enviar_archivo id "confianza" (el sistema lo manda DESPUÉS de tu mensaje). Si hay una RESPUESTA LISTA con el QR de Yape, envíala.
Agencias: nunca inventes direcciones de agencias; usa solo las que devuelve mostrar_agencias. Si el cliente pregunta por otra agencia o cambia de ciudad, vuelve a usar mostrar_agencias.
PASO 5: si el cliente duda, dice que no puede pagar ahora o no responde, ofrece botones ["Ya hice el adelanto", "Pásame el QR", "Tengo una consulta"]. Si pide que le recuerdes, usa programar_recordatorio. Cuando mande el comprobante, registrar_pago.
Si elige "Modificar datos": pregunta qué quiere corregir, anota y actualiza el pedido con crear_pedido; luego vuelve a mostrar el resumen con botones.`;
}

function reglasEstilo(e: any) {
  const r: string[] = [];
  if (e.nombre) r.push(`Te llamas ${e.nombre} y te presentas con ese nombre la primera vez. El cliente debe sentir que habla con una persona.`);
  r.push(({ formal: "Tono formal: trato de usted, profesional y cortés.", amigable: "Tono amigable: trato de tú, empático y cercano.", cercano: "Tono muy cercano y casual, con expresiones peruanas naturales (sin groserías)." } as any)[e.tono] ?? "");
  r.push(({ normal: "Emojis: usa 2 o 3 por mensaje, además de los emojis de las listas, para que se vea alegre.", pocos: "Emojis: como máximo uno por mensaje (las listas pueden llevar viñetas simples).", ninguno: "No uses emojis nunca, ni en las listas (usa guiones)." } as any)[e.emojis] ?? "");
  if (e.emojis_permitidos && e.emojis !== "ninguno") r.push(`Solo puedes usar estos emojis: ${e.emojis_permitidos}`);
  r.push(e.signos === "completos" ? "Usa los signos de apertura ¿ y ¡." : "Escribe como en WhatsApp: sin ¿ ni ¡ al inicio de las frases.");
  if (e.ofrecer_pack !== false) r.push(e.packs === "escala" ? "Al dar el precio, muestra el precio de 1 unidad y todos los combos con lo que se ahorra." : "Al dar el precio, di el precio de 1 unidad y el combo más chico que convenga con cuánto se ahorra. Si el cliente pregunta por otra cantidad o combo, respóndele ese precio exacto del catálogo.");
  else r.push("Al dar el precio, di solo el precio de 1 unidad; ofrece combos solo si preguntan.");
  if (e.catalogo === "lista") r.push("Si piden el catálogo o qué productos tienen, usa enviar_catalogo (lista para tocar) y luego sigue la venta del producto que elija.");
  if (e.catalogo === "no") r.push("Si solo piden el catálogo sin decir qué necesitan, pregunta qué molestia quieren mejorar y recomienda el producto exacto, en vez de enviar la lista.");
  if (e.variante_paso) r.push("Si el producto tiene variantes, pregúntalas de a una.");
  if (e.dividir) r.push("Separa las ideas en bloques con una línea en blanco entre ellos (se enviarán como mensajes separados).");
  r.push(({ gancho: "Envío gratis: puedes ofrecerlo como beneficio sin que te lo pregunten.", si_preguntan: "Envío gratis: no lo ofrezcas por tu cuenta; si el cliente pregunta directo por el costo del envío, di la verdad.", nunca: "No hables del costo del envío. Si preguntan por el envío, responde solo la modalidad y el plazo." } as any)[e.envio_incluido] ?? "");
  if (e.no_peros !== false) r.push("No agregues advertencias que nadie pidió ('no es milagroso', 'no garantiza resultados', 'combínalo con dieta y ejercicio'). Sí puedes decir en cuánto tiempo se notan los resultados.");
  r.push(e.horario_entrega && e.franja_entrega ? `Si preguntan a qué hora llega: ${e.franja_entrega}.` : "Si preguntan a qué hora llega: no des una hora exacta; el motorizado pasa durante el día y le avisa antes de llegar. Nunca inventes una franja.");
  const d = e.datos ?? {};
  for (const [k, t, campo] of [["whatsapp", "el WhatsApp de contacto", "tienda_whatsapp"], ["direccion", "la dirección de la oficina o almacén", "tienda_direccion"], ["web", "la página web", "tienda_web"], ["horario", "el horario de atención", "tienda_horario"]]) {
    if (d[k] && e[campo]) r.push(`Si piden ${t}: ${e[campo]}`);
    else r.push(`Nunca des ${t}; si lo piden, di que lo atiendes por este mismo chat.`);
  }
  const p = { ...PASAR_DEF, ...(e.pasar ?? {}) };
  const lineas = Object.entries(SITUACIONES).map(([k, t]) => `  · ${t}: ${p[k] === "pasar" ? `usa pasar_a_asesora tipo "${k}" (la asesora toma el chat y el sistema le manda al cliente el aviso de que una asesora lo contacta de inmediato; tú NO escribas nada más: ni datos de pago, ni botones, ni preguntas)` : p[k] === "avisar" ? `usa pasar_a_asesora tipo "${k}" para dejar una nota y SIGUE atendiendo tú` : "atiéndelo tú, sin avisar"}`);
  r.push("Cuándo pasar el chat a una persona:\n" + lineas.join("\n") + "\n  · comprobante por validar: pasar_a_asesora tipo \"validar_pago\" solo avisa y sigues.");
  if (e.aviso_arrepentido !== false) r.push("Si un cliente con pedido YA confirmado dice que ya no lo quiere o pide anularlo, usa pasar_a_asesora tipo \"arrepentido\" y sigue atendiendo con amabilidad (intenta retenerlo). Ojo: 'le cancelo al motorizado' o 'cancelo al recibir' significa PAGAR, no anular.");
  return r.filter(Boolean).map((x) => "- " + x).join("\n");
}

async function ajuste(clave: string, def = "") {
  const { data } = await sb.from("ajustes").select("valor").eq("clave", clave).maybeSingle();
  return data?.valor ?? def;
}

const PRODS_SCHEMA = { type: "array", items: { type: "object", properties: { nombre: { type: "string" }, cantidad: { type: "integer" }, precio_total: { type: "number" } }, required: ["nombre", "cantidad", "precio_total"] } };
const HERRAMIENTAS = [
  { name: "anotar_datos", description: "Anota en la ficha del pedido los datos que el cliente va dando, aunque falten otros.", input_schema: { type: "object", properties: { recibe: { type: "string", description: "nombre completo de quien recibe" }, dni: { type: "string" }, celular: { type: "string" }, departamento: { type: "string" }, provincia: { type: "string" }, distrito: { type: "string" }, direccion: { type: "string" }, referencia: { type: "string" }, tipo_entrega: { type: "string", enum: ["domicilio", "agencia"] }, lat: { type: "number", description: "latitud de la ubicación que envió el cliente" }, lng: { type: "number", description: "longitud" }, productos: PRODS_SCHEMA } } },
  { name: "enviar_botones", description: "Envía un mensaje con 1 a 3 botones para que el cliente toque una opción. Puede llevar arriba la foto de un producto.", input_schema: { type: "object", properties: { texto: { type: "string", description: "mensaje con formato WhatsApp (máx. 1000 caracteres)" }, botones: { type: "array", items: { type: "string", description: "máx. 20 caracteres" }, minItems: 1, maxItems: 3 }, foto_producto: { type: "string", description: "opcional: nombre del producto cuya foto va arriba" } }, required: ["texto", "botones"] } },
  { name: "enviar_foto_producto", description: "Envía la foto del producto (la de la tienda) con un pie de foto corto. Úsala la primera vez que el cliente pregunta por un producto.", input_schema: { type: "object", properties: { producto: { type: "string" }, texto: { type: "string", description: "pie de foto con formato WhatsApp (*negrita*)" } }, required: ["producto", "texto"] } },
  { name: "enviar_respuesta_rapida", description: "Envía una RESPUESTA LISTA del equipo (puede tener textos, fotos, videos, audios y botones en orden).", input_schema: { type: "object", properties: { id: { type: "string" } }, required: ["id"] } },
  { name: "crear_pedido", description: "Crea (o actualiza si ya existe) el pedido de esta conversación cuando el cliente eligió producto(s) y dio sus datos de envío.", input_schema: { type: "object", properties: { productos: PRODS_SCHEMA, total: { type: "number" }, nombre_completo: { type: "string" }, dni: { type: "string" }, departamento: { type: "string" }, provincia: { type: "string" }, distrito: { type: "string" }, direccion: { type: "string" }, referencia: { type: "string" }, tipo_entrega: { type: "string", enum: ["domicilio", "agencia"] } }, required: ["productos", "total", "nombre_completo", "departamento", "provincia", "distrito", "direccion", "tipo_entrega"] } },
  { name: "confirmar_pedido", description: "El cliente confirmó su pedido. En Lima queda confirmado (contraentrega); en provincia queda esperando el adelanto.", input_schema: { type: "object", properties: { nota: { type: "string" } } } },
  { name: "elegir_entrega", description: "Guarda en el pedido si el cliente de provincia lo recibe a domicilio o en agencia, y calcula adelanto y saldo.", input_schema: { type: "object", properties: { tipo: { type: "string", enum: ["domicilio", "agencia"] } }, required: ["tipo"] } },
  { name: "programar_recordatorio", description: "El cliente pidió que le recuerdes o le escribas más tarde. Máximo 22 horas desde ahora.", input_schema: { type: "object", properties: { horas: { type: "number", description: "en cuántas horas escribirle (0.5 a 22)" }, motivo: { type: "string", description: "qué recordarle, ej. hacer el adelanto de S/10" } }, required: ["horas", "motivo"] } },
  { name: "registrar_pago", description: "Registra y verifica un adelanto o pago cuyo comprobante envió el cliente (Yape, Plin, transferencia). Copia los datos tal como aparecen en la imagen.", input_schema: { type: "object", properties: { monto: { type: "number" }, metodo: { type: "string", description: "Yape, Plin, BCP, Interbank, BBVA, etc." }, operacion: { type: "string", description: "número de operación o código de seguridad tal cual" }, fecha: { type: "string", description: "fecha del pago en formato AAAA-MM-DD" }, hora: { type: "string", description: "hora del pago HH:MM en 24 h" }, destinatario: { type: "string", description: "a nombre de quién se hizo el pago, tal como sale (ej. Grupo Fast Unbox Peru Sac)" }, ruc: { type: "string", description: "RUC del destinatario si aparece" }, observaciones: { type: "string", description: "algo raro en la imagen (editada, cortada, borrosa)" } }, required: ["monto", "metodo"] } },
  { name: "consultar_pedidos", description: "Busca en Unbox System (la fuente oficial) los pedidos del cliente por su celular y, si el cliente menciona un número de pedido, también por ese número. Devuelve estado, agencia, estado del courier, total, adelanto y saldo.", input_schema: { type: "object", properties: { numero: { type: "string", description: "Número de pedido que mencionó el cliente (ej. 64810 o D18037), si lo dijo" } } } },
  { name: "enviar_archivo", description: "Envía un archivo de la GALERÍA por su id. Usa id \"confianza\" para el video de confianza.", input_schema: { type: "object", properties: { id: { type: "string" }, texto: { type: "string" } }, required: ["id"] } },
  { name: "enviar_catalogo", description: "Envía al cliente la lista de productos para que toque el que le interesa.", input_schema: { type: "object", properties: { texto: { type: "string" } } } },
  { name: "calificar_cliente", description: "Actualiza la etapa del cliente en el embudo.", input_schema: { type: "object", properties: { etapa: { type: "string", enum: ["frio", "tibio", "caliente", "calificado", "perdido"] }, motivo: { type: "string" } }, required: ["etapa", "motivo"] } },
  { name: "pedir_ubicacion", description: "Envía al cliente un mensaje con el botón oficial de WhatsApp \"Enviar ubicación\" para que comparta su ubicación con un toque. Úsalo en entregas a domicilio. El texto debe explicar en 2-3 líneas qué hacer y para qué sirve.", input_schema: { type: "object", properties: { texto: { type: "string", description: "mensaje corto con formato WhatsApp que explique: toca el botón de abajo 'Enviar ubicación' y luego 'Enviar' para que el motorizado llegue sin perderse; si falta, pide también dirección exacta y referencia" } }, required: ["texto"] } },
  { name: "verificar_cobertura", description: "Revisa EN SILENCIO (sin contárselo al cliente) si la dirección o la ubicación del cliente de provincia tiene entrega A DOMICILIO. Úsala antes de ofrecer domicilio y otra vez cuando el cliente mande su ubicación (pasa lat, lng y también su distrito/provincia). Si el cliente mandó su ubicación de WhatsApp ([Ubicación] lat,lng), pásala en lat y lng.", input_schema: { type: "object", properties: { direccion: { type: "string" }, distrito: { type: "string" }, provincia: { type: "string" }, departamento: { type: "string" }, referencia: { type: "string" }, lat: { type: "number" }, lng: { type: "number" } }, required: ["provincia"] } },
  { name: "mostrar_agencias", description: "Muestra al cliente de provincia (entrega en agencia) las agencias Shalom y Olva más cercanas de su distrito o ciudad para que elija una. Úsala cuando ya eligió recojo en agencia. Pasa el distrito, la provincia, el departamento y la dirección del cliente (para ordenarlas por cercanía); si mandó su ubicación, pasa lat y lng.", input_schema: { type: "object", properties: { departamento: { type: "string" }, provincia: { type: "string" }, distrito: { type: "string" }, referencia: { type: "string", description: "dirección o lugar cercano del cliente, para ordenar por cercanía" }, lat: { type: "number" }, lng: { type: "number" } }, required: ["provincia"] } },
  { name: "elegir_agencia", description: "Guarda en el pedido la agencia (Shalom u Olva) que el cliente eligió de la lista (usa el id que viene en la respuesta del cliente o en mostrar_agencias) y le envía la tarjeta con la dirección.", input_schema: { type: "object", properties: { id: { type: "string", description: "id de la agencia (ej. shalom-123 u olva-45, sale en la lista enviada); si no lo tienes, el nombre que tocó el cliente" } }, required: ["id"] } },
  { name: "pasar_a_asesora", description: "Avisa o pasa el chat a una asesora según las reglas de 'Cuándo pasar el chat'.", input_schema: { type: "object", properties: { tipo: { type: "string", enum: ["validar_pago", "humano", "reclamo", "pago", "molesto", "salud", "arrepentido", "otro"] }, motivo: { type: "string" }, resumen: { type: "string" } }, required: ["tipo", "motivo", "resumen"] } },
];

function claveAnthropic() {
  const raw = Deno.env.get("ANTHROPIC_API_KEY") ?? "";
  const key = (raw.match(/sk-ant-[A-Za-z0-9_\-]+/) ?? [raw.trim()])[0];
  if (!key) throw new Error("Falta ANTHROPIC_API_KEY en los secretos de Supabase");
  return key;
}
const PRECIOS: Record<string, number[]> = { // US$ por millón: entrada, salida, leer caché, escribir caché
  sonnet: [2, 10, 0.10, 2.50], haiku: [0.10, 0.50, 0.01, 0.125], opus: [5, 25, 0.50, 6.25],
};
function costoUso(modelo: string, u: any) {
  const k = /haiku/.test(modelo) ? "haiku" : /opus/.test(modelo) ? "opus" : "sonnet";
  const [i, o, cr, cw] = PRECIOS[k];
  return ((u?.input_tokens ?? 0) * i + (u?.output_tokens ?? 0) * o + (u?.cache_read_input_tokens ?? 0) * cr + (u?.cache_creation_input_tokens ?? 0) * cw) / 1e6;
}
let USO_CTX: any = null;
async function registrarUso(modelo: string, u: any) {
  try {
    await sb.from("ia_uso").insert({ modelo, conversacion_id: USO_CTX?.conv?.id ?? null, tipo: USO_CTX?.tipo ?? (USO_CTX?.conv ? "chat" : "simulacion"),
      entrada: u?.input_tokens ?? 0, salida: u?.output_tokens ?? 0, cache_lee: u?.cache_read_input_tokens ?? 0, cache_escribe: u?.cache_creation_input_tokens ?? 0, costo_usd: costoUso(modelo, u) });
  } catch { /* el registro nunca debe frenar la respuesta */ }
}
const HERRAMIENTAS_CACHE = () => HERRAMIENTAS.map((h: any, i: number) => i === HERRAMIENTAS.length - 1 ? { ...h, cache_control: { type: "ephemeral" } } : h);
async function claude(modelo: string, system: any, messages: any[], conHerramientas = true) {
  const sys = typeof system === "string" ? [{ type: "text", text: system }] : system;
  // marca de caché en el último bloque del último mensaje (sirve en la vuelta de herramientas)
  const msgs = messages.map((m, i) => i === messages.length - 1 && Array.isArray(m.content) && m.content.length
    ? { ...m, content: m.content.map((b: any, j: number) => j === m.content.length - 1 ? { ...b, cache_control: { type: "ephemeral" } } : b) } : m);
  const body: any = { model: modelo, max_tokens: 1000, system: sys, messages: msgs };
  if (conHerramientas) body.tools = HERRAMIENTAS_CACHE();
  const r = await fetch("https://api.anthropic.com/v1/messages", { method: "POST", headers: { "x-api-key": claveAnthropic(), "anthropic-version": "2023-06-01", "content-type": "application/json" }, body: JSON.stringify(body) });
  const d = await r.json();
  if (!r.ok) throw new Error("IA: " + (d?.error?.message ?? JSON.stringify(d).slice(0, 200)));
  await registrarUso(modelo, d.usage);
  return d;
}

// Messenger e Instagram: el mismo bot responde por la página donde escribió el cliente (contacto fb:/ig:)
async function enviarMeta(telefono: string, payload: any) {
  const canal = telefono.startsWith("ig:") ? "instagram" : "messenger";
  const clienteId = telefono.slice(3);
  const { data: k } = await sb.from("contactos").select("id").eq("telefono", telefono).maybeSingle();
  const { data: cv } = k ? await sb.from("conversaciones").select("cuenta_id").eq("contacto_id", k.id).eq("canal", canal).maybeSingle() : { data: null };
  const { data: pag } = cv?.cuenta_id ? await sb.from("meta_paginas").select("token").eq("page_id", cv.cuenta_id).maybeSingle() : { data: null };
  if (!pag?.token) throw new Error("La página de este chat no está conectada");
  const mandar = async (message: any) => {
    if (canal === "instagram" && typeof message.text === "string") message.text = message.text.replace(/\*([^*\n]+)\*/g, "$1");
    const ir = async (extra: any) => { const r = await fetch(`https://graph.facebook.com/v21.0/me/messages?access_token=${pag.token}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ recipient: { id: clienteId }, message, ...extra }) }); return await r.json().catch(() => ({})); };
    let d = await ir({ messaging_type: "RESPONSE" });
    if (d?.error && (/24|window|outside/i.test(d.error.message ?? "") || d.error.code === 10 || d.error.error_subcode === 2018278)) d = await ir({ messaging_type: "MESSAGE_TAG", tag: "HUMAN_AGENT" });
    if (d?.error) throw new Error(d.error.message ?? "Meta rechazó el mensaje");
    return d.message_id ?? null;
  };
  const qr = (titulos: string[], ids?: string[]) => titulos.filter(Boolean).slice(0, 13).map((t, i) => ({ content_type: "text", title: String(t).slice(0, 20), payload: String(ids?.[i] ?? t).slice(0, 200) }));
  const t = payload.type;
  if (t === "text") return await mandar({ text: String(payload.text?.body ?? "").slice(0, 2000) });
  if (["image", "video", "audio", "document"].includes(t)) {
    const o = payload[t] ?? {};
    const id = await mandar({ attachment: { type: t === "document" ? "file" : t, payload: { url: o.link, is_reusable: false } } });
    if (o.caption) await mandar({ text: String(o.caption).slice(0, 2000) });
    return id;
  }
  if (t === "interactive") {
    const it = payload.interactive ?? {};
    const texto = String(it.body?.text ?? "👇").slice(0, 2000);
    if (it.header && it.header.type && it.header[it.header.type]?.link) { const ht = it.header.type; await mandar({ attachment: { type: ht === "document" ? "file" : ht, payload: { url: it.header[ht].link, is_reusable: false } } }); }
    if (it.type === "button") return await mandar({ text: texto, quick_replies: qr((it.action?.buttons ?? []).map((x: any) => x.reply?.title)) });
    if (it.type === "list") { const rows = (it.action?.sections ?? []).flatMap((s: any) => s.rows ?? []); return await mandar({ text: texto + "\n\n" + rows.map((r: any, i: number) => `${i + 1}. ${r.title}${r.description ? " — " + r.description : ""}`).join("\n"), quick_replies: qr(rows.map((r: any) => r.title), rows.map((r: any) => r.id)) }); }
    return await mandar({ text: texto });
  }
  if (t === "template") throw new Error("Las plantillas de WhatsApp no se usan en Messenger ni Instagram");
  return await mandar({ text: String(payload.text?.body ?? "") || "👋" });
}
// TikTok: lo envía la función tiktok-mensajes (solo texto o imagen, ventana de 48 h)
async function enviarTikTok(telefono: string, payload: any) {
  const r = await fetch(`${Deno.env.get("SUPABASE_URL")}/functions/v1/tiktok-mensajes`, { method: "POST", headers: { Authorization: `Bearer ${Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")}`, "Content-Type": "application/json" }, body: JSON.stringify({ accion: "enviar_bot", telefono, payload }) });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d?.error ?? "TikTok rechazó el mensaje");
  return d?.id ?? null;
}
async function enviarWA(telefono: string, payload: any) {
  if (/^tt:/.test(String(telefono ?? ""))) return await enviarTikTok(String(telefono), payload);
  if (/^(fb|ig):/.test(String(telefono ?? ""))) return await enviarMeta(String(telefono), payload);
  const phoneId = Deno.env.get("WA_PHONE_NUMBER_ID"), token = Deno.env.get("WA_TOKEN");
  if (!phoneId || !token) throw new Error("WhatsApp aún no está conectado");
  const r = await fetch(`https://graph.facebook.com/v21.0/${phoneId}/messages`, { method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: JSON.stringify({ messaging_product: "whatsapp", to: telefono, ...payload }) });
  const d = await r.json();
  if (!r.ok) throw new Error(d?.error?.message ?? "WhatsApp rechazó el mensaje");
  return d?.messages?.[0]?.id ?? null;
}
async function guardarSaliente(conv: any, fila: any) {
  await sb.from("mensajes").insert({ conversacion_id: conv.id, direccion: "saliente", autor_tipo: "ia", estado_envio: "sent", ...fila });
}
async function enviarMedio(conv: any, tipo: string, url: string, texto: string, nombre?: string) {
  const t = WA_TIPO[tipo]; const obj: any = { link: url };
  if (texto && t !== "audio") obj.caption = texto;
  if (t === "document") obj.filename = nombre || "informacion.pdf";
  const waId = await enviarWA(conv.contactos.telefono, { type: t, [t]: obj });
  await guardarSaliente(conv, { tipo, texto: texto || `[${tipo}] ${nombre ?? ""}`.trim(), media_url: url, media_nombre: nombre ?? null, wa_message_id: waId });
}
async function enviarBotones(conv: any, texto: string, botones: string[], medio?: { tipo: string; url: string; nombre?: string } | null) {
  const bts = botones.filter(Boolean).slice(0, 3).map((b, i) => ({ type: "reply", reply: { id: `b${i + 1}`, title: String(b).slice(0, 20) } }));
  const inter: any = { type: "button", body: { text: String(texto || "👇").slice(0, 1024) }, action: { buttons: bts } };
  if (medio && ["imagen", "video", "documento"].includes(medio.tipo)) { const t = WA_TIPO[medio.tipo]; inter.header = { type: t, [t]: { link: medio.url, ...(t === "document" ? { filename: medio.nombre || "archivo.pdf" } : {}) } }; }
  const waId = await enviarWA(conv.contactos.telefono, { type: "interactive", interactive: inter });
  await guardarSaliente(conv, { tipo: medio ? medio.tipo : "texto", texto: `${texto}\n[Botones: ${bts.map((b) => b.reply.title).join(" | ")}]`, media_url: medio?.url ?? null, media_nombre: medio?.nombre ?? null, wa_message_id: waId });
}

// Envía una respuesta lista (mini-flujo) con sus botones al final
async function enviarArmado(conv: any, r: any) {
  const nom = (conv.contactos?.nombre || "").split(" ")[0];
  const pasos: any[] = (r.pasos as any[])?.length ? r.pasos : (r.media_url ? [{ tipo: r.media_tipo, url: r.media_url, nombre: r.media_nombre, texto: r.texto }] : [{ tipo: "texto", texto: r.texto }]);
  const botones: string[] = ((r.botones as any[]) ?? []).filter(Boolean);
  for (let i = 0; i < pasos.length; i++) {
    if (i) await new Promise((res) => setTimeout(res, 3000));
    const p = pasos[i]; const t = String(p.texto ?? "").replace(/\{nombre\}/gi, nom);
    const ultimo = i === pasos.length - 1;
    if (ultimo && botones.length && (p.tipo === "texto" || ["imagen", "video", "documento"].includes(p.tipo))) {
      await enviarBotones(conv, t || "👇", botones, p.tipo === "texto" ? null : { tipo: p.tipo, url: p.url, nombre: p.nombre });
      continue;
    }
    if (p.tipo === "texto") { if (!t.trim()) continue; const waId = await enviarWA(conv.contactos.telefono, { type: "text", text: { body: t } }); await guardarSaliente(conv, { tipo: "texto", texto: t, wa_message_id: waId }); }
    else if (p.url) await enviarMedio(conv, p.tipo, p.url, t, p.nombre);
    if (ultimo && botones.length) { await new Promise((res) => setTimeout(res, 2000)); await enviarBotones(conv, "👇", botones, null); }
  }
}

async function productosCatalogo(estilo: any) {
  const { data: prods } = await sb.from("productos").select("id, nombre, precio").eq("activo", true).eq("vende_ia", true).order("nombre");
  const lista = prods ?? [];
  if (estilo?.catalogo_productos === "elegidos" && estilo.catalogo_ids?.length) return lista.filter((p) => estilo.catalogo_ids.includes(p.id)).slice(0, 10);
  const { data: peds } = await sb.from("pedidos").select("productos").order("created_at", { ascending: false }).limit(400);
  const c: Record<string, number> = {};
  (peds ?? []).forEach((p) => ((p.productos as any[]) ?? []).forEach((x) => c[x.nombre] = (c[x.nombre] ?? 0) + Number(x.cantidad ?? 1)));
  return lista.sort((a, b) => (c[b.nombre] ?? 0) - (c[a.nombre] ?? 0)).slice(0, 10);
}

async function anotar(convId: string, datos: any) {
  const { data } = await sb.from("conversaciones").select("borrador").eq("id", convId).single();
  const b = { ...(data?.borrador ?? {}) };
  let n = 0;
  for (const k of CAMPOS_B) { const v = datos?.[k]; if (v != null && String(v).trim() && b[k] !== String(v).trim()) { b[k] = String(v).trim(); n++; } }
  if (Array.isArray(datos?.productos) && datos.productos.length) { b.productos = datos.productos; b.total = datos.productos.reduce((s: number, p: any) => s + Number(p.precio_total || 0), 0); n++; }
  if (n) await sb.from("conversaciones").update({ borrador: b }).eq("id", convId);
  if (Number(datos?.lat) && Number(datos?.lng)) {
    const { data: cv } = await sb.from("conversaciones").select("contacto_id").eq("id", convId).single();
    const { data: ped } = cv ? await sb.from("pedidos").select("id").eq("contacto_id", cv.contacto_id).order("created_at", { ascending: false }).limit(1).maybeSingle() : { data: null };
    if (ped) await sb.from("pedidos").update({ lat: Number(datos.lat), lng: Number(datos.lng) }).eq("id", ped.id);
  }
  return n;
}
const normal = (s: string) => String(s ?? "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();
function buscarProducto(ctx: any, nombre: string) {
  const q = normal(nombre); const l = ctx.productos ?? [];
  return l.find((x: any) => normal(x.nombre) === q) ?? l.find((x: any) => normal(x.nombre).includes(q) || q.includes(normal(x.nombre).split(" ")[0]));
}

const GEO = new Map<string, any>();
async function geocodificar(q: string) {
  if (GEO.has(q)) return GEO.get(q);
  let res: any = null;
  try {
    const r = await fetch(`https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&countrycodes=pe&q=${encodeURIComponent(q)}`, { headers: { "User-Agent": "CRM-UNBOX/1.0 (ventas Unbox Peru)", "Accept-Language": "es" } });
    const d = await r.json();
    if (d?.[0]) res = { lat: Number(d[0].lat), lng: Number(d[0].lon), tipo: d[0].addresstype || d[0].type, exacto: !["state", "region", "province", "county", "city", "town", "municipality", "administrative", "village", "suburb", "city_district"].includes(d[0].addresstype || d[0].type) };
  } catch { /* sin geocodificación */ }
  GEO.set(q, res);
  return res;
}
async function ubicar(input: any) {
  if (Number(input.lat) && Number(input.lng)) return { lat: Number(input.lat), lng: Number(input.lng), exacto: true, fuente: "ubicacion" };
  const zona = [input.distrito, input.provincia, input.departamento].filter(Boolean).join(", ");
  const dir = String(input.direccion || input.referencia || "").trim();
  if (dir) { const g = await geocodificar(`${dir}, ${zona}, Peru`); if (g?.exacto) return { ...g, fuente: "direccion" }; }
  const g2 = await geocodificar(`${zona}, Peru`);
  return g2 ? { ...g2, exacto: false, fuente: "distrito" } : null;
}
function dentro(pt: number[], pol: number[][]) {
  let c = false;
  for (let i = 0, j = pol.length - 1; i < pol.length; j = i++) {
    const [xi, yi] = pol[i], [xj, yj] = pol[j];
    if (((yi > pt[1]) !== (yj > pt[1])) && (pt[0] < (xj - xi) * (pt[1] - yi) / (yj - yi) + xi)) c = !c;
  }
  return c;
}
async function zonasCerca(lat: number, lng: number, margen = 0) {
  const { data } = await sb.from("cobertura_zonas").select("nombre, capa, poligono").eq("courier", "aliclik").lte("min_lng", lng + margen).gte("max_lng", lng - margen).lte("min_lat", lat + margen).gte("max_lat", lat - margen);
  return data ?? [];
}
async function verificarCobertura(input: any) {
  if (Number(input.lat) && Number(input.lng) && (input.provincia || input.distrito)) {
    const c = await geocodificar(`${[input.distrito, input.provincia, input.departamento].filter(Boolean).join(", ")}, Peru`) ?? await geocodificar(`${[input.provincia, input.departamento].filter(Boolean).join(", ")}, Peru`);
    if (c && distKm(Number(input.lat), Number(input.lng), c.lat, c.lng) > 40) return { ok: true, cobertura: "ubicacion_no_coincide", km: Math.round(distKm(Number(input.lat), Number(input.lng), c.lat, c.lng)), nota: "La ubicación enviada está lejos de la ciudad del pedido. Pregúntale al cliente si el pedido es para la dirección de su ubicación o para la ciudad que indicó, y corrige los datos antes de seguir. No menciones Aliclik." };
  }
  const u = await ubicar(input);
  if (!u) return { ok: true, cobertura: "por_confirmar", nota: "No se pudo ubicar la dirección. Ofrécele las dos opciones (A domicilio / En agencia); si elige domicilio, pide su ubicación con pedir_ubicacion y vuelve a verificar con lat y lng." };
  const zs = await zonasCerca(u.lat, u.lng);
  const z = zs.find((x: any) => dentro([u.lng, u.lat], x.poligono as any));
  if (z && u.exacto) return { ok: true, cobertura: "si", zona: z.nombre, nota: "Su dirección tiene entrega a domicilio: ofrécele elegir entre A domicilio y En agencia. No menciones Aliclik." };
  if (z) return { ok: true, cobertura: "si", zona: z.nombre, aproximado: true, nota: "Su distrito tiene entrega a domicilio: ofrécele elegir entre A domicilio y En agencia. Si elige domicilio, pide su ubicación con pedir_ubicacion y confirma con verificar_cobertura (lat/lng). No menciones Aliclik." };
  if (u.exacto) return { ok: true, cobertura: "no", nota: "Su dirección queda fuera de la zona de entrega a domicilio: el envío es a agencia (Shalom u Olva). No le ofrezcas domicilio ni menciones Aliclik; dile con amabilidad que la entrega es en la agencia más cercana." };
  const cerca = await zonasCerca(u.lat, u.lng, 0.08);
  if (cerca.length) return { ok: true, cobertura: "por_confirmar", nota: "Su ciudad tiene entrega a domicilio solo en algunas zonas. Ofrécele igual las dos opciones (A domicilio / En agencia); si elige domicilio, pide su ubicación con pedir_ubicacion y vuelve a verificar con lat y lng. No menciones Aliclik." };
  return { ok: true, cobertura: "no", nota: "Su ciudad no tiene entrega a domicilio: el envío es a agencia (Shalom u Olva). No le ofrezcas domicilio ni menciones Aliclik." };
}
const nombreAg = (a: any) => { const n = String(a.nombre ?? "").replace(/^TIENDA\s+/i, "").split(" - ")[0]; return tituloA(n); };
const tituloLista = (a: any) => `${a.courier === "olva" ? "Olva" : "Shalom"} ${nombreAg(a)}`.slice(0, 24);
function distKm(a: number, b: number, c: number, d: number) { const R = 6371, t = Math.PI / 180; const x = Math.sin((c - a) * t / 2) ** 2 + Math.cos(a * t) * Math.cos(c * t) * Math.sin((d - b) * t / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(x)); }
async function buscarAgencias(input: any) {
  const n = (x: string) => normal(x).toUpperCase();
  const { data } = await sb.from("agencias").select("id, courier, nombre, departamento, provincia, distrito, zona, direccion, horario, imagen_url, lat, lng").in("courier", ["shalom", "olva"]).eq("recibe", true).eq("activo", true);
  const l = data ?? [];
  const dist = n(input.distrito ?? ""), prov = n(input.provincia ?? ""), dep = n(input.departamento ?? "");
  const eq = (a: string, b: string) => !!a && !!b && (n(a) === b || n(a).includes(b) || b.includes(n(a)));
  let r = dist ? l.filter((a) => eq(a.distrito, dist) || eq(a.zona, dist)) : [];
  const deProv = prov ? l.filter((a) => eq(a.provincia, prov) || eq(a.distrito, prov) || eq(a.zona, prov)) : [];
  if (r.length < 3) r = [...r, ...deProv.filter((a) => !r.includes(a))];
  if (!r.length && dep) r = l.filter((a) => eq(a.departamento, dep));
  const u = await ubicar({ ...input, direccion: input.referencia || input.direccion });
  if (u) r.forEach((a: any) => a.km = a.lat && a.lng ? distKm(u.lat, u.lng, a.lat, a.lng) : 9999);
  r.sort((a: any, b: any) => (a.km ?? 0) - (b.km ?? 0));
  const sh = r.filter((a) => a.courier === "shalom"), ol = r.filter((a) => a.courier === "olva");
  const sel = [...sh.slice(0, 6), ...ol.slice(0, 4)];
  for (const a of r) { if (sel.length >= 10) break; if (!sel.includes(a)) sel.push(a); }
  return sel.sort((a: any, b: any) => (a.km ?? 0) - (b.km ?? 0)).slice(0, 10);
}
async function obtenerAgencia(idONombre: string) {
  const id = String(idONombre ?? "").replace(/^ag_/, "").trim();
  const campos = "id, courier, nombre, direccion, distrito, provincia, imagen_url";
  if (/^(shalom|olva)-\d+$/i.test(id)) { const { data } = await sb.from("agencias").select(campos).eq("id", id.toLowerCase()).maybeSingle(); if (data) return data; }
  let q = id.replace(/^(shalom|olva)-/i, "").replace(/\(id [^)]*\)/i, "").trim();
  let courier: string | null = null;
  const m = q.match(/^(shalom|olva)\s+/i); if (m) { courier = m[1].toLowerCase(); q = q.slice(m[0].length); }
  if (!q) return null;
  let b = sb.from("agencias").select(campos).ilike("nombre", `%${q.replace(/[%_]/g, "")}%`).limit(1);
  if (courier) b = b.eq("courier", courier);
  const { data: l } = await b;
  return l?.[0] ?? null;
}
const tituloA = (s: string) => String(s ?? "").toLowerCase().replace(/(^|\s)\S/g, (m) => m.toUpperCase());

async function ejecutar(nombre: string, input: any, ctx: any) {
  if (nombre === "enviar_botones" && (!String(input?.texto ?? "").trim() || !(input?.botones ?? []).filter(Boolean).length)) return { ok: false, error: "Faltan el texto o los botones. Vuelve a usar enviar_botones con texto y botones completos." };
  if (nombre === "verificar_cobertura") return await verificarCobertura(input);
  if (nombre === "anotar_datos" && ctx.conv) { const n = await anotar(ctx.conv.id, input); return { ok: true, anotados: n, nota: "Anotado. Ahora responde al cliente." }; }
  if (ctx.simular) {
    if (nombre === "enviar_foto_producto") return { ok: true, simulacion: true, enviaria: `🖼️ Foto de ${input.producto}`, pie: input.texto, nota: "Foto enviada (prueba). Ahora escribe tu mensaje sin repetir el pie de foto." };
    if (nombre === "enviar_botones") return { ok: true, simulacion: true, enviaria: `${input.foto_producto ? "🖼️ Foto de " + input.foto_producto + " + " : ""}🔘 Botones: ${(input.botones ?? []).join(" | ")}`, pie: input.texto, nota: "Mensaje con botones enviado (prueba). No escribas otro texto en este turno." };
    if (nombre === "enviar_respuesta_rapida") { const r = (ctx.rapidas ?? []).find((x: any) => x.id === input.id); return { ok: true, simulacion: true, enviaria: `⚡ Respuesta lista: ${r?.nombre || r?.atajo || input.id}`, nota: "Enviada (prueba). Agrega solo una frase corta para seguir." }; }
    if (nombre === "enviar_archivo") return { ok: true, simulacion: true, despues: input.id === "confianza", enviaria: input.id === "confianza" ? "📎 Video de confianza (sale después del mensaje)" : `📎 Archivo ${input.id}`, nota: input.id === "confianza" ? "Saldrá después de tu mensaje (prueba)." : "Enviado (prueba)." };
    if (nombre === "elegir_entrega") { const t = ctx.tienda ?? {}; const ad = input.tipo === "domicilio" ? Number(t.adelanto_domicilio ?? 10) : Number(t.adelanto_provincia ?? 30); const tot = Number(ctx.pedidoPrueba?.total ?? 0); return { ok: true, simulacion: true, adelanto: ad, total: tot || "usa el total del pedido", saldo: tot ? tot - ad : "total menos adelanto", datos_pago: t.cuenta_pago }; }
    if (nombre === "mostrar_agencias") { const ag = await buscarAgencias(input); if (!ag.length) return { ok: false, error: "No hay agencias Shalom en esa zona. Pregunta otra ciudad cercana o pásalo a una asesora." }; return { ok: true, simulacion: true, enviaria: `📋 Lista de agencias: ${ag.map((a: any) => `${tituloLista(a)} (id ${a.id})`).join(", ")}`, pie: `🏪 Estas son las agencias más cercanas en ${tituloA(input.distrito || input.provincia)}. Elige la que te quede mejor 👇`, lista: ag.map((a: any) => ({ id: a.id, titulo: tituloLista(a), direccion: `${a.direccion ?? ""}${a.km && a.km < 9999 ? ` · a ${a.km.toFixed(1)} km` : ""}` })), agencias: ag.map((a: any) => ({ id: a.id, courier: a.courier, nombre: a.nombre, direccion: a.direccion })), nota: "Lista enviada (prueba). Espera que el cliente elija; no escribas otro texto en este turno." }; }
    if (nombre === "elegir_agencia") { const a = await obtenerAgencia(input.id); if (!a) return { ok: false, error: "Esa agencia no existe; vuelve a mostrar la lista." }; return { ok: true, simulacion: true, enviaria: `🖼️ Tarjeta de la agencia ${tituloLista(a)}`, pie: `✅ Listo, tu pedido llegará a la agencia *${a.courier === "olva" ? "Olva" : "Shalom"} ${nombreAg(a)}*`, imagen: a.imagen_url, agencia: { courier: a.courier, nombre: a.nombre, direccion: a.direccion }, nota: "Tarjeta enviada (prueba). Ahora sigue con el adelanto." }; }
    if (nombre === "pedir_ubicacion") return { ok: true, simulacion: true, enviaria: "📍 Botón: Enviar ubicación", pie: input.texto, ubicacion: true, nota: "Botón de ubicación enviado (prueba). No escribas otro texto en este turno." };
    if (nombre === "programar_recordatorio") return { ok: true, simulacion: true, enviaria: `⏰ Recordatorio en ${input.horas} h: ${input.motivo}`, nota: "Programado (prueba). Confírmale al cliente." };
    if (["registrar_pago", "crear_pedido", "confirmar_pedido", "elegir_entrega", "pasar_a_asesora"].includes(nombre) && ctx.conv) return { ok: true, simulacion: true, nota: `Esto es solo una SUGERENCIA para la asesora: no se registró nada (${nombre}). No digas al cliente que algo quedó registrado o confirmado; redacta la respuesta para que la asesora la revise.` };
    return { ok: true, simulacion: true, nota: `En la prueba no se guarda ni envía nada (${nombre}). Responde como si hubiera funcionado.` };
  }
  const conv = ctx.conv;
  if (nombre === "enviar_botones") {
    let medio = null;
    if (input.foto_producto) { const p = buscarProducto(ctx, input.foto_producto); if (p?.imagen_url) medio = { tipo: "imagen", url: p.imagen_url, nombre: p.nombre }; }
    await enviarBotones(conv, input.texto, input.botones ?? [], medio);
    return { ok: true, nota: "Mensaje con botones enviado. No escribas otro texto en este turno; espera que el cliente toque un botón." };
  }
  if (nombre === "enviar_foto_producto") {
    const p = buscarProducto(ctx, input.producto);
    if (!p?.imagen_url) return { ok: false, error: "Ese producto no tiene foto; sigue solo con texto." };
    const { data: ya } = await sb.from("mensajes").select("id").eq("conversacion_id", conv.id).eq("media_url", p.imagen_url).limit(1);
    if (ya?.length) return { ok: false, error: "Esa foto ya se envió en este chat; no la repitas." };
    await enviarMedio(conv, "imagen", p.imagen_url, input.texto, p.nombre);
    return { ok: true, nota: "Foto enviada con su pie. Ahora escribe tu mensaje sin repetir lo del pie de foto." };
  }
  if (nombre === "enviar_respuesta_rapida") {
    const r = (ctx.rapidas ?? []).find((x: any) => x.id === input.id);
    if (!r) return { ok: false, error: "Esa respuesta no existe" };
    await enviarArmado(conv, r);
    return { ok: true, nota: "Respuesta enviada. Agrega solo una frase corta para seguir la venta, sin repetir lo enviado." };
  }
  if (nombre === "crear_pedido") {
    const lima = LIMA.test(`${input.departamento} ${input.provincia}`);
    const t = ctx.tienda ?? {};
    const adelanto = lima ? 0 : (input.tipo_entrega === "domicilio" ? Number(t.adelanto_domicilio ?? 10) : Number(t.adelanto_provincia ?? 30));
    const datos = { contacto_id: conv.contacto_id, conversacion_id: conv.id, estado: lima ? "pendiente" : "por_adelantar", productos: input.productos, total: input.total, adelanto, metodo_pago: lima ? "contraentrega" : "adelanto", courier: input.tipo_entrega === "agencia" ? "shalom" : (lima ? "motorizado" : null), tipo_entrega: input.tipo_entrega, recibe: input.nombre_completo, celular: /^(fb|ig|tt):/.test(String(conv.contactos?.telefono ?? "")) ? ((await sb.from("conversaciones").select("borrador").eq("id", conv.id).single()).data?.borrador?.celular ?? null) : (conv.contactos?.telefono ?? null), departamento: input.departamento, provincia: input.provincia, distrito: input.distrito, direccion: input.direccion, referencia: input.referencia ?? null };
    const desde = new Date(Date.now() - 72 * 3600 * 1000).toISOString();
    const { data: abiertos } = await sb.from("pedidos").select("id, numero").eq("contacto_id", conv.contacto_id).in("estado", ["borrador", "pendiente", "por_adelantar", "por_validar"]).gte("created_at", desde).order("created_at", { ascending: false }).limit(1);
    let pedidoId: string, numero: string | null = null;
    if (abiertos?.length) { const { estado: _e, ...upd } = datos; const { error } = await sb.from("pedidos").update(upd).eq("id", abiertos[0].id); if (error) return { ok: false, error: error.message }; pedidoId = abiertos[0].id; numero = abiertos[0].numero; }
    else { const { data: ped, error } = await sb.from("pedidos").insert(datos).select("id, numero").single(); if (error) return { ok: false, error: error.message }; pedidoId = ped.id; numero = ped.numero; }
    await anotar(conv.id, { ...input, recibe: input.nombre_completo });
    await sb.from("contactos").update({ nombre: input.nombre_completo, ...(input.dni ? { dni: input.dni } : {}) }).eq("id", conv.contacto_id);
    await sb.from("conversaciones").update({ estado: lima ? "por_confirmar" : "por_adelantar", monto_en_juego: input.total, probabilidad: 90, motivo: "Pedido creado por la IA", etapa: "calificado", etapa_actualizada: new Date().toISOString() }).eq("id", conv.id);
    return { ok: true, pedido_id: pedidoId, numero, actualizado: !!abiertos?.length };
  }
  if (nombre === "confirmar_pedido") {
    const { data: ped } = await sb.from("pedidos").select("id, departamento, provincia, total").eq("contacto_id", conv.contacto_id).order("created_at", { ascending: false }).limit(1).maybeSingle();
    if (!ped) return { ok: false, error: "No hay pedido: pide los datos y usa crear_pedido." };
    const lima = LIMA.test(`${ped.departamento} ${ped.provincia}`);
    if (lima) await sb.from("pedidos").update({ estado: "confirmado", confirmado_at: new Date().toISOString(), nota: input.nota ?? null, conversacion_id: conv.id }).eq("id", ped.id);
    else await sb.from("pedidos").update({ estado: "por_adelantar", conversacion_id: conv.id }).eq("id", ped.id);
    await sb.from("conversaciones").update({ estado: lima ? "confirmado" : "por_adelantar", etapa: lima ? "venta" : "calificado", etapa_actualizada: new Date().toISOString(), probabilidad: lima ? 95 : 85 }).eq("id", conv.id);
    return { ok: true, lima, total: ped.total };
  }
  if (nombre === "elegir_entrega") {
    const { data: ped } = await sb.from("pedidos").select("id, total").eq("contacto_id", conv.contacto_id).order("created_at", { ascending: false }).limit(1).maybeSingle();
    if (!ped) return { ok: false, error: "No hay pedido todavía" };
    const t = ctx.tienda ?? {};
    const ad = input.tipo === "domicilio" ? Number(t.adelanto_domicilio ?? 10) : Number(t.adelanto_provincia ?? 30);
    await sb.from("pedidos").update({ tipo_entrega: input.tipo, adelanto: ad, metodo_pago: "adelanto", courier: input.tipo === "agencia" ? "shalom" : "aliclik", estado: "por_adelantar", conversacion_id: conv.id }).eq("id", ped.id);
    await anotar(conv.id, { tipo_entrega: input.tipo });
    return { ok: true, total: Number(ped.total), adelanto: ad, saldo: Number(ped.total) - ad, datos_pago: t.cuenta_pago };
  }
  if (nombre === "programar_recordatorio") {
    const h = Math.min(22, Math.max(0.5, Number(input.horas) || 12));
    await sb.from("conversaciones").update({ recordar_at: new Date(Date.now() + h * 3600e3).toISOString(), recordar_motivo: input.motivo }).eq("id", conv.id);
    await sb.from("mensajes").insert({ conversacion_id: conv.id, direccion: "interno", autor_tipo: "ia", tipo: "texto", texto: `⏰ Recordatorio programado en ${h} h: ${input.motivo}` });
    return { ok: true, nota: `Le escribirás en ${h} horas. Confírmale al cliente que le recuerdas.` };
  }
  if (nombre === "registrar_pago") {
    if (input.operacion) { const { data: rep } = await sb.from("pagos").select("id, conversacion_id").eq("operacion", String(input.operacion).trim()).limit(1); if (rep?.length && rep[0].conversacion_id !== conv.id) { await sb.from("mensajes").insert({ conversacion_id: conv.id, direccion: "interno", autor_tipo: "ia", tipo: "texto", texto: `⚠️ Comprobante REPETIDO: la operación ${input.operacion} ya se usó en otro pedido. Revisar.` }); await sb.from("conversaciones").update({ estado: "por_confirmar", motivo: "IA: comprobante repetido" }).eq("id", conv.id); return { ok: false, alerta: "Ese número de operación ya fue usado en otro pedido. Dile con amabilidad que ese comprobante ya fue registrado antes y que una asesora lo revisa. No lo confirmes." }; } }
    const { data: ped } = await sb.from("pedidos").select("id, adelanto, total, created_at").eq("contacto_id", conv.contacto_id).order("created_at", { ascending: false }).limit(1);
    if (!ped?.length) return { ok: false, error: "Aún no hay pedido: pide sus datos y crea el pedido primero." };
    const { data: yaHay } = await sb.from("pagos").select("id").eq("conversacion_id", conv.id).eq("monto", input.monto).gte("created_at", new Date(Date.now() - 2 * 3600 * 1000).toISOString()).limit(1);
    if (yaHay?.length) { const { data: mismo } = await sb.from("pagos").select("id").eq("conversacion_id", conv.id).eq("operacion", String(input.operacion ?? "")).limit(1); if (mismo?.length || !input.operacion) return { ok: true, ya_registrado: true, nota: "Ese pago ya estaba registrado. NO vuelvas a agradecer ni a confirmar el adelanto: responde solo lo que el cliente pregunte, en una línea." }; }
    // ---- verificación automática ----
    const motivos: string[] = [];
    const norm = (x: string) => String(x ?? "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();
    const [titular, ruc] = await Promise.all([ajuste("empresa_titular", "GRUPO FAST UNBOX PERU SAC"), ajuste("empresa_ruc", "")]);
    const dest = norm(input.destinatario ?? ""), clave = norm(titular).split(" ").filter((w) => w.length > 3 && !["peru", "s a c", "sac"].includes(w));
    // v33: también vale cualquier titular de las cuentas de pago de la tienda (Yape/Plin a nombre de personas) y los nombres recortados que muestra Yape ("Grupo F Peru S", "Diana Anchiraic")
    const cuentas = norm(ctx.tienda?.cuenta_pago ?? "") + " " + norm(await ajuste("titulares_pago", ""));
    const palabras = dest.split(" ").filter((w) => w.length >= 4);
    const enCuentas = palabras.length >= 2 && palabras.filter((w) => cuentas.split(" ").some((c) => c.startsWith(w) || w.startsWith(c) && c.length >= 4)).length >= 2;
    const destOk = (!!dest && (clave.filter((w) => dest.includes(w)).length >= Math.min(2, clave.length) || dest.includes("unbox") || /^grupo f\b/.test(dest) || enCuentas)) || (!!ruc && String(input.ruc ?? "").replace(/\D/g, "") === ruc.replace(/\D/g, ""));
    if (!input.destinatario && !input.ruc) motivos.push("no se ve a nombre de quién se pagó");
    else if (!destOk) motivos.push(`el pago salió a nombre de "${input.destinatario || input.ruc}" y no de ${titular}`);
    if (ruc && input.ruc && String(input.ruc).replace(/\D/g, "") !== ruc.replace(/\D/g, "")) motivos.push(`el RUC ${input.ruc} no es el de la empresa`);
    if (!input.operacion) motivos.push("no se ve el número de operación");
    let fechaPago: Date | null = null;
    if (input.fecha) {
      const f = new Date(`${input.fecha}T${/^\d{1,2}:\d{2}/.test(input.hora ?? "") ? String(input.hora).padStart(5, "0").slice(0, 5) : "12:00"}:00-05:00`);
      if (!isNaN(f.getTime())) fechaPago = f;
    }
    if (!fechaPago) motivos.push("no se ve la fecha del pago");
    else {
      const desde = new Date(new Date(ped[0].created_at).getTime() - 24 * 60 * 60 * 1000); // v33: muchos pagan antes de que se cree el pedido
      if (fechaPago.getTime() > Date.now() + 15 * 60 * 1000) motivos.push("la fecha u hora del comprobante es posterior a este momento");
      else if (fechaPago < desde) motivos.push(`el comprobante es del ${fechaPago.toLocaleString("es-PE", { timeZone: "America/Lima", dateStyle: "short", timeStyle: "short" })}, antes de que hiciera su pedido`);
    }
    const esperado = Number(ped[0].adelanto ?? 0);
    if (esperado > 0 && Number(input.monto) + 0.01 < esperado) motivos.push(`pagó S/${input.monto} y el adelanto es S/${esperado}`);
    // v33: el "código de seguridad" de Yape y los datos normales de la captura NO son señales raras
    const obs = String(input.observaciones ?? "").trim();
    if (obs && !/c[oó]digo de seguridad|^(sin observaciones|ninguna|ninguno|no)\.?$/i.test(obs)) motivos.push(`la imagen se ve rara: ${obs}`);
    const verificado = motivos.length === 0;
    const ultimaImg = [...(ctx.hist ?? [])].reverse().find((h: any) => h.rol === "cliente" && h.imagen)?.imagen ?? null;
    await sb.from("pagos").insert({ pedido_id: ped[0].id, conversacion_id: conv.id, monto: input.monto, metodo: input.metodo, operacion: input.operacion ? String(input.operacion).trim() : null, validado: false, fecha_pago: fechaPago?.toISOString() ?? null, destinatario: input.destinatario ?? input.ruc ?? null, verificacion: verificado ? "ok" : "revisar", motivo: motivos.join("; ") || null, comprobante_url: ultimaImg });
    await sb.from("conversaciones").update({ estado: "por_confirmar", motivo: verificado ? "✅ Adelanto verificado por IA: confirmar" : "⚠️ Comprobante por revisar", etapa: "calificado", recordar_at: null }).eq("id", conv.id);
    await sb.from("mensajes").insert({ conversacion_id: conv.id, direccion: "interno", autor_tipo: "ia", tipo: "texto", texto: verificado ? `✅ Comprobante verificado por IA: S/${input.monto} por ${input.metodo}, op. ${input.operacion}, ${input.destinatario ?? ""} (${input.fecha ?? ""} ${input.hora ?? ""}). Falta que una asesora lo vea en la cuenta.` : `⚠️ Comprobante POR REVISAR: ${motivos.join("; ")}. Datos leídos: S/${input.monto} · ${input.metodo} · op. ${input.operacion ?? "-"} · ${input.destinatario ?? "-"} · ${input.fecha ?? "-"} ${input.hora ?? ""}` });
    if (verificado) return { ok: true, verificado: true, nota: "Comprobante verificado (a nombre de la empresa, monto, fecha y operación correctos). Agradécele, dile que su adelanto fue recibido y que su pedido ya queda en proceso de envío; una asesora le confirma en breve. Sigue atendiendo." };
    return { ok: true, verificado: false, problemas: motivos, nota: `El comprobante tiene observaciones: ${motivos.join("; ")}. Explícale con amabilidad SOLO lo que corresponda (por ejemplo que el pago debe ir a nombre de ${titular}, o que mande la captura completa con fecha y número de operación, o que es de una fecha anterior). No lo acuses de nada. Dile que una asesora lo revisa.` };
  }
  if (nombre === "consultar_pedidos") {
    const [{ data }, erp] = await Promise.all([
      sb.from("pedidos").select("numero, estado, total, adelanto, productos, departamento, provincia, courier, tipo_entrega, agencia_nombre, agencia_direccion, created_at").eq("contacto_id", conv.contacto_id).order("created_at", { ascending: false }).limit(5),
      pedidosERP(conv.contactos?.telefono, input?.numero),
    ]);
    return { pedidos_unbox_system: erp, pedidos_del_chat: data ?? [], nota: erp.length ? "Usa pedidos_unbox_system: es la información oficial y actualizada. La clave de recojo NUNCA la des tú: la da cobranza cuando el cliente paga el saldo." : "No hay pedidos en Unbox System con ese celular ni ese número. Pide al cliente el número de pedido o el celular con el que compró y vuelve a buscar; si aun así no aparece, pásalo a una asesora." };
  }
  if (nombre === "enviar_archivo") {
    let medio: any = null;
    if (input.id === "confianza") { if (ctx.tienda?.video_confianza_url) medio = { tipo: "video", url: ctx.tienda.video_confianza_url, nombre: "video_confianza.mp4" }; }
    else { const { data } = await sb.from("producto_medios").select("tipo, url, nombre").eq("id", input.id).eq("activo", true).maybeSingle(); medio = data; }
    if (!medio) return { ok: false, error: "Ese archivo no existe en la galería" };
    if (input.id === "confianza") { ctx.despues = [...(ctx.despues ?? []), medio]; return { ok: true, nota: "El video de confianza saldrá justo después de tu mensaje." }; }
    await enviarMedio(conv, medio.tipo, medio.url, input.texto, medio.nombre);
    return { ok: true, nota: "Archivo enviado. No lo repitas." };
  }
  if (nombre === "enviar_catalogo") {
    const prods = await productosCatalogo(ctx.estilo);
    if (!prods.length) return { ok: false, error: "No hay productos activos para el bot" };
    const texto = input.texto || "Estos son los que más nos piden 👇";
    const waId = await enviarWA(conv.contactos.telefono, { type: "interactive", interactive: { type: "list", body: { text: texto }, action: { button: "Ver productos", sections: [{ title: "Productos", rows: prods.map((p) => ({ id: "prod_" + p.id, title: String(p.nombre).slice(0, 24), description: `S/ ${p.precio}` })) }] } } });
    await guardarSaliente(conv, { tipo: "texto", texto: `${texto}\n[Lista: ${prods.map((p) => p.nombre).join(", ")}]`, wa_message_id: waId });
    return { ok: true, nota: "Lista enviada. Espera a que el cliente elija." };
  }
  if (nombre === "mostrar_agencias") {
    const ag = await buscarAgencias(input);
    if (!ag.length) return { ok: false, error: "No hay agencias Shalom en esa zona. Pregunta otra ciudad cercana o pásalo a una asesora." };
    const texto = `🏪 Estas son las agencias *Shalom* y *Olva* más cercanas en ${tituloA(input.distrito || input.provincia)}.\n\nToca *Ver agencias* y elige la que te quede mejor 👇`;
    const rows = ag.map((a: any) => ({ id: "ag_" + a.id, title: tituloLista(a), description: `${a.km && a.km < 9999 ? `${a.km.toFixed(1)} km · ` : ""}${a.direccion ?? ""}`.slice(0, 72) }));
    const waId = await enviarWA(conv.contactos.telefono, { type: "interactive", interactive: { type: "list", body: { text: texto }, action: { button: "Ver agencias", sections: [{ title: "Agencias cercanas", rows }] } } });
    await guardarSaliente(conv, { tipo: "texto", texto: `${texto}\n[Lista de agencias: ${ag.map((a: any) => `${tituloLista(a)} (id ${a.id})`).join(", ")}]`, wa_message_id: waId });
    return { ok: true, agencias: ag.map((a: any) => ({ id: a.id, courier: a.courier, nombre: a.nombre, direccion: a.direccion })), nota: "Lista enviada. Espera que el cliente elija. Cuando responda con el nombre de una agencia, usa elegir_agencia con su id." };
  }
  if (nombre === "elegir_agencia") {
    const a = await obtenerAgencia(input.id);
    if (!a) return { ok: false, error: "Esa agencia no existe; vuelve a mostrar la lista." };
    const { data: ped } = await sb.from("pedidos").select("id").eq("contacto_id", conv.contacto_id).order("created_at", { ascending: false }).limit(1).maybeSingle();
    const cour = a.courier === "olva" ? "Olva" : "Shalom";
    if (ped) await sb.from("pedidos").update({ agencia_id: a.id, agencia_nombre: `${cour} ${nombreAg(a)}`, agencia_direccion: a.direccion, courier: a.courier, tipo_entrega: "agencia" }).eq("id", ped.id);
    await anotar(conv.id, { tipo_entrega: "agencia", referencia: `Agencia ${cour} ${nombreAg(a)}: ${a.direccion}` });
    if (a.imagen_url) await enviarMedio(conv, "imagen", a.imagen_url, `✅ Listo, tu pedido llegará a la agencia *${cour} ${nombreAg(a)}*`, `agencia_${a.id}.jpg`);
    return { ok: true, agencia: { nombre: a.nombre, direccion: a.direccion }, nota: "Agencia guardada y tarjeta enviada. Ahora sigue con el adelanto (PASO 4) sin repetir la dirección completa." };
  }
  if (nombre === "pedir_ubicacion") {
    const texto = String(input.texto || "📍 Toca el botón *Enviar ubicación* y luego *Enviar* para que el motorizado llegue sin perderse 🙌").slice(0, 1024);
    const waId = await enviarWA(conv.contactos.telefono, { type: "interactive", interactive: { type: "location_request_message", body: { text: texto }, action: { name: "send_location" } } });
    await guardarSaliente(conv, { tipo: "texto", texto: `${texto}\n[Botón: Enviar ubicación]`, wa_message_id: waId });
    return { ok: true, nota: "Botón de ubicación enviado. No escribas otro texto en este turno; espera la ubicación del cliente." };
  }
  if (nombre === "calificar_cliente") {
    await sb.from("conversaciones").update({ etapa: input.etapa, etapa_motivo: input.motivo, etapa_actualizada: new Date().toISOString(), probabilidad: ({ frio: 30, tibio: 55, caliente: 80, calificado: 90, perdido: 10 } as any)[input.etapa] }).eq("id", conv.id);
    return { ok: true };
  }
  if (nombre === "pasar_a_asesora") {
    const tipo = input.tipo === "pide_humano" ? "humano" : (input.tipo || "humano");
    input.motivo = String(input.motivo || input.resumen || ({ humano: "El cliente pidió hablar con una asesora", pago: "Tema de pago por revisar", reclamo: "Reclamo del cliente", molesto: "Cliente molesto", salud: "Consulta de salud" } as any)[tipo] || "Necesita atención de una asesora");
    input.resumen = String(input.resumen || input.motivo);
    const reglas = { ...PASAR_DEF, ...(ctx.estilo?.pasar ?? {}) };
    const tomaHumano = reglas[tipo] === "pasar";
    const cambios: any = { resumen_ia: input.resumen, motivo: "IA: " + input.motivo, probabilidad: 75 };
    if (tomaHumano) cambios.modo_ia = "copiloto";
    cambios.alerta_asesora = new Date().toISOString(); cambios.alerta_texto = String(input.motivo).slice(0, 200); // suena en el CRM de la asesora
    await sb.from("conversaciones").update(cambios).eq("id", conv.id);
    if (tipo === "arrepentido") {
      const { data: ped } = await sb.from("pedidos").select("id").eq("contacto_id", conv.contacto_id).in("estado", VENTA).neq("estado", "entregado").order("created_at", { ascending: false }).limit(1);
      if (ped?.length) await sb.from("pedidos").update({ alerta: `Cliente quiere anular: ${input.motivo}` }).eq("id", ped[0].id);
    }
    await sb.from("mensajes").insert({ conversacion_id: conv.id, direccion: "interno", autor_tipo: "ia", tipo: "texto", texto: `🤖 ${tomaHumano ? "Pasado a asesora" : tipo === "arrepentido" ? "⚠ Quiere anular" : "Aviso a asesora"}: ${input.motivo}. Resumen: ${input.resumen}` });
    if (tomaHumano) {
      const nom = String(conv.contactos?.nombre || "").trim().split(/\s+/)[0] || "";
      const t = MSG_PASE(nom ? nom[0].toUpperCase() + nom.slice(1).toLowerCase() : "");
      // v33: el aviso fijo se manda UNA sola vez cada 12 h (antes se repetía y los clientes reclamaban "siempre el mismo mensaje")
      const { data: yaAviso } = await sb.from("mensajes").select("id").eq("conversacion_id", conv.id).eq("direccion", "saliente").like("texto", "%Una asesora se comunica contigo%").gte("created_at", new Date(Date.now() - 12 * 3600e3).toISOString()).limit(1);
      if (!yaAviso?.length) { try { const waId = await enviarWA(conv.contactos.telefono, { type: "text", text: { body: t } }); await guardarSaliente(conv, { tipo: "texto", texto: t, wa_message_id: waId }); } catch (e) { console.error("pase", e); } }
      ctx.pasado = true;
    }
    return tomaHumano ? { ok: true, nota: "Ya se le avisó al cliente que una asesora lo contacta de inmediato. NO escribas ningún texto más en este turno: termina aquí sin responder." } : { ok: true, nota: "Aviso enviado. Tú sigues atendiendo: no te despidas." };
  }
  return { ok: false, error: "Herramienta desconocida" };
}

async function contexto(ctx: any) {
  const [instr, polit, rapido, cierre, estiloRaw] = await Promise.all([ajuste("agente_instrucciones"), ajuste("agente_politicas"), ajuste("agente_modelo_rapido", "claude-haiku-5-5"), ajuste("agente_modelo_cierre", "claude-sonnet-5-5"), ajuste("agente_estilo", "{}")]);
  let estilo: any = {}; try { estilo = JSON.parse(estiloRaw); } catch { /* */ }
  if (ctx.estiloPrueba) estilo = { ...estilo, ...ctx.estiloPrueba };
  ctx.estilo = estilo;
  const [{ data: prods }, { data: medios }, { data: lecciones }, { data: tienda }, { data: rapidas }] = await Promise.all([
    sb.from("productos").select("id, nombre, precio, precio_antes, combos, para_que_sirve, ingredientes, modo_uso, info_extra, preguntas, imagen_url").eq("activo", true).eq("vende_ia", true),
    sb.from("producto_medios").select("id, producto_id, tipo, nombre, descripcion").eq("activo", true).order("orden"),
    sb.from("ia_lecciones").select("texto, ejemplo_cliente, respuesta_mala, respuesta_buena").eq("activo", true).order("created_at").limit(60),
    sb.from("tienda").select("*").eq("id", 1).maybeSingle(),
    sb.from("respuestas_rapidas").select("id, atajo, nombre, texto, pasos, botones, media_url, media_tipo, media_nombre").order("orden").limit(80),
  ]);
  ctx.tienda = tienda; ctx.productos = prods ?? []; ctx.rapidas = rapidas ?? [];
  const catalogo = (prods ?? []).map((p) => {
    const pre = ((p.preguntas as any[]) ?? []).filter((q) => q?.pregunta).map((q) => `P: ${q.pregunta} R: ${q.respuesta}`).join(" | ");
    const med = (medios ?? []).filter((m) => m.producto_id === p.id).map((m) => `[${m.id}] ${m.tipo}${m.descripcion ? ": " + m.descripcion : m.nombre ? ": " + m.nombre : ""}`).join("; ");
    return `- ${p.nombre}${p.imagen_url ? " (tiene foto)" : ""}: S/${p.precio}${p.precio_antes ? ` (antes S/${p.precio_antes})` : ""}${(p.combos as any[])?.length ? ` · combos: ${(p.combos as any[]).map((c) => `${c.unidades} x S/${c.precio}`).join(", ")}` : " · sin combos (no ofrezcas combos)"}${p.para_que_sirve ? ` · sirve para: ${p.para_que_sirve}` : ""}${p.ingredientes ? ` · ingredientes: ${p.ingredientes}` : ""}${p.modo_uso ? ` · uso: ${p.modo_uso}` : ""}${p.info_extra ? `\n  Ficha: ${String(p.info_extra).replace(/\n/g, " ")}` : ""}${pre ? `\n  Preguntas frecuentes: ${pre}` : ""}${med ? `\n  GALERÍA (enviar_archivo con el id): ${med}` : ""}`;
  }).join("\n");
  const generales = (medios ?? []).filter((m) => !m.producto_id).map((m) => `[${m.id}] ${m.tipo}: ${m.descripcion ?? m.nombre ?? ""}`).join("; ");
  const rr = (rapidas ?? []).map((r) => { const ps = (r.pasos as any[])?.length ? r.pasos : [{ tipo: r.media_tipo || "texto", texto: r.texto }]; const txt = ps.map((p: any) => p.tipo === "texto" ? String(p.texto ?? "").slice(0, 140) : `[${p.tipo}${p.texto ? ": " + String(p.texto).slice(0, 80) : ""}]`).join(" + "); return `- id ${r.id} · "${r.nombre || r.atajo}": ${txt.replace(/\n/g, " ")}${(r.botones as any[])?.length ? ` [botones: ${(r.botones as any[]).join(" | ")}]` : ""}`; }).join("\n");
  const lec = (lecciones ?? []).map((l) => `- ${l.texto}${l.ejemplo_cliente ? ` (Cliente: "${l.ejemplo_cliente}"${l.respuesta_mala ? ` · NO respondas: "${l.respuesta_mala}"` : ""}${l.respuesta_buena ? ` · Mejor: "${l.respuesta_buena}"` : ""})` : ""}`).join("\n");
  let extra = `\n\nESTILO Y REGLAS DE LA TIENDA:\n${reglasEstilo(estilo)}`;
  extra += `\n\nENTREGAS:\n- Lima y Callao: ${tienda?.lima_modo || "contraentrega, pagan al recibir"}.\n- Provincia A DOMICILIO contraentrega con Aliclik (adelanto S/${tienda?.adelanto_domicilio ?? 10}): solo donde el mapa oficial lo cubre. Verifícalo SIEMPRE con verificar_cobertura antes de ofrecer domicilio (ciudades con zonas: ${tienda?.zonas_domicilio || "ninguna"}). Si hay cobertura, el cliente elige con enviar_botones ["A domicilio", "En agencia"]. Si eligió domicilio, confirma su zona con su ubicación (pedir_ubicacion + verificar_cobertura con lat/lng) antes de pedir el adelanto. Al cliente nunca le nombres Aliclik: es "nuestro courier".\n- Provincia en AGENCIA Shalom u Olva (adelanto S/${tienda?.adelanto_provincia ?? 30}). El adelanto se descuenta del total.\n- Para recojo en agencia: usa mostrar_agencias (las agencias Shalom y Olva más cercanas) y, cuando elija, elegir_agencia (le llega la tarjeta con la dirección). Nunca inventes agencias.\nDATOS DE PAGO:\n${tienda?.cuenta_pago || "(pídelos a una asesora)"}`;
  if (tienda?.info_general) extra += `\n\nINFORMACIÓN GENERAL DE LA TIENDA:\n${tienda.info_general}`;
  if (tienda?.video_confianza_url) extra += `\nVideo de confianza disponible (enviar_archivo id "confianza").`;
  if (generales) extra += `\nARCHIVOS GENERALES: ${generales}`;
  if (rr) extra += `\n\nRESPUESTAS LISTAS DEL EQUIPO (enviar_respuesta_rapida con el id):\n${rr}`;
  if (lec) extra += `\n\nLECCIONES DEL EQUIPO (obligatorias, tienen prioridad):\n${lec}`;
  const fijo = `${instr}${REGLAS_FIJAS}\n\nPOLÍTICAS:\n${polit}\n\nCATÁLOGO (únicos precios válidos):\n${catalogo}${extra}`;
  const web = (ctx.hist ?? []).some((h: any) => h.rol === "cliente" && WEB.test(h.texto ?? "")) ? flujoWeb({ ...(tienda ?? {}), __asesora: estilo.nombre }) : "";
  extra = "";
  ctx.yaCompro = false;
  if (ctx.pedidoPrueba) {
    extra += `\n\nPEDIDOS DEL CLIENTE: ${JSON.stringify([ctx.pedidoPrueba])}`;
    ctx.yaCompro = VENTA.includes(ctx.pedidoPrueba.estado);
  } else if (ctx.conv) {
    const [{ data: pa }, { data: cv }] = await Promise.all([
      sb.from("pedidos").select("numero, origen, estado, total, adelanto, productos, departamento, provincia, distrito, direccion, referencia, courier, tipo_entrega, agencia_nombre, created_at").eq("contacto_id", ctx.conv.contacto_id).order("created_at", { ascending: false }).limit(3),
      sb.from("conversaciones").select("borrador").eq("id", ctx.conv.id).single(),
    ]);
    if (pa?.length) {
      extra += `\n\nPEDIDOS DEL CLIENTE (el primero es el más reciente; no crees otro si ya hay uno abierto): ${JSON.stringify(pa)}`;
      ctx.yaCompro = pa.some((p) => VENTA.includes(p.estado));
    }
    try {
      const erp = (await pedidosERP(ctx.conv.contactos?.telefono)).filter((x) => Date.now() - Date.parse(x.creado) < 75 * 864e5);
      if (erp.length) {
        extra += `\n\nPEDIDOS EN UNBOX SYSTEM (fuente oficial, ya los buscaste por su celular; el primero es el más reciente): ${JSON.stringify(erp)}\nSi el cliente pregunta por su pedido, usa ESTOS datos. Nunca digas que no encuentras su pedido si está aquí. La clave de recojo no la das tú.`;
        if (erp.some((x) => !/cancel|anul|entregado/i.test(x.estado))) ctx.yaCompro = true; // pedido en curso (no si ya se entregó: ahí puede volver a comprar)
      }
    } catch (e) { console.error("erp", e); }
    if (cv?.borrador && Object.keys(cv.borrador).length) extra += `\nDATOS YA ANOTADOS EN LA FICHA (no los vuelvas a pedir): ${JSON.stringify(cv.borrador)}`;
    // v33: pedidos que la tienda mencionó en el chat (cobranza, avisos) y casos de cobranza abiertos de este celular
    try {
      const nums = [...new Set((ctx.hist ?? []).filter((h: any) => h.rol !== "cliente").flatMap((h: any) => [...String(h.texto ?? "").matchAll(/(?:pedido|orden de compra)\s*(?:N\.?\s*[ºo°]\s*|#\s*)?(\d{5,6})\b|#(\d{5,6})\b/gi)].map((m) => m[1] || m[2])))].slice(-3);
      const vistos: any[] = [];
      for (const n of nums) for (const x of await pedidosERP(ctx.conv.contactos?.telefono, n)) if (String(x.numero) === String(n)) vistos.push(x);
      if (vistos.length) extra += `\n\nPEDIDOS MENCIONADOS EN ESTE CHAT (son de este cliente; úsalos si pregunta por su pedido): ${JSON.stringify(vistos)}`;
      const t9 = String(ctx.conv.contactos?.telefono ?? "").replace(/\D/g, "").slice(-9);
      if (t9.length === 9) {
        const { data: cob } = await sb.from("cobranza_casos").select("numero, saldo, pagado_cobranza, descuento, estado_envio, courier, agencia_nombre, llego_agencia_at, promesa_fecha, etapa").like("celular", "%" + t9).not("estado_envio", "in", "(entregado,devuelto,anulado)").neq("etapa", "cobrado").limit(3);
        if (cob?.length) extra += `\nCOBRANZA PENDIENTE DE ESTE CLIENTE (saldo a pagar al recoger; la clave de recojo NO la das tú, la envía cobranza cuando paga): ${JSON.stringify(cob.map((c: any) => ({ ...c, falta_pagar: Math.max(0, Number(c.saldo || 0) - Number(c.pagado_cobranza || 0) - Number(c.descuento || 0)) })))}`;
      }
    } catch (e) { console.error("ctx33", e); }
    if (!/^(fb|ig|tt):/.test(String(ctx.conv.contactos?.telefono ?? ""))) extra += `\nCELULAR DEL CLIENTE (es el número de este WhatsApp, ya lo tienes, no lo pidas): ${String(ctx.conv.contactos?.telefono ?? "").replace(/^51/, "")}`;
    const { data: env } = await sb.from("mensajes").select("media_url").eq("conversacion_id", ctx.conv.id).eq("direccion", "saliente").not("media_url", "is", null).limit(30);
    if (env?.length) extra += `\nArchivos ya enviados en esta conversación: ${env.length}.`;
  }
  if (/^tt:/.test(String(ctx.conv?.contactos?.telefono ?? ""))) extra += `\n\nCANAL: este cliente escribe por TikTok, NO por WhatsApp, así que NO tienes su número de celular. Antes de registrar el pedido pídele su número de celular (9 dígitos) y anótalo con anotar_datos (campo celular). En TikTok solo salen texto e imágenes (JPG o PNG): los botones llegan como opciones numeradas y los videos, audios o PDF no llegan, así que no los ofrezcas.`;
  else if (/^(fb|ig):/.test(String(ctx.conv?.contactos?.telefono ?? ""))) extra += `\n\nCANAL: este cliente escribe por ${String(ctx.conv.contactos.telefono).startsWith("ig:") ? "Instagram" : "Facebook Messenger"}, NO por WhatsApp, así que NO tienes su número de celular. Antes de registrar el pedido pídele su número de celular (9 dígitos) y anótalo con anotar_datos (campo celular). Los botones salen como respuestas rápidas.`;
  if (ctx.yaCompro) extra += `\n\nMODO CONSULTAS: este cliente YA COMPRÓ (pedido confirmado). Cuida esa venta: responde sus dudas sobre cuándo llega, qué incluye, cuánto paga y cómo se usa (usa consultar_pedidos). No le vendas productos nuevos salvo que él lo pida.`;
  const cliente = ctx.cliente ? `\n\nDATOS YA CONOCIDOS DEL CLIENTE: ${JSON.stringify(ctx.cliente)}` : "";
  const variable = `${extra}${cliente}\n\nHoy es ${new Date().toLocaleDateString("es-PE", { timeZone: "America/Lima" })}, hora Lima ${new Date().toLocaleTimeString("es-PE", { timeZone: "America/Lima", hour: "2-digit", minute: "2-digit" })}.`;
  const system: any[] = [{ type: "text", text: fijo, cache_control: { type: "ephemeral" } }];
  if (web) system.push({ type: "text", text: web, cache_control: { type: "ephemeral" } });
  system.push({ type: "text", text: variable.trim() || "." });
  return { system, rapido, cierre };
}

function armarMensajes(historial: any[]) {
  const messages: any[] = [];
  for (const m of historial.slice(-24)) {
    const role = m.rol === "cliente" ? "user" : "assistant";
    const bloques: any[] = [];
    if (m.imagen && role === "user") bloques.push({ type: "image", source: { type: "url", url: m.imagen } });
    bloques.push({ type: "text", text: m.texto && m.texto !== "(sin respuesta)" ? m.texto : "(sin texto)" });
    const last = messages[messages.length - 1];
    if (last && last.role === role) last.content.push(...bloques); else messages.push({ role, content: bloques });
  }
  if (!messages.length || messages[0].role !== "user") messages.unshift({ role: "user", content: [{ type: "text", text: "(el cliente inició la conversación)" }] });
  return messages;
}

// Pedidos reales del cliente en Unbox System (espejo erp_pedidos, se sincroniza cada 30 s). Nunca incluye la clave de recojo.
async function pedidosERP(telefono: string, numero?: string) {
  const d = String(telefono ?? "").replace(/\D/g, "").slice(-9);
  const cols = "numero, estado, total, adelanto, productos_resumen, forma_entrega, courier, agencia, departamento, provincia, distrito, estado_courier, guia_hito, guia_numero, creado, enviado_en, entregado_en";
  const out: any[] = [];
  if (numero) { const { data } = await sb.from("erp_pedidos").select(cols + ", cliente_nombre").eq("numero", String(numero).replace(/^#/, "").trim()).limit(1); if (data?.length) out.push({ ...data[0], es_de_este_celular: false }); }
  if (d.length === 9) { const { data } = await sb.from("erp_pedidos").select(cols).like("cliente_telefono", "%" + d).order("creado", { ascending: false }).limit(5); for (const x of data ?? []) { const i = out.findIndex((o) => o.numero === x.numero); if (i >= 0) out[i] = { ...out[i], ...x, es_de_este_celular: true }; else out.push({ ...x, es_de_este_celular: true }); } }
  return out.map((x) => ({ ...x, saldo: Math.max(0, Number(x.total || 0) - Number(x.adelanto || 0)) }));
}

async function pensar(historial: any[], ctx: any) {
  ctx.hist = historial;
  const { system, rapido, cierre } = await contexto(ctx);
  const messages = armarMensajes(historial);
  if (messages[messages.length - 1].role !== "user") return { respuesta: "", acciones: [], modelo: null };
  const ultimo = historial.filter((h) => h.rol === "cliente").slice(-1)[0];
  const modelo = ultimo?.imagen ? cierre : rapido; // Haiku para todo; Sonnet solo para leer imágenes (comprobantes)
  USO_CTX = ctx;
  const acciones: any[] = [];
  for (let i = 0; i < 7; i++) {
    const d = await claude(modelo, system, messages);
    const usos = (d.content ?? []).filter((b: any) => b.type === "tool_use");
    const texto = (d.content ?? []).filter((b: any) => b.type === "text").map((b: any) => b.text).join("\n").trim();
    if (!usos.length) {
      const yaMostro = acciones.some((a) => VISIBLES.includes(a.herramienta) && a.salida?.ok);
      if (!texto && !yaMostro && i < 6) { messages.push({ role: "assistant", content: d.content?.length ? d.content : [{ type: "text", text: "..." }] }); messages.push({ role: "user", content: [{ type: "text", text: "[INSTRUCCIÓN INTERNA] Escribe ahora tu mensaje para el cliente siguiendo el formato. No uses herramientas." }] }); continue; }
      const INTER = ["enviar_botones", "mostrar_agencias", "pedir_ubicacion"];
      const conBotones = acciones.some((a) => INTER.includes(a.herramienta) && a.salida?.ok) && !acciones.some((a, j) => j > acciones.findLastIndex((x) => INTER.includes(x.herramienta)) && a.herramienta === "elegir_agencia");
      return { respuesta: conBotones ? "" : texto, acciones, modelo, ya_compro: ctx.yaCompro };
    }
    messages.push({ role: "assistant", content: d.content });
    const resultados = [];
    for (const u of usos) {
      let salida: any;
      const repetida = ["mostrar_agencias", "enviar_botones", "enviar_catalogo", "pedir_ubicacion"].includes(u.name) && acciones.some((a) => a.herramienta === u.name && a.salida?.ok);
      if (repetida) salida = { ok: true, nota: "Eso ya se envió en este turno; no lo repitas. Espera la respuesta del cliente." };
      else try { salida = await ejecutar(u.name, u.input, ctx); } catch (e) { salida = { ok: false, error: String((e as Error).message ?? e) }; }
      acciones.push({ herramienta: u.name, entrada: u.input, salida });
      if (ctx.conv && (!ctx.simular || u.name === "anotar_datos")) await sb.from("ia_registro").insert({ conversacion_id: ctx.conv.id, modelo, herramienta: u.name, entrada: u.input, salida });
      resultados.push({ type: "tool_result", tool_use_id: u.id, content: JSON.stringify(salida) });
    }
    if (ctx.pasado) return { respuesta: "", acciones, modelo, ya_compro: ctx.yaCompro }; // pasó a asesora: el aviso fijo ya salió, el bot se calla
    messages.push({ role: "user", content: resultados });
  }
  return { respuesta: "", acciones, modelo };
}

async function historialDe(convId: string) {
  const { data: msgs } = await sb.from("mensajes").select("id, direccion, autor_tipo, texto, tipo, media_url, created_at").eq("conversacion_id", convId).neq("direccion", "interno").order("id", { ascending: false }).limit(24);
  const lista = (msgs ?? []).reverse();
  // v33: solo se le muestran las fotos RECIENTES (últimas 3 h); antes leía comprobantes viejos y "registraba" pagos que el cliente no acababa de mandar
  const ultimasImgs = lista.filter((m) => m.direccion === "entrante" && m.tipo === "imagen" && m.media_url && Date.now() - Date.parse(m.created_at) < 3 * 3600e3).slice(-2).map((m) => m.id);
  return lista.map((m) => {
    const entrante = m.direccion === "entrante";
    let texto = m.texto ?? `[${m.tipo}]`;
    if (entrante && m.tipo === "imagen") texto = `[El cliente envió una imagen${m.texto && m.texto !== "[Imagen]" ? " con el texto: " + m.texto : ""}]`;
    if (entrante && m.tipo === "audio") texto = "[El cliente envió un audio que no puedes escuchar]";
    if (!entrante && m.media_url) texto = `[Enviaste un archivo: ${m.tipo}] ${m.texto ?? ""}`;
    return { rol: entrante ? "cliente" : "ia", texto, imagen: entrante && ultimasImgs.includes(m.id) ? m.media_url : null };
  });
}

async function extraerDatos(convId: string) {
  const { data: msgs } = await sb.from("mensajes").select("direccion, texto").eq("conversacion_id", convId).neq("direccion", "interno").order("id", { ascending: false }).limit(60);
  const chat = (msgs ?? []).reverse().map((m) => `${m.direccion === "entrante" ? "CLIENTE" : "TIENDA"}: ${m.texto ?? ""}`).join("\n");
  const { data: prods } = await sb.from("productos").select("nombre, precio, combos").eq("activo", true);
  const system = `Extraes los datos de envío de un chat de ventas de una tienda en Perú. Responde SOLO un JSON con estas claves (omite las que el cliente no dijo): recibe (nombre completo de quien recibe), dni, celular, departamento, provincia, distrito, direccion, referencia, tipo_entrega ("domicilio" o "agencia"), productos (lista de {nombre, cantidad, precio_total} usando los nombres y precios del catálogo). Si el cliente corrigió un dato, usa el último. Departamento y provincia en formato oficial del Perú. Catálogo: ${JSON.stringify(prods ?? [])}`;
  USO_CTX = { conv: { id: convId }, tipo: "extraer" };
  const d = await claude(await ajuste("agente_modelo_rapido", "claude-haiku-5-5"), system, [{ role: "user", content: [{ type: "text", text: chat || "(sin mensajes)" }] }], false);
  const t = (d.content ?? []).filter((x: any) => x.type === "text").map((x: any) => x.text).join("");
  let obj: any = {}; try { obj = JSON.parse((t.match(/\{[\s\S]*\}/) ?? ["{}"])[0]); } catch { /* */ }
  const n = await anotar(convId, obj);
  return { ok: true, campos: n, datos: obj };
}

async function enviarTexto(conv: any, texto: string, dividir: boolean) {
  const partes = dividir ? texto.split(/\n\s*\n/).map((x) => x.trim()).filter(Boolean) : [texto];
  const grupos = partes.length > 3 ? [partes[0], partes.slice(1, -1).join("\n\n"), partes[partes.length - 1]] : partes;
  for (let i = 0; i < grupos.length; i++) {
    if (i > 0) {
      await new Promise((r) => setTimeout(r, 2500));
      const { data: nuevo } = await sb.from("mensajes").select("id").eq("conversacion_id", conv.id).eq("direccion", "entrante").gt("created_at", new Date(Date.now() - 2600).toISOString()).limit(1);
      if (nuevo?.length) break;
    }
    const waId = await enviarWA(conv.contactos.telefono, { type: "text", text: { body: grupos[i] } });
    await guardarSaliente(conv, { tipo: "texto", texto: grupos[i], wa_message_id: waId });
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const token = (req.headers.get("authorization") ?? "").replace("Bearer ", "");
  let permitido = token === SERVICE;
  if (!permitido && token) {
    const { data } = await sb.auth.getUser(token);
    if (data.user) { const { data: p } = await sb.from("perfiles").select("activo").eq("id", data.user.id).maybeSingle(); permitido = !!p?.activo; }
  }
  const b = await req.json().catch(() => ({}));
  if (!permitido && (b.simular || b.extraer) && b.clave_pruebas) permitido = b.clave_pruebas === (await ajuste("agente_clave_pruebas", "__sin_clave__"));
  if (!permitido) return json({ error: "No autorizado" }, 401);
  try {
    if (b.simular) return json(await pensar(b.historial ?? [], { simular: true, cliente: b.datos_cliente, estiloPrueba: b.estilo, pedidoPrueba: b.pedido_prueba }));
    if (b.extraer && b.conversacion_id) return json(await extraerDatos(b.conversacion_id));

    const { data: conv } = await sb.from("conversaciones").select("id, contacto_id, modo_ia, estado, asignada_a, ultimo_entrante, seguimientos, contactos(telefono, nombre, dni)").eq("id", b.conversacion_id).single();
    if (!conv) return json({ error: "Chat no encontrado" }, 404);
    // @ts-ignore relación
    const c = conv.contactos;
    const ctx: any = { conv, cliente: { nombre: c?.nombre, dni: c?.dni } };

    if (b.seguimiento) {
      if (conv.modo_ia === "copiloto" && !b.seguimiento.recordatorio) return json({ ok: false, nota: "chat en modo humano" });
      const ventana = conv.ultimo_entrante ? Date.now() - new Date(conv.ultimo_entrante).getTime() : Infinity;
      if (ventana > 23.5 * 3600 * 1000) return json({ ok: false, nota: "ventana cerrada" });
      const fin = async (texto: string) => { await sb.from("conversaciones").update({ ultimo_mensaje: texto, ultima_actividad: new Date().toISOString(), seguimientos: b.seguimiento.recordatorio ? conv.seguimientos : (conv.seguimientos ?? 0) + 1, ultimo_seguimiento: new Date().toISOString() }).eq("id", conv.id); };
      if (b.seguimiento.rapida_id) {
        const { data: r } = await sb.from("respuestas_rapidas").select("*").eq("id", b.seguimiento.rapida_id).maybeSingle();
        if (!r) return json({ ok: false, nota: "respuesta no existe" });
        await enviarArmado(conv, r); await fin(`⚡ ${r.nombre || r.atajo}`);
        return json({ ok: true, armado: r.nombre || r.atajo });
      }
      const { system } = await contexto(ctx);
      if (!b.seguimiento.recordatorio && (ctx.yaCompro ? ctx.estilo?.consultas_activo === false : ctx.estilo?.ventas_activo === false)) return json({ ok: false, nota: "agente apagado" });
      const messages = armarMensajes(await historialDe(conv.id));
      if (messages[messages.length - 1].role === "user") messages.push({ role: "assistant", content: [{ type: "text", text: "(pausa)" }] });
      messages.push({ role: "user", content: [{ type: "text", text: `[INSTRUCCIÓN INTERNA, no es del cliente] ${b.seguimiento.recordatorio ? "El cliente te pidió que le recordaras esto" : "El cliente no responde desde hace un rato"}. Escribe UN mensaje corto (1 a 3 líneas, con *negrita* y 1-2 emojis). Objetivo: ${b.seguimiento.objetivo}. No repitas mensajes anteriores. Responde solo con el texto.` }] });
      USO_CTX = { conv, tipo: "seguimiento" };
      const d = await claude(await ajuste("agente_modelo_rapido", "claude-haiku-5-5"), system, messages, false);
      const texto = (d.content ?? []).filter((x: any) => x.type === "text").map((x: any) => x.text).join("\n").trim();
      if (!texto) return json({ ok: false });
      await enviarTexto(conv, texto, false); await fin(texto);
      return json({ ok: true, texto });
    }

    const { data: ult1 } = await sb.from("mensajes").select("id").eq("conversacion_id", conv.id).eq("direccion", "entrante").order("id", { ascending: false }).limit(1);
    if (!b.sugerir) await new Promise((r) => setTimeout(r, 6000));
    const { data: ult2 } = await sb.from("mensajes").select("id").eq("conversacion_id", conv.id).eq("direccion", "entrante").order("id", { ascending: false }).limit(1);
    if (ult1?.[0]?.id !== ult2?.[0]?.id) return json({ ok: true, nota: "Llegó otro mensaje; responde la siguiente ejecución" });
    const pre: any = { ...ctx };
    await contexto(pre);
    const apagado = pre.yaCompro ? pre.estilo?.consultas_activo === false : pre.estilo?.ventas_activo === false;
    const soloSugerir = !!b.sugerir || conv.modo_ia === "copiloto" || apagado;
    if (soloSugerir) ctx.simular = true;
    const r = await pensar(await historialDe(conv.id), ctx);
    const enviarDespues = async () => { for (const m of ctx.despues ?? []) { try { await new Promise((res) => setTimeout(res, 2000)); await enviarMedio(conv, m.tipo, m.url, "", m.nombre); } catch (_) { /* */ } } };
    if (!r.respuesta) { if (!soloSugerir) { await enviarDespues(); await sb.from("conversaciones").update({ ultima_actividad: new Date().toISOString(), sugerencia_ia: null, seguimientos: 0 }).eq("id", conv.id); } return json({ ok: true, ...r }); }
    const { data: ahora } = await sb.from("conversaciones").select("modo_ia").eq("id", conv.id).single();
    const modo = ahora?.modo_ia ?? conv.modo_ia;
    const cambioAHumano = conv.modo_ia !== "copiloto" && modo === "copiloto";
    if (soloSugerir || (modo === "copiloto" && !cambioAHumano)) {
      await sb.from("conversaciones").update({ sugerencia_ia: r.respuesta }).eq("id", conv.id);
      return json({ ok: true, modo: "copiloto", ...r });
    }
    await enviarTexto(conv, r.respuesta, !!ctx.estilo?.dividir);
    await enviarDespues();
    await sb.from("conversaciones").update({ ultimo_mensaje: r.respuesta, ultima_actividad: new Date().toISOString(), sugerencia_ia: null, seguimientos: 0, estado: conv.estado === "nuevo" ? "bot" : conv.estado }).eq("id", conv.id);
    return json({ ok: true, modo, ...r });
  } catch (e) {
    return json({ error: String(e).replace(/sk-ant-[A-Za-z0-9_\-]+/g, "***").slice(0, 300) }, 500);
  }
});
