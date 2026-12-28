const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const s=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');const i=s.indexOf('function estadoConexiones(');
const con=vm.createContext({});vm.runInContext(s.slice(i,s.indexOf('async function vistaConexiones',i)),con);
const ahora=Date.parse('2026-12-28T05:00:00Z');const f=(...a)=>JSON.parse(JSON.stringify(con.estadoConexiones(...a,ahora)));
test('con pedidos recientes y páginas activas, todo figura conectado',()=>{
 const r=f({shopify:{webhook_listo:false}},[{activo:true,suscrita:true,ig_id:'1',ig_usuario:'unboxperu.oficial'},{activo:true,suscrita:true}],'2026-12-28T02:02:12Z',null);
 assert.equal(r.shopify.ok,true);assert.equal(r.facebook.n,2);assert.deepEqual(r.instagram,{ok:true,cuentas:['@unboxperu.oficial']});
});
test('sin datos o con páginas apagadas, no figura conectado',()=>{
 const r=f({},[{activo:false,suscrita:true,ig_id:'1'},{activo:true,suscrita:false}],'2026-12-20T00:00:00Z',null);
 assert.equal(r.shopify.ok,false);assert.equal(r.facebook.ok,false);assert.equal(r.instagram.ok,false);
 assert.equal(f({},null,null,null).shopify.ultimo,null);
});
