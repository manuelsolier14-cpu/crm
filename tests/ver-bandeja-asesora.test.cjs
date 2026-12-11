const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),{join}=require('node:path');
const html=fs.readFileSync(join(__dirname,'..','index.html'),'utf8');
const a=html.indexOf('let VER_COMO = null;'),b=html.indexOf('</script>',a),bloque=html.slice(a,b);
function entorno(rol='admin'){
 const elementos=new Map(),clase={toggle(){},remove(){},add(){}};
 const campo=(k)=>{if(!elementos.has(k))elementos.set(k,{value:'',innerHTML:'',classList:clase,querySelectorAll:()=>[],replaceChildren(...opts){this.opts=opts;}});return elementos.get(k);};
 let boot,lecturas=0;
 const ctx={yo:{id:'j',rol},equipo:[{id:'A',nombre:'Ana',rol:'asesora',activo:true},{id:'B',nombre:'Belén',rol:'asesora',activo:true}],convs:[
  {id:'1',asignada_a:'A',no_leidos:3},{id:'2',asignada_a:'B',no_leidos:1},{id:'3',asignada_a:null,no_leidos:2},
 ],sel:{id:'2'},historialChat:null,intentoAbrirChat:0,_pvAt:0,carpeta:'todo',tabModo:'todos',POSTVENTA:new Set(),COBRO_IDS:new Set(),CARPETAS:[],
  $:campo,$$:()=>[],esJefa:()=>rol==='admin',visiblesBase(){return ctx.convs;},visibles(){return ctx.convs;},cargarPostventa:async()=>{},cargarConvs:async()=>{lecturas++;},contarNoLeidos(){},ocultaPostventa:()=>false,pintarCarpetas(){},pintarLista(){},aplicarPermisoComposer(){campo('#composer').inert=!!vm.runInContext('VER_COMO',ctx);},
  prioridadAsesora:null,chatsPendientes:[],pendientesListos:false,window:{},quienVista:()=>vm.runInContext("VER_COMO",ctx)||ctx.yo,cerrarModal(){},cerrarPop(){},actualizarVentanaChat(){},filtrarEtiquetas(){},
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
test('la supervisora recorre el chat y la ficha, y abre datos sin poder guardarlos',async()=>{
 const {chromium}=require('playwright');
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--no-sandbox']});
 try{
  const page=await browser.newPage({viewport:{width:1250,height:720}});
  await page.setContent('<style>'+[...html.matchAll(/<style>([\s\S]*?)<\/style>/g)].map(x=>x[1]).join('\n')+
    '#fixture{display:flex;height:540px}#chat{width:520px}#ficha{position:relative}#msgs p{min-height:48px}</style>'+
    '<div id="fixture"><div id="chat"><div id="msgs" tabindex="0">'+Array.from({length:80},(_,i)=>'<p>Mensaje ficticio '+i+'</p>').join('')+
    '</div><div id="composer"><button>Enviar</button></div></div><div id="ficha"><div id="ficha-c" class="cuerpo-f">'+
    '<div id="ec-tabs"><button data-v="envio">Envío</button></div><input data-b="nombre" value="Cliente ficticio"><select data-ped><option>Confirmado</option></select>'+
    '<button id="c-guardar">Guardar</button><button data-pago-caso>Pagar</button><button data-env-guia>Enviar guía</button>'+
    '<details><summary>Historial de pagos</summary><p>Adelanto ficticio</p></details>'+Array.from({length:55},(_,i)=>'<div style="min-height:42px">Dato '+i+'</div>').join('')+'</div></div></div>');
  const ini=html.indexOf('function accionPermitidaFicha('),fin=html.indexOf('{\n  const _vb =',ini);
  await page.addScriptTag({content:`const $=(s)=>document.querySelector(s), $$=(s)=>[...document.querySelectorAll(s)];let VER_COMO={id:'A'};${html.slice(ini,fin)}
    function aplicarPermisoComposer(){document.querySelector('#composer').inert=!!VER_COMO;}
    window.escrituras=0;window.leido=0;
    document.querySelector('#ec-tabs button').onclick=()=>{window.leido++;};
    for(const b of document.querySelectorAll('#c-guardar,[data-pago-caso],[data-env-guia],#composer button'))b.onclick=()=>{window.escrituras++;};
    document.querySelector('[data-b]').oninput=()=>{window.escrituras++;};
    aplicarVistaBandeja();`});
  await page.getByRole('button',{name:'Envío',exact:true}).click();
  await page.getByText('Historial de pagos').click();
  assert.equal(await page.getByText('Adelanto ficticio').isVisible(),true);
  assert.equal(await page.locator('[data-b]').evaluate(e=>e.readOnly),true);
  assert.equal(await page.locator('[data-ped]').isDisabled(),true);
  assert.equal(await page.locator('#c-guardar').isVisible(),false);
  for(const id of ['#msgs','#ficha-c']){
   await page.locator(id).hover();await page.mouse.wheel(0,420);
   await page.waitForFunction(s=>document.querySelector(s).scrollTop>0,id);
  }
  await page.evaluate(()=>{for(const b of document.querySelectorAll('#c-guardar,[data-pago-caso],[data-env-guia]'))b.click();document.querySelector('[data-b]').dispatchEvent(new Event('input',{bubbles:true,cancelable:true}));});
  assert.deepEqual(await page.evaluate(()=>[window.leido,window.escrituras]),[1,0]);
 }finally{await browser.close();}
});
