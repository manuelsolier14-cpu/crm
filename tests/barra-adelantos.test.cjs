const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {chromium}=require('playwright');
const html=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');
const i=html.indexOf('/* ===== Alerta: clientes que YA ADELANTARON'),codigo=html.slice(i,html.indexOf('</script>',i));
test('la barra de adelantos no tapa el chat, se oculta con la X y vuelve si hay otro cliente',async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--no-sandbox']});
 try{
 const page=await browser.newPage({viewport:{width:1200,height:800}});const errores=[];page.on('pageerror',e=>errores.push(e.message));
 await page.route('http://crm.test/',r=>r.fulfill({contentType:'text/html',body:'<style>html,body{margin:0;height:100%}.hidden{display:none!important}#main{height:100%;display:flex;flex-direction:column}#v{flex:1;min-height:0;display:flex;flex-direction:column}#msgs{flex:1}</style><div id="main"><div id="v"><div id="msgs"></div><div id="composer"><button id="mic">mic</button><button id="enviar">Enviar</button></div></div></div>'}));
 const montar=async()=>{await page.goto('http://crm.test/');await page.addScriptTag({content:`
 const $=s=>document.querySelector(s);let sel=null,yo={id:'yo',rol:'asesora'},equipo=[];window.modales=0;window.datos=[{pedido_id:'a',horas:1}];window.mics=0;$('#mic').onclick=()=>mics++;
 const sb={rpc:async()=>({data:datos})},toast=()=>{},din=x=>x,esc=x=>x,sonarAviso=()=>{},parpadearTitulo=()=>{},abrirModal=()=>{modales++;return{};};let pintarBanner=()=>{};
 ${codigo}`});await page.waitForSelector('#ad-bar',{state:'attached'});};
 const visible=()=>page.locator('#ad-bar').isVisible();
 await montar();assert.equal(await visible(),true);
 await page.click('#mic');assert.equal(await page.evaluate(()=>mics),1);
 const b=await page.locator('#ad-bar').boundingBox(),c=await page.locator('#v').boundingBox();
 assert.ok(b.y+b.height<=c.y+0.5);assert.ok(c.y+c.height<=800.5);
 await page.click('#ad-bar .ad-ver');await page.waitForFunction(()=>modales===1);
 await page.click('#ad-bar .ad-x');assert.equal(await visible(),false);assert.equal(await page.evaluate(()=>modales),1);
 await page.evaluate(()=>revisarAdelantos());assert.equal(await visible(),false);
 await montar();assert.equal(await visible(),false);
 await page.evaluate(()=>{datos.push({pedido_id:'b',horas:1});return revisarAdelantos();});assert.equal(await visible(),true);
 await page.click('#ad-bar .ad-x');
 await page.evaluate(()=>{const r=Date.now;Date.now=()=>r()+31*60e3;return revisarAdelantos();});assert.equal(await visible(),true);
 await page.evaluate(()=>{datos.length=0;return revisarAdelantos();});assert.equal(await visible(),false);
 assert.deepEqual(errores,[]);
 }finally{await browser.close();}
});
