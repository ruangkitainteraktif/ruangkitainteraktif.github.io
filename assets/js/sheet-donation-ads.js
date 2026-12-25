/* Add the RUANGKITA donation card to application sheets. */
(function () {
  'use strict';

  /* '#ai-sheet .ais-sheet-body' sengaja tidak ada di daftar berikut: sheet Tanya
     Ruang tidak lagi menampilkan banner donasi. */
  var SHEET_CONTENTS = [
    '#hotspot-sheet .hs-sheet-body',
    '#geopangan-sheet .gp-sheet-body',
    '#transjakarta-sheet .tj-sheet-body',
    '#gunung-track-sheet .tj-sheet-body',
    '#transjogja-sheet .tj-sheet-body',
    '#rtrw-legend-sheet .rtrw-sheet-body',
    '#geotoolsSheetBody',
    '#geodataSheetBody',
    '#gi-sheet-body',
    '#activeLayersSidebarBody',
    '#attr-table-sheet .at-sheet-body',
    '#drawSidebar .dm-sidebar-body',
    '#legendSidebarBody',
    '#polygonAnalysisPromos',
    '#gpxAnimControls > .alat-card-body'
  ];

  function createDonationBanner() {
    var banner = document.createElement('div');
    banner.className = 'lc-donation-banner sheet-donation-banner';

    var close = document.createElement('button');
    close.type = 'button';
    close.className = 'lc-donation-close';
    close.setAttribute('aria-label', 'Tutup banner donasi');
    close.innerHTML = '&times;';
    banner.appendChild(close);

    var message = document.createElement('div');
    message.className = 'lc-donation-copy';
    message.innerHTML = '<span class="lc-donation-eyebrow">DUKUNG PETA INDONESIA</span><strong class="lc-donation-text">Bantu RUANGKITA terus berkembang</strong><span class="lc-donation-note">Donasi Anda membantu biaya server, data, dan fitur baru.</span>';
    var mark = document.createElement('span');
    mark.className = 'lc-donation-mark';
    mark.setAttribute('aria-hidden', 'true');
    mark.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8l1.1 1.1L12 21l7.8-7.5 1.1-1.1a5.5 5.5 0 0 0-.1-7.8Z"/></svg>';
    banner.append(mark, message);

    var buttons = document.createElement('div');
    buttons.className = 'lc-donation-btns';
    [
      { label: 'Donasi', href: 'https://saweria.co/ruangkita', className: 'lc-donation-saweria' },
      { label: 'PayPal', href: 'https://www.paypal.com/paypalme/panjidanutirto', className: 'lc-donation-paypal' }
    ].forEach(function (item) {
      var link = document.createElement('a');
      link.href = item.href;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      if (item.label === 'PayPal') link.setAttribute('aria-label', 'Donasi melalui PayPal');
      link.className = 'lc-donation-btn ' + item.className;
      link.textContent = item.label;
      buttons.appendChild(link);
    });
    banner.appendChild(buttons);
    return banner;
  }

  document.addEventListener('click', function (event) {
    var close = event.target.closest && event.target.closest('.lc-donation-close');
    if (!close) return;
    var banner = close.closest('.lc-donation-banner');
    if (banner) banner.remove();
  });

  function addDonationBanners() {
    SHEET_CONTENTS.forEach(function (selector) {
      document.querySelectorAll(selector).forEach(function (content) {
        var banner = null;
        if (selector === '#legendSidebarBody') {
          /* Legend content moves between the sidebar and .legend-body. Treat
             both locations as one slot so resize/open cycles cannot duplicate it. */
          var legendBody = document.querySelector('.legend-body');
          var candidates = Array.prototype.slice.call(content.querySelectorAll('.sheet-donation-banner'));
          if (legendBody) candidates = candidates.concat(Array.prototype.slice.call(legendBody.querySelectorAll('.sheet-donation-banner')));
          banner = candidates.shift() || null;
          candidates.forEach(function (duplicate) { duplicate.remove(); });
          if (!banner) banner = createDonationBanner();
          if (banner.parentNode !== content) content.insertBefore(banner, content.firstChild);
        } else {
          banner = content.querySelector(':scope > .sheet-donation-banner');
          if (!banner) {
            banner = createDonationBanner();
            content.insertBefore(banner, content.firstChild);
          }
        }
      });
    });

    /* Banner dukungan tampil sebelum card Cuaca Sekarang di panel BMKG. */
    var wofiBody = document.querySelector('#wofiControlPanel .wofi-sheet-body');
    var wofiWeatherCard = wofiBody && wofiBody.querySelector(':scope > .wofi-weather-info-section');
    if (wofiBody && wofiWeatherCard) {
      var wofiBanner = wofiBody.querySelector(':scope > .wofi-donation-banner');
      if (!wofiBanner) {
        wofiBanner = createDonationBanner();
        wofiBanner.classList.add('wofi-donation-banner');
      }
      if (wofiBanner.nextElementSibling !== wofiWeatherCard) wofiBody.insertBefore(wofiBanner, wofiWeatherCard);
    }
  }

  /* Dynamic sheets can replace their body after opening; let them restore
     the shared banner after rendering without duplicating its markup. */
  window.RKEnsureSheetDonationBanner = function (content) {
    if (!content) return null;
    var banner = content.querySelector(':scope > .sheet-donation-banner');
    if (!banner) {
      banner = createDonationBanner();
      content.insertBefore(banner, content.firstChild);
    }
    return banner;
  };
  /* Unit fluid di antara kartu pada empat tab GeoTools.

Penempatan memakai iterasi children panel, bukan selektor :scope, karena
     indentasi HTML di index.html tidak konsisten: .georaster-card (baris 2445)
     memakai indent 12 sedangkan saudaranya .geotani-kta-card di indent 18,
     padahal keduanya anak langsung dari tab. Hanya panel.children yang bisa
     dipercaya.

     Batas per tab menahan kepadatan iklan pada panel yang juga berisi banyak
     tombol, filter, dan kontrol interaktif. */
  var GEO_TOOLS_TABS = [
    { key: 'geofarm', id: 'geotoolsTabGeoFarm', maxAds: 3, selectors: ['.geofarm-card', '.geofarm-ref', '.geopangan-card', '.geotani-kta-card', '.georaster-card', '.geoportal-card', '.geonusa-card', '.geotrans-card', '.cctv-card', '.geopulse-card'] }
  ];

  /* Dua unit per tab menjaga kepadatan tetap wajar pada antarmuka alat yang
     banyak tombol dan kontrol peta. */
  /* Default dua slot; GeoFarm mendapat satu slot tambahan setelah kartu
     katalog GeoPortal dipindahkan ke panel ini. */
  var MAX_PER_TAB = 2;

  function addGeoToolsInlineAds() {
    GEO_TOOLS_TABS.forEach(function (tab) {
      var panel = document.getElementById(tab.id);
      if (!panel) return;
      /* Disalin dulu: menyisipkan saat iterasi akan membuat array ikut
         bergeser dan unit berikutnya tertunjuk pada ad yang baru dibuat. */
      var nodes = Array.prototype.slice.call(panel.children);
      /* Batas dihitung dari unit yang SUDAH ADA, bukan dari yang ditambahkan
         pada panggilan ini. Kalau hanya menghitung penambahan, pemanggilan
         kedua akan lolos lagi di bawah batas dan menyisip unit tambahan --
         tiap pemanggilan menambah iklan baru. */
      var placed = panel.querySelectorAll('.geotools-inline-adsense').length;
      panel.querySelectorAll('.geotools-inline-adsense').forEach(dorongSlotIklan);
      nodes.forEach(function (node) {
        if (placed >= (tab.maxAds || MAX_PER_TAB)) return;
        if (!node.matches) return;
        var isCard = tab.selectors.some(function (sel) { return node.matches(sel); });
        if (!isCard) return;
        var next = node.nextElementSibling;
        if (next && next.classList.contains('geotools-inline-adsense')) return;
        var ad = createAdUnit();
        ad.classList.add('geotools-inline-adsense', 'geotools-inline-adsense--' + tab.key);
        node.insertAdjacentElement('afterend', ad);
        dorongSlotIklan(ad);
        placed++;
      });
    });
  }

  /* Satu unit di akhir badan sheet, terpisah dari tombol dan kontrol. */
  var SHEET_AD_PLACEMENTS = [
    { key: 'display', anchor: '#geodataSheetBody', className: 'geodata-menu-adsense', position: 'beforeend' },
    { key: 'layer-active', anchor: '#activeLayersSidebarBody', className: 'active-layers-menu-adsense', position: 'beforeend' },
    { key: 'rtrw-selection', anchor: '.rtrw-sheet-selection', className: 'rtrw-selection-adsense', position: 'beforebegin' },
    { key: 'geointel-metadata', anchor: '#gi-sheet-body .geointel-metadata', className: 'geointel-metadata-adsense', position: 'beforebegin' },
    { key: 'wofi-player', anchor: '#wofiPlayer', className: 'wofi-player-adsense', position: 'afterend' },
    { key: 'geofarm-analysis', anchor: '#polygonAnalysisPromos', className: 'geofarm-analysis-adsense', position: 'beforeend', adSlot: '1306506445' }
  ];

  function addSheetAds() {
    SHEET_AD_PLACEMENTS.forEach(function (placement) {
      var el = document.querySelector(placement.anchor);
      if (!el) return;
      var target = (placement.climb && el.closest) ? (el.closest(placement.climb) || el) : el;
      if (!target.parentNode) return;
      if (target.querySelector(':scope > .' + placement.className)) return;
      var ad = createAdUnit(placement.adSlot);
      ad.classList.add(placement.className, placement.className + '--' + placement.key);
      ad.setAttribute('aria-label', 'Iklan');
      target.insertAdjacentElement(placement.position, ad);
      dorongSlotIklan(ad);
    });
  }

  /* Unit fluid untuk posisi di antara kartu GeoTools. Loader AdSense hanya
     dimuat sekali di <head> index.html. */
  function createAdUnit(slotId) {
    var wrap = document.createElement('div');
    wrap.className = 'lc-adsense sheet-adsense';
    wrap.setAttribute('aria-label', 'Iklan');
    wrap.innerHTML = '<!-- Ruang Kita -->' +
      '<ins class="adsbygoogle" style="display:block"' +
      ' data-ad-format="auto"' +
      ' data-full-width-responsive="true"' +
      ' data-ad-client="ca-pub-7501816933195235"' +
      ' data-ad-slot="' + (slotId || '5975101505') + '"></ins>';
    return wrap;
  }

  /* <script> yang disuntik lewat innerHTML tidak pernah dieksekusi
     browser, jadi push AdSense dijalankan sebagai kode biasa.

     Push-nya ditunda sampai sheet benar-benar terlihat. Seluruh sheet
     masih tersembunyi saat halaman dimuat, dan <ins> yang didorong dalam
     keadaan tersembunyi diisi tinggi nol oleh AdSense lalu tidak pernah
     dirender ulang -- slotnya jadi kosong terus meski sheet dibuka. */
  function dorongSlotIklan(ad) {
    if (ad.dataset.pantau === '1') return;
    ad.dataset.pantau = '1';
    if (!('IntersectionObserver' in window)) { dorongSekarang(ad); return; }
    var io = new IntersectionObserver(function (entries) {
      for (var i = 0; i < entries.length; i++) {
        if (!entries[i].isIntersecting) continue;
        io.disconnect();
        dorongSekarang(ad);
        return;
      }
    }, { rootMargin: '0px' });
    io.observe(ad);
  }

  /* Sekali per unit. AdSense menghitung tiap push sebagai permintaan
     tayang, jadi push kedua pada <ins> yang sama hanya membuang kuota. */
  function dorongSekarang(ad) {
    if (ad.dataset.terdorong === '1') return;
    ad.dataset.terdorong = '1';
    try {
      window.adsbygoogle = window.adsbygoogle || [];
      window.adsbygoogle.push({});
    } catch (e) {
      if (window.console && console.warn) console.warn('[AdSense] Slot gagal dimuat:', e);
    }
  }

  /* Slot khusus di atas tabel atribut; dipanggil setelah konten tabel dirender
     agar slot tetap ada ketika pengguna mengganti layer atau hasil WMS. */
  window.RKEnsureAttrTableAd = function (content) {
    if (!content) return;
    var table = content.querySelector('.at-table-wrap');
    if (!table || (table.previousElementSibling && table.previousElementSibling.classList.contains('attr-table-ad-slot'))) return;
    var ad = createAdUnit();
    ad.classList.add('attr-table-ad-slot');
    table.insertAdjacentElement('beforebegin', ad);
    dorongSlotIklan(ad);
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function () {
      addDonationBanners();
      addGeoToolsInlineAds();
      addSheetAds();
    }, { once: true });
  } else {
    addDonationBanners();
    addGeoToolsInlineAds();
    addSheetAds();
  }
  window.addEventListener('resize', addDonationBanners, { passive: true });
})();
