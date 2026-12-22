const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {chromium}=require('playwright');
const html=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');
const bloque=(ini,fin)=>{const i=html.indexOf(ini);assert.ok(i>=0,ini);const j=html.indexOf(fin,i);assert.ok(j>i,fin);return html.slice(i,j);};
const composer=bloque('    <div id="composer" style="position:relative">','`;\n  // Antes de cargar nada').replace(/\$\{ic\([^)]*\)\}/g,'');
const eventos=bloque("  $('#enviar').onclick = ","  $('#b-rapidas').onclick");
const restaurar=bloque('  // Antes de cargar nada: si este chat quedó','  const historial = comenzarHistorialChat');
test('la nota interna nunca llega al cliente y el modo se queda puesto por chat',async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--no-sandbox']});
 try{
 const page=await browser.newPage();const errores=[];page.on('pageerror',e=>errores.push(e.message));
 await page.route('http://crm.test/',r=>r.fulfill({contentType:'text/html',body:'<div id="chat"></div>'}));
 const montar=async()=>{await page.goto('http://crm.test/');await page.addScriptTag({content:`
 const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)],ic=()=>'';let sel=null,VER_COMO=null,yo={id:'yo'},historialChat=null;
 window.notas=[];window.enviados=[];window.avisos=[];
 const sb={from:()=>({insert:f=>({select:()=>({single:async()=>{notas.push(f);return{data:{id:1},error:null};}})})})};
 const llamar=async(fn,b)=>{enviados.push(b);},toast=t=>avisos.push(t),ventanaWhatsAppCerrada=()=>false,actualizarVentanaChat=()=>{},cerrarPop=()=>{},abrirRapidas=()=>{},pintarLista=()=>{},pintarCabecera=()=>{},historialSigueActual=()=>false,aplicarHistorialChat=()=>{},activarDesplazamientoPlantillas=()=>{},aplicarPermisoComposer=()=>{},enviarPlantillaChat=()=>{};
 ${bloque('const NOTAS_MODO =','async function abrir(id) {')}
 async function abrir(id){sel={id};$('#chat').innerHTML=\`${composer}\`;${restaurar}${eventos}$('#composer').insertAdjacentHTML('afterbegin','<div id="chips-rr"><button onclick="enviados.push(1)">Rápida</button></div>');}
 ${bloque('async function enviar(extra) {','const EMOJIS')}
 ${bloque('const _abrirChat2 = abrir;','/* ---------- ficha: sin datos repetidos')}
 window.abrirT=id=>abrir(id);window.adj=()=>enviar({tipo:'imagen',media_url:'x'});`});};
 const n=()=>page.evaluate(()=>[notas.map(x=>x.texto),enviados.map(x=>x.texto??x)]);
 const nota=()=>page.locator('#modo-comp [data-m=nota]'),resp=()=>page.locator('#modo-comp [data-m=resp]');
 await montar();await page.evaluate(()=>abrirT('A'));
 await nota().click();
 await page.fill('#txt','con clic');await page.click('#enviar');
 await page.fill('#txt','con enter');await page.press('#txt','Enter');
 assert.deepEqual(await n(),[['con clic','con enter'],[]]);
 await page.click('#chips-rr button');await page.evaluate(()=>adj());
 assert.deepEqual((await n())[1],[]);
 // sigue en nota al cambiar de chat y volver, con lo que estaba escribiendo; el otro chat responde normal
 await page.fill('#txt','a medias');
 await page.evaluate(()=>abrirT('B'));assert.equal(await page.isChecked('#interna'),false);
 await page.fill('#txt','hola B');await page.click('#enviar');
 assert.deepEqual((await n())[1],['hola B']);
 await page.evaluate(()=>abrirT('A'));
 assert.equal(await page.isChecked('#interna'),true);assert.equal(await page.inputValue('#txt'),'a medias');
 assert.match(await nota().getAttribute('class'),/on/);assert.match(await page.innerText('#enviar'),/Guardar nota/);
 // y al recargar la página
 await montar();await page.evaluate(()=>abrirT('A'));assert.equal(await page.isChecked('#interna'),true);
 await page.click('#enviar');assert.deepEqual(await n(),[['a medias'],[]]);assert.equal(await page.inputValue('#txt'),'');
 // solo al tocar «Responder al cliente» vuelve a escribirle
 await resp().click();await page.fill('#txt','hola A');await page.press('#txt','Enter');
 assert.deepEqual(await n(),[['a medias'],['hola A']]);
 await page.evaluate(()=>abrirT('A'));assert.equal(await page.isChecked('#interna'),false);
 assert.deepEqual(errores,[]);
 }finally{await browser.close();}
});
