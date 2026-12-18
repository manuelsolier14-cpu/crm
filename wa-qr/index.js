// CRM UNBOX · Servidor de líneas de WhatsApp por QR (sesión tipo WhatsApp Web, con Baileys)
//
// Cómo encaja con el CRM:
// - El CRM crea una fila en wa_qr_lineas con pedido = 'conectar'. Este servidor abre la sesión,
//   publica el código QR en esa fila y, cuando se escanea, registra el número en wa_numeros
//   con phone_number_id = 'qr-<número>' (y la clave de este servidor en wa_tokens).
// - Mensajes que llegan: se reenvían al webhook del CRM (whatsapp-webhook) con el mismo formato
//   que usa Meta, así el bot, el reparto y la bandeja funcionan igual que con la API oficial.
// - Mensajes que salen: las funciones del CRM llaman a <este servidor>/v21.0/qr-<número>/messages
//   con el mismo formato que la API de Meta (texto, imagen, video, audio, documento y botones).
//
// Variables: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY y (Railway las pone solas) PORT y RAILWAY_PUBLIC_DOMAIN.

import http from 'node:http';
import { createClient } from '@supabase/supabase-js';
import makeWASocket, {
  Browsers, BufferJSON, DisconnectReason, downloadMediaMessage, fetchLatestBaileysVersion,
  getContentType, initAuthCreds, isLidUser, jidDecode, makeCacheableSignalKeyStore,
  normalizeMessageContent, proto,
} from '@whiskeysockets/baileys';
import pino from 'pino';

const SUPABASE_URL = process.env.SUPABASE_URL;
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!SUPABASE_URL || !SERVICE_KEY) {
  console.error('Faltan las variables SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY');
  process.exit(1);
}
const PORT = Number(process.env.PORT || 3000);
const PUBLIC_URL = process.env.PUBLIC_URL
  || (process.env.RAILWAY_PUBLIC_DOMAIN ? `https://${process.env.RAILWAY_PUBLIC_DOMAIN}` : null);
const WEBHOOK = `${SUPABASE_URL}/functions/v1/whatsapp-webhook`;
const QR_VIGENCIA_MS = 3 * 60 * 1000; // si nadie escanea en 3 minutos, se cancela

const sb = createClient(SUPABASE_URL, SERVICE_KEY, { auth: { persistSession: false } });
const logger = pino({ level: process.env.LOG_LEVEL || 'warn' });
const log = (...a) => console.log(new Date().toISOString(), ...a);

let SECRETO = null;
const lineas = new Map(); // linea_id -> { sock, phoneId, telefono, iniciando, qrDesde, cerrando }
const porPhoneId = new Map(); // 'qr-51...' -> linea_id

// ───────────────────────── Sesión guardada en Supabase ─────────────────────────
const aJson = (v) => JSON.parse(JSON.stringify(v, BufferJSON.replacer));
const deJson = (v) => (v == null ? null : JSON.parse(JSON.stringify(v), BufferJSON.reviver));

async function authDesdeSupabase(lineaId) {
  const leer = async (k) => {
    const { data, error } = await sb.from('wa_qr_auth').select('v').eq('linea_id', lineaId).eq('k', k).maybeSingle();
    if (error) throw error;
    return data ? deJson(data.v) : null;
  };
  const creds = (await leer('creds')) || initAuthCreds();
  const keys = {
    async get(tipo, ids) {
      const out = {};
      if (!ids.length) return out;
      const claves = ids.map((id) => `${tipo}-${id}`);
      for (let i = 0; i < claves.length; i += 200) {
        const { data, error } = await sb.from('wa_qr_auth').select('k,v').eq('linea_id', lineaId).in('k', claves.slice(i, i + 200));
        if (error) throw error;
        for (const fila of data || []) {
          const id = fila.k.slice(tipo.length + 1);
          let v = deJson(fila.v);
          if (tipo === 'app-state-sync-key' && v) v = proto.Message.AppStateSyncKeyData.fromObject(v);
          out[id] = v;
        }
      }
      return out;
    },
    async set(datos) {
      const poner = [], quitar = [];
      for (const tipo in datos) {
        for (const id in datos[tipo]) {
          const v = datos[tipo][id];
          const k = `${tipo}-${id}`;
          if (v) poner.push({ linea_id: lineaId, k, v: aJson(v) });
          else quitar.push(k);
        }
      }
      for (let i = 0; i < poner.length; i += 200) {
        const { error } = await sb.from('wa_qr_auth').upsert(poner.slice(i, i + 200));
        if (error) log('auth set', error.message);
      }
      for (let i = 0; i < quitar.length; i += 200) {
        await sb.from('wa_qr_auth').delete().eq('linea_id', lineaId).in('k', quitar.slice(i, i + 200));
      }
    },
  };
  const guardarCreds = async () => {
    const { error } = await sb.from('wa_qr_auth').upsert({ linea_id: lineaId, k: 'creds', v: aJson(creds) });
    if (error) log('auth creds', error.message);
  };
  return { creds, keys, guardarCreds };
}

