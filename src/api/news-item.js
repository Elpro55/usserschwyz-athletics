// PUT    /api/news/:id  (Admin) -> News ändern { title, date, place, text, image? }
//                                  image fehlt = Bild bleibt, null = Bild weg, data:URL = neues Bild
// DELETE /api/news/:id  (Admin) -> News löschen
import { isAdmin, noStore, kvMissing, kvError, unauthorized } from './_auth.js';
import { readNews, cleanNews, storeImage, newsUrl } from './news.js';

const imageKey = (item) => (item.image ? 'img:' + item.image.split('/').pop() : null);

export async function onRequestPut({ request, env, params }) {
  if (kvMissing(env)) return kvError();
  if (!(await isAdmin(request, env))) return unauthorized();
  let b;
  try { b = await request.json(); } catch (e) { return Response.json({ error: 'Ungültige Daten.' }, { status: 400 }); }
  const fields = cleanNews(b);
  if (!fields.title || !fields.text) return Response.json({ error: 'Titel und Text sind nötig.' }, { status: 400 });
  const list = await readNews(env);
  const item = list.find((n) => n.id === params.id);
  if (!item) return Response.json({ error: 'Nicht gefunden.' }, { status: 404 });

  const oldKey = imageKey(item);
  let image = item.image;
  if (b.image) {
    // Neue Kennung, weil Browser Bilder lange zwischenspeichern
    const r = await storeImage(env, b.image, crypto.randomUUID());
    if (r.error) return Response.json({ error: r.error }, { status: 400 });
    image = r.image;
  } else if (b.image === null) image = null;

  Object.assign(item, fields, { image });
  await env.UA_DATA.put('news', JSON.stringify(list));
  if (oldKey && image !== '/api/img/' + oldKey.slice(4)) await env.UA_DATA.delete(oldKey);
  return Response.json({ ...item, url: newsUrl(item) }, { headers: noStore() });
}

export async function onRequestDelete({ request, env, params }) {
  if (kvMissing(env)) return kvError();
  if (!(await isAdmin(request, env))) return unauthorized();
  const list = await readNews(env);
  const item = list.find((n) => n.id === params.id);
  if (!item) return Response.json({ error: 'Nicht gefunden.' }, { status: 404 });
  await env.UA_DATA.put('news', JSON.stringify(list.filter((n) => n !== item)));
  if (imageKey(item)) await env.UA_DATA.delete(imageKey(item));
  return Response.json({ ok: true }, { headers: noStore() });
}
