// Admin-Bereich: Termine, News, Fotos und Instagram verwalten
(function () {
  var KEY = 'ua_admin_token';
  var token = null;
  try { token = sessionStorage.getItem(KEY); } catch (e) {}
  var $ = function (id) { return document.getElementById(id); };
  function msg(id, text, ok) { var m = $(id); m.textContent = text; m.className = 'msg ' + (ok ? 'ok' : 'err'); m.hidden = !text; }
  function api(path, opts) {
    opts = opts || {}; opts.headers = opts.headers || {};
    if (token) opts.headers['Authorization'] = 'Bearer ' + token;
    if (opts.body && typeof opts.body !== 'string') { opts.body = JSON.stringify(opts.body); opts.headers['Content-Type'] = 'application/json'; }
    opts.cache = 'no-store';
    return fetch(path, opts).then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { if (r.status === 401) logout(); if (!r.ok) throw new Error(j.error || 'Fehler ' + r.status); return j; }); });
  }
  function show() { $('login-panel').hidden = !!token; $('admin-area').hidden = !token; if (token) { loadNews(); loadInsta(); loadEvents(); loadGallery(); } }
  function logout() { token = null; try { sessionStorage.removeItem(KEY); } catch (e) {} show(); }

  $('login-form').addEventListener('submit', function (e) {
    e.preventDefault(); msg('login-msg', ''); $('login-btn').disabled = true;
    api('/api/login', { method: 'POST', body: { password: $('pw').value } })
      .then(function (j) { token = j.token; try { sessionStorage.setItem(KEY, token); } catch (x) {} $('pw').value = ''; show(); })
      .catch(function (err) { msg('login-msg', err.message); })
      .then(function () { $('login-btn').disabled = false; });
  });
  $('logout').addEventListener('click', logout);

  // Reiter: News, Termine, Fotos, Instagram
  var tabs = Array.prototype.slice.call(document.querySelectorAll('#tabs [data-show]'));
  function openTab(name) {
    tabs.forEach(function (t) { t.setAttribute('aria-pressed', t.dataset.show === name); });
    document.querySelectorAll('[data-tab]').forEach(function (p) { p.hidden = p.dataset.tab !== name; });
  }
  tabs.forEach(function (t) { t.addEventListener('click', function () { openTab(t.dataset.show); }); });

  function today() { var d = new Date(); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }

  // Bild verkleinern, damit es klein genug für den Speicher ist
  function shrink(file) {
    return new Promise(function (res, rej) {
      var img = new Image(), url = URL.createObjectURL(file);
      img.onload = function () {
        var max = 1600, s = Math.min(1, max / Math.max(img.width, img.height));
        var c = document.createElement('canvas'); c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url); res(c.toDataURL('image/jpeg', 0.85));
      };
      img.onerror = function () { rej(new Error('Bild konnte nicht gelesen werden.')); };
      img.src = url;
    });
  }

  // ---------- News schreiben und bearbeiten ----------
  var newsItems = [], editing = null;
  function editNews(item) {
    editing = item;
    $('news-form').reset();
    $('n-date').value = item ? item.date : today();
    $('n-title').value = item ? item.title : '';
    $('n-place').value = item ? item.place || '' : '';
    $('n-text').value = item ? item.text : '';
    $('n-head').textContent = item ? 'Beitrag bearbeiten' : 'Neuer Beitrag';
    $('n-submit').textContent = item ? 'Änderungen speichern' : 'Veröffentlichen';
    $('n-image-label').textContent = item && item.image ? 'Bild ersetzen (optional)' : 'Bild (optional)';
    $('n-noimage-row').hidden = !(item && item.image);
    $('n-cancel').hidden = !item;
  }
  $('n-cancel').addEventListener('click', function () { msg('n-msg', ''); editNews(null); });

  $('news-form').addEventListener('submit', function (e) {
    e.preventDefault(); msg('n-msg', ''); $('n-submit').disabled = true;
    var f = $('n-image').files[0], old = editing;
    (f ? shrink(f) : Promise.resolve(null)).then(function (image) {
      var body = { title: $('n-title').value, date: $('n-date').value, place: $('n-place').value, text: $('n-text').value };
      if (image) body.image = image; else if (old && $('n-noimage').checked) body.image = null;
      return api('/api/news' + (old ? '/' + old.id : ''), { method: old ? 'PUT' : 'POST', body: body });
    }).then(function (saved) {
      newsItems = newsItems.filter(function (n) { return n.id !== saved.id; }).concat(saved);
      editNews(null); renderNews();
      msg('n-msg', old ? 'Gespeichert. In spätestens einer Minute steht die Änderung auf der News-Seite.' : 'Veröffentlicht. In spätestens einer Minute steht der Beitrag auf der News-Seite.', true);
    }).catch(function (err) { msg('n-msg', err.message); }).then(function () { $('n-submit').disabled = false; });
  });

  function loadNews() {
    api('/api/news').then(function (list) { newsItems = list; renderNews(); }).catch(function (err) { msg('n-msg', err.message); });
  }
  function renderNews() {
    var box = $('news-list'); box.innerHTML = ''; $('news-none').hidden = newsItems.length > 0;
    newsItems.sort(function (a, b) { return (b.date || '').localeCompare(a.date || '') || b.created - a.created; });
    newsItems.forEach(function (n) {
      var row = document.createElement('div'); row.className = 'list-item';
      var left = document.createElement('div'); left.innerHTML = '<b><a target="_blank"></a></b><br><small></small>';
      var la = left.querySelector('a'); la.textContent = n.title; la.href = n.url;
      left.querySelector('small').textContent = n.date.split('-').reverse().map(Number).join('.') + (n.place ? ', ' + n.place : '');
      var acts = document.createElement('div'); acts.className = 'actions';
      var edit = document.createElement('button'); edit.className = 'btn danger'; edit.type = 'button'; edit.textContent = 'Bearbeiten';
      edit.addEventListener('click', function () { msg('n-msg', ''); editNews(n); $('news-editor').scrollIntoView(); $('n-title').focus({ preventScroll: true }); });
      var del = document.createElement('button'); del.className = 'btn danger'; del.type = 'button'; del.textContent = 'Löschen';
      del.addEventListener('click', function () {
        if (del.textContent === 'Löschen') { del.textContent = 'Wirklich löschen?'; setTimeout(function () { del.textContent = 'Löschen'; }, 3000); return; }
        api('/api/news/' + n.id, { method: 'DELETE' }).then(function () {
          newsItems = newsItems.filter(function (x) { return x.id !== n.id; }); if (editing && editing.id === n.id) editNews(null); renderNews();
        }).catch(function (err) { msg('n-msg', err.message); });
      });
      acts.appendChild(edit); acts.appendChild(del); row.appendChild(left); row.appendChild(acts); box.appendChild(row);
    });
  }
  editNews(null);

  $('insta-form').addEventListener('submit', function (e) {
    e.preventDefault(); msg('i-msg', ''); $('i-submit').disabled = true;
    api('/api/insta', { method: 'POST', body: { url: $('i-url').value } })
      .then(function () { msg('i-msg', 'Hinzugefügt.', true); $('i-url').value = ''; loadInsta(); })
      .catch(function (err) { msg('i-msg', err.message); }).then(function () { $('i-submit').disabled = false; });
  });
  function loadInsta() {
    api('/api/insta').then(function (list) {
      var box = $('insta-list'); box.innerHTML = ''; $('insta-none').hidden = list.length > 0;
      list.forEach(function (u) {
        var row = document.createElement('div'); row.className = 'list-item';
        var a = document.createElement('a'); a.href = u; a.target = '_blank'; a.rel = 'noopener'; a.textContent = u; a.style.overflowWrap = 'anywhere';
        var del = document.createElement('button'); del.className = 'btn danger'; del.type = 'button'; del.textContent = 'Entfernen';
        del.addEventListener('click', function () { api('/api/insta?url=' + encodeURIComponent(u), { method: 'DELETE' }).then(loadInsta); });
        row.appendChild(a); row.appendChild(del); box.appendChild(row);
      });
    }).catch(function () {});
  }
  $('ev-form').addEventListener('submit', function (e) {
    e.preventDefault(); msg('ev-msg', ''); $('ev-submit').disabled = true;
    api('/api/events', { method: 'POST', body: { title: $('ev-title').value, from: $('ev-from').value, to: $('ev-to').value, time: $('ev-time').value, place: $('ev-place').value } })
      .then(function () { msg('ev-msg', 'Gespeichert.', true); $('ev-form').reset(); loadEvents(); })
      .catch(function (err) { msg('ev-msg', err.message); }).then(function () { $('ev-submit').disabled = false; });
  });
  function loadEvents() {
    api('/api/events').then(function (list) {
      var box = $('ev-list'); box.innerHTML = ''; $('ev-none').hidden = list.length > 0;
      list.forEach(function (ev) {
        var row = document.createElement('div'); row.className = 'list-item';
        var left = document.createElement('div'); left.innerHTML = '<b></b><br><small></small>';
        left.querySelector('b').textContent = ev.title;
        left.querySelector('small').textContent = ev.from + (ev.to ? ' bis ' + ev.to : '') + (ev.time ? ' · ' + ev.time : '') + (ev.place ? ' · ' + ev.place : '');
        var del = document.createElement('button'); del.className = 'btn danger'; del.type = 'button'; del.textContent = 'Löschen';
        del.addEventListener('click', function () { api('/api/events?id=' + encodeURIComponent(ev.id), { method: 'DELETE' }).then(loadEvents); });
        row.appendChild(left); row.appendChild(del); box.appendChild(row);
      });
    }).catch(function () {});
  }
  // Homepage-Fotos verwalten
  $('gallery-form').addEventListener('submit', function(e){
    e.preventDefault();msg('gallery-msg','');
    var files=Array.prototype.slice.call($('gallery-files').files);
    if(!files.length)return;
    $('gallery-submit').disabled=true;
    var uploaded=0;
    var newCaption=$('gallery-new-caption').value;
    files.reduce(function(chain,file){
      return chain.then(function(){
        if(!/^image\/(jpeg|png|webp)$/.test(file.type))throw new Error('Nur JPG, PNG oder WebP sind erlaubt.');
        return shrink(file).then(function(image){
          return api('/api/gallery',{method:'POST',body:{image:image,caption:newCaption}}).then(function(){uploaded++});
        });
      });
    },Promise.resolve()).then(function(){
      msg('gallery-msg',uploaded+' Foto(s) hochgeladen.',true);
      $('gallery-form').reset();loadGallery();
    }).catch(function(err){
      msg('gallery-msg',err.message+(uploaded?' ('+uploaded+' bereits hochgeladen)':''));
      loadGallery();
    }).then(function(){$('gallery-submit').disabled=false});
  });
  function loadGallery(){
    api('/api/gallery').then(function(items){
      var box=$('gallery-list');box.innerHTML='';
      $('gallery-none').hidden=items.length>0;
      items.forEach(function(item,i){
        var card=document.createElement('div');
        card.style.cssText='border:1px solid #E2E8F0;border-radius:8px;overflow:hidden;padding-bottom:10px';
        var img=document.createElement('img');
        img.src=item.url;img.alt='Galeriefoto '+(i+1);
        img.style.cssText='width:100%;height:125px;object-fit:cover';
        card.appendChild(img);
        var captionLabel=document.createElement('label');
        captionLabel.textContent='Beschreibung unter dem Foto';
        captionLabel.style.cssText='display:block;font-weight:600;font-size:13px;padding:10px 10px 0;color:#14213D';
        var captionField=document.createElement('textarea');
        captionLabel.appendChild(captionField);
        captionField.value=item.caption||'';
        captionField.maxLength=300;captionField.rows=3;
        captionField.placeholder='Kurzer Text unter diesem Foto';
        captionField.setAttribute('aria-label','Beschreibung für Foto '+(i+1));
        captionField.style.cssText='display:block;width:100%;margin:7px 0 0;font:inherit;font-size:13px;padding:8px;border:1px solid #CBD5E1;border-radius:6px;resize:vertical';
        card.appendChild(captionLabel);
        var buttons=document.createElement('div');
        buttons.style.cssText='display:flex;gap:6px;flex-wrap:wrap;padding:10px';
        function action(label,handler,disabled){
          var b=document.createElement('button');b.type='button';b.textContent=label;
          b.className='btn';b.style.cssText='font-size:12px;padding:7px 9px';
          b.disabled=!!disabled;
          b.addEventListener('click',handler);buttons.appendChild(b);
        }
        function move(to){
          api('/api/gallery',{method:'PUT',body:{id:item.id,to:to}}).then(loadGallery)
            .catch(function(e){msg('gallery-msg',e.message)});
        }
        action('Beschreibung speichern',function(){
          api('/api/gallery',{method:'PUT',body:{id:item.id,caption:captionField.value}})
            .then(function(){msg('gallery-msg','Beschreibung gespeichert.',true);loadGallery()})
            .catch(function(e){msg('gallery-msg',e.message)});
        });
        action('←',function(){move(i-1)},i===0);
        action('→',function(){move(i+1)},i===items.length-1);
        action('Entfernen',function(){
          if(!confirm('Dieses Foto wirklich entfernen?'))return;
          api('/api/gallery?id='+encodeURIComponent(item.id),{method:'DELETE'})
            .then(loadGallery).catch(function(e){msg('gallery-msg',e.message)});
        });
        card.appendChild(buttons);box.appendChild(card);
      });
    }).catch(function(e){msg('gallery-msg',e.message)});
  }
  show();
})();
