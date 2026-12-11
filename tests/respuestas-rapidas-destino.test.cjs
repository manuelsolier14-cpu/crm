const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),{join}=require('node:path'),{test}=require('node:test');
const s=fs.readFileSync(join(__dirname,'..','index.html'),'utf8');
const block=(a,b)=>s.slice(s.indexOf(a),s.indexOf(b,s.indexOf(a)));
const codigo=block('function pasosDe(r)','function resumenRapida(r)')+block('function rellenar(t,','function usoRapida(id)')+block('const _enviarRapidaUnica','\n</script>');
const pausita=()=>new Promise(r=>setImmediate(r));
function entorno(){
 const sent=[],timers=[],notes=[];let con,finish;
 const query={select:()=>query,eq:()=>query,in:()=>query,gte:()=>query,order:()=>query,limit:()=>new Promise(r=>{finish=r})};
 con=vm.createContext({sel:{id:'A',contactos:{nombre:'Ana Uno'}},editor:{},yo:{id:'u1',nombre:'Mila Dos'},vistaActual:'chats',$:()=>con.editor,toast:t=>notes.push(t),setTimeout:(fn,ms)=>timers.push({fn,ms}),pintarChipsRR(){},usoRapida(){},llamar:async(_,p)=>sent.push({...p}),sb:{from:()=>query}});
 vm.runInContext(codigo,con);
 return {con,sent,notes,timers,resolver:(r)=>finish(r),cambiar:(id,nombre)=>{con.sel={id,contactos:{nombre}};con.editor={}}};
}
const dos={id:'x',pasos:[{tipo:'texto',texto:'Hola {nombre}'},{tipo:'texto',texto:'Seguimiento {nombre}'}]};
for (const volver of [false,true])test(volver?'tras salir y volver no se reanuda el envío':'cambiar de chat detiene los mensajes pendientes',async()=>{
 const e=entorno(),done=e.con.enviarRapida(dos);
 await pausita();
 e.cambiar('B','Berta');if(volver)e.cambiar('A','Ana Uno');
 e.timers.find(x=>x.ms===3000).fn();await done;
 assert.deepEqual(e.sent.map(x=>[x.conversacion_id,x.texto]),[['A','Hola Ana']]);
 assert.match(e.notes.at(-1),/detenida/);
});
test('cambiar de chat durante validación del archivo no envía nada',async()=>{
 const e=entorno(),done=e.con.enviarRapida({id:'foto',pasos:[{tipo:'imagen',url:'archivo-ficticio'}]});
 await pausita();e.cambiar('B','Berta');e.resolver({data:[]});await done;
 assert.equal(e.sent.length,0);assert.match(e.notes.at(-1),/cancelada/);
});
test('normal: la cola y el doble clic conservan un solo destinatario',async()=>{
 const e=entorno(),done=e.con.enviarRapida(dos);
 await pausita();await e.con.enviarRapida(dos);
 e.timers.find(x=>x.ms===3000).fn();await done;
 assert.deepEqual(e.sent.map(x=>[x.conversacion_id,x.texto]),[['A','Hola Ana'],['A','Seguimiento Ana']]);
 assert.ok(e.notes.some(n=>/Ya se está enviando/.test(n)));
});
