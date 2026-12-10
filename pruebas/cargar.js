const { JSDOM, VirtualConsole } = require('jsdom'); const fs = require('fs'); const { crearFake } = require('./fake');
async function abrirPagina(archivo, handler) {
  const html = fs.readFileSync(archivo, 'utf8').replace(/<script src="https:\/\/cdn[^"]*"><\/script>/g, '');
  const vc = new VirtualConsole(); if (process.env.DBG) vc.on('jsdomError', (e) => console.log('ERR', e.message));
  const dom = new JSDOM(html, { runScripts: 'dangerously', url: 'https://x.test/', pretendToBeVisual: true, virtualConsole: vc,
    beforeParse(w) { w.supabase = { createClient: () => crearFake((q) => handler.h(q)) }; w.alert = () => {}; w.scrollTo = () => {}; w.HTMLElement.prototype.scrollIntoView = () => {}; } });
  await new Promise((r) => setTimeout(r, 80));
  return dom.window;
}
module.exports = { abrirPagina };
