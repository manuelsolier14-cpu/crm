/* DISEÑO v4 (solo en la copia de prueba): historial del cliente en la ficha y tendencia de 7 días en el Dashboard.
   Solo LEE datos que ya existen. No crea, cambia ni borra nada. */
(function () {
  'use strict';
  const EST = { borrador: '#64748B', pendiente: '#64748B', por_adelantar: '#D97706', por_validar: '#D97706', confirmado: '#0FA968', en_preparacion: '#0891B2', validado_hoy: '#0D9488', enviado: '#2563EB', por_recoger: '#7C3AED', entregado: '#16A34A', incidencia: '#EA580C', cancelado: '#DC2626', devuelto: '#DC2626' };
  const dinero = (n) => (typeof din === 'function' ? din(n) : 'S/ ' + Math.round(Number(n || 0)));
  const fecha = (f) => new Date(f).toLocaleDateString('es-PE', { day: 'numeric', month: 'short', year: 'numeric' });
  const hace = (f) => { const d = Math.floor((Date.now() - new Date(f)) / 864e5); return d <= 0 ? 'hoy' : d === 1 ? 'ayer' : `hace ${d} días`; };

  /* ---------- 1) Historial del cliente: línea de tiempo ---------- */
  async function historial() {
    const fc = document.getElementById('ficha-c'); if (!fc) return;
    const card = [...fc.querySelectorAll(':scope > .card')].find((c) => c.querySelector('#p-nuevo')); if (!card || card.dataset.v4) return;
    card.dataset.v4 = '1'; card.classList.add('v4-hist');
    const items = [...card.querySelectorAll(':scope > div.col')].filter((d) => d.querySelector('select[data-ped]'));
    const ids = items.map((d) => d.querySelector('select[data-ped]').dataset.ped);
    let info = {};
    if (ids.length) { try { const { data } = await sb.from('pedidos').select('id, created_at, estado, total').in('id', ids); (data || []).forEach((p) => info[p.id] = p); } catch (e) {} }
    const tl = document.createElement('div'); tl.className = 'v4-tl';
    items[0]?.before(tl);
    let total = 0, entregados = 0, caidos = 0;
    items.forEach((d) => {
      const s = d.querySelector('select[data-ped]'); const p = info[s.dataset.ped] || {};
      const pinta = () => d.style.setProperty('--e', EST[s.value] || '#64748B');
      pinta(); s.addEventListener('change', pinta); s.classList.add('v2-est'); s.style.setProperty('--e', EST[s.value] || '#64748B');
      s.addEventListener('change', () => s.style.setProperty('--e', EST[s.value] || '#64748B'));
      d.classList.add('v4-ped');
      if (p.created_at) d.insertAdjacentHTML('afterbegin', `<div class="v4-fecha">${fecha(p.created_at)} · ${hace(p.created_at)}</div>`);
      tl.appendChild(d);
      total += Number(p.total || 0); if (s.value === 'entregado') entregados++; if (['cancelado', 'devuelto'].includes(s.value)) caidos++;
    });
    if (items.length) {
      const tit = card.querySelector('.entre .k');
      if (tit) tit.insertAdjacentHTML('afterend', `<div class="v4-res"><span><b>${items.length}</b> pedido${items.length > 1 ? 's' : ''}</span><span><b>${dinero(total)}</b> en total</span>${entregados ? `<span class="ok"><b>${entregados}</b> entregado${entregados > 1 ? 's' : ''}</span>` : ''}${caidos ? `<span class="mal"><b>${caidos}</b> cancelado${caidos > 1 ? 's' : ''}</span>` : ''}${items.length > 1 ? '<span class="rec">Cliente que recompra</span>' : ''}</div>`);
    }
  }

  /* ---------- 2) Dashboard: tendencia de los últimos 7 días ---------- */
  let tendCache = { t: 0, datos: null };
  async function tendencia() {
    const cuerpo = document.getElementById('d-cuerpo'); const grid = cuerpo?.querySelector(':scope > .etapas-grid');
    if (!grid || cuerpo.querySelector('.v4-tend')) return;
    const caja = document.createElement('div'); caja.className = 'v4-tend'; caja.innerHTML = '<div class="v4-tend-c v3-cargando" style="min-height:90px"></div>';
    grid.after(caja);
    if (!tendCache.datos || Date.now() - tendCache.t > 120000) {
      const desde = new Date(); desde.setHours(0, 0, 0, 0); desde.setDate(desde.getDate() - 6);
      try { const { data } = await sb.from('pedidos').select('created_at, total, estado').gte('created_at', desde.toISOString()).limit(5000); tendCache = { t: Date.now(), datos: data || [] }; } catch (e) { tendCache = { t: Date.now(), datos: [] }; }
    }
    const dias = [...Array(7)].map((_, i) => { const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - 6 + i); return { d, n: 0, s: 0, c: 0 }; });
    tendCache.datos.forEach((p) => { const f = new Date(p.created_at); f.setHours(0, 0, 0, 0); const x = dias.find((y) => y.d.getTime() === f.getTime()); if (!x) return; x.n++; x.s += Number(p.total || 0); if (!['pendiente', 'borrador', 'cancelado', 'devuelto', 'por_adelantar', 'por_validar'].includes(p.estado)) x.c++; });
    const barras = (k, color) => { const max = Math.max(1, ...dias.map((x) => x[k])); return `<svg viewBox="0 0 140 40" preserveAspectRatio="none" class="v4-spark">${dias.map((x, i) => { const h = Math.max(2, (x[k] / max) * 36); return `<rect x="${i * 20 + 2}" y="${40 - h}" width="15" height="${h}" rx="3" fill="${color}" opacity="${i === 6 ? 1 : .45}"><title>${x.d.toLocaleDateString('es-PE', { weekday: 'short', day: 'numeric' })}: ${k === 's' ? dinero(x[k]) : x[k]}</title></rect>`; }).join('')}</svg><div class="v4-dias">${dias.map((x, i) => `<span class="${i === 6 ? 'hoy' : ''}">${i === 6 ? 'Hoy' : x.d.toLocaleDateString('es-PE', { weekday: 'short' }).replace('.', '')}</span>`).join('')}</div>`; };
    const comp = (k, fmt) => { const hoy = dias[6][k], ayer = dias[5][k]; const dif = ayer ? Math.round((hoy - ayer) / ayer * 100) : null; const cls = dif == null ? '' : dif >= 0 ? 'sube' : 'baja'; return `<div class="v4-vs"><b>${fmt(hoy)}</b> hoy <span class="${cls}">${dif == null ? '' : (dif >= 0 ? '▲ ' : '▼ ') + Math.abs(dif) + '% vs ayer'}</span></div>`; };
    const sum = (k) => dias.reduce((a, x) => a + x[k], 0);
    caja.innerHTML = `
      <div class="v4-tend-c"><div class="v4-tend-t">Pedidos · últimos 7 días</div><div class="v4-tend-n">${sum('n')}</div>${comp('n', (v) => v)}${barras('n', '#2563EB')}</div>
      <div class="v4-tend-c"><div class="v4-tend-t">Monto de pedidos · 7 días</div><div class="v4-tend-n">${dinero(sum('s'))}</div>${comp('s', dinero)}${barras('s', '#0FA968')}</div>
      <div class="v4-tend-c"><div class="v4-tend-t">Confirmados o más · 7 días</div><div class="v4-tend-n">${sum('c')}</div>${comp('c', (v) => v)}${barras('c', '#7C3AED')}</div>
      <div class="v4-tend-nota">Todos los pedidos que entraron cada día, sin filtros. Pasa el mouse por una barra para ver el día.</div>`;
  }

  let cola = false;
  new MutationObserver(() => { if (cola) return; cola = true; setTimeout(() => { cola = false; try { historial(); tendencia(); } catch (e) {} }, 150); })
    .observe(document.body, { childList: true, subtree: true });
  document.documentElement.classList.add('v4');
})();