const borrarSesion = (lineaId) => sb.from('wa_qr_auth').delete().eq('linea_id', lineaId);
const actualizarLinea = (lineaId, cambios) =>
  sb.from('wa_qr_lineas').update({ ...cambios, actualizado_at: new Date().toISOString() }).eq('id', lineaId);

// ───────────────────────── Utilidades ─────────────────────────
const soloDigitos = (s) => String(s || '').replace(/\D/g, '');
const jidDe = (tel) => `${soloDigitos(tel)}@s.whatsapp.net`;
function telefonoBonito(d) {
  if (d.startsWith('51') && d.length === 11) return `+51 ${d.slice(2, 5)} ${d.slice(5, 8)} ${d.slice(8)}`;
  return `+${d}`;
}
const esperar = (ms) => new Promise((r) => setTimeout(r, ms));

async function telefonoDelChat(sock, key) {
  let jid = key.remoteJid;
  if (isLidUser(jid)) {
    jid = key.remoteJidAlt || (await sock.signalRepository?.lidMapping?.getPNForLID(jid).catch(() => null)) || null;
  }
  if (!jid || !/@s\.whatsapp\.net$/.test(jid)) return null;
  return jidDecode(jid)?.user || null;
}

async function firmar(cuerpo) {
  return { 'Content-Type': 'application/json', 'x-qr-secreto': SECRETO };
}

async function alWebhook(phoneId, telefonoLinea, value) {
  const cuerpo = JSON.stringify({
    object: 'whatsapp_business_account',
    entry: [{ id: 'qr', changes: [{ field: 'messages', value: {
      messaging_product: 'whatsapp',
      metadata: { display_phone_number: telefonoLinea, phone_number_id: phoneId },
      ...value,
    } }] }],
  });
  const r = await fetch(WEBHOOK, { method: 'POST', headers: await firmar(cuerpo), body: cuerpo });
  if (!r.ok) log('webhook', r.status, (await r.text()).slice(0, 200));
}

const EXT = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'audio/ogg': 'ogg', 'audio/mpeg': 'mp3',
  'audio/mp4': 'm4a', 'video/mp4': 'mp4', 'application/pdf': 'pdf' };

async function subirMedia(msg, mime, nombre) {
  try {
    const buf = await downloadMediaMessage(msg, 'buffer', {});
    const tipo = (mime || 'application/octet-stream').split(';')[0];
    const ext = EXT[tipo] || (nombre?.split('.').pop() || 'bin');
    const ruta = `entrantes/${new Date().toISOString().slice(0, 10)}/qr-${msg.key.id}.${ext}`;
    const up = await sb.storage.from('media').upload(ruta, buf, { contentType: tipo, upsert: true });
    if (up.error) { log('storage', up.error.message); return null; }
    return { url: sb.storage.from('media').getPublicUrl(ruta).data.publicUrl, mime: tipo };
  } catch (e) { log('media', e.message); return null; }
}

