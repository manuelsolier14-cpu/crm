# Pago desde Súper Chat: paso pendiente de integración

La ficha puede abrir una vista previa local de la foto para un pedido enlazado inequívocamente al caso de Cobranza. No sube la imagen ni crea un pago. El botón de registro de Unbox System queda deshabilitado. El registro existente de pagos internos del CRM sigue siendo un flujo separado.

## Estado de la integración

Habilitar solo tras la validación de privacidad, idempotencia y notificaciones en un entorno de prueba.

## Condiciones para habilitar el guardado

1. Resolver y validar en servidor el pedido en Unbox System partiendo de la sesión, conversación y caso de Cobranza exactos; si no hay un vínculo inequívoco, no registrar. Verificar los roles de escritura y el saldo actual en servidor. No asociar un pago solo por teléfono o número visible.
2. Guardar la foto de forma privada, con tamaño y tipo validados en servidor, y verificar cómo Unbox System puede mostrarla a un empleado autorizado. Guardar una referencia estable, no una URL pública ni un enlace firmado con token que pueda quedar en pedidos, notas o logs.
3. Usar la misma protección server-side contra duplicados para Cobranza y Súper Chat. Verificar qué clave estable puede garantizar unicidad en el destino. Si un intento queda sin confirmación del ERP, mostrar **Por verificar** y buscar la operación exacta antes de permitir volver a enviarla; el botón bloqueado del navegador por sí solo no evita duplicados. No registrar en paralelo una copia en `pagos` sin definir qué sistema es la fuente de verdad.
4. Confirmar qué debe pasar con el envío automático de clave y las notificaciones al cubrir el saldo; no provocar contacto con clientes en una prueba.

## Pruebas de aceptación en entorno separado

- Caso asociado al pedido ficticio correcto, dos pedidos del mismo contacto, usuario no autorizado y sesión vencida.
- Yape con comprobante: no es legible en forma anónima ni en otro caso; el rol autorizado lo puede ver por el canal acordado.
- Doble clic, dos pestañas, reintento desde Cobranza, corte de conexión tras enviar y respuesta tardía del ERP: un solo pago y un saldo correcto.
- Pago parcial y saldo completo: el historial se actualiza solo después de una confirmación verificable de Unbox System; la prueba no envía mensajes a clientes.
