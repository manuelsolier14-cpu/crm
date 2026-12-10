const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const test = require('node:test');
const src = fs.readFileSync(new URL('file://' + __filename.replace(/\/tests\/[^/]+$/, '/index.html')), 'utf8');
const code = src.slice(src.indexOf('const UUID_FICHA ='), src.indexOf('async function cargarGuiaFicha('));
const caseId = '11111111-1111-1111-1111-111111111111';
const erpId = '22222222-2222-2222-2222-222222222222';
const pedId = '33333333-3333-3333-3333-333333333333';
const conv = { id: 'chat-test', contactos: { telefono: '+51 900 000 001' } };
const pedido = { id: pedId, erp_pedido_id: erpId };
const caso = { id: caseId, erp_id: erpId, numero: 'TEST-01', total: 129, adelanto: 30, saldo: 99, pagado_cobranza: 30, descuento: 10, estado_envio: 'en_agencia' };
function setup(rol = 'cobranza', result = { data: [caso] }) {
  const box = { innerHTML: '' }, btn = { dataset: { pagoCaso: caseId } }, hist = { dataset: { historialCaso: caseId } }, args = {}, esc = (s) => String(s).replaceAll('<','&lt;'), scope = {
    sel: conv, yo: { rol }, $: (s) => s === '#ficha-cobro' ? scope.currentBox : btn, $$: (s) => s === '[data-historial-caso]' ? [hist] : box.innerHTML.includes('data-pago-caso') ? [btn] : [],
    currentBox: box, din: (x) => 'S/ ' + x, esc, horaLarga: () => '10 dic', pintarFicha() {},
    sb: { from: (tabla) => ({ select: (campos) => ({
      or: (filtro) => { Object.assign(args, { tabla, campos, filtro }); return result; },
      in: (_, ids) => ({ eq: (col, accion) => ({ order: () => ({ limit: () => {
        args.hist = { tabla, campos, ids, col, accion };
        return { data: [{ caso_id: caseId, monto: 30, created_at: '2026-12-10T12:00:00Z' }, { caso_id: 'otro', monto: 999 }] };
      } }) }) }),
    }) }) },
    modalPagoCobranza: (o) => { args.modal = o; },
  };
  const ctx = vm.createContext(scope);
  vm.runInContext(code, ctx);
  return { ctx, box, btn, args, hist };
}
test('el saldo no resta dos veces el adelanto y separa descuento y pago de cobranza', () => {
  const { ctx } = setup();
  const f = (o) => JSON.parse(JSON.stringify(ctx.importesCobranzaFicha(o)));
  assert.deepEqual(f(caso), { total: 12900, adelanto: 3000, pagos: 3000, descuento: 1000, saldo: 5900 });
  assert.equal(f({ ...caso, saldo: null }).saldo, null);
  assert.equal(f({ ...caso, saldo: 15 }).saldo, 0);
});
test('consulta por IDs válidos, con tabla protegida y sin consultar datos extra', async () => {
  const { ctx, box, btn, args } = setup();
  await ctx.cargarResumenCobranzaFicha(conv, [pedido, { id: 'not-a-uuid' }], Promise.resolve([]));
  assert.equal(args.tabla, 'cobranza_casos');
  assert.equal(args.filtro, `pedido_id.in.(${pedId}),erp_id.in.(${erpId})`);
  assert.doesNotMatch(args.campos, /clave|dni|celular|\*/);
  assert.match(box.innerHTML, /Saldo por pagar.*S\/ 59/);
  btn.onclick();
  assert.equal(args.modal.casoId, caseId);
  assert.equal(args.modal.conversacionId, conv.id);
  assert.equal(args.modal.saldo, 59);
});
test('no vincula una guía devuelta para un teléfono diferente', async () => {
  const { ctx, args } = setup();
  await ctx.cargarResumenCobranzaFicha(conv, [], Promise.resolve([{ id: 'e:' + erpId, celular: '51900000002' }, { id: 'z:' + caseId, celular: '900000001' }]));
  assert.equal(args.filtro, `id.in.(${caseId})`);
});
test('sin permiso no consulta, sin saldo verificado no abre el pago', async () => {
  const no = setup('asesora');
  await no.ctx.cargarResumenCobranzaFicha(conv, [pedido], Promise.resolve([]));
  assert.deepEqual(no.args, {});
  const sin = setup('cobranza', { data: [{ ...caso, saldo: null }] });
  await sin.ctx.cargarResumenCobranzaFicha(conv, [pedido], Promise.resolve([]));
  assert.match(sin.box.innerHTML, /Saldo por pagar.*No disponible/);
  assert.doesNotMatch(sin.box.innerHTML, /data-pago-caso/);
});
test('al cambiar de chat no escribe saldos tardíos', async () => {
  const { ctx, box } = setup();
  let desbloquear;
  const work = ctx.cargarResumenCobranzaFicha(conv, [pedido], new Promise((r) => { desbloquear = r; }));
  ctx.sel = { id: 'otro-chat' };
  desbloquear([]);
  await work;
  assert.doesNotMatch(box.innerHTML, /TEST-01/);
});

test('muestra solo los pagos del pedido exacto, sin consultar la nota ni el comprobante', async () => {
  const { ctx, hist, args } = setup();
  await ctx.cargarResumenCobranzaFicha(conv, [pedido], Promise.resolve([]));
  assert.deepEqual(JSON.parse(JSON.stringify(args.hist)), { tabla: 'cobranza_gestiones', campos: 'caso_id,monto,created_at', ids: [caseId], col: 'accion', accion: 'pago' });
  assert.match(hist.innerHTML, /Historial registrado por Cobranza \(1\).*S\/ 30/);
  assert.doesNotMatch(hist.innerHTML, /999/);
});