// Convierte un mensaje de WhatsApp Web al formato del webhook de Meta
function aFormatoMeta(msg, telefono) {
  const c = normalizeMessageContent(msg.message);
  if (!c) return null;
  const t = getContentType(c);
  const base = { from: telefono, id: msg.key.id, timestamp: String(Number(msg.messageTimestamp || Date.now() / 1000)) };
  switch (t) {
    case 'conversation': return { ...base, type: 'text', text: { body: c.conversation } };
    case 'extendedTextMessage': return { ...base, type: 'text', text: { body: c.extendedTextMessage?.text || '' } };
    case 'imageMessage': return { ...base, type: 'image', image: { caption: c.imageMessage?.caption || undefined }, _media: c.imageMessage };
    case 'videoMessage': return { ...base, type: 'video', video: { caption: c.videoMessage?.caption || undefined }, _media: c.videoMessage };
    case 'audioMessage': return { ...base, type: 'audio', audio: {}, _media: c.audioMessage };
    case 'stickerMessage': return { ...base, type: 'sticker', sticker: {}, _media: c.stickerMessage };
    case 'documentMessage': return { ...base, type: 'document', document: { filename: c.documentMessage?.fileName, caption: c.documentMessage?.caption || undefined }, _media: c.documentMessage };
    case 'locationMessage': case 'liveLocationMessage': {
      const l = c[t];
      return { ...base, type: 'location', location: { latitude: l?.degreesLatitude, longitude: l?.degreesLongitude, name: l?.name, address: l?.address } };
    }
    case 'buttonsResponseMessage': return { ...base, type: 'interactive', interactive: { button_reply: { title: c.buttonsResponseMessage?.selectedDisplayText } } };
    case 'templateButtonReplyMessage': return { ...base, type: 'interactive', interactive: { button_reply: { title: c.templateButtonReplyMessage?.selectedDisplayText } } };
    case 'listResponseMessage': return { ...base, type: 'interactive', interactive: { list_reply: { title: c.listResponseMessage?.title } } };
    case 'contactMessage': return { ...base, type: 'text', text: { body: `[Contacto] ${c.contactMessage?.displayName || ''}` } };
    case 'reactionMessage': case 'protocolMessage': case 'senderKeyDistributionMessage': return null;
    default: return { ...base, type: 'unsupported' };
  }
}

const ESTADOS = { 2: 'sent', 3: 'delivered', 4: 'read', 5: 'read' };

// ───────────────────────── Conexión de cada línea ─────────────────────────
async function registrarNumero(linea, digitos, nombrePerfil) {
  const phoneId = `qr-${digitos}`;
  let { data: n } = await sb.from('wa_numeros').select('id').eq('phone_number_id', phoneId).maybeSingle();
  if (!n) {
    const ins = await sb.from('wa_numeros').insert({
      phone_number_id: phoneId, waba_id: 'qr', telefono: telefonoBonito(digitos),
      nombre: nombrePerfil || linea.nombre || 'WhatsApp por QR', etiqueta: linea.nombre || null,
      color: '#2563EB', activo: true, principal: false, estado: 'CONNECTED', coexistencia: false,
    }).select('id').single();
    if (ins.error) throw new Error('No se pudo registrar el número: ' + ins.error.message);
    n = ins.data;
  } else {
    await sb.from('wa_numeros').update({ estado: 'CONNECTED', activo: true }).eq('id', n.id);
  }
  await sb.from('wa_tokens').upsert({ numero_id: n.id, token: SECRETO, updated_at: new Date().toISOString() });
  return { phoneId, numeroId: n.id };
}

