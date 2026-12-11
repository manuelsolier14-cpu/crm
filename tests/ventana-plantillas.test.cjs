const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {chromium}=require('playwright'),vm=require('node:vm');
const html=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');
const bloque=(ini,fin)=>html.slice(html.indexOf(ini),html.indexOf(fin,html.indexOf(ini)));
test('al vencer WhatsApp solo quedan plantillas; vuelve con mensaje entrante, no con envío del bot',async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--no-sandbox']});
 try{
 const page=await browser.newPage({viewport:{width:480,height:640}});const errores=[];page.on('pageerror',e=>errores.push(e.message));
 await page.clock.install({time:new Date('2026-12-11T12:00:00Z')});
 await page.clock.pauseAt(new Date('2026-12-11T12:00:01Z'));
 await page.setContent('<style>'+bloque('#chat.ventana-wa-cerrada #chat-head', '#banner{').split('.banner{')[0].split('#chips-rr{padding')[0]+'</style>'+
 '<div id="chat"><div id="chat-head"><span id="estado-ventana"></span></div><div id="banner"></div><div id="msgs">Historial visible</div>'+
 '<div id="composer"><div id="mensaje-chat-cerrado">CHAT CERRADO · ENVÍA PLANTILLA</div><div id="chips-rr"><button>Respuesta rápida</button></div><div id="modo-comp"><button data-m="resp">Responder</button><div id="tpl-chat-rail"><button data-paso="-1" class="tpl-flecha" aria-label="Plantillas anteriores">‹</button><div id="tpl-chat-fila" tabindex="0">'+
 Array.from({length:12},(_,i)=>'<button data-tpl="tpl'+i+'">Plantilla de recuperación '+i+'</button>').join('')+'<button id="tpl-chat-todas">Todas las plantillas</button></div><button data-paso="1" class="tpl-flecha" aria-label="Más plantillas">›</button></div></div>'+
 '<textarea id="txt">Borrador</textarea><div class="entre"><div class="herr"><button id="b-rapidas">Atajos</button><button id="b-tpl">Plantilla</button></div><button id="enviar">Enviar</button></div></div></div>'+
 '<div id="ficha"><div id="ficha-tabs"><button data-t="r">Respuestas</button></div><div id="ficha-c">Datos del cliente</div><div id="ficha-r">Atajos del panel</div></div>');
 await page.addScriptTag({content:`let sel={id:'A',canal:'whatsapp',ultimo_entrante:'2026-12-10T12:00:04Z'}, fichaTab='c', VER_COMO=false;
 const $=s=>document.querySelector(s), $$=s=>document.querySelectorAll(s); const ic=()=>'';function cerrarPop(){}function pintarSugerencia(){}async function sugerenciasCobranza(){}
 ${bloque('const DURACION_VENTANA_WA','const sinResponder')}
 ${bloque('function pintarBanner()','function confirmarReasignacionChat(').split('async function confirmarReasignacionChat')[0]}
 ${bloque('function actualizarFlechasPlantillas','function accesosPlantillasChat')}
 activarDesplazamientoPlantillas($('#tpl-chat-rail'));
 actualizarVentanaChat();
 window.supervisar=()=>{VER_COMO=true;actualizarVentanaChat();};
 window.entrada=m=>{if(registrarEntranteVentana(sel,[m])) actualizarVentanaChat();};
 window.otroCanal=()=>{sel.canal='instagram'; actualizarVentanaChat();};
 window.salirSupervision=()=>{VER_COMO=false;actualizarVentanaChat();};`});
 await page.locator('#chips-rr').getByText('Respuesta rápida').waitFor();
 await page.clock.runFor(4000);
 await page.getByRole('status').getByText(/Ventana de 24 h cerrada/).waitFor();
 assert.equal(await page.locator('#chat').evaluate(el=>el.classList.contains('ventana-wa-cerrada')),true);
 for(const id of ['#txt','#enviar','#chips-rr','#b-rapidas','#ficha-r','#ficha-tabs [data-t=r]'])assert.equal(await page.locator(id).isVisible(),false,id);
 for(const id of ['#tpl-chat-todas','#tpl-chat-fila [data-tpl]','#msgs','#ficha-c'])assert.equal(await page.locator(id).first().isVisible(),true,id);
 assert.equal(await page.locator('#b-tpl').isVisible(),false);
 assert.equal(await page.locator('#mensaje-chat-cerrado').isVisible(),true);
 assert.equal(await page.locator('#tpl-chat-fila').count(),1);
 assert.equal(await page.locator('#tpl-chat-fila').evaluate(el=>el.scrollWidth>el.clientWidth),true);
 const fila=page.locator('#tpl-chat-fila');
 await page.getByRole('button',{name:'Más plantillas'}).click();
 assert.ok(await fila.evaluate(el=>el.scrollLeft)>0);
 await page.getByRole('button',{name:'Plantillas anteriores'}).click();
 assert.equal(await fila.evaluate(el=>el.scrollLeft),0);
 await fila.hover();
 await page.mouse.wheel(0,260);
 await page.waitForFunction(()=>document.querySelector('#tpl-chat-fila').scrollLeft>10);
 await page.evaluate(()=>window.supervisar());
 assert.equal(await page.locator('#tpl-chat-todas').isDisabled(),true);
 assert.equal(await page.locator('#composer').evaluate(el=>el.inert),false);
 await page.getByRole('button',{name:'Más plantillas'}).click();
 assert.ok(await fila.evaluate(el=>el.scrollLeft)>260);
 for(const [direccion,conversacion_id] of [['saliente','A'],['entrante','B']]){
  await page.evaluate(m=>window.entrada(m),{direccion,conversacion_id,created_at:'2026-12-11T12:00:05Z'});
  assert.equal(await page.locator('#txt').isVisible(),false);
 }
 await page.evaluate(()=>window.entrada({direccion:'entrante',conversacion_id:'A',created_at:'2026-12-11T12:00:05Z'}));
 await page.locator('#chips-rr').getByText('Respuesta rápida').waitFor();
 assert.equal(await page.locator('#composer').evaluate(el=>el.inert),true);
 await page.evaluate(()=>window.salirSupervision());
 assert.equal(await page.locator('#mensaje-chat-cerrado').isVisible(),false);
 assert.equal(await page.locator('#txt').inputValue(),'Borrador');
 assert.equal(await page.locator('#txt').isEnabled(),true);
 await page.evaluate(()=>window.otroCanal());
 assert.equal(await page.locator('#txt').isVisible(),true);
 assert.deepEqual(errores,[]);
 }finally{await browser.close();}
});

test('la fila solo incluye plantillas aprobadas y sin nombres duplicados',()=>{
 const c=vm.createContext({});
 vm.runInContext(bloque('const TPL_PREFERIDAS','const _abrirChat2')+bloque('const TPL_COBRANZA','// Nombre legible')+bloque('function accesosPlantillasChat','async function pintarChipsTpl'),c);
 const lista=[
  {nombre:'unbox_habilitar_conversacion',estado:'APPROVED'},
  {nombre:'unbox_habilitar_conversacion',estado:'APPROVED'},
  {nombre:'unbox_pago_pendiente',estado:'PENDING'},
  {nombre:'unbox_ventas',estado:'APPROVED'},
  {nombre:'unbox_guia',estado:'APPROVED'},
 ];
 const nombres=(rol,ocultas=[])=>Array.from(c.accesosPlantillasChat(lista,rol,ocultas),x=>x.nombre);
 assert.deepEqual(nombres('asesora',['unbox_ventas']),['unbox_habilitar_conversacion','unbox_guia']);
 assert.deepEqual(nombres('cobranza'),['unbox_habilitar_conversacion','unbox_guia']);
});
