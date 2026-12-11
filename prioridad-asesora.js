(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.BOXY_PRIORIDAD = api;
})(globalThis, function () {
  'use strict';
  const UUID=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
  const PENDIENTES=['pendiente','por_adelantar','por_validar'], CONFIRMADOS=['confirmado','en_preparacion','validado_hoy'];
  const CHAT='conversaciones!pedidos_conversacion_id_fkey!inner(id,asignada_a,estado,contactos(nombre),conversacion_etiquetas(etiquetas(nombre)))';
  const COLS='id,numero,estado,adelanto,asesora_id,conversacion_id,confirmado_at,created_at,erp_pedido_id,erp_sync_at,erp_sync_error,'+CHAT;
  const esc=(s)=>String(s??'').replace(/[&<>"']/g,(c)=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const hora=new Intl.DateTimeFormat('es-PE',{timeZone:'America/Lima',day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'});
  function propio(p,uid) {
    return p && UUID.test(p.id||'') && UUID.test(p.conversacion_id||'') && p.conversaciones?.id===p.conversacion_id &&
      p.conversaciones.asignada_a===uid && (p.asesora_id==null||p.asesora_id===uid);
  }
  const ERP_CANCELADO=new Set(['cancelado','rechazado','anulado','devuelto']);
  const ERP_CONFIRMADO=new Set(['confirmado','preparado','en_preparacion','enviado','entregado','despachado']);
  const ERP_SIN_CONFIRMAR=new Set(['por_asignar','por_contactar','contactado','pendiente','por_validar']);
  function armarEventos(pedidos,pagos,uid,ahora=Date.now(),espejo=[]){
    if(!UUID.test(uid||''))return [];
    const propios=new Map((pedidos||[]).filter(p=>propio(p,uid)).map(p=>[p.id,p])), porChat=new Map(), abonos=new Map();
    const erp=new Map(espejo.map(e=>[e.id,e]));
    for(const g of pagos||[]){
      const p=propios.get(g.pedido_id);
      if(!p||!UUID.test(g.id||'')||(g.conversacion_id&&g.conversacion_id!==p.conversacion_id)||!(Number(p.adelanto)>0)||!(Number(g.monto)>0))continue;
      const ts=Date.parse(g.created_at),conf=Date.parse(p.confirmado_at);
      if(!Number.isFinite(ts)||ts>ahora||(Number.isFinite(conf)&&ts>conf))continue;
      const arr=abonos.get(p.id)||[];if(!arr.some(a=>a.id===g.id))arr.push(g);abonos.set(p.id,arr);
    }
    function anotar(p,titulo,rango,ts){
      if(!Number.isFinite(ts))ts=Date.parse(p.created_at)||ahora;
      if(ts>ahora)return;
      const chat=p.conversacion_id, anterior=porChat.get(chat);
      if(anterior&&(anterior.rango>rango||(anterior.rango===rango&&anterior.ts>=ts)))return;
      porChat.set(chat,{key:chat,ts,titulo,rango,pedido:p.numero,chat,nombre:p.conversaciones.contactos?.nombre||'Cliente'});
    }
    for(const p of propios.values()){
      const a=abonos.get(p.id)||[], reciente=Math.max(...a.map(x=>Date.parse(x.created_at))), confirmacion=Date.parse(p.confirmado_at);
      const e=erp.get(p.erp_pedido_id), estadoErp=e?.estado;
      if(ERP_CANCELADO.has(estadoErp))continue;
      const confirmadoErp=ERP_CONFIRMADO.has(estadoErp)||Number.isFinite(Date.parse(e?.confirmado_en));
      const aCentavos=n=>n==null||n===''?NaN:Math.round(Number(n)*100);
      const importeERP=aCentavos(e?.adelanto), esperado=aCentavos(p.adelanto);
      const importeRecibido=a.reduce((m,g)=>m+aCentavos(g.monto),0);
      // Unbox refleja el abono independientemente del estado comercial del pedido.
      // No dejar que una validación local sin marcar o un error de confirmación
      // conviertan un adelanto ya registrado en un nuevo aviso de pago.
      const importeConEvidencia=a.length?Math.min(esperado,importeRecibido):esperado;
      const adelantoRegistrado=importeERP>0 && (importeConEvidencia>0
        ? importeERP>=importeConEvidencia : !a.length);
      const confirmadoLocal=CONFIRMADOS.includes(p.estado);
      if(confirmadoLocal && !confirmadoErp && (p.erp_sync_error || !p.erp_pedido_id || ERP_SIN_CONFIRMAR.has(estadoErp) || (Number.isFinite(confirmacion) && (Date.parse(p.erp_sync_at)||0)<confirmacion))){
        anotar(p,'Falta confirmar en Unbox',3,confirmacion);
      }
      if(adelantoRegistrado)continue;
      if(a.length){
        const validado=a.every(x=>x.validado===true);
        const diferencia=Number.isFinite(importeERP)&&importeERP<importeConEvidencia;
        if((confirmadoLocal||validado) && ((confirmadoLocal&&!p.erp_pedido_id)||p.erp_sync_error||diferencia)){
          anotar(p,'Adelanto pendiente de subir',5,reciente);
        }else if(!confirmadoLocal && PENDIENTES.includes(p.estado) && !validado){
          anotar(p,'Adelanto por validar',4,reciente);
        }else if(!confirmadoLocal && !confirmadoErp && PENDIENTES.includes(p.estado) && validado){
          anotar(p,'Falta confirmar el pedido',3,reciente);
        }
      }else if(!confirmadoErp && PENDIENTES.includes(p.estado) && p.conversaciones.conversacion_etiquetas?.some(t=>String(t.etiquetas?.nombre||'').toLowerCase().replace(/[^a-z ]/g,'').trim()==='adelanto enviado')){
        anotar(p,'Adelanto marcado, falta registrar',4,Date.parse(p.created_at));
      }
    }
    return [...porChat.values()].sort((a,b)=>b.rango-a.rango||b.ts-a.ts||a.key.localeCompare(b.key));
  }
  async function consultar(sb,uid,ahora=Date.now()){
    if(!UUID.test(uid||''))return [];
    const propia=()=>sb.from('pedidos').select(COLS).eq('conversaciones.asignada_a',uid).or('asesora_id.eq.'+uid+',asesora_id.is.null');
    const [activos,confirmados]=await Promise.all([
      propia().in('estado',PENDIENTES).gt('adelanto',0).order('created_at',{ascending:false}).limit(350),
      propia().in('estado',CONFIRMADOS).order('confirmado_at',{ascending:false}).limit(350),
    ]);
    if(activos.error||confirmados.error)throw Error('Mis prioridades no disponible');
    const pedidos=[...(activos.data||[]),...(confirmados.data||[])].filter(p=>propio(p,uid));
    const ids=[...new Set(pedidos.filter(p=>Number(p.adelanto)>0).map(p=>p.id))], pagos=[];
    const erpIds=[...new Set(pedidos.map(p=>p.erp_pedido_id).filter(x=>UUID.test(x||'')))], erp=[];
    const leerPagos=async()=>{
      for(let i=0;i<ids.length;i+=75){
        const r=await sb.from('pagos').select('id,pedido_id,conversacion_id,monto,validado,created_at').in('pedido_id',ids.slice(i,i+75)).gt('monto',0).order('created_at',{ascending:false}).limit(350);
        if(r.error)throw Error('Mis prioridades no disponible');
        pagos.push(...(r.data||[]));
      }
    };
    const leerErp=async()=>{
      for(let i=0;i<erpIds.length;i+=75){
        const r=await sb.from('erp_pedidos').select('id,estado,confirmado_en,adelanto').in('id',erpIds.slice(i,i+75));
        if(r.error)throw Error('No se pudo verificar el estado de Unbox');
        erp.push(...(r.data||[]));
      }
    };
    await Promise.all([leerPagos(),leerErp()]);
    return armarEventos(pedidos,pagos,uid,ahora,erp);
  }
  function iniciar({sb,elemento,obtenerYo,abrirChat,alActualizar=()=>{}}){
    if(!elemento)return null;
    let eventos=[],uid='',error=false,cargando=null,firma='',detenido=false,ultima=0;
    function pintar(){
      if(detenido)return;
      elemento.classList.toggle('hidden',!uid);
      if(!uid){elemento.innerHTML='';return;}
      const abiertos=eventos,abierto=elemento.querySelector('details')?.open??true;
      const avisos=abiertos.map(e=>`<div class="prioridad-item"><button type="button" class="btn sm" data-prioridad="${esc(e.key)}" data-abrir-prioridad><b>${esc(e.nombre)}</b> · ${esc(e.titulo)}${e.pedido?' · #'+esc(e.pedido):''} <small>${esc(hora.format(e.ts))}</small></button></div>`).join('');
      elemento.innerHTML=`<details ${abierto?'open':''}><summary>🔔 <b>Mis prioridades</b> <span aria-live="polite">(${abiertos.length})</span></summary><div class="prioridad-items">${error?'<p>No se pudo actualizar. Mostrando lo último disponible.</p>':''}${avisos||'<p>No hay adelantos ni confirmaciones pendientes.</p>'}</div></details>`;
    }
    const click=(ev)=>{
      const b=ev.target.closest('button[data-prioridad]'),e=b&&eventos.find(x=>x.key===b.dataset.prioridad);
      if(!e||obtenerYo()?.id!==uid||obtenerYo()?.rol!=='asesora')return;
      if(b.hasAttribute('data-abrir-prioridad')){void Promise.resolve(abrirChat(e.chat)).catch(()=>{});return;}

    };
    elemento.addEventListener('click',click);
    function refrescar(forzar=false){
      if(detenido)return;
      const persona=obtenerYo(),id=persona?.rol==='asesora'&&UUID.test(persona.id||'')?persona.id:'';
      if(uid!==id){uid=id;eventos=[];error=false;firma='';ultima=0;alActualizar([],false);pintar();}
      if(!id||cargando||(!forzar&&Date.now()-ultima<4000))return cargando;
      ultima=Date.now();
      cargando=(async()=>{
        try{
          const datos=await consultar(sb,id);
          if(detenido||id!==uid||obtenerYo()?.id!==id||obtenerYo()?.rol!=='asesora')return;
          const f=JSON.stringify(datos);
          if(f!==firma||error){error=false;firma=f;eventos=datos;alActualizar(eventos,true);pintar();}
        }catch{if(uid===id){error=true;pintar();}}
      })().finally(()=>{cargando=null;if(uid!==id)refrescar(true);});
      return cargando;
    }
    const foco=()=>refrescar(true);

    const timer=setInterval(()=>{if(!document.hidden)refrescar();},45000);
    window.addEventListener('focus',foco);
    refrescar();
    return{refrescar,detener(){detenido=true;clearInterval(timer);elemento.removeEventListener('click',click);window.removeEventListener('focus',foco);elemento.innerHTML='';elemento.classList.add('hidden');}};
  }
  return{armarEventos,consultar,iniciar};
});
