const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const { test } = require('node:test');

const html = readFileSync(join(__dirname, '..', 'index.html'), 'utf8');
const modales = html.slice(html.indexOf('function normalizarOperacionPago('), html.indexOf('async function modalPedido('));

function entorno() {
  const operaciones = [];
  const cuadro = { isConnected: false, html: '' };
  const elementos = new Map();
  const lectores = [];
  const get = (id) => {
    if (!elementos.has(id)) elementos.set(id, {
      disabled: false, files: [], hidden: false, value: '', textContent: '', style: {}, innerHTML: '',
      removeAttribute(k) { delete this[k]; }, getAttribute(k) { return this[k] ?? null; },
    });
    return elementos.get(id);
  };
  let resolver;
  const ctx = vm.createContext({
    sel: { id: 'chat-1' },
    yo: { id: 'empleado-1', rol: 'cobranza' },
    CONFIG: { moneda: 'S/' },
    esc: (s) => String(s).replaceAll('<', '&lt;'),
    abrirModal: (html) => { cuadro.html = html; cuadro.isConnected = true; return cuadro; },
    cerrarModal: () => { cuadro.isConnected = false; },
    toast: (text) => operaciones.push({ aviso: text }),
    pintarFicha: () => operaciones.push('ficha'),
    $: get,
    sb: {
      from: (tabla) => ({
        insert: (fila) => {
          operaciones.push({ tabla, fila });
          return { select: () => ({ maybeSingle: () => new Promise((resolve) => { resolver = resolve; }) }) };
        },
      }),
    },
    FileReader: class {
      readAsDataURL(foto) { lectores.push({ foto, lector: this }); }
    },
  });
  vm.runInContext(modales, ctx);
  return { ctx, cuadro, get, recibir: (r) => resolver(r), operaciones, lectores };
}

function casoDemo() {
  return { casoId: 'caso-prueba', erpId: 'erp-prueba', numero: 'FICTICIO-001', conversacionId: 'chat-1', saldo: 47.9 };
}

test('el pago CRM rechaza el clic después de cambiar de conversación', async () => {
  const { ctx, get, operaciones } = entorno();
  ctx.modalPago('pedido-1');
  get('#pg-monto').value = '31';
  ctx.sel = { id: 'chat-2' };
  await get('#pg-ok').onclick();
  assert.deepEqual(operaciones, []);
  assert.match(get('#pg-err').textContent, /Cambiaste de conversación/);
});

test('doble clic del pago CRM escribe una sola vez y conserva su pedido y conversación', async () => {
  const { ctx, get, recibir, operaciones, cuadro } = entorno();
  ctx.modalPago('pedido-1');
  get('#pg-monto').value = '31';
  get('#pg-met').value = 'Yape';
  get('#pg-op').value = 'ABC-12';
  const pendiente = get('#pg-ok').onclick();
  await get('#pg-ok').onclick();
  assert.equal(operaciones.length, 1);
  assert.equal(operaciones[0].tabla, 'pagos');
  assert.equal(operaciones[0].fila.pedido_id, 'pedido-1');
  assert.equal(operaciones[0].fila.conversacion_id, 'chat-1');
  assert.equal(operaciones[0].fila.operacion, 'ABC-12');
  ctx.sel = { id: 'chat-2' };
  recibir({ data: { id: 'pago-1' }, error: null });
  await pendiente;
  assert.equal(cuadro.isConnected, false);
  assert.equal(operaciones[1].aviso, 'Pago guardado en el CRM');
  assert.equal(operaciones.length, 2);
});

function entornoCobranza({ fotos = [], respuesta = { data: { ok: true, completo: true }, error: null } } = {}) {
  const base = entorno();
  const llamadas = [];
  const cadena = { select: () => cadena, eq: () => cadena, not: () => cadena, order: () => cadena, limit: async () => ({ data: fotos }) };
  base.ctx.sb.from = () => cadena;
  base.ctx.sb.functions = { invoke: async (nombre, { body }) => { llamadas.push({ nombre, body }); return nombre === 'cobranza-pago' ? respuesta : { data: { ok: true, operacion: '27707862', monto: 59, metodo: 'YAPE', medio: 'Yape', destinatario: 'Diana Anc*' } }; } };
  base.ctx.normalizarOperacionPago = (v) => String(v || '').replace(/\s+/g, '').toUpperCase();
  base.ctx.$$ = () => [];
  base.ctx.achicarFotoPago = async () => 'data:image/jpeg;base64,AAAA';
  base.ctx.URL = { createObjectURL: () => 'blob:x' };
  return { ...base, llamadas };
}

