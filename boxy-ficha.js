/* =====================================================================
   BOXY · Ficha del cliente (solo en la copia de prueba)
   1) Etiquetas: buscador + cuadro compacto que se agranda solo si se pide
   2) Pedido en curso con el estilo de Unbox System (secciones con lápiz)
   3) Datos del cliente ordenados y sin desbordes
   ===================================================================== */
(function () {
  'use strict';
  if (!window.BOXY_V2 || typeof pintarTagsFicha !== 'function') return;
  const guarda = (k, v) => { try { localStorage.setItem(k, v); } catch (_) {} };
  const lee = (k) => { try { return localStorage.getItem(k); } catch (_) { return null; } };
  const norm = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  Object.assign(ICON, {
    telefono: '<path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.5 2.1L8 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2z"/>',
    copiar: '<rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
    guardar: '<path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/><path d="M17 21v-8H7v8M7 3v5h8"/>',
    rayo: '<path d="M13 2 3 14h9l-1 8 10-12h-9l1-8z"/>',
  });
  const I = (n) => (typeof ic === 'function' ? ic(n) : '');

  /* ---------------------------------------------------------------
     1) ETIQUETAS: buscador y cuadro compacto
     --------------------------------------------------------------- */
  let TGQ = '';
  let TGABIERTO = lee('bx_tags_abierto') === '1';
  function montarBuscador() {
    const box = $('#tags-ficha'); if (!box || $('#bx-tgbar')) return;
    box.insertAdjacentHTML('beforebegin', `<div id="bx-tgbar"><span class="bx-tg-lupa">${I('buscar')}</span><input id="bx-tgq" type="search" placeholder="Buscar etiqueta…" autocomplete="off" data-emoji-ok><span id="bx-tgn"></span></div>`);
    box.insertAdjacentHTML('afterend', '<div id="bx-tgpie"><button type="button" id="bx-tgmas"></button></div>');
    const q = $('#bx-tgq'); q.value = TGQ;
    q.oninput = () => { TGQ = q.value; filtrarTags(); };
    q.onkeydown = (e) => {
      if (e.key === 'Escape') { q.value = TGQ = ''; filtrarTags(); }
      if (e.key === 'Enter') { e.preventDefault(); const b = $$('#tags-ficha .tag-b[data-tg]').find((x) => !x.hidden); if (b) b.click(); }
    };
    $('#bx-tgmas').onclick = () => { TGABIERTO = !TGABIERTO; guarda('bx_tags_abierto', TGABIERTO ? '1' : '0'); filtrarTags(); };
  }
  function filtrarTags() {
    const box = $('#tags-ficha'); if (!box) return;
    const q = norm(TGQ);
    const tags = $$('.tag-b[data-tg]', box);
    let vis = 0;
    tags.forEach((b) => { const ok = !q || norm(b.textContent).includes(q); b.hidden = !ok; if (ok) vis++; });
    const marcadas = tags.filter((b) => b.classList.contains('on')).length;
    const n = $('#bx-tgn'); if (n) n.textContent = marcadas ? `${marcadas} marcada${marcadas > 1 ? 's' : ''}` : '';
    // sin resultados: ofrecer crearla (solo quien puede crear)
    $('#bx-tgcrear')?.remove();
    if (q && !vis) {
      box.insertAdjacentHTML('afterbegin', `<div id="bx-tgcrear" class="muted">No hay etiquetas con “${esc(TGQ)}”.${typeof esJefa === 'function' && esJefa() ? ` <button type="button" class="btn sm" id="bx-tgnueva">${I('mas')}Crear “${esc(TGQ)}”</button>` : ''}</div>`);
      const nb = $('#bx-tgnueva'); if (nb) nb.onclick = () => { const t = TGQ; nuevaEtiqueta(sel); setTimeout(() => { const i = $('#ne-n'); if (i) i.value = t; }, 30); };
    }
    // compacto: solo se agranda si el asesor quiere (o si está buscando)
    const corto = !q && !TGABIERTO;
    box.classList.toggle('bx-corto', corto);
    const mas = $('#bx-tgmas'); if (!mas) return;
    box.classList.remove('bx-corto'); const alto = box.scrollHeight; box.classList.toggle('bx-corto', corto);
    const sobra = alto > 51 + 4;
    $('#bx-tgpie').hidden = !!q || !sobra;
    const ocultas = tags.filter((b) => b.offsetTop - box.offsetTop >= 48).length;
    mas.innerHTML = TGABIERTO ? `Ver menos ${I('chev')}` : `Ver todas (${tags.length})${ocultas ? ` · ${ocultas} más` : ''} ${I('chev')}`;
    mas.classList.toggle('abierto', TGABIERTO);
  }
  const _pintarTags = window.pintarTagsFicha;
  window.pintarTagsFicha = function (...a) {
    const r = _pintarTags.apply(this, a);
    montarBuscador(); filtrarTags();
    return r;
  };

  /* ---------------------------------------------------------------
     2) PEDIDO EN CURSO al estilo de Unbox System
     --------------------------------------------------------------- */
  const EST_COLOR = { borrador: '#64748B', pendiente: '#64748B', por_adelantar: '#D97706', por_validar: '#D97706', confirmado: '#0FA968', en_preparacion: '#0891B2', validado_hoy: '#0FA968', enviado: '#2563EB', por_recoger: '#7C3AED', entregado: '#16A34A', incidencia: '#DC2626', cancelado: '#DC2626', devuelto: '#DC2626' };
  const NOM_COURIER = { motorizado: 'Motorizado Lima', shalom: 'Shalom', olva: 'Olva Courier', marvisur: 'Marvisur', agencia: 'Otra agencia' };
  const EDIT = new Set(); // secciones abiertas para editar
  let chatEdit = null;

  window.montarEcom = async function montarEcomPro() {
    const c = sel; if (!c || !$('#ficha-c')) return;
    if (chatEdit !== c.id) { EDIT.clear(); chatEdit = c.id; }
    if (!prodsCat) { const { data } = await sb.from('productos').select('id, nombre, precio, combos').eq('activo', true).order('nombre'); prodsCat = data || []; }
    const [{ data: conv }, { data: abiertos }, { data: pagos }] = await Promise.all([
      sb.from('conversaciones').select('borrador, probabilidad, asignada_a').eq('id', c.id).single(),
      sb.from('pedidos').select('*').eq('conversacion_id', c.id).order('created_at', { ascending: false }).limit(1),
      sb.from('pagos').select('*').eq('conversacion_id', c.id).order('created_at', { ascending: false }),
    ]);
    if (!sel || sel.id !== c.id || !$('#ficha-c')) return;
    const ped = abiertos?.[0] && !['entregado', 'cancelado', 'devuelto'].includes(abiertos[0].estado) ? abiertos[0] : null;
    const k = c.contactos || {};
    const B = { recibe: k.nombre || '', celular: k.telefono || '', dni: k.dni || '', ...(ped ? { recibe: ped.recibe || k.nombre, celular: ped.celular || k.telefono, departamento: ped.departamento, provincia: ped.provincia, distrito: ped.distrito, direccion: ped.direccion, referencia: ped.referencia, courier: ped.courier, tipo_entrega: ped.tipo_entrega, productos: ped.productos, total: ped.total, adelanto: ped.adelanto, nota: ped.nota } : {}), ...Object.fromEntries(Object.entries(conv?.borrador || {}).filter(([, v]) => v !== '' && v != null)) };
    B.productos = Array.isArray(B.productos) ? B.productos : [];
    const campos = ['recibe', 'departamento', 'provincia', 'distrito', 'direccion', 'dni', 'celular'];
    const llenos = campos.filter((x) => B[x]).length + (B.productos.length ? 1 : 0);
    const pct = Math.round(llenos / (campos.length + 1) * 100);
    const ase = equipo.find((e) => e.id === (conv?.asignada_a || c.asignada_a));
    const sumaProd = () => B.productos.reduce((s, p) => s + Number(p.precio_total || 0), 0);
    if (!B.departamento && esLimaProvincia(B.provincia)) B.departamento = 'LIMA';
    const lima = esLimaCiudad(B.departamento, B.provincia);
    const total = Number(B.total ?? sumaProd()) || sumaProd();
    const adelantoDef = lima || !B.departamento ? 0 : 30;
    const pagosPed = (pagos || []).filter((p) => !ped || !p.pedido_id || p.pedido_id === ped.id);
    const pagado = pagosPed.reduce((s, p) => s + Number(p.monto || 0), 0);
    const pendiente = Math.max(0, total - pagado);
    const courier = String(B.courier || (lima ? 'motorizado' : '')).toLowerCase();
    const agencia = B.tipo_entrega === 'agencia' || (!!courier && courier !== 'motorizado');

    // qué secciones se muestran en modo edición: las que el asesor abrió o las que les falta lo básico
    const faltaQuien = !B.recibe || !B.celular;
    const faltaDestino = !B.departamento || !B.provincia || !B.distrito || !B.direccion;
    const ed = (s, falta) => EDIT.has(s) || (falta && !EDIT.has(s + ':visto'));
    const inp = (k2, t, ph = '', extra = '') => `<label>${t}<input data-b="${k2}" value="${esc(B[k2] ?? '')}" placeholder="${ph}" class="${B[k2] ? 'lleno' : ''}" ${extra}></label>`;
    const lapiz = (s, abierto) => `<button type="button" class="bx-lapiz ${abierto ? 'on' : ''}" data-sec="${s}" title="${abierto ? 'Listo' : 'Editar'}">${abierto ? I('check') : I('lapiz')}</button>`;
    const vacio = (t) => `<div class="bx-vacio">${t}</div>`;
    const colEst = ped ? (EST_COLOR[ped.estado] || '#64748B') : '#64748B';

    const sQuien = ed('quien', faltaQuien);
    const sDest = ed('destino', faltaDestino);
    const sItems = ed('items', !B.productos.length);
    const sCobro = EDIT.has('cobro');
    const destinoTxt = [B.departamento, B.provincia, B.distrito].filter(Boolean).join(' / ');

    const html = `<div class="ecom bx-ped" id="ecom">
      <div class="bx-ped-cab">
        <div class="entre"><span class="bx-ped-tit">${I('carrito')}Pedido en curso</span><span class="bx-score" title="Probabilidad de compra">Score <b>${conv?.probabilidad || 0}</b>/100</span></div>
        <div class="bx-ped-num">
          ${ped ? `<b>${esc(ped.numero || 'Pedido')}</b>` : `<b class="nuevo">Nuevo pedido</b>`}
          <span class="bx-ped-total">${din(total)}</span>
        </div>
        <div class="bx-ped-meta">${ped ? `<span class="bx-est" style="--e:${colEst}">${esc(CONFIG.estadosPedido[ped.estado] || ped.estado)}</span>` : `<span class="bx-est" style="--e:#64748B">Sin crear</span>`}<span>Atiende <b>${esc(ase?.nombre || 'Bot')}</b></span>${ped ? `<span>· ${new Date(ped.created_at).toLocaleDateString('es-PE', { day: 'numeric', month: 'short' })}</span>` : ''}</div>
        <div class="bx-ped-prog"><div class="barra"><i style="width:${pct}%"></i></div><span>${pct}% completo</span></div>
      </div>

      <section class="bx-sec">
        <div class="bx-sec-h"><span>Quién recibe</span>${lapiz('quien', sQuien)}</div>
        ${sQuien ? `${inp('recibe', 'Nombre de quien recibe')}<div class="g2">${inp('celular', 'Celular', '', 'inputmode="tel"')}${inp('dni', 'DNI', 'Documento', 'inputmode="numeric" maxlength="8"')}</div>`
        : `<div class="bx-grande">${esc(B.recibe || '—')}</div>
           <div class="bx-fila-datos">${B.celular ? `<span class="bx-tel">${I('telefono') || ''}${esc(B.celular)}<button type="button" class="bx-copiar" id="ec-copiar" title="Copiar celular">${I('copiar') || '⧉'}</button></span>` : ''}${B.dni ? `<span class="bx-dni"><i>DNI</i>${esc(B.dni)}</span>` : '<span class="bx-falta">Falta DNI</span>'}</div>`}
      </section>

      <section class="bx-sec">
        <div class="bx-sec-h"><span>${agencia ? 'Agencia' : 'Entrega a domicilio'}${courier ? ' · ' + esc(NOM_COURIER[courier] || courier) : ''}</span>${lapiz('destino', sDest)}</div>
        ${sDest ? `${inp('departamento', 'Departamento')}<div class="g2">${inp('provincia', 'Provincia')}${inp('distrito', 'Distrito')}</div>${inp('direccion', agencia ? 'Agencia o dirección' : 'Dirección')}${inp('referencia', 'Referencia')}
            <div class="g2"><label>Tipo de entrega<select data-b="tipo_entrega"><option value="">—</option><option value="domicilio" ${B.tipo_entrega === 'domicilio' ? 'selected' : ''}>A domicilio</option><option value="agencia" ${B.tipo_entrega === 'agencia' ? 'selected' : ''}>Recojo en agencia</option></select></label>
            <label>Courier<select data-b="courier"><option value="">—</option>${COURIERS.map(([v, t]) => `<option value="${v}" ${B.courier === v ? 'selected' : ''}>${t}</option>`).join('')}</select></label></div>`
        : `<div class="bx-grande">${esc(destinoTxt || '—')}</div>
           ${B.direccion || B.referencia ? `<div class="bx-sub">${esc([B.direccion, B.referencia ? 'Ref.: ' + B.referencia : ''].filter(Boolean).join(' · '))}</div>` : ''}
           ${B.direccion ? `<a class="bx-mapa" href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent([B.direccion, B.distrito, B.provincia, B.departamento].filter(Boolean).join(', '))}" target="_blank" rel="noopener">${I('pin')}Ver en Google Maps</a>` : ''}`}
      </section>

      <section class="bx-sec">
        <div class="bx-sec-h"><span>Productos (${B.productos.length})</span>${lapiz('items', sItems)}</div>
        ${B.productos.length ? `<div class="bx-items">${B.productos.map((p, i) => sItems
          ? `<div class="pr"><input value="${esc(p.nombre)}" data-pn="${i}" aria-label="Producto"><input type="number" min="1" value="${p.cantidad || 1}" data-pc="${i}" aria-label="Cantidad"><input type="number" step="0.1" value="${p.precio_total || 0}" data-pp="${i}" aria-label="Precio total"><button type="button" class="btn ico sm" data-px="${i}" title="Quitar">${I('cerrar') || '✕'}</button></div>`
          : `<div class="bx-item"><div><b>${esc(String(p.nombre || '').toUpperCase())}</b><span>${p.cantidad || 1} × ${din(Number(p.precio_total || 0) / (p.cantidad || 1))}</span></div><b>${din(p.precio_total)}</b></div>`).join('')}</div>` : vacio('Sin productos todavía.')}
        ${sItems ? `<select id="ec-add"><option value="">+ Agregar producto del catálogo</option>${prodsCat.map((p) => `<option value="${p.id}">${esc(p.nombre)} · S/${p.precio}</option>`).join('')}</select>` : ''}
        ${B.productos.length ? `<div class="bx-linea"><span>Total productos</span><b>${din(sumaProd())}</b></div>` : ''}
      </section>

      <section class="bx-sec">
        <div class="bx-sec-h"><span>Cobro</span>${lapiz('cobro', sCobro)}</div>
        ${sCobro ? `<div class="g2"><label>Total del pedido<input data-b="total" type="number" step="0.1" value="${B.total ?? sumaProd()}"></label><label>Adelanto<input data-b="adelanto" type="number" step="0.1" value="${B.adelanto ?? adelantoDef}"></label></div>` : ''}
        <div class="bx-linea fuerte"><span>Total del pedido</span><b>${din(total)}</b></div>
        ${!sCobro && !pagosPed.length ? `<div class="bx-linea"><span>Adelanto ${lima ? '' : 'pedido'}</span><b>${din(B.adelanto ?? adelantoDef)}</b></div>` : ''}
        ${pagosPed.length ? `<div class="bx-pagos-t">Pagos recibidos (${pagosPed.length})</div>${pagosPed.map((p) => `<div class="bx-pago"><div><b>${esc(p.tipo === 'saldo' ? 'Saldo' : 'Adelanto')}</b> <span class="bx-met">${esc(String(p.metodo || 'Pago').toUpperCase())}</span>${p.verificacion === 'ok' ? '<span class="bx-ia ok">IA verificó</span>' : p.verificacion === 'revisar' ? '<span class="bx-ia mal">Revisar</span>' : ''}${p.operacion ? `<div class="bx-sub">Nro. op: ${esc(p.operacion)}</div>` : ''}</div><b>${din(p.monto)}</b></div>`).join('')}` : ''}
        <div class="bx-pend ${pendiente ? '' : 'ok'}"><span>${pendiente ? (lima ? 'Pendiente (contraentrega)' : agencia ? 'Pendiente (cobra la agencia)' : 'Pendiente') : 'Pagado completo'}</span><b>${din(pendiente)}</b></div>
      </section>

      <section class="bx-sec">
        <label class="bx-nota">Nota para el despacho<textarea data-b="nota" rows="2" placeholder="Ej.: llamar antes de llegar">${esc(B.nota || '')}</textarea></label>
      </section>

      <div class="bx-ped-acc"><button type="button" class="btn ${ped ? '' : 'pri'}" id="ec-crear">${ped ? I('guardar') + 'Guardar pedido' : I('carrito') + 'Crear pedido'}</button><button type="button" class="btn" id="ec-ia" title="La IA lee el chat y llena los datos">${I('rayo') || ''}Completar con IA</button></div>
    </div>`;

    $('#ecom')?.remove();
    const fc = $('#ficha-c');
    const tags = $('#tags-ficha')?.closest('.card');
    if (tags && tags.parentElement === fc) tags.insertAdjacentHTML('afterend', html);
    else { const primero = fc.firstElementChild; if (primero) primero.insertAdjacentHTML('afterend', html); else fc.insertAdjacentHTML('afterbegin', html); }
    const raiz = $('#ecom');

    const guardarB = debounce(async () => { const { error } = await sb.from('conversaciones').update({ borrador: B }).eq('id', c.id); if (error) toast(error.message); }, 500);
    $$('[data-b]', raiz).forEach((x) => x.oninput = x.onchange = () => { B[x.dataset.b] = x.type === 'number' ? Number(x.value) : x.value.trim(); x.classList.toggle('lleno', !!x.value); guardarB(); });
    $$('[data-sec]', raiz).forEach((b) => b.onclick = async () => {
      const s = b.dataset.sec;
      if (b.classList.contains('on')) { EDIT.delete(s); EDIT.add(s + ':visto'); } else { EDIT.add(s); EDIT.delete(s + ':visto'); }
      await guardarAhora(); montarEcom();
    });
    const guardarAhora = async () => { await sb.from('conversaciones').update({ borrador: B }).eq('id', c.id); };
    const cp = $('#ec-copiar', raiz); if (cp) cp.onclick = () => { navigator.clipboard.writeText(B.celular || ''); toast('Celular copiado'); };
    const recalc = async () => { B.total = sumaProd(); await guardarAhora(); montarEcom(); };
    $$('[data-pn]', raiz).forEach((x) => x.onchange = () => { B.productos[x.dataset.pn].nombre = x.value; guardarB(); });
    $$('[data-pc]', raiz).forEach((x) => x.onchange = () => { const p = B.productos[x.dataset.pc]; p.cantidad = Number(x.value) || 1; const cat = prodsCat.find((q) => q.nombre === p.nombre); if (cat) { const cb = (cat.combos || []).find((q) => q.unidades === p.cantidad); p.precio_total = cb ? cb.precio : cat.precio * p.cantidad; } recalc(); });
    $$('[data-pp]', raiz).forEach((x) => x.onchange = () => { B.productos[x.dataset.pp].precio_total = Number(x.value); recalc(); });
    $$('[data-px]', raiz).forEach((x) => x.onclick = () => { B.productos.splice(+x.dataset.px, 1); recalc(); });
    const add = $('#ec-add', raiz); if (add) add.onchange = () => { const p = prodsCat.find((q) => q.id === add.value); if (!p) return; B.productos.push({ nombre: p.nombre, cantidad: 1, precio_total: Number(p.precio) }); recalc(); };
    $('#ec-ia', raiz).onclick = async () => { const b = $('#ec-ia'); b.disabled = true; b.textContent = 'Leyendo el chat…'; try { const r = await llamar('agente', { conversacion_id: c.id, extraer: true }); toast(r.campos ? `${r.campos} datos completados` : 'No encontré datos nuevos en el chat'); } catch (e) { toast(e.message); } EDIT.clear(); montarEcom(); };
    $('#ec-crear', raiz).onclick = async () => {
      const falta = ['recibe', 'departamento', 'provincia', 'distrito', 'direccion'].filter((x) => !B[x]);
      if (!B.productos.length) falta.push('productos');
      if (falta.length && !confirm(`Faltan: ${falta.join(', ')}. ¿Guardar igual?`)) return;
      const fila = { recibe: B.recibe, celular: B.celular, departamento: B.departamento, provincia: B.provincia, distrito: B.distrito, direccion: B.direccion, referencia: B.referencia || null, courier: B.courier || (lima ? 'motorizado' : null), tipo_entrega: B.tipo_entrega || null, productos: B.productos, total: Number(B.total ?? sumaProd()), adelanto: Number(B.adelanto || 0), metodo_pago: lima ? 'contraentrega' : 'adelanto', nota: B.nota || null };
      const { error } = ped ? await sb.from('pedidos').update(fila).eq('id', ped.id) : await sb.from('pedidos').insert({ ...fila, contacto_id: k.id, conversacion_id: c.id, estado: lima ? 'pendiente' : 'por_adelantar', asesora_id: yo.id });
      if (error) return toast(error.message);
      if (B.dni || B.recibe) await sb.from('contactos').update({ ...(B.dni ? { dni: B.dni } : {}), ...(!k.nombre && B.recibe ? { nombre: B.recibe } : {}) }).eq('id', k.id);
      toast(ped ? 'Pedido actualizado' : 'Pedido creado'); EDIT.clear(); pintarFicha();
    };
    // se actualiza solo mientras el bot va anotando (no mientras el asesor escribe)
    clearInterval(ecomTimer);
    let ultimo = JSON.stringify(conv?.borrador || {});
    ecomTimer = setInterval(async () => {
      if (!sel || sel.id !== c.id || !$('#ecom')) return clearInterval(ecomTimer);
      if ($('#ecom').contains(document.activeElement)) return;
      const { data } = await sb.from('conversaciones').select('borrador').eq('id', c.id).single();
      if (!sel || sel.id !== c.id) return clearInterval(ecomTimer);
      const s = JSON.stringify(data?.borrador || {}); if (s !== ultimo) { ultimo = s; montarEcom(); }
    }, 6000);
  };
  // la ficha llama a montarEcom por su nombre global: se reemplaza también ahí
  try { montarEcom = window.montarEcom; } catch (_) {}

  /* ---------------------------------------------------------------
     3) DATOS DEL CLIENTE: resumen en tarjetitas y pedidos anteriores
     --------------------------------------------------------------- */
  function ordenarFicha() {
    const fc = $('#ficha-c'); if (!fc || fc.dataset.bxOrden === sel?.id + ':' + fc.childElementCount) return;
    // resumen (Origen, Cliente desde, Probabilidad, Seguimientos) en una grilla
    const datos = $$(':scope > div', fc).find((d) => !d.className && d.querySelector(':scope > .dato'));
    if (datos && !datos.classList.contains('bx-resumen')) {
      datos.classList.add('bx-resumen');
      $$('.dato', datos).forEach((d) => d.classList.add('bx-res-it'));
    }
    // tarjetas con título en mayúsculas → mismo estilo de sección
    $$('.card > .k.muted, .card .entre > .k.muted', fc).forEach((t) => t.classList.add('bx-card-tit'));
    $$('.card', fc).forEach((cd) => { if (/^\s*PEDIDOS/.test(cd.textContent)) cd.classList.add('bx-historial'); });
    fc.dataset.bxOrden = sel?.id + ':' + fc.childElementCount;
  }
  const _pintarFicha = window.pintarFicha;
  window.pintarFicha = async function (...a) {
    const r = await _pintarFicha.apply(this, a);
    if ($('#ficha-c')) { delete $('#ficha-c').dataset.bxOrden; ordenarFicha(); }
    return r;
  };
  try { pintarFicha = window.pintarFicha; } catch (_) {}
})();
