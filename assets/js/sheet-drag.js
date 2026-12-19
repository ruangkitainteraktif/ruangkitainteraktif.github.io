/* ── Bottom sheet mobile: gestur geser tinggi ala Google Maps ──
 *
 * Satu modul ini memiliki seluruh siklus hidup sheet di bawah 768px:
 * buka, tutup, minimalkan, kembalikan, PLUS geser tinggi dengan tiga
 * titik jepit (chip / tengah / penuh). Sebelumnya tiap sheet punya
 * salinan sendiri dari logika yang sama (delapan salinan minimize,
 * sembilan open, tiga salinan aria-label, tersebar di enam file).
 *
 * ── KENAPA TINGGI DISIMPAN DI CUSTOM PROPERTY, BUKAN INLINE height ──
 * Tinggi sheet memakai `height: var(--sheet-h, 50dvh)`. Nilai
 * `--sheet-h` sengaja DIHAPUS saat sheet berada di stop tengah supaya
 * aturan CSS `50dvh` yang berlaku. Alasannya `dvh` ikut menyusut
 * mengikuti bar URL browser: kalau tinggi dipatok px, sheet melompat
 * begitu bar URL menyusut saat user menggeser ke stop penuh.
 *
 * ── KONVENSI STATE (penting, jangan diubah tanpa membaca semua aturan CSS) ──
 *   tertutup   : kelas open MATI, kelas min MATI
 *   terbuka    : kelas open NYALA, kelas min MATI
 *   minimal    : kelas open NYALA, kelas min NYALA   <-- open sengaja dibiarkan
 *
 * Kelas open dibiarkan menyala pada stop minimal itu keputusan, bukan
 * kelalaian. Aturan seperti `.pa-panel.pa-min` di app.css TIDAK mendeklarasikan ulang
 * `visibility` maupun `transform`, jadi chip GeoFarm hilang total di desktop
 * kalau kelas `pa-open` ikut dimatikan. Aturan `#hotspot-sheet.sheet-minimized`
 * dan `#geopangan-sheet.sheet-minimized` punya masalah yang sama di mobile.
 * Aturan body-class yang menyembunyikan nav bawah juga memakai
 * `body.X-open:not(.X-minimized)`, yang hanya masuk akal kalau keduanya
 * bisa hidup bersamaan.
 *
 * Konsekuensinya `body.X-open` berarti "sheet terlihat", bukan "sheet
 * mengembang". Sembunyikan-nav tetap memakai penjaga `:not()` itu.
 */
