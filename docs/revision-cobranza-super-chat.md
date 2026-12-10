# Revisión de Cobranza y Súper Chat

Base revisada: `37f1d45d368da4b3f6e21f044016156efecceb55`. Este paquete es para revisión técnica y pruebas fuera de producción; no despliega nada.

## Validación funcional
- En Cobranza, crear un compromiso ficticio de pago y otro de recojo. Antes del día acordado en Lima, verlos en Compromisos futuros, no en la cola de llamadas. En la fecha deben entrar a Seguimientos de hoy; lo vencido continúa visible mientras siga abierto.
- En la alerta roja, abrir una fila. Solo esa alerta debe salir de la lista del navegador de la persona que la abrió; el seguimiento del pedido no se cierra. Si el caso no abre, la alerta queda pendiente.
- En Súper Chat, Descartar cierra la sugerencia inmediatamente. Probar que un fallo al guardar no se confunda con un guardado exitoso y que al cambiar de chat no se afecte otra conversación.
- En la ficha derecha, comprobar guía, total, adelanto, pagos registrados, descuento y saldo para dos pedidos del mismo cliente. Si no se puede verificar el saldo, no mostrar cero como valor sustituto. Verificar que el rol de Cobranza no puede consultar pedidos que no se le han asignado.
- La foto del comprobante solo tiene vista previa local. Registrar en Unbox System sigue deshabilitado. Ver el documento sobre la integración antes de habilitarlo.

## Aplicar y probar sin tocar producción
Desde un clon limpio con la base indicada, crear una rama de revisión, ejecutar `git apply --check` con el parche y, si es válido, aplicar `git apply`. Ejecutar `node --test tests/*.test.cjs`. Usar un proyecto separado y datos ficticios para la validación autenticada por rol; no cargar comprobantes reales ni enviar mensajes de prueba a clientes. No hacer merge a la rama publicada antes de esa revisión.
