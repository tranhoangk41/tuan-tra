// Hàm "push" – chạy trên Supabase Edge Functions. Gửi thông báo đẩy về điện thoại.
//   key    trả về khóa công khai để trình duyệt đăng ký nhận thông báo
//   send   gửi các thông báo chưa đẩy (cơ sở dữ liệu tự gọi khi có thông báo mới)
// Tắt "Verify JWT": hàm không nhận nội dung hay người nhận từ bên ngoài, chỉ gửi những gì
// đang chờ trong cơ sở dữ liệu, mỗi thông báo đúng một lần, nên gọi thừa cũng vô hại.
// Không cần thêm khóa nào vào Secrets: cặp khóa gửi được tự tạo và cất trong bảng push_keys.
import { createClient } from 'npm:@supabase/supabase-js@2';

const SITE = 'https://tranhoangk41.github.io/tuan-tra/';
const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

// ---- Mã hóa theo chuẩn Web Push (RFC 8291, RFC 8292) ----
type Bytes = Uint8Array<ArrayBuffer>;
const utf8 = (s: string) => new TextEncoder().encode(s) as Bytes;
const b64 = (b: ArrayBuffer | Bytes) => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64 = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0)) as Bytes;
const concat = (...parts: Bytes[]) => {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
};
async function hkdf(salt: Bytes, secret: Bytes, info: Bytes, length: number): Promise<Bytes> {
  const key = await crypto.subtle.importKey('raw', secret, 'HKDF', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, key, length * 8));
}
export async function encrypt(text: string, p256dh: string, auth: string): Promise<Bytes> {
  const ec = { name: 'ECDH', namedCurve: 'P-256' };
  const theirs = unb64(p256dh), salt = crypto.getRandomValues(new Uint8Array(16));
  const pair = await crypto.subtle.generateKey(ec, true, ['deriveBits']) as CryptoKeyPair;
  const mine = new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey));
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: await crypto.subtle.importKey('raw', theirs, ec, false, []) }, pair.privateKey, 256));
  const ikm = await hkdf(unb64(auth), shared, concat(utf8('WebPush: info\0'), theirs, mine), 32);
  const key = await crypto.subtle.importKey('raw', await hkdf(salt, ikm, utf8('Content-Encoding: aes128gcm\0'), 16), 'AES-GCM', false, ['encrypt']);
  const iv = await hkdf(salt, ikm, utf8('Content-Encoding: nonce\0'), 12);
  const body = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, concat(utf8(text), new Uint8Array([2]))));
  return concat(salt, new Uint8Array([0, 0, 16, 0, mine.length]), mine, body);
}
export async function vapid(endpoint: string, publicKey: string, jwk: JsonWebKey): Promise<string> {
  const key = await crypto.subtle.importKey('jwk', jwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const part = (o: unknown) => b64(utf8(JSON.stringify(o)));
  const text = `${part({ typ: 'JWT', alg: 'ES256' })}.${part({ aud: new URL(endpoint).origin, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: SITE })}`;
  const sign = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, utf8(text));
  return `vapid t=${text}.${b64(sign)}, k=${publicKey}`;
}
export async function newKeys(): Promise<{ public_key: string; private_jwk: JsonWebKey }> {
  const pair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']) as CryptoKeyPair;
  return { public_key: b64(await crypto.subtle.exportKey('raw', pair.publicKey)), private_jwk: await crypto.subtle.exportKey('jwk', pair.privateKey) };
}

function serviceKey(): string {
  try {
    const keys = JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') || '{}');
    if (keys.default) return keys.default;
  } catch { /* dùng khóa cũ */ }
  return Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
}
async function ok<T>(p: PromiseLike<{ data: unknown; error: { message: string } | null }>): Promise<T> {
  const { data, error } = await p;
  if (error) throw new Error(error.message);
  return data as T;
}

interface Row { incident_id: number; message: string; endpoint: string; p256dh: string; auth: string; desk: boolean }

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  try {
    const { action } = await req.json();
    const db = createClient(Deno.env.get('SUPABASE_URL')!, serviceKey(), { auth: { persistSession: false } });
    const load = () => ok<{ public_key: string; private_jwk: JsonWebKey } | null>(db.from('push_keys').select('public_key, private_jwk').maybeSingle());
    let keys = await load();
    if (!keys) {
      await ok(db.from('push_keys').upsert({ id: 1, ...await newKeys() }, { onConflict: 'id', ignoreDuplicates: true }));
      keys = (await load())!;
    }
    if (action === 'key') return json({ key: keys.public_key });
    if (action !== 'send') return json({ error: 'Không rõ yêu cầu' }, 400);

    let sent = 0;
    for (const [k, r] of (await ok<Row[]>(db.rpc('push_take'))).entries()) {
      try {
        const res = await fetch(r.endpoint, {
          method: 'POST',
          headers: { Authorization: await vapid(r.endpoint, keys.public_key, keys.private_jwk), 'Content-Encoding': 'aes128gcm', 'Content-Type': 'application/octet-stream', TTL: '86400', Urgency: 'high' },
          body: await encrypt(JSON.stringify({ body: r.message.slice(0, 500), url: r.desk ? `admin.html#inc/${r.incident_id}` : `./#i/${r.incident_id}`, tag: `${r.incident_id}-${Date.now()}-${k}` }), r.p256dh, r.auth),
        });
        if (res.ok) sent++;
        // Máy đã gỡ app hoặc tắt thông báo: bỏ khỏi danh sách
        else if (res.status === 404 || res.status === 410) await db.from('push_subscriptions').delete().eq('endpoint', r.endpoint);
        else console.error('push', res.status, new URL(r.endpoint).host, await res.text());
      } catch (e) { console.error('push', String(e)); }
    }
    return json({ sent });
  } catch (e) {
    console.error(e);
    return json({ error: String((e as Error).message || e) }, 500);
  }
});
