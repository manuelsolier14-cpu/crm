/* =====================================================================
   CONTRASTE AUTOMÁTICO — que todo se lea bien en claro, suave y oscuro
   Revisa etiquetas, etapas y textos con color propio. Si el texto no se
   lee bien sobre su fondo, ajusta el tono (más oscuro o más claro) sin
   cambiar el color: Depurax sigue verde, Frío sigue azul.
   ===================================================================== */
(function () {
  'use strict';
  const OBJETIVO = 4.5; // contraste mínimo recomendado para texto
  const CANDIDATOS = [
    '.chip', '.tag-b', '.tag-add', '.bx-et', '.bx-ep', '.bx-tags button', '.bx-etapas button span', '.canal-tag', '[data-quitar-tag]', '.tag', '.ret',
    '.sc', '.tk', '.muted', '.opc i', '.err', '.peligro', '.m .w', '.banner', '.np-sec', '.k-tit', '.nl', '.bx-esp', '.bx-monto', '.esp', '.pts',
    '[style*="color:"]', '[style*="color: "]',
  ].join(',');
  const SALTAR = '#side, svg, script, style, .ux-heroe, input, textarea, select, option, .m .tx, #pop-emo';

  const parse = (c) => { const m = String(c).match(/rgba?\(([^)]+)\)/); if (!m) return null; const p = m[1].split(/[\s,/]+/).filter(Boolean).map(Number); return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 }; };
  const lin = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
  const lum = (c) => 0.2126 * lin(c.r) + 0.7152 * lin(c.g) + 0.0722 * lin(c.b);
  const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  const mezclar = (a, b, t) => ({ r: a.r + (b.r - a.r) * t, g: a.g + (b.g - a.g) * t, b: a.b + (b.b - a.b) * t, a: 1 });
  const sobre = (top, bot) => ({ r: top.r * top.a + bot.r * (1 - top.a), g: top.g * top.a + bot.g * (1 - top.a), b: top.b * top.a + bot.b * (1 - top.a), a: 1 });
  const css = (c) => `rgb(${Math.round(c.r)}, ${Math.round(c.g)}, ${Math.round(c.b)})`;

  function fondoDe(el) {
    const capas = []; let e = el;
    while (e && e.nodeType === 1) {
      const cs = getComputedStyle(e);
      if (cs.backgroundImage && cs.backgroundImage !== 'none' && !/gradient/.test(cs.backgroundImage)) return null; // sobre una imagen: no se toca
      const c = parse(cs.backgroundColor);
      if (c && c.a > 0) { capas.push(c); if (c.a >= 0.98) break; }
      e = e.parentElement;
    }
    let base = capas.length && capas[capas.length - 1].a >= 0.98 ? capas.pop() : (parse(getComputedStyle(document.body).backgroundColor) || { r: 255, g: 255, b: 255, a: 1 });
    while (capas.length) base = sobre(capas.pop(), base);
    return base;
  }

  function ajustar(el) {
    if (!el || el.nodeType !== 1 || el.closest(SALTAR)) return;
    if (!el.textContent.trim()) return;
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden') return;
    // se compara con el color original (sin el ajuste anterior)
    if (el.dataset.cx) { el.style.removeProperty('color'); delete el.dataset.cx; }
    const fg0 = parse(getComputedStyle(el).color); const bg = fondoDe(el);
    if (!fg0 || !bg) return;
    let op = 1; for (let e = el; e && e.nodeType === 1; e = e.parentElement) op *= +getComputedStyle(e).opacity;
    const conOp = (c) => sobre({ ...c, a: (c.a == null ? 1 : c.a) * op }, bg);
    const fg = conOp(fg0);
    if (ratio(fg, bg) >= OBJETIVO) return;
    // hacia el negro o hacia el blanco, según qué lado permite leer mejor
    const negro = { r: 12, g: 20, b: 16, a: 1 }, blanco = { r: 255, g: 255, b: 255, a: 1 };
    const destino = ratio(negro, bg) >= ratio(blanco, bg) ? negro : blanco;
    const base = { ...fg0, a: 1 }; let mejor = base;
    for (let t = 0.1; t <= 1.001; t += 0.05) { mejor = mezclar(base, destino, t); if (ratio(conOp(mejor), bg) >= OBJETIVO) break; }
    el.style.setProperty('color', css(mejor), 'important'); el.dataset.cx = '1';
  }

  function revisar(raiz) {
    if (!raiz || raiz.nodeType !== 1) return;
    if (raiz.matches && raiz.matches(CANDIDATOS)) ajustar(raiz);
    raiz.querySelectorAll && raiz.querySelectorAll(CANDIDATOS).forEach(ajustar);
  }

  let cola = new Set(), prog = false;
  function vaciar() { prog = false; const l = [...cola]; cola = new Set(); l.forEach((n) => { if (n.isConnected) revisar(n); }); }
  function encolar(n) { cola.add(n); if (!prog) { prog = true; requestAnimationFrame(vaciar); } }

  function arrancar() {
    revisar(document.body);
    new MutationObserver((ms) => { for (const m of ms) { if (m.type === 'childList') m.addedNodes.forEach((n) => n.nodeType === 1 && encolar(n)); else if (m.target.nodeType === 1 && !m.target.dataset.cxSet) encolar(m.target); } })
      .observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] });
    // al cambiar de tema se vuelve a calcular todo
    new MutationObserver(() => setTimeout(() => revisar(document.body), 60)).observe(document.documentElement, { attributes: true, attributeFilter: ['data-tema', 'data-variante', 'class'] });
    // por si algo se pintó sin avisar (por ejemplo, estilos que cargan tarde)
    setTimeout(() => revisar(document.body), 1500);
  }
  window.CONTRASTE = { revisar: () => revisar(document.body) };
  if (document.body) arrancar(); else document.addEventListener('DOMContentLoaded', arrancar);
})();