async function iniciarLinea(linea) {
  const previo = lineas.get(linea.id);
  if (previo?.sock || previo?.iniciando) return;
  const estado = previo || { qrDesde: null };
  estado.iniciando = true;
  estado.cerrando = false;
  lineas.set(linea.id, estado);
  try {
    const { creds, keys, guardarCreds } = await authDesdeSupabase(linea.id);
    const { version } = await fetchLatestBaileysVersion().catch(() => ({ version: undefined }));
    const sock = makeWASocket({
      version, logger, auth: { creds, keys: makeCacheableSignalKeyStore(keys, logger) },
      browser: Browsers.ubuntu('CRM UNBOX'), markOnlineOnConnect: false, syncFullHistory: false,
      generateHighQualityLinkPreview: false,
    });
    estado.sock = sock;
    sock.ev.on('creds.update', guardarCreds);

    sock.ev.on('connection.update', async (u) => {
      try {
        if (u.qr) {
          if (!estado.qrDesde) estado.qrDesde = Date.now();
          if (Date.now() - estado.qrDesde > QR_VIGENCIA_MS) {
            estado.cerrando = true;
            sock.end(undefined);
            await borrarSesion(linea.id);
            await actualizarLinea(linea.id, { estado: 'pendiente', qr: null, pedido: null, error: 'El código QR venció. Presiona Conectar otra vez.' });
            return;
          }
          await actualizarLinea(linea.id, { estado: 'esperando_qr', qr: u.qr, pedido: null, error: null });
        }
        if (u.connection === 'open') {
          estado.qrDesde = null;
          const digitos = jidDecode(sock.user?.id)?.user;
          const { phoneId, numeroId } = await registrarNumero(linea, digitos, sock.user?.name || sock.user?.verifiedName);
          estado.phoneId = phoneId; estado.telefono = digitos;
          porPhoneId.set(phoneId, linea.id);
          await actualizarLinea(linea.id, { estado: 'conectado', qr: null, pedido: null, error: null, telefono: telefonoBonito(digitos), numero_id: numeroId });
          log('conectado', linea.id, digitos);
        }
        if (u.connection === 'close') {
          estado.sock = null;
          if (estado.phoneId) porPhoneId.delete(estado.phoneId);
          const codigo = u.lastDisconnect?.error?.output?.statusCode;
          if (estado.cerrando) return;
          if (codigo === DisconnectReason.loggedOut) {
            await borrarSesion(linea.id);
            const { data: f } = await sb.from('wa_qr_lineas').select('numero_id').eq('id', linea.id).maybeSingle();
            if (f?.numero_id) await sb.from('wa_numeros').update({ estado: 'DISCONNECTED' }).eq('id', f.numero_id);
            await actualizarLinea(linea.id, { estado: 'desconectado', qr: null, pedido: null, error: 'Se cerró la sesión desde el celular. Vuelve a conectar con el QR.' });
            log('sesion cerrada', linea.id);
            return;
          }
          log('reconectando', linea.id, codigo);
          setTimeout(() => iniciarLinea(linea).catch((e) => log('reconectar', e.message)), 3000);
        }
      } catch (e) { log('connection.update', e.message); }
    });

    sock.ev.on('messages.upsert', async ({ messages, type }) => {
      if (type !== 'notify' || !estado.phoneId) return;
      for (const msg of messages) {
        try {
          if (!msg.message || msg.key.fromMe) continue;
          const jid = msg.key.remoteJid || '';
          if (jid.endsWith('@g.us') || jid.endsWith('@broadcast') || jid.endsWith('@newsletter')) continue;
          const telefono = await telefonoDelChat(sock, msg.key);
          if (!telefono) { log('sin telefono', jid); continue; }
          const m = aFormatoMeta(msg, telefono);
          if (!m) continue;
          const media = m._media; delete m._media;
          let subido = null;
          if (media) subido = await subirMedia(msg, media.mimetype, media.fileName);
          await alWebhook(estado.phoneId, estado.telefono, {
            contacts: [{ profile: { name: msg.pushName || undefined }, wa_id: telefono }],
            messages: [m],
          });
          if (subido) {
            await sb.from('mensajes').update({ media_url: subido.url, media_mime: subido.mime, media_nombre: media.fileName || null }).eq('wa_message_id', msg.key.id);
          }
        } catch (e) { log('entrante', e.message); }
      }
    });

    sock.ev.on('messages.update', async (cambios) => {
      if (!estado.phoneId) return;
      const statuses = [];
      for (const c of cambios) {
        const s = ESTADOS[c.update?.status];
        if (s && c.key?.fromMe) statuses.push({ id: c.key.id, status: s, timestamp: String(Math.floor(Date.now() / 1000)) });
      }
      if (statuses.length) await alWebhook(estado.phoneId, estado.telefono, { statuses }).catch((e) => log('estados', e.message));
    });
  } catch (e) {
    log('iniciar', linea.id, e.message);
    await actualizarLinea(linea.id, { error: 'No se pudo iniciar: ' + e.message });
  } finally {
    estado.iniciando = false;
  }
}

