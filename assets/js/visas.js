/* YM-TRANSIT · visas en un geste sur téléphone.
   Sur la liste des bons : glisser une carte vers la droite = viser (avec « Annuler » pendant 6 secondes),
   vers la gauche = rejeter (un volet demande le type de rejet et le motif).
   Seules les cartes qui attendent votre visa (data-swipe-visa) ou que vous pouvez rejeter (data-swipe-reject) bougent.
   Sur ordinateur, rien ne change. */
(function () {
  'use strict';
  if (window.__ymVisas) return; window.__ymVisas = true;
  var phone = window.matchMedia('(max-width: 767.98px)');
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };

  /* ---------- Volet de rejet ---------- */
  var sheet = null, resolver = null;
  window.ymRejectSheet = function (num, type) {
    if (!window.bootstrap) return Promise.resolve(null);
    if (!sheet) {
      sheet = document.createElement('div');
      sheet.className = 'modal fade'; sheet.id = 'ymRejectSheet'; sheet.tabIndex = -1;
      sheet.innerHTML = '<div class="modal-dialog modal-dialog-centered"><form class="modal-content">' +
        '<div class="modal-header"><h5 class="modal-title">Rejeter le bon <span data-num></span></h5><button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Fermer"></button></div>' +
        '<div class="modal-body">' +
        '<div class="ym-rj-types">' +
        '<label><input type="radio" name="rj_type" value="MODIFICATION"><span><i class="bi bi-pencil text-warning"></i><b>Pour modification</b><small>Le demandeur corrige et renvoie ; les visas repartent de zéro.</small></span></label>' +
        '<label><input type="radio" name="rj_type" value="DEFINITIF"><span><i class="bi bi-x-octagon text-danger"></i><b>Définitif</b><small>Le bon est clos.</small></span></label>' +
        '</div>' +
        '<label class="form-label mt-3">Motif <span class="text-danger">*</span></label>' +
        '<textarea class="form-control" name="motif" rows="3" maxlength="500" required placeholder="Ce qu\'il faut corriger, ou la raison du rejet"></textarea>' +
        '<div class="ym-rj-quick" data-quick></div>' +
        '</div>' +
        '<div class="modal-footer"><button type="button" class="btn btn-light" data-bs-dismiss="modal">Annuler</button><button type="submit" class="btn btn-danger"><i class="bi bi-x-lg me-1"></i>Rejeter</button></div>' +
        '</form></div>';
      document.body.appendChild(sheet);
      var quick = ['Montant à revoir', 'Justificatif manquant', 'Pas prioritaire', 'Doublon'];
      sheet.querySelector('[data-quick]').innerHTML = quick.map(function (q) { return '<button type="button" class="btn btn-sm btn-light">' + esc(q) + '</button>'; }).join('');
      sheet.querySelector('[data-quick]').addEventListener('click', function (e) {
        var b = e.target.closest('button'); if (!b) return;
        var t = sheet.querySelector('textarea'); t.value = (t.value ? t.value.replace(/\s*$/, '. ') : '') + b.textContent; t.focus();
      });
      sheet.querySelector('form').addEventListener('submit', function (e) {
        e.preventDefault();
        var f = e.target, type = (f.querySelector('input[name=rj_type]:checked') || {}).value, motif = f.motif.value.trim();
        if (!type) { window.showToast && showToast('Type de rejet', 'Choisissez « pour modification » ou « définitif ».', null, 'err'); return; }
        if (!motif) { f.motif.focus(); return; }
        var r = resolver; resolver = null;
        bootstrap.Modal.getOrCreateInstance(sheet).hide();
        if (r) r({ type: type, motif: motif });
      });
      sheet.addEventListener('hidden.bs.modal', function () { if (resolver) { var r = resolver; resolver = null; r(null); } });
    }
    sheet.querySelector('[data-num]').textContent = num || '';
    sheet.querySelector('textarea').value = '';
    sheet.querySelectorAll('input[name=rj_type]').forEach(function (i) { i.checked = i.value === type; });
    return new Promise(function (resolve) {
      resolver = resolve;
      bootstrap.Modal.getOrCreateInstance(sheet).show();
    });
  };

  /* ---------- Annuler un visa juste posé ---------- */
  var snack = null, snackTimer = null;
  var undoSnack = function (text, onUndo) {
    if (snack) snack.remove();
    snack = document.createElement('div');
    snack.className = 'ym-snack';
    snack.innerHTML = '<i class="bi bi-check-circle-fill"></i><span>' + esc(text) + '</span><button type="button">Annuler</button>';
    document.body.appendChild(snack);
    var s = snack;
    s.querySelector('button').addEventListener('click', function () { clearTimeout(snackTimer); s.remove(); onUndo(); });
    clearTimeout(snackTimer);
    snackTimer = setTimeout(function () { s.classList.add('out'); setTimeout(function () { s.remove(); }, 250); }, 6000);
  };

  /* ---------- Glisser ---------- */
  var card = null, sx = 0, sy = 0, dx = 0, mode = null, w = 0;
  var TH = 0.32; // part de la largeur à dépasser
  var canVisa = function (c) { return c.hasAttribute('data-swipe-visa') && !c.hasAttribute('data-queued'); };
  var canReject = function (c) { return c.hasAttribute('data-swipe-reject') && !c.hasAttribute('data-queued'); };

  var reset = function (c, animate) {
    if (!c) return;
    c.style.transition = animate ? 'transform .22s ease' : '';
    c.style.transform = '';
    c.classList.remove('sw-right', 'sw-left', 'sw-armed', 'sw-moving');
    setTimeout(function () { c.style.transition = ''; }, 240);
  };

  document.addEventListener('touchstart', function (e) {
    if (!phone.matches || e.touches.length !== 1) return;
    var c = e.target.closest && e.target.closest('.visa-card');
    if (!c || (!canVisa(c) && !canReject(c))) return;
    if (e.target.closest('a, button, input, textarea, select, label, .dropdown-menu, .vc-quick')) return;
    card = c; sx = e.touches[0].clientX; sy = e.touches[0].clientY; dx = 0; mode = null; w = c.offsetWidth;
  }, { passive: true });

  document.addEventListener('touchmove', function (e) {
    if (!card) return;
    var t = e.touches[0], mx = t.clientX - sx, my = t.clientY - sy;
    if (!mode) {
      if (Math.abs(mx) < 10 && Math.abs(my) < 10) return;
      mode = Math.abs(mx) > Math.abs(my) * 1.3 ? 'h' : 'v';
      if (mode === 'v') { card = null; return; }
    }
    if ((mx > 0 && !canVisa(card)) || (mx < 0 && !canReject(card))) mx = mx / 5; // résistance : geste non permis
    dx = mx;
    if (e.cancelable) e.preventDefault();
    card.classList.add('sw-moving');
    card.classList.toggle('sw-right', dx > 0);
    card.classList.toggle('sw-left', dx < 0);
    card.classList.toggle('sw-armed', Math.abs(dx) > w * TH && (dx > 0 ? canVisa(card) : canReject(card)));
    card.style.transform = 'translateX(' + dx + 'px)';
  }, { passive: false });

  document.addEventListener('touchend', function () {
    if (!card) return;
    var c = card; card = null;
    if (mode !== 'h') return;
    var armed = c.classList.contains('sw-armed'), right = dx > 0;
    if (!armed) { reset(c, true); return; }
    if (navigator.vibrate) try { navigator.vibrate(15); } catch (e) {}
    var id = c.getAttribute('data-bon'), num = c.getAttribute('data-num');
    if (right) {
      var key = c.getAttribute('data-swipe-visa');
      c.style.transition = 'transform .2s ease'; c.style.transform = 'translateX(' + w + 'px)';
      window.ymBonAction('tick', { id: id, num: num, key: key, set: 1, silent: true }).then(function (d) {
        if (!d || d.ok === false) { reset(c, true); return; }
        if (d.queued) { reset(c, true); return; }
        undoSnack('Bon ' + num + ' visé', function () {
          window.ymBonAction('tick', { id: id, num: num, key: key, set: 0, silent: true }).then(function (d) { if (d && d.ok !== false && !d.queued) window.showToast && showToast('Visa retiré', 'Le bon ' + num + ' attend de nouveau votre visa.', null, 'info'); });
        });
      });
    } else {
      reset(c, true);
      window.ymBonAction('reject', { id: id, num: num, type: null });
    }
  });
  document.addEventListener('touchcancel', function () { if (card) reset(card, true); card = null; });

  /* ---------- Conseil, la première fois ---------- */
  var hint = function () {
    if (!phone.matches) return;
    try { if (localStorage.getItem('ym-swipe-hint')) return; } catch (e) { return; }
    var first = document.querySelector('.visa-card[data-swipe-visa]');
    if (!first) return;
    var tip = document.createElement('div');
    tip.className = 'ym-swipe-tip';
    tip.innerHTML = '<span><i class="bi bi-arrow-right"></i>Glissez vers la droite pour viser</span><span><i class="bi bi-arrow-left"></i>vers la gauche pour rejeter</span><button type="button" aria-label="Compris"><i class="bi bi-x-lg"></i></button>';
    first.parentNode.insertBefore(tip, first);
    tip.querySelector('button').addEventListener('click', function () { tip.remove(); try { localStorage.setItem('ym-swipe-hint', '1'); } catch (e) {} });
    first.classList.add('sw-demo');
    setTimeout(function () { first.classList.remove('sw-demo'); }, 1800);
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', hint); else hint();
})();
