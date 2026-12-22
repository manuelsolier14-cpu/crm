'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const vm = require('node:vm');

const fuente = readFileSync(join(__dirname, '..', 'index.html'), 'utf8');
const entrada = fuente.slice(fuente.indexOf('// ---------- Historial y recuperación'), fuente.indexOf('function bajar()'));
const msg = (id, conversacion_id = 'A', texto = 'ficticio') => ({
  id, conversacion_id, texto, direccion: 'entrante', created_at: new Date(Date.UTC(2026, 11, 10, 0, 0, id)).toISOString(),
});
function espera() {
  let resolver;
  const promesa = new Promise((r) => { resolver = r; });
  return { resolver, promesa };
}

function escena() {
  const consultas = [], scripts = [], esperas = [], recargas = [], elementos = new Map();
  const eventosDocumento = {}, eventosVentana = {};
  const nodo = () => ({
    rows: [], scrollTop: 0, scrollHeight: 100, clientHeight: 100, classList: { remove() {} },
    addEventListener() {}, insertAdjacentHTML() {},
    set innerHTML(x) { this.html = x; if (!x) this.rows.length = 0; },
    get innerHTML() { return this.html || ''; },
  });
  const obtener = (s) => {
    if (!elementos.has(s)) elementos.set(s, nodo());
    return elementos.get(s);
  };
  const chat = obtener('#chat');
  Object.defineProperty(chat, 'innerHTML', { set() { elementos.set('#msgs', nodo()); } });
  const sb = { from(tabla) {
    const q = { tabla, filtros: [], orden: [] };
    const b = {
      select() { return b; },
      eq(campo, valor) { q.filtros.push(['eq', campo, valor]); return b; },
      gte(campo, valor) { q.filtros.push(['gte', campo, valor]); return b; },
      gt(campo, valor) { q.filtros.push(['gt', campo, valor]); return b; },
      order(campo, opts) { q.orden.push([campo, opts.ascending]); return b; },
      limit(n) { q.limite = n; return b; },
      maybeSingle() { consultas.push(q); return esperas.shift().promesa; },
      abortSignal(signal) { q.signal = signal; consultas.push(q); return esperas.shift().promesa; },
    };
    return b;
  } };
  const contexto = vm.createContext({
    VER_COMO:null, aplicarVistaBandeja() {},
    sb, Date, AbortController, setTimeout, clearTimeout,
    setInterval(fn, ms) { scripts.push({ fn, ms }); return 1; },
    document: { hidden: false, addEventListener: (t, fn) => { eventosDocumento[t] = fn; } },
    window: { addEventListener: (t, fn) => { eventosVentana[t] = fn; } },
    navigator: { onLine: true }, $: obtener, ultimoDia: null, vistaActual: 'chats', yo: { id: 'operador' },
    sel: null, convs: [{ id: 'A', no_leidos: 0 }, { id: 'B', no_leidos: 0 }],
    recargar: () => recargas.push(1), pintarLista() {}, contarNoLeidos() {}, ic: String, toast() {},
    pintarCabecera() {}, pintarBanner() {}, pintarSugerencia() {}, pintarFicha() {}, audioAlAbrirChat() {},
    enviar() { throw new Error('Ninguna prueba debe enviar mensajes'); }, pedirSugerencia() {}, adjuntar() {}, grabar() {}, abrirEmojis() {},
    pintarMensaje(m) { const rows = obtener('#msgs').rows; if (!rows.some((x) => x.id === m.id)) rows.push(m); },
    actualizarMensaje(m) { const rows = obtener('#msgs').rows; const i = rows.findIndex((x) => x.id === m.id); if (i >= 0) rows[i] = m; },
    bajar: () => { obtener('#msgs').scrolls = (obtener('#msgs').scrolls || 0) + 1; },
  });
  contexto.registrarEntranteVentana = () => false;
  vm.runInContext(entrada, contexto);
  const diferir = () => { const p = espera(); esperas.push(p); return p.resolver; };
  const filas = () => obtener('#msgs').rows.map(({ id, texto }) => [id, texto]);
  const h = () => vm.runInContext('historialChat', contexto);
  return { contexto, consultas, recargas, scripts, diferir, obtener, filas, h, eventosDocumento, eventosVentana };
}

test('la suscripción real enruta INSERT/UPDATE y arranca el respaldo', () => {
  assert.match(fuente, /table: 'mensajes'[^\n]+mensajeChatEnVivo\(p\.new, 'INSERT'\)/);
  assert.match(fuente, /table: 'mensajes'[^\n]+mensajeChatEnVivo\(p\.new, 'UPDATE'\)/);
  assert.match(fuente, /\.subscribe\(estadoCanalChat\);\s+iniciarRecuperacionChat\(\);/);
});

