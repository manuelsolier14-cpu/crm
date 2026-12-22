const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {chromium}=require('playwright');
const html=fs.readFileSync(process.env.CRM_HTML||path.join(__dirname,'..','index.html'),'utf8');
const bloque=(ini,fin)=>{const i=html.indexOf(ini);assert.ok(i>=0,ini);const j=html.indexOf(fin,i);assert.ok(j>i,fin);return html.slice(i,j);};
const ini=html.includes('// Archivos, fotos y audios: el chat')?'// Archivos, fotos y audios: el chat':'async function enviar(extra) {';
const composer=bloque('    <div id="composer" style="position:relative">','`;\n  // Antes de cargar nada').replace(/\$\{ic\([^)]*\)\}/g,'');
const eventos=bloque("  $('#enviar').onclick = ","  $('#b-rapidas').onclick");
const alAbrir=html.includes('audioAlAbrirChat();\n  pintarFicha()')?bloque('  // Si se estaba grabando en otro chat','  pintarFicha();\n  await recuperar'):'';
async function conPagina(fn){
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--no-sandbox']});
 try{const page=await browser.newPage();const errores=[];page.on('pageerror',e=>errores.push(e.message));
 await page.setContent('<div id="modal" class="hidden"></div><div id="chat"></div>');
 await page.addScriptTag({content:`
 const $=(s,r)=>(r||document).querySelector(s),$$=(s,r)=>[...(r||document).querySelectorAll(s)],esc=x=>String(x??''),ic=()=>'',telVer=t=>t||'';
 let sel=null,VER_COMO=null,yo={id:'yo'},historialChat=null,convs=['A','B'].map(id=>({id,contactos:{nombre:'Cliente '+id}}));
 window.enviados=[];window.avisos=[];window.soltar=[];window.falla=false;window.cerradas=[];
 const sb={from:()=>({})},toast=t=>avisos.push(t),ventanaWhatsAppCerrada=c=>cerradas.includes(c.id),actualizarVentanaChat=()=>{},cerrarPop=()=>{},abrirRapidas=()=>{},pintarLista=()=>{},pintarCabecera=()=>{},historialSigueActual=()=>false;
 const llamar=async(fn,b)=>{if(falla)throw new Error('sin red');enviados.push({a:b.conversacion_id,tipo:b.tipo||'texto',texto:b.texto});};
 const subirArchivo=f=>new Promise(ok=>soltar.push(()=>ok({url:'u',mime:f.type,nombre:f.name,tipo:f.type.startsWith('image/')?'imagen':'audio'})));
 function abrirModal(h){$('#modal').innerHTML='<div class="card">'+h+'</div>';$('#modal').classList.remove('hidden');return $('#modal .card');}
 function cerrarModal(){$('#modal').innerHTML='';}
 ${bloque('const NOTAS_MODO =','async function abrir(id) {')}
 async function abrir(id){sel=convs.find(c=>c.id===id);$('#chat').innerHTML=\`${composer}\`;${eventos}$('#b-mic').onclick=grabar;${alAbrir}}
 ${bloque(ini,'const EMOJIS')}
 ${bloque('// Captura pegada o archivo arrastrado','function abrirRapidas(q)')}
 cargarLame=async()=>{};aMp3=async()=>new File(['x'],'n.mp3',{type:'audio/mpeg'});
 class MR{static isTypeSupported(){return true}constructor(){this.state='inactive'}start(){this.state='recording'}pause(){this.state='paused'}resume(){this.state='recording'}stop(){this.state='inactive';setTimeout(()=>{this.ondataavailable({data:new Blob(['x'])});this.onstop();},5);}}
 window.MediaRecorder=MR;Object.defineProperty(navigator,'mediaDevices',{value:{getUserMedia:async()=>({getTracks:()=>[{stop(){}}]})}});
 window.abrirT=id=>abrir(id);window.foto=()=>prepararArchivo(new File(['x'],'f.png',{type:'image/png'}));`});
 const h={page,abrir:id=>page.evaluate(i=>abrirT(i),id),subio:async()=>{await page.waitForFunction(()=>soltar.length>0);await page.evaluate(()=>soltar.shift()());await page.waitForTimeout(40);},enviados:()=>page.evaluate(()=>enviados),
 grabar:async()=>{await page.click('#b-mic');await page.click('#rec-stop');await page.waitForSelector('#rec-ok');}};
 await fn(h);assert.deepEqual(errores,[]);}finally{await browser.close();}
}
test('audio: si se abre otro chat mientras sube, llega al cliente original',()=>conPagina(async h=>{
 await h.abrir('A');await h.grabar();await h.page.click('#rec-ok');await h.page.waitForFunction(()=>soltar.length>0);
 await h.abrir('B');await h.page.fill('#txt','borrador de B');await h.subio();
 assert.deepEqual(await h.enviados(),[{a:'A',tipo:'audio',texto:''}]);
 assert.equal(await h.page.inputValue('#txt'),'borrador de B');
 assert.match((await h.page.evaluate(()=>avisos)).at(-1),/Cliente A/);
 await h.abrir('A');assert.equal(await h.page.locator('#rec-bar').count(),0);
}));
test('foto: si se cierra la vista y se abre otro chat mientras sube, llega al original con su texto',()=>conPagina(async h=>{
 await h.abrir('A');await h.page.evaluate(()=>foto());await h.page.fill('#pa-txt','para A');await h.page.click('#pa-ok');
 await h.page.waitForFunction(()=>soltar.length>0);await h.page.evaluate(()=>cerrarModal());
 await h.abrir('B');await h.page.fill('#txt','borrador de B');await h.subio();
 assert.deepEqual(await h.enviados(),[{a:'A',tipo:'imagen',texto:'para A'}]);assert.equal(await h.page.inputValue('#txt'),'borrador de B');
}));
test('audio grabado sin enviar: no aparece en otro chat y sigue en el suyo',()=>conPagina(async h=>{
 await h.abrir('A');await h.grabar();await h.abrir('B');assert.equal(await h.page.locator('#rec-ok').count(),0);
 await h.abrir('A');await h.page.click('#rec-ok');await h.subio();assert.deepEqual((await h.enviados()).map(x=>x.a),['A']);
}));
test('cambiar de chat grabando: la grabación queda en su chat y no se envía sola',()=>conPagina(async h=>{
 await h.abrir('A');await h.page.click('#b-mic');await h.page.waitForSelector('#rec-stop');await h.abrir('B');await h.page.waitForTimeout(40);
 assert.equal(await h.page.locator('#rec-bar').count(),0);assert.deepEqual(await h.enviados(),[]);
 await h.grabar();await h.page.click('#rec-ok');await h.subio();assert.deepEqual((await h.enviados()).map(x=>x.a),['B']);
 await h.abrir('A');await h.page.waitForSelector('#rec-ok');
}));
test('si falla, avisa de qué cliente y el audio no se pierde',()=>conPagina(async h=>{
 await h.abrir('A');await h.grabar();await h.page.evaluate(()=>{falla=true;});await h.page.click('#rec-ok');await h.subio();
 const av=await h.page.evaluate(()=>avisos);assert.match(av.at(-1),/No se envió el audio a Cliente A/);assert.ok(!av.some(x=>/enviada/.test(x)));
 await h.page.evaluate(()=>{falla=false;});await h.page.click('#rec-ok');await h.subio();assert.deepEqual((await h.enviados()).map(x=>x.a),['A']);
}));
test('ventana cerrada y nota interna del chat original: no sale nada',()=>conPagina(async h=>{
 await h.abrir('A');await h.grabar();await h.page.click('#rec-ok');await h.page.waitForFunction(()=>soltar.length>0);
 await h.page.evaluate(()=>cerradas.push('A'));await h.abrir('B');await h.subio();assert.deepEqual(await h.enviados(),[]);
 await h.grabar();await h.page.evaluate(()=>{$('#interna').checked=true;});await h.page.click('#rec-ok');await h.page.waitForTimeout(40);assert.deepEqual(await h.enviados(),[]);
}));