async function cerrarLinea(linea) {
  const estado = lineas.get(linea.id);
  if (estado) {
    estado.cerrando = true;
    try { await estado.sock?.logout(); } catch { /* ya estaba cerrada */ }
    try { estado.sock?.end(undefined); } catch { /* */ }
    if (estado.phoneId) porPhoneId.delete(estado.phoneId);
    lineas.delete(linea.id);
  }
  await borrarSesion(linea.id);
  if (linea.numero_id) await sb.from('wa_numeros').update({ estado: 'DISCONNECTED', activo: false }).eq('id', linea.numero_id);
  await actualizarLinea(linea.id, { estado: 'cerrado', qr: null, pedido: null, error: null });
  log('linea cerrada', linea.id);
}

// Revisa cada pocos segundos qué líneas hay que abrir o cerrar
async function revisarLineas() {
  const { data, error } = await sb.from('wa_qr_lineas').select('*').neq('estado', 'cerrado');
  if (error) return log('lineas', error.message);
  for (const l of data || []) {
    if (l.pedido === 'desconectar') { await cerrarLinea(l); continue; }
    const activa = lineas.get(l.id);
    if (l.pedido === 'conectar' && !activa?.sock && !activa?.iniciando) {
      lineas.set(l.id, { qrDesde: null });
      await actualizarLinea(l.id, { estado: 'iniciando', error: null });
      iniciarLinea(l);
      continue;
    }
    // Al reiniciar el servidor, vuelve a abrir las líneas que estaban conectadas
    if (l.estado === 'conectado' && !activa) iniciarLinea(l);
  }
}

// ───────────────────────── Envíos (mismo formato que la API de Meta) ─────────────────────────
function opcionesComoTexto(it) {
  const texto = String(it.body?.text || '');
  if (it.type === 'button') {
    const ops = (it.action?.buttons || []).map((b, i) => `${i + 1}. ${b.reply?.title}`);
    return ops.length ? `${texto}\n\n${ops.join('\n')}` : texto;
  }
  if (it.type === 'list') {
    const filas = (it.action?.sections || []).flatMap((s) => s.rows || []);
    return `${texto}\n\n${filas.map((r, i) => `${i + 1}. ${r.title}${r.description ? ' — ' + r.description : ''}`).join('\n')}`;
  }
  return texto;
}

function aMensajeWA(p) {
  const t = p.type;
  if (t === 'text') return [{ text: String(p.text?.body || '') }];
  if (t === 'image') return [{ image: { url: p.image.link }, caption: p.image.caption }];
  if (t === 'video') return [{ video: { url: p.video.link }, caption: p.video.caption }];
  if (t === 'document') return [{ document: { url: p.document.link }, fileName: p.document.filename || 'archivo.pdf', caption: p.document.caption, mimetype: /\.pdf$/i.test(p.document.filename || p.document.link) ? 'application/pdf' : 'application/octet-stream' }];
  if (t === 'audio') {
    const ogg = /\.(ogg|opus)(\?|$)/i.test(p.audio.link);
    return [{ audio: { url: p.audio.link }, mimetype: ogg ? 'audio/ogg; codecs=opus' : 'audio/mpeg', ptt: ogg }];
  }
  if (t === 'interactive') {
    const it = p.interactive || {};
    const salida = [];
    const h = it.header;
    if (h?.type && h[h.type]?.link) {
      const ht = h.type;
      if (ht === 'image') salida.push({ image: { url: h.image.link } });
      else if (ht === 'video') salida.push({ video: { url: h.video.link } });
      else if (ht === 'document') salida.push({ document: { url: h.document.link }, fileName: h.document.filename || 'archivo.pdf', mimetype: 'application/pdf' });
    }
    salida.push({ text: opcionesComoTexto(it) });
    return salida;
  }
  if (t === 'template') throw Object.assign(new Error('Las plantillas de Meta no se pueden enviar por una línea conectada por QR: escribe un mensaje normal.'), { codigo: 132001 });
  if (t === 'reaction') return [];
  throw Object.assign(new Error(`Tipo de mensaje no soportado: ${t}`), { codigo: 131051 });
}

