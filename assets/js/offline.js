/* YM-TRANSIT · travail sans réseau (caisse, visas, photos).
   - pastille « Hors ligne » / « N actions en attente » ; un appui ouvre la liste des actions et leurs résultats ;
   - les formulaires marqués data-offline (mouvement de caisse, régularisation…) partent par la file d'attente
     sur téléphone et tablette, ou partout quand le réseau manque ;
   - envoi automatique au retour du réseau, au réveil de l'application et toutes les 30 secondes ;
   - page ouverte depuis la mémoire du téléphone : bandeau avec l'heure de la dernière mise à jour. */
(function () {
  'use strict';
  var OB = window.ymOutbox;
  if (!OB || !window.indexedDB) return;
  var html = document.documentElement;
  var uid = document.body.getAttribute('data-uid') || '';
  var compact = window.matchMedia('(max-width: 991.98px)');
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var hm = function (iso) { var d = new Date(iso); return d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' }) + ' à ' + d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }); };
  var toast = function (t, m, l, k) { if (window.showToast) window.showToast(t, m, l, k); };

  /* ---------- Page servie depuis la mémoire du téléphone ---------- */
  var cached = document.querySelector('meta[name="ym-cached"]');
  if (cached) {
    html.classList.add('is-cached');
    var when = hm(cached.getAttribute('content'));
    var bar = document.createElement('div');
    bar.className = 'ym-cached-bar';
    bar.innerHTML = '<i class="bi bi-cloud-slash"></i><span>Hors ligne : page enregistrée le ' + esc(when) + '. Vos actions partiront au retour du réseau.</span>';
    var main = document.querySelector('main.app-content');
    if (main) main.insertBefore(bar, main.firstChild);
    document.querySelectorAll('[data-cached-label]').forEach(function (el) { el.hidden = false; el.textContent = ' · hors ligne, données du ' + when; });
  }

  /* ---------- Pastille d'état ---------- */
  var pill = document.createElement('button');
  pill.type = 'button'; pill.className = 'ym-net'; pill.hidden = true;
  pill.setAttribute('aria-live', 'polite');
  document.body.appendChild(pill);
  var lastCount = 0;
  var refreshPill = function () {
    OB.list().then(function (ops) {
      var mine = ops.filter(function (o) { return String(o.uid) === String(uid); });
      var n = mine.length, off = navigator.onLine === false;
      lastCount = n;
      pill.hidden = !n && !off;
      pill.className = 'ym-net' + (off ? ' off' : '') + (n ? ' wait' : '');
      pill.innerHTML = off
        ? '<i class="bi bi-wifi-off"></i>Hors ligne' + (n ? ' · ' + n + ' en attente' : '')
        : '<i class="bi bi-cloud-arrow-up"></i>' + n + ' action' + (n > 1 ? 's' : '') + ' à envoyer';
      markQueued(mine);
    }).catch(function () {});
  };
  // Cartes de bons dont une action attend le réseau
  var markQueued = function (ops) {
    document.querySelectorAll('[data-queued]').forEach(function (el) { el.removeAttribute('data-queued'); });
    ops.forEach(function (o) {
      if (!o.ref) return;
      var el = document.getElementById(o.ref);
      if (el) el.setAttribute('data-queued', o.label);
    });
  };

  /* ---------- Liste des actions (volet) ---------- */
  var sheet = null;
  var openSheet = function () {
    if (!sheet) {
      sheet = document.createElement('div');
      sheet.className = 'modal fade'; sheet.id = 'ymOutboxModal'; sheet.tabIndex = -1;
      sheet.innerHTML = '<div class="modal-dialog modal-dialog-centered modal-dialog-scrollable"><div class="modal-content">' +
        '<div class="modal-header"><h5 class="modal-title"><i class="bi bi-cloud-arrow-up me-2"></i>Actions hors ligne</h5><button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Fermer"></button></div>' +
        '<div class="modal-body" data-body></div>' +
        '<div class="modal-footer"><button type="button" class="btn btn-light" data-clear>Effacer l\'historique</button><button type="button" class="btn btn-primary" data-flush><i class="bi bi-arrow-repeat me-1"></i>Envoyer maintenant</button></div>' +
        '</div></div>';
      document.body.appendChild(sheet);
      sheet.addEventListener('click', function (e) {
        var rm = e.target.closest('[data-rm]');
        if (rm && confirm('Supprimer cette action ? Elle ne sera pas envoyée.')) { OB.remove(rm.getAttribute('data-rm')).then(fill); return; }
        if (e.target.closest('[data-flush]')) { flushNow(true); return; }
        if (e.target.closest('[data-clear]')) OB.clearLog().then(fill);
      });
    }
    fill();
    bootstrap.Modal.getOrCreateInstance(sheet).show();
  };
  var fill = function () {
    if (!sheet) return;
    Promise.all([OB.list(), OB.log()]).then(function (r) {
      var ops = r[0].filter(function (o) { return String(o.uid) === String(uid); }), log = r[1];
      var h = '<div class="ym-ob-state">' + (navigator.onLine === false ? '<i class="bi bi-wifi-off text-danger"></i> Pas de réseau. Les actions partiront automatiquement au retour de la connexion.' : '<i class="bi bi-wifi text-success"></i> Réseau disponible.') + '</div>';
      h += '<h6 class="ym-ob-h">En attente d\'envoi (' + ops.length + ')</h6>';
      h += ops.length ? '<ul class="ym-ob-list">' + ops.map(function (o) {
        return '<li><i class="bi bi-hourglass-split text-warning"></i><div><b>' + esc(o.label) + '</b><small>Saisi le ' + hm(o.at) + (o.tries ? ' · ' + o.tries + ' essai(s)' : '') + '</small></div><button type="button" class="btn btn-sm btn-light" data-rm="' + esc(o.id) + '" aria-label="Supprimer"><i class="bi bi-trash"></i></button></li>';
      }).join('') + '</ul>' : '<p class="text-muted small">Rien en attente.</p>';
      if (log.length) {
        h += '<h6 class="ym-ob-h">Derniers envois</h6><ul class="ym-ob-list">' + log.map(function (e) {
          return '<li class="' + (e.ok ? '' : 'ko') + '"><i class="bi ' + (e.ok ? 'bi-check-circle-fill text-success' : 'bi-x-octagon-fill text-danger') + '"></i><div><b>' + esc(e.label) + '</b><small>' + esc(e.message || (e.ok ? 'Enregistré.' : 'Refusé.')) + '</small><small>Saisi le ' + hm(e.at) + ', envoyé le ' + hm(e.sent) + '</small>' +
            (e.recu ? '<a class="btn btn-sm btn-light mt-1" href="' + esc(e.recu) + '?print=1" target="_blank"><i class="bi bi-printer me-1"></i>Imprimer le reçu</a>' : '') + '</div></li>';
        }).join('') + '</ul>';
      }
      sheet.querySelector('[data-body]').innerHTML = h;
    });
  };
  pill.addEventListener('click', openSheet);
  window.ymOutboxPanel = openSheet;

  /* ---------- Envoi de la file ---------- */
  var flushNow = function (manual) {
    if (!uid) return;
    if (navigator.onLine === false) { if (manual) toast('Pas de réseau', 'Les actions partiront dès le retour de la connexion.', null, 'info'); return; }
    OB.flush(uid).then(function (r) {
      if (r.sent || r.refused) {
        var msg = r.sent + ' action' + (r.sent > 1 ? 's' : '') + ' envoyée' + (r.sent > 1 ? 's' : '') + (r.refused ? ', ' + r.refused + ' refusée' + (r.refused > 1 ? 's' : '') + ' (voir le détail)' : '') + '.';
        toast(r.refused ? 'Actions hors ligne : à vérifier' : 'Actions hors ligne envoyées', msg, null, r.refused ? 'err' : 'ok');
        if (window.ymLiveRefresh && !cached) window.ymLiveRefresh(false); else if (cached) setTimeout(function () { location.reload(); }, 800);
      }
      if (r.auth) toast('Reconnectez-vous', 'Votre session a expiré : les actions en attente partiront après la connexion.', '/login', 'err');
      else if (manual && !r.sent && !r.refused && r.left) toast('Toujours en attente', 'Le serveur ne répond pas encore. Nouvel essai dans un instant.', null, 'info');
      refreshPill(); fill();
    }).catch(function () {});
  };
  OB.on(function () { refreshPill(); fill(); });
  window.addEventListener('online', function () { refreshPill(); setTimeout(flushNow, 800); });
  window.addEventListener('offline', refreshPill);
  document.addEventListener('visibilitychange', function () { if (!document.hidden && lastCount) flushNow(); });
  setInterval(function () { if (lastCount && navigator.onLine !== false) flushNow(); }, 30000);
  refreshPill();
  setTimeout(flushNow, 1500);
  if (navigator.serviceWorker) navigator.serviceWorker.addEventListener('message', function (e) { if (e.data && e.data.type === 'outbox') { refreshPill(); fill(); } });

  /* ---------- Formulaires data-offline ---------- */
  var entries = function (form, submitter) {
    var out = [];
    var fd = new FormData(form);
    if (submitter && submitter.name) fd.append(submitter.name, submitter.value);
    fd.forEach(function (v, k) {
      if (typeof v === 'object' && v) { if (v.size) out.push([k, v, v.name]); }
      else out.push([k, v]);
    });
    return out;
  };
  document.addEventListener('submit', function (e) {
    var form = e.target;
    if (!form.hasAttribute || !form.hasAttribute('data-offline') || e.defaultPrevented) return;
    if (!compact.matches && navigator.onLine !== false) return; // ordinateur connecté : envoi classique
    e.preventDefault();
    if (form.__ymBusy) return;
    if (form.hasAttribute('data-offline-stamp')) {
      var st = form.querySelector('input[name="saisi_at"]');
      if (!st) { st = document.createElement('input'); st.type = 'hidden'; st.name = 'saisi_at'; form.appendChild(st); }
      st.value = new Date().toISOString();
    }
    var btn = e.submitter || form.querySelector('[type=submit], button:not([type])');
    var label = form.getAttribute('data-offline') || 'Action';
    // libellé lisible dans la liste des actions : sens, montant, libellé
    var fSens = form.querySelector('[name=sens]'), fMt = form.querySelector('[name=montant]'), fLib = form.querySelector('[name=libelle]');
    if (fSens && fSens.value) label = (fSens.value === 'SORTIE' ? 'Sortie' : 'Entrée') + ' de caisse';
    if (fMt && fMt.value) label += ' · ' + fMt.value + ' F';
    if (fLib && fLib.value.trim()) label += ' · ' + fLib.value.trim().slice(0, 60);
    form.__ymBusy = true; if (btn) btn.disabled = true;
    OB.send({ url: form.getAttribute('action') || location.pathname, method: 'POST', form: entries(form, e.submitter), label: label, ref: form.getAttribute('data-offline-ref') })
      .then(function (r) {
        var modal = form.closest('.modal');
        if (r.queued) {
          if (modal && window.bootstrap) bootstrap.Modal.getOrCreateInstance(modal).hide();
          form.reset();
          toast('Gardé sur le téléphone', r.auth ? 'Session expirée : reconnectez-vous, l\'action partira ensuite.' : 'Pas de réseau : « ' + label + ' » sera envoyé dès le retour de la connexion.', null, 'info');
          return;
        }
        if (r.ok === false) { toast('Action refusée', r.message || 'Erreur', null, 'err'); return; }
        if (modal && window.bootstrap) bootstrap.Modal.getOrCreateInstance(modal).hide();
        try { sessionStorage.setItem('ym-after-sync', JSON.stringify({ t: 'C\'est fait', m: r.message || 'Enregistré.' })); } catch (err) {}
        if (r.redirect && r.redirect !== location.pathname + location.search) location.href = r.redirect; else location.reload();
      })
      .catch(function () { toast('Erreur', 'L\'action n\'a pas pu être enregistrée.', null, 'err'); })
      .then(function () { form.__ymBusy = false; if (btn) btn.disabled = false; });
  });
  // Message de l'action envoyée juste avant le rechargement de la page
  try {
    var after = sessionStorage.getItem('ym-after-sync');
    if (after) { sessionStorage.removeItem('ym-after-sync'); after = JSON.parse(after); setTimeout(function () { toast(after.t, after.m, null, 'ok'); }, 200); }
  } catch (e) {}

  /* ---------- Déconnexion : on vide les pages gardées sur le téléphone ---------- */
  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a[href="/logout"]');
    if (!a) return;
    if (lastCount && !confirm(lastCount + ' action(s) ne sont pas encore envoyées. Elles partiront à votre prochaine connexion sur ce téléphone. Se déconnecter quand même ?')) { e.preventDefault(); return; }
    if (navigator.serviceWorker && navigator.serviceWorker.controller) navigator.serviceWorker.controller.postMessage({ type: 'logout' });
  });
})();
