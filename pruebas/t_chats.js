const { abrirPagina } = require('./cargar');
const msgs = (conv, n) => Array.from({ length: n }, (_, i) => ({ id: i + 1, conversacion_id: conv, direccion: i % 2 ? 'entrante' : 'saliente', autor_tipo: i % 2 ? 'cliente' : 'asesora', texto: `${conv}-m${i + 1}`, created_at: new Date(Date.UTC(2026, 11, 1) + i * 60000).toISOString() }));
const BASE = { A: msgs('A', 601), B: msgs('B', 3) };
(async () => {
  const H = { retraso: { A: 400, B: 20 } };
  H.h = (q) => {
    if (q.tabla === 'mensajes' && q.tipo === 'select') {
      const conv = q.filtros.find((f) => f[0] === 'eq' && f[1] === 'conversacion_id')[2];
      const lt = q.filtros.find((f) => f[0] === 'lt'); const lim = q.filtros.find((f) => f[0] === 'limit')[1];
      let l = BASE[conv].slice().reverse(); if (lt) l = l.filter((m) => m.id < lt[2]);
      return { data: l.slice(0, lim), delay: H.retraso[conv] };
    }
    if (q.tabla === 'mensajes' && q.tipo === 'insert') return { data: { ...q.valor, id: 9999, created_at: new Date().toISOString() }, delay: 300 };
    return { data: [] };
  };
  const w = await abrirPagina(require('path').join(__dirname, '..', 'index.html'), H);
  w.eval(`yo = { id: 'u1', rol: 'asesora', nombre: 'Ana' }; equipo = [];
    convs = [{ id: 'A', contactos: { nombre: 'Cliente A', telefono: '51911' }, modo_ia: 'piloto', conversacion_etiquetas: [] },
             { id: 'B', contactos: { nombre: 'Cliente B', telefono: '51922' }, modo_ia: 'copiloto', conversacion_etiquetas: [] }];
    pintarLista = () => {}; contarNoLeidos = () => {}; pintarFicha = () => {}; pintarBanner = () => {}; pintarSugerencia = () => {}; toast = () => {};
    if (!document.getElementById('chat')) document.body.insertAdjacentHTML('beforeend', '<div id="chat"></div><div id="ficha"></div>');`);
  const r = {};
  const txt = () => w.document.querySelector('#txt');
  const textos = () => [...w.document.querySelectorAll('#msgs [data-mid]')].map((d) => d.textContent);
  // Abrir A (lento), escribir borrador en A, abrir B antes de que A responda
  const pA = w.abrir('A'); await new Promise((s) => setTimeout(s, 30));
  txt().value = 'borrador para A'; txt().dispatchEvent(new w.Event('input'));
  const pB = w.abrir('B'); await pB; txt().value = 'borrador B'; txt().dispatchEvent(new w.Event('input'));
  await pA; await new Promise((s) => setTimeout(s, 50)); // A responde de último
  r.chat_abierto = w.eval('sel.id');
  r.mensajes_visibles_en_B = textos().length;
  r.todos_son_de_B = textos().every((t) => t.includes('B-m'));
  r.modo_B = w.eval('sel.modo_ia');
  r.borrador_B_intacto = txt().value;
  // Enviar nota interna desde B y cambiar a A antes de que la base responda
  w.document.querySelector('#interna').checked = true; txt().value = 'nota en B';
  const pEnv = w.enviar();
  H.retraso.A = 20; const pA2 = w.abrir('A'); await pA2; await pEnv; await new Promise((s) => setTimeout(s, 50));
  r.nota_de_B_no_aparece_en_A = !textos().some((t) => t.includes('nota en B'));
  r.borrador_A_recuperado = txt().value;
  // 601 mensajes: el más reciente aparece al abrir y se puede ir hacia atrás
  const vis = textos();
  r.A_mensajes_iniciales = vis.length;
  r.A_ultimo_visible = vis[vis.length - 1].match(/A-m\d+/)[0];
  r.boton_anteriores = !!w.document.querySelector('#ant-msgs');
  await w.cargarAnteriores(); r.A_tras_pagina_2 = textos().length;
  await w.cargarAnteriores(); r.A_tras_pagina_3 = textos().length;
  for (let i = 0; i < 5 && w.document.querySelector('#ant-msgs'); i++) await w.cargarAnteriores();
  const t = textos(); r.A_total_final = t.length; r.A_primero = t[0].match(/A-m\d+/)[0]; r.A_ultimo = t[t.length - 1].match(/A-m\d+/)[0];
  r.sin_duplicados = new Set(t).size === t.length;
  r.boton_desaparece_al_final = !w.document.querySelector('#ant-msgs');
  r.temporizador_limpiado = w.eval('typeof ecomTimer');
  console.log(JSON.stringify(r, null, 1)); process.exit(0);
})().catch((e) => { console.log('FALLO', e.stack); process.exit(1); });
