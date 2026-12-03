/* YM-TRANSIT · file d'attente hors ligne (page et service worker).
   Une action (visa, paiement, mouvement de caisse, photo) qui ne peut pas partir faute de réseau est gardée
   dans le téléphone (IndexedDB), puis envoyée au retour de la connexion, dans l'ordre de saisie.
   Chaque action a un identifiant unique (en-tête X-YM-Op) : le serveur ne l'exécute jamais deux fois.
   Elle porte aussi le compte qui l'a faite (X-YM-Uid) : elle n'est jamais envoyée au nom d'un autre compte. */
(function (G) {
  'use strict';
  if (G.ymOutbox) return;
  var DB = 'ym-outbox', VERSION = 1, LOG_MAX = 40;
  var listeners = [];
  var chan = null;
  try { chan = new BroadcastChannel('ym-outbox'); chan.onmessage = function () { emit(false); }; } catch (e) {}

  function open() {
    return new Promise(function (resolve, reject) {
      var r = indexedDB.open(DB, VERSION);
      r.onupgradeneeded = function () {
        var d = r.result;
        if (!d.objectStoreNames.contains('ops')) d.createObjectStore('ops', { keyPath: 'id' });
        if (!d.objectStoreNames.contains('log')) d.createObjectStore('log', { keyPath: 'id' });
      };
      r.onsuccess = function () { resolve(r.result); };
      r.onerror = function () { reject(r.error); };
    });
  }
  function run(store, mode, fn) {
    return open().then(function (d) {
      return new Promise(function (resolve, reject) {
        var t = d.transaction(store, mode), s = t.objectStore(store), out;
        var req = fn(s);
        if (req) req.onsuccess = function () { out = req.result; };
        t.oncomplete = function () { d.close(); resolve(out); };
        t.onerror = t.onabort = function () { d.close(); reject(t.error); };
      });
    });
  }
  var all = function (store) { return run(store, 'readonly', function (s) { return s.getAll(); }).then(function (l) { return (l || []).sort(function (a, b) { return a.seq - b.seq; }); }); };
  var put = function (store, v) { return run(store, 'readwrite', function (s) { return s.put(v); }); };
  var del = function (store, id) { return run(store, 'readwrite', function (s) { return s.delete(id); }); };

  function newId() {
    if (G.crypto && crypto.randomUUID) return crypto.randomUUID().replace(/-/g, '');
    var a = new Uint8Array(16); (G.crypto || G.msCrypto).getRandomValues(a);
    return Array.prototype.map.call(a, function (b) { return ('0' + b.toString(16)).slice(-2); }).join('');
  }
  function emit(broadcast) {
    listeners.forEach(function (fn) { try { fn(); } catch (e) {} });
    if (broadcast && chan) try { chan.postMessage('change'); } catch (e) {}
  }

  function body(op) {
    var h = { 'X-YM-Sync': '1', 'X-YM-Op': op.id, 'X-YM-Uid': String(op.uid || ''), 'Accept': 'application/json' };
    if (op.json !== undefined) { h['Content-Type'] = 'application/json'; return { headers: h, body: JSON.stringify(op.json) }; }
    var form = op.form || [];
    var hasFile = form.some(function (f) { return f[1] && typeof f[1] === 'object'; });
    if (hasFile) {
      var fd = new FormData();
      form.forEach(function (f) { if (f[1] && typeof f[1] === 'object') fd.append(f[0], f[1], f[2] || 'fichier'); else fd.append(f[0], f[1] == null ? '' : f[1]); });
      return { headers: h, body: fd };
    }
    var p = new URLSearchParams();
    form.forEach(function (f) { p.append(f[0], f[1] == null ? '' : f[1]); });
    h['Content-Type'] = 'application/x-www-form-urlencoded;charset=UTF-8';
    return { headers: h, body: p.toString() };
  }

  // Un essai d'envoi. Rejette { network: true } si le réseau manque (l'action reste dans la file).
  function attempt(op, ms) {
    var b = body(op), ctrl = G.AbortController ? new AbortController() : null;
    var timer = ctrl ? setTimeout(function () { ctrl.abort(); }, ms || 20000) : null;
    return fetch(op.url, { method: op.method || 'POST', headers: b.headers, body: b.body, credentials: 'same-origin', signal: ctrl ? ctrl.signal : undefined, redirect: 'follow' })
      .then(function (r) {
        clearTimeout(timer);
        if (r.status === 502 || r.status === 503 || r.status === 504) throw { network: true };
        if (r.redirected && /\/login/.test(r.url)) return { ok: false, auth: true, message: 'Session expirée : reconnectez-vous.' };
        return r.json().catch(function () { return { ok: r.ok, message: r.ok ? 'Enregistré.' : 'Refusé par le serveur (' + r.status + ').' }; })
          .then(function (d) { d = d || {}; if (r.status === 401) d.auth = true; if (d.ok === undefined) d.ok = r.ok; return d; });
      }, function () { clearTimeout(timer); throw { network: true }; });
  }

  function registerSync() {
    try {
      if (G.navigator && navigator.serviceWorker && navigator.serviceWorker.ready) {
        navigator.serviceWorker.ready.then(function (reg) { if (reg.sync) reg.sync.register('ym-outbox').catch(function () {}); });
      } else if (G.registration && G.registration.sync) G.registration.sync.register('ym-outbox').catch(function () {});
    } catch (e) {}
  }

  var seq = Date.now();
  function make(req) {
    var uid = req.uid || (G.document && document.body ? document.body.getAttribute('data-uid') : '') || '';
    return { id: newId(), seq: ++seq, uid: String(uid), url: req.url, method: req.method || 'POST', json: req.json, form: req.form,
      label: req.label || 'Action', ref: req.ref || null, at: new Date().toISOString(), tries: 0 };
  }
  function queue(op) {
    return put('ops', op).then(function () { emit(true); registerSync(); return { queued: true, ok: true, op: op }; });
  }
  function logResult(op, r) {
    var e = { id: op.id, seq: op.seq, label: op.label, ref: op.ref, at: op.at, sent: new Date().toISOString(), ok: r.ok !== false, message: r.message || '', recu: r.recu || null, replayed: !!r.replayed };
    return put('log', e).then(function () {
      return all('log').then(function (l) { var extra = l.slice(0, Math.max(0, l.length - LOG_MAX)); return Promise.all(extra.map(function (x) { return del('log', x.id); })); });
    });
  }

  // Envoie tout de suite si possible, sinon garde l'action dans la file
  function send(req) {
    var op = make(req);
    if (G.navigator && navigator.onLine === false) return queue(op);
    return attempt(op, req.timeout || 20000).then(function (r) {
      if (r.retry || r.auth) return queue(op).then(function (q) { q.message = r.message; q.auth = r.auth; return q; });
      return r;
    }, function () { return queue(op); });
  }

  var flushing = null;
  // Renvoie les actions en attente du compte connecté (uid), ou de tous les comptes (service worker :
  // le serveur refuse alors celles qui ne sont pas au nom de la session ouverte)
  function flush(uid) {
    if (flushing) return flushing;
    flushing = all('ops').then(function (ops) {
      var res = { sent: 0, refused: 0, left: 0, auth: false };
      var chain = Promise.resolve(), stop = false;
      ops.forEach(function (op) {
        chain = chain.then(function () {
          if (stop || (uid && String(op.uid) !== String(uid))) { res.left++; return; }
          return attempt(op, 30000).then(function (r) {
            if (r.auth) { stop = true; res.auth = true; res.left++; return; }
            if (r.retry) { res.left++; op.tries++; return put('ops', op); }
            if (r.ok === false) res.refused++; else res.sent++;
            return logResult(op, r).then(function () { return del('ops', op.id); });
          }, function () { stop = true; res.left++; });
        });
      });
      return chain.then(function () { if (res.sent || res.refused) emit(true); return res; });
    }).finally(function () { flushing = null; });
    return flushing;
  }

  G.ymOutbox = {
    send: send,
    flush: flush,
    list: function () { return all('ops'); },
    log: function () { return all('log').then(function (l) { return l.reverse(); }); },
    remove: function (id) { return del('ops', id).then(function () { emit(true); }); },
    clearLog: function () { return all('log').then(function (l) { return Promise.all(l.map(function (x) { return del('log', x.id); })); }).then(function () { emit(true); }); },
    on: function (fn) { listeners.push(fn); },
  };
})(typeof self !== 'undefined' ? self : window);
