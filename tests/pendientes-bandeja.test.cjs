const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),{join}=require('node:path');
const html=fs.readFileSync(join(__dirname,'..','index.html'),'utf8');
const i=html.indexOf('function pintarLista() {'),j=html.indexOf("$('#chats').addEventListener",i);
const k=html.indexOf('function actualizarNumeroPendientes(){'),l=html.indexOf('function configurarPrioridadBandeja(){',k);
test('Pendientes aparece junto a Humano y Bot y filtra solo los chats con acción',()=>{
 assert.doesNotMatch(html,/id="prioridad-asesora"/);
 assert.match(html,/data-m="humano".*data-m="bot".*data-m="pendientes"/);
 const campo={'#buscar':{value:''},'#chats':{},'#n-pendientes':{}};
 const ctx=vm.createContext({$:x=>campo[x],tabModo:'pendientes',pendientesListos:false,sel:null,chatsPendientes:[],visiblesBase:()=>[{id:'ajeno',contactos:{nombre:'Otro'}}],coincide:(c,q)=>c.contactos?.nombre.toLowerCase().includes(q.toLowerCase()),esc:x=>x,iniciales:x=>x[0]});
 vm.runInContext(html.slice(i,j)+html.slice(k,l),ctx);
 ctx.actualizarNumeroPendientes();assert.equal(campo['#n-pendientes'].textContent,'—');
 ctx.chatsPendientes=[{chat:'A',nombre:'Ana',titulo:'Adelanto por validar',pedido:'U-1'},{chat:'B',nombre:'Belén',titulo:'Falta confirmar en Unbox'}];ctx.pendientesListos=true;
 ctx.actualizarNumeroPendientes();ctx.pintarLista();
 assert.equal(campo['#n-pendientes'].textContent,'2');assert.equal(campo['#chats'].innerHTML.match(/data-id="A"/g)?.length,1);assert.doesNotMatch(campo['#chats'].innerHTML,/Otro/);
 campo['#buscar'].value='Belén';ctx.pintarLista();
 assert.match(campo['#chats'].innerHTML,/data-id="B"/);assert.doesNotMatch(campo['#chats'].innerHTML,/data-id="A"/);
 ctx.chatsPendientes=[];campo['#buscar'].value='';ctx.actualizarNumeroPendientes();ctx.pintarLista();
 assert.equal(campo['#n-pendientes'].textContent,'0');assert.match(campo['#chats'].innerHTML,/No hay adelantos/);
});
