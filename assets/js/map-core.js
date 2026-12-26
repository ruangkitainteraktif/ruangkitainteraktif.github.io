  // EPSG:54034 (World Mollweide) for Pertanian Sawah layer
  if (typeof proj4 !== 'undefined') {
    proj4.defs('EPSG:54034', '+proj=moll +lon_0=0 +x_0=0 +y_0=0 +datum=WGS84 +units=m +no_defs');
  }

  // 1. Inisialisasi Peta
  const INITIAL_CENTER = [-7.2575, 112.7521]; // Kota Surabaya
  const INITIAL_ZOOM = 13;
  const map = L.map('map', {
    zoomControl: false,
    preferCanvas: true,
    maxZoom: 22,
    minZoom: 3
  }).setView(INITIAL_CENTER, INITIAL_ZOOM);
  window.map = map;
  var bmkgSatellitePane = map.createPane('bmkgSatellitePane');
  bmkgSatellitePane.style.zIndex = '350';

  // Keep one map popup at a time, then present feature details in a single
  // responsive sheet instead of anchoring the content to a Leaflet popup.
  var catalogPopupSheet = null;
  var catalogPopupCenterTimer = 0;
  var catalogPopupAdTimer = 0;
  var catalogPopupAdRequested = false;
  var catalogPopupMovedContent = null;
  function restoreCatalogPopupContent() {
    var moved = catalogPopupMovedContent;
    if (!moved) return;
    if (moved.wrapper && moved.container && !moved.container.contains(moved.wrapper)) {
      var tip = moved.container.querySelector('.leaflet-popup-tip-container');
      moved.container.insertBefore(moved.wrapper, tip || moved.container.firstChild);
    }
    if (moved.popupContent) {
      if (moved.popupContentStyle == null) moved.popupContent.removeAttribute('style');
      else moved.popupContent.setAttribute('style', moved.popupContentStyle);
    }
    if (moved.wrapper) {
      if (moved.popupWrapperStyle == null) moved.wrapper.removeAttribute('style');
      else moved.wrapper.setAttribute('style', moved.popupWrapperStyle);
    }
    catalogPopupMovedContent = null;
  }

  /* ── Penjaga lebar slot iklan Detail Layer ──

     AdSense menulis lebar dalam piksel (sering + !important) pada <ins>,
     host, dan iframe pada detik unit dirender. Lebar sheet bisa berubah
     SETELAH itu: handle resize desktop, minimize/restore, ganti orientasi,
     dan mode dua sheet yang memaksa #catalog-popup-sheet menjadi
     clamp(240px, 26vw, 360px) selama sheet kanan terbuka. Karena lebar
     iklan membeku, iklannya jadi lebih sempit dari slot (tidak full) atau
     lebih lebar lalu terpotong overflow: hidden pada slot.

     Dua observer dipasang: ResizeObserver menangkap setiap perubahan lebar
     slot, MutationObserver menangkap penulisan gaya baru dari AdSense
     (termasuk ketika unit selesai dirender). Keduanya memanggil
     samakanLebarIklan, yang hanya menyentuh elemen yang punya lebar inline
     DAN masih berbeda dari lebar slot. Setelah diperbaiki lebarnya sama,
     jadi tidak ada tulisan berikutnya -- pengamat tidak bisa berputar. */
  function samakanLebarIklan(slot) {
    var ins = slot.querySelector('ins');
    if (!ins) return;
    var lebarSlot = slot.clientWidth;
    /* Slot nol berarti sheet sedang tersembunyi (diminimalkan). Tunggu
       ResizeObserver memanggil lagi saat slot kembali terlihat. */
    if (!lebarSlot) return;
    /* <ins> nol berarti unit sedang disembunyikan (mis. aturan unfilled).
       Menyentuh isinya di keadaan ini hanya membuat pengamat berputar:
       lebar yang ditulis tidak pernah berubah karena elemennya tidak
       dirender sama sekali. */
    if (!ins.getBoundingClientRect().width) return;
    var nodes = [ins].concat(Array.prototype.slice.call(ins.querySelectorAll('*')));
    for (var i = 0; i < nodes.length; i++) {
      var node = nodes[i];
      if (!node || !node.style) continue;
      /* Hanya elemen yang dilebarkan AdSense; sisanya sudah mengikuti CSS. */
      var lebar = node.style.getPropertyValue('width');
      if (!lebar) continue;
      /* Berhenti kalau sudah 100% -- menulis nilai yang sama berulang bisa
         memicu MutationObserver tanpa henti. */
      if (lebar === '100%' && node.style.getPropertyPriority('width') === 'important') continue;
      if (Math.abs(node.getBoundingClientRect().width - lebarSlot) <= 1) continue;
      node.style.setProperty('width', '100%', 'important');
    }
  }

  function jagaLebarIklan(sheet) {
    var slot = sheet.querySelector('.catalog-popup-sheet-ad-slot');
    if (!slot || slot.__jagaLebarIklan) return;
    slot.__jagaLebarIklan = true;
    var lebarTerakhir = 0;
    var perbaiki = function () {
      /* Cek murah dulu. Selama lebar slot tidak berubah, cukup clientWidth
         yang dibaca -- tidak ada query maupun getBoundingClientRect yang
         memaksa layout, jadi jangkar ini tetap ringan walau berjalan terus. */
      var lebar = slot.clientWidth;
      if (lebar === lebarTerakhir) return;
      lebarTerakhir = lebar;
      samakanLebarIklan(slot);
    };
    if ('ResizeObserver' in window) new ResizeObserver(perbaiki).observe(slot);
    if ('MutationObserver' in window) {
      new MutationObserver(function () { samakanLebarIklan(slot); })
        .observe(slot, { subtree: true, attributes: true, attributeFilter: ['style'] });
    }
    /* Cadangan bila pengiriman ResizeObserver tertahan (tab latar belakang
       atau webview yang tidak menggambar): pemeriksaan berkala selama sheet
       terbuka. Callback-nya hanya membaca clientWidth, jadi tidak ada kerja
       sama sekali ketika lebar tidak berubah. */
    window.setInterval(function () {
      if (!sheet.classList.contains('is-open') || sheet.classList.contains('is-minimized')) return;
      perbaiki();
    }, 700);
    perbaiki();
  }

  function ensureCatalogPopupSheet() {
    if (catalogPopupSheet) return catalogPopupSheet;
    var sheet = document.createElement('section');
    sheet.id = 'catalog-popup-sheet';
    sheet.className = 'bhumi-persil-sheet catalog-popup-sheet';
    var resizeHandle = document.createElement('div');
    resizeHandle.className = 'sheet-resize-handle';
    resizeHandle.dataset.sheetResize = 'left';
    resizeHandle.setAttribute('role', 'separator');
    resizeHandle.setAttribute('aria-orientation', 'vertical');
    resizeHandle.setAttribute('aria-label', 'Ubah lebar panel detail layer');
    sheet.setAttribute('role', 'region');
    sheet.setAttribute('aria-label', 'Detail layer peta');
    sheet.setAttribute('aria-hidden', 'true');
    sheet.innerHTML = '<div class="bhumi-persil-sheet-handle" aria-hidden="true"></div><div class="bhumi-persil-sheet-head"><div class="bhumi-persil-sheet-title">Detail Layer</div><div class="bhumi-persil-sheet-actions"><button type="button" class="bhumi-persil-sheet-back" aria-label="Kembali ke detail wilayah" title="Kembali" style="display:none"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m15 18-6-6 6-6"/><path d="M9 12h11"/></svg></button><button type="button" class="bhumi-persil-sheet-minimize" aria-label="Minimalkan detail layer" title="Minimalkan panel"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" aria-hidden="true"><path d="M5 12h14"/></svg></button><button type="button" class="bhumi-persil-sheet-close" aria-label="Tutup detail layer" title="Tutup">&times;</button></div></div><div class="bhumi-persil-sheet-content catalog-popup-sheet-content"><div class="catalog-popup-sheet-ad-slot"><ins class="adsbygoogle" style="display:block" data-ad-client="ca-pub-7501816933195235" data-ad-slot="1306506445" data-ad-format="auto" data-full-width-responsive="true"></ins></div><div class="catalog-popup-sheet-cards"></div></div>';
    sheet.insertBefore(resizeHandle, sheet.firstChild);
    document.body.appendChild(sheet);
    jagaLebarIklan(sheet);
    var minimizeButton = sheet.querySelector('.bhumi-persil-sheet-minimize');
    var backButton = sheet.querySelector('.bhumi-persil-sheet-back');
    backButton.addEventListener('click', function () {
      var previous = sheet.__detailBackState;
      if (!previous) return;
      var cards = sheet.querySelector('.catalog-popup-sheet-cards');
      cards.replaceChildren.apply(cards, previous.cards);
      var title = sheet.querySelector('.bhumi-persil-sheet-title');
      if (title) title.textContent = previous.title;
      sheet.__detailBackState = null;
      backButton.style.display = 'none';
    });
    function updateIcon() {
      var minimized = sheet.classList.contains('is-minimized');
      minimizeButton.innerHTML = minimized
        ? '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" aria-hidden="true"><path d="M5 12h14M12 5v14"/></svg>'
        : '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" aria-hidden="true"><path d="M5 12h14"/></svg>';
    }
    minimizeButton.addEventListener('click', function () {
      if (window.SheetDrag) {
        if (sheet.classList.contains('is-minimized')) window.SheetDrag.restore('catalog-popup');
        else if (sheet.classList.contains('is-open')) window.SheetDrag.minimize('catalog-popup');
        else {
          window.SheetDrag.buka('catalog-popup');
          window.SheetDrag.minimize('catalog-popup');
        }
      } else {
        var minimized = sheet.classList.toggle('is-minimized');
        sheet.classList.add('is-open');
        document.body.classList.add('catalog-popup-sheet-open');
        document.body.classList.toggle('catalog-popup-sheet-minimized', minimized);
      }
      updateIcon();
    });
    sheet.querySelector('.bhumi-persil-sheet-close').addEventListener('click', function () {
      restoreCatalogPopupContent();
      window.clearTimeout(catalogPopupCenterTimer);
      window.clearTimeout(catalogPopupAdTimer);
      /* Sorotan polygon dari layer katalog (mis. OPT Pertanian) ikut dihapus
         saat card Detail Layer ditutup, supaya tidak ada highlight yatim
         yang tersisa di peta tanpa kartu penjelas. Dijalankan sebelum cabang
         persil karena kedua isi sheet memakai kartu yang sama. */
      (window.catalogHighlightCleanups || []).forEach(function (fn) {
        try { fn(); } catch (err) { /* abaikan cleanup yang gagal */ }
      });
      if (sheet.querySelector('.bhumi-persil-detail-card')) {
        bhumiPersilClearHighlight();
        return;
      }
      sheet.querySelector('.catalog-popup-sheet-cards').innerHTML = '';
      if (window.SheetDrag) window.SheetDrag.close('catalog-popup');
      else sheet.classList.remove('is-open');
      sheet.setAttribute('aria-hidden', 'true');
    });
    sheet.querySelector('.bhumi-persil-sheet-head').addEventListener('click', function (event) {
      if (sheet.classList.contains('is-minimized') && !event.target.closest('.bhumi-persil-sheet-actions') && window.SheetDrag) {
        window.SheetDrag.restore('catalog-popup');
        updateIcon();
      } else if (sheet.classList.contains('is-minimized') && !event.target.closest('.bhumi-persil-sheet-actions')) {
        sheet.classList.remove('is-minimized');
        document.body.classList.remove('catalog-popup-sheet-minimized');
        updateIcon();
      }
    });
    if (window.SheetDrag) {
      window.SheetDrag.register('catalog-popup', {
        el: sheet, openClass: 'is-open', minClass: 'is-minimized',
        bodyOpen: 'catalog-popup-sheet-open', bodyMin: 'catalog-popup-sheet-minimized',
        handle: '.bhumi-persil-sheet-handle', header: '.bhumi-persil-sheet-head',
        minButton: '.bhumi-persil-sheet-minimize',
        labelMin: 'Minimalkan detail layer', labelOpen: 'Perluas detail layer'
      });
    }
    sheet.__updateMinimizeIcon = updateIcon;
    catalogPopupSheet = sheet;
    return sheet;
  }

  function showCatalogPopupInSheet(popup) {
    if (!popup || (popup.options && popup.options.catalogSheet === false)) return false;
    // Konten Leaflet yang sebelumnya dipindah ke sheet harus dikembalikan
    // sebelum popup dipakai lagi, termasuk saat polygon yang sama diklik ulang.
    restoreCatalogPopupContent();
    var latlng = (popup.getLatLng && popup.getLatLng()) || popup._latlng ||
      (popup._source && popup._source.getLatLng && popup._source.getLatLng());
    var popupContainer = popup._container;
    var popupContent = popupContainer && popupContainer.querySelector('.leaflet-popup-content');
    if (!popupContent) return false;
    var popupWrapper = popupContainer.querySelector('.leaflet-popup-content-wrapper') || popupContent;
    var popupContentStyle = popupContent.getAttribute('style');
    var popupWrapperStyle = popupWrapper.getAttribute('style');
    var sheet = ensureCatalogPopupSheet();
    sheet.__detailBackState = null;
    var backButton = sheet.querySelector('.bhumi-persil-sheet-back');
    if (backButton) backButton.style.display = 'none';
    var sheetTitle = sheet.querySelector('.bhumi-persil-sheet-title');
    if (sheetTitle) sheetTitle.textContent = popupContent.querySelector('.boundary-popup') ? 'Detail Administrasi' : 'Detail Layer';
    var content = sheet.querySelector('.catalog-popup-sheet-cards');
    var card = document.createElement('div');
    card.className = 'catalog-popup-sheet-card';
    if (popupContainer.classList) {
      Array.prototype.forEach.call(popupContainer.classList, function (name) {
        if (name !== 'leaflet-popup' && name !== 'leaflet-zoom-animated' && name !== 'leaflet-zoom-hide') card.classList.add(name);
      });
    }
    // Normalize catalog attribute rows into the same two-column table used by
    // the Persil sheet, while moving nodes (rather than copying HTML) so links
    // and any attached behavior remain intact.
    Array.prototype.forEach.call(popupContent.querySelectorAll('.agol-popup-fields'), function (fields) {
      if (!fields.querySelector('.agol-popup-field')) return;
      var table = document.createElement('table');
      table.className = 'bhumi-persil-data-table catalog-feature-data-table';
      var tbody = document.createElement('tbody');
      Array.prototype.forEach.call(fields.querySelectorAll(':scope > .agol-popup-field'), function (field) {
        var label = field.querySelector('.agol-popup-field-label');
        var value = field.querySelector('.agol-popup-field-value');
        if (!label || !value) return;
        var row = document.createElement('tr');
        var heading = document.createElement('th');
        var cell = document.createElement('td');
        heading.scope = 'row';
        while (label.firstChild) heading.appendChild(label.firstChild);
        while (value.firstChild) cell.appendChild(value.firstChild);
        row.appendChild(heading);
        row.appendChild(cell);
        tbody.appendChild(row);
      });
      if (!tbody.children.length) return;
      table.appendChild(tbody);
      fields.parentNode.replaceChild(table, fields);
    });
    Array.prototype.forEach.call(popupContent.querySelectorAll('.fsva-popup-fields'), function (fields) {
      var table = document.createElement('table');
      table.className = 'bhumi-persil-data-table catalog-feature-data-table fsva-feature-data-table';
      var tbody = document.createElement('tbody');
      Array.prototype.forEach.call(fields.children, function (field) {
        var label = field.querySelector('.fsva-popup-field-label');
        var value = field.querySelector('.fsva-popup-field-value');
        if (!label || !value) return;
        var row = document.createElement('tr');
        var heading = document.createElement('th');
        var cell = document.createElement('td');
        heading.scope = 'row';
        heading.textContent = label.textContent;
        var rank = field.querySelector('.fsva-popup-field-rank');
        if (rank) cell.appendChild(rank);
        cell.appendChild(value);
        row.appendChild(heading);
        row.appendChild(cell);
        tbody.appendChild(row);
      });
      if (!tbody.children.length) return;
      table.appendChild(tbody);
      fields.parentNode.replaceChild(table, fields);
    });
    popupContent.style.width = '100%';
    popupContent.style.maxWidth = 'none';
    popupContent.style.margin = '0';
    popupWrapper.style.width = '100%';
    popupWrapper.style.maxWidth = '100%';
    catalogPopupMovedContent = { popup: popup, container: popupContainer, wrapper: popupWrapper, popupContent: popupContent, popupContentStyle: popupContentStyle, popupWrapperStyle: popupWrapperStyle };
    card.appendChild(popupWrapper);
    var persilCard = content.querySelector('.bhumi-persil-detail-card');
    if (persilCard) {
      window.clearTimeout(bhumiPersilCenterTimer);
      bhumiPersilClickSeq++;
      bhumiPersilClearMapSelection();
    }
    content.innerHTML = '';
    content.appendChild(card);
    /* Sheet dipakai ulang untuk semua popup. Tanpa reset ini, card baru
       bisa terbuka pada posisi scroll card sebelumnya sehingga bagian atas
       popup terlihat terpotong. */
    var sheetBody = sheet.querySelector('.bhumi-persil-sheet-content');
    if (sheetBody) {
      sheetBody.scrollTop = 0;
      sheetBody.scrollLeft = 0;
    }
    map.closePopup(popup);
    if (window.SheetDrag) {
      if (!window.SheetDrag.isOpen('catalog-popup')) window.SheetDrag.buka('catalog-popup');
      else if (window.SheetDrag.isMinimized('catalog-popup')) window.SheetDrag.restore('catalog-popup');
      if (sheet.__updateMinimizeIcon) sheet.__updateMinimizeIcon();
    } else sheet.classList.add('is-open');
    sheet.setAttribute('aria-hidden', 'false');
    /* Popup PIHPS membuat grafik saat event popupopen. Event awal terjadi
       sebelum node dipindahkan dari popup Leaflet ke Detail Layer, sehingga
       Chart.js dapat mengukur canvas yang sudah tidak terlihat. Jalankan
       ulang listener layer setelah card berada di sheet yang terbuka. */
    if (card.classList.contains('gp-leaflet-popup') && popup._source && popup._source.fire) {
      window.requestAnimationFrame(function () {
        popup._source.fire('popupopen', { popup: popup }, false);
      });
    }
    if (!catalogPopupAdRequested) {
      window.clearTimeout(catalogPopupAdTimer);
      catalogPopupAdTimer = window.setTimeout(function () {
        if (!sheet.classList.contains('is-open') || sheet.classList.contains('is-minimized')) return;
        catalogPopupAdRequested = true;
        try {
          (window.adsbygoogle = window.adsbygoogle || []).push({});
        } catch (error) {
          catalogPopupAdRequested = false;
          if (window.console && console.warn) console.warn('[AdSense] Slot detail layer gagal dimuat:', error);
        }
      }, 550);
    }
    window.clearTimeout(catalogPopupCenterTimer);
    if (latlng) catalogPopupCenterTimer = window.setTimeout(function () {
      if (!sheet.classList.contains('is-open') || sheet.classList.contains('is-minimized')) return;
      if (typeof map.invalidateSize === 'function') map.invalidateSize({ pan: false });
      map.panTo(latlng, { animate: true, duration: 0.45 });
    }, 420);
    return true;
  }

  // Reuse the single Detail Layer sheet for details originating outside
  // Leaflet popups (for example, GeoPortal Hub GetFeatureInfo).
  window.showDetailLayerInMainSheet = function (contentNode, title) {
    if (!contentNode) return false;
    var sheet = ensureCatalogPopupSheet();
    var titleEl = sheet.querySelector('.bhumi-persil-sheet-title');
    var previousTitle = titleEl ? titleEl.textContent : 'Detail Administrasi';
    if (titleEl) titleEl.textContent = title || 'Detail Layer';
    var cards = sheet.querySelector('.catalog-popup-sheet-cards');
    var backButton = sheet.querySelector('.bhumi-persil-sheet-back');
    if (title && title.indexOf('Data Penduduk') !== -1 && cards.childNodes.length) {
      sheet.__detailBackState = {
        title: previousTitle,
        cards: Array.prototype.slice.call(cards.childNodes)
      };
      if (backButton) backButton.style.display = 'grid';
    } else {
      sheet.__detailBackState = null;
      if (backButton) backButton.style.display = 'none';
    }
    var card = document.createElement('div');
    card.className = 'catalog-popup-sheet-card';
    while (contentNode.firstChild) card.appendChild(contentNode.firstChild);
    cards.replaceChildren(card);
    var sheetBody = sheet.querySelector('.bhumi-persil-sheet-content');
    if (sheetBody) { sheetBody.scrollTop = 0; sheetBody.scrollLeft = 0; }
    if (window.SheetDrag) {
      if (!window.SheetDrag.isOpen('catalog-popup')) window.SheetDrag.buka('catalog-popup');
      else if (window.SheetDrag.isMinimized('catalog-popup')) window.SheetDrag.restore('catalog-popup');
      if (sheet.__updateMinimizeIcon) sheet.__updateMinimizeIcon();
    } else sheet.classList.add('is-open');
    sheet.setAttribute('aria-hidden', 'false');
    return true;
  };
  map.on('popupopen', function(e) {
    map.eachLayer(function(layer) {
      if (layer !== e.popup._source && layer._popup && layer._popup !== e.popup) {
        layer.closePopup();
      }
    });
    showCatalogPopupInSheet(e.popup);
  });

L.control.scale({
  position: 'bottomleft',
  maxWidth: 120,
  metric: true,
  imperial: false
}).addTo(map);

  var BMKG_SATELLITE_PROXY_PREFIX = 'https://kta-cors-proxy.ms-ruang-imajinasi.workers.dev/?url=';
  function bmkgSatelliteProxyUrl(url) {
    return BMKG_SATELLITE_PROXY_PREFIX + encodeURIComponent(url);
  }
  function bmkgSatelliteProxyTileUrl(url) {
    // Leaflet raster tiles are plain <img> requests; they do not need CORS.
    // Keep them on BMKG's host because its anti-bot edge can reject Worker
    // subrequests with 403 even when the same tile is viewable in a browser.
    return url;
  }
  function createBmkgSatelliteTileLayer(url, options) {
    return L.tileLayer(bmkgSatelliteProxyTileUrl(url), options || {});
  }
  window.bmkgSatelliteProxyUrl = bmkgSatelliteProxyUrl;
  window.bmkgSatelliteProxyTileUrl = bmkgSatelliteProxyTileUrl;
  window.createBmkgSatelliteTileLayer = createBmkgSatelliteTileLayer;

  const baseTileLayers = {
    'osm': L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: 'Mas Pannn'
    }),
    'esri-satellite': L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', {
      maxNativeZoom: 19,
      maxZoom: 22,
      attribution: 'Mas Pannn'
    }),
    'petadasar-bpn': L.TileLayer.wmsCached('https://petadasar.meritech.cloud/wms', {
      layers: 'petadasar',
      format: 'image/png',
      transparent: true,
      crs: L.CRS.EPSG3857,
      version: '1.3.0',
      /* tileSize WAJIB 256. Dengan 512, koordinat tile Leaflet berada di
       * grid 512px, sedangkan endpoint fallback
       * petadasar.meritech.cloud/tile/ memakai grid 256px. Akibatnya
       * petadasar-cache.js salah mengirim koordinat: server membalas
       * HTTP 200 berisi placeholder 776 B, bukan 47 KB data sebenarnya.
       * Placeholder itu diterima sebagai tile yang sukses, sehingga isinya
       * terlihat ter-zoom dan tidak sesuai basemap di bawahnya.
       * 256 juga memangkas piksel jadi seperempat sehingga jauh lebih
       * ringan di jaringan seluler. */
      tileSize: 256,
      keepBuffer: 1,
      updateWhenIdle: true,
      updateWhenZooming: false,
      /* XYZ hanya menyediakan tile z16-z21 (di luar itu server membalas
       * 404). Layer mengikuti rentang itu supaya tidak ada permintaan
       * yang pasti kosong. Peta global tetap bisa di-zoom 3-22. */
      maxZoom: 21,
      minZoom: 16,
      attribution: 'ATR/BPN'
    }),
    'landsat-agriculture': L.esri.imageMapLayer({
      url: 'https://landsat2.arcgis.com/arcgis/rest/services/Landsat/MS/ImageServer',
      renderingRule: { rasterFunction: 'Agriculture with DRA' },
      mosaicRule: {
        mosaicMethod: 'esriMosaicAttribute',
        sortField: 'Best',
        sortValue: '0',
        mosaicOperation: 'MT_FIRST'
      },
      format: 'jpgpng',
      opacity: 1,
      minZoom: 5,
      maxZoom: 19,
      attribution: 'Esri, USGS, NASA'
    }),
    'landsat-agriculture-v2': L.esri.imageMapLayer({
      url: 'https://landsat.arcgis.com/arcgis/rest/services/Landsat/MS/ImageServer',
      renderingRule: { rasterFunction: 'Agriculture with DRA' },
      mosaicRule: {
        mosaicMethod: 'esriMosaicAttribute',
        sortField: 'Best',
        sortValue: '0',
        mosaicOperation: 'MT_FIRST'
      },
      format: 'jpgpng',
      opacity: 1,
      minZoom: 5,
      maxZoom: 19,
      attribution: 'Esri, USGS, NASA'
    }),
    'sentinel2-l1c': L.esri.imageMapLayer({
      url: 'https://sentinel.arcgis.com/arcgis/rest/services/Sentinel2/ImageServer',
      renderingRule: { rasterFunction: 'Natural Color with DRA' },
      opacity: 1,
      minZoom: 4,
      maxZoom: 19,
      attribution: 'Sentinel-2 L1C &copy; Esri, European Commission, ESA, Amazon Web Services'
    }),
    'esri-dark-gray': L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}', {
      maxZoom: 19,
      attribution: 'Esri'
    }),
    'esri-topo': L.tileLayer('https://server.arcgisonline.com/arcgis/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}', {
      maxZoom: 19,
      attribution: 'Esri'
    }),
    'esri-terrain': L.tileLayer('https://server.arcgisonline.com/arcgis/rest/services/World_Terrain_Base/MapServer/tile/{z}/{y}/{x}', {
      maxZoom: 13,
      attribution: 'Esri'
    }),
    'esri-street': L.tileLayer('https://server.arcgisonline.com/arcgis/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}', {
      maxZoom: 19,
      attribution: 'Esri'
    }),
    'esri-shaded-relief': L.tileLayer('https://server.arcgisonline.com/arcgis/rest/services/World_Shaded_Relief/MapServer/tile/{z}/{y}/{x}', {
      maxZoom: 13,
      attribution: 'Esri'
    }),
    'esri-physical': L.tileLayer('https://server.arcgisonline.com/arcgis/rest/services/World_Physical_Map/MapServer/tile/{z}/{y}/{x}', {
      maxZoom: 8,
      attribution: 'Esri'
    }),
    'esri-natgeo': L.tileLayer('https://server.arcgisonline.com/arcgis/rest/services/NatGeo_World_Map/MapServer/tile/{z}/{y}/{x}', {
      maxZoom: 16,
      attribution: 'Esri'
    }),
    'rupabumi': L.tileLayer('https://geoservices.big.go.id/rbi/rest/services/BASEMAP/Rupabumi_Indonesia/MapServer/tile/{z}/{y}/{x}?blankTile=false', {
      maxZoom: 18,
      attribution: 'Mas Pannn'
    }),
    'google-maps': L.tileLayer('https://mt0.google.com/vt/lyrs=m&x={x}&y={y}&z={z}', {
      maxZoom: 19,
      attribution: 'Mas Pannn'
    }),
    'google-satellite-kh': L.tileLayer('https://khms{s}.google.com/kh/v=1015?x={x}&y={y}&z={z}', {
      subdomains: ['0', '1', '2', '3'],
      maxNativeZoom: 20,
      maxZoom: 22,
      attribution: 'Google'
    }),
    'modis-terra': L.tileLayer('https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/MODIS_Terra_CorrectedReflectance_TrueColor/default/{Time}/GoogleMapsCompatible_Level9/{z}/{y}/{x}.jpg', {
      maxNativeZoom: 12,
      maxZoom: 22,
      minZoom: 0,
      attribution: 'NASA GIBS',
      Time: new Date().toISOString().slice(0, 10)
    }),
    'modis-aqua': L.tileLayer('https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/MODIS_Aqua_CorrectedReflectance_TrueColor/default/{Time}/GoogleMapsCompatible_Level9/{z}/{y}/{x}.jpg', {
      maxNativeZoom: 12,
      maxZoom: 22,
      minZoom: 0,
      attribution: 'NASA GIBS',
      Time: new Date().toISOString().slice(0, 10)
    }),
    'viirs-noaa20': L.tileLayer('https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/VIIRS_NOAA20_CorrectedReflectance_TrueColor/default/{Time}/GoogleMapsCompatible_Level9/{z}/{y}/{x}.jpeg', {
      maxNativeZoom: 9,
      maxZoom: 22,
      minZoom: 0,
      Time: (function () { var d = new Date(); d.setDate(d.getDate() - 1); return d.toISOString().slice(0, 10); })(),
      attribution: 'NASA GIBS'
    }),
    'viirs-noaa21': L.tileLayer('https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/VIIRS_NOAA21_CorrectedReflectance_TrueColor/default/{Time}/GoogleMapsCompatible_Level9/{z}/{y}/{x}.jpeg', {
      maxNativeZoom: 9,
      maxZoom: 22,
      minZoom: 0,
      Time: (function () { var d = new Date(); d.setDate(d.getDate() - 1); return d.toISOString().slice(0, 10); })(),
      attribution: 'NASA GIBS'
    }),
    'viirs-snpp': L.tileLayer('https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/VIIRS_SNPP_CorrectedReflectance_TrueColor/default/{Time}/GoogleMapsCompatible_Level9/{z}/{y}/{x}.jpeg', {
      maxNativeZoom: 9,
      maxZoom: 22,
      minZoom: 0,
      Time: (function () { var d = new Date(); d.setDate(d.getDate() - 1); return d.toISOString().slice(0, 10); })(),
      attribution: 'NASA GIBS'
    }),
    'oci-pace': L.tileLayer('https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/OCI_PACE_True_Color/default/{Time}/GoogleMapsCompatible_Level7/{z}/{y}/{x}.jpeg', {
      maxNativeZoom: 7,
      maxZoom: 22,
      minZoom: 0,
      Time: (function () { var d = new Date(); d.setDate(d.getDate() - 1); return d.toISOString().slice(0, 10); })(),
      attribution: 'NASA GIBS'
    }),
    'bmkg-himawari': createBmkgSatelliteTileLayer('https://satellite.bmkg.go.id/api22/tile/{z}/{x}/{y}.png?tiletype=himawari9&modelname=himawari9&param=EH&baserun=', {
      maxNativeZoom: 10,
      maxZoom: 22,
      minZoom: 3,
      tms: true,
      attribution: 'BMKG Himawari-9'
    }),
    'bmkg-himawari-nc': createBmkgSatelliteTileLayer('https://satellite.bmkg.go.id/api22/tile/{z}/{x}/{y}.png?tiletype=himawari9&modelname=himawari9&param=NC&baserun=', {
      maxNativeZoom: 10,
      maxZoom: 22,
      minZoom: 3,
      tms: true,
      attribution: 'BMKG Himawari-9 Natural Color'
    }),
    'bmkg-himawari-wv': createBmkgSatelliteTileLayer('https://satellite.bmkg.go.id/api22/tile/{z}/{x}/{y}.png?tiletype=himawari9&modelname=himawari9&param=WV&baserun=', {
      maxNativeZoom: 10,
      maxZoom: 22,
      minZoom: 3,
      tms: true,
      attribution: 'BMKG Himawari-9 Water Vapor'
    }),
    'bmkg-himawari-rp': createBmkgSatelliteTileLayer('https://satellite.bmkg.go.id/api22/tile/{z}/{x}/{y}.png?tiletype=himawari9&modelname=himawari9&param=RP&baserun=', {
      maxNativeZoom: 10,
      maxZoom: 22,
      minZoom: 3,
      tms: true,
      attribution: 'BMKG Himawari-9 Rainfall'
    }),
    'bmkg-himawari-sw': createBmkgSatelliteTileLayer('https://satellite.bmkg.go.id/api22/tile/{z}/{x}/{y}.png?tiletype=himawari9&modelname=himawari9&param=SW&baserun=', {
      maxNativeZoom: 10,
      maxZoom: 22,
      minZoom: 3,
      tms: true,
      attribution: 'BMKG Himawari-9 Shortwave IR'
    }),
    'bmkg-himawari-sm': createBmkgSatelliteTileLayer('https://satellite.bmkg.go.id/api22/tile/{z}/{x}/{y}.png?tiletype=himawari9&modelname=himawari9&param=SM&baserun=', {
      maxNativeZoom: 10,
      maxZoom: 22,
      minZoom: 3,
      tms: true,
      attribution: 'BMKG Himawari-9 SST'
    }),
    'bmkg-himawari-va': createBmkgSatelliteTileLayer('https://satellite.bmkg.go.id/api22/tile/{z}/{x}/{y}.png?tiletype=himawari9&modelname=himawari9&param=VA&baserun=', {
      maxNativeZoom: 10,
      maxZoom: 22,
      minZoom: 3,
      tms: true,
      attribution: 'BMKG Himawari-9 Volcanic Ash'
    }),
    'bmkg-himawari-vs': createBmkgSatelliteTileLayer('https://satellite.bmkg.go.id/api22/tile/{z}/{x}/{y}.png?tiletype=himawari9&modelname=himawari9&param=VS&baserun=', {
      maxNativeZoom: 10,
      maxZoom: 22,
      minZoom: 3,
      tms: true,
      attribution: 'BMKG Himawari-9 Visible'
    }),
    'bmkg-himawari-fd': createBmkgSatelliteTileLayer('https://satellite.bmkg.go.id/api22/tile/{z}/{x}/{y}.png?tiletype=himawari9&modelname=himawari9fd&param=EH&baserun=', {
      maxNativeZoom: 10,
      maxZoom: 22,
      minZoom: 3,
      tms: true,
      attribution: 'BMKG Himawari-9 FD'
    }),
    'bmkg-himawari-hires': createBmkgSatelliteTileLayer('https://satellite.bmkg.go.id/api22/tile/{z}/{x}/{y}.png?tiletype=himawari9&modelname=himawari9hires&param=VS&baserun=', {
      maxNativeZoom: 10,
      maxZoom: 22,
      minZoom: 3,
      tms: true,
      attribution: 'BMKG Himawari-9 Hi-Res'
    }),
    'bmkg-gk2a': createBmkgSatelliteTileLayer('https://satellite.bmkg.go.id/api22/tile/{z}/{x}/{y}.png?tiletype=himawari9&modelname=gk2a&param=EH&baserun=', {
      maxNativeZoom: 10,
      maxZoom: 22,
      minZoom: 3,
      tms: true,
      attribution: 'BMKG GK-2A IR'
    }),
    'bmkg-gk2a-wv': createBmkgSatelliteTileLayer('https://satellite.bmkg.go.id/api22/tile/{z}/{x}/{y}.png?tiletype=himawari9&modelname=gk2a&param=WV&baserun=', {
      maxNativeZoom: 10,
      maxZoom: 22,
      minZoom: 3,
      tms: true,
      attribution: 'BMKG GK-2A Water Vapor'
    }),
    'bmkg-gk2a-rp': createBmkgSatelliteTileLayer('https://satellite.bmkg.go.id/api22/tile/{z}/{x}/{y}.png?tiletype=himawari9&modelname=gk2a&param=RP&baserun=', {
      maxNativeZoom: 10,
      maxZoom: 22,
      minZoom: 3,
      tms: true,
      attribution: 'BMKG GK-2A Rainfall'
    }),
    'nowcoast-visible-imagery': L.tileLayer.wms('https://nowcoast.noaa.gov/geoserver/satellite/wms', {
      layers: 'global_visible_imagery_mosaic',
      format: 'image/png',
      transparent: true,
      version: '1.3.0',
      crs: L.CRS.EPSG3857,
      tileSize: 256,
      maxNativeZoom: 18,
      keepBuffer: 1,
      updateWhenIdle: true,
      updateWhenZooming: false
    }),
    'noaa-true-color': L.tileLayer('https://gis.nnvl.noaa.gov/arcgis/rest/services/TRUE/TRUE_current/ImageServer/tile/{z}/{y}/{x}', {
      maxZoom: 19,
      minZoom: 0,
      attribution: 'NOAA NNVL True Color'
    }),
    'noaa-goes-ir': L.tileLayer('https://gis.nnvl.noaa.gov/arcgis/rest/services/GOES/GOES_current/ImageServer/tile/{z}/{y}/{x}', {
      maxZoom: 19,
      minZoom: 0,
      attribution: 'NOAA NNVL GOES IR'
    }),
    'sentinel2': L.tileLayer('https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless_3857/default/GoogleMapsCompatible/{z}/{y}/{x}.jpg', {
      maxNativeZoom: 13,
      maxZoom: 22,
      minZoom: 0,
      attribution: 'Sentinel-2 cloudless by EOX'
    }),
    'eox-s2cloudless-2024': L.tileLayer('https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless-2024_3857/default/g/{z}/{y}/{x}.jpeg', {
      maxNativeZoom: 14,
      maxZoom: 22,
      minZoom: 0,
      attribution: 'EOX - Sentinel-2 cloudless 2024'
    }),
    'eox-blackmarble': L.tileLayer('https://tiles.maps.eox.at/wmts/1.0.0/blackmarble_3857/default/g/{z}/{y}/{x}.jpg', {
      maxNativeZoom: 12,
      maxZoom: 22,
      minZoom: 0,
      attribution: 'NASA Black Marble - EOX'
    }),
    'eox-terrain-light': L.tileLayer('https://tiles.maps.eox.at/wmts/1.0.0/terrain-light_3857/default/g/{z}/{y}/{x}.jpg', {
      maxNativeZoom: 12,
      maxZoom: 22,
      minZoom: 0,
      attribution: 'EOX Terrain Light'
    })
  };

  Object.keys(baseTileLayers).forEach(function (id) {
    if (id.indexOf('bmkg-himawari') !== 0 && id.indexOf('bmkg-gk2a') !== 0) return;
    baseTileLayers[id].options.pane = 'bmkgSatellitePane';
    baseTileLayers[id].options.className = 'bmkg-satellite-overlay-tile';
  });

  const airVisualLayers = {
    'airvisual-pm25': L.tileLayer('https://osm.airvisual.net/cog/pm25/tiles/{z}/{x}/{y}.png', { maxZoom: 12, minZoom: 0, opacity: 0.7, attribution: 'AirVisual' }),
    'airvisual-pm10': L.tileLayer('https://osm.airvisual.net/cog/pm10/tiles/{z}/{x}/{y}.png', { maxZoom: 12, minZoom: 0, opacity: 0.7, attribution: 'AirVisual' }),
    'airvisual-o3': L.tileLayer('https://osm.airvisual.net/cog/o3/tiles/{z}/{x}/{y}.png', { maxZoom: 12, minZoom: 0, opacity: 0.7, attribution: 'AirVisual' }),
    'airvisual-no2': L.tileLayer('https://osm.airvisual.net/cog/no2/tiles/{z}/{x}/{y}.png', { maxZoom: 12, minZoom: 0, opacity: 0.7, attribution: 'AirVisual' }),
    'airvisual-so2': L.tileLayer('https://osm.airvisual.net/cog/so2/tiles/{z}/{x}/{y}.png', { maxZoom: 12, minZoom: 0, opacity: 0.7, attribution: 'AirVisual' }),
    'airvisual-co': L.tileLayer('https://osm.airvisual.net/cog/co/tiles/{z}/{x}/{y}.png', { maxZoom: 12, minZoom: 0, opacity: 0.7, attribution: 'AirVisual' })
  };

  function _omiDate(offset) {
    var d = new Date();
    d.setDate(d.getDate() + (offset || -1));
    return d.toISOString().slice(0, 10);
  }
  var omiLayers = {
    'omi-aerosol-index': L.tileLayer('https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/OMI_Aerosol_Index/default/' + _omiDate(-1) + '/GoogleMapsCompatible_Level6/{z}/{y}/{x}.png', {
      maxZoom: 6, minZoom: 0, opacity: 0.75, attribution: 'NASA GIBS OMI'
    }),
    'omi-so2': L.tileLayer('https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/OMI_SO2_Lower_Troposphere/default/' + _omiDate(-2) + '/GoogleMapsCompatible_Level6/{z}/{y}/{x}.png', {
      maxZoom: 5, minZoom: 0, opacity: 0.75, attribution: 'NASA GIBS OMI'
    }),
    'omi-no2': L.tileLayer('https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/OMI_Nitrogen_Dioxide_Tropo_Column/default/' + _omiDate(-8) + '/GoogleMapsCompatible_Level6/{z}/{y}/{x}.png', {
      maxZoom: 5, minZoom: 0, opacity: 0.75, attribution: 'NASA GIBS OMI'
    }),
    'omi-aod-abs': L.tileLayer('https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/OMI_Absorbing_Aerosol_Optical_Depth/default/' + _omiDate(-1) + '/GoogleMapsCompatible_Level6/{z}/{y}/{x}.png', {
      maxZoom: 6, minZoom: 0, opacity: 0.75, attribution: 'NASA GIBS OMI'
    }),
    'omi-modis-terra-aod': L.tileLayer('https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/MODIS_Terra_Aerosol/default/' + _omiDate(-1) + '/GoogleMapsCompatible_Level6/{z}/{y}/{x}.png', {
      maxZoom: 6, minZoom: 0, opacity: 0.75, attribution: 'NASA GIBS MODIS Terra'
    }),
    'omi-modis-aqua-aod': L.tileLayer('https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/MODIS_Aqua_Aerosol/default/' + _omiDate(-1) + '/GoogleMapsCompatible_Level6/{z}/{y}/{x}.png', {
      maxZoom: 6, minZoom: 0, opacity: 0.75, attribution: 'NASA GIBS MODIS Aqua'
    }),
    'omi-so2-pbl': L.tileLayer('https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/OMI_SO2_Planetary_Boundary_Layer/default/' + _omiDate(-2) + '/GoogleMapsCompatible_Level6/{z}/{y}/{x}.png', {
      maxZoom: 6, minZoom: 0, opacity: 0.75, attribution: 'NASA GIBS OMI'
    }),
    'omps-noaa20-so2-lt': L.tileLayer('https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/OMPS_NOAA20_SO2_Lower_Troposphere/default/' + _omiDate(-2) + '/GoogleMapsCompatible_Level6/{z}/{y}/{x}.png', {
      maxZoom: 6, minZoom: 0, opacity: 0.75, attribution: 'NASA GIBS OMPS NOAA-20'
    })
  };
  window.omiLayers = omiLayers;

  /* ── GHRSST SST Anomaly (NASA GIBS WMS) ── */
  var _ghrsstLayer = null;
  var _ghrsstCtrl = null;
  var _ghrsstCurrentOffset = 2;
  var GHRSST_START = '2002-07-01';
  var GHRSST_MIN_OFFSET = 2;

  function _ghrsstDateStr(offsetDays) {
    var d = new Date();
    d.setDate(d.getDate() - offsetDays);
    return d.toISOString().slice(0, 10);
  }
  function _ghrsstMaxOffset() {
    var start = new Date(GHRSST_START);
    var now = new Date();
    return Math.max(GHRSST_MIN_OFFSET, Math.floor((now - start) / 864e5) - 2);
  }
  function _ghrsstApply() {
    var ds = _ghrsstDateStr(_ghrsstCurrentOffset);
    if (_ghrsstLayer) _ghrsstLayer.setParams({ time: ds });
    if (_ghrsstCtrl && _ghrsstCtrl._dateEl) _ghrsstCtrl._dateEl.textContent = ds;
    if (_ghrsstCtrl && _ghrsstCtrl._slider) _ghrsstCtrl._slider.value = String(_ghrsstCurrentOffset);
  }

  function _createGhrsstTimeSlider() {
    if (_ghrsstCtrl) return;
    var maxOff = _ghrsstMaxOffset();
    _ghrsstCurrentOffset = GHRSST_MIN_OFFSET;

    _ghrsstCtrl = L.control({ position: 'bottomcenter' });
    _ghrsstCtrl.onAdd = function () {
      var wrap = L.DomUtil.create('div', 'ghrsst-time-slider-wrap');
      L.DomEvent.disableClickPropagation(wrap);
      L.DomEvent.disableScrollPropagation(wrap);

      var controlsRow = L.DomUtil.create('div', 'ghrsst-ts-controls', wrap);

      var prevBtn = L.DomUtil.create('button', 'ghrsst-ts-btn ghrsst-ts-prev', controlsRow);
      prevBtn.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 18 9 12 15 6"/></svg>';
      prevBtn.title = 'Lebih baru';

      var sliderWrap = L.DomUtil.create('div', 'ghrsst-ts-slider-wrap', controlsRow);
      var slider = L.DomUtil.create('input', 'ghrsst-ts-slider', sliderWrap);
      slider.type = 'range';
      slider.min = String(GHRSST_MIN_OFFSET);
      slider.max = String(maxOff);
      slider.value = String(GHRSST_MIN_OFFSET);
      slider.step = '1';

      var nextBtn = L.DomUtil.create('button', 'ghrsst-ts-btn ghrsst-ts-next', controlsRow);
      nextBtn.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 18 15 12 9 6"/></svg>';
      nextBtn.title = 'Lebih lama';

      var infoRow = L.DomUtil.create('div', 'ghrsst-ts-info', wrap);
      var dateDisplay = L.DomUtil.create('span', 'ghrsst-ts-date', infoRow);
      dateDisplay.textContent = _ghrsstDateStr(1);

      var layerLabel = L.DomUtil.create('span', 'ghrsst-ts-layer', infoRow);
      layerLabel.textContent = 'GHRSST SST Anomaly';

      slider.addEventListener('input', function () {
        _ghrsstCurrentOffset = parseInt(this.value, 10);
        _ghrsstApply();
      });
      prevBtn.addEventListener('click', function (e) {
        e.stopPropagation();
        if (_ghrsstCurrentOffset > GHRSST_MIN_OFFSET) {
          _ghrsstCurrentOffset--;
          _ghrsstApply();
        }
      });
      nextBtn.addEventListener('click', function (e) {
        e.stopPropagation();
        if (_ghrsstCurrentOffset < maxOff) {
          _ghrsstCurrentOffset++;
          _ghrsstApply();
        }
      });

      _ghrsstCtrl._dateEl = dateDisplay;
      _ghrsstCtrl._slider = slider;
      return wrap;
    };

    ensureBottomCenterControlCorner();
    _ghrsstCtrl.addTo(map);
  }
  function _removeGhrsstTimeSlider() {
    if (_ghrsstCtrl) {
      map.removeControl(_ghrsstCtrl);
      _ghrsstCtrl = null;
    }
  }

  function ensureBottomCenterControlCorner() {
    if (map._controlCorners.bottomcenter) return;
    map._controlCorners.bottomcenter = L.DomUtil.create('div', 'leaflet-bottom leaflet-center', map._controlContainer);
  }

  function toggleGhrsstSstAnomali(visible) {
    if (visible) {
      if (_ghrsstLayer && map.hasLayer(_ghrsstLayer)) return;
      var dateStr = _ghrsstDateStr(GHRSST_MIN_OFFSET);
      _ghrsstLayer = L.tileLayer.wms('https://gibs.earthdata.nasa.gov/wms/epsg3857/best/wms.cgi', {
        layers: 'GHRSST_L4_MUR_Sea_Surface_Temperature_Anomalies',
        format: 'image/png',
        transparent: true,
        crs: L.CRS.EPSG3857,
        attribution: 'NASA GIBS / GHRSST',
        opacity: 0.75,
        version: '1.3.0',
        time: dateStr
      }).addTo(map);
      _createGhrsstTimeSlider();
      showGhrsstLegend();
    } else {
      if (_ghrsstLayer && map.hasLayer(_ghrsstLayer)) map.removeLayer(_ghrsstLayer);
      _ghrsstLayer = null;
      _removeGhrsstTimeSlider();
      hideGhrsstLegend();
    }
  }
  window.toggleGhrsstSstAnomali = toggleGhrsstSstAnomali;

  function showGhrsstLegend() {
    if (typeof addUnifiedLegend !== 'function') return;
    var existing = document.querySelector('[data-legend-id="ghrsst-sst"]');
    if (existing) existing.remove();
    var el = L.DomUtil.create('div', 'omi-legend leaflet-bar');
    L.DomEvent.disableClickPropagation(el);
    L.DomEvent.disableScrollPropagation(el);
    var titleEl = L.DomUtil.create('div', 'omi-legend-title', el);
    titleEl.textContent = 'SST Anomaly (GHRSST MUR)';
    var bar = L.DomUtil.create('div', 'himawari-legend-bar', el);
    bar.style.background = 'linear-gradient(90deg,#08306b,#08519c,#2171b5,#4292c6,#6baed6,#9ecae1,#c6dbef,#f7fbff,#fee0d2,#fcbba1,#fc9272,#fb6a4a,#ef3b2c,#cb181d,#a50f15,#67000d)';
    bar.style.height = '14px';
    bar.style.borderRadius = '3px';
    var labelsRow = L.DomUtil.create('div', 'himawari-legend-labels', el);
    labelsRow.style.display = 'flex';
    labelsRow.style.justifyContent = 'space-between';
    labelsRow.style.fontSize = '10px';
    ['-4', '-3', '-2', '-1', '0', '+1', '+2', '+3', '+4'].forEach(function (lbl) {
      var span = document.createElement('span');
      span.textContent = lbl;
      labelsRow.appendChild(span);
    });
    var unitEl = L.DomUtil.create('div', 'himawari-legend-unit', el);
    unitEl.textContent = '°C dari rata-rata | Resolusi: 1km | Sumber: NASA GIBS / GHRSST MUR';
    addUnifiedLegend('ghrsst-sst', typeof createLegendWithToggle === 'function' ? createLegendWithToggle(el) : el);
  }
  function hideGhrsstLegend() {
    if (typeof removeUnifiedLegend === 'function') removeUnifiedLegend('ghrsst-sst');
  }

  var _activeOmiLegendKey = null;
  var _omiLegendControl = null;

  var OMI_LEGEND_DATA = {
    'omi-aerosol-index': {
      imgUrl: 'https://gibs.earthdata.nasa.gov/legends/OMI_Aerosol_Index_H.svg',
      title: 'UV Aerosol Index (OMI)'
    },
    'omi-so2': {
      imgUrl: 'https://gibs.earthdata.nasa.gov/legends/OMI_SO2_Lower_Troposphere_H.svg',
      title: 'SO\u2082 Troposphere Bawah (OMI)'
    },
    'omi-no2': {
      imgUrl: 'https://gibs.earthdata.nasa.gov/legends/OMI_Nitrogen_Dioxide_Tropo_Column_H.svg',
      title: 'NO\u2082 Tropospheric Column (OMI)'
    },
    'omi-aod-abs': {
      imgUrl: 'https://gibs.earthdata.nasa.gov/legends/OMI_Absorbing_Aerosol_Optical_Depth_H.svg',
      title: 'Absorbing AOD Near-UV (OMI)'
    },
    'omi-modis-terra-aod': {
      custom: true,
      title: 'Aerosol Optical Depth (MODIS Terra)',
      gradient: 'linear-gradient(90deg,#ffffcc,#c7e9b4,#7fcdbb,#41b6c4,#1d91c0,#225ea8,#0c2c84)',
      labels: ['0.0', '0.1', '0.2', '0.3', '0.5', '1.0', '2.0+'],
      unit: 'AOD 550nm | Resolusi: 10km | Sumber: NASA GIBS / MODIS Terra'
    },
    'omi-modis-aqua-aod': {
      custom: true,
      title: 'Aerosol Optical Depth (MODIS Aqua)',
      gradient: 'linear-gradient(90deg,#ffffcc,#c7e9b4,#7fcdbb,#41b6c4,#1d91c0,#225ea8,#0c2c84)',
      labels: ['0.0', '0.1', '0.2', '0.3', '0.5', '1.0', '2.0+'],
      unit: 'AOD 550nm | Resolusi: 10km | Sumber: NASA GIBS / MODIS Aqua'
    },
    'omi-so2-pbl': {
      imgUrl: 'https://gibs.earthdata.nasa.gov/legends/OMI_SO2_Planetary_Boundary_Layer_H.svg',
      title: 'SO\u2082 Planetary Boundary Layer (OMI)'
    },
    'omps-noaa20-so2-lt': {
      custom: true,
      title: 'SO\u2082 Lower Troposphere (OMPS NOAA-20)',
      gradient: 'linear-gradient(90deg,#f7fbff,#deebf7,#c6dbef,#9ecae1,#6baed6,#4292c6,#2171b5,#08519c,#08306b)',
      labels: ['-0.5', '0.0', '0.5', '1.0', '2.0', '3.0', '5.0+'],
      unit: 'SO\u2082 DU | Resolusi: 13.5x24km | Sumber: NASA GIBS / OMPS NOAA-20'
    }
  };

  function showOmiLegend(key) {
    hideOmiLegend();
    if (typeof addUnifiedLegend !== 'function') return;
    var d = OMI_LEGEND_DATA[key];
    if (!d) return;
    var el = L.DomUtil.create('div', 'omi-legend leaflet-bar');
    L.DomEvent.disableClickPropagation(el);
    L.DomEvent.disableScrollPropagation(el);
    var titleEl = L.DomUtil.create('div', 'omi-legend-title', el);
    titleEl.textContent = d.title;
    if (d.custom) {
      var bar = L.DomUtil.create('div', 'himawari-legend-bar', el);
      bar.style.background = d.gradient;
      bar.style.height = '14px';
      bar.style.borderRadius = '3px';
      var labelsRow = L.DomUtil.create('div', 'himawari-legend-labels', el);
      labelsRow.style.display = 'flex';
      labelsRow.style.justifyContent = 'space-between';
      labelsRow.style.fontSize = '10px';
      (d.labels || []).forEach(function (lbl) {
        var span = document.createElement('span');
        span.textContent = lbl;
        labelsRow.appendChild(span);
      });
      if (d.unit) {
        var unitEl = L.DomUtil.create('div', 'himawari-legend-unit', el);
        unitEl.textContent = d.unit;
      }
    } else {
      var imgEl = L.DomUtil.create('img', 'omi-legend-img', el);
      imgEl.src = d.imgUrl;
      imgEl.alt = d.title;
      imgEl.style.width = '280px';
    }
    addUnifiedLegend('omi', typeof createLegendWithToggle === 'function' ? createLegendWithToggle(el) : el);
    _omiLegendControl = true;
  }

  function hideOmiLegend() {
    if (typeof removeUnifiedLegend === 'function') removeUnifiedLegend('omi');
    _omiLegendControl = null;
  }

  function refreshOmiPresentation() {
    var activeKeys = Object.keys(omiLayers).filter(function (key) { return map.hasLayer(omiLayers[key]); });
    if (!activeKeys.length) {
      _activeOmiLegendKey = null;
      hideOmiLegend();
      return;
    }
    if (activeKeys.indexOf(_activeOmiLegendKey) === -1) _activeOmiLegendKey = activeKeys[0];
    showOmiLegend(_activeOmiLegendKey);
  }

  function toggleOmiLayer(key, visible) {
    var layer = omiLayers[key];
    if (!layer) return;
    if (visible) {
      layer.addTo(map);
      _activeOmiLegendKey = key;
    } else if (map.hasLayer(layer)) {
      map.removeLayer(layer);
    }
    refreshOmiPresentation();
  }
  window.toggleOmiLayer = toggleOmiLayer;

  let currentBasemapName = 'google-maps';
  window.currentBasemapName = currentBasemapName;
  let baseBasemapName = 'esri-dark-gray';
  let currentRdtrOpacity = 0.8;

  function getYesterdayDate() {
    var d = new Date();
    d.setDate(d.getDate() - 1);
    return d.toISOString().slice(0, 10);
  }

  function getTwoDaysAgoDate() {
    var d = new Date();
    d.setDate(d.getDate() - 2);
    return d.toISOString().slice(0, 10);
  }

  function getGibsDateUrl(layerId, ext, dateStr, level) {
    var lvl = level || 9;
    return 'https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/' + layerId + '/default/' + dateStr + '/GoogleMapsCompatible_Level' + lvl + '/{z}/{y}/{x}.' + ext;
  }

  var BMKG_TILETYPE = {
    'bmkg-himawari': 'himawari9',
    'bmkg-himawari-nc': 'himawari9',
    'bmkg-himawari-wv': 'himawari9',
    'bmkg-himawari-rp': 'himawari9',
    'bmkg-himawari-sw': 'himawari9',
    'bmkg-himawari-sm': 'himawari9',
    'bmkg-himawari-va': 'himawari9',
    'bmkg-himawari-vs': 'himawari9',
    'bmkg-himawari-fd': 'himawari9fd',
    'bmkg-himawari-hires': 'himawari9hires',
    'bmkg-gk2a': 'gk2a',
    'bmkg-gk2a-wv': 'gk2a',
    'bmkg-gk2a-rp': 'gk2a'
  };
  var BMKG_PARAMS = {
    'bmkg-himawari': 'EH',
    'bmkg-himawari-nc': 'NC',
    'bmkg-himawari-wv': 'WV',
    'bmkg-himawari-rp': 'RP',
    'bmkg-himawari-sw': 'SW',
    'bmkg-himawari-sm': 'SM',
    'bmkg-himawari-va': 'VA',
    'bmkg-himawari-vs': 'VS',
    'bmkg-himawari-fd': 'EH',
    'bmkg-himawari-hires': 'VS',
    'bmkg-gk2a': 'EH',
    'bmkg-gk2a-wv': 'WV',
    'bmkg-gk2a-rp': 'RP'
  };
  window._bmkgModelrunCache = null;

  var _noaaBoundaryLayer = null;
  var NOAA_BASEMAPS = ['noaa-true-color', 'noaa-goes-ir'];

  var petadasarIndexLayer = L.tileLayer(
    'https://petadasar.atrbpn.go.id/main/tmi/{x}/{y}/{z}/' + new Date().getFullYear() + '/0',
    { minZoom: 5, maxZoom: 19, pane: 'overlayPane', attribution: 'MDP ATR/BPN' }
  );

  function loadNoaaBoundary() {
    if (_noaaBoundaryLayer) { _noaaBoundaryLayer.addTo(map); return; }
    var xhr = new XMLHttpRequest();
    xhr.open('GET', 'assets/data/bps/geojson/provinsi.geojson', true);
    xhr.onreadystatechange = function () {
      if (xhr.readyState !== 4) return;
      if (xhr.status >= 200 && xhr.status < 300) {
        try {
          var geojson = JSON.parse(xhr.responseText);
          _noaaBoundaryLayer = L.geoJSON(geojson, {
            style: { color: '#ffeb3b', weight: 2, opacity: 0.8, fillColor: '#ffeb3b', fillOpacity: 0 },
            interactive: false
          }).addTo(map);
        } catch (e) {}
      }
    };
    xhr.send();
  }

  function removeNoaaBoundary() {
    if (_noaaBoundaryLayer && map.hasLayer(_noaaBoundaryLayer)) {
      map.removeLayer(_noaaBoundaryLayer);
    }
  }

  // ── Toast Notification ──
  var _toastEl = null;
  var _toastTimer = null;
  var _tileErrorFired = {};

  function showMapToast(msg, type) {
    if (_toastEl) { _toastEl.remove(); clearTimeout(_toastTimer); }
    var el = document.createElement('div');
    el.className = 'map-toast' + (type === 'warn' ? ' toast-warn' : type === 'info' ? ' toast-info' : type === 'success' ? ' toast-success' : type === 'error' ? ' toast-error' : '');
    el.textContent = msg;
    var quickLayer = document.getElementById('quickLayerBar');
    if (quickLayer && quickLayer.getClientRects().length) {
      var rect = quickLayer.getBoundingClientRect();
      el.classList.add('map-toast-under-quicklayer');
      el.style.setProperty('--map-toast-top', Math.round(rect.bottom + 8) + 'px');
      el.style.setProperty('--map-toast-left', Math.round(rect.left + rect.width / 2) + 'px');
    }
    document.body.appendChild(el);
    _toastEl = el;
    _toastTimer = setTimeout(function () { el.remove(); _toastEl = null; }, 4000);
  }
  window.showMapToast = showMapToast;

  var SATELLITE_ERROR_MSG = {
    'bmkg-himawari': 'Citra BMKG Himawari-9 tidak tersedia saat ini.',
    'bmkg-himawari-nc': 'Citra BMKG Himawari-9 Natural Color tidak tersedia.',
    'bmkg-himawari-wv': 'Citra BMKG Himawari-9 Water Vapor tidak tersedia.',
    'bmkg-himawari-rp': 'Citra BMKG Himawari-9 Rainfall tidak tersedia.',
    'bmkg-himawari-sw': 'Citra BMKG Himawari-9 Shortwave IR tidak tersedia.',
    'bmkg-himawari-sm': 'Citra BMKG Himawari-9 SST tidak tersedia.',
    'bmkg-himawari-va': 'Citra BMKG Himawari-9 Volcanic Ash tidak tersedia.',
    'bmkg-himawari-vs': 'Citra BMKG Himawari-9 Visible tidak tersedia.',
    'bmkg-himawari-fd': 'Citra BMKG Himawari-9 Full Disk tidak tersedia.',
    'bmkg-himawari-hires': 'Citra BMKG Himawari-9 Hi-Res tidak tersedia.',
    'bmkg-gk2a': 'Citra BMKG GK-2A tidak tersedia saat ini.',
    'bmkg-gk2a-wv': 'Citra BMKG GK-2A Water Vapor tidak tersedia.',
    'bmkg-gk2a-rp': 'Citra BMKG GK-2A Rainfall tidak tersedia.',
    'modis-terra': 'Citra NASA GIBS MODIS Terra tidak tersedia.',
    'modis-aqua': 'Citra NASA GIBS MODIS Aqua tidak tersedia.',
    'viirs-noaa20': 'Citra NASA GIBS VIIRS NOAA-20 tidak tersedia.',
    'viirs-noaa21': 'Citra NASA GIBS VIIRS NOAA-21 tidak tersedia.',
    'viirs-snpp': 'Citra NASA GIBS VIIRS SNPP tidak tersedia.',
    'oci-pace': 'Citra NASA GIBS OCI PACE tidak tersedia.',
    'chlorophyll-a': 'Citra NASA GIBS Chlorophyll-a tidak tersedia.',
    'par': 'Citra NASA GIBS PAR tidak tersedia.',
    'noaa-true-color': 'Citra NOAA True Color tidak tersedia.',
    'noaa-goes-ir': 'Citra NOAA GOES IR tidak tersedia.',
    'sentinel2-l1c': 'Citra Sentinel-2 L1C dari Esri tidak tersedia saat ini.'
  };

  var SATELLITE_TILES = ['bmkg-himawari', 'bmkg-himawari-nc', 'bmkg-himawari-wv', 'bmkg-himawari-rp', 'bmkg-himawari-sw', 'bmkg-himawari-sm', 'bmkg-himawari-va', 'bmkg-himawari-vs', 'bmkg-himawari-fd', 'bmkg-himawari-hires',     'bmkg-gk2a', 'bmkg-gk2a-wv', 'bmkg-gk2a-rp',
    'modis-terra', 'modis-aqua', 'viirs-noaa20', 'viirs-noaa21',     'viirs-snpp', 'oci-pace',
    'noaa-true-color', 'noaa-goes-ir', 'sentinel2'];
  var _bmkgSatelliteOverlayState = Object.create(null);
  var _bmkgSatelliteOpacityState = Object.create(null);
  var _bmkgSatelliteRuns = Object.create(null);
  var _bmkgSatelliteFrameSelection = Object.create(null);
  var _bmkgSatelliteFollowLatest = Object.create(null);
  var _bmkgSatelliteRunsRequest = null;
  var _bmkgSatelliteRunsRefreshTimer = null;
  window.isBmkgSatelliteOverlayActive = function () {
    return Object.keys(_bmkgSatelliteOverlayState).some(function (id) { return !!_bmkgSatelliteOverlayState[id]; });
  };

  function setBmkgSatelliteOpacity(id, value) {
    var layer = baseTileLayers[id];
    if (!layer || (id.indexOf('bmkg-himawari') !== 0 && id.indexOf('bmkg-gk2a') !== 0)) return;
    var opacity = Math.max(0, Math.min(100, Number(value)));
    if (!Number.isFinite(opacity)) return;
    _bmkgSatelliteOpacityState[id] = opacity;
    if (layer.setOpacity) layer.setOpacity(opacity / 100);
  }

  function bmkgSatelliteFrameLabel(timestamp) {
    if (!timestamp) return 'Waktu tidak tersedia';
    var date = new Date(timestamp);
    if (Number.isNaN(date.getTime())) return String(timestamp);
    return date.toLocaleString('id-ID', {
      timeZone: 'Asia/Jakarta', day: '2-digit', month: 'short', year: 'numeric',
      hour: '2-digit', minute: '2-digit', hour12: false
    }) + ' WIB';
  }

  function applyBmkgSatelliteFrame(id, timestamp) {
    var layer = baseTileLayers[id];
    var modelName = BMKG_TILETYPE[id];
    if (!layer || !modelName || !timestamp) return;
    var param = BMKG_PARAMS[id] || 'EH';
    var url = 'https://satellite.bmkg.go.id/api22/tile/{z}/{x}/{y}.png?tiletype=himawari9&modelname=' + modelName + '&param=' + param + '&baserun=' + encodeURIComponent(timestamp);
    layer.setUrl(bmkgSatelliteProxyTileUrl(url));
  }

  function guessedBmkgSatelliteFrame() {
    var frameTime = new Date();
    frameTime.setUTCMinutes(Math.floor(frameTime.getUTCMinutes() / 10) * 10, 0, 0);
    return frameTime.toISOString();
  }

  var _bmkgSatelliteHistoryRequests = Object.create(null);
  var BMKG_HISTORY_PROBE_COUNT = 18;

  function loadBmkgSatelliteFrameHistory(modelName, param, latestTimestamp) {
    if (!modelName) return Promise.resolve([]);
    var existing = _bmkgSatelliteRuns[modelName] || [];
    if (existing.length > 1) return Promise.resolve(existing);
    if (_bmkgSatelliteHistoryRequests[modelName]) return _bmkgSatelliteHistoryRequests[modelName];

    var startMs = Date.parse(latestTimestamp || existing[existing.length - 1] || guessedBmkgSatelliteFrame());
    if (!Number.isFinite(startMs)) return Promise.resolve(existing);
    startMs = Math.floor(startMs / 600000) * 600000;
    var probeParam = param || 'EH';
    var checks = [];
    for (var i = 0; i < BMKG_HISTORY_PROBE_COUNT; i += 1) {
      (function (timestamp) {
        var iso = new Date(timestamp).toISOString();
        var url = 'https://satellite.bmkg.go.id/api22/tile/5/25/16.png?tiletype=himawari9&modelname=' + modelName + '&param=' + probeParam + '&baserun=' + encodeURIComponent(iso);
        checks.push(new Promise(function (resolve) {
          var image = new Image();
          var settled = false;
          var timer = setTimeout(function () {
            if (settled) return;
            settled = true;
            resolve(null);
          }, 6000);
          image.onload = function () {
            if (settled) return;
            settled = true;
            clearTimeout(timer);
            resolve(iso);
          };
          image.onerror = function () {
            if (settled) return;
            settled = true;
            clearTimeout(timer);
            resolve(null);
          };
          image.src = url + '&history_probe=' + timestamp;
        }));
      })(startMs - i * 10 * 60 * 1000);
    }

    _bmkgSatelliteHistoryRequests[modelName] = Promise.all(checks).then(function (results) {
      var frames = results.filter(Boolean).concat(existing).filter(function (timestamp, index, all) {
        return all.indexOf(timestamp) === index;
      }).sort(function (a, b) { return Date.parse(a) - Date.parse(b); });
      if (frames.length) {
        _bmkgSatelliteRuns[modelName] = frames;
        if (window._bmkgModelrunCache && typeof window._bmkgModelrunCache === 'object') {
          window._bmkgModelrunCache[modelName] = frames.slice().reverse();
        }
      }
      return frames;
    });
    return _bmkgSatelliteHistoryRequests[modelName];
  }

  window.loadBmkgSatelliteFrameHistory = loadBmkgSatelliteFrameHistory;

  function updateBmkgSatelliteTimeControl(id, index) {
    var host = document.getElementById('wofiBmkgSatelliteOverlayOptions');
    if (!host) return;
    var slider = host.querySelector('[data-bmkg-satellite-time="' + id + '"]');
    var output = host.querySelector('[data-bmkg-satellite-time-label="' + id + '"]');
    var runs = _bmkgSatelliteRuns[BMKG_TILETYPE[id]] || [];
    if (!slider || !output) return;
    slider.max = String(Math.max(0, runs.length - 1));
    slider.disabled = !runs.length;
    if (!runs.length) { output.textContent = 'Waktu tidak tersedia'; return; }
    var selectedIndex = Math.max(0, Math.min(runs.length - 1, Number(index)));
    slider.value = String(selectedIndex);
    output.textContent = bmkgSatelliteFrameLabel(runs[selectedIndex]);
  }

  function setBmkgSatelliteFrame(id, index) {
    var runs = _bmkgSatelliteRuns[BMKG_TILETYPE[id]] || [];
    if (!runs.length) return;
    var selectedIndex = Math.max(0, Math.min(runs.length - 1, Number(index)));
    var timestamp = runs[selectedIndex];
    _bmkgSatelliteFrameSelection[id] = timestamp;
    _bmkgSatelliteFollowLatest[id] = selectedIndex === runs.length - 1;
    updateBmkgSatelliteTimeControl(id, selectedIndex);
    applyBmkgSatelliteFrame(id, timestamp);
  }

  function applyBmkgSatelliteModelruns(data) {
    if (!data || typeof data !== 'object') return;
    window._bmkgModelrunCache = data;
    Object.keys(BMKG_TILETYPE).forEach(function (id) {
      if (id.indexOf('bmkg-himawari') !== 0 && id.indexOf('bmkg-gk2a') !== 0) return;
      var modelName = BMKG_TILETYPE[id];
      var sourceRuns = Array.isArray(data[modelName]) ? data[modelName] : [];
      var runs = sourceRuns.slice().reverse();
      var previousRuns = _bmkgSatelliteRuns[modelName] || [];
      if (sourceRuns.length <= 1 && previousRuns.length > 1) {
        runs = previousRuns.concat(runs).filter(function (timestamp, index, all) {
          return all.indexOf(timestamp) === index;
        }).sort(function (a, b) { return Date.parse(a) - Date.parse(b); }).slice(-BMKG_HISTORY_PROBE_COUNT);
      }
      _bmkgSatelliteRuns[modelName] = runs;
      if (!runs.length) { updateBmkgSatelliteTimeControl(id, 0); return; }
      var oldTimestamp = _bmkgSatelliteFrameSelection[id];
      var oldIndex = oldTimestamp ? runs.indexOf(oldTimestamp) : -1;
      var selectedIndex = _bmkgSatelliteFollowLatest[id] === false && oldIndex >= 0 ? oldIndex : runs.length - 1;
      _bmkgSatelliteFrameSelection[id] = runs[selectedIndex];
      if (_bmkgSatelliteFollowLatest[id] !== false || oldIndex < 0) _bmkgSatelliteFollowLatest[id] = true;
      updateBmkgSatelliteTimeControl(id, selectedIndex);
      if (_bmkgSatelliteOverlayState[id]) applyBmkgSatelliteFrame(id, runs[selectedIndex]);
    });
  }

  function loadBmkgSatelliteModelruns(forceRefresh) {
    if (_bmkgSatelliteRunsRequest) return _bmkgSatelliteRunsRequest;
    if (!forceRefresh && window._bmkgModelrunCache) {
      applyBmkgSatelliteModelruns(window._bmkgModelrunCache);
      return Promise.resolve(window._bmkgModelrunCache);
    }
    _bmkgSatelliteRunsRequest = new Promise(function (resolve) {
      var request = new XMLHttpRequest();
      var finished = false;
      function finish(data) {
        if (finished) return;
        finished = true;
        _bmkgSatelliteRunsRequest = null;
        if (data) applyBmkgSatelliteModelruns(data);
        else Object.keys(BMKG_TILETYPE).forEach(function (id) {
          if (id.indexOf('bmkg-himawari') === 0 || id.indexOf('bmkg-gk2a') === 0) updateBmkgSatelliteTimeControl(id, 0);
        });
        resolve(data);
      }
      request.open('GET', bmkgSatelliteProxyUrl('https://satellite.bmkg.go.id/api22/modelrun?v=' + Date.now()), true);
      request.timeout = 10000;
      request.onreadystatechange = function () {
        if (request.readyState !== 4) return;
        if (request.status >= 200 && request.status < 300) {
          try { finish(JSON.parse(request.responseText)); } catch (_) { finish(null); }
        } else finish(null);
      };
      request.ontimeout = function () { finish(null); };
      request.onerror = function () { finish(null); };
      request.send();
    });
    return _bmkgSatelliteRunsRequest;
  }

  function setBmkgSatelliteOverlay(id, active) {
    var layer = baseTileLayers[id];
    if (!layer || (id.indexOf('bmkg-himawari') !== 0 && id.indexOf('bmkg-gk2a') !== 0)) return;
    _bmkgSatelliteOverlayState[id] = !!active;
    setBmkgSatelliteOpacity(id, _bmkgSatelliteOpacityState[id] == null ? 100 : _bmkgSatelliteOpacityState[id]);
    if (!active) {
      if (map.hasLayer(layer)) map.removeLayer(layer);
      map.fire('bmkg-satellite-overlay-changed');
      return;
    }
    map.fire('bmkg-satellite-overlay-changed');
    attachTileError(id);
    loadBmkgSatelliteModelruns(false).then(function () {
      if (!_bmkgSatelliteOverlayState[id]) return;
      var initialRuns = _bmkgSatelliteRuns[BMKG_TILETYPE[id]] || [];
      var timestamp = _bmkgSatelliteFrameSelection[id] || initialRuns[initialRuns.length - 1] || guessedBmkgSatelliteFrame();
      applyBmkgSatelliteFrame(id, timestamp);
      if (!map.hasLayer(layer)) layer.addTo(map);
      if (layer.setZIndex) layer.setZIndex(450);
      loadBmkgSatelliteFrameHistory(BMKG_TILETYPE[id], BMKG_PARAMS[id], timestamp).then(function (runs) {
        if (!_bmkgSatelliteOverlayState[id] || !runs.length) return;
        var selectedTimestamp = _bmkgSatelliteFrameSelection[id];
        var selectedIndex = _bmkgSatelliteFollowLatest[id] === false ? runs.indexOf(selectedTimestamp) : runs.length - 1;
        if (selectedIndex < 0) selectedIndex = runs.length - 1;
        _bmkgSatelliteFrameSelection[id] = runs[selectedIndex];
        _bmkgSatelliteFollowLatest[id] = selectedIndex === runs.length - 1;
        updateBmkgSatelliteTimeControl(id, selectedIndex);
        applyBmkgSatelliteFrame(id, runs[selectedIndex]);
      });
    });
  }

  function attachTileError(key) {
    var layer = baseTileLayers[key];
    if (!layer || layer._tileErrorAttached) return;
    layer._tileErrorAttached = true;
    layer.on('tileerror', function () {
      if (_tileErrorFired[key]) return;
      _tileErrorFired[key] = true;
      var msg = SATELLITE_ERROR_MSG[key] || 'Citra satelit tidak tersedia.';
      showMapToast(msg, 'error');
    });
  }

  function setBaseMap(name) {
    var isHillshade = (name === 'hillshade-indonesia');
    var isPth = (name === 'topografi-pth');
    var isBmkg = BMKG_TILETYPE.hasOwnProperty(name);

    _tileErrorFired = {};

    if (typeof window.cleanupSentinel1Rtc === 'function') {
      window.cleanupSentinel1Rtc();
    }

    Object.entries(baseTileLayers).forEach(function (entry) {
      if ((entry[0].indexOf('bmkg-himawari') === 0 || entry[0].indexOf('bmkg-gk2a') === 0) && _bmkgSatelliteOverlayState[entry[0]]) return;
      if (map.hasLayer(entry[1])) map.removeLayer(entry[1]);
    });
    if (map.hasLayer(petadasarIndexLayer)) map.removeLayer(petadasarIndexLayer);

    if (isHillshade) {
      baseTileLayers[baseBasemapName].addTo(map);
      if (typeof bnpbHillshade !== 'undefined') bnpbHillshade.show();
      if (typeof bnpbHillshade !== 'undefined') bnpbHillshade.hideBatnas();
    } else if (isPth) {
      baseTileLayers[baseBasemapName].addTo(map);
      if (typeof bnpbHillshade !== 'undefined') bnpbHillshade.showPth();
      if (typeof bnpbHillshade !== 'undefined') bnpbHillshade.hideBatnas();
    } else {
      if (typeof bnpbHillshade !== 'undefined') bnpbHillshade.hide();
      if (typeof bnpbHillshade !== 'undefined') bnpbHillshade.hidePth();
      if (typeof bnpbHillshade !== 'undefined') bnpbHillshade.hideBatnas();
      baseBasemapName = name;
      if (name === 'modis-terra') {
        baseTileLayers[name].setUrl(getGibsDateUrl('MODIS_Terra_CorrectedReflectance_TrueColor', 'jpg', getYesterdayDate()));
        baseTileLayers[name].addTo(map);
        attachTileError(name);
      } else if (name === 'modis-aqua') {
        baseTileLayers[name].setUrl(getGibsDateUrl('MODIS_Aqua_CorrectedReflectance_TrueColor', 'jpg', getYesterdayDate()));
        baseTileLayers[name].addTo(map);
        attachTileError(name);
      } else if (name === 'viirs-noaa20') {
        baseTileLayers[name].setUrl(getGibsDateUrl('VIIRS_NOAA20_CorrectedReflectance_TrueColor', 'jpeg', getYesterdayDate()));
        baseTileLayers[name].addTo(map);
        attachTileError(name);
      } else if (name === 'viirs-noaa21') {
        baseTileLayers[name].setUrl(getGibsDateUrl('VIIRS_NOAA21_CorrectedReflectance_TrueColor', 'jpeg', getYesterdayDate()));
        baseTileLayers[name].addTo(map);
        attachTileError(name);
      } else if (name === 'viirs-snpp') {
        baseTileLayers[name].setUrl(getGibsDateUrl('VIIRS_SNPP_CorrectedReflectance_TrueColor', 'jpeg', getYesterdayDate()));
        baseTileLayers[name].addTo(map);
        attachTileError(name);
      } else if (name === 'oci-pace') {
        baseTileLayers[name].setUrl(getGibsDateUrl('OCI_PACE_True_Color', 'jpeg', getYesterdayDate(), 7));
        baseTileLayers[name].addTo(map);
        attachTileError(name);
      } else if (isBmkg) {
        var bmkgLayer = baseTileLayers[name];
        var bmkgModelName = BMKG_TILETYPE[name];
        var bmkgParam = BMKG_PARAMS[name] || 'EH';
        currentBasemapName = name; window.currentBasemapName = name;
        var sel = document.getElementById('basemapSelect'); if (sel) sel.value = name;
        attachTileError(name);
        var bmkgXhr = new XMLHttpRequest();
        bmkgXhr.open('GET', bmkgSatelliteProxyUrl('https://satellite.bmkg.go.id/api22/modelrun'), true);
        bmkgXhr.timeout = 10000;
        bmkgXhr.onerror = function () {
          bmkgLayer.addTo(map);
          // Layer Batas Provinsi (PBF) tidak lagi dinyalakan paksa di sini;
          // menggambar GeoFarm berulang kali memindahkan basemap ke Google
          // Satellite, yang sebelumnya memunculkan garis batas itu setiap kali.
          // Status layer kini sepenuhnya mengikuti centang user.
          map.fire('basemapchanged', { basemap: name });
          showMapToast(SATELLITE_ERROR_MSG[name] || 'Citra BMKG tidak tersedia.', 'error');
        };
        bmkgXhr.ontimeout = function () { bmkgXhr.onerror(); };
        bmkgXhr.onreadystatechange = function () {
          if (bmkgXhr.readyState !== 4) return;
          if (bmkgXhr.status >= 200 && bmkgXhr.status < 300) {
            try {
              var data = JSON.parse(bmkgXhr.responseText);
              window._bmkgModelrunCache = data;
              var ts = (data[bmkgModelName] || []).slice().reverse()[0];
              if (ts) {
                bmkgLayer.setUrl(bmkgSatelliteProxyTileUrl('https://satellite.bmkg.go.id/api22/tile/{z}/{x}/{y}.png?tiletype=himawari9&modelname=' + bmkgModelName + '&param=' + bmkgParam + '&baserun=' + encodeURIComponent(ts)));
              } else {
                showMapToast(SATELLITE_ERROR_MSG[name] || 'Data BMKG tidak tersedia.', 'warn');
              }
            } catch (e) {
              showMapToast(SATELLITE_ERROR_MSG[name] || 'Gagal memproses data BMKG.', 'error');
            }
          } else {
            bmkgXhr.onerror();
            return;
          }
          bmkgLayer.addTo(map);
          map.fire('basemapchanged', { basemap: name });
        };
        bmkgXhr.send();
        return;
      } else if (name === 'noaa-true-color' || name === 'noaa-goes-ir') {
        baseTileLayers[name].addTo(map);
        attachTileError(name);
      } else if (name === 'sentinel2') {
        baseTileLayers[name].addTo(map);
        attachTileError(name);
      } else if (name === 'sentinel1-rtc') {
        currentBasemapName = name;
        window.currentBasemapName = name;
        var sel = document.getElementById('basemapSelect');
        if (sel) sel.value = name;
        map.fire('basemapchanged', { basemap: name });
        return;
      } else if (name === 'petadasar-bpn') {
        baseTileLayers[name].addTo(map);
        if (!map.hasLayer(petadasarIndexLayer)) petadasarIndexLayer.addTo(map);
      } else {
        baseTileLayers[name].addTo(map);
      }
    }

    currentBasemapName = name;
    window.currentBasemapName = name;
    var select = document.getElementById('basemapSelect');
    if (select) select.value = name;
    map.fire('basemapchanged', { basemap: name });

    var isSatellite = satelliteBasemapLabels.hasOwnProperty(name);
    if (isSatellite) {
      // Layer Batas Provinsi (PBF) TIDAK lagi dinyalakan/dimatikan otomatis
      // saat basemap berganti. Sebelumnya setiap basemap satelit memunculkan
      // garis batas itu -- termasuk saat GeoFarm memindahkan basemap ke Google
      // Satellite -- dan menimpa centang checkbox milik user. Sekarang layer
      // hanya berubah lewat Layer Catalog atau tombol Batas Provinsi.
      showLabels();
    } else {
      hideLabels();
    }
  }

  function setRdtrOpacity(value) {
    currentRdtrOpacity = Number(value);
    const valueText = document.getElementById('opacityValue');
    if (valueText) valueText.textContent = currentRdtrOpacity.toFixed(1);
  }

  function setMapLocked(locked) {
    if (locked) {
      map.dragging.disable();
      map.touchZoom.disable();
      map.doubleClickZoom.disable();
      map.scrollWheelZoom.disable();
      map.boxZoom.disable();
      map.keyboard.disable();
    } else {
      map.dragging.enable();
      map.touchZoom.enable();
      map.doubleClickZoom.enable();
      map.scrollWheelZoom.enable();
      map.boxZoom.enable();
      map.keyboard.enable();
    }
  }

  function applyInitialStartupDefaults() {
    currentBasemapName = 'google-maps';
    window.currentBasemapName = 'google-maps';
    baseBasemapName = 'esri-dark-gray';
    setBaseMap(currentBasemapName);

    // Batas provinsi, angin, PM2.5, dan hujan sengaja NONAKTIF saat opening
    // supaya peta langsung bersih dan ringan. Semua tetap bisa diaktifkan manual.
    if (typeof window.toggleProvinceBoundary === 'function') {
      window.toggleProvinceBoundary(false);
    }
    var pbCb = document.getElementById('toggleProvinceBoundary');
    if (pbCb) pbCb.checked = false;

    var windToggle = document.getElementById('toggleWindAnim');
    // Startup defaults run shortly after `load` so optional scripts can
    // register first. The map can already be interactive by then; preserve
    // an Angin selection made during that small startup window.
    if (windToggle && windToggle.dataset.userTouched !== 'true') {
      windToggle.checked = false;
      if (typeof window.toggleWindAnimation === 'function') {
        window.toggleWindAnimation(false);
      }
      if (typeof windToggle.dispatchEvent === 'function') {
        windToggle.dispatchEvent(new Event('change', { bubbles: true }));
      }
    } else if (!windToggle && typeof window.toggleWindAnimation === 'function') {
      window.toggleWindAnimation(false);
    }

    var pm25Toggle = document.getElementById('toggleAirVisualPm25');
    if (pm25Toggle) {
      pm25Toggle.checked = false;
      pm25Toggle.dispatchEvent(new Event('change', { bubbles: true }));
    }

    if (typeof toggleHujanLayer === 'function') toggleHujanLayer(false);
  }

  setRdtrOpacity(currentRdtrOpacity);
  setMapLocked(false);

  /* ── FAB Menu Control (paling bawah) ── */
  const MapFABControl = L.Control.extend({
    options: { position: 'bottomright' },
    onAdd: function () {
      var wrap = L.DomUtil.create('div', 'map-fab-wrap');
      var items = L.DomUtil.create('div', 'map-fab-items');
      var btn = L.DomUtil.create('button', 'map-fab-btn');
      btn.innerHTML = '<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><line x1="4" y1="6" x2="20" y2="6"/><line x1="4" y1="12" x2="20" y2="12"/><line x1="4" y1="18" x2="20" y2="18"/></svg>';
      btn.title = 'Menu Alat';
      L.DomEvent.disableClickPropagation(wrap);
      L.DomEvent.disableScrollPropagation(wrap);
      btn.addEventListener('click', function () {
        wrap.classList.toggle('map-fab-open');
        var ctrlContainer = wrap.closest('.leaflet-bottom.leaflet-right');
        if (ctrlContainer) ctrlContainer.classList.toggle('map-fab-active');
        /* Membuka FAB mengecilkan sheet yang sedang mengembang, bukan
           menutupnya, supaya hasil kerja user tidak hilang. Tiga blok if
           yang sebelumnya menduplikasi cek yang sama sekarang satu
           panggilan. SheetDrag.minimize() bukan toggle, jadi sheet yang
           sudah jadi chip tidak akan terbalik terbuka. */
        if (window.SheetDrag) window.SheetDrag.minimizeTerbuka();
      });
      wrap.appendChild(items);
      wrap.appendChild(btn);
      if (window.innerWidth > 768) wrap.classList.add('map-fab-open');
      return wrap;
    }
  });
  var __fabCtrl = new MapFABControl().addTo(map);
  var __fabItems = null;

  window.addEventListener('resize', function () {
    var w = document.querySelector('.map-fab-wrap');
    if (w && window.innerWidth > 768) w.classList.add('map-fab-open');
    syncMobileFabItems();
  });

  function syncMobileFabItems() {
    var items = document.querySelector('.map-fab-items');
    if (!items) return;
    var mobile = window.innerWidth <= 768;
    var visible = ['geotools-sheet-btn', 'geodata-fab', 'geointel-fab', 'draw-tools-fab', 'al-fab'];
    items.querySelectorAll(':scope > .map-fab-item').forEach(function (item) {
      if (!mobile) {
        item.style.removeProperty('display');
        item.style.removeProperty('width');
        item.style.removeProperty('height');
        item.style.removeProperty('padding');
        item.style.removeProperty('flex-direction');
        item.style.removeProperty('align-items');
        item.style.removeProperty('justify-content');
        item.style.removeProperty('gap');
        if (item.dataset.mobileFabTitle) item.title = item.dataset.mobileFabTitle;
        var desktopLabel = item.querySelector(':scope > .map-fab-label');
        if (desktopLabel) desktopLabel.style.setProperty('display', 'none', 'important');
        return;
      }
      var keep = visible.some(function (className) { return item.classList.contains(className); });
      item.style.setProperty('display', keep ? (item.classList.contains('geointel-fab') ? 'grid' : 'flex') : 'none', 'important');
      if (!keep || item.classList.contains('geointel-fab')) return;
      if (!item.dataset.mobileFabTitle) item.dataset.mobileFabTitle = item.title || item.getAttribute('aria-label') || '';
      item.setAttribute('aria-label', item.dataset.mobileFabTitle);
      item.removeAttribute('title');
      item.style.setProperty('width', '58px', 'important');
      item.style.setProperty('height', '58px', 'important');
      item.style.setProperty('padding', '4px 2px', 'important');
      item.style.setProperty('flex-direction', 'column', 'important');
      item.style.setProperty('align-items', 'center', 'important');
      item.style.setProperty('justify-content', 'center', 'important');
      item.style.setProperty('gap', '0', 'important');
      var label = item.querySelector(':scope > .map-fab-label');
      if (!label) {
        label = document.createElement('span');
        label.className = 'map-fab-label';
        item.appendChild(label);
      }
      label.textContent = item.dataset.mobileFabTitle;
      label.style.setProperty('display', 'block', 'important');
      label.style.setProperty('margin-top', '7px', 'important');
      label.style.setProperty('padding', '0', 'important');
      label.style.setProperty('color', 'var(--text-secondary, #53616b)', 'important');
      label.style.setProperty('font', '650 8px/1 system-ui, sans-serif', 'important');
      label.style.setProperty('white-space', 'nowrap', 'important');
      label.style.setProperty('background', 'transparent', 'important');
      label.style.setProperty('border', '0', 'important');
      label.style.setProperty('box-shadow', 'none', 'important');
      var drawButton = item.querySelector('.draw-fab-btn');
      if (drawButton) {
        drawButton.style.setProperty('width', '24px', 'important');
        drawButton.style.setProperty('height', '24px', 'important');
        drawButton.style.setProperty('min-height', '24px', 'important');
        drawButton.style.setProperty('margin', '0', 'important');
      }
    });
  }

  function moveToFAB(selector, title) {
    var el = document.querySelector(selector);
    if (!el) return;
    if (!__fabItems) __fabItems = document.querySelector('.map-fab-items');
    if (!__fabItems) return;
    var item = L.DomUtil.create('button', 'map-fab-item');
    item.classList.add('draw-tools-fab');
    item.title = title;
    item.appendChild(el);
    __fabItems.appendChild(item);
    if (el.style.display === 'none') item.style.display = 'none';
    item.addEventListener('click', function (e) {
      e.stopPropagation();
      closeFAB();
      el.click();
    });
    return item;
  }

  function closeFAB() {
    var w = document.querySelector('.map-fab-wrap');
    if (w) {
      w.classList.remove('map-fab-open');
      var ctrlContainer = w.closest('.leaflet-bottom.leaflet-right');
      if (ctrlContainer) ctrlContainer.classList.remove('map-fab-active');
    }
  }
  map.on('click', closeFAB);

  /* GPS: setView 'always' supaya marker tetap di tengah layar selama tracking
     aktif — mode bawaan 'untilPanOrZoom' berhenti memusat setelah satu
     geser/zoom (marker keluar frame saat berjalan). keepCurrentZoomLevel
     true agar tiap fix hanya memusat tanpa mengubah zoom (anti-kedip);
     zoom awal tetap 18 saat tombol diklik pertama kali. */
  L.control.locate({
    position: 'bottomright',
    flyTo: true,
    setView: 'always',
    keepCurrentZoomLevel: true,
    initialZoomLevel: 18,
    showPopup: false,
    strings: {
      title: 'Tampilkan lokasi saya',
      popup: 'Anda berada dalam radius {distance} {unit} dari titik ini',
      outsideMapBoundsMsg: 'Lokasi Anda berada di luar area peta'
    },
    locateOptions: {
      enableHighAccuracy: true,
      maxZoom: 18,
      timeout: 12000,
      maximumAge: 0
    },
    markerStyle: {
      radius: 8,
      color: '#ffffff',
      weight: 3,
      fillColor: '#0879bf',
      fillOpacity: 1
    },
    circleStyle: {
      color: '#0879bf',
      weight: 1,
      fillColor: '#57c7e8',
      fillOpacity: 0.16
    }
  }).addTo(map);

  var locateA = document.querySelector('.leaflet-control-locate a');
  if (locateA) {
    var locateSvg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    locateSvg.setAttribute('viewBox', '0 0 24 24');
    locateSvg.setAttribute('width', '22');
    locateSvg.setAttribute('height', '22');
    locateSvg.setAttribute('fill', 'none');
    locateSvg.setAttribute('stroke', 'currentColor');
    locateSvg.setAttribute('stroke-width', '2');
    locateSvg.setAttribute('stroke-linecap', 'round');
    locateSvg.setAttribute('stroke-linejoin', 'round');
    locateSvg.innerHTML = '<circle cx="12" cy="12" r="3"/><path d="M12 2v4"/><path d="M12 18v4"/><path d="M2 12h4"/><path d="M18 12h4"/>';
    locateA.prepend(locateSvg);
  }

  // Detail Panel Toggle Control
  const DetailPanelControl = L.Control.extend({
    options: { position: 'bottomright' },
    onAdd() {
      const btn = L.DomUtil.create('button', 'detail-panel-btn');
      btn.innerHTML = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="2"/><line x1="15" y1="3" x2="15" y2="21"/></svg>';
      btn.title = 'Panel Detail Administrasi';
      btn.setAttribute('aria-label', 'Buka/tutup panel detail administrasi');
      L.DomEvent.disableClickPropagation(btn);
      L.DomEvent.disableScrollPropagation(btn);
      btn.addEventListener('click', () => {
        toggleDetailPanel();
      });
      window._detailPanelBtn = btn;
      return btn;
    }
  });
  new DetailPanelControl().addTo(map);

  // Hillshade & Batnas toggle (geologi layers)
  document.addEventListener('DOMContentLoaded', function () {
    var hsCb = document.getElementById('toggleHillshade');
    var btCb = document.getElementById('toggleBatnas');
    if (hsCb) hsCb.addEventListener('change', function () {
      if (typeof bnpbHillshade === 'undefined') return;
      if (this.checked) bnpbHillshade.showPth(); else bnpbHillshade.hidePth();
    });
    if (btCb) btCb.addEventListener('change', function () {
      if (typeof bnpbHillshade === 'undefined') return;
      if (this.checked) bnpbHillshade.show(); else bnpbHillshade.hide();
    });
  });

  // Basemap Control
  const vectorBasemapLabels = {
    'osm': 'Open Street Map',
    'rupabumi': 'Rupabumi Indonesia',
    'esri-dark-gray': 'Esri Dark Gray',
    'esri-topo': 'Esri Topographic',
    'esri-terrain': 'Esri Terrain',
    'esri-street': 'Esri Street',
    'esri-shaded-relief': 'Esri Shaded Relief',
    'esri-physical': 'Esri Physical',
    'esri-natgeo': 'Esri National Geographic',
    'google-maps': 'Google Maps'
  };
  const satelliteBasemapLabels = {
    'esri-satellite': 'Esri Satellite',
    'google-satellite-kh': 'Google Satellite',
    'petadasar-bpn': 'Peta Dasar ATR/BPN',
    'landsat-agriculture': 'Landsat Agriculture',
    'modis-terra': 'MODIS Terra',
    'modis-aqua': 'MODIS Aqua',
    'viirs-noaa20': 'VIIRS NOAA-20',
    'viirs-noaa21': 'VIIRS NOAA-21',
    'viirs-snpp': 'VIIRS SNPP',
    'oci-pace': 'OCI PACE True Color',
    'bmkg-himawari': 'Himawari-9 IR',
    'bmkg-himawari-nc': 'Himawari-9 Natural Color',
    'bmkg-himawari-wv': 'Himawari-9 Water Vapor',
    'bmkg-himawari-rp': 'Himawari-9 Rainfall',
    'bmkg-himawari-sw': 'Himawari-9 Shortwave IR',
    'bmkg-himawari-sm': 'Himawari-9 SST',
    'bmkg-himawari-va': 'Himawari-9 Volcanic Ash',
    'bmkg-himawari-vs': 'Himawari-9 Visible',
    'bmkg-himawari-fd': 'Himawari-9 Full Disk',
    'bmkg-himawari-hires': 'Himawari-9 Hi-Res',
    'bmkg-gk2a': 'GK-2A IR',
    'bmkg-gk2a-wv': 'GK-2A Water Vapor',
    'bmkg-gk2a-rp': 'GK-2A Rainfall',
    'noaa-true-color': 'NOAA True Color',
    'noaa-goes-ir': 'NOAA GOES IR',
    'sentinel2': 'Sentinel-2',
    'sentinel2-l1c': 'Sentinel-2 L1C (Esri)',
    'eox-s2cloudless-2024': 'Sentinel-2 Cloudless 2024',
    'eox-blackmarble': 'NASA Black Marble',
    'eox-terrain-light': 'Terrain Light (EOX)'
  };

  setBaseMap(currentBasemapName);

  function scheduleInitialStartupDefaults() {
    setTimeout(function () {
      if (typeof window.activateHujanLayer === 'function' || typeof window.toggleWindAnimation === 'function') {
        applyInitialStartupDefaults();
      } else {
        setTimeout(scheduleInitialStartupDefaults, 200);
      }
    }, 150);
  }

  if (document.readyState === 'complete') {
    scheduleInitialStartupDefaults();
  } else {
    window.addEventListener('load', scheduleInitialStartupDefaults, { once: true });
  }

  // Box zoom: drag a rectangle to zoom toward or away from its center.
  var zoomBoxMode = null;
  var zoomBoxPreviousInteractions = null;
  var zoomBoxOriginalTouchAction = '';
  var zoomBoxRectangle = null;
  var zoomBoxStartPoint = null;
  var zoomBoxPointerId = null;
  var zoomBoxButtons = {};
  var zoomBoxContainer = map.getContainer();

  function finishZoomBoxMode() {
    if (zoomBoxRectangle) map.removeLayer(zoomBoxRectangle);
    zoomBoxRectangle = null;
    zoomBoxStartPoint = null;
    zoomBoxPointerId = null;
    if (!zoomBoxMode) return;
    zoomBoxMode = null;
    zoomBoxContainer.classList.remove('rk-zoom-box-active');
    zoomBoxContainer.style.touchAction = zoomBoxOriginalTouchAction;
    if (zoomBoxPreviousInteractions) {
      ['dragging', 'touchZoom', 'doubleClickZoom', 'scrollWheelZoom', 'boxZoom'].forEach(function (name) {
        if (!map[name] || typeof map[name].enable !== 'function') return;
        if (zoomBoxPreviousInteractions[name]) map[name].enable();
        else map[name].disable();
      });
      zoomBoxPreviousInteractions = null;
    }
    Object.keys(zoomBoxButtons).forEach(function (key) {
      zoomBoxButtons[key].classList.remove('zoom-area-active');
      zoomBoxButtons[key].setAttribute('aria-pressed', 'false');
    });
  }

  function setZoomBoxMode(mode) {
    if (zoomBoxMode === mode) {
      finishZoomBoxMode();
      return;
    }
    finishZoomBoxMode();
    zoomBoxMode = mode;
    zoomBoxPreviousInteractions = {};
    ['dragging', 'touchZoom', 'doubleClickZoom', 'scrollWheelZoom', 'boxZoom'].forEach(function (name) {
      var handler = map[name];
      if (!handler || typeof handler.enabled !== 'function') return;
      zoomBoxPreviousInteractions[name] = handler.enabled();
      handler.disable();
    });
    zoomBoxOriginalTouchAction = zoomBoxContainer.style.touchAction;
    zoomBoxContainer.style.touchAction = 'none';
    zoomBoxContainer.classList.add('rk-zoom-box-active');
    zoomBoxButtons[mode].classList.add('zoom-area-active');
    zoomBoxButtons[mode].setAttribute('aria-pressed', 'true');
  }

  function getZoomBoxPoint(event) {
    var rect = zoomBoxContainer.getBoundingClientRect();
    var size = map.getSize();
    return L.point(
      Math.max(0, Math.min(size.x, event.clientX - rect.left)),
      Math.max(0, Math.min(size.y, event.clientY - rect.top))
    );
  }

  function onZoomBoxPointerDown(event) {
    if (!zoomBoxMode || event.button !== 0 || event.target.closest('.leaflet-control, .map-fab-wrap')) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    zoomBoxPointerId = event.pointerId;
    zoomBoxStartPoint = getZoomBoxPoint(event);
    var startLatLng = map.containerPointToLatLng(zoomBoxStartPoint);
    zoomBoxRectangle = L.rectangle([startLatLng, startLatLng], {
      color: '#087fa0', weight: 2, dashArray: '6 4', fillColor: '#31b8d2',
      fillOpacity: 0.12, interactive: false
    }).addTo(map);
    try { zoomBoxContainer.setPointerCapture(event.pointerId); } catch (error) { /* capture may be unavailable */ }
  }

  function onZoomBoxPointerMove(event) {
    if (!zoomBoxMode || zoomBoxPointerId !== event.pointerId || !zoomBoxStartPoint || !zoomBoxRectangle) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    var currentPoint = getZoomBoxPoint(event);
    zoomBoxRectangle.setBounds(L.latLngBounds(
      map.containerPointToLatLng(zoomBoxStartPoint),
      map.containerPointToLatLng(currentPoint)
    ));
  }

  function onZoomBoxPointerUp(event) {
    if (!zoomBoxMode || zoomBoxPointerId !== event.pointerId || !zoomBoxStartPoint) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    var currentPoint = getZoomBoxPoint(event);
    var width = Math.abs(currentPoint.x - zoomBoxStartPoint.x);
    var height = Math.abs(currentPoint.y - zoomBoxStartPoint.y);
    var bounds = zoomBoxRectangle && zoomBoxRectangle.getBounds();
    var mode = zoomBoxMode;
    finishZoomBoxMode();
    if (!bounds || width < 12 || height < 12) return;

    var size = map.getSize();
    var scale = Math.min(size.x / width, size.y / height);
    var levels = Math.max(0, Math.min(6, Math.log2(scale)));
    var zoom = map.getZoom() + (mode === 'in' ? levels : -levels);
    zoom = Math.max(map.getMinZoom(), Math.min(map.getMaxZoom(), Math.round(zoom)));
    map.flyTo(bounds.getCenter(), zoom, { duration: 0.75 });
  }

  function onZoomBoxKeyDown(event) {
    if (zoomBoxMode && event.key === 'Escape') {
      event.preventDefault();
      finishZoomBoxMode();
    }
  }

  zoomBoxContainer.addEventListener('pointerdown', onZoomBoxPointerDown, true);
  zoomBoxContainer.addEventListener('pointermove', onZoomBoxPointerMove, true);
  zoomBoxContainer.addEventListener('pointerup', onZoomBoxPointerUp, true);
  zoomBoxContainer.addEventListener('pointercancel', finishZoomBoxMode, true);
  window.addEventListener('keydown', onZoomBoxKeyDown);

  // Zoom Control
  const ZoomControl = L.Control.extend({
    options: { position: 'bottomright' },
    onAdd: function() {
      const wrap = L.DomUtil.create('div', 'zoom-control-wrap');

      const zoomIn = L.DomUtil.create('button', 'zoom-control-btn zoom-control-in');
      zoomIn.innerHTML = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>';
      zoomIn.title = 'Zoom In';
      zoomIn.setAttribute('aria-label', 'Zoom In');
      zoomIn.addEventListener('click', function(e) {
        e.stopPropagation();
        map.zoomIn();
      });

      const zoomOut = L.DomUtil.create('button', 'zoom-control-btn zoom-control-out');
      zoomOut.innerHTML = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><line x1="5" y1="12" x2="19" y2="12"/></svg>';
      zoomOut.title = 'Zoom Out';
      zoomOut.setAttribute('aria-label', 'Zoom Out');
      zoomOut.addEventListener('click', function(e) {
        e.stopPropagation();
        map.zoomOut();
      });

      const zoomAreaIn = L.DomUtil.create('button', 'zoom-control-btn zoom-area-in');
      zoomAreaIn.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="2"/><path d="M12 7v10M7 12h10"/></svg>';
      zoomAreaIn.title = 'Zoom masuk dengan kotak';
      zoomAreaIn.setAttribute('aria-label', 'Zoom masuk dengan memilih area kotak');
      zoomAreaIn.setAttribute('aria-pressed', 'false');
      zoomAreaIn.addEventListener('click', function (event) {
        event.stopPropagation();
        setZoomBoxMode('in');
      });

      const zoomAreaOut = L.DomUtil.create('button', 'zoom-control-btn zoom-area-out');
      zoomAreaOut.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="2"/><path d="M7 12h10"/></svg>';
      zoomAreaOut.title = 'Zoom keluar dengan kotak';
      zoomAreaOut.setAttribute('aria-label', 'Zoom keluar dengan memilih area kotak');
      zoomAreaOut.setAttribute('aria-pressed', 'false');
      zoomAreaOut.addEventListener('click', function (event) {
        event.stopPropagation();
        setZoomBoxMode('out');
      });

      zoomBoxButtons.in = zoomAreaIn;
      zoomBoxButtons.out = zoomAreaOut;

      L.DomEvent.disableClickPropagation(wrap);
      L.DomEvent.disableScrollPropagation(wrap);

      wrap.appendChild(zoomIn);
      wrap.appendChild(zoomOut);
      wrap.appendChild(zoomAreaIn);
      wrap.appendChild(zoomAreaOut);
      return wrap;
    }
  });
  new ZoomControl().addTo(map);

  /* ── Draw & Measure Sidebar ──
     State buka/tutup/minimal dimiliki assets/js/sheet-drag.js supaya
     gestur geser tinggi dan aturan sembunyikan navigasi bawah memakai
     sumber kebenaran yang sama. Yang tersisa di sini hanya nama fungsi
     lamakan: index.html masih punya 11 pemanggilan onclick inline ke
     closeDrawSidebar, jadi namanya tidak boleh hilang. */
  window.SheetDrag && window.SheetDrag.register('dm', {
    el: 'drawSidebar',
    openClass: 'dm-sidebar-open',
    minClass: 'dm-sidebar-minimized',
    bodyOpen: 'dm-sidebar-open',
    bodyMin: 'dm-sidebar-minimized',
    handle: '.sheet-drag-handle',
    header: '.dm-sidebar-head',
    minButton: '.dm-sidebar-minimize',
    labelMin: 'Minimalkan',
    labelOpen: 'Perluas Alat'
  });

  document.addEventListener('DOMContentLoaded', function() {
    var drawMeasureCards = Array.from(document.querySelectorAll('.dm-sidebar-body > .dm-card'));
    function syncDrawMeasureCards() {
      var activeCard = drawMeasureCards.find(function(card) { return card.open; });
      drawMeasureCards.forEach(function(card) {
        if (activeCard && card !== activeCard) card.open = false;
        card.hidden = !!activeCard && card !== activeCard;
      });
    }
    drawMeasureCards.forEach(function(card) {
      card.addEventListener('toggle', syncDrawMeasureCards);
    });
    syncDrawMeasureCards();
  }, { once: true });

  function openDrawSidebar() {
    muatKategoriDinamis();
    buildLayerCatalogIfNeeded();
    if (window.SheetDrag) window.SheetDrag.buka('dm');
  }
  function closeDrawSidebar() { if (window.SheetDrag) window.SheetDrag.close('dm'); }
  // toggleMinimize, bukan minimize: fungsi inilah yang terikat ke tombol
  // minimize. Kalau minimize() (idempoten) yang dipakai, sekali sheet jadi
  // chip tombolnya mati dan tidak ada jalan expand dari sana.
  function minimizeDrawSidebar() { if (window.SheetDrag) window.SheetDrag.toggleMinimize('dm'); }
  function restoreDrawSidebar() { if (window.SheetDrag) window.SheetDrag.restore('dm'); }
  window.openDrawSidebar = openDrawSidebar;
  window.closeDrawSidebar = closeDrawSidebar;
  window.minimizeDrawSidebar = minimizeDrawSidebar;
  window.restoreDrawSidebar = restoreDrawSidebar;

  const DrawFABControl = L.Control.extend({
    options: { position: 'bottomright' },
    onAdd: function() {
      const wrap = L.DomUtil.create('div', 'draw-fab-wrap');
      const btn = L.DomUtil.create('button', 'draw-fab-btn');
      btn.innerHTML = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 013 3L7 19l-4 1 1-4L16.5 3.5z"/></svg>';
      btn.title = 'Draw & Measure';
      btn.setAttribute('aria-label', 'Draw & Measure');
      btn.addEventListener('click', function(e) {
        e.stopPropagation();
        openDrawSidebar();
      });
      L.DomEvent.disableClickPropagation(wrap);
      L.DomEvent.disableScrollPropagation(wrap);
      wrap.appendChild(btn);
      return wrap;
    }
  });
  new DrawFABControl().addTo(map);

  (function() {
    var sb = document.getElementById('drawSidebar');
    if (!sb) return;
    var title = sb.querySelector('.dm-sidebar-title');
    if (title) {
      title.addEventListener('click', function() {
        if (sb.classList.contains('dm-sidebar-minimized')) restoreDrawSidebar();
      });
    }
  })();

  /* ── Legend Sidebar ──
     Estado sheet milik sheet-drag.js; di sini hanya perpindahan konten
     legenda antara sidebar dan legenda terpadu. */
  window.SheetDrag && window.SheetDrag.register('lg', {
    el: 'legendSidebar',
    openClass: 'lg-sidebar-open',
    minClass: 'lg-sidebar-minimized',
    bodyOpen: 'lg-sidebar-open',
    bodyMin: 'lg-sidebar-minimized',
    handle: '.sheet-drag-handle',
    header: '.lg-sidebar-head',
    minButton: '.lg-sidebar-minimize',
    labelMin: 'Minimalkan',
    labelOpen: 'Perluas Legenda',
    onOpen: function () {
      var body = document.getElementById('legendSidebarBody');
      var legendBody = document.querySelector('.legend-body');
      if (body && legendBody && legendBody.children.length > 0) {
        Array.prototype.slice.call(legendBody.childNodes).forEach(function (node) {
          if (node.nodeType === 1 && node.classList.contains('sheet-donation-banner')) {
            var donation = body.querySelector(':scope > .sheet-donation-banner');
            if (!donation) body.insertBefore(node, body.firstChild);
            else node.remove();
            return;
          }
          body.appendChild(node);
        });
      }
    },
    onClose: function () {
      var body = document.getElementById('legendSidebarBody');
      if (!body) return;
      var legendBody = document.querySelector('.legend-body');
            if (legendBody) {
        Array.prototype.slice.call(body.childNodes).forEach(function (node) {
          if (node.nodeType === 1 && node.classList.contains('sheet-donation-banner')) return;
          legendBody.appendChild(node);
        });
      }
    }
  });

  function openLegendSidebar() { if (window.SheetDrag) window.SheetDrag.buka('lg'); }
  function closeLegendSidebar() { if (window.SheetDrag) window.SheetDrag.close('lg'); }
  function minimizeLegendSidebar() { if (window.SheetDrag) window.SheetDrag.toggleMinimize('lg'); }
  function restoreLegendSidebar() { if (window.SheetDrag) window.SheetDrag.restore('lg'); }
  window.openLegendSidebar = openLegendSidebar;
  window.closeLegendSidebar = closeLegendSidebar;
  window.minimizeLegendSidebar = minimizeLegendSidebar;
  window.restoreLegendSidebar = restoreLegendSidebar;

  /* ── Active Layers Sidebar ──
     Sheet kanan (desktop) / bottom sheet (mobile) khusus daftar layer yang
     sedang aktif. Sebelumnya daftar ini menumpuk sebagai grup "Layer Aktif"
     di dalam Katalog Layer dan hilang begitu katalog menutup diri saat
     checkbox diubah (2026-10-31). Struktur dan perilaku mengikuti Legend
     Sidebar persis: estado sheet milik sheet-drag.js, isi dirender di
     sini. */
  window.SheetDrag && window.SheetDrag.register('al', {
    el: 'activeLayersSidebar',
    openClass: 'al-sidebar-open',
    minClass: 'al-sidebar-minimized',
    bodyOpen: 'al-sidebar-open',
    bodyMin: 'al-sidebar-minimized',
    handle: '.sheet-drag-handle',
    header: '.al-sidebar-head',
    minButton: '.al-sidebar-minimize',
    labelMin: 'Minimalkan',
    labelOpen: 'Perluas Layer Aktif',
    onOpen: function () { renderActiveLayersPanel(); }
  });

  function openActiveLayersSidebar() { if (window.SheetDrag) window.SheetDrag.buka('al'); }
  function closeActiveLayersSidebar() { if (window.SheetDrag) window.SheetDrag.close('al'); }
  function minimizeActiveLayersSidebar() { if (window.SheetDrag) window.SheetDrag.toggleMinimize('al'); }
  function restoreActiveLayersSidebar() { if (window.SheetDrag) window.SheetDrag.restore('al'); }
  window.openActiveLayersSidebar = openActiveLayersSidebar;
  window.closeActiveLayersSidebar = closeActiveLayersSidebar;
  window.minimizeActiveLayersSidebar = minimizeActiveLayersSidebar;
  window.restoreActiveLayersSidebar = restoreActiveLayersSidebar;

  // Legend sidebar title click to restore when minimized
  (function() {
    var sb = document.getElementById('legendSidebar');
    if (!sb) return;
    var title = sb.querySelector('.lg-sidebar-title');
    if (title) {
      title.addEventListener('click', function() {
        if (sb.classList.contains('lg-sidebar-minimized')) restoreLegendSidebar();
      });
    }
  })();

  // AirVisual Legend Control
  const AIRVISUAL_LEGEND_DATA = {
    'airvisual-pm25': {
      title: 'PM2.5 (μg/m³)',
      stops: [
        { label: 'Good', range: '0-12', color: '#00e400' },
        { label: 'Moderate', range: '12.1-35.4', color: '#ffff00' },
        { label: 'Unhealthy (Sensitive)', range: '35.5-55.4', color: '#ff7e00' },
        { label: 'Unhealthy', range: '55.5-150.4', color: '#ff0000' },
        { label: 'Very Unhealthy', range: '150.5-250.4', color: '#8f3f97' },
        { label: 'Hazardous', range: '250.5+', color: '#7e0023' }
      ]
    },
    'airvisual-pm10': {
      title: 'PM10 (μg/m³)',
      stops: [
        { label: 'Good', range: '0-54', color: '#00e400' },
        { label: 'Moderate', range: '55-154', color: '#ffff00' },
        { label: 'Unhealthy (Sensitive)', range: '155-254', color: '#ff7e00' },
        { label: 'Unhealthy', range: '255-354', color: '#ff0000' },
        { label: 'Very Unhealthy', range: '355-424', color: '#8f3f97' },
        { label: 'Hazardous', range: '425+', color: '#7e0023' }
      ]
    },
    'airvisual-o3': {
      title: 'O₃ (ppb)',
      stops: [
        { label: 'Good', range: '0-54', color: '#00e400' },
        { label: 'Moderate', range: '55-70', color: '#ffff00' },
        { label: 'Unhealthy (Sensitive)', range: '71-85', color: '#ff7e00' },
        { label: 'Unhealthy', range: '86-105', color: '#ff0000' },
        { label: 'Very Unhealthy', range: '106-200', color: '#8f3f97' },
        { label: 'Hazardous', range: '201+', color: '#7e0023' }
      ]
    },
    'airvisual-no2': {
      title: 'NO₂ (ppb)',
      stops: [
        { label: 'Good', range: '0-53', color: '#00e400' },
        { label: 'Moderate', range: '54-100', color: '#ffff00' },
        { label: 'Unhealthy (Sensitive)', range: '101-360', color: '#ff7e00' },
        { label: 'Unhealthy', range: '361-649', color: '#ff0000' },
        { label: 'Very Unhealthy', range: '650-1249', color: '#8f3f97' },
        { label: 'Hazardous', range: '1250+', color: '#7e0023' }
      ]
    },
    'airvisual-so2': {
      title: 'SO₂ (ppb)',
      stops: [
        { label: 'Good', range: '0-35', color: '#00e400' },
        { label: 'Moderate', range: '36-75', color: '#ffff00' },
        { label: 'Unhealthy (Sensitive)', range: '76-185', color: '#ff7e00' },
        { label: 'Unhealthy', range: '186-304', color: '#ff0000' },
        { label: 'Very Unhealthy', range: '305-604', color: '#8f3f97' },
        { label: 'Hazardous', range: '605+', color: '#7e0023' }
      ]
    },
    'airvisual-co': {
      title: 'CO (ppm)',
      stops: [
        { label: 'Good', range: '0-4.4', color: '#00e400' },
        { label: 'Moderate', range: '4.5-9.4', color: '#ffff00' },
        { label: 'Unhealthy (Sensitive)', range: '9.5-12.4', color: '#ff7e00' },
        { label: 'Unhealthy', range: '12.5-15.4', color: '#ff0000' },
        { label: 'Very Unhealthy', range: '15.5-30.4', color: '#8f3f97' },
        { label: 'Hazardous', range: '30.5+', color: '#7e0023' }
      ]
    }
  };

  function buildLegendHtml(key) {
    var d = AIRVISUAL_LEGEND_DATA[key];
    if (!d) return '';
    var html = '<div class="airvisual-legend-title">' + d.title + '</div>';
    html += '<div class="airvisual-legend-items">';
    for (var i = 0; i < d.stops.length; i++) {
      var s = d.stops[i];
      html += '<div class="airvisual-legend-item">' +
        '<span class="airvisual-legend-swatch" style="background:' + s.color + '"></span>' +
        '<span class="airvisual-legend-label">' + s.range + ' - ' + s.label + '</span>' +
        '</div>';
    }
    html += '</div>';
    return html;
  }

  var _airvisualLegendControl = null;

  function showAirVisualLegend(key) {
    hideAirVisualLegend();
    if (typeof addUnifiedLegend !== 'function') return;
    var el = L.DomUtil.create('div', 'airvisual-legend leaflet-bar');
    L.DomEvent.disableClickPropagation(el);
    L.DomEvent.disableScrollPropagation(el);
    el.innerHTML = buildLegendHtml(key);
    addUnifiedLegend('airvisual', typeof createLegendWithToggle === 'function' ? createLegendWithToggle(el) : el);
    _airvisualLegendControl = true;
  }

  function hideAirVisualLegend() {
    if (typeof removeUnifiedLegend === 'function') removeUnifiedLegend('airvisual');
    _airvisualLegendControl = null;
  }

  var _labelsLayer = null;
  var _labelsPaneName = 'labelsPane';

  function showLabels() {
    if (_labelsLayer && map.hasLayer(_labelsLayer)) return;
    if (!map.getPane(_labelsPaneName)) {
        map.createPane(_labelsPaneName);
        map.getPane(_labelsPaneName).style.zIndex = '2000';
    }
    _labelsLayer = L.tileLayer(
      'https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}',
      { maxZoom: 23, attribution: 'Esri, HERE, Garmin, © OpenStreetMap contributors', interactive: false, pane: _labelsPaneName }
    );
    _labelsLayer.addTo(map);
  }

  function hideLabels() {
    if (_labelsLayer && map.hasLayer(_labelsLayer)) map.removeLayer(_labelsLayer);
    _labelsLayer = null;
  }

  var _activeAirVisualLayerKey = null;

  function refreshAirVisualPresentation() {
    var activeKeys = Object.keys(airVisualLayers).filter(function (key) { return map.hasLayer(airVisualLayers[key]); });
    if (!activeKeys.length) {
      _activeAirVisualLayerKey = null;
      hideAirVisualLegend();
      return;
    }
    if (activeKeys.indexOf(_activeAirVisualLayerKey) === -1) _activeAirVisualLayerKey = activeKeys[0];
    showAirVisualLegend(_activeAirVisualLayerKey);
  }

  function toggleAirVisualLayer(key, visible) {
    var layer = airVisualLayers[key];
    if (!layer) return;
    if (visible) {
      layer.addTo(map);
      _activeAirVisualLayerKey = key;
    } else if (map.hasLayer(layer)) {
      map.removeLayer(layer);
    }
    refreshAirVisualPresentation();
  }

  document.querySelectorAll('[data-airvisual-layer]').forEach(function (input) {
    input.addEventListener('change', function () {
      toggleAirVisualLayer(this.dataset.airvisualLayer, this.checked);
    });
  });

  // Reset Layers Control
  // Ikon cetak & spinner (outline tebal) — dipakai ulang di tombol & saat proses
  window.GEOPORTAL_PRINT_ICON = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9V3h12v6"/><path d="M6 18H4a2 2 0 0 1-2-2v-4a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v4a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="7" rx="1"/><path d="M9 18h6"/></svg>';
  window.GEOPORTAL_PRINT_SPINNER = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M12 3a9 9 0 1 0 9 9" opacity="0.9"/><path d="M12 3a9 9 0 0 1 9 9" opacity="0.25"/></svg>';

  // Print Map Control (global) — tampil di semua tab
  const PrintMapControl = L.Control.extend({
    options: { position: 'bottomright' },
    onAdd() {
      const btn = L.DomUtil.create('button', 'geoportal-print-btn');
      btn.innerHTML = window.GEOPORTAL_PRINT_ICON;
      btn.title = 'Cetak peta (semua layer aktif)';
      btn.setAttribute('aria-label', 'Cetak peta');
      L.DomEvent.disableClickPropagation(btn);
      L.DomEvent.disableScrollPropagation(btn);
      btn.addEventListener('click', () => {
        if (typeof window.printGeoportalMap === 'function') window.printGeoportalMap();
      });
      return btn;
    }
  });

  function resetAllLayersImpl() {
        _layerCatalogState = {};
        if (typeof window.clearMitraDaratLayers === 'function') window.clearMitraDaratLayers();
        if (typeof window.clearArcGISRestLayers === 'function') window.clearArcGISRestLayers();
        // 1. Matikan layer jalan & angin (checkbox-driven)
        const toggles = [
          'toggleTransjakarta',
          'toggleTransjogja',
          'toggleTollRoad', 'toggleNonTollRoad', 'toggleNationalRoad',
          'toggleWindAnim', 'toggleWindRgb', 'toggleRhRgb', 'toggleTp24Rgb',
          'togglePm25Rgb', 'toggleHthRgb', 'toggleBmkgNormalHujan',
          'toggleMaritimeAngin', 'toggleMaritimeGelombang', 'toggleMaritimeSwell', 'toggleMaritimeWindSea',
           'toggleGhrsstSstAnomali',
          'toggleSawahDilindungi', 'toggleSawahNasional50k',
          'toggleBppLayer', 'toggleSawitLayer', 'toggleErosiLayer',
          'toggleHotspotLayer', 'toggleKawasanHutanLayer', 'toggleGambutLayer', 'toggleKhLayer', 'togglePippibLayer',
          'kwshutan-planologi', 'brmp-provitas', 'brmp-ip', 'brmp-sc',
          'toggleCuacaPelabuhanLayer', 'toggleCuacaPerairanLayer',
          'toggleSawitNasionalLayer', 'toggleSawitPerkebunanLayer', 'toggleRehabDasLayer', 'togglePerkebunanPl24Layer',
          'toggleRktnSumateraLayer', 'toggleRktnSulawesiLayer', 'toggleRktnPapuaLayer', 'toggleRktnMalukuLayer', 'toggleRktnKalimantanLayer', 'toggleRktnJawaLayer', 'toggleRktnBaliNtLayer',
          'toggleDemnasOverlay', 'toggleSebaranPasar', 'toggleSppgLayer', 'toggleSppgSebaranLayer', 'toggleSppgDistrictLayer',
          'toggleConcessionsLayer', 'toggleProtectedLayer', 'toggleMangroveLayer', 'togglePeatlandLayer',
          'toggleBumiPersilLayer',
          'toggleGistaruPersilLayer',
          'toggleFsvaLayer',
          'toggleLsdTmsLayer', 'toggleLbsTmsLayer',
          'toggleDiTmsLayer', 'toggleSaluranIrTmsLayer', 'toggleRtrwTmsLayer',
          'toggleSekolahLayer',
          'st2023:batas_desa', 'st2023:batas_kecamatan', 'st2023:batas_kabupaten', 'st2023:batas_provinsi',
          'st2023:dasymetric_utp', 'st2023:dasymetric_utp_tp', 'st2023:dasymetric_utp_horti', 'st2023:dasymetric_utp_holti',
          'st2023:dasymetric_utp_hutan', 'st2023:dasymetric_utp_ikan', 'st2023:dasymetric_utp_kebun',
          'st2023:dasymetric_utp_milenial', 'st2023:dasymetric_utp_ternak', 'st2023:dasymetric_utp_urban',
          'st2023:geotagging', 'st2023:geotagging_tanaman_pangan', 'st2023:geotagging_hortikultura',
          'st2023:geotagging_kebun', 'st2023:geotagging_hutan', 'st2023:geotagging_ikan', 'st2023:geotagging_ternak',
          'st2023:infrastruktur_pertanian', 'st2023:gurem_lahan_vw',
          'st2023:utp_ihk_01', 'st2023:utp_ihk_02', 'st2023:utp_ihk_03', 'st2023:utp_ihk_04',
          'st2023:utp_ihk_05', 'st2023:utp_ihk_06', 'st2023:utp_ihk_07', 'st2023:utp_ihk_08',
          'st2023:utp_ihk_09', 'st2023:utp_ihk_10', 'st2023:utp_ihk_11', 'st2023:utp_ihk_12',
          'st2023:utp_ihk_13', 'st2023:utp_ihk_14', 'st2023:utp_ihk_15', 'st2023:utp_ihk_16', 'st2023:utp_ihk_17',
          'bps-lbs-2024',
          'arcgis-sawah-2023', 'arcgis-sawah-2019',
            'arcgis-kawasan-padi', 'arcgis-kawasan-jagung', 'arcgis-kawasan-kedelai',
            'arcgis-vt-lbs-2024', 'arcgis-vt-lbs-2019',
            'opt-padi-penggerek', 'opt-padi-wbc', 'opt-padi-tikus', 'opt-padi-blas', 'opt-padi-kresek', 'opt-padi-tungro', 'opt-padi-kerdil',
            'opt-jagung-lalat', 'opt-jagung-penggerek', 'opt-jagung-tikus', 'opt-jagung-blay', 'opt-jagung-penggerek-tongkol', 'opt-jagung-ulat-litura', 'opt-jagung-ulat-frugiperda',
            'opt-kedelai-tikus', 'opt-kedelai-penggerek-polong', 'opt-kedelai-penggulung', 'opt-kedelai-ulat-litura', 'opt-kedelai-ulat-jengkal'
         ];
        toggles.forEach(id => {
          const el = document.getElementById(id);
          if (el && el.checked) {
            el.checked = false;
            el.dispatchEvent(new Event('change'));
          }
        });

        if (typeof window.toggleTransjakarta === 'function') window.toggleTransjakarta(false);
        if (typeof window.toggleTransjogja === 'function') window.toggleTransjogja(false);
        if (typeof window.toggleKwshutanPlanologiLayer === 'function') window.toggleKwshutanPlanologiLayer(false);
        if (typeof window.toggleProvitasKementanLayer === 'function') window.toggleProvitasKementanLayer(false);
        if (typeof window.toggleIpKementanLayer === 'function') window.toggleIpKementanLayer(false);
        if (typeof window.toggleSiscropScLayer === 'function') window.toggleSiscropScLayer(false);
        if (typeof toggleTollRoadLayer === 'function') toggleTollRoadLayer(false);
        if (typeof toggleNonTollRoadLayer === 'function') toggleNonTollRoadLayer(false);
         if (typeof toggleNationalRoadLayer === 'function') toggleNationalRoadLayer(false);

        // 1b. Matikan semua OPT layer
        if (typeof window.toggleOPTPest === 'function') {
          ['opt-padi-penggerek','opt-padi-wbc','opt-padi-tikus','opt-padi-blas','opt-padi-kresek','opt-padi-tungro','opt-padi-kerdil',
           'opt-jagung-lalat','opt-jagung-penggerek','opt-jagung-tikus','opt-jagung-blay','opt-jagung-penggerek-tongkol','opt-jagung-ulat-litura','opt-jagung-ulat-frugiperda',
           'opt-kedelai-tikus','opt-kedelai-penggerek-polong','opt-kedelai-penggulung','opt-kedelai-ulat-litura','opt-kedelai-ulat-jengkal'
          ].forEach(function (k) { window.toggleOPTPest(k, false); });
        }
        if (typeof window.toggleKategoriWilayahOpt === 'function' && window.KATEGORI_OPT_ATTR_DATA) {
          Object.keys(window.KATEGORI_OPT_ATTR_DATA).forEach(function (k) { window.toggleKategoriWilayahOpt(k, false); });
        }
        if (typeof window.toggleOPTPerkebunan === 'function' && window.OPTP_LAYER_IDS) {
          window.OPTP_LAYER_IDS.forEach(function (k) { window.toggleOPTPerkebunan(k, false); });
        }
        if (typeof window.toggleOPTHorti === 'function' && window.OPTH_LAYER_IDS) {
          window.OPTH_LAYER_IDS.forEach(function (k) { window.toggleOPTHorti(k, false); });
        }

        // 2. Matikan semua geoportal WMS/WFS layers
        geoportalLayers.forEach((layer) => {
          if (map.hasLayer(layer)) map.removeLayer(layer);
        });

        // 3. Matikan ArcGIS Sawah & Kawasan layers
        if (typeof arcgisSawahLayers !== 'undefined') {
          Object.keys(arcgisSawahLayers).forEach(key => {
            if (arcgisSawahLayers[key] && map.hasLayer(arcgisSawahLayers[key])) {
              map.removeLayer(arcgisSawahLayers[key]);
            }
          });
        }

        // 3b-1. Matikan semua BPS/KSA WMS layers dari Geotani
        if (typeof bpsSt2023Layers !== 'undefined') {
          Object.keys(bpsSt2023Layers).forEach(function (key) {
            if (bpsSt2023Layers[key] && map.hasLayer(bpsSt2023Layers[key])) {
              map.removeLayer(bpsSt2023Layers[key]);
            }
          });
        }
        if (typeof bpsWmtsLayers !== 'undefined') {
          Object.keys(bpsWmtsLayers).forEach(function (key) {
            if (bpsWmtsLayers[key] && map.hasLayer(bpsWmtsLayers[key])) {
              map.removeLayer(bpsWmtsLayers[key]);
            }
          });
        }

        // 3c. Uncheck geoportal jsTree nodes
        var geoportalTree = $('#geoportalLayerList').jstree(true);
        if (geoportalTree) {
          geoportalTree.uncheck_all();
        }

        // 4. Matikan Sawah Dilindungi & Sawah Nasional (non-checkbox fallback)
        if (typeof sawahDilindungiLayer !== 'undefined' && sawahDilindungiLayer && map.hasLayer(sawahDilindungiLayer)) {
          map.removeLayer(sawahDilindungiLayer);
          sawahDilindungiLayer = null;
        }
        if (typeof sawahNasionalLayer !== 'undefined' && sawahNasionalLayer && map.hasLayer(sawahNasionalLayer)) {
          map.removeLayer(sawahNasionalLayer);
          sawahNasionalLayer = null;
        }

        // 4b. Matikan Erosi KTA layer (non-checkbox fallback)
        if (typeof erosiLayer !== 'undefined' && erosiLayer && map.hasLayer(erosiLayer)) {
          map.removeLayer(erosiLayer);
          erosiLayer = null;
        }

        // 4c. Matikan VIIRS NOAA-20 & ECMWF Fire layers
        toggleViirsNoaa20Layer(false);
        toggleEcmwfFireLayer(false);

        // 4d. Matikan GHRSST SST Anomaly & time slider
        toggleGhrsstSstAnomali(false);

        // 5. Matikan GeoID boundary layer
        if (typeof geoidBoundaryLayer !== 'undefined' && geoidBoundaryLayer && map.hasLayer(geoidBoundaryLayer)) {
          map.removeLayer(geoidBoundaryLayer);
          geoidBoundaryLayer = null;
        }
        if (typeof clearGeoidChildBoundaries === 'function') clearGeoidChildBoundaries();

        // 5b. Bersihkan hasil analisis GeoTani: KTA, LBS, dan NDVI.
        if (typeof clearOverlay === 'function') clearOverlay();
        if (typeof clearLbsAnalysis === 'function') clearLbsAnalysis();
        if (typeof clearNdviAnalysis === 'function') clearNdviAnalysis();
        if (typeof clearLandcoverAnalysis === 'function') clearLandcoverAnalysis();
        if (typeof clearDemOverlay === 'function') clearDemOverlay();
        // 5c. Bersihkan layer SLS dan LBS/LSD. Keduanya terikat pada satu desa,
        // jadi harus ikut hilang bersama batas desanya -- kalau tidak, polygon
        // desa sebelumnya masih tertinggal di peta.
        if (typeof GeoTaniSls !== 'undefined' && typeof GeoTaniSls.clear === 'function') GeoTaniSls.clear();
        if (typeof GeoTaniLbsLsd !== 'undefined' && typeof GeoTaniLbsLsd.clear === 'function') GeoTaniLbsLsd.clear();
        // Tutupan Lahan juga terikat pada satu desa, jadi ikut dilepas.
        if (typeof GeoTaniTutupan !== 'undefined' && typeof GeoTaniTutupan.clear === 'function') GeoTaniTutupan.clear();
        // Status terbuka atau tertutupnya kartu TIDAK diubah di sini untuk
        // ketiga kartu GeoTani ini. Itu pilihan pengguna: menutupnya di
        // reset atau saat pindah tab akan menyembunyikan hasil yang baru
        // saja selesai dihitung, dan memaksa pengguna menekan judulnya lagi
        // hanya untuk membacanya.

        // 5d. Bersihkan file yang dimuat lewat Alat Analisis, termasuk GPX/KML
        // serta marker, jejak, dan kartu Animasi Track.
        if (typeof clearAlatLayers === 'function') clearAlatLayers();

        // 5c. Sembunyikan choropleth BPS indikator
        if (typeof hideChoropleth === 'function') hideChoropleth();

        // 5d. Hapus layer geopangan (choropleth harga pangan)
        if (typeof clearGeopanganLayers === 'function') clearGeopanganLayers();

        // 6. Hapus map click marker
        if (mapClickMarker && map.hasLayer(mapClickMarker)) {
          map.removeLayer(mapClickMarker);
          mapClickMarker = null;
        }

        // 7. Bersihkan marker grup
        if (weatherMarkersGroup) weatherMarkersGroup.clearLayers();
        if (selectedWeatherGroup) selectedWeatherGroup.clearLayers();
        if (cctvMarkersGroup) cctvMarkersGroup.clearLayers();
        if (earthquakeMarkerGroup) earthquakeMarkerGroup.clearLayers();
        if (typeof _gempaRadiusCircle !== 'undefined' && _gempaRadiusCircle) { map.removeLayer(_gempaRadiusCircle); _gempaRadiusCircle = null; }
        if (typeof _insightQuakeRadius !== 'undefined' && _insightQuakeRadius) { map.removeLayer(_insightQuakeRadius); _insightQuakeRadius = null; }
        if (typeof _popupMarkerGroup !== 'undefined' && _popupMarkerGroup) { _popupMarkerGroup.clearLayers(); _popupMarkerGroup = null; }
        if (typeof _faultLayerCleanup === 'function') _faultLayerCleanup();
        if (typeof _faultNewLayerCleanup === 'function') _faultNewLayerCleanup();
        if (typeof _jalurEvakuasiCleanup === 'function') _jalurEvakuasiCleanup();
        if (typeof _finiteFaultNTTCleanup === 'function') _finiteFaultNTTCleanup();
        if (typeof _worldPlatesLayerCleanup === 'function') _worldPlatesLayerCleanup();
        if (typeof kawasanHutanCleanup === 'function') kawasanHutanCleanup();
        if (typeof modisTimeSliderCleanup === 'function') modisTimeSliderCleanup();
        if (typeof modisAquaTimeSliderCleanup === 'function') modisAquaTimeSliderCleanup();
        if (typeof viirsTimeSliderCleanup === 'function') viirsTimeSliderCleanup();
        if (typeof viirsSnppTimeSliderCleanup === 'function') viirsSnppTimeSliderCleanup();
        if (typeof ociPaceTimeSliderCleanup === 'function') ociPaceTimeSliderCleanup();
        if (typeof chlorophyllTimeSliderCleanup === 'function') chlorophyllTimeSliderCleanup();
        if (typeof parTimeSliderCleanup === 'function') parTimeSliderCleanup();
        if (typeof aerosolSo2SliderCleanup === 'function') aerosolSo2SliderCleanup();
        if (typeof chlorophyllOverlayCleanup === 'function') chlorophyllOverlayCleanup();
        if (typeof parOverlayCleanup === 'function') parOverlayCleanup();
        if (typeof sentinel2TimeSliderCleanup === 'function') sentinel2TimeSliderCleanup();
        if (typeof bmkgHimawariSliderCleanup === 'function') bmkgHimawariSliderCleanup();
        if (typeof cleanupHujanLayer === 'function') cleanupHujanLayer();
        if (typeof modisViirsOverlayCleanup === 'function') modisViirsOverlayCleanup();
        if (typeof cuacaMaritimCleanup === 'function') cuacaMaritimCleanup();
        if (typeof pmtilesCleanup === 'function') pmtilesCleanup();
        if (typeof hideAirVisualLegend === 'function') hideAirVisualLegend();
        Object.keys(airVisualLayers).forEach(function (key) {
          if (map.hasLayer(airVisualLayers[key])) map.removeLayer(airVisualLayers[key]);
        });
        document.querySelectorAll('[data-airvisual-layer]').forEach(function (input) { input.checked = false; });
        _activeAirVisualLayerKey = null;
        Object.keys(omiLayers).forEach(function (key) {
          if (map.hasLayer(omiLayers[key])) map.removeLayer(omiLayers[key]);
        });
        _activeOmiLegendKey = null;
        if (typeof hideOmiLegend === 'function') hideOmiLegend();

        // Bersihkan layer sensor & katalog gempa
        document.querySelectorAll('#toggleKatalogGempa, #toggleHistoricalQuakes, #toggleSensorSeismic, #toggleSensorGlobal, #toggleHistoryGempa, #toggleSignificantMarkers, #toggleFeltMarkers, #toggleLatestEarthquake, #toggleViirsHotspots, #toggleModisHotspots48, #toggleModisHotspots7d, #toggleOpenaqPm25, #toggleOpenaqPm10, #toggleOpenaqPm1, #toggleSpi1m, #toggleSpi3m, #toggleSpi6m, #toggleSpi9m, #toggleSpi12m, #toggleSpei1m, #toggleSpei3m, #toggleSpei6m, #toggleSpei9m, #toggleSpei12m').forEach(function (cb) {
          if (cb) cb.checked = false;
        });
        if (typeof isKatalogGempaActive === 'function' && isKatalogGempaActive()) {
          document.getElementById('toggleKatalogGempa')?.dispatchEvent(new Event('change'));
        }
        if (typeof isHistoricalQuakesActive === 'function' && isHistoricalQuakesActive()) {
          document.getElementById('toggleHistoricalQuakes')?.dispatchEvent(new Event('change'));
        }
        if (typeof isViirsHotspotsActive === 'function' && isViirsHotspotsActive()) {
          document.getElementById('toggleViirsHotspots')?.dispatchEvent(new Event('change'));
        }
        if (typeof isModisHotspots48Active === 'function' && isModisHotspots48Active()) {
          document.getElementById('toggleModisHotspots48')?.dispatchEvent(new Event('change'));
        }
        if (typeof isModisHotspots7dActive === 'function' && isModisHotspots7dActive()) {
          document.getElementById('toggleModisHotspots7d')?.dispatchEvent(new Event('change'));
        }
        if (typeof isOpenaqPm25Active === 'function' && isOpenaqPm25Active()) {
          document.getElementById('toggleOpenaqPm25')?.dispatchEvent(new Event('change'));
        }
        if (typeof isOpenaqPm10Active === 'function' && isOpenaqPm10Active()) {
          document.getElementById('toggleOpenaqPm10')?.dispatchEvent(new Event('change'));
        }
        if (typeof isOpenaqPm1Active === 'function' && isOpenaqPm1Active()) {
          document.getElementById('toggleOpenaqPm1')?.dispatchEvent(new Event('change'));
        }
        if (typeof isSpi1mActive === 'function' && isSpi1mActive()) {
          document.getElementById('toggleSpi1m')?.dispatchEvent(new Event('change'));
        }
        if (typeof isSpi3mActive === 'function' && isSpi3mActive()) {
          document.getElementById('toggleSpi3m')?.dispatchEvent(new Event('change'));
        }
        if (typeof isSpi6mActive === 'function' && isSpi6mActive()) {
          document.getElementById('toggleSpi6m')?.dispatchEvent(new Event('change'));
        }
        if (typeof isSpi9mActive === 'function' && isSpi9mActive()) {
          document.getElementById('toggleSpi9m')?.dispatchEvent(new Event('change'));
        }
        if (typeof isSpi12mActive === 'function' && isSpi12mActive()) {
          document.getElementById('toggleSpi12m')?.dispatchEvent(new Event('change'));
        }
        if (typeof isSpei1mActive === 'function' && isSpei1mActive()) {
          document.getElementById('toggleSpei1m')?.dispatchEvent(new Event('change'));
        }
        if (typeof isSpei3mActive === 'function' && isSpei3mActive()) {
          document.getElementById('toggleSpei3m')?.dispatchEvent(new Event('change'));
        }
        if (typeof isSpei6mActive === 'function' && isSpei6mActive()) {
          document.getElementById('toggleSpei6m')?.dispatchEvent(new Event('change'));
        }
        if (typeof isSpei9mActive === 'function' && isSpei9mActive()) {
          document.getElementById('toggleSpei9m')?.dispatchEvent(new Event('change'));
        }
        if (typeof isSpei12mActive === 'function' && isSpei12mActive()) {
          document.getElementById('toggleSpei12m')?.dispatchEvent(new Event('change'));
        }
        if (typeof isSensorSeismicActive === 'function' && isSensorSeismicActive()) {
          document.getElementById('toggleSensorSeismic')?.dispatchEvent(new Event('change'));
        }
        if (typeof isSensorGlobalActive === 'function' && isSensorGlobalActive()) {
          document.getElementById('toggleSensorGlobal')?.dispatchEvent(new Event('change'));
        }
        if (typeof isHistoryGempaActive === 'function' && isHistoryGempaActive()) {
          document.getElementById('toggleHistoryGempa')?.dispatchEvent(new Event('change'));
        }
        if (typeof quakeResetLayers === 'function') quakeResetLayers();

        // Bersihkan layer gunung api
        if (document.getElementById('toggleVolcanoLayer')) {
          document.getElementById('toggleVolcanoLayer').checked = false;
        }
        if (typeof isVolcanoLayerActive === 'function' && isVolcanoLayerActive()) {
          document.getElementById('toggleVolcanoLayer')?.dispatchEvent(new Event('change'));
        }

        // Bersihkan layer gerakan tanah
        if (document.getElementById('toggleGertanLayer')) {
          document.getElementById('toggleGertanLayer').checked = false;
        }
        if (typeof isGertanLayerActive === 'function' && isGertanLayerActive()) {
          document.getElementById('toggleGertanLayer')?.dispatchEvent(new Event('change'));
        }

        // Bersihkan layer KRB Gunung Api
        if (document.getElementById('toggleKrbGunungApi')) {
          document.getElementById('toggleKrbGunungApi').checked = false;
        }
        if (typeof isKrbGunungApiActive === 'function' && isKrbGunungApiActive()) {
          document.getElementById('toggleKrbGunungApi')?.dispatchEvent(new Event('change'));
        }

        // Bersihkan layer KRB Titik Gas Vulkanik
        if (document.getElementById('toggleKrbTitik')) {
          document.getElementById('toggleKrbTitik').checked = false;
        }
        if (typeof isKrbTitikActive === 'function' && isKrbTitikActive()) {
          document.getElementById('toggleKrbTitik')?.dispatchEvent(new Event('change'));
        }

        // Gempa NTT layers removed

        // Bersihkan layer geologi BNPB
        var gnCb = document.getElementById('toggleGeologiBNPB');
        if (gnCb && gnCb.checked) { gnCb.checked = false; gnCb.dispatchEvent(new Event('change')); }

        // Bersihkan province boundary
        if (typeof window.toggleProvinceBoundary === 'function') window.toggleProvinceBoundary(false);
        var pbCb = document.getElementById('toggleProvinceBoundary');
        if (pbCb) pbCb.checked = false;

        // Bersihkan foto udara / imagery BIG
        var fuClearIds = (typeof window.getFuLayerIds === 'function')
          ? window.getFuLayerIds()
          : ['toggleFuPadang', 'toggleFuKendari', 'toggleFuBitung', 'toggleFuMakassar', 'toggleFuPlanetScope', 'toggleFuBanten'];
        fuClearIds.forEach(function (fuId) {
          if (typeof window.toggleFuLayer === 'function') window.toggleFuLayer(fuId, false);
          var fuEl = document.getElementById(fuId);
          if (fuEl) fuEl.checked = false;
        });

        // Bersihkan layer geologi BIG
        var bigGeoToggles = ['togglePetaGeologi', 'toggleGeostruktur', 'togglePatahanAktif', 'toggleLikuifaksi', 'toggleKarst'];
        var bigGeoFns = ['isPetaGeologiActive', 'isGeostrukturActive', 'isPatahanAktifActive', 'isLikuifaksiActive', 'isKarstActive'];
        bigGeoToggles.forEach(function (id) {
          var el = document.getElementById(id);
          if (el) el.checked = false;
        });
        bigGeoFns.forEach(function (fn, i) {
          if (typeof window[fn] === 'function' && window[fn]()) {
            document.getElementById(bigGeoToggles[i])?.dispatchEvent(new Event('change'));
          }
        });

        // 8. Uncheck semua checkbox geoportal & arcgis
        document.querySelectorAll('[data-geolayer]').forEach(cb => { cb.checked = false; });

        // 9. Matikan wind animation
        if (typeof toggleWindAnimation === 'function') toggleWindAnimation(false);
        const windControls = document.getElementById('windControls');
        if (windControls) windControls.style.display = 'none';

        // 10b. Reset hillshade & PTH overlays
        if (typeof bnpbHillshade !== 'undefined') bnpbHillshade.cleanupAll();
        var hsCb = document.getElementById('toggleHillshade');
        var btCb = document.getElementById('toggleBatnas');
        if (hsCb) hsCb.checked = false;
        if (btCb) btCb.checked = false;

        // 10b-1. Reset layer persil ATR/BPN (BHUMI + GISTARU)
        if (typeof toggleBumiPersilLayer === 'function') toggleBumiPersilLayer(false);
        if (typeof toggleGistaruPersilLayer === 'function') toggleGistaruPersilLayer(false);

        // Layer dari kategori dinamis (IGTPR) punya toggle sendiri.
        if (typeof window.resetDynamicCatalogLayers === 'function') window.resetDynamicCatalogLayers();

        setBaseMap('google-maps');
        currentBasemapName = 'google-maps';
        window.currentBasemapName = 'google-maps';

        // 10b. Bersihkan drawing & measure
        if (typeof clearDrawings === 'function') clearDrawings();

        // 10c. Bersihkan unified legend & slider
        if (typeof clearUnifiedLegend === 'function') clearUnifiedLegend();
        if (typeof clearUnifiedSlider === 'function') clearUnifiedSlider();

        // 10e. Uncheck ALL layer catalog checkboxes (lc_ prefixed) and trigger their handlers
        var lcDd = document.getElementById('layerCatalogDropdown');
        if (lcDd) {
          lcDd.querySelectorAll('.lc-item input[type="checkbox"]').forEach(function(cb) {
            if (cb.checked) {
              cb.checked = false;
              cb.dispatchEvent(new Event('change'));
            }
          });
          delete lcDd.dataset.built;
        }

        // 10e2. Kembalikan pilihan identifikasi klik BHUMI ke default
        // (layer inti: zona nilai, nilai bidang, toponim) + matikan heatmap.
        try { localStorage.removeItem(BHUMI_IDENTIFY_STORAGE_KEY); } catch (e) {}
        bhumiIdentifyHydrate();
        if (typeof window.toggleBhumiHeatmap === 'function') window.toggleBhumiHeatmap(false);

        // 10f. Sync layer catalog checkboxes
        if (typeof syncLayerCatalogState === 'function') syncLayerCatalogState();

        // 11. Reset detail panel
        const detailPanel = document.getElementById('detail-panel');
        if (detailPanel) detailPanel.classList.add('hidden');
        const detailBtn = window._detailPanelBtn;
        if (detailBtn) detailBtn.classList.remove('active');
  }
  window.__geoportalPrintCtrl = new PrintMapControl();

  function resetAllLayers() {
    if (window.__resetAllLayersRunning) return;
    window.__resetAllLayersRunning = true;
    try { resetAllLayersImpl(); }
    finally { window.__resetAllLayersRunning = false; }
  }
  document.getElementById('resetLayersBtn').addEventListener('click', resetAllLayers);
  window.resetAllLayers = resetAllLayers;
  window.getLayerCatalogData = function () { return LAYER_CATALOG_DATA; };

  /* ── Pindahkan tombol ke dalam FAB ── */
  setTimeout(function () {
    createGeotoolsFAB();
    /* GeoData ditempelkan tepat setelah GeoTools: keduanya membuka sheet
     * yang sama, dan GeoData adalah tab yang paling sering dipakai, jadi
     * dua tombol ini sebaiknya bersebelahan di barisan FAB. */
    createGeoDataFAB();
    moveToFAB('.draw-fab-wrap', 'Alat');
    createGeoIntelFAB();
    /* Layer Aktif sengaja ditempel tepat di kiri "Semua Tabel" (permintaan
     * 2026-11-01): keduanya mengelola isi layer -- satu daftar layer aktif,
     * satu tabel atributnya -- jadi bersebelahan. */
    createActiveLayersFAB();
    createAttrTableFAB();
    syncMobileFabItems();
    var fabItems = document.querySelector('.map-fab-items');
    if (fabItems && window.MutationObserver) {
      new MutationObserver(syncMobileFabItems).observe(fabItems, { childList: true });
    }

    /* ── Zoom Control di bawah tengah ── */
    var zoomWrap = document.querySelector('.zoom-control-wrap');
    var fabItems = document.querySelector('.map-fab-items');
    if (zoomWrap && fabItems && window.innerWidth > 768) {
      /* Desktop memakai satu dock agar zoom menyatu dengan tombol FAB. */
      fabItems.appendChild(zoomWrap);
      zoomWrap.style.position = 'static';
      zoomWrap.style.bottom = 'auto';
      zoomWrap.style.left = 'auto';
      zoomWrap.style.transform = 'none';
      zoomWrap.style.zIndex = 'auto';
      zoomWrap.style.flexDirection = 'row';
      zoomWrap.style.gap = '2px';
    }
  }, 300);

  let selectedWilayahId = "3313000000";
  let selectedRtrId = "001";
  let mapClickMarker = null;
  let wilayahLookup = [];
  let selectedWeatherMarker = null;

  const weatherMarkersGroup = L.layerGroup().addTo(map);
  const selectedWeatherGroup = L.layerGroup().addTo(map);
  const cctvMarkersGroup = L.markerClusterGroup({
    maxClusterRadius: 20,
    disableClusteringAtZoom: 14,
    spiderfyOnMaxZoom: true,
    showCoverageOnHover: false,
    zoomToBoundsOnClick: true,
    iconCreateFunction: function(cluster) {
      const count = cluster.getChildCount();
      const size = count < 10 ? 26 : count < 30 ? 34 : count < 60 ? 42 : 52;
      return L.divIcon({
        html: '<div style="display:flex;align-items:center;justify-content:center;width:' + size + 'px;height:' + size + 'px;border-radius:50%;background:rgba(14,165,233,0.9);color:#fff;font-weight:700;font-size:12px;border:2px solid rgba(255,255,255,0.9);box-shadow:0 2px 8px rgba(15,23,42,0.18);">' + count + '</div>',
        className: 'cctv-cluster-marker',
        iconSize: [size, size],
        iconAnchor: [size / 2, size / 2]
      });
    }
  }).addTo(map);
  const earthquakeMarkerGroup = L.layerGroup().addTo(map);
  const geoportalLayers = new Map();
  const GEOPORTAL_WMS_URL = 'https://pisda.sukoharjokab.go.id/geoserver/ows';
  const PEMPROV_WMS_URL = 'https://geoserver.jatimprov.go.id/geoserver/wms';
  const MAGELANG_WMS_URL = 'https://geoportal.magelangkota.go.id/geoserver/ows';
  const IGTPR_WMS_URL = 'https://igtpr.atrbpn.go.id/geoserver/ows';
  const BPS_WMS_URL = 'https://geoserver.bps.go.id/ows';
  const KLATEN_WMS_URL = 'https://geoportal.klaten.go.id/geoserver/wms';
  const CIREBON_WMS_URL = 'https://geoserver.cirebonkota.go.id/geoserver/wms';
const BHUMI_PERSIL_WMS_URL = 'https://bhumi.atrbpn.go.id/expapi/wms?authkey=e61b8fc8-20e2-442b-8e27-da62f6e6245v';
const GISTARU_WMS_URL = 'https://atlas.atrbpn.go.id/geoserver/gistaru/ows';
/* Lahan sawah dilindungi - GISLINER. Layer tile biner (hijau = sawah
 * dilindungi, transparan = bukan sawah), format XYZ, CORS terbuka.
 * Cakupannya belum nasional: diuji hanya Jawa yang utuh, sedangkan
 * Kalimantan, Maluku, Papua dan NTT kosong di atas zoom 7. Karena itu
 * layer dibatasi ke Jawa supaya wilayah kosong tidak terbaca sebagai error. */
const SAWAH_TILE_URL = 'https://gisliner.atrbpn.go.id/layers/tms/public/269_lsd_/{z}/{x}/{y}/?tileSize=256';
/* Leaflet memakai urutan [[latSelatan, lonBarat], [latUtara, lonTimur]]. */
const SAWAH_BOUNDS = [[-9.2, 105.0], [-5.2, 115.8]];
const SAWAH_COLOR = '#87cf15';

  /* ── Persil tanah ATR/BPN ──
   * Dua sumber, klasifikasi warna sama persis (delapan jenis hak):
   *   - BHUMI  : bhumi.atrbpn.go.id/expapi, layer petabpn:PersilBerdasarkanJenisHakStroke
   *   - GISTARU : atlas.atrbpn.go.id/geoserver/gistaru, layer gistaru:persil
   * Keduanya hanya menerima GetMap, jadi jangan pakai library WMS yang
   * memanggil GetCapabilities. GISTARU tidak mengirim header CORS, tetapi
   * tile Leaflet dimuat lewat <img> sehingga tetap bisa ditampilkan tanpa
   * proxy -- asal option crossOrigin tidak diaktifkan. */
  var bumiPersilLayer = null;
  var gistaruPersilLayer = null;
  var bhumiPersilNasionalLayer = null;
  var sawahLayer = null;
  var legendSawahShown = false;
  var legendPersilShown = false;

  /* Warna asli hasil render BHUMI, diambil dari sampling tile. GetLegendGraphic
   * GISTARU memakai warna yang sama pada opacity ~0,70 di atas putih, jadi
   * kedua sumber memakai palet yang sama persis. */
  var PERSIL_LEGEND = [
    { color: '#FFAA00', label: 'Hak Milik' },
    { color: '#BBB52B', label: 'Hak Guna Usaha' },
    { color: '#A5BFDD', label: 'Hak Guna Bangunan' },
    { color: '#389C22', label: 'Hak Pakai' },
    { color: '#B8358C', label: 'Hak Pengelolaan' },
    { color: '#244AA3', label: 'Hak Wakaf' },
    { color: '#42E5F4', label: 'Tanah Adat' },
    { color: '#686868', label: 'Belum Terdaftar' }
  ];

  function anyPersilLayerActive() {
    return !!((bumiPersilLayer && map.hasLayer(bumiPersilLayer)) ||
              (gistaruPersilLayer && map.hasLayer(gistaruPersilLayer)) ||
              (bhumiPersilNasionalLayer && map.hasLayer(bhumiPersilNasionalLayer)));
  }

  function showPersilLegend() {
    if (legendPersilShown) return;
    if (typeof addUnifiedLegend !== 'function') return;

    var div = L.DomUtil.create('div', 'atrbpn-legend');
    L.DomEvent.disableClickPropagation(div);

    var items = PERSIL_LEGEND.map(function (item) {
      return '<div class="atrbpn-legend-item">' +
        '<span class="atrbpn-legend-dot" style="background:' + item.color + ';"></span>' +
        '<span>' + item.label + '</span>' +
      '</div>';
    }).join('');

    div.innerHTML =
      '<div class="atrbpn-legend-title">Legenda Persil — ATR/BPN</div>' +
      '<div class="atrbpn-legend-items">' + items + '</div>' +
      '<div class="atrbpn-legend-source">Sumber: ATR/BPN — BHUMI &amp; GISTARU</div>';

    addUnifiedLegend('atrbpn-persil', typeof createLegendWithToggle === 'function' ? createLegendWithToggle(div) : div);
    legendPersilShown = true;
  }

  function hidePersilLegend() {
    if (typeof removeUnifiedLegend !== 'function') return;
    removeUnifiedLegend('atrbpn-persil');
    legendPersilShown = false;
  }

  /* Legenda dipakai bersama, jadi baru disembunyikan setelah TIDAK ada
   * layer persil yang masih menyala. */
  function refreshPersilLegend() {
    if (anyPersilLayerActive()) showPersilLegend();
    else hidePersilLegend();
  }

  function zoomToPersilDetail() {
    /* Persil hanya terbaca pada zoom dekat, jadi perbesar ke level detail di
     * titik tengah peta yang sedang dilihat. Sengaja tidak memanggil
     * setView ke koordinat tetap supaya posisi pengguna tidak hilang. */
    var detailZoom = Math.max(map.getZoom(), 18);
    if (detailZoom > map.getZoom()) {
      map.flyTo(map.getCenter(), detailZoom, { duration: 0.8 });
    }
  }

  function toggleBumiPersilLayer(show) {
    if (show) {
      if (bumiPersilLayer && map.hasLayer(bumiPersilLayer)) return;
      bumiPersilLayer = L.tileLayer.wms(BHUMI_PERSIL_WMS_URL, {
        layers: 'petabpn:PersilBerdasarkanJenisHakStroke',
        format: 'image/png',
        transparent: true,
        version: '1.1.1',
        crs: L.CRS.EPSG3857,
        attribution: 'ATR/BPN - Bhumi Persil'
      });
      bumiPersilLayer.addTo(map);
      zoomToPersilDetail();
      refreshPersilLegend();
    } else {
      if (bumiPersilLayer && map.hasLayer(bumiPersilLayer)) map.removeLayer(bumiPersilLayer);
      bumiPersilLayer = null;
      refreshPersilLegend();
    }
  }
  window.toggleBumiPersilLayer = toggleBumiPersilLayer;
  window.isBumiPersilLayerActive = function () {
    return !!(bumiPersilLayer && map.hasLayer(bumiPersilLayer));
  };

  function toggleGistaruPersilLayer(show) {
    if (show) {
      if (gistaruPersilLayer && map.hasLayer(gistaruPersilLayer)) return;
      gistaruPersilLayer = L.tileLayer.wms(GISTARU_WMS_URL, {
        layers: 'gistaru:persil',
        format: 'image/png',
        transparent: true,
        version: '1.1.1',
        crs: L.CRS.EPSG3857,
        attribution: 'ATR/BPN - GISTARU'
      });
      gistaruPersilLayer.addTo(map);
      zoomToPersilDetail();
      refreshPersilLegend();
    } else {
      if (gistaruPersilLayer && map.hasLayer(gistaruPersilLayer)) map.removeLayer(gistaruPersilLayer);
      gistaruPersilLayer = null;
      refreshPersilLegend();
    }
  }
  window.toggleGistaruPersilLayer = toggleGistaruPersilLayer;
  window.isGistaruPersilLayerActive = function () {
    return !!(gistaruPersilLayer && map.hasLayer(gistaruPersilLayer));
  };

  /* ── Persil nasional (BHUMI /mprx/service) ──
   * WMS 1.3 publik dengan layer bhumi_persil; melayani seluruh Indonesia
   * (diuji dari Medan, Makassar sampai Jayapura pada zoom 10-19). Dua
   * syarat yang tidak bisa dilanggar:
   *   - WIDTH/HEIGHT harus tepat 512; ukuran lain ditolak GeoServer;
   *   - nginx hanya menerima Referer dari domain bhumi, jadi tile dimuat
   *     lewat kta-cors-proxy yang menyuntikkan Referer
   *     https://bhumi.atrbpn.go.id/peta (browser dilarang memalsukan
   *     Referer, tidak ada cara lain dari sisi klien).
   * URL tile disusun manual karena Leaflet tidak mengenal VERSION=1.3.0
   * (pergantian SRS -> CRS). BBOX memakai lebar span x (tileSize/256):
   * dengan tileSize 512 satu tile Leaflet mencakup dua kali lebar grid
   * 256 pada zoom yang sama. */
  var BHUMI_PERSIL_NASIONAL_PROXY = 'https://kta-cors-proxy.ms-ruang-imajinasi.workers.dev/?url=';

  function bhumiPersilNasionalTileUrl(coords) {
    var size = this.getTileSize().x;
    var half = 20037508.342789244;
    var span = ((half * 2) / Math.pow(2, coords.z)) * (size / 256);
    var minX = -half + coords.x * span;
    var maxY = half - coords.y * span;
    var bbox = minX + ',' + (maxY - span) + ',' + (minX + span) + ',' + maxY;
    var upstream = 'https://bhumi.atrbpn.go.id/mprx/service' +
      '?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetMap' +
      '&FORMAT=image%2Fpng&TRANSPARENT=true' +
      '&LAYERS=bhumi_persil&STYLES=' +
      '&SRS=EPSG:3857&CRS=EPSG:3857&TILED=true' +
      '&WIDTH=' + size + '&HEIGHT=' + size +
      '&BBOX=' + bbox;
    return BHUMI_PERSIL_NASIONAL_PROXY + encodeURIComponent(upstream);
  }

  function toggleBhumiPersilNasionalLayer(show) {
    if (show) {
      if (bhumiPersilNasionalLayer && map.hasLayer(bhumiPersilNasionalLayer)) return;
      bhumiPersilNasionalLayer = L.tileLayer('', {
        tileSize: 512,
        minZoom: 10,
        maxZoom: 21,
        attribution: 'ATR/BPN - BHUMI'
      });
      bhumiPersilNasionalLayer.getTileUrl = bhumiPersilNasionalTileUrl;
      /* Layanan BHUMI menolak permintaan tanpa sesi (403), dan penolakan itu
         tidak terlihat oleh Leaflet -- layernya hanya diam kosong, yang
         terbaca sebagai "layer rusak" tanpa keterangan. Tile yang gagal
         dihitung dulu; hanya setelah beberapa kali berturut-turut barulah
         pengguna diberi tahu, supaya satu tile yang kebetulan gagal tidak
         memunculkan peringatan palsu. */
      var tileGagal = 0;
      var tileBerhasil = false;
      bhumiPersilNasionalLayer.on('tileerror', function () {
        if (tileBerhasil) return;
        tileGagal++;
        if (tileGagal === 3 && typeof showMapToast === 'function') {
          showMapToast('Tile Persil Nasional gagal dimuat — layanan BHUMI menolak permintaan. ' +
            'Layer mungkin tampil kosong.', 'error');
        }
      });
      bhumiPersilNasionalLayer.on('tileload', function () {
        tileBerhasil = true;
        tileGagal = 0;
      });
      bhumiPersilNasionalLayer.addTo(map);
      showMapToast('Klik pada peta untuk melihat zona wilayah.', 'info');
      zoomToPersilDetail();
      refreshPersilLegend();
    } else {
      if (bhumiPersilNasionalLayer && map.hasLayer(bhumiPersilNasionalLayer)) map.removeLayer(bhumiPersilNasionalLayer);
      bhumiPersilNasionalLayer = null;
      bhumiPersilClearHighlight();
      refreshPersilLegend();
    }
  }
  window.toggleBhumiPersilNasionalLayer = toggleBhumiPersilNasionalLayer;
  window.isBhumiPersilNasionalLayerActive = function () {
    return !!(bhumiPersilNasionalLayer && map.hasLayer(bhumiPersilNasionalLayer));
  };

  /* XYZ yang disediakan plugin QGIS BHUMI Persil di komputer pengguna. */
  var BHUMI_QGIS_XYZ_URL = 'http://127.0.0.1:8765/bhumi/{z}/{x}/{y}.png';
  var bhumiPersilQgisLocalLayer = null;
  function toggleBhumiPersilQgisLocalLayer(show) {
    if (show) {
      if (bhumiPersilQgisLocalLayer && map.hasLayer(bhumiPersilQgisLocalLayer)) return;
      bhumiPersilQgisLocalLayer = L.tileLayer(BHUMI_QGIS_XYZ_URL, {
        tileSize: 256, minZoom: 9, maxZoom: 22,
        attribution: 'ATR/BPN - BHUMI · server lokal QGIS'
      });
      var sudahDiberiTahu = false;
      bhumiPersilQgisLocalLayer.on('tileerror', function () {
        if (sudahDiberiTahu) return;
        sudahDiberiTahu = true;
        showMapToast('Server QGIS lokal tidak terjangkau. Jalankan plugin BHUMI Persil dan izinkan akses jaringan lokal.', 'error');
      });
      bhumiPersilQgisLocalLayer.addTo(map);
    } else if (bhumiPersilQgisLocalLayer) {
      if (map.hasLayer(bhumiPersilQgisLocalLayer)) map.removeLayer(bhumiPersilQgisLocalLayer);
      bhumiPersilQgisLocalLayer = null;
    }
  }
  window.toggleBhumiPersilQgisLocalLayer = toggleBhumiPersilQgisLocalLayer;
  window.isBhumiPersilQgisLocalLayerActive = function () {
    return !!(bhumiPersilQgisLocalLayer && map.hasLayer(bhumiPersilQgisLocalLayer));
  };

  function salinBhumiQgisXyz(btn) {
    if (typeof window.RKRequireGoogleLogin !== 'function') {
      showMapToast('Login Google belum siap. Muat ulang halaman lalu coba kembali.', 'error');
      return;
    }
    window.RKRequireGoogleLogin(function () {
      function berhasil() {
        btn.textContent = 'URL tersalin';
        showMapToast('URL XYZ BHUMI disalin. Tambahkan di QGIS sebagai XYZ Tiles.', 'info');
        window.setTimeout(function () { btn.textContent = 'Salin URL XYZ untuk QGIS'; }, 1800);
      }
      if (navigator.clipboard && window.isSecureContext) {
        navigator.clipboard.writeText(BHUMI_QGIS_XYZ_URL).then(berhasil).catch(function () {
          if (!bhumiPersilCopyFallback(BHUMI_QGIS_XYZ_URL, berhasil)) {
            window.prompt('Salin URL XYZ ini untuk QGIS:', BHUMI_QGIS_XYZ_URL);
          }
        });
      } else {
        if (!bhumiPersilCopyFallback(BHUMI_QGIS_XYZ_URL, berhasil)) {
          window.prompt('Salin URL XYZ ini untuk QGIS:', BHUMI_QGIS_XYZ_URL);
        }
      }
    });
  }

  /* ── Identifikasi persil saat klik (BHUMI /expapi/getPersil) ──
    * Saat layer Persil Nasional menyala, setiap klik peta mengirim query
    * titik (bbox viewport + posisi piksel klik, format identik dengan app
    * BHUMI) ke getPersil lewat kta-cors-proxy -- worker menyuntikkan
    * Referer/Origin/UA browser BHUMI dan meneruskan Authorization +
    * x-timestamp/x-signature + x-client-pubkey. Sejak rotasi kedua
    * 2026-10-22 getPersil menuntut: tanda tangan request (SHA256
    * timestamp+secret, masih sama), kunci pub ECDH P-256 yang baru
    * setiap permintaan (x-client-pubkey, dari bundle resmi BHUMI
    * chunk 8815 fungsi CJ()), dan Authorization JWT. Login memakai
    * akun publik yang hardcoded di app BHUMI; JWT di-cache ~50 menit.
    * Respons berupa AES-OpenSSL dengan passphrase hasil sesi ECDH
    * (SHA256 atas shared secret) didekripsi langsung di browser; bila
    * server tak memakai ECDH, fallback ke passphrase statis lama. */
  var bhumiPersilToken = { value: null, expiresAt: 0, pending: null };
  var bhumiPersilHighlight = null;
  var bhumiPersilMarker = null;
  var bhumiPersilSheet = null;
  var bhumiPersilCenterTimer = 0;
  var bhumiPersilClickSeq = 0;

  function bhumiPersilClearHighlight() {
    bhumiPersilClickSeq++;
    bhumiPersilClearMapSelection();
    bhumiPersilCloseSheet();
  }

  function bhumiPersilClearMapSelection() {
    if (bhumiPersilHighlight && map.hasLayer(bhumiPersilHighlight)) {
      map.removeLayer(bhumiPersilHighlight);
    }
    bhumiPersilHighlight = null;
    if (bhumiPersilMarker) map.removeLayer(bhumiPersilMarker);
    bhumiPersilMarker = null;
  }

  /* Rahasia tanda tangan /expapi — sama dengan yang dipakai app resmi
     BHUMI (chunk 8815, fungsi s()): SHA256(timestamp + ":" + rahasia).
     Didekode dari blob XOR di bundle resmi pada 2026-10-22. */
  var BHUMI_PERSIL_SIGN_SECRET = 'Bhum1@TrBpn!2026#AntiScrape';

  function bhumiPersilSignedHeaders() {
    var ts = Date.now().toString();
    return crypto.subtle.digest('SHA-256',
      new TextEncoder().encode(ts + ':' + BHUMI_PERSIL_SIGN_SECRET))
      .then(function (buf) {
        var bytes = new Uint8Array(buf), hex = '';
        for (var i = 0; i < bytes.length; i++) hex += ('0' + bytes[i].toString(16)).slice(-2);
        return { 'x-timestamp': ts, 'x-signature': hex };
      });
  }

  function bhumiPersilProxyPost(pathname, payload, token, useEcdh) {
    var url = BHUMI_PERSIL_NASIONAL_PROXY +
      encodeURIComponent('https://bhumi.atrbpn.go.id' + pathname);
    function traceFailure(response) {
      if (response.ok) return Promise.resolve(response);
      return response.clone().text().then(function (body) {
        var safeBody = bhumiPersilSafeDiagnostic(body);
        console.error('[BHUMI] POST ' + pathname + ' gagal', {
          status: response.status,
          proxyStatus: response.headers.get('X-Proxy-Status'),
          contentType: response.headers.get('Content-Type'),
          body: safeBody || '(respons kosong)'
        });
        return response;
      }).catch(function (err) {
        console.error('[BHUMI] Gagal membaca body respons POST ' + pathname, err);
        return response;
      });
    }
    return bhumiPersilSignedHeaders().then(function (sig) {
      var headers = { 'Content-Type': 'application/json' };
      headers['x-timestamp'] = sig['x-timestamp'];
      headers['x-signature'] = sig['x-signature'];
      if (token) headers['Authorization'] = token;
      if (!useEcdh) {
        return fetch(url, { method: 'POST', headers: headers, body: JSON.stringify(payload) })
          .then(traceFailure);
      }
      /* getPersil menuntut kunci pub ECDH P-256 baru per permintaan;
         kunci privatnya disimpan untuk menghitung sesi dekripsi. */
      return crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits'])
        .then(function (pair) {
          return crypto.subtle.exportKey('raw', pair.publicKey).then(function (raw) {
            var bytes = new Uint8Array(raw), hex = '';
            for (var i = 0; i < bytes.length; i++) hex += ('0' + bytes[i].toString(16)).slice(-2);
            headers['x-client-pubkey'] = hex;
            return fetch(url, { method: 'POST', headers: headers, body: JSON.stringify(payload) })
              .then(traceFailure)
              .then(function (r) { return { res: r, privKey: pair.privateKey }; });
          });
        });
    }).catch(function (err) {
      console.error('[BHUMI] POST ' + pathname + ' gagal sebelum menerima respons HTTP', err);
      throw err;
    });
  }

  function bhumiPersilSafeDiagnostic(text) {
    return String(text == null ? '' : text)
      .replace(/[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/g, '[JWT disamarkan]')
      .replace(/((?:"|')?(?:token|access_token|accessToken|authorization|x-signature|signature)(?:"|')?\s*:\s*)("[^"]*"|'[^']*'|[^,}\s]+)/gi, '$1"[RAHASIA DISAMARKAN]"');
  }

  function bhumiPersilTokenFrom(value, depth) {
    if (depth > 3 || value == null) return null;
    if (typeof value === 'string') {
      var token = value.trim().replace(/^Bearer\s+/i, '');
      return /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(token) ? token : null;
    }
    if (typeof value !== 'object') return null;
    var keys = ['token', 'access_token', 'accessToken', 'jwt', 'authorization', 'data', 'result'];
    for (var i = 0; i < keys.length; i++) {
      var found = bhumiPersilTokenFrom(value[keys[i]], depth + 1);
      if (found) return found;
    }
    return null;
  }

  function bhumiPersilResponseMessage(value) {
    if (!value || typeof value !== 'object') return '';
    var message = value.message || value.error_description || value.error || value.detail;
    if (typeof message !== 'string') return '';
    // Hindari menampilkan payload/token yang mungkin dikembalikan server.
    return message.replace(/[\r\n\t]+/g, ' ').replace(/\s{2,}/g, ' ').slice(0, 160);
  }

  function bhumiPersilGetToken() {
    if (bhumiPersilToken.value && Date.now() < bhumiPersilToken.expiresAt) {
      return Promise.resolve(bhumiPersilToken.value);
    }
    if (bhumiPersilToken.pending) return bhumiPersilToken.pending;
    bhumiPersilToken.pending = bhumiPersilProxyPost('/expapi/loginApi', { username: 'user', password: 'password' }, null)
      .then(function (r) {
        return r.text().then(function (text) {
          var body = null;
          try { body = text ? JSON.parse(text) : null; } catch (e) { body = text; }
          if (!r.ok) {
            var detail = bhumiPersilSafeDiagnostic(text);
            var upstreamStatus = r.headers.get('X-Proxy-Status');
            throw new Error('BHUMI_LOGIN_HTTP_' + r.status +
              (upstreamStatus ? ' (proxy upstream ' + upstreamStatus + ')' : '') +
              (detail ? ': ' + detail : '\n(respons kosong)'));
          }
          var token = bhumiPersilTokenFrom(body, 0);
          if (!token) {
            var msg = bhumiPersilSafeDiagnostic(text);
            throw new Error('BHUMI_LOGIN_TOKEN_MISSING' + (msg ? ': ' + msg : ''));
          }
          bhumiPersilToken.value = token;
          bhumiPersilToken.expiresAt = Date.now() + 50 * 60 * 1000;
          return token;
        });
      })
      .catch(function (err) {
        throw (err instanceof Error ? err : new Error('BHUMI_LOGIN_NETWORK_ERROR'));
      })
      .finally(function () { bhumiPersilToken.pending = null; });
    return bhumiPersilToken.pending;
  }

  /* BHUMI-CRYPTO-START -- MD5 + OpenSSL EVP_BytesToKey (AES-256-CBC).
     Passphrase mengikuti bundle resmi app BHUMI (chunk 8815, fungsi n(),
     dibobok lewat String.fromCharCode XOR); rotasi kunci terakhir
     2026-10-22 — sebelumnya S3cretATRXBUMI. */
  function bhumiMd5Bytes(bytes) {
    function add32(a, b) { return (a + b) & 0xFFFFFFFF; }
    function rol(n, c) { return (n << c) | (n >>> (32 - c)); }
    function cmn(q, a, b, x, s, t) { return add32(rol(add32(add32(a, q), add32(x, t)), s), b); }
    function ff(a, b, c, d, x, s, t) { return cmn((b & c) | (~b & d), a, b, x, s, t); }
    function gg(a, b, c, d, x, s, t) { return cmn((b & d) | (c & ~d), a, b, x, s, t); }
    function hh(a, b, c, d, x, s, t) { return cmn(b ^ c ^ d, a, b, x, s, t); }
    function ii(a, b, c, d, x, s, t) { return cmn(c ^ (b | ~d), a, b, x, s, t); }
    var msgLen = bytes.length;
    var padded = new Uint8Array((((msgLen + 8) >> 6) + 1) * 64);
    padded.set(bytes);
    padded[msgLen] = 0x80;
    var bitLen = msgLen * 8;
    padded[padded.length - 8] = bitLen & 0xFF;
    padded[padded.length - 7] = (bitLen >>> 8) & 0xFF;
    padded[padded.length - 6] = (bitLen >>> 16) & 0xFF;
    padded[padded.length - 5] = (bitLen >>> 24) & 0xFF;
    var a = 1732584193, b = -271733879, c = -1732584194, d = 271733878;
    for (var i = 0; i < padded.length; i += 64) {
      var x = [];
      for (var j = 0; j < 16; j++) {
        x[j] = padded[i + j * 4] | (padded[i + j * 4 + 1] << 8) |
                (padded[i + j * 4 + 2] << 16) | (padded[i + j * 4 + 3] << 24);
      }
      var oa = a, ob = b, oc = c, od = d;
      a = ff(a,b,c,d,x[0],7,-680876936); d = ff(d,a,b,c,x[1],12,-389564586); c = ff(c,d,a,b,x[2],17,606105819); b = ff(b,c,d,a,x[3],22,-1044525330);
      a = ff(a,b,c,d,x[4],7,-176418897); d = ff(d,a,b,c,x[5],12,1200080426); c = ff(c,d,a,b,x[6],17,-1473231341); b = ff(b,c,d,a,x[7],22,-45705983);
      a = ff(a,b,c,d,x[8],7,1770035416); d = ff(d,a,b,c,x[9],12,-1958414417); c = ff(c,d,a,b,x[10],17,-42063); b = ff(b,c,d,a,x[11],22,-1990404162);
      a = ff(a,b,c,d,x[12],7,1804603682); d = ff(d,a,b,c,x[13],12,-40341101); c = ff(c,d,a,b,x[14],17,-1502002290); b = ff(b,c,d,a,x[15],22,1236535329);
      a = gg(a,b,c,d,x[1],5,-165796510); d = gg(d,a,b,c,x[6],9,-1069501632); c = gg(c,d,a,b,x[11],14,643717713); b = gg(b,c,d,a,x[0],20,-373897302);
      a = gg(a,b,c,d,x[5],5,-701558691); d = gg(d,a,b,c,x[10],9,38016083); c = gg(c,d,a,b,x[15],14,-660478335); b = gg(b,c,d,a,x[4],20,-405537848);
      a = gg(a,b,c,d,x[9],5,568446438); d = gg(d,a,b,c,x[14],9,-1019803690); c = gg(c,d,a,b,x[3],14,-187363961); b = gg(b,c,d,a,x[8],20,1163531501);
      a = gg(a,b,c,d,x[13],5,-1444681467); d = gg(d,a,b,c,x[2],9,-51403784); c = gg(c,d,a,b,x[7],14,1735328473); b = gg(b,c,d,a,x[12],20,-1926607734);
      a = hh(a,b,c,d,x[5],4,-378558); d = hh(d,a,b,c,x[8],11,-2022574463); c = hh(c,d,a,b,x[11],16,1839030562); b = hh(b,c,d,a,x[14],23,-35309556);
      a = hh(a,b,c,d,x[1],4,-1530992060); d = hh(d,a,b,c,x[4],11,1272893353); c = hh(c,d,a,b,x[7],16,-155497632); b = hh(b,c,d,a,x[10],23,-1094730640);
      a = hh(a,b,c,d,x[13],4,681279174); d = hh(d,a,b,c,x[0],11,-358537222); c = hh(c,d,a,b,x[3],16,-722521979); b = hh(b,c,d,a,x[6],23,76029189);
      a = hh(a,b,c,d,x[9],4,-640364487); d = hh(d,a,b,c,x[12],11,-421815835); c = hh(c,d,a,b,x[15],16,530742520); b = hh(b,c,d,a,x[2],23,-995338651);
      a = ii(a,b,c,d,x[0],6,-198630844); d = ii(d,a,b,c,x[7],10,1126891415); c = ii(c,d,a,b,x[14],15,-1416354905); b = ii(b,c,d,a,x[5],21,-57434055);
      a = ii(a,b,c,d,x[12],6,1700485571); d = ii(d,a,b,c,x[3],10,-1894986606); c = ii(c,d,a,b,x[10],15,-1051523); b = ii(b,c,d,a,x[1],21,-2054922799);
      a = ii(a,b,c,d,x[8],6,1873313359); d = ii(d,a,b,c,x[15],10,-30611744); c = ii(c,d,a,b,x[6],15,-1560198380); b = ii(b,c,d,a,x[13],21,1309151649);
      a = ii(a,b,c,d,x[4],6,-145523070); d = ii(d,a,b,c,x[11],10,-1120210379); c = ii(c,d,a,b,x[2],15,718787259); b = ii(b,c,d,a,x[9],21,-343485551);
      a = add32(a, oa); b = add32(b, ob); c = add32(c, oc); d = add32(d, od);
    }
    var out = new Uint8Array(16);
    function put(word, off) {
      out[off] = word & 0xFF; out[off + 1] = (word >>> 8) & 0xFF;
      out[off + 2] = (word >>> 16) & 0xFF; out[off + 3] = (word >>> 24) & 0xFF;
    }
    put(a, 0); put(b, 4); put(c, 8); put(d, 12);
    return out;
  }

  /* passphraseBytes: Uint8Array bila sesi ECDH; tanpa parameter memakai
     passphrase statis (payload non-ECDH). */
  function bhumiAesOpenSslDecrypt(cipherB64, passphraseBytes) {
    try {
      var bin = atob(cipherB64);
      if (bin.length < 17 || bin.slice(0, 8) !== 'Salted__') return Promise.resolve(null);
      var raw = new Uint8Array(bin.length);
      for (var i = 0; i < bin.length; i++) raw[i] = bin.charCodeAt(i);
      var pass = passphraseBytes;
      if (!pass) {
        var fixed = 'K9#mQ8!wL5*zY4@tN7&eX1^bJ3(c';
        pass = new Uint8Array(fixed.length);
        for (var f = 0; f < fixed.length; f++) pass[f] = fixed.charCodeAt(f);
      }
      var prev = new Uint8Array(0), out = new Uint8Array(0);
      while (out.length < 48) {
        var input = new Uint8Array(prev.length + pass.length + 8);
        input.set(prev, 0);
        for (var k = 0; k < pass.length; k++) input[prev.length + k] = pass[k];
        input.set(raw.subarray(8, 16), prev.length + pass.length);
        prev = bhumiMd5Bytes(input);
        var merged = new Uint8Array(out.length + prev.length);
        merged.set(out, 0); merged.set(prev, out.length);
        out = merged;
      }
      return crypto.subtle.importKey('raw', out.subarray(0, 32), { name: 'AES-CBC' }, false, ['decrypt'])
        .then(function (key) {
          return crypto.subtle.decrypt({ name: 'AES-CBC', iv: out.subarray(32, 48) }, key, raw.subarray(16));
        })
        .then(function (buf) { return new TextDecoder().decode(buf); })
        .catch(function () { return null; });
    } catch (err) {
      return Promise.resolve(null);
    }
  }
  /* BHUMI-CRYPTO-END */

  function bhumiPersilBytesFromHex(hex) {
    if (!/^[0-9a-fA-F]+$/.test(hex) || hex.length % 2 !== 0) return null;
    var bytes = new Uint8Array(hex.length / 2);
    for (var i = 0; i < bytes.length; i++) bytes[i] = parseInt(hex.substr(i * 2, 2), 16);
    return bytes;
  }

  function bhumiPersilServerPubKey(response) {
    var ecdh = response && response.ecdh;
    var value = response && (response.serverPubKey || response.server_pub_key || response.serverPublicKey ||
      response.server_public_key || response.publicKey || response.public_key) ||
      (ecdh && typeof ecdh === 'object' && (ecdh.serverPubKey || ecdh.server_pub_key || ecdh.serverPublicKey ||
        ecdh.server_public_key || ecdh.publicKey || ecdh.public_key || ecdh.key || ecdh.pubkey)) ||
      (typeof ecdh === 'string' ? ecdh : null);
    if (!value) return null;
    if (typeof value === 'object') {
      var x = value.x, y = value.y;
      if (typeof x === 'string' && typeof y === 'string') {
        var xy = bhumiPersilBytesFromHex(x + y);
        if (!xy) {
          try {
            function b64urlBytes(part) {
              var encoded = part.replace(/-/g, '+').replace(/_/g, '/');
              while (encoded.length % 4) encoded += '=';
              var decoded = atob(encoded), result = new Uint8Array(decoded.length);
              for (var bi = 0; bi < decoded.length; bi++) result[bi] = decoded.charCodeAt(bi);
              return result;
            }
            var xb = b64urlBytes(x), yb = b64urlBytes(y);
            if (xb.length === 32 && yb.length === 32) {
              xy = new Uint8Array(64); xy.set(xb); xy.set(yb, 32);
            }
          } catch (e) {}
        }
        if (xy && xy.length === 64) {
          var xyRaw = new Uint8Array(65); xyRaw[0] = 4; xyRaw.set(xy, 1);
          return { bytes: xyRaw, format: 'jwk-xy' };
        }
      }
      value = value.key || value.value || value.pubkey || value.publicKey;
    }
    if (typeof value !== 'string') return null;
    var text = value.trim();
    var hex = text.replace(/^0x/i, '').replace(/\s+/g, '');
    var fromHex = bhumiPersilBytesFromHex(hex);
    if (fromHex && (fromHex.length === 65 || fromHex.length === 64)) {
      if (fromHex.length === 64) {
        var uncompressed = new Uint8Array(65); uncompressed[0] = 4; uncompressed.set(fromHex, 1); fromHex = uncompressed;
      }
      return { bytes: fromHex, format: 'hex' };
    }
    try {
      var base64 = text.replace(/-/g, '+').replace(/_/g, '/');
      while (base64.length % 4) base64 += '=';
      var binary = atob(base64), decoded = new Uint8Array(binary.length);
      for (var i = 0; i < binary.length; i++) decoded[i] = binary.charCodeAt(i);
      if (decoded.length === 64) {
        var uncompressedKey = new Uint8Array(65); uncompressedKey[0] = 4; uncompressedKey.set(decoded, 1); decoded = uncompressedKey;
      }
      if (decoded.length === 65) return { bytes: decoded, format: 'base64' };
    } catch (e) {}
    return null;
  }

  function bhumiPersilBytesToHex(bytes) {
    var hex = '';
    for (var i = 0; i < bytes.length; i++) hex += ('0' + bytes[i].toString(16)).slice(-2);
    return hex;
  }

  function bhumiPersilDecryptMetadata(json, pubKeyInfo, attempts, hasPrivateKey) {
    var ecdh = json && json.ecdh;
    var ecdhInfo = ecdh && typeof ecdh === 'object'
      ? { type: 'object', keys: Object.keys(ecdh) }
      : { type: typeof ecdh, present: !!ecdh, length: typeof ecdh === 'string' ? ecdh.length : undefined, value: typeof ecdh === 'boolean' ? ecdh : undefined };
    return {
      responseKeys: json && typeof json === 'object' ? Object.keys(json).filter(function (key) { return key !== 'data'; }) : [],
      encrypted: !!(json && json.encrypted),
      encryptedDataLength: json && typeof json.data === 'string' ? json.data.length : null,
      encryptedDataHeader: (function () {
        try { return atob(json.data.slice(0, 16)).slice(0, 8); } catch (e) { return 'not-base64'; }
      })(),
      ecdh: ecdhInfo,
      serverPubKey: pubKeyInfo ? { format: pubKeyInfo.format, bytes: pubKeyInfo.bytes.length } : {
        present: !!(json && (json.serverPubKey || json.server_pub_key || json.serverPublicKey || json.server_public_key ||
          json.publicKey || json.public_key || json.ecdh)), format: 'unrecognized'
      },
      clientPrivateKey: !!hasPrivateKey,
      attempts: attempts || []
    };
  }

  function bhumiPersilParseResponse(json, privKey) {
    if (json && json.type === 'FeatureCollection') return Promise.resolve(json);
    if (!json || !json.encrypted || !json.data) return Promise.resolve(null);

    var attempts = [];
    var pubKeyInfo = bhumiPersilServerPubKey(json);
    function tryPassphrases(candidates, index) {
      if (index >= candidates.length) return Promise.resolve(null);
      var candidate = candidates[index];
      return bhumiAesOpenSslDecrypt(json.data, candidate.bytes).then(function (text) {
        if (text) {
          try {
            var parsed = JSON.parse(text);
            if (parsed && parsed.type === 'FeatureCollection' && Array.isArray(parsed.features)) return parsed;
            attempts.push(candidate.name + ': decrypted, payload bukan FeatureCollection');
          } catch (e) { attempts.push(candidate.name + ': decrypt berhasil, JSON tidak valid'); }
        } else attempts.push(candidate.name + ': AES decrypt gagal');
        return tryPassphrases(candidates, index + 1);
      });
    }

    var candidates = [];
    function addCandidate(name, bytes) {
      if (bytes && bytes.length) candidates.push({ name: name, bytes: bytes });
    }
    var fixed = 'K9#mQ8!wL5*zY4@tN7&eX1^bJ3(c', fixedBytes = new Uint8Array(fixed.length);
    for (var f = 0; f < fixed.length; f++) fixedBytes[f] = fixed.charCodeAt(f);

    var ecdhPromise = Promise.resolve();
    if (pubKeyInfo && privKey && window.crypto && crypto.subtle) {
      ecdhPromise = crypto.subtle.importKey('raw', pubKeyInfo.bytes, { name: 'ECDH', namedCurve: 'P-256' }, false, [])
        .then(function (serverKey) { return crypto.subtle.deriveBits({ name: 'ECDH', public: serverKey }, privKey, 256); })
        .then(function (sharedBuffer) {
          var shared = new Uint8Array(sharedBuffer), sharedHex = bhumiPersilBytesToHex(shared);
          addCandidate('ECDH shared bytes', shared);
          addCandidate('ECDH shared hex text', new TextEncoder().encode(sharedHex));
          return Promise.all([
            crypto.subtle.digest('SHA-256', shared),
            crypto.subtle.digest('SHA-256', new TextEncoder().encode(sharedHex))
          ]).then(function (digests) {
            var rawHex = bhumiPersilBytesToHex(new Uint8Array(digests[0]));
            var hexText = bhumiPersilBytesToHex(new Uint8Array(digests[1]));
            addCandidate('SHA256(ECDH bytes)', new Uint8Array(digests[0]));
            addCandidate('SHA256(ECDH bytes) hex text', new TextEncoder().encode(rawHex));
            addCandidate('SHA256(ECDH hex text)', new Uint8Array(digests[1]));
            addCandidate('SHA256(ECDH hex text) hex text', new TextEncoder().encode(hexText));
          });
        }).catch(function (error) {
          attempts.push('ECDH derive: ' + ((error && error.message) || 'gagal'));
        });
    } else {
      attempts.push(!pubKeyInfo ? 'server public key tidak dikenali' : 'private key ECDH request tidak tersedia');
    }

    return ecdhPromise.then(function () {
      addCandidate('legacy static passphrase', fixedBytes);
      return tryPassphrases(candidates, 0);
    }).then(function (featureCollection) {
      if (featureCollection) return featureCollection;
      json.__decryptDiagnostics = bhumiPersilDecryptMetadata(json, pubKeyInfo, attempts, !!privKey);
      console.error('[BHUMI] Respons berhasil diterima tetapi dekripsi gagal', json.__decryptDiagnostics);
      return null;
    }).catch(function (error) {
      attempts.push('decrypt pipeline: ' + ((error && error.message) || 'gagal'));
      json.__decryptDiagnostics = bhumiPersilDecryptMetadata(json, pubKeyInfo, attempts, !!privKey);
      console.error('[BHUMI] Respons berhasil diterima tetapi dekripsi gagal', json.__decryptDiagnostics);
      return null;
    });
  }

  function bhumiPersilEsc(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  }

  function bhumiPersilStatusCard(title, message, canRetry) {
    return bhumiPersilCard(title, 'Persil Nasional', [['Status', message]]) +
      (canRetry ? '<div class="bhumi-persil-retry-wrap"><button type="button" class="bhumi-persil-retry">Coba lagi</button></div>' : '');
  }

  function bhumiPersilLoadingCard(title) {
    return '<div class="agol-popup"><div class="agol-popup-header agol-geo-persil">' +
      '<div class="agol-popup-title">' + bhumiPersilEsc(title) + '</div>' +
      '<div class="agol-popup-subtitle">Persil Nasional</div></div>' +
      '<div class="agol-popup-body bhumi-persil-loading"><span class="bhumi-persil-spinner" role="status" aria-label="Memuat"></span></div></div>';
  }

  function bhumiPersilEnsureSheet() {
    bhumiPersilSheet = ensureCatalogPopupSheet();
    return bhumiPersilSheet;
  }

  var gistaruKabupatenPromise = null;
  /* API Interaktif GISTARU hanya menerima permintaan dari IP terdaftar
     (balasannya 403 "Akses hanya dari alamat IP terdaftar"). Sekali ditolak,
     permintaan berikutnya dilewati selama 10 menit supaya setiap klik peta
     tidak membayar satu ronde jaringan yang sudah pasti gagal -- langsung
     jatuh ke fallback zona yang datanya justru lebih lengkap. */
  var bhumiPersilGistaruApiDitolakSampai = 0;
  var GISTARU_PROXY_BASE = 'https://gistaru-proxy.atrbpn.go.id/proxy.ashx?';
  var GISTARU_API_BASE = 'https://gistaru.atrbpn.go.id/rdtrinteraktif/api/interactive/';

  function bhumiPersilGistaruRegion(latlng) {
    if (!gistaruKabupatenPromise) {
      gistaruKabupatenPromise = fetch('assets/data/bps/geojson/kabupaten.geojson')
        .then(function (response) {
          if (!response.ok) throw new Error('Batas kabupaten tidak dapat dimuat.');
          return response.json();
        }).catch(function (error) {
          gistaruKabupatenPromise = null;
          throw error;
        });
    }
    return gistaruKabupatenPromise.then(function (geojson) {
      if (!window.turf || typeof window.turf.booleanPointInPolygon !== 'function') {
        throw new Error('Pustaka geometri belum tersedia.');
      }
      var point = window.turf.point([Number(latlng.lng), Number(latlng.lat)]);
      var features = geojson.features || [];
      for (var i = 0; i < features.length; i++) {
        var feature = features[i];
        if (feature.geometry && window.turf.booleanPointInPolygon(point, feature)) {
          var props = feature.properties || {};
          var code = String(props.idkab || '').replace(/\D/g, '').padStart(4, '0');
          if (code.length !== 4) break;
          return { id: code + '000000', name: props.nmkab || props.namkab || props.NAMKAB || '' };
        }
      }
      throw new Error('Koordinat tidak masuk ke batas kabupaten yang dikenal.');
    });
  }

  function bhumiPersilGistaruRequest(path, params) {
    var query = Object.keys(params).map(function (key) {
      return encodeURIComponent(key) + '=' + encodeURIComponent(params[key]);
    }).join('&');
    var target = GISTARU_PROXY_BASE + GISTARU_API_BASE + path + '?' + query;
    var url = BHUMI_PERSIL_NASIONAL_PROXY + encodeURIComponent(target);
    return fetch(url, { headers: { Accept: 'application/json' } }).then(function (response) {
      if (!response.ok) {
        if (response.status === 403) bhumiPersilGistaruApiDitolakSampai = Date.now() + 10 * 60 * 1000;
        throw new Error('HTTP ' + response.status);
      }
      return response.json();
    }).then(function (json) {
      if (!json || Number(json.status) !== 200 || !json.data) {
        throw new Error((json && json.message) || 'Respons GISTARU tidak berisi data.');
      }
      return json.data;
    });
  }

  function bhumiPersilGistaruValue(value) {
    if (value == null || value === '') return '';
    if (Array.isArray(value)) return value.map(bhumiPersilGistaruValue).filter(Boolean).join('\n');
    if (typeof value === 'object') {
      return Object.keys(value).map(function (key) {
        return key + ': ' + bhumiPersilGistaruValue(value[key]);
      }).join('\n');
    }
    return String(value);
  }

  function bhumiPersilGistaruLeaves(value, path, out) {
    path = path || [];
    out = out || [];
    if (Array.isArray(value)) value.forEach(function (item) { bhumiPersilGistaruLeaves(item, path, out); });
    else if (value && typeof value === 'object') {
      Object.keys(value).forEach(function (key) { bhumiPersilGistaruLeaves(value[key], path.concat(key), out); });
    } else if (value != null && String(value).trim() !== '') out.push({ path: path, value: String(value).trim() });
    return out;
  }

  function bhumiPersilGistaruUnique(values) {
    var seen = Object.create(null);
    return values.filter(function (value) {
      if (seen[value]) return false;
      seen[value] = true;
      return true;
    });
  }

  function bhumiPersilGistaruSection(title, rows) {
    rows = rows.filter(function (row) { return row[1] != null && row[1] !== ''; });
    if (!rows.length) return '';
    return '<section class="bhumi-persil-gistaru-section"><h3>' + bhumiPersilEsc(title) + '</h3>' +
      '<table class="bhumi-persil-data-table"><tbody>' + rows.map(function (row) {
        return '<tr' + (row[2] ? ' class="bhumi-persil-gistaru-intensity-row"' : '') + '><th scope="row">' +
          bhumiPersilEsc(row[0]) + '</th><td>' + (row[2] ? row[1] : bhumiPersilEsc(row[1])) + '</td></tr>';
      }).join('') + '</tbody></table></section>';
  }

  function bhumiPersilGistaruRuleLines(value) {
    return bhumiPersilGistaruLeaves(value).map(function (item) {
      var context = item.path.filter(Boolean).join(' › ');
      return (context ? context + ' — ' : '') + item.value;
    });
  }

  function bhumiPersilGistaruListHtml(values) {
    values = values.filter(Boolean);
    if (!values.length) return '';
    return '<ul class="bhumi-persil-gistaru-rule-list">' + values.map(function (value) {
      return '<li>' + bhumiPersilEsc(value) + '</li>';
    }).join('') + '</ul>';
  }

  function bhumiPersilGistaruActivityGroups(data, activities) {
    var nameById = Object.create(null);
    (Array.isArray(activities) ? activities : []).forEach(function (item) {
      if (item && item.id_kegiatan != null) nameById[String(item.id_kegiatan)] = item.kegiatan || item.nama_kegiatan || item.name || String(item.id_kegiatan);
    });
    return [
      ['Diizinkan', 'bgnizn'], ['Terbatas', 'bgntbt'],
      ['Bersyarat', 'bgnbst'], ['Tidak sesuai', 'bgntbs']
    ].map(function (pair) {
      var ids = bhumiPersilGistaruUnique(bhumiPersilGistaruLeaves(data[pair[1]]).map(function (item) { return item.value; }));
      return { title: pair[0], names: ids.map(function (id) { return nameById[id] || id; }) };
    });
  }

  function bhumiPersilGistaruActivitiesSection(data, activities) {
    var groups = bhumiPersilGistaruActivityGroups(data, activities);
    var rules = [
      ['iznktg', 'Diizinkan'], ['tbtktg', 'Terbatas'],
      ['bstktg', 'Bersyarat'], ['tbsktg', 'Tidak sesuai']
    ];
    var html = groups.map(function (group, index) {
      var rule = bhumiPersilGistaruUnique(bhumiPersilGistaruLeaves(data[rules[index][0]])
        .map(function (item) { return item.value; }));
      var names = group.names.length
        ? '<ul>' + group.names.map(function (name) { return '<li>' + bhumiPersilEsc(name) + '</li>'; }).join('') + '</ul>'
        : '<p class="bhumi-persil-gistaru-empty">Tidak ada kegiatan pada kategori ini.</p>';
      var ruleHtml = rule.length
        ? '<details class="bhumi-persil-gistaru-activity-rule"><summary>Keterangan status</summary><ul>' +
          rule.map(function (text) { return '<li>' + bhumiPersilEsc(text) + '</li>'; }).join('') + '</ul></details>'
        : '';
      return '<article class="bhumi-persil-gistaru-activity-group is-status-' + (index + 1) + '">' +
        '<div class="bhumi-persil-gistaru-activity-head"><strong>' + bhumiPersilEsc(group.title) +
        '</strong><span>' + group.names.length.toLocaleString('id-ID') + ' kegiatan</span></div>' + names + ruleHtml + '</article>';
    }).join('');
    return '<section class="bhumi-persil-gistaru-section bhumi-persil-gistaru-activities-section">' +
      '<h3>Ketentuan kegiatan</h3><div class="bhumi-persil-gistaru-activity-groups">' + html + '</div></section>';
  }

  function bhumiPersilGistaruCard(data, regionName, activities) {
    data = data || {};
    var location = [
      ['Wilayah', data.wadmkk || data.wadmkab || data.nmkab || regionName],
      ['Kecamatan', data.wadmkc], ['Kelurahan/Desa', data.wadmkd]
    ];
    var zoneRows = [
      ['Rencana', data.rtr], ['ID RTR', data.id_rtr], ['Zona', data.namzon], ['Kode zona', data.kodzon],
      ['Subzona', data.namszn], ['Kode subzona', data.kodszn], ['Blok', data.kodblk],
      ['Subblok', data.kodsbl], ['SWK', data.namswk]
    ];
    var intensityRows = [
      ['KDB · Koefisien Dasar Bangunan', bhumiPersilGistaruListHtml(bhumiPersilGistaruRuleLines(data.kdb)), true],
      ['KLB · Koefisien Lantai Bangunan', bhumiPersilGistaruListHtml(bhumiPersilGistaruRuleLines(data.klb)), true],
      ['KDH · Koefisien Dasar Hijau', bhumiPersilGistaruListHtml(bhumiPersilGistaruRuleLines(data.kdh)), true],
      ['Ketinggian bangunan', bhumiPersilGistaruListHtml(bhumiPersilGistaruRuleLines(data.ktgbgn)), true],
      ['KTB · Ketentuan jarak bangunan', bhumiPersilGistaruListHtml(bhumiPersilGistaruRuleLines(data.ktb)), true],
      ['GSB · Garis sempadan bangunan', bhumiPersilGistaruListHtml(bhumiPersilGistaruRuleLines(data.gsb)), true],
      ['Keterangan zonasi', bhumiPersilGistaruListHtml(bhumiPersilGistaruRuleLines(data.ketrgn)), true]
    ];
    var rulesRows = [
      ['Ringkasan', data.nothpr], ['Persetujuan Perda', data.pp],
      ['Batang tubuh peraturan', data.bt], ['Catatan', data.ct]
    ].map(function (row) { return [row[0], bhumiPersilGistaruValue(row[1])]; });
    var title = data.namzon || data.namszn || 'Detail Informasi RDTR';
    var subtitle = [data.kodzon, data.kodszn].filter(Boolean).join(' · ') || 'Rencana Detail Tata Ruang';
    var sections = bhumiPersilGistaruSection('Lokasi', location) +
      bhumiPersilGistaruSection('Zona dan subzona', zoneRows) +
      bhumiPersilGistaruSection('Intensitas pemanfaatan ruang', intensityRows) +
      bhumiPersilGistaruActivitiesSection(data, activities) +
      bhumiPersilGistaruSection('Peraturan dan ketentuan', rulesRows);
    return '<div class="agol-popup"><div class="agol-popup-header agol-geo-persil">' +
      '<div class="agol-popup-title">' + bhumiPersilEsc(title) + '</div>' +
      '<div class="agol-popup-subtitle">' + bhumiPersilEsc(subtitle) + '</div></div>' +
      '<div class="agol-popup-body bhumi-persil-gistaru-body">' + sections + '</div>' +
      '<div class="agol-popup-footer"><span>Sumber: GISTARU ATR/BPN · RDTR Interaktif</span></div></div>';
  }

  /* Label field layer ArcGIS RDTR, disamakan dengan alias yang dipakai
     GISTARU sendiri. Field yang tidak dikenal tetap ditampilkan dengan kode
     aslinya supaya tidak ada informasi yang hilang diam-diam. */
  var bhumiPersilArcgisLabel = {
    NAMOBJ: 'Nama objek', NAMZON: 'Nama zona', KODZON: 'Kode zona',
    NAMSZN: 'Nama sub-zona', KODSZN: 'Kode sub-zona',
    JNSRPR: 'Jenis rencana pola ruang', KODEWP: 'Kode WP', KODSWP: 'Kode SWP',
    KODBLK: 'Kode blok', KODSBL: 'Kode sub-blok', KODUNK: 'Kode unsur',
    WADMPR: 'Provinsi', WADMKK: 'Kabupaten/Kota', WADMKC: 'Kecamatan',
    WADMKD: 'Kelurahan/Desa',
    KKOP_1: 'Keselamatan operasi penerbangan',
    LP2B_2: 'Lahan pertanian pangan berkelanjutan',
    KRB_03: 'Kawasan rawan bencana', TOD_04: 'Kawasan berorientasi transit',
    TEB_05: 'Tempat evakuasi bencana', PUSLIT: 'Pusat penelitian',
    CAGBUD: 'Kawasan cagar budaya', RESAIR: 'Kawasan resapan air',
    KSMPDN: 'Kawasan sempadan', HANKAM: 'Pertahanan dan keamanan',
    KKARST: 'Kawasan karst', PTBGMB: 'Pertambangan mineral dan batubara',
    MGRSAT: 'Kawasan migrasi satwa', RDBUMI: 'Ruang dalam bumi',
    TPZ_00: 'Teknik pengaturan zonasi', REMARK: 'Catatan',
    PP: 'Peta Perda', BA: 'Berita acara', CT: 'Dokumen verifikasi',
    BT: 'Batang tubuh peraturan', NOTHPR: 'Nomor dan tahun peraturan',
    KDB: 'KDB · koefisien dasar bangunan',
    KLB: 'KLB · koefisien lantai bangunan',
    KDH: 'KDH · koefisien dasar hijau', GSB: 'GSB · garis sempadan',
    KTB: 'KTB · jarak bangunan', KTGBGN: 'Ketinggian bangunan',
    KETRGN: 'Keterangan zonasi'
  };

  /* Pengelompokan baris kartu fallback. Grup ketiga (intensitas) sering tidak
     ada di layer ArcGIS -- hanya API Interaktif yang memilikinya -- jadi
     kosongnya grup itu bukan kegagalan, cukup tidak ditampilkan. */
  var bhumiPersilArcgisGrup = [
    ['Lokasi', ['WADMPR', 'WADMKK', 'WADMKC', 'WADMKD'], false],
    ['Zona dan subzona', ['NAMOBJ', 'NAMZON', 'KODZON', 'NAMSZN', 'KODSZN',
      'JNSRPR', 'KODEWP', 'KODSWP', 'KODBLK', 'KODSBL', 'KODUNK'], false],
    ['Intensitas pemanfaatan ruang', ['KDB', 'KLB', 'KDH', 'GSB', 'KTB',
      'KTGBGN', 'KETRGN'], false],
    ['Kendala dan peruntukan', ['KKOP_1', 'LP2B_2', 'KRB_03', 'TOD_04',
      'TEB_05', 'PUSLIT', 'CAGBUD', 'RESAIR', 'KSMPDN', 'HANKAM', 'KKARST',
      'PTBGMB', 'MGRSAT', 'RDBUMI', 'TPZ_00'], true],
    ['Peraturan dan dokumen', ['NOTHPR', 'PP', 'BA', 'CT', 'BT', 'REMARK'], false]
  ];

  /* "Tidak Ada" pada field kendala berarti tidak ada kendala, jadi
     menampilkannya hanya memenuhi kartu tanpa informasi apa pun. */
  function bhumiPersilArcgisPakai(kunci, nilai, sembunyikanKosong) {
    if (nilai == null) return false;
    var teks = String(nilai).trim();
    if (!teks) return false;
    if (sembunyikanKosong && teks.toLowerCase() === 'tidak ada') return false;
    return !!kunci;
  }

  function bhumiPersilArcgisNilai(nilai) {
    var teks = String(nilai).trim();
    if (/^https?:\/\//i.test(teks)) {
      return '<a href="' + bhumiPersilEsc(teks) + '" target="_blank" rel="noopener noreferrer">' +
        bhumiPersilEsc(teks.replace(/^https?:\/\/[^/]+/i, '')) + '</a>';
    }
    return bhumiPersilEsc(teks);
  }

  function bhumiPersilArcgisRows(keys, p, sembunyikanKosong) {
    return keys.map(function (kunci) {
      if (!bhumiPersilArcgisPakai(kunci, p[kunci], sembunyikanKosong)) return null;
      return [bhumiPersilArcgisLabel[kunci] || kunci,
        bhumiPersilArcgisNilai(p[kunci]), true];
    }).filter(Boolean);
  }

  /* Sisa field yang tidak masuk kelompok mana pun. Dicatat sebagai "atribut
     lain" supaya perubahan skema di sisi ATR/BPN tidak membuat data hilang
     tanpa jejak. */
  function bhumiPersilArcgisSisa(p, terpakai) {
    return Object.keys(p).filter(function (kunci) {
      if (terpakai.indexOf(kunci) !== -1) return false;
      if (kunci === 'OBJECTID' || kunci === 'SHAPE' || kunci.indexOf('SHAPE_') === 0) return false;
      return bhumiPersilArcgisPakai(kunci, p[kunci], false);
    }).map(function (kunci) {
      return [bhumiPersilArcgisLabel[kunci] || kunci, bhumiPersilArcgisNilai(p[kunci]), true];
    });
  }

  /* Daftar kegiatan dari berkas lokal assets/data/geooss/activities. API
     Interaktif menolak permintaan dari luar daftar IP terdaftar, tetapi
     daftar kegiatan per RDTR sudah diunduh ke repo, jadi kartu fallback tetap
     bisa menjawab "kegiatan apa yang boleh di zona ini". Mengembalikan
     { status, pasti, nama } dan TIDAK pernah melempar: gagal memuat daftar
     hanya menghilangkan satu bagian kartu, bukan seluruhnya. */
  function bhumiPersilKegiatanZonaDariData(geoOss, rdtr, p, data) {
    var kode = (p && (p.KODSZN || p.KODZON)) || '';
    var zona = (data && data.zona) || [];
    var daftar = (data && data.kegiatan) || [];
    if (!kode || !zona.length || !daftar.length) return { status: 'takada', nama: [], pasti: false };
    var indeks = [];
    var pasti = false;
    for (var i = 0; i < zona.length; i++) {
      var hasil = geoOss && typeof geoOss.cocokZona === 'function'
        ? geoOss.cocokZona(kode, zona[i])
        : (String(zona[i]).toUpperCase() === String(kode).toUpperCase() ? 'pasti' : 'tidak');
      if (hasil === 'pasti') { indeks = [i]; pasti = true; break; }
      if (hasil === 'awalan') indeks.push(i);
    }
    if (!indeks.length) return { status: 'zonatakada', nama: [], pasti: false };
    var dipakai = Object.create(null);
    indeks.forEach(function (i) { dipakai[i] = true; });
    var nama = [];
    daftar.forEach(function (k) {
      if (!k || !k.nama) return;
      var z = k.z || [];
      for (var j = 0; j < z.length; j++) {
        if (dipakai[z[j]]) { nama.push(k.nama); return; }
      }
    });
    return { status: nama.length ? 'ok' : 'kosong', pasti: pasti, nama: nama };
  }

  function bhumiPersilGistaruFallbackSections(rdtr, region, p, kegiatan) {
    var terpakai = [];
    bhumiPersilArcgisGrup.forEach(function (grup) {
      terpakai = terpakai.concat(grup[1]);
    });
    var html = '';
    bhumiPersilArcgisGrup.forEach(function (grup) {
      var rows = bhumiPersilArcgisRows(grup[1], p, grup[2]);
      if (grup[0] === 'Lokasi' && !rows.length) {
        rows = [['Wilayah', bhumiPersilEsc(region.name || ''), true]];
      }
      if (grup[0] === 'Zona dan subzona' && !rows.length && rdtr.rtr) {
        rows = [['Rencana', bhumiPersilEsc(rdtr.rtr), true]];
      }
      html += bhumiPersilGistaruSection(grup[0], rows);
    });
    var sisa = bhumiPersilArcgisSisa(p, terpakai);
    if (sisa.length) html += bhumiPersilGistaruSection('Atribut lainnya', sisa);
    if (kegiatan && kegiatan.status === 'ok') {
      var batas = 80;
      var teks = kegiatan.nama.slice(0, batas);
      if (kegiatan.nama.length > batas) {
        teks.push('… dan ' + (kegiatan.nama.length - batas) + ' kegiatan lainnya');
      }
      html += '<section class="bhumi-persil-gistaru-section">' +
        '<h3>Kegiatan yang diizinkan di zona ini</h3>' +
        bhumiPersilGistaruListHtml(teks) +
        '<p class="bhumi-persil-gistaru-fallback-note">Daftar kegiatan dari berkas lokal GISTARU ' +
        (kegiatan.pasti ? '— kode zona cocok persis.' :
          '— pencocokan kode zona tidak persis, periksa kembali kode di atas.') + '</p></section>';
    } else if (kegiatan && kegiatan.status === 'kosong') {
      html += '<section class="bhumi-persil-gistaru-section">' +
        '<h3>Kegiatan yang diizinkan di zona ini</h3>' +
        '<p class="bhumi-persil-gistaru-empty">Tidak ada kegiatan terdaftar untuk kode zona ini.</p></section>';
    } else if (kegiatan && kegiatan.status === 'zonatakada') {
      html += '<section class="bhumi-persil-gistaru-section">' +
        '<h3>Kegiatan yang diizinkan di zona ini</h3>' +
        '<p class="bhumi-persil-gistaru-empty">Kode zona pada titik ini tidak ditemukan dalam daftar kegiatan RDTR.</p></section>';
    } else if (kegiatan) {
      html += '<section class="bhumi-persil-gistaru-section">' +
        '<h3>Kegiatan yang diizinkan di zona ini</h3>' +
        '<p class="bhumi-persil-gistaru-empty">Daftar kegiatan untuk RDTR ini belum tersedia di repo.</p></section>';
    }
    html += '<p class="bhumi-persil-gistaru-fallback-note">Ketentuan intensitas (KDB, KLB, KDH) hanya tersedia lewat ' +
      'API RDTR Interaktif yang sedang menolak permintaan dari luar daftar IP terdaftar. ' +
      'Data di atas diambil langsung dari layer ArcGIS GISTARU.</p>';
    return html;
  }

  function bhumiPersilGistaruFallbackCard(rdtr, region, properties, kegiatan) {
    var p = properties || {};
    var judul = p.NAMZON || p.NAMSZN || p.NAMOBJ || 'Detail Informasi RDTR';
    var subjudul = [p.KODZON, p.KODSZN].filter(Boolean).join(' · ') ||
      rdtr.rtr || 'Rencana Detail Tata Ruang';
    var sections = bhumiPersilGistaruFallbackSections(rdtr, region, p, kegiatan);
    return '<div class="agol-popup"><div class="agol-popup-header agol-geo-persil">' +
      '<div class="agol-popup-title">' + bhumiPersilEsc(judul) + '</div>' +
      '<div class="agol-popup-subtitle">' + bhumiPersilEsc(subjudul) + '</div></div>' +
      '<div class="agol-popup-body bhumi-persil-gistaru-body">' + sections + '</div>' +
      '<div class="agol-popup-footer"><span>Sumber: GISTARU ATR/BPN · ArcGIS</span></div></div>';
  }

  function bhumiPersilLoadGistaruFallback(latlng) {
    var geoOss = window.GeoOss;
    if (!geoOss || !geoOss.muatRdtr || !geoOss.queryZona) {
      return Promise.reject(new Error('Fallback RDTR belum siap.'));
    }
    return bhumiPersilGistaruRegion(latlng).then(function (region) {
      return geoOss.muatRdtr(region.id).then(function (rdtrList) {
        var point = window.turf && window.turf.point ? window.turf.point([Number(latlng.lng), Number(latlng.lat)]) : null;
        function tryRdtr(index, lastError) {
          if (index >= rdtrList.length) {
            return Promise.reject(lastError || new Error('Tidak ada zona RDTR pada titik ini.'));
          }
          var rdtr = rdtrList[index];
          var pointBox = [Number(latlng.lng), Number(latlng.lat), Number(latlng.lng), Number(latlng.lat)];
          function featureAtPoint(features) {
            var feature = features.find(function (item) {
              return !point || !window.turf.booleanPointInPolygon || window.turf.booleanPointInPolygon(point, item);
            });
            return feature || null;
          }
          function queryArcGis() {
            return geoOss.queryZona(rdtr, '*', pointBox).then(function (result) {
              return featureAtPoint((result && result.fitur) || []);
            });
          }
          var localZones = geoOss.muatZonaLokal && geoOss.zonaLokalKeFitur
            ? geoOss.muatZonaLokal(region.id, rdtr.id_rtr).then(function (data) {
              return featureAtPoint(geoOss.zonaLokalKeFitur(data));
            }).catch(function () { return null; })
            : Promise.resolve(null);
          return localZones.then(function (feature) {
            return feature || queryArcGis();
          }).then(function (feature) {
            if (!feature) return tryRdtr(index + 1, lastError);
            /* Daftar kegiatan diambil dari berkas lokal: API Interaktif
               menolak permintaan dari luar daftar IP terdaftar, tetapi
               daftar kegiatan per RDTR sudah diunduh ke repo. Gagal memuatnya
               tidak boleh menggagalkan kartu -- hanya bagian kegiatan yang
               hilang. */
            var kegiatanPromise = typeof geoOss.muatKegiatan === 'function'
              ? geoOss.muatKegiatan(region.id, rdtr.id_rtr).then(function (data) {
                return bhumiPersilKegiatanZonaDariData(geoOss, rdtr, feature.properties, data);
              }).catch(function () { return undefined; })
              : Promise.resolve(undefined);
            return kegiatanPromise.then(function (kegiatan) {
              return bhumiPersilGistaruFallbackCard(rdtr, region, feature.properties, kegiatan);
            });
          }).catch(function (error) {
            return tryRdtr(index + 1, error);
          });
        }
        return tryRdtr(0, null);
      });
    });
  }

  /* Pesan error dari jaringan sangat teknis ("Failed to fetch", "HTTP 403")
     dan tidak menyebut apa pun yang bisa ditindaklanjuti pengguna. Diterjemahkan
     dulu ke bahasa yang menjelaskan penyebab sekaligus batasannya. */
  function bhumiPersilJelaskanError(err) {
    if (!err) return 'tidak tersedia';
    var pesan = String(err.message || err);
    if (/HTTP\s*403/i.test(pesan)) return 'HTTP 403 — layanan hanya menerima permintaan dari IP terdaftar';
    if (/HTTP\s*401/i.test(pesan)) return 'HTTP 401 — sesi ditolak';
    if (/HTTP\s*404/i.test(pesan)) return 'HTTP 404 — layanan atau layer tidak ditemukan';
    if (/HTTP\s*5\d\d/.test(pesan)) return pesan + ' — layanan ATR/BPN sedang terganggu';
    if (/Failed to fetch|NetworkError|Load failed/i.test(pesan)) {
      return 'koneksi ke layanan ArcGIS GISTARU diblokir atau terputus';
    }
    if (/berkas tidak ada/i.test(pesan)) return pesan;
    if (pesan.length > 140) pesan = pesan.slice(0, 140) + '…';
    return pesan;
  }

  function bhumiPersilLoadGistaru(latlng, seq) {
    var host = bhumiPersilSheet && bhumiPersilSheet.querySelector('.catalog-popup-sheet-cards');
    if (!host) return;
    var node = document.createElement('div');
    node.className = 'bhumi-persil-gistaru';
    node.innerHTML = bhumiPersilLoadingCard('RDTR GISTARU ATR/BPN');
    host.insertBefore(node, host.firstChild);
    /* Fallback ditangani sendiri supaya kegagalannya TIDAK jatuh ke catch
       wilayah di bawah -- kalau jatuh, pengguna akan diberi tahu bahwa
       "wilayah tidak dapat ditentukan" padahal wilayahnya benar. */
    function tampilkanFallback(apiError) {
      return bhumiPersilLoadGistaruFallback(latlng).then(function (html) {
        if (seq !== bhumiPersilClickSeq || !node.isConnected) return;
        node.innerHTML = html;
      }).catch(function (fallbackError) {
        if (seq !== bhumiPersilClickSeq || !node.isConnected) return;
        node.innerHTML = bhumiPersilStatusCard('RDTR GISTARU ATR/BPN',
          'Data RDTR belum bisa dimuat. API Interaktif: ' + bhumiPersilJelaskanError(apiError) +
          '. Fallback zona: ' + bhumiPersilJelaskanError(fallbackError) + '.', true);
      });
    }
    bhumiPersilGistaruRegion(latlng).then(function (region) {
      /* API sudah ditolak 403 pada klik sebelumnya: langsung ke fallback
         supaya satu request jaringan yang hasilnya sudah diketahui tidak
         dibayar berulang-ulang. */
      if (Date.now() < bhumiPersilGistaruApiDitolakSampai) {
        var ditolak = new Error('HTTP 403');
        ditolak.dilewati = true;
        return tampilkanFallback(ditolak);
      }
      return bhumiPersilGistaruRequest('data', {
        id_wilayah: region.id,
        latitude: Number(latlng.lat).toFixed(7),
        longitude: Number(latlng.lng).toFixed(7)
      }).then(function (data) {
        var idRtr = data.id_rtr || data.idrtr;
        var activitiesPromise = idRtr
          ? bhumiPersilGistaruRequest('activities', { id_wilayah: region.id, id_rtr: idRtr }).catch(function () { return null; })
          : Promise.resolve(null);
        return activitiesPromise.then(function (activities) {
          if (seq !== bhumiPersilClickSeq || !node.isConnected) return;
          node.innerHTML = bhumiPersilGistaruCard(data, region.name, activities);
        });
      }).catch(function (apiError) {
        return tampilkanFallback(apiError);
      });
    }).catch(function (regionError) {
      if (seq !== bhumiPersilClickSeq || !node.isConnected) return;
      node.innerHTML = bhumiPersilStatusCard('RDTR GISTARU ATR/BPN',
        'Wilayah tidak dapat ditentukan dari koordinat klik: ' +
        bhumiPersilJelaskanError(regionError) + '.', true);
    });
  }

  function bhumiPersilOpenSheet(latlng, html, includeGistaru) {
    var sheet = bhumiPersilEnsureSheet();
    var lat = Number(latlng.lat).toFixed(6), lng = Number(latlng.lng).toFixed(6);
    var coords = lat + ', ' + lng;
    var mapsUrl = 'https://www.google.com/maps?q=' + encodeURIComponent(lat + ',' + lng);
    var card = document.createElement('div');
    card.className = 'catalog-popup-sheet-card bhumi-persil-detail-card';
    card.innerHTML = html +
      '<div class="bhumi-persil-coordinates"><div class="bhumi-persil-coord-value"><span>Koordinat titik</span><strong>' + bhumiPersilEsc(coords) + '</strong></div>' +
      '<div class="bhumi-persil-coord-actions"><button type="button" class="bhumi-persil-copy" data-coordinates="' + bhumiPersilEsc(coords) + '">Salin koordinat</button>' +
      '<a class="bhumi-persil-maps" href="' + mapsUrl + '" target="_blank" rel="noopener noreferrer">Lihat di Google Maps</a></div></div>';
    sheet.querySelector('.catalog-popup-sheet-cards').replaceChildren(card);
    if (includeGistaru) bhumiPersilLoadGistaru(latlng, bhumiPersilClickSeq);
    var retryButton = card.querySelector('.bhumi-persil-retry');
    if (retryButton) retryButton.addEventListener('click', function () {
      bhumiPersilIdentify({ latlng: latlng });
    });
    var copyButton = sheet.querySelector('.bhumi-persil-copy');
    copyButton.addEventListener('click', function () {
      var value = copyButton.getAttribute('data-coordinates');
      var copied = function () { copyButton.textContent = 'Tersalin'; window.setTimeout(function () { copyButton.textContent = 'Salin koordinat'; }, 1600); };
      if (navigator.clipboard && window.isSecureContext) {
        navigator.clipboard.writeText(value).then(copied).catch(function () { bhumiPersilCopyFallback(value, copied); });
      } else bhumiPersilCopyFallback(value, copied);
    });
    if (window.SheetDrag) {
      if (!window.SheetDrag.isOpen('catalog-popup')) window.SheetDrag.buka('catalog-popup');
      else if (window.SheetDrag.isMinimized('catalog-popup')) window.SheetDrag.restore('catalog-popup');
      if (sheet.__updateMinimizeIcon) sheet.__updateMinimizeIcon();
    } else sheet.classList.add('is-open');
    sheet.setAttribute('aria-hidden', 'false');
    if (bhumiPersilMarker) map.removeLayer(bhumiPersilMarker);
    bhumiPersilMarker = L.marker(latlng, { keyboard: false, riseOnHover: true, title: 'Lokasi persil dipilih' }).addTo(map);
    window.clearTimeout(bhumiPersilCenterTimer);
    bhumiPersilCenterTimer = window.setTimeout(function () {
      if (!bhumiPersilSheet || !bhumiPersilSheet.classList.contains('is-open') ||
          (window.SheetDrag && window.SheetDrag.isMinimized('catalog-popup'))) return;
      if (typeof map.invalidateSize === 'function') map.invalidateSize({ pan: false });
      map.panTo(latlng, { animate: true, duration: 0.45 });
    }, 420);
    if (!catalogPopupAdRequested) {
      window.clearTimeout(catalogPopupAdTimer);
      catalogPopupAdTimer = window.setTimeout(function () {
        if (!sheet.classList.contains('is-open') || sheet.classList.contains('is-minimized')) return;
        catalogPopupAdRequested = true;
        try { (window.adsbygoogle = window.adsbygoogle || []).push({}); }
        catch (error) {
          catalogPopupAdRequested = false;
          if (window.console && console.warn) console.warn('[AdSense] Slot detail layer gagal dimuat:', error);
        }
      }, 550);
    }
    return sheet;
  }

  function bhumiPersilCopyFallback(value, onSuccess) {
    var input = document.createElement('textarea');
    input.value = value;
    input.setAttribute('readonly', '');
    input.style.position = 'fixed'; input.style.opacity = '0';
    document.body.appendChild(input); input.select();
    var copied = false;
    try { copied = document.execCommand('copy'); if (copied) onSuccess(); } catch (e) { /* salin tidak didukung */ }
    document.body.removeChild(input);
    return copied;
  }

  function bhumiPersilCloseSheet() {
    window.clearTimeout(bhumiPersilCenterTimer);
    bhumiPersilCenterTimer = 0;
    if (!bhumiPersilSheet || !bhumiPersilSheet.querySelector('.bhumi-persil-detail-card')) return;
    if (window.SheetDrag && window.SheetDrag.isOpen('catalog-popup')) window.SheetDrag.close('catalog-popup');
    else bhumiPersilSheet.classList.remove('is-open');
    bhumiPersilSheet.setAttribute('aria-hidden', 'true');
    var content = bhumiPersilSheet.querySelector('.catalog-popup-sheet-cards');
    if (content) content.innerHTML = '';
  }

  function bhumiPersilCard(title, subtitle, fields) {
    var rows = '';
    fields.forEach(function (pair) {
      if (pair[1] == null || pair[1] === '') return;
      rows += '<tr><th scope="row">' + bhumiPersilEsc(pair[0]) + '</th><td>' + bhumiPersilEsc(pair[1]) + '</td></tr>';
    });
    if (!rows) rows = '<tr><th scope="row">Atribut</th><td>-</td></tr>';
    return '<div class="agol-popup"><div class="agol-popup-header agol-geo-persil">' +
      '<div class="agol-popup-title">' + bhumiPersilEsc(title) + '</div>' +
      '<div class="agol-popup-subtitle">' + bhumiPersilEsc(subtitle) + '</div></div>' +
      '<div class="agol-popup-body"><table class="bhumi-persil-data-table"><tbody>' + rows + '</tbody></table></div>' +
      '<div class="agol-popup-footer"><span>Sumber: ATR/BPN \u2014 BHUMI</span></div></div>';
  }

  function bhumiPersilFeatureCard(f, index, total) {
    var p = f.properties || {};
    var subtitle = total > 1 ? ('Persil ' + (index + 1) + ' dari ' + total) : 'Batas persil';
    return bhumiPersilCard(p.tipehak || 'Data Persil', subtitle, [
      ['Jenis Hak', p.tipehak],
      ['Luas', (p.luas != null && p.luas !== '') ? Number(p.luas).toLocaleString('id-ID') + ' m\u00B2' : ''],
      ['NIB', p.nib],
      ['Akurasi Bidang', p.akurasibidang]
    ]);
  }

  function bhumiPersilZntCard(f, index, total) {
    var p = f.properties || {};
    var subtitle = total > 1 ? ('Zona ' + (index + 1) + ' dari ' + total) :
      (p.NOMORZONE != null && p.NOMORZONE !== '' ? ('Zona ' + p.NOMORZONE) : 'Zona nilai tanah');
    return bhumiPersilCard('Zona Nilai Tanah', subtitle, [
      ['Nama Kantor', p.NAMAKANTOR],
      ['Nomor Zone', p.NOMORZONE],
      ['Tahun Dibuat', p.TAHUNDIBUAT],
      ['Range Nilai', p.RANGENILAI],
      ['Kelas Nilai', p.KELASNILAI]
    ]);
  }

  function bhumiPersilNbtCard(f, index, total) {
    var p = f.properties || {};
    var subtitle = total > 1 ? ('Bidang ' + (index + 1) + ' dari ' + total) :
      (p.kelurahan || p.kecamatan || 'Nilai bidang tanah');
    return bhumiPersilCard('Peta Nilai Bidang Tanah', subtitle, [
      ['Kecamatan', p.kecamatan],
      ['Kelurahan', p.kelurahan],
      ['Tipe Hak', p.tipehak],
      ['Zonasi', p.zonasi],
      ['Luas Bidang', (p.luasbidang != null && p.luasbidang !== '') ?
        Number(p.luasbidang).toLocaleString('id-ID', { maximumFractionDigits: 2 }) + ' m\u00B2' : '']
    ]);
  }

  function bhumiPersilTopoCard(f, index, total) {
    var p = f.properties || {};
    var tanggal = p.TANGGALSISIP ? String(p.TANGGALSISIP).slice(0, 10) : '';
    var subtitle = total > 1 ? ('Toponim ' + (index + 1) + ' dari ' + total) :
      (p.UNSUR || 'Toponim');
    return bhumiPersilCard(p.NAMA || 'Toponim', subtitle, [
      ['Unsur', p.UNSUR],
      ['Alamat', p.ALAMAT],
      ['Tanggal Data', tanggal]
    ]);
  }

  function bhumiPersilQueryLayer(layerName, payload) {
    var body = Object.assign({}, payload, { service_layer_name: layerName, query_layers: layerName });
    return bhumiPersilGetToken()
      .then(function (token) {
        return bhumiPersilProxyPost('/expapi/getPersil', body, token, true)
          .then(function (out) {
            if (out.res.status !== 401) return out;
            bhumiPersilToken.value = null;
            return bhumiPersilGetToken().then(function (t2) {
              return bhumiPersilProxyPost('/expapi/getPersil', body, t2, true);
            });
          });
      })
      .then(function (out) {
        var r = out.res || out;
        var privKey = out.privKey || null;
        if (!r.ok) {
          return r.text().then(function (text) {
            var detail = bhumiPersilSafeDiagnostic(text);
            throw new Error('BHUMI_GETPERSIL_HTTP_' + r.status +
              (r.headers.get('X-Proxy-Status') ? ' (proxy upstream ' + r.headers.get('X-Proxy-Status') + ')' : '') +
              (detail ? '\n' + detail : '\n(respons kosong)'));
          });
        }
        return r.text().then(function (text) {
          var json;
          try { json = JSON.parse(text); }
          catch (e) { throw new Error('BHUMI_GETPERSIL_JSON_INVALID: ' + bhumiPersilSafeDiagnostic(text)); }
          return bhumiPersilParseResponse(json, privKey).then(function (fc) {
            if (!fc) {
              var diagnostics = json.__decryptDiagnostics || { responseKeys: Object.keys(json || {}) };
              throw new Error('BHUMI_DECRYPT_FAILED: respons sukses diterima, tetapi payload terenkripsi tidak dapat didekripsi menjadi FeatureCollection.\nMetadata respons (tanpa ciphertext/token):\n' + JSON.stringify(diagnostics, null, 2));
            }
            return fc;
          });
        });
      });
  }

  function bhumiPersilTematikCard(label, f, index, total) {
    var p = f.properties || {};
    var keys = Object.keys(p);
    var priority = ['NAMA', 'nama', 'NAME', 'name', 'NAMAKANTOR', 'kecamatan', 'KECAMATAN',
      'kelurahan', 'KELURAHAN', 'desa', 'DESA', 'LUAS', 'luas', 'tipehak', 'TIPEHAK'];
    var title = '';
    for (var pi = 0; pi < priority.length && !title; pi++) {
      if (p[priority[pi]] != null && p[priority[pi]] !== '') title = String(p[priority[pi]]);
    }
    var subtitle = total > 1
      ? (label + ' \u2014 ' + (index + 1) + ' dari ' + total)
      : (title ? label : 'Layer tematik BHUMI');
    var ordered = [];
    priority.forEach(function (k) { if (keys.indexOf(k) >= 0) ordered.push(k); });
    keys.forEach(function (k) { if (ordered.indexOf(k) < 0) ordered.push(k); });
    var fields = [];
    ordered.slice(0, 12).forEach(function (k) {
      var v = p[k];
      if (v && typeof v === 'object') { try { v = JSON.stringify(v); } catch (e) { v = ''; } }
      fields.push([k.replace(/_/g, ' '), v]);
    });
    return bhumiPersilCard(title || label, subtitle, fields);
  }

  function bhumiPersilCardBuilder(layer) {
    if (layer === 'umum:Persil') return bhumiPersilFeatureCard;
    if (layer === 'umum:ZNTRANGE') return bhumiPersilZntCard;
    if (layer === 'umum:nbt3') return bhumiPersilNbtCard;
    if (layer === 'umum:toponimi') return bhumiPersilTopoCard;
    var label = layer;
    BHUMI_IDENTIFY_TEMPLAYERS.forEach(function (t) { if (t.layer === layer) label = t.label; });
    return function (f, i, n) { return bhumiPersilTematikCard(label, f, i, n); };
  }

  function bhumiPersilRenderResult(latlng, layers, results) {
    bhumiPersilClearMapSelection();
    var groups = layers.map(function (layer, i) {
      var r = results[i];
      var fc = (r && r.ok) ? r.fc : null;
      return { feats: (fc && fc.features) ? fc.features : [], card: bhumiPersilCardBuilder(layer) };
    });
    if (!groups.some(function (g) { return g.feats.length; })) {
      bhumiPersilOpenSheet(latlng, bhumiPersilStatusCard('Data Pertanahan',
        'Tidak ada data persil atau layer terpilih di titik ini.'), true);
      return;
    }
    var group = L.featureGroup();
    groups.forEach(function (g) {
      g.feats.forEach(function (f) {
        if (f.bbox && f.bbox.coordinates) {
          try {
            var rings = f.bbox.coordinates.map(function (ring) {
              return ring.map(function (p) { return [p[1], p[0]]; });
            });
            L.polygon(rings, { color: '#FFAA00', weight: 2, fill: false, dashArray: '4 3' }).addTo(group);
          } catch (err) { /* bbox tidak valid: abaikan, kartu tetap tampil */ }
        }
      });
    });
    group.addTo(map);
    bhumiPersilHighlight = group;
    var parts = [];
    groups.forEach(function (g) {
      g.feats.forEach(function (f, i) { parts.push(g.card(f, i, g.feats.length)); });
    });
    var cards = parts.join('');
    if (parts.length > 1) cards = '<div class="bhumi-persil-list">' + cards + '</div>';
    bhumiPersilOpenSheet(latlng, cards, true);
  }

  function bhumiPersilIdentify(e, force) {
    if (!e.latlng) return;
    if (e.__bhumiPersilIdentifyHandled) return;
    if (!force && (!bhumiPersilNasionalLayer || !map.hasLayer(bhumiPersilNasionalLayer))) return;
    e.__bhumiPersilIdentifyHandled = true;
    var seq = ++bhumiPersilClickSeq;
    var size = map.getSize();
    var pt = map.latLngToContainerPoint(e.latlng);
    var vb = map.getBounds();
    var payload = {
      width: size.x,
      height: size.y,
      bbox: vb.getWest() + ',' + vb.getSouth() + ',' + vb.getEast() + ',' + vb.getNorth(),
      x: Math.round(pt.x),
      y: Math.round(pt.y),
      url: '/expapi/getPersil',
      service: '/bhumigs/umum'
    };
    bhumiPersilOpenSheet(e.latlng, bhumiPersilLoadingCard('Data Pertanahan'));
    var settled = function (p) {
      return p.then(function (fc) { return { ok: true, fc: fc }; },
        function (err) {
          var detail = (err && err.message) || String(err || 'Kesalahan tidak diketahui');
          console.error('[BHUMI] Identifikasi klik gagal', { error: detail });
          return { ok: false, err: detail };
        });
    };
    /* Permintaan 2026-10-22: hasil identifikasi hanya Persil + Zona Nilai
       Tanah, apa pun pilihan layer tematik di katalog. */
    var queryLayers = ['umum:Persil', 'umum:ZNTRANGE'];
    Promise.all(queryLayers.map(function (layer) {
      /* Persil/ZNT adalah data padat: pakai piksel klik yang presisi. */
      return settled(bhumiPersilQueryLayer(layer, payload));
    }))
      .then(function (res) {
        if (seq !== bhumiPersilClickSeq) return;
        if (!res.some(function (r) { return r.ok; })) {
          var errors = res.map(function (r) { return r.err || ''; }).filter(Boolean);
          var detail = errors.length ? errors.join('\n\n') : 'Permintaan tidak berhasil.';
          var loginFailure = /BHUMI_LOGIN_|token tidak tersedia/i.test(detail);
          var loginStatus = detail.match(/BHUMI_LOGIN_HTTP_(\d{3})/);
          var upstreamUnavailable = /BHUMI_LOGIN_HTTP_530|error code:\s*1016/i.test(detail);
          var title = upstreamUnavailable ? 'Layanan Data Pertanahan Tidak Tersedia' :
            loginFailure ? 'Autentikasi BHUMI Gagal' : 'Gagal Memuat Data Pertanahan';
          var message = upstreamUnavailable
            ? 'Layanan data pertanahan sedang tidak tersedia. Silakan coba lagi beberapa saat.'
            : loginStatus && loginStatus[1] === '401'
              ? 'Autentikasi data pertanahan gagal. Silakan coba ulangi permintaan.'
              : loginFailure
                ? 'Sesi autentikasi data pertanahan belum dapat digunakan. Silakan coba ulangi permintaan.'
                : 'Data pertanahan belum berhasil dimuat. Silakan coba ulangi permintaan.';
          bhumiPersilOpenSheet(e.latlng, bhumiPersilStatusCard(
            title, message, true), true);
          return;
        }
        bhumiPersilRenderResult(e.latlng, queryLayers, res);
      })
      .catch(function () {
        if (seq !== bhumiPersilClickSeq) return;
        bhumiPersilOpenSheet(e.latlng, bhumiPersilStatusCard('Gagal Memuat',
          'Data pertanahan belum berhasil dimuat. Silakan coba lagi.', true), true);
      });
  }
  map.on('click', bhumiPersilIdentify);
  window.identifyBhumiPersilAt = function (event) {
    if (event && event.latlng) bhumiPersilIdentify(event, true);
  };

  /* ── Heatmap Sebaran Transaksi Jual Beli Tanah 2023 (BHUMI) ──
     GeoJSON dari /expapi/get-sebarantransaksi lewat proxy. Endpoint
     merespons 200; jumlah fitur mengikuti data yang tersedia di BHUMI. */
  var bhumiHeatmapLayer = null;
  window.toggleBhumiHeatmap = function (on) {
    if (on) {
      if (bhumiHeatmapLayer) {
        if (!map.hasLayer(bhumiHeatmapLayer)) bhumiHeatmapLayer.addTo(map);
        return;
      }
      var url = BHUMI_PERSIL_NASIONAL_PROXY +
        encodeURIComponent('https://bhumi.atrbpn.go.id/expapi/get-sebarantransaksi');
      fetch(url)
        .then(function (r) { return r.ok ? r.json() : null; })
        .then(function (fc) {
          if (!fc || !fc.features || !fc.features.length) return;
          if (_layerCatalogState['bhumi-heatmap-transaksi'] !== true) return;
          if (bhumiHeatmapLayer) return;
          bhumiHeatmapLayer = L.geoJSON(fc, {
            pointToLayer: function (feature, latlng) {
              return L.circleMarker(latlng, {
                radius: 5, color: '#e11d48', weight: 1,
                fillColor: '#f43f5e', fillOpacity: 0.55
              });
            },
            style: function () {
              return { color: '#e11d48', weight: 1, fillColor: '#f43f5e', fillOpacity: 0.35 };
            }
          }).addTo(map);
        })
        .catch(function () { /* diamkan: layer hanya tampil bila data ada */ });
    } else if (bhumiHeatmapLayer && map.hasLayer(bhumiHeatmapLayer)) {
      map.removeLayer(bhumiHeatmapLayer);
    }
  };

  /* ── Lahan Sawah Dilindungi (GISLINER / ATR-BPN) ──
   * Tile PNG biner, format XYZ, sudah mengizinkan CORS sehingga tidak
   * perlu proxy. Legenda memakai warna yang diambil dari sampling tile
   * (rgb 135,207,21) supaya titik legenda cocok dengan isi peta. */
  function showSawahLegend() {
    if (legendSawahShown) return;
    if (typeof addUnifiedLegend !== 'function') return;

    var div = L.DomUtil.create('div', 'atrbpn-legend');
    L.DomEvent.disableClickPropagation(div);

    div.innerHTML =
      '<div class="atrbpn-legend-title">Legenda Lahan Sawah</div>' +
      '<div class="atrbpn-legend-items">' +
        '<div class="atrbpn-legend-item">' +
          '<span class="atrbpn-legend-dot" style="background:' + SAWAH_COLOR + ';"></span>' +
          '<span>Lahan sawah dilindungi</span>' +
        '</div>' +
      '</div>' +
      '<div class="atrbpn-legend-source">Sumber: ATR/BPN - GISLINER</div>';

    addUnifiedLegend('atrbpn-sawah', typeof createLegendWithToggle === 'function' ? createLegendWithToggle(div) : div);
    legendSawahShown = true;
  }

  function hideSawahLegend() {
    if (typeof removeUnifiedLegend !== 'function') return;
    removeUnifiedLegend('atrbpn-sawah');
    legendSawahShown = false;
  }

  function toggleSawahGislinerLayer(show) {
    if (show) {
      if (sawahLayer && map.hasLayer(sawahLayer)) return;
      /* bounds: Leaflet 1.9.4 (_isValidTile) melewati tile yang tidak
       * beririsan dengan bounds, jadi tidak ada request ke luar Jawa.
       * Sengaja TIDAK memanggil setView/flyTo -- pengguna yang memilih
       * sendiri sampai ke Jawa, supaya posisi peta tidak hilang. */
      sawahLayer = L.tileLayer(SAWAH_TILE_URL, {
        bounds: SAWAH_BOUNDS,
        minZoom: 8,
        maxZoom: 19,
        maxNativeZoom: 19,
        attribution: 'ATR/BPN - GISLINER'
      });
      sawahLayer.addTo(map);
      showSawahLegend();
    } else {
      if (sawahLayer && map.hasLayer(sawahLayer)) map.removeLayer(sawahLayer);
      sawahLayer = null;
      hideSawahLegend();
    }
  }
  window.toggleSawahGislinerLayer = toggleSawahGislinerLayer;
  window.isSawahGislinerLayerActive = function () {
    return !!(sawahLayer && map.hasLayer(sawahLayer));
  };

  /* ── VIIRS NOAA-20 Thermal Anomalies (NASA GIBS WMS) ── */
  var viirsNoaa20Layer = null;

  function toggleViirsNoaa20Layer(show) {
    if (show) {
      if (viirsNoaa20Layer && map.hasLayer(viirsNoaa20Layer)) return;
      var today = new Date().toISOString().slice(0, 10);
      viirsNoaa20Layer = L.tileLayer.wms(
        'https://gibs.earthdata.nasa.gov/wms/epsg3857/best/wms.cgi',
        {
          layers: 'VIIRS_NOAA20_Thermal_Anomalies_375m_All',
          format: 'image/png',
          transparent: true,
          crs: L.CRS.EPSG3857,
          time: today,
          attribution: 'NASA GIBS VIIRS NOAA-20'
        }
      );
      viirsNoaa20Layer.addTo(map);
    } else {
      if (viirsNoaa20Layer && map.hasLayer(viirsNoaa20Layer)) map.removeLayer(viirsNoaa20Layer);
      viirsNoaa20Layer = null;
    }
  }

  /* ── ECMWF Fire Composition (ECMWF WMS) ── */
  var ecmwfFireLayer = null;
  var ecmwfFireLegendCtrl = null;

  var EcmwfFireLegendControl = L.Control.extend({
    options: { position: 'bottomleft' },
    onAdd: function () {
      var div = L.DomUtil.create('div', 'ecmwf-fire-legend');
      L.DomEvent.disableClickPropagation(div);
      div.innerHTML =
        '<div class="ecmwf-fire-legend-title">Fire Radiative Power [W m\u207B\u00B2]</div>' +
        '<img class="ecmwf-fire-legend-img" alt="Legend" ' +
          'src="https://eccharts.ecmwf.int/wms/?token=public&request=GetLegend&layers=composition_fire&styles=sh_all_fire&width=350&height=50">' +
        '<div class="ecmwf-fire-legend-source">Sumber: ECMWF CAMS GFAS</div>';
      var img = div.querySelector('.ecmwf-fire-legend-img');
      if (img) {
        img.onerror = function () {
          img.style.display = 'none';
        };
      }
      return div;
    }
  });

  function showEcmwfFireLegend() {
    if (ecmwfFireLegendCtrl) return;
    if (typeof addUnifiedLegend !== 'function') return;
    var div = L.DomUtil.create('div', 'ecmwf-fire-legend');
    L.DomEvent.disableClickPropagation(div);
    div.innerHTML =
      '<div class="ecmwf-fire-legend-title">Fire Radiative Power [W m\u207B\u00B2]</div>' +
      '<img class="ecmwf-fire-legend-img" alt="Legend" ' +
        'src="https://eccharts.ecmwf.int/wms/?token=public&request=GetLegend&layers=composition_fire&styles=sh_all_fire&width=350&height=50">' +
      '<div class="ecmwf-fire-legend-source">Sumber: ECMWF CAMS GFAS</div>';
    var img = div.querySelector('.ecmwf-fire-legend-img');
    if (img) {
      img.onerror = function () {
        img.style.display = 'none';
      };
    }
    addUnifiedLegend('ecmwf-fire', typeof createLegendWithToggle === 'function' ? createLegendWithToggle(div) : div);
    ecmwfFireLegendCtrl = true;
  }

  function hideEcmwfFireLegend() {
    if (typeof removeUnifiedLegend === 'function') removeUnifiedLegend('ecmwf-fire');
    ecmwfFireLegendCtrl = null;
  }

  function toggleEcmwfFireLayer(show) {
    if (show) {
      if (ecmwfFireLayer && map.hasLayer(ecmwfFireLayer)) return;
      ecmwfFireLayer = L.tileLayer.wms(
        'https://eccharts.ecmwf.int/wms/?token=public',
        {
          layers: 'composition_fire',
          format: 'image/png',
          transparent: true,
          version: '1.3.0',
          attribution: 'ECMWF'
        }
      );
      ecmwfFireLayer.on('load', function () {});
      ecmwfFireLayer.on('error', function () {});
      ecmwfFireLayer.addTo(map);
      showEcmwfFireLegend();
    } else {
      if (ecmwfFireLayer && map.hasLayer(ecmwfFireLayer)) map.removeLayer(ecmwfFireLayer);
      ecmwfFireLayer = null;
      hideEcmwfFireLegend();
    }
  }

  /* map.on('click', function (e) {
    if (!ecmwfFireLayer || !map.hasLayer(ecmwfFireLayer)) return;
    var lat = e.latlng.lat.toFixed(5);
    var lng = e.latlng.lng.toFixed(5);
    var html = '<div class="ecmwf-fire-popup">' +
      '<div class="ecmwf-fire-popup-title">Fire Radiative Power [W m\u207B\u00B2]</div>' +
      '<div class="ecmwf-fire-popup-props">' +
        '<div class="ecmwf-fire-popup-row"><span class="ecmwf-fire-popup-key">Lokasi</span><span class="ecmwf-fire-popup-val">' + lat + ', ' + lng + '</span></div>' +
        '<div class="ecmwf-fire-popup-row"><span class="ecmwf-fire-popup-key">Sumber</span><span class="ecmwf-fire-popup-val">CAMS GFAS</span></div>' +
        '<div class="ecmwf-fire-popup-row"><span class="ecmwf-fire-popup-key">Provider</span><span class="ecmwf-fire-popup-val">ECMWF</span></div>' +
      '</div>' +
      '<div class="ecmwf-fire-popup-note">Layer ini tidak menyediakan data titik. Gunakan legend untuk membaca intensitas FRP di lokasi klik.</div>' +
    '</div>';
    L.popup({ maxWidth: 300, className: 'ecmwf-fire-popup-wrap' })
      .setLatLng(e.latlng)
      .setContent(html)
      .openOn(map);
  }); */

  function toggleHujanLayer(show) {
    if (show) {
      if (typeof activateHujanLayer === 'function') activateHujanLayer();
    } else {
      if (typeof cleanupHujanLayer === 'function') cleanupHujanLayer();
    }
  }

  var RTRW_WMS_URL = 'https://portaldata.kkp.go.id/gis/wms';
  var RTRW_WMS_PROXY = 'https://kta-cors-proxy.ms-ruang-imajinasi.workers.dev/?url=';
  var RTRW_LOCAL_CATALOG_URL = 'assets/data/kkp/rtrw_layers.json';
  var RTRW_WMS_PREFIX = 'data_spasial_dasar:';
  var RTRW_LOCAL_PROVINCES = [
    ['Aceh', 'Aceh'], ['Sumatera_Utara', 'Sumatera Utara'], ['Sumatera_Barat', 'Sumatera Barat'], ['Riau', 'Riau'], ['Jambi', 'Jambi'], ['Sumatera_Selatan', 'Sumatera Selatan'], ['Bengkulu', 'Bengkulu'], ['Lampung', 'Lampung'],
    ['Kepulauan_Bangka_Belitung', 'Kepulauan Bangka Belitung'], ['Kepulauan_Riau', 'Kepulauan Riau'], ['DKI_Jakarta', 'DKI Jakarta'], ['Jawa_Barat', 'Jawa Barat'], ['Jawa_Tengah', 'Jawa Tengah'], ['DI_Yogyakarta', 'DI Yogyakarta'], ['Jawa_Timur', 'Jawa Timur'], ['Banten', 'Banten'],
    ['Bali', 'Bali'], ['Nusa_Tenggara_Barat', 'Nusa Tenggara Barat'], ['Nusa_Tenggara_Timur', 'Nusa Tenggara Timur'], ['Kalimantan_Barat', 'Kalimantan Barat'], ['Kalimantan_Tengah', 'Kalimantan Tengah'], ['Kalimantan_Selatan', 'Kalimantan Selatan'], ['Kalimantan_Timur', 'Kalimantan Timur'], ['Kalimantan_Utara', 'Kalimantan Utara'],
    ['Sulawesi_Utara', 'Sulawesi Utara'], ['Sulawesi_Tengah', 'Sulawesi Tengah'], ['Sulawesi_Selatan', 'Sulawesi Selatan'], ['Sulawesi_Tenggara', 'Sulawesi Tenggara'], ['Gorontalo', 'Gorontalo'], ['Sulawesi_Barat', 'Sulawesi Barat'], ['Maluku', 'Maluku'], ['Maluku_Utara', 'Maluku Utara'],
    ['Papua', 'Papua'], ['Papua_Barat', 'Papua Barat'], ['Papua_Selatan', 'Papua Selatan'], ['Papua_Tengah', 'Papua Tengah'], ['Papua_Pegunungan', 'Papua Pegunungan'], ['Papua_Barat_Daya', 'Papua Barat Daya']
  ];
  var RTRW_LOCAL_PROVINCE_BOUNDS = {
    'Aceh': [95.0104, 2.0057, 98.2863, 6.0763], 'Sumatera Utara': [97.0605, -0.6339, 100.4171, 4.2978], 'Sumatera Barat': [98.5981, -4.0144, 101.8908, 0.8998],
    'Riau': [100.0266, -1.1154, 103.7988, 2.919], 'Jambi': [101.1294, -2.7694, 104.484, -0.7374], 'Sumatera Selatan': [102.0691, -4.9481, 106.23, -1.6326],
    'Bengkulu': [101.0256, -5.5131, 103.7574, -2.2875], 'Lampung': [103.5968, -6.1644, 105.9123, -3.7311], 'Kepulauan Bangka Belitung': [105.1127, -3.8024, 108.8477, -1.501],
    'Kepulauan Riau': [103.2858, -1.2744, 109.1673, 4.7936], 'DKI Jakarta': [106.3834, -6.3701, 106.9722, -5.1844], 'Jawa Barat': [106.3758, -7.8192, 108.8406, -5.9196],
    'Jawa Tengah': [108.5567, -8.2082, 111.6897, -5.7291], 'DI Yogyakarta': [110.0104, -8.1986, 110.8284, -7.5704], 'Jawa Timur': [110.9065, -8.7731, 116.2686, -5.0477],
    'Banten': [105.0999, -7.0127, 106.7773, -5.8082], 'Bali': [114.4338, -8.8454, 115.7123, -8.0665], 'Nusa Tenggara Barat': [115.8236, -9.1046, 119.3358, -8.088],
    'Nusa Tenggara Timur': [118.9315, -11.0035, 125.1874, -8.0651], 'Kalimantan Barat': [108.6015, -3.0673, 114.1931, 2.0583], 'Kalimantan Tengah': [110.7483, -3.5405, 115.8523, 0.7856],
    'Kalimantan Selatan': [114.3506, -4.9342, 116.548, -1.3184], 'Kalimantan Timur': [113.84, -2.3927, 118.9885, 2.6128], 'Kalimantan Utara': [114.5961, 1.1199, 117.9713, 4.4039],
    'Sulawesi Utara': [123.1174, 0.296, 127.1622, 5.5635], 'Sulawesi Tengah': [119.4377, -3.6335, 124.1782, 1.373], 'Sulawesi Selatan': [117.0392, -7.7591, 121.836, -1.8974],
    'Sulawesi Tenggara': [120.8698, -6.9097, 124.6141, -2.7829], 'Gorontalo': [121.1704, 0.3086, 123.5462, 1.0352], 'Sulawesi Barat': [117.2298, -3.5633, 119.871, -0.8571],
    'Maluku': [125.726, -8.3418, 134.9046, -2.7282], 'Maluku Utara': [124.2867, -2.4697, 129.6537, 2.6372], 'Papua': [134.2997, -3.9456, 141, 0.9376],
    'Papua Barat': [131.9619, -4.3087, 135.2271, -0.7159], 'Papua Selatan': [137.5561, -9.118, 141.0198, -4.6118], 'Papua Tengah': [134.6076, -5.2375, 138.2958, -2.4823],
    'Papua Pegunungan': [137.5778, -5.2497, 141, -2.9904], 'Papua Barat Daya': [129.3094, -2.2843, 133.5096, 1.0788]
  };
  var RTRW_LOCAL_LAYER_CATALOG = [
    { name: RTRW_WMS_PREFIX + 'RTRW_Indonesia', title: 'RTRW Indonesia', bounds: null },
    { name: RTRW_WMS_PREFIX + 'RTRW_Kab1', title: 'RTRW Kabupaten/Kota', bounds: null }
  ].concat(RTRW_LOCAL_PROVINCES.map(function (item) {
    var bounds = RTRW_LOCAL_PROVINCE_BOUNDS[item[1]];
    return { name: RTRW_WMS_PREFIX + 'RTRW_Provinsi_' + item[0], title: item[1], bounds: bounds ? L.latLngBounds([bounds[1], bounds[0]], [bounds[3], bounds[2]]) : null };
  }));
  var rtrwLayers = Object.create(null);
  var activeRtrwLayerName = RTRW_WMS_PREFIX + 'RTRW_Kab1';
  var rtrwLayerCatalogPromise = null;
  var rtrwLayerCatalog = [];
  var rtrwFeatureInfoRequest = 0;

  function showRtrwCatalogError(error) {
    var list = document.getElementById('rtrwLayerList');
    if (!list) return;
    list.innerHTML = '';
    var message = document.createElement('p');
    message.className = 'gi-muted';
    message.textContent = 'Katalog RTRW lokal gagal dibaca. ' + (error && error.message ? error.message : 'Muat ulang untuk mencoba lagi.');
    var retry = document.createElement('button');
    retry.type = 'button';
    retry.className = 'rtrw-catalog-retry';
    retry.textContent = 'Coba muat ulang';
    retry.addEventListener('click', function () {
      retry.disabled = true;
      retry.textContent = 'Memuat layer RTRW…';
      loadRtrwLayerCatalog();
    });
    list.appendChild(message);
    list.appendChild(retry);
  }

  function rtrwLayerGroup(name) {
    var shortName = name.replace(RTRW_WMS_PREFIX, '');
    if (shortName === 'RTRW_Indonesia' || shortName === 'RTRW_Provinsi_Nasional') return 'Nasional';
    if (/^RTRW_Provinsi_/i.test(shortName)) return 'Provinsi';
    if (/^RTRW_Kab/i.test(shortName)) return 'Kabupaten/kota';
    return 'Lainnya';
  }

  function rtrwLayerLabel(name) {
    var shortName = name.replace(RTRW_WMS_PREFIX, '');
    if (shortName === 'RTRW_Indonesia') return 'RTRW Indonesia';
    if (shortName === 'RTRW_Provinsi_Nasional') return 'RTRW Provinsi (cakupan nasional)';
    if (shortName.indexOf('RTRW_Provinsi_') === 0) return 'RTRW Provinsi: ' + shortName.slice('RTRW_Provinsi_'.length).replace(/_/g, ' ');
    if (shortName === 'RTRW_Kab1') return 'RTRW Kabupaten/Kota';
    return shortName.replace(/^RTRW_/, 'RTRW ').replace(/_/g, ' ');
  }

  function updateRtrwLegendImage(layerName) {
    var container = document.getElementById('rtrw-sheet-legend-list');
    if (!container) return;
    var visible = rtrwLayerCatalog.filter(function (item) { return rtrwLayers[item.name] && map.hasLayer(rtrwLayers[item.name]); });
    container.innerHTML = '';
    if (!visible.length) {
      var empty = document.createElement('p');
      empty.className = 'gi-muted';
      empty.textContent = 'Aktifkan layer RTRW untuk melihat legendanya.';
      container.appendChild(empty);
      return;
    }
    visible.forEach(function (item) {
      var entry = document.createElement('section');
      entry.className = 'rtrw-wms-legend-entry';
      var title = document.createElement('strong');
      title.textContent = item.title || rtrwLayerLabel(item.name);
      var image = document.createElement('img');
      image.alt = 'Legenda ' + title.textContent;
      image.onerror = function () {
        var unavailable = document.createElement('p');
        unavailable.className = 'gi-muted';
        unavailable.textContent = 'Legenda layer ini tidak tersedia.';
        image.replaceWith(unavailable);
      };
      var params = new URLSearchParams({
        service: 'WMS', version: '1.3.0', request: 'GetLegendGraphic',
        format: 'image/png', layer: item.name,
        legend_options: 'fontName:Arial;fontSize:12;forceLabels:on;dpi:120'
      });
      image.src = RTRW_WMS_URL + '?' + params.toString();
      entry.appendChild(title);
      entry.appendChild(image);
      container.appendChild(entry);
    });
  }

  function setRtrwLayer(layerName, visible) {
    if (!layerName || !/^data_spasial_dasar:RTRW_/i.test(layerName)) return;
    activeRtrwLayerName = layerName;
    window.activeRtrwWmsLayer = activeRtrwLayerName;
    if (!rtrwLayers[layerName]) rtrwLayers[layerName] = L.tileLayer.wms(RTRW_WMS_URL, {
      layers: layerName, styles: '', format: 'image/png', transparent: true, version: '1.3.0',
      crs: L.CRS.EPSG3857, tileSize: 256, maxZoom: 19, attribution: 'KKP Portal Data'
    });
    var layer = rtrwLayers[layerName];
    if (visible && !map.hasLayer(layer)) layer.addTo(map);
    if (!visible && map.hasLayer(layer)) map.removeLayer(layer);
    var selectedLayer = rtrwLayerCatalog.find(function (item) { return item.name === activeRtrwLayerName; });
    if (visible && selectedLayer && selectedLayer.bounds && selectedLayer.bounds.isValid()) {
      map.flyToBounds(selectedLayer.bounds, { padding: [28, 28], maxZoom: 15, duration: 0.8 });
    }
    updateRtrwLegendImage(activeRtrwLayerName);
    if (window.GeoIntel && typeof window.GeoIntel.clearRtrwSelection === 'function') window.GeoIntel.clearRtrwSelection();
    if (window.GeoIntel && typeof window.GeoIntel.refreshRtrw === 'function') window.GeoIntel.refreshRtrw();
  }

  function renderRtrwLayerCatalog(layers) {
    rtrwLayerCatalog = layers;
    var names = layers.map(function (item) { return item.name; });
    if (!names.includes(activeRtrwLayerName)) activeRtrwLayerName = names.includes(RTRW_WMS_PREFIX + 'RTRW_Kab1') ? RTRW_WMS_PREFIX + 'RTRW_Kab1' : names[0];
    var list = document.getElementById('rtrwLayerList');
    if (!list) return;
    list.innerHTML = '';
    var groups = ['Nasional', 'Provinsi', 'Kabupaten/kota', 'Lainnya'];
    groups.forEach(function (groupName) {
      var groupLayers = layers.filter(function (item) { return rtrwLayerGroup(item.name) === groupName; });
      if (!groupLayers.length) return;
      var details = document.createElement('details');
      details.className = 'rtrw-layer-group';
      details.open = groupName === 'Kabupaten/kota';
      var summary = document.createElement('summary');
      summary.textContent = groupName + ' (' + groupLayers.length + ')';
      details.appendChild(summary);
      groupLayers.forEach(function (item) {
        var label = document.createElement('label');
        label.className = 'rtrw-layer-option';
        var input = document.createElement('input');
        input.type = 'checkbox';
        input.dataset.rtrwLayer = item.name;
        input.checked = !!(rtrwLayers[item.name] && map.hasLayer(rtrwLayers[item.name]));
        input.setAttribute('aria-label', 'Tampilkan ' + (item.title || rtrwLayerLabel(item.name)));
        var text = document.createElement('span');
        text.textContent = item.title || rtrwLayerLabel(item.name);
        label.appendChild(input);
        label.appendChild(text);
        details.appendChild(label);
        input.addEventListener('change', function () {
          if (input.checked) {
            setRtrwLayer(item.name, true);
          } else {
            setRtrwLayer(item.name, false);
            var visible = layers.filter(function (candidate) { return rtrwLayers[candidate.name] && map.hasLayer(rtrwLayers[candidate.name]); });
            activeRtrwLayerName = visible.length ? visible[visible.length - 1].name : RTRW_WMS_PREFIX + 'RTRW_Kab1';
            window.activeRtrwWmsLayer = activeRtrwLayerName;
            updateRtrwLegendImage(activeRtrwLayerName);
            if (window.GeoIntel && typeof window.GeoIntel.refreshRtrw === 'function') window.GeoIntel.refreshRtrw();
          }
          var quickButton = document.getElementById('qlRtrw');
          var anyVisible = layers.some(function (candidate) { return rtrwLayers[candidate.name] && map.hasLayer(rtrwLayers[candidate.name]); });
          if (quickButton) quickButton.classList.toggle('active', anyVisible);
        });
      });
      list.appendChild(details);
    });
    updateRtrwLegendImage(activeRtrwLayerName);
  }

  function syncRtrwLayerControls() {
    var list = document.getElementById('rtrwLayerList');
    if (!list) return;
    Array.prototype.forEach.call(list.querySelectorAll('input[data-rtrw-layer]'), function (input) {
      var layer = rtrwLayers[input.dataset.rtrwLayer];
      input.checked = !!(layer && map.hasLayer(layer));
    });
  }

  function loadRtrwLayerCatalog() {
    if (rtrwLayerCatalogPromise) return rtrwLayerCatalogPromise;
    rtrwLayerCatalogPromise = fetch(RTRW_LOCAL_CATALOG_URL, { cache: 'no-store' }).then(function (response) {
      if (!response.ok) throw new Error('HTTP ' + response.status);
      return response.json();
    }).then(function (catalog) {
      var layers = Array.isArray(catalog && catalog.layers) ? catalog.layers : [];
      layers = layers.filter(function (item) {
        return item && /^data_spasial_dasar:RTRW_/i.test(item.name || '');
      }).map(function (item) {
        var bounds = Array.isArray(item.bounds) && item.bounds.length === 4 ? L.latLngBounds([item.bounds[1], item.bounds[0]], [item.bounds[3], item.bounds[2]]) : null;
        return { name: item.name, title: item.title || rtrwLayerLabel(item.name), bounds: bounds };
      });
      if (!layers.length) throw new Error('Katalog lokal tidak memiliki layer RTRW.');
      return layers;
    }).catch(function (error) {
      console.warn('[RTRW] Katalog JSON lokal tidak tersedia; memakai daftar tertanam:', error);
      return RTRW_LOCAL_LAYER_CATALOG.slice();
    }).then(function (layers) {
      renderRtrwLayerCatalog(layers);
      return layers;
    }).catch(function (error) {
      rtrwLayerCatalogPromise = null;
      rtrwLayerCatalog = [];
      showRtrwCatalogError(error);
      return [];
    });
    return rtrwLayerCatalogPromise;
  }

  function updateRtrwLegendSheet(show) {
    var sheet = document.getElementById('rtrw-legend-sheet');
    if (!sheet || !window.SheetDrag) return;
    if (show) {
      loadRtrwLayerCatalog();
      updateRtrwLegendImage(activeRtrwLayerName);
      window.SheetDrag.buka('rtrw-legend');
    } else {
      window.SheetDrag.close('rtrw-legend');
    }
  }

  window.closeRtrwLegendSheet = function () {
    if (window.SheetDrag) window.SheetDrag.close('rtrw-legend');
  };
  window.minimizeRtrwLegendSheet = function () {
    if (window.SheetDrag) window.SheetDrag.toggleMinimize('rtrw-legend');
  };
  window.restoreRtrwLegendSheet = function () {
    if (window.SheetDrag) window.SheetDrag.restore('rtrw-legend');
  };
  window.SheetDrag && window.SheetDrag.register('rtrw-legend', {
    el: 'rtrw-legend-sheet', openClass: 'sheet-open', minClass: 'sheet-minimized',
    bodyOpen: 'rtrw-legend-sheet-open', bodyMin: 'rtrw-legend-sheet-minimized',
    handle: '.rtrw-sheet-handle', header: '.rtrw-sheet-head', minButton: '.rtrw-sheet-minimize',
    labelMin: 'Minimalkan legenda RTRW', labelOpen: 'Perluas legenda RTRW'
  });

  function toggleRtrwLayer(show) {
    if (show) {
      var visibleNames = Object.keys(rtrwLayers).filter(function (name) { return map.hasLayer(rtrwLayers[name]); });
      if (!visibleNames.length) setRtrwLayer(activeRtrwLayerName, true);
      var selectedLayer = rtrwLayerCatalog.find(function (item) { return item.name === activeRtrwLayerName; });
      if (selectedLayer && selectedLayer.bounds && selectedLayer.bounds.isValid()) map.flyToBounds(selectedLayer.bounds, { padding: [28, 28], maxZoom: 15, duration: 0.8 });
      updateRtrwLegendSheet(true);
    } else {
      Object.keys(rtrwLayers).forEach(function (name) {
        if (map.hasLayer(rtrwLayers[name])) map.removeLayer(rtrwLayers[name]);
      });
      updateRtrwLegendSheet(false);
    }
    syncRtrwLayerControls();
  }

  function rtrwGetFeatureInfo(event) {
    var activeLayer = rtrwLayers[activeRtrwLayerName];
    if (!activeLayer || !map.hasLayer(activeLayer) || !event || !event.latlng) return;
    var requestId = ++rtrwFeatureInfoRequest;
    var size = map.getSize();
    var point = map.latLngToContainerPoint(event.latlng, map.getZoom());
    var bounds = map.getBounds();
    var sw = L.CRS.EPSG3857.project(bounds.getSouthWest());
    var ne = L.CRS.EPSG3857.project(bounds.getNorthEast());
    var params = new URLSearchParams({
      service: 'WMS', version: '1.3.0', request: 'GetFeatureInfo',
      layers: activeRtrwLayerName, query_layers: activeRtrwLayerName, styles: '',
      format: 'image/png', transparent: 'true', crs: 'EPSG:3857',
      bbox: [sw.x, sw.y, ne.x, ne.y].join(','), width: String(size.x), height: String(size.y),
      i: String(Math.round(point.x)), j: String(Math.round(point.y)), info_format: 'application/json', feature_count: '20'
    });
    var url = RTRW_WMS_URL + '?' + params.toString();
    var status = document.getElementById('rtrw-layer-status');
    if (status) status.textContent = 'Mengambil detail RTRW pada titik yang diklik…';
    fetch(RTRW_WMS_PROXY + encodeURIComponent(url)).then(function (response) {
      if (!response.ok) throw new Error('HTTP ' + response.status);
      return response.json();
    }).then(function (data) {
      if (requestId !== rtrwFeatureInfoRequest || activeRtrwLayerName !== params.get('layers')) return;
      var features = data && (data.features || data.results) || [];
      if (window.GeoIntel && typeof window.GeoIntel.showRtrwFeatureInfo === 'function') window.GeoIntel.showRtrwFeatureInfo(features, activeRtrwLayerName, event.latlng);
      if (status) status.textContent = features.length ? features.length + ' fitur ditemukan pada titik yang diklik.' : 'Tidak ada fitur RTRW pada titik ini.';
    }).catch(function () {
      if (requestId === rtrwFeatureInfoRequest && status) status.textContent = 'Detail RTRW gagal dimuat. Coba klik peta lagi.';
    });
  }
  map.on('click', rtrwGetFeatureInfo);

  var WOFI_API_KEY = 'bmkg_live_76d8ec408e1d181882cb062c41c38a73323955be50e8f3b8846d615c37f80b47';
  var WOFI_STATUS_PROXY = 'https://kta-cors-proxy.ms-ruang-imajinasi.workers.dev/?url=';
  var radarFallbackLayer = null;
  var radarFallbackRequest = null;
  var radarFallbackTimer = null;
  var radarFallbackWanted = false;
  var radarFallbackStatusHandler = null;
  var radarFallbackDataSectionId = null;

  function selectedRadarDataSectionId() {
    if (iskandarSourceActive) return 'wofiIskandarDataSection';
    var regionalName = Object.keys(regionalRadarStates).find(function (name) { return regionalRadarStates[name].active; });
    if (regionalName) return regionalRadarConfigs[regionalName].sectionId;
    if (ahmadyaniSourceActive) return 'wofiAhmadyaniDataSection';
    if (yogyaSourceActive) return 'wofiYogyaDataSection';
    if (soettaSourceActive) return 'wofiSoettaDataSection';
    return 'wofiSoettaDataSection';
  }

  function syncRadarFallbackDataCard(isActive) {
    if (isActive) {
      var sectionId = selectedRadarDataSectionId();
      var section = document.getElementById(sectionId);
      if (section && !section.hidden) {
        radarFallbackDataSectionId = sectionId;
        section.hidden = true;
      }
      return;
    }
    if (!radarFallbackDataSectionId) return;
    var restoreId = radarFallbackDataSectionId;
    radarFallbackDataSectionId = null;
    if (restoreId === selectedRadarDataSectionId()) {
      var restoreSection = document.getElementById(restoreId);
      if (restoreSection) restoreSection.hidden = false;
    }
  }

  function clearRadarFallback() {
    radarFallbackWanted = false;
    if (radarFallbackTimer) window.clearInterval(radarFallbackTimer);
    radarFallbackTimer = null;
    if (radarFallbackLayer && map.hasLayer(radarFallbackLayer)) map.removeLayer(radarFallbackLayer);
    radarFallbackLayer = null;
    syncRadarFallbackDataCard(false);
  }

  function bmkgRadarImageUrl(url) {
    return url;
  }

  function refreshRadarFallback() {
    if (radarFallbackRequest) return radarFallbackRequest;
    radarFallbackRequest = fetch('https://api.rainviewer.com/public/weather-maps.json', { cache: 'no-store' })
      .then(function (response) {
        if (!response.ok) throw new Error('RainViewer HTTP ' + response.status);
        return response.json();
      })
      .then(function (data) {
        var frames = data && data.radar && data.radar.past;
        var frame = Array.isArray(frames) && frames[frames.length - 1];
        if (!data.host || !frame || !frame.path) throw new Error('RainViewer tidak memiliki frame radar');
        if (!radarFallbackWanted) return false;
        var url = data.host + frame.path + '/256/{z}/{x}/{y}/2/1_1.png';
        if (!radarFallbackLayer) {
          radarFallbackLayer = L.tileLayer(url, {
            minZoom: 0, maxZoom: 18, maxNativeZoom: 7, opacity: 0.8,
            attribution: 'Weather data by <a href="https://www.rainviewer.com/" target="_blank" rel="noopener noreferrer">RainViewer</a>'
          });
        } else {
          radarFallbackLayer.setUrl(url);
        }
        if (!map.hasLayer(radarFallbackLayer)) radarFallbackLayer.addTo(map);
        syncRadarFallbackDataCard(true);
        if (!radarFallbackTimer) radarFallbackTimer = window.setInterval(refreshRadarFallback, 5 * 60 * 1000);
        if (radarFallbackStatusHandler) radarFallbackStatusHandler('Radar komposit global RainViewer aktif.', false);
        return true;
      })
      .catch(function (error) {
        console.warn('[Radar] Gagal memuat fallback RainViewer:', error);
        if (radarFallbackWanted && radarFallbackStatusHandler) radarFallbackStatusHandler('Radar BMKG dan fallback RainViewer gagal dimuat.', true);
        return false;
      })
      .then(function (loaded) {
        radarFallbackRequest = null;
        return loaded;
      });
    return radarFallbackRequest;
  }

  function showRadarFallback(setStatus) {
    radarFallbackWanted = true;
    radarFallbackStatusHandler = setStatus;
    setRadarSourceLabel('Radar komposit · RainViewer');
    if (typeof setStatus === 'function') {
      setStatus('Citra radar gagal dimuat; mencoba radar komposit RainViewer.', false);
    }
    if (typeof setStatus === 'function') setStatus('Menampilkan radar komposit global RainViewer.', false);
    refreshRadarFallback().then(function (loaded) {
      if (!loaded && radarFallbackWanted && typeof setStatus === 'function') {
        setStatus('Radar komposit RainViewer gagal dimuat.', true);
      }
    });
  }

  function setRadarSourceLabel(label) {
    var sourceLabel = document.querySelector('.wofi-control-source');
    if (sourceLabel) sourceLabel.textContent = label;
  }
  var WOFI_VERSION = '2026-12-13-091121';
  var AHMADYANI_DATA_URL = 'https://stamet-ahmadyani.bmkg.go.id/radar/data/data-update.json';
  var AHMADYANI_ORIGIN = 'https://stamet-ahmadyani.bmkg.go.id/';
  var AHMADYANI_CMAX_FALLBACK = 'https://stamet-ahmadyani.bmkg.go.id/data/radar/CMAX/2026121311400300dBZ.cmax.png?v=1797162687609';
  var AHMADYANI_RADAR_CENTER = { lat: -6.97683, lon: 110.37780 };
  var AHMADYANI_RADAR_RANGE_KM = 240;
  var YOGYA_RADAR_ORIGIN = 'https://stamet-yogya.bmkg.go.id/';
  var YOGYA_RADAR_CENTER = { lat: -7.72, lon: 110.36 };
  var YOGYA_RADAR_RANGE_KM = 240;
  var YOGYA_RADAR_FRAME_MINUTES = 10;
  var SOETTA_CMAX_ORIGIN = 'https://stamet-soetta.bmkg.go.id/image/radarimage/';
  // Waktu pembuatan citra pada nama file contoh berjarak 6 menit 21 detik dari waktu valid.
  var SOETTA_CMAX_IMAGE_SUFFIX = '0241024-1.png';
  var SOETTA_RADAR_CENTER = { lat: -6.1714, lon: 106.6467 };
  var SOETTA_RADAR_RANGE_KM = 200;
  var ISKANDAR_RADAR_URL = 'https://stamet-iskandar.bmkg.go.id/radar/PKN-latest.png';
  var ISKANDAR_RADAR_CENTER = { lat: -2.705, lon: 111.67 };
  var ISKANDAR_RADAR_RANGE_KM = 240;
  var ahmadyaniData = null;
  var ahmadyaniCmaxLayer = null;
  var ahmadyaniPendingCmaxLayer = null;
  var ahmadyaniCmaxUrl = '';
  var ahmadyaniRefreshTimer = null;
  var ahmadyaniRefreshRequest = null;
  var ahmadyaniSourceActive = false;
  var yogyaSourceActive = false;
  var yogyaRefreshTimer = null;
  var yogyaRequestToken = 0;
  var soettaSourceActive = false;
  var iskandarSourceActive = false;
  var iskandarRadarLayer = null;
  var iskandarRadarPendingLayer = null;
  var iskandarRadarRefreshTimer = null;
  var regionalRadarConfigs = {
    tanjungpinang: { label: 'BMKG Tanjungpinang', toggleId: 'wofiTanjungpinangSourceToggle', sectionId: 'wofiTanjungpinangDataSection', statusId: 'wofiTanjungpinangUpdateStatus', timestampId: 'wofiTanjungpinangTimestamp', timeZone: 'Asia/Jakarta', center: { lat: 0.92, lon: 104.53 }, rangeKm: 240, intervalMinutes: 10, fallbackStep: 10, fallbackLimit: 6 },
    balikpapan: { label: 'BMKG Balikpapan', toggleId: 'wofiBalikpapanSourceToggle', sectionId: 'wofiBalikpapanDataSection', statusId: 'wofiBalikpapanUpdateStatus', timestampId: 'wofiBalikpapanTimestamp', timeZone: 'Asia/Makassar', center: { lat: -1.27, lon: 116.83 }, rangeKm: 240, intervalMinutes: 5, fallbackStep: 5, fallbackLimit: 6 },
    muarateweh: { label: 'BMKG Muara Teweh', toggleId: 'wofiMuaratewehSourceToggle', sectionId: 'wofiMuaratewehDataSection', statusId: 'wofiMuaratewehUpdateStatus', timestampId: 'wofiMuaratewehTimestamp', timeZone: 'Asia/Jakarta', center: { lat: -0.95, lon: 114.9 }, rangeKm: 240, intervalMinutes: 5, fallbackStep: 5, fallbackLimit: 6 }
  };
  var regionalRadarStates = {
    tanjungpinang: { active: false, layer: null, pending: null, timer: null, request: 0 },
    balikpapan: { active: false, layer: null, pending: null, timer: null, request: 0 },
    muarateweh: { active: false, layer: null, pending: null, timer: null, request: 0 }
  };
  var wofiLayer = null;
  var wofiPendingLayer = null;
  var wofiPendingTimer = null;
  var wofiDisplayedStep = null;
  var wofiEchoTopLayer = null;
  var wofiEchoTopRequest = null;
  var wofiStep = 9;
  var wofiFrameDelay = 400;
  /* CMAX biasanya dipublikasikan dalam siklus 10 menit; status server dapat
     mengganti nilai ini jika menyertakan metadata interval frame. */
  var wofiFrameIntervalMinutes = 10;
  var wofiPanelOpen = false;
  var wofiPeaksEnabled = false;
  var wofiPlaybackTimer = null;
  var wofiPlaybackPlaying = false;
  var wofiTileErrorReported = false;
  var wofiStatusTimer = null;
  var wofiPlaybackButton = null;
  var wofiFrameSlider = null;
  var wofiFrameLabel = null;
  var imageRadarPlayers = {
    yogya: { index: 9, layer: null, pending: null, timer: null, token: 0, frameMode: false, playing: false },
    soetta: { index: 9, layer: null, pending: null, timer: null, token: 0, frameMode: false, playing: false }
  };

  function flyToRadarProvince(province) {
    var centers = {
      jatim: { center: [-7.75, 112.5], zoom: 7 },
      jateng: { center: [-7.25, 110.15], zoom: 7.5 },
      diy: { center: [-7.85, 110.4], zoom: 8.5 },
      banten: { center: [-6.45, 106.25], zoom: 8 },
      indonesia: { center: [-2.5, 118], zoom: 4.2 },
      iskandar: { center: [ISKANDAR_RADAR_CENTER.lat, ISKANDAR_RADAR_CENTER.lon], zoom: 7.5 },
      tanjungpinang: { center: [0.92, 104.53], zoom: 7.5 },
      balikpapan: { center: [-1.27, 116.83], zoom: 7.5 },
      muarateweh: { center: [-0.95, 114.9], zoom: 7.5 }
    };
    var target = centers[province];
    if (target) map.flyTo(target.center, target.zoom, { duration: 0.9 });
  }

  var radarSheetCenterTimer = null;
  function recenterRadarAfterSheet(province) {
    if (radarSheetCenterTimer) window.clearTimeout(radarSheetCenterTimer);
    // Sheet mengubah ukuran map melalui transisi CSS. Hitung ulang ukuran
    // Leaflet setelah transisi, lalu pusatkan radar pada area map yang tersisa.
    radarSheetCenterTimer = window.setTimeout(function () {
      radarSheetCenterTimer = null;
      if (typeof map.invalidateSize === 'function') map.invalidateSize({ pan: false });
      var bounds = province === 'jateng' ? ahmadyaniCmaxBounds()
        : province === 'diy' ? yogyaRadarBounds()
        : province === 'banten' ? soettaRadarBounds()
        : province === 'indonesia' ? L.latLngBounds([[-11, 94], [6, 142]])
        : province === 'iskandar' ? iskandarRadarBounds()
        : regionalRadarConfigs[province] ? regionalRadarBounds(province)
        : juandaRadarBounds();
      map.fitBounds(bounds, { padding: [20, 20], animate: true, duration: 0.7 });
    }, 360);
  }

  function ahmadyaniCmaxBounds() {
    var latDelta = AHMADYANI_RADAR_RANGE_KM / 111.32;
    var lonDelta = AHMADYANI_RADAR_RANGE_KM / (111.32 * Math.cos(AHMADYANI_RADAR_CENTER.lat * Math.PI / 180));
    return L.latLngBounds(
      [AHMADYANI_RADAR_CENTER.lat - latDelta, AHMADYANI_RADAR_CENTER.lon - lonDelta],
      [AHMADYANI_RADAR_CENTER.lat + latDelta, AHMADYANI_RADAR_CENTER.lon + lonDelta]
    );
  }

  function juandaRadarBounds() {
    var center = { lat: -7.38, lon: 112.78 };
    var rangeKm = 240;
    var latDelta = rangeKm / 111.32;
    var lonDelta = rangeKm / (111.32 * Math.cos(center.lat * Math.PI / 180));
    return L.latLngBounds(
      [center.lat - latDelta, center.lon - lonDelta],
      [center.lat + latDelta, center.lon + lonDelta]
    );
  }

  function yogyaRadarBounds() {
    var latDelta = YOGYA_RADAR_RANGE_KM / 111.32;
    var lonDelta = YOGYA_RADAR_RANGE_KM / (111.32 * Math.cos(YOGYA_RADAR_CENTER.lat * Math.PI / 180));
    return L.latLngBounds(
      [YOGYA_RADAR_CENTER.lat - latDelta, YOGYA_RADAR_CENTER.lon - lonDelta],
      [YOGYA_RADAR_CENTER.lat + latDelta, YOGYA_RADAR_CENTER.lon + lonDelta]
    );
  }

  function soettaRadarBounds() {
    var latDelta = SOETTA_RADAR_RANGE_KM / 111.32;
    var lonDelta = SOETTA_RADAR_RANGE_KM / (111.32 * Math.cos(SOETTA_RADAR_CENTER.lat * Math.PI / 180));
    return L.latLngBounds(
      [SOETTA_RADAR_CENTER.lat - latDelta, SOETTA_RADAR_CENTER.lon - lonDelta],
      [SOETTA_RADAR_CENTER.lat + latDelta, SOETTA_RADAR_CENTER.lon + lonDelta]
    );
  }

  function iskandarRadarBounds() {
    var latDelta = ISKANDAR_RADAR_RANGE_KM / 111.32;
    var lonDelta = ISKANDAR_RADAR_RANGE_KM / (111.32 * Math.cos(ISKANDAR_RADAR_CENTER.lat * Math.PI / 180));
    return L.latLngBounds(
      [ISKANDAR_RADAR_CENTER.lat - latDelta, ISKANDAR_RADAR_CENTER.lon - lonDelta],
      [ISKANDAR_RADAR_CENTER.lat + latDelta, ISKANDAR_RADAR_CENTER.lon + lonDelta]
    );
  }

  function wofiRadarStatusText(message, isError) {
    return isError ? 'Gagal' : (message ? 'Aktif' : '');
  }

  function setIskandarRadarStatus(message, isError) {
    var status = document.getElementById('wofiIskandarUpdateStatus');
    if (!status) return;
    status.textContent = wofiRadarStatusText(message, isError);
    status.parentElement.classList.toggle('is-error', !!isError);
  }

  function setRadarDisplayTime(elementId, timestamp, timeZone, timeZoneLabel) {
    var display = document.getElementById(elementId);
    if (!display) return;
    var parts = new Intl.DateTimeFormat('id-ID', {
      weekday: 'long', day: '2-digit', month: 'long', year: 'numeric',
      hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: timeZone
    }).formatToParts(new Date(timestamp)).reduce(function (result, part) {
      if (part.type !== 'literal') result[part.type] = part.value;
      return result;
    }, {});
    display.replaceChildren();
    var date = document.createElement('span');
    date.className = 'wofi-update-date';
    date.textContent = parts.weekday + ' ' + parts.day + ' ' + parts.month + ' ' + parts.year;
    var time = document.createElement('span');
    time.className = 'wofi-update-clock';
    time.textContent = parts.hour + ':' + parts.minute + ' ' + timeZoneLabel;
    display.appendChild(date);
    display.appendChild(time);
  }

  function hideOtherRadarPanels() {
    var juandaData = document.getElementById('wofiJuandaDataSection');
    if (juandaData) juandaData.hidden = true;
    ['wofiJuandaAnimationSection', 'wofiYogyaAnimationSection', 'wofiSoettaAnimationSection'].forEach(function (id) {
      var section = document.getElementById(id);
      if (section) section.hidden = true;
    });
  }

  function refreshIskandarRadar() {
    if (!iskandarSourceActive) return;
    if (iskandarRadarPendingLayer && map.hasLayer(iskandarRadarPendingLayer)) map.removeLayer(iskandarRadarPendingLayer);
    setIskandarRadarStatus('Memuat citra...', false);
    var url = ISKANDAR_RADAR_URL + '?_nocache=' + Date.now();
    var pending = L.imageOverlay(bmkgRadarImageUrl(url), iskandarRadarBounds(), { opacity: 0.82, interactive: false });
    iskandarRadarPendingLayer = pending;
    pending.once('load', function () {
      if (!iskandarSourceActive || iskandarRadarPendingLayer !== pending) return;
      clearRadarFallback();
      setRadarSourceLabel('BMKG Iskandar');
      var previous = iskandarRadarLayer;
      iskandarRadarLayer = pending;
      iskandarRadarPendingLayer = null;
      if (previous && map.hasLayer(previous)) map.removeLayer(previous);
      setIskandarRadarStatus('Aktif', false);
      setRadarDisplayTime('wofiIskandarTimestamp', Date.now(), 'Asia/Jakarta', 'WIB');
    });
    pending.once('error', function () {
      if (iskandarRadarPendingLayer !== pending) return;
      iskandarRadarPendingLayer = null;
      if (map.hasLayer(pending)) map.removeLayer(pending);
      showRadarFallback(setIskandarRadarStatus);
    });
    pending.addTo(map);
  }

  function setIskandarSource(active) {
    iskandarSourceActive = !!active;
    var toggle = document.getElementById('wofiIskandarSourceToggle');
    var section = document.getElementById('wofiIskandarDataSection');
    if (toggle) toggle.checked = iskandarSourceActive;
    if (section) section.hidden = !iskandarSourceActive;
    if (iskandarRadarRefreshTimer) window.clearInterval(iskandarRadarRefreshTimer);
    iskandarRadarRefreshTimer = null;
    if (iskandarSourceActive) {
      Object.keys(regionalRadarStates).forEach(function (name) { setRegionalRadarSource(name, false); });
      setSoettaSource(false, true);
      setYogyaSource(false, true);
      setAhmadyaniSource(false, true);
      hideOtherRadarPanels();
      var juandaToggle = document.getElementById('wofiRadarToggle');
      if (juandaToggle) juandaToggle.checked = false;
      setWofiRadar(false);
      var sourceLabel = document.querySelector('.wofi-control-source');
      if (sourceLabel) sourceLabel.textContent = 'BMKG Iskandar';
      flyToRadarProvince('iskandar');
      recenterRadarAfterSheet('iskandar');
      refreshIskandarRadar();
      iskandarRadarRefreshTimer = window.setInterval(refreshIskandarRadar, 300000);
    } else {
      if (iskandarRadarPendingLayer && map.hasLayer(iskandarRadarPendingLayer)) map.removeLayer(iskandarRadarPendingLayer);
      if (iskandarRadarLayer && map.hasLayer(iskandarRadarLayer)) map.removeLayer(iskandarRadarLayer);
      iskandarRadarPendingLayer = iskandarRadarLayer = null;
    }
  }

  function regionalRadarBounds(name) {
    var config = regionalRadarConfigs[name];
    var latDelta = config.rangeKm / 111.32;
    var lonDelta = config.rangeKm / (111.32 * Math.cos(config.center.lat * Math.PI / 180));
    return L.latLngBounds(
      [config.center.lat - latDelta, config.center.lon - lonDelta],
      [config.center.lat + latDelta, config.center.lon + lonDelta]
    );
  }

  function regionalRadarFrameUrl(name, frameTime) {
    var config = regionalRadarConfigs[name];
    function pad(value) { return String(value).padStart(2, '0'); }
    var date = frameTime.getUTCFullYear() + pad(frameTime.getUTCMonth() + 1) + pad(frameTime.getUTCDate());
    var hm = pad(frameTime.getUTCHours()) + pad(frameTime.getUTCMinutes());
    if (name === 'tanjungpinang') {
      return 'https://stamet-tanjungpinang.bmkg.go.id/cache/radar/BTH/CMAX/' + date + '/BTH-' + date + '-' + hm + '.png?_=' + Date.now();
    }
    if (name === 'balikpapan') {
      var path = '/radar-frame/Balikpapan/CMAX/BAL-' + date + '-' + hm + '.png';
      return 'https://stamet-samarinda.bmkg.go.id/api/radar/image?path=' + encodeURIComponent(path) + '&_=' + Date.now();
    }
    return 'https://kalteng.bmkg.go.id/apps/api-center/v1/radar/image/data/raster/Muarateweh/CMAX/MTW-' + date + '-' + hm + '.png?_=' + Date.now();
  }

  function setRegionalRadarStatus(name, message, isError) {
    var status = document.getElementById(regionalRadarConfigs[name].statusId);
    if (!status) return;
    status.textContent = wofiRadarStatusText(message, isError);
    status.parentElement.classList.toggle('is-error', !!isError);
  }

  function loadRegionalRadarFrame(name, frameTime, fallbackIndex, requestId) {
    var config = regionalRadarConfigs[name];
    var state = regionalRadarStates[name];
    if (!state.active || requestId !== state.request) return;
    if (state.pending && map.hasLayer(state.pending)) map.removeLayer(state.pending);
    var pending = L.imageOverlay(bmkgRadarImageUrl(regionalRadarFrameUrl(name, frameTime)), regionalRadarBounds(name), { opacity: 0.82, interactive: false });
    state.pending = pending;
    pending.once('load', function () {
      if (!state.active || state.request !== requestId || state.pending !== pending) return;
      clearRadarFallback();
      setRadarSourceLabel(config.label);
      var previous = state.layer;
      state.layer = pending;
      state.pending = null;
      if (previous && map.hasLayer(previous)) map.removeLayer(previous);
      setRegionalRadarStatus(name, 'Aktif', false);
      setRadarDisplayTime(config.timestampId, frameTime.getTime(), config.timeZone, config.timeZone === 'Asia/Makassar' ? 'WITA' : 'WIB');
    });
    pending.once('error', function () {
      if (!state.active || state.request !== requestId || state.pending !== pending) return;
      state.pending = null;
      if (map.hasLayer(pending)) map.removeLayer(pending);
      if (fallbackIndex < config.fallbackLimit) {
        var previousFrame = new Date(frameTime.getTime() - config.fallbackStep * 60000);
        loadRegionalRadarFrame(name, previousFrame, fallbackIndex + 1, requestId);
      } else {
        showRadarFallback(function (message, isError) { setRegionalRadarStatus(name, message, isError); });
      }
    });
    pending.addTo(map);
  }

  function refreshRegionalRadar(name) {
    var state = regionalRadarStates[name];
    var config = regionalRadarConfigs[name];
    if (!state.active) return;
    var frameTime = new Date();
    frameTime.setUTCSeconds(0, 0);
    frameTime.setUTCMinutes(Math.floor(frameTime.getUTCMinutes() / config.intervalMinutes) * config.intervalMinutes);
    var requestId = ++state.request;
    setRegionalRadarStatus(name, 'Mencari citra terbaru...', false);
    loadRegionalRadarFrame(name, frameTime, 0, requestId);
  }

  function setRegionalRadarSource(name, active) {
    var state = regionalRadarStates[name];
    var config = regionalRadarConfigs[name];
    state.active = !!active;
    var toggle = document.getElementById(config.toggleId);
    var section = document.getElementById(config.sectionId);
    if (toggle) toggle.checked = state.active;
    if (section) section.hidden = !state.active;
    if (state.timer) window.clearInterval(state.timer);
    state.timer = null;
    if (state.active) {
      setIskandarSource(false);
      setSoettaSource(false, true);
      setYogyaSource(false, true);
      setAhmadyaniSource(false, true);
      hideOtherRadarPanels();
      Object.keys(regionalRadarStates).forEach(function (otherName) {
        if (otherName !== name) setRegionalRadarSource(otherName, false);
      });
      var juandaToggle = document.getElementById('wofiRadarToggle');
      if (juandaToggle) juandaToggle.checked = false;
      setWofiRadar(false);
      var sourceLabel = document.querySelector('.wofi-control-source');
      if (sourceLabel) sourceLabel.textContent = config.label;
      flyToRadarProvince(name);
      recenterRadarAfterSheet(name);
      refreshRegionalRadar(name);
      state.timer = window.setInterval(function () { refreshRegionalRadar(name); }, 300000);
    } else {
      state.request += 1;
      if (state.pending && map.hasLayer(state.pending)) map.removeLayer(state.pending);
      if (state.layer && map.hasLayer(state.layer)) map.removeLayer(state.layer);
      state.pending = state.layer = null;
    }
  }

  function ahmadyaniResolveCmaxUrl(path) {
    if (!path) return AHMADYANI_CMAX_FALLBACK;
    var url = new URL(path, AHMADYANI_ORIGIN);
    if (ahmadyaniData && ahmadyaniData.raw_timestamp) url.searchParams.set('v', String(ahmadyaniData.raw_timestamp));
    return url.href;
  }

  function renderAhmadyaniLayers() {
    if (!ahmadyaniSourceActive) {
      if (ahmadyaniCmaxLayer && map.hasLayer(ahmadyaniCmaxLayer)) map.removeLayer(ahmadyaniCmaxLayer);
      if (ahmadyaniPendingCmaxLayer && map.hasLayer(ahmadyaniPendingCmaxLayer)) map.removeLayer(ahmadyaniPendingCmaxLayer);
      ahmadyaniCmaxLayer = ahmadyaniPendingCmaxLayer = null;
      return;
    }
    var url = ahmadyaniResolveCmaxUrl(ahmadyaniData && ahmadyaniData.cmax);
    if (url === ahmadyaniCmaxUrl && ahmadyaniCmaxLayer && map.hasLayer(ahmadyaniCmaxLayer)) return;
    if (ahmadyaniPendingCmaxLayer && map.hasLayer(ahmadyaniPendingCmaxLayer)) map.removeLayer(ahmadyaniPendingCmaxLayer);
    var previous = ahmadyaniCmaxLayer;
    var next = L.imageOverlay(bmkgRadarImageUrl(url), ahmadyaniCmaxBounds(), {
      opacity: previous ? 0 : .78,
      interactive: true,
      alt: 'Citra reflektivitas radar CMAX BMKG Ahmad Yani'
    });
    ahmadyaniPendingCmaxLayer = next;
    next.once('load', function () {
      if (!ahmadyaniSourceActive || ahmadyaniPendingCmaxLayer !== next) return;
      clearRadarFallback();
      setRadarSourceLabel('BMKG Ahmad Yani');
      ahmadyaniPendingCmaxLayer = null;
      ahmadyaniCmaxLayer = next;
      ahmadyaniCmaxUrl = url;
      next.setOpacity(.78);
      if (previous && map.hasLayer(previous)) map.removeLayer(previous);
      setAhmadyaniStatus('Dicek otomatis tiap menit', false);
    });
    next.on('error', function () {
      if (ahmadyaniPendingCmaxLayer === next) {
        showRadarFallback(setAhmadyaniStatus);
      }
    });
    next.on('click', function (event) {
      var popup = document.createElement('div');
      popup.className = 'agol-popup';
      var title = document.createElement('strong');
      title.textContent = 'Reflektivitas CMAX · Ahmad Yani';
      popup.appendChild(title);
      var fields = document.createElement('div');
      fields.className = 'agol-popup-fields';
      [['Waktu data (WIB)', ahmadyaniData && ahmadyaniData.tanggal || 'Tidak tersedia'],
        ['Lintang', event.latlng.lat.toFixed(4) + '°'], ['Bujur', event.latlng.lng.toFixed(4) + '°']].forEach(function (item) {
        var row = document.createElement('div'); row.className = 'agol-popup-field';
        var label = document.createElement('span'); label.className = 'agol-popup-field-label'; label.textContent = item[0];
        var value = document.createElement('span'); value.className = 'agol-popup-field-value'; value.textContent = item[1];
        row.appendChild(label); row.appendChild(value); fields.appendChild(row);
      });
      popup.appendChild(fields);
      var note = document.createElement('small'); note.textContent = 'Sumber: BMKG Stasiun Meteorologi Ahmad Yani'; popup.appendChild(note);
      L.popup({ maxWidth: 320 }).setLatLng(event.latlng).setContent(popup).openOn(map);
    });
    next.addTo(map);
  }

  function setAhmadyaniStatus(message, isError) {
    var status = document.getElementById('wofiAhmadyaniUpdateStatus');
    if (!status) return;
    status.textContent = wofiRadarStatusText(message, isError);
    status.parentElement.classList.toggle('is-error', !!isError);
  }

  function updateAhmadyaniSummary(data) {
    var timestamp = document.getElementById('wofiAhmadyaniTimestamp');
    var counts = document.getElementById('wofiAhmadyaniCounts');
    if (timestamp) {
      var parsed = wofiParseVersion(data.tanggal) || wofiParseVersion(data.raw_timestamp);
      var parts = parsed && wofiTimestampParts(parsed.version);
      renderWofiTimestamp(timestamp, parts);
    }
    if (counts) counts.textContent = 'Reflektivitas CMAX';
  }

  function refreshAhmadyaniData() {
    if (!ahmadyaniSourceActive || ahmadyaniRefreshRequest) return ahmadyaniRefreshRequest;
    var url = AHMADYANI_DATA_URL + '?v=' + Date.now();
    var requestController = new AbortController();
    ahmadyaniRefreshRequest = requestController;
    setAhmadyaniStatus('Memeriksa data...', false);
    function request(requestUrl) {
      return fetch(requestUrl, { cache: 'no-store', signal: requestController.signal }).then(function (response) {
        if (!response.ok) throw new Error('HTTP ' + response.status);
        return response.json();
      });
    }
    var refreshPromise = request(url).catch(function () {
      return request(WOFI_STATUS_PROXY + encodeURIComponent(url));
    }).then(function (data) {
      if (!data || typeof data.cmax !== 'string') throw new Error('URL citra CMAX tidak ditemukan');
      ahmadyaniData = data;
      updateAhmadyaniSummary(data);
      renderAhmadyaniLayers();
      setAhmadyaniStatus('Dicek otomatis tiap menit', false);
    }).catch(function (error) {
      if (error && error.name === 'AbortError') return;
      setAhmadyaniStatus('Pembaruan belum tersambung', true);
    }).then(function () { if (ahmadyaniRefreshRequest === requestController) ahmadyaniRefreshRequest = null; });
    return refreshPromise;
  }

  function setAhmadyaniSource(active, preserveOtherRadar) {
    active = !!active;
    if (ahmadyaniSourceActive === active) return;
    if (active) {
      setIskandarSource(false);
      Object.keys(regionalRadarStates).forEach(function (name) { setRegionalRadarSource(name, false); });
      setSoettaSource(false, true);
      setYogyaSource(false, true);
    }
    ahmadyaniSourceActive = active;
    var sourceToggle = document.getElementById('wofiAhmadyaniSourceToggle');
    var sourceLabel = document.querySelector('.wofi-control-source');
    var radarToggle = document.getElementById('wofiRadarToggle');
    var peaksToggle = document.getElementById('wofiPeaksToggle');
    var juandaData = document.getElementById('wofiJuandaDataSection');
    var juandaAnimation = document.getElementById('wofiJuandaAnimationSection');
    var ahmadyaniDataSection = document.getElementById('wofiAhmadyaniDataSection');
    if (sourceToggle) sourceToggle.checked = active;
    if (sourceLabel) sourceLabel.textContent = active ? 'BMKG Ahmad Yani' : 'BMKG';
    if (juandaData) juandaData.hidden = active;
    if (juandaAnimation) juandaAnimation.hidden = active;
    if (ahmadyaniDataSection) ahmadyaniDataSection.hidden = !active;
    if (active) {
      if (radarToggle) radarToggle.checked = false;
      if (peaksToggle) peaksToggle.checked = false;
      setWofiPlayback(false);
      setWofiPeaks(false);
      setWofiRadar(false);
      recenterRadarAfterSheet('jateng');
      renderAhmadyaniLayers();
      refreshAhmadyaniData();
      if (ahmadyaniRefreshTimer) window.clearInterval(ahmadyaniRefreshTimer);
      ahmadyaniRefreshTimer = window.setInterval(refreshAhmadyaniData, 60000);
    } else {
      if (ahmadyaniRefreshTimer) window.clearInterval(ahmadyaniRefreshTimer);
      ahmadyaniRefreshTimer = null;
      if (ahmadyaniRefreshRequest) { ahmadyaniRefreshRequest.abort(); ahmadyaniRefreshRequest = null; }
      if (ahmadyaniCmaxLayer && map.hasLayer(ahmadyaniCmaxLayer)) map.removeLayer(ahmadyaniCmaxLayer);
      if (ahmadyaniPendingCmaxLayer && map.hasLayer(ahmadyaniPendingCmaxLayer)) map.removeLayer(ahmadyaniPendingCmaxLayer);
      ahmadyaniCmaxLayer = ahmadyaniPendingCmaxLayer = null;
      ahmadyaniCmaxUrl = '';
      if (!preserveOtherRadar) {
        if (radarToggle) radarToggle.checked = true;
        var yogyaDataSection = document.getElementById('wofiYogyaDataSection');
        var juandaDataSection = document.getElementById('wofiJuandaDataSection');
        if (yogyaDataSection) yogyaDataSection.hidden = true;
        if (juandaDataSection) juandaDataSection.hidden = false;
        setWofiRadar(true);
      }
    }
  }

  function setYogyaStatus(message, isError) {
    var status = document.getElementById('wofiYogyaUpdateStatus');
    if (!status) return;
    status.textContent = wofiRadarStatusText(message, isError);
    status.parentElement.classList.toggle('is-error', !!isError);
  }

  function refreshYogyaRadar() {
    if (!yogyaSourceActive) return;
    if (imageRadarPlayers.yogya.frameMode) return;
    setYogyaStatus('Mencari citra terbaru...', false);
    setImageRadarPlayerFrame('yogya', 9, false);
  }

  function setYogyaSource(active, preserveOtherRadar) {
    active = !!active;
    if (yogyaSourceActive === active) return;
    if (active) {
      setIskandarSource(false);
      Object.keys(regionalRadarStates).forEach(function (name) { setRegionalRadarSource(name, false); });
      setSoettaSource(false, true);
      setAhmadyaniSource(false, true);
    }
    yogyaSourceActive = active;
    var sourceToggle = document.getElementById('wofiYogyaSourceToggle');
    var soettaToggle = document.getElementById('wofiSoettaSourceToggle');
    var ahmadToggle = document.getElementById('wofiAhmadyaniSourceToggle');
    var sourceLabel = document.querySelector('.wofi-control-source');
    var radarToggle = document.getElementById('wofiRadarToggle');
    var peaksToggle = document.getElementById('wofiPeaksToggle');
    var juandaDataSection = document.getElementById('wofiJuandaDataSection');
    var juandaAnimation = document.getElementById('wofiJuandaAnimationSection');
    var ahmadDataSection = document.getElementById('wofiAhmadyaniDataSection');
    var yogyaDataSection = document.getElementById('wofiYogyaDataSection');
    var yogyaAnimation = document.getElementById('wofiYogyaAnimationSection');
    if (sourceToggle) sourceToggle.checked = active;
    if (ahmadToggle) ahmadToggle.checked = false;
    if (soettaToggle) soettaToggle.checked = false;
    if (sourceLabel && active) sourceLabel.textContent = 'BMKG Yogyakarta';
    if (juandaDataSection) juandaDataSection.hidden = active;
    if (juandaAnimation) juandaAnimation.hidden = active;
    if (ahmadDataSection) ahmadDataSection.hidden = !ahmadyaniSourceActive;
    if (yogyaDataSection) yogyaDataSection.hidden = !active;
    if (yogyaAnimation) yogyaAnimation.hidden = !active;
    if (active) {
      if (radarToggle) radarToggle.checked = false;
      if (peaksToggle) peaksToggle.checked = false;
      setWofiPlayback(false);
      setWofiPeaks(false);
      setWofiRadar(false);
      recenterRadarAfterSheet('diy');
      imageRadarPlayers.yogya.frameMode = false;
      imageRadarPlayers.yogya.index = 9;
      refreshYogyaRadar();
      if (yogyaRefreshTimer) window.clearInterval(yogyaRefreshTimer);
      yogyaRefreshTimer = window.setInterval(refreshYogyaRadar, 60000);
    } else {
      if (yogyaRefreshTimer) window.clearInterval(yogyaRefreshTimer);
      yogyaRefreshTimer = null;
      yogyaRequestToken += 1;
      stopImageRadarPlayer('yogya');
      if (sourceLabel) sourceLabel.textContent = ahmadyaniSourceActive ? 'BMKG Ahmad Yani' : 'BMKG';
      if (!preserveOtherRadar && !ahmadyaniSourceActive) {
        if (radarToggle) radarToggle.checked = true;
        if (juandaDataSection) juandaDataSection.hidden = false;
        if (juandaAnimation) juandaAnimation.hidden = false;
        setWofiRadar(true);
      }
    }
  }

  function setSoettaStatus(message, isError) {
    var status = document.getElementById('wofiSoettaUpdateStatus');
    if (!status) return;
    status.textContent = wofiRadarStatusText(message, isError);
    status.parentElement.classList.toggle('is-error', !!isError);
  }

  function renderSoettaRadar() {
    if (!soettaSourceActive) {
      stopImageRadarPlayer('soetta');
      return;
    }
    var latest = imageRadarFrameSpec('soetta', 9);
    renderWofiTimestamp(document.getElementById('wofiSoettaTimestamp'), latest && latest.parts);
    setImageRadarPlayerFrame('soetta', imageRadarPlayers.soetta.index, false);
  }

  function setSoettaSource(active, preserveOtherRadar) {
    active = !!active;
    if (soettaSourceActive === active) return;
    if (active) {
      setIskandarSource(false);
      Object.keys(regionalRadarStates).forEach(function (name) { setRegionalRadarSource(name, false); });
      setYogyaSource(false, true);
      setAhmadyaniSource(false, true);
    }
    soettaSourceActive = active;
    var sourceToggle = document.getElementById('wofiSoettaSourceToggle');
    var sourceLabel = document.querySelector('.wofi-control-source');
    var radarToggle = document.getElementById('wofiRadarToggle');
    var peaksToggle = document.getElementById('wofiPeaksToggle');
    var juandaDataSection = document.getElementById('wofiJuandaDataSection');
    var juandaAnimation = document.getElementById('wofiJuandaAnimationSection');
    var ahmadDataSection = document.getElementById('wofiAhmadyaniDataSection');
    var yogyaDataSection = document.getElementById('wofiYogyaDataSection');
    var soettaDataSection = document.getElementById('wofiSoettaDataSection');
    var soettaAnimation = document.getElementById('wofiSoettaAnimationSection');
    if (sourceToggle) sourceToggle.checked = active;
    if (sourceLabel && active) sourceLabel.textContent = 'BMKG Soekarno-Hatta';
    if (juandaDataSection) juandaDataSection.hidden = active;
    if (juandaAnimation) juandaAnimation.hidden = active;
    if (ahmadDataSection) ahmadDataSection.hidden = !ahmadyaniSourceActive;
    if (yogyaDataSection) yogyaDataSection.hidden = !yogyaSourceActive;
    if (soettaDataSection) soettaDataSection.hidden = !active;
    if (soettaAnimation) soettaAnimation.hidden = !active;
    if (active) {
      if (radarToggle) radarToggle.checked = false;
      if (peaksToggle) peaksToggle.checked = false;
      setWofiPlayback(false);
      setWofiPeaks(false);
      setWofiRadar(false);
      recenterRadarAfterSheet('banten');
      imageRadarPlayers.soetta.frameMode = false;
      imageRadarPlayers.soetta.index = 9;
      setImageRadarPlayerPlaying('soetta', false);
      renderSoettaRadar();
    } else {
      renderSoettaRadar();
      if (sourceLabel) sourceLabel.textContent = ahmadyaniSourceActive ? 'BMKG Ahmad Yani' : yogyaSourceActive ? 'BMKG Yogyakarta' : 'BMKG';
      if (!preserveOtherRadar && !ahmadyaniSourceActive && !yogyaSourceActive) {
        if (radarToggle) radarToggle.checked = true;
        if (juandaDataSection) juandaDataSection.hidden = false;
        if (juandaAnimation) juandaAnimation.hidden = false;
        setWofiRadar(true);
      }
    }
  }

  function wofiTimestampParts(version) {
    var match = String(version || '').match(/(\d{4})-(\d{2})-(\d{2})-(\d{2})(\d{2})(\d{2})/);
    if (!match) return null;
    var date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]), Number(match[4]), Number(match[5]), Number(match[6])));
    if (!isFinite(date.getTime())) return null;
    var formatter = new Intl.DateTimeFormat('id-ID', {
      weekday: 'long', day: '2-digit', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit',
      hourCycle: 'h23', timeZone: 'Asia/Jakarta'
    });
    var parts = formatter.formatToParts(date).reduce(function (result, part) {
      if (part.type !== 'literal') result[part.type] = part.value;
      return result;
    }, {});
    return {
      date: parts.weekday + ' ' + parts.day + ' ' + parts.month + ' ' + parts.year,
      time: parts.hour + ':' + parts.minute + ' WIB'
    };
  }

  function renderWofiTimestamp(display, parts) {
    if (!display) return;
    display.replaceChildren();
    if (!parts) {
      display.textContent = 'Waktu data tidak tersedia';
      return;
    }
    var date = document.createElement('span');
    date.className = 'wofi-update-date';
    date.textContent = parts.date;
    var time = document.createElement('span');
    time.className = 'wofi-update-clock';
    time.textContent = parts.time;
    display.appendChild(date);
    display.appendChild(time);
  }

  function imageRadarPlayerConfig(name) {
    return name === 'yogya' ? {
      active: function () { return yogyaSourceActive; },
      center: YOGYA_RADAR_CENTER,
      bounds: yogyaRadarBounds(),
      intervalMinutes: YOGYA_RADAR_FRAME_MINUTES,
      timestampId: 'wofiYogyaFrameTimestamp',
      dataTimestampId: 'wofiYogyaTimestamp',
      sliderId: 'wofiYogyaFrameSlider',
      labelId: 'wofiYogyaFrameLabel',
      status: setYogyaStatus,
      title: 'Radar CMAX · Yogyakarta',
      source: 'BMKG Stasiun Meteorologi Yogyakarta',
      alt: 'Citra radar CMAX BMKG Yogyakarta'
    } : {
      active: function () { return soettaSourceActive; },
      center: SOETTA_RADAR_CENTER,
      bounds: soettaRadarBounds(),
      intervalMinutes: 6,
      timestampId: 'wofiSoettaFrameTimestamp',
      dataTimestampId: 'wofiSoettaTimestamp',
      sliderId: 'wofiSoettaFrameSlider',
      labelId: 'wofiSoettaFrameLabel',
      status: setSoettaStatus,
      title: 'Radar CMAX · Soekarno-Hatta',
      source: 'BMKG Stasiun Meteorologi Soekarno-Hatta',
      alt: 'Citra radar CMAX BMKG Soekarno-Hatta'
    };
  }

  function imageRadarFrameSpec(name, step) {
    var state = imageRadarPlayers[name];
    var config = imageRadarPlayerConfig(name);
    var frameTime;
    var url;
    if (name === 'yogya') {
      frameTime = new Date();
      frameTime.setUTCSeconds(0, 0);
      frameTime.setUTCMinutes(Math.floor(frameTime.getUTCMinutes() / config.intervalMinutes) * config.intervalMinutes);
      frameTime = new Date(frameTime.getTime() - (9 - step) * config.intervalMinutes * 60000);
      var date = frameTime.toISOString().slice(0, 10).replace(/-/g, '');
      var hm = frameTime.toISOString().slice(11, 16).replace(':', '');
      url = YOGYA_RADAR_ORIGIN + 'cache/radar/YOG/CMAX/' + date + '/YOG-' + date + '-' + hm + '.png';
    } else {
      frameTime = new Date();
      frameTime.setUTCSeconds(0, 0);
      frameTime.setUTCMinutes(Math.floor(frameTime.getUTCMinutes() / config.intervalMinutes) * config.intervalMinutes);
      frameTime = new Date(frameTime.getTime() - (10 - step) * config.intervalMinutes * 60000);
      var imageTime = new Date(frameTime.getTime() + 381000);
      function compactDate(value) { return value.getUTCFullYear() + String(value.getUTCMonth() + 1).padStart(2, '0') + String(value.getUTCDate()).padStart(2, '0'); }
      function compactTime(value) { return String(value.getUTCHours()).padStart(2, '0') + String(value.getUTCMinutes()).padStart(2, '0'); }
      function compactSeconds(value) { return compactTime(value) + String(value.getUTCSeconds()).padStart(2, '0'); }
      url = SOETTA_CMAX_ORIGIN + 'JAK-' + compactDate(frameTime) + '-' + compactTime(frameTime) + '_' + compactDate(imageTime) + '-' + compactSeconds(imageTime) + SOETTA_CMAX_IMAGE_SUFFIX;
    }
    return { url: url, time: frameTime.getTime(), parts: wofiTimestampParts(wofiCanonicalVersion(frameTime)) };
  }

  function setImageRadarPlayerFrame(name, step, userAction) {
    var state = imageRadarPlayers[name];
    if (!state) return;
    var config = imageRadarPlayerConfig(name);
    if (state.timer) window.clearTimeout(state.timer);
    state.timer = null;
    state.index = ((Number(step) % 10) + 10) % 10;
    if (userAction) state.frameMode = true;
    var slider = document.getElementById(config.sliderId);
    var label = document.getElementById(config.labelId);
    if (slider) slider.value = String(state.index);
    if (label) label.textContent = 'Frame ' + (state.index + 1) + ' / 10';
    var spec = imageRadarFrameSpec(name, state.index);
    if (!config.active()) return;
    if (!spec) {
      renderWofiTimestamp(document.getElementById(config.timestampId), null);
      renderWofiTimestamp(document.getElementById(config.dataTimestampId), null);
      config.status('Format URL frame tidak dikenali', true);
      return;
    }
    if (state.layer && state.layer._radarFrameUrl === spec.url && map.hasLayer(state.layer)) {
      renderWofiTimestamp(document.getElementById(config.timestampId), state.layer._radarFrameParts);
      renderWofiTimestamp(document.getElementById(config.dataTimestampId), state.layer._radarFrameParts);
      config.status('Aktif', false);
      if (state.playing) scheduleImageRadarPlayer(name);
      return;
    }
    state.token += 1;
    var token = state.token;
    if (state.pending && map.hasLayer(state.pending)) map.removeLayer(state.pending);
    state.pending = null;
    config.status('Memuat frame ' + (state.index + 1) + ' dari 10...', false);
    var next = L.imageOverlay(bmkgRadarImageUrl(spec.url + '?v=' + encodeURIComponent(Date.now())), config.bounds, {
      opacity: 0, interactive: true, alt: config.alt
    });
    next._radarFrameUrl = spec.url;
    state.pending = next;
    next.once('load', function () {
      if (state.pending === next) state.pending = null;
      if (token !== state.token || !config.active()) { if (map.hasLayer(next)) map.removeLayer(next); return; }
      clearRadarFallback();
      setRadarSourceLabel(name === 'yogya' ? 'BMKG Yogyakarta' : 'BMKG Soekarno-Hatta');
      var previous = state.layer;
      state.layer = next;
      next._radarFrameParts = spec.parts;
      next.setOpacity(.78);
      if (previous && map.hasLayer(previous)) map.removeLayer(previous);
      renderWofiTimestamp(document.getElementById(config.timestampId), spec.parts);
      renderWofiTimestamp(document.getElementById(config.dataTimestampId), spec.parts);
      config.status('Aktif', false);
      if (state.playing) scheduleImageRadarPlayer(name);
    });
    next.once('error', function () {
      if (state.pending === next) state.pending = null;
      if (map.hasLayer(next)) map.removeLayer(next);
      if (token !== state.token || !config.active()) return;
      // Arsip radar Yogyakarta tidak selalu memiliki citra tepat pada setiap
      // kelipatan 10 menit. Saat satu frame kosong, lanjutkan ke frame lebih
      // lama yang tersedia, termasuk saat pengguna menggeser slider.
      if ((name === 'yogya' || name === 'soetta') && state.index > 0) {
        setImageRadarPlayerFrame(name, state.index - 1, false);
        return;
      }
      var shownParts = state.layer && state.layer._radarFrameParts;
      renderWofiTimestamp(document.getElementById(config.timestampId), shownParts || null);
      renderWofiTimestamp(document.getElementById(config.dataTimestampId), shownParts || null);
      showRadarFallback(config.status);
      if (state.playing) scheduleImageRadarPlayer(name);
    });
    next.on('click', function (event) {
      var popup = document.createElement('div'); popup.className = 'agol-popup';
      var title = document.createElement('strong'); title.textContent = config.title; popup.appendChild(title);
      var fields = document.createElement('div'); fields.className = 'agol-popup-fields';
      [[ 'Waktu data (WIB)', spec.parts ? spec.parts.date + ' ' + spec.parts.time : 'Tidak tersedia' ],
        [ 'Lintang', event.latlng.lat.toFixed(4) + '°' ], [ 'Bujur', event.latlng.lng.toFixed(4) + '°' ]].forEach(function (item) {
        var row = document.createElement('div'); row.className = 'agol-popup-field';
        var key = document.createElement('span'); key.className = 'agol-popup-field-label'; key.textContent = item[0];
        var value = document.createElement('span'); value.className = 'agol-popup-field-value'; value.textContent = item[1];
        row.appendChild(key); row.appendChild(value); fields.appendChild(row);
      });
      popup.appendChild(fields);
      var note = document.createElement('small'); note.textContent = 'Sumber: ' + config.source; popup.appendChild(note);
      L.popup({ maxWidth: 320 }).setLatLng(event.latlng).setContent(popup).openOn(map);
    });
    next.addTo(map);
  }

  function scheduleImageRadarPlayer(name) {
    var state = imageRadarPlayers[name];
    if (!state || !state.playing || state.timer || state.pending) return;
    var config = imageRadarPlayerConfig(name);
    if (!config.active()) return;
    state.timer = window.setTimeout(function () {
      state.timer = null;
      setImageRadarPlayerFrame(name, state.index + 1, false);
    }, wofiFrameDelay);
  }

  function setImageRadarPlayerPlaying(name, playing) {
    var state = imageRadarPlayers[name];
    if (!state) return;
    if (state.timer) window.clearTimeout(state.timer);
    state.timer = null;
    state.playing = !!playing && imageRadarPlayerConfig(name).active();
    var button = document.getElementById(name === 'yogya' ? 'wofiYogyaPlay' : 'wofiSoettaPlay');
    if (button) {
      button.textContent = state.playing ? '❚❚' : '▶';
      button.setAttribute('aria-label', state.playing ? 'Jeda animasi radar ' + (name === 'yogya' ? 'Yogyakarta' : 'Soekarno-Hatta') : 'Putar animasi radar ' + (name === 'yogya' ? 'Yogyakarta' : 'Soekarno-Hatta'));
      button.setAttribute('aria-pressed', state.playing ? 'true' : 'false');
      button.classList.toggle('is-playing', state.playing);
    }
    scheduleImageRadarPlayer(name);
  }

  function stopImageRadarPlayer(name) {
    var state = imageRadarPlayers[name];
    if (!state) return;
    if (state.timer) window.clearTimeout(state.timer);
    state.timer = null; state.playing = false; state.frameMode = false; state.token += 1;
    if (state.pending && map.hasLayer(state.pending)) map.removeLayer(state.pending);
    if (state.layer && map.hasLayer(state.layer)) map.removeLayer(state.layer);
    state.pending = null; state.layer = null;
    setImageRadarPlayerPlaying(name, false);
  }

  function updateWofiTimestamp() {
    var display = document.getElementById('wofiTimestamp');
    if (!display) return;
    var parts = wofiTimestampParts(WOFI_VERSION);
    renderWofiTimestamp(display, parts);
    display.title = 'Waktu pembaruan CMAX BMKG Juanda (WIB)';
  }

  function updateWofiFrameTimestamp() {
    var display = document.getElementById('wofiFrameTimestamp');
    if (!display) return;
    var latest = wofiParseVersion(WOFI_VERSION);
    if (!latest) { display.textContent = 'Waktu frame tidak tersedia'; return; }
    var frameTime = new Date(latest.time - (9 - wofiStep) * wofiFrameIntervalMinutes * 60000);
    var formatter = new Intl.DateTimeFormat('id-ID', {
      day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit',
      hourCycle: 'h23', timeZone: 'Asia/Jakarta'
    });
    display.textContent = 'Waktu frame: ' + formatter.format(frameTime) + ' WIB' +
      (wofiStep === 9 ? '' : ' · perkiraan');
  }

  function wofiCanonicalVersion(date) {
    function pad(value) { return String(value).padStart(2, '0'); }
    return date.getUTCFullYear() + '-' + pad(date.getUTCMonth() + 1) + '-' + pad(date.getUTCDate()) + '-' +
      pad(date.getUTCHours()) + pad(date.getUTCMinutes()) + pad(date.getUTCSeconds());
  }

  function wofiParseVersion(value) {
    if (typeof value === 'number' && isFinite(value)) {
      if (value < 1000000000 || value > 9999999999999) return null;
      var numberDate = new Date(value < 100000000000 ? value * 1000 : value);
      return isFinite(numberDate.getTime()) ? { version: wofiCanonicalVersion(numberDate), time: numberDate.getTime() } : null;
    }
    if (typeof value !== 'string') return null;
    var raw = value.trim();
    var compact = raw.match(/(?:^|\D)(\d{4})-(\d{2})-(\d{2})-(\d{2})(\d{2})(\d{2})(?:\D|$)/);
    if (compact) {
      var compactDate = new Date(Date.UTC(+compact[1], +compact[2] - 1, +compact[3], +compact[4], +compact[5], +compact[6]));
      return isFinite(compactDate.getTime()) ? { version: wofiCanonicalVersion(compactDate), time: compactDate.getTime() } : null;
    }
    if (/^\d{10,13}$/.test(raw)) {
      var epoch = Number(raw);
      var epochDate = new Date(raw.length <= 10 ? epoch * 1000 : epoch);
      return isFinite(epochDate.getTime()) ? { version: wofiCanonicalVersion(epochDate), time: epochDate.getTime() } : null;
    }
    var compactDigits = raw.match(/(?:^|\D)(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})?(?:\D|$)/);
    if (compactDigits) {
      var digitDate = new Date(Date.UTC(+compactDigits[1], +compactDigits[2] - 1, +compactDigits[3], +compactDigits[4], +compactDigits[5], +(compactDigits[6] || 0)));
      return isFinite(digitDate.getTime()) ? { version: wofiCanonicalVersion(digitDate), time: digitDate.getTime() } : null;
    }
    var iso = raw.match(/(\d{4}-\d{2}-\d{2})[T ](\d{2}):(\d{2})(?::(\d{2}))?(?:\.\d+)?\s*(Z|[+-]\d{2}:?\d{2}|WIB|WITA|WIT|UTC|GMT)?/i);
    if (iso) {
      var zone = (iso[5] || '').toUpperCase();
      var offset = zone === 'WIB' ? 7 : zone === 'WITA' ? 8 : zone === 'WIT' ? 9 : 0;
      if (/^[+-]/.test(zone)) {
        var zoneDigits = zone.match(/([+-])(\d{2}):?(\d{2})/);
        offset = zoneDigits ? (zoneDigits[1] === '+' ? 1 : -1) * (Number(zoneDigits[2]) + Number(zoneDigits[3]) / 60) : 0;
      }
      var isoParts = iso[1].split('-').map(Number);
      var isoTime = Date.UTC(isoParts[0], isoParts[1] - 1, isoParts[2], Number(iso[2]), Number(iso[3]), Number(iso[4] || 0)) - offset * 3600000;
      var isoDate = new Date(isoTime);
      return isFinite(isoDate.getTime()) ? { version: wofiCanonicalVersion(isoDate), time: isoDate.getTime() } : null;
    }
    var monthNames = { jan: 0, feb: 1, mar: 2, apr: 3, mei: 4, may: 4, jun: 5, jul: 6, agu: 7, aug: 7, sep: 8, okt: 9, oct: 9, nov: 10, des: 11, dec: 11 };
    var human = raw.match(/(?:\w+[, ]+)?(\d{1,2})\s+([a-z]{3,})\s+(\d{4})[, ]+(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(WIB|WITA|WIT|UTC|GMT)?/i);
    if (human) {
      var monthKey = human[2].slice(0, 3).toLowerCase();
      if (monthNames[monthKey] != null) {
        var humanOffset = human[7] === 'WIB' ? 7 : human[7] === 'WITA' ? 8 : human[7] === 'WIT' ? 9 : 0;
        var humanDate = new Date(Date.UTC(Number(human[3]), monthNames[monthKey], Number(human[1]), Number(human[4]), Number(human[5]), Number(human[6] || 0)) - humanOffset * 3600000);
        return isFinite(humanDate.getTime()) ? { version: wofiCanonicalVersion(humanDate), time: humanDate.getTime() } : null;
      }
    }
    var numericDate = raw.match(/(?:^|\D)(\d{1,2})[/-](\d{1,2})[/-](\d{4})[ T]+(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(WIB|WITA|WIT|UTC|GMT)?/i);
    if (numericDate) {
      var numericOffset = numericDate[7] === 'WIB' ? 7 : numericDate[7] === 'WITA' ? 8 : numericDate[7] === 'WIT' ? 9 : 0;
      var parsedNumericDate = new Date(Date.UTC(Number(numericDate[3]), Number(numericDate[2]) - 1, Number(numericDate[1]), Number(numericDate[4]), Number(numericDate[5]), Number(numericDate[6] || 0)) - numericOffset * 3600000);
      return isFinite(parsedNumericDate.getTime()) ? { version: wofiCanonicalVersion(parsedNumericDate), time: parsedNumericDate.getTime() } : null;
    }
    return null;
  }

  function wofiLatestVersion(data) {
    var candidates = [];
    function visit(value, key, depth) {
      if (depth > 6 || value == null) return;
      if (typeof value === 'string' || typeof value === 'number') {
        var parsed = wofiParseVersion(value);
        if (parsed) {
          var name = String(key || '').toLowerCase();
          // Status endpoints often expose both a product version and a separate
          // updated-at field. Prefer the actual update timestamp when both exist.
          var priority = /updated|timestamp|generated|valid|datetime|(^|[_-])date([_-]|$)|(^|[_-])time([_-]|$)/.test(name) ? 7 : /radar|cmax/.test(name) ? 6 : /version|latest|current/.test(name) ? 4 : /product/.test(name) ? 3 : 1;
          candidates.push({ parsed: parsed, priority: priority });
        } else if (typeof value === 'string' && /^[\s]*[\[{]/.test(value)) {
          try { visit(JSON.parse(value), key, depth + 1); } catch (_) {}
        }
        return;
      }
      if (typeof value === 'object' && !Array.isArray(value)) {
        Object.keys(value).forEach(function (name) {
          if (/frame.?interval|step.?minutes|interval.?minutes/i.test(name)) {
            var interval = Number(value[name]);
            if (isFinite(interval) && interval > 0 && interval <= 60) wofiFrameIntervalMinutes = interval;
          }
        });
        var datePart = value.date || value.data_date || value.updated_date;
        var timePart = value.time || value.data_time || value.updated_time;
        if (typeof datePart === 'string' && typeof timePart === 'string') {
          var normalizedTime = timePart.trim();
          var zone = /(?:Z|[+-]\d{2}:?\d{2}|WIB|WITA|WIT|UTC|GMT)$/i.test(normalizedTime) ? '' : 'Z';
          var combined = wofiParseVersion(datePart + ' ' + normalizedTime + zone);
          if (combined) candidates.push({ parsed: combined, priority: 4 });
        }
      }
      if (Array.isArray(value)) {
        value.slice(0, 100).forEach(function (item) { visit(item, key, depth + 1); });
        return;
      }
      if (typeof value === 'object') Object.keys(value).forEach(function (name) { visit(value[name], name, depth + 1); });
    }
    visit(data, '', 0);
    if (!candidates.length) return null;
    candidates.sort(function (a, b) { return b.priority - a.priority || b.parsed.time - a.parsed.time; });
    return candidates[0].parsed.version;
  }

  function setWofiUpdateStatus(message, isError) {
    var status = document.getElementById('wofiUpdateStatus');
    if (!status) return;
    status.textContent = wofiRadarStatusText(message, isError);
    status.parentElement.classList.toggle('is-error', !!isError);
  }

  function initWofiControlPanel() {
    wofiPlaybackButton = document.getElementById('wofiPlay');
    wofiFrameSlider = document.getElementById('wofiFrameSlider');
    wofiFrameLabel = document.getElementById('wofiFrameLabel');
    var panel = document.getElementById('wofiControlPanel');
    var radarToggle = document.getElementById('wofiRadarToggle');
    var peaksToggle = document.getElementById('wofiPeaksToggle');
    var ahmadyaniSourceToggle = document.getElementById('wofiAhmadyaniSourceToggle');
    var yogyaSourceToggle = document.getElementById('wofiYogyaSourceToggle');
    var soettaSourceToggle = document.getElementById('wofiSoettaSourceToggle');
    var iskandarSourceToggle = document.getElementById('wofiIskandarSourceToggle');
    var regionalSourceToggles = Object.keys(regionalRadarConfigs).reduce(function (toggles, name) {
      toggles[name] = document.getElementById(regionalRadarConfigs[name].toggleId);
      return toggles;
    }, {});
    var delayInput = document.getElementById('wofiFrameDelay');
    if (!panel || panel.dataset.initialized) return;
    updateWofiTimestamp();
    updateWofiFrameTimestamp();
    if (window.SheetDrag) {
      try {
        window.SheetDrag.register('wofi', {
          el: 'wofiControlPanel',
          openClass: 'sheet-open',
          minClass: 'sheet-minimized',
          bodyOpen: 'wofi-sheet-open',
          bodyMin: 'wofi-sheet-minimized',
          header: '.wofi-sheet-head',
          minButton: '#wofiMinimize',
          customDrag: true,
          labelMin: 'Minimalkan panel Radar',
          labelOpen: 'Buka panel Radar'
        });
      } catch (error) {
        console.error('[Radar] Gagal mendaftarkan panel sheet:', error);
      }
    }
    var wofiActions = {
      wofiMinimize: function (button) {
        if (window.SheetDrag) window.SheetDrag.toggleMinimize('wofi');
        else panel.classList.toggle('sheet-minimized');
      var minimized = panel.classList.contains('sheet-minimized');
      button.textContent = minimized ? '+' : '−';
      button.setAttribute('aria-label', minimized ? 'Buka panel Radar' : 'Minimalkan panel Radar');
      button.title = minimized ? 'Buka panel' : 'Minimalkan panel';
      },
      wofiClose: function () { toggleWofiLayer(false); },
      wofiPrevious: function () { setWofiStep(wofiStep - 1); },
      wofiPlay: function () { setWofiPlayback(!wofiPlaybackPlaying); },
      wofiNext: function () { setWofiStep(wofiStep + 1); },
      wofiYogyaPrevious: function () { setImageRadarPlayerFrame('yogya', imageRadarPlayers.yogya.index - 1, true); },
      wofiYogyaPlay: function () { setImageRadarPlayerPlaying('yogya', !imageRadarPlayers.yogya.playing); },
      wofiYogyaNext: function () { setImageRadarPlayerFrame('yogya', imageRadarPlayers.yogya.index + 1, true); },
      wofiSoettaPrevious: function () { setImageRadarPlayerFrame('soetta', imageRadarPlayers.soetta.index - 1, true); },
      wofiSoettaPlay: function () { setImageRadarPlayerPlaying('soetta', !imageRadarPlayers.soetta.playing); },
      wofiSoettaNext: function () { setImageRadarPlayerFrame('soetta', imageRadarPlayers.soetta.index + 1, true); }
    };
    /* Tangkap aksi sebelum listener capture milik map atau sheet. */
    document.addEventListener('click', function (event) {
      var target = event.target && (event.target.nodeType === 1 ? event.target : event.target.parentElement);
      var button = target && target.closest && target.closest('#wofiControlPanel button');
      if (!button || !wofiActions[button.id]) return;
      event.preventDefault();
      event.stopPropagation();
      wofiActions[button.id](button);
    }, true);

    var dragHeader = panel.querySelector('.wofi-sheet-head');
    var radarDrag = null;
    if (dragHeader) {
      dragHeader.addEventListener('pointerdown', function (event) {
        if (!window.SheetDrag || !window.SheetDrag.isMobile() || event.button !== 0) return;
        var target = event.target && (event.target.nodeType === 1 ? event.target : event.target.parentElement);
        if (target && target.closest && target.closest('button,a,input,select,textarea,label,[data-no-sheet-drag]')) return;
        if (!panel.classList.contains('sheet-open')) return;
        radarDrag = { id: event.pointerId, y: event.clientY, height: panel.getBoundingClientRect().height, moved: false };
        try { dragHeader.setPointerCapture(event.pointerId); } catch (_) {}
      });
      window.addEventListener('pointermove', function (event) {
        if (!radarDrag || radarDrag.id !== event.pointerId) return;
        var delta = event.clientY - radarDrag.y;
        if (Math.abs(delta) < 4 && !radarDrag.moved) return;
        radarDrag.moved = true;
        var height = Math.max(120, Math.min(window.innerHeight * 0.92, radarDrag.height - delta));
        panel.style.setProperty('--sheet-h', height + 'px');
        if (event.cancelable) event.preventDefault();
      }, { passive: false });
      function finishRadarDrag(event) {
        if (!radarDrag || (event && radarDrag.id !== event.pointerId)) return;
        var drag = radarDrag;
        radarDrag = null;
        if (!drag.moved) return;
        if (panel.getBoundingClientRect().height < window.innerHeight * 0.19 && window.SheetDrag) {
          window.SheetDrag.minimize('wofi');
          var minButton = document.getElementById('wofiMinimize');
          if (minButton) { minButton.textContent = '+'; minButton.setAttribute('aria-label', 'Buka panel Radar'); }
        }
        if (window.SheetDrag) window.SheetDrag.sinkronkanPeta();
      }
      window.addEventListener('pointerup', finishRadarDrag);
      window.addEventListener('pointercancel', finishRadarDrag);
    }
    if (wofiFrameSlider) wofiFrameSlider.addEventListener('input', function () { setWofiStep(Number(wofiFrameSlider.value)); });
    var yogyaFrameSlider = document.getElementById('wofiYogyaFrameSlider');
    var soettaFrameSlider = document.getElementById('wofiSoettaFrameSlider');
    if (yogyaFrameSlider) yogyaFrameSlider.addEventListener('input', function () { setImageRadarPlayerFrame('yogya', Number(yogyaFrameSlider.value), true); });
    if (soettaFrameSlider) soettaFrameSlider.addEventListener('input', function () { setImageRadarPlayerFrame('soetta', Number(soettaFrameSlider.value), true); });
    if (radarToggle) radarToggle.addEventListener('change', function () {
      if (radarToggle.checked) {
        setIskandarSource(false);
        Object.keys(regionalRadarStates).forEach(function (name) { setRegionalRadarSource(name, false); });
        setSoettaSource(false, true);
        setAhmadyaniSource(false, true);
        setYogyaSource(false, true);
        var sourceLabel = document.querySelector('.wofi-control-source');
        var juandaData = document.getElementById('wofiJuandaDataSection');
        var juandaAnimation = document.getElementById('wofiJuandaAnimationSection');
        if (sourceLabel) sourceLabel.textContent = 'BMKG Juanda';
        if (juandaData) juandaData.hidden = false;
        if (juandaAnimation) juandaAnimation.hidden = false;
      }
      setWofiRadar(radarToggle.checked);
    });
    peaksToggle.addEventListener('change', function () { setWofiPeaks(peaksToggle.checked); });
    if (ahmadyaniSourceToggle) ahmadyaniSourceToggle.addEventListener('change', function () { setAhmadyaniSource(ahmadyaniSourceToggle.checked); });
    if (yogyaSourceToggle) yogyaSourceToggle.addEventListener('change', function () { setYogyaSource(yogyaSourceToggle.checked); });
    if (soettaSourceToggle) soettaSourceToggle.addEventListener('change', function () { setSoettaSource(soettaSourceToggle.checked); });
    if (iskandarSourceToggle) iskandarSourceToggle.addEventListener('change', function () { setIskandarSource(iskandarSourceToggle.checked); });
    Object.keys(regionalSourceToggles).forEach(function (name) {
      var toggle = regionalSourceToggles[name];
      if (toggle) toggle.addEventListener('change', function () { setRegionalRadarSource(name, toggle.checked); });
    });
    var yogyaDelayInput = document.getElementById('wofiYogyaFrameDelay');
    var soettaDelayInput = document.getElementById('wofiSoettaFrameDelay');
    function updateFrameDelay(input) {
      wofiFrameDelay = Number(input.value) || 400;
      [delayInput, yogyaDelayInput, soettaDelayInput].forEach(function (select) { if (select) select.value = String(wofiFrameDelay); });
      if (wofiPlaybackTimer) window.clearTimeout(wofiPlaybackTimer);
      wofiPlaybackTimer = null;
      scheduleWofiNextFrame();
      Object.keys(imageRadarPlayers).forEach(scheduleImageRadarPlayer);
    }
    if (delayInput) delayInput.addEventListener('change', function () { updateFrameDelay(delayInput); });
    if (yogyaDelayInput) yogyaDelayInput.addEventListener('change', function () { updateFrameDelay(yogyaDelayInput); });
    if (soettaDelayInput) soettaDelayInput.addEventListener('change', function () { updateFrameDelay(soettaDelayInput); });
    if (window.L && L.DomEvent) {
      L.DomEvent.disableClickPropagation(panel);
      L.DomEvent.disableScrollPropagation(panel);
    }
    panel.dataset.initialized = 'true';
    setWofiStep(wofiStep);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initWofiControlPanel);
  else initWofiControlPanel();

  function createWofiFrameLayer(step, opacity) {
    return null;
  }

  function setWofiStep(step, forceReload) {
    if (wofiPlaybackTimer) {
      window.clearTimeout(wofiPlaybackTimer);
      wofiPlaybackTimer = null;
    }
    wofiStep = ((step % 10) + 10) % 10;
    if (wofiFrameSlider) wofiFrameSlider.value = String(wofiStep);
    if (wofiFrameLabel) wofiFrameLabel.textContent = 'Frame ' + (wofiStep + 1) + ' / 10';
    updateWofiFrameTimestamp();
    if (!wofiLayer || !map.hasLayer(wofiLayer)) return;
    if (!forceReload && wofiDisplayedStep === wofiStep && !wofiPendingLayer) {
      scheduleWofiNextFrame();
      return;
    }

    if (wofiPendingLayer) {
      map.removeLayer(wofiPendingLayer);
      wofiPendingLayer = null;
    }
    if (wofiPendingTimer) { window.clearTimeout(wofiPendingTimer); wofiPendingTimer = null; }
    var nextStep = wofiStep;
    var nextLayer = createWofiFrameLayer(nextStep, 0);
    wofiPendingLayer = nextLayer;
    function commitWofiFrame() {
      if (wofiPendingLayer !== nextLayer || !map.hasLayer(nextLayer)) return;
      if (wofiPendingTimer) { window.clearTimeout(wofiPendingTimer); wofiPendingTimer = null; }
      var previousLayer = wofiLayer;
      wofiPendingLayer = null;
      wofiLayer = nextLayer;
      wofiDisplayedStep = nextStep;
      nextLayer.setOpacity(0.75);
      if (previousLayer && map.hasLayer(previousLayer)) {
        if (typeof previousLayer.setOpacity === 'function') {
          previousLayer.setOpacity(0);
          window.setTimeout(function () {
            if (map.hasLayer(previousLayer)) map.removeLayer(previousLayer);
          }, 300);
        } else {
          map.removeLayer(previousLayer);
        }
      }
      scheduleWofiNextFrame();
    }
    nextLayer.once('load', commitWofiFrame);
    nextLayer.addTo(map);
    /* Jika sebuah frame kosong atau tile endpoint lambat, jangan biarkan
       player terkunci selamanya pada frame tersebut. */
    wofiPendingTimer = window.setTimeout(commitWofiFrame, 2200);
  }

  function scheduleWofiNextFrame() {
    if (!wofiPlaybackPlaying || wofiPlaybackTimer || wofiPendingLayer || !wofiLayer || !map.hasLayer(wofiLayer)) return;
    wofiPlaybackTimer = window.setTimeout(function () {
      wofiPlaybackTimer = null;
      setWofiStep(wofiStep + 1);
    }, wofiFrameDelay);
  }

  function setWofiPlayback(playing) {
    if (wofiPlaybackTimer) window.clearTimeout(wofiPlaybackTimer);
    wofiPlaybackTimer = null;
    wofiPlaybackPlaying = !!(playing && wofiLayer && map.hasLayer(wofiLayer));
    scheduleWofiNextFrame();
    if (wofiPlaybackButton) {
      wofiPlaybackButton.textContent = wofiPlaybackPlaying ? '\u275a\u275a' : '\u25b6';
      wofiPlaybackButton.setAttribute('aria-label', wofiPlaybackPlaying ? 'Jeda animasi radar' : 'Putar animasi radar');
      wofiPlaybackButton.setAttribute('aria-pressed', wofiPlaybackPlaying ? 'true' : 'false');
      wofiPlaybackButton.classList.toggle('is-playing', wofiPlaybackPlaying);
    }
  }

  function refreshWofiVersion() {
    return Promise.resolve();
  }

  function setWofiStatusPolling(enabled) {
    if (wofiStatusTimer) window.clearInterval(wofiStatusTimer);
    wofiStatusTimer = null;
    if (!enabled) return;
    setWofiUpdateStatus('Menunggu respons tile radar…', false);
  }

  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'visible' && wofiLayer && map.hasLayer(wofiLayer)) refreshWofiVersion();
  });

  function normalizeWofiEchoTopData(data) {
    if (data && (data.type === 'FeatureCollection' || data.type === 'Feature')) return data;
    var payload = data && (data.geojson || data.result || data.data || data.peaks || data.results) || data;
    if (payload && (payload.type === 'FeatureCollection' || payload.type === 'Feature')) return payload;
    var rows = Array.isArray(payload) ? payload : payload && (payload.features || payload.peaks || payload.results || payload.items || payload.points);
    if (!Array.isArray(rows)) return null;
    if (rows.length && (rows[0].type === 'Feature' || rows[0].geometry)) {
      return { type: 'FeatureCollection', features: rows };
    }
    var features = rows.map(function (row) {
      if (!row || typeof row !== 'object') return null;
      var coords = row.coordinates || row.coords;
      var lon = Number(row.lon != null ? row.lon : row.lng != null ? row.lng : row.longitude);
      var lat = Number(row.lat != null ? row.lat : row.latitude);
      if ((!isFinite(lat) || !isFinite(lon)) && Array.isArray(coords) && coords.length >= 2) {
        lon = Number(coords[0]); lat = Number(coords[1]);
      }
      if (!isFinite(lat) || !isFinite(lon)) return null;
      return { type: 'Feature', properties: row, geometry: { type: 'Point', coordinates: [lon, lat] } };
    }).filter(Boolean);
    return { type: 'FeatureCollection', features: features };
  }

  function wofiPeakNumber(properties, index) {
    var props = properties || {};
    var aliases = ['echo_top_km', 'etop_km', 'height_km', 'top_km', 'echo_top', 'echotop', 'height', 'value', 'max_dbz', 'dbz', 'intensity'];
    var values = Object.create(null);
    Object.keys(props).forEach(function (key) { values[key.toLowerCase().replace(/[^a-z0-9]/g, '')] = props[key]; });
    for (var i = 0; i < aliases.length; i++) {
      var value = values[aliases[i].replace(/[^a-z0-9]/g, '')];
      if (value == null || value === '') continue;
      var number = Number.parseFloat(value);
      if (isFinite(number)) return String(Math.round(number * 10) / 10);
    }
    return String(index + 1);
  }

  function wofiPeakPopup(feature, latlng) {
    var popup = document.createElement('div');
    popup.className = 'agol-popup wofi-peak-popup';
    var header = document.createElement('div');
    header.className = 'agol-popup-header agol-geo-kawasan';
    var badge = document.createElement('div');
    badge.className = 'agol-popup-badge';
    var dot = document.createElement('span');
    dot.className = 'agol-popup-badge-dot';
    dot.style.background = '#facc15';
    badge.appendChild(dot);
    badge.appendChild(document.createTextNode('Radar'));
    var title = document.createElement('div');
    title.className = 'agol-popup-title';
    title.textContent = 'Echo Top Peak';
    header.appendChild(badge);
    header.appendChild(title);
    popup.appendChild(header);

    var body = document.createElement('div');
    body.className = 'agol-popup-body';
    var fields = document.createElement('div');
    fields.className = 'agol-popup-fields';
    var properties = Object.assign({}, feature.properties || {});
    var keys = Object.keys(properties).slice(0, 20);
    if (!keys.length) {
      keys = ['latitude', 'longitude'];
      properties = { latitude: latlng.lat.toFixed(5), longitude: latlng.lng.toFixed(5) };
    }
    var labels = {
      etopkm: 'Echo Top (km)', echotopkm: 'Echo Top (km)',
      label: 'Label', tier: 'Tier', color: 'Warna',
      maxdbz: 'Reflektivitas maksimum (dBZ)',
      maxdbzheightkm: 'Ketinggian reflektivitas maksimum (km)',
      maxdbzheightm: 'Ketinggian reflektivitas maksimum (m)',
      maxdbzelangle: 'Sudut elevasi reflektivitas maksimum (°)',
      areakm2: 'Luas area (km²)', topelangle: 'Sudut elevasi puncak (°)',
      cmaxheightnexrad: 'Ketinggian CMAX NEXRAD (m)',
      cmaxheightbaron: 'Ketinggian CMAX Baron (m)',
      cmaxheightbmkg: 'Ketinggian CMAX BMKG (m)',
      volheightm: 'Ketinggian volume (m)', latitude: 'Lintang', longitude: 'Bujur'
    };
    var dataTime = wofiTimestampParts(WOFI_VERSION);
    if (dataTime) {
      keys.push('wofi_data_date', 'wofi_data_time');
      properties.wofi_data_date = dataTime.date;
      properties.wofi_data_time = dataTime.time;
      labels.wofidatadate = 'Tanggal data';
      labels.wofidatatime = 'Waktu data';
    }
    keys.forEach(function (key) {
      var value = properties[key];
      if (value == null || typeof value === 'object') {
        if (value == null) return;
        try { value = JSON.stringify(value); } catch (_) { value = String(value); }
      }
      var row = document.createElement('div');
      row.className = 'agol-popup-field';
      var label = document.createElement('span');
      label.className = 'agol-popup-field-label';
      var normalizedKey = key.toLowerCase().replace(/[^a-z0-9]/g, '');
      label.textContent = labels[normalizedKey] || key.replace(/[_-]+/g, ' ').replace(/\b\w/g, function (letter) { return letter.toUpperCase(); });
      var detail = document.createElement('span');
      detail.className = 'agol-popup-field-value';
      detail.textContent = String(value);
      row.appendChild(label);
      row.appendChild(detail);
      fields.appendChild(row);
    });
    body.appendChild(fields);
    popup.appendChild(body);
    var footer = document.createElement('div');
    footer.className = 'agol-popup-footer';
    var source = document.createElement('span');
    source.textContent = 'Sumber: BMKG Juanda · Echo Top Peaks Juanda';
    footer.appendChild(source);
    popup.appendChild(footer);
    return popup;
  }

  function loadWofiEchoTopPeaks() {
    if (wofiEchoTopRequest) wofiEchoTopRequest.abort();
    if (wofiEchoTopLayer && map.hasLayer(wofiEchoTopLayer)) map.removeLayer(wofiEchoTopLayer);
    wofiEchoTopLayer = null;
    wofiEchoTopRequest = new AbortController();
    var url = 'https://meteojuanda.id/wmts/api/echo-top-peaks?v=' + Date.now() + '&api_key=' + WOFI_API_KEY;
    fetch(url, { cache: 'no-store', signal: wofiEchoTopRequest.signal }).then(function (response) {
      if (!response.ok) throw new Error('HTTP ' + response.status);
      return response.json();
    }).then(function (data) {
      if (!wofiPeaksEnabled) return;
      var geojson = normalizeWofiEchoTopData(data);
      if (!geojson || !geojson.features || !geojson.features.length) return;
      var markerIndex = 0;
      wofiEchoTopLayer = L.geoJSON(geojson, {
        pointToLayer: function (feature, latlng) {
          var number = wofiPeakNumber(feature.properties, markerIndex++);
          var icon = L.divIcon({
            className: 'wofi-peak-marker',
            html: '<span>' + number + '</span>',
            iconSize: [30, 30],
            iconAnchor: [15, 15]
          });
          return L.marker(latlng, { icon: icon, keyboard: true, title: 'Echo Top Peak ' + number });
        },
        onEachFeature: function (feature, layer) {
          if (layer.bindPopup) layer.bindPopup(wofiPeakPopup(feature, layer.getLatLng()));
        }
      }).addTo(map);
    }).catch(function (error) {
      if (error && error.name === 'AbortError') return;
      if (typeof window.showToast === 'function') window.showToast('Layer Echo Top Peaks Juanda gagal dimuat.', 'error');
    });
  }

  function showWofiLegend() {
    if (typeof addUnifiedLegend !== 'function') return;
    var el = L.DomUtil.create('div', 'omi-legend leaflet-bar');
    var title = L.DomUtil.create('div', 'omi-legend-title', el);
    title.textContent = 'Reflektivitas Radar';
    var bar = L.DomUtil.create('div', 'himawari-legend-bar', el);
    bar.style.background = 'linear-gradient(90deg,#00ecec 0%,#00a0f6 16%,#0000f6 28%,#00c800 42%,#ffff00 58%,#ff9000 72%,#ff0000 84%,#d60000 92%,#ff00ff 100%)';
    bar.style.height = '14px';
    bar.style.borderRadius = '3px';
    var labels = L.DomUtil.create('div', 'himawari-legend-labels', el);
    labels.style.display = 'flex';
    labels.style.justifyContent = 'space-between';
    labels.style.fontSize = '10px';
    ['5', '20', '35 Mod', '45 Hvy', '55 CB', '65+ dBZ'].forEach(function (value) {
      var label = document.createElement('span');
      label.textContent = value;
      labels.appendChild(label);
    });
    var unit = L.DomUtil.create('div', 'himawari-legend-unit', el);
    unit.textContent = 'Reflektivitas (dBZ) | Sumber: BMKG Juanda';
    var peakKey = L.DomUtil.create('div', 'wofi-echo-key', el);
    peakKey.innerHTML = '<span></span><span>Echo Top Peaks Juanda</span>';

    addUnifiedLegend('wofi', typeof createLegendWithToggle === 'function' ? createLegendWithToggle(el) : el);
  }

  function setWofiRadar(show) {
    if (show) {
      return;
    }
    clearRadarFallback();
    setWofiStatusPolling(false);
    if (wofiPendingTimer) { window.clearTimeout(wofiPendingTimer); wofiPendingTimer = null; }
    if (wofiLayer && map.hasLayer(wofiLayer)) map.removeLayer(wofiLayer);
    setWofiPlayback(false);
    if (wofiPendingLayer && map.hasLayer(wofiPendingLayer)) map.removeLayer(wofiPendingLayer);
    wofiPendingLayer = null;
    wofiLayer = null;
    wofiDisplayedStep = null;
    if (typeof removeUnifiedLegend === 'function') removeUnifiedLegend('wofi');
  }

  function setWofiPeaks(show) {
    wofiPeaksEnabled = !!show;
    if (show) {
      if (wofiEchoTopLayer) {
        if (!map.hasLayer(wofiEchoTopLayer)) wofiEchoTopLayer.addTo(map);
      } else loadWofiEchoTopPeaks();
    } else {
      if (wofiEchoTopRequest) { wofiEchoTopRequest.abort(); wofiEchoTopRequest = null; }
      if (wofiEchoTopLayer && map.hasLayer(wofiEchoTopLayer)) map.removeLayer(wofiEchoTopLayer);
      wofiEchoTopLayer = null;
    }
  }

  function toggleWofiLayer(show) {
    wofiPanelOpen = !!show;
    var panel = document.getElementById('wofiControlPanel');
    var radarToggle = document.getElementById('wofiRadarToggle');
    var peaksToggle = document.getElementById('wofiPeaksToggle');
    if (panel) {
      panel.hidden = !show;
      if (window.SheetDrag) {
        if (show) window.SheetDrag.buka('wofi');
        else window.SheetDrag.close('wofi');
      } else {
        panel.classList.toggle('sheet-open', !!show);
        if (!show) panel.classList.remove('sheet-minimized');
      }
      if (!show) {
        var minimizeButton = document.getElementById('wofiMinimize');
        if (minimizeButton) {
          minimizeButton.textContent = '−';
          minimizeButton.setAttribute('aria-label', 'Minimalkan panel Radar');
          minimizeButton.title = 'Minimalkan panel';
        }
      }
    }
    if (show) {
      setSoettaSource(true, true);
      if (peaksToggle) peaksToggle.checked = false;
      setWofiPeaks(false);
    } else {
      setSoettaSource(false, true);
      setAhmadyaniSource(false, true);
      setYogyaSource(false, true);
      if (radarToggle) radarToggle.checked = false;
      if (peaksToggle) peaksToggle.checked = false;
      setWofiPlayback(false);
      setWofiPeaks(false);
      setWofiRadar(false);
    }
  }

  /* ── Food Security & Vulnerability Analysis (Badan Pangan) ── */
  var fsvaLayer = null;
  var fsvaLegendCtrl = null;
  var fsvaWmsUrl = 'https://geoportal.badanpangan.go.id/geoserver/palapa/wms';
  var fsvaProxies = [
    function (url) { return 'https://kta-cors-proxy.ms-ruang-imajinasi.workers.dev/?url=' + encodeURIComponent(url); }
  ];

  function fsvaFetchJson(url) {
    return fetch(url).then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.json();
    }).catch(function () {
      var chain = Promise.reject();
      fsvaProxies.forEach(function (mk) {
        chain = chain.catch(function () {
          return fetch(mk(url), { cache: 'no-store' }).then(function (r) {
            if (!r.ok) throw new Error('HTTP ' + r.status);
            return r.json();
          });
        });
      });
      return chain;
    });
  }

  var FsvaLegendControl = L.Control.extend({
    options: { position: 'bottomleft' },
    onAdd: function () {
      var div = L.DomUtil.create('div', 'fsva-legend');
      L.DomEvent.disableClickPropagation(div);
      div.innerHTML =
        '<div class="fsva-legend-title">FSVA 2025 - Indeks Kerentanan Pangan</div>' +
          '<img class="fsva-legend-img" alt="Legend" ' +
            'src="' + fsvaWmsUrl + '?request=GetLegendGraphic&layer=palapa:FSVA_2025&format=image/png&width=20&height=20">' +
          '<div class="fsva-legend-source">Sumber: Peta Ketahanan dan Kerentanan Pangan 2025 — Badan Pangan Nasional</div>';
      var img = div.querySelector('.fsva-legend-img');
      if (img) {
        img.onerror = function () { img.style.display = 'none'; };
      }
      return div;
    }
  });

  function showFsvaLegend() {
    if (fsvaLegendCtrl) return;
    if (typeof addUnifiedLegend !== 'function') return;
    var div = L.DomUtil.create('div', 'fsva-legend');
    L.DomEvent.disableClickPropagation(div);
    div.innerHTML =
      '<div class="fsva-legend-title">FSVA 2025 - Indeks Kerentanan Pangan</div>' +
      '<img class="fsva-legend-img" alt="Legend" ' +
        'src="' + fsvaWmsUrl + '?request=GetLegendGraphic&layer=palapa:FSVA_2025&format=image/png&width=20&height=20">' +
      '<div class="fsva-legend-source">Sumber: Peta Ketahanan dan Kerentanan Pangan 2025 — Badan Pangan Nasional</div>';
    var img = div.querySelector('.fsva-legend-img');
    if (img) {
      img.onerror = function () { img.style.display = 'none'; };
    }
    addUnifiedLegend('fsva', typeof createLegendWithToggle === 'function' ? createLegendWithToggle(div) : div);
    fsvaLegendCtrl = true;
  }

  function hideFsvaLegend() {
    if (typeof removeUnifiedLegend === 'function') removeUnifiedLegend('fsva');
    fsvaLegendCtrl = null;
  }

  function buildFsvaPopup(props) {
    if (!props) return null;
    var esc = function(s) { return String(s || '-').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;'); };
    var rankColor = function(r) {
      if (r <= 2) return '#dc2626';
      if (r <= 4) return '#ea580c';
      return '#16a34a';
    };
    var rankLabel = function(r) {
      if (r <= 2) return 'Sangat Rentan';
      if (r <= 4) return 'Rentan';
      return 'Aman';
    };
    var fields = [
      ['Provinsi', props.WADMPR],
      ['Kab/Kota', props.WADMKK],
      ['Kode', props.KDPKAB]
    ];
    var indicators = [
      ['Jumlah Penduduk Miskin', props.NCPR, props.P_NCPR, '%'],
      ['Ketersediaan Energi', props.ENERGI, props.P_ENERG, '%'],
      ['Protein Hewani', props.PROHE, props.P_PROHE, '%'],
      ['Konsumsi Beras', props.CBPD, props.P_CBPD, '%'],
      ['Kemiskinan', props.MISKIN, props.P_MISKIN, '%'],
      ['Harga & Ketersediaan Pangan', props.CVHARGA, props.P_CVHARGA, ''],
      ['Pelayanan Air Minum', props.POU, props.P_POU, '%'],
      ['Rasio Lahan Sawah', props.RLSP, props.P_RLSP, '%'],
      ['Tanaman Pangan', props.TNPAIR, props.P_TNPAIR, '%'],
      ['Indeks Ketahanan Pangan', props.AMANPANGN, props.P_AMANPANG, '%'],
      ['Pencemaran Habitat', props.PPH, props.P_PPH, '%'],
      ['Prevalensi Stunting', props.STUNTING, props.P_STUNTING, '%']
    ];
    var html = '<div class="fsva-popup" style="min-width:280px">';
    html += '<div class="fsva-popup-header">';
    html += '<div class="fsva-popup-badge"><span class="fsva-popup-badge-dot"></span>FSVA 2025</div>';
    html += '<div class="fsva-popup-title">' + esc(props.WADMKK) + '</div>';
    html += '<div class="fsva-popup-subtitle">' + esc(props.WADMPR) + '</div>';
    html += '</div>';
    html += '<div class="fsva-popup-body">';
    if (props.RANK) {
      html += '<div class="fsva-popup-rank">';
      html += '<div class="fsva-popup-rank-label">Peringkat Nasional</div>';
      html += '<div class="fsva-popup-rank-value">#' + esc(props.RANK) + ' dari 514</div>';
      html += '</div>';
    }
    html += '<div class="fsva-popup-section-title">Indikator Kerentanan</div>';
    html += '<div class="fsva-popup-fields">';
    indicators.forEach(function(ind) {
      var label = ind[0], val = ind[1], rank = ind[2], unit = ind[3];
      if (val == null) return;
      var color = rankColor(rank);
      var rlabel = rankLabel(rank);
      html += '<div class="fsva-popup-field">';
      html += '<div class="fsva-popup-field-header">';
      html += '<span class="fsva-popup-field-label">' + esc(label) + '</span>';
      html += '<span class="fsva-popup-field-rank" style="background:' + color + ';">' + rlabel + '</span>';
      html += '</div>';
      html += '<div class="fsva-popup-field-value">' + esc(parseFloat(val).toFixed(1)) + unit + '</div>';
      html += '</div>';
    });
    html += '</div>';
    html += '</div>';
    html += '<div class="fsva-popup-footer"><span>Sumber: Peta Ketahanan dan Kerentanan Pangan 2025 — Badan Pangan Nasional</span></div>';
    html += '</div>';
    return html;
  }

  function toggleFsvaLayer(show) {
    if (show) {
      if (fsvaLayer && map.hasLayer(fsvaLayer)) return;
      fsvaLayer = L.tileLayer.wms(fsvaWmsUrl, {
        layers: 'palapa:FSVA_2025',
        format: 'image/png',
        transparent: true,
        version: '1.1.1',
        crs: L.CRS.EPSG4326,
        attribution: 'Badan Pangan Nasional - FSVA 2025'
      });
      fsvaLayer.addTo(map);
      fsvaLayer._fsvaClickHandler = function (e) {
        if (!fsvaLayer || !map.hasLayer(fsvaLayer)) return;
        var infoUrl = fsvaWmsUrl + '?' + L.Util.getParamString({
          service: 'WMS',
          version: '1.1.1',
          request: 'GetFeatureInfo',
          layers: 'palapa:FSVA_2025',
          query_layers: 'palapa:FSVA_2025',
          info_format: 'application/json',
          x: Math.floor(e.containerPoint.x),
          y: Math.floor(e.containerPoint.y),
          width: map.getSize().x,
          height: map.getSize().y,
          srs: 'EPSG:4326',
          bbox: map.getBounds().toBBoxString()
        });
        fsvaFetchJson(infoUrl)
          .then(function(data) {
            if (data.features && data.features.length > 0) {
              var props = data.features[0].properties;
              var html = buildFsvaPopup(props);
              if (html) {
                L.popup({ maxWidth: 320, className: 'fsva-leaflet-popup' })
                  .setLatLng(e.latlng)
                  .setContent(html)
                  .openOn(map);
              }
            }
          })
          .catch(function(err) {
            console.warn('[FSVA] GetFeatureInfo gagal:', err.message);
          });
      };
      fsvaLayer._fsvaContainerClickHandler = function (event) {
        if (!fsvaLayer || !map.hasLayer(fsvaLayer)) return;
        if (event.target.closest('.leaflet-control')) return;
        try {
          fsvaLayer._fsvaClickHandler({
            latlng: map.mouseEventToLatLng(event),
            containerPoint: map.mouseEventToContainerPoint(event)
          });
        } catch (err) {}
      };
      map.getContainer().addEventListener('click', fsvaLayer._fsvaContainerClickHandler, true);
      showFsvaLegend();
    } else {
      if (fsvaLayer && map.hasLayer(fsvaLayer)) map.removeLayer(fsvaLayer);
      if (fsvaLayer && fsvaLayer._fsvaContainerClickHandler) {
        map.getContainer().removeEventListener('click', fsvaLayer._fsvaContainerClickHandler, true);
      }
      fsvaLayer = null;
      hideFsvaLegend();
      map.closePopup();
    }
  }
  window.toggleFsvaLayer = toggleFsvaLayer;

  /* ── SIGAP WMS overlay layers ── */
  var SIGAP_WMS_URL = 'https://sigap.kehutanan.go.id/sigap-forge-geoserver-2026/sigap/wms';
  var sigapEsc = function (s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); };

  /* Semua popup SIGAP memakai template .agol-popup yang sama dengan layer
     lain di panel Detail Layer: header badge/judul, body berisi baris atribut,
     lalu footer sumber. */
  function sigapPopupHtml(layerName, bodyHtml, footerText) {
    var title = String(layerName || '').split(':')[1] || layerName || 'SIGAP';
    return '<div class="agol-popup">'
      + '<div class="agol-popup-header agol-geo-kawasan">'
      + '<div class="agol-popup-badge"><span class="agol-popup-badge-dot" style="background:#86efac;"></span>SIGAP</div>'
      + '<div class="agol-popup-title">' + sigapEsc(title) + '</div>'
      + '</div>'
      + '<div class="agol-popup-body">' + bodyHtml + '</div>'
      + '<div class="agol-popup-footer"><span>' + sigapEsc(footerText) + '</span></div>'
      + '</div>';
  }

  function sigapStatusPopupHtml(layerName, statusText, footerText) {
    return sigapPopupHtml(layerName,
      '<div class="agol-popup-fields"><div class="agol-popup-field">'
      + '<span class="agol-popup-field-label">Status</span>'
      + '<span class="agol-popup-field-value">' + sigapEsc(statusText) + '</span>'
      + '</div></div>',
      footerText || 'Sumber: KLHK SIGAP');
  }

  function sigapGetFeatureInfo(layerName, e) {
    var b = map.getBounds();
    var nw = map.project(b.getNorthWest(), map.getZoom());
    var se = map.project(b.getSouthEast(), map.getZoom());
    var infoUrl = SIGAP_WMS_URL + '?' + L.Util.getParamString({
      service: 'WMS',
      version: '1.3.0',
      request: 'GetFeatureInfo',
      layers: layerName,
      query_layers: layerName,
      info_format: 'application/json',
      x: Math.floor(e.containerPoint.x),
      y: Math.floor(e.containerPoint.y),
      width: map.getSize().x,
      height: map.getSize().y,
      crs: 'EPSG:3857',
      bbox: nw.x + ',' + se.y + ',' + se.x + ',' + nw.y
    });
    fetch(infoUrl)
      .then(function(r) {
        if (r.status === 401 || r.status === 403) {
          L.popup({ maxWidth: 320, className: 'sigap-leaflet-popup' })
            .setLatLng(e.latlng)
            .setContent(sigapStatusPopupHtml(layerName, 'Memerlukan autentikasi', 'Data memerlukan autentikasi dari server KLHK SIGAP.'))
            .openOn(map);
          return null;
        }
        return r.json();
      })
      .then(function(data) {
        if (!data) return;
        if (data.features && data.features.length > 0) {
          var props = data.features[0].properties || {};
          var rows = '';
          for (var k in props) {
            if (props[k] != null && props[k] !== '') {
              rows += '<div class="agol-popup-field"><span class="agol-popup-field-label">' + sigapEsc(k)
                + '</span><span class="agol-popup-field-value">' + sigapEsc(String(props[k])) + '</span></div>';
            }
          }
          var html = sigapPopupHtml(layerName,
            '<div class="agol-popup-fields">'
            + (rows || '<div class="agol-popup-field"><span class="agol-popup-field-value">Tidak ada atribut.</span></div>')
            + '</div>',
            'Sumber: KLHK SIGAP');
          L.popup({ maxWidth: 320, className: 'sigap-leaflet-popup' })
            .setLatLng(e.latlng)
            .setContent(html)
            .openOn(map);
        } else {
          L.popup({ maxWidth: 320, className: 'sigap-leaflet-popup' })
            .setLatLng(e.latlng)
            .setContent(sigapStatusPopupHtml(layerName, 'Tidak ada data', 'Tidak ada fitur pada lokasi ini.'))
            .openOn(map);
        }
      })
      .catch(function(err) {
        console.warn('[SIGAP] GetFeatureInfo gagal:', err.message);
        L.popup({ maxWidth: 320, className: 'sigap-leaflet-popup' })
          .setLatLng(e.latlng)
          .setContent(sigapStatusPopupHtml(layerName, 'Gagal memuat', 'Gagal memuat data fitur.'))
          .openOn(map);
      });
  }

  function sigapAttachClickHandler(layer, layerName) {
    layer._sigapClickHandler = function (e) {
      if (!map.hasLayer(layer)) return;
      sigapGetFeatureInfo(layerName, e);
    };
    layer._sigapContainerClickHandler = function (event) {
      if (!map.hasLayer(layer)) return;
      if (event.target.closest('.leaflet-control')) return;
      try {
        layer._sigapClickHandler({
          latlng: map.mouseEventToLatLng(event),
          containerPoint: map.mouseEventToContainerPoint(event)
        });
      } catch (err) {}
    };
    map.getContainer().addEventListener('click', layer._sigapContainerClickHandler, true);
  }

  function sigapDetachClickHandler(layer) {
    if (layer && layer._sigapContainerClickHandler) {
      map.getContainer().removeEventListener('click', layer._sigapContainerClickHandler, true);
    }
  }

  /* ── SIGAP WMS overlay layers (registry-driven) ──
     Setiap entri katalog "sigap-*" dipetakan ke satu nama layer WMS
     lewat SIGAP_LAYER_REGISTRY. Legenda diambil dari GetLegendGraphic
     sehingga symbology selalu mengikuti server SIGAP. */
  var SIGAP_LAYER_REGISTRY = {
    'sigap-kawasan-hutan': { wms: 'sigap:kwshutan_ar_250k_jun2026', title: 'Kawasan Hutan (SIGAP 250K)', sub: 'Kawasan Hutan' },
    'sigap-khg-ar-250k': { wms: 'sigap:khg_ar_250k', title: 'KHG 250K', sub: 'Kawasan Hutan' },
    'sigap-khg-ar-50k': { wms: 'sigap:khg_ar_50k', title: 'KHG 50K', sub: 'Kawasan Hutan' },
    'sigap-khkp-ar-50k': { wms: 'sigap:khkp_ar_50k_iden', title: 'KHKP 50K', sub: 'Kawasan Hutan' },
    'sigap-khdtk-ar-50k-112024': { wms: 'sigap:khdtk_ar_50k_112024', title: 'KHDTK 50K 11/2024', sub: 'Kawasan Hutan' },
    'sigap-khdpk-ar-50k-122025': { wms: 'sigap:khdpk_ar_50k_122025_iden', title: 'KHDPK 50K 12/2025', sub: 'Kawasan Hutan' },
    'sigap-kphk-ar-250k-102025': { wms: 'sigap:kphk_ar_250k_102025_iden', title: 'KPHK 250K 10/2025', sub: 'Kawasan Hutan' },
    'sigap-kphp-kphl-ar-250k-0925': { wms: 'sigap:kphp_kphl_ar_250k_0925', title: 'KPHP KPHL 250K 09/2025', sub: 'Kawasan Hutan' },
    'sigap-blok-kk-ar-50k': { wms: 'sigap:blok_kk_ar_50k_iden', title: 'Blok KK 50K', sub: 'Kawasan Hutan' },
    'sigap-daerah-penyangga-kk-ar-50k': { wms: 'sigap:daerah_penyangga_kk_ar_50k', title: 'Daerah Penyangga KK 50K', sub: 'Kawasan Hutan' },
    'sigap-profil-kk-ar-50k': { wms: 'sigap:profil_kk_ar_50k', title: 'Profil KK 50K', sub: 'Kawasan Hutan' },
    'sigap-pkk-ar-50k-122025': { wms: 'sigap:pkk_ar_50k_122025', title: 'PKK 50K 12/2025', sub: 'Kawasan Hutan' },
    'sigap-pkk-ar-50k': { wms: 'sigap:pkk_ar_50k_iden', title: 'PKK 50K', sub: 'Kawasan Hutan' },
    'sigap-tata-hutan-kph-ar-50k': { wms: 'sigap:tata_hutan_kph_ar_50k_iden', title: 'Tata Hutan KPH 50K', sub: 'Kawasan Hutan' },
    'sigap-potensihutan-ar-250k': { wms: 'sigap:potensihutan_ar_250k', title: 'Potensihutan 250K', sub: 'Kawasan Hutan' },
    'sigap-feg-ar-250k': { wms: 'sigap:feg_ar_250k', title: 'FEG 250K', sub: 'Kawasan Hutan' },
    'sigap-feg-ar-50k-24': { wms: 'sigap:feg_ar_50k_24', title: 'FEG 50K 2024', sub: 'Kawasan Hutan' },
    'sigap-pntpnkwshutan-ar-50k-072024': { wms: 'sigap:pntpnkwshutan_ar_50k_072024', title: 'PNTPNKWSHUTAN 50K 07/2024', sub: 'Kawasan Hutan' },
    'sigap-rpkhdpk-ar-50k-122025': { wms: 'sigap:rpkhdpk_ar_50k_122025_iden', title: 'RPKHDPK 50K 12/2025', sub: 'Kawasan Hutan' },
    'sigap-rpkhdpk-ar-50k': { wms: 'sigap:rpkhdpk_ar_50k_iden', title: 'RPKHDPK 50K', sub: 'Kawasan Hutan' },
    'sigap-pl-2025': { wms: 'sigap:pl2025_ar_50k', title: 'Areal Penggunaan Lain (SIGAP 50K 2025)', sub: 'Penggunaan Lahan (PL)' },
    'sigap-pl2018-ar-250k': { wms: 'sigap:pl2018_ar_250k_iden', title: 'Penggunaan Lahan 2018 250K', sub: 'Penggunaan Lahan (PL)' },
    'sigap-pl2024-ar-250k': { wms: 'sigap:pl2024_ar_250k', title: 'Penggunaan Lahan 2024 250K', sub: 'Penggunaan Lahan (PL)' },
    'sigap-pl2024-ar-50k': { wms: 'sigap:pl2024_ar_50k', title: 'Penggunaan Lahan 2024 50K', sub: 'Penggunaan Lahan (PL)' },
    'sigap-plskwshutan-ar-50k': { wms: 'sigap:plskwshutan_ar_50k_iden', title: 'PLSKWSHUTAN 50K', sub: 'Penggunaan Lahan (PL)' },
    'sigap-paph-ar-250k-0825': { wms: 'sigap:paph_ar_250k_0825_iden', title: 'PAPH 250K 08/2025', sub: 'Perizinan & Pemanfaatan Hutan' },
    'sigap-ph2024-ar-250k': { wms: 'sigap:ph2024_ar_250k_iden', title: 'PH2024 250K', sub: 'Perizinan & Pemanfaatan Hutan' },
    'sigap-pkspkh-ar-50k-0525': { wms: 'sigap:pkspkh_ar_50k_0525', title: 'PKSPKH 50K 05/2025', sub: 'Perizinan & Pemanfaatan Hutan' },
    'sigap-pphd-ar-50k-122025': { wms: 'sigap:pphd_ar_50k_122025', title: 'PPHD 50K 12/2025', sub: 'Perizinan & Pemanfaatan Hutan' },
    'sigap-pphd-ar-50k': { wms: 'sigap:pphd_ar_50k_iden', title: 'PPHD 50K', sub: 'Perizinan & Pemanfaatan Hutan' },
    'sigap-pphkm-ar-50k-122025': { wms: 'sigap:pphkm_ar_50k_122025', title: 'PPHKM 50K 12/2025', sub: 'Perizinan & Pemanfaatan Hutan' },
    'sigap-pphkm-ar-50k': { wms: 'sigap:pphkm_ar_50k_iden', title: 'PPHKM 50K', sub: 'Perizinan & Pemanfaatan Hutan' },
    'sigap-pphtr-ar-50k-122025': { wms: 'sigap:pphtr_ar_50k_122025', title: 'PPHTR 50K 12/2025', sub: 'Perizinan & Pemanfaatan Hutan' },
    'sigap-pphtr-ar-50k': { wms: 'sigap:pphtr_ar_50k_iden', title: 'PPHTR 50K', sub: 'Perizinan & Pemanfaatan Hutan' },
    'sigap-ppkh-ar-50k-0525': { wms: 'sigap:ppkh_ar_50k_0525', title: 'PPKH 50K 05/2025', sub: 'Perizinan & Pemanfaatan Hutan' },
    'sigap-ppkh-ar-50k-jan2026': { wms: 'sigap:ppkh_ar_50k_jan2026_iden', title: 'PPKH 50K Januari 2026', sub: 'Perizinan & Pemanfaatan Hutan' },
    'sigap-ppkh-eksplorasi-ar-50k-0525': { wms: 'sigap:ppkh_eksplorasi_ar_50k_0525', title: 'PPKH Eksplorasi 50K 05/2025', sub: 'Perizinan & Pemanfaatan Hutan' },
    'sigap-ppkh-eksplorasi-ar-50k-jan2026': { wms: 'sigap:ppkh_eksplorasi_ar_50k_jan2026_iden', title: 'PPKH Eksplorasi 50K Januari 2026', sub: 'Perizinan & Pemanfaatan Hutan' },
    'sigap-ppkspkh-ar-50k-052025': { wms: 'sigap:ppkspkh_ar_50k_052025', title: 'PPKSPKH 50K 05/2025', sub: 'Perizinan & Pemanfaatan Hutan' },
    'sigap-pptpkh-ar-250k': { wms: 'sigap:pptpkh_ar_250k', title: 'PPTPKH 250K', sub: 'Perizinan & Pemanfaatan Hutan' },
    'sigap-pptpkh-ar-250k-rev-iv': { wms: 'sigap:pptpkh_ar_250k_rev_iv_iden', title: 'PPTPKH 250K Revisi IV', sub: 'Perizinan & Pemanfaatan Hutan' },
    'sigap-hutan-adat-50k-092025': { wms: 'sigap:hutan_adat_50k_092025', title: 'Hutan Adat 50K 09/2025', sub: 'Hutan Sosial' },
    'sigap-hutan-adat-ar-50k-012026': { wms: 'sigap:hutan_adat_ar_50k_012026_iden', title: 'Hutan Adat 50K 01/2026', sub: 'Hutan Sosial' },
    'sigap-hutan-hak-ar-50k-092025': { wms: 'sigap:hutan_hak_ar_50k_092025', title: 'Hutan Hak 50K 09/2025', sub: 'Hutan Sosial' },
    'sigap-hutan-penelitian-ar-250k': { wms: 'sigap:hutan_penelitian_ar_250k', title: 'Hutan Penelitian 250K', sub: 'Hutan Sosial' },
    'sigap-pbph-ar-50k-0924': { wms: 'sigap:pbph_ar_50k_0924', title: 'PBPH 50K 09/2024', sub: 'Hutan Sosial' },
    'sigap-tbpbph-ln-50k': { wms: 'sigap:tbpbph_ln_50k', title: 'TBPBPH 50K', sub: 'Hutan Sosial' },
    'sigap-kba-ar-250k': { wms: 'sigap:kba_ar_250k', title: 'KBA 250K', sub: 'Konservasi & Biodiversitas' },
    'sigap-kee-ar-50k': { wms: 'sigap:kee_ar_50k', title: 'KEE 50K', sub: 'Konservasi & Biodiversitas' },
    'sigap-kee-indikatif-ar-250k': { wms: 'sigap:kee_indikatif_ar_250k', title: 'KEE Indikatif 250K', sub: 'Konservasi & Biodiversitas' },
    'sigap-kemitraan-konservasi-kk-ar-50k': { wms: 'sigap:kemitraan_konservasi_kk_ar_50k', title: 'Kemitraan Konservasi KK 50K', sub: 'Konservasi & Biodiversitas' },
    'sigap-konflik-satwa-dan-manusia-pnt-50k': { wms: 'sigap:konflik_satwa_dan_manusia_pnt_50k', title: 'Konflik Satwa Dan Manusia Titik 50K', sub: 'Konservasi & Biodiversitas' },
    'sigap-kva-ar-250k': { wms: 'sigap:kva_ar_250k', title: 'KVA 250K', sub: 'Konservasi & Biodiversitas' },
    'sigap-zona-tn-ar-50k': { wms: 'sigap:zona_tn_ar_50k_iden', title: 'Zona TN 50K', sub: 'Konservasi & Biodiversitas' },
    'sigap-mangrove-ar-25k-24': { wms: 'sigap:mangrove_ar_25k_24', title: 'Mangrove 25K 2024', sub: 'Vegetasi & Reforestasi' },
    'sigap-perjumpaan-tumbuhan-alam-pada-kk-pnt-50k-2025': { wms: 'sigap:perjumpaan_tumbuhan_alam_pada_kk_pnt_50k_2025', title: 'Perjumpaan Tumbuhan Alam Pada KK Titik 50K 2025', sub: 'Vegetasi & Reforestasi' },
    'sigap-persemaian-permanen-pnt-250k': { wms: 'sigap:persemaian_permanen_pnt_250k', title: 'Persemaian Permanen Titik 250K', sub: 'Vegetasi & Reforestasi' },
    'sigap-rhl-2019-ar-10k': { wms: 'sigap:rhl_2019_ar_10k_iden', title: 'RHL 2019 10K', sub: 'Vegetasi & Reforestasi' },
    'sigap-rurhl-ar-50k': { wms: 'sigap:rurhl_ar_50k', title: 'RURHL 50K', sub: 'Vegetasi & Reforestasi' },
    'sigap-sumber-benih-pnt-250k': { wms: 'sigap:sumber_benih_pnt_250k', title: 'Sumber Benih Titik 250K', sub: 'Vegetasi & Reforestasi' },
    'sigap-zona-benih-ar-250k': { wms: 'sigap:zona_benih_ar_250k', title: 'Zona Benih 250K', sub: 'Vegetasi & Reforestasi' },
    'sigap-rawan-karhutla-ar-250k-2025': { wms: 'sigap:rawan_karhutla_ar_250k_2025', title: 'Rawan Karhutla 250K 2025', sub: 'Kebakaran Hutan' },
    'sigap-areal-karhutla-januari-maret-2026-ar-250k': { wms: 'sigap:areal_karhutla_januari_maret_2026_ar_250k', title: 'Areal Karhutla Januari-Maret 2026 250K', sub: 'Kebakaran Hutan' },
    'sigap-areal-karhutla-januari-mei-2026-ar-50k': { wms: 'sigap:areal_karhutla_januari_mei_2026_ar_50k_iden', title: 'Areal Karhutla Januari-Mei 2026 50K', sub: 'Kebakaran Hutan' },
    'sigap-sebaran-hotspot-januari-desember-2025-pnt-250k': { wms: 'sigap:sebaran_hotspot_januari_desember_2025_pnt_250k_iden', title: 'Sebaran Hotspot Januari-Desember 2025 Titik 250K', sub: 'Kebakaran Hutan' },
    'sigap-arahan-folu-2030-ar-250k': { wms: 'sigap:arahan_folu_2030_ar_250k', title: 'Arahan FOLU 2030 250K', sub: 'FOLU, REDD+ & Emisi' },
    'sigap-renja-folu-2030-ar-250k-051224': { wms: 'sigap:renja_folu_2030_ar_250k_051224_iden', title: 'Renja FOLU 2030 250K 05/12/2024', sub: 'FOLU, REDD+ & Emisi' },
    'sigap-redd-ar-250k': { wms: 'sigap:redd_ar_250k', title: 'REDD 250K', sub: 'FOLU, REDD+ & Emisi' },
    'sigap-beban-emisi-ar-250k-2022': { wms: 'sigap:beban_emisi_ar_250k_2022', title: 'Beban Emisi 250K 2022', sub: 'FOLU, REDD+ & Emisi' },
    'sigap-jlkarbon-ar-50k': { wms: 'sigap:jlkarbon_ar_50k', title: 'JLKARBON 50K', sub: 'FOLU, REDD+ & Emisi' },
    'sigap-nsdh-2025-ar-250k': { wms: 'sigap:nsdh_2025_ar_250k_iden', title: 'NSDH 2025 250K', sub: 'FOLU, REDD+ & Emisi' },
    'sigap-nsdhkwshutan-2023-ar-250k': { wms: 'sigap:nsdhkwshutan_2023_ar_250k_iden', title: 'NSDHKWSHUTAN 2023 250K', sub: 'FOLU, REDD+ & Emisi' },
    'sigap-rktn-ar-250k': { wms: 'sigap:rktn_ar_250k', title: 'RKTN 250K', sub: 'FOLU, REDD+ & Emisi' },
    'sigap-deforestasi-2023-2024-ar-250k': { wms: 'sigap:deforestasi_2023_2024_ar_250k_iden', title: 'Deforestasi 2023-2024 250K', sub: 'FOLU, REDD+ & Emisi' },
    'sigap-reforestasi-2023-2024-ar-250k': { wms: 'sigap:reforestasi_2023_2024_ar_250k', title: 'Reforestasi 2023-2024 250K', sub: 'FOLU, REDD+ & Emisi' },
    'sigap-reforestasi-2024-2025-ar-50k': { wms: 'sigap:reforestasi_2024_2025_ar_50k_iden', title: 'Reforestasi 2024-2025 50K', sub: 'FOLU, REDD+ & Emisi' },
    'sigap-lahan-kritis': { wms: 'sigap:lahan_kritis_ar_50k_2024_iden', title: 'Lahan Kritis (SIGAP 50K 2024)', sub: 'DAS, Ekoregion & Lingkungan' },
    'sigap-addendum-andal-rkl-rpl-ar-50k': { wms: 'sigap:addendum_andal_rkl_rpl_ar_50k', title: 'Addendum Andal RKL RPL 50K', sub: 'DAS, Ekoregion & Lingkungan' },
    'sigap-amdal-ar-50k': { wms: 'sigap:amdal_ar_50k', title: 'AMDAL 50K', sub: 'DAS, Ekoregion & Lingkungan' },
    'sigap-das-ar-50k-03-2025': { wms: 'sigap:das_ar_50k_03_2025_iden', title: 'DAS 50K 03/2025', sub: 'DAS, Ekoregion & Lingkungan' },
    'sigap-dta-danau-ar-50k': { wms: 'sigap:dta_danau_ar_50k', title: 'DTA Danau 50K', sub: 'DAS, Ekoregion & Lingkungan' },
    'sigap-ekoregion-darat-ar-500k': { wms: 'sigap:ekoregion_darat_ar_500k', title: 'Ekoregion Darat 500K', sub: 'DAS, Ekoregion & Lingkungan' },
    'sigap-ekoregion-laut-ar-500k': { wms: 'sigap:ekoregion_laut_ar_500k', title: 'Ekoregion Laut 500K', sub: 'DAS, Ekoregion & Lingkungan' },
    'sigap-indeks-kualitas-air-laut-pnt-250k': { wms: 'sigap:indeks_kualitas_air_laut_pnt_250k', title: 'Indeks Kualitas Air Laut Titik 250K', sub: 'DAS, Ekoregion & Lingkungan' },
    'sigap-klasifikasi-das-ar-50k': { wms: 'sigap:klasifikasi_das_ar_50k_iden', title: 'Klasifikasi DAS 50K', sub: 'DAS, Ekoregion & Lingkungan' },
    'sigap-mata-air-pnt-250k': { wms: 'sigap:mata_air_pnt_250k', title: 'Mata Air Titik 250K', sub: 'DAS, Ekoregion & Lingkungan' },
    'sigap-pantau-sampah-laut-p-2020-ar-250k': { wms: 'sigap:pantau_sampah_laut_p_2020_ar_250k_iden', title: 'Pantau Sampah Laut 2020 250K', sub: 'DAS, Ekoregion & Lingkungan' },
    'sigap-pengelolaansampah-2020-ar-50k': { wms: 'sigap:pengelolaansampah_2020_ar_50k', title: 'Pengelolaansampah 2020 50K', sub: 'DAS, Ekoregion & Lingkungan' },
    'sigap-pmt-merkuri-pnt-50k': { wms: 'sigap:pmt_merkuri_pnt_50k', title: 'PMT Merkuri Titik 50K', sub: 'DAS, Ekoregion & Lingkungan' },
    'sigap-rehab-das-ar-50k': { wms: 'sigap:rehab_das_ar_50k', title: 'Rehab DAS 50K', sub: 'DAS, Ekoregion & Lingkungan' },
    'sigap-ukl-upl-ar-50k': { wms: 'sigap:ukl_upl_ar_50k', title: 'UKL UPL 50K', sub: 'DAS, Ekoregion & Lingkungan' },
    'sigap-kerentanan-perubahan-iklim-ar-250k': { wms: 'sigap:kerentanan_perubahan_iklim_ar_250k', title: 'Kerentanan Perubahan Iklim 250K', sub: 'Perubahan Iklim' },
    'sigap-lokasi-proklim-ar-250k': { wms: 'sigap:lokasi_proklim_ar_250k', title: 'Lokasi Proklim 250K', sub: 'Perubahan Iklim' },
    'sigap-capaian-pe-ar-25k': { wms: 'sigap:capaian_pe_ar_25k', title: 'Capaian PE 25K', sub: 'Lainnya' },
    'sigap-iku-ar-250k': { wms: 'sigap:iku_ar_250k', title: 'IKU 250K', sub: 'Lainnya' },
    'sigap-iphps-ar-50k-122025': { wms: 'sigap:iphps_ar_50k_122025', title: 'IPHPS 50K 12/2025', sub: 'Lainnya' },
    'sigap-ipl-ar-250k': { wms: 'sigap:ipl_ar_250k', title: 'IPL 250K', sub: 'Lainnya' },
    'sigap-keslah-ar-50k': { wms: 'sigap:keslah_ar_50k_iden', title: 'KESLAH 50K', sub: 'Lainnya' },
    'sigap-kl-ar-250k': { wms: 'sigap:kl_ar_250k', title: 'KL 250K', sub: 'Lainnya' },
    'sigap-klasterihn-pnt-250k': { wms: 'sigap:klasterihn_pnt_250k_iden', title: 'Klasterihn Titik 250K', sub: 'Lainnya' },
    'sigap-penerapan-tkt-pnt-25k-20202024': { wms: 'sigap:penerapan_tkt_pnt_25k_20202024', title: 'Penerapan TKT Titik 25K 2020-2024', sub: 'Lainnya' },
    'sigap-piaps-rev-ix-ar-250k': { wms: 'sigap:piaps_rev_ix_ar_250k', title: 'PIAPS Revisi IX 250K', sub: 'Lainnya' },
    'sigap-piaps-rev-x-ar-250k-wgs1984': { wms: 'sigap:piaps_rev_x_ar_250k_wgs1984_iden', title: 'PIAPS Revisi X 250K WGS84', sub: 'Lainnya' },
    'sigap-pippib-2026-i-250k': { wms: 'sigap:pippib_2026_i_250k', title: 'PIPPIB 2026 I 250K', sub: 'Lainnya' },
    'sigap-pippib-2026-i-250k-rev': { wms: 'sigap:pippib_2026_i_250k_rev_iden', title: 'PIPPIB 2026 I 250K Revisi', sub: 'Lainnya' },
    'sigap-tipologi-lembaga-ar-250k': { wms: 'sigap:tipologi_lembaga_ar_250k', title: 'Tipologi Lembaga 250K', sub: 'Lainnya' }
  };
  var sigapActiveLayers = {};

  function sigapLegendHtml(def) {
    var legendUrl = SIGAP_WMS_URL + '?' + L.Util.getParamString({
      service: 'WMS',
      version: '1.3.0',
      request: 'GetLegendGraphic',
      format: 'image/png',
      layer: def.wms,
      legend_options: 'fontName:Arial;fontSize:11;forceLabels:on;dpi:96'
    });
    return (
      '<div class="himawari-legend-title">' + sigapEsc(def.title) + '</div>' +
      '<div style="max-height:260px;overflow:auto;">' +
      '<img src="' + legendUrl + '" alt="Legenda" style="max-width:100%;" onerror="this.style.display=\'none\';this.parentNode.insertAdjacentHTML(\'beforeend\',\'<div class=&quot;himawari-legend-unit&quot;>Legenda tidak tersedia</div>\')">' +
      '</div>' +
      '<div class="himawari-legend-unit">Sumber: KLHK SIGAP — ' + sigapEsc(def.wms) + '</div>'
    );
  }

  function toggleSigapLayer(id, show) {
    var def = SIGAP_LAYER_REGISTRY[id];
    if (!def) return;
    var layer = sigapActiveLayers[id];
    if (show) {
      if (layer && map.hasLayer(layer)) return;
      layer = L.tileLayer.wms(SIGAP_WMS_URL, {
        layers: def.wms,
        format: 'image/png',
        transparent: true,
        version: '1.3.0',
        crs: L.CRS.EPSG3857,
        tileSize: 256,
        maxZoom: 18,
        attribution: 'KLHK (SIGAP)'
      });
      layer.addTo(map);
      sigapAttachClickHandler(layer, def.wms);
      sigapActiveLayers[id] = layer;
      if (typeof addUnifiedLegend === 'function' && typeof createLegendWithToggle === 'function') {
        var div = L.DomUtil.create('div', 'sigap-layer-legend');
        L.DomEvent.disableClickPropagation(div);
        div.innerHTML = sigapLegendHtml(def);
        addUnifiedLegend(id, createLegendWithToggle(div));
      }
    } else {
      if (layer && map.hasLayer(layer)) map.removeLayer(layer);
      sigapDetachClickHandler(layer);
      delete sigapActiveLayers[id];
      if (typeof removeUnifiedLegend === 'function') removeUnifiedLegend(id);
      map.closePopup();
    }
  }
  window.toggleSigapLayer = toggleSigapLayer;

  /* ═══════════════════════════════════════════════════════
     QUICK LAYER TOOLBAR
     ═══════════════════════════════════════════════════════ */
  (function initQuickLayerBar() {
    var cfg = {
      qlGeoFarm:     { type: 'geofarm-sheet' },
      qlRtrw:        { type: 'toggle-fn',                    fn: toggleRtrwLayer },
      qlHotspot:     { type: 'sheet' },
      qlTransportasi:{ type: 'toggle-fn',                    fn: function(v) {
        if (typeof window.toggleTransjakarta === 'function') window.toggleTransjakarta(v);
        if (!v && typeof window.clearMitraDaratLayers === 'function') window.clearMitraDaratLayers();
      } },
      qlGunungTrack: { type: 'toggle-fn',                    fn: function(v) { if (typeof window.toggleGpxAnimationPlayer === 'function') window.toggleGpxAnimationPlayer(v); } },
      qlWofi:        { type: 'toggle-fn',                    fn: toggleWofiLayer },
      qlPm25:        { target: 'toggleAirVisualPm25',         type: 'checkbox' },
      qlWind:        { target: 'toggleWindAnim',              type: 'checkbox' },
      qlHujan:     { type: 'toggle-fn',                    fn: toggleHujanLayer },
      qlProvinsi:  { type: 'toggle-fn',                    fn: function(v) { if (typeof window.toggleProvinceBoundary === 'function') window.toggleProvinceBoundary(v); } },
      qlEcmwfFire: { type: 'layer-checkbox',               fn: toggleEcmwfFireLayer },
      qlViirsNoaa20:{ type: 'layer-checkbox',              fn: toggleViirsNoaa20Layer },
      qlKonsesi:   { target: 'toggleConcessionsLayer',      type: 'layer-checkbox' },
      qlPelabuhan: { target: 'toggleCuacaPelabuhanLayer',   type: 'checkbox' },
      qlPerairan:  { target: 'toggleCuacaPerairanLayer',    type: 'checkbox' },
      qlGambut:    { target: 'togglePeatlandLayer',         type: 'layer-checkbox' },
      qlSawit:     { target: 'toggleSawitNasionalLayer',    type: 'layer-checkbox' },
      qlGunungApi: { target: 'toggleVolcanoLayer',          type: 'layer-checkbox' },
      qlSstAnomali:{ type: 'toggle-fn',                    fn: toggleGhrsstSstAnomali }
    };

    function syncToolbarState() {
      Object.keys(cfg).forEach(function (btnId) {
        var btn = document.getElementById(btnId);
        var c = cfg[btnId];
        if (!btn) return;
        if (c.type === 'geofarm-sheet') {
          var geoFarmSheet = document.getElementById('polygonAnalysisSidebar');
          var geoFarmOpen = !!(geoFarmSheet && geoFarmSheet.classList.contains('pa-open') && !geoFarmSheet.classList.contains('pa-min'));
          btn.classList.toggle('active', geoFarmOpen);
          btn.setAttribute('aria-expanded', geoFarmOpen ? 'true' : 'false');
        } else if (c.type === 'sheet') {
          var sheet = document.getElementById('hotspot-sheet');
          /* Sheet yang diminimalkan tetap menyisakan sheet-open, jadi kedua
             kelas dicek supaya tombol toolbar tidak menyala untuk chip. */
          btn.classList.toggle('active', !!(sheet && sheet.classList.contains('sheet-open') && !sheet.classList.contains('sheet-minimized')));
        } else if (c.type === 'checkbox') {
          var cb = document.getElementById(c.target);
          btn.classList.toggle('active', !!(cb && cb.checked));
        } else if (c.type === 'layer-checkbox') {
          if (c.fn === toggleViirsNoaa20Layer) btn.checked = !!(viirsNoaa20Layer && map.hasLayer(viirsNoaa20Layer));
          else if (c.fn === toggleEcmwfFireLayer) btn.checked = !!(ecmwfFireLayer && map.hasLayer(ecmwfFireLayer));
          else {
            var layerCheckboxTarget = document.getElementById(c.target);
            btn.checked = !!(layerCheckboxTarget && layerCheckboxTarget.checked);
          }
        } else if (c.type === 'toggle-fn') {
          var isOn = false;
          if (c.fn === toggleViirsNoaa20Layer) isOn = !!(viirsNoaa20Layer && map.hasLayer(viirsNoaa20Layer));
          else if (c.fn === toggleEcmwfFireLayer) isOn = !!(ecmwfFireLayer && map.hasLayer(ecmwfFireLayer));
          else if (c.fn === toggleRtrwLayer) isOn = Object.keys(rtrwLayers).some(function (name) { return map.hasLayer(rtrwLayers[name]); });
          else if (c.fn === toggleHujanLayer) isOn = typeof isHujanLayerActive === 'function' && isHujanLayerActive();
          else if (btnId === 'qlProvinsi') isOn = typeof isProvinceBoundaryActive === 'function' && isProvinceBoundaryActive();
          else if (btnId === 'qlTransportasi') isOn = (typeof window.isTransjakartaActive === 'function' ? window.isTransjakartaActive() : (typeof window.isTransjakartaJalurActive === 'function' && (window.isTransjakartaJalurActive() || (typeof window.isTransjakartaHalteActive === 'function' && window.isTransjakartaHalteActive())))) || !!(document.getElementById('geotransLayerMaster') && document.getElementById('geotransLayerMaster').checked);
          else if (btnId === 'qlGunungTrack') isOn = typeof window.isGpxAnimationPlayerOpen === 'function' && window.isGpxAnimationPlayerOpen();
          else if (c.fn === toggleGhrsstSstAnomali) isOn = !!(_ghrsstLayer && map.hasLayer(_ghrsstLayer));
          else if (c.fn === toggleWofiLayer) isOn = wofiPanelOpen;
          btn.classList.toggle('active', isOn);
        } else {
          btn.classList.toggle('active', currentBasemapName === c.target);
        }
      });
    }

    document.addEventListener('DOMContentLoaded', function () {
      Object.keys(cfg).forEach(function (btnId) {
        var btn = document.getElementById(btnId);
        var c = cfg[btnId];
        if (!btn) return;
        if (c.type === 'layer-checkbox') {
          btn.addEventListener('change', function () {
            if (c.fn) c.fn(btn.checked);
            else {
              var targetCheckbox = document.getElementById(c.target);
              if (targetCheckbox) {
                targetCheckbox.checked = btn.checked;
                targetCheckbox.dispatchEvent(new Event('change'));
              }
            }
            syncToolbarState();
          });
          return;
        }
        btn.addEventListener('click', function () {
          if (c.type === 'geofarm-sheet') {
            if (typeof window.toggleGeoFarmPanel === 'function') window.toggleGeoFarmPanel();
          } else if (c.type === 'sheet') {
            if (typeof toggleHotspotSheet === 'function') toggleHotspotSheet();
            if (btnId === 'qlHotspot') {
              var hotspotSheet = document.getElementById('hotspot-sheet');
              var hotspotActive = !!(hotspotSheet && hotspotSheet.classList.contains('sheet-open') && !hotspotSheet.classList.contains('sheet-minimized'));
              setBaseMap(hotspotActive ? 'esri-dark-gray' : 'google-maps');
            }
          } else if (c.type === 'checkbox') {
            var cb = document.getElementById(c.target);
            if (cb) {
              cb.checked = !cb.checked;
              cb.dispatchEvent(new Event('change'));
              if (btnId === 'qlWind') setBaseMap(cb.checked ? 'esri-dark-gray' : 'google-maps');
            }
          } else if (c.type === 'toggle-fn') {
            var isOn = false;
            if (c.fn === toggleViirsNoaa20Layer) isOn = !!(viirsNoaa20Layer && map.hasLayer(viirsNoaa20Layer));
            else if (c.fn === toggleEcmwfFireLayer) isOn = !!(ecmwfFireLayer && map.hasLayer(ecmwfFireLayer));
            else if (c.fn === toggleRtrwLayer) isOn = Object.keys(rtrwLayers).some(function (name) { return map.hasLayer(rtrwLayers[name]); });
            else if (c.fn === toggleHujanLayer) isOn = typeof isHujanLayerActive === 'function' && isHujanLayerActive();
            else if (btnId === 'qlProvinsi') isOn = typeof isProvinceBoundaryActive === 'function' && isProvinceBoundaryActive();
            else if (btnId === 'qlTransportasi') isOn = (typeof window.isTransjakartaActive === 'function' ? window.isTransjakartaActive() : (typeof window.isTransjakartaJalurActive === 'function' && (window.isTransjakartaJalurActive() || (typeof window.isTransjakartaHalteActive === 'function' && window.isTransjakartaHalteActive())))) || !!(document.getElementById('geotransLayerMaster') && document.getElementById('geotransLayerMaster').checked);
            else if (btnId === 'qlGunungTrack') isOn = typeof window.isGpxAnimationPlayerOpen === 'function' && window.isGpxAnimationPlayerOpen();
            else if (c.fn === toggleGhrsstSstAnomali) isOn = !!(_ghrsstLayer && map.hasLayer(_ghrsstLayer));
            else if (c.fn === toggleWofiLayer) isOn = wofiPanelOpen;
            if (c.fn) c.fn(!isOn);
          } else {
            if (currentBasemapName === c.target) setBaseMap('google-maps');
            else setBaseMap(c.target);
          }
          syncToolbarState();
        });
      });
      syncToolbarState();
    });

    /* re-sync setiap 800ms supaya tombol selalu sinkron */
    setInterval(syncToolbarState, 800);
  })();

  window.createLegendWithToggle = function (container) {
    var wrap = document.createElement('div');
    wrap.className = 'legend-wrap legend-collapsed';
    var title = container.querySelector('[class$="-legend-title"]');
    if (title) {
      title.classList.add('legend-toggle');
      var icon = document.createElement('span');
      icon.className = 'legend-toggle-icon';
      icon.textContent = '\u25BE';
      title.appendChild(icon);
      title.addEventListener('click', function () {
        wrap.classList.toggle('legend-collapsed');
      });
    }
    wrap.appendChild(container);
    return wrap;
  };

  /* Helper: fly-to effect for markers and polygons */
  function flyToMarker(marker) {
    try {
      var latlng = marker.getLatLng();
      if (!latlng) return;
      var targetZoom = Math.max(map.getZoom(), 12);
      map.flyTo(latlng, targetZoom, { duration: 0.8 });
      if (marker.openPopup) setTimeout(function () { marker.openPopup(); }, 400);
    } catch (e) {}
  }

  function flyToPolygon(layer) {
    try {
      var bounds = null;
      if (typeof layer.getBounds === 'function') bounds = layer.getBounds();
      else if (layer.getLatLngs) bounds = L.latLngBounds(layer.getLatLngs());
      if (!bounds || !bounds.isValid()) return;
      map.flyToBounds(bounds.pad(0.12), { duration: 0.9 });
      if (layer.openPopup) setTimeout(function () { layer.openPopup(); }, 600);
    } catch (e) {}
  }

  /* ═══════════════════════════════════════════════
     UNIFIED LEGEND & SLIDER CONTAINERS
     ═══════════════════════════════════════════════ */

  var _unifiedLegendEl = null;
  var _unifiedLegendBody = null;
  var _unifiedSliderEl = null;

  var UnifiedLegendControl = L.Control.extend({
    options: { position: 'bottomleft' },
    onAdd: function () {
      _unifiedLegendEl = L.DomUtil.create('div', 'unified-legend-container legend-collapsed');
      var header = L.DomUtil.create('div', 'legend-header', _unifiedLegendEl);
      header.innerHTML = '<span>Legenda</span><span class="legend-toggle-icon">\u25BE</span>';
      header.addEventListener('click', function () {
        _unifiedLegendEl.classList.toggle('legend-collapsed');
      });
      _unifiedLegendBody = L.DomUtil.create('div', 'legend-body', _unifiedLegendEl);
      L.DomEvent.disableClickPropagation(_unifiedLegendEl);
      L.DomEvent.disableScrollPropagation(_unifiedLegendEl);
      return _unifiedLegendEl;
    }
  });
  new UnifiedLegendControl().addTo(map);

  var UnifiedSliderControl = L.Control.extend({
    options: { position: 'bottomcenter' },
    onAdd: function () {
      if (!map._controlCorners.bottomcenter) {
        map._controlCorners.bottomcenter = L.DomUtil.create('div', 'leaflet-bottom leaflet-center', map._controlContainer);
      }
      _unifiedSliderEl = L.DomUtil.create('div', 'unified-slider-container');
      _unifiedSliderEl.style.display = 'none';
      L.DomEvent.disableClickPropagation(_unifiedSliderEl);
      L.DomEvent.disableScrollPropagation(_unifiedSliderEl);
      return _unifiedSliderEl;
    }
  });
  new UnifiedSliderControl().addTo(map);

  window.addUnifiedLegend = function (id, domEl) {
    if (!_unifiedLegendBody) return;
    var existing = _unifiedLegendBody.querySelector('[data-legend-id="' + id + '"]');
    if (existing) existing.remove();
    var section = document.createElement('div');
    section.className = 'unified-legend-section';
    section.dataset.legendId = id;
    section.appendChild(domEl);
    _unifiedLegendBody.appendChild(section);
    _unifiedLegendEl.style.display = '';
    _unifiedLegendEl.classList.add('legend-collapsed');
  };

  window.removeUnifiedLegend = function (id) {
    if (!_unifiedLegendBody) return;
    var section = _unifiedLegendBody.querySelector('[data-legend-id="' + id + '"]');
    if (section) section.remove();
    if (_unifiedLegendBody.children.length === 0) _unifiedLegendEl.style.display = 'none';
  };

  window.addUnifiedSlider = function (id, title, domEl) {
    if (!_unifiedSliderEl) return;
    var existing = _unifiedSliderEl.querySelector('[data-slider-id="' + id + '"]');
    if (existing) existing.remove();
    var section = document.createElement('div');
    section.className = 'unified-slider-section';
    section.dataset.sliderId = id;
    if (title) {
      var header = document.createElement('div');
      header.className = 'unified-slider-header';
      header.textContent = title;
      section.appendChild(header);
    }
    section.appendChild(domEl);
    _unifiedSliderEl.appendChild(section);
    _unifiedSliderEl.style.display = '';
  };

  window.removeUnifiedSlider = function (id) {
    if (!_unifiedSliderEl) return;
    var section = _unifiedSliderEl.querySelector('[data-slider-id="' + id + '"]');
    if (section) section.remove();
    if (_unifiedSliderEl.children.length === 0) _unifiedSliderEl.style.display = 'none';
  };

  window.clearUnifiedLegend = function () {
    if (_unifiedLegendBody) { _unifiedLegendBody.innerHTML = ''; }
    if (_unifiedLegendEl) { _unifiedLegendEl.style.display = 'none'; _unifiedLegendEl.classList.remove('legend-collapsed'); }
  };

  window.clearUnifiedSlider = function () {
    if (_unifiedSliderEl) { _unifiedSliderEl.innerHTML = ''; _unifiedSliderEl.style.display = 'none'; }
  };

  /* ═══════════════════════════════════════
     GeoTools Bottom Sheet (FAB)
     ═══════════════════════════════════════ */

  /* ── GeoTools sheet ──
     Repo ini tidak punya build, jadi isi tab dipindah secara fisik
     dari #tab-geotools ke dalam sheet saat pertama dibuka dan dikembalikan
     saat ditutup. Sheet GeoFarm ikut terbawa karena #geotoolsTabGeoFarm
     juga anak dari #tab-geotools; panelnya sendiri position fixed, jadi
     tetap tampil di atas meski berkedalaman DOM-nya di dalam sheet. */
  window.SheetDrag && window.SheetDrag.register('geotools', {
    el: 'geotools-sheet',
    openClass: 'gs-sheet-open',
    minClass: 'gs-sheet-minimized',
    bodyOpen: 'geotools-sheet-open',
    bodyMin: 'geotools-sheet-minimized',
    handle: '.gs-sheet-handle',
    header: '.gs-sheet-head',
    minButton: '.gs-sheet-minimize',
    labelMin: 'Minimalkan',
    labelOpen: 'Perluas GeoTools',
    onOpen: function () {
      var body = document.getElementById('geotoolsSheetBody');
      var tabContent = document.getElementById('tab-geotools');
      var sheet = document.getElementById('geotools-sheet');
      if (!body || !tabContent || !sheet || sheet.dataset.moved) return;
      /* Lewati #geodata-panel-host secara eksplisit.
       *
       * Host itu milik sheet GeoData. Sekarang host-nya memang berada di
       * luar #tab-geotools, jadi while-loop biasa tidak akan menyentuhnya.
       * Tapi kalau suatu saat host_without sengaja dipindah ke dalam
       * #tab-geotools, loop ini akan menarik GeoData Analysis ke sheet
       * GeoTools - dan user akan melihat panel yang sama dua kali. Lewatinya
       * secara eksplisit supaya posisi host tidak lagi jadi hal yang rapuh.
       * childNodes disalin dulu supaya boleh menghapus sambil iterating. */
      var nodes = Array.prototype.slice.call(tabContent.childNodes);
      nodes.forEach(function (n) {
        if (n.nodeType === 1 && n.id === 'geodata-panel-host') return;
        body.appendChild(n);
      });
      sheet.dataset.moved = '1';
      if (window.DemnasDownload && typeof window.DemnasDownload.load === 'function') {
        window.DemnasDownload.load().catch(function () {});
      }
      if (typeof window.loadCctvData === 'function') {
        window.loadCctvData().then(function () {
          if (typeof window.renderCctvList === 'function') window.renderCctvList();
        }).catch(function (err) {
          console.warn('GeoWatch CCTV load failed on GeoFarm activation:', err);
        });
      }
    },
    onClose: function () {
      var body = document.getElementById('geotoolsSheetBody');
      var tabContent = document.getElementById('tab-geotools');
      var sheet = document.getElementById('geotools-sheet');
      if (!body || !tabContent || !sheet) return;
      if (typeof window.clearGeopanganLayers === 'function') {
        try { window.clearGeopanganLayers(); } catch (e) { /* lapis lain tetap jalan */ }
      }
      if (!sheet.dataset.moved) return;
      while (body.firstChild) tabContent.appendChild(body.firstChild);
      delete sheet.dataset.moved;
    }
  });

  function openGeotoolsSheet() { if (window.SheetDrag) window.SheetDrag.buka('geotools'); }
  function closeGeotoolsSheet() { if (window.SheetDrag) window.SheetDrag.close('geotools'); }
  function minimizeGeotoolsSheet() { if (window.SheetDrag) window.SheetDrag.toggleMinimize('geotools'); }
  function restoreGeotoolsSheet() { if (window.SheetDrag) window.SheetDrag.restore('geotools'); }
  window.openGeotoolsSheet = openGeotoolsSheet;
  window.closeGeotoolsSheet = closeGeotoolsSheet;
  window.minimizeGeotoolsSheet = minimizeGeotoolsSheet;
  window.restoreGeotoolsSheet = restoreGeotoolsSheet;

  /* ── GeoData Sheet (terpisah dari GeoTools) ──
   *
   * GeoData dulu jadi salah satu <option> di .geotools-dropdown, lalu
   * disembunyikan bersama dropdown-nya agar tidak terlihat "GeoFarm"
   * tertulis di atas isi GeoData. Dua masalah muncul dari situ:
   *
   *  1. Menyembunyikan dropdown ikut menghapus satu-satunya cara pindah tab,
   *     jadi user terjebak di GeoData dan tidak bisa melihat card lainnya.
   *  2. openGeotoolsMainTab() melepas .active dari SEMUA
   *     .geotools-main-tab-panel. Selama GeoData masih memakai kelas itu,
   *     memilih tab lain akan membuat GeoData ikut hilang - gejala yang
   *     sama, dari arah berbeda.
   *
   * Penyebabnya sama: GeoData diperlakukan sebagai tab GeoTools padahal
   * jalurnya sendiri (tombol FAB "GeoData"). Sekarang panelnya dipindah ke
   * #geodata-panel-host - di luar #tab-geotools - dengan kelas .geodata-panel,
   * dan punya sheet sendiri. Dropdown GeoTools tidak pernah perlu
   * disembunyikan lagi, jadi selalu tampil dan selalu bisa dipakai.
   *
   * Pola onOpen/onClose-nya sama persis dengan sheet GeoTools: memindahkan
   * isi host ke dalam body saat dibuka, dan mengembalikannya saat ditutup.
   * Karena host dan tab GeoTools terpisah di markup, keduanya tidak pernah
   * berebut elemen yang sama. */
  /* Sheet GeoData punya kelas sendiri, bukan milik GeoTools.
   *
   * bodyOpen/bodyMin PENTING: keduanya ditoggle ke <body> (lihat
   * setBody di sheet-drag.js). Kalau ikut memakai geotools-sheet-open,
   * membuka GeoData akan memasang kelas milik GeoTools di <body> - dan
   * menutup GeoData akan melepasnya, meski sheet GeoTools masih terbuka.
   * Sheet tabel, legenda, dan alat & ukur juga masing-masing punya
   * bodyOpen/bodyMin sendiri, jadi ini memang polanya.
   *
   * openClass/minClass juga milik GeoData sendiri karena seluruh aturan
   * .gs-sheet-* di app.css di-scope ke #geotools-sheet. Sheet GeoData tidak
   * akan dikenai satu pun aturan itu. */
  window.SheetDrag && window.SheetDrag.register('geodata', {
    el: 'geodata-sheet',
    openClass: 'geodata-sheet-open',
    minClass: 'geodata-sheet-minimized',
    bodyOpen: 'geodata-sheet-open',
    bodyMin: 'geodata-sheet-minimized',
    handle: '.geodata-sheet-handle',
    /* Di mobile, hanya pill handle yang memulai drag tinggi. Seluruh header
       jangan menjadi zona drag karena swipe/scroll di area judul dapat
       tertangkap sebagai gestur memperbesar sheet. */
    header: '.geodata-sheet-handle',
    minButton: '.geodata-sheet-minimize',
    labelMin: 'Minimalkan',
    labelOpen: 'Perluas GeoData',
    onOpen: function () {
      var body = document.getElementById('geodataSheetBody');
      var host = document.getElementById('geodata-panel-host');
      if (!body || !host) return;
      while (host.firstChild) body.appendChild(host.firstChild);
    },
    onClose: function () {
      var body = document.getElementById('geodataSheetBody');
      var host = document.getElementById('geodata-panel-host');
      if (!body || !host) return;
      while (body.firstChild) host.appendChild(body.firstChild);
    }
  });

  function openGeoDataSheet() { if (window.SheetDrag) window.SheetDrag.buka('geodata'); }
  function closeGeoDataSheet() { if (window.SheetDrag) window.SheetDrag.close('geodata'); }
  function minimizeGeoDataSheet() { if (window.SheetDrag) window.SheetDrag.toggleMinimize('geodata'); }
  function restoreGeoDataSheet() { if (window.SheetDrag) window.SheetDrag.restore('geodata'); }
  window.openGeoDataSheet = openGeoDataSheet;
  window.closeGeoDataSheet = closeGeoDataSheet;
  window.minimizeGeoDataSheet = minimizeGeoDataSheet;
  window.restoreGeoDataSheet = restoreGeoDataSheet;

  /* ── Export TIF FAB (viewport GeoTIFF) ── */
  function createExportTiffFAB() {
    if (!__fabItems) __fabItems = document.querySelector('.map-fab-items');
    if (!__fabItems) return;
    var item = L.DomUtil.create('button', 'map-fab-item export-tiff-fab');
    item.title = 'Export TIF';
    item.innerHTML = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>';
    __fabItems.appendChild(item);
    item.addEventListener('click', function (e) {
      e.stopPropagation();
      closeFAB();
      if (typeof window.exportViewportGeoTiff === 'function') window.exportViewportGeoTiff(item);
    });
  }

  /* ── GeoTools FAB Button ── */
  function createGeotoolsFAB() {
    if (!__fabItems) __fabItems = document.querySelector('.map-fab-items');
    if (!__fabItems) return;
    var item = L.DomUtil.create('button', 'map-fab-item geotools-sheet-btn');
    item.dataset.rkRequiresGoogleLogin = 'true';
    item.dataset.rkAuthFabId = 'geotools';
    item.title = 'GeoTools';
    item.innerHTML = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/></svg>';
    __fabItems.appendChild(item);
    item.addEventListener('click', function (e) {
      e.stopPropagation();
      closeFAB();
      openGeotoolsSheet();
    });
  }

  /* ── GeoData FAB Button ──
   *
   * Membuka sheet GeoTools langsung di tab GeoData, jadi pengguna tidak
   * harus membuka GeoTools dulu lalu memilih GeoData dari dropdown.
   * GeoData adalah tab yang paling sering dipakai (lihat komentar urutan
   * <option> di index.html), dan tombol ini adalah jalan 1-klik ke sana.
   *
   * Dua hal soal URUTANNYA perlu dijaga supaya isi tab dipindahkan sebelum
   * dropdown-nya dipakai:
   *
   *  1. openGeotoolsSheet() harus lebih dulu. Hook onOpen sheet ini
   *     memindahkan SELURUH isi #tab-geotools ke dalam #geotoolsSheetBody
   *     (sekali saja, lewat sheet.dataset.moved), dan <select
   *     class="geotools-dropdown"> ikut terbawa karena dia anak
   *     #tab-geotools. Sheet-nya sudah benar-benar terbuka saat
   *     SheetDrag.buka() kembali, jadi langkah kedua bisa langsung jalan -
   *     tidak perlu setTimeout seperti yang dipakai tombol shortcut di
   *     sidebar (yang harus lebih dulu membuka tab lewat openTab()).
   *
   *  2. openTab() sengaja TIDAK dipakai. Isi tab sudah pindah ke sheet,
   *     jadi membuka sidebar kiri hanya akan menampilkan tab kosong.
   *
   * Dropdown dicari ulang lewat querySelector setiap klik, bukan
   * disimpan sebagai reference: node-nya dipindahkan oleh hook onOpen,
   * bukan di-kloning, jadi reference yang disimpan sebelumnya tetap
   * benar - tapi querySelector juga aman bila sheet belum pernah dibuka.
   *
   * Ikon: silinder "database" (Feather). Dipilih supaya berbeda dari
   * lima ikon FAB yang sudah ada - kotak GeoTools, baki download Export
   * TIF, mata Gambar & Ukur, panel peta Legenda, dan kisi Semua Tabel.
   */
  function createGeoDataFAB() {
    if (!__fabItems) __fabItems = document.querySelector('.map-fab-items');
    if (!__fabItems) return;
    var item = L.DomUtil.create('button', 'map-fab-item geodata-fab');
    item.title = 'GeoData';
    item.innerHTML = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><ellipse cx="12" cy="5" rx="9" ry="3"/><path d="M21 12c0 1.66-4 3-9 3s-9-1.34-9-3"/><path d="M3 5v14c0 1.66 4 3 9 3s9-1.34 9-3V5"/></svg>';
    __fabItems.appendChild(item);
    item.addEventListener('click', function (e) {
      e.stopPropagation();
      closeFAB();
      /* Satu panggilan saja. GeoData punya sheet sendiri (register 'geodata'
       * di atas), jadi tidak ada dropdown yang perlu disetel, tidak ada
       * panel yang perlu diaktifkan manual, dan tidak ada kelas sembunyi
       * yang perlu dilepas.
       *
       * openTab() juga tidak dipakai: isi tab sudah dipindahkan ke sheet,
       * jadi membuka sidebar kiri hanya menampilkan tab kosong. */
      openGeoDataSheet();
    });
  }

  /* ── Pin Pintar FAB Button ── */
  function createGeoIntelFAB() {
    if (!__fabItems) __fabItems = document.querySelector('.map-fab-items');
    if (!__fabItems || __fabItems.querySelector('.geointel-fab')) return;
    var item = L.DomUtil.create('button', 'map-fab-item geointel-fab');
    item.type = 'button';
    item.title = 'Pin Pintar';
    item.setAttribute('aria-label', 'Pasang Pin Pintar');
    item.innerHTML = '<svg viewBox="0 0 24 24" width="23" height="23" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.5"/><path d="M19 2v4M17 4h4"/></svg>';
    __fabItems.appendChild(item);
    item.addEventListener('click', function (e) {
      e.stopPropagation();
      closeFAB();
      if (window.GeoLokasi && typeof window.GeoLokasi.pasangPin === 'function') {
        item.classList.add('is-placing');
        item.title = 'Klik peta untuk memasang pin';
        window.GeoLokasi.pasangPin();
      }
    });
  }

  /* ── Active Layers FAB Button ──
     Tombol pembuka panel Layer Aktif; ditempel tepat di kiri tombol
     "Semua Tabel" karena keduanya mengelola isi layer (permintaan
     2026-11-01). Badge angka di pojok tombol menunjukkan jumlah layer
     aktif. */
  function createActiveLayersFAB() {
    if (!__fabItems) __fabItems = document.querySelector('.map-fab-items');
    if (!__fabItems) return;
    var item = L.DomUtil.create('button', 'map-fab-item al-fab');
    item.title = 'Layer Aktif';
    item.innerHTML = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 17 12 22 22 17"/><polyline points="2 12 12 17 22 12"/></svg><span class="al-fab-count" id="alFabCount" hidden>0</span>';
    __fabItems.appendChild(item);
    item.addEventListener('click', function (e) {
      e.stopPropagation();
      closeFAB();
      openActiveLayersSidebar();
    });
    updateActiveLayersBadge();
  }

  /* ── Attribute Table Picker on Unified Search ── */
  function createAttrTableFAB() {
    var searchInner = document.querySelector('#unifiedSearch .unified-search-inner');
    var aiButton = document.getElementById('aiAnalysisBtn');
    if (!searchInner || searchInner.querySelector('.attr-table-search-btn')) return;
    var item = L.DomUtil.create('button', 'attr-table-search-btn');
    item.type = 'button';
    item.title = 'Semua Tabel';
    item.setAttribute('aria-label', 'Buka Semua Tabel');
    item.innerHTML = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="2" ry="2"/><line x1="3" y1="9" x2="21" y2="9"/><line x1="3" y1="15" x2="21" y2="15"/><line x1="9" y1="3" x2="9" y2="21"/><line x1="15" y1="3" x2="15" y2="21"/></svg>';
    if (aiButton && aiButton.parentNode === searchInner) aiButton.after(item);
    else searchInner.appendChild(item);
    item.addEventListener('click', function (e) {
      e.stopPropagation();
      if (typeof window.openAttrTablePicker === 'function') window.openAttrTablePicker();
    });
  }

  /* ═══════════════════════════════════════
     Layer Catalog Dropdown
     ═══════════════════════════════════════ */

  /* Katalog ATR/BPN hanya menyajikan Zona Nilai Tanah untuk identifikasi
     klik. Persil Nasional memakai entri tile terpisah. */
  var BHUMI_IDENTIFY_TEMPLAYERS = [
    { layer: "umum:ZNTRANGE", label: "Zona Nilai Tanah" }
  ];
  /* Tidak mengaktifkan layer identifikasi tematik secara otomatis.
     Pengguna dapat memilih layer yang dibutuhkan dari katalog; pilihan
     yang pernah disimpan tetap dipulihkan dari localStorage. */
  var BHUMI_IDENTIFY_CORE = [];
  var BHUMI_IDENTIFY_STORAGE_KEY = 'ruangkita-bhumi-identify-layers';

  var tomTomTrafficLayer = null;
  window.toggleTomTomTraffic = function (visible) {
    var refreshButton = document.getElementById('quickLayerRefresh');
    if (refreshButton) refreshButton.hidden = !visible;
    if (typeof map === 'undefined' || !map || !window.L) return;
    if (visible) {
      if (!tomTomTrafficLayer) {
        tomTomTrafficLayer = L.tileLayer(
          'https://api.tomtom.com/traffic/map/4/tile/flow/reduced-sensitivity/{z}/{x}/{y}.png?key=QXxGNAzqnVkPP81bsqpTCbEfHceX9FHA',
          { minZoom: 0, maxZoom: 22, opacity: 0.8, attribution: '&copy; TomTom' }
        );
      }
      if (!map.hasLayer(tomTomTrafficLayer)) tomTomTrafficLayer.addTo(map);
    } else if (tomTomTrafficLayer && map.hasLayer(tomTomTrafficLayer)) {
      map.removeLayer(tomTomTrafficLayer);
    }
  };

  var LAYER_CATALOG_DATA = [
    {
      cat: 'Basemap',
      type: 'basemap',
      groups: [
        {
          group: 'Peta Vector',
          layers: [
            { id: 'google-maps', label: 'Google Maps' },
            { id: 'osm', label: 'Open Street Map' },
            { id: 'rupabumi', label: 'Rupabumi Indonesia' },
            { id: 'esri-dark-gray', label: 'Esri Dark Gray' },
            { id: 'esri-topo', label: 'Esri Topographic' },
            { id: 'esri-terrain', label: 'Esri Terrain' },
            { id: 'esri-street', label: 'Esri Street' },
            { id: 'esri-shaded-relief', label: 'Esri Shaded Relief' },
            { id: 'esri-physical', label: 'Esri Physical' },
            { id: 'esri-natgeo', label: 'Esri National Geographic' }
          ]
        },
        {
          group: 'Citra Satelit',
          layers: [
            { id: 'esri-satellite', label: 'Esri Satellite' },
            { id: 'google-satellite-kh', label: 'Google Satellite' },
            /* Peta Dasar ATR/BPN disembunyikan dari Katalog Layer 2026-11-01
               (permintaan user). Layer-nya masih didefinisikan dan bisa
               ditampilkan lagi -- hapus flagnya, pulihkan juga entri pin
               di _defaultPinnedLayers dan removedCatalogLayerIds. */
            { id: 'petadasar-bpn', label: 'Peta Dasar ATR/BPN', hidden: true },
            { id: 'landsat-agriculture', label: 'Landsat Agriculture' },
            { id: 'landsat-agriculture-v2', label: 'Landsat Agriculture (v2)' },
            { id: 'bmkg-himawari', label: 'Himawari-9 IR (BMKG)' },
            { id: 'bmkg-himawari-nc', label: 'Himawari-9 Natural Color (BMKG)' },
            { id: 'bmkg-himawari-wv', label: 'Himawari-9 Water Vapor (BMKG)' },
            { id: 'bmkg-himawari-rp', label: 'Himawari-9 Rainfall (BMKG)' },
            { id: 'bmkg-himawari-sw', label: 'Himawari-9 Shortwave IR (BMKG)' },
            { id: 'bmkg-himawari-sm', label: 'Himawari-9 SST (BMKG)' },
            { id: 'bmkg-himawari-va', label: 'Himawari-9 Volcanic Ash (BMKG)' },
            { id: 'bmkg-himawari-vs', label: 'Himawari-9 Visible (BMKG)' },
            { id: 'bmkg-himawari-fd', label: 'Himawari-9 Full Disk (BMKG)' },
            { id: 'bmkg-himawari-hires', label: 'Himawari-9 Hi-Res (BMKG)' },
            { id: 'bmkg-gk2a', label: 'GK-2A IR (BMKG)' },
            { id: 'bmkg-gk2a-wv', label: 'GK-2A Water Vapor (BMKG)' },
            { id: 'bmkg-gk2a-rp', label: 'GK-2A Rainfall (BMKG)' },
            { id: 'modis-terra', label: 'MODIS Terra (NASA)' },
            { id: 'modis-aqua', label: 'MODIS Aqua (NASA)' },
            { id: 'viirs-noaa20', label: 'VIIRS NOAA-20 (NASA)' },
            { id: 'viirs-noaa21', label: 'VIIRS NOAA-21 (NASA)' },
            { id: 'viirs-snpp', label: 'VIIRS SNPP (NASA)' },
            { id: 'oci-pace', label: 'OCI PACE (NASA)' },
            { id: 'noaa-true-color', label: 'NOAA True Color' },
            { id: 'noaa-goes-ir', label: 'NOAA GOES IR' },
            { id: 'nowcoast-visible-imagery', label: 'NOAA Visible Imagery' },
            { id: 'sentinel1-rtc', label: 'Sentinel-1 RTC (ESA)' },
            { id: 'sentinel2', label: 'Sentinel-2 (ESA)' },
            { id: 'sentinel2-l1c', label: 'Sentinel-2 L1C (Esri, terbaru)' },
            { id: 'eox-s2cloudless-2024', label: 'Sentinel-2 Cloudless 2024 (EOX)' },
            { id: 'eox-blackmarble', label: 'NASA Black Marble (EOX)' },
            { id: 'eox-terrain-light', label: 'Terrain Light (EOX)' }
          ]
}
    ],
  },
  {
    /* Jaringan bus TransJakarta dan Trans Jogja. Masing-masing punya
     * modul dan panel kendali sendiri. */
      cat: 'Transportasi',
      layers: [
        { id: 'toggleTomTomTraffic', label: 'Arus Lalu Lintas (TomTom)' },
        { id: 'toggleTransjakarta', label: 'TransJakarta Network' },
        { id: 'toggleTransjogja', label: 'TransJogja Network' }
      ]
    },
    {
      cat: 'Ketahanan Pangan',
      subcats: [
        { subcat: 'Kerawanan pangan', layers: [
          { id: 'toggleFsvaLayer', label: 'FSVA 2025 (Badan Pangan)' }
        ]},
        { subcat: 'Kawasan tanaman pangan', layers: [
          { id: 'arcgis-kawasan-padi', label: 'Kawasan Padi (KEMENTAN)' },
          { id: 'arcgis-kawasan-jagung', label: 'Kawasan Jagung (KEMENTAN)' },
          { id: 'arcgis-kawasan-kedelai', label: 'Kawasan Kedelai (KEMENTAN)' }
        ]},
        { subcat: 'Standing Crop (SISCrop)', layers: [
          { id: 'brmp-provitas', label: 'Provitas Pangan (KEMENTAN)' },
          { id: 'brmp-ip', label: 'Indeks Pertanaman (KEMENTAN)' },
          { id: 'brmp-sc', label: 'Fase Pertanaman Padi (KEMENTAN)' }
        ]},
        { subcat: 'Pasar dan layanan pangan', layers: [
          { id: 'toggleSebaranPasar', label: 'Sebaran Pasar Indonesia' },
          { id: 'toggleSppgSebaranLayer', label: 'Sebaran SPPG Indonesia' },
          { id: 'toggleSppgDistrictLayer', label: 'SPPG per Kabupaten/Kota' },
          { id: 'toggleSppgLayer', label: 'SPPG Indonesia (SISMONBGN)' }
         ]},
        { subcat: 'Layanan penyuluhan', layers: [
          { id: 'bpp-indonesia', label: 'Balai Penyuluhan Pertanian (BPP) Indonesia' }
         ]},
        { subcat: 'Sumber air (Kementerian PU)', layers: [
          { id: 'arcgis-sumber-air-bendung', label: 'Bendung' },
          { id: 'arcgis-sumber-air-bendungan-operasional', label: 'Bendungan Operasional' },
          { id: 'arcgis-sumber-air-danau', label: 'Danau' },
          { id: 'arcgis-sumber-air-embung', label: 'Embung' },
          { id: 'arcgis-sumber-air-mata-air', label: 'Mata Air' },
          { id: 'arcgis-sumber-air-situ', label: 'Situ' },
          { id: 'arcgis-sumber-air-sumur', label: 'Sumur' }
        ]}
       ]
     },
      {
        cat: 'OPT Pertanian',
      subcats: [
          { subcat: 'Rekap Serangan OPT — Padi', layers: [
            { id: 'opt-padi-penggerek', label: 'Penggerek Batang' },
            { id: 'opt-padi-wbc', label: 'Wereng Batang Cokelat (WBC)' },
            { id: 'opt-padi-tikus', label: 'Tikus' },
            { id: 'opt-padi-blas', label: 'Blas' },
            { id: 'opt-padi-kresek', label: 'Kresek' },
            { id: 'opt-padi-tungro', label: 'Tungro' },
            { id: 'opt-padi-kerdil', label: 'Kerdil Rumput' }
          ]},
          { subcat: 'Rekap Serangan OPT — Jagung', layers: [
            { id: 'opt-jagung-lalat', label: 'Lalat Bibit' },
            { id: 'opt-jagung-penggerek', label: 'Penggerek Batang' },
            { id: 'opt-jagung-tikus', label: 'Tikus' },
            { id: 'opt-jagung-blay', label: 'Blai' },
            { id: 'opt-jagung-penggerek-tongkol', label: 'Penggerek Tongkol' },
            { id: 'opt-jagung-ulat-litura', label: 'Ulat Grayak Litura' },
            { id: 'opt-jagung-ulat-frugiperda', label: 'Ulat Grayak Frugiperda' }
          ]},
          { subcat: 'Rekap Serangan OPT — Kedelai', layers: [
            { id: 'opt-kedelai-tikus', label: 'Tikus' },
            { id: 'opt-kedelai-penggerek-polong', label: 'Penggerek Polong' },
            { id: 'opt-kedelai-penggulung', label: 'Penggulung Daun' },
            { id: 'opt-kedelai-ulat-litura', label: 'Ulat Grayak Litura' },
            { id: 'opt-kedelai-ulat-jengkal', label: 'Ulat Jengkal' }
          ]},
          { subcat: 'Kategori Wilayah Serangan OPT — Padi (Musim Hujan)', layers: [
            { id: 'kategori-opt-hujan-penggerek-batang', label: 'Penggerek Batang' },
            { id: 'kategori-opt-hujan-wereng-batang-cokelat', label: 'Wereng Batang Cokelat' },
            { id: 'kategori-opt-hujan-tikus', label: 'Tikus' },
            { id: 'kategori-opt-hujan-blas', label: 'Blas' },
            { id: 'kategori-opt-hujan-kresek', label: 'Kresek' },
            { id: 'kategori-opt-hujan-tungro', label: 'Tungro' },
            { id: 'kategori-opt-hujan-kerdil-rumput', label: 'Kerdil Rumput' }
          ]},
          { subcat: 'Kategori Wilayah Serangan OPT — Padi (Musim Kemarau)', layers: [
            { id: 'kategori-opt-kemarau-penggerek-batang', label: 'Penggerek Batang' },
            { id: 'kategori-opt-kemarau-wereng-batang-cokelat', label: 'Wereng Batang Cokelat' },
            { id: 'kategori-opt-kemarau-tikus', label: 'Tikus' },
            { id: 'kategori-opt-kemarau-blas', label: 'Blas' },
            { id: 'kategori-opt-kemarau-kresek', label: 'Kresek' },
            { id: 'kategori-opt-kemarau-tungro', label: 'Tungro' },
            { id: 'kategori-opt-kemarau-kerdil-rumput', label: 'Kerdil Rumput' }
          ]},
          { subcat: 'Kategori Endemis OPT — Cengkeh', layers: [
            { id: 'optp-cengkeh-penggerek-batang', label: 'Penggerek Batang (Nothopeus sp.)' }
          ]},
          { subcat: 'Kategori Endemis OPT — Jambu Mete', layers: [
            { id: 'optp-jambu-mete-ulat-kipat', label: 'Ulat Kipat' },
            { id: 'optp-jambu-mete-kepik-penghisap', label: 'Kepik Penghisap (Helopeltis sp.)' },
            { id: 'optp-jambu-mete-wereng-pucuk', label: 'Wereng Pucuk (Sanurus sp.)' }
          ]},
          { subcat: 'Kategori Endemis OPT — Kakao', layers: [
            { id: 'optp-kakao-penggerek-buah-kakao', label: 'Penggerek Buah Kakao' },
            { id: 'optp-kakao-kepik-penghisap-buah', label: 'Kepik Penghisap Buah (Helopeltis sp.)' },
            { id: 'optp-kakao-penyakit-vascular-streak-dieback', label: 'Penyakit Vascular Streak Dieback (VSD)' },
            { id: 'optp-kakao-penyakit-busuk-buah', label: 'Penyakit Busuk Buah' }
          ]},
          { subcat: 'Kategori Endemis OPT — Kapas', layers: [
            { id: 'optp-kapas-heliothis-sp', label: 'Heliothis sp.' }
          ]},
          { subcat: 'Kategori Endemis OPT — Karet', layers: [
            { id: 'optp-karet-jamur-akar-putih', label: 'Jamur Akar Putih' },
            { id: 'optp-karet-gugur-daun-pestalotiopsis', label: 'Gugur Daun Pestalotiopsis' },
            { id: 'optp-karet-gugur-daun-colletotrichum', label: 'Gugur Daun Colletotrichum' },
            { id: 'optp-karet-penyakit-bidang-sadap', label: 'Penyakit Bidang Sadap' },
            { id: 'optp-karet-jamur-upas', label: 'Jamur Upas' },
            { id: 'optp-karet-rayap', label: 'Rayap' }
          ]},
          { subcat: 'Kategori Endemis OPT — Kelapa', layers: [
            { id: 'optp-kelapa-oryctes-rhinoceros', label: 'Oryctes rhinoceros' },
            { id: 'optp-kelapa-brontispa-longissima', label: 'Brontispa longissima' },
            { id: 'optp-kelapa-belalang-padang', label: 'Belalang Padang (Sexava spp.)' },
            { id: 'optp-kelapa-aspidiotus-destructor', label: 'Aspidiotus destructor' },
            { id: 'optp-kelapa-busuk-pucuk-kelapa', label: 'Busuk Pucuk Kelapa (Phytophthora palmivora)' }
          ]},
          { subcat: 'Kategori Endemis OPT — Kelapa Sawit', layers: [
            { id: 'optp-kelapa-sawit-ulat-api', label: 'Ulat Api' },
            { id: 'optp-kelapa-sawit-babi-hutan', label: 'Babi Hutan' },
            { id: 'optp-kelapa-sawit-tikus', label: 'Tikus' },
            { id: 'optp-kelapa-sawit-busuk-pangkal-batang', label: 'Busuk Pangkal Batang' }
          ]},
          { subcat: 'Kategori Endemis OPT — Kopi', layers: [
            { id: 'optp-kopi-penggerek-batang-kopi', label: 'Penggerek Batang Kopi' },
            { id: 'optp-kopi-karat-daun', label: 'Karat daun (Hemileia vastatrix)' },
            { id: 'optp-kopi-kutu-putih', label: 'Kutu Putih' }
          ]},
          { subcat: 'Kategori Endemis OPT — Lada', layers: [
            { id: 'optp-lada-busuk-pangkal-batang', label: 'Busuk Pangkal Batang' },
            { id: 'optp-lada-dasynus-piperis', label: 'Dasynus piperis' },
            { id: 'optp-lada-lophobaris-piperis', label: 'Lophobaris piperis' },
            { id: 'optp-lada-penyakit-kuning', label: 'Penyakit Kuning (nematoda)' },
            { id: 'optp-lada-keriting-daun', label: 'Keriting Daun' },
            { id: 'optp-lada-jamur-pirang', label: 'Jamur Pirang' }
          ]},
          { subcat: 'Kategori Endemis OPT — Nilam', layers: [
            { id: 'optp-nilam-ulat-daun', label: 'Ulat Daun' },
            { id: 'optp-nilam-budok', label: 'Budok' },
            { id: 'optp-nilam-busuk-batang', label: 'Busuk Batang' },
            { id: 'optp-nilam-belalang', label: 'Belalang' }
          ]},
          { subcat: 'Kategori Endemis OPT — Pala', layers: [
            { id: 'optp-pala-penyakit-busuk-buah', label: 'Penyakit Busuk Buah' },
            { id: 'optp-pala-hama-penggerek-batang', label: 'Hama Penggerek Batang' }
          ]},
          { subcat: 'Kategori Endemis OPT — Sagu', layers: [
            { id: 'optp-sagu-oryctes-rhinoceros', label: 'Oryctes rhinoceros' },
            { id: 'optp-sagu-babi-hutan', label: 'Babi Hutan' },
            { id: 'optp-sagu-artona-catoxantha', label: 'Artona catoxantha' }
          ]},
          { subcat: 'Kategori Endemis OPT — Tebu', layers: [
            { id: 'optp-tebu-tikus', label: 'Tikus (Rattus sp.)' },
            { id: 'optp-tebu-uret', label: 'Uret (Lepidiota stigma)' },
            { id: 'optp-tebu-penggerek-pucuk', label: 'Penggerek Pucuk (Scirpophaga sp.)' },
            { id: 'optp-tebu-penggerek-batang', label: 'Penggerek Batang (Chilo sp.)' },
            { id: 'optp-tebu-luka-api', label: 'Luka Api' }
          ]},
          { subcat: 'Kategori Endemis OPT — Teh', layers: [
            { id: 'optp-teh-helopeltis-sp', label: 'Helopeltis sp.' },
            { id: 'optp-teh-cacar-daun-teh', label: 'Cacar Daun Teh' },
            { id: 'optp-teh-wereng-pucuk-teh', label: 'Wereng Pucuk Teh' }
          ]},
          { subcat: 'Kategori Endemis OPT — Tembakau', layers: [
            { id: 'optp-tembakau-lanas', label: 'Lanas' },
            { id: 'optp-tembakau-spodoptera-sp', label: 'Spodoptera sp.' },
            { id: 'optp-tembakau-myzus-sp', label: 'Myzus sp.' },
            { id: 'optp-tembakau-tobacco-mosaic-virus', label: 'Tobacco Mosaic Virus (TMV)' },
            { id: 'optp-tembakau-aphis-sp', label: 'Aphis sp.' },
            { id: 'optp-tembakau-heliothis-sp', label: 'Heliothis sp.' }
          ]},
          { subcat: 'Kategori Endemis OPT — Vanili', layers: [
            { id: 'optp-vanili-busuk-batang', label: 'Busuk Batang' }
          ]},
          { subcat: 'Rekap Serangan OPT — Aneka Cabai', layers: [
            { id: 'opth-cabai-antraknosa', label: 'Antraknosa (Colletotrichum spp.)' },
            { id: 'opth-cabai-lalat-buah', label: 'Lalat Buah (Bactrocera spp.)' },
            { id: 'opth-cabai-layu-fusarium', label: 'Layu Fusarium (Fusarium oxysporum)' },
            { id: 'opth-cabai-trips', label: 'Trips (Thrips spp.)' },
            { id: 'opth-cabai-virus-keriting', label: 'Virus Keriting' },
            { id: 'opth-cabai-virus-kuning', label: 'Virus Kuning' }
          ]},
          { subcat: 'Rekap Serangan OPT — Bawang Merah', layers: [
            { id: 'opth-bawang-merah-embun-tepung', label: 'Embun Tepung (Perenospora destructor)' },
            { id: 'opth-bawang-merah-lalat-pengorok-daun', label: 'Lalat Pengorok Daun (Liriomyza sp.)' },
            { id: 'opth-bawang-merah-mati-pucuk', label: 'Mati Pucuk (Phytophora sp.)' },
            { id: 'opth-bawang-merah-trotol-bercak-ungu', label: 'Trotol/Bercak Ungu (Alternaria porri)' },
            { id: 'opth-bawang-merah-ulat-bawang', label: 'Ulat Bawang (Spodoptera exigua)' }
          ]}
        ]
      },
    {
      cat: 'Bencana & Risiko',
      layers: [
        { id: 'toggleLatestEarthquake', label: 'Gempa Terbaru (BMKG)' },
        { id: 'toggleSignificantMarkers', label: '15 Gempa M 5.0+ (BMKG)' },
        { id: 'toggleFeltMarkers', label: '15 Gempa Dirasakan (BMKG)' },
        { id: 'toggleFaultLayer', label: 'Patahan Indonesia (BNPB)' },
        { id: 'toggleFaultLayerNew', label: 'Patahan Indonesia Baru (PUSGEN 2024)' },
        { id: 'toggleWorldPlatesLayer', label: 'Zona Patahan Dunia (USGS)' },
        /* Gempa NTT and Finite Fault NTT removed */
        { id: 'toggleJalurEvakuasi', label: 'Jalur Evakuasi (BNPB)' },
        { id: 'toggleHistoryGempa', label: 'Riwayat Gempa BMKG' },
        { id: 'toggleKatalogGempa', label: 'Katalog Gempa BMKG' },
        { id: 'toggleHistoricalQuakes', label: 'Katalog Gempa Global (USGS)' },
        { id: 'toggleSensorSeismic', label: 'Sensor Seismic BMKG' },
        { id: 'toggleSensorGlobal', label: 'Sensor Global (GEOFON)' },
        { id: 'toggleViirsHotspots', label: 'Hotspot VIIRS (Global)' },
        { id: 'toggleModisHotspots48', label: 'Hotspot MODIS (48 Jam)' },
        { id: 'toggleModisHotspots7d', label: 'Hotspot MODIS (7 Hari)' }
      ]
    },
    {
      cat: 'Lingkungan & Laut',
      subcats: [
        { subcat: 'Laut', layers: [
          { id: 'toggleChlorophyllOverlay', label: 'Chlorophyll-a Laut (NASA)' },
          { id: 'toggleParOverlay', label: 'PAR - Radiasi Fotosintesis (NASA)' },
          { id: 'toggleGhrsstSstAnomali', label: 'SST Anomaly (GHRSST MUR)' }
        ]},
        { subcat: 'Aerosol', layers: [
          { id: 'omi-aerosol-index', label: 'UV Aerosol Index (OMI/Aura)' },
          { id: 'omi-aod-abs', label: 'Absorbing AOD Near-UV (OMI/Aura)' },
          { id: 'omi-modis-terra-aod', label: 'Aerosol Optical Depth (MODIS Terra)' },
          { id: 'omi-modis-aqua-aod', label: 'Aerosol Optical Depth (MODIS Aqua)' }
        ]},
        { subcat: 'SO\u2082', layers: [
          { id: 'omi-so2', label: 'SO\u2082 Lower Troposphere (OMI/Aura)' },
          { id: 'omi-so2-pbl', label: 'SO\u2082 Planetary Boundary Layer (OMI/Aura)' },
          { id: 'omps-noaa20-so2-lt', label: 'SO\u2082 Lower Troposphere (OMPS NOAA-20)' }
        ]},
        { subcat: 'NO\u2082', layers: [
          { id: 'omi-no2', label: 'NO\u2082 Tropospheric Column (OMI/Aura)' }
        ]}
      ]
    },
    {
      cat: 'Cuaca, Iklim & Kualitas Udara',
      subcats: [
        { subcat: 'Prakiraan cuaca dan kondisi laut', layers: [
          { id: 'toggleWindRgb', label: 'Wind Speed and Direction (GFS)' },
          { id: 'toggleRhRgb', label: 'Relative Humidity (GFS)' },
          { id: 'toggleTp24Rgb', label: 'Total Precipitation 24 Jam (GFS)' },
          { id: 'togglePm25Rgb', label: 'PM2.5 Air Quality (BMKG PCM)' },
          { id: 'toggleHthRgb', label: 'Hari Tanpa Hujan (BMKG HTH)' },
          { id: 'toggleBmkgPrecip10days', label: 'Prakiraan Hujan 10 Hari (BMKG)' },
          { id: 'toggleCuacaPerairanLayer', label: 'Cuaca Perairan (BMKG)' },
          { id: 'toggleCuacaPelabuhanLayer', label: 'Cuaca Pelabuhan (BMKG)' },
          { id: 'toggleMaritimeAngin', label: 'Angin Laut (Wind Speed)' },
          { id: 'toggleMaritimeGelombang', label: 'Tinggi Gelombang' },
          { id: 'toggleMaritimeSwell', label: 'Swell (Primary Swell)' },
          { id: 'toggleMaritimeWindSea', label: 'Gelombang Angin (Wind Sea)' }
        ]},
        { subcat: 'Kualitas Udara', layers: [
          { id: 'toggleAirVisualPm25', label: 'PM2.5 (AirVisual)' },
          { id: 'toggleAirVisualPm10', label: 'PM10 (AirVisual)', dataAttr: 'airvisual-pm10' },
          { id: 'toggleAirVisualO3', label: 'O3 - Ozon (AirVisual)', dataAttr: 'airvisual-o3' },
          { id: 'toggleAirVisualNo2', label: 'NO2 - Nitrogen Dioksida (AirVisual)', dataAttr: 'airvisual-no2' },
          { id: 'toggleAirVisualSo2', label: 'SO2 - Sulfur Dioksida (AirVisual)', dataAttr: 'airvisual-so2' },
          { id: 'toggleAirVisualCo', label: 'CO - Karbon Monoksida (AirVisual)', dataAttr: 'airvisual-co' },
          { id: 'toggleOpenaqPm25', label: 'PM2.5 (OpenAQ)' },
          { id: 'toggleOpenaqPm10', label: 'PM10 (OpenAQ)' },
          { id: 'toggleOpenaqPm1', label: 'PM1 (OpenAQ)' },
          { id: 'toggleSipongiAqms', label: 'AQMS (SiPongi)' }
        ]},
        { subcat: 'Indeks kekeringan SPI (curah hujan)', layers: [
          { id: 'toggleSpi1m', label: 'SPI 1 Bulan' },
          { id: 'toggleSpi3m', label: 'SPI 3 Bulan' },
          { id: 'toggleSpi6m', label: 'SPI 6 Bulan' },
          { id: 'toggleSpi9m', label: 'SPI 9 Bulan' },
          { id: 'toggleSpi12m', label: 'SPI 12 Bulan' }
        ]},
        { subcat: 'Indeks kekeringan SPEI (curah hujan dan suhu)', layers: [
          { id: 'toggleSpei1m', label: 'SPEI 1 Bulan' },
          { id: 'toggleSpei3m', label: 'SPEI 3 Bulan' },
          { id: 'toggleSpei6m', label: 'SPEI 6 Bulan' },
          { id: 'toggleSpei9m', label: 'SPEI 9 Bulan' },
          { id: 'toggleSpei12m', label: 'SPEI 12 Bulan' }
        ]},
        { subcat: 'Pengamatan iklim BMKG', layers: [
          { id: 'toggleBmkgCurahHujan', label: 'Curah Hujan (BMKG)' },
          { id: 'toggleBmkgHariHujan', label: 'Hari Hujan (BMKG)' },
          { id: 'toggleBmkgNormalHujan', label: 'Normal Curah Hujan Bulanan (BMKG)' }
        ]}
      ]
    },
    {
      cat: 'Peringatan Dini Cuaca (Nowcasting BMKG)',
      layers: [
        { id: 'bmkg-nowcasting-0', label: 'Batas Provinsi' },
        { id: 'bmkg-nowcasting-1', label: 'Batas Kabupaten/Kota' },
        { id: 'bmkg-nowcasting-2', label: 'Nowcasting Aktif' }
      ]
    },
    {
      cat: 'Hutan, Lahan & Konservasi',
      layers: [
        { id: 'toggleConcessionsLayer', label: 'Konsesi (GFW)' },
        { id: 'toggleProtectedLayer', label: 'Kawasan Konservasi (WDPA)' },
        { id: 'toggleMangroveLayer', label: 'Mangrove (GMW v3)' },
        { id: 'togglePeatlandLayer', label: 'Lahan Gambut (GFW)' },
        { id: 'toggleKawasanHutanLayer', label: 'Kawasan Hutan (ESDM)' },
        { id: 'toggleGambutLayer', label: 'Lahan Gambut (SIMONTANA)' },
        { id: 'toggleKhLayer', label: 'Kawasan Hutan (Kemenhut)' },
        { id: 'arcgis-simontana-pl8300', label: 'PL 8300 (SIMONTANA)' },
        { id: 'kwshutan-planologi', label: 'Kawasan Hutan 250K Juni 2026 (Planologi)' },
        { id: 'togglePippibLayer', label: 'PIPPIB 2023 Periode I' },
        { id: 'toggleSawitNasionalLayer', label: 'Sawit Nasional' },
        { id: 'toggleSawitPerkebunanLayer', label: 'Sawit dan Perkebunan' },
        { id: 'toggleRehabDasLayer', label: 'Rehab DAS' },
        { id: 'togglePerkebunanPl24Layer', label: 'Perkebunan PL24' },
        { id: 'toggleRktnSumateraLayer', label: 'RKTN Sumatera' },
        { id: 'toggleRktnSulawesiLayer', label: 'RKTN Sulawesi' },
        { id: 'toggleRktnPapuaLayer', label: 'RKTN Papua' },
        { id: 'toggleRktnMalukuLayer', label: 'RKTN Maluku' },
        { id: 'toggleRktnKalimantanLayer', label: 'RKTN Kalimantan' },
        { id: 'toggleRktnJawaLayer', label: 'RKTN Jawa' },
        { id: 'toggleRktnBaliNtLayer', label: 'RKTN Bali & NT' }
      ]
    },
    {
      cat: 'Geologi & Tanah',
      subcats: [
        { subcat: 'Geologi', layers: [
          { id: 'toggleGeologiArcGISOnline', label: 'Peta Geologi Yogyakarta (ArcGIS)' },
          { id: 'toggleJenisTanahJateng', label: 'Jenis Tanah Jawa Tengah (ArcGIS)' },
          { id: 'toggleGeologiBNPB', label: 'Peta Geologi (BNPB)' },
          { id: 'toggleVolcanoLayer', label: 'Gunung Api Indonesia (PVMBG)' },
          { id: 'toggleKrbGunungApi', label: 'Kawasan Rawan Bencana Gunung Api (BIG)' },
          { id: 'toggleKrbTitik', label: 'Gas Vulkanik Gunung Api (BIG)' },
          { id: 'togglePetaGeologi', label: 'Peta Geologi (BIG)' },
          { id: 'toggleGeostruktur', label: 'Geologi Geostruktur (BIG)' },
          { id: 'togglePatahanAktif', label: 'Patahan Aktif 1:50K (BIG)' },
          { id: 'toggleLikuifaksi', label: 'Kerentanan Likuifaksi (BIG)' },
          { id: 'toggleKarst', label: 'Kawasan Bentang Alam Karst (BIG)' },
          { id: 'toggleEkoregion', label: 'Bentang Lahan Indonesia' },
          { id: 'toggleBouguerBMKG', label: 'Anomali Bouguer Indonesia (BMKG)' }
        ]},
        { subcat: 'Peta tanah global (ISee / Purdue)', layers: [
          { id: 'isee-soil-orders', label: 'Soil Orders Global' },
          { id: 'isee-soil-moisture', label: 'Soil Moisture Regimes Global' },
          { id: 'isee-soil-temperature', label: 'Soil Temperature Regimes Global' },
          { id: 'isee-soil-hillshade', label: 'Hillshade Global' },
          { id: 'isee-soil-boundaries', label: 'Batas Administrasi Global' },
          { id: 'isee-soil-labels', label: 'Label Administrasi Global' }
        ]},
        { subcat: 'Jenis dan sifat tanah (WRB / ISRIC)', layers: [
          { id: 'toggleHwsdIndonesia', label: 'Jenis Tanah Indonesia (HWSD v2.01)' },
          { id: 'isric-soil-wrb', label: 'WRB — Kelas tanah paling mungkin' },
          { id: 'isric-soil-bdod', label: 'Bulk density · 0–5 cm' },
          { id: 'isric-soil-cec', label: 'Kapasitas tukar kation (CEC) · 0–5 cm' },
          { id: 'isric-soil-cfvo', label: 'Fragmen kasar volumetrik · 0–5 cm' },
          { id: 'isric-soil-clay', label: 'Kandungan liat · 0–5 cm' },
          { id: 'isric-soil-nitrogen', label: 'Nitrogen · 0–5 cm' },
          { id: 'isric-soil-phh2o', label: 'pH tanah dalam H₂O · 0–5 cm' },
          { id: 'isric-soil-sand', label: 'Kandungan pasir · 0–5 cm' },
          { id: 'isric-soil-silt', label: 'Kandungan debu · 0–5 cm' },
          { id: 'isric-soil-soc', label: 'Karbon organik tanah · 0–5 cm' },
          { id: 'isric-soil-ocs', label: 'Stok karbon organik · 0–30 cm' },
          { id: 'isric-soil-ocd', label: 'Kerapatan karbon organik · 0–5 cm' },
          { id: 'isric-soil-wv1500', label: 'Kadar air volumetrik · 1500 kPa · 0–5 cm' },
          { id: 'isric-soil-wv0033', label: 'Kadar air volumetrik · 33 kPa · 0–5 cm' },
          { id: 'isric-soil-wv0010', label: 'Kadar air volumetrik · 10 kPa · 0–5 cm' }
        ]}
      ]
    },
    {
      /* Persil Tanah ATR/BPN. Layer ini sengaja hanya tersedia lewat
       * Katalog Layer -- GeoPortal Hub memakai katalog WMS lain yang
       * tidak memuat BHUMI. Hidden: kategori ini belum ditampilkan. */
      cat: 'Pertanahan & ATR/BPN',
      hidden: true,
      layers: [
        { id: 'toggleBumiPersilLayer', label: 'Persil Tanah (BHUMI)' },
        { id: 'toggleGistaruPersilLayer', label: 'Persil Tanah (GISTARU)' }
      ]
    },
    {
      /* Persil Nasional (ATRBPN). */
      cat: 'Persil Nasional (ATRBPN)',
      hidden: true,
      subcats: [
        { subcat: 'Peta Pertanahan', layers: [
          { id: 'toggleBhumiPersilNasionalLayer', label: 'Persil Nasional (BHUMI)' },
          { id: 'toggleBhumiPersilQgisLocalLayer', label: 'Persil Nasional (QGIS lokal)' }
        ]},
        { subcat: 'Layer Tematik BHUMI', layers: BHUMI_IDENTIFY_TEMPLAYERS.map(function(t) {
          return { id: 'bhumi-identify:' + t.layer, label: t.label };
        })}
      ]
    },
    {
      cat: 'SITR JAWA TIMUR',
      subcats: [
        { subcat: 'Pola ruang & kawasan', layers: [
          { id: 'sitr-wms-5', label: 'Batas Administrasi Area' },
          { id: 'sitr-wms-6', label: 'Rencana Pola Ruang' },
          { id: 'sitr-wms-7', label: 'Rencana Pola Ruang (Kab/Kota)' },
          { id: 'sitr-wms-28', label: 'Rencana Pola Ruang (Jawa Timur)' },
          { id: 'sitr-wms-44', label: 'Rencana Kawasan Agropolitan (Kab/Kota)' },
          { id: 'sitr-wms-45', label: 'Rencana Kawasan Lindung (Kab/Kota)' },
          { id: 'sitr-wms-59', label: 'Kawasan Pertahanan & Keamanan (Kab/Kota)' },
          { id: 'sitr-wms-62', label: 'Rencana Wilayah Pelayanan (Kab/Kota)' },
          { id: 'sitr-wms-72', label: 'Batas Unit Lingkungan (Kab/Kota)' },
          { id: 'sitr-wms-81', label: 'Wilayah Perencanaan (Kab/Kota)' },
          { id: 'sitr-wms-86', label: 'Kawasan Industri & Rawan Banjir, Erosi (Kab/Kota)' },
          { id: 'sitr-wms-87', label: 'Kawasan Industri (Kab/Kota)' },
          { id: 'sitr-wms-88', label: 'Rencana Kawasan Strategis Ekonomi (Kab/Kota)' },
          { id: 'sitr-wms-90', label: 'Rencana Pariwisata (Kab/Kota)' },
          { id: 'sitr-wms-91', label: 'Rencana Pengembangan Wilayah (Kab/Kota)' },
          { id: 'sitr-wms-92', label: 'Rencana Rute Wisata (Kab/Kota)' },
          { id: 'sitr-wms-100', label: 'Rencana Pola Ruang (Kab/Kota)' },
          { id: 'sitr-wms-103', label: 'Pola Ruang (Kab/Kota) Percobaan' },
          { id: 'sitr-wms-108', label: 'Kawasan Strategis' },
          { id: 'sitr-wms-118', label: 'Rencana Pola Ruang Kab/Kota Perda 2023' },
          { id: 'sitr-wms-120', label: 'KKPRL Perda 10/2023 — RTRW Provinsi' }
        ]},
        { subcat: 'Transportasi', layers: [
          { id: 'sitr-wms-12', label: 'Sistem Jaringan Jalan' },
          { id: 'sitr-wms-26', label: 'Bandar Udara' },
          { id: 'sitr-wms-29', label: 'Stasiun KA' },
          { id: 'sitr-wms-32', label: 'Sistem Jaringan Jalan (Kab/Kota)' },
          { id: 'sitr-wms-37', label: 'Sistem Jaringan Jalan Tol' },
          { id: 'sitr-wms-40', label: 'Rencana Bandara (Kab/Kota)' },
          { id: 'sitr-wms-41', label: 'Rencana Terminal (Kab/Kota)' },
          { id: 'sitr-wms-51', label: 'Rencana Jalur Pelayaran (Kab/Kota)' },
          { id: 'sitr-wms-52', label: 'Rencana Jalur Penerbangan (Kab/Kota)' },
          { id: 'sitr-wms-54', label: 'Rencana Rel Kereta Api (Kab/Kota)' },
          { id: 'sitr-wms-63', label: 'Rencana Jaringan Jalan Lingkar Utara (Kab/Kota)' },
          { id: 'sitr-wms-64', label: 'Rencana Jaringan Pedestarian (Kab/Kota)' },
          { id: 'sitr-wms-65', label: 'Rencana Pengembangan Pintu Perlintasan KA (Kab/Kota)' },
          { id: 'sitr-wms-66', label: 'Rencana Prasarana Transportasi (Kab/Kota)' },
          { id: 'sitr-wms-77', label: 'Rencana Titik Jaringan Transportasi (Kab/Kota)' },
          { id: 'sitr-wms-79', label: 'Rencana Area Jaringan Jalan Tol (Kab/Kota)' },
          { id: 'sitr-wms-80', label: 'Rencana Toll Gate (Kab/Kota)' },
          { id: 'sitr-wms-82', label: 'Rencana ORR (Kab/Kota)' },
          { id: 'sitr-wms-83', label: 'Rencana IRR (Kab/Kota)' },
          { id: 'sitr-wms-84', label: 'Rencana Jaringan Jalan (Kab/Kota)' },
          { id: 'sitr-wms-94', label: 'Rencana Pelabuhan Penyeberangan (Kab/Kota)' },
          { id: 'sitr-wms-95', label: 'Rencana Pelabuhan (Kab/Kota)' },
          { id: 'sitr-wms-96', label: 'Rencana Rel Double Track (Kab/Kota)' },
          { id: 'sitr-wms-97', label: 'Rencana Rel Konservasi (Kab/Kota)' },
          { id: 'sitr-wms-98', label: 'Rencana Stasiun KA (Kab/Kota)' },
          { id: 'sitr-wms-99', label: 'Rencana Pelabuhan Ikan (Kab/Kota)' },
          { id: 'sitr-wms-101', label: 'Rencana Titik Rel Kereta Api Konservasi (Kab/Kota)' },
          { id: 'sitr-wms-102', label: 'Rencana Terminal Barang (Kab/Kota)' },
          { id: 'sitr-wms-104', label: 'Bandar Udara (Testing)' },
          { id: 'sitr-wms-107', label: 'Infrastruktur Transportasi' },
          { id: 'sitr-wms-117', label: 'Sistem Jaringan Transportasi' }
        ]},
        { subcat: 'Energi & telekomunikasi', layers: [
          { id: 'sitr-wms-20', label: 'Sistem Jaringan Energi' },
          { id: 'sitr-wms-21', label: 'Jaringan Gas dan Minyak' },
          { id: 'sitr-wms-38', label: 'Rencana Jaringan Gas (Kab/Kota)' },
          { id: 'sitr-wms-42', label: 'Rencana Jaringan Listrik (Kab/Kota)' },
          { id: 'sitr-wms-43', label: 'Rencana SUTET' },
          { id: 'sitr-wms-49', label: 'Rencana Telematika (Kab/Kota)' },
          { id: 'sitr-wms-50', label: 'Rencana Gardu Induk (Kab/Kota)' },
          { id: 'sitr-wms-55', label: 'Rencana Sistem Jaringan Telekomunikasi (Kab/Kota)' },
          { id: 'sitr-wms-60', label: 'Rencana SUTT (Kab/Kota)' },
          { id: 'sitr-wms-73', label: 'BTS (Kab/Kota)' },
          { id: 'sitr-wms-74', label: 'Rencana Titik Sistem Jaringan Telekomunikasi' },
          { id: 'sitr-wms-76', label: 'Rencana Titik Jaringan Listrik (Kab/Kota)' },
          { id: 'sitr-wms-89', label: 'Rencana Menara Bersama (Kab/Kota)' },
          { id: 'sitr-wms-109', label: 'Rencana Jaringan Telekomunikasi' },
          { id: 'sitr-wms-110', label: 'Sistem Infrastruktur Energi' },
          { id: 'sitr-wms-114', label: 'Sistem Jaringan Energi' }
        ]},
        { subcat: 'Sumber daya air & drainase', layers: [
          { id: 'sitr-wms-19', label: 'Sumber Mata Air' },
          { id: 'sitr-wms-35', label: 'Sistem Drainase (Kab/Kota)' },
          { id: 'sitr-wms-39', label: 'Rencana Saluran Irigasi (Kab/Kota)' },
          { id: 'sitr-wms-48', label: 'Perencanaan Sistem Penyediaan Air Minum (Kab/Kota)' },
          { id: 'sitr-wms-53', label: 'Rencana Jaringan Air Bersih (Kab/Kota)' },
          { id: 'sitr-wms-56', label: 'Rencana Sumber Daya Air (Kab/Kota)' },
          { id: 'sitr-wms-71', label: 'Rencana Saluran (Kab/Kota)' },
          { id: 'sitr-wms-75', label: 'Rencana Titik Jaringan Air Bersih (Kab/Kota)' },
          { id: 'sitr-wms-78', label: 'Rencana SPAM (Kab/Kota)' },
          { id: 'sitr-wms-93', label: 'SSWP (Kab/Kota)' },
          { id: 'sitr-wms-112', label: 'Sistem Infrastruktur Sumber Daya Air' },
          { id: 'sitr-wms-116', label: 'Sistem Jaringan Sumber Daya Air' }
        ]},
        { subcat: 'Permukiman & prasarana', layers: [
          { id: 'sitr-wms-15', label: 'Sistem Jaringan Prasarana Lainnya' },
          { id: 'sitr-wms-25', label: 'Sistem Perkotaan' },
          { id: 'sitr-wms-33', label: 'Sistem Perkotaan (Kab/Kota)' },
          { id: 'sitr-wms-61', label: 'Rencana Sistem Perkotaan (Kab/Kota)' },
          { id: 'sitr-wms-111', label: 'Sistem Infrastruktur Prasarana Lain' },
          { id: 'sitr-wms-113', label: 'Sistem Pusat Permukiman' },
          { id: 'sitr-wms-115', label: 'Sistem Jaringan Prasarana Lain' }
        ]},
        { subcat: 'Persampahan & IPAL', layers: [
          { id: 'sitr-wms-36', label: 'Sistem Jaringan Persampahan (Kab/Kota)' },
          { id: 'sitr-wms-46', label: 'Rencana Cakupan Persampahan (Kab/Kota)' },
          { id: 'sitr-wms-47', label: 'Rencana Persampahan TPA (Kab/Kota)' },
          { id: 'sitr-wms-67', label: 'Rencana IPAL (Kab/Kota)' },
          { id: 'sitr-wms-68', label: 'Rencana Area Persampahan TPA (Kab/Kota)' },
          { id: 'sitr-wms-69', label: 'Rencana Persampahan TPS (Kab/Kota)' }
        ]}
      ]
    },
    {
      cat: 'Citra Udara (BIG)',
      subcats: (function () {
        var g = (typeof window.getFuCatalogGroups === 'function')
          ? window.getFuCatalogGroups()
          : { main: [], ctsrt: [], fu: [], digital: [] };
        var main = g.main && g.main.length ? g.main : [
          { id: 'toggleFuPadang', label: 'Foto Udara Padang 0715 (BIG)' },
          { id: 'toggleFuKendari', label: 'Foto Udara Kendari 2024 (BIG)' },
          { id: 'toggleFuBitung', label: 'Foto Udara Bitung 2024 (BIG)' },
          { id: 'toggleFuMakassar', label: 'Foto Udara Makassar 2024 (BIG)' },
          { id: 'toggleFuPlanetScope', label: 'Basemap PlanetScope Des 2025 (BIG)' }
        ];
        return [
          { subcat: 'Utama', layers: main },
          { subcat: 'Citra CTSRT', layers: g.ctsrt || [] },
          { subcat: 'Arsip Foto Udara', layers: g.fu || [] },
          { subcat: 'Peta Digital', layers: g.digital || [] }
        ];
      })()
    },
{
      cat: 'Lahan Baku Sawah',
      layers: [
        { id: 'arcgis-vt-cetak-sawah-2016-2024', label: 'Cetak Sawah 2016–2024 (ArcGIS AP1)' },
        { id: 'arcgis-vt-lbs-2024-ap1', label: 'Lahan Baku Sawah 2024 (ArcGIS AP1)' },
        { id: 'toggleSawahGislinerLayer', label: 'Lahan Sawah Dilindungi (ATR/BPN)' },
        { id: 'toggleSawahDilindungi', label: 'Lahan Sawah Dilindungi 50K (BIG)' },
        { id: 'toggleSawahNasional50k', label: 'Lahan Baku Sawah 50K (BIG)' },
        { id: 'arcgis-vt-lbs-2024', label: 'Lahan Baku Sawah 2024 (Vektor)' },
        { id: 'arcgis-sawah-2023', label: 'Lahan Baku Sawah 2023' },
        { id: 'arcgis-vt-lbs-2019', label: 'Lahan Baku Sawah 2019 (Vektor)' },
        { id: 'arcgis-sawah-2019', label: 'Lahan Baku Sawah 2019' },
        ]
    },
    {
      cat: 'Tutupan Lahan Global',
      subcats: [
        { subcat: 'Komposit tutupan lahan', layers: [
          { id: 'glcluc-composite2020', label: 'Komposit tutupan lahan 2020' },
          { id: 'glcluc-composite2000', label: 'Komposit tutupan lahan 2000' }
        ]},
        { subcat: 'Hutan & tutupan pohon', layers: [
          { id: 'glcluc-forest', label: 'Tutupan pohon (hutan)' }
        ]},
        { subcat: 'Lahan pertanian', layers: [
          { id: 'glcluc-cropland', label: 'Lahan pertanian' },
          { id: 'glcluc-cropland-invert', label: 'Lahan pertanian (inversi)' },
          { id: 'glcluc-crop03', label: 'Lahan pertanian 2003' },
          { id: 'glcluc-crop07', label: 'Lahan pertanian 2007' },
          { id: 'glcluc-crop11', label: 'Lahan pertanian 2011' },
          { id: 'glcluc-crop15', label: 'Lahan pertanian 2015' },
          { id: 'glcluc-crop19', label: 'Lahan pertanian 2019' },
          { id: 'glcluc-cropchange-only', label: 'Perubahan lahan pertanian' }
        ]},
        { subcat: 'Permukiman & bangunan', layers: [
          { id: 'glcluc-builtup', label: 'Permukiman & bangunan' },
          { id: 'glcluc-builtup-2', label: 'Permukiman & bangunan v2' }
        ]},
        { subcat: 'Air, salju & tutupan khusus', layers: [
          { id: 'glcluc-water', label: 'Air' },
          { id: 'glcluc-snow', label: 'Salju & es' }
        ]},
        { subcat: 'Perubahan tutupan lahan', layers: [
          { id: 'glcluc-change-mask', label: 'Mask perubahan tutupan lahan (2000-2020)' },
          { id: 'glcluc-change-hill', label: 'Hillshade perubahan tutupan lahan' }
        ]},
        { subcat: 'Natural Lands (NatLand)', layers: [
          { id: 'natland-classes', label: 'NatLand — tutupan lahan (kelas)' },
          { id: 'natland-binary', label: 'NatLand — alam vs non-alam' }
        ]}
      ]
    },
    {
      cat: 'Elevasi & Relief',
      layers: [
        { id: 'toggleHillshade', label: 'Relief Permukaan (HILLSHADE)' },
        { id: 'toggleBatnas', label: 'Kedalaman Laut (BATNAS)' },
        { id: 'toggleProvinceBoundary', label: 'Batas Provinsi (PBF)' },
        { id: 'toggleBmkgTimezone', label: 'Batas Wilayah Waktu (BMKG)' },
        { id: 'toggleTollRoad', label: 'Jalan Tol Pulau Jawa' },
        { id: 'toggleNationalRoad', label: 'Jalan Nasional' },
        { id: 'toggleEoxOverlay', label: 'Labels Overlay (EOX)' }
      ]
    },
    {
      cat: 'Hak Guna Usaha (HGU)',
      layers: [
        { id: 'toggleHguVectorTiles', label: 'Peta HGU Indonesia' }
      ]
    }
  ];

  var hguVectorTileUrl = 'https://tiles-ap1.arcgis.com/sb13gykJzgyLZHGd/arcgis/rest/services/HGU/VectorTileServer';
  var hguVectorTileLayer = null;
  window.toggleHguVectorTiles = function (visible) {
    if (!visible) {
      if (hguVectorTileLayer && typeof map !== 'undefined' && map && map.hasLayer(hguVectorTileLayer)) map.removeLayer(hguVectorTileLayer);
      return;
    }
    if (!hguVectorTileLayer) {
      var vectorTileLayer = L.esri && L.esri.Vector && L.esri.Vector.vectorTileLayer;
      if (!vectorTileLayer) {
        if (typeof window.showToast === 'function') window.showToast('Plugin peta vektor ArcGIS belum tersedia.', 'error');
        return;
      }
      hguVectorTileLayer = vectorTileLayer(hguVectorTileUrl, { opacity: 0.85 });
      hguVectorTileLayer.on('error', function () {
        if (typeof window.showToast === 'function') window.showToast('Layer HGU gagal dimuat dari server ArcGIS.', 'error');
      });
    }
    if (typeof map !== 'undefined' && map && !map.hasLayer(hguVectorTileLayer)) hguVectorTileLayer.addTo(map);
  };

  /* Katalog layanan BIG RBI Hosted. Daftar layanan dimuat saat aplikasi
     berjalan agar isi katalog mengikuti direktori resmi BIG. */
  var bigHostedArcgisServices = Object.create(null);
  var bigHostedArcgisLayers = Object.create(null);
  var BIG_HOSTED_SERVICES_URL = 'https://geoservices.big.go.id/rbi/rest/services/Hosted?f=pjson';
  window.toggleBigHostedService = function (id, visible) {
    var service = bigHostedArcgisServices[id];
    if (!service || typeof map === 'undefined' || !map) return;
    var layer = bigHostedArcgisLayers[id];
    if (!visible) {
      if (layer && map.hasLayer(layer)) map.removeLayer(layer);
      return;
    }
    if (!layer) {
      var url = service.url;
      if (service.type === 'VectorTileServer') {
        var vectorTileLayer = L.esri && L.esri.Vector && L.esri.Vector.vectorTileLayer;
        if (!vectorTileLayer) {
          if (typeof window.showToast === 'function') window.showToast('Plugin peta vektor ArcGIS belum tersedia.', 'error');
          return;
        }
        layer = L.esri.Vector.vectorTileLayer(url, { opacity: 0.85 });
      } else if (service.type === 'FeatureServer') {
        if (!(L.esri && L.esri.featureLayer)) {
          if (typeof window.showToast === 'function') window.showToast('Plugin FeatureServer ArcGIS belum tersedia.', 'error');
          return;
        }
        layer = L.esri.featureLayer({ url: url + '/0', simplifyFactor: 0.5, precision: 5 });
      }
      if (!layer) return;
      bigHostedArcgisLayers[id] = layer;
      if (typeof layer.on === 'function') layer.on('error', function () {
        if (typeof window.showToast === 'function') window.showToast('Layer BIG gagal dimuat dari server.', 'error');
      });
    }
    if (!map.hasLayer(layer)) layer.addTo(map);
  };
  function registerBigHostedServices(directory) {
    var services = Array.isArray(directory) ? directory : directory && directory.services || [];
    var typeLabels = {
      VectorTileServer: 'Peta Tile Vektor',
      FeatureServer: 'Data Fitur',
      SceneServer: 'Scene 3D'
    };
    var groups = Object.create(null);
    services.forEach(function (service, index) {
      if (!service || !service.name || !typeLabels[service.type]) return;
      var id = 'big-hosted-' + index;
      var servicePath = service.name.split('/').map(encodeURIComponent).join('/');
      var url = 'https://geoservices.big.go.id/rbi/rest/services/' + servicePath + '/' + service.type;
      bigHostedArcgisServices[id] = { type: service.type, url: url };
      if (!groups[service.type]) groups[service.type] = [];
      groups[service.type].push({
        id: id,
        label: service.name.replace(/^Hosted\//, '') + (service.type === 'SceneServer' ? ' (3D)' : ''),
        unavailable: service.type === 'SceneServer'
      });
    });
    var subcats = Object.keys(typeLabels).filter(function (type) { return groups[type] && groups[type].length; })
      .map(function (type) { return { subcat: typeLabels[type], layers: groups[type] }; });
    if (subcats.length && typeof window.registerDynamicLayerCategory === 'function') {
      window.registerDynamicLayerCategory({ signature: 'big-hosted-rbi-services', title: 'BIG · RBI Hosted', insertAfter: 'Foto Udara & Peta BIG', subcats: subcats });
    }
  }

  /* Data disertakan sebagai skrip lokal agar katalog tetap tersedia saat
     halaman dibuka langsung dari file://, yang memblokir fetch lokal. */
  setTimeout(function () {
    registerBigHostedServices(window.BIG_RBI_HOSTED_SERVICES || []);
  }, 0);

  fetch(BIG_HOSTED_SERVICES_URL).then(function (response) {
    if (!response.ok) throw new Error('HTTP ' + response.status);
    return response.json();
  }).then(registerBigHostedServices).catch(function (error) {
    console.warn('[BIG RBI] Direktori layanan gagal dimuat; memakai daftar lokal:', error);
    registerBigHostedServices(window.BIG_RBI_HOSTED_SERVICES || []);
  });

  /* Katalog layanan VectorTileServer milik ArcGIS Online. Direktori servis
     dimuat saat aplikasi berjalan supaya seluruh layanan akun ikut masuk
     kategori baru tanpa menyalin daftar URL satu per satu ke katalog. */
  var hostedArcgisVectorTiles = Object.create(null);
  var hostedArcgisVectorTileLayers = Object.create(null);
  var HOSTED_ARCGIS_SERVICES_URL = 'https://tiles-ap1.arcgis.com/sb13gykJzgyLZHGd/arcgis/rest/services/?f=json';
  window.toggleHostedArcgisVectorTile = function (id, visible) {
    var url = hostedArcgisVectorTiles[id];
    if (!url || typeof map === 'undefined' || !map) return;
    var layer = hostedArcgisVectorTileLayers[id];
    if (!visible) {
      if (layer && map.hasLayer(layer)) map.removeLayer(layer);
      return;
    }
    if (!layer) {
      var vectorTileLayer = L.esri && L.esri.Vector && L.esri.Vector.vectorTileLayer;
      if (!vectorTileLayer) {
        if (typeof window.showToast === 'function') window.showToast('Plugin peta vektor ArcGIS belum tersedia.', 'error');
        return;
      }
      layer = hostedArcgisVectorTileLayers[id] = vectorTileLayer(url, { opacity: 0.85 });
      layer.on('error', function () {
        if (typeof window.showToast === 'function') window.showToast('Layer gagal dimuat dari server ArcGIS.', 'error');
      });
    }
    if (!map.hasLayer(layer)) layer.addTo(map);
  };
  fetch(HOSTED_ARCGIS_SERVICES_URL).then(function (response) {
    if (!response.ok) throw new Error('HTTP ' + response.status);
    return response.json();
  }).then(function (directory) {
    var services = (directory && directory.services || []).filter(function (service) {
      return service && service.name && service.type === 'VectorTileServer' && service.url;
    });
    var layers = services.map(function (service, index) {
      var id = 'arcgis-hosted-vector-' + index;
      hostedArcgisVectorTiles[id] = service.url;
      return { id: id, label: service.name };
    });
    if (layers.length && typeof window.registerDynamicLayerCategory === 'function') {
      window.registerDynamicLayerCategory({
        signature: 'arcgis-hosted-vector-tiles',
        title: 'TEMATIK PERTANIAN',
        subcat: 'Layanan VectorTileServer',
        layers: layers
      });
    }
  }).catch(function (error) {
    console.warn('[ArcGIS Online] Katalog VectorTileServer tidak dapat dimuat:', error);
  });

  /* Citra satelit dan sensor pengamatan bumi tetap berada di Peta Dasar
     agar dapat dipilih sebagai basemap. Foto udara BIG dikelompokkan terpisah. */
  (function organizeImageryLayers() {
    var bigIndex = LAYER_CATALOG_DATA.findIndex(function (category) { return category.cat === 'Citra Udara & Peta BIG'; });
    if (bigIndex >= 0) {
      var big = LAYER_CATALOG_DATA[bigIndex];
      big.cat = 'Foto Udara & Peta BIG';
      (big.subcats || []).forEach(function (group) {
        if (group.subcat === 'Arsip Foto Udara') group.subcat = 'Foto udara dan arsip';
      });
    }

    var terrain = LAYER_CATALOG_DATA.find(function (category) { return category.cat === 'Elevasi & Tutupan Lahan'; });
    var boundaries = [];
    var roads = [];
    if (terrain && terrain.layers) {
      terrain.layers = terrain.layers.filter(function (layer) {
        if (layer.id === 'toggleProvinceBoundary' || layer.id === 'toggleBmkgTimezone') { boundaries.push(layer); return false; }
        if (layer.id === 'toggleTollRoad' || layer.id === 'toggleNationalRoad') { roads.push(layer); return false; }
        return true;
      });
    }
    var transport = LAYER_CATALOG_DATA.find(function (category) { return category.cat === 'Transportasi'; });
    if (transport && roads.length) transport.layers = transport.layers.concat(roads);
    /* Kategori "Batas & Referensi Wilayah" diminta diletakkan paling bawah
       (2026-10-31), bukan lagi tepat setelah "Foto Udara & Peta BIG".
       Kategori dinamis (IGTPR, GeoPortal Hub) di-push ke akhir array saat
       katalog pertama dibuka, jadi buildLayerCatalog() mengulang penataan
       ini setiap kali katalog dirender. */
    if (boundaries.length) {
      LAYER_CATALOG_DATA.push({ cat: 'Batas & Referensi Wilayah', layers: boundaries });
    }
    var wilkerstatInsertAfter = LAYER_CATALOG_DATA.findIndex(function (category) { return category.cat === 'Transportasi'; });
    var wilkerstatCategory = {
      cat: 'BPS & Statistik Wilayah',
      layers: [{ id: 'bps-wilkerstat-desa-2025', label: 'Batas Desa 2025 (Wilkerstat · BPS)' }]
    };
    if (wilkerstatInsertAfter >= 0) LAYER_CATALOG_DATA.splice(wilkerstatInsertAfter + 1, 0, wilkerstatCategory);
    else LAYER_CATALOG_DATA.unshift(wilkerstatCategory);
  })();

  var LAYER_CATALOG_DESCRIPTIONS = {
    'BPS & Statistik Wilayah': 'Batas desa tahun 2025 dari Wilkerstat Badan Pusat Statistik.',
    'Peta Dasar': 'Peta untuk orientasi dan mencari lokasi. Pilih satu sebagai latar peta.',
    'Foto Udara & Peta BIG': 'Foto udara dan produk peta BIG untuk melihat detail kondisi wilayah.',
    'Batas & Referensi Wilayah': 'Batas administrasi dan pembagian wilayah yang membantu menemukan lokasi atau membandingkan data antarwilayah.',
    'Geologi & Tanah': 'Informasi batuan, struktur bumi, jenis tanah, dan sifat tanah.',
    'Transportasi': 'Jaringan jalan dan rute transportasi umum.',
    'Pertanian & Ketahanan Pangan': 'Lahan pertanian, komoditas, serta organisme pengganggu tanaman (OPT), yaitu hama dan penyakit tanaman, juga kondisi dan layanan pangan.',
    'ATRBPN': 'Layer resmi BHUMI (ATR/BPN): Persil Nasional dan Zona Nilai Tanah. Saat aktif, klik peta untuk melihat atribut pada titik tersebut.',
    'SITR Jawa Timur': 'Sistem Informasi Tata Ruang Provinsi Jawa Timur (Pemprov Jatim). 93 layer perencanaan tata ruang — pola ruang RTRW/Perda, jaringan transportasi, energi, telekomunikasi, sumber daya air, permukiman, dan persampahan — dalam enam kelompok. Klik layer untuk menampilkan; peta otomatis menuju Jawa Timur.',
    'Bencana & Risiko': 'Kejadian bencana, sumber bahaya, pemantauan, dan informasi kesiapsiagaan.',
    'Lingkungan & Laut': 'Ekosistem, kondisi perairan, dan indikator kualitas lingkungan.',
    'Cuaca, Iklim & Kualitas Udara': 'Prakiraan dan pengamatan cuaca, pola iklim, kekeringan, serta polutan udara.',
    'Hutan, Lahan & Konservasi': 'Kawasan hutan, lahan gambut, perkebunan, dan kawasan lindung.',
    'Elevasi & Tutupan Lahan': 'Ketinggian dan bentuk permukaan bumi, kedalaman laut, serta jenis tutupan lahan.',
    'Tutupan Lahan Global (UMD GLAD)': 'Tutupan lahan global 30 m dari UMD GLAD Land & Carbon Lab (Landsat): komposit 2000 & 2020, hutan, lahan pertanian, permukiman, air, salju, perubahan tutupan lahan, serta kawasan alam NatLand.',
    'Hak Guna Usaha (HGU)': 'Peta HGU dari ArcGIS VectorTileServer. Data ditampilkan sebagai tile vektor; atribut fitur tidak tersedia melalui katalog ini.'
  };

  (function placeGeologyAfterBasemap() {
    var geologyIndex = LAYER_CATALOG_DATA.findIndex(function (category) { return category.cat === 'Geologi & Tanah'; });
    var basemapIndex = LAYER_CATALOG_DATA.findIndex(function (category) { return category.cat === 'Peta Dasar'; });
    if (geologyIndex < 0 || basemapIndex < 0 || geologyIndex === basemapIndex + 1) return;
    var geologyCategory = LAYER_CATALOG_DATA.splice(geologyIndex, 1)[0];
    basemapIndex = LAYER_CATALOG_DATA.findIndex(function (category) { return category.cat === 'Peta Dasar'; });
    LAYER_CATALOG_DATA.splice(basemapIndex + 1, 0, geologyCategory);
  })();

  var _layerCatalogOpen = false;
  var _layerCatalogState = {};
  var _geoportalCatalogIds = Object.create(null);
  var _pinnedLayers = [];
  var PINNED_MAX = 10;
  var _pinStorageKey = 'ruangkita-pinned-layers';

  function loadPinnedLayers() {
    try {
      var raw = localStorage.getItem(_pinStorageKey);
      if (raw) {
        var arr = JSON.parse(raw);
        if (Array.isArray(arr)) _pinnedLayers = arr.slice(0, PINNED_MAX);
      }
    } catch (e) { _pinnedLayers = []; }
  }
  function savePinnedLayers() {
    try { localStorage.setItem(_pinStorageKey, JSON.stringify(_pinnedLayers)); } catch (e) {}
  }

  function bhumiIdentifyStateId(layer) { return 'bhumi-identify:' + layer; }
  function bhumiIdentifyActiveLayers() {
    var out = [];
    BHUMI_IDENTIFY_TEMPLAYERS.forEach(function(t) {
      if (_layerCatalogState[bhumiIdentifyStateId(t.layer)]) out.push(t.layer);
    });
    return out;
  }
  function bhumiIdentifySaveState() {
    try {
      var obj = {};
      BHUMI_IDENTIFY_TEMPLAYERS.forEach(function(t) {
        obj[t.layer] = _layerCatalogState[bhumiIdentifyStateId(t.layer)] === true;
      });
      localStorage.setItem(BHUMI_IDENTIFY_STORAGE_KEY, JSON.stringify(obj));
    } catch (e) {}
  }
  function bhumiIdentifyHydrate() {
    var saved = null;
    try {
      var raw = localStorage.getItem(BHUMI_IDENTIFY_STORAGE_KEY);
      if (raw) saved = JSON.parse(raw);
    } catch (e) { saved = null; }
    BHUMI_IDENTIFY_TEMPLAYERS.forEach(function(t) {
      var v = (saved && typeof saved[t.layer] === 'boolean')
        ? saved[t.layer]
        : BHUMI_IDENTIFY_CORE.indexOf(t.layer) >= 0;
      _layerCatalogState[bhumiIdentifyStateId(t.layer)] = v;
    });
  }
  bhumiIdentifyHydrate();
  function isPinnedLayer(id) { return _pinnedLayers.indexOf(id) >= 0; }
  function togglePinLayer(id) {
    var idx = _pinnedLayers.indexOf(id);
    if (idx >= 0) {
      _pinnedLayers.splice(idx, 1);
    } else {
      if (_pinnedLayers.length >= PINNED_MAX) _pinnedLayers.pop();
      _pinnedLayers.unshift(id);
    }
    savePinnedLayers();
  }
  loadPinnedLayers();
  /* 2026-11-01: "Anomali Bouguer Indonesia (BMKG)" dikeluarkan dari pin
     atas permintaan user. Cleanup sekali jalan -- dijalankan hanya bila
     penanda migrasi belum ada -- supaya pin lama di localStorage ikut
     terlepas, tetapi user masih bebas mem-pin ulang layer ini secara
     manual di lain waktu (berbeda dengan removedCatalogLayerIds yang
     membuang pin di setiap muat). */
  try {
    if (!localStorage.getItem('ruangkita-pins-migrated-20261101')) {
      var idxBouguer = _pinnedLayers.indexOf('toggleBouguerBMKG');
      if (idxBouguer >= 0) _pinnedLayers.splice(idxBouguer, 1);
      localStorage.setItem('ruangkita-pins-migrated-20261101', '1');
    }
  } catch (e) {}
  var removedCatalogLayerIds = [
    // 2026-11-01: basemap "Peta Dasar ATR/BPN" disembunyikan dari Katalog
    // Layer (flag hidden pada entri petadasar-bpn). Kembalikan ke
    // _defaultPinnedLayers untuk mengunculkan lagi.
    'petadasar-bpn',
    'toggleRtrwTmsLayer', 'toggleLsdTmsLayer',
    'toggleLbsTmsLayer', 'toggleDiTmsLayer', 'toggleSaluranIrTmsLayer',
    'atrbpn-wms-lsd-umum', 'atrbpn-wms-lahanbakusawah-new-sawah',
    'atrbpn-wms-lsd-8-provinsi-sawah',
    'st2023:batas_desa', 'st2023:batas_kecamatan', 'st2023:batas_kabupaten', 'st2023:batas_provinsi',
    'st2023:dasymetric_utp', 'st2023:dasymetric_utp_tp', 'st2023:dasymetric_utp_horti',
    'st2023:dasymetric_utp_holti', 'st2023:dasymetric_utp_hutan', 'st2023:dasymetric_utp_ikan',
    'st2023:dasymetric_utp_kebun', 'st2023:dasymetric_utp_milenial', 'st2023:dasymetric_utp_ternak',
    'st2023:dasymetric_utp_urban', 'st2023:geotagging', 'st2023:geotagging_tanaman_pangan',
    'st2023:geotagging_hortikultura', 'st2023:geotagging_kebun', 'st2023:geotagging_hutan',
    'st2023:geotagging_ikan', 'st2023:geotagging_ternak', 'st2023:infrastruktur_pertanian',
    'st2023:gurem_lahan_vw', 'st2023:utp_ihk_01', 'st2023:utp_ihk_02', 'st2023:utp_ihk_03',
    'st2023:utp_ihk_04', 'st2023:utp_ihk_05', 'st2023:utp_ihk_06', 'st2023:utp_ihk_07',
    'st2023:utp_ihk_08', 'st2023:utp_ihk_09', 'st2023:utp_ihk_10', 'st2023:utp_ihk_11',
    'st2023:utp_ihk_12', 'st2023:utp_ihk_13', 'st2023:utp_ihk_14', 'st2023:utp_ihk_15',
    'st2023:utp_ihk_16', 'st2023:utp_ihk_17'
  ];
  _pinnedLayers = _pinnedLayers.filter(function (id) {
    return removedCatalogLayerIds.indexOf(id) === -1 &&
      (id.indexOf('bhumi-identify:') !== 0 || id === 'bhumi-identify:umum:ZNTRANGE');
  });
  savePinnedLayers();
  // Layer utama selalu diprioritaskan dalam pin bawaan katalog.
  /* toggleBhumiPersilNasionalLayer dikeluarkan dari pin bawaan 2026-10-31:
     kategorinya disembunyikan dari Katalog Layer, jadi pin bawaan hanya
     membuang slot. Masukkan lagi untuk mengunculkan kembali. */
  /* petadasar-bpn dikeluarkan dari pin bawaan 2026-11-01: entri katalognya
     disembunyikan (flag hidden). Masukkan lagi untuk mengunculkan kembali. */
  /* 2026-11-01 (permintaan user): toggleBouguerBMKG dikeluarkan dari pin
     bawaan, dan hanya toggleSppgDistrictLayer di antara layer SPPG yang
     dipasang. Masukkan lagi toggleBouguerBMKG untuk mengunculkan. */
  var _defaultPinnedLayers = [
    'isee-soil-orders',
    'toggleHwsdIndonesia',
    'toggleFsvaLayer',
    'toggleFaultLayerNew',
    'toggleTransjakarta',
    'toggleSppgDistrictLayer'
  ];
  _defaultPinnedLayers.forEach(function (id) {
    var idx = _pinnedLayers.indexOf(id);
    if (idx >= 0) _pinnedLayers.splice(idx, 1);
  });
  _pinnedLayers = _defaultPinnedLayers.concat(_pinnedLayers).slice(0, PINNED_MAX);
  savePinnedLayers();

  /* Kategori dari sumber eksternal (IGTPR) dimuat saat katalog pertama kali
     dibuka, bukan saat halaman dimuat: daftar layer-nya 52 KB dan tidak
     perlu ikut membebani waktu muat awal. Modul sumber menyediakan
     ensureDynamicCatalogLoaded() yang idempoten. */
  function muatKategoriDinamis() {
    if (typeof window.ensureDynamicCatalogLoaded !== 'function') return;
    try { window.ensureDynamicCatalogLoaded(); } catch (e) { /* sumber gagal, katalog tetap jalan */ }
  }

  function toggleLayerCatalog() {
    var dd = document.getElementById('layerCatalogDropdown');
    var btn = document.getElementById('layerCatalogBtn');
    if (!dd || !btn) return;
    _layerCatalogOpen = !_layerCatalogOpen;
    dd.classList.toggle('open', _layerCatalogOpen);
    btn.classList.toggle('active', _layerCatalogOpen);
    /* Blok export GeoTIFF ikut disembunyikan selama katalog terbuka:
       di mobile z-index blok (99998) menang atas dropdown (.unified-search
       1000), jadi tanpa ini tombol menutupi daftar layer. */
    document.body.classList.toggle('layer-catalog-open', _layerCatalogOpen);
    muatKategoriDinamis();
    if (_layerCatalogOpen && !dd.dataset.built) {
      buildLayerCatalog(dd);
      dd.dataset.built = '1';
    }
    if (_layerCatalogOpen) syncLayerCatalogState();
  }
  window.toggleLayerCatalog = toggleLayerCatalog;

  function closeLayerCatalog() {
    var dd = document.getElementById('layerCatalogDropdown');
    var btn = document.getElementById('layerCatalogBtn');
    if (dd) dd.classList.remove('open');
    if (btn) btn.classList.remove('active');
    document.body.classList.remove('layer-catalog-open');
    _layerCatalogOpen = false;
  }
  window.closeLayerCatalog = closeLayerCatalog;

  function buildLayerCatalogIfNeeded() {
    var dd = document.getElementById('layerCatalogDropdown');
    if (dd && !dd.dataset.built && typeof buildLayerCatalog === 'function') {
      buildLayerCatalog(dd);
      dd.dataset.built = '1';
    }
  }
  window.buildLayerCatalogIfNeeded = buildLayerCatalogIfNeeded;

  function findLayerById(id) {
    var el = document.getElementById(id);
    if (el) return el;
    for (var i = 0; i < LAYER_CATALOG_DATA.length; i++) {
      if (!LAYER_CATALOG_DATA[i].layers) continue;
      for (var j = 0; j < LAYER_CATALOG_DATA[i].layers.length; j++) {
        var l = LAYER_CATALOG_DATA[i].layers[j];
        if (l.id === id && l.dataAttr) {
          return document.querySelector('[data-airvisual-layer="' + l.dataAttr + '"]');
        }
      }
    }
    return null;
  }

function syncLayerCatalogState() {
    document.querySelectorAll('.lc-item input[type="checkbox"]').forEach(function(cb) {
      var id = cb.dataset.layerId;
      /* el: elemen DOM dengan id sama (mis. checkbox sidebar di luar katalog).
         Dulu variabel ini tidak pernah dideklarasikan sehingga sync melempar
         ReferenceError bila global el tidak kebetulan ada. */
      var el = findLayerById(id);
      if (cb.dataset.geoportalKey && typeof window.isGeoportalCatalogLayerActive === 'function') {
        cb.checked = window.isGeoportalCatalogLayerActive(cb.dataset.geoportalKey);
        _layerCatalogState[id] = cb.checked;
        if (id === 'rdtr-2022-dki-siap' && cb.checked && typeof map !== 'undefined' && map) {
          map.flyTo([-6.1754, 106.8272], 11, { duration: 1.2 });
          // Load ArcGIS Feature Layer
          if (!window._rdtrLayer) {
            window._rdtrLayer = loadArcgisFeatureLayer('https://dki-siap.atrbpn.go.id/server/rest/services/RDTR_2022/MapServer', function(layer) {
              if (layer && !map.hasLayer(layer)) {
                map.addLayer(layer);
              }
            });
          }
        } else if (id === 'rdtr-2022-dki-siap' && !cb.checked && window._rdtrLayer && map) {
          // Remove layer when unchecked
          if (map.hasLayer(window._rdtrLayer)) {
            map.removeLayer(window._rdtrLayer);
          }
          window._rdtrLayer = null;
        }
      } else if (cb.dataset.dynamicKey && typeof window.isDynamicCatalogLayerActive === 'function') {
        cb.checked = window.isDynamicCatalogLayerActive(cb.dataset.dynamicKey);
        _layerCatalogState[id] = cb.checked;
      } else if (id.indexOf('bmkg-nowcasting-') === 0 && typeof window.isBmkgNowcastingLayerActive === 'function') {
        cb.checked = window.isBmkgNowcastingLayerActive(id);
        _layerCatalogState[id] = cb.checked;
      } else if (el) {
        cb.checked = el.checked;
      } else if (cb.dataset.layerId === 'toggleHujanLayer' && typeof isHujanLayerActive === 'function') {
        cb.checked = isHujanLayerActive();
      } else if (cb.dataset.layerId === 'toggleBumiPersilLayer' && typeof window.isBumiPersilLayerActive === 'function') {
        cb.checked = window.isBumiPersilLayerActive();
      } else if (cb.dataset.layerId === 'toggleGistaruPersilLayer' && typeof window.isGistaruPersilLayerActive === 'function') {
        cb.checked = window.isGistaruPersilLayerActive();
      } else if (_layerCatalogState.hasOwnProperty(id)) {
        cb.checked = _layerCatalogState[id];
      }
    });
  }

  function loadArcgisFeatureLayer(layerUrl, callback) {
    if (typeof L !== 'undefined' && L.esri && L.esri.featureLayer) {
      var layer = L.esri.featureLayer(layerUrl);
      if (callback) callback(layer);
      return layer;
    }
    fetch(layerUrl + '?f=json')
      .then(function(r) { return r.json(); })
      .then(function(json) {
        var layer = L.geoJSON(json.features, { style: function(feature) { return { color: '#3388ff', weight: 1, fillOpacity: 0.4 }; } });
        if (callback) callback(layer);
        return layer;
      });
  }

  window.setLayerCatalogCheckboxState = function (id, checked) {
    _layerCatalogState[id] = !!checked;
    document.querySelectorAll('.lc-item input[type="checkbox"]').forEach(function (cb) {
      if (cb.dataset.layerId === id) cb.checked = !!checked;
    });
  };

  /* ── Kategori katalog dari sumber eksternal ──
   * Dipakai IGTPR ATR/BPN yang punya 788 layer, terlalu banyak untuk ditulis
   * satu per satu di LAYER_CATALOG_DATA. Daftar layer dikirim modul sumber
   * lewat registerDynamicLayerCategory() saat katalog dibuka pertama kali.
   *
   * Bedanya dari registerGeoportalCatalogLayers: checkbox memakai atribut
   * `dynamicKey`, bukan `geoportalKey`, supaya tidak grabbed oleh
   * window.toggleGeoportalCatalogLayer milik geoportal.js yang terikat ke
   * tree jsTree GeoPortal Hub. */
  window.registerDynamicLayerCategory = function (opts) {
    opts = opts || {};
    var signature = opts.signature;
    LAYER_CATALOG_DATA = LAYER_CATALOG_DATA.filter(function (category) {
      return category.dynamicSignature !== signature;
    });
    if (!opts.title || !opts.layers || !opts.layers.length) {
      var rebuilt = document.getElementById('layerCatalogDropdown');
      if (rebuilt && rebuilt.dataset.built) buildLayerCatalog(rebuilt);
      return;
    }
    var dynamicCategory = {
      cat: opts.title,
      dynamicSignature: signature,
      subcats: opts.subcats || [{ subcat: opts.subcat || opts.title, layers: opts.layers }]
    };
    var insertAfter = opts.insertAfter ? LAYER_CATALOG_DATA.findIndex(function (category) { return category.cat === opts.insertAfter; }) : -1;
    if (insertAfter >= 0) LAYER_CATALOG_DATA.splice(insertAfter + 1, 0, dynamicCategory);
    else LAYER_CATALOG_DATA.push(dynamicCategory);
    var dropdown = document.getElementById('layerCatalogDropdown');
    if (dropdown && dropdown.dataset.built) buildLayerCatalog(dropdown);
  };

  window.registerGeoportalCatalogLayers = function (sourceLayers) {
    LAYER_CATALOG_DATA = LAYER_CATALOG_DATA.filter(function (category) { return !category.geoportalSource; });
    _geoportalCatalogIds = Object.create(null);
    var sources = Object.create(null);
    (sourceLayers || []).forEach(function (sourceLayer, index) {
      var url = sourceLayer.wmsUrl || '';
      if (!url) return;
      if (!sources[url]) sources[url] = { groups: Object.create(null), order: [] };
      var source = sources[url];
      var groupName = sourceLayer.category || 'Layer lainnya';
      if (!source.groups[groupName]) { source.groups[groupName] = []; source.order.push(groupName); }
      var key = url + '::' + sourceLayer.id;
      var id = 'geoportal-hub-' + index;
      _geoportalCatalogIds[key] = id;
      if (typeof window.isGeoportalCatalogLayerActive === 'function') {
        _layerCatalogState[id] = window.isGeoportalCatalogLayerActive(key);
      }
      source.groups[groupName].push({ id: id, label: sourceLayer.label || sourceLayer.id, geoportalKey: key });
    });
    Object.keys(sources).forEach(function (url) {
      var source = sources[url];
      var category = {
        cat: source.order[0] || 'GeoPortal',
        geoportalSource: true
      };
      if (source.order.length === 1) {
        category.layers = source.groups[source.order[0]];
      } else {
        category.subcats = source.order.map(function (name) { return { subcat: name, layers: source.groups[name] }; });
      }
      LAYER_CATALOG_DATA.push(category);
    });
    var dropdown = document.getElementById('layerCatalogDropdown');
    if (dropdown && dropdown.dataset.built) buildLayerCatalog(dropdown);
  };

  window.setGeoportalCatalogLayerState = function (key, checked) {
    var id = _geoportalCatalogIds[key];
    if (!id) return;
    _layerCatalogState[id] = !!checked;
    document.querySelectorAll('.lc-item input[type="checkbox"]').forEach(function (checkbox) {
      if (checkbox.dataset.layerId === id) {
        checkbox.checked = !!checked;
        updateCatCount(checkbox.closest('.lc-category'));
      }
    });
    var dropdown = document.getElementById('layerCatalogDropdown');
    if (dropdown) delete dropdown.dataset.built;
    scheduleActiveLayersRefresh();
  };

  /* Kategori bertanda `hidden` tidak dirender di Katalog Layer. Dipakai untuk
   * menyembunyikan sebuah kategori tanpa menghapus definisinya -- toggle
   * window.toggleBumiPersilLayer & friends tetap hidup dan masih bisa dipanggil
   * dari modul lain. Hapus flagnya untuk mengunculkan kembali. */
  function visibleCatalogCategories() {
    return LAYER_CATALOG_DATA.filter(function (cat) { return !cat.hidden; });
  }

  /* Entri layer bertanda `hidden` tidak dirender di Katalog Layer. Pola sama
     dengan flag `hidden` kategori (visibleCatalogCategories): menyembunyikan
     satu layer tanpa menghapus definisinya. Dipakai pertama kali 2026-11-01
     untuk basemap "Peta Dasar ATR/BPN". Hapus flagnya untuk mengunculkan. */
  function visibleLayerEntries(layers) {
    return (layers || []).filter(function (l) { return !l.hidden; });
  }

  /* ═══════════════════════════════════════════
     Panel Layer Aktif (sheet #activeLayersSidebar)
     ═══════════════════════════════════════════
     Daftar layer yang sedang dicentang user. Dulu menumpuk sebagai grup
     "Layer Aktif" di dalam Katalog Layer (2026-10-31 dipindah ke sheet
     sendiri) supaya katalog lebih ringkas dan daftar bisa tetap terbuka
     sambil user menambah layer. Ikon pin dan tombol Tabel Atribut sengaja
     disertakan supaya panel ini cukup untuk mengelola layer tanpa membuka
     katalog lagi. */
  var PIN_ICON_OUTLINE = '<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 17v5"/><path d="M9 11l-4 4h14l-4-4V5a2 2 0 0 0-2-2h-2a2 2 0 0 0-2 2z"/></svg>';
  var PIN_ICON_FILLED = '<svg viewBox="0 0 24 24" width="12" height="12" fill="currentColor" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M12 17v5"/><path d="M9 11l-4 4h14l-4-4V5a2 2 0 0 0-2-2h-2a2 2 0 0 0-2 2z"/></svg>';
  var ATTR_ICON = '<svg viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="2" width="12" height="12" rx="1.5"/><line x1="2" y1="5.5" x2="14" y2="5.5"/><line x1="2" y1="9" x2="14" y2="9"/><line x1="5.5" y1="2" x2="5.5" y2="14"/><line x1="9" y1="2" x2="9" y2="14"/></svg>';
  /* Ikon mata (tampil) dan mata tercoret (sembunyi) untuk tombol hide/show
     per layer di panel (permintaan 2026-11-01). Gaya feather-icons. */
  var EYE_ICON = '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>';
  var EYE_OFF_ICON = '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"/><line x1="1" y1="1" x2="23" y2="23"/></svg>';
  /* Chevron naik/turun untuk tombol geser urutan baris (2026-11-01). */
  var CHEVRON_UP = '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="18 15 12 9 6 15"/></svg>';
  var CHEVRON_DOWN = '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"/></svg>';
  /* Ikon tempat sampah (Hapus) & unduh (Export SHP) untuk baris layer
     unggahan di panel (merge "Layer Dimuat" GeoData, 2026-11-01). */
  var TRASH_ICON = '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 01-2 2H8a2 2 0 01-2-2l-1-14"/><path d="M10 11v6"/><path d="M14 11v6"/></svg>';
  var DOWNLOAD_ICON = '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>';
  var LOADING_ICON = '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9" stroke-dasharray="14 40"/></svg>';

  /* Layer yang disembunyikan lewat ikon mata: id => true. Berbeda dengan
     checkbox (yang mematikan layer DAN mengeluarkannya dari daftar), status
     ini hanya menyembunyikan layer dari peta sementara -- barisnya tetap
     terdaftar (pudar) sehingga bisa ditampilkan lagi kapan saja. Layer
     dinyalakan ulang dari katalog akan otomatis dibersihkan dari set ini. */
  var _alHiddenIds = {};
  var _geoportalHubActiveEntries = Object.create(null);
  var _catalogActiveEntries = Object.create(null);
  var _catalogActiveStorageKey = 'ruangkita-map-catalog-active-v1';
  try {
    var _savedCatalogActiveEntries = JSON.parse(localStorage.getItem(_catalogActiveStorageKey) || '[]');
    if (Array.isArray(_savedCatalogActiveEntries)) {
      _savedCatalogActiveEntries.forEach(function (saved) {
        if (!saved || typeof saved.id !== 'string' || !saved.id) return;
        _catalogActiveEntries[saved.id] = { id: saved.id, label: saved.label || saved.id, subtitle: saved.subtitle || 'Katalog Peta' };
      });
    }
  } catch (e) { _catalogActiveEntries = Object.create(null); }
  var _geoportalHubStorageKey = 'ruangkita-geoportal-hub-active-v1';
  try {
    var _savedGeoportalHubEntries = JSON.parse(localStorage.getItem(_geoportalHubStorageKey) || '[]');
    if (Array.isArray(_savedGeoportalHubEntries)) {
      _savedGeoportalHubEntries.forEach(function (saved) {
        if (!saved || typeof saved.key !== 'string' || !saved.key || typeof saved.meta !== 'object') return;
        _geoportalHubActiveEntries[saved.key] = {
          key: saved.key,
          meta: saved.meta || {},
          visible: saved.visible === true
        };
      });
    }
  } catch (e) { _geoportalHubActiveEntries = Object.create(null); }

  function saveGeoportalHubActiveEntries() {
    try {
      localStorage.setItem(_geoportalHubStorageKey, JSON.stringify(
        Object.keys(_geoportalHubActiveEntries).map(function (key) {
          var entry = _geoportalHubActiveEntries[key];
          return { key: key, meta: entry.meta || {}, visible: entry.visible === true };
        })
      ));
    } catch (e) { /* storage penuh/terblokir: layer tetap berfungsi selama sesi ini */ }
  }

  function saveCatalogActiveEntries() {
    try {
      localStorage.setItem(_catalogActiveStorageKey, JSON.stringify(Object.keys(_catalogActiveEntries).map(function (id) {
        return _catalogActiveEntries[id];
      })));
    } catch (e) { /* storage penuh/terblokir: daftar tetap berlaku selama sesi ini */ }
  }
  window.isMapCatalogLayerAdded = function (id) { return !!_catalogActiveEntries[id]; };
  window.addMapCatalogLayerToActive = function (id, label, subtitle) {
    if (!id || _catalogActiveEntries[id]) return false;
    _catalogActiveEntries[id] = { id: id, label: label || id, subtitle: subtitle || 'Katalog Peta' };
    saveCatalogActiveEntries();
    scheduleActiveLayersRefresh();
    if (window.showToast) window.showToast((_catalogActiveEntries[id].label || 'Layer') + ' ditambahkan ke Layer Aktif.', 'success');
    return true;
  };
  window.removeMapCatalogLayerFromActive = function (id) {
    if (!_catalogActiveEntries[id]) return false;
    setLayerActiveFromPanel(id, false);
    delete _catalogActiveEntries[id];
    saveCatalogActiveEntries();
    scheduleActiveLayersRefresh();
    return true;
  };

  window.addGeoportalHubLayerToActive = function (key, meta) {
    if (!key || _geoportalHubActiveEntries[key]) return false;
    meta = meta || {};
    _geoportalHubActiveEntries[key] = { key: key, meta: meta, visible: false };
    saveGeoportalHubActiveEntries();
    window.dispatchEvent(new CustomEvent('geoportal-hub-active-change', { detail: { key: key, added: true } }));
    scheduleActiveLayersRefresh();
    if (window.showToast) window.showToast((meta.label || 'Layer GeoPortal') + ' ditambahkan ke Layer Aktif.', 'success');
    return true;
  };
  window.isGeoportalHubLayerAdded = function (key) { return !!_geoportalHubActiveEntries[key]; };
  window.removeGeoportalHubLayerFromActive = function (key) {
    if (!_geoportalHubActiveEntries[key]) return false;
    if (typeof window.toggleGeoportalHubLayer === 'function') window.toggleGeoportalHubLayer(key, false);
    delete _geoportalHubActiveEntries[key];
    saveGeoportalHubActiveEntries();
    window.dispatchEvent(new CustomEvent('geoportal-hub-active-change', { detail: { key: key, added: false } }));
    scheduleActiveLayersRefresh();
    return true;
  };
  window.restoreGeoportalHubActiveLayers = function () {
    Object.keys(_geoportalHubActiveEntries).forEach(function (key) {
      var entry = _geoportalHubActiveEntries[key];
      if (!entry || entry.visible !== true) return;
      if (typeof window.toggleGeoportalHubLayer === 'function') window.toggleGeoportalHubLayer(key, true);
    });
    scheduleActiveLayersRefresh();
  };

  /* Susunan urutan baris yang disusun user sendiri lewat tombol ▲/▼
     (permintaan 2026-11-01). Tersimpan di localStorage supaya tidak hilang
     saat muat ulang. Sejak 2026-11-01 urutan INI JUGA mengatur tumpukan
     layer di peta (semantik ArcGIS Pro: baris teratas = paling atas);
     terapkan lewat applyAlMapOrder() di bawah. */
  var _alOrderStorageKey = 'ruangkita-active-layers-order';
  var _alOrder = [];
  try {
    var _rawAlOrder = localStorage.getItem(_alOrderStorageKey);
    if (_rawAlOrder) {
      var _arrAlOrder = JSON.parse(_rawAlOrder);
      if (Array.isArray(_arrAlOrder)) {
        _alOrder = _arrAlOrder.filter(function (id) { return typeof id === 'string'; });
      }
    }
  } catch (e) { _alOrder = []; }
  function saveAlOrder() {
    try { localStorage.setItem(_alOrderStorageKey, JSON.stringify(_alOrder)); } catch (e) {}
  }

  /* Terapkan urutan user: id yang pernah disusun tampil sesuai urutan
     tersimpan, id baru (belum pernah disusun) menyusul di bawah dengan
     urutan katalognya. Layer aktif yang tidak ada di daftar tersimpan
     (mis. baru dinyalakan) otomatis turun ke bawah, bukan menyelanya. */
  function sortActiveByUserOrder(items) {
    var idx = {};
    _alOrder.forEach(function (id, i) { idx[id] = i; });
    var ordered = [], rest = [];
    items.forEach(function (l) { (idx[l.id] !== undefined ? ordered : rest).push(l); });
    ordered.sort(function (a, b) { return idx[a.id] - idx[b.id]; });
    return ordered.concat(rest);
  }

  /* ================= REGISTRY LAYER + URUTAN PETA (2026-11-01) ============
     Semantik ArcGIS Pro: baris paling ATAS di daftar Layer Aktif = layer
     paling ATAS di peta. Agar bisa mengatur tumpukan, panel perlu tahu
     objek Leaflet milik tiap id katalog -- yang selama ini tidak ada
     (toggle tersebar di banyak handler, sebagian menambah layer asinkron).

     _alLayerRegistry memetakan id katalog -> daftar objek Leaflet yang
     ditambahkan ke peta saat id itu dinyalakan. Dikisi otomatis lewat
     mekanisme "capture": saat checkbox katalog dicentang, listener
     layeradd mencatat setiap layer yang muncul (dalam jendela 4 detik)
     ke id yang sedang di-toggle. Menonaktifkan id membersihkan registry
     id tsb.

     BATASAN (disengaja, demi stabilitas -- lihat studi kelayakan):
     1. Hanya layer TILE/WMS/marker (punya setZIndex) yang urutannya bisa
        diatur tumpukannya. Layer VEKTOR (GeoJSON/canvas) TIDAK di-re-add
        ulang karena berisiko flicker & merusak state; urutannya tetap
        mengikuti pane masing-masing.
     2. Layer yang tidak pernah lewat checkbox katalog (mis. hasil panel
        geoproses) tidak terekam -> tumpukannya tidak bisa diatur.
     3. Layer di pane custom (transjakarta, halte, labels, batnas) tetap
        mengikuti urutan pane-nya; setZIndex hanya mengurutkan DI DALAM
        satu pane (tilePane = tempat mayoritas overlay tile/WMS). */
  var _alLayerRegistry = {};   // id katalog -> array objek Leaflet
  var _alCaptureCtx = null;    // { id, timer } saat sedang menangkap layer

  /* Mulai "menangkap" layer Leaflet yang muncul akibat menyalakan id ini.
     Dipanggil di awal handler checkbox katalog (lihat blok pembuatan
     katalog); listener layeradd di bawah akan mendaftarkan layer tsb. */
  function startAlLayerCapture(id) {
    if (_alCaptureCtx && _alCaptureCtx.timer) clearTimeout(_alCaptureCtx.timer);
    _alCaptureCtx = { id: id, timer: 0 };
    /* Sebagian handler menambah layer secara asinkron (fetch dulu);
       jendela 4 detik menutup kemungkinan telat. */
    _alCaptureCtx.timer = setTimeout(function () { _alCaptureCtx = null; }, 4000);
  }

  /* Catat objek Leaflet ke registry saat sedang dalam jendela capture.
     Guard _alRegisteredId mencegah layer yang sama tercatat dua kali
     (mis. saat remove/re-add oleh handler lain). */
  map.on('layeradd', function (e) {
    if (!_alCaptureCtx || !e || !e.layer) return;
    if (e.layer._alRegisteredId) return;
    e.layer._alRegisteredId = _alCaptureCtx.id;
    (_alLayerRegistry[_alCaptureCtx.id] = _alLayerRegistry[_alCaptureCtx.id] || []).push(e.layer);
  });

  /* Terapkan urutan tumpukan peta sesuai urutan daftar panel: baris
     teratas -> z tertinggi. Hanya menyentuh layer bertipe tile/WMS/marker
     (punya setZIndex) yang terdaftar di registry; vektor & layer tak
     dikenal dilewatkan (lihat batasan di atas). Dipanggil tiap render
     panel dan setiap ▲/▼ ditekan. */
  function applyAlMapOrder() {
    if (typeof L === 'undefined' || typeof map === 'undefined') return;
    var items = collectActivePanelItems();
    var n = items.length;
    for (var i = 0; i < n; i++) {
      var reg = _alLayerRegistry[items[i].id];
      if (!reg) continue;
      /* Baris teratas (i=0) z paling tinggi; dasar 10 agar selalu di atas
         basemap tile (z default 1) namun tetap di dalam rentang aman. */
      var lvl = 10 + (n - i);
      for (var r = 0; r < reg.length; r++) {
        var ly = reg[r];
        if (!ly || typeof ly.setZIndex !== 'function') continue; // vektor dsb.
        if (!map.hasLayer(ly)) continue;
        ly.setZIndex(lvl);
      }
    }
  }

  /* Geser satu baris naik/turun: tukar posisi dalam daftar aktif, simpan
     seluruh urutan (sekalian menangkap posisi baris yang belum pernah
     disusun), lalu render ulang. */
  function alMoveLayer(id, dir) {
    var list = collectActivePanelItems();
    var i = -1;
    for (var k = 0; k < list.length; k++) { if (list[k].id === id) { i = k; break; } }
    var j = i + dir;
    if (i < 0 || j < 0 || j >= list.length) return;
    var tmp = list[i]; list[i] = list[j]; list[j] = tmp;
    _alOrder = list.map(function (l) { return l.id; });
    saveAlOrder();
    renderActiveLayersPanel();
  }

  /* Kumpulkan layer aktif dari data katalog, berurutan sesuai urutan
     kategori. Logika ini dulu tertanam di buildLayerCatalog() untuk grup
     "Layer Aktif" dan kini dipakai ulang oleh panel. */
  function collectActiveCatalogLayers() {
    var active = [];
    visibleCatalogCategories().forEach(function (cat) {
      var allLayers = visibleLayerEntries(cat.layers);
      if (cat.subcats) {
        cat.subcats.forEach(function (sc) { allLayers = allLayers.concat(visibleLayerEntries(sc.layers)); });
      }
      allLayers.forEach(function (l) {
        /* Layer katalog yang sudah ditambahkan memakai baris pseudo khusus,
           agar tidak muncul dua kali di Layer Aktif saat dinyalakan. */
        if (_catalogActiveEntries[l.id]) return;
        var el = findLayerById(l.id);
        var isChecked = el ? el.checked : (_layerCatalogState[l.id] || false);
        if (l.id === 'toggleHujanLayer' && typeof isHujanLayerActive === 'function') {
          isChecked = isHujanLayerActive();
        }
        /* Self-heal: bila layer dinyalakan ulang dari katalog, status
           sembunyi lewat ikon mata tidak berlaku lagi. */
        if (isChecked) delete _alHiddenIds[l.id];
        /* Basemap sengaja tidak disertakan (grup "Layer Aktif" lama juga
           tidak): peta selalu punya satu basemap, bukan "layer aktif".
           Layer yang disembunyikan lewat ikon mata tetap disertakan agar
           barisnya tetap terdaftar di panel. */
        if ((isChecked || _alHiddenIds[l.id]) && cat.type !== 'basemap') active.push(l);
      });
    });
    return active;
  }

  /* ── Layer unggahan digabung ke panel Layer Aktif (2026-11-01) ──────
     Kartu "Layer Dimuat" di panel GeoData disembunyikan; daftarnya kini
     menjadi baris di sheet Layer Aktif agar pengelolaan layer konsisten.
     Dua sumber: alatLayers (unggahan SHP/GeoJSON/GPX/KML/KMZ/WFS dari
     GeoData) dan ArcGISRestSourceManager (layer ArcGIS REST/GeoServer).
     Entri pseudo memakai id sendiri ('alat-<n>' / 'arcgis-<key>') sehingga
     tidak bentrok dengan id katalog, dan ikut urutan ▲/▼ seperti baris
     lain. Dipakai bersama collectActivePanelItems() di bawah. */
  function collectUploadedLayerEntries() {
    var out = [];
    Object.keys(_catalogActiveEntries).forEach(function (id) {
      var entry = _catalogActiveEntries[id];
      out.push({ id: 'catalog-' + encodeURIComponent(id), label: entry.label, subtitle: entry.subtitle,
        uploaded: true, kind: 'catalog', ref: entry, catalogLayerId: id });
    });
    Object.keys(_geoportalHubActiveEntries).forEach(function (key) {
      var entry = _geoportalHubActiveEntries[key];
      var meta = entry && entry.meta || {};
      out.push({ id: 'geoportal-hub-' + encodeURIComponent(key), label: meta.label || meta.layerName || key, subtitle: 'GeoPortal Hub · ' + (meta.category || 'Layer') + ' · ' + (meta.type || 'WMS').toUpperCase(), uploaded: true, kind: 'geoportal-hub', ref: entry });
    });
    try {
      if (typeof alatLayers !== 'undefined' && Array.isArray(alatLayers)) {
        alatLayers.forEach(function (item) {
          if (!item || !item.layer) return;
          var nFitur = item.geojson && item.geojson.features ? item.geojson.features.length : 0;
          out.push({
            id: 'alat-' + item.id,
            label: item.name,
            subtitle: item.type + ' · ' + nFitur + ' fitur',
            uploaded: true,
            kind: 'alat',
            ref: item,
            leafletLayer: item.layer
          });
        });
      }
      if (typeof window.getDrawResultEntries === 'function') {
        window.getDrawResultEntries().forEach(function (item) {
          if (!item || !item.layer) return;
          out.push({
            id: item.id,
            label: item.name,
            subtitle: item.subtitle,
            uploaded: true,
            kind: 'draw',
            ref: item,
            leafletLayer: item.layer
          });
        });
      }
      var mgr = window.ArcGISRestSourceManager;
      if (mgr && typeof mgr.getActive === 'function') {
        var active = mgr.getActive() || {};
        Object.keys(active).forEach(function (key) {
          var rec = active[key];
          if (!rec || !rec.layer || !rec.descriptor) return;
          var fc = rec.descriptor.featureCount;
          out.push({
            id: 'arcgis-' + key,
            label: rec.descriptor.name,
            subtitle: rec.descriptor.type + ' · ' + (fc == null ? 'ArcGIS REST' : fc + ' fitur'),
            uploaded: true,
            kind: 'arcgis',
            ref: rec,
            leafletLayer: rec.layer
          });
        });
      }
    } catch (e) { /* jangan sampai merusak render panel */ }
    return out;
  }

  /* Seluruh baris panel: entri unggahan + layer katalog, diurutkan lewat
     sortActiveByUserOrder sehingga id baru (termasuk unggahan) mengikuti
     aturan yang sama dengan layer katalog baru. */
  function collectActivePanelItems() {
    return sortActiveByUserOrder(collectUploadedLayerEntries().concat(collectActiveCatalogLayers()));
  }

  /* Entri unggahan: visibilitas = layer ada di peta atau tidak (berbeda
     dengan layer katalog yang dicentang di katalog). Mata dan checkbox
     baris keduanya menampilkan/menyembunyikan layer tanpa menghapus data;
     penghapusan total lewat tombol Hapus. */
  function isUploadedLayerOnMap(entry) {
    if (entry && entry.kind === 'geoportal-hub') return !!(typeof window.isGeoportalHubLayerVisible === 'function' && window.isGeoportalHubLayerVisible(entry.ref.key));
    if (entry && entry.kind === 'catalog') {
      var checkbox = getCatalogCheckbox(entry.catalogLayerId);
      if (checkbox) return !!checkbox.checked;
      if (entry.catalogLayerId === 'bpp-indonesia' && typeof window.getBppIndonesiaLayer === 'function') {
        var bppLayer = window.getBppIndonesiaLayer();
        return !!(bppLayer && typeof map !== 'undefined' && map && map.hasLayer(bppLayer));
      }
      return !!_layerCatalogState[entry.catalogLayerId];
    }
    return !!(entry && entry.leafletLayer && typeof map !== 'undefined' && map && map.hasLayer(entry.leafletLayer));
  }
  function setUploadedLayerOnMap(entry, show) {
    if (entry && entry.kind === 'geoportal-hub') {
      entry.ref.visible = !!show;
      saveGeoportalHubActiveEntries();
      if (typeof window.toggleGeoportalHubLayer === 'function') window.toggleGeoportalHubLayer(entry.ref.key, !!show);
      return;
    }
    if (entry && entry.kind === 'catalog') {
      setLayerActiveFromPanel(entry.catalogLayerId, !!show);
      if (entry.catalogLayerId === 'bpp-indonesia') {
        var bppLayer = typeof window.getBppIndonesiaLayer === 'function' ? window.getBppIndonesiaLayer() : null;
        var checkbox = getCatalogCheckbox(entry.catalogLayerId);
        if (!checkbox && typeof window.toggleBppIndonesiaLayer === 'function' &&
            (!!(bppLayer && map.hasLayer(bppLayer)) !== !!show)) {
          window.toggleBppIndonesiaLayer(!!show);
        }
      }
      return;
    }
    if (!entry || !entry.leafletLayer || typeof map === 'undefined' || !map) return;
    if (show) { if (!map.hasLayer(entry.leafletLayer)) entry.leafletLayer.addTo(map); }
    else if (map.hasLayer(entry.leafletLayer)) map.removeLayer(entry.leafletLayer);
  }

  /* Hapus total satu baris unggahan dari peta & daftar (pengganti tombol
     Hapus pada kartu "Layer Dimuat" lama). */
  function hapusLayerUnggahan(entry) {
    if (!entry || !entry.ref) return;
    if (entry.kind === 'geoportal-hub') { window.removeGeoportalHubLayerFromActive(entry.ref.key); return; }
    if (entry.kind === 'catalog') { window.removeMapCatalogLayerFromActive(entry.catalogLayerId); return; }
    /* Konfigurasi tabel dinamis baris ini ikut dibuang supaya tidak ada
       sisa entri untuk id yang sudah tidak ada di daftar. */
    if (typeof window.unregisterDynamicAttrTable === 'function') window.unregisterDynamicAttrTable(entry.id);
    if (entry.kind === 'draw') {
      if (typeof window.removeDrawResultLayer === 'function') window.removeDrawResultLayer(entry.ref.layer);
      return;
    }
    if (entry.kind === 'arcgis') {
      var mgr = window.ArcGISRestSourceManager;
      if (mgr && typeof mgr.remove === 'function') mgr.remove(entry.ref.descriptor.key);
      return;
    }
    var item = entry.ref;
    if (typeof window.removeAlatGeoJSONLayer === 'function') window.removeAlatGeoJSONLayer(item);
    else if (typeof map !== 'undefined' && map && item.layer && map.hasLayer(item.layer)) map.removeLayer(item.layer);
    if (item.type === 'GPX' || item.type === 'KML') {
      if (typeof resetGpxAnimationControls === 'function') resetGpxAnimationControls();
    }
  }

  /* Export SHP untuk baris unggahan (dipertahankan saat merge 2026-11-01):
     GeoServer WFS lewat exportGeoServerShapefile, ArcGIS REST lewat
     manager.exportShapefile -- keduanya di belakang login Google, persis
     perilaku kartu "Layer Dimuat" lama. */
  function eksporSHPUnggahan(entry, btn) {
    var laporkan = function (msg, isError) {
      if (window.showToast) window.showToast(msg, isError ? 'error' : 'info');
      if (typeof setAlatStatus === 'function') setAlatStatus(msg, !!isError);
    };
    if (typeof window.RKRequireGoogleLogin !== 'function') {
      laporkan('Login Google belum siap. Muat ulang halaman lalu coba kembali.', true);
      return;
    }
    window.RKRequireGoogleLogin(async function () {
      var ikonAsli = btn.innerHTML;
      btn.disabled = true;
      btn.innerHTML = LOADING_ICON;
      try {
        var result;
        if (entry.kind === 'geoportal-hub') {
          result = await exportGeoportalHubShapefile(entry);
        } else if (entry.kind === 'arcgis') {
          var mgr = window.ArcGISRestSourceManager;
          if (!mgr || typeof mgr.exportShapefile !== 'function') throw new Error('Fitur ekspor SHP belum siap.');
          result = await mgr.exportShapefile(entry.ref.descriptor.key);
        } else {
          if (typeof exportGeoServerShapefile !== 'function') throw new Error('Modul ekspor SHP belum siap.');
          result = await exportGeoServerShapefile(entry.ref);
        }
        laporkan(result && result.message ? result.message : 'SHP siap diunduh.', !(result && result.ok));
      } catch (err) {
        laporkan('Gagal mengekspor SHP: ' + (err && err.message ? err.message : String(err)), true);
      }
      btn.disabled = false;
      btn.innerHTML = ikonAsli;
    });
  }

  async function exportGeoportalHubShapefile(entry) {
    if (!entry || !entry.ref || typeof window.fetchGeoportalHubFeatureCollection !== 'function') {
      return { ok: false, message: 'Fitur WFS GeoPortal belum siap.' };
    }
    var writer = window.shpwrite || (typeof shpwrite !== 'undefined' ? shpwrite : null);
    if (!writer || typeof writer.zip !== 'function') {
      return { ok: false, message: 'Modul pembuat SHP belum siap. Muat ulang halaman lalu coba kembali.' };
    }
    try {
      var collection = uploadedFeatureCollection(entry) || await window.fetchGeoportalHubFeatureCollection(entry.ref.key);
      var features = (collection.features || []).filter(function (feature) {
        return feature && feature.geometry && feature.geometry.type && Array.isArray(feature.geometry.coordinates);
      }).map(function (feature) {
        var geometry = normalizeGeoportalGeometry(feature.geometry);
        var properties = {};
        var used = Object.create(null);
        Object.keys(feature.properties || {}).forEach(function (key) {
          var base = String(key || 'field').replace(/[^a-zA-Z0-9_]/g, '_').slice(0, 10) || 'field';
          var field = base;
          var suffix = 1;
          while (used[field]) {
            var tail = String(suffix++);
            field = base.slice(0, 10 - tail.length) + tail;
          }
          used[field] = true;
          var value = feature.properties[key];
          properties[field] = value == null || (typeof value === 'number' && !Number.isFinite(value)) ? ''
            : typeof value === 'boolean' ? (value ? 1 : 0)
              : typeof value === 'object' ? JSON.stringify(value) : value;
        });
        return Object.assign({}, feature, { geometry: geometry, properties: properties });
      });
      if (!features.length) return { ok: false, message: 'Layer ini tidak memiliki geometri yang bisa diekspor.' };
      var types = {};
      features.forEach(function (feature) {
        var type = feature.geometry.type;
        if (type === 'Point' || type === 'MultiPoint') types.point = 'points';
        else if (type === 'LineString' || type === 'MultiLineString') types.polyline = 'lines';
        else if (type === 'Polygon' || type === 'MultiPolygon') types.polygon = 'polygons';
      });
      if (!Object.keys(types).length) return { ok: false, message: 'Jenis geometri layer ini tidak didukung SHP.' };
      var label = entry.ref.meta && entry.ref.meta.label || 'layer_geoportal';
      var fileName = label.replace(/[^a-z0-9_-]+/gi, '_').replace(/^_+|_+$/g, '').slice(0, 60) || 'layer_geoportal';
      var zipData = await writer.zip({ type: 'FeatureCollection', features: features }, {
        folder: fileName,
        filename: fileName,
        outputType: 'blob',
        types: types,
        prj: 'GEOGCS["WGS 84",DATUM["WGS_1984",SPHEROID["WGS 84",6378137,298.257223563]],PRIMEM["Greenwich",0],UNIT["degree",0.0174532925199433]]'
      });
      var blob = zipData instanceof Blob ? zipData : new Blob([zipData], { type: 'application/zip' });
      var objectUrl = URL.createObjectURL(blob);
      var link = document.createElement('a');
      link.href = objectUrl;
      link.download = fileName + '.zip';
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(function () { URL.revokeObjectURL(objectUrl); }, 1000);
      var limited = features.length >= 2000 ? ' (maksimal 2.000 fitur pertama)' : '';
      return { ok: true, message: features.length.toLocaleString('id-ID') + ' fitur diekspor ke ' + fileName + '.zip' + limited + '.' };
    } catch (error) {
      return { ok: false, message: 'Gagal mengekspor SHP: ' + (error && error.message ? error.message : String(error)) };
    }
  }

  /* ── Tabel fitur untuk baris layer unggahan (2026-11-02) ────────
     Layer yang ditambahkan lewat panel GeoData ("Tambahkan data dari
     ArcGIS" dan "Tambahkan data dari GeoServer") serta unggahan
     SHP/GeoJSON/GPX/KMZ tidak punya id di katalog, sehingga tombol Tabel
     Atribut bawaan tidak pernah muncul untuk barisnya -- padahal daftar
     fiturnya sudah tersimpan di memori (geojson milik unggahan, atau
     descriptor.featureData milik ArcGIS REST). Ikon tabel pada baris ini
     membuka sheet Tabel yang sama: konfigurasinya didaftarkan sebentar ke
     attribute-table.js lewat registerDynamicAttrTable(). */
  function uploadedFeatureCollection(entry) {
    if (!entry || !entry.ref) return null;
    if (entry.kind === 'arcgis') {
      var desc = entry.ref.descriptor;
      /* Layer ArcGIS ber-renderMode dynamic/image/vector tidak punya
         featureData -- memang tidak ada daftar fitur untuk ditampilkan. */
      return (desc && desc.featureData && Array.isArray(desc.featureData.features)) ? desc.featureData : null;
    }
    var geo = entry.ref.geojson;
    if ((!geo || !Array.isArray(geo.features)) && entry.leafletLayer && typeof entry.leafletLayer.toGeoJSON === 'function') {
      try {
        geo = entry.leafletLayer.toGeoJSON();
        if (geo && Array.isArray(geo.features)) entry.ref.geojson = geo;
      } catch (e) { /* layer belum siap dikonversi ke GeoJSON */ }
    }
    return (geo && Array.isArray(geo.features)) ? geo : null;
  }

  /* Titik acuan satu geometri GeoJSON (koordinat pertamanya) agar klik
     baris di tabel bisa menerbangkan peta ke lokasi fitur. */
  function uploadedFeatureLatLng(geometry) {
    if (!geometry || !geometry.coordinates) return null;
    var c = geometry.coordinates;
    try {
      switch (geometry.type) {
        case 'Point': return [c[1], c[0]];
        case 'MultiPoint':
        case 'LineString': return c.length ? [c[0][1], c[0][0]] : null;
        case 'MultiLineString':
        case 'Polygon': return (c.length && c[0].length) ? [c[0][0][1], c[0][0][0]] : null;
        case 'MultiPolygon': return (c.length && c[0].length && c[0][0].length) ? [c[0][0][0][1], c[0][0][0][0]] : null;
      }
    } catch (e) { /* geometri tidak lazim: tanpa titik sorot */ }
    return null;
  }

  /* WFS GeoServer kadang mengirim EPSG:4326 dengan urutan sumbu lat/lon,
     walau GeoJSON umumnya memakai lon/lat. Untuk layer Indonesia, sumbu
     pertama bernilai lintang dan sumbu kedua bujur adalah tanda jelas untuk
     membalik koordinat. */
  function normalizeGeoportalGeometry(geometry) {
    if (!geometry || !geometry.coordinates) return geometry;
    var copy;
    try { copy = JSON.parse(JSON.stringify(geometry)); } catch (e) { return geometry; }
    function firstPosition(value) {
      if (!Array.isArray(value)) return null;
      if (value.length >= 2 && typeof value[0] === 'number' && typeof value[1] === 'number') return value;
      for (var i = 0; i < value.length; i++) {
        var found = firstPosition(value[i]);
        if (found) return found;
      }
      return null;
    }
    var first = firstPosition(copy.coordinates);
    if (!first) return copy;
    var projected = Math.abs(first[0]) > 180 || Math.abs(first[1]) > 90;
    var swap = Math.abs(first[0]) <= 90 && Math.abs(first[1]) > 90 && Math.abs(first[1]) <= 180;
    function visit(value) {
      if (!Array.isArray(value)) return;
      if (value.length >= 2 && typeof value[0] === 'number' && typeof value[1] === 'number') {
        if (projected && window.L && L.CRS && L.CRS.EPSG3857) {
          var unprojected = L.CRS.EPSG3857.unproject(L.point(value[0], value[1]));
          value[0] = unprojected.lng;
          value[1] = unprojected.lat;
        } else if (swap) { var temp = value[0]; value[0] = value[1]; value[1] = temp; }
        return;
      }
      value.forEach(visit);
    }
    if (projected || swap) visit(copy.coordinates);
    return copy;
  }

  /* Ratakan fitur GeoJSON jadi objek datar untuk tabel atribut. Nilai
     berupa objek diubah jadi JSON -- attribute-table.js hanya menyalin
     nilai primitif, jadi tanpa langkah ini kolomnya hilang begitu saja. */
  function flattenUploadedFeatures(entry) {
    var fc = uploadedFeatureCollection(entry);
    if (!fc) return [];
    return fc.features.map(function (feat) {
      var props = (feat && feat.properties) || {};
      var row = {};
      for (var k in props) {
        if (!Object.prototype.hasOwnProperty.call(props, k)) continue;
        var v = props[k];
        row[k] = (v !== null && typeof v === 'object') ? JSON.stringify(v) : v;
      }
      var geometry = feat && feat.geometry;
      if (entry.kind === 'geoportal-hub' && geometry) {
        geometry = normalizeGeoportalGeometry(geometry);
        row._geoGeometry = JSON.stringify(geometry);
      }
      row._ll = uploadedFeatureLatLng(geometry);
      return row;
    });
  }

  /* Buka sheet Tabel berisi SELURUH fitur satu baris unggahan. */
  async function bukaTabelFiturUnggahan(entry) {
    var fc = uploadedFeatureCollection(entry);
    /* Layer GeoPortal Hub tersimpan sebagai referensi WMS. Minta fitur dari
       WFS hanya saat tabel dibuka; gambar WMS tidak membawa tabel atribut. */
    if (!fc && entry && entry.kind === 'geoportal-hub' && typeof window.fetchGeoportalHubFeatureCollection === 'function') {
      try {
        fc = await window.fetchGeoportalHubFeatureCollection(entry.ref.key);
        entry.ref.geojson = fc;
      } catch (err) {
        if (window.showToast) window.showToast(err && err.message ? err.message : 'Gagal memuat tabel layer GeoPortal.', 'error');
        return;
      }
    }
    /* ArcGIS dynamic map layers dirender sebagai gambar, jadi saat layer
       pertama dimuat belum memiliki GeoJSON. Ambil seluruh halaman fitur
       hanya ketika tabel diminta, lalu gunakan jalur tabel yang sama. */
    if (!fc && entry && entry.kind === 'arcgis') {
      var mgr = window.ArcGISRestSourceManager;
      if (mgr && typeof mgr.getFeatureData === 'function') {
        try {
          fc = await mgr.getFeatureData(entry.ref.descriptor.key);
        } catch (err) {
          if (window.showToast) window.showToast('Gagal memuat fitur ArcGIS: ' + (err && err.message ? err.message : String(err)), 'error');
          return;
        }
      }
    }
    if (!fc || !fc.features.length) {
      if (window.showToast) window.showToast('Layer ini tidak memiliki daftar fitur.', 'info');
      return;
    }
    if (typeof window.registerDynamicAttrTable !== 'function' || typeof window.openAttrTableForLayer !== 'function') {
      if (window.showToast) window.showToast('Modul tabel atribut belum siap. Muat ulang halaman lalu coba lagi.', 'error');
      return;
    }
    window.registerDynamicAttrTable(entry.id, {
      name: entry.label,
      type: 'vector',
      getFeatures: function () { return flattenUploadedFeatures(entry); },
      getLatLng: function (item) { return item && item._ll ? item._ll : null; }
    });
    /* Kecilkan panel yang dapat menutupi sheet Tabel sebelum membukanya. */
    if (window.SheetDrag) {
      ['al', 'catalog-popup'].forEach(function (sheetId) {
        if (window.SheetDrag.isOpen(sheetId) && !window.SheetDrag.isMinimized(sheetId)) {
          window.SheetDrag.minimize(sheetId);
        }
      });
    }
    window.openAttrTableForLayer(entry.id);
  }

  function activeLayersPanelOpen() {
    return !!(window.SheetDrag && window.SheetDrag.isOpen && window.SheetDrag.isOpen('al'));
  }
  function getCatalogCheckbox(id) {
    var dropdown = document.getElementById('layerCatalogDropdown');
    if (dropdown && !dropdown.querySelector('.lc-item')) {
      buildLayerCatalog(dropdown);
      dropdown.dataset.built = '1';
    }
    return (dropdown && dropdown.querySelector('.lc-item input[type="checkbox"][data-layer-id="' + id + '"]')) ||
      document.querySelector('#mapCatalogList .lc-item input[type="checkbox"][data-layer-id="' + id + '"]');
  }
  /* Nyalakan/matikan layer dari panel: lewat checkbox katalog agar semua
     handler (legend terpadu, tabel atribut, dsb.) ikut berjalan. Bila
     katalog belum pernah dirender, render dulu tanpa membukanya. */
  function setLayerActiveFromPanel(id, on) {
    var dropdown = document.getElementById('layerCatalogDropdown');
    if (!dropdown) return;
    var cb = getCatalogCheckbox(id);
    if (!cb) return;
    if (cb.checked === !!on) return;
    cb.checked = !!on;
    cb.dispatchEvent(new Event('change'));
  }

  function renderActiveLayersPanel() {
    var body = document.getElementById('activeLayersSidebarBody');
    var empty = document.getElementById('activeLayersEmpty');
    if (!body) return;
    /* Urutan baris mengikuti susunan user (tombol ▲/▼), bukan urutan
       katalog; lihat sortActiveByUserOrder(). Termasuk baris layer
       unggahan (SHP/GeoJSON/GPX/KMZ + ArcGIS REST) hasil merge kartu
       "Layer Dimuat" GeoData (2026-11-01). */
    var items = collectActivePanelItems();
    /* Id entri unggahan -> entri, dipakai handler checkbox/mata/hapus. */
    var uploadedById = {};
    items.forEach(function (it) { if (it.uploaded) uploadedById[it.id] = it; });

    var countEl = document.getElementById('activeLayersCount');
    if (countEl) {
      countEl.textContent = String(items.length);
      countEl.hidden = items.length === 0;
    }
    var clearBtn = document.getElementById('alClearAll');
    if (clearBtn) clearBtn.hidden = items.length === 0;

    /* Buang daftar lama; empty-state dipertahankan sebagai elemen terpisah
       supaya teksnya tidak ikut terhapus. */
    Array.prototype.slice.call(body.querySelectorAll('.al-item')).forEach(function (n) { n.remove(); });

    items.forEach(function (l, li) {
      /* Baris unggahan: "sembunyi" = tidak ada di peta (bukan _alHiddenIds);
         datanya tetap tersimpan sampai ditekan tombol Hapus. */
      var isUploaded = !!l.uploaded;
      var isHidden = isUploaded ? !isUploadedLayerOnMap(l) : !!_alHiddenIds[l.id];
      var el = document.createElement('div');
      el.className = 'lc-item al-item' + (isHidden ? ' al-item-hidden' : '');

      var cb = document.createElement('input');
      cb.type = 'checkbox';
      /* Checkbox baris mengikuti visibilitas layer: baris tersembunyi lewat
         ikon mata tampil belum dicentang; mencentangnya menampilkan lagi. */
      cb.checked = !isHidden;
      cb.dataset.layerId = l.id;
      cb.id = 'al_active_' + l.id;

      var label = document.createElement('label');
      label.setAttribute('for', cb.id);
      label.textContent = l.label;
      /* Tooltip memuat nama lengkap + jenis & jumlah fitur. Perlu nama
         lengkap di sini karena CSS .al-item label memangkas nama panjang
         dengan elipsis supaya baris tetap satu baris. */
      label.title = l.subtitle ? (l.label + ' \u2014 ' + l.subtitle) : l.label;

      var actions = document.createElement('div');
      actions.className = 'lc-item-actions';

      /* Tombol mata paling kiri: aksi paling sering dipakai. Menyembunyikan
         layer dari peta tanpa mengeluarkannya dari daftar panel. */
      var eyeBtn = document.createElement('button');
      eyeBtn.type = 'button';
      eyeBtn.className = 'lc-attr-btn lc-attr-btn-show al-eye-btn';
      eyeBtn.dataset.layerId = l.id;
      eyeBtn.title = isHidden ? 'Tampilkan layer' : 'Sembunyikan layer';
      eyeBtn.innerHTML = isHidden ? EYE_OFF_ICON : EYE_ICON;
      eyeBtn.addEventListener('click', function (e) {
        e.stopPropagation();
        if (l.uploaded) {
          /* Entri unggahan: mata = tampilkan/sembunyikan di peta, baris
             tetap ada di daftar (data tidak dihapus). */
          setUploadedLayerOnMap(l, !isUploadedLayerOnMap(l));
        } else if (_alHiddenIds[l.id]) {
          delete _alHiddenIds[l.id];
          setLayerActiveFromPanel(l.id, true);
        } else {
          _alHiddenIds[l.id] = true;
          setLayerActiveFromPanel(l.id, false);
        }
        renderActiveLayersPanel();
      });
      actions.appendChild(eyeBtn);

      /* Ikon tabel khusus baris unggahan (2026-11-02): layer yang berasal
         dari panel GeoData ("Tambahkan data dari ArcGIS/GeoServer") dan
         unggahan SHP/GeoJSON/GPX/KMZ tidak punya id katalog, sehingga tombol
         Tabel Atribut bawaan tidak pernah muncul untuk barisnya. Daftar
         fiturnya sudah tersimpan di memori, jadi satu klik di ikon ini
         membuka seluruh fiturnya di sheet Tabel. */
      if (isUploaded) {
        var fcUnggahan = uploadedFeatureCollection(l);
        var arcgisDynamic = l.kind === 'arcgis' && l.ref && l.ref.descriptor && l.ref.descriptor.renderMode === 'dynamic';
        var geoportalWfs = l.kind === 'geoportal-hub' && l.ref && l.ref.meta && l.ref.meta.type !== 'arcgis';
        var vectorUpload = (l.kind === 'alat' || l.kind === 'draw') && l.leafletLayer && typeof l.leafletLayer.toGeoJSON === 'function';
        var catalogTableId = l.kind === 'catalog' ? l.catalogLayerId : null;
        var catalogTableSupported = catalogTableId && (catalogTableId === 'bpp-indonesia' ||
          (typeof hasAttrSupport === 'function' && hasAttrSupport(catalogTableId)));
        if ((fcUnggahan && fcUnggahan.features.length) || arcgisDynamic || geoportalWfs || vectorUpload || catalogTableSupported) {
          var tabelBtn = document.createElement('button');
          tabelBtn.type = 'button';
          tabelBtn.className = 'lc-attr-btn lc-attr-btn-show al-table-btn';
          tabelBtn.dataset.layerId = l.id;
          tabelBtn.title = catalogTableSupported
            ? 'Buka Tabel Atribut'
            : geoportalWfs
            ? 'Buka Tabel Atribut (memuat fitur dari WFS)'
            : fcUnggahan && fcUnggahan.features.length
            ? 'Lihat daftar fitur (' + fcUnggahan.features.length.toLocaleString('id-ID') + ' fitur)'
            : 'Muat dan lihat daftar fitur';
          tabelBtn.innerHTML = ATTR_ICON;
          tabelBtn.addEventListener('click', function (e) {
            e.stopPropagation();
            if (catalogTableSupported) {
              if (typeof openAttrTableForLayer === 'function') openAttrTableForLayer(catalogTableId);
              if (window.SheetDrag) {
                ['al', 'catalog-popup'].forEach(function (sheetId) {
                  if (window.SheetDrag.isOpen(sheetId) && !window.SheetDrag.isMinimized(sheetId)) {
                    window.SheetDrag.minimize(sheetId);
                  }
                });
              }
            } else {
              var tableButton = tabelBtn;
              tableButton.disabled = true;
              tableButton.setAttribute('aria-busy', 'true');
              tableButton.title = 'Memuat tabel atribut…';
              tableButton.innerHTML = LOADING_ICON;
              bukaTabelFiturUnggahan(l).finally(function () {
                if (!tableButton.isConnected) return;
                tableButton.disabled = false;
                tableButton.removeAttribute('aria-busy');
                tableButton.title = geoportalWfs
                  ? 'Buka Tabel Atribut (memuat fitur dari WFS)'
                  : 'Buka Tabel Atribut';
                tableButton.innerHTML = ATTR_ICON;
              });
            }
          });
          actions.appendChild(tabelBtn);
        }
      }

      /* Baris unggahan sudah memiliki tombol tabel khusus di atas. Setelah
         tabel dinamis didaftarkan, hasAttrSupport juga menjadi true untuk id
         unggahan; cegah tombol umum kedua muncul saat panel dirender ulang. */
      /* BPP selalu punya tabel atribut bawaan. Daftarkan tombolnya secara
         eksplisit agar render awal sheet tidak bergantung pada urutan muat
         registry attribute-table.js. */
      if (!isUploaded && (l.id === 'bpp-indonesia' ||
          (typeof hasAttrSupport === 'function' && hasAttrSupport(l.id)))) {
        var attrBtn = document.createElement('button');
        attrBtn.type = 'button';
        attrBtn.className = 'lc-attr-btn lc-attr-btn-show';
        attrBtn.dataset.layerId = l.id;
        attrBtn.title = 'Buka Tabel Atribut';
        attrBtn.innerHTML = ATTR_ICON;
        attrBtn.addEventListener('click', function (e) {
          e.stopPropagation();
          /* Panel Layer Aktif langsung diminimalkan jadi chip sebelum sheet
             tabel dibuka (permintaan 2026-11-01): keduanya sheet kanan dan
             panel menutupi sheet tabel atribut. Minimize, bukan tutup, supaya
             user bisa langsung memunculkannya lagi dari chip di pita bawah. */
          if (window.SheetDrag && window.SheetDrag.isOpen('al') && !window.SheetDrag.isMinimized('al')) {
            window.SheetDrag.minimize('al');
          }
          if (typeof isWmsAttrLayer === 'function' && isWmsAttrLayer(l.id)) {
            if (typeof openWmsAttrTable === 'function') openWmsAttrTable(l.id);
          } else if (typeof openAttrTableForLayer === 'function') {
            openAttrTableForLayer(l.id);
          }
        });
        actions.appendChild(attrBtn);
      }

      /* Pin hanya untuk layer katalog -- grup "Layer Dipin" membaca
         katalog, jadi baris unggahan tidak diberi tombol pin. */
      if (!l.uploaded) {
        var pinned = isPinnedLayer(l.id);
        var pinBtn = document.createElement('button');
        pinBtn.type = 'button';
        pinBtn.className = 'lc-pin-btn' + (pinned ? ' lc-pin-btn-active' : '');
        pinBtn.dataset.layerId = l.id;
        pinBtn.title = pinned ? 'Hapus Pin' : 'Pin Layer';
        pinBtn.innerHTML = pinned ? PIN_ICON_FILLED : PIN_ICON_OUTLINE;
        pinBtn.addEventListener('click', function (e) {
          e.stopPropagation();
          togglePinLayer(l.id);
          /* Tandai katalog perlu dirender ulang supaya ikon pin di dalamnya
             ikut menyesuaikan saat katalog dibuka lagi. */
          var dd = document.getElementById('layerCatalogDropdown');
          if (dd) delete dd.dataset.built;
          renderActiveLayersPanel();
        });
        actions.appendChild(pinBtn);
      }

      /* Baris unggahan (merge "Layer Dimuat", 2026-11-01): tombol Hapus
         untuk menghapus total layer, dan Export SHP (dipertahankan sesuai
         permintaan) untuk GeoServer WFS & ArcGIS REST. */
      if (isUploaded) {
        var hapusBtn = document.createElement('button');
        hapusBtn.type = 'button';
        hapusBtn.className = 'lc-attr-btn lc-attr-btn-show al-hapus-btn';
        hapusBtn.dataset.layerId = l.id;
        hapusBtn.title = 'Hapus layer';
        hapusBtn.innerHTML = TRASH_ICON;
        hapusBtn.addEventListener('click', function (e) {
          e.stopPropagation();
          hapusLayerUnggahan(l);
          renderActiveLayersPanel();
        });
        actions.appendChild(hapusBtn);

        var bisaEkspor = l.kind === 'arcgis' ||
          (l.kind === 'geoportal-hub' && l.ref && l.ref.meta && l.ref.meta.type !== 'arcgis') ||
          (l.kind === 'alat' && l.ref && l.ref.type === 'GeoServer WFS');
        if (bisaEkspor) {
          var eksBtn = document.createElement('button');
          eksBtn.type = 'button';
          eksBtn.className = 'lc-attr-btn lc-attr-btn-show al-export-btn';
          eksBtn.dataset.layerId = l.id;
          eksBtn.title = 'Export SHP';
          eksBtn.innerHTML = DOWNLOAD_ICON;
          eksBtn.addEventListener('click', function (e) {
            e.stopPropagation();
            eksporSHPUnggahan(l, eksBtn);
          });
          actions.appendChild(eksBtn);
        }
      }

      /* Tombol geser urutan ▲/▼ paling kanan: baris pertama tak bisa naik,
         baris terakhir tak bisa turun. Hanya menyusun daftar di panel ini. */
      var upBtn = document.createElement('button');
      upBtn.type = 'button';
      upBtn.className = 'lc-attr-btn lc-attr-btn-show al-move-btn';
      upBtn.dataset.layerId = l.id;
      upBtn.title = 'Naikkan urutan';
      upBtn.innerHTML = CHEVRON_UP;
      upBtn.disabled = li === 0;
      upBtn.addEventListener('click', function (e) {
        e.stopPropagation();
        alMoveLayer(l.id, -1);
      });
      actions.appendChild(upBtn);

      var downBtn = document.createElement('button');
      downBtn.type = 'button';
      downBtn.className = 'lc-attr-btn lc-attr-btn-show al-move-btn';
      downBtn.dataset.layerId = l.id;
      downBtn.title = 'Turunkan urutan';
      downBtn.innerHTML = CHEVRON_DOWN;
      downBtn.disabled = li === items.length - 1;
      downBtn.addEventListener('click', function (e) {
        e.stopPropagation();
        alMoveLayer(l.id, 1);
      });
      actions.appendChild(downBtn);

      el.appendChild(cb);
      el.appendChild(label);
      el.appendChild(actions);
      /* Slot iklan milik sheet harus tetap berada setelah seluruh daftar.
         Slot dibuat saat DOM siap, sedangkan baris layer baru dirender saat
         data layer tersedia; appendChild akan menaruh baris baru di bawah
         iklan dan membuatnya tampak menyela daftar. */
      var adSlot = body.querySelector(':scope > .active-layers-menu-adsense');
      if (adSlot) body.insertBefore(el, adSlot);
      else body.appendChild(el);
    });

    if (empty) empty.hidden = items.length > 0;

    body.querySelectorAll('.al-item input[type="checkbox"]').forEach(function (panelCb) {
      panelCb.addEventListener('change', function () {
        var idCb = panelCb.dataset.layerId;
        /* Baris unggahan: checkbox menampilkan/menyembunyikan layer di peta;
           data tetap tersimpan (hapus total lewat tombol Hapus). */
        if (uploadedById[idCb]) {
          setUploadedLayerOnMap(uploadedById[idCb], panelCb.checked);
          renderActiveLayersPanel();
          return;
        }
        /* Mencentang baris yang sedang tersembunyi = menampilkan lagi:
           status sembunyi dibersihkan sebelum layer dinyalakan. */
        if (panelCb.checked) delete _alHiddenIds[idCb];
        setLayerActiveFromPanel(idCb, panelCb.checked);
        renderActiveLayersPanel();
      });
    });
    updateActiveLayersBadge();
    /* Sinkronkan tumpukan peta dengan urutan daftar (semantik ArcGIS Pro):
       baris teratas = layer paling atas di peta. Murah dan idempoten,
       jadi aman dipanggil di setiap render panel. */
    applyAlMapOrder();
  }

  /* Badge jumlah layer aktif di tombol FAB. Dipanggil dari render panel,
     dari handler katalog, dan dari penyegaran saat layer bertambah/hilang
     di peta supaya angkanya tetap hidup walau panel tertutup. */
  function updateActiveLayersBadge() {
    var badge = document.getElementById('alFabCount');
    if (!badge) return;
    var n = collectActivePanelItems().length;
    badge.textContent = String(n);
    badge.hidden = n === 0;
  }

  var _timerActiveLayers = 0;
  function scheduleActiveLayersRefresh() {
    clearTimeout(_timerActiveLayers);
    _timerActiveLayers = setTimeout(function () {
      updateActiveLayersBadge();
      refreshMapCatalogAddButtons();
      if (activeLayersPanelOpen()) renderActiveLayersPanel();
    }, 300);
  }

  /* Penyegaran hidup: setiap layer masuk/keluar peta (termasuk toggle dari
     quick-layer-bar, panel GeoTani, dll.) badge diperbarui; panel dirender
     ulang hanya bila sedang terbuka. */
  if (typeof map !== 'undefined' && map && typeof map.on === 'function') {
    map.on('layeradd', scheduleActiveLayersRefresh);
    map.on('layerremove', scheduleActiveLayersRefresh);
    map.on('draw:edited', scheduleActiveLayersRefresh);
  }

  /* "Matikan Semua" di kepala panel: lewat checkbox katalog per layer
     (setLayerActiveFromPanel) supaya semua handler berjalan, persis cara
     kerja tombol lama di katalog. */
  (function bindAlClearAll() {
    var btn = document.getElementById('alClearAll');
    if (!btn || btn.__alBound) return;
    btn.__alBound = true;
    btn.addEventListener('click', function (e) {
      e.stopPropagation();
      collectActivePanelItems().forEach(function (l) {
        if (l.uploaded) {
          /* Entri unggahan ikut dimatikan (disembunyikan dari peta) tapi
             datanya tidak dihapus -- hapus total per baris lewat tombol Hapus. */
          setUploadedLayerOnMap(l, false);
          return;
        }
        setLayerActiveFromPanel(l.id, false);
      });
      /* Baris yang tadinya hanya disembunyikan lewat ikon mata (sudah tak
         dicentang di katalog) juga dibersihkan supaya daftar benar-benar
         kosong. */
      _alHiddenIds = {};
      renderActiveLayersPanel();
    });
  })();

  /* Kategori "Batas & Referensi Wilayah" selalu diletakkan paling bawah
     (permintaan 2026-10-31). Kategori dinamis -- IGTPR ATR/BPN dan sumber
     GeoPortal Hub -- di-push ke akhir LAYER_CATALOG_DATA lewat
     registerDynamicLayerCategory()/registerGeoportalCatalogLayers() saat
     katalog dibuka pertama kali, sehingga kategori batas ini bisa terdorong
     ke tengah. Fungsi ini menariknya kembali ke akhir daftar setiap kali
     katalog dirender. Idempoten: bila sudah paling bawah, tidak terjadi
     apa-apa. */
  function pindahkanKategoriBatasKeBawah() {
    var idx = -1;
    for (var i = 0; i < LAYER_CATALOG_DATA.length; i++) {
      if (LAYER_CATALOG_DATA[i].cat === 'Batas & Referensi Wilayah') { idx = i; break; }
    }
    if (idx < 0 || idx === LAYER_CATALOG_DATA.length - 1) return;
    LAYER_CATALOG_DATA.push(LAYER_CATALOG_DATA.splice(idx, 1)[0]);
  }

  /* ── Pratinjau miniatur basemap ala ArcGIS (2026-11-01) ─────────────
     Kategori Basemap dirender sebagai kartu bergrid; tiap kartu memakai
     SATU tile asli dari layanan basemap tersebut pada titik/zoom tetap
     (Jawa, z6) sehingga thumbnail selalu mencerminkan tampilan layer
     sungguhan, persis seperti gallery basemap di ArcGIS Pro.

     Hanya bekerja untuk layer dengan template tile XYZ (URL mengandung
     {z}). Layer WMS (nowcoast, petadasar) dan image layer (Landsat)
     mengembalikan null -> kartu memakai placeholder lc-bm-thumb-ph. */
  var BM_PV = { z: 6, lat: -7, lng: 109 };

  /* ── Pratinjau lokal (2026-11-01) ────────────────────────────────
     Thumbnail basemap statis sudah diunduh ke assets/img/basemap-preview
     oleh tools/gen-basemap-preview.mjs. Dengan memakai file lokal,
     membuka Katalog -> Basemap TIDAK lagi menarik tile remote (hemat
     kuota, tampil instan). Entri di bawah = id -> nama berkas.

     Layer real-time (BMKG Himawari/GK2A, NOAA GOES IR) TIDAK disimpan
     lokal karena thumbnail statis tidak mencerminkan kondisi terkini --
     kami biarkan memakai URL live (lihat basemapLivePreviewUrl).

     Untuk menambah/memperbarui: jalankan node tools/gen-basemap-preview.mjs
     lalu perbarui daftar BM_PV_LOCAL ini agar cocok dengan manifest. */
  var BM_PV_LOCAL = {
    'google-maps': 'google-maps.png',
    'osm': 'osm.png',
    'rupabumi': 'rupabumi.png',
    'esri-dark-gray': 'esri-dark-gray.jpg',
    'esri-topo': 'esri-topo.jpg',
    'esri-terrain': 'esri-terrain.jpg',
    'esri-street': 'esri-street.jpg',
    'esri-shaded-relief': 'esri-shaded-relief.jpg',
    'esri-physical': 'esri-physical.jpg',
    'esri-natgeo': 'esri-natgeo.jpg',
    'esri-satellite': 'esri-satellite.jpg',
    'google-satellite-kh': 'google-satellite-kh.jpg',
    'modis-terra': 'modis-terra.jpg',
    'modis-aqua': 'modis-aqua.jpg',
    'viirs-noaa20': 'viirs-noaa20.jpg',
    'viirs-noaa21': 'viirs-noaa21.jpg',
    'viirs-snpp': 'viirs-snpp.jpg',
    'oci-pace': 'oci-pace.jpg',
    'noaa-true-color': 'noaa-true-color.jpg',
    'noaa-goes-ir': 'noaa-goes-ir.jpg',
    'sentinel2': 'sentinel2.jpg',
    'sentinel2-l1c': 'sentinel2.jpg',
    /* Snapshot lokal untuk layer citra yang memakai ImageServer/WMS atau
       endpoint BMKG non-XYZ, sehingga kartu tidak kosong sambil menunggu tile. */
    'landsat-agriculture': 'sentinel2.jpg',
    'landsat-agriculture-v2': 'sentinel2.jpg',
    'bmkg-himawari': 'noaa-goes-ir.jpg',
    'bmkg-himawari-nc': 'noaa-true-color.jpg',
    'bmkg-himawari-wv': 'noaa-goes-ir.jpg',
    'bmkg-himawari-rp': 'viirs-noaa21.jpg',
    'bmkg-himawari-sw': 'noaa-goes-ir.jpg',
    'bmkg-himawari-sm': 'viirs-noaa20.jpg',
    'bmkg-himawari-va': 'noaa-goes-ir.jpg',
    'bmkg-himawari-vs': 'noaa-true-color.jpg',
    'bmkg-himawari-fd': 'noaa-true-color.jpg',
    'bmkg-himawari-hires': 'noaa-true-color.jpg',
    'bmkg-gk2a': 'noaa-goes-ir.jpg',
    'bmkg-gk2a-wv': 'noaa-goes-ir.jpg',
    'bmkg-gk2a-rp': 'viirs-noaa21.jpg',
    'eox-s2cloudless-2024': 'eox-s2cloudless-2024.jpg',
    'eox-blackmarble': 'eox-blackmarble.png',
    'eox-terrain-light': 'eox-terrain-light.jpg'
  };

  /* Generator thumbnail live (dipakai untuk layer yang tidak punya berkas
     lokal, mis. BMKG real-time). */
  function basemapLivePreviewUrl(id) {
    try {
      if (typeof baseTileLayers === 'undefined') return null;
      var ly = baseTileLayers[id];
      if (!ly || typeof ly._url !== 'string' || ly._url.indexOf('{z}') === -1) return null;
      var opts = ly.options || {};
      if (typeof opts.minZoom === 'number' && BM_PV.z < opts.minZoom) return null;
      if (typeof opts.maxZoom === 'number' && BM_PV.z > opts.maxZoom) return null;
      var n = Math.pow(2, BM_PV.z);
      var x = Math.floor((BM_PV.lng + 180) / 360 * n);
      var latR = BM_PV.lat * Math.PI / 180;
      var y = Math.floor((1 - Math.log(Math.tan(latR) + 1 / Math.cos(latR)) / Math.PI) / 2 * n);
      /* Layer BMKG memakai skema TMS -> sumbu y dibalik. */
      if (opts.tms) y = n - 1 - y;
      var subs = opts.subdomains || 'abc';
      var s = (typeof subs === 'string') ? subs.charAt(0) : String(subs[0]);
      var data = { z: BM_PV.z, x: x, y: y, s: s, r: '' };
      /* Token tambahan dari options: {Time} pada layer GIBS NASA, dll.
         L.Util.template melempar error bila ada token tak terisi -- sudah
         ditangkap try/catch sehingga kartu jatuh ke placeholder. */
      for (var k in opts) {
        if (typeof opts[k] === 'string' || typeof opts[k] === 'number') data[k] = opts[k];
      }
      var url = L.Util.template(ly._url, data);
      /* BMKG: URL bawaan diakhiri "baserun=" tanpa nilai; isi dengan
         modelrun terakhir bila pernah di-cache. Kalau kosong biarkan --
         tile kemungkinan gagal dan onerror kartu menampilkan placeholder. */
      var mm = url.match(/modelname=([^&]+)/);
      if (/baserun=$/.test(url) && mm && window._bmkgModelrunCache &&
          window._bmkgModelrunCache[mm[1]] && window._bmkgModelrunCache[mm[1]].length) {
        var arr = window._bmkgModelrunCache[mm[1]];
        url += encodeURIComponent(arr[arr.length - 1]);
      }
      return url;
    } catch (e) { return null; }
  }

  /* Pilih sumber thumbnail: berkas lokal bila tersedia (hemat & instan),
     selain itu pakai URL live (layer real-time BMKG/GOES). */
  function basemapPreviewUrl(id) {
    if (BM_PV_LOCAL[id]) return 'assets/img/basemap-preview/' + BM_PV_LOCAL[id];
    return basemapLivePreviewUrl(id);
  }

  function buildLayerCatalog(container) {
    pindahkanKategoriBatasKeBawah();
    var html = '<div class="lc-donation-banner">' +
      '<div class="lc-donation-mark" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8l1.1 1.1L12 21l7.8-7.5 1.1-1.1a5.5 5.5 0 0 0-.1-7.8Z"/></svg></div>' +
      '<div class="lc-donation-copy"><span class="lc-donation-eyebrow">DUKUNG PETA INDONESIA</span><strong class="lc-donation-text">Bantu RUANGKITA terus berkembang</strong><span class="lc-donation-note">Donasi Anda membantu biaya server, data, dan fitur baru.</span></div>' +
      '<div class="lc-donation-btns">' +
        '<a href="https://saweria.co/maspannn" target="_blank" rel="noopener noreferrer" class="lc-donation-btn lc-donation-saweria">Donasi</a>' +
        '<a href="https://www.paypal.com/paypalme/panjidanutirto" target="_blank" rel="noopener noreferrer" class="lc-donation-btn lc-donation-paypal" aria-label="Donasi melalui PayPal">PayPal</a>' +
      '</div>' +
      '<button type="button" class="lc-donation-close" aria-label="Tutup banner donasi">&times;</button>' +
    '</div>';
    /* Kotak cari tepat di bawah banner donasi, sebelum grup Layer Dipin.
       Sebelumnya ia diletakkan di antara grup "Layer Aktif" dan daftar
       kategori, sehingga tidak terlihat tanpa menggulir -- padahal itu cara
       paling cepat menjangkau layer yang namanya sulit diingat. */
    html += '<input type="text" class="lc-search lc-search-top" placeholder="Cari layer..." />';

      var pinIconOutline = '<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 17v5"/><path d="M9 11l-4 4h14l-4-4V5a2 2 0 0 0-2-2h-2a2 2 0 0 0-2 2z"/></svg>';
      var pinIconFilled = '<svg viewBox="0 0 24 24" width="12" height="12" fill="currentColor" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M12 17v5"/><path d="M9 11l-4 4h14l-4-4V5a2 2 0 0 0-2-2h-2a2 2 0 0 0-2 2z"/></svg>';

      var pinnedItems = [];
      if (_pinnedLayers.length > 0) {
        visibleCatalogCategories().forEach(function(cat) {
          var allLayers = visibleLayerEntries(cat.layers);
          if (cat.subcats) {
            cat.subcats.forEach(function(sc) { allLayers = allLayers.concat(visibleLayerEntries(sc.layers)); });
          }
          if (cat.type === 'basemap' && cat.groups) {
            cat.groups.forEach(function(grp) { allLayers = allLayers.concat(visibleLayerEntries(grp.layers)); });
          }
          allLayers.forEach(function(l) {
            var pi = _pinnedLayers.indexOf(l.id);
            if (pi >= 0) pinnedItems.push({ layer: l, order: pi, isBasemap: cat.type === 'basemap' });
          });
        });
        pinnedItems.sort(function (a, b) { return a.order - b.order; });
      }

      /* ══ FITUR CEBOL SEMBUNYI SEMENTARA (2026-11-01) ══
         Grup "Layer Dipin" disembunyikan atas permintaan. Pengumpulan
         pinnedItems() TETAP dijalankan sehingga jumlah pin & batas
         (PINNED_MAX) tidak terpengaruh -- hanya rendering yang dibungkus.
         Untuk menampilkan lagi: kembalikan kondisi di bawah jadi
         `if (pinnedItems.length > 0) {`. */
      var TAMPILKAN_LAYER_DIPIN = false;
      if (TAMPILKAN_LAYER_DIPIN && pinnedItems.length > 0) {
        html += '<div class="lc-category lc-pinned-group open">';
        html += '<div class="lc-pinned-header">';
        html += '<button class="lc-cat-header lc-pinned-header-btn" type="button">';
        html += '<svg class="lc-cat-arrow" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="9 18 15 12 9 6"/></svg>';
        html += '<span class="lc-cat-title lc-pinned-title">Layer Dipin</span>';
        html += '<span class="lc-cat-count">' + pinnedItems.length + ' / ' + PINNED_MAX + '</span>';
        html += '</button>';
        html += '<button class="lc-unpin-all" type="button" id="lcUnpinAll">Hapus Semua Pin</button>';
        html += '</div>';
        html += '<div class="lc-items">';
        pinnedItems.forEach(function(pi) {
          var l = pi.layer;
          if (pi.isBasemap) {
            var isActive = (l.id === currentBasemapName);
            html += '<div class="lc-item lc-item-pinned' + (isActive ? ' lc-basemap-active' : '') + '">';
            html += '<input type="radio" name="lc-basemap-pin" id="lc_bm_pin_' + l.id + '" data-basemap-id="' + l.id + '"' + (isActive ? ' checked' : '') + ' />';
            html += '<label for="lc_bm_pin_' + l.id + '">' + l.label + '</label>';
            html += '<div class="lc-item-actions">';
            if (isActive) html += '<span class="lc-basemap-badge">Aktif</span>';
            html += '<button type="button" class="lc-pin-btn lc-pin-btn-active" data-layer-id="' + l.id + '" title="Hapus Pin">' + pinIconFilled + '</button>';
            html += '</div></div>';
          } else {
            var el = findLayerById(l.id);
            var isChecked = el ? el.checked : (_layerCatalogState[l.id] || false);
            if (l.id === 'toggleHujanLayer' && typeof isHujanLayerActive === 'function') isChecked = isHujanLayerActive();
            html += '<div class="lc-item lc-item-pinned">';
            html += '<input type="checkbox" id="lc_pin_' + l.id + '" data-layer-id="' + l.id + '"' + (l.geoportalKey ? ' data-geoportal-key="' + l.geoportalKey + '"' : '') + (isChecked ? ' checked' : '') + ' />';
            html += '<label for="lc_pin_' + l.id + '">' + l.label + '</label>';
            html += '<div class="lc-item-actions">';
            if (l.id !== 'toggleBmkgNormalHujan' && (l.id.indexOf('isee-soil-') !== 0 || l.id === 'isee-soil-boundaries')) {
              html += '<button type="button" class="lc-attr-btn' + ((isChecked || l.id === 'isee-soil-boundaries') ? ' lc-attr-btn-show' : '') + '" data-layer-id="' + l.id + '" title="Buka Tabel Atribut">';
              html += '<svg viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="2" width="12" height="12" rx="1.5"/><line x1="2" y1="5.5" x2="14" y2="5.5"/><line x1="2" y1="9" x2="14" y2="9"/><line x1="5.5" y1="2" x2="5.5" y2="14"/><line x1="9" y1="2" x2="9" y2="14"/></svg>';
              html += '</button>';
            }
            html += '<button type="button" class="lc-pin-btn lc-pin-btn-active" data-layer-id="' + l.id + '" title="Hapus Pin">' + pinIconFilled + '</button>';
            html += '</div></div>';
          }
        });
        html += '</div></div>';
      }

      /* Grup "Layer Aktif" lama (kumpulkan layer tercentang + tombol
         "Matikan Semua") dipindahkan ke sheet khusus #activeLayersSidebar
         pada 2026-10-31 -- lihat collectActiveCatalogLayers() dan
         renderActiveLayersPanel(). Katalog kini murni donasi + cari +
         Layer Dipin + daftar kategori. */

    visibleCatalogCategories().forEach(function(cat, ci) {
      var allLayers = visibleLayerEntries(cat.layers);
      if (cat.subcats) {
        cat.subcats.forEach(function(sc) { allLayers = allLayers.concat(visibleLayerEntries(sc.layers)); });
      }
      var totalCount = allLayers.length;
      var checked = allLayers.filter(function(l) {
        var el = findLayerById(l.id);
        var isOn = (el && el.checked) || _layerCatalogState[l.id];
        if (l.id === 'toggleHujanLayer' && typeof isHujanLayerActive === 'function') {
          isOn = isHujanLayerActive();
        }
        return isOn;
      }).length;
      /* Semua kategori mulai tertutup agar katalog lebih ringan dirender.
         Kecuali Basemap -- selalu terbuka (lihat di bawah). */
      var isOpenCat = (cat.type === 'basemap');
      html += '<div class="lc-category' + (isOpenCat ? ' open' : '') + '" data-ci="' + ci + '"' + (cat.type === 'basemap' ? ' data-lc-always-open="1"' : '') + '>';
      html += '<button class="lc-cat-header" type="button">';
      html += '<svg class="lc-cat-arrow" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="9 18 15 12 9 6"/></svg>';
      html += '<span class="lc-cat-title">' + cat.cat + '</span>';
      if (cat.type === 'basemap') {
        html += '<span class="lc-cat-count">' + currentBasemapName + '</span>';
      } else {
        html += '<span class="lc-cat-count">' + checked + ' / ' + totalCount + '</span>';
      }
      html += '</button>';
      html += '<div class="lc-items">';
      if (LAYER_CATALOG_DESCRIPTIONS[cat.cat]) {
        html += '<p class="lc-category-description">' + LAYER_CATALOG_DESCRIPTIONS[cat.cat] + '</p>';
      }
      if (cat.type === 'basemap' && cat.groups) {
        cat.groups.forEach(function(grp) {
          html += '<div class="lc-basemap-group">' + grp.group + '</div>';
          /* GRID KARTU BASEMAP ALA ARCGIS (2026-11-01): tiap basemap jadi
             kartu dengan thumbnail peta asli (basemapPreviewUrl) + nama.
             Radio tetap "lc-basemap" supaya handler pemilihan basemap
             lama tetap berlaku; kartu bisa diklik di mana pun lewat label. */
          html += '<div class="lc-bm-grid">';
          visibleLayerEntries(grp.layers).filter(function (l) {
            return l.id.indexOf('bmkg-himawari') !== 0 && l.id.indexOf('bmkg-gk2a') !== 0;
          }).forEach(function(l) {
            var isActive = (l.id === currentBasemapName);
            var bmPinned = isPinnedLayer(l.id);
            var pv = basemapPreviewUrl(l.id);
            html += '<div class="lc-item lc-bm-card' + (isActive ? ' lc-basemap-active' : '') + '" data-basemap-id="' + l.id + '">';
            html += '<input type="radio" name="lc-basemap" id="lc_bm_' + l.id + '" data-basemap-id="' + l.id + '"' + (isActive ? ' checked' : '') + ' />';
            html += '<label for="lc_bm_' + l.id + '">';
            html += '<span class="lc-bm-thumb' + (pv ? '' : ' lc-bm-thumb-ph') + '">';
            /* & pada URL query (mis. Google lyrs=m&x=...) di-escape agar
               valid sebagai atribut HTML. */
            if (pv) html += '<img src="' + pv.replace(/&/g, '&amp;') + '" alt="" loading="eager" decoding="async" />';
            html += '</span>';
            html += '<span class="lc-bm-name">' + l.label + '</span>';
            html += '</label>';
            if (isActive) html += '<span class="lc-basemap-badge">Aktif</span>';
            html += '<button type="button" class="lc-pin-btn' + (bmPinned ? ' lc-pin-btn-active' : '') + '" data-layer-id="' + l.id + '" title="' + (bmPinned ? 'Hapus Pin' : 'Pin Layer') + '">' + (bmPinned ? pinIconFilled : pinIconOutline) + '</button>';
            html += '</div>';
          });
          html += '</div>';
        });
      } else if (cat.subcats) {
        cat.subcats.forEach(function(sc) {
          html += '<div class="lc-subcat-header">' + sc.subcat + '</div>';
          visibleLayerEntries(sc.layers).forEach(function(l) {
            if (l.href) {
              html += '<div class="lc-item"><a href="' + l.href + '" target="_blank" rel="noopener noreferrer" style="padding:8px 10px;color:#2563eb;font-size:12px;font-weight:600;text-decoration:none;">' + l.label + ' ↗</a></div>';
              return;
            }
            var el = findLayerById(l.id);
            var isChecked = el ? el.checked : (_layerCatalogState[l.id] || false);
            if (l.id === 'toggleHujanLayer' && typeof isHujanLayerActive === 'function') {
              isChecked = isHujanLayerActive();
            }
            var isQgisLocalEntry = l.id === 'toggleBhumiPersilQgisLocalLayer';
            var isBhumiEntry = l.id.indexOf('bhumi-') === 0 || isQgisLocalEntry;
            html += '<div class="lc-item' + (l.unavailable ? ' lc-item-unavailable' : '') + '">';
html += '<input type="checkbox" id="lc_' + l.id + '" data-layer-id="' + l.id + '"' + (l.geoportalKey ? ' data-geoportal-key="' + l.geoportalKey + '"' : '') + (l.dynamicKey ? ' data-dynamic-key="' + l.dynamicKey + '"' : '') + (l.unavailable ? ' disabled' : '') + (isChecked ? ' checked' : '') + ' />';
            html += '<label for="lc_' + l.id + '">' + l.label + '</label>';
            html += '<div class="lc-item-actions">';
            if (!isBhumiEntry && l.id !== 'toggleBmkgNormalHujan' && (l.id.indexOf('isee-soil-') !== 0 || l.id === 'isee-soil-boundaries')) {
              html += '<button type="button" class="lc-attr-btn' + ((isChecked || l.id === 'isee-soil-boundaries') ? ' lc-attr-btn-show' : '') + '" data-layer-id="' + l.id + '" title="Buka Tabel Atribut">';
              html += '<svg viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="2" width="12" height="12" rx="1.5"/><line x1="2" y1="5.5" x2="14" y2="5.5"/><line x1="2" y1="9" x2="14" y2="9"/><line x1="5.5" y1="2" x2="5.5" y2="14"/><line x1="9" y1="2" x2="9" y2="14"/></svg>';
              html += '</button>';
            }
            if (!isBhumiEntry) {
              var pinned = isPinnedLayer(l.id);
              html += '<button type="button" class="lc-pin-btn' + (pinned ? ' lc-pin-btn-active' : '') + '" data-layer-id="' + l.id + '" title="' + (pinned ? 'Hapus Pin' : 'Pin Layer') + '">' + (pinned ? pinIconFilled : pinIconOutline) + '</button>';
            }
            html += '</div></div>';
            if (isQgisLocalEntry) {
              html += '<div class="lc-local-source-note">Memerlukan plugin BHUMI Persil aktif di komputer ini. Jika plugin memakai port selain 8765, sesuaikan port pada URL.</div>';
              html += '<button type="button" class="lc-copy-xyz-btn" data-copy-bhumi-qgis-xyz="1">Salin URL XYZ untuk QGIS</button>';
            }
            if (l.id === 'toggleBmkgNormalHujan') {
              var selectedMonth = Number(window._bmkgNormalHujanMonth || 0);
              var monthLabels = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
              html += '<div style="padding:2px 10px 10px 30px;"><label for="bmkgNormalHujanMonth" style="display:block;font-size:11px;margin-bottom:4px;">Pilih bulan</label><select id="bmkgNormalHujanMonth" style="width:100%;padding:6px 8px;border:1px solid #cbd5e1;border-radius:6px;background:#fff;color:#334155;font-size:12px;">';
              monthLabels.forEach(function(month, index) { html += '<option value="' + index + '"' + (selectedMonth === index ? ' selected' : '') + '>' + month + '</option>'; });
              html += '</select><small style="display:block;margin-top:4px;color:#64748b;">Rata-rata klimatologis 30 tahun · BMKG</small></div>';
            }
          });
        });
      } else {
        (cat.layers || []).forEach(function(l) {
          var el = findLayerById(l.id);
          var isChecked = el ? el.checked : (_layerCatalogState[l.id] || false);
          if (l.id === 'toggleHujanLayer' && typeof isHujanLayerActive === 'function') {
            isChecked = isHujanLayerActive();
          }
          html += '<div class="lc-item">';
          html += '<input type="checkbox" id="lc_' + l.id + '" data-layer-id="' + l.id + '"' + (l.geoportalKey ? ' data-geoportal-key="' + l.geoportalKey + '"' : '') + (isChecked ? ' checked' : '') + ' />';
          html += '<label for="lc_' + l.id + '">' + l.label + '</label>';
          html += '<div class="lc-item-actions">';
          /* Layer dari kategori dinamis (IGTPR) adalah WMS tile raster tanpa
             tabel atribut, jadi tombol tabel atribut disembunyikan. */
          if ((!l.dynamicKey || l.dynamicAttrTable) && l.id !== 'toggleHwsdIndonesia' && l.id.indexOf('kwshutan-planologi') !== 0 && l.id.indexOf('brmp-provitas') !== 0 && l.id.indexOf('brmp-ip') !== 0 && l.id.indexOf('brmp-sc') !== 0 && (l.id.indexOf('isee-soil-') !== 0 || l.id === 'isee-soil-boundaries')) {
            html += '<button type="button" class="lc-attr-btn' + ((isChecked || l.id === 'toggleJenisTanahJateng' || l.id === 'toggleGeologiArcGISOnline' || l.id === 'isee-soil-boundaries') ? ' lc-attr-btn-show' : '') + '" data-layer-id="' + l.id + '" title="Buka Tabel Atribut">';
            html += '<svg viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="2" width="12" height="12" rx="1.5"/><line x1="2" y1="5.5" x2="14" y2="5.5"/><line x1="2" y1="9" x2="14" y2="9"/><line x1="5.5" y1="2" x2="5.5" y2="14"/><line x1="9" y1="2" x2="9" y2="14"/></svg>';
            html += '</button>';
          }
          if (l.id === 'toggleJenisTanahJateng') html += '<button type="button" class="lc-fit-btn" data-layer-id="' + l.id + '" title="Arahkan peta ke seluruh Jawa Tengah" aria-label="Arahkan peta ke seluruh Jawa Tengah"><svg viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M3 13 13 3M5 3h8v8"/></svg></button>';
          if (l.id === 'toggleGeologiArcGISOnline') html += '<button type="button" class="lc-fit-btn" data-layer-id="' + l.id + '" title="Arahkan peta ke seluruh data geologi" aria-label="Arahkan peta ke seluruh data geologi"><svg viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M3 13 13 3M5 3h8v8"/></svg></button>';
          var pinned2 = isPinnedLayer(l.id);
          html += '<button type="button" class="lc-pin-btn' + (pinned2 ? ' lc-pin-btn-active' : '') + '" data-layer-id="' + l.id + '" title="' + (pinned2 ? 'Hapus Pin' : 'Pin Layer') + '">' + (pinned2 ? pinIconFilled : pinIconOutline) + '</button>';
          html += '</div></div>';
        });
      }
      html += '</div></div>';
    });

    container.innerHTML = html;
    container.classList.remove('lc-search-active');

    container.querySelectorAll('.lc-copy-xyz-btn').forEach(function (btn) {
      btn.addEventListener('click', function (event) {
        event.preventDefault();
        event.stopPropagation();
        salinBhumiQgisXyz(btn);
      });
    });

    /* Thumbnail basemap yang tile-nya gagal dimuat (mis. BMKG tanpa
       baserun, layanan sedang turun) diganti placeholder grid peta --
       kartu tetap utuh dan tetap bisa diklik. */
    container.querySelectorAll('.lc-bm-thumb img').forEach(function(img) {
      img.addEventListener('error', function () {
        var th = img.closest('.lc-bm-thumb');
        if (th) th.classList.add('lc-bm-thumb-ph');
        img.remove();
      });
    });

    /* Tombol "Matikan Semua" kini milik panel Layer Aktif (#alClearAll di
       index.html), bukan lagi #lcClearAll di katalog; wiring-nya ada di
       blok panel Active Layers Sidebar. */

    var unpinAllBtn = document.getElementById('lcUnpinAll');
    if (unpinAllBtn) {
      unpinAllBtn.addEventListener('click', function(e) {
        e.stopPropagation();
        _pinnedLayers = [];
        savePinnedLayers();
        buildLayerCatalog(container);
      });
    }

    container.querySelectorAll('.lc-pin-btn').forEach(function(btn) {
      btn.addEventListener('click', function(e) {
        e.stopPropagation();
        var id = btn.dataset.layerId;
        togglePinLayer(id);
        buildLayerCatalog(container);
      });
    });

    container.querySelectorAll('.lc-cat-header').forEach(function(btn) {
      btn.addEventListener('click', function() {
        var cat = btn.closest('.lc-category');
        /* Kategori Basemap selalu terbuka -- abaikan klik penutup (2026-11-01). */
        if (cat.hasAttribute('data-lc-always-open')) return;
        cat.classList.toggle('open');
      });
    });

    container.querySelectorAll('.lc-item[data-basemap-id]').forEach(function(item) {
      item.addEventListener('click', function(e) {
        if (e.target.closest('input, label, button')) return;
        var radio = item.querySelector('input[type="radio"]');
        if (radio && !radio.checked) radio.click();
      });
    });

    container.querySelectorAll('input[name="lc-basemap"]').forEach(function(radio) {
      radio.addEventListener('change', function() {
        var bmId = radio.dataset.basemapId;
        var categoryIndex = radio.closest('.lc-category') && radio.closest('.lc-category').dataset.ci;
        setBaseMap(bmId);
        buildLayerCatalog(container);
        if (categoryIndex != null) {
          var restoredCategory = container.querySelector('.lc-category[data-ci="' + categoryIndex + '"]');
          if (restoredCategory) restoredCategory.classList.add('open');
        }
      });
    });

    container.querySelectorAll('input[name="lc-basemap-pin"]').forEach(function(radio) {
      radio.addEventListener('change', function() {
        var bmId = radio.dataset.basemapId;
        setBaseMap(bmId);
        buildLayerCatalog(container);
      });
    });

    container.querySelectorAll('.lc-item input[type="checkbox"]').forEach(function(cb) {
      cb.addEventListener('change', function() {
        var id = cb.dataset.layerId;
        /* Registry urutan peta (2026-11-01): rekam objek Leaflet yang muncul
           saat id dicentang; bersihkan saat id dicentang keluar. Lihat blok
           _alLayerRegistry di panel Layer Aktif. */
        if (cb.checked) startAlLayerCapture(id);
        else delete _alLayerRegistry[id];
        var hasWindowToggle = !!cb.dataset.geoportalKey || !!cb.dataset.dynamicKey ||
          (id === 'toggleSignificantMarkers' && typeof window.toggleSignificantMarkers === 'function') ||
          (id === 'toggleFeltMarkers' && typeof window.toggleFeltMarkers === 'function') ||
          (id === 'toggleLatestEarthquake' && typeof window.toggleLatestEarthquake === 'function') ||
          (id === 'toggleHguVectorTiles' && typeof window.toggleHguVectorTiles === 'function') ||
          (id === 'bps-wilkerstat-desa-2025' && typeof window.toggleBpsWilkerstatLayer === 'function') ||
          (id.indexOf('big-hosted-') === 0 && typeof window.toggleBigHostedService === 'function') ||
          (id.indexOf('bmkg-nowcasting-') === 0 && typeof window.toggleBmkgNowcastingLayer === 'function') ||
          (id.indexOf('arcgis-hosted-vector-') === 0 && typeof window.toggleHostedArcgisVectorTile === 'function') ||
          (id === 'toggleSebaranPasar' && typeof window.toggleSebaranPasar === 'function') ||
          (id === 'toggleSppgSebaranLayer' && typeof window.toggleSppgSebaranLayer === 'function') ||
          (id === 'toggleSppgLayer' && typeof window.toggleSppg === 'function') ||
          (id === 'toggleSppgDistrictLayer' && typeof window.toggleSppgDistrictLayer === 'function') ||
          (id === 'bpp-indonesia' && typeof window.toggleBppIndonesiaLayer === 'function') ||
          (id === 'toggleTransjakarta' && typeof window.toggleTransjakarta === 'function') ||
          (id === 'toggleTransjogja' && typeof window.toggleTransjogja === 'function') ||
          (id === 'toggleTollRoad' && typeof window.toggleTollRoadLayer === 'function') ||
          (id === 'toggleNationalRoad' && typeof window.toggleNationalRoadLayer === 'function') ||
          (id === 'toggleNonTollRoad' && typeof window.toggleNonTollRoadLayer === 'function') ||
          (id === 'toggleBumiPersilLayer' && typeof window.toggleBumiPersilLayer === 'function') ||
          (id === 'toggleGistaruPersilLayer' && typeof window.toggleGistaruPersilLayer === 'function') ||
          (id === 'toggleBhumiPersilNasionalLayer' && typeof window.toggleBhumiPersilNasionalLayer === 'function') ||
          (id === 'toggleBhumiPersilQgisLocalLayer' && typeof window.toggleBhumiPersilQgisLocalLayer === 'function') ||
          (id === 'toggleSawahGislinerLayer' && typeof window.toggleSawahGislinerLayer === 'function') ||
          (id === 'toggleJenisTanahJateng' && typeof window.toggleJenisTanahJateng === 'function') ||
          (id === 'toggleHwsdIndonesia' && typeof window.toggleHwsdIndonesia === 'function') ||
          (id === 'toggleGeologiArcGISOnline' && typeof window.toggleGeologiArcGISOnline === 'function') ||
          (id === 'toggleBouguerBMKG' && typeof window.toggleBouguerBMKG === 'function') ||
          (id === 'toggleBmkgCurahHujan' && typeof window.toggleBmkgCurahHujan === 'function') ||
          (id === 'toggleBmkgHariHujan' && typeof window.toggleBmkgHariHujan === 'function') ||
          (id === 'toggleBmkgNormalHujan' && typeof window.toggleBmkgNormalHujan === 'function') ||
          (id === 'toggleTomTomTraffic' && typeof window.toggleTomTomTraffic === 'function') ||
          (id.indexOf('isric-soil-') === 0 && typeof window.toggleIsricSoilLayer === 'function') ||
          (id.indexOf('isee-soil-') === 0 && typeof window.toggleIseeSoilLayer === 'function') ||
          (id === 'toggleHujanLayer') ||
          (id === 'toggleFsvaLayer' && typeof window.toggleFsvaLayer === 'function') ||
          id.indexOf('st2023:') === 0 ||
          id === 'bps-lbs-2024' ||
          id.indexOf('arcgis-') === 0 ||
           id === 'toggleChlorophyllOverlay' ||
            id === 'toggleParOverlay' ||
           (id.indexOf('opt-') === 0 && typeof window.toggleOPTPest === 'function') ||
           (id.indexOf('optp-') === 0 && typeof window.toggleOPTPerkebunan === 'function') ||
           (id.indexOf('opth-') === 0 && typeof window.toggleOPTHorti === 'function') ||
           (id.indexOf('kategori-opt-') === 0 && typeof window.toggleKategoriWilayahOpt === 'function') ||
           (id === 'toggleSawahDilindungi' && typeof window.toggleSawahDilindungiLayer === 'function') ||
          id === 'toggleSawahNasional50k' ||
          id === 'toggleErosiLayer' ||
           id === 'toggleLsdTmsLayer' ||
           id === 'toggleLbsTmsLayer' ||
           id === 'toggleDiTmsLayer' ||
           id === 'toggleSaluranIrTmsLayer' ||
           id === 'toggleRtrwTmsLayer' ||
           id.indexOf('atrbpn-wms-') === 0 ||
           id.indexOf('sigap-') === 0 ||
           id.indexOf('kwshutan-planologi') === 0 ||
           id.indexOf('brmp-provitas') === 0 || id.indexOf('brmp-ip') === 0 || id.indexOf('brmp-sc') === 0 ||
            ((id.indexOf('glcluc-') === 0 || id.indexOf('natland-') === 0) && typeof window.toggleLclTileLayer === 'function') ||
           id === 'toggleSekolahLayer' ||
          id.indexOf('omi-') === 0 ||
           id === 'toggleEoxOverlay' ||
            (id.indexOf('toggleFu') === 0 && typeof window.toggleFuLayer === 'function');
        if (!hasWindowToggle) {
          var el = findLayerById(id);
          if (el) {
            el.checked = cb.checked;
            el.dispatchEvent(new Event('change'));
          } else {
            _layerCatalogState[id] = cb.checked;
          }
        } else {
          _layerCatalogState[id] = cb.checked;
          var el = findLayerById(id);
          if (el) el.checked = cb.checked;
        }
        if (id.indexOf('bhumi-identify:') === 0) bhumiIdentifySaveState();
        refreshMapCatalogAddButtons();
        if (id === 'toggleSignificantMarkers' && typeof window.toggleSignificantMarkers === 'function') {
          window.toggleSignificantMarkers(cb.checked);
        }
        if (id === 'toggleFeltMarkers' && typeof window.toggleFeltMarkers === 'function') {
          window.toggleFeltMarkers(cb.checked);
        }
        if (id === 'toggleLatestEarthquake' && typeof window.toggleLatestEarthquake === 'function') {
          window.toggleLatestEarthquake(cb.checked);
        }
        if (id === 'toggleHguVectorTiles' && typeof window.toggleHguVectorTiles === 'function') {
          window.toggleHguVectorTiles(cb.checked);
        }
        if (id.indexOf('big-hosted-') === 0 && typeof window.toggleBigHostedService === 'function') {
          window.toggleBigHostedService(id, cb.checked);
        }
        if (id.indexOf('arcgis-hosted-vector-') === 0 && typeof window.toggleHostedArcgisVectorTile === 'function') {
          window.toggleHostedArcgisVectorTile(id, cb.checked);
        }
        if (id.indexOf('bmkg-nowcasting-') === 0 && typeof window.toggleBmkgNowcastingLayer === 'function') {
          window.toggleBmkgNowcastingLayer(id, cb.checked);
        }
if (cb.dataset.geoportalKey && typeof window.toggleGeoportalCatalogLayer === 'function') {
          window.toggleGeoportalCatalogLayer(cb.dataset.geoportalKey, cb.checked);
        }
        if (cb.dataset.dynamicKey && typeof window.toggleDynamicCatalogLayer === 'function') {
          window.toggleDynamicCatalogLayer(cb.dataset.dynamicKey, cb.checked);
        }
        if (id === 'toggleSebaranPasar' && typeof window.toggleSebaranPasar === 'function') {
          window.toggleSebaranPasar(cb.checked);
        }
        if (id === 'toggleSppgSebaranLayer' && typeof window.toggleSppgSebaranLayer === 'function') {
          window.toggleSppgSebaranLayer(cb.checked);
        }
        if (id === 'toggleSppgLayer' && typeof window.toggleSppg === 'function') {
          window.toggleSppg(cb.checked);
        }
         if (id === 'toggleSppgDistrictLayer' && typeof window.toggleSppgDistrictLayer === 'function') {
           window.toggleSppgDistrictLayer(cb.checked);
         }
        if (id === 'bpp-indonesia' && typeof window.toggleBppIndonesiaLayer === 'function') {
          window.toggleBppIndonesiaLayer(cb.checked);
        }
        if (id.indexOf('opt-') === 0 && typeof window.toggleOPTPest === 'function') {
          window.toggleOPTPest(id, cb.checked);
        }
        if (id.indexOf('optp-') === 0 && typeof window.toggleOPTPerkebunan === 'function') {
          window.toggleOPTPerkebunan(id, cb.checked);
        }
        if (id.indexOf('opth-') === 0 && typeof window.toggleOPTHorti === 'function') {
          window.toggleOPTHorti(id, cb.checked);
        }
        if (id.indexOf('kategori-opt-') === 0 && typeof window.toggleKategoriWilayahOpt === 'function') {
          window.toggleKategoriWilayahOpt(id, cb.checked);
        }
        if (id === 'toggleTransjakarta' && typeof window.toggleTransjakarta === 'function') {
          window.toggleTransjakarta(cb.checked);
        }
        if (id === 'toggleTransjogja' && typeof window.toggleTransjogja === 'function') {
          window.toggleTransjogja(cb.checked);
        }
        if (id === 'toggleTollRoad' && typeof window.toggleTollRoadLayer === 'function') {
          window.toggleTollRoadLayer(cb.checked);
        }
        if (id === 'toggleNationalRoad' && typeof window.toggleNationalRoadLayer === 'function') {
          window.toggleNationalRoadLayer(cb.checked);
        }
        if (id === 'toggleNonTollRoad' && typeof window.toggleNonTollRoadLayer === 'function') {
          window.toggleNonTollRoadLayer(cb.checked);
        }
        if (id === 'toggleBumiPersilLayer' && typeof window.toggleBumiPersilLayer === 'function') {
          window.toggleBumiPersilLayer(cb.checked);
        }
        if (id === 'toggleGistaruPersilLayer' && typeof window.toggleGistaruPersilLayer === 'function') {
          window.toggleGistaruPersilLayer(cb.checked);
        }
        if (id === 'toggleBhumiPersilNasionalLayer' && typeof window.toggleBhumiPersilNasionalLayer === 'function') {
          window.toggleBhumiPersilNasionalLayer(cb.checked);
        }
        if (id === 'toggleBhumiPersilQgisLocalLayer' && typeof window.toggleBhumiPersilQgisLocalLayer === 'function') {
          window.toggleBhumiPersilQgisLocalLayer(cb.checked);
        }
        if (id === 'toggleSawahGislinerLayer' && typeof window.toggleSawahGislinerLayer === 'function') {
          window.toggleSawahGislinerLayer(cb.checked);
        }
        if (id === 'toggleJenisTanahJateng' && typeof window.toggleJenisTanahJateng === 'function') {
          window.toggleJenisTanahJateng(cb.checked);
          if (cb.checked && typeof window.openJenisTanahJatengTable === 'function') {
            window.openJenisTanahJatengTable();
          }
          if (cb.checked && typeof window.flyToJenisTanahJateng === 'function') {
            window.flyToJenisTanahJateng();
          }
        }
        if (id === 'toggleHwsdIndonesia' && typeof window.toggleHwsdIndonesia === 'function') {
          window.toggleHwsdIndonesia(cb.checked);
        }
        if (id === 'toggleGeologiBNPB' && typeof window.toggleGeologiBNPB === 'function') {
          window.toggleGeologiBNPB(cb.checked);
        }
        if (id === 'toggleGeologiArcGISOnline' && typeof window.toggleGeologiArcGISOnline === 'function') {
          window.toggleGeologiArcGISOnline(cb.checked);
        }
        if (id === 'toggleBouguerBMKG' && typeof window.toggleBouguerBMKG === 'function') {
          window.toggleBouguerBMKG(cb.checked);
        }
        if (id === 'toggleBmkgCurahHujan' && typeof window.toggleBmkgCurahHujan === 'function') {
          window.toggleBmkgCurahHujan(cb.checked);
        }
        if (id === 'toggleBmkgHariHujan' && typeof window.toggleBmkgHariHujan === 'function') {
          window.toggleBmkgHariHujan(cb.checked);
        }
        if (id === 'toggleBmkgNormalHujan' && typeof window.toggleBmkgNormalHujan === 'function') {
          window.toggleBmkgNormalHujan(cb.checked);
        }
        if (id === 'toggleTomTomTraffic' && typeof window.toggleTomTomTraffic === 'function') {
          window.toggleTomTomTraffic(cb.checked);
        }
        if (id.indexOf('isric-soil-') === 0 && typeof window.toggleIsricSoilLayer === 'function') {
          window.toggleIsricSoilLayer(id, cb.checked);
        }
        if (id.indexOf('isee-soil-') === 0 && typeof window.toggleIseeSoilLayer === 'function') {
          window.toggleIseeSoilLayer(id, cb.checked);
        }
        if (id === 'toggleProvinceBoundary' && typeof window.toggleProvinceBoundary === 'function') {
          window.toggleProvinceBoundary(cb.checked);
        }
        if (id === 'toggleChlorophyllOverlay' && typeof window.toggleChlorophyllOverlay === 'function') {
          window.toggleChlorophyllOverlay(cb.checked);
        }
        if (id === 'toggleParOverlay' && typeof window.toggleParOverlay === 'function') {
          window.toggleParOverlay(cb.checked);
        }
        if (id === 'toggleHujanLayer') {
          toggleHujanLayer(cb.checked);
        }
        if (id === 'toggleFsvaLayer' && typeof window.toggleFsvaLayer === 'function') {
          window.toggleFsvaLayer(cb.checked);
        }
        if (id === 'toggleEkoregion' && typeof window.toggleEkoregion === 'function') {
          window.toggleEkoregion(cb.checked);
        }
        if (id.indexOf('sigap-') === 0 && typeof window.toggleSigapLayer === 'function') {
          window.toggleSigapLayer(id, cb.checked);
        }
        if (id.indexOf('kwshutan-planologi') === 0 && typeof window.toggleKwshutanPlanologiLayer === 'function') {
          window.toggleKwshutanPlanologiLayer(cb.checked);
        }
        if (id.indexOf('brmp-provitas') === 0 && typeof window.toggleProvitasKementanLayer === 'function') {
          window.toggleProvitasKementanLayer(cb.checked);
        }
        if (id.indexOf('brmp-ip') === 0 && typeof window.toggleIpKementanLayer === 'function') {
          window.toggleIpKementanLayer(cb.checked);
        }
        if (id.indexOf('brmp-sc') === 0 && typeof window.toggleSiscropScLayer === 'function') {
          window.toggleSiscropScLayer(cb.checked);
        }
        if ((id.indexOf('glcluc-') === 0 || id.indexOf('natland-') === 0) && typeof window.toggleLclTileLayer === 'function') {
          window.toggleLclTileLayer(id, cb.checked);
        }
        if (id.indexOf('st2023:') === 0 && typeof window.toggleBpsSt2023Layer === 'function') {
          window.toggleBpsSt2023Layer(id, cb.checked);
        }
        if (id === 'bps-lbs-2024' && typeof window.toggleBpsWmts === 'function') {
          window.toggleBpsWmts(id, cb.checked);
        }
        if (id === 'bps-wilkerstat-desa-2025' && typeof window.toggleBpsWilkerstatLayer === 'function') {
          window.toggleBpsWilkerstatLayer(cb.checked);
        }
        if (id.indexOf('arcgis-') === 0 && typeof window.toggleArcgisSawah === 'function') {
          window.toggleArcgisSawah(id, cb.checked);
        }
        if (id === 'toggleSawahDilindungi' && typeof window.toggleSawahDilindungi === 'function') {
          window.toggleSawahDilindungi(cb.checked);
        }
        if (id === 'toggleSawahNasional50k' && typeof window.toggleSawahNasional50k === 'function') {
          window.toggleSawahNasional50k(cb.checked);
        }
        if (id === 'toggleErosiLayer' && typeof window.toggleErosiLayer === 'function') {
          window.toggleErosiLayer(cb.checked);
        }
        if (id === 'toggleSekolahLayer' && typeof window.toggleSekolahLayer === 'function') {
          window.toggleSekolahLayer(cb.checked);
        }
        if (id.indexOf('TmsLayer') !== -1 && typeof window.toggleAtrbpnTmsLayer === 'function') {
          window.toggleAtrbpnTmsLayer(id, cb.checked);
        }
        if (id.indexOf('atrbpn-wms-') === 0 && typeof window.toggleAtrbpnWmsLayer === 'function') {
          window.toggleAtrbpnWmsLayer(id, cb.checked);
        }
        if (id.indexOf('sitr-wms-') === 0 && typeof window.toggleSitrJatimWmsLayer === 'function') {
          window.toggleSitrJatimWmsLayer(id, cb.checked);
        }
        if (id.indexOf('omi-') === 0 && typeof window.toggleOmiLayer === 'function') {
          window.toggleOmiLayer(id, cb.checked);
        }
        if (id === 'toggleEoxOverlay' && typeof window.toggleEoxOverlay === 'function') {
          window.toggleEoxOverlay(cb.checked);
        }
        if (id === 'toggleBmkgTimezone' && typeof window.toggleBmkgTimezone === 'function') {
          window.toggleBmkgTimezone(cb.checked);
        }
        if (id.indexOf('toggleFu') === 0 && typeof window.toggleFuLayer === 'function') {
          window.toggleFuLayer(id, cb.checked);
        }
        if (id === 'toggleBmkgPrecip10days' && typeof window.toggleBmkgPrecip10days === 'function') {
          window.toggleBmkgPrecip10days(cb.checked);
        }
        if (id === 'toggleGhrsstSstAnomali' && typeof window.toggleGhrsstSstAnomali === 'function') {
          window.toggleGhrsstSstAnomali(cb.checked);
        }
        updateCatCount(cb.closest('.lc-category'));
        var attrBtn = cb.closest('.lc-item').querySelector('.lc-attr-btn');
        if (attrBtn) {
          if (cb.checked) {
            attrBtn.classList.add('lc-attr-btn-show');
          } else {
            attrBtn.classList.remove('lc-attr-btn-show');
          }
        }
        if (!cb.checked && typeof removeUnifiedLegend === 'function') {
          removeUnifiedLegend(id);
        }
        delete container.dataset.built;
        closeLayerCatalog();
        /* Panel Layer Aktif (kalau terbuka) dan badge FAB ikut menyesuaikan
           setiap kali user mengubah checkbox layer di katalog. */
        scheduleActiveLayersRefresh();
      });
    });

    container.querySelectorAll('.lc-attr-btn').forEach(function(btn) {
      btn.addEventListener('click', function(e) {
        e.stopPropagation();
        var id = btn.dataset.layerId;
        if (id === 'toggleJenisTanahJateng' && typeof window.openJenisTanahJatengTable === 'function') {
          window.openJenisTanahJatengTable();
          return;
        }
        if (id === 'toggleGeologiArcGISOnline' && typeof window.openGeologiArcGISOnlineTable === 'function') {
          window.openGeologiArcGISOnlineTable();
          return;
        }
        if (typeof hasAttrSupport === 'function' && hasAttrSupport(id)) {
          if (typeof isWmsAttrLayer === 'function' && isWmsAttrLayer(id)) {
            openWmsAttrTable(id);
          } else if (typeof openAttrTableForLayer === 'function') {
            /* openAttrTableForLayer, bukan openAttrTable: yang latter cuma
               membuka sheet kosong tanpa memuat data layer. */
            openAttrTableForLayer(id);
          }
        }
      });
    });

    container.querySelectorAll('.lc-fit-btn').forEach(function(btn) {
      btn.addEventListener('click', function(e) {
        e.stopPropagation();
        if (btn.dataset.layerId === 'toggleJenisTanahJateng' && typeof window.flyToJenisTanahJateng === 'function') {
          window.flyToJenisTanahJateng();
        }
        if (btn.dataset.layerId === 'toggleGeologiArcGISOnline' && typeof window.flyToGeologiArcGISOnline === 'function') {
          window.flyToGeologiArcGISOnline();
        }
      });
    });

    var searchInput = container.querySelector('.lc-search');
    if (searchInput) {
      searchInput.addEventListener('input', function() {
        var q = searchInput.value.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
        document.querySelectorAll('#layerCatalogDropdown, #mapCatalogList, #drawBasemapHost').forEach(function(root) {
          root.classList.toggle('lc-search-active', !!q);
        });
        document.querySelectorAll('#layerCatalogDropdown .lc-item, #mapCatalogList .lc-item, #drawBasemapHost .lc-item').forEach(function(item) {
          var label = item.querySelector('label');
          var text = (label ? label.textContent : item.textContent).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
          item.style.display = text.indexOf(q) !== -1 ? '' : 'none';
        });
        document.querySelectorAll('#layerCatalogDropdown .lc-category, #mapCatalogList .lc-category, #drawBasemapHost .lc-category').forEach(function(cat) {
          var hasVisibleItem = Array.prototype.some.call(cat.querySelectorAll('.lc-item'), function(item) {
            return item.style.display !== 'none';
          });
          cat.style.display = hasVisibleItem || !q ? '' : 'none';
          if (q) cat.classList.add('open');
          /* Kategori Basemap (always-open) tidak ditutup saat pencarian dikosongkan. */
          else if (cat.hasAttribute('data-lc-always-open')) cat.classList.add('open');
          else if (!cat.classList.contains('lc-pinned-group')) cat.classList.remove('open');
        });
      });
    }

    mountMapCatalogCategories(container);
  }

  function mountMapCatalogCategories(source) {
    var list = document.getElementById('mapCatalogList');
    var searchHost = document.getElementById('mapCatalogSearchHost');
    var basemapHost = document.getElementById('drawBasemapHost');
    if (!source) return;
    if (list) {
      list.replaceChildren();
      list.classList.remove('lc-search-active');
    }
    var search = source.querySelector('.lc-search');
    if (search && searchHost) {
      var searchWrap = document.createElement('div');
      searchWrap.className = 'geoportal-search-input-wrapper';
      var searchIcon = document.createElement('span');
      searchIcon.className = 'search-icon';
      searchIcon.setAttribute('aria-hidden', 'true');
      searchIcon.innerHTML = '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="7"></circle><path d="m20 20-4-4"></path></svg>';
      searchWrap.append(searchIcon, search);
      searchHost.replaceChildren(searchWrap);
    }
    Array.from(source.querySelectorAll('.lc-category')).forEach(function (category) {
      if (category.hasAttribute('data-lc-always-open')) {
        if (basemapHost) basemapHost.replaceChildren(category);
        return;
      }
      if (list) list.appendChild(category);
    });
    mountWofiBmkgSatelliteOverlays();
    decorateMapCatalogAddButtons();
  }

  function mountWofiBmkgSatelliteOverlays() {
    var host = document.getElementById('wofiBmkgSatelliteOverlayOptions');
    if (!host) return;
    var basemapCategory = LAYER_CATALOG_DATA.find(function (category) { return category.type === 'basemap'; });
    var layers = [];
    (basemapCategory && basemapCategory.groups || []).forEach(function (group) {
      layers = layers.concat(visibleLayerEntries(group.layers).filter(function (layer) {
        return layer.id.indexOf('bmkg-himawari') === 0 || layer.id.indexOf('bmkg-gk2a') === 0;
      }));
    });
    var groups = [
      { prefix: 'bmkg-himawari', title: 'Data satelit - Himawari-9', color: '#f59e0b' },
      { prefix: 'bmkg-gk2a', title: 'Data satelit - GK-2A', color: '#0e7490' }
    ];
    host.innerHTML = groups.map(function (group) {
      var groupLayers = layers.filter(function (layer) { return layer.id.indexOf(group.prefix) === 0; });
      if (!groupLayers.length) return '';
      return '<div class="wofi-satellite-group"><strong class="wofi-satellite-group-title">' + group.title + '</strong>' +
        groupLayers.map(function (layer) {
          var active = !!_bmkgSatelliteOverlayState[layer.id];
          var opacity = _bmkgSatelliteOpacityState[layer.id] == null ? 100 : _bmkgSatelliteOpacityState[layer.id];
          var modelRuns = _bmkgSatelliteRuns[BMKG_TILETYPE[layer.id]] || [];
          var selectedIndex = Math.max(0, modelRuns.indexOf(_bmkgSatelliteFrameSelection[layer.id]));
          return '<div class="wofi-satellite-overlay-option"><label class="wofi-layer-option">' +
            '<input type="checkbox" data-bmkg-satellite-overlay="' + layer.id + '"' + (active ? ' checked' : '') + '>' +
            '<span class="wofi-layer-swatch" style="background:' + group.color + '"></span>' +
            '<span><strong>' + layer.label + '</strong><small>Overlay satelit BMKG</small></span></label>' +
            '<details class="wofi-satellite-controls"><summary>Opasitas &amp; waktu citra</summary>' +
            '<label class="wofi-satellite-opacity"><span>Opasitas <output>' + opacity + '%</output></span>' +
            '<input type="range" min="0" max="100" step="5" value="' + opacity + '" data-bmkg-satellite-opacity="' + layer.id + '" aria-label="Opasitas ' + layer.label + '"></label>' +
            '<label class="wofi-satellite-time"><span>Waktu citra <output data-bmkg-satellite-time-label="' + layer.id + '">' + (modelRuns.length ? bmkgSatelliteFrameLabel(modelRuns[selectedIndex]) : 'Memuat waktu...') + '</output></span>' +
            '<input type="range" min="0" max="' + Math.max(0, modelRuns.length - 1) + '" step="1" value="' + selectedIndex + '" data-bmkg-satellite-time="' + layer.id + '" aria-label="Pilih waktu citra ' + layer.label + '"' + (modelRuns.length ? '' : ' disabled') + '></label></details></div>';
        }).join('') + '</div>';
    }).join('');
    if (host.dataset.overlayEventsBound === '1') return;
    host.dataset.overlayEventsBound = '1';
    host.addEventListener('change', function (event) {
      var checkbox = event.target;
      if (!checkbox.matches('input[data-bmkg-satellite-overlay]')) return;
      setBmkgSatelliteOverlay(checkbox.dataset.bmkgSatelliteOverlay, checkbox.checked);
    });
    host.addEventListener('input', function (event) {
      var slider = event.target;
      if (slider.matches('input[data-bmkg-satellite-time]')) {
        setBmkgSatelliteFrame(slider.dataset.bmkgSatelliteTime, slider.value);
        return;
      }
      if (!slider.matches('input[data-bmkg-satellite-opacity]')) return;
      setBmkgSatelliteOpacity(slider.dataset.bmkgSatelliteOpacity, slider.value);
      var output = slider.parentElement.querySelector('output');
      if (output) output.textContent = slider.value + '%';
    });
    if (!_bmkgSatelliteRunsRefreshTimer) {
      loadBmkgSatelliteModelruns(true);
      _bmkgSatelliteRunsRefreshTimer = window.setInterval(function () {
        if (window.isBmkgSatelliteOverlayActive()) loadBmkgSatelliteModelruns(true);
      }, 10 * 60 * 1000);
    } else loadBmkgSatelliteModelruns(false);
  }

  function decorateMapCatalogAddButtons() {
    var list = document.getElementById('mapCatalogList');
    if (!list) return;
    if (!list.dataset.addButtonsBound) {
      list.dataset.addButtonsBound = '1';
      list.addEventListener('click', function (event) {
        var button = event.target.closest('.geoportal-add-layer');
        if (!button || !list.contains(button)) return;
        event.preventDefault();
        event.stopPropagation();
        var row = button.closest('.lc-item');
        var checkbox = row && row.querySelector('input[type="checkbox"]');
        if (!checkbox || checkbox.disabled || typeof window.addMapCatalogLayerToActive !== 'function') return;
        var label = row.querySelector('label');
        var category = row.closest('.lc-category');
        var categoryLabel = category && category.querySelector('.lc-cat-title, .lc-cat-header, summary');
        window.addMapCatalogLayerToActive(checkbox.dataset.layerId, label ? label.textContent.trim() : checkbox.dataset.layerId,
          categoryLabel ? categoryLabel.textContent.trim() : 'Katalog Peta');
        updateMapCatalogAddButton(button, checkbox);
      });
    }
    list.querySelectorAll('.lc-item').forEach(function (row) {
      var checkbox = row.querySelector(':scope > input[type="checkbox"]');
      if (!checkbox) return;
      var button = row.querySelector(':scope > .geoportal-add-layer');
      if (!button) {
        button = document.createElement('button');
        button.type = 'button';
        button.className = 'geoportal-add-layer';
        button.dataset.layerId = checkbox.dataset.layerId || '';
        row.appendChild(button);
      }
      updateMapCatalogAddButton(button, checkbox);
    });
  }

  function updateMapCatalogAddButton(button, checkbox) {
    if (!button || !checkbox) return;
    var added = typeof window.isMapCatalogLayerAdded === 'function' && window.isMapCatalogLayerAdded(checkbox.dataset.layerId);
    button.classList.toggle('is-added', added);
    button.disabled = added || checkbox.disabled;
    button.title = added ? 'Sudah ada di Layer Aktif' : 'Tambahkan ke Layer Aktif';
    button.setAttribute('aria-label', button.title);
    button.innerHTML = added
      ? '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12 4 4L19 6"/></svg>'
      : '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>';
  }

  function refreshMapCatalogAddButtons() {
    var list = document.getElementById('mapCatalogList');
    if (!list) return;
    list.querySelectorAll('.lc-item').forEach(function (row) {
      var checkbox = row.querySelector(':scope > input[type="checkbox"]');
      var button = row.querySelector(':scope > .geoportal-add-layer');
      if (checkbox && button) updateMapCatalogAddButton(button, checkbox);
    });
  }

  function updateCatCount(catEl) {
    if (!catEl) return;
    var total = catEl.querySelectorAll('.lc-item').length;
    var checked = catEl.querySelectorAll('.lc-item input:checked').length;
    var countEl = catEl.querySelector('.lc-cat-count');
    if (countEl) countEl.textContent = checked + ' / ' + total;
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', mountWofiBmkgSatelliteOverlays, { once: true });
  } else {
    mountWofiBmkgSatelliteOverlays();
  }

  document.addEventListener('DOMContentLoaded', function() {
    var quickLayerRefresh = document.getElementById('quickLayerRefresh');
    if (quickLayerRefresh) quickLayerRefresh.addEventListener('click', function () { window.location.reload(); });
    var btn = document.getElementById('layerCatalogBtn');
    if (btn) btn.addEventListener('click', function(e) { e.stopPropagation(); toggleLayerCatalog(); });

    var mapCatalogCard = document.getElementById('mapCatalogCard');
    var geoportalHubCard = document.getElementById('geoportalHubCard');
    var mapCatalogPanel = document.getElementById('geodataMapCatalogPanel');
    var geoportalHubPanel = document.getElementById('geodataGeoportalHubPanel');
    var geodataToolsPanel = document.getElementById('geotoolsTabMuatData');
    function syncGeoportalCardVisibility() {
      var geodataToolCards = Array.from(document.querySelectorAll('#geotoolsTabMuatData > .geodata-tool-card'));
      geodataToolCards.forEach(function (card) { card.hidden = false; });
      if (mapCatalogPanel) mapCatalogPanel.hidden = false;
      if (geoportalHubPanel) geoportalHubPanel.hidden = false;
      if (geodataToolsPanel) geodataToolsPanel.hidden = false;
    }
    if (mapCatalogCard) {
      mapCatalogCard.addEventListener('toggle', function () {
        syncGeoportalCardVisibility();
        if (!mapCatalogCard.open) return;
        muatKategoriDinamis();
        buildLayerCatalogIfNeeded();
        var dropdown = document.getElementById('layerCatalogDropdown');
        if (dropdown) syncLayerCatalogState();
      });
    }
    if (geoportalHubCard) geoportalHubCard.addEventListener('toggle', syncGeoportalCardVisibility);
    document.addEventListener('toggle', function (event) {
      if (event.target && event.target.matches('#geotoolsTabMuatData > .geodata-tool-card')) {
        syncGeoportalCardVisibility();
      }
    }, true);
    syncGeoportalCardVisibility();

    document.addEventListener('click', function(e) {
      if (_layerCatalogOpen && !e.target.closest('.layer-catalog-dropdown') && !e.target.closest('.layer-catalog-btn')) {
        closeLayerCatalog();
      }
    });

    document.addEventListener('keydown', function(e) {
      if (e.key === 'Escape') {
        if (_layerCatalogOpen) closeLayerCatalog();
        /* Escape.yml::first dari minimal_chipik lalu restore, baru tutup.
           Dulu urutan ini bergantung pada dua variabel lokal yang sekarang
           sudah tidak ada; state-nya dibaca dari sheet-drag. */
        if (!window.SheetDrag) return;
        if (window.SheetDrag.isMinimized('geotools')) window.SheetDrag.restore('geotools');
        else if (window.SheetDrag.isOpen('geotools')) closeGeotoolsSheet();
      }
    });

    document.querySelectorAll('#sidebar-left input[type="checkbox"]').forEach(function(cb) {
      cb.addEventListener('change', function() {
        var container = document.getElementById('layerCatalogContent');
        if (container) delete container.dataset.built;
      });
    });
  });
