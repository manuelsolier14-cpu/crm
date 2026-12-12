// CRM UNBOX · TikTok: funciones puras (sin Supabase) para poder probarlas aparte

export const VENTANA_TIKTOK_MS = 48 * 3600e3; // TikTok solo deja responder 48 h desde el último mensaje del cliente
export const MARGEN_FIRMA_S = 300; // tolerancia del sello de tiempo de la firma (más el control de duplicados por message_id)

// Cabecera "Tiktok-Signature: t=1633174587,s=<hex>"
export function partesFirma(cabecera: string | null) {
  const out: Record<string, string> = {};
  for (const p of String(cabecera ?? "").split(",")) {
    const i = p.indexOf("=");
    if (i > 0) out[p.slice(0, i).trim()] = p.slice(i + 1).trim();
  }
  const t = Number(out.t);
  return { t: Number.isFinite(t) && t > 0 ? t : null, s: out.s ?? null };
}

const hex = (buf: ArrayBuffer) => Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, "0")).join("");

export async function hmacHex(secreto: string, texto: string) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secreto), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return hex(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(texto)));
}

function igualSeguro(a: string, b: string) {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

// TikTok firma `${t}.${cuerpo crudo}` con HMAC-SHA256 y el App Secret
export async function firmaTikTokValida(cabecera: string | null, cuerpo: string, secreto: string, ahoraS = Math.floor(Date.now() / 1000)) {
  if (!secreto) return false;
  const { t, s } = partesFirma(cabecera);
  if (!t || !s) return false;
  const esperado = await hmacHex(secreto, `${t}.${cuerpo}`);
  if (!igualSeguro(esperado, s.toLowerCase())) return false;
  return Math.abs(ahoraS - t) <= MARGEN_FIRMA_S;
}

// Evento del webhook: { event, user_openid, content: "<json en texto>" }
export function leerEvento(ev: any) {
  let c: any = ev?.content ?? {};
  if (typeof c === "string") { try { c = JSON.parse(c); } catch { c = {}; } }
  const negocio = String(ev?.user_openid ?? "");
  const deId = String(c?.from_user?.id ?? "");
  const paraId = String(c?.to_user?.id ?? "");
  const entrante = !!negocio && paraId === negocio;
  return {
    evento: String(ev?.event ?? ""),
    negocio,
    conversacion: String(c?.conversation_id ?? ""),
    mensajeId: String(c?.message_id ?? ""),
    fechaMs: Number(c?.timestamp) || Date.now(),
    tipo: String(c?.type ?? ""),
    texto: c?.text?.body ?? null,
    mediaId: c?.image?.media_id ?? null,
    enlacePost: c?.share_post?.embed_url ?? null,
    entrante,
    nombreCliente: (entrante ? c?.from : c?.to) ?? null,
    clienteId: entrante ? deId : paraId,
  };
}

// Texto que se guarda en el chat para tipos sin imagen
export function textoDeEvento(e: ReturnType<typeof leerEvento>) {
  if (e.tipo === "text") return String(e.texto ?? "").trim() || null;
  if (e.tipo === "share_post") return `(Compartió un video de TikTok)${e.enlacePost ? " " + e.enlacePost : ""}`;
  if (e.tipo === "sticker") return "(Mandó un sticker)";
  if (e.tipo === "image") return null;
  return "(Mensaje que TikTok no deja leer aquí: míralo en la app de TikTok)";
}

export function ventanaAbierta(ultimoEntrante: string | null | undefined, ahora = Date.now()) {
  const t = Date.parse(String(ultimoEntrante ?? ""));
  return Number.isFinite(t) && ahora - t < VENTANA_TIKTOK_MS;
}

// TikTok no tiene botones: se convierten en opciones numeradas dentro del texto
export function botonesComoTexto(texto: string, opciones: string[]) {
  const ops = opciones.map((o) => String(o ?? "").trim()).filter(Boolean);
  const base = String(texto ?? "").trim();
  if (!ops.length) return base;
  return `${base}${base ? "\n\n" : ""}${ops.map((o, i) => `${i + 1}. ${o}`).join("\n")}\n\nRespóndenos con el número o la opción 😊`;
}

// Quita el *negrita* de WhatsApp (en TikTok se vería con asteriscos)
export const sinFormatoWA = (t: string) => String(t ?? "").replace(/\*([^*\n]+)\*/g, "$1").replace(/_([^_\n]+)_/g, "$1");

// Convierte lo que arma el bot (formato de la API de WhatsApp) en mensajes que TikTok acepta: solo texto o una imagen
export function deWhatsAppATikTok(payload: any): { tipo: "texto" | "imagen"; texto?: string; url?: string }[] {
  const t = payload?.type;
  const out: { tipo: "texto" | "imagen"; texto?: string; url?: string }[] = [];
  const txt = (s: any) => { const v = sinFormatoWA(String(s ?? "")).trim(); if (v) out.push({ tipo: "texto", texto: v.slice(0, 1000) }); };
  if (t === "text") txt(payload.text?.body);
  else if (t === "image") { if (payload.image?.link) out.push({ tipo: "imagen", url: payload.image.link }); txt(payload.image?.caption); }
  else if (["video", "audio", "document", "sticker"].includes(t)) txt(payload[t]?.caption); // TikTok no recibe estos archivos por API
  else if (t === "interactive") {
    const it = payload.interactive ?? {};
    if (it.header?.type === "image" && it.header.image?.link) out.push({ tipo: "imagen", url: it.header.image.link });
    const cuerpo = it.body?.text ?? "";
    let ops: string[] = [];
    if (it.type === "button") ops = (it.action?.buttons ?? []).map((b: any) => b.reply?.title);
    else if (it.type === "list") ops = (it.action?.sections ?? []).flatMap((s: any) => s.rows ?? []).map((r: any) => r.title + (r.description ? " — " + r.description : ""));
    txt(botonesComoTexto(cuerpo, ops));
  } else if (t === "location") txt([payload.location?.name, payload.location?.address].filter(Boolean).join(" · "));
  else if (t === "template") throw new Error("Las plantillas de WhatsApp no se usan en TikTok");
  else txt(payload?.text?.body);
  return out;
}
