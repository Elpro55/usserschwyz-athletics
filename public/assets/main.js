// Usserschwyz Athletics
// Alles Feste (Menü, Fusszeile, Athletenkarten, Trainingszeiten) steht im HTML, siehe tools/build.mjs.
// Hier passiert nur, was sich im Browser ändert: Menü, Filter, nächstes Training, Termine, Fotos, News, Instagram.
(function () {
  var S = window.SITE || {};
  var $ = function (id) { return document.getElementById(id); };
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function getList(url) { return fetch(url).then(function (r) { return r.ok ? r.json() : []; }).then(function (l) { return Array.isArray(l) ? l : []; }).catch(function () { return []; }); }
  function day(iso) { var p = iso.split('-'); return new Date(+p[0], +p[1] - 1, +p[2]); }
  function toIso(d) { return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
  function longDate(iso) { return iso ? day(iso).toLocaleDateString('de-CH', { day: 'numeric', month: 'long', year: 'numeric' }) : ''; }

  // ---------- Menü auf dem Handy ----------
  var toggle = document.querySelector('.menu-toggle'), menu = document.querySelector('.menu');
  if (toggle && menu) {
    var setMenu = function (open) {
      menu.classList.toggle('open', open);
      toggle.setAttribute('aria-expanded', open);
      toggle.setAttribute('aria-label', open ? 'Menü schliessen' : 'Menü öffnen');
    };
    toggle.addEventListener('click', function () { setMenu(!menu.classList.contains('open')); });
    document.addEventListener('click', function (e) { if (menu.classList.contains('open') && !e.target.closest('.nav')) setMenu(false); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && menu.classList.contains('open')) { setMenu(false); toggle.focus(); } });
  }

  // ---------- Athleten filtern ----------
  var grid = $('all-athletes');
  if (grid) {
    var chips = Array.prototype.slice.call(document.querySelectorAll('#group-chips .chip'));
    var search = $('athlete-search'), cards = Array.prototype.slice.call(grid.querySelectorAll('.athlete')), heads = Array.prototype.slice.call(grid.querySelectorAll('.group-head'));
    var active = 'alle';
    var plain = function (s) { return s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f\s]/g, ''); };
    var filter = function () {
      var q = plain(search.value.trim()), n = 0, per = {};
      cards.forEach(function (c) {
        var show = (active === 'alle' || c.dataset.group === active) && (!q || plain(c.dataset.search).indexOf(q) >= 0);
        c.hidden = !show; if (show) { n++; per[c.dataset.group] = (per[c.dataset.group] || 0) + 1; }
      });
      heads.forEach(function (h) { h.hidden = !per[h.dataset.group]; h.querySelector('span').textContent = per[h.dataset.group] || ''; });
      chips.forEach(function (c) { c.setAttribute('aria-pressed', c.dataset.group === active); });
      $('athlete-n').textContent = n + (n === 1 ? ' Person' : ' Personen');
      $('athlete-empty').hidden = n > 0;
    };
    var fromHash = function () {
      var h = decodeURIComponent(location.hash.slice(1));
      if (!h) return;
      if (chips.some(function (c) { return c.dataset.group === h; })) { active = h; return; }
      // Alte Links wie /athleten#livia-casagrande führen auf die Profilseite
      if (cards.some(function (c) { return c.getAttribute('href') === '/athleten/' + h; })) location.replace('/athleten/' + h);
    };
    chips.forEach(function (c) {
      c.addEventListener('click', function () {
        active = c.dataset.group; filter();
        history.replaceState(null, '', active === 'alle' ? location.pathname : '#' + active);
      });
    });
    search.addEventListener('input', filter);
    window.addEventListener('hashchange', function () { fromHash(); filter(); });
    window.addEventListener('pageshow', filter); // nach der Zurück-Taste steht der Suchtext noch im Feld
    fromHash(); filter();
  }

  // ---------- Nächstes Training ----------
  var DAYNUM = { Sonntag: 0, Montag: 1, Dienstag: 2, Mittwoch: 3, Donnerstag: 4, Freitag: 5, Samstag: 6 };
  function inBreak(d) { var k = toIso(d); return (S.breaks || []).filter(function (b) { return k >= b.from && k <= (b.to || b.from); })[0]; }
  function nextTraining() {
    var now = new Date();
    for (var add = 0; add < 90; add++) {
      var c = new Date(now.getFullYear(), now.getMonth(), now.getDate() + add);
      if (inBreak(c)) continue;
      for (var i = 0; i < S.training.length; i++) {
        var t = S.training[i], end = t.time.split('–')[1].split(':');
        if (DAYNUM[t.day] === c.getDay() && new Date(c.getFullYear(), c.getMonth(), c.getDate(), +end[0], +end[1]) > now) return { d: t, date: c, add: add };
      }
    }
    return null;
  }
  var box = $('next-training');
  if (box && S.training) {
    var n = nextTraining(), pause = inBreak(new Date());
    if (!n) box.hidden = true;
    else {
      box.querySelector('.k').textContent = 'Nächstes Training';
      if (pause) box.querySelector('.k').textContent = (pause.label || 'Trainingspause') + ' bis ' + longDate(pause.to || pause.from) + ', danach';
      var when = n.add === 0 ? 'Heute' : n.add === 1 ? 'Morgen' : n.add < 7 ? n.d.day : n.d.day + ' ' + n.date.getDate() + '.' + (n.date.getMonth() + 1) + '.';
      box.querySelector('.v').textContent = when + ', ' + n.d.time.split('–')[0] + ' Uhr';
      var su = S.summer, k = toIso(n.date);
      box.querySelector('.p').textContent = su && k >= su.from && k <= su.to ? su.place : n.d.place;
    }
  }

  // ---------- Termine (aus dem Admin-Bereich) ----------
  var rows = $('events-table');
  if (rows) getList('/api/events').then(function (api) {
    var WD = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'], today = day(toIso(new Date()));
    var short = function (x) { return WD[x.getDay()] + ' ' + x.getDate() + '.' + (x.getMonth() + 1) + '.'; };
    var list = (S.events || []).concat(api).filter(function (e) { return e.from && day(e.to || e.from) >= today; })
      .sort(function (a, b) { return a.from.localeCompare(b.from); });
    if (!list.length) return;
    list.forEach(function (e) {
      var a = day(e.from), b = e.to && e.to !== e.from ? day(e.to) : null, tr = el('tr');
      if ((a - today) / 864e5 <= 7) tr.className = 'soon';
      tr.appendChild(el('td', 'date', short(a) + (b ? ' – ' + short(b) : '') + ' ' + (b || a).getFullYear()));
      tr.appendChild(el('td', 'title', e.title));
      [['Zeit', e.time], ['Ort', e.place]].forEach(function (f) { var td = el('td', f[1] ? null : 'muted', f[1] || 'folgt'); td.setAttribute('data-label', f[0]); tr.appendChild(td); });
      rows.appendChild(tr);
    });
    $('termine').hidden = false;
    var ld = el('script'); ld.type = 'application/ld+json';
    ld.textContent = JSON.stringify(list.map(function (e) {
      var o = { '@context': 'https://schema.org', '@type': 'SportsEvent', name: e.title, startDate: e.from, organizer: { '@id': 'https://usserschwyz-athletics.com/#club' } };
      if (e.to) o.endDate = e.to;
      if (e.place) o.location = { '@type': 'Place', name: e.place, address: e.place };
      return o;
    }));
    document.head.appendChild(ld);
  });

  // ---------- Fotos auf der Startseite (aus dem Admin-Bereich) ----------
  var strip = $('photo-strip');
  if (strip) getList('/api/gallery').then(function (list) {
    list = list.filter(function (p) { return p && typeof p.url === 'string'; });
    if (!list.length) return;
    list.forEach(function (p, i) {
      var f = el('figure'), im = el('img');
      im.alt = p.caption || 'Foto ' + (i + 1) + ' von ' + list.length + ' von Usserschwyz Athletics';
      im.loading = 'lazy'; im.decoding = 'async'; im.src = p.url;
      f.appendChild(im); if (p.caption) f.appendChild(el('figcaption', null, p.caption));
      strip.appendChild(f);
    });
    $('fotos').hidden = false;
    var nav = $('photo-nav'), prev = nav.children[0], next = nav.children[1];
    var update = function () {
      var max = strip.scrollWidth - strip.clientWidth;
      nav.hidden = max < 8; prev.disabled = strip.scrollLeft < 8; next.disabled = strip.scrollLeft > max - 8;
      if (max >= 8) strip.tabIndex = 0; else strip.removeAttribute('tabindex');
    };
    var move = function (dir) { strip.scrollBy({ left: dir * strip.clientWidth * .8, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); };
    prev.addEventListener('click', function () { move(-1); });
    next.addEventListener('click', function () { move(1); });
    strip.addEventListener('scroll', update, { passive: true });
    strip.addEventListener('load', update, true);
    window.addEventListener('resize', update); update();
  });

  // ---------- News (aus dem Admin-Bereich) ----------
  var news = $('all-news');
  if (news) getList('/api/news').then(function (list) {
    $('news-empty').hidden = list.length > 0;
    list.forEach(function (item) {
      var a = el('article', 'news-card');
      if (item.image) { var m = el('div', 'media'), im = el('img'); im.src = item.image; im.alt = item.title || ''; im.loading = 'lazy'; m.appendChild(im); a.appendChild(m); }
      var t = el('div', 'txt'), time = el('time', null, longDate(item.date) + (item.place ? ', ' + item.place : ''));
      time.setAttribute('datetime', item.date || '');
      t.appendChild(time); t.appendChild(el('h2', null, item.title));
      String(item.text || '').split(/\n{2,}/).forEach(function (p) { t.appendChild(el('p', null, p)); });
      a.appendChild(t); news.appendChild(a);
    });
  });

  // ---------- Instagram: lädt erst nach einem Klick ----------
  var insta = $('insta-feed');
  if (insta) getList('/api/insta').then(function (list) {
    if (!list.length) return;
    $('instagram').hidden = false;
    $('insta-load').addEventListener('click', function () {
      $('insta-gate').remove();
      list.forEach(function (url) {
        var cell = el('div', 'insta-cell'), bq = el('blockquote', 'instagram-media'), a = el('a', null, 'Post auf Instagram ansehen');
        bq.setAttribute('data-instgrm-permalink', url); bq.setAttribute('data-instgrm-version', '14');
        a.href = url; a.target = '_blank'; a.rel = 'noopener';
        bq.appendChild(a); cell.appendChild(bq); insta.appendChild(cell);
      });
      var s = el('script'); s.async = true; s.src = 'https://www.instagram.com/embed.js'; document.body.appendChild(s);
    });
  });
})();
