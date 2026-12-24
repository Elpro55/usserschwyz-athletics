// Erzeugt aus public/data.js statisches HTML, damit Google und Link-Vorschauen alles ohne JavaScript sehen:
//   - eine eigene Seite pro Athlet: public/athleten/vorname-nachname.html
//   - die Athletenkarten in public/athleten.html (zwischen <!--ATHLETES--> und <!--/ATHLETES-->)
//   - die Trainingstabelle in public/training.html (zwischen <!--TRAINING--> und <!--/TRAINING-->)
//   - die Fusszeile aller Seiten und die Kennzahlen (<span data-stat="…">)
//   - Versionsnummern an CSS und JS (?v=…)
//   - public/sitemap.xml
// Aufruf nach jeder Änderung an data.js:  node tools/build.mjs
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import crypto from 'node:crypto';

const ROOT = new URL('../public/', import.meta.url).pathname;
const SITE_URL = 'https://usserschwyz-athletics.com';
const win = {};
vm.runInNewContext(fs.readFileSync(ROOT + 'data.js', 'utf8'), { window: win });
const S = win.SITE;
const today = new Date().toISOString().slice(0, 10);

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const slug = (n) => n.toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/[éèê]/g, 'e').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const lastName = (a) => a.name.trim().split(' ').pop();
const initials = (n) => n.split(' ').map((p) => p[0]).join('').slice(0, 2);
const gi = (a) => S.groups.indexOf((a.groups || [])[0]);
const order = S.athletes.slice().sort((A, B) => gi(A) - gi(B) || (B.photo ? 1 : 0) - (A.photo ? 1 : 0) || lastName(A).localeCompare(lastName(B), 'de') || A.name.localeCompare(B.name, 'de'));
const byGroup = (g) => order.filter((a) => (a.groups || [])[0] === g);

function replaceBetween(html, tag, inner) {
  const re = new RegExp(`<!--${tag}-->[\\s\\S]*?<!--/${tag}-->`);
  if (!re.test(html)) throw new Error(`Marker ${tag} fehlt`);
  return html.replace(re, `<!--${tag}-->${inner}<!--/${tag}-->`);
}

// ---------- Athletenkarten ----------
// Suchtext: Name, Verein und Disziplinen, dazu dasselbe mit ae/oe/ue, damit «Buergi» auch Bürgi findet
const umlauts = (s) => s.replace(/ä/gi, 'ae').replace(/ö/gi, 'oe').replace(/ü/gi, 'ue');
const searchText = (a) => { const t = [a.name, a.club, ...(a.pbs || []).map((p) => p[0])].join(' | '); return umlauts(t) === t ? t : t + ' | ' + umlauts(t); };
function card(a) {
  const media = a.photo
    ? `<div class="media"><img src="/${a.photo}" alt="Porträt von ${esc(a.name)}" width="560" height="700" loading="lazy" decoding="async"></div>`
    : `<div class="media pbtile">${a.pbs?.[0] ? `<span class="pt-d">${esc(a.pbs[0][0])}</span><span class="pt-v">${esc(a.pbs[0][1])}</span>` : `<span class="pt-v">${initials(a.name)}</span>`}</div>`;
  const row = a.pbs?.[a.photo ? 0 : 1];
  return `<a class="athlete" href="/athleten/${slug(a.name)}" data-group="${slug(a.groups[0])}" data-search="${esc(searchText(a))}">${media}<div class="a-info"><h3>${esc(a.name)}</h3><span class="club">${esc(a.club)}</span></div>` +
    (row ? `<div class="pb-main"><span>${esc(row[0])}</span><b>${esc(row[1])}</b></div>` : '') + '</a>';
}
const cards = S.groups.map((g) => {
  const list = byGroup(g); if (!list.length) return '';
  return `<h2 class="group-head" data-group="${slug(g)}">${g}<span>${list.length}</span></h2>` + list.map(card).join('');
}).join('');

