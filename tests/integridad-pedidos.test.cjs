const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const { test } = require('node:test');

const index = readFileSync(join(__dirname, '..', 'index.html'), 'utf8');
const cobranza = readFileSync(join(__dirname, '..', 'cobranza.html'), 'utf8');
const bloque = (fuente, inicio, fin) => fuente.slice(fuente.indexOf(inicio), fuente.indexOf(fin, fuente.indexOf(inicio)));
const comprobarCambio = (base, selector) => {
  const llamadas = [];
  const ctx = vm.createContext({
    yo: { id: 'luis' }, toast() {}, pintarFicha() {}, pintarCabPedidos() {},
    CONFIG: { estadosPedido: { confirmado: 'Confirmado' } },
    $$: () => [selector],
    sb: { from: () => ({ update: (c) => ({ eq: () => { llamadas.push(c); return { error: null }; } }) }) },
  });
  vm.runInContext(base, ctx);
  return { ctx, llamadas };
};
test('confirmar desde Pedidos o el tablero conserva a Ana incluso si la copia no trae asesora', async () => {
  const { ctx, llamadas } = comprobarCambio(bloque(index, 'async function cambiarEstado(', '/* ======================= CARRITOS'));
  const pedido = { id: 'P1', asesora_id: 'ana' };
  await ctx.cambiarEstado(pedido, 'confirmado');
  await ctx.cambiarEstado({ id: 'P1' }, 'confirmado');
  assert.equal(pedido.asesora_id, 'ana');
  assert.equal(llamadas.length, 2);
  for (const cambio of llamadas) assert.deepEqual(Object.keys(cambio), ['estado']);
});

test('el selector de estado en la ficha no envía asignación', async () => {
  const selector = { value: 'confirmado', dataset: { ped: 'P1' } };
  const { llamadas } = comprobarCambio(bloque(index, "  $$('#ficha [data-ped]')", "  $$('#ficha [data-validar]')"), selector);
  await selector.onchange();
  assert.deepEqual(Object.keys(llamadas[0]), ['estado']);
});

test('el modal únicamente asigna al crear, no al confirmar ni al guardar una edición', () => {
  const modal = bloque(index, 'async function modalPedido(', '/* ======================= TABLEROS');
  assert.equal((modal.match(/asesora_id:/g) || []).length, 1);
  assert.match(modal, /insert\(\{ \.\.\.datos, estado: .+?, asesora_id: registrador/);
  assert.match(modal, /update\(\{ estado: 'confirmado' \}\).eq\('id', pid\)/);
  assert.match(modal, /guardandoPedido \|\| pagoPorVerificar/);
  assert.match(modal, /if \(error \|\| !data\?\.id\) return alertaPago\(\)/);
});

function formCobranza() {
  const fp = { isConnected: true, monto: { value: '10' }, metodo: { value: 'YAPE' }, op: { value: '' }, foto: { files: [] } };
  const boton = { disabled: false }, aviso = { style: {} }, writes = [], toasts = [];
  let responder;
  const ctx = vm.createContext({
    casoPorId: () => ({ numero: 'P1' }), saldoReal: () => 30, EXTRA: {}, abrirModal() {},
    soles: (n) => 'S/' + n, esc: (x) => x, $: (id) => ({ '#f-pago': fp, '#p-ok': boton, '#p-err': aviso })[id],
    sb: { functions: { invoke: (_, dto) => { writes.push(dto.body); return new Promise((r) => { responder = r; }); } } },
    cerrarModal() { fp.isConnected = false; }, toast: (t) => toasts.push(t), cargar() {},
  });
  vm.runInContext(bloque(cobranza, 'function registrarPago(id)', '/* ===== Alertas:'), ctx);
  ctx.registrarPago('C1');
  return { fp, boton, aviso, writes, toasts, recibir: (r) => responder(r), submit: () => fp.onsubmit({ preventDefault() {}, target: fp }) };
}

test('Cobranza exige operación y no reenvía luego de una respuesta incierta', async () => {
  const f = formCobranza();
  await f.submit();
  assert.equal(f.writes.length, 0);
  assert.match(f.aviso.textContent, /N.º de operación/);
  f.fp.op.value = ' 12 34 ';
  const p = f.submit();
  await f.submit();
  assert.equal(f.writes.length, 1);
  assert.equal(f.writes[0].operacion, '1234');
  f.recibir({ data: null, error: new Error('conexión') });
  await p;
  await f.submit();
  assert.equal(f.writes.length, 1);
  assert.equal(f.boton.disabled, true);
  assert.match(f.aviso.textContent, /Por verificar/);
  assert.equal(f.toasts.length, 0);
});

test('Cobranza mantiene el flujo para un pago confirmado de efectivo', async () => {
  const f = formCobranza();
  f.fp.metodo.value = 'EFECTIVO';
  const p = f.submit();
  f.recibir({ data: { ok: true, saldo: 30, pagado: 10 }, error: null });
  await p;
  assert.equal(f.toasts.length, 1);
  assert.match(f.toasts[0], /S\/20/);
  assert.equal(f.fp.isConnected, false);
});
