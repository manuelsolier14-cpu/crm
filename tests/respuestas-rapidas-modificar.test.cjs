const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),{join}=require('node:path'),{test}=require('node:test');
const s=fs.readFileSync(join(__dirname,'..','index.html'),'utf8');
const block=(a,b)=>s.slice(s.indexOf(a),s.indexOf(b,s.indexOf(a)));
const codigo=block('const TIPOS_RR','const ACEPTA_RR')+block('function pasosDe(r)','function iconosPasos(r)')+block('function rellenar(t,','let sesionRapidaCerrando');
function entorno(){
 const enviados=[],els={};
 const el=k=>els[k]||(els[k]={value:'',textContent:'',style:{},classList:{toggle(){}},focus(){}});
 const con=vm.createContext({console,esc:x=>String(x).replace(/</g,'&lt;'),ic:()=>'',esJefa:()=>false,esMia:()=>false,toast(){},sel:{id:'A'},yo:{nombre:'Nicole X'},destino:{id:'A',cliente:'Juan',asesora:'Nicole'},abrirModal:h=>{con.html=h;return{style:{}}},cerrarModal(){},$:k=>el(k),$$:()=>[],enviarRapida:async r=>enviados.push(r)});
 vm.runInContext('const destinoRapida=()=>destino;const sigueEnDestinoRapida=d=>sel.id===d.id;'+codigo+';globalThis.mod=modificarRapida;globalThis.cuerpo=cuerpoRapidaFicha;globalThis.ab=rrAbiertas;',con);
 return{con,enviados,els};
}
test('modificar envía al cliente sin tocar la respuesta guardada',async()=>{
 const e=entorno(),r={id:'r',nombre:'USO',pasos:[{tipo:'texto',texto:'Hola {nombre}'}]};
 e.con.mod(r);await e.els['#rm-ok'].onclick();
 assert.equal(e.enviados[0].pasos[0].texto,'Hola Juan');assert.equal(e.enviados[0].id,'r');assert.equal(r.pasos[0].texto,'Hola {nombre}');
});
test('si cambió de chat no se envía',async()=>{
 const e=entorno();e.con.mod({id:'r',nombre:'USO',texto:'Hola'});e.con.sel={id:'B'};await e.els['#rm-ok'].onclick();
 assert.equal(e.enviados.length,0);assert.match(e.els['#rm-err'].textContent,/Cambiaste de chat/);
});
test('la ficha resume y al abrir muestra todo',()=>{
 const e=entorno(),largo='a'.repeat(150)+'FIN',r={id:'r',pasos:[{tipo:'texto',texto:largo},{tipo:'texto',texto:'<b>dos'}]};
 assert.ok(!e.con.cuerpo(r).includes('FIN'));e.con.ab.add('r');const h=e.con.cuerpo(r);
 assert.ok(h.includes('FIN')&&h.includes('&lt;b>dos')&&h.includes('Ver menos'));
});
