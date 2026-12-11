const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),{join}=require('node:path');
const html=fs.readFileSync(join(__dirname,'..','index.html'),'utf8');
const a=html.indexOf('let VER_COMO = null;'),b=html.indexOf('</script>',a),bloque=html.slice(a,b);
function entorno(rol='admin'){
 const elementos=new Map(),clase={toggle(){},remove(){},add(){}};
 const campo=(k)=>{if(!elementos.has(k))elementos.set(k,{value:'',innerHTML:'',classList:clase,replaceChildren(...opts){this.opts=opts;}});return elementos.get(k);};
 let boot,lecturas=0;
 const ctx={yo:{id:'j',rol},equipo:[{id:'A',nombre:'Ana',rol:'asesora',activo:true},{id:'B',nombre:'Belén',rol:'asesora',activo:true}],convs:[
  {id:'1',asignada_a:'A',no_leidos:3},{id:'2',asignada_a:'B',no_leidos:1},{id:'3',asignada_a:null,no_leidos:2},
 ],sel:{id:'2'},historialChat:null,intentoAbrirChat:0,_pvAt:0,carpeta:'todo',tabModo:'todos',POSTVENTA:new Set(),COBRO_IDS:new Set(),CARPETAS:[],
  $:campo,$$:()=>[],esJefa:()=>rol==='admin',visiblesBase(){return ctx.convs;},visibles(){return ctx.convs;},cargarPostventa:async()=>{},cargarConvs:async()=>{lecturas++;},contarNoLeidos(){},ocultaPostventa:()=>false,pintarCarpetas(){},pintarLista(){},
  prioridadAsesora:null,chatsPendientes:[],pendientesListos:false,window:{},quienVista:()=>vm.runInContext("VER_COMO",ctx)||ctx.yo,cerrarModal(){},cerrarPop(){},filtrarEtiquetas(){},
  setInterval(fn){boot=fn;return 1;},clearInterval(){},Option:function(text,value){this.text=text;this.value=value;},
  sb:{from(){assert.fail('Cambiar de bandeja no escribe');},rpc(){assert.fail('No marca como leído');}},
 };
 vm.createContext(ctx);vm.runInContext(bloque,ctx);boot();
 return {ctx,campo,lecturas:()=>lecturas};
}
test('Ver bandeja filtra a la asesora sin reasignar ni marcar leídos',async()=>{
 const e=entorno(),s=e.campo('#vercomo');
 assert.deepEqual(s.opts.map(x=>x.value),['','A','B']);
 await s.onchange({target:{value:'A'}});
 assert.deepEqual(e.ctx.visiblesBase().map(x=>x.id),['1']);
 assert.equal(e.ctx.convs[0].no_leidos,3);
 assert.equal(e.ctx.convs[1].asignada_a,'B');
 assert.equal(e.ctx.sel,null);
 assert.equal(e.campo('#composer').inert,true);
 assert.equal(e.lecturas(),1);
 await s.onchange({target:{value:'B'}});
 assert.deepEqual(e.ctx.visiblesBase().map(x=>x.id),['2']);
 await s.onchange({target:{value:''}});
 assert.deepEqual(e.ctx.visiblesBase().map(x=>x.id),['1','2','3']);
 assert.equal(e.campo('#composer').inert,false);
});
test('una asesora no recibe el selector de supervisión',()=>{
 const e=entorno('asesora');assert.equal(e.campo('#vercomo').onchange,undefined);
});
test('la pantalla de supervisión está en la columna de chats y la reasignación requiere confirmación',()=>{
 assert.match(html,/<section id="lista">[\s\S]*id="vercomo"[\s\S]*<div id="chats">/);
 assert.match(html,/id="reasignar-chat"/);
 assert.match(html,/Confirmar reasignación/);
 assert.match(html,/if \(!VER_COMO\) sel.no_leidos = 0/);
});
