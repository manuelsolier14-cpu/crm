const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const s=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');
const bloque=(a,b)=>{const i=s.indexOf(a);assert.ok(i>=0,a);return s.slice(i,s.indexOf(b,i));};
test('prender o apagar el bot y abrir otro chat mientras guarda: solo cambia el chat original',async()=>{
 let soltar;const ids=[];const A={id:'A',modo_ia:'piloto'},B={id:'B',modo_ia:'piloto'};
 const con=vm.createContext({sel:A,convs:[A,B],toast(){},pintarCabecera(){},pintarBanner(){},recargar(){},sb:{from:()=>({update:()=>({eq:(_,id)=>{ids.push(id);return new Promise(r=>{soltar=()=>r({error:null});});}})})}});
 vm.runInContext(bloque('async function actualizarConv(','let ultimoDia'),con);
 const p=con.actualizarConv({modo_ia:'copiloto'});con.sel=B;soltar();await p;
 assert.deepEqual(ids,['A']);assert.equal(A.modo_ia,'copiloto');assert.equal(B.modo_ia,'piloto');
});
test('«Ya lo atiendo» y abrir otro chat mientras guarda: no quita la etiqueta del otro cliente',async()=>{
 let soltar;const borrados=[];const A={id:'A',alerta_asesora:'x'},B={id:'B',alerta_asesora:'y'},boton={};
 const con=vm.createContext({sel:A,etiquetas:[{id:'e',nombre:'🔔 Atender ya'}],esc:String,pintarBanner(){},recargar(){},$:q=>q==='#alerta-ok'?boton:{insertAdjacentHTML(){}},
  sb:{from:t=>({update:()=>({eq:()=>new Promise(r=>{soltar=()=>r({});})}),delete:()=>({eq:(_,id)=>{borrados.push(id);return {eq:async()=>({})};}})})}});
 vm.runInContext('let _pintarBannerA=()=>{};'+bloque('pintarBanner = function (...a) {\n  _pintarBannerA','// Gasto del bot'),con);
 con.pintarBanner();const p=boton.onclick();con.sel=B;soltar();await p;
 assert.deepEqual(borrados,['A']);assert.equal(A.alerta_asesora,null);assert.equal(B.alerta_asesora,'y');
});
