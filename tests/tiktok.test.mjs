// node --experimental-strip-types --test tests/tiktok.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
const u = await import('../supabase/functions/tiktok-mensajes/util.ts');

test('firma de TikTok', async () => {
  const cuerpo = '{"event":"im_receive_msg"}', t = 1765500000;
  const s = createHmac('sha256', 'secreto').update(`${t}.${cuerpo}`).digest('hex');
  assert.equal(await u.firmaTikTokValida(`t=${t},s=${s}`, cuerpo, 'secreto', t + 3), true);
  assert.equal(await u.firmaTikTokValida(`t=${t},s=${s}`, cuerpo + ' ', 'secreto', t), false);
  assert.equal(await u.firmaTikTokValida(`t=${t},s=${s}`, cuerpo, 'otro', t), false);
  assert.equal(await u.firmaTikTokValida(`t=${t},s=${s}`, cuerpo, 'secreto', t + 3600), false);
});

test('evento entrante', () => {
  const e = u.leerEvento({ event: 'im_receive_msg', user_openid: 'NEG', content: JSON.stringify({ conversation_id: 'C1', message_id: 'M1', timestamp: 1765500000000, type: 'text', text: { body: 'Hola' }, from: 'Ana', from_user: { id: 'CLI' }, to_user: { id: 'NEG' } }) });
  assert.equal(e.entrante, true); assert.equal(e.conversacion, 'C1'); assert.equal(u.textoDeEvento(e), 'Hola'); assert.equal(e.nombreCliente, 'Ana');
  const eco = u.leerEvento({ event: 'im_send_msg', user_openid: 'NEG', content: { conversation_id: 'C1', message_id: 'M2', type: 'text', from_user: { id: 'NEG' }, to_user: { id: 'CLI' } } });
  assert.equal(eco.entrante, false);
});

test('ventana de 48 h', () => {
  const ahora = Date.parse('2026-12-12T12:00:00Z');
  assert.equal(u.ventanaAbierta('2026-12-11T00:00:00Z', ahora), true);
  assert.equal(u.ventanaAbierta('2026-12-10T11:00:00Z', ahora), false);
  assert.equal(u.ventanaAbierta(null, ahora), false);
});

test('mensajes del bot a TikTok', () => {
  assert.deepEqual(u.deWhatsAppATikTok({ type: 'text', text: { body: 'Precio *S/ 89*' } }), [{ tipo: 'texto', texto: 'Precio S/ 89' }]);
  const b = u.deWhatsAppATikTok({ type: 'interactive', interactive: { type: 'button', header: { type: 'image', image: { link: 'https://x/a.jpg' } }, body: { text: '¿Cuál?' }, action: { buttons: [{ reply: { title: '1 frasco' } }, { reply: { title: '2 frascos' } }] } } });
  assert.equal(b[0].tipo, 'imagen'); assert.match(b[1].texto, /1\. 1 frasco\n2\. 2 frascos/);
  assert.deepEqual(u.deWhatsAppATikTok({ type: 'video', video: { link: 'x', caption: 'Mira' } }), [{ tipo: 'texto', texto: 'Mira' }]);
  assert.throws(() => u.deWhatsAppATikTok({ type: 'template' }));
});
