// CRM UNBOX · TikTok Business Messaging
// Recibe los DMs de TikTok (webhook), los guarda como chats del CRM con canal 'tiktok',
// avisa al bot (función "agente") y envía respuestas de asesoras o del bot.
// Interruptor: ajustes.tiktok_activo = 'si' | 'no'. Mientras esté en 'no', el webhook
// responde 200 pero no guarda nada ni contesta.
// Secretos: TIKTOK_APP_ID, TIKTOK_APP_SECRET (además de los de Supabase).
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { deWhatsAppATikTok, firmaTikTokValida, leerEvento, textoDeEvento, ventanaAbierta } from "./util.ts";

const URL_SB = Deno.env.get("SUPABASE_URL")!;
const SERVICE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const APP_ID = Deno.env.get("TIKTOK_APP_ID") ?? "";
const APP_SECRET = Deno.env.get("TIKTOK_APP_SECRET") ?? "";
const API = "https://business-api.tiktok.com/open_api/v1.3";
const ALCANCES = "user.info.basic,user.info.username,user.info.stats,user.info.profile,user.account.type,user.insights,message.list.read,message.list.send,message.list.manage";
const ESPERA_ECO_MS = 2500; // TikTok repite como "eco" lo que enviamos: esperamos a que se guarde el original

const sb = createClient(URL_SB, SERVICE, { auth: { persistSession: false } });

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-clave",
  "Access-Control-Allow-Methods": "POST, GET, OPTIONS",
};
const json = (d: unknown, s = 200) => new Response(JSON.stringify(d), { status: s, headers: { ...CORS, "Content-Type": "application/json" } });
const enFondo = (p: Promise<unknown>) => { try { (globalThis as any).EdgeRuntime?.waitUntil(p); } catch { /* sin runtime */ } return p; };
const dormir = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function ajuste(clave: string) {
  const { data } = await sb.from("ajustes").select("valor").eq("clave", clave).maybeSingle();
  return data?.valor ?? null;
}
const activo = async () => String(await ajuste("tiktok_activo") ?? "no").toLowerCase() === "si";

// Quién llama: asesora con sesión, el cron con x-clave, o el bot con la clave de servicio
async function usuario(req: Request) {
  const clave = req.headers.get("x-clave");
  if (clave) {
    const ok = clave === (await ajuste("erp_puente_clave"));
    return ok ? { id: null, rol: "admin", interno: true } : null;
  }
  const token = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (!token) return null;
  if (token === SERVICE) return { id: null, rol: "admin", interno: true };
  const { data } = await sb.auth.getUser(token);
  if (!data?.user) return null;
  const { data: p } = await sb.from("perfiles").select("id, rol, activo").eq("id", data.user.id).maybeSingle();
  if (!p || p.activo === false) return null;
  return { id: p.id as string, rol: String(p.rol), interno: false };
}
const esJefa = (u: any) => !!u && ["admin", "supervisora"].includes(u.rol);

// ---------- API de TikTok ----------
async function tt(ruta: string, opts: { token?: string; metodo?: string; cuerpo?: unknown; query?: Record<string, string>; form?: FormData } = {}) {
  const url = new URL(API + ruta);
  for (const [k, v] of Object.entries(opts.query ?? {})) url.searchParams.set(k, v);
  const headers: Record<string, string> = {};
  if (opts.token) headers["Access-Token"] = opts.token;
  let body: BodyInit | undefined;
  if (opts.form) body = opts.form;
  else if (opts.cuerpo !== undefined) { headers["Content-Type"] = "application/json"; body = JSON.stringify(opts.cuerpo); }
  const r = await fetch(url, { method: opts.metodo ?? (body ? "POST" : "GET"), headers, body });
  const d = await r.json().catch(() => ({}));
  if (!r.ok || d?.code !== 0) throw new Error(`TikTok ${ruta}: ${d?.message ?? r.status}`);
  return d.data ?? {};
}

async function cuenta(businessId: string) {
  const { data } = await sb.from("tiktok_cuentas").select("*").eq("business_id", businessId).maybeSingle();
  return data;
}

// Token vigente; si vence en menos de 10 min lo renueva en el momento
async function tokenDe(businessId: string) {
  const c = await cuenta(businessId);
  if (!c) throw new Error("Esa cuenta de TikTok no está conectada");
  if (!c.activo) throw new Error("La cuenta de TikTok está desactivada en el CRM");
  if (c.expira && Date.parse(c.expira) - Date.now() < 10 * 60e3) return (await refrescarCuenta(c)).access_token as string;
  return c.access_token as string;
}

