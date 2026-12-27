// Eigene Seite pro News-Beitrag: /news/titel-des-beitrags-1a2b3c4d
// Die Vorlage ist public/artikel.html. Der Text steht fertig im HTML, damit Google und Link-Vorschauen ihn sehen.
import { readNews, newsUrl } from './api/news.js';

const SITE = 'https://usserschwyz-athletics.com';
const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const longDate = (iso) => new Date(iso + 'T12:00:00Z').toLocaleDateString('de-CH', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });

export async function articlePage(request, env, slug) {
  const list = env.UA_DATA ? await readNews(env) : [];

  // Verzeichnis aller Beiträge für Google
  if (slug === 'sitemap.xml') {
    const urls = list.map((n) => `  <url><loc>${SITE}${newsUrl(n)}</loc><lastmod>${n.date}</lastmod></url>`).join('\n');
    return new Response(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`, { headers: { 'Content-Type': 'application/xml; charset=utf-8' } });
  }

  const key = slug.slice(-8);
  const item = key.length === 8 ? list.find((n) => n.id.slice(0, 8) === key) : null;
  if (!item) return env.ASSETS.fetch(new Request(new URL('/news/nicht-gefunden', request.url)));
  const path = newsUrl(item);
  if ('/news/' + slug !== path) return Response.redirect(new URL(path, request.url).href, 302);

  const tpl = await env.ASSETS.fetch(new Request(new URL('/artikel', request.url)));
  const paragraphs = item.text.split(/\n{2,}/).map((p) => p.trim()).filter(Boolean);
  const flat = item.text.replace(/\s+/g, ' ');
  const desc = flat.length > 155 ? flat.slice(0, 155).replace(/\s+\S*$/, '') + ' …' : flat;
  const sorted = list.slice().sort((a, b) => (b.date || '').localeCompare(a.date || '') || b.created - a.created);
  const others = sorted.filter((n) => n.id !== item.id).slice(0, 3);
  const ld = {
    '@context': 'https://schema.org', '@type': 'NewsArticle', headline: item.title, datePublished: item.date,
    url: SITE + path, image: SITE + (item.image || '/assets/og-image.jpg'), publisher: { '@id': SITE + '/#club' }
  };
  const values = {
    TITLE: esc(item.title), DESC: esc(desc), URL: SITE + path, OGIMAGE: SITE + (item.image || '/assets/og-image.jpg'),
    JSONLD: JSON.stringify(ld).replace(/</g, '\\u003c'),
    ISO: esc(item.date), DATE: esc(longDate(item.date) + (item.place ? ', ' + item.place : '')),
    IMAGE: item.image ? `<img class="article-img" src="${esc(item.image)}" alt="Foto zum Bericht: ${esc(item.title)}">` : '',
    TEXT: paragraphs.map((p) => `<p>${esc(p).replace(/\n/g, '<br>')}</p>`).join('\n        '),
    MORE: others.length ? `<aside class="article-more"><h2 class="h2s">Weitere News</h2><ul>${others.map((n) => `<li><a href="${newsUrl(n)}">${esc(n.title)}</a><span>${esc(longDate(n.date))}</span></li>`).join('')}</ul></aside>` : ''
  };
  const html = (await tpl.text()).replace(/\{\{([A-Z]+)\}\}/g, (m, k) => values[k] ?? '');
  const headers = new Headers(tpl.headers);
  for (const h of ['ETag', 'Content-Length', 'Last-Modified']) headers.delete(h);
  headers.set('Content-Type', 'text/html; charset=utf-8');
  headers.set('Cache-Control', 'public, max-age=30');
  return new Response(html, { headers });
}
