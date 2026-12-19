/* DISEÑO v2 · ajustes de estructura (solo en la copia de prueba). No quita información: solo la ordena. */
(function () {
  'use strict';
  function ordenarCabecera() {
    const h = document.getElementById('chat-head'); if (!h) return;
    const nombre = h.querySelector(':scope > div[style*="flex:1"]');
    if (nombre) nombre.classList.add('v2-nom');
    // etiquetas en su propia fila, debajo del nombre
    const tags = h.querySelector('.bx-htags');
    if (tags && tags.parentElement !== h) h.appendChild(tags);
    // acciones agrupadas a la derecha
    let acc = h.querySelector(':scope > .v2-acc');
    if (!acc) { acc = document.createElement('div'); acc.className = 'v2-acc'; (tags && tags.parentElement === h ? h.insertBefore(acc, tags) : h.appendChild(acc)); }
    [...h.children].forEach((el) => {
      if (el === acc || el === tags || el === nombre || el.id === 'volver' || el.classList.contains('av')) return;
      acc.appendChild(el);
    });
  }
  const espera = setInterval(() => {
    if (typeof window.pintarCabecera !== 'function' || !document.getElementById('chat-head')) return;
    clearInterval(espera);
    const _pc = window.pintarCabecera;
    window.pintarCabecera = function () { const r = _pc.apply(this, arguments); try { ordenarCabecera(); } catch (e) { console.warn('v2', e); } return r; };
    try { pintarCabecera = window.pintarCabecera; } catch (_) {}
    ordenarCabecera();
  }, 200);
  /* ---------- Colores de estado y etiquetas suaves ---------- */
  const EST = { borrador: '#64748B', pendiente: '#64748B', por_adelantar: '#D97706', por_validar: '#D97706', confirmado: '#0FA968', en_preparacion: '#0891B2', validado_hoy: '#0D9488', enviado: '#2563EB', por_recoger: '#7C3AED', entregado: '#16A34A', incidencia: '#EA580C', cancelado: '#DC2626', devuelto: '#DC2626' };
  function pintarEstados(raiz) {
    raiz.querySelectorAll('select[data-est]').forEach((s) => {
      s.classList.add('v2-est'); s.style.setProperty('--e', EST[s.value] || '#64748B');
      if (!s.dataset.v2) { s.dataset.v2 = '1'; s.addEventListener('change', () => s.style.setProperty('--e', EST[s.value] || '#64748B')); }
    });
  }
  function suavizar(raiz) {
    raiz.querySelectorAll('.vista:not(#v-chats) .chip[style*="background"], .vista:not(#v-chats) .tag[style*="background"]').forEach((c) => {
      if (c.classList.contains('v2-suave') || c.closest('button.tag-b')) return;
      const bg = c.style.backgroundColor; if (!bg || bg === 'transparent') return;
      c.style.setProperty('--c', bg); c.classList.add('v2-suave');
    });
  }
  let cola = false;
  new MutationObserver(() => { if (cola) return; cola = true; requestAnimationFrame(() => { cola = false; try { pintarEstados(document); suavizar(document); } catch (e) {} }); })
    .observe(document.body, { childList: true, subtree: true });
  document.documentElement.classList.add('v2');
})();
