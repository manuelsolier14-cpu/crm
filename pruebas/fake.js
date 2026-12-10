// Supabase simulado: cada consulta se resuelve con handler(q) => {data,error,delay}
function crearFake(handler) {
  const builder = (tabla) => {
    const q = { tabla, filtros: [], tipo: 'select' };
    const p = {};
    ['select','eq','neq','lt','gt','gte','lte','in','or','order','limit','not','is','ilike','match','range','contains'].forEach((m) => p[m] = (...a) => { q.filtros.push([m, ...a]); return p; });
    ['insert','update','delete','upsert'].forEach((m) => p[m] = (v) => { q.tipo = m; q.valor = v; return p; });
    p.single = p.maybeSingle = () => { q.uno = true; return p; };
    p.then = (res, rej) => { const r = handler(q) || {}; return new Promise((ok) => setTimeout(() => ok({ data: r.data ?? null, error: r.error ?? null }), r.delay || 0)).then(res, rej); };
    return p;
  };
  const sb = {
    from: builder,
    rpc: (fn, args) => builder('rpc:' + fn).eq('args', args),
    channel: () => ({ on() { return this; }, subscribe() { return this; } }),
    removeChannel() {},
    auth: { getSession: async () => ({ data: { session: null } }), onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }), getUser: async () => ({ data: { user: null } }) },
    storage: { from: () => ({ upload: async () => ({}), createSignedUrl: async () => ({ data: { signedUrl: 'x' } }), getPublicUrl: () => ({ data: { publicUrl: 'x' } }) }) },
    functions: { invoke: async () => ({ data: {} }) },
  };
  return sb;
}
module.exports = { crearFake };
