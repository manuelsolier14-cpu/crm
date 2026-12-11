'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '../index.html'), 'utf8');
const ai = source.split('// ---------- Sugerencias y correcciones de la IA ----------')[1].split('function corregirBot(')[0];
function deferred() {
  let resolve;
  const promise = new Promise((done) => { resolve = done; });
  return { promise, resolve };
}

function aiContext({ update = async () => ({ error: null }), generar = async () => ({ respuesta: 'Nueva sugerencia' }) } = {}) {
  const wrap = { hidden: false, innerHTML: '', classList: {
    add() { wrap.hidden = true; },
    remove() { wrap.hidden = false; },
  } };
  const controls = Object.fromEntries(['#sug-desc', '#sug-usar', '#b-ia', '#txt'].map((x) => [x, {}]));
  controls['#txt'].focus = () => {};
  const convA = { id: 'A', sugerencia_ia: 'Sugerencia A' }, convB = { id: 'B', sugerencia_ia: 'Sugerencia B' };
  const llamadas = [], avisos = [];
  const ctx = vm.createContext({
    sel: convA, convs: [convA, convB], esc: String,
    $: (selector) => selector === '#sug' ? wrap : controls[selector],
    toast: (message) => avisos.push(message),
    llamar: generar,
    sb: { from: (tabla) => ({ update: (payload) => ({
      eq: (key1, value1) => ({ eq: (key2, value2) => {
        llamadas.push({ tabla, payload: { ...payload }, [key1]: value1, [key2]: value2 });
        return update();
      } }),
    }) }) },
  });
  ctx.ventanaWhatsAppCerrada = () => false;
  vm.runInContext(ai + '\npintarSugerencia();', ctx);
  return { ctx, wrap, controls, convA, convB, llamadas, avisos };
}

test('Descartar closes the real suggestion handler immediately and a chat switch does not clear another suggestion', async () => {
  const red = deferred();
  const f = aiContext({ update: () => red.promise });
  assert.match(f.wrap.innerHTML, /Sugerencia A/);
  const save = f.controls['#sug-desc'].onclick();
  assert.equal(f.wrap.hidden, true);
  assert.equal(f.wrap.innerHTML, '');
  assert.deepEqual(f.llamadas, [{ tabla: 'conversaciones', payload: { sugerencia_ia: null }, id: 'A', sugerencia_ia: 'Sugerencia A' }]);
  f.ctx.sel = f.convB;
  vm.runInContext('pintarSugerencia()', f.ctx);
  red.resolve({ error: null });
  await save;
  assert.equal(f.convA.sugerencia_ia, null);
  assert.equal(f.convB.sugerencia_ia, 'Sugerencia B');
  assert.match(f.wrap.innerHTML, /Sugerencia B/);
});

test('discarded suggestion stays closed through a refresh while a separately displayed bot summary remains', async () => {
  const red = deferred();
  const f = aiContext({ update: () => red.promise });
  f.ctx.sel.resumen_ia = 'Resumen';
  const save = f.controls['#sug-desc'].onclick();
  f.ctx.sel = { ...f.convA };
  vm.runInContext('pintarSugerencia()', f.ctx);
  assert.doesNotMatch(f.wrap.innerHTML, /Sugerencia A|sug-desc/);
  assert.match(f.wrap.innerHTML, /Resumen/);
  red.resolve({ error: { message: 'sin permiso' } });
  await save;
  assert.equal(f.avisos.length, 1);
  assert.match(f.avisos[0], /no se pudo guardar/);
});

test('a delayed AI result is not displayed in another chat', async () => {
  const red = deferred();
  const f = aiContext({ generar: () => red.promise });
  const ask = vm.runInContext('pedirSugerencia()', f.ctx);
  f.ctx.sel = f.convB;
  vm.runInContext('pintarSugerencia()', f.ctx);
  red.resolve({ respuesta: 'Respuesta A tardía' });
  await ask;
  assert.equal(f.convB.sugerencia_ia, 'Sugerencia B');
  assert.doesNotMatch(f.wrap.innerHTML, /tardía/);
});