(function () {
  'use strict';

  var BATAS_MOBILE = 768;
  var AMBANG_GESER = 6;      /* px; sebelum ini masih dianggap tap */
  var SELISIH_TUTUP = 320;   /* ms; blkade click setelah drag selesai */

  var DAFTAR = {};           /* id -> konfigurasi */
  var URUT = [];             /* id terdaftar, untuk iterasi yang stabil */
  var geser = null;          /* state gestur yang sedang berjalan */
  var rafTinggi = 0;
  var yRaf = 0;
  var desktopResize = null;

  /* Resize sheet kanan dari tepi kirinya pada desktop. */
  var SELECTOR_SHEET_DESKTOP = '#catalog-popup-sheet,#hotspot-sheet,#geopangan-sheet,#transjakarta-sheet,#transjogja-sheet,#gunung-track-sheet,#wofiControlPanel,#geotools-sheet,#geodata-sheet,#geointel-sheet,#rtrw-legend-sheet,#attr-table-sheet,#ai-sheet,.dm-sidebar,.lg-sidebar,.al-sidebar,.pa-panel,.gpx-anim-map-overlay';
  document.addEventListener('pointerdown', function (e) {
    if (window.innerWidth <= BATAS_MOBILE || e.button !== 0) return;
    var handle = e.target.closest && e.target.closest('[data-sheet-resize="left"]');
    var sheet = handle ? handle.closest(SELECTOR_SHEET_DESKTOP) : (e.target.closest && e.target.closest(SELECTOR_SHEET_DESKTOP));
    if (!sheet) return;
    var rect = sheet.getBoundingClientRect();
    var panelKiri = false;
    var tepiResize = panelKiri ? rect.right - e.clientX : e.clientX - rect.left;
    if (!handle && (tepiResize < 0 || tepiResize > 12)) return;
    if (sheet.classList.contains('sheet-minimized') || sheet.classList.contains('gs-sheet-minimized') || sheet.classList.contains('geodata-sheet-minimized') || sheet.classList.contains('attr-table-sheet-minimized') || sheet.classList.contains('ais-sheet-minimized') || sheet.classList.contains('dm-sidebar-minimized') || sheet.classList.contains('lg-sidebar-minimized') || sheet.classList.contains('pa-min') || sheet.classList.contains('gpx-anim-minimized')) return;
    desktopResize = { sheet: sheet, captureTarget: handle ? e.target : sheet, pointerId: e.pointerId, x: e.clientX, width: rect.width, direction: panelKiri ? 1 : -1, panelKiri: panelKiri };
    sheet.classList.add('desktop-sheet-resizing');
    try { desktopResize.captureTarget.setPointerCapture(e.pointerId); } catch (_) {}
    e.preventDefault();
  });
  window.addEventListener('pointermove', function (e) {
    if (!desktopResize) return;
    var width = Math.max(240, Math.min(window.innerWidth * 0.5, desktopResize.width + (e.clientX - desktopResize.x) * desktopResize.direction));
    desktopResize.sheet.style.setProperty('--desktop-sheet-width', width + 'px');
    /* Lebar stylesheet dual-sheet memakai !important, jadi tulis ukuran
       aktual pada elemen agar pegangan resize tetap berpengaruh. */
    if (!desktopResize.sheet.classList.contains('gpx-anim-map-overlay')) {
      desktopResize.sheet.style.setProperty('width', width + 'px', 'important');
      desktopResize.sheet.style.setProperty('max-width', '50vw', 'important');
    }
    if (desktopResize.panelKiri) document.body.style.setProperty('--left-sheet-width', width + 'px');
    else document.body.style.setProperty('--desktop-sheet-width', width + 'px');
  });
  function selesaiResizeDesktop(e) {
    if (!desktopResize) return;
    var resizeSelesai = desktopResize;
    resizeSelesai.sheet.classList.remove('desktop-sheet-resizing');
    desktopResize = null;
    try { if (e && resizeSelesai.captureTarget.releasePointerCapture) resizeSelesai.captureTarget.releasePointerCapture(resizeSelesai.pointerId); } catch (_) {}
    sinkronkanLebarSheetKiri();
    sinkronkanPeta();
  }
  window.addEventListener('pointerup', selesaiResizeDesktop);
  window.addEventListener('pointercancel', selesaiResizeDesktop);

  /* ── util ── */
  function elDari(cfg) {
    return typeof cfg.el === 'string' ? document.getElementById(cfg.el) : cfg.el;
  }

  function di(cfg, nama) {
    var e = elDari(cfg);
    if (!e || !nama) return null;
    return e.querySelector ? e.querySelector(nama) : null;
  }

  /*Zona geser: header sheet. Handle di dalamnya ikut tercakup karena
    event naik dari anak ke header, jadi cukup satu listener. Kalau sheet
    tidak punya header, pakai elemen sheet-nya sendiri. */
  function zona(cfg) {
    return di(cfg, cfg.header) || elDari(cfg);
  }

  function mobile() {
    return window.innerWidth <= BATAS_MOBILE;
  }

  /* Route every layer's automatic fit through the visible map area. Many
     independent layer modules call Leaflet fitBounds/flyToBounds directly;
     patch the shared prototype so those calls also account for open sheets. */
  function pasangPusatNavigasiLeaflet() {
    if (!window.L || !window.L.Map || !window.L.Map.prototype || window.L.Map.prototype.__sheetVisibleFit) return;
    var proto = window.L.Map.prototype;
    ['fitBounds', 'flyToBounds'].forEach(function (method) {
      var original = proto[method];
      if (typeof original !== 'function') return;
      proto[method] = function (bounds, options) {
        if (document.body.classList.contains('sheet-terbuka') && !mobile()) {
          var fitOptions = Object.assign({}, options || {});
          var widths = lebarSheetSisi();
          var topLeft = fitOptions.paddingTopLeft || [0, 0];
          var bottomRight = fitOptions.paddingBottomRight || [0, 0];
          var padding = fitOptions.padding;
          var padX = Array.isArray(padding) ? (padding[0] || 0) : (padding || 0);
          var padY = Array.isArray(padding) ? (padding[1] || 0) : (padding || 0);
          fitOptions.paddingTopLeft = [widths.kiri + Math.max(topLeft[0] || 0, padX), Math.max(topLeft[1] || 0, padY)];
          fitOptions.paddingBottomRight = [widths.kanan + Math.max(bottomRight[0] || 0, padX), Math.max(bottomRight[1] || 0, padY)];
          delete fitOptions.padding;
          return original.call(this, bounds, fitOptions);
        }
        return original.call(this, bounds, options);
      };
    });
    proto.__sheetVisibleFit = true;
  }
  pasangPusatNavigasiLeaflet();

  function px(v) {
    var n = parseFloat(v);
    return isFinite(n) ? n : 0;
  }

  function tinggiSekarang(cfg) {
    var e = elDari(cfg);
    if (!e) return 0;
    return e.getBoundingClientRect().height;
  }

  /* ── state sheet ──
     Empat operasi ini adalah satu-satunya tempat yang boleh menyentuh
     kelas sheet. Semua tombol di enam file lain memanggilnya. */
  function kelas(cfg, nama, nyala) {
    var e = elDari(cfg);
    if (e && e.classList) e.classList.toggle(nama, !!nyala);
  }

  function setBody(cfg, nama, nyala) {
    if (document.body && document.body.classList) document.body.classList.toggle(nama, !!nyala);
  }

  function labelkan(cfg) {
    var b = di(cfg, cfg.minButton);
    if (!b) return;
    var min = cfg.labelMin || 'Minimalkan panel';
    var buka = cfg.labelOpen || 'Perluas panel';
    var minimized = isMinimized(cfg.id);
    var now = minimized ? buka : min;
    b.setAttribute('aria-label', now);
    b.setAttribute('aria-expanded', isOpen(cfg.id) && !minimized ? 'true' : 'false');
    b.title = now;
    if (cfg.id === 'geointel') {
      var iconPath = b.querySelector('svg path');
      if (iconPath) iconPath.setAttribute('d', minimized ? 'M5 12h14M12 5v14' : 'M5 12h14');
    }
  }

  function isOpen(id) {
    var cfg = DAFTAR[id];
    if (!cfg) return false;
    var e = elDari(cfg);
    return !!(e && e.classList && e.classList.contains(cfg.openClass));
  }

  function isMinimized(id) {
    var cfg = DAFTAR[id];
    if (!cfg) return false;
    var e = elDari(cfg);
    return !!(e && e.classList && e.classList.contains(cfg.minClass));
  }

  function sinkronkanLebarSheetKiri() {
    var widths = lebarSheetSisi();
    if (widths.kiri > 0) document.body.style.setProperty('--left-sheet-width', widths.kiri + 'px', 'important');
    else document.body.style.removeProperty('--left-sheet-width');
    if (widths.kanan > 0) document.body.style.setProperty('--right-sheet-width', widths.kanan + 'px', 'important');
    else document.body.style.removeProperty('--right-sheet-width');
  }

  /* Lepaskan semua stop non-default: `--sheet-h` dihapus supaya CSS
     `50dvh` yang berlaku lagi. */
  function keTengah(cfg) {
    var e = elDari(cfg);
    if (e && e.style) e.style.removeProperty('--sheet-h');
    cerminTinggiKeMap(e);
  }

  /* Tinggi sheet ikut dicermin ke elemen peta sebagai --map-h.
     Dua hal membuat ini perlu:
     1. @property --sheet-h punya inherits: false, jadi nilainya tidak
        menurun ke anak. #map adalah SAUDARA sheet, bukan anaknya, jadi
        dia hanya akan dapat initial-value 50dvh -- nilai yang diset di
        elemen sheet tidak akan pernah terbaca.
     2. Karena itu nilainya ditulis ulang ke #map dengan nama sendiri,
        supaya CSS bisa menghitung tinggi layar yang tidak tertutup sheet.

     Dicermin hanya setelah drag selesai (keTengah dan terapkanTinggi), bukan
     di onMove: saat jari masih bergerak, tinggi peta ikut bergerak tetapi
     map.invalidateSize() belum dipanggil, jadi tile akan meleset di
     tengah gerakan. Lebih baik petanya menyusul setelah sheet berhenti. */
  function cerminTinggiKeMap(eSheet) {
    var m = document.getElementById('map');
    if (!m) return;
    var h = eSheet ? eSheet.style.getPropertyValue('--sheet-h') : '';
    if (h) m.style.setProperty('--map-h', h);
    else m.style.removeProperty('--map-h');
  }

  /* Kedalaman chrome di atas peta: tepi bawah unified search atau quick
     layer bar, mana yang lebih rendah. Ini yang membuat polygon harus
     duduk di tengah PITA bebas -- antara chrome itu dan tepi atas sheet,
     bukan di tengah kotak peta.

     Digunakan untuk menambah tinggi peta sebesar C px. Titik tengah peta
     ada di (C + H - S) / 2, sama dengan titik tengah pita bebas; sisa C px
     di bawah kotak peta memang tertutup sheet, dan itu memang bipartisan:
     sheetnya yang opaque. Peta sengaja TIDAK digeser turun memakai
     margin-top, karena chrome-nya beranchor ke tepi atas peta -- kalau peta
     digeser, unified search ikut turun dan tidak lagi menempel di atas.

     Diukur dari DOM, bukan angka tetap, jadi kalau tinggi kotak search
     atau jumlah tombol quick layer berubah, semuanya ikut menyesuaikan. */
  function ukurChromeAtas() {
    var m = document.getElementById('map');
    if (!m) return;
    var dasar = m.getBoundingClientRect().top;
    var bawah = 0;
    var sels = ['.unified-search', '.quick-layer-bar'];
    for (var i = 0; i < sels.length; i++) {
      var el = document.querySelector(sels[i]);
      if (!el) continue;
      var r = el.getBoundingClientRect();
      if (r.height <= 0) continue;
      var d = r.bottom - dasar;
      if (d > bawah) bawah = d;
    }
    m.style.setProperty('--map-chrome', Math.round(bawah) + 'px');
  }

  function buka(id, opsi) {
    var cfg = DAFTAR[id];
    if (!cfg) return;
    var e = elDari(cfg);
    if (!e) return;

    /* Satu sheet mengembang pada semua ukuran layar. Sheet lain jadi chip
       supaya panel tidak menumpuk dan isi yang sedang dikerjakan tetap ada. */
    if (!(opsi && opsi.jaga)) {
      for (var i = 0; i < URUT.length; i++) {
        var lain = URUT[i];
        if (lain === id) continue;
        if (isOpen(lain) && !isMinimized(lain)) minimize(lain, { jaga: true });
      }
    }

    kelas(cfg, cfg.minClass, false);
    kelas(cfg, cfg.openClass, true);
    setBody(cfg, cfg.bodyMin, false);
    setBody(cfg, cfg.bodyOpen, true);
    keTengah(cfg);
    if (e.classList) {
      e.classList.add('sheet-draggable');
    }
    labelkan(cfg);
    if (cfg.onOpen) { try { cfg.onOpen(); } catch (err) { lapis(id, 'onOpen', err); } }
    sinkronkanLebarSheetKiri();
    sinkronkanPeta();
  }

  function close(id) {
    var cfg = DAFTAR[id];
    if (!cfg) return;
    var e = elDari(cfg);
    if (!e) return;
    kelas(cfg, cfg.openClass, false);
    kelas(cfg, cfg.minClass, false);
    setBody(cfg, cfg.bodyOpen, false);
    setBody(cfg, cfg.bodyMin, false);
    keTengah(cfg);
    if (e.classList) e.classList.remove('sheet-draggable', 'is-dragging');
    geser = null;
    document.body.classList.remove('sheet-dragging');
    labelkan(cfg);
    if (cfg.onClose) { try { cfg.onClose(); } catch (err) { lapis(id, 'onClose', err); } }
    sinkronkanLebarSheetKiri();
    sinkronkanPeta();
  }

  function minimize(id, opsi) {
    var cfg = DAFTAR[id];
    if (!cfg) return;
    var e = elDari(cfg);
    if (!e) return;
    if (!isOpen(id)) { if (!(opsi && opsi.paksa)) return; buka(id, { jaga: true }); }
    keTengah(cfg);
    if (e.classList) e.classList.remove('is-dragging');
    if (id === 'catalog-popup' || id === 'attr' || id === 'lg' || id === 'geointel') {
      e.style.removeProperty('width');
      e.style.removeProperty('max-width');
    }
    /* Kelas open sengaja TIDAK dimatikan; lihat catatan konvensi di
       kepala file. Yang dimatikan hanya kelas min. */
    kelas(cfg, cfg.minClass, true);
    setBody(cfg, cfg.bodyMin, true);
    labelkan(cfg);
    if (cfg.onMinimize) { try { cfg.onMinimize(true); } catch (err) { lapis(id, 'onMinimize', err); } }
    sinkronkanLebarSheetKiri();
    sinkronkanPeta();
  }

  function restore(id) {
    var cfg = DAFTAR[id];
    if (!cfg) return;
    var e = elDari(cfg);
    if (!e) return;
    if (!isOpen(id)) { buka(id); return; }
    /* Dock positioning of desktop chips is written inline by
       sinkronkanKontrolPetaDesktop(). Remove it before expanding so the
       sheet returns to its CSS dock (right or left), not the map center. */
    if (!mobile() && e.style) {
      e.style.removeProperty('left');
      e.style.removeProperty('transform');
    }
    kelas(cfg, cfg.minClass, false);
    setBody(cfg, cfg.bodyMin, false);
    if (id === 'catalog-popup' || id === 'attr' || id === 'lg' || id === 'geointel') {
      var resizedWidth = parseFloat(e.style.getPropertyValue('--desktop-sheet-width'));
      if (isFinite(resizedWidth) && resizedWidth >= 240) {
        e.style.setProperty('width', resizedWidth + 'px', 'important');
        e.style.setProperty('max-width', '50vw', 'important');
      }
    }
    labelkan(cfg);
    if (cfg.onMinimize) { try { cfg.onMinimize(false); } catch (err) { lapis(id, 'onMinimize', err); } }
    sinkronkanLebarSheetKiri();
    sinkronkanPeta();
  }

  /* ── Ringkasan state untuk CSS ──
     Tiap sheet punya body class sendiri, jadi CSS tidak bisa menanyakan
     "ada sheet yang terbuka?" tanpa memeriksa delapan nama kelas berbeda.
     Ringkasan ini menyediakan satu kelas body saja: .sheet-terbuka.

     Sheet yang sudah jadi chip TIDAK dihitung. Chip cuma 36px di bawah
     tengah, jadi peta sudah terlihat penuh -- menghitungnya sebagai aktif
     akan membuat peta menyusut tanpa alasan. */
  function adaYangTerbuka() {
    if (!mobile() && document.body.classList.contains('gpx-player-open')) return true;
    for (var i = 0; i < URUT.length; i++) {
      if (isOpen(URUT[i]) && !isMinimized(URUT[i])) return true;
    }
    return false;
  }

  /* Susun chip minimize dan pindahkan ke atas sheet yang sedang aktif.
     Sebelumnya semua panel memakai bottom tetap yang sama, sehingga chip
     lama tertumpuk atau tertutup saat sheet baru dibuka. */
  function aturPosisiChipMinim() {
    var chips = [];
    var activeTop = Infinity;
    for (var i = 0; i < URUT.length; i++) {
      var id = URUT[i];
      var sheet = elDari(DAFTAR[id]);
      if (!sheet) continue;
      if (isOpen(id) && isMinimized(id)) chips.push(sheet);
      else {
        sheet.style.removeProperty('bottom');
        sheet.style.removeProperty('top');
      }
      if (isOpen(id) && !isMinimized(id) && mobile()) {
        activeTop = Math.min(activeTop, sheet.getBoundingClientRect().top);
      }
    }
    var gpx = document.getElementById('gpxAnimMapOverlay');
    if (gpx) {
      if (gpx.classList.contains('gpx-anim-minimized') && gpx.style.display !== 'none') chips.push(gpx);
      else {
        gpx.style.removeProperty('bottom');
        gpx.style.removeProperty('top');
      }
      if (mobile() && document.body.classList.contains('gpx-player-open') && !gpx.classList.contains('gpx-anim-minimized')) {
        activeTop = Math.min(activeTop, gpx.getBoundingClientRect().top);
      }
    }

    var stackOffset = 0;
    chips.forEach(function (chip) {
      var bottom = mobile() ? 72 : 68;
      if (mobile()) {
        /* Dock FAB menu mobile memakai bottom: calc(48px + env); tinggi
           aktual terukur 48px, jadi tepi atasnya 96px + env dari dasar
           layar. Angka mati 72px lama jatuh di DALAM band itu sehingga
           chip menumpuk ~24px di atas menu FAB. Ukur langsung dari elemen
           dock lalu sisakan jarak 12px, supaya ikut benar walau tinggi
           dock, safe-area (HP notch), atau aturan CSS berubah. */
        var dock = document.querySelector('.map-fab-wrap');
        if (dock) {
          var r = dock.getBoundingClientRect();
          /* display:none saat sheet terbuka -> rect nol, lewati. */
          if (r.height > 0) bottom = Math.max(bottom, window.innerHeight - r.top + 12);
        }
        if (activeTop !== Infinity) {
          /* Chip juga naik di atas sheet yang sedang terbuka. */
          bottom = Math.max(bottom, window.innerHeight - activeTop + 80);
        }
      } else {
        /* Di desktop dock FAB dibuat sebagai pita horizontal fixed dan
           pembungkus Leaflet-nya sendiri setinggi 0px. Ukur pita anaknya,
           bukan wrapper, supaya chip tidak bertumpuk dengan tombol peta. */
        var dockItems = document.querySelector('.map-fab-wrap .map-fab-items');
        if (dockItems) {
          var dockRect = dockItems.getBoundingClientRect();
          var dockStyle = window.getComputedStyle(dockItems);
          if (dockRect.height > 0 && dockStyle.display !== 'none' && dockStyle.visibility !== 'hidden') {
            bottom = Math.max(bottom, window.innerHeight - dockRect.top + 12);
          }
        }
      }
      if (mobile()) chip.style.setProperty('top', 'auto', 'important');
      else chip.style.removeProperty('top');
      chip.style.setProperty('bottom', (bottom + stackOffset) + 'px', 'important');
      stackOffset += (chip.getBoundingClientRect().height || 36) + 8;
    });
  }

  /* Dipanggil setiap kali state sheet berubah. Selain menyalakan kelas
     body, menjadwalkan map.invalidateSize() setelah transisi area peta
     selesai: tinggi di mobile dan lebar di desktop sama-sama berubah. */
  var _timerSinkron = 0;
  var _mobileSheetPanY = 0;
  var _desktopSheetPanX = 0;
  function lebarSheetSisi() {
    var kiri = 0;
    var kanan = 0;
    for (var i = 0; i < URUT.length; i++) {
      var id = URUT[i];
      if (!isOpen(id) || isMinimized(id)) continue;
      var sheet = elDari(DAFTAR[id]);
      if (!sheet) continue;
      var width = sheet.getBoundingClientRect().width || 0;
      kanan = Math.max(kanan, width);
    }
    var gpx = document.getElementById('gpxAnimMapOverlay');
    if (!mobile() && document.body.classList.contains('gpx-player-open') && gpx && !gpx.classList.contains('gpx-anim-minimized')) {
      kanan = Math.max(kanan, gpx.getBoundingClientRect().width || 0);
    }
    return { kiri: kiri, kanan: kanan };
  }
  function sinkronkanKontrolPetaDesktop() {
    if (mobile()) return;
    var mapEl = document.getElementById('map');
    if (!mapEl) return;
    var leftEdge = 0;
    var rightEdge = window.innerWidth;
    var chips = [];
    for (var i = 0; i < URUT.length; i++) {
      var id = URUT[i];
      if (!isOpen(id)) continue;
      var sheet = elDari(DAFTAR[id]);
      if (!sheet) continue;
      if (isMinimized(id)) { chips.push(sheet); continue; }
      var rect = sheet.getBoundingClientRect();
      if (rect.width <= 0) continue;
      rightEdge = Math.min(rightEdge, rect.left);
    }
    var gpx = document.getElementById('gpxAnimMapOverlay');
    if (gpx && gpx.classList.contains('gpx-anim-minimized') && gpx.style.display !== 'none') {
      chips.push(gpx);
    } else if (gpx && document.body.classList.contains('gpx-player-open')) {
      var gpxRect = gpx.getBoundingClientRect();
      if (gpxRect.width > 0) rightEdge = Math.min(rightEdge, gpxRect.left);
    }
    if (rightEdge <= leftEdge) return;
    var center = (leftEdge + rightEdge) / 2;
    var mapRect = mapEl.getBoundingClientRect();
    var controls = [
      { el: document.querySelector('.unified-search'), fixed: false },
      { el: document.querySelector('.quick-layer-bar'), fixed: false },
      { el: mapEl.querySelector('.map-fab-wrap'), fixed: true },
      { el: mapEl.querySelector('.leaflet-bottom.leaflet-center'), fixed: false }
    ];
    controls.forEach(function (item) {
      if (!item.el) return;
      var fixed = item.fixed || window.getComputedStyle(item.el).position === 'fixed';
      item.el.style.setProperty('left', (fixed ? center : center - mapRect.left) + 'px', 'important');
    });
    chips.forEach(function (chip) {
      chip.style.setProperty('left', center + 'px', 'important');
      chip.style.setProperty('transform', 'translateX(-50%)', 'important');
    });
    var dockItems = mapEl.querySelector('.map-fab-wrap .map-fab-items');
    if (dockItems) {
      var dockWidth = (rightEdge - leftEdge) + 'px';
      dockItems.style.setProperty('width', dockWidth, 'important');
      dockItems.style.setProperty('min-width', dockWidth, 'important');
      dockItems.style.setProperty('max-width', dockWidth, 'important');
      dockItems.style.setProperty('box-sizing', 'border-box', 'important');
      dockItems.style.setProperty('overflow-x', 'auto', 'important');
      dockItems.style.setProperty('scrollbar-width', 'none', 'important');
      dockItems.style.setProperty('align-items', 'center', 'important');
      dockItems.querySelectorAll(':scope > *').forEach(function (item) {
        item.style.setProperty('flex', '0 0 auto', 'important');
        item.style.setProperty('flex-shrink', '0', 'important');
      });
    }
  }
  function sinkronkanPusatPetaDesktop(m) {
    var targetOffset = 0;
    if (!mobile() && m && typeof m.panBy === 'function') {
      var mapEl = document.getElementById('map');
      var mapRect = mapEl && mapEl.getBoundingClientRect();
      if (mapRect && mapRect.width) {
        var widths = lebarSheetSisi();
        /* Sheet menimpa peta. Geser pusat geografis ke tengah area yang
           masih terlihat, termasuk saat sheet aktif pada kedua sisi. */
        targetOffset = (widths.kiri - widths.kanan) / 2;
      }
    }
    var delta = targetOffset - _desktopSheetPanX;
    if (Math.abs(delta) > 1 && m && typeof m.panBy === 'function') {
      m.panBy([delta, 0], { animate: false });
    }
    _desktopSheetPanX = targetOffset;
  }
  function sinkronkanPusatPetaMobile(m) {
    var targetPanY = 0;
    if (mobile()) {
      var mapEl = document.getElementById('map');
      if (mapEl) {
        var mapRect = mapEl.getBoundingClientRect();
        var activeSheet = null;
        for (var i = 0; i < URUT.length; i++) {
          var id = URUT[i];
          if (!isOpen(id) || isMinimized(id)) continue;
          var sheetEl = elDari(DAFTAR[id]);
          if (sheetEl && (!activeSheet || sheetEl.getBoundingClientRect().top < activeSheet.getBoundingClientRect().top)) activeSheet = sheetEl;
        }
        if (activeSheet) {
          var sheetTop = activeSheet.getBoundingClientRect().top;
          var chrome = parseFloat(getComputedStyle(mapEl).getPropertyValue('--map-chrome')) || 0;
          var targetCenterY = (mapRect.top + chrome + sheetTop) / 2;
          targetPanY = mapRect.top + mapRect.height / 2 - targetCenterY;
        }
      }
    }
    var delta = targetPanY - _mobileSheetPanY;
    if (Math.abs(delta) > 1 && m && typeof m.panBy === 'function') {
      m.panBy([0, -delta], { animate: false });
    }
    _mobileSheetPanY = targetPanY;
  }

  /* FlyTo memusatkan koordinat di seluruh viewport Leaflet. Setelah animasi
     selesai, terapkan lagi offset sheet supaya titik berada di area peta
     yang benar-benar terlihat. Reset pencatat offset karena flyTo menghapus
     pergeseran sebelumnya. */
  function pusatkanUlangDiAreaTerlihat(m) {
    if (!m || typeof m.panBy !== 'function') return;
    _desktopSheetPanX = 0;
    _mobileSheetPanY = 0;
    sinkronkanPusatPetaDesktop(m);
    sinkronkanPusatPetaMobile(m);
  }

  function sinkronkanPeta() {
    document.body.classList.toggle('sheet-terbuka', adaYangTerbuka());
    aturPosisiChipMinim();
    ukurChromeAtas();
    clearTimeout(_timerSinkron);
    _timerSinkron = setTimeout(function () {
      aturPosisiChipMinim();
      var m = window.map;
      if (m && typeof m.invalidateSize === 'function') {
        m.invalidateSize({ pan: true });
        sinkronkanPusatPetaDesktop(m);
        sinkronkanPusatPetaMobile(m);
      }
      sinkronkanKontrolPetaDesktop();
    }, 340);
  }

  /* Jalankan FlyTo setelah ukuran peta selesai mengikuti sheet. Pada mobile
     tinggi peta berubah, sedangkan desktop lebarnya berubah; menghitung
     bounds selama transisi membuat pusat target bergeser dari ruang yang
     terlihat di antara search bar dan sheet. */
  function flyToBoundsInVisibleMap(bounds, options) {
    var run = function () {
      var m = window.map || window._map;
      if (!m || !bounds || !bounds.isValid || !bounds.isValid()) return;
      if (typeof m.invalidateSize === 'function') m.invalidateSize({ pan: true });
      m.flyToBounds(bounds, options || {});
    };
    if (document.body.classList.contains('sheet-terbuka')) {
      setTimeout(run, 380);
    } else if (window.requestAnimationFrame) {
      window.requestAnimationFrame(function () { window.requestAnimationFrame(run); });
    } else {
      setTimeout(run, 0);
    }
  }

  function toggle(id) {
    if (isOpen(id)) close(id); else buka(id);
  }

  function toggleMinimize(id) {
    if (!isOpen(id)) return;
    if (isMinimized(id)) restore(id); else minimize(id);
  }

  /* Minimalkan semua yang terbuka. Hotspot dan GeoPangan ditutup penuh,
     bukan jadi chip: keduanya menyimpan layer peta (titik panas, harga
     pangan) yang harus ikut hilang kalau semua disembunyikan. */
  function minimizeAll() {
    for (var i = 0; i < URUT.length; i++) {
      var id = URUT[i];
      if (!isOpen(id)) continue;
      var cfg = DAFTAR[id];
      if (cfg && cfg.tutupSaatMinimizeSemua) close(id);
      else minimize(id);
    }
  }

  /* Versi lembut dari minimizeAll: semua sheet yang MENGEMBANG dijadikan
     chip, tidak ada yang ditutup. Dipakai saat FAB peta ditekan, karena
     membuka FAB bukan bermaksud mengakhiri hasil yang sudah dihitung. */
  function minimizeTerbuka() {
    for (var i = 0; i < URUT.length; i++) {
      var id = URUT[i];
      if (isOpen(id) && !isMinimized(id)) minimize(id);
    }
  }

  function lapis(id, nama, err) {
    if (typeof console !== 'undefined' && console.warn) {
      console.warn('[sheet-drag] ' + id + '.' + nama + ' gagal:', err);
    }
  }

  /* ── gestur ──
     Pointer Events dipakai, bukan touch + mouse terpisah, supaya satu
     jalur kode menutup sentuh, pena, dan tetikus. */
  function onDown(e, id) {
    if (!mobile()) return;
    if (!isOpen(id)) return;
    if (e.button !== undefined && e.button !== 0) return;
    /* Tombol di dalam header harus tetap bisa ditekan, jadi Geser
       dimulai dari target lain, bukan dari button/input/dll. */
    if (e.target && e.target.closest && e.target.closest('button,a,input,select,textarea,label,[data-no-sheet-drag]')) return;

    var cfg = DAFTAR[id];
    var eSheet = elDari(cfg);
    if (!eSheet) return;

    geser = {
      id: id,
      cfg: cfg,
      sheet: eSheet,
      pointerId: e.pointerId,
      y0: e.clientY,
      h0: tinggiSekarang(cfg),
      geser: false,
    };
    try { if (eSheet.setPointerCapture && e.pointerId !== undefined) eSheet.setPointerCapture(e.pointerId); } catch (err) { /* tidak fatal */ }
  }

  function onMove(e) {
    if (!geser || e.pointerId !== geser.pointerId) return;
    var dy = e.clientY - geser.y0;
    if (!geser.geser) {
      if (Math.abs(dy) < AMBANG_GESER) return;
      geser.geser = true;
      geser.sheet.classList.add('is-dragging');
      document.body.classList.add('sheet-dragging');
    }
    yRaf = e.clientY;
    if (!rafTinggi) {
      rafTinggi = requestAnimationFrame(function () {
        rafTinggi = 0;
        if (!geser) return;
        geser.sheet.style.setProperty('--sheet-h', hitungTinggi(geser) + 'px');
        /* Map and sheet are siblings, so mirror the live height on each
           frame. invalidateSize stays deferred until release to avoid
           recalculating Leaflet's layout for every pointer event. */
        cerminTinggiKeMap(geser.sheet);
      });
    }
    if (e.cancelable) e.preventDefault();
  }

  function hitungTinggi(g) {
    var dy = yRaf - g.y0;
    var h = g.h0 - dy;
    var min = window.innerHeight * 0.1;
    var maks = window.innerHeight * 0.9;
    if (h < min) h = min;
    if (h > maks) h = maks;
    return h;
  }

  function onUp(e) {
    if (!geser || e.pointerId !== geser.pointerId) return;
    if (rafTinggi) { cancelAnimationFrame(rafTinggi); rafTinggi = 0; }
    var g = geser;
    geser = null;
    document.body.classList.remove('sheet-dragging');
    try { if (g.sheet.releasePointerCapture && e.pointerId !== undefined) g.sheet.releasePointerCapture(e.pointerId); } catch (err) { /* tidak fatal */ }
    if (!g.geser) { g.sheet.classList.remove('is-dragging'); return; }

    var h = g.sheet.getBoundingClientRect().height;
    g.sheet.classList.remove('is-dragging');
    if (h <= window.innerHeight * 0.1 + 2) minimize(g.cfg.id);
    else terapkanTinggi(g.cfg, h);
    /* Swipe yang berakhir sebagai drag tidak boleh ikut memicu onclick
       header, karena 3 dari 5 handle lama memakai onclick untuk menutup
       sheet. */
    blokadeClick(g.sheet);
  }

  function terapkanTinggi(cfg, tinggi) {
    var e = elDari(cfg);
    if (!e) return;
    if (isMinimized(cfg.id)) restore(cfg.id);
    var minimum = window.innerHeight * 0.1;
    var maksimum = window.innerHeight * 0.9;
    tinggi = Math.max(minimum, Math.min(maksimum, tinggi));
    e.style.setProperty('--sheet-h', tinggi + 'px');
    cerminTinggiKeMap(e);
    sinkronkanPeta();
  }

  function blokadeClick(e) {
    if (!e.addEventListener) return;
    var sekali = function (ev) {
      /* Jangan menelan aksi kontrol jika geseran sheet berakhir di atas
         tombol atau input. Blokade hanya diperlukan untuk klik header biasa. */
      var target = ev.target && (ev.target.nodeType === 1 ? ev.target : ev.target.parentElement);
      if (target && target.closest && target.closest('button,a,input,select,textarea,label,[data-no-sheet-drag]')) {
        e.removeEventListener('click', sekali, true);
        delete blokadeClick.saya;
        return;
      }
      if (Date.now() - blokadeClick.saya < SELISIH_TUTUP) {
        ev.preventDefault();
        ev.stopPropagation();
      }
      e.removeEventListener('click', sekali, true);
      delete blokadeClick.saya;
    };
    blokadeClick.saya = Date.now();
    e.addEventListener('click', sekali, true);
  }

  /* ── keyboard ──
     Hanya handle yang dibuat bisa difokus, dengan peran separator
     supaya pembaca layarunyikan tempat menggeser. Header JANGAN diberi
     role atau tabindex: isinya berisi tombol, dan memberi peran
     separator pada sebuah header akan membohongi bentuk linkunya.
     Sheet tanpa handle sendiri sudah mendapat handle di dalam
     header-nya, jadi semua dari delapan sheet punya handle. */
  function pasangAksesibilitas(cfg) {
    var h = di(cfg, cfg.handle);
    if (!h) return;
    if (h.tagName !== 'BUTTON' && !h.hasAttribute('tabindex')) h.setAttribute('tabindex', '0');
    h.setAttribute('role', 'separator');
    h.setAttribute('aria-orientation', 'horizontal');
    h.setAttribute('aria-label', 'Ubah tinggi panel');
    h.addEventListener('keydown', function (e) {
      if (!mobile() || !isOpen(cfg.id)) return;
      var h = tinggiSekarang(cfg);
      if (e.key === 'ArrowUp') { terapkanTinggi(cfg, h + 24); e.preventDefault(); }
      else if (e.key === 'ArrowDown') { terapkanTinggi(cfg, h - 24); e.preventDefault(); }
      else if (e.key === 'Home') { terapkanTinggi(cfg, window.innerHeight * 0.1); e.preventDefault(); }
      else if (e.key === 'End') { terapkanTinggi(cfg, window.innerHeight * 0.9); e.preventDefault(); }
      else if (e.key === 'Escape') { minimize(cfg.id); e.preventDefault(); }
    });
  }

/* ── penjaga tinggi terhadap penulisan pihak ketiga ──
     Skrip iklan (AdSense show_ads_impl.js) pernah menulis
     `height: auto !important` DAN `min-height: 0 !important` ke leluhur
     fixed terdekat dari slot iklan -- yaitu sheet -- beberapa ratus ms
     setelah slotnya dirender. Dua deklarasi itu mematikan tinggi yang
     diatur modul ini dari dua arah berbeda: `height: auto` membuat sheet
     membuka setinggi isi tabel (layar penuh di ponsel, karena itu bug yang
     pertama terlihat di tabel 15 gempa), sedangkan `min-height: 0` membuat
     sheet menyusut sampai tinggi isi saat tabelnya kosong.

     Keduanya inline DAN !important, jadi tidak ada aturan CSS yang bisa
     menang -- termasuk varian min-height/max-height yang dicoba lebih
     dulu di app.css (ia menahan height, tapi AdSense ikut menimpa
     min-height). Karena itu satu-satunya pintu adalah membuang
     deklarasinya.

     Modul ini sendiri tidak pernah menulis height/min-height/max-height
     inline: tinggi sepenuhnya lewat custom property --sheet-h (lihat
     keTengah dan terapkanTinggi). Karena itu ketiga properti itu dianggap
     milik pihak ketiga dan dibersihkan begitu muncul. Pembersihan lewat
     MutationObserver, bukan polling, supaya tumpukan panggilan hanya
     berjalan ketika memang ada skrip lain yang menulis. */
   var PROPS_TINGGI_ASING = ['height', 'min-height', 'max-height'];

   function bersihkanTinggiAsing(e) {
     if (!e || !e.style) return false;
     var kotor = false;
     for (var i = 0; i < PROPS_TINGGI_ASING.length; i++) {
       var prop = PROPS_TINGGI_ASING[i];
       if (e.style.getPropertyValue(prop)) {
         e.style.removeProperty(prop);
         kotor = true;
       }
     }
     return kotor;
   }

   function jagaTinggiAsing(cfg) {
     var e = elDari(cfg);
     if (!e || e.__jagaTinggiAsing || !('MutationObserver' in window)) return;
     e.__jagaTinggiAsing = true;
     new MutationObserver(function () {
       if (bersihkanTinggiAsing(e)) sinkronkanPeta();
     }).observe(e, { attributes: true, attributeFilter: ['style'] });
     /* Sekali saat pemasangan: slot iklan bisa saja sudah dirender lebih
        dulu (unit di badan sheet dipasang oleh sheet-donation-ads.js ketika
        halaman selesai dimuat, jauh sebelum sheet pertama dibuka). */
     bersihkanTinggiAsing(e);
   }

   /* ── pemasangan ── */
   function pasang(cfg) {
     var e = elDari(cfg);
     if (!e) return false;
     var z = zona(cfg);
     if (!z) return false;
     /* Listener pointerdown dipasang per sheet (zona gesernya berbeda),
        tapi pointermove/pointerup dipasang SATU KALI di window, bukan per
        sheet. Alasannya jari berhenti di sheet ketika keluar dari sheet saat
        sheet bergerak, jadi listener yang menempel di sheet akan kehilangan
        event di tengah gestur dan sheet-nya tersangkut separuh jalan. */
     /* Handle dan header dipasang BERPIKIRAN. Di markup, handle adalah
        sibling header, bukan anaknya, jadi pointerdown di handle tidak akan
        membubble ke header. Kalau hanya header yang didengarkan, gesekan
        yang dimulai dari handle (tempat jari paling wajar mendarat)
        akan mati diam-diam. Flag dipasang di sheet supaya keduanya tidak
        terpasang dua kali. */
     if (e.__sheetDragPasang) return true;
     e.__sheetDragPasang = true;
     var targets = [];
     var hd = di(cfg, cfg.handle);
     if (z) targets.push(z);
     if (hd && hd !== z) targets.push(hd);
     targets.forEach(function (t) {
       if (!t) return;
       t.classList.add('sheet-drag-zone');
       if (!cfg.customDrag) t.addEventListener('pointerdown', function (ev) { onDown(ev, cfg.id); });
     });
     pasangAksesibilitas(cfg);
     jagaTinggiAsing(cfg);
     return true;
   }

  function pasangGlobal() {
    if (pasangGlobal.sudah) return;
    pasangGlobal.sudah = true;
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  }

  function register(id, opts) {
    if (!id || !opts) return;
    pasangGlobal();
    var cfg = {
      id: id,
      el: opts.el || id,
      openClass: opts.openClass,
      minClass: opts.minClass,
      bodyOpen: opts.bodyOpen,
      bodyMin: opts.bodyMin,
      handle: opts.handle || '',
      header: opts.header || '',
      minButton: opts.minButton || '',
      labelMin: opts.labelMin,
      labelOpen: opts.labelOpen,
      tutupSaatMinimizeSemua: opts.tutupSaatMinimizeSemua === true,
      customDrag: opts.customDrag === true,
      onOpen: opts.onOpen,
      onClose: opts.onClose,
      onMinimize: opts.onMinimize
    };
    if (!cfg.openClass || !cfg.minClass || !cfg.bodyOpen || !cfg.bodyMin) {
      lapis(id, 'register', new Error('kelas wajib belum lengkap'));
      return;
    }
    if (!DAFTAR[id]) URUT.push(id);
    DAFTAR[id] = cfg;
    pasang(cfg);
  }

  /* Body resize (hwang ganti, device dirotasi) membatalkan tinggi px
     yang sedang di-drag, karena angka itu dihitung terhadap innerWidth
     dan innerHeight yang lama. */
  window.addEventListener('resize', function () {
    if (geser) return;                      /* biarkan drag berjalan */
    /* Chrome atas bisa berubah tinggi saat device dirotasi (quick layer
       bar membungkus atau tidak), jadi angka --map-chrome diukur ulang. */
    ukurChromeAtas();
    sinkronkanPeta();
  });

  window.SheetDrag = {
    register: register,
    buka: buka,
    close: close,
    minimize: minimize,
    restore: restore,
    toggle: toggle,
    toggleMinimize: toggleMinimize,
    minimizeAll: minimizeAll,
    minimizeTerbuka: minimizeTerbuka,
    isOpen: isOpen,
    isMinimized: isMinimized,
    adaYangTerbuka: adaYangTerbuka,
    flyToBoundsInVisibleMap: flyToBoundsInVisibleMap,
    sinkronkanPeta: sinkronkanPeta,
    pusatkanUlangDiAreaTerlihat: pusatkanUlangDiAreaTerlihat,
    isMobile: mobile,
    _daftar: DAFTAR
  };

  /* --------------------------------------------------------------------
   * Waktu sheet pertama benar-benar dibuka, pasang listener untuk sheet
   * yang daftarnya baru bisaresolve (elemen ada tapi header belum).
   * Pola boot ulang ini sama dengan modul lain di halaman ini.
   * ------------------------------------------------------------------- */
  function pasangSemua() {
    for (var i = 0; i < URUT.length; i++) pasang(DAFTAR[URUT[i]]);
  }
  if (typeof document !== 'undefined') {
    var boot = function () { pasangSemua(); };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
    else boot();
    /* Beberapa sheet dirender belakangan (kartu GeoFarm, daftar atribut).
       Pasang ulang sekali setelah halaman selesai, lalu lagi saat tab
       GeoTools benar-benar dibuka. */
    window.addEventListener('load', pasangSemua);
    document.addEventListener('visibilitychange', function () {
      if (!document.hidden) pasangSemua();
    });
  }
})();
