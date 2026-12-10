// Copia los comprobantes históricos del bucket público «media» al bucket privado «comprobantes»
// y guarda la nueva ruta en pagos.comprobante_ruta. No borra nada del bucket público.
// Uso (solo service_role):  POST { "seco": true }  → solo cuenta;  POST { "seco": false, "lote": 50 } → copia
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);

Deno.serve(async (req) => {
  const auth = req.headers.get('Authorization') || '';
  if (auth !== `Bearer ${Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')}`) return new Response('no autorizado', { status: 401 });
  const { seco = true, lote = 50 } = await req.json().catch(() => ({}));
  const { data: pagos, error } = await sb.from('pagos')
    .select('id, conversacion_id, comprobante_url')
    .is('comprobante_ruta', null).not('comprobante_url', 'is', null).not('conversacion_id', 'is', null)
    .limit(lote);
  if (error) return Response.json({ error: error.message }, { status: 500 });
  const res = { revisados: pagos.length, copiados: 0, omitidos: [] as unknown[], seco };
  for (const p of pagos) {
    const m = String(p.comprobante_url).match(/\/storage\/v1\/object\/public\/media\/(.+)$/);
    if (!m) { res.omitidos.push({ id: p.id, motivo: 'no está en media' }); continue; }
    const origen = decodeURIComponent(m[1]);
    const destino = `${p.conversacion_id}/historico-${origen.split('/').pop()}`;
    if (seco) { res.copiados++; continue; }
    const { data: blob, error: e1 } = await sb.storage.from('media').download(origen);
    if (e1 || !blob) { res.omitidos.push({ id: p.id, motivo: e1?.message || 'sin archivo' }); continue; }
    const { error: e2 } = await sb.storage.from('comprobantes').upload(destino, blob, { contentType: blob.type || 'image/jpeg', upsert: true });
    if (e2) { res.omitidos.push({ id: p.id, motivo: e2.message }); continue; }
    const { error: e3 } = await sb.from('pagos').update({ comprobante_ruta: destino }).eq('id', p.id);
    if (e3) { res.omitidos.push({ id: p.id, motivo: e3.message }); continue; }
    res.copiados++;
  }
  return Response.json(res);
});
