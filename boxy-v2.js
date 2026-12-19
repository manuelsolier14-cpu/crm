/* =====================================================================
   BOXY CHAT v2 — vista nueva de la bandeja (se activa en /prueba/)
   No quita funciones: reordena las mismas (bandejas, embudo, etiquetas,
   asesora, quién atiende, ver bandeja de) y permite combinarlas.
   ===================================================================== */
(function () {
  'use strict';
  if (!window.BOXY_V2) return;
  document.documentElement.classList.add('bx2');
  Object.assign(ICON, {
    buscar: '<circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/>',
    chev: '<path d="m6 9 6 6 6-6"/>',
    cerrar: '<path d="M18 6 6 18M6 6l12 12"/>',
  });

  // ---------- Filtros que se pueden combinar ----------
  const FX = { etapas: new Set(), tags: new Set(), asesora: '', canales: new Set() };
  const canalDe = (c) => (c.canal === 'messenger' || c.canal === 'instagram') ? c.canal : 'whatsapp';
  window.BX_FILTRO = (c) => {
    if (FX.etapas.size && !FX.etapas.has(c.etapa || 'nuevo')) return false;
    if (FX.tags.size && !tagsDe(c).some((t) => FX.tags.has(t.id))) return false;
    if (FX.asesora && c.asignada_a !== FX.asesora) return false;
    if (FX.canales.size && !FX.canales.has(canalDe(c))) return false;
    return true;
  };
  const TABS = [['todo', 'Todos'], ['sinresp', 'Sin responder'], ['noleido', 'No leídos'], ['mios', 'Míos']];
  const nFX = () => FX.etapas.size + FX.tags.size + (FX.asesora ? 1 : 0) + FX.canales.size + (tabModo !== 'todos' ? 1 : 0) + (TABS.some(([k]) => k === carpeta) ? 0 : 1);
  const ponerCarpeta = (k) => { carpeta = k; try { $('#carpeta').value = k; } catch (e) {} pintarLista(); };
  const ponerModo = (m) => { tabModo = m; $$('#tab-modo button').forEach((x) => x.classList.toggle('on', x.dataset.m === m)); pintarLista(); };

  // ---------- Armado de la parte de arriba de la lista ----------
  function montar() {
    const top = $('#lista .top');
    if (!top || $('#bx-top')) return;
    top.insertAdjacentHTML('afterbegin', `<div id="bx-top">
      <div class="bx-h"><h2>Chats</h2><span style="flex:1"></span>
        <button type="button" class="btn ico" id="bx-filtros" title="Filtros">${ic('embudo')}<b class="bx-n hidden"></b></button>
        <button type="button" class="btn ico pri" id="bx-nuevo" title="Nuevo chat: escribir o enviar plantilla a un número">${ic('mas')}</button></div>
      <div class="bx-busca">${ic('buscar') || ''}</div>
      <div class="bx-tabs" id="bx-tabs"></div>
      <div class="bx-etapas" id="bx-etapas"></div>
      <div class="bx-tags" id="bx-tags"></div>
      <div class="bx-activos" id="bx-activos"></div>
    </div>
    <div id="bx-panel" class="hidden"></div>`);
    // el buscador de siempre, dentro del nuevo diseño
    const busca = $('#buscar'); $('.bx-busca').appendChild(busca); busca.placeholder = 'Buscar nombre, número o DNI…';
    $('#bx-nuevo').onclick = () => $('#b-nuevo-chat').click();
    $('#bx-filtros').onclick = (e) => { e.stopPropagation(); abrirPanel(); };
    document.addEventListener('click', (e) => { const p = $('#bx-panel'); if (p && !p.classList.contains('hidden') && !e.composedPath().includes(p) && !e.composedPath().some((n) => n.matches && n.matches('#bx-filtros,.bx-mas'))) p.classList.add('hidden'); });
    ['#bx-etapas', '#bx-tags'].forEach((sel) => deslizable($(sel)));
    refrescar();
  }
  // Filas que se desplazan de lado: con la rueda del mouse, arrastrando o con las flechas
  function deslizable(el) {
    if (!el || el.dataset.desl) return; el.dataset.desl = '1';
    const caja = document.createElement('div'); caja.className = 'bx-desl'; el.parentNode.insertBefore(caja, el); caja.appendChild(el);
    caja.insertAdjacentHTML('beforeend', `<button type="button" class="bx-fl izq" aria-label="Ver anteriores">${ic('chev')}</button><button type="button" class="bx-fl der" aria-label="Ver más">${ic('chev')}</button>`);
    const flechas = () => { caja.classList.toggle('puede-izq', el.scrollLeft > 2); caja.classList.toggle('puede-der', el.scrollLeft + el.clientWidth < el.scrollWidth - 2); };
    caja.querySelector('.izq').onclick = () => el.scrollBy({ left: -el.clientWidth * 0.7, behavior: 'smooth' });
    caja.querySelector('.der').onclick = () => el.scrollBy({ left: el.clientWidth * 0.7, behavior: 'smooth' });
    el.addEventListener('wheel', (e) => { if (el.scrollWidth <= el.clientWidth || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return; e.preventDefault(); el.scrollLeft += e.deltaY; }, { passive: false });
    let x0 = null, s0 = 0, movio = false;
    el.addEventListener('pointerdown', (e) => { if (e.pointerType !== 'mouse' || e.button !== 0) return; x0 = e.clientX; s0 = el.scrollLeft; movio = false; });
    el.addEventListener('pointermove', (e) => { if (x0 === null) return; const dx = e.clientX - x0; if (Math.abs(dx) > 4) { movio = true; el.scrollLeft = s0 - dx; el.classList.add('arrastra'); } });
    const soltar = () => { x0 = null; setTimeout(() => el.classList.remove('arrastra'), 0); };
    el.addEventListener('pointerup', soltar); el.addEventListener('pointerleave', soltar);
    el.addEventListener('click', (e) => { if (movio) { e.stopPropagation(); e.preventDefault(); movio = false; } }, true);
    el.addEventListener('scroll', flechas, { passive: true });
    new ResizeObserver(flechas).observe(el); new MutationObserver(flechas).observe(el, { childList: true });
    flechas();
  }

  function contar(f) { try { return visibles().filter(f).length; } catch (e) { return 0; } }
  function refrescar() {
    if (!$('#bx-top') || !yo) return;
    const v = (() => { try { return visibles(); } catch (e) { return []; } })();
    // pestañas
    const enTabs = TABS.some(([k]) => k === carpeta);
    $('#bx-tabs').innerHTML = TABS.map(([k, t]) => {
      const K = CARPETAS.find((x) => x.id === k); const n = K ? v.filter(K.f).length : 0;
      return `<button type="button" data-k="${k}" class="${carpeta === k ? 'on' : ''} ${k === 'sinresp' && n ? 'al' : ''}">${t}${k !== 'mios' || n ? ` <em>${n}</em>` : ''}</button>`;
    }).join('') + `<button type="button" class="bx-mas ${enTabs ? '' : 'on'}">${enTabs ? 'Más' : esc((CARPETAS.find((x) => x.id === carpeta) || {}).t || 'Más')}${ic('chev') || ''}</button>`;
    $$('#bx-tabs [data-k]').forEach((b) => b.onclick = () => ponerCarpeta(b.dataset.k));
    $('#bx-tabs .bx-mas').onclick = (e) => { e.stopPropagation(); abrirPanel('bandeja'); };
    // embudo (etapas)
    $('#bx-etapas').innerHTML = CONFIG.etapas.filter((e) => e.id !== 'perdido' || v.some((c) => c.etapa === 'perdido')).map((e) => {
      const n = v.filter((c) => (c.etapa || 'nuevo') === e.id).length;
      return `<button type="button" data-e="${e.id}" class="${FX.etapas.has(e.id) ? 'on' : ''}" style="--c:${e.color}" title="${esc(e.nombre)}"><span>${esc(e.nombre)}</span><b>${n}</b><i></i></button>`;
    }).join('');
    $$('#bx-etapas [data-e]').forEach((b) => b.onclick = () => { const k = b.dataset.e; FX.etapas.has(k) ? FX.etapas.delete(k) : FX.etapas.add(k); pintarLista(); });
    // etiquetas
    $('#bx-tags').innerHTML = etiquetas.map((t) => {
      const n = v.filter((c) => tagsDe(c).some((x) => x.id === t.id)).length;
      return `<button type="button" data-t="${t.id}" class="${FX.tags.has(t.id) ? 'on' : ''}" style="--c:${esc(t.color || '#667085')}">${esc(t.nombre)} <b>${n}</b></button>`;
    }).join('');
    $$('#bx-tags [data-t]').forEach((b) => b.onclick = () => { const k = b.dataset.t; FX.tags.has(k) ? FX.tags.delete(k) : FX.tags.add(k); pintarLista(); });
    // filtros activos
    const act = [];
    if (!enTabs) act.push(['carpeta', 'Bandeja: ' + ((CARPETAS.find((x) => x.id === carpeta) || {}).t || carpeta)]);
    if (tabModo !== 'todos') act.push(['modo', { humano: 'Humano', bot: 'Bot', pendientes: 'Pendientes' }[tabModo] || tabModo]);
    FX.etapas.forEach((k) => act.push(['e:' + k, (CONFIG.etapas.find((e) => e.id === k) || {}).nombre || k]));
    FX.tags.forEach((k) => act.push(['t:' + k, (etiquetas.find((e) => e.id === k) || {}).nombre || 'Etiqueta']));
    if (FX.asesora) act.push(['a', 'Asesora: ' + ((equipo.find((e) => e.id === FX.asesora) || {}).nombre || '').split(' ')[0]]);
    FX.canales.forEach((k) => act.push(['c:' + k, { whatsapp: 'WhatsApp', messenger: 'Messenger', instagram: 'Instagram' }[k]]));
    $('#bx-activos').innerHTML = act.length ? act.map(([k, t]) => `<button type="button" data-q="${esc(k)}">${esc(t)}${ic('cerrar') || ' ×'}</button>`).join('') + (act.length > 1 ? '<a href="#" id="bx-limpiar">Limpiar</a>' : '') : '';
    $$('#bx-activos [data-q]').forEach((b) => b.onclick = () => quitar(b.dataset.q));
    if ($('#bx-limpiar')) $('#bx-limpiar').onclick = (e) => { e.preventDefault(); limpiar(); };
    const n = nFX(); const nb = $('#bx-filtros .bx-n'); nb.textContent = n; nb.classList.toggle('hidden', !n); $('#bx-filtros').classList.toggle('activo', !!n);
    if (!$('#bx-panel').classList.contains('hidden')) pintarPanel();
  }
  function quitar(k) {
    if (k === 'carpeta') return ponerCarpeta('todo');
    if (k === 'modo') return ponerModo('todos');
    if (k === 'a') FX.asesora = '';
    else if (k.startsWith('e:')) FX.etapas.delete(k.slice(2));
    else if (k.startsWith('t:')) FX.tags.delete(k.slice(2));
    else if (k.startsWith('c:')) FX.canales.delete(k.slice(2));
    pintarLista();
  }
  function limpiar() { FX.etapas.clear(); FX.tags.clear(); FX.asesora = ''; FX.canales.clear(); if (tabModo !== 'todos') ponerModo('todos'); ponerCarpeta('todo'); }

  // ---------- Panel de filtros ----------
  let seccionPanel = '';
  function abrirPanel(sec) { seccionPanel = sec || ''; const p = $('#bx-panel'); p.classList.toggle('hidden', !p.classList.contains('hidden') && !sec); if (sec) p.classList.remove('hidden'); pintarPanel(); }
  function pintarPanel() {
    const p = $('#bx-panel'); if (!p) return;
    // antes de redibujar, el control «Ver bandeja de» vuelve a su sitio para no perderse
    const top = $('#lista .top'); ['#vercomo-wrap', '#vercomo-nota'].forEach((s) => { const el = $(s); if (el && top && p.contains(el)) top.appendChild(el); });
    const modos = $$('#tab-modo button').filter((b) => !b.classList.contains('hidden'));
    const bandejas = CARPETAS.filter((k) => !k.solo || k.solo());
    const jefa = (() => { try { return veTodosLosChats(); } catch (e) { return false; } })();
    p.innerHTML = `
      <div class="bx-sec"><h4>Quién atiende</h4><div class="bx-seg">${modos.map((b) => `<button type="button" data-m="${b.dataset.m}" class="${tabModo === b.dataset.m ? 'on' : ''}">${esc(b.dataset.m === 'todos' ? 'Todos' : b.dataset.m === 'humano' ? 'Humano' : b.dataset.m === 'bot' ? 'Bot' : 'Pendientes')}</button>`).join('')}</div></div>
      ${jefa ? `<div class="bx-sec"><h4>Asesora</h4><select id="bx-asesora"><option value="">Todas las asesoras</option>${equipo.filter((e) => e.activo).map((e) => `<option value="${e.id}" ${FX.asesora === e.id ? 'selected' : ''}>${esc(e.nombre)} (${convs.filter((c) => c.asignada_a === e.id).length})</option>`).join('')}</select></div>` : ''}
      <div class="bx-sec"><h4>Canal</h4><div class="bx-chk">${[['whatsapp', 'WhatsApp'], ['messenger', 'Messenger'], ['instagram', 'Instagram']].map(([k, t]) => `<label><input type="checkbox" data-c="${k}" ${FX.canales.has(k) ? 'checked' : ''}>${t}</label>`).join('')}</div></div>
      <div class="bx-sec ${seccionPanel === 'bandeja' ? 'resalta' : ''}"><h4>Bandeja</h4><div class="bx-band">${bandejas.map((k) => `<label><input type="radio" name="bx-band" value="${k.id}" ${carpeta === k.id ? 'checked' : ''}><span>${esc(k.t)}</span><b>${contar(k.f)}</b></label>`).join('')}</div></div>
      <div class="bx-sec" id="bx-vercomo"></div>
      <div class="bx-pie"><a href="#" id="bx-limpiar2">Limpiar todo</a><button type="button" class="btn pri sm" id="bx-ver">Ver ${$$('#chats .it').length}${$('#chats-mas') ? '+' : ''} chats</button></div>`;
    // «Ver bandeja de» (jefas): el mismo control de siempre, movido aquí
    const vc = $('#vercomo-wrap'), vn = $('#vercomo-nota'), dest = $('#bx-vercomo');
    if (vc && !vc.classList.contains('hidden')) { dest.innerHTML = '<h4>Ver bandeja de (solo lectura)</h4>'; dest.appendChild(vc); } else dest.remove();
    $$('#bx-panel [data-m]').forEach((b) => b.onclick = () => ponerModo(b.dataset.m));
    if ($('#bx-asesora')) $('#bx-asesora').onchange = (e) => { FX.asesora = e.target.value; pintarLista(); };
    $$('#bx-panel [data-c]').forEach((b) => b.onchange = () => { b.checked ? FX.canales.add(b.dataset.c) : FX.canales.delete(b.dataset.c); pintarLista(); });
    $$('#bx-panel [name="bx-band"]').forEach((b) => b.onchange = () => ponerCarpeta(b.value));
    $('#bx-limpiar2').onclick = (e) => { e.preventDefault(); limpiar(); };
    $('#bx-ver').onclick = () => p.classList.add('hidden');
  }
  // el control «Ver bandeja de» vuelve a su lugar si el panel se cierra con él adentro: no hace falta, sigue funcionando donde esté.

  // ---------- Cada chat de la lista ----------
  const hex = (c) => /^#[0-9a-f]{6}$/i.test(c || '') ? c : '#667085';
  function minutos(c) { const t = Date.parse(c.ultimo_entrante || ''); return t ? Math.max(0, Math.round((Date.now() - t) / 60000)) : 0; }
  const fmtMin = (m) => m < 60 ? m + ' min' : m < 1440 ? Math.floor(m / 60) + ' h' : Math.floor(m / 1440) + ' d';
  function decorarItems() {
    $$('#chats .it[data-id]').forEach((it) => {
      if (it.dataset.bx) return; it.dataset.bx = '1';
      const c = convs.find((x) => x.id === it.dataset.id); if (!c) return;
      const e = (CONFIG.etapas.find((x) => x.id === (c.etapa || 'nuevo')) || CONFIG.etapas[0]);
      const av = it.querySelector('.av'); if (av) av.style.setProperty('--ring', e.color);
      const fila = it.querySelector('.cuerpo > .fila');
      const tags = tagsDe(c), vis = tags.slice(0, 2), mas = tags.length - vis.length;
      const a = equipo.find((x) => x.id === c.asignada_a);
      const linea = `<div class="bx-l3"><span class="bx-ep" style="--c:${e.color}">${esc(e.nombre.replace(/s$/, ''))}</span>${vis.map((t) => `<span class="bx-et" style="--c:${hex(t.color)}">${esc(t.nombre)}</span>`).join('')}${mas > 0 ? `<span class="bx-masn">+${mas}</span>` : ''}${c.monto_en_juego > 0 ? `<span class="bx-monto">${din(c.monto_en_juego)}</span>` : ''}${a && tags.some((t) => sinTilde(t.nombre).includes(sinTilde(a.nombre.split(' ')[0]))) ? '' : `<span class="bx-quien">${a ? esc(a.nombre.split(' ')[0]) : 'Sin asignar'}</span>`}</div>`;
      // Si ya tiene su línea de etiquetas (repaso de cada minuto), se reemplaza en vez de agregar otra: así no se repiten.
      it.querySelectorAll('.bx-l3').forEach((x, i) => { if (i > 0) x.remove(); });
      const previa = it.querySelector('.bx-l3');
      if (previa) previa.outerHTML = linea; else if (fila) fila.outerHTML = linea; else it.querySelector('.cuerpo')?.insertAdjacentHTML('beforeend', linea);
      if (it.classList.contains('pend')) {
        const m = minutos(c), der = it.querySelector('.der');
        if (der && m >= 1) der.insertAdjacentHTML('afterbegin', `<span class="bx-esp ${m >= 15 ? 'rd' : 'am'}" title="Tiempo esperando respuesta">${ic('reloj')}${fmtMin(m)}</span>`);
      }
    });
  }

  // ---------- Cabecera del chat: etiquetas y etapa junto al nombre ----------
  function decorarCabecera() {
    const h = $('#chat-head'); if (!h || !sel || h.querySelector('.bx-htags')) return;
    const filaTags = h.querySelector(':scope > .fila[style*="width:100%"]');
    const nombre = h.querySelector(':scope > div[style*="flex:1"]');
    if (filaTags && nombre) {
      const e = CONFIG.etapas.find((x) => x.id === (sel.etapa || 'nuevo'));
      filaTags.classList.add('bx-htags'); filaTags.removeAttribute('style');
      filaTags.querySelectorAll('[data-quitar-tag]').forEach((b) => b.style.setProperty('--c', b.style.backgroundColor));
      if (e) filaTags.insertAdjacentHTML('afterbegin', `<span class="bx-ep" style="--c:${e.color}">${esc(e.nombre.replace(/s$/, ''))}</span>`);
      nombre.appendChild(filaTags);
    }
  }

  // ---------- Enganches con el CRM ----------
  const _pl = window.pintarLista;
  window.pintarLista = function () { const r = _pl.apply(this, arguments); try { decorarItems(); refrescar(); } catch (e) { console.warn('bx', e); } return r; };
  const _pc = window.pintarCabecera;
  window.pintarCabecera = function () { const r = _pc.apply(this, arguments); try { decorarCabecera(); } catch (e) { console.warn('bx', e); } return r; };
  // la lista agrega chats de a pocos al bajar: también se decoran
  new MutationObserver(() => { try { decorarItems(); } catch (e) {} }).observe(document.getElementById('chats'), { childList: true });
  // menú angosto también en el chat
  // En el chat el menú queda angosto; con el botón de arriba se abre y se vuelve a cerrar (se recuerda)
  const quiereAbierto = () => { try { return localStorage.getItem('bx_menu_abierto') === '1'; } catch (e) { return false; } };
  const ponerRiel = (enChat) => document.getElementById('side')?.classList.toggle('bx-riel', enChat && !quiereAbierto());
  const _ir = window.ir;
  window.ir = function (v) { const r = _ir.apply(this, arguments); ponerRiel(v === 'chats'); return r; };
  const plegar = document.getElementById('plegar');
  if (plegar) plegar.addEventListener('click', (e) => {
    if (typeof vistaActual === 'undefined' || vistaActual !== 'chats') return;
    e.stopImmediatePropagation();
    try { localStorage.setItem('bx_menu_abierto', quiereAbierto() ? '' : '1'); } catch (x) {}
    document.getElementById('side').classList.remove('mini');
    ponerRiel(true);
  }, true);
  if (typeof vistaActual !== 'undefined' && vistaActual === 'chats') ponerRiel(true);
  // el tiempo de espera avanza solo
  setInterval(() => { if (typeof vistaActual !== 'undefined' && vistaActual === 'chats' && !document.hidden) { $$('#chats .it').forEach((it) => { delete it.dataset.bx; it.querySelector('.bx-esp')?.remove(); }); decorarItems(); } }, 60000);
  const esperar = setInterval(() => { if (document.getElementById('lista') && typeof yo !== 'undefined' && yo) { clearInterval(esperar); montar(); } }, 300);
})();
