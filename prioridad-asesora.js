(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.BOXY_PRIORIDAD = api;
})(globalThis, function () {
  'use strict';
  const VENTANA=7*86400000, UUID=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
  const PENDIENTES=['pendiente','por_adelantar','por_validar'], CONFIRMADOS=['confirmado','en_preparacion','validado_hoy'];
  const CHAT='conversaciones!pedidos_conversacion_id_fkey!inner(id,asignada_a,contactos(nombre))';
  const COLS='id,numero,estado,adelanto,asesora_id,conversacion_id,confirmado_at,'+CHAT;
  const esc=(s)=>String(s??'').replace(/[&<>"']/g,(c)=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const hora=new Intl.DateTimeFormat('es-PE',{timeZone:'America/Lima',day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'});
  function propio(p,uid) {
    return p && UUID.test(p.id||'') && UUID.test(p.conversacion_id||'') && p.conversaciones?.id===p.conversacion_id &&
      p.conversaciones.asignada_a===uid && (p.asesora_id==null||p.asesora_id===uid);
  }
  function armarEventos(pedidos,pagos,uid,ahora=Date.now()){
    if(!UUID.test(uid||''))return [];
    const propios=new Map((pedidos||[]).filter(p=>propio(p,uid)).map(p=>[p.id,p])), vistos=new Map();
    function anotar(p,key,ts,titulo,urgente=false){
      if(Number.isFinite(ts)&&ts<=ahora&&ts>=ahora-VENTANA)vistos.set(key,{key,ts,titulo,urgente,pedido:p.numero,chat:p.conversacion_id,nombre:p.conversaciones.contactos?.nombre||'Cliente'});
    }
    for(const p of propios.values()) if(CONFIRMADOS.includes(p.estado)){
      const ts=Date.parse(p.confirmado_at);anotar(p,'c:'+p.id+':'+ts,ts,'Pedido confirmado');
    }
    for(const g of pagos||[]){
      const p=propios.get(g.pedido_id);
      if(!p||!UUID.test(g.id||'')||(g.conversacion_id&&g.conversacion_id!==p.conversacion_id)||!(Number(p.adelanto)>0)||!(Number(g.monto)>0))continue;
      const ts=Date.parse(g.created_at),conf=Date.parse(p.confirmado_at);
      if((Number.isFinite(conf)&&ts>conf)||(!Number.isFinite(conf)&&!PENDIENTES.includes(p.estado)))continue;
      anotar(p,'p:'+g.id+':'+(g.validado===true?'v':'p'),ts,g.validado===true?'Adelanto validado':'Comprobante por validar',g.validado!==true);
    }
    return [...vistos.values()].sort((a,b)=>Number(b.urgente)-Number(a.urgente)||b.ts-a.ts||a.key.localeCompare(b.key));
  }
  async function consultar(sb,uid,ahora=Date.now()){
    if(!UUID.test(uid||''))return [];
    const desde=new Date(ahora-VENTANA).toISOString();
    const propia=()=>sb.from('pedidos').select(COLS).eq('conversaciones.asignada_a',uid).or('asesora_id.eq.'+uid+',asesora_id.is.null');
    const [activos,confirmados]=await Promise.all([
      propia().in('estado',PENDIENTES).gt('adelanto',0).order('created_at',{ascending:false}).limit(350),
      propia().in('estado',CONFIRMADOS).gte('confirmado_at',desde).order('confirmado_at',{ascending:false}).limit(350),
    ]);
    if(activos.error||confirmados.error)throw Error('Mis prioridades no disponible');
    const pedidos=[...(activos.data||[]),...(confirmados.data||[])].filter(p=>propio(p,uid));
    const ids=[...new Set(pedidos.filter(p=>Number(p.adelanto)>0).map(p=>p.id))], pagos=[];
    for(let i=0;i<ids.length;i+=75){
      const r=await sb.from('pagos').select('id,pedido_id,conversacion_id,monto,validado,created_at').in('pedido_id',ids.slice(i,i+75)).gt('monto',0).gte('created_at',desde).order('created_at',{ascending:false}).limit(350);
      if(r.error)throw Error('Mis prioridades no disponible');pagos.push(...(r.data||[]));
    }
    return armarEventos(pedidos,pagos,uid,ahora);
  }
  function iniciar({sb,elemento,obtenerYo,abrirChat,soloLectura=false}){
    if(!elemento)return null;
    let eventos=[],uid='',error=false,cargando=null,firma='',vistos={},detenido=false,ultima=0;
    function cargarVistos(){
      if(soloLectura)return {};
      try{return Object.fromEntries(Object.entries(JSON.parse(localStorage.getItem('boxy_prioridad:'+uid)||'{}')).filter(([,t])=>t>=Date.now()-VENTANA));}
      catch{return vistos;}
    }
    function pintar(){
      if(detenido)return;
      elemento.classList.toggle('hidden',!uid);
      if(!uid){elemento.innerHTML='';return;}
      const abiertos=eventos.filter(e=>!vistos[e.key]),abierto=elemento.querySelector('details')?.open??true;
      const avisos=abiertos.map(e=>`<div class="prioridad-item"><button type="button" class="btn sm" data-prioridad="${esc(e.key)}" data-abrir-prioridad><b>${esc(e.nombre)}</b> · ${esc(e.titulo)}${e.pedido?' · #'+esc(e.pedido):''} <small>${esc(hora.format(e.ts))}</small></button>${soloLectura?'':`<button type="button" class="btn sm" data-prioridad="${esc(e.key)}" data-revisar-prioridad aria-label="Marcar aviso como revisado" title="Marcar aviso como revisado">✓</button>`}</div>`).join('');
      elemento.innerHTML=`<details ${abierto?'open':''}><summary>🔔 <b>Mis prioridades</b> <span aria-live="polite">(${abiertos.length})</span></summary><div class="prioridad-items">${error?'<p>No se pudo actualizar. Mostrando lo último disponible.</p>':''}${avisos||'<p>No hay avisos pendientes de los últimos 7 días.</p>'}</div></details>`;
    }
    const click=(ev)=>{
      const b=ev.target.closest('button[data-prioridad]'),e=b&&eventos.find(x=>x.key===b.dataset.prioridad);
      if(!e||obtenerYo()?.id!==uid||obtenerYo()?.rol!=='asesora')return;
      if(b.hasAttribute('data-abrir-prioridad')){void Promise.resolve(abrirChat(e.chat)).catch(()=>{});return;}
      if(!soloLectura&&b.hasAttribute('data-revisar-prioridad')){
        vistos={...cargarVistos(),[e.key]:Date.now()};try{localStorage.setItem('boxy_prioridad:'+uid,JSON.stringify(vistos));}catch{}pintar();
      }
    };
    elemento.addEventListener('click',click);
    function refrescar(forzar=false){
      if(detenido)return;
      const persona=obtenerYo(),id=persona?.rol==='asesora'&&UUID.test(persona.id||'')?persona.id:'';
      if(uid!==id){uid=id;eventos=[];error=false;firma='';vistos={};ultima=0;if(id)vistos=cargarVistos();pintar();}
      if(!id||cargando||(!forzar&&Date.now()-ultima<4000))return cargando;
      ultima=Date.now();
      cargando=(async()=>{
        try{
          const datos=await consultar(sb,id);
          if(detenido||id!==uid||obtenerYo()?.id!==id||obtenerYo()?.rol!=='asesora')return;
          const f=JSON.stringify(datos);
          if(f!==firma||error){error=false;firma=f;eventos=datos;pintar();}
        }catch{if(uid===id){error=true;pintar();}}
      })().finally(()=>{cargando=null;if(uid!==id)refrescar(true);});
      return cargando;
    }
    const foco=()=>refrescar(true);
    const storage=(e)=>{if(uid&&e.key==='boxy_prioridad:'+uid){vistos=cargarVistos();pintar();}};
    const timer=setInterval(()=>{if(!document.hidden)refrescar();},45000);
    window.addEventListener('focus',foco);window.addEventListener('storage',storage);
    refrescar();
    return{refrescar,detener(){detenido=true;clearInterval(timer);elemento.removeEventListener('click',click);window.removeEventListener('focus',foco);window.removeEventListener('storage',storage);elemento.innerHTML='';elemento.classList.add('hidden');}};
  }
  return{armarEventos,consultar,iniciar};
});