// ---------- Kopf und Fuss ----------
const NAV = [['/', 'Start', 'start'], ['/training', 'Training', 'training'], ['/athleten', 'Athleten', 'athleten'], ['/news', 'News', 'news'], ['/partner', 'Partner', 'partner'], ['/kontakt', 'Kontakt', 'kontakt']];
const header = (page) => `<a class="skip" href="#inhalt">Zum Inhalt springen</a><header id="site-header" class="site"><div class="wrap"><div class="nav"><a class="brand" href="/"><img class="logo" src="/assets/logo-160.png" width="48" height="48" alt=""><span><b>Usserschwyz Athletics</b><small>Leichtathletik · Sprint &amp; Sprung</small></span></a><button class="menu-toggle" type="button" aria-label="Menü öffnen" aria-expanded="false"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16"/></svg></button><nav class="menu" aria-label="Hauptnavigation">${NAV.map(([h, t, k]) => `<a href="${h}"${k === page ? ' aria-current="page"' : ''}>${t}</a>`).join('')}</nav></div></div></header>`;
const trainingList = S.training.map((d) => `<li>${d.day} ${d.time}</li>`).join('');
const footer = () => `<footer id="site-footer" class="site"><div class="wrap"><div class="foot-grid"><div><a class="brand" href="/"><img class="logo" src="/assets/logo-160.png" width="48" height="48" alt=""><span><b>Usserschwyz Athletics</b><small>seit 2013</small></span></a><p>Trainingsgruppe für leistungsorientierte Leichtathletinnen und Leichtathleten aus Ausserschwyz, in Sprint und Sprung.</p></div><div><h2 class="foot-h">Seiten</h2><ul>${NAV.map(([h, t]) => `<li><a href="${h}">${t}</a></li>`).join('')}</ul></div><div><h2 class="foot-h">Training</h2><ul>${trainingList}</ul></div><div><h2 class="foot-h">Folge uns</h2><ul><li><a href="https://www.instagram.com/${S.contact.instagram}/" target="_blank" rel="noopener">Instagram @${S.contact.instagram}</a></li><li><a href="mailto:${S.contact.email}">${S.contact.email}</a></li></ul></div></div><div class="foot-bottom"><span>© ${new Date().getFullYear()} Usserschwyz Athletics</span><span><a href="/impressum">Impressum</a> · <a href="/datenschutz">Datenschutz</a></span></div></div></footer>`;

// ---------- Profilseiten ----------
const head = (title, desc, url, image) => `<!doctype html>
<html lang="de-CH">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="${url}">
<meta property="og:site_name" content="Usserschwyz Athletics">
<meta property="og:locale" content="de_CH">
<meta property="og:type" content="profile">
<meta property="og:image" content="${image}">
<meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#ffffff">
<link rel="canonical" href="${url}">
<link rel="icon" href="/favicon.ico" sizes="48x48">
<link rel="icon" href="/assets/icon-96.png" type="image/png" sizes="96x96">
<link rel="icon" href="/assets/favicon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<link rel="manifest" href="/site.webmanifest">
<link rel="preload" href="/assets/fonts/barlow-condensed-latin-800-normal.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/assets/style.css">`;

fs.mkdirSync(ROOT + 'athleten', { recursive: true });
const written = new Set();
order.forEach((a, i) => {
  const s = slug(a.name), url = `${SITE_URL}/athleten/${s}`;
  const group = (a.groups || [])[0];
  const pbText = (a.pbs || []).map(([d, v]) => `${d} ${v}`).join(', ');
  const desc = `${a.name} (${a.club}) trainiert bei Usserschwyz Athletics in der Gruppe ${group}. Bestleistungen: ${pbText}.`;
  const image = a.photo ? `${SITE_URL}/${a.photo}` : `${SITE_URL}/assets/og-image.jpg`;
  const ld = {
    '@context': 'https://schema.org', '@type': 'Person', name: a.name, url,
    ...(a.photo ? { image } : {}),
    memberOf: [{ '@type': 'SportsClub', name: a.club }, { '@id': `${SITE_URL}/#club` }],
    knowsAbout: (a.pbs || []).map((p) => p[0].replace(/ \(.*\)$/, '')),
    ...(a.wa ? { sameAs: [`https://worldathletics.org/athletes/switzerland/${a.wa}`] } : {})
  };
  const prev = order[(i - 1 + order.length) % order.length], next = order[(i + 1) % order.length];
  const wins = (a.wins || []).slice().sort((x, y) => (y[0] || 0) - (x[0] || 0));
  const html = `${head(`${a.name} – ${group}, ${a.club} | Usserschwyz Athletics`, desc, url, image)}
<script type="application/ld+json">${JSON.stringify(ld)}</script>
</head>
<body data-page="athleten" data-athlete="${s}">
${header('athleten')}

<main id="inhalt">
  <section class="section profile-page">
    <div class="wrap">
      <a class="back-link" href="/athleten">Alle Athletinnen und Athleten</a>
      <article class="profile${a.photo ? '' : ' nophoto'}">
        ${a.photo ? `<img class="profile-photo" src="/${a.photo}" alt="Porträt von ${esc(a.name)}" width="560" height="700">` : `<div class="profile-mark" aria-hidden="true"><span>${esc(a.pbs[0][0])}</span><b>${esc(a.pbs[0][1])}</b></div>`}
        <div class="profile-body">
          <p class="profile-group">${group}</p>
          <h1>${esc(a.name)}</h1>
          <p class="profile-club">${esc(a.club)}</p>
          ${a.bio ? `<p class="lead">${esc(a.bio)}</p>` : ''}
          <div class="block"><h2 class="lbl">Bestleistungen</h2><div class="pb-table">${(a.pbs || []).map(([d, v]) => `<div class="pb-row"><span>${esc(d)}</span><b>${esc(v)}</b></div>`).join('')}</div></div>
          ${wins.length ? `<div class="block"><h2 class="lbl">Erfolge</h2><div class="res-table">${wins.map((w) => `<div class="res-row"><span class="res-y">${w[0] ?? ''}</span><span class="res-e">${esc(w[1])}</span>${w[2] ? `<b class="res-r">${esc(w[2])}</b>` : ''}</div>`).join('')}</div></div>` : ''}
          ${a.wa ? `<a class="wa-btn" href="https://worldathletics.org/athletes/switzerland/${a.wa}" target="_blank" rel="noopener">Profil auf World Athletics</a>` : ''}
        </div>
      </article>
      <nav class="profile-nav" aria-label="Weitere Profile">
        <a href="/athleten/${slug(prev.name)}" rel="prev"><span>Zurück</span>${esc(prev.name)}</a>
        <a href="/athleten/${slug(next.name)}" rel="next"><span>Weiter</span>${esc(next.name)}</a>
      </nav>
    </div>
  </section>
</main>

${footer()}
<script src="/assets/main.js"></script>
</body>
</html>
`;
  fs.writeFileSync(ROOT + `athleten/${s}.html`, html);
  written.add(`${s}.html`);
});
// Seiten von Athleten entfernen, die nicht mehr in data.js stehen
for (const f of fs.readdirSync(ROOT + 'athleten')) if (!written.has(f)) fs.unlinkSync(ROOT + 'athleten/' + f);

