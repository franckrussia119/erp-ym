/* YM-TRANSIT · photos prises avec le téléphone (reçus, pièces de dossier).
   - ymCamera.compress(fichier) : photo réduite (2000 px, JPEG) pour un envoi rapide sur un réseau faible ;
   - ymCamera.toPdf([photos])   : plusieurs photos d'une même pièce réunies en un PDF (une page par photo) ;
   - sur téléphone et tablette, chaque champ « fichier » qui accepte les images reçoit un bouton
     « Photographier » : l'appareil photo s'ouvre, la photo est réduite puis mise dans le champ.
     Un champ qui n'attend qu'un fichier accepte plusieurs pages : elles deviennent un seul PDF.
   Sur ordinateur, rien ne change. Pour exclure un champ : data-no-camera. */
(function () {
  'use strict';
  var MAX = 2000, QUALITY = 0.8;

  var loadImage = function (blob) {
    if (window.createImageBitmap) {
      return createImageBitmap(blob, { imageOrientation: 'from-image' }).catch(function () { return createImageBitmap(blob); }).catch(function () { return viaImg(blob); });
    }
    return viaImg(blob);
  };
  var viaImg = function (blob) {
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(blob), img = new Image();
      img.onload = function () { URL.revokeObjectURL(url); resolve(img); };
      img.onerror = function () { URL.revokeObjectURL(url); reject(new Error('Image illisible')); };
      img.src = url;
    });
  };

  function compress(file) {
    if (!file || !/^image\//.test(file.type) || /gif|svg/.test(file.type)) return Promise.resolve(file);
    return loadImage(file).then(function (img) {
      var w = img.width, h = img.height, k = Math.min(1, MAX / Math.max(w, h));
      if (k === 1 && file.size < 700 * 1024 && /jpe?g/.test(file.type)) return file;
      var c = document.createElement('canvas');
      c.width = Math.round(w * k); c.height = Math.round(h * k);
      var ctx = c.getContext('2d');
      ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
      ctx.drawImage(img, 0, 0, c.width, c.height);
      if (img.close) img.close();
      return new Promise(function (resolve) {
        c.toBlob(function (b) { resolve(b && b.size < file.size ? b : file); }, 'image/jpeg', QUALITY);
      });
    }).catch(function () { return file; });
  }

  // JPEG (au besoin converti) + dimensions
  function asJpeg(blob) {
    return loadImage(blob).then(function (img) {
      var w = img.width, h = img.height;
      if (/jpe?g/.test(blob.type)) { if (img.close) img.close(); return { blob: blob, w: w, h: h }; }
      var c = document.createElement('canvas'); c.width = w; c.height = h;
      var ctx = c.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, w, h); ctx.drawImage(img, 0, 0);
      if (img.close) img.close();
      return new Promise(function (resolve) { c.toBlob(function (b) { resolve({ blob: b, w: w, h: h }); }, 'image/jpeg', QUALITY); });
    });
  }

  // PDF minimal : une page A4 par photo, image centrée (DCTDecode, sans bibliothèque)
  function toPdf(blobs) {
    return Promise.all(blobs.map(asJpeg)).then(function (imgs) {
      return Promise.all(imgs.map(function (i) { return i.blob.arrayBuffer(); })).then(function (bufs) {
        var enc = function (s) { var a = new Uint8Array(s.length); for (var i = 0; i < s.length; i++) a[i] = s.charCodeAt(i) & 255; return a; };
        var parts = [], offsets = [], pos = 0;
        var push = function (p) { var b = typeof p === 'string' ? enc(p) : p; parts.push(b); pos += b.length; };
        var n = imgs.length, first = 3; // 1 catalogue, 2 pages, puis 3 objets par page
        push('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');
        var obj = function (id, str) { offsets[id] = pos; push(id + ' 0 obj\n' + str + '\nendobj\n'); };
        obj(1, '<< /Type /Catalog /Pages 2 0 R >>');
        var kids = []; for (var i = 0; i < n; i++) kids.push((first + i * 3) + ' 0 R');
        obj(2, '<< /Type /Pages /Kids [' + kids.join(' ') + '] /Count ' + n + ' >>');
        imgs.forEach(function (im, i) {
          var pid = first + i * 3, cid = pid + 1, iid = pid + 2;
          var landscape = im.w > im.h, PW = landscape ? 842 : 595, PH = landscape ? 595 : 842, M = 18;
          var k = Math.min((PW - 2 * M) / im.w, (PH - 2 * M) / im.h), dw = im.w * k, dh = im.h * k;
          var x = ((PW - dw) / 2).toFixed(2), y = ((PH - dh) / 2).toFixed(2);
          obj(pid, '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' + PW + ' ' + PH + '] /Resources << /XObject << /Im0 ' + iid + ' 0 R >> >> /Contents ' + cid + ' 0 R >>');
          var content = 'q ' + dw.toFixed(2) + ' 0 0 ' + dh.toFixed(2) + ' ' + x + ' ' + y + ' cm /Im0 Do Q';
          obj(cid, '<< /Length ' + content.length + ' >>\nstream\n' + content + '\nendstream');
          offsets[iid] = pos;
          var data = new Uint8Array(bufs[i]);
          push(iid + ' 0 obj\n<< /Type /XObject /Subtype /Image /Width ' + im.w + ' /Height ' + im.h + ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ' + data.length + ' >>\nstream\n');
          push(data);
          push('\nendstream\nendobj\n');
        });
        var total = first + n * 3, xref = pos;
        var x = 'xref\n0 ' + total + '\n0000000000 65535 f \n';
        for (var j = 1; j < total; j++) x += ('0000000000' + offsets[j]).slice(-10) + ' 00000 n \n';
        push(x + 'trailer\n<< /Size ' + total + ' /Root 1 0 R >>\nstartxref\n' + xref + '\n%%EOF');
        return new Blob(parts, { type: 'application/pdf' });
      });
    });
  }

  window.ymCamera = { compress: compress, toPdf: toPdf };

  /* ---------- Bouton « Photographier » sur les champs fichier (téléphone, tablette) ---------- */
  var touch = window.matchMedia('(pointer: coarse)');
  var canSet = (function () { try { return !!new DataTransfer(); } catch (e) { return false; } })();
  if (!touch.matches || !canSet) return;

  var acceptsImages = function (inp) { var a = (inp.getAttribute('accept') || '').toLowerCase(); return !a || /image|\.jpe?g|\.png/.test(a); };
  var acceptsPdf = function (inp) { var a = (inp.getAttribute('accept') || '').toLowerCase(); return !a || /pdf/.test(a); };
  var stamp = function () { return new Date().toISOString().slice(0, 16).replace(/[-:T]/g, ''); };

  var setFiles = function (inp, files) {
    var dt = new DataTransfer();
    files.forEach(function (f) { dt.items.add(f); });
    inp.__ymSetting = true;
    inp.files = dt.files;
    inp.dispatchEvent(new Event('change', { bubbles: true }));
    inp.__ymSetting = false;
  };

  var enhance = function (inp) {
    if (inp.__ymCam || inp.hidden || inp.type !== 'file' || inp.hasAttribute('data-no-camera') || inp.closest('[data-no-camera], .ph-form') || !acceptsImages(inp)) return;
    inp.__ymCam = true;
    var pages = []; // photos d'une même pièce (champ à un seul fichier)
    var wrap = document.createElement('div');
    wrap.className = 'ym-cam';
    wrap.innerHTML = '<label class="btn btn-sm btn-outline-primary"><i class="bi bi-camera-fill me-1"></i><span data-l>Photographier</span><input type="file" accept="image/*" capture="environment" hidden></label><span class="ym-cam-info" data-info></span><button type="button" class="btn btn-sm btn-link text-danger" data-clear hidden>Effacer</button>';
    inp.insertAdjacentElement('afterend', wrap);
    var cam = wrap.querySelector('input'), info = wrap.querySelector('[data-info]'), clear = wrap.querySelector('[data-clear]'), lbl = wrap.querySelector('[data-l]');
    var show = function () {
      var n = inp.files ? inp.files.length : 0;
      info.textContent = pages.length > 1 ? pages.length + ' pages → 1 PDF' : n ? (n > 1 ? n + ' fichiers' : (inp.files[0].name.length > 22 ? inp.files[0].name.slice(0, 20) + '…' : inp.files[0].name)) : '';
      clear.hidden = !n;
      lbl.textContent = (!inp.multiple && pages.length && acceptsPdf(inp)) ? 'Ajouter une page' : 'Photographier';
    };
    cam.addEventListener('change', function () {
      var f = cam.files && cam.files[0]; cam.value = '';
      if (!f) return;
      info.textContent = 'Préparation…';
      compress(f).then(function (b) {
        var photo = new File([b], 'photo-' + stamp() + '-' + (pages.length + 1) + '.jpg', { type: 'image/jpeg' });
        if (inp.multiple) { setFiles(inp, Array.prototype.slice.call(inp.files || []).concat([photo])); show(); return; }
        if (!acceptsPdf(inp)) { pages = [photo]; setFiles(inp, [photo]); show(); return; }
        pages.push(photo);
        if (pages.length === 1) { setFiles(inp, [photo]); show(); return; }
        return toPdf(pages).then(function (pdf) { setFiles(inp, [new File([pdf], 'scan-' + stamp() + '.pdf', { type: 'application/pdf' })]); show(); });
      }).catch(function () { info.textContent = 'Photo illisible, réessayez.'; });
    });
    clear.addEventListener('click', function () { pages = []; setFiles(inp, []); show(); });
    // Photo choisie dans la galerie par le champ d'origine : réduite avant l'envoi
    inp.addEventListener('change', function () {
      if (inp.__ymSetting) return;
      pages = [];
      var list = Array.prototype.slice.call(inp.files || []);
      if (!list.some(function (f) { return /^image\//.test(f.type) && f.size > 700 * 1024; })) { show(); return; }
      Promise.all(list.map(function (f) { return /^image\//.test(f.type) ? compress(f).then(function (b) { return b === f ? f : new File([b], f.name.replace(/\.\w+$/, '') + '.jpg', { type: 'image/jpeg' }); }) : f; }))
        .then(function (out) { setFiles(inp, out); show(); });
    });
    show();
  };
  var scan = function (root) { (root || document).querySelectorAll('input[type=file]').forEach(enhance); };
  scan();
  document.addEventListener('shown.bs.collapse', function (e) { scan(e.target); });
  document.addEventListener('shown.bs.modal', function (e) { scan(e.target); });
  document.addEventListener('ym:refreshed', function () { scan(); });
})();
