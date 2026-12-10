const { abrirPagina } = require('./cargar');
(async () => {
  const H = { modo: 'ok', llamadas: 0, max: 0, activas: 0 };
  H.h = (q) => {
    if (q.tabla === 'cobranza_prioridad' || q.tabla === 'cobranza_avance_hoy') { H.llamadas++; }
    if (q.tabla === 'cobranza_avance_hoy') {
      if (H.modo === '500') return { error: { message: 'HTTP 500', code: '500' }, delay: 30 };
      return { data: [{ cobrador_id: 'd1', cobrados_hoy: 3, monto_hoy: 210 }], delay: 30 };
    }
    if (q.tabla === 'cobranza_prioridad') return { data: [{ id: 'k1', nivel: 'cobrar_hoy', nivel_orden: 1, puntaje: 5, saldo: 70 }], delay: 30 };
    if (q.tabla === 'rpc:cobranza_conversacion') {
      const caso = q.filtros.find((f) => f[0] === 'eq')[2].p_caso;
      if (caso === 'ok') return { data: 'conv-1' };
      const m = { nx: ['caso_inexistente', 'P0002'], den: ['acceso_denegado', '42501'], cel: ['celular_invalido', '22023'] }[caso];
      return { error: { message: m[0], code: m[1] } };
    }
    return { data: [] };
  };
  const w = await abrirPagina(require('path').join(__dirname, '..', 'cobranza.html'), H);
  w.eval("yo = { id: 'd1', rol: 'cobranza', nombre: 'Jhon' }; pintar = () => {}; cargarExtras = async () => {}; cargarGuias = async () => {};");
  const res = {};
  // 1) refrescos solapados: 5 pedidos a la vez → 1 en curso + 1 vuelta extra
  H.llamadas = 0;
  await Promise.all([w.eval('cargar()'), w.eval('cargar()'), w.eval('cargar()'), w.eval('cargar()'), w.eval('cargar()')]);
  res.solapados_5_pedidos_consultas = H.llamadas; // 2 vueltas x 3 consultas (prioridad, avance, cerrados) = 6
  res.total_ok = w.eval('JSON.stringify(avance)');
  // 2) HTTP 500 simulado: se conserva el último total correcto
  H.modo = '500'; await w.eval('cargar()');
  res.total_tras_500 = w.eval('JSON.stringify(avance)');
  res.aviso = (w.document.querySelector('#aviso-desact')?.textContent || '').slice(0, 80);
  H.modo = 'ok'; await w.eval('cargar()');
  res.aviso_tras_recuperar = !!w.document.querySelector('#aviso-desact');
  // 3) cobranza_conversacion: caso válido y rechazos
  const toasts = []; w.eval('toast = (m) => window.__t.push(m)'); w.__t = toasts;
  const btn = () => { const b = w.document.createElement('button'); return b; };
  let destino = null; w.eval("irAlChat.toString()");
  for (const c of ['nx', 'den', 'cel']) await w.irAlChat(c, btn());
  res.mensajes = toasts;
  try { await w.irAlChat('ok', btn()); } catch (e) {}
  res.valido_navega_a = w.location.href;
  console.log(JSON.stringify(res, null, 1)); process.exit(0);
})().catch((e) => { console.log("FALLO", e.stack); process.exit(1); });