test('un mensaje llega durante la primera carga sin duplicarse y conserva su versión más reciente', async () => {
  const f = escena(), resolver = f.diferir();
  const abrir = f.contexto.abrir('A');
  assert.deepEqual(f.consultas[0].orden, [['created_at', false], ['id', false]]);
  assert.equal(f.consultas[0].limite, 600);
  f.contexto.mensajeChatEnVivo(msg(3, 'B'), 'INSERT');
  assert.deepEqual(f.filas(), []);
  f.contexto.mensajeChatEnVivo(msg(2), 'INSERT');
  assert.deepEqual(f.filas(), [[2, 'ficticio']]);
  f.contexto.mensajeChatEnVivo(msg(2, 'A', 'actualizado'), 'UPDATE');
  resolver({ data: [msg(2), msg(1), msg(9, 'B')], error: null });
  await abrir;
  assert.deepEqual(f.filas(), [[1, 'ficticio'], [2, 'actualizado']]);
});

test('al cambiar de chat, se cancela la lectura anterior y su respuesta no toca el nuevo', async () => {
  const f = escena(), a = f.diferir(), b = f.diferir();
  const abriendoA = f.contexto.abrir('A');
  const abriendoB = f.contexto.abrir('B');
  assert.equal(f.consultas[0].signal.aborted, true);
  b({ data: [msg(4, 'B')], error: null });
  await abriendoB;
  a({ data: [msg(8, 'A')], error: null });
  await abriendoA;
  f.contexto.mensajeChatEnVivo(msg(9, 'A'), 'INSERT');
  assert.deepEqual(f.filas(), [[4, 'ficticio']]);
  assert.equal(f.contexto.sel.id, 'B');
});

test('una consulta tardía del contacto no reemplaza otro chat que se abrió después', async () => {
  const f = escena(), a = f.diferir(), b = f.diferir();
  const abriendoA = f.contexto.abrir('nuevo-A');
  const abriendoB = f.contexto.abrir('B');
  b({ data: [msg(4, 'B')], error: null });
  await abriendoB;
  a({ data: { id: 'nuevo-A', no_leidos: 0 }, error: null });
  await abriendoA;
  assert.deepEqual(f.filas(), [[4, 'ficticio']]);
  assert.equal(f.consultas.length, 2);
  assert.equal(f.contexto.sel.id, 'B');
});

test('el respaldo recupera un mensaje perdido aunque Realtime ya entregó otros más nuevos, paginando', async () => {
  const f = escena(), cargar = f.diferir();
  const apertura = f.contexto.abrir('A');
  cargar({ data: [msg(1)], error: null }); await apertura;
  for (let i = 140; i <= 156; i++) f.contexto.mensajeChatEnVivo(msg(i), 'INSERT');
  const bloque1 = f.diferir(), bloque2 = f.diferir();
  const rescate = f.contexto.recuperarHistorialChat(f.h());
  assert.deepEqual(f.consultas[1].filtros, [['eq', 'conversacion_id', 'A'], ['gte', 'id', '1']]);
  bloque1({ data: Array.from({ length: 150 }, (_, i) => msg(i + 1)), error: null });
  await new Promise(setImmediate);
  assert.deepEqual(f.consultas[2].filtros, [['eq', 'conversacion_id', 'A'], ['gt', 'id', '150']]);
  bloque2({ data: Array.from({ length: 6 }, (_, i) => msg(i + 151)), error: null });
  await rescate;
  assert.deepEqual(f.filas().map(([id]) => id), Array.from({ length: 156 }, (_, i) => i + 1));
});

test('fracaso de red conserva los mensajes y la reconexión completa lo que faltaba', async () => {
  const f = escena(), primero = f.diferir();
  const apertura = f.contexto.abrir('A');
  primero({ data: [msg(1)], error: null }); await apertura;
  const falla = f.diferir(), lectura = f.contexto.recuperarHistorialChat(f.h());
  falla({ data: null, error: { message: 'falla ficticia' } }); await lectura;
  assert.deepEqual(f.filas(), [[1, 'ficticio']]);
  assert.ok(f.h().siguienteConsulta > Date.now());
  const vuelve = f.diferir();
  f.contexto.estadoCanalChat('SUBSCRIBED');
  vuelve({ data: [msg(2), msg(1)], error: null }); await f.h().enCurso;
  assert.deepEqual(f.filas(), [[1, 'ficticio'], [2, 'ficticio']]);
  assert.equal(f.h().fallos, 0);
});

test('el temporizador no consulta otras pantallas ni una pestaña oculta', async () => {
  const f = escena(), primero = f.diferir();
  const apertura = f.contexto.abrir('A');
  primero({ data: [msg(3)], error: null }); await apertura;
  f.contexto.iniciarRecuperacionChat();
  f.contexto.iniciarRecuperacionChat();
  assert.equal(f.scripts.length, 1);
  assert.equal(f.scripts[0].ms, 12000);
  f.contexto.document.hidden = true; f.scripts[0].fn();
  f.contexto.document.hidden = false; f.contexto.vistaActual = 'dashboard'; f.scripts[0].fn();
  assert.equal(f.consultas.length, 1);
  f.contexto.vistaActual = 'chats'; f.contexto.navigator.onLine = false; f.scripts[0].fn();
  assert.equal(f.consultas.length, 1);
  const vuelve = f.diferir();
  f.contexto.navigator.onLine = true;
  f.eventosVentana.online();
  vuelve({ data: [msg(4), msg(3)], error: null }); await f.h().enCurso;
  assert.deepEqual(f.filas(), [[3, 'ficticio'], [4, 'ficticio']]);
});
