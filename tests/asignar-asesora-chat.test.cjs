const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),{join}=require('node:path');
const html=fs.readFileSync(join(__dirname,'..','index.html'),'utf8');
const start=html.indexOf('const asignacionesPendientes ='),end=html.indexOf('async function actualizarConv(',start);
function fixture({rol='admin',asignada='ana'}={}){
 const a={id:'A',asignada_a:asignada}, b={id:'B',asignada_a:'carla'},calls=[],mensajes=[],refrescos=[],pintados=[];
 let resolver;
 const caja={VER_COMO:null,yo:{id:'super',rol},sel:a,convs:[a,b],equipo:[{id:'ana',activo:true},{id:'belen',activo:true},{id:'off',activo:false}],
  toast:x=>mensajes.push(x),esJefa:()=>['admin','supervisora'].includes(caja.yo.rol),pintarCabecera:()=>pintados.push(caja.sel.id),pintarCarpetas(){},pintarLista(){},contarNoLeidos(){},recargar:()=>refrescos.push(1),
  sb:{from(tabla){const paso={tabla,filtros:[]};calls.push(paso);const q={update(v){paso.cambio=v;return q;},eq(...v){paso.filtros.push(['eq',...v]);return q;},is(...v){paso.filtros.push(['is',...v]);return q;},select(s){paso.cols=s;return q;},maybeSingle:()=>new Promise(r=>{resolver=r})};return q;}}};
 vm.createContext(caja);vm.runInContext(html.slice(start,end),caja);
 return{a,b,caja,calls,mensajes,pintados,refrescos,recibir:(data,error=null)=>resolver({data,error})};
}
test('confirma el guardado del chat exacto antes de actualizar la interfaz',async()=>{
 const f=fixture(),p=f.caja.guardarAsesoraChat(f.a,'belen');
 assert.equal(f.a.asignada_a,'ana');assert.equal(f.calls[0].tabla,'conversaciones');
 assert.equal(f.calls[0].cambio.asignada_a,'belen');assert.ok(f.calls[0].cambio.asignacion_manual_at);
 assert.deepEqual(f.calls[0].filtros,[['eq','id','A'],['eq','asignada_a','ana']]);
 f.recibir({id:'A',asignada_a:'belen'});assert.equal(await p,true);assert.equal(f.a.asignada_a,'belen');assert.match(f.mensajes.at(-1),/actualizada/);
});
test('cambiar al chat B durante la escritura de A no cambia la asesora de B',async()=>{
 const f=fixture(),p=f.caja.guardarAsesoraChat(f.a,'belen');
 f.caja.sel=f.b;f.recibir({id:'A',asignada_a:'belen'});assert.equal(await p,true);
 assert.equal(f.a.asignada_a,'belen');assert.equal(f.b.asignada_a,'carla');assert.deepEqual(f.pintados,['A']);
});
test('cero filas o un resultado inesperado no se presenta como éxito',async()=>{
 for(const dato of [null,{id:'A',asignada_a:'otra'}]){
  const f=fixture(),p=f.caja.guardarAsesoraChat(f.a,'belen');f.recibir(dato);
  assert.equal(await p,false);assert.equal(f.a.asignada_a,'ana');assert.match(f.mensajes.at(-1),/No se guardó/);assert.equal(f.refrescos.length,1);
 }
});
test('no permite reasignar a otra persona sin permiso, ni elegir una persona inactiva',async()=>{
 const f=fixture({rol:'asesora',asignada:'super'});assert.equal(await f.caja.guardarAsesoraChat(f.a,'belen'),false);assert.equal(f.calls.length,0);
 const g=fixture();assert.equal(await g.caja.guardarAsesoraChat(g.a,'off'),false);assert.equal(g.calls.length,0);
});
test('al tomar un chat libre verifica que siga libre',async()=>{
 const f=fixture({rol:'asesora',asignada:null});const p=f.caja.guardarAsesoraChat(f.a,'super');assert.deepEqual(f.calls[0].filtros,[['eq','id','A'],['is','asignada_a',null]]);
 f.recibir({id:'A',asignada_a:'super'});assert.equal(await p,true);
});