async function guardarTokens(businessId: string, d: any, extra: Record<string, unknown> = {}) {
  const ahora = Date.now();
  const fila = {
    business_id: businessId,
    access_token: d.access_token,
    refresh_token: d.refresh_token,
    expira: new Date(ahora + Number(d.expires_in ?? 86400) * 1000).toISOString(),
    refresh_expira: new Date(ahora + Number(d.refresh_token_expires_in ?? 2592000) * 1000).toISOString(),
    scope: d.scope ?? null,
    error: null,
    updated_at: new Date().toISOString(),
    ...extra,
  };
  const { data, error } = await sb.from("tiktok_cuentas").upsert(fila, { onConflict: "business_id" }).select().single();
  if (error) throw new Error(error.message);
  return data;
}

async function refrescarCuenta(c: any) {
  try {
    const d = await tt("/tt_user/oauth2/refresh_token/", { cuerpo: { client_id: APP_ID, client_secret: APP_SECRET, grant_type: "refresh_token", refresh_token: c.refresh_token } });
    return await guardarTokens(c.business_id, d);
  } catch (e) {
    await sb.from("tiktok_cuentas").update({ error: "No se pudo renovar el acceso: vuelve a conectar la cuenta", updated_at: new Date().toISOString() }).eq("business_id", c.business_id);
    throw e;
  }
}

// ---------- Guardado en el CRM ----------
async function conversacion(businessId: string, clienteConvId: string, nombre: string | null) {
  const telefono = "tt:" + clienteConvId; // TikTok responde por conversation_id
  let { data: ct } = await sb.from("contactos").select("id, nombre").eq("telefono", telefono).maybeSingle();
  if (!ct) {
    const ins = await sb.from("contactos").insert({ telefono, nombre: nombre || "Cliente TikTok" }).select("id, nombre").single();
    if (ins.error) { // otra petición lo creó al mismo tiempo
      ct = (await sb.from("contactos").select("id, nombre").eq("telefono", telefono).single()).data;
    } else ct = ins.data;
  } else if (nombre && (!ct.nombre || ct.nombre === "Cliente TikTok")) {
    await sb.from("contactos").update({ nombre }).eq("id", ct.id);
  }
  let { data: cv } = await sb.from("conversaciones").select("*").eq("contacto_id", ct!.id).eq("canal", "tiktok").maybeSingle();
  if (!cv) {
    const ins = await sb.from("conversaciones").insert({ contacto_id: ct!.id, canal: "tiktok", cuenta_id: businessId, ultima_actividad: new Date().toISOString() }).select("*").single();
    cv = ins.error ? (await sb.from("conversaciones").select("*").eq("contacto_id", ct!.id).eq("canal", "tiktok").single()).data : ins.data;
  }
  return cv!;
}

async function copiarImagen(businessId: string, token: string, e: any) {
  try {
    const d = await tt("/business/message/media/download/", { token, cuerpo: { business_id: businessId, conversation_id: e.conversacion, message_id: e.mensajeId, media_id: e.mediaId, media_type: "IMAGE" } });
    const r = await fetch(d.download_url);
    if (!r.ok) return null;
    const mime = r.headers.get("content-type") ?? "image/jpeg";
    const ext = mime.includes("png") ? "png" : mime.includes("webp") ? "webp" : "jpg";
    const ruta = `entrantes-tiktok/${new Date().toISOString().slice(0, 10)}/${crypto.randomUUID()}.${ext}`;
    const up = await sb.storage.from("media").upload(ruta, new Uint8Array(await r.arrayBuffer()), { contentType: mime });
    if (up.error) return null;
    return { url: sb.storage.from("media").getPublicUrl(ruta).data.publicUrl, mime };
  } catch { return null; }
}

function avisarAgente(conversacionId: string) {
  return enFondo(fetch(`${URL_SB}/functions/v1/agente`, {
    method: "POST",
    headers: { Authorization: `Bearer ${SERVICE}`, "Content-Type": "application/json" },
    body: JSON.stringify({ conversacion_id: conversacionId }),
  }).catch(() => null));
}