const responder = (res, status, cuerpo) => {
  res.writeHead(status, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(cuerpo));
};
const errorMeta = (res, status, mensaje, code = 100) => responder(res, status, { error: { message: mensaje, code } });

const ultimoEnvio = new Map(); // pausa corta entre mensajes de una misma línea
async function enviar(phoneId, p) {
  const lineaId = porPhoneId.get(phoneId);
  const est = lineaId && lineas.get(lineaId);
  if (!est?.sock) throw Object.assign(new Error('La línea por QR no está conectada. Revísala en Conexiones del CRM.'), { status: 503 });
  const jid = jidDe(p.to);
  if (soloDigitos(p.to).length < 8) throw Object.assign(new Error('Número de destino no válido'), { status: 400 });
  const partes = aMensajeWA(p);
  const espera = 700 - (Date.now() - (ultimoEnvio.get(phoneId) || 0));
  if (espera > 0) await esperar(espera);
  let id = null;
  try { await est.sock.sendPresenceUpdate('composing', jid); } catch { /* */ }
  for (const parte of partes) {
    const r = await est.sock.sendMessage(jid, parte);
    id = r?.key?.id || id;
  }
  try { await est.sock.sendPresenceUpdate('paused', jid); } catch { /* */ }
  ultimoEnvio.set(phoneId, Date.now());
  return id;
}

const servidor = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://x');
    if (req.method === 'GET' && (url.pathname === '/' || url.pathname === '/salud')) {
      return responder(res, 200, { ok: true, lineas: [...lineas.entries()].map(([id, e]) => ({ id, conectada: !!e.sock && !!e.phoneId, telefono: e.telefono || null })) });
    }
    const m = url.pathname.match(/^\/v\d+\.\d+\/(qr-\d+)\/messages$/);
    if (req.method !== 'POST' || !m) return errorMeta(res, 404, 'Ruta no encontrada');
    const token = (req.headers.authorization || '').replace(/^Bearer\s+/i, '');
    if (!SECRETO || token !== SECRETO) return errorMeta(res, 401, 'Clave no válida', 190);
    let cuerpo = '';
    for await (const trozo of req) { cuerpo += trozo; if (cuerpo.length > 1e6) return errorMeta(res, 413, 'Mensaje demasiado grande'); }
    const p = JSON.parse(cuerpo || '{}');
    const id = await enviar(m[1], p);
    return responder(res, 200, { messaging_product: 'whatsapp', contacts: [{ input: p.to, wa_id: soloDigitos(p.to) }], messages: [{ id }] });
  } catch (e) {
    return errorMeta(res, e.status || 400, e.message || 'Error', e.codigo || 100);
  }
});

// ───────────────────────── Arranque ─────────────────────────
async function arrancar() {
  const { data: cfg, error } = await sb.from('wa_qr_config').select('secreto').eq('id', 1).single();
  if (error || !cfg?.secreto) { console.error('No se pudo leer wa_qr_config:', error?.message); process.exit(1); }
  SECRETO = cfg.secreto;
  if (PUBLIC_URL) await sb.from('wa_qr_config').update({ url: PUBLIC_URL }).eq('id', 1);
  else log('AVISO: sin dirección pública (genera el dominio en Railway) — el CRM no podrá enviar mensajes');
  servidor.listen(PORT, () => log(`wa-qr escuchando en ${PORT} · ${PUBLIC_URL || 'sin dominio'}`));
  await revisarLineas();
  setInterval(() => revisarLineas().catch((e) => log('revisar', e.message)), 3000);
}
arrancar();

process.on('unhandledRejection', (e) => log('unhandled', e?.message || e));
