const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),{join}=require('node:path'),{test}=require('node:test');
const s=fs.readFileSync(join(__dirname,'..','index.html'),'utf8');
const block=(a,b)=>s.slice(s.indexOf(a),s.indexOf(b,s.indexOf(a)));
const codigo=block('const DURACION_VENTANA_WA','const sinResponder')+block('function pasosDe(r)','function resumenRapida(r)')+block('function rellenar(t,','function usoRapida(id)')+block('const _enviarRapidaUnica','\n</script>');
const pausita=()=>new Promise(r=>setImmediate(r));
function entorno(){
 const sent=[],timers=[],notes=[];let con,finish;
 const query={select:()=>query,eq:()=>query,in:()=>query,gte:()=>query,order:()=>query,limit:()=>new Promise(r=>{finish=r})};
 con=vm.createContext({VER_COMO:null,convs:[],Date,sel:{id:'A',ultimo_entrante:new Date().toISOString(),contactos:{nombre:'Ana Uno'}},editor:{},yo:{id:'u1',nombre:'Mila Dos'},vistaActual:'chats',$:()=>con.editor,toast:t=>notes.push(t),setTimeout:(fn,ms)=>timers.push({fn,ms}),pintarChipsRR(){},usoRapida(){},llamar:async(_,p)=>sent.push({...p}),sb:{from:()=>query}});
 vm.runInContext(codigo,con);
 return {con,sent,notes,timers,resolver:(r)=>finish(r),cambiar:(id,nombre)=>{con.sel={id,ultimo_entrante:new Date().toISOString(),contactos:{nombre}};con.editor={}}};
}
const dos={id:'x',pasos:[{tipo:'texto',texto:'Hola {nombre}'},{tipo:'texto',texto:'Seguimiento {nombre}'}]};
for (const volver of [false,true])test(volver?'tras salir y volver la secuencia conserva el destinatario':'cambiar de chat mantiene los mensajes pendientes en el original',async()=>{
 const e=entorno(),done=e.con.enviarRapida(dos);
 await pausita();
 e.cambiar('B','Berta');if(volver)e.cambiar('A','Ana Uno');
 e.timers.find(x=>x.ms===3000).fn();await done;
 assert.deepEqual(e.sent.map(x=>[x.conversacion_id,x.texto]),[['A','Hola Ana'],['A','Seguimiento Ana']]);
 if(!volver)assert.match(e.notes.at(-1),/completada en el chat original/);
});
test('cambiar durante validación del archivo conserva el destinatario original',async()=>{
 const e=entorno(),done=e.con.enviarRapida({id:'foto',pasos:[{tipo:'imagen',url:'archivo-ficticio'}]});
 await pausita();e.cambiar('B','Berta');e.resolver({data:[]});await done;
 assert.equal(e.sent.length,1);assert.equal(e.sent[0].conversacion_id,'A');assert.match(e.notes.at(-1),/chat original/);
});
test('normal: la cola y el doble clic conservan un solo destinatario',async()=>{
 const e=entorno(),done=e.con.enviarRapida(dos);
 await pausita();await e.con.enviarRapida(dos);
 e.timers.find(x=>x.ms===3000).fn();await done;
 assert.deepEqual(e.sent.map(x=>[x.conversacion_id,x.texto]),[['A','Hola Ana'],['A','Seguimiento Ana']]);
 assert.ok(e.notes.some(n=>/Ya se está enviando/.test(n)));
});

test('los botones que siguen al audio conservan el destinatario original',async()=>{
 const e=entorno(),done=e.con.enviarRapida({id:'audio',pasos:[{tipo:'audio',url:'audio-ficticio'}],botones:['Confirmar']});
 await pausita();e.resolver({data:[]});await pausita();e.cambiar('B','Berta');
 e.timers.find(x=>x.ms===2000).fn();await done;
 assert.deepEqual(e.sent.map(x=>[x.conversacion_id,x.tipo||'texto']),[['A','audio'],['A','texto']]);
 assert.equal(e.sent[1].botones[0],'Confirmar');
});
test('cerrar sesión para la cola antes del siguiente envío',async()=>{
 const e=entorno(),done=e.con.enviarRapida(dos);
 await pausita();vm.runInContext('sesionRapidaCerrando = true',e.con);
 e.timers.find(x=>x.ms===3000).fn();await done;
 assert.equal(e.sent.length,1);assert.match(e.notes.at(-1),/La sesión cambió/);
});
test('fallo de envío detiene lo pendiente, sin reintentos automáticos',async()=>{
 const e=entorno();let n=0;e.con.llamar=async()=>{n++;throw Error('Respuesta incierta');};
 await e.con.enviarRapida(dos);
 assert.equal(n,1);assert.match(e.notes.at(-1),/Se detuvo/);
});

test('si vence la ventana entre dos mensajes, para la secuencia del chat original',async()=>{
 const e=entorno(),ahora=Date.now();let t=ahora;
 e.con.Date=class extends Date{static now(){return t;}};
 e.con.sel.ultimo_entrante=new Date(ahora-24*3600e3+1000).toISOString();
 const done=e.con.enviarRapida(dos);await pausita();
 e.cambiar('B','Berta');t+=3000;
 e.timers.find(x=>x.ms===3000).fn();await done;
 assert.deepEqual(e.sent.map(x=>x.conversacion_id),['A']);
 assert.match(e.notes.at(-1),/ventana se cerró/);
});