async function procesarEvento(ev: any) {
  const e = leerEvento(ev);
  if (!["im_receive_msg", "im_send_msg"].includes(e.evento) || !e.negocio || !e.conversacion || !e.mensajeId) return;
  const c = await cuenta(e.negocio);
  if (!c || !c.activo) return;
  const waId = "tt:" + e.mensajeId;

  // Eco de algo que enviamos desde el CRM: ya está guardado
  if (!e.entrante) await dormir(ESPERA_ECO_MS);
  const { data: ya } = await sb.from("mensajes").select("id").eq("wa_message_id", waId).maybeSingle();
  if (ya) return;

  const cv = await conversacion(e.negocio, e.conversacion, e.entrante ? e.nombreCliente : null);
  let media: { url: string; mime: string } | null = null;
  if (e.tipo === "image" && e.mediaId) media = await copiarImagen(e.negocio, await tokenDe(e.negocio), e);
  const texto = textoDeEvento(e) ?? (e.tipo === "image" && !media ? "(Mandó una imagen que no se pudo descargar)" : null);
  const fecha = new Date(e.fechaMs).toISOString();

  const { error } = await sb.from("mensajes").insert({
    conversacion_id: cv.id,
    direccion: e.entrante ? "entrante" : "saliente",
    autor_tipo: e.entrante ? "cliente" : "asesora", // saliente aquí = escrito desde la app de TikTok
    tipo: media ? "imagen" : "texto",
    texto,
    media_url: media?.url ?? null,
    media_mime: media?.mime ?? null,
    wa_message_id: waId,
    created_at: fecha,
  });
  if (error) { if (String(error.code) === "23505") return; throw new Error(error.message); }

  const cambios: Record<string, unknown> = { ultimo_mensaje: texto ?? (media ? "📷 Imagen" : ""), ultima_actividad: fecha, cuenta_id: e.negocio };
  if (e.entrante) { cambios.ultimo_entrante = fecha; cambios.no_leidos = Number(cv.no_leidos ?? 0) + 1; }
  await sb.from("conversaciones").update(cambios).eq("id", cv.id);
  if (e.entrante) avisarAgente(cv.id);
}

// ---------- Envío ----------
async function subirImagen(businessId: string, token: string, url: string) {
  const r = await fetch(url);
  if (!r.ok) throw new Error("No se pudo leer la imagen");
  const mime = r.headers.get("content-type") ?? "";
  if (!/image\/(jpe?g|png)/i.test(mime)) throw new Error("TikTok solo acepta imágenes JPG o PNG");
  const bytes = new Uint8Array(await r.arrayBuffer());
  if (bytes.length > 3 * 1024 * 1024) throw new Error("TikTok solo acepta imágenes de hasta 3 MB");
  const form = new FormData();
  form.set("business_id", businessId);
  form.set("media_type", "IMAGE");
  form.set("file", new Blob([bytes], { type: mime }), mime.includes("png") ? "imagen.png" : "imagen.jpg");
  const d = await tt("/business/message/media/upload/", { token, form });
  return d.media_id as string;
}

// Envía y guarda cada parte (texto o imagen) como mensaje saliente
// El bot (agente) guarda él mismo la primera parte con el id que le devolvemos: aquí solo se guardan las demás
async function enviarPartes(cv: any, partes: { tipo: "texto" | "imagen"; texto?: string; url?: string }[], autor: { tipo: "asesora" | "ia"; id: string | null }, saltarPrimera = false) {
  if (!ventanaAbierta(cv.ultimo_entrante)) throw new Error("Pasaron más de 48 h desde el último mensaje del cliente: TikTok ya no deja responder hasta que vuelva a escribir");
  const businessId = cv.cuenta_id;
  const token = await tokenDe(businessId);
  const { data: ct } = await sb.from("contactos").select("telefono").eq("id", cv.contacto_id).single();
  const convId = String(ct?.telefono ?? "").replace(/^tt:/, "");
  const ids: string[] = [];
  for (const p of partes) {
    const cuerpo: any = { business_id: businessId, recipient_type: "CONVERSATION", recipient: convId };
    if (p.tipo === "imagen") { cuerpo.message_type = "IMAGE"; cuerpo.image = { media_id: await subirImagen(businessId, token, p.url!) }; }
    else { cuerpo.message_type = "TEXT"; cuerpo.text = { body: p.texto }; }
    const d = await tt("/business/message/send/", { token, cuerpo });
    const id = "tt:" + (d?.message?.message_id ?? crypto.randomUUID());
    ids.push(id);
    if (saltarPrimera && ids.length === 1) continue;
    await sb.from("mensajes").insert({
      conversacion_id: cv.id, direccion: "saliente", autor_tipo: autor.tipo, autor_id: autor.id,
      tipo: p.tipo, texto: p.tipo === "texto" ? p.texto : null,
      media_url: p.tipo === "imagen" ? p.url : null, wa_message_id: id, estado_envio: "sent",
    });
  }
  const ultimo = partes[partes.length - 1];
  await sb.from("conversaciones").update({ ultimo_mensaje: ultimo?.tipo === "imagen" ? "📷 Imagen" : ultimo?.texto, ultima_actividad: new Date().toISOString() }).eq("id", cv.id);
  return ids;
}

