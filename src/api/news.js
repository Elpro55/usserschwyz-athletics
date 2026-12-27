// GET  /api/news            -> alle News (öffentlich)
// POST /api/news  (Admin)   -> neue News { title, date, place, text, image? (data:URL) }
import { isAdmin, noStore, kvMissing, kvError, unauthorized } from './_auth.js';

export async function readNews(env) {
  const raw = await env.UA_DATA.get('news');
  return raw ? JSON.parse(raw) : [];
}

// Prüft Titel, Text, Datum und Ort
export function cleanNews(b) {
  return {
    title: String(b.title || '').trim().slice(0, 160),
    text: String(b.text || '').trim().slice(0, 4000),
    date: /^\d{4}-\d{2}-\d{2}$/.test(b.date || '') ? b.date : new Date().toISOString().slice(0, 10),
    place: String(b.place || '').trim().slice(0, 80)
  };
}

// Speichert ein Bild (data:URL) und gibt { image } oder { error } zurück
export async function storeImage(env, dataUrl, id) {
  const m = /^data:(image\/(?:jpeg|png|webp));base64,(.+)$/.exec(dataUrl);
  if (!m) return { error: 'Bildformat nicht unterstützt (JPG, PNG oder WebP).' };
  const bytes = Uint8Array.from(atob(m[2]), (c) => c.charCodeAt(0));
  if (bytes.length > 5 * 1024 * 1024) return { error: 'Bild ist grösser als 5 MB.' };
  await env.UA_DATA.put('img:' + id, bytes, { metadata: { type: m[1] } });
  return { image: '/api/img/' + id };
}

export async function onRequestGet({ env }) {
  if (kvMissing(env)) return Response.json([], { headers: noStore() });
  const list = await readNews(env);
  list.sort((a, b) => (b.date || '').localeCompare(a.date || '') || b.created - a.created);
  return Response.json(list, { headers: { 'Cache-Control': 'public, max-age=30' } });
}

export async function onRequestPost({ request, env }) {
  if (kvMissing(env)) return kvError();
  if (!(await isAdmin(request, env))) return unauthorized();
  let b;
  try { b = await request.json(); } catch (e) { return Response.json({ error: 'Ungültige Daten.' }, { status: 400 }); }
  const fields = cleanNews(b);
  if (!fields.title || !fields.text) return Response.json({ error: 'Titel und Text sind nötig.' }, { status: 400 });

  const id = crypto.randomUUID();
  let image = null;
  if (b.image) {
    const r = await storeImage(env, b.image, id);
    if (r.error) return Response.json({ error: r.error }, { status: 400 });
    image = r.image;
  }

  const item = { id, ...fields, image, created: Date.now() };
  const list = await readNews(env);
  list.push(item);
  await env.UA_DATA.put('news', JSON.stringify(list));
  return Response.json(item, { status: 201, headers: noStore() });
}
