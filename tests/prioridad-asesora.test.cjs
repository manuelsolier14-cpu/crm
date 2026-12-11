const {test}=require('node:test'),assert=require('node:assert/strict');
const {armarEventos,consultar}=require('../prioridad-asesora.js');
const id=n=>`00000000-0000-4000-8000-${String(n).padStart(12,'0')}`;
const A=id(1),B=id(2),NOW=Date.parse('2026-12-11T16:00:00Z');
const fecha=n=>new Date(NOW-n*60000).toISOString();
const pedido=(n,o={})=>({id:id(100+n),numero:String(n),estado:'confirmado',adelanto:30,asesora_id:A,conversacion_id:id(200+n),confirmado_at:fecha(30),conversaciones:{id:id(200+n),asignada_a:A,contactos:{nombre:'Prueba '+n}},...o});
const pago=(n,p,o={})=>({id:id(300+n),pedido_id:p.id,conversacion_id:p.conversacion_id,monto:30,validado:false,created_at:fecha(40),...o});
test('muestra solo pendientes, distingue subir el adelanto y cuenta una vez por chat',()=>{
 const uno=pedido(1,{estado:'por_adelantar',confirmado_at:null});
 const confirmado=pedido(2,{erp_pedido_id:id(902),erp_sync_at:fecha(10)});
 const sube=pedido(3,{erp_pedido_id:id(903),erp_sync_error:'falló',conversacion_id:uno.conversacion_id,conversaciones:uno.conversaciones});
 const sinSync=pedido(4,{erp_pedido_id:id(904)}), ajeno=pedido(5,{asesora_id:B,erp_pedido_id:id(905)}), contra=pedido(6,{adelanto:0,erp_pedido_id:id(906),erp_sync_at:fecha(2)});
 const porValidar=pedido(7,{estado:'por_adelantar',confirmado_at:null}), pagoSinConfirmar=pedido(8,{estado:'pendiente',confirmado_at:null}), sinPrueba=pedido(9,{estado:'pendiente',confirmado_at:null});
 const pagos=[pago(1,uno),pago(2,confirmado),pago(3,sube,{validado:true}),pago(4,porValidar),pago(4,porValidar),pago(5,pagoSinConfirmar,{validado:true})];
 const espejo=[{id:id(902),estado:'confirmado',adelanto:30},{id:id(904),estado:'contactado',adelanto:0}];
 const eventos=armarEventos([uno,confirmado,sube,sinSync,ajeno,contra,porValidar,pagoSinConfirmar,sinPrueba],pagos,A,NOW,espejo);
 assert.deepEqual(new Set(eventos.map(e=>e.pedido)),new Set(['3','4','7','8']));
 assert.deepEqual(new Set(eventos.map(e=>e.titulo)),new Set(['Adelanto pendiente de subir','Falta confirmar en Unbox','Adelanto por validar','Falta confirmar el pedido']));
 assert.equal(eventos.length,4);
 assert.equal(new Set(eventos.map(e=>e.chat)).size,4);
});
test('el pendiente desaparece cuando el pedido y adelanto constan en Unbox',()=>{
 const p=pedido(1,{erp_pedido_id:id(901),erp_sync_at:fecha(1)}),pagos=[pago(1,p,{validado:true})];
 assert.equal(armarEventos([p],pagos,A,NOW,[{id:id(901),estado:'contactado',adelanto:0}]).length,1);
 assert.equal(armarEventos([p],pagos,A,NOW,[{id:id(901),estado:'confirmado',adelanto:30}]).length,0);
});
test('no clasifica un abono de saldo posterior como adelanto',()=>{
 const p=pedido(1,{erp_pedido_id:id(901),erp_sync_at:fecha(1)});
 assert.deepEqual(armarEventos([p],[pago(1,p,{created_at:fecha(4)})],A,NOW,[{id:id(901),estado:'confirmado',adelanto:30}]),[]);
});
test('consulta pagos exclusivamente por IDs de pedidos confirmados como propios',async()=>{
 const mi=pedido(1,{estado:'por_adelantar',confirmado_at:null}),ajeno=pedido(2,{asesora_id:B}),llamadas=[];
 const sb={from:tabla=>{const filtros={};const q={
  select:c=>{filtros.select=c;return q;},eq:(k,v)=>{filtros[k]=v;return q;},or:()=>q,
  in:(k,v)=>{filtros[k]=v;return q;},gte:()=>q,gt:()=>q,order:()=>q,
  limit:async()=>{llamadas.push([tabla,filtros]);return {data:tabla==='pagos'?[pago(1,mi)]:filtros.estado.includes('por_adelantar')?[mi,ajeno]:[]};},
 };return q;}};
 const eventos=await consultar(sb,A,NOW);
 assert.equal(eventos.length,1);
 const solicitud=llamadas.find(([t])=>t==='pagos')[1];
 assert.deepEqual(solicitud.pedido_id,[mi.id]);assert.doesNotMatch(solicitud.select,/comprobante|operacion/);
 assert.equal(llamadas[0][1]['conversaciones.asignada_a'],A);
});
test('el adelanto marcado sin registro aparece solo con pedido activo',()=>{
 const p=pedido(10,{estado:'por_adelantar',confirmado_at:null});
 p.conversaciones.conversacion_etiquetas=[{etiquetas:{nombre:'💰 Adelanto enviado'}}];
 const r=armarEventos([p],[],A,NOW);
 assert.equal(r[0]?.titulo,'Adelanto marcado, falta registrar');
 const terminado={...p,estado:'confirmado',erp_pedido_id:id(910),erp_sync_at:fecha(2)};
 assert.equal(armarEventos([terminado],[],A,NOW,[{id:id(910),estado:'confirmado',adelanto:30}]).length,0);
});
test('un adelanto registrado en Unbox no vuelve a pedir validación aunque CRM aún lo marque por validar',()=>{
 const p=pedido(11,{estado:'por_validar',confirmado_at:null,adelanto:10,erp_pedido_id:id(911),erp_sync_at:fecha(2)});
 p.conversaciones.conversacion_etiquetas=[{etiquetas:{nombre:'CONFIRMADO'}}];
 const rows=[pago(1,p,{monto:10,validado:false})];
 const e={id:p.erp_pedido_id,estado:'contactado',adelanto:10};
 assert.deepEqual(armarEventos([p],rows,A,NOW,[e]),[]);
 assert.equal(armarEventos([p],rows,A,NOW,[{...e,adelanto:0}])[0]?.titulo,'Adelanto por validar');
 assert.equal(armarEventos([p],rows,A,NOW,[{...e,adelanto:5}])[0]?.titulo,'Adelanto por validar');
});
test('un adelanto registrado no oculta una confirmación explícita pendiente en Unbox',()=>{
 const p=pedido(12,{erp_pedido_id:id(912),erp_sync_error:'Error de confirmación'});
 const g=pago(1,p,{validado:true});
 const e={id:p.erp_pedido_id,estado:'contactado',adelanto:'30.00'};
 assert.deepEqual(armarEventos([p],[g],A,NOW,[e]).map(x=>x.titulo),['Falta confirmar en Unbox']);
 assert.deepEqual(armarEventos([p],[g],A,NOW,[{...e,estado:'confirmado'}]),[]);
});
test('una etiqueta vieja no reabre el adelanto ya registrado y un envío sin comprobante no se cuenta',()=>{
 const p=pedido(13,{estado:'por_validar',confirmado_at:null,erp_pedido_id:id(913),adelanto:30});
 const e={id:p.erp_pedido_id,estado:'contactado',adelanto:0};
 assert.deepEqual(armarEventos([p],[],A,NOW,[e]),[]);
 p.conversaciones.conversacion_etiquetas=[{etiquetas:{nombre:'Adelanto enviado'}}];
 assert.equal(armarEventos([p],[],A,NOW,[e])[0]?.titulo,'Adelanto marcado, falta registrar');
 assert.deepEqual(armarEventos([p],[],A,NOW,[{...e,adelanto:30}]),[]);
});