// ---------- Servidor ----------
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method === "GET") return json({ ok: true }); // TikTok prueba que la URL responda

  const crudo = await req.text();
  const firma = req.headers.get("tiktok-signature");

  // 1) Webhook de TikTok
  if (firma) {
    if (!(await firmaTikTokValida(firma, crudo, APP_SECRET))) return json({ error: "firma" }, 401);
    if (!(await activo())) return json({ ok: true, apagado: true });
    let ev: any = {};
    try { ev = JSON.parse(crudo); } catch { return json({ ok: true }); }
    enFondo(procesarEvento(ev).catch((e) => console.error("tiktok webhook", e?.message)));
    return json({ ok: true });
  }

  // 2) Llamadas del CRM, del bot y del cron
  let b: any = {};
  try { b = JSON.parse(crudo || "{}"); } catch { return json({ error: "JSON inválido" }, 400); }
  const u = await usuario(req);
  if (!u) return json({ error: "No autorizado" }, 401);

  try {
    switch (b.accion) {
      case "config": // lo que el CRM necesita para armar el botón "Conectar TikTok"
        return json({ app_id: APP_ID, alcances: ALCANCES, activo: await activo(), listo: !!(APP_ID && APP_SECRET) });

      case "conectar": {
        if (!esJefa(u)) return json({ error: "Solo una jefa puede conectar cuentas" }, 403);
        const d = await tt("/tt_user/oauth2/token/", { cuerpo: { client_id: APP_ID, client_secret: APP_SECRET, grant_type: "authorization_code", auth_code: b.code, redirect_uri: b.redirect_uri } });
        const businessId = String(d.open_id);
        let info: any = {};
        try { info = await tt("/business/get/", { token: d.access_token, query: { business_id: businessId, fields: JSON.stringify(["username", "display_name", "profile_image"]) } }); } catch { /* opcional */ }
        await guardarTokens(businessId, d, { usuario: info.username ?? null, nombre: info.display_name ?? null, foto: info.profile_image ?? null, activo: true, conectado_por: u.id });
        return json({ ok: true, business_id: businessId, usuario: info.username ?? null });
      }

      case "registrar_webhook": { // se hace una vez por app
        if (!esJefa(u)) return json({ error: "Solo una jefa" }, 403);
        const callback_url = `${URL_SB}/functions/v1/tiktok-mensajes`;
        await tt("/business/webhook/update/", { cuerpo: { app_id: APP_ID, secret: APP_SECRET, event_type: "DIRECT_MESSAGE", callback_url } });
        return json({ ok: true, callback_url });
      }

      case "enviar": { // asesora desde el CRM: { conversacion_id, texto?, media_url? }
        const { data: cv } = await sb.from("conversaciones").select("*").eq("id", b.conversacion_id).single();
        if (!cv || cv.canal !== "tiktok") return json({ error: "Ese chat no es de TikTok" }, 400);
        const partes: any[] = [];
        if (b.media_url) partes.push({ tipo: "imagen", url: b.media_url });
        if (String(b.texto ?? "").trim()) partes.push({ tipo: "texto", texto: String(b.texto).trim().slice(0, 1000) });
        if (!partes.length) return json({ error: "Mensaje vacío" }, 400);
        const ids = await enviarPartes(cv, partes, { tipo: "asesora", id: u.id });
        return json({ ok: true, ids });
      }

      case "enviar_bot": { // función agente: { telefono: 'tt:...', payload (formato WhatsApp) }
        if (!u.interno) return json({ error: "Solo uso interno" }, 403);
        if (!(await activo())) return json({ error: "TikTok está apagado en el CRM" }, 409);
        const { data: ct } = await sb.from("contactos").select("id").eq("telefono", b.telefono).single();
        const { data: cv } = await sb.from("conversaciones").select("*").eq("contacto_id", ct?.id).eq("canal", "tiktok").single();
        if (!cv) return json({ error: "Chat de TikTok no encontrado" }, 404);
        const partes = deWhatsAppATikTok(b.payload);
        if (!partes.length) return json({ id: null, ids: [] });
        const ids = await enviarPartes(cv, partes, { tipo: "ia", id: null }, true);
        return json({ id: ids[0] ?? null, ids });
      }

      case "refrescar": { // cron cada 6 h
        if (!u.interno) return json({ error: "Solo uso interno" }, 403);
        const limite = new Date(Date.now() + 6 * 3600e3).toISOString();
        const { data: filas } = await sb.from("tiktok_cuentas").select("*").eq("activo", true).lt("expira", limite);
        const res: any[] = [];
        for (const c of filas ?? []) {
          try { await refrescarCuenta(c); res.push({ business_id: c.business_id, ok: true }); }
          catch (e) { res.push({ business_id: c.business_id, ok: false, error: String((e as Error).message) }); }
        }
        // avisar antes de que venza el acceso largo (30 días)
        const pronto = new Date(Date.now() + 3 * 86400e3).toISOString();
        await sb.from("tiktok_cuentas").update({ error: "El acceso vence en menos de 3 días: vuelve a conectar la cuenta" }).eq("activo", true).lt("refresh_expira", pronto).is("error", null);
        return json({ ok: true, res });
      }

      default:
        return json({ error: "Acción desconocida" }, 400);
    }
  } catch (e) {
    return json({ error: String((e as Error).message ?? e) }, 500);
  }
});
