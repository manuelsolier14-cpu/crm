const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const h=fs.readFileSync(path.join(__dirname,'..','cobranza.html'),'utf8');
const codigo=h.slice(h.indexOf('const UUID_COB_LISTA'),h.indexOf('function detalleLista'));
const uid=n=>`00000000-0000-4000-a000-${String(n).padStart(12,'0')}`;
const base=()=>({llam:{},marca:{},fechaCompromiso:x=>x.promesa_fecha,EXTRA:{},contactosHoyLista:new Set(),ultimasGestionesLista:new Map(),diaContactosLista:'2026-12-11',hoyLima:()=> '2026-12-11',yo:{id:uid(9)},estadoHoy:x=>x.gestion});
test('solo contacto verificado o saldo cubierto cambian el color de la barra',()=>{
 const c=vm.createContext(base());vm.runInContext(codigo,c);
 const x={id:'1',saldo:100};
 c.llam['1']={llamadas:2,contesto_hoy:false};
 assert.equal(c.estadoBarraCobranza({...x,gestion:'no_contesta'}),'pendiente');
 assert.equal(c.estadoBarraCobranza({...x,gestion:'contesto'}),'contactado');
 c.EXTRA['1']={pagado_cobranza:40,descuento:10};
 assert.equal(c.estadoBarraCobranza({...x,gestion:'contesto'}),'contactado');
 c.EXTRA['1'].pagado_cobranza=90;
 assert.equal(c.estadoBarraCobranza(x),'pagado');
 assert.equal(c.estadoBarraCobranza({...x,nivel:'rescate'}),'pendiente');
 c.EXTRA={};assert.equal(c.estadoBarraCobranza({...x,saldo:null,entregado_at:'2026-12-11'}),'pendiente');
});
test('solo mensajes enviados de la asesora en chats vinculados de forma inequívoca',async()=>{
 const c=vm.createContext(base());vm.runInContext(codigo,c);
 const [a,b,d]=[1,2,3].map(n=>({id:uid(n),pedido_id:uid(100+n),saldo:100}));
 const unChat=uid(701), ambiguo=uid(702);
 let filtrosMensaje={};
 c.sb={from(tabla){
  const f={};
  const q={select:()=>q,in:(k,v)=>{f[k]=v;return q;},eq:(k,v)=>{f[k]=v;return q;},gte:(k,v)=>{f[k]=v;return q;},like:()=>q,or:()=>q,order:()=>q,limit:()=>q,
   then(resolve){
    if(tabla==='pedidos')return resolve({data:[{id:a.pedido_id,conversacion_id:unChat},{id:b.pedido_id,conversacion_id:ambiguo},{id:d.pedido_id,conversacion_id:ambiguo}]});
    if(tabla==='mensajes'){filtrosMensaje=f;return resolve({data:[{conversacion_id:unChat,autor_id:c.yo.id},{conversacion_id:ambiguo,autor_id:c.yo.id}]});}
    return resolve({data:[]});
   }};
  return q;
 }};
 await c.cargarContactosLista([a,b,d]);
 assert.deepEqual(Array.from(filtrosMensaje.conversacion_id),[unChat]);
 assert.deepEqual(Array.from(filtrosMensaje.estado_envio),['sent','delivered','read']);
 assert.deepEqual(Array.from(filtrosMensaje.autor_id),[c.yo.id]);
 assert.equal(filtrosMensaje.direccion,'saliente');
 assert.equal(c.estadoBarraCobranza(a),'contactado');
 assert.equal(c.estadoBarraCobranza(b),'pendiente');
 assert.equal(c.estadoBarraCobranza(d),'pendiente');
 assert.equal(c.resultadoBarraCobranza(a)[1],'Contactado');
 c.ultimasGestionesLista.set(a.id,{accion:'no_contesta'});
 assert.equal(c.resultadoBarraCobranza(a)[1],'No responde');
 assert.equal(c.resultadoBarraCobranza({...b,nivel:'rescate'})[1],'No recogerá');
 c.EXTRA[b.id]={retorno_at:'2026-12-11'};
 assert.equal(c.resultadoBarraCobranza({...b,nivel:'rescate'})[1],'Marcado para retorno');
});
