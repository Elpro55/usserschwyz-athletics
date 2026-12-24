// POST /api/login  { password }  ->  { token }
// Das Passwort ist in Cloudflare als Secret ADMIN_PASSWORD hinterlegt.

const enc = new TextEncoder();

async function sign(secret, data) {
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(data));
  return btoa(String.fromCharCode(...new Uint8Array(sig))).replace(/=+$/, '');
}

function safeEqual(a, b) {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

// Sperre: nach 8 falschen Versuchen von derselben Adresse 15 Minuten Pause
const MAX_FAILS = 8, LOCK_SECONDS = 900;
async function failKey(request) {
  const hash = await crypto.subtle.digest('SHA-256', enc.encode('login:' + (request.headers.get('CF-Connecting-IP') || '')));
  return 'login-fail:' + [...new Uint8Array(hash)].slice(0, 12).map((b) => b.toString(16).padStart(2, '0')).join('');
}

export async function onRequestPost({ request, env }) {
  if (!env.ADMIN_PASSWORD) return Response.json({ error: 'ADMIN_PASSWORD ist in Cloudflare nicht gesetzt.' }, { status: 503 });
  const kv = env.UA_DATA, key = await failKey(request);
  const fails = kv ? Number(await kv.get(key).catch(() => 0)) || 0 : 0;
  if (fails >= MAX_FAILS) return Response.json({ error: 'Zu viele falsche Versuche. Bitte in 15 Minuten nochmals probieren.' }, { status: 429 });
  let body = {};
  try { body = await request.json(); } catch (e) {}
  const pw = String(body.password || '');
  // kleine Bremse gegen Durchprobieren
  await new Promise((r) => setTimeout(r, 400));
  if (!safeEqual(pw, env.ADMIN_PASSWORD)) {
    if (kv) await kv.put(key, String(fails + 1), { expirationTtl: LOCK_SECONDS }).catch(() => {});
    return Response.json({ error: 'Falsches Passwort.' }, { status: 401 });
  }
  const exp = Date.now() + 1000 * 60 * 60 * 12; // 12 Stunden gültig
  const token = exp + '.' + (await sign(env.ADMIN_PASSWORD, String(exp)));
  return Response.json({ token, exp });
}
