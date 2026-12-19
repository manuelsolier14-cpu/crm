/* DISEÑO v3 (solo en la copia de prueba): títulos parejos, estados vacíos, carga y errores con estilo.
   No quita información: solo cambia cómo se ve. */
(function () {
  'use strict';
  const RE_VACIO = /^(Aún no|No hay|Todavía no|Sin |Nada )/i;
  const RE_CARGA = /^Cargando/i;
  const RE_ERROR = /^(No se pudo|Error)/i;
  function pulir(raiz) {
    // títulos de cada sección: mismo tamaño en todas
    raiz.querySelectorAll('.vista:not(#v-chats)').forEach((v) => {
      const h = [...v.querySelectorAll('h2')].find((x) => !x.closest('.card, .modal, dialog'));
      if (h && !h.classList.contains('v3-tit')) { h.classList.add('v3-tit'); const d = h.nextElementSibling; if (d && d.classList.contains('muted')) d.classList.add('v3-desc'); }
    });
    // textos sueltos de vacío, carga y error
    raiz.querySelectorAll('.vista .muted, .vista .err, .vista .vacio').forEach((x) => {
      if (x.children.length || x.dataset.v3) return;
      const t = x.textContent.trim(); if (!t) return;
      if (RE_CARGA.test(t)) { x.classList.add('v3-cargando'); x.dataset.v3 = 1; }
      else if (RE_ERROR.test(t) && x.classList.contains('err')) { x.classList.add('v3-error'); x.dataset.v3 = 1; }
      else if (RE_VACIO.test(t) && t.length < 220 && !x.closest('.it, td, .chip, .bx-ped, #ficha')) { x.classList.add('v3-vacio'); x.dataset.v3 = 1; }
    });
    // números que llegan sin dato: se muestra una raya en vez de "undefined" o "NaN"
    const w = document.createTreeWalker(raiz.body || raiz, NodeFilter.SHOW_TEXT, { acceptNode: (n) => /undefined|NaN/.test(n.nodeValue) && !n.parentElement.closest('textarea, input, script, .m, #msgs') ? 1 : 3 });
    const cambiar = []; while (w.nextNode()) cambiar.push(w.currentNode);
    cambiar.forEach((n) => { n.nodeValue = n.nodeValue.replace(/NaN%/g, '—').replace(/\bundefined\b/g, '—').replace(/\bNaN\b/g, '—'); });
  }
  let cola = false;
  new MutationObserver(() => { if (cola) return; cola = true; requestAnimationFrame(() => { cola = false; try { pulir(document); } catch (e) {} }); })
    .observe(document.documentElement, { childList: true, subtree: true, characterData: true });

  /* ---------- Chat: pagos y pedidos como tarjetas dentro de la conversación ---------- */
  const EST = { borrador: '#64748B', pendiente: '#64748B', por_adelantar: '#D97706', por_validar: '#D97706', confirmado: '#0FA968', en_preparacion: '#0891B2', validado_hoy: '#0D9488', enviado: '#2563EB', por_recoger: '#7C3AED', entregado: '#16A34A', incidencia: '#EA580C', cancelado: '#DC2626', devuelto: '#DC2626' };
  const din2 = (n) => (typeof din === 'function' ? din(n) : 'S/ ' + Number(n || 0).toFixed(2));
  const e2 = (t) => (typeof esc === 'function' ? esc(t) : String(t ?? ''));
  const I = (n) => (typeof ic === 'function' ? ic(n) : '');
  const hora = (f) => new Date(f).toLocaleString('es-PE', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  let eventos = { id: null, pagos: [], pedidos: [], cargando: false };
  async function cargarEventos(id) {
    if (eventos.cargando || eventos.id === id) return; eventos = { id, pagos: [], pedidos: [], cargando: true };
    try {
      const [{ data: pg }, { data: pd }] = await Promise.all([
        sb.from('pagos').select('*').eq('conversacion_id', id).order('created_at', { ascending: true }),
        sb.from('pedidos').select('*').eq('conversacion_id', id).order('created_at', { ascending: true }),
      ]);
      if (eventos.id !== id) return;
      eventos.pagos = pg || []; eventos.pedidos = pd || [];
    } catch (e) {} finally { eventos.cargando = false; }
    ponerEventos();
  }
  function tarjetaPago(p) {
    const ok = p.validado || p.verificacion === 'ok';
    const rev = p.verificacion === 'revisar';
    const est = ok ? '<span class="v3-ok">Validado</span>' : rev ? '<span class="v3-mal">Revisar</span>' : '<span class="v3-pen">Por validar</span>';
    return `<div class="v3-card v3-pago"><div class="v3-card-ic">${I('dinero')}</div><div class="v3-card-cu"><div class="v3-card-t">Pago ${e2(p.tipo === 'saldo' ? 'de saldo' : 'recibido')} · <b>${din2(p.monto)}</b></div><div class="v3-card-s">${e2(String(p.metodo || 'Pago').toUpperCase())}${p.operacion ? ' · Op. ' + e2(p.operacion) : ''}</div></div>${est}</div>`;
  }
  function tarjetaPedido(p) {
    const c = EST[p.estado] || '#64748B', nom = (typeof CONFIG !== 'undefined' && CONFIG.estadosPedido?.[p.estado]) || p.estado;
    const prods = Array.isArray(p.productos) ? p.productos.map((x) => `${x.cantidad || 1}× ${x.nombre}`).join(', ') : '';
    return `<div class="v3-card v3-pedido"><div class="v3-card-ic">${I('carrito')}</div><div class="v3-card-cu"><div class="v3-card-t">Pedido <b>${e2(p.numero || '')}</b> · ${din2(p.total)}</div><div class="v3-card-s">${e2(prods)}${p.distrito || p.departamento ? ' · ' + e2([p.departamento, p.distrito].filter(Boolean).join(' / ')) : ''}</div></div><span class="v3-est" style="--e:${c}">${e2(nom)}</span></div>`;
  }
  function insertarPorFecha(box, html, fecha, clave) {
    if (box.querySelector(`[data-ev="${clave}"]`)) return;
    const t = new Date(fecha).getTime();
    const tiempo = (x) => x._m ? new Date(x._m.created_at).getTime() : Number(x.dataset.t || 0);
    const sig = [...box.querySelectorAll(':scope > .m, :scope > .v3-evento')].find((x) => (x._m || x.dataset.t) && tiempo(x) > t);
    const w = document.createElement('div'); w.className = 'v3-evento'; w.dataset.ev = clave; w.dataset.t = t;
    w.innerHTML = `${html}<div class="v3-ev-h">${hora(fecha)}</div>`;
    if (sig) box.insertBefore(w, sig); else box.appendChild(w);
  }
  function ponerEventos() {
    const box = document.getElementById('msgs'); if (!box || typeof sel === 'undefined' || !sel || eventos.id !== sel.id) return;
    eventos.pagos.forEach((p) => {
      const img = p.comprobante_url && box.querySelector(`img.med[data-ver="${CSS.escape(p.comprobante_url)}"]`);
      if (img) { const m = img.closest('.m'); if (m && !m.querySelector('.v3-pago')) img.insertAdjacentHTML('afterend', tarjetaPago(p)); }
      else insertarPorFecha(box, tarjetaPago(p), p.created_at, 'pg-' + p.id);
    });
    eventos.pedidos.forEach((p) => insertarPorFecha(box, tarjetaPedido(p), p.created_at, 'pd-' + p.id));
  }
  let evCola = false;
  new MutationObserver(() => {
    if (evCola) return; evCola = true;
    setTimeout(() => { evCola = false; try { if (typeof sel !== 'undefined' && sel) { if (eventos.id !== sel.id) cargarEventos(sel.id); else ponerEventos(); } } catch (e) {} }, 250);
  }).observe(document.body, { childList: true, subtree: true });

  /* nombre completo al pasar el mouse cuando algo de la cabecera no entra */
  new MutationObserver(() => { const h = document.getElementById('chat-head'); if (!h) return;
    h.querySelectorAll('.v2-acc > .chip, .v2-nom > div, .v2-nom > .muted').forEach((x) => { const t = x.textContent.trim(); if (t && x.title !== t) x.title = t; });
  }).observe(document.body, { childList: true, subtree: true });

  /* columnas de los tableros (CRM de clientes y pedidos): cada una toma el color de su etapa */
  new MutationObserver(() => { document.querySelectorAll('.colk:not([data-v3c])').forEach((c) => {
    const p = c.querySelector('.h .punto'); if (!p) return; const col = p.style.background || getComputedStyle(p).backgroundColor;
    if (col) { c.style.setProperty('--c', col); c.dataset.v3c = '1'; }
  }); }).observe(document.body, { childList: true, subtree: true });
  document.documentElement.classList.add('v3');
})();
