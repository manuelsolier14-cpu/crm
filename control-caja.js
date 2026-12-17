/* ===== Control de Caja (solo administrador) =====
   Lee pagos de Unbox System (copia de solo lectura cada 10 min) y marca diferencias por explicar.
   No cambia pagos ni pedidos: solo guarda entregas de efectivo, revisiones y la lista de números autorizados. */
(() => {
  ICON.caja = '<rect x="3" y="6" width="18" height="13" rx="2"/><path d="M3 10h18"/><circle cx="12" cy="14.5" r="1.8"/><path d="M8 6V4h8v2"/>';
  MENU.splice(MENU.findIndex((m) => m.v === 'supervision') + 1, 0, { v: 'caja', t: 'Control de Caja', i: 'caja' });
  SECCIONES.splice(0, SECCIONES.length, ...MENU.filter((m) => m.v));
  document.querySelector('#main').insertAdjacentHTML('beforeend', '<div class="vista hidden" id="v-caja"><div class="pagina" id="p-caja"></div></div>');
  VISTAS.caja = () => abrir();
  if (yo) pintarMenu();

  const TIPOS = {
    entregado_sin_pago: 'Recogió sin pago registrado', clave_sin_pago: 'Clave dada sin pago registrado', comprobante_repetido: 'Comprobante repetido',
    cuenta_ajena: 'Pago a otra cuenta', monto_distinto: 'Monto distinto al comprobante', pago_borrado: 'Pago borrado', pago_cambiado: 'Pago modificado', numero_no_autorizado: 'Número o cuenta fuera de la lista',
  };
  const SALDO = ['entregado_sin_pago', 'clave_sin_pago'];
  const NOMBRES = { aliclik: 'Aliclik', swayp: 'Swayp' };
  const S = (n) => 'S/ ' + Number(n || 0).toLocaleString('es-PE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const lima = (d) => new Date(d).toLocaleDateString('en-CA', { timeZone: 'America/Lima' });
  const fh = (d) => d ? new Date(d).toLocaleString('es-PE', { timeZone: 'America/Lima', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '—';
  const dm = (d) => String(d).slice(8, 10) + '/' + String(d).slice(5, 7);
  const nom = (r) => NOMBRES[r] || String(r).split('.')[0].replace(/^./, (c) => c.toUpperCase());
  const masDias = (iso, n) => { const d = new Date(iso + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
  const foto = (u) => /^https:\/\//.test(u || '') ? `<a class="btn sm" href="${esc(u)}" target="_blank" rel="noopener noreferrer">Ver foto</a>` : '';
  let D = null, tab = 'resumen', rango = 'mes', desde = '', hasta = '', filtro = 'pendientes', tipo = '', turno = 0;

  function fechas() {
    const hoy = lima(Date.now());
    if (rango === 'hoy') return [hoy, hoy];
    if (rango === '7') return [masDias(hoy, -6), hoy];
    if (rango === 'mes') return [hoy.slice(0, 8) + '01', hoy];
    return [desde || hoy, hasta || hoy];
  }
  async function abrir() {
    if (yo?.rol !== 'admin') return;
    const t = ++turno, [a, b] = fechas();
    if (!D) $('#p-caja').innerHTML = '<div class="muted">Cargando Control de Caja…</div>';
    const { data, error } = await sb.rpc('control_caja', { p_desde: a, p_hasta: b });
    if (t !== turno) return;
    if (error) { $('#p-caja').innerHTML = `<div class="card">No se pudo cargar: ${esc(error.message)}</div>`; return; }
    D = data; pintar();
  }
  const kpi = (k, v, s, c) => `<div class="card kpi"><div class="k">${k}</div><div class="v"${c ? ` style="color:${c}"` : ''}>${v}</div><div class="s">${s}</div></div>`;
  function pintar() {
    const [a, b] = fechas(), al = D.alertas, pend = al.filter((x) => x.estado !== 'ok');
    const rojas = pend.filter((x) => x.nivel === 'rojo'), sinReg = pend.filter((x) => SALDO.includes(x.tipo));
    const min = D.sync ? Math.round((Date.now() - new Date(String(D.sync).replace(' ', 'T').replace(/\+00$/, 'Z'))) / 60000) : null;
    $('#p-caja').innerHTML = `<div class="entre"><div><h2>Control de Caja</h2><div class="muted" style="font-size:13px">Pagos de Unbox System, del ${dm(a)} al ${dm(b)}. ${min === null ? '' : min > 30 ? `<b style="color:var(--rd)">Sin actualizar hace ${min} min</b>` : `Actualizado hace ${Math.max(min, 0)} min`}. Solo tú lo ves.</div></div>
      <div class="fila"><div class="seg2" id="cj-r">${[['hoy', 'Hoy'], ['7', '7 días'], ['mes', 'Este mes'], ['otro', 'Elegir']].map(([v, t]) => `<button data-v="${v}" class="${rango === v ? 'on' : ''}">${t}</button>`).join('')}</div>
      ${rango === 'otro' ? `<input type="date" id="cj-a" aria-label="Desde" value="${a}" style="width:auto"><input type="date" id="cj-b" aria-label="Hasta" value="${b}" style="width:auto">` : ''}<button class="btn ico" id="cj-rec" title="Actualizar">${ic('recargar')}</button></div></div>
      <div class="kpis">${kpi('Cobrado en agencias', S(D.total.monto), `${D.total.clientes} clientes · Shalom, Olva y otras` , 'var(--ok)')}
      ${kpi('Saldos sin registrar', S(sinReg.reduce((t, x) => t + Number(x.monto), 0)), `${sinReg.length} pedidos de agencia: recogieron o tienen clave`, sinReg.length ? 'var(--rd)' : 'var(--ok)')}
      ${kpi('Contraentrega sin registrar', S(D.contra.reduce((t, c) => t + Number(c.falta), 0)), 'Swayp, Aliclik y Lion Express (Alberto y Erick)', 'var(--am)')}
      ${kpi('Alertas rojas', rojas.length, 'Revisar en la pestaña Alertas', rojas.length ? 'var(--rd)' : 'var(--ok)')}</div>
      <div class="tabs-grandes" id="cj-t">${[['resumen', 'Cobranza agencias'], ['contra', 'Contraentrega'], ['alertas', `Alertas (${pend.length})`], ['cuadre', 'Cuadre de efectivo'], ['numeros', 'Números autorizados']].map(([v, t]) => `<button data-v="${v}" class="${tab === v ? 'on' : ''}">${t}</button>`).join('')}</div>
      <div id="cj-c" class="col" style="gap:14px"></div>`;
    $('#cj-r').onclick = (e) => { const x = e.target.closest('button'); if (!x) return; if (x.dataset.v === 'otro' && rango !== 'otro') [desde, hasta] = fechas(); rango = x.dataset.v; abrir(); };
    $('#cj-t').onclick = (e) => { const x = e.target.closest('button'); if (x) { tab = x.dataset.v; pintar(); } };
    $('#cj-rec').onclick = () => abrir();
    if (rango === 'otro') { const cambia = () => { const x = $('#cj-a').value, y = $('#cj-b').value; if (!x || !y) return; [desde, hasta] = x <= y ? [x, y] : [y, x]; abrir(); }; $('#cj-a').onchange = cambia; $('#cj-b').onchange = cambia; }
    ({ resumen, contra, alertas, cuadre, numeros })[tab]();
  }
  const vacio = (n, t) => `<tr><td colspan="${n}" class="muted">${t}</td></tr>`;
  const fila = (x) => `<tr><td><b>${esc(x.numero)}</b><div class="muted">${esc(String(x.cliente || '').replace(/\s+/g, ' ').trim())}</div></td><td>${S(x.monto)}</td>
    <td><span class="chip" style="color:var(--${x.nivel === 'rojo' ? 'rd' : 'am'})">${x.tipo === 'entregado_sin_pago' ? 'Ya recogió' : 'Tiene clave'}</span>${x.estado === 'investigar' ? ' <span class="chip">En investigación</span>' : ''}</td>
    <td style="white-space:normal;min-width:220px">${esc(x.detalle)}</td><td><div class="fila" style="gap:6px">${foto(x.foto)}<button class="btn sm" data-rev="${esc(x.clave)}">Revisar</button></div></td></tr>`;
  function resumen() {
    const pend = D.alertas.filter((x) => SALDO.includes(x.tipo) && x.estado !== 'ok');
    const dias = {}; const dia = (k) => (dias[k] ||= { per: {}, cob: 0, n: 0, pen: [] });
    const per = (d, q) => (d.per[q] ||= { cli: 0, monto: 0, pen: 0, pm: 0 });
    D.por_dia_persona.forEach((x) => { const d = dia(x.dia), q = per(d, x.quien); q.cli += x.clientes; q.monto += Number(x.monto); d.cob += Number(x.monto); d.n += x.clientes; });
    pend.forEach((x) => { const d = dia(lima(x.fecha)), q = per(d, String(x.quien || 'Sin asignar').toUpperCase()); q.pen++; q.pm += Number(x.monto); d.pen.push(x); });
    const orden = Object.keys(dias).sort().reverse();
    $('#cj-c').innerHTML = `<div class="muted" style="font-size:13px">Solo pedidos por agencia (Shalom, Olva y otras). Un pendiente es un cliente que ya recogió o ya tiene la clave y su saldo no está registrado en Unbox System. Cuando cobranza lo registra, desaparece solo.</div>
      ${orden.map((k) => { const d = dias[k], pm = d.pen.reduce((t, x) => t + Number(x.monto), 0); return `<div class="card col">
        <div class="entre"><h3>${new Date(k + 'T12:00:00Z').toLocaleDateString('es-PE', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' })}</h3>
        <div class="fila"><span class="chip" style="color:var(--ok)">Cobrado ${S(d.cob)} · ${d.n} clientes</span>${d.pen.length ? `<span class="chip" style="color:var(--rd)">Sin registrar ${S(pm)} · ${d.pen.length}</span>` : '<span class="chip" style="color:var(--ok)">Todo registrado</span>'}</div></div>
        <div class="tabla"><table><thead><tr><th>Persona</th><th>Clientes cobrados</th><th>Monto registrado</th><th>Quedaron sin registrar</th></tr></thead><tbody>
        ${Object.entries(d.per).sort((a, b) => b[1].monto - a[1].monto).map(([q, v]) => `<tr><td><b>${esc(q)}</b></td><td>${v.cli}</td><td>${S(v.monto)}</td><td${v.pen ? ' style="color:var(--rd)"' : ''}>${v.pen ? `${v.pen} · ${S(v.pm)}` : '—'}</td></tr>`).join('')}</tbody></table></div>
        ${d.pen.length ? `<details${k === orden[0] ? ' open' : ''}><summary style="cursor:pointer;font-weight:600">Ver los ${d.pen.length} pedidos sin registrar</summary><div class="tabla" style="margin-top:8px"><table><thead><tr><th>Pedido</th><th>Saldo</th><th>Estado</th><th>Detalle</th><th></th></tr></thead><tbody>${d.pen.sort((a, b) => String(a.quien).localeCompare(String(b.quien))).map(fila).join('')}</tbody></table></div></details>` : ''}
      </div>`; }).join('') || '<div class="card muted">No hay cobros ni pendientes en estas fechas.</div>'}
      <div class="card col"><h3>Total del periodo por persona</h3><div class="tabla"><table><thead><tr><th>Persona</th><th>Clientes</th><th>Cobrado</th><th>Sin operación ni foto</th><th>Último registro</th></tr></thead><tbody>
      ${D.personas.map((p) => `<tr><td><b>${esc(p.quien)}</b>${p.cobranza ? ' <span class="chip">Cobranza</span>' : ''}</td><td>${p.clientes}</td><td>${S(p.monto)}</td><td${p.sin_n ? ' style="color:var(--am)"' : ''}>${p.sin_n ? `${p.sin_n} · ${S(p.sin_monto)}` : '—'}</td><td>${fh(p.ultimo)}</td></tr>`).join('') || vacio(5, 'Sin cobros en estas fechas.')}</tbody></table></div></div>`;
    $$('#cj-c [data-rev]').forEach((b) => b.onclick = () => revisar(D.alertas.find((x) => x.clave === b.dataset.rev)));
  }
  function contra() {
    $('#cj-c').innerHTML = `<div class="card col"><div><h3>Contraentrega: Swayp, Aliclik y Lion Express</h3><div class="muted" style="font-size:13px">Pedidos entregados en estas fechas. Lion Express lo cobran Alberto y Erick; Swayp y Aliclik te liquidan ellos. Lo que te deben entregar está en Cuadre de efectivo.</div></div>
      <div class="tabla"><table><thead><tr><th>Courier</th><th>Entregados</th><th>Saldo a cobrar</th><th>Registrado en Unbox System</th><th>Sin registrar</th></tr></thead><tbody>
      ${D.contra.map((c) => `<tr><td><b>${esc(c.grupo)}</b></td><td>${c.entregados}</td><td>${S(c.por_cobrar)}</td><td>${S(c.registrado)}</td><td${c.sin_registro ? ' style="color:var(--rd)"' : ''}>${c.sin_registro ? `${c.sin_registro} · ${S(c.falta)}` : '—'}</td></tr>`).join('') || vacio(5, 'Sin entregas de contraentrega en estas fechas.')}</tbody></table></div></div>`;
  }
  function alertas() {
    const L = D.alertas.filter((x) => (filtro === 'todas' || (filtro === 'ok' ? x.estado === 'ok' : filtro === 'investigar' ? x.estado === 'investigar' : x.estado !== 'ok')) && (!tipo || x.tipo === tipo));
    $('#cj-c').innerHTML = `<div class="muted" style="font-size:13px">Cada alerta es una diferencia por explicar, no una acusación. Rojo: revisar ya. Amarillo: reciente o de poco monto, puede registrarse hoy.</div>
      <div class="fila"><div class="seg2" id="cj-f">${[['pendientes', 'Pendientes'], ['investigar', 'En investigación'], ['ok', 'Resueltas'], ['todas', 'Todas']].map(([v, t]) => `<button data-v="${v}" class="${filtro === v ? 'on' : ''}">${t}</button>`).join('')}</div>
      <select id="cj-tp" aria-label="Tipo de alerta" style="width:auto"><option value="">Todos los tipos</option>${Object.entries(TIPOS).map(([k, t]) => `<option value="${k}" ${tipo === k ? 'selected' : ''}>${t} (${D.alertas.filter((x) => x.tipo === k).length})</option>`).join('')}</select></div>
      <div class="tabla"><table><thead><tr><th>Alerta</th><th>Pedido</th><th>Monto</th><th>Persona</th><th>Fecha</th><th></th></tr></thead><tbody>
      ${L.map((x) => `<tr><td style="white-space:normal;min-width:260px"><span class="chip" style="color:var(--${x.nivel === 'rojo' ? 'rd' : 'am'})">${TIPOS[x.tipo] || esc(x.tipo)}</span>${x.estado ? ` <span class="chip">${x.estado === 'ok' ? 'Resuelta' : 'En investigación'}</span>` : ''}<div style="margin-top:5px">${esc(x.detalle)}</div>${x.nota ? `<div class="muted">Nota: ${esc(x.nota)}</div>` : ''}</td>
        <td style="white-space:normal"><b>${esc(x.numero || '—')}</b><div class="muted">${esc(String(x.cliente || '').replace(/\s+/g, ' ').trim())}</div></td><td>${x.monto == null ? '—' : S(x.monto)}</td><td>${esc(x.quien || '—')}</td><td>${fh(x.fecha)}</td>
        <td><div class="fila" style="gap:6px">${foto(x.foto)}<button class="btn sm" data-rev="${esc(x.clave)}">Revisar</button></div></td></tr>`).join('') || vacio(6, 'No hay alertas con este filtro.')}</tbody></table></div>`;
    $('#cj-f').onclick = (e) => { const b = e.target.closest('button'); if (b) { filtro = b.dataset.v; alertas(); } };
    $('#cj-tp').onchange = (e) => { tipo = e.target.value; alertas(); };
    $$('#cj-c [data-rev]').forEach((b) => b.onclick = () => revisar(D.alertas.find((x) => x.clave === b.dataset.rev)));
  }
  function revisar(x) {
    const m = abrirModal(`<div class="entre"><h3>${TIPOS[x.tipo]}</h3><button class="btn ico" data-cerrar title="Cerrar">✕</button></div><div>${x.numero ? `<b>Pedido ${esc(x.numero)}</b> · ` : ''}${esc(x.detalle)}</div>
      <label>Nota<textarea id="cj-nota" rows="3" placeholder="Qué explicó la persona o qué encontraste">${esc(x.nota || '')}</textarea></label>
      <div class="fila"><button class="btn pri" data-e="ok">Resuelta</button><button class="btn" data-e="investigar">En investigación</button>${x.estado ? '<button class="btn" data-e="">Volver a pendiente</button>' : ''}</div>`);
    $$('[data-e]', m).forEach((b) => b.onclick = async () => {
      const { error } = await sb.rpc('caja_revisar', { p_clave: x.clave, p_estado: b.dataset.e || null, p_nota: $('#cj-nota').value.trim() || null });
      if (error) return toast(error.message); cerrarModal(); toast('Revisión guardada'); abrir();
    });
  }
  function cuadre() {
    $('#cj-c').innerHTML = `<div class="card col"><div class="entre"><div><h3>Lo que cobraron y deben entregarte</h3><div class="muted" style="font-size:13px">Acumulado desde el ${dm(D.base)}. Cuando te entreguen o depositen, anótalo aquí y baja lo pendiente.</div></div><button class="btn pri" id="cj-ren">${ic('mas')}Registrar entrega</button></div>
      <div class="tabla"><table><thead><tr><th>Responsable</th><th>Pedidos</th><th>Cobró</th><th>Registrado en Unbox System</th><th>Entregó</th><th>Flete o comisión</th><th>Pendiente</th><th>Sin foto</th></tr></thead><tbody>
      ${D.responsables.map((r) => `<tr><td><b>${esc(nom(r.resp))}</b><div class="muted">${r.clase === 'courier' ? 'Courier' : 'Motorizado'}</div></td><td>${r.n}</td><td>${S(r.debe)}</td><td>${r.clase === 'courier' ? S(r.registrado) : '—'}</td><td>${S(r.rendido)}</td><td>${S(r.descuento)}</td><td style="color:var(--${Number(r.pendiente) > 1 ? 'rd' : 'ok'})"><b>${S(r.pendiente)}</b></td><td>${r.sin_foto || '—'}</td></tr>`).join('') || vacio(8, 'Sin cobros de motorizados ni couriers.')}</tbody></table></div></div>
      <div class="card col"><h3>Entregas registradas</h3><div class="tabla"><table><thead><tr><th>Fecha</th><th>Responsable</th><th>Entregó</th><th>Flete o comisión</th><th>Medio y operación</th><th>Nota</th><th></th></tr></thead><tbody>
      ${D.rendiciones.map((r) => `<tr><td>${dm(r.fecha)}</td><td>${esc(nom(r.responsable))}</td><td>${S(r.monto)}</td><td>${S(r.descuento)}</td><td>${esc([r.metodo, r.operacion].filter(Boolean).join(' · ') || '—')}</td><td style="white-space:normal">${esc(r.nota || '')}</td><td><button class="btn sm" data-anu="${esc(r.id)}">Anular</button></td></tr>`).join('') || vacio(7, 'Todavía no has anotado ninguna entrega.')}</tbody></table></div></div>`;
    $('#cj-ren').onclick = entrega;
    $$('#cj-c [data-anu]').forEach((b) => b.onclick = () => {
      const m = abrirModal('<h3>Anular esta entrega</h3><div>El monto volverá a figurar como pendiente.</div><div class="fila"><button class="btn peligro" id="cj-si">Anular entrega</button><button class="btn" data-cerrar>Cancelar</button></div>');
      $('#cj-si', m).onclick = async () => { const { error } = await sb.rpc('caja_anular_rendicion', { p_id: b.dataset.anu }); if (error) return toast(error.message); cerrarModal(); toast('Entrega anulada'); abrir(); };
    });
  }
  function entrega() {
    const m = abrirModal(`<div class="entre"><h3>Registrar entrega</h3><button class="btn ico" data-cerrar title="Cerrar">✕</button></div>
      <label>Quién entrega<select id="ce-r">${D.responsables.map((r) => `<option value="${esc(r.resp)}">${esc(nom(r.resp))} · pendiente ${S(r.pendiente)}</option>`).join('')}</select></label>
      <label>Fecha<input type="date" id="ce-f" value="${lima(Date.now())}"></label><label>Monto que entregó (S/)<input type="number" id="ce-m" min="0" step="0.01" inputmode="decimal"></label>
      <label>Flete o comisión que descontó (S/)<input type="number" id="ce-d" min="0" step="0.01" inputmode="decimal" placeholder="0.00"></label>
      <label>Medio<select id="ce-t"><option>Yape</option><option>Transferencia</option><option>Efectivo</option><option>Plin</option></select></label><label>N.º de operación<input id="ce-o"></label><label>Nota<input id="ce-n"></label>
      <button class="btn pri" id="ce-ok">Guardar entrega</button>`);
    $('#ce-ok', m).onclick = async (e) => {
      e.target.disabled = true;
      const { error } = await sb.rpc('caja_rendir', { p_responsable: $('#ce-r').value, p_fecha: $('#ce-f').value || lima(Date.now()), p_monto: Number($('#ce-m').value) || 0, p_descuento: Number($('#ce-d').value) || 0, p_metodo: $('#ce-t').value, p_operacion: $('#ce-o').value.trim() || null, p_nota: $('#ce-n').value.trim() || null });
      if (error) { e.target.disabled = false; return toast(error.message); }
      cerrarModal(); toast('Entrega guardada'); abrir();
    };
  }
  function numeros() {
    $('#cj-c').innerHTML = `<div class="card col"><h3>Números y cuentas que tu equipo puede enviar</h3><div class="muted" style="font-size:13px">Si alguien envía en el CRM un número o cuenta que no está aquí, sale una alerta. La lista inicial salió de lo que el equipo ya usa: confirma los tuyos y quita los demás.</div>
      <div class="fila"><input id="cn-v" placeholder="Número o cuenta" inputmode="numeric" style="flex:1;min-width:170px"><input id="cn-t" placeholder="De quién es" style="flex:1;min-width:170px"><button class="btn pri" id="cn-ok">Agregar</button></div>
      <div class="tabla"><table><thead><tr><th>Número o cuenta</th><th>Titular</th><th>Estado</th><th></th></tr></thead><tbody>${(D.autorizados || []).map((x) => `<tr><td><b>${esc(x.valor)}</b></td><td>${esc(x.titular || '')}</td><td>${x.confirmado ? '<span class="chip" style="color:var(--ok)">Confirmado</span>' : '<span class="chip" style="color:var(--am)">Por confirmar</span>'}</td><td><div class="fila" style="gap:6px">${x.confirmado ? '' : `<button class="btn sm" data-si="${esc(x.valor)}">Es mío</button>`}<button class="btn sm peligro" data-no="${esc(x.valor)}">Quitar</button></div></td></tr>`).join('')}</tbody></table></div></div>`;
    const guardar = async (v, t, q) => { const { error } = await sb.rpc('caja_autorizar', { p_valor: v, p_titular: t, p_quitar: q }); if (error) return toast(error.message); toast(q ? 'Quitado de la lista' : 'Guardado'); abrir(); };
    $('#cn-ok').onclick = () => guardar($('#cn-v').value, $('#cn-t').value.trim(), false);
    $$('#cj-c [data-si]').forEach((b) => b.onclick = () => guardar(b.dataset.si, null, false));
    $$('#cj-c [data-no]').forEach((b) => b.onclick = () => guardar(b.dataset.no, null, true));
  }
})();
