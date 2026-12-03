/* YM-TRANSIT ERP · confort sur téléphone, tablette et ordinateur
   - les tableaux deviennent des cartes lisibles sur téléphone (libellé : valeur) ;
   - bouton retour dans la barre du haut (indispensable dans l'application installée) ;
   - recherche qui s'ouvre d'un appui sur la loupe ;
   - barre du bas masquée quand le clavier est ouvert ;
   - barre de chargement entre deux pages ;
   - glisser depuis le bord gauche pour ouvrir le menu, vers la gauche pour le fermer. */
(function () {
  'use strict';
  var html = document.documentElement;
  var phone = window.matchMedia('(max-width: 767.98px)');
  var compact = window.matchMedia('(max-width: 991.98px)');

  /* ---------------------------------------------------------------------
     1. Tableaux → cartes
     Chaque cellule reçoit le titre de sa colonne (data-label). Le CSS
     n'applique la mise en carte que sous 768 px : sur ordinateur, rien ne change.
     Pour garder un tableau tel quel : <table data-keep-table>.
     --------------------------------------------------------------------- */
  var txt = function (el) { return (el.textContent || '').replace(/\s+/g, ' ').trim(); };
  var hasControl = function (td) { return !!td.querySelector('input:not([type=hidden]):not([type=checkbox]):not([type=radio]), select, textarea'); };
  var isActions = function (label, td) {
    if (/^(actions?|op[ée]rations?|outils|g[ée]rer)$/i.test(label)) return true;
    if (label) return false;
    // colonne sans titre : boutons seulement ?
    var clone = td.cloneNode(true);
    clone.querySelectorAll('button, .btn, a, form, i, .dropdown-menu').forEach(function (n) { n.remove(); });
    return !txt(clone) && !!td.querySelector('button, .btn, a');
  };

  // Une courte référence (CLI-3, #12, N°…) en première colonne : la carte prend la colonne suivante pour titre
  var isRef = function (td, label) {
    var t = txt(td);
    if (!t || t.length > 16 || td.querySelector('a, strong, b, .fw-bold, .fw-semibold')) return false;
    return /^(id|n°|no|num(éro)?|#|réf\.?|ref)$/i.test(label) || /^[A-Z#]{0,6}[-\s]?\d[\d-]*$/.test(t) || td.classList.contains('font-monospace');
  };

  var headerLabels = function (table) {
    var head = table.tHead;
    if (!head || !head.rows.length) return null;
    var row = head.rows[head.rows.length - 1];
    var labels = [];
    Array.prototype.forEach.call(row.cells, function (th) {
      var span = th.colSpan || 1;
      var l = th.getAttribute('data-label') || th.getAttribute('aria-label') || th.title || txt(th);
      for (var i = 0; i < span; i++) labels.push(l);
    });
    return labels;
  };

  var labelRow = function (tr, labels) {
    if (tr.getAttribute('data-cards-done') === String(labels.length)) return;
    var col = 0, first = true;
    Array.prototype.forEach.call(tr.cells, function (td) {
      var span = td.colSpan || 1;
      if (span > 1 && span >= labels.length - 1) { col += span; return; } // ligne pleine largeur
      var label = labels[col] || '';
      if (!td.hasAttribute('data-label') && label) td.setAttribute('data-label', label);
      td.classList.remove('tc-title', 'tc-actions', 'tc-input', 'tc-empty', 'tc-ref');
      if (isActions(label, td)) td.classList.add('tc-actions');
      else if (hasControl(td)) td.classList.add('tc-input');
      else if (first && isRef(td, label) && tr.cells.length > 2) { td.classList.add('tc-ref'); col += span; return; }
      else if (first && !td.querySelector('input[type=checkbox]')) td.classList.add('tc-title');
      else if (!txt(td) && !td.querySelector('img, i, svg, input, .badge, canvas')) td.classList.add('tc-empty');
      if (!td.classList.contains('tc-actions') && !td.classList.contains('tc-empty')) first = false;
      col += span;
    });
    tr.setAttribute('data-cards-done', String(labels.length));
  };

  var cardify = function (table) {
    if (table.hasAttribute('data-keep-table') || table.closest('[data-keep-table], .ql-editor, .fc, .datepicker')) return;
    var labels = headerLabels(table);
    if (!labels || labels.length < 3) return;
    table.classList.add('tbl-cards');
    Array.prototype.forEach.call(table.tBodies, function (tb) {
      Array.prototype.forEach.call(tb.rows, function (tr) { labelRow(tr, labels); });
    });
    if (!table.__ymObs && window.MutationObserver) {
      table.__ymObs = new MutationObserver(function () {
        var l = headerLabels(table); if (!l) return;
        Array.prototype.forEach.call(table.tBodies, function (tb) {
          Array.prototype.forEach.call(tb.rows, function (tr) { if (!tr.hasAttribute('data-cards-done')) labelRow(tr, l); });
        });
      });
      Array.prototype.forEach.call(table.tBodies, function (tb) { table.__ymObs.observe(tb, { childList: true }); });
    }
  };
  var cardifyAll = function (root) {
    (root || document).querySelectorAll('.app-content table, .modal table').forEach(cardify);
  };
  window.ymCardify = cardifyAll; // pour les pages qui construisent un tableau après coup
  cardifyAll();
  if (window.MutationObserver) {
    var main = document.querySelector('.app-content');
    if (main) new MutationObserver(function (muts) {
      for (var i = 0; i < muts.length; i++) {
        for (var j = 0; j < muts[i].addedNodes.length; j++) {
          var n = muts[i].addedNodes[j];
          if (n.nodeType === 1 && (n.tagName === 'TABLE' || n.querySelector && n.querySelector('table'))) { cardifyAll(n.tagName === 'TABLE' ? n.parentNode : n); return; }
        }
      }
    }).observe(main, { childList: true, subtree: true });
  }

  /* ---------------------------------------------------------------------
     1 bis. Filtres de liste repliés sur téléphone
     Un formulaire de recherche (GET) de 3 champs ou plus se replie derrière
     un bouton « Filtres » ; le nombre de filtres actifs reste affiché.
     Pour le garder ouvert : <form data-keep-open>.
     --------------------------------------------------------------------- */
  var foldFilters = function () {
    document.querySelectorAll('.app-content form').forEach(function (f) {
      if ((f.getAttribute('method') || '').toLowerCase() !== 'get' || f.hasAttribute('data-keep-open') || f.closest('.modal, .dropdown-menu') || f.__ymFold) return;
      var fields = Array.prototype.filter.call(f.querySelectorAll('input, select'), function (el) {
        return !/^(hidden|submit|button|checkbox|radio)$/i.test(el.type || '');
      });
      if (fields.length < 3) return;
      f.__ymFold = true;
      var active = fields.filter(function (el) { return el.value && el.value !== '' && !(el.tagName === 'SELECT' && el.selectedIndex === 0); }).length;
      var btn = document.createElement('button');
      btn.type = 'button'; btn.className = 'flt-toggle d-md-none'; btn.setAttribute('aria-expanded', 'false');
      btn.innerHTML = '<span><i class="bi bi-funnel me-2"></i>Filtres et recherche</span>' + (active ? '<span class="flt-n">' + active + ' actif' + (active > 1 ? 's' : '') + '</span>' : '') + '<i class="bi bi-chevron-down"></i>';
      f.parentNode.insertBefore(btn, f);
      var apply = function () { f.classList.toggle('flt-collapsible', phone.matches); };
      apply(); phone.addEventListener && phone.addEventListener('change', apply);
      btn.addEventListener('click', function () {
        var open = f.classList.toggle('flt-open');
        btn.setAttribute('aria-expanded', open ? 'true' : 'false');
      });
    });
  };
  foldFilters();

  /* ---------------------------------------------------------------------
     2. Bouton retour (barre du haut, téléphone et tablette)
     --------------------------------------------------------------------- */
  var roots = ['/dashboard', '/mon-espace', '/dossiers', '/taches', '/clients', '/caisse', '/bons/visas', '/facturation', '/bons/provisoir/pending', '/demandes', '/comptes', '/depenses'];
  var p = location.pathname.replace(/\/$/, '') || '/';
  var backBtn = document.getElementById('topBackBtn');
  if (backBtn && roots.indexOf(p) === -1 && p !== '/' && p !== '/login') {
    html.classList.add('has-back');
    backBtn.addEventListener('click', function () {
      var sameOrigin = document.referrer && document.referrer.indexOf(location.origin) === 0;
      if (sameOrigin && history.length > 1) { history.back(); return; }
      // sinon : le dernier lien du fil d'Ariane, ou la page parente
      var crumbs = document.querySelectorAll('.app-content .breadcrumb a');
      if (crumbs.length) { location.href = crumbs[crumbs.length - 1].href; return; }
      var parent = p.split('/').slice(0, -1).join('/');
      location.href = parent || '/dashboard';
    });
  }

  /* ---------------------------------------------------------------------
     3. Recherche : appui sur la loupe → champ sur toute la barre
     --------------------------------------------------------------------- */
  var search = document.getElementById('topSearch');
  var sInput = document.getElementById('globalSearch');
  if (search && sInput) {
    var closeBtn = document.createElement('button');
    closeBtn.type = 'button'; closeBtn.className = 'ts-close'; closeBtn.setAttribute('aria-label', 'Fermer la recherche');
    closeBtn.innerHTML = '<i class="bi bi-x-lg"></i>';
    search.appendChild(closeBtn);
    var openSearch = function () { html.classList.add('search-open'); setTimeout(function () { sInput.focus(); }, 30); };
    var closeSearch = function () { html.classList.remove('search-open'); sInput.blur(); };
    search.addEventListener('click', function (e) {
      if (!phone.matches || html.classList.contains('search-open')) return;
      e.preventDefault(); openSearch();
    });
    closeBtn.addEventListener('click', function (e) { e.stopPropagation(); sInput.value = ''; sInput.dispatchEvent(new Event('input')); closeSearch(); });
    document.addEventListener('click', function (e) { if (html.classList.contains('search-open') && !search.contains(e.target)) closeSearch(); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeSearch(); });
  }

  /* ---------------------------------------------------------------------
     4. Clavier ouvert : on masque la barre du bas
     --------------------------------------------------------------------- */
  var isField = function (el) {
    return el && (el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable ||
      (el.tagName === 'INPUT' && !/^(checkbox|radio|button|submit|reset|file|range|color|hidden)$/i.test(el.type)));
  };
  document.addEventListener('focusin', function (e) { if (compact.matches && isField(e.target)) html.classList.add('kb-open'); });
  document.addEventListener('focusout', function () {
    setTimeout(function () { if (!isField(document.activeElement)) html.classList.remove('kb-open'); }, 80);
  });
  // Le champ actif reste visible au-dessus du clavier
  if (window.visualViewport) {
    window.visualViewport.addEventListener('resize', function () {
      var a = document.activeElement;
      if (compact.matches && isField(a) && a.scrollIntoView) setTimeout(function () { a.scrollIntoView({ block: 'center', behavior: 'smooth' }); }, 60);
    });
  }

  /* ---------------------------------------------------------------------
     5. Barre de chargement entre deux pages
     --------------------------------------------------------------------- */
  var bar = document.createElement('div'); bar.className = 'nav-progress'; document.body.appendChild(bar);
  var startNav = function () { html.classList.add('is-navigating'); };
  var stopNav = function () { html.classList.remove('is-navigating'); };
  document.addEventListener('click', function (e) {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    var a = e.target.closest && e.target.closest('a[href]');
    if (!a || a.target === '_blank' || a.hasAttribute('download') || a.hasAttribute('data-bs-toggle')) return;
    var href = a.getAttribute('href');
    if (!href || href.charAt(0) === '#' || /^(javascript|mailto|tel|sms|whatsapp):/i.test(href)) return;
    if (a.origin !== location.origin) return;
    if (a.pathname === location.pathname && a.search === location.search && a.hash) return;
    if (/\.(pdf|xlsx?|csv|zip|docx?)$|\/(pdf|export|download|recu)(\/|$)/i.test(a.pathname)) return;
    startNav();
  });
  document.addEventListener('submit', function (e) {
    var f = e.target;
    setTimeout(function () { if (!e.defaultPrevented && !f.target && !/pdf|export/i.test(f.action || '')) startNav(); }, 0);
  });
  window.addEventListener('pageshow', stopNav);
  setTimeout(stopNav, 12000);

  /* ---------------------------------------------------------------------
     6. Menu latéral : glisser du doigt
     --------------------------------------------------------------------- */
  var sx = null, sy = null, fromEdge = false;
  document.addEventListener('touchstart', function (e) {
    if (!compact.matches || e.touches.length !== 1) return;
    sx = e.touches[0].clientX; sy = e.touches[0].clientY;
    fromEdge = sx < 22 && !html.classList.contains('side-open');
  }, { passive: true });
  document.addEventListener('touchend', function (e) {
    if (sx === null) return;
    var t = e.changedTouches[0], dx = t.clientX - sx, dy = Math.abs(t.clientY - sy);
    if (fromEdge && dx > 60 && dy < 50) html.classList.add('side-open');
    else if (html.classList.contains('side-open') && dx < -60 && dy < 50) html.classList.remove('side-open');
    sx = sy = null; fromEdge = false;
  }, { passive: true });
  // Un lien du menu choisi : on referme le tiroir tout de suite
  document.querySelectorAll('.app-sidebar a.side-link:not(.locked)').forEach(function (a) {
    a.addEventListener('click', function () { if (compact.matches) html.classList.remove('side-open'); });
  });

  /* ---------------------------------------------------------------------
     7. Fenêtres : le bouton « retour » du téléphone ferme la fenêtre ouverte
     --------------------------------------------------------------------- */
  if (window.bootstrap && compact.matches) {
    document.addEventListener('shown.bs.modal', function (e) {
      if (history.state && history.state.ymModal) return;
      history.pushState({ ymModal: e.target.id || 1 }, '');
      e.target.__ymPushed = true;
    });
    document.addEventListener('hidden.bs.modal', function (e) {
      if (e.target.__ymPushed) { e.target.__ymPushed = false; if (history.state && history.state.ymModal) history.back(); }
    });
    window.addEventListener('popstate', function () {
      var open = document.querySelector('.modal.show');
      if (open) { open.__ymPushed = false; bootstrap.Modal.getOrCreateInstance(open).hide(); }
      else if (html.classList.contains('side-open')) html.classList.remove('side-open');
    });
  }
})();