test('Cobranza abre únicamente en el chat y rol autorizados', async () => {
  const { ctx, cuadro } = entornoCobranza();
  ctx.yo.rol = 'asesora';
  await ctx.modalPagoCobranza(casoDemo());
  assert.equal(cuadro.isConnected, false);
  ctx.yo.rol = 'cobranza';
  await ctx.modalPagoCobranza({ ...casoDemo(), conversacionId: 'chat-2' });
  assert.equal(cuadro.isConnected, false);
  await ctx.modalPagoCobranza({ ...casoDemo(), erpId: null });
  assert.equal(cuadro.isConnected, false);
  await ctx.modalPagoCobranza(casoDemo());
  assert.match(cuadro.html, /pedido #FICTICIO-001/);
  assert.match(cuadro.html, /Registrar pago/);
});

test('el pago del chat se registra una sola vez en Unbox System con operación, medio y a nombre de quién', async () => {
  const { ctx, get, llamadas, operaciones, cuadro } = entornoCobranza();
  await ctx.modalPagoCobranza(casoDemo());
  const foto = get('#uc-pago-foto');
  foto.files = [{ size: 40, type: 'image/png' }];
  await foto.onchange();
  await new Promise((r) => setTimeout(r, 0));
  assert.equal(get('#uc-pago-op').value, '27707862');
  assert.match(get('#uc-pago-datos').innerHTML, /Diana Anc\*/);
  get('#uc-pago-met').value = 'YAPE';
  get('#uc-pago-monto').value = '59';
  const uno = get('#uc-pago-ok').onclick();
  await get('#uc-pago-ok').onclick();
  await uno;
  const pagos = llamadas.filter((x) => x.nombre === 'cobranza-pago');
  assert.equal(pagos.length, 1);
  assert.equal(pagos[0].body.caso_id, 'caso-prueba');
  assert.equal(pagos[0].body.operacion, '27707862');
  assert.equal(pagos[0].body.destinatario, 'Diana Anc*');
  assert.equal(pagos[0].body.medio, 'Yape');
  assert.equal(cuadro.isConnected, false);
  assert.ok(operaciones.includes('ficha'));
});

test('el selector rechaza SVG y fotos demasiado pesadas sin leerlas', async () => {
  const { ctx, get, llamadas } = entornoCobranza();
  await ctx.modalPagoCobranza(casoDemo());
  const foto = get('#uc-pago-foto');
  for (const f of [
    { size: 40, type: 'image/svg+xml' },
    { size: 6_000_001, type: 'image/png' },
  ]) {
    foto.files = [f];
    await foto.onchange();
    assert.match(get('#uc-pago-estado').textContent, /hasta 6 MB/);
  }
  assert.equal(llamadas.length, 0);
});

test('un Yape sin referencia queda en el formulario sin registrar', async () => {
  const { ctx, get, operaciones } = entorno();
  ctx.modalPago('pedido-1');
  get('#pg-monto').value = '10';
  get('#pg-met').value = 'Yape';
  get('#pg-op').value = ' \u200b ';
  await get('#pg-ok').onclick();
  assert.deepEqual(operaciones, []);
  assert.match(get('#pg-err').textContent, /operación/);
});

test('un alta sin fila no anuncia pago y evita un reenvío inmediato', async () => {
  const { ctx, get, recibir, operaciones, cuadro } = entorno();
  ctx.modalPago('pedido-1');
  get('#pg-monto').value = '10';
  get('#pg-met').value = 'Plin';
  get('#pg-op').value = ' 123 45 ';
  const pendiente = get('#pg-ok').onclick();
  recibir({ data: null, error: null });
  await pendiente;
  await get('#pg-ok').onclick();
  assert.equal(operaciones.length, 1);
  assert.equal(operaciones[0].fila.operacion, '12345');
  assert.equal(cuadro.isConnected, true);
  assert.match(get('#pg-err').textContent, /Posible pago repetido/);
});
