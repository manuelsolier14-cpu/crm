const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const s=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');const i=s.indexOf('function datosRegistroMeta(');
const con=vm.createContext({});vm.runInContext(s.slice(i,s.indexOf('async function conectarWA(',i)),con);
test('coexistencia: Meta solo devuelve la cuenta y se acepta sin el número',()=>{
 const r=con.datosRegistroMeta({event:'FINISH_WHATSAPP_BUSINESS_APP_ONBOARDING',data:{waba_id:'9'}});
 assert.equal(r.waba_id,'9');assert.equal(r.enCelular,true);assert.equal(r.phone_number_id,undefined);
});
test('formato nuevo de Meta y número normal por API',()=>{
 assert.equal(con.datosRegistroMeta({event:'FINISH',data:{messaging_account_ids:['7'],phone_number_id:'1',is_on_biz_app:true}}).waba_id,'7');
 const r=con.datosRegistroMeta({event:'FINISH',data:{waba_id:'3',phone_number_id:'4'}});assert.equal(r.enCelular,false);assert.equal(r.phone_number_id,'4');
});
