const { JSDOM, VirtualConsole } = require('jsdom'); const fs = require('fs'); const { crearFake } = require('./fake');
const archivo = process.argv[2];
const errores = [];
const vc = new VirtualConsole(); vc.on('jsdomError', (e) => { if (!/Not implemented/.test(e.message)) errores.push(e.message); });
const html = fs.readFileSync(archivo, 'utf8').replace(/<script src="https:\/\/cdn[^"]*"><\/script>/g, '');
const dom = new JSDOM(html, { runScripts: 'dangerously', url: 'https://x.test/', pretendToBeVisual: true, virtualConsole: vc,
  beforeParse(w) { w.supabase = { createClient: () => crearFake(() => ({ data: [] })) }; w.scrollTo = () => {}; } });
setTimeout(() => {
  const w = dom.window, r = {};
  for (const f of ['recargar', 'abrir', 'enviar', 'iniciar', 'entrar', 'cargarAnteriores', 'ponerEtiqueta', 'visibles', 'cargarPostventa']) { try { r[f] = w.eval('typeof ' + f); } catch (e) { r[f] = 'ERROR: ' + e.message; } }
  r.abrir_envuelto_cobranza = /_abrirCobranza/.test(w.eval('abrir.toString()'));
  r.errores_al_cargar = errores;
  console.log(JSON.stringify(r, null, 1)); process.exit(0);
}, 300);
