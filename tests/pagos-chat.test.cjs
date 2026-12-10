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
      disabled: false, files: [], hidden: false, value: '', textContent: '',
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

test('Cobranza abre únicamente en el chat y rol autorizados', () => {
  const { ctx, cuadro } = entorno();
  ctx.yo.rol = 'asesora';
  ctx.modalPagoCobranza(casoDemo());
  assert.equal(cuadro.isConnected, false);
  ctx.yo.rol = 'cobranza';
  ctx.modalPagoCobranza({ ...casoDemo(), conversacionId: 'chat-2' });
  assert.equal(cuadro.isConnected, false);
  ctx.modalPagoCobranza({ ...casoDemo(), erpId: null });
  assert.equal(cuadro.isConnected, false);
  ctx.modalPagoCobranza(casoDemo());
  assert.match(cuadro.html, /pedido #FICTICIO-001/);
  assert.match(cuadro.html, /disabled>Registrar en Unbox System/);
});

test('la foto se ve solo localmente y no se procesa si el chat cambió', () => {
  const { ctx, get, operaciones, lectores } = entorno();
  ctx.modalPagoCobranza(casoDemo());
  const foto = get('#uc-pago-foto'), vista = get('#uc-pago-vista');
  foto.files = [{ size: 40, type: 'image/png' }];
  foto.onchange();
  const primero = lectores[0].lector;
  primero.result = 'data:image/png;base64,AAAA';
  primero.onload();
  vista.onload();
  assert.equal(vista.hidden, false);
  assert.match(get('#uc-pago-estado').textContent, /no se ha enviado/);
  foto.files = [{ size: 45, type: 'image/jpeg' }];
  foto.onchange();
  ctx.sel = { id: 'chat-2' };
  const tarde = lectores[1].lector;
  tarde.result = 'data:image/jpeg;base64,AAAA';
  tarde.onload();
  assert.equal(vista.hidden, true);
  assert.equal(vista.getAttribute('src'), null);
  assert.deepEqual(operaciones, []);
});

test('el selector rechaza SVG y fotos demasiado pesadas sin leerlas', () => {
  const { ctx, get, lectores } = entorno();
  ctx.modalPagoCobranza(casoDemo());
  const foto = get('#uc-pago-foto');
  for (const f of [
    { size: 40, type: 'image/svg+xml' },
    { size: 6_000_001, type: 'image/png' },
  ]) {
    foto.files = [f];
    foto.onchange();
    assert.match(get('#uc-pago-estado').textContent, /hasta 6 MB/);
  }
  assert.equal(lectores.length, 0);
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