// ---------- Bestehende Seiten aktualisieren ----------
let ath = fs.readFileSync(ROOT + 'athleten.html', 'utf8');
ath = replaceBetween(ath, 'ATHLETES', cards);
fs.writeFileSync(ROOT + 'athleten.html', ath);

let tr = fs.readFileSync(ROOT + 'training.html', 'utf8');
tr = replaceBetween(tr, 'TRAINING', S.training.map((d) => `<tr><td>${d.day}</td><td class="num">${d.time}</td><td>${esc(d.place)}${d.map ? `<a class="maplink" href="https://www.google.com/maps/search/?api=1&amp;query=${encodeURIComponent(d.map)}" target="_blank" rel="noopener" aria-label="${esc(d.place)} auf Google Maps">Karte</a>` : ''}</td></tr>`).join(''));
fs.writeFileSync(ROOT + 'training.html', tr);

// Kennzahlen aus den Athletendaten
const medals = S.athletes.flatMap((a) => a.wins || [])
  .filter(([, ev, r]) => /^Schweizer (Hallenm|M)eisterschaft/.test(ev) && /Gold|Silber|Bronze/.test(r))
  .reduce((sum, [, , r]) => sum + (Number(/^(\d+)×/.exec(r)?.[1]) || 1), 0);
const stats = { medals, athletes: S.athletes.length, clubs: new Set(S.athletes.map((a) => a.club)).size, sprint: byGroup('Sprint').length, sprung: byGroup('Sprung').length };

// Versionsnummer an CSS und JS hängen, damit Browser nach einer Änderung nicht die alte Datei nehmen
const version = (f) => crypto.createHash('sha1').update(fs.readFileSync(ROOT + f)).digest('hex').slice(0, 8);
const assets = ['assets/style.css', 'assets/main.js', 'assets/admin.js', 'data.js'];
const stamp = (h) => assets.reduce((t, f) => t.replace(new RegExp(`"/${f.replace('.', '\\.')}(\\?v=\\w+)?"`, 'g'), `"/${f}?v=${version(f)}"`), h);

const all = fs.readdirSync(ROOT).filter((f) => f.endsWith('.html')).concat([...written].map((f) => 'athleten/' + f));
for (const f of all) {
  const o = fs.readFileSync(ROOT + f, 'utf8');
  let h = o.replace(/<footer id="site-footer"[\s\S]*?<\/footer>/, footer());
  h = h.replace(/(<span data-stat="(\w+)">)[^<]*/g, (m, tag, key) => { if (!(key in stats)) throw new Error('Unbekannte Kennzahl ' + key); return tag + stats[key]; });
  h = stamp(h);
  if (h !== o) fs.writeFileSync(ROOT + f, h);
}

// ---------- Sitemap ----------
const pages = ['', 'training', 'athleten', 'news', 'partner', 'kontakt'];
const urls = pages.map((p) => `${SITE_URL}/${p}`).concat(order.map((a) => `${SITE_URL}/athleten/${slug(a.name)}`));
fs.writeFileSync(ROOT + 'sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map((u) => `  <url><loc>${u}</loc><lastmod>${today}</lastmod></url>`).join('\n')}\n</urlset>\n`);

console.log(`${order.length} Profilseiten, Karten, Trainingstabelle, Fusszeile und Sitemap aktualisiert.`);
