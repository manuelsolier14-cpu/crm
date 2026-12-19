const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const { chromium } = require('playwright');

test('Cobranza: compromisos, avisos, cambio de día en Lima y cierre (sin servicios externos)', async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined, args: ['--no-sandbox'] });
  try {
    const page = await browser.newPage();
    page.setDefaultTimeout(4500);
    const errores = [], externos = [];
    page.on('pageerror', (e) => errores.push(e.message));
    await page.clock.install({ time: new Date('2026-12-11T04:59:00.000Z') });
    await page.addInitScript(() => {
      Object.defineProperty(window, 'Notification', { configurable: true, value: class { static permission = 'denied'; } });
      // El aviso de sonido no es necesario para ejercitar sus acciones.
      window.AudioContext = undefined;
      const fila = (id, nombre, valores = {}) => ({
        id, cliente: nombre, numero: id.padStart(3, '0'), nivel: 'cobrar_hoy',
        nivel_orden: 2, puntaje: 65, saldo: 75, cobrador_id: 'gestora1',
        cobrador: 'Gestora de prueba', dias_en_agencia: 0,
        estado_envio: 'en_agencia', celular: '900000000', ...valores,
      });
      const casos = [
        fila('1', 'Prueba ordinario'),
        fila('2', 'Prueba futuro', { promesa_fecha: '2026-12-11', nivel: 'se_pierde', ultima_nota: 'Compromiso de recojo: Viernes' }),
        fila('3', 'Prueba hoy', { promesa_fecha: '2026-12-10', ultima_nota: 'Compromiso de pago: Transferencia' }),
        fila('4', 'Prueba vencido', { promesa_fecha: '2026-12-08', nivel: 'preparar', dias_en_agencia: 4 }),
        fila('5', 'Prueba cerrado', { promesa_fecha: '2026-12-10', nivel: 'cerrado', cobrado_at: '2026-12-10T12:00:00Z' }),
        fila('6', 'Prueba otra cartera', { promesa_fecha: '2026-12-10', cobrador_id: 'gestora2' }),
        fila('7', 'Prueba rechazo', { promesa_fecha: '2026-12-10', nivel: 'rescate', dias_en_agencia: 2 }),
        ...Array.from({ length: 11 }, (_, i) => fila(String(100 + i), 'Extra ' + i, { promesa_fecha: '2026-12-10' })),
      ];
      const inserts = [];
      window.__prueba = { casos, inserts, buscarFalla: false, paginas: [], pagos: [], wa: [], pagoOk: false };
      window.open = (url) => { window.__prueba.wa.push(url); return null; };
      const ok = (data) => ({ data, error: null });
      function from(tabla) {
        const filtros = {}, w = { select: (cols) => { filtros.campos = cols; return w; }, order: () => w, limit: () => w, or: () => w, like: () => w, in: (campo, set) => { filtros.in = [campo, set]; return w; }, gte: () => w,
          neq: (campo, valor) => { (filtros.neq ||= []).push([campo, valor]); return w; },
          eq: (campo, valor) => { (filtros.eq ||= []).push([campo, valor]); return w; },
          is: () => w,
          not: (campo, op, valor) => { (filtros.not ||= []).push([campo, op, valor]); return w; },
          range: (a, b) => { filtros.rango = [a, b]; return w; },
          single: () => Promise.resolve(ok({ id: 'gestora1', rol: 'cobranza', nombre: 'Gestora de prueba', activo: true })),
          insert: (f) => {
            inserts.push({...f,created_at:new Date().toISOString()});
            const x = casos.find((c) => c.id === f.caso_id);
            if (x && f.accion === 'promete') { x.promesa_fecha = f.promesa_fecha; x.etapa = 'promete'; x.ultima_nota = f.nota; }
            if (x && f.accion === 'recogio') { x.nivel = 'cerrado'; x.entregado_at = new Date().toISOString(); }
            if (x && ['no_contesta','contesto','rechaza','retorno'].includes(f.accion)) {
              x.etapa = {no_contesta:'no_contesta',contesto:'contactado',rechaza:'rechaza',retorno:'rechaza'}[f.accion];
              x.ultima_gestion_at = new Date().toISOString();
              if (f.accion === 'rechaza' || f.accion === 'retorno') x.nivel = 'rescate';
              if (f.accion === 'retorno') x.retorno_at = new Date().toISOString();
            }
            return Promise.resolve(ok(null));
          },
          then: (resolve) => {
            if (tabla === 'cobranza_casos' && filtros.campos === 'id,promesa_fecha') {
              const filas = casos.filter((x) => x.promesa_fecha && (filtros.eq || []).every(([k, v]) => x[k] === v));
              window.__prueba.paginas.push(filtros.rango[0]);
              return resolve(ok(filas.slice(filtros.rango[0], filtros.rango[1] + 1).map(({ id, promesa_fecha }) => ({ id, promesa_fecha }))));
            }
            if (tabla === 'cobranza_prioridad') {
              let rows = casos.filter((x) => (filtros.neq || []).every(([k, v]) => x[k] !== v) && (filtros.eq || []).every(([k, v]) => x[k] === v));
              if (filtros.in) {
                const [campo, set] = filtros.in;
                if (filtros.campos === '*' || /dni|clave_recojo/.test(filtros.campos)) throw new Error('La consulta adicional no puede pedir datos privados innecesarios');
                rows = rows.filter((x) => set.includes(x[campo]));
              } else rows = rows.filter((x) => x.id !== '4'); // el vencido solo llega de la consulta de compromisos
              return resolve(ok(structuredClone(rows)));
            }
            if (tabla === 'cobranza_gestiones' && filtros.campos === 'caso_id,accion,created_at') return resolve(ok(inserts.filter(x => filtros.in[1].includes(x.caso_id) && (['contesto','no_contesta','promete','rechaza','retorno'].includes(x.accion) || x.accion === 'whatsapp' && String(x.nota).startsWith('WhatsApp enviado:'))).reverse()));
            if (tabla === 'cobranza_avisos') return resolve(ok([{ caso_id: '2', hito: 7, via: 'mensaje' }]));
            return resolve(ok([]));
          },
        };
        return w;
      }
      window.supabase = { createClient: () => ({
        auth: { getSession: async () => ok({ session: { user: { id: 'gestora1' } } }) },
        from, rpc: async (nombre, args) => ok(nombre === 'cobranza_buscar' && !window.__prueba.buscarFalla ? structuredClone(casos.filter((x) => x.numero === String(args.q))) : []),
        channel: () => ({ on: () => ({ subscribe() {} }) }),
        functions: { invoke: async (nombre, { body }) => {
          if (nombre !== 'cobranza-pago') return ok({ ok: true });
          window.__prueba.pagos.push(body);
          if(window.__prueba.pagoOk){
            const x=casos.find(x=>x.id===body.caso_id);
            x.nivel='cerrado';x.cobrado_at=new Date().toISOString();x.pagado_cobranza=Number(x.saldo||0); // como el trigger real
            return ok({ok:true,completo:true});
          }
          return { data: null, error: new Error('respuesta perdida simulada') };
        } },
      }) };
    });
    const html = fs.readFileSync(path.join(__dirname, '..', 'cobranza.html'), 'utf8');
    await page.route('**/*', async (route) => {
      const url = route.request().url();
      if (url === 'http://crm.test/cobranza.html') await route.fulfill({ contentType: 'text/html', body: html });
      else if (/^http:\/\/crm\.test\/(?:ui-pro|ui-v2|ui-v3|boxy-v2|contraste)[\w-]*\.(css|js)(\?|$)/.test(url)) { const f = url.slice('http://crm.test/'.length).split('?')[0]; await route.fulfill({ contentType: f.endsWith('.css') ? 'text/css' : 'application/javascript', body: fs.readFileSync(path.join(__dirname, '..', f), 'utf8') }); }
      else if (url.startsWith('https://cdn.jsdelivr.net/') || url.startsWith('https://fonts.googleapis.com/') || url === 'http://crm.test/icono-unbox.jpg') await route.fulfill({ status: 204, body: '' });
      else { externos.push(url); await route.abort(); }
    });
    await page.goto('http://crm.test/cobranza.html');
    const contenido = page.locator('.contenido'), alertas = page.locator('#alertas-cob');
    const card = (id) => contenido.locator('[data-id="' + id + '"]');
    await card('1').waitFor();
    assert.equal(await card('2').count(), 0);
    assert.equal(await card('3').count(), 0);
    assert.equal(await alertas.locator('[data-al="c:2:2026-12-11"]').count(), 0);
    assert.equal(await alertas.locator('[data-al="a27"]').count(), 0);

    await card('1').locator('[data-a="pago"]').click();
    await page.getByRole('button', { name: /Guardar pago/ }).click();
    await page.locator('#p-err').getByText(/N.º de operación/).waitFor();
    assert.equal(await page.evaluate(() => window.__prueba.pagos.length), 0);
    await page.locator('#f-pago input[name="op"]').fill(' 123 45 ');
    await page.getByRole('button', { name: /Guardar pago/ }).click();
    await page.locator('#p-err').getByText(/Por verificar/).waitFor();
    assert.equal(await page.locator('#p-ok').isDisabled(), true);
    assert.deepEqual(await page.evaluate(() => window.__prueba.pagos.map((p) => p.operacion)), ['12345']);
    await page.getByRole('button', { name: 'Cancelar', exact: true }).click();

    // Un clic exitoso revisa una sola alerta, no las demás ni el caso.
    await page.evaluate(() => { window.__prueba.buscarFalla = true; });
    await alertas.locator('[data-al="l1"]').click();
    assert.equal(await alertas.locator('[data-al="l1"]').count(), 1);
    await page.evaluate(() => { window.__prueba.buscarFalla = false; });
    await alertas.locator('[data-al="l1"]').click();
    await alertas.locator('[data-al="l1"]').waitFor({ state: 'detached' });
    await alertas.locator('[data-al="c:3:2026-12-10"]').click();
    await card('3').waitFor();
    await alertas.locator('[data-al="c:3:2026-12-10"]').waitFor({ state: 'detached' });
    assert.equal(await alertas.locator('[data-al="c:4:2026-12-08"]').count(), 1);
    assert.equal(await contenido.getByRole('heading', { name: 'Acordados para hoy · 13', exact: true }).count(), 1);
    assert.equal(await contenido.getByRole('heading', { name: 'Vencidos que siguen abiertos · 1', exact: true }).count(), 1);
    assert.equal(await card('5').count(), 0);
    assert.equal(await card('6').count(), 1); // cobranza en equipo: se ve la cartera de la otra gestora;
    assert.equal(await card('7').count(), 0);

    // Reprogramar desde la interfaz guarda el tipo y la fecha, y quita el aviso de hoy.
    assert.equal(await card('3').locator('[data-resultado-gestion]').count(), 0); // ya no hay «Registrar resultado»
    await card('3').locator('[data-a="llamar"]').click();
    await page.locator('#modal [data-r="promete"]').click();
    await page.locator('#m-tipo').selectOption('pago');
    await page.locator('#m-fecha').fill('2026-12-13');
    await page.locator('#m-guardar').click();
    await card('3').waitFor({ state: 'detached' });
    const guardado = await page.evaluate(() => window.__prueba.inserts.at(-1));
    assert.equal(guardado.promesa_fecha, '2026-12-13');
    assert.equal(guardado.nota, 'Compromiso de pago: fecha acordada');

    await page.locator('button[data-tab="promete"]').click();
    await card('2').waitFor();
    assert.equal(await card('2').locator('[data-a="llamar"],[data-a="wa"]').count(), 0);
    assert.equal(await card('3').count(), 1);
    await page.locator('#al-ok').click();
    await alertas.getByText(/Sin alertas nuevas/).waitFor();
    assert.equal(await alertas.locator('[data-al]').count(), 0);
    assert.equal(await alertas.locator('#al-seguimientos').isVisible(), true);
    await page.clock.fastForward('02:00'); // 00:01 en Lima
    await alertas.locator('[data-al="c:2:2026-12-11"]').waitFor();
    assert.equal(await card('2').count(), 0);
    await alertas.locator('[data-al="c:2:2026-12-11"]').click();
    await card('2').locator('[data-a="llamar"]').waitFor();
    assert.equal(await card('4').count(), 1);
    page.once('dialog',d=>d.accept());
    await card('2').locator('[data-a="llamar"]').click();
    await page.locator('#modal [data-r="recogio"]').click(); // se guarda al tocarlo
    await page.locator('#m-ok').getByText(/Recogió y pagó/).waitFor();
    assert.equal(await page.evaluate(() => window.__prueba.inserts.at(-1).accion), 'recogio');
    await page.locator('#m-guardar').click();
    await card('2').waitFor({ state: 'detached' });
    assert.equal(await card('4').count(), 1);
    // La vista del asesor solo tiene una barra; abrir WhatsApp no equivale a enviar.
    await page.locator('button[data-tab="lista"]').click();
    const barra=card('1').locator('[data-a="menu-estado"]');
    assert.equal(await barra.textContent(),'Por contactar ▾');
    assert.equal(await card('1').locator('[data-a]').count(),5); // estado + llamar, conversación, compromiso y pago
    // Tocar «Contestó» en la ventana de llamada lo guarda solo (sin Guardar) y el cliente pasa a Contactado.
    await card('1').locator('[data-a="llamar"]').click();
    await page.locator('#modal [data-r="contesto"]').click();
    await page.locator('#m-ok').getByText(/Contestó/).waitFor();
    const ins = await page.evaluate(() => window.__prueba.inserts.at(-1));
    assert.equal(ins.accion, 'contesto'); assert.equal(ins.estado, 'contactado');
    await page.keyboard.press('Escape');
    await card('1').getByRole('button',{name:'Contactado ▾'}).waitFor();
    // Guardado desde la tarjeta se refleja en el pedido de la otra vista.
    await barra.click();
    await page.locator('#pop-estado [data-e="no_contesta"]').click();
    await card('1').getByRole('button',{name:'No contesta ▾'}).waitFor();
    await barra.click();
    await page.locator('#pop-estado [data-e="contactado"]').click();
    await card('1').getByRole('button',{name:'Contactado ▾'}).waitFor();
    await page.evaluate(()=>{window.__prueba.pagoOk=true;});
    await card('1').locator('[data-a="pago"]').click();
    await page.locator('#f-pago input[name="op"]').fill('456789');
    await page.locator('#p-ok').click();
    await card('1').getByRole('button',{name:'Ya pagó ▾'}).waitFor();
    await page.locator('#f-estado-lista').selectOption('por_contactar');
    assert.equal(await card('1').count(),0);
    await page.locator('#f-estado-lista').selectOption('pagado');
    assert.equal(await card('1').count(),1);
    await page.locator('#f-estado-lista').selectOption('');
    const rechazado=card('7');
    await rechazado.getByRole('button',{name:'No recogerá ▾'}).click();
    page.once('dialog',d=>d.dismiss());
    await page.locator('#pop-estado [data-e="retornar"]').click();
    assert.equal(await page.evaluate(()=>window.__prueba.inserts.filter(x=>x.accion==='retorno').length),0);
    await rechazado.getByRole('button',{name:'No recogerá ▾'}).click();
    page.once('dialog',d=>d.accept());
    await page.locator('#pop-estado [data-e="retornar"]').click();
    await rechazado.getByRole('button',{name:'Retornar ▾'}).waitFor();
    assert.equal(await page.evaluate(()=>window.__prueba.inserts.filter(x=>x.accion==='retorno').length),1);
    // En Mi lista del día, el calendario filtra días locales de forma inclusiva.
    await page.evaluate(async()=>{
      const prueba=window.__prueba;
      const fila=(id,extras)=>({id,numero:id,cliente:'Prueba '+id,cobrador_id:'gestora1',nivel:'cobrar_hoy',nivel_orden:1,puntaje:50,saldo:70,...extras});
      prueba.casos.push(
        fila('orden-viejo',{estado_envio:'en_agencia',llego_agencia_at:'2026-11-23T06:00:00Z'}),
        fila('orden-camino',{estado_envio:'en_camino',despachado_at:'2026-12-11T04:59:00Z',dias_en_agencia:0}),
        fila('orden-tres',{estado_envio:'en_agencia',llego_agencia_at:'2026-12-08T06:00:00Z'}),
        fila('orden-uno',{estado_envio:'en_agencia',llego_agencia_at:'2026-12-11T04:59:00Z'}),
        fila('orden-sin',{estado_envio:'en_agencia',dias_en_agencia:null}),
      );
      await cargar();
    });
    const orden=()=>page.locator('.contenido tr[data-id^="orden-"]').evaluateAll(xs=>xs.map(x=>x.dataset.id));
    assert.deepEqual(await orden(),['orden-uno','orden-tres','orden-viejo','orden-sin','orden-camino']);
    assert.equal(await page.locator('#fechas-lista').evaluate(x=>x.open),false);
    await page.getByText('Filtrar por fecha',{exact:false}).click();
    const fechas=page.locator('#f-fechas-lista');
    await fechas.locator('[name="desde"]').fill('2026-12-10'); // 04:59 UTC del 11 aún es día 10 en Lima
    await fechas.getByRole('button',{name:'Filtrar',exact:true}).click();
    assert.deepEqual(await orden(),['orden-uno']);
    await fechas.locator('[name="desde"]').fill('2026-12-08');
    await fechas.locator('[name="hasta"]').fill('2026-12-10');
    await fechas.getByRole('button',{name:'Filtrar',exact:true}).click();
    assert.deepEqual(await orden(),['orden-uno','orden-tres']);
    await fechas.locator('[name="hasta"]').fill('2026-12-03');
    await fechas.getByRole('button',{name:'Filtrar',exact:true}).click();
    assert.match(await fechas.locator('[name="hasta"]').evaluate(x=>x.validationMessage),/posterior/);
    assert.deepEqual(await orden(),['orden-uno','orden-tres']);
    await fechas.locator('[name="tipo"]').selectOption('despacho');
    await fechas.locator('[name="desde"]').fill('2026-12-10');
    await fechas.locator('[name="hasta"]').fill('');
    await fechas.getByRole('button',{name:'Filtrar',exact:true}).click();
    assert.deepEqual(await orden(),['orden-camino']);
    await fechas.getByRole('button',{name:'Quitar filtro'}).click();
    assert.deepEqual(await orden(),['orden-uno','orden-tres','orden-viejo','orden-sin','orden-camino']);
    assert.deepEqual(errores, []);
    assert.deepEqual(externos, []);
  } finally { await browser.close(); }
});
