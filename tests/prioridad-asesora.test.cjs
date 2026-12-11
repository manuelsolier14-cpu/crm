const {test}=require('node:test'),assert=require('node:assert/strict');
const {armarEventos,consultar}=require('../prioridad-asesora.js');
const id=n=>`00000000-0000-4000-8000-${String(n).padStart(12,'0')}`;
const A=id(1),B=id(2),NOW=Date.parse('2026-12-11T16:00:00Z');
const fecha=n=>new Date(NOW-n*60000).toISOString();
const pedido=(n,o={})=>({id:id(100+n),numero:String(n),estado:'confirmado',adelanto:30,asesora_id:A,conversacion_id:id(200+n),confirmado_at:fecha(30),conversaciones:{id:id(200+n),asignada_a:A,contactos:{nombre:'Prueba '+n}},...o});
const pago=(n,p,o={})=>({id:id(300+n),pedido_id:p.id,conversacion_id:p.conversacion_id,monto:30,validado:false,created_at:fecha(40),...o});
test('prioriza comprobantes pendientes solo de chats propios, sin contar el saldo como adelanto',()=>{
 const propio=pedido(1),ajeno=pedido(2,{asesora_id:B}),transferido=pedido(3,{conversaciones:{id:id(203),asignada_a:B}}),bot=pedido(4,{asesora_id:null}),sin=pedido(5,{adelanto:0}),viejo=pedido(6,{confirmado_at:fecha(11520)}),pendiente=pedido(7,{estado:'por_adelantar',confirmado_at:null});
 const eventos=armarEventos([propio,ajeno,transferido,bot,sin,viejo,pendiente],[pago(1,propio),pago(1,propio),pago(2,ajeno),pago(3,transferido),pago(4,bot,{validado:true}),pago(5,sin),pago(6,propio,{created_at:fecha(3)}),pago(7,pendiente),pago(8,pendiente,{conversacion_id:transferido.conversacion_id})],A,NOW);
 assert.equal(eventos.length,6);
 assert.deepEqual(eventos.slice(0,2).map(x=>x.titulo),['Comprobante por validar','Comprobante por validar']);
 assert.deepEqual(new Set(eventos.map(x=>x.pedido)),new Set(['1','4','5','7']));
 assert.equal(eventos.filter(e=>e.key.startsWith('p:'+id(301)+':')).length,1);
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
