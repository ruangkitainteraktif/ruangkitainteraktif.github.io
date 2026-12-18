(function () {
  'use strict';

  var BI_API_RAW = 'https://www.bi.go.id/hargapangan/WebSite/TabelHarga';
  var GEOJSON_URL = 'assets/data/bps/geojson/provinsi.geojson';
  var COMMODITY_URL = 'assets/data/bi-hargapangan-commodities.json';
  var BPS_INFLASI_URL_125 = 'https://webapi.bps.go.id/v1/api/list/model/data/lang/ind/domain/0000/var/2263/th/125/key/4c135b6a06a97bd32fd0476067e0a5dd';
  var BPS_INFLASI_URL_126 = 'https://webapi.bps.go.id/v1/api/list/model/data/lang/ind/domain/0000/var/2263/th/126/key/4c135b6a06a97bd32fd0476067e0a5dd';
  var BPS_INFLASI_BULANAN_URL_125 = 'https://webapi.bps.go.id/v1/api/list/model/data/lang/ind/domain/0000/var/2262/th/125/key/4c135b6a06a97bd32fd0476067e0a5dd';
  var BPS_INFLASI_BULANAN_URL_126 = 'https://webapi.bps.go.id/v1/api/list/model/data/lang/ind/domain/0000/var/2262/th/126/key/4c135b6a06a97bd32fd0476067e0a5dd';
  var BPS_INFLASI_BULANAN_SERI_URL_126 = BPS_INFLASI_URL_126.replace('/var/2263/', '/var/1/');

  var PROXY_LIST = [
    function (url) { return 'https://kta-cors-proxy.ms-ruang-imajinasi.workers.dev/?url=' + encodeURIComponent(url); }
  ];

  var BPS_VERVAR_TO_PROV = {
    1100: 'ACEH', 1200: 'SUMATERA UTARA', 1300: 'SUMATERA BARAT',
    1400: 'RIAU', 1500: 'JAMBI', 1600: 'SUMATERA SELATAN',
    1700: 'BENGKULU', 1800: 'LAMPUNG', 1900: 'KEPULAUAN BANGKA BELITUNG',
    2100: 'KEPULAUAN RIAU', 3100: 'DKI JAKARTA', 3200: 'JAWA BARAT',
    3300: 'JAWA TENGAH', 3400: 'DI YOGYAKARTA', 3500: 'JAWA TIMUR',
    3600: 'BANTEN', 5100: 'BALI', 5200: 'NUSA TENGGARA BARAT',
    5300: 'NUSA TENGGARA TIMUR', 6100: 'KALIMANTAN BARAT',
    6200: 'KALIMANTAN TENGAH', 6300: 'KALIMANTAN SELATAN',
    6400: 'KALIMANTAN TIMUR', 6500: 'KALIMANTAN UTARA',
    7100: 'SULAWESI UTARA', 7200: 'SULAWESI TENGAH', 7300: 'SULAWESI SELATAN',
    7400: 'SULAWESI TENGGARA', 7500: 'GORONTALO', 7600: 'SULAWESI BARAT',
    8100: 'MALUKU', 8200: 'MALUKU UTARA', 9100: 'PAPUA BARAT',
    9200: 'PAPUA BARAT DAYA', 9400: 'PAPUA', 9500: 'PAPUA SELATAN',
    9600: 'PAPUA TENGAH', 9700: 'PAPUA PEGUNUNGAN', 9999: 'INDONESIA'
  };

  var PROVINCE_MAP = {
    1:  { code: '11', name: 'Aceh',                      nmprov: 'ACEH' },
    2:  { code: '12', name: 'Sumatera Utara',             nmprov: 'SUMATERA UTARA' },
    3:  { code: '13', name: 'Sumatera Barat',             nmprov: 'SUMATERA BARAT' },
    4:  { code: '14', name: 'Riau',                       nmprov: 'RIAU' },
    5:  { code: '21', name: 'Kepulauan Riau',             nmprov: 'KEPULAUAN RIAU' },
    6:  { code: '15', name: 'Jambi',                      nmprov: 'JAMBI' },
    7:  { code: '17', name: 'Bengkulu',                   nmprov: 'BENGKULU' },
    8:  { code: '16', name: 'Sumatera Selatan',           nmprov: 'SUMATERA SELATAN' },
    9:  { code: '19', name: 'Kepulauan Bangka Belitung',  nmprov: 'KEPULAUAN BANGKA BELITUNG' },
    10: { code: '18', name: 'Lampung',                    nmprov: 'LAMPUNG' },
    11: { code: '36', name: 'Banten',                     nmprov: 'BANTEN' },
    12: { code: '32', name: 'Jawa Barat',                 nmprov: 'JAWA BARAT' },
    13: { code: '31', name: 'DKI Jakarta',                nmprov: 'DKI JAKARTA' },
    14: { code: '33', name: 'Jawa Tengah',                nmprov: 'JAWA TENGAH' },
    15: { code: '34', name: 'DI Yogyakarta',              nmprov: 'DI YOGYAKARTA' },
    16: { code: '35', name: 'Jawa Timur',                 nmprov: 'JAWA TIMUR' },
    17: { code: '51', name: 'Bali',                       nmprov: 'BALI' },
    18: { code: '52', name: 'Nusa Tenggara Barat',        nmprov: 'NUSA TENGGARA BARAT' },
    19: { code: '53', name: 'Nusa Tenggara Timur',        nmprov: 'NUSA TENGGARA TIMUR' },
    20: { code: '61', name: 'Kalimantan Barat',           nmprov: 'KALIMANTAN BARAT' },
    21: { code: '63', name: 'Kalimantan Selatan',         nmprov: 'KALIMANTAN SELATAN' },
    22: { code: '62', name: 'Kalimantan Tengah',          nmprov: 'KALIMANTAN TENGAH' },
    23: { code: '64', name: 'Kalimantan Timur',           nmprov: 'KALIMANTAN TIMUR' },
    24: { code: '65', name: 'Kalimantan Utara',           nmprov: 'KALIMANTAN UTARA' },
    26: { code: '73', name: 'Sulawesi Selatan',           nmprov: 'SULAWESI SELATAN' },
    27: { code: '74', name: 'Sulawesi Tenggara',          nmprov: 'SULAWESI TENGGARA' },
    28: { code: '72', name: 'Sulawesi Tengah',            nmprov: 'SULAWESI TENGAH' },
    29: { code: '71', name: 'Sulawesi Utara',             nmprov: 'SULAWESI UTARA' },
    30: { code: '76', name: 'Sulawesi Barat',             nmprov: 'SULAWESI BARAT' },
    31: { code: '81', name: 'Maluku',                     nmprov: 'MALUKU' },
    32: { code: '82', name: 'Maluku Utara',               nmprov: 'MALUKU UTARA' },
    33: { code: '92', name: 'Papua',                      nmprov: 'PAPUA' },
    34: { code: '91', name: 'Papua Barat',                nmprov: 'PAPUA BARAT' }
  };

  var geojsonCache = null;
  var activeLayer = null;
  var activeLegend = null;
  var loaded = false;
  var inflasiCache = null;
  var geopanganInitPromise = null;
  var sebaranPasarLayer = null;
  var sppgLayer = null;
  var sppgSebaranLayer = null;
  var sppgFeaturesCache = null;
  var commodityItemsCache = null;
  var gpCommodityCompareCache = {};

  function $(id) { return document.getElementById(id); }

  function getMap() { return window.map || (typeof map !== 'undefined' ? map : null); }

  /* ── Mobile table sheet ──
     The existing result/table nodes are moved (not recreated), preserving all
     table event listeners for search, sorting, pagination, and CSV export.

     Status buka/minimal tidak lagi disimpan di sini; sheet-drag.js yang
     memilikinya, sehingga gestur geser tinggi dan minimizeAll() membaca
     sumber yang sama. */
  function moveGeopanganContent(toSheet) {
    var result = $('geopanganResult');
    var table = $('geopanganTable');
    var sppgTable = $('sppgSebaranTable');
    var destination = toSheet ? $('geopangan-sheet-content') : $('geopangan-table-home');
    if (!destination || !result || !table) return;
    destination.appendChild(result);
    destination.appendChild(table);
    if (sppgTable) destination.appendChild(sppgTable);
  }

  /* ── GeoPangan sheet ──
     State sheet pindah ke assets/js/sheet-drag.js. Menutup sheet juga
     mengakhiri sesi GeoPangan dan membuang semua overlay terkaitnya
     (peta harga, legenda, pasar, SPPG), jadi itu ikut jadi hook onClose. */
  window.SheetDrag && window.SheetDrag.register('geopangan', {
    el: 'geopangan-sheet',
    openClass: 'sheet-open',
    minClass: 'sheet-minimized',
    bodyOpen: 'geopangan-sheet-open',
    bodyMin: 'geopangan-sheet-minimized',
    handle: '.gp-sheet-handle',
    header: '.gp-sheet-head',
    minButton: '.gp-sheet-minimize',
    labelMin: 'Minimalkan panel Harga pangan',
    labelOpen: 'Perluas panel Harga pangan',
    /* Overlay GeoPangan harus hilang bersama sheet-nya, bukan menggantung
       sebagai chip. */
    tutupSaatMinimizeSemua: true,
    onOpen: function () { moveGeopanganContent(true); },
    onClose: function () {
      if (typeof window.clearGeopanganLayers === 'function') window.clearGeopanganLayers();
    }
  });

  function openGeopanganSheet() { if (window.SheetDrag) window.SheetDrag.buka('geopangan'); }
  function toggleGeopanganSheet() { if (window.SheetDrag) window.SheetDrag.close('geopangan'); }
  function toggleGeopanganMinimize() { if (window.SheetDrag) window.SheetDrag.toggleMinimize('geopangan'); }

  window.openGeopanganSheet = openGeopanganSheet;
  window.toggleGeopanganSheet = toggleGeopanganSheet;
  window.toggleGeopanganMinimize = toggleGeopanganMinimize;
  window.toggleSebaranPasar = toggleSebaranPasar;
  window.toggleSppg = toggleSppg;
  window.toggleSppgSebaranLayer = toggleSppgSebaran;

  function hideSidebarForGeopangan() {
    var sidebar = $('sidebar-left');
    if (!sidebar || sidebar.classList.contains('collapsed')) return;
    // Reuse the main toggle so the button icon and Leaflet map size stay in sync.
    if (typeof window.toggleSidebar === 'function') {
      window.toggleSidebar();
      sidebar.classList.add('sidebar-force-hidden');
    } else {
      sidebar.classList.add('collapsed', 'sidebar-force-hidden');
      if (typeof map !== 'undefined') setTimeout(function () { var _m = getMap(); if (_m) _m.invalidateSize(); }, 300);
    }
  }

  function setGeopanganLoading(visible) {
    var overlay = $('geopanganLoadingOverlay');
    if (visible && !overlay) {
      overlay = document.createElement('div');
      overlay.id = 'geopanganLoadingOverlay';
      overlay.className = 'gp-map-loading';
      overlay.innerHTML = '<div><span class="geopangan-spinner"></span><span>Memuat data harga...</span></div>';
      document.body.appendChild(overlay);
    }
    if (overlay) overlay.classList.toggle('active', visible);
  }

  var MONTH_LABELS = ['', 'Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

  function fetchBpsWithProxy(url) {
    // Web API BPS already allows CORS. Direct access is more reliable than
    // public proxies, which can be blocked or temporarily unavailable.
    var urls = [url].concat(PROXY_LIST.map(function (makeProxy) { return makeProxy(url); }));
    var tryFetch = function (idx) {
      if (idx >= urls.length) return Promise.reject(new Error('Semua sumber BPS gagal'));
      return fetch(urls[idx], { cache: 'no-store' })
        .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r; })
        .catch(function () { return tryFetch(idx + 1); });
    };
    return tryFetch(0)
      .then(function (resp) { if (!resp.ok) throw new Error('HTTP ' + resp.status); return resp.json(); });
  }

  // Share the existing BPS credential with other modules without copying it
  // into another source file. Requests still use the same direct/proxy path.
  function getRKBpsApiKey() {
    var marker = '/key/';
    var keyAt = BPS_INFLASI_URL_125.lastIndexOf(marker);
    return keyAt < 0 ? '' : BPS_INFLASI_URL_125.slice(keyAt + marker.length);
  }

  window.fetchRKBpsData = function (domain, variable, yearCode) {
    var apiKey = getRKBpsApiKey();
    if (!apiKey) return Promise.reject(new Error('Kunci Web API BPS belum tersedia.'));
    var url = 'https://webapi.bps.go.id/v1/api/list/model/data/lang/ind/domain/'
      + encodeURIComponent(domain) + '/var/' + encodeURIComponent(variable)
      + '/th/' + encodeURIComponent(yearCode) + '/key/' + apiKey;
    return fetchBpsWithProxy(url);
  };

  window.fetchRKBpsSimdasiData = function (tableId, year, areaCode) {
    var apiKey = getRKBpsApiKey();
    if (!apiKey) return Promise.reject(new Error('Kunci Web API BPS belum tersedia.'));
    var url = 'https://webapi.bps.go.id/v1/api/interoperabilitas/datasource/simdasi/id/25/tahun/'
      + encodeURIComponent(year) + '/id_tabel/' + encodeURIComponent(tableId)
      + '/wilayah/' + encodeURIComponent(areaCode) + '/key/' + apiKey;
    return fetchBpsWithProxy(url);
  };

  /* ── Fetch Inflasi BPS (2 years: 2025 + 2026) ── */
  function fetchInflasiData() {
    if (inflasiCache) return Promise.resolve(inflasiCache);
    return Promise.all([
      fetchBpsWithProxy(BPS_INFLASI_URL_125).catch(function (err) { console.warn('[Geopangan] Inflasi BPS 2025 gagal:', err); return null; }),
      fetchBpsWithProxy(BPS_INFLASI_URL_126).catch(function (err) { console.warn('[Geopangan] Inflasi BPS 2026 gagal:', err); return null; }),
      fetchBpsWithProxy(BPS_INFLASI_BULANAN_URL_125).catch(function (err) { console.warn('[Geopangan] Inflasi bulanan BPS 2025 gagal:', err); return null; }),
      fetchBpsWithProxy(BPS_INFLASI_BULANAN_URL_126).catch(function (err) { console.warn('[Geopangan] Inflasi bulanan BPS 2026 gagal:', err); return null; }),
      fetchBpsWithProxy(BPS_INFLASI_BULANAN_SERI_URL_126).catch(function (err) { console.warn('[Geopangan] Seri bulanan BPS var/1 gagal:', err); return null; })
    ]).then(function (results) {
      var all = [], allBulanan = [], allBulananSeri = [], bulananSeriLabel = 'Inflasi bulanan';
      results.forEach(function (json, resultIndex) {
        if (!json || json.status !== 'OK' || !json.datacontent || !json.var || !json.tahun || !json.turtahun || !json.vervar) return;
        var dc = json.datacontent;
        var varId = json.var[0] && json.var[0].val;
        var turvarId = json.turvar && json.turvar[0] ? json.turvar[0].val : '0';
        // BPS mengirim `tahun` sebagai array, walaupun filter API hanya
        // menghasilkan satu tahun per respons.
        var yearMeta = Array.isArray(json.tahun) ? json.tahun[0] : json.tahun;
        var yearId = yearMeta && yearMeta.val;
        var yearNum = parseInt(yearMeta && yearMeta.label, 10);
        if (varId === undefined || yearId === undefined || !yearNum) return;

        // `datacontent` has no delimiters. Build its key from the BPS metadata
        // (vervar + var + turvar + tahun + turtahun) instead of slicing it at
        // assumed character positions.
        json.vervar.forEach(function (vervar) {
          var provName = BPS_VERVAR_TO_PROV[vervar.val];
          if (!provName) return;
          json.turtahun.forEach(function (turtahun) {
            var month = parseInt(turtahun.val, 10);
            if (month < 1 || month > 12) return; // Ignore the annual aggregate (13).
            var key = String(vervar.val) + String(varId) + String(turvarId) + String(yearId) + String(turtahun.val);
            var value = Number(dc[key]);
            if (!isFinite(value)) return;
            var entry = { provKey: normalize(provName), year: yearNum, month: month, val: value };
            if (resultIndex === 4) {
              allBulananSeri.push(entry);
              bulananSeriLabel = json.var[0].label || json.var[0].name || bulananSeriLabel;
            } else (resultIndex >= 2 ? allBulanan : all).push(entry);
          });
        });
      });
      function buildInflasiMap(entries) {
        entries.sort(function (a, b) { return a.year - b.year || a.month - b.month; });
        var latest = {}, monthly = {};
        entries.forEach(function (e) {
          if (!monthly[e.provKey]) monthly[e.provKey] = [];
          monthly[e.provKey].push({ label: MONTH_LABELS[e.month] + ' ' + String(e.year).slice(2), val: e.val });
          var cur = latest[e.provKey];
          if (!cur || e.year > cur.year || (e.year === cur.year && e.month > cur.month)) {
            latest[e.provKey] = { month: e.month, year: e.year, val: e.val };
          }
        });
        return { latest: latest, monthly: monthly };
      }
      var annual = buildInflasiMap(all);
      var bulanan = buildInflasiMap(allBulanan);
      var bulananSeri = buildInflasiMap(allBulananSeri);
      var result = { latest: annual.latest, monthly: annual.monthly, latestBulanan: bulanan.latest, monthlyBulanan: bulanan.monthly, latestBulananSeri: bulananSeri.latest, monthlyBulananSeri: bulananSeri.monthly, bulananSeriLabel: bulananSeriLabel };
      // Jangan cache kegagalan sementara. Dengan begitu tombol "Tampilkan"
      // dapat mencoba lagi apabila API BPS/proxy sempat tidak tersedia.
      if (all.length || allBulanan.length || allBulananSeri.length) inflasiCache = result;
      else console.warn('[Geopangan] Respons BPS tidak menghasilkan data inflasi yang dapat dipetakan.');
      return result;
    }).catch(function () { return { latest: {}, monthly: {} }; });
  }

  // Shared with GeoLocation so its summaries use the same BPS series and cache.
  window.getGeoPanganInflation = function (provinceName) {
    function provinceKey(value) {
      var key = normalize(value).replace(/^(provinsi|province)\s+/, '').replace(/[^a-z0-9]/g, '');
      if (key.indexOf('daerahistimewa') === 0) key = 'di' + key.slice('daerahistimewa'.length);
      if (key === 'yogyakarta' || key === 'diy') key = 'diyogyakarta';
      if (key === 'jakarta' || key === 'jakartaraya') key = 'dkijakarta';
      return key;
    }
    var target = provinceKey(provinceName);
    if (!target) return Promise.resolve(null);
    return fetchInflasiData().then(function (data) {
      var sourceKey = Object.keys(data.latest || {}).find(function (key) { return provinceKey(key) === target; });
      if (!sourceKey) return null;
      return {
        province: BPS_VERVAR_TO_PROV[Object.keys(BPS_VERVAR_TO_PROV).find(function (code) { return normalize(BPS_VERVAR_TO_PROV[code]) === sourceKey; })] || provinceName,
        annual: data.latest[sourceKey] || null,
        monthly: data.latestBulanan && data.latestBulanan[sourceKey] || null,
        annualSeries: data.monthly && data.monthly[sourceKey] || [],
        monthlySeries: data.monthlyBulananSeri && data.monthlyBulananSeri[sourceKey] && data.monthlyBulananSeri[sourceKey].length
          ? data.monthlyBulananSeri[sourceKey] : data.monthlyBulanan && data.monthlyBulanan[sourceKey] || [],
        monthlySeriesLabel: data.bulananSeriLabel || 'Inflasi bulanan',
        source: 'BPS'
      };
    });
  };

  function fmtDate(d) { return d.toISOString().slice(0, 10); }

  function parsePrice(str) {
    if (!str || str === '-') return null;
    return parseInt(String(str).replace(/,/g, ''), 10) || null;
  }

  function normalize(s) { return String(s || '').trim().toLowerCase(); }

  /* ── Fetch with proxy fallback ── */
  async function fetchWithProxy(url) {
    try {
      var controller = new AbortController();
      var timer = setTimeout(function () { controller.abort(); }, 8000);
      var res = await fetch(url, { signal: controller.signal });
      clearTimeout(timer);
      if (res.ok) return await res.json();
    } catch (e) { /* CORS blocked, try proxies */ }

    for (var i = 0; i < PROXY_LIST.length; i++) {
      try {
        var controller = new AbortController();
        var timer = setTimeout(function () { controller.abort(); }, 8000);
        var res = await fetch(PROXY_LIST[i](url), { cache: 'no-store', signal: controller.signal });
        clearTimeout(timer);
        if (res.ok) return await res.json();
      } catch (e) { /* try next */ }
    }
    throw new Error('Semua proxy gagal untuk: ' + url);
  }

  /* ── Commodity dropdown (local file) ── */
  async function loadCommodities() {
    var sel = $('geopanganCommodity');
    if (!sel) return;
    try {
      // This is a same-origin asset. Passing its relative path through the
      // external CORS proxy turns it into an invalid upstream URL.
      var urls = [
        new URL(COMMODITY_URL, document.baseURI).toString(),
        new URL('/' + COMMODITY_URL, window.location.origin).toString()
      ].filter(function (url, index, all) { return all.indexOf(url) === index; });
      var json = null;
      var lastError = null;
      for (var i = 0; i < urls.length; i++) {
        try {
          var response = await fetch(urls[i] + (urls[i].indexOf('?') === -1 ? '?v=20261002' : '&v=20261002'), { cache: 'no-store' });
          if (!response.ok) throw new Error('HTTP ' + response.status);
          json = await response.json();
          if (json && Array.isArray(json.data) && json.data.length) break;
          throw new Error('Respons katalog kosong');
        } catch (error) { lastError = error; }
      }
      if (!json) throw lastError || new Error('Katalog PIHPS tidak tersedia');
      var items = json && Array.isArray(json.data) ? json.data : [];
      if (!items.some(function (item) { return item && item.cat_id; })) {
        throw new Error('Daftar komoditas kosong atau format data tidak valid');
      }
      commodityItemsCache = items;
      var cats = {};
      var catOrder = [];
      items.forEach(function (c) {
        if (!c.cat_id) {
          cats[c.id] = c.name;
          catOrder.push(c.id);
        }
      });

      var grouped = {};
      items.filter(function (c) { return !!c.cat_id; }).forEach(function (c) {
        if (!grouped[c.cat_id]) grouped[c.cat_id] = [];
        grouped[c.cat_id].push(c);
      });

      var html = '';
      catOrder.forEach(function (catId) {
        var list = grouped[catId];
        if (!list || !list.length) return;
        html += '<optgroup label="' + cats[catId] + '">';
        list.forEach(function (c) {
          html += '<option value="' + c.id + '">' + c.name + '</option>';
        });
        html += '</optgroup>';
      });
      sel.innerHTML = html;
      return !!html;
    } catch (e) {
      console.error('[Geopangan] Gagal load komoditas:', e);
      sel.innerHTML = '<option value="">Gagal memuat komoditas</option>';
      return false;
    }
  }

  /* ── Province dropdown ── */
  function populateProvinces() {
    var sel = $('geopanganProvince');
    if (!sel) return;
    if (sel.options.length > 1) return;
    Object.keys(PROVINCE_MAP).sort(function (a, b) { return a - b; }).forEach(function (id) {
      var p = PROVINCE_MAP[id];
      var opt = document.createElement('option');
      opt.value = id;
      opt.textContent = p.name;
      sel.appendChild(opt);
    });
  }

  function initializeGeopangan() {
    if (loaded) return Promise.resolve(true);
    if (geopanganInitPromise) return geopanganInitPromise;
    geopanganInitPromise = Promise.all([loadCommodities(), Promise.resolve(populateProvinces())])
      .then(function (results) {
        loaded = results[0] !== false;
        setDefaultDates();
        if (!loaded) geopanganInitPromise = null;
        return loaded;
      })
      .catch(function (error) {
        geopanganInitPromise = null;
        throw error;
      });
    return geopanganInitPromise;
  }

  /* ── Default dates: last 7 days ── */
  function setDefaultDates() {
    var end = new Date();
    var start = new Date(end.getTime() - 6 * 86400000);
    var elStart = $('geopanganDateStart');
    var elEnd = $('geopanganDateEnd');
    if (elStart) elStart.value = fmtDate(start);
    if (elEnd) elEnd.value = fmtDate(end);
  }

  /* ── Fetch price data from BI API ── */
  async function fetchPriceData() {
    return fetchPriceDataForCommodity($('geopanganCommodity') ? $('geopanganCommodity').value : 'com_1');
  }

  async function fetchPriceDataForCommodity(commodity) {
    var priceType = $('geopanganPriceType') ? $('geopanganPriceType').value : '1';
    var provinceId = $('geopanganProvince') ? $('geopanganProvince').value : '';
    var startDate = $('geopanganDateStart') ? $('geopanganDateStart').value : '';
    var endDate = $('geopanganDateEnd') ? $('geopanganDateEnd').value : '';

    if (!startDate || !endDate) {
      setDefaultDates();
      startDate = $('geopanganDateStart').value;
      endDate = $('geopanganDateEnd').value;
    }

    var params = new URLSearchParams({
      price_type_id: priceType,
      comcat_id: commodity,
      province_id: provinceId,
      regency_id: '',
      showKota: 'false',
      showPasar: 'false',
      tipe_laporan: '1',
      start_date: startDate,
      end_date: endDate
    });

    var query = params.toString();
    var json = await fetchWithProxy(BI_API_RAW + '/GetGridDataKomoditas?' + query);
    if (!json) { console.warn('[Geopangan] API returned null'); return []; }
    if (!json.data) { console.warn('[Geopangan] API response missing .data:', Object.keys(json)); return []; }
    if (!Array.isArray(json.data)) { console.warn('[Geopangan] API .data is not array:', typeof json.data); return []; }
    return json.data;
  }

  /* ── Load GeoJSON ── */
  async function loadGeoJSON() {
    if (geojsonCache) return geojsonCache;
    var res = await fetch(GEOJSON_URL);
    geojsonCache = await res.json();
    return geojsonCache;
  }

  /* ── Color scale: green (cheap) -> yellow -> red (expensive) ── */
  function getColor(value, min, max) {
    if (value === null || value === undefined || isNaN(value)) return 'rgba(200,200,200,0.3)';
    if (max === min) return '#fbbf24';
    var t = Math.max(0, Math.min(1, (value - min) / (max - min)));
    var r, g, b;
    if (t < 0.5) {
      var u = t * 2;
      r = Math.round(34 + (251 - 34) * u);
      g = Math.round(197 + (191 - 197) * u);
      b = Math.round(94 + (36 - 94) * u);
    } else {
      var v = (t - 0.5) * 2;
      r = Math.round(251 + (220 - 251) * v);
      g = Math.round(191 + (38 - 191) * v);
      b = Math.round(36 + (38 - 36) * v);
    }
    return 'rgb(' + r + ',' + g + ',' + b + ')';
  }

  function getColorStops(min, max, n) {
    var stops = [];
    for (var i = 0; i < n; i++) {
      var t = n > 1 ? i / (n - 1) : 0;
      stops.push(getColor(min + (max - min) * t, min, max));
    }
    return stops;
  }

  /* ── Legend control ── */
  function addLegend(min, max, commodityName, priceTypeName) {
    if (activeLegend) { if (typeof removeUnifiedLegend === 'function') removeUnifiedLegend('geopangan'); activeLegend = null; }

    if (typeof addUnifiedLegend !== 'function') return;
    var div = L.DomUtil.create('div', 'gp-legend');
    L.DomEvent.disableClickPropagation(div);
    var stops = getColorStops(min, max, 7);
    var fmt = function (v) { return v != null ? 'Rp ' + v.toLocaleString('id-ID') : '-'; };

    var svgCommodity = '<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2a10 10 0 100 20 10 10 0 000-20z"/><path d="M12 6v12"/></svg>';
    var svgMarket = '<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 3h18l-2 13H5L3 3z"/><circle cx="9" cy="21" r="1"/><circle cx="17" cy="21" r="1"/></svg>';

    div.innerHTML =
      '<div class="gp-legend-header">' +
        '<div class="gp-legend-badge">LEGENDA</div>' +
        '<div class="gp-legend-info-row">' + svgCommodity + '<span>' + commodityName + '</span></div>' +
        '<div class="gp-legend-info-row">' + svgMarket + '<span>' + priceTypeName + '</span></div>' +
      '</div>' +
      '<div class="gp-legend-body">' +
        '<div class="gp-legend-bar">' +
          stops.map(function (c) { return '<span style="background:' + c + '"></span>'; }).join('') +
        '</div>' +
        '<div class="gp-legend-labels">' +
          '<span class="gp-legend-label-min">' + fmt(min) + '</span>' +
          '<span class="gp-legend-label-max">' + fmt(max) + '</span>' +
        '</div>' +
        '<div class="gp-legend-unit">Rp/kg</div>' +
      '</div>';
    addUnifiedLegend('geopangan', typeof createLegendWithToggle === 'function' ? createLegendWithToggle(div) : div);
    activeLegend = true;
  }

  /* ── Build price map from API response ── */
  function buildPriceMap(data) {
    if (!Array.isArray(data) || !data.length) return { priceMap: {}, dailyMap: {}, dateLabels: [], latestDate: null, min: 0, max: 0 };
    var first = data[0];
    var dateCols = Object.keys(first).filter(function (k) { return /\d{2}\/\d{2}\/\d{4}/.test(k); });
    dateCols.sort(function (a, b) {
      var pa = a.split('/'), pb = b.split('/');
      return new Date(pa[2], pa[1] - 1, pa[0]) - new Date(pb[2], pb[1] - 1, pb[0]);
    });
    if (!dateCols.length) {
      console.warn('[Geopangan] No date columns found in API response. Available keys:', Object.keys(first).slice(0, 10));
      return { priceMap: {}, dailyMap: {}, dateLabels: [], latestDate: null, min: 0, max: 0 };
    }
    var latestDate = dateCols[dateCols.length - 1];
    var dateLabels = dateCols.map(function (d) {
      var p = d.split('/');
      return p[0] + '/' + p[1];
    });
    var priceMap = {};
    var dailyMap = {};
    var min = Infinity, max = -Infinity;
    data.filter(function (r) { return r.level === 1; }).forEach(function (r) {
      var key = normalize(r.name);
      var daily = [];
      dateCols.forEach(function (dc) {
        var v = parsePrice(r[dc]);
        daily.push(v);
        if (v !== null) {
          if (v < min) min = v;
          if (v > max) max = v;
        }
      });
      dailyMap[key] = daily;
      var latest = parsePrice(r[latestDate]);
      if (latest !== null) {
        priceMap[key] = latest;
      }
    });
    if (min === Infinity) { min = 0; max = 0; }
    return { priceMap: priceMap, dailyMap: dailyMap, dateLabels: dateLabels, latestDate: latestDate, min: min, max: max };
  }

  /* ── Format date display ── */
  function formatDateID(dateStr) {
    if (!dateStr) return '-';
    var parts = dateStr.split('/');
    var months = ['Jan','Feb','Mar','Apr','Mei','Jun','Jul','Agu','Sep','Okt','Nov','Des'];
    return parseInt(parts[0]) + ' ' + months[parseInt(parts[1]) - 1] + ' ' + parts[2];
  }

  /* ── Dynamic Table: Harga Pangan Per Provinsi ── */
  var _gpTableState = { sortKey: 'price', sortDir: 'desc', page: 1, search: '', rows: [], last7Labels: [] };
  var gpComparisonChart = null;
  var GP_COMPARE_COLORS = ['#047857', '#2563eb', '#d97706'];

  function getGpComparisonChange(values) {
    var valid = values.filter(function (v) { return v !== null && v !== undefined; });
    if (valid.length < 2) return null;
    return { amount: valid[valid.length - 1] - valid[0], percent: ((valid[valid.length - 1] - valid[0]) / valid[0]) * 100 };
  }

  function renderGpComparison(rows, labels) {
    var panel = $('gpComparisonPanel');
    if (!panel) return;
    var selected = [1, 2, 3].map(function (n) { return $('gpCompareProvince' + n).value; }).filter(Boolean);
    var compared = selected.map(function (name) {
      return rows.filter(function (row) { return row.name === name; })[0];
    }).filter(Boolean);
    var cards = compared.map(function (row, index) {
      var change = getGpComparisonChange(row.daily7);
      var changeClass = !change || change.amount === 0 ? 'stable' : (change.amount > 0 ? 'up' : 'down');
      var changeText = !change ? 'Data tren belum cukup' :
        (change.amount > 0 ? '+' : '') + 'Rp ' + change.amount.toLocaleString('id-ID') +
        ' (' + (change.percent > 0 ? '+' : '') + change.percent.toFixed(1).replace('.', ',') + '%)';
      return '<article class="gp-compare-card">' +
        '<span class="gp-compare-dot" style="background:' + GP_COMPARE_COLORS[index] + '"></span>' +
        '<div><strong>' + row.name + '</strong><span>Harga terakhir</span></div>' +
        '<b>Rp ' + row.price.toLocaleString('id-ID') + '</b>' +
        '<em class="gp-compare-change ' + changeClass + '">' + changeText + '</em>' +
      '</article>';
    }).join('');
    panel.querySelector('#gpComparisonCards').innerHTML = cards || '<p class="gp-compare-empty">Pilih satu hingga tiga provinsi untuk membandingkan harga dan tren.</p>';

    var canvas = $('gpComparisonChart');
    if (!canvas || typeof Chart === 'undefined') return;
    if (gpComparisonChart) { gpComparisonChart.destroy(); gpComparisonChart = null; }
    if (!compared.length) return;
    gpComparisonChart = new Chart(canvas.getContext('2d'), {
      type: 'line',
      data: {
        labels: labels,
        datasets: compared.map(function (row, index) {
          return { label: row.name, data: row.daily7, borderColor: GP_COMPARE_COLORS[index], backgroundColor: GP_COMPARE_COLORS[index] + '18', borderWidth: 2, tension: .3, spanGaps: true, pointRadius: 3, pointHoverRadius: 4, fill: false };
        })
      },
      options: {
        responsive: true, maintainAspectRatio: false,
        plugins: { legend: { position: 'bottom', labels: { boxWidth: 9, usePointStyle: true, pointStyle: 'circle', font: { size: 10 } } }, tooltip: { callbacks: { label: function (c) { return c.dataset.label + ': Rp ' + c.parsed.y.toLocaleString('id-ID'); } } } },
        scales: { x: { grid: { display: false }, ticks: { font: { size: 10 } } }, y: { ticks: { font: { size: 10 }, callback: function (v) { return 'Rp' + Number(v).toLocaleString('id-ID'); } }, grid: { color: '#edf2f7' } } }
      }
    });
  }

  function getGpSelectedRegions() {
    return [1, 2, 3].map(function (n) { return $('gpCompareProvince' + n).value; }).filter(Boolean);
  }

  async function getGpCommodityItems() {
    if (!commodityItemsCache) await loadCommodities();
    if (!commodityItemsCache) throw new Error('Gagal memuat daftar komoditas PIHPS');
    if (!commodityItemsCache.some(function (item) { return item && item.cat_id; })) {
      throw new Error('Daftar komoditas PIHPS kosong atau format data tidak valid');
    }
    return commodityItemsCache.filter(function (item) { return item.cat_id; });
  }

  function clearGpCommodityComparison() {
    var result = $('gpCommodityComparisonResult');
    var status = $('gpCommodityComparisonStatus');
    if (result) result.innerHTML = '';
    if (status) status.textContent = '';
  }

  async function loadGpCommodityComparison() {
    var regions = getGpSelectedRegions();
    var result = $('gpCommodityComparisonResult');
    var status = $('gpCommodityComparisonStatus');
    var button = $('gpCommodityComparisonBtn');
    if (!regions.length || !result) return;
    if (button) button.disabled = true;
    if (status) status.textContent = 'Memuat harga tiap komoditas...';
    result.innerHTML = '<div class="gp-commodity-loading"><span class="geopangan-spinner"></span> Mengambil data dari PIHPS Bank Indonesia.</div>';
    try {
      var items = await getGpCommodityItems();
      var priceType = $('geopanganPriceType') ? $('geopanganPriceType').value : '1';
      var province = $('geopanganProvince') ? $('geopanganProvince').value : '';
      var start = $('geopanganDateStart') ? $('geopanganDateStart').value : '';
      var end = $('geopanganDateEnd') ? $('geopanganDateEnd').value : '';
      var cursor = 0;
      var output = new Array(items.length);
      // Batasi empat permintaan bersamaan agar API/proxy publik tidak dibebani.
      async function worker() {
        while (cursor < items.length) {
          var index = cursor++;
          var item = items[index];
          var cacheKey = [priceType, province, start, end, item.id].join('|');
          try {
            var data = gpCommodityCompareCache[cacheKey] || await fetchPriceDataForCommodity(item.id);
            gpCommodityCompareCache[cacheKey] = data;
            var priceMap = buildPriceMap(data).priceMap;
            output[index] = { name: item.name, prices: regions.map(function (region) { return priceMap[normalize(region)] || null; }) };
          } catch (e) {
            output[index] = { name: item.name, prices: regions.map(function () { return null; }) };
          }
        }
      }
      await Promise.all([worker(), worker(), worker(), worker()]);
      result.innerHTML =
        '<div class="gp-commodity-table-scroll"><table class="gp-commodity-table"><thead><tr><th>Komoditas</th>' +
        regions.map(function (region) { return '<th>' + region + '</th>'; }).join('') +
        '</tr></thead><tbody>' + output.map(function (row) {
          return '<tr><td>' + row.name + '</td>' + row.prices.map(function (price) { return '<td>' + (price === null ? '-' : 'Rp ' + price.toLocaleString('id-ID')) + '</td>'; }).join('') + '</tr>';
        }).join('') + '</tbody></table></div>';
      if (status) status.textContent = items.length + ' komoditas dimuat untuk ' + regions.length + ' wilayah.';
    } catch (e) {
      result.innerHTML = '<p class="gp-commodity-error">Gagal memuat perbandingan komoditas. Silakan coba lagi.</p>';
      if (status) status.textContent = '';
    } finally {
      if (button) button.disabled = false;
    }
  }

  function setupGpComparison(container, rows, labels) {
    var commodityEl = $('geopanganCommodity');
    var commodityName = commodityEl && commodityEl.selectedOptions[0] ? commodityEl.selectedOptions[0].textContent : 'Komoditas terpilih';
    var options = '<option value="">Pilih wilayah</option>' + rows.slice().sort(function (a, b) { return a.name.localeCompare(b.name); }).map(function (row) {
      return '<option value="' + row.name + '">' + row.name + '</option>';
    }).join('');
    var defaultRows = rows.slice().sort(function (a, b) { return a.name.localeCompare(b.name); }).slice(0, 3);
    container.insertAdjacentHTML('afterbegin',
      '<section id="gpComparisonPanel" class="gp-comparison" aria-label="Perbandingan harga antar wilayah">' +
        '<div class="gp-comparison-head"><div><h5>Perbandingan Harga &amp; Tren Wilayah</h5><p>Komoditas: <b>' + commodityName + '</b> &middot; Bandingkan hingga 3 provinsi pada periode yang dipilih.</p></div><span>MAKS. 3 WILAYAH</span></div>' +
        '<div class="gp-compare-selects">' + [1, 2, 3].map(function (n) { return '<select id="gpCompareProvince' + n + '" aria-label="Wilayah perbandingan ' + n + '">' + options + '</select>'; }).join('') + '</div>' +
        '<div id="gpComparisonCards" class="gp-comparison-cards"></div>' +
        '<div class="gp-comparison-chart"><canvas id="gpComparisonChart"></canvas></div>' +
        '<div class="gp-commodity-comparison"><div><strong>Harga per Komoditas</strong><small>Bandingkan semua komoditas pada wilayah terpilih.</small></div><button id="gpCommodityComparisonBtn" type="button">Muat semua komoditas</button></div>' +
        '<p id="gpCommodityComparisonStatus" class="gp-commodity-status"></p><div id="gpCommodityComparisonResult"></div>' +
      '</section>');
    defaultRows.forEach(function (row, index) { $('gpCompareProvince' + (index + 1)).value = row.name; });
    [1, 2, 3].forEach(function (n) {
      $('gpCompareProvince' + n).addEventListener('change', function () {
        var values = [1, 2, 3].map(function (i) { return $('gpCompareProvince' + i).value; }).filter(Boolean);
        if (new Set(values).size !== values.length) { this.value = ''; }
        renderGpComparison(rows, labels);
        clearGpCommodityComparison();
      });
    });
    $('gpCommodityComparisonBtn').addEventListener('click', loadGpCommodityComparison);
    renderGpComparison(rows, labels);
  }

  function renderGeopanganTable(data, priceMap, dailyMap, dateLabels, latestDate) {
    var container = $('geopanganTable');
    if (!container) return;
    var commodityEl = $('geopanganCommodity');
    var commodityName = commodityEl && commodityEl.selectedOptions[0] ? commodityEl.selectedOptions[0].textContent : 'Komoditas terpilih';

    var rows = [];
    data.filter(function (r) { return r.level === 1; }).forEach(function (r) {
      var key = normalize(r.name);
      var price = priceMap[key];
      if (price === null || price === undefined) return;
      var daily = dailyMap[key] || [];
      var last7 = daily.slice(-7);
      var trend = 'stable';
      if (last7.length >= 2) {
        var a = last7[last7.length - 2], b = last7[last7.length - 1];
        if (a !== null && b !== null) {
          if (b > a) trend = 'up';
          else if (b < a) trend = 'down';
        }
      }
      rows.push({ name: r.name, price: price, daily7: last7, trend: trend });
    });

    _gpTableState.rows = rows;
    _gpTableState.page = 1;
    _gpTableState.search = '';
    _gpTableState.sortKey = 'price';
    _gpTableState.sortDir = 'desc';
    _gpTableState.last7Labels = dateLabels.slice(-7);

    var last7Labels = dateLabels.slice(-7);

    container.innerHTML =
      '<div class="gp-table-wrap">' +
        '<div class="gp-table-title">Harga Pangan Per Provinsi <span>&middot; ' + commodityName + '</span></div>' +
        '<div class="gp-table-header">' +
          '<div class="gp-table-actions">' +
            '<input type="text" id="gpTableSearch" class="gp-table-search" placeholder="Cari provinsi..." autocomplete="off" />' +
            '<button id="gpExportCsv" class="gp-btn-csv" title="Export CSV"><svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg> CSV</button>' +
          '</div>' +
        '</div>' +
        '<div class="gp-table-scroll">' +
          '<table class="gp-table">' +
            '<thead><tr>' +
              '<th class="gp-th-no" data-sort="no">No</th>' +
              '<th class="gp-th-prov" data-sort="name">Provinsi <span class="gp-sort-icon"></span></th>' +
              '<th class="gp-th-price" data-sort="price">Harga (Rp) <span class="gp-sort-icon"></span></th>' +
              last7Labels.map(function (l) { return '<th class="gp-th-day">' + l + '</th>'; }).join('') +
              '<th class="gp-th-trend">Tren</th>' +
            '</tr></thead>' +
            '<tbody id="gpTableBody"></tbody>' +
          '</table>' +
        '</div>' +
        '<div id="gpTablePagination" class="gp-pagination"></div>' +
      '</div>';

    setupGpComparison(container, rows, last7Labels);

    container.querySelector('#gpTableSearch').addEventListener('input', function (e) {
      _gpTableState.search = e.target.value.toLowerCase();
      _gpTableState.page = 1;
      renderGpTableBody(_gpTableState.last7Labels);
      renderGpPagination();
    });

    var csvBtn = container.querySelector('#gpExportCsv');
    if (csvBtn) csvBtn.addEventListener('click', exportGeopanganCSV);

    var ths = container.querySelectorAll('th[data-sort]');
    for (var t = 0; t < ths.length; t++) {
      ths[t].addEventListener('click', function () {
        var key = this.getAttribute('data-sort');
        if (key === 'no') return;
        if (_gpTableState.sortKey === key) {
          _gpTableState.sortDir = _gpTableState.sortDir === 'asc' ? 'desc' : 'asc';
        } else {
          _gpTableState.sortKey = key;
          _gpTableState.sortDir = key === 'name' ? 'asc' : 'desc';
        }
        _gpTableState.page = 1;
        renderGpTableBody(_gpTableState.last7Labels);
        renderGpPagination();
        updateGpSortIcons();
      });
    }

    renderGpTableBody(last7Labels);
    renderGpPagination();
    updateGpSortIcons();
  }

  function getFilteredSortedGpRows() {
    var s = _gpTableState;
    var rows = s.rows;
    if (s.search) {
      rows = rows.filter(function (r) { return r.name.toLowerCase().indexOf(s.search) !== -1; });
    }
    var key = s.sortKey;
    var dir = s.sortDir === 'asc' ? 1 : -1;
    rows = rows.slice().sort(function (a, b) {
      if (key === 'name') return a.name.localeCompare(b.name) * dir;
      if (key === 'price') return (a.price - b.price) * dir;
      return 0;
    });
    return rows;
  }

  function renderGpTableBody(last7Labels) {
    var tbody = $('gpTableBody');
    if (!tbody) return;
    var filtered = getFilteredSortedGpRows();
    var perPage = 10;
    var start = (_gpTableState.page - 1) * perPage;
    var end = Math.min(start + perPage, filtered.length);
    var rows = '';
    for (var i = start; i < end; i++) {
      var d = filtered[i];
      var trendSvg = d.trend === 'up'
        ? '<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="#16a34a" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="4 10 8 6 12 10"/></svg>'
        : d.trend === 'down'
        ? '<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="#dc2626" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="4 6 8 10 12 6"/></svg>'
        : '<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="#94a3b8" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="4" y1="8" x2="12" y2="8"/></svg>';
      var trendClass = 'gp-trend-' + d.trend;
      var cells = d.daily7.map(function (v) {
        return '<td class="gp-td-price">' + (v !== null ? 'Rp ' + v.toLocaleString('id-ID') : '-') + '</td>';
      }).join('');
      rows += '<tr>' +
        '<td class="gp-td-no">' + (i + 1) + '</td>' +
        '<td class="gp-td-name">' + d.name + '</td>' +
        '<td class="gp-td-price gp-td-price-main">Rp ' + d.price.toLocaleString('id-ID') + '</td>' +
        cells +
        '<td class="gp-td-trend ' + trendClass + '">' + trendSvg + '</td>' +
      '</tr>';
    }
    if (filtered.length === 0) {
      rows = '<tr><td colspan="' + (3 + 7 + 1) + '" class="gp-td-empty">Tidak ada data</td></tr>';
    }
    tbody.innerHTML = rows;
  }

  function renderGpPagination() {
    var pag = $('gpTablePagination');
    if (!pag) return;
    var filtered = getFilteredSortedGpRows();
    var totalPages = Math.ceil(filtered.length / 10);
    if (totalPages <= 1) { pag.innerHTML = ''; return; }
    var cp = _gpTableState.page;
    var html = '<button class="gp-page-btn" data-page="prev">&laquo;</button>';
    for (var i = 1; i <= totalPages; i++) {
      if (i === 1 || i === totalPages || Math.abs(i - cp) <= 2) {
        html += '<button class="gp-page-btn' + (i === cp ? ' active' : '') + '" data-page="' + i + '">' + i + '</button>';
      } else if (Math.abs(i - cp) === 3) {
        html += '<span class="gp-page-dots">...</span>';
      }
    }
    html += '<button class="gp-page-btn" data-page="next">&raquo;</button>';
    pag.innerHTML = html;

    var btns = pag.querySelectorAll('.gp-page-btn');
    for (var b = 0; b < btns.length; b++) {
      btns[b].addEventListener('click', function () {
        var pg = this.getAttribute('data-page');
        if (pg === 'prev') _gpTableState.page = Math.max(1, _gpTableState.page - 1);
        else if (pg === 'next') _gpTableState.page++;
        else _gpTableState.page = parseInt(pg);
        renderGpTableBody(_gpTableState.last7Labels);
        renderGpPagination();
      });
    }
  }

  function updateGpSortIcons() {
    var icons = document.querySelectorAll('.gp-table th[data-sort] .gp-sort-icon');
    for (var i = 0; i < icons.length; i++) {
      var th = icons[i].parentElement;
      var key = th.getAttribute('data-sort');
      if (key === _gpTableState.sortKey) {
        icons[i].textContent = _gpTableState.sortDir === 'asc' ? ' \u25B2' : ' \u25BC';
      } else {
        icons[i].textContent = '';
      }
    }
  }

  function exportGeopanganCSV() {
    var rows = getFilteredSortedGpRows();
    if (!rows.length) return;

    var trendMap = { up: 'Naik', down: 'Turun', stable: 'Stabil' };
    var labels = _gpTableState.last7Labels;
    var headers = ['No', 'Provinsi', 'Harga (Rp)'].concat(labels).concat(['Tren']);
    var lines = [headers.join(',')];

    for (var i = 0; i < rows.length; i++) {
      var r = rows[i];
      var daily = r.daily7.map(function (v) { return v !== null ? v : ''; });
      var trend = trendMap[r.trend] || r.trend;
      var cells = [i + 1, '"' + r.name.replace(/"/g, '""') + '"', r.price]
        .concat(daily)
        .concat([trend]);
      lines.push(cells.join(','));
    }

    var blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    var url = URL.createObjectURL(blob);

    var commodityEl = $('geopanganCommodity');
    var commodityName = commodityEl && commodityEl.selectedOptions[0] ? commodityEl.selectedOptions[0].textContent : 'all';
    var today = new Date();
    var dd = String(today.getDate()).padStart(2, '0');
    var mm = String(today.getMonth() + 1).padStart(2, '0');
    var yyyy = today.getFullYear();
    var filename = 'harga_pangan_' + commodityName.toLowerCase().replace(/\s+/g, '_') + '_' + yyyy + '-' + mm + '-' + dd + '.csv';

    var a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  }

  /* ── SPPG Sebaran Table ── */
  var _sppgTableState = { sortKey: 'kode', sortDir: 'asc', page: 1, search: '', rows: [] };

  function getFilteredSortedSppgRows() {
    var s = _sppgTableState;
    var rows = s.rows;
    if (s.search) {
      var q = s.search.toLowerCase();
      rows = rows.filter(function (r) {
        return (r.kode || '').toLowerCase().indexOf(q) !== -1 ||
               (r.nama || '').toLowerCase().indexOf(q) !== -1 ||
               (r.provinsi || '').toLowerCase().indexOf(q) !== -1 ||
               (r.kabkota || '').toLowerCase().indexOf(q) !== -1 ||
               (r.kecamatan || '').toLowerCase().indexOf(q) !== -1;
      });
    }
    var key = s.sortKey;
    var dir = s.sortDir === 'asc' ? 1 : -1;
    rows = rows.slice().sort(function (a, b) {
      var va = a[key] || '';
      var vb = b[key] || '';
      if (key === 'no') return (a.no - b.no) * dir;
      return String(va).localeCompare(String(vb)) * dir;
    });
    return rows;
  }

  function renderSppgTableBody() {
    var tbody = $('sppgTableBody');
    if (!tbody) return;
    var filtered = getFilteredSortedSppgRows();
    var perPage = 10;
    var start = (_sppgTableState.page - 1) * perPage;
    var end = Math.min(start + perPage, filtered.length);
    var rows = '';
    for (var i = start; i < end; i++) {
      var d = filtered[i];
      rows += '<tr>' +
        '<td class="sppg-td-no">' + d.no + '</td>' +
        '<td class="sppg-td-kode">' + (d.kode || '-') + '</td>' +
        '<td class="sppg-td-name">' + (d.nama || '-') + '</td>' +
        '<td class="sppg-td-prov">' + (d.provinsi || '-') + '</td>' +
        '<td class="sppg-td-kab">' + (d.kabkota || '-') + '</td>' +
        '<td class="sppg-td-kec">' + (d.kecamatan || '-') + '</td>' +
        '<td class="sppg-td-alamat">' + (d.alamat || '-') + '</td>' +
        '<td class="sppg-td-tgl">' + (d.tanggal || '-') + '</td>' +
      '</tr>';
    }
    if (filtered.length === 0) {
      rows = '<tr><td colspan="8" class="sppg-td-empty">Tidak ada data</td></tr>';
    }
    tbody.innerHTML = rows;
  }

  function renderSppgPagination() {
    var pag = $('sppgTablePagination');
    if (!pag) return;
    var filtered = getFilteredSortedSppgRows();
    var totalPages = Math.ceil(filtered.length / 10);
    if (totalPages <= 1) { pag.innerHTML = ''; return; }
    var cp = _sppgTableState.page;
    var html = '<button class="gp-page-btn" data-page="prev">&laquo;</button>';
    for (var i = 1; i <= totalPages; i++) {
      if (i === 1 || i === totalPages || Math.abs(i - cp) <= 2) {
        html += '<button class="gp-page-btn' + (i === cp ? ' active' : '') + '" data-page="' + i + '">' + i + '</button>';
      } else if (Math.abs(i - cp) === 3) {
        html += '<span class="gp-page-dots">...</span>';
      }
    }
    html += '<button class="gp-page-btn" data-page="next">&raquo;</button>';
    pag.innerHTML = html;

    var btns = pag.querySelectorAll('.gp-page-btn');
    for (var b = 0; b < btns.length; b++) {
      btns[b].addEventListener('click', function () {
        var pg = this.getAttribute('data-page');
        if (pg === 'prev') _sppgTableState.page = Math.max(1, _sppgTableState.page - 1);
        else if (pg === 'next') _sppgTableState.page++;
        else _sppgTableState.page = parseInt(pg);
        renderSppgTableBody();
        renderSppgPagination();
      });
    }
  }

  function updateSppgSortIcons() {
    var icons = document.querySelectorAll('.sppg-table th[data-sort] .gp-sort-icon');
    for (var i = 0; i < icons.length; i++) {
      var th = icons[i].parentElement;
      var key = th.getAttribute('data-sort');
      if (key === _sppgTableState.sortKey) {
        icons[i].textContent = _sppgTableState.sortDir === 'asc' ? ' \u25B2' : ' \u25BC';
      } else {
        icons[i].textContent = '';
      }
    }
  }

  function exportSppgCSV() {
    var rows = getFilteredSortedSppgRows();
    if (!rows.length) return;
    var headers = ['No', 'Kode SPPG', 'Nama SPPG', 'Provinsi', 'Kab/Kota', 'Kecamatan', 'Alamat', 'Tanggal Operasional'];
    var lines = [headers.join(',')];
    for (var i = 0; i < rows.length; i++) {
      var r = rows[i];
      var cells = [r.no, '"' + (r.kode || '').replace(/"/g, '""') + '"', '"' + (r.nama || '').replace(/"/g, '""') + '"', '"' + (r.provinsi || '').replace(/"/g, '""') + '"', '"' + (r.kabkota || '').replace(/"/g, '""') + '"', '"' + (r.kecamatan || '').replace(/"/g, '""') + '"', '"' + (r.alamat || '').replace(/"/g, '""') + '"', '"' + (r.tanggal || '').replace(/"/g, '""') + '"'];
      lines.push(cells.join(','));
    }
    var blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    var url = URL.createObjectURL(blob);
    var today = new Date();
    var dd = String(today.getDate()).padStart(2, '0');
    var mm = String(today.getMonth() + 1).padStart(2, '0');
    var yyyy = today.getFullYear();
    var filename = 'sebaran_sppg_' + yyyy + '-' + mm + '-' + dd + '.csv';
    var a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  }

  function renderSppgSebaranTable(features) {
    var container = $('sppgSebaranTable');
    if (!container) return;
    var rows = features.map(function (f, idx) {
      var p = f.properties || {};
      return {
        no: idx + 1,
        kode: p['Kode SPPG'] || '',
        nama: p['Nama SPPG'] || '',
        provinsi: p.Provinsi || '',
        kabkota: p['Kab/Kota'] || '',
        kecamatan: p.Kecamata || p.WADMKC || '',
        alamat: p.Alamat || '',
        tanggal: p['Tanggal Operasional'] || ''
      };
    });
    _sppgTableState.rows = rows;
    _sppgTableState.page = 1;
    _sppgTableState.search = '';
    _sppgTableState.sortKey = 'kode';
    _sppgTableState.sortDir = 'asc';

    container.innerHTML =
      '<div class="sppg-table-wrap">' +
        '<div class="sppg-table-title">' +
          '<span class="sppg-badge">SPPG</span> Sebaran SPPG <span>&middot; ' + rows.length + ' lokasi</span>' +
        '</div>' +
        '<div class="sppg-table-header">' +
          '<div class="sppg-table-actions">' +
            '<input type="text" id="sppgTableSearch" class="sppg-table-search" placeholder="Cari nama, kode, provinsi..." autocomplete="off" />' +
            '<button id="sppgExportCsv" class="gp-btn-csv" title="Export CSV"><svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg> CSV</button>' +
          '</div>' +
          '<div class="sppg-table-info" id="sppgTableInfo"></div>' +
        '</div>' +
        '<div class="sppg-table-scroll">' +
          '<table class="sppg-table">' +
            '<thead><tr>' +
              '<th class="sppg-th-no" data-sort="no">No</th>' +
              '<th data-sort="kode">Kode SPPG <span class="gp-sort-icon"></span></th>' +
              '<th data-sort="nama">Nama SPPG <span class="gp-sort-icon"></span></th>' +
              '<th data-sort="provinsi">Provinsi <span class="gp-sort-icon"></span></th>' +
              '<th data-sort="kabkota">Kab/Kota <span class="gp-sort-icon"></span></th>' +
              '<th data-sort="kecamatan">Kecamatan <span class="gp-sort-icon"></span></th>' +
              '<th data-sort="alamat">Alamat <span class="gp-sort-icon"></span></th>' +
              '<th data-sort="tanggal">Tanggal Operasional <span class="gp-sort-icon"></span></th>' +
            '</tr></thead>' +
            '<tbody id="sppgTableBody"></tbody>' +
          '</table>' +
        '</div>' +
        '<div id="sppgTablePagination" class="gp-pagination"></div>' +
      '</div>';

    var infoEl = $('sppgTableInfo');
    if (infoEl) infoEl.textContent = rows.length + ' data SPPG';

    container.querySelector('#sppgTableSearch').addEventListener('input', function (e) {
      _sppgTableState.search = e.target.value;
      _sppgTableState.page = 1;
      renderSppgTableBody();
      renderSppgPagination();
      var info = $('sppgTableInfo');
      if (info) {
        var filtered = getFilteredSortedSppgRows();
        info.textContent = (filtered.length === rows.length ? rows.length : filtered.length + ' dari ' + rows.length) + ' data SPPG';
      }
    });

    var csvBtn = container.querySelector('#sppgExportCsv');
    if (csvBtn) csvBtn.addEventListener('click', exportSppgCSV);

    var ths = container.querySelectorAll('th[data-sort]');
    for (var t = 0; t < ths.length; t++) {
      ths[t].addEventListener('click', function () {
        var key = this.getAttribute('data-sort');
        if (key === 'no') return;
        if (_sppgTableState.sortKey === key) {
          _sppgTableState.sortDir = _sppgTableState.sortDir === 'asc' ? 'desc' : 'asc';
        } else {
          _sppgTableState.sortKey = key;
          _sppgTableState.sortDir = 'asc';
        }
        _sppgTableState.page = 1;
        renderSppgTableBody();
        renderSppgPagination();
        updateSppgSortIcons();
      });
    }

    renderSppgTableBody();
    renderSppgPagination();
    updateSppgSortIcons();
  }

  /* ── Main: load and display ── */
  async function loadAndDisplay() {
    if (typeof window.clearSp2kpGeoPangan === 'function') window.clearSp2kpGeoPangan();
    try {
      await initializeGeopangan();
    } catch (e) {
      console.error('[Geopangan] Gagal inisialisasi:', e);
    }
    var sidebar = $('sidebar-left');
    if (sidebar && !sidebar.classList.contains('collapsed')) {
      if (typeof window.toggleSidebar === 'function') window.toggleSidebar();
      else sidebar.classList.add('collapsed');
      if (typeof map !== 'undefined' && map) setTimeout(function () { var _m = getMap(); if (_m) _m.invalidateSize(); }, 300);
    }
    var resultEl = $('geopanganResult');
    var loadBtn = $('geopanganLoadBtn');
    var commodityEl = $('geopanganCommodity');
    if (!commodityEl || !commodityEl.value) {
      if (resultEl) resultEl.innerHTML = '<div class="geopangan-loading"><span style="color:#dc2626;">Daftar komoditas PIHPS belum tersedia. Buka kembali card atau muat ulang halaman untuk mencoba lagi.</span></div>';
      return;
    }
    var startInput = $('geopanganDateStart');
    var endInput = $('geopanganDateEnd');
    if (startInput && endInput && startInput.value && endInput.value && startInput.value > endInput.value) {
      if (resultEl) resultEl.innerHTML = '<div class="geopangan-loading"><span style="color:#dc2626;">Tanggal awal harus sama dengan atau sebelum tanggal akhir.</span></div>';
      return;
    }
    if (loadBtn) loadBtn.disabled = true;
    setGeopanganLoading(true);
    if (resultEl) resultEl.innerHTML = '<div class="geopangan-loading"><span>Menyiapkan hasil...</span></div>';

    // Remove the previous result before requesting a new one, so an empty or
    // failed response cannot leave an outdated price map visible.
    var mapBeforeLoad = getMap();
    if (mapBeforeLoad && activeLayer) mapBeforeLoad.removeLayer(activeLayer);
    activeLayer = null;
    var tableBeforeLoad = $('geopanganTable');
    if (tableBeforeLoad) tableBeforeLoad.innerHTML = '';
    if (activeLegend) {
      if (typeof removeUnifiedLegend === 'function') removeUnifiedLegend('geopangan');
      activeLegend = null;
    }

    try {
      var results = await Promise.all([fetchPriceData(), loadGeoJSON(), fetchInflasiData()]);
      var data = results[0];
      var geojson = results[1];
      var inflasiResult = results[2] || {};
      var inflasiLatest = inflasiResult.latest || {};
      var inflasiMonthly = inflasiResult.monthly || {};
      var inflasiBulananLatest = inflasiResult.latestBulanan || {};
      var inflasiBulananMonthly = inflasiResult.monthlyBulanan || {};

      if (!data.length) {
        if (resultEl) resultEl.innerHTML = '<div class="geopangan-loading"><span>Tidak ada data untuk filter ini.</span></div>';
        return;
      }

      var built = buildPriceMap(data);
      var priceMap = built.priceMap;
      var dailyMap = built.dailyMap;
      var dateLabels = built.dateLabels;
      var latestDate = built.latestDate;
      var min = built.min;
      var max = built.max;
      var commodityEl = $('geopanganCommodity');
      var priceTypeEl = $('geopanganPriceType');
      var commodityName = commodityEl && commodityEl.selectedOptions[0] ? commodityEl.selectedOptions[0].textContent : '';
      var priceTypeName = priceTypeEl && priceTypeEl.selectedOptions[0] ? priceTypeEl.selectedOptions[0].textContent : '';

      var _m = getMap();
      activeLayer = L.geoJSON(geojson, {
        style: function (feature) {
          var provName = normalize(feature.properties.nmprov);
          var price = priceMap[provName];
          return {
            fillColor: getColor(price, min, max),
            weight: 1.2, opacity: 1, color: '#fff', fillOpacity: 0.75
          };
        },
        onEachFeature: function (feature, layer) {
          var provName = feature.properties.nmprov || '-';
          var provCode = feature.properties.kdprov || '';
          var provKey = normalize(provName);
          var price = priceMap[provKey];
          var priceFormatted = price ? 'Rp ' + price.toLocaleString('id-ID') : '-';
          var daily = dailyMap[provKey] || [];

          var svgPrice = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="12" y1="1" x2="12" y2="23"/><path d="M17 5H9.5a3.5 3.5 0 000 7h5a3.5 3.5 0 010 7H6"/></svg>';
          var svgDate = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>';
          var svgMarket = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 3h18l-2 13H5L3 3z"/><line x1="3" y1="3" x2="1" y2="1"/><circle cx="9" cy="21" r="1"/><circle cx="17" cy="21" r="1"/></svg>';
          var svgChart = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/></svg>';
          var svgInflasi = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="23 6 13.5 15.5 8.5 10.5 1 18"/><polyline points="17 6 23 6 23 12"/></svg>';

          var inflasiEntry = inflasiLatest[normalize(provName)];
          var inflasiVal = inflasiEntry ? inflasiEntry.val : null;
          var inflasiFormatted = inflasiVal !== null ? inflasiVal.toFixed(2).replace('.', ',') + '%' : '-';
          var inflasiMonthLabel = inflasiEntry ? MONTH_LABELS[inflasiEntry.month] + ' ' + String(inflasiEntry.year).slice(2) : '';
          var inflasiBulananEntry = inflasiBulananLatest[normalize(provName)];
          var inflasiBulananVal = inflasiBulananEntry ? inflasiBulananEntry.val : null;
          var inflasiBulananFormatted = inflasiBulananVal !== null ? inflasiBulananVal.toFixed(2).replace('.', ',') + '%' : '-';
          var inflasiBulananMonthLabel = inflasiBulananEntry ? MONTH_LABELS[inflasiBulananEntry.month] + ' ' + String(inflasiBulananEntry.year).slice(2) : '';

          var popupHtml =
            '<div class="gp-popup">' +
              '<div class="gp-popup-head">' +
                '<div class="gp-popup-badge"><span class="gp-popup-badge-dot"></span>HARGA PANGAN</div>' +
                '<strong>' + provName + '</strong>' +
                '<span>' + commodityName + '</span>' +
              '</div>' +
              '<div class="gp-popup-body">' +
                '<div class="gp-popup-price">' +
                  '<div class="gp-popup-price-icon">' + svgPrice + '</div>' +
                  '<div class="gp-popup-price-info">' +
                    '<span class="gp-popup-price-label">Harga Terakhir</span>' +
                    '<span class="gp-popup-price-value">' + priceFormatted + '</span>' +
                  '</div>' +
                '</div>' +
                '<div class="gp-popup-meta">' +
                  '<div class="gp-popup-meta-row">' +
                    '<div class="gp-popup-meta-icon">' + svgDate + '</div>' +
                    '<div class="gp-popup-meta-text">' +
                      '<span class="gp-popup-meta-label">Tanggal</span>' +
                      '<span class="gp-popup-meta-value">' + formatDateID(latestDate) + '</span>' +
                    '</div>' +
                  '</div>' +
                  '<div class="gp-popup-meta-row">' +
                    '<div class="gp-popup-meta-icon">' + svgMarket + '</div>' +
                    '<div class="gp-popup-meta-text">' +
                      '<span class="gp-popup-meta-label">Jenis Pasar</span>' +
                      '<span class="gp-popup-meta-value">' + priceTypeName + '</span>' +
                    '</div>' +
                  '</div>' +
                  '<div class="gp-popup-meta-row">' +
                    '<div class="gp-popup-meta-icon">' + svgInflasi + '</div>' +
                    '<div class="gp-popup-meta-text">' +
                      '<span class="gp-popup-meta-label">Inflasi BPS (Y-on-Y)</span>' +
                      '<span class="gp-popup-meta-value">' + inflasiFormatted + (inflasiMonthLabel ? ' <small>(' + inflasiMonthLabel + ')</small>' : '') + '</span>' +
                    '</div>' +
                  '</div>' +
                  '<div class="gp-popup-meta-row">' +
                    '<div class="gp-popup-meta-icon">' + svgInflasi + '</div>' +
                    '<div class="gp-popup-meta-text">' +
                      '<span class="gp-popup-meta-label">Inflasi BPS (M-to-M)</span>' +
                      '<span class="gp-popup-meta-value">' + inflasiBulananFormatted + (inflasiBulananMonthLabel ? ' <small>(' + inflasiBulananMonthLabel + ')</small>' : '') + '</span>' +
                    '</div>' +
                  '</div>' +
                '</div>' +
                '<div class="gp-popup-chart">' +
                  '<div class="gp-popup-chart-head">' + svgChart + '<span>Harga 7 Hari Terakhir</span></div>' +
                  '<div class="gp-popup-chart-wrap"><canvas id="gp-chart-' + provCode + '"></canvas></div>' +
                '</div>' +
                '<div class="gp-popup-chart gp-popup-chart--inflasi">' +
                  '<div class="gp-popup-chart-head">' + svgInflasi + '<span>Tren Inflasi Y-on-Y</span></div>' +
                  '<div class="gp-popup-chart-wrap"><canvas id="gp-inflasi-chart-' + provCode + '"></canvas></div>' +
                '</div>' +
                '<div class="gp-popup-chart gp-popup-chart--inflasi">' +
                  '<div class="gp-popup-chart-head">' + svgInflasi + '<span>Tren Inflasi M-to-M</span></div>' +
                  '<div class="gp-popup-chart-wrap"><canvas id="gp-inflasi-bulanan-chart-' + provCode + '"></canvas></div>' +
                '</div>' +
              '</div>' +
            '</div>';

          layer.bindPopup(popupHtml, { maxWidth: 320, className: 'gp-leaflet-popup' });

          layer.on('popupopen', function () {
            if (typeof Chart === 'undefined') return;
            var canvas = document.getElementById('gp-chart-' + provCode);
            if (canvas && daily.length) {
              var ctx = canvas.getContext('2d');
              if (canvas._chartInstance) canvas._chartInstance.destroy();
              var shortLabels = dateLabels.slice(-7);
              var values = daily.slice(-7);
              canvas._chartInstance = new Chart(ctx, {
                type: 'line',
                data: {
                  labels: shortLabels,
                  datasets: [{
                    data: values,
                    borderColor: '#10a37f',
                    backgroundColor: 'rgba(16,163,127,0.10)',
                    fill: true,
                    tension: 0.35,
                    pointRadius: 3,
                    pointBackgroundColor: '#10a37f',
                    pointBorderColor: '#fff',
                    pointBorderWidth: 1.5,
                    borderWidth: 2
                  }]
                },
                options: {
                  responsive: true,
                  maintainAspectRatio: false,
                  plugins: { legend: { display: false }, tooltip: { enabled: true, callbacks: { label: function (c) { return 'Rp ' + c.parsed.y.toLocaleString('id-ID'); } } } },
                  scales: {
                    x: { display: true, grid: { display: false }, ticks: { font: { size: 9, family: 'Inter, sans-serif' }, color: '#6b7280', maxRotation: 45 } },
                    y: { display: true, grid: { color: '#f0f0f0' }, ticks: { font: { size: 9, family: 'Inter, sans-serif' }, color: '#6b7280', callback: function (v) { return 'Rp' + v.toLocaleString('id-ID'); } } }
                  }
                }
              });
            }

            var infCanvas = document.getElementById('gp-inflasi-chart-' + provCode);
            var infMonthly = inflasiMonthly[provKey] || [];
            if (infCanvas && infMonthly.length > 1) {
              var infCtx = infCanvas.getContext('2d');
              if (infCanvas._chartInstance) infCanvas._chartInstance.destroy();
              var infLabels = infMonthly.map(function (e) { return e.label; });
              var infValues = infMonthly.map(function (e) { return e.val; });
              infCanvas._chartInstance = new Chart(infCtx, {
                type: 'line',
                data: {
                  labels: infLabels,
                  datasets: [{
                    data: infValues,
                    borderColor: '#f59e0b',
                    backgroundColor: 'rgba(245,158,11,0.10)',
                    fill: true,
                    tension: 0.35,
                    pointRadius: 3,
                    pointBackgroundColor: '#f59e0b',
                    pointBorderColor: '#fff',
                    pointBorderWidth: 1.5,
                    borderWidth: 2
                  }]
                },
                options: {
                  responsive: true,
                  maintainAspectRatio: false,
                  plugins: { legend: { display: false }, tooltip: { enabled: true, callbacks: { label: function (c) { return c.parsed.y.toFixed(2).replace('.', ',') + '%'; } } } },
                  scales: {
                    x: { display: true, grid: { display: false }, ticks: { font: { size: 8, family: 'Inter, sans-serif' }, color: '#6b7280', maxRotation: 45 } },
                    y: { display: true, grid: { color: '#fef3c7' }, ticks: { font: { size: 8, family: 'Inter, sans-serif' }, color: '#6b7280', callback: function (v) { return v.toFixed(1) + '%'; } } }
                  }
                }
              });
            }

            var infBulananCanvas = document.getElementById('gp-inflasi-bulanan-chart-' + provCode);
            var infBulananMonthly = inflasiBulananMonthly[provKey] || [];
            if (infBulananCanvas && infBulananMonthly.length > 1) {
              var infBulananCtx = infBulananCanvas.getContext('2d');
              if (infBulananCanvas._chartInstance) infBulananCanvas._chartInstance.destroy();
              infBulananCanvas._chartInstance = new Chart(infBulananCtx, {
                type: 'line',
                data: {
                  labels: infBulananMonthly.map(function (e) { return e.label; }),
                  datasets: [{ data: infBulananMonthly.map(function (e) { return e.val; }), borderColor: '#0ea5e9', backgroundColor: 'rgba(14,165,233,0.10)', fill: true, tension: 0.35, pointRadius: 3, pointBackgroundColor: '#0ea5e9', pointBorderColor: '#fff', pointBorderWidth: 1.5, borderWidth: 2 }]
                },
                options: {
                  responsive: true, maintainAspectRatio: false,
                  plugins: { legend: { display: false }, tooltip: { enabled: true, callbacks: { label: function (c) { return c.parsed.y.toFixed(2).replace('.', ',') + '%'; } } } },
                  scales: {
                    x: { display: true, grid: { display: false }, ticks: { font: { size: 8, family: 'Inter, sans-serif' }, color: '#6b7280', maxRotation: 45 } },
                    y: { display: true, grid: { color: '#e0f2fe' }, ticks: { font: { size: 8, family: 'Inter, sans-serif' }, color: '#6b7280', callback: function (v) { return v.toFixed(1) + '%'; } } }
                  }
                }
              });
            }
          });

          layer.on('mouseover', function () { layer.setStyle({ weight: 2.5, fillOpacity: 0.9 }); });
          layer.on('mouseout', function () { if (activeLayer) activeLayer.resetStyle(layer); });
        }
      }).addTo(getMap());

      addLegend(min, max, commodityName, priceTypeName);

      var _mapRef = getMap();
      var selectedProvince = $('geopanganProvince') ? $('geopanganProvince').value : '';
      if (_mapRef && selectedProvince && PROVINCE_MAP[selectedProvince]) {
        var targetNmprov = PROVINCE_MAP[selectedProvince].nmprov;
        activeLayer.eachLayer(function (layer) {
          if (normalize(layer.feature.properties.nmprov) === normalize(targetNmprov)) {
            _mapRef.fitBounds(layer.getBounds().pad(0.3), { maxZoom: 8 });
          }
        });
      } else if (_mapRef) {
        _mapRef.fitBounds(activeLayer.getBounds().pad(0.1));
      }

      if (resultEl) {
        resultEl.innerHTML =
          '<div class="geopangan-info">' +
            '<span>' + commodityName + '</span><span class="geopangan-info-sep">|</span>' +
            '<span>' + priceTypeName + '</span><span class="geopangan-info-sep">|</span>' +
            '<span>' + Object.keys(priceMap).length + ' provinsi</span><span class="geopangan-info-sep">|</span>' +
            '<span>' + formatDateID(latestDate) + '</span>' +
          '</div>';
      }

      renderGeopanganTable(data, priceMap, dailyMap, dateLabels, latestDate);

    } catch (e) {
      console.error('[Geopangan] Error:', e);
      if (resultEl) resultEl.innerHTML = '<div class="geopangan-loading"><span style="color:#dc2626;">Gagal memuat data. Cek koneksi internet lalu coba lagi.</span></div>';
    } finally {
      setGeopanganLoading(false);
      if (loadBtn) loadBtn.disabled = false;
    }
  }

  /* ── Public auto-load (called by sidebar.js) ── */
  window.geopanganAutoLoad = async function () {
    await initializeGeopangan();
  };

  /* ── Public cleanup (called by reset layers) ── */
  window.clearGeopanganLayers = function () {
    var _m = getMap();
    if (_m && activeLayer && _m.hasLayer(activeLayer)) { _m.removeLayer(activeLayer); activeLayer = null; }
    if (activeLegend) { if (typeof removeUnifiedLegend === 'function') removeUnifiedLegend('geopangan'); activeLegend = null; }
    if (_m && sebaranPasarLayer && _m.hasLayer(sebaranPasarLayer)) { _m.removeLayer(sebaranPasarLayer); sebaranPasarLayer = null; }
    if (_m && sppgLayer && _m.hasLayer(sppgLayer)) { _m.removeLayer(sppgLayer); sppgLayer = null; }
    if (_m && sppgSebaranLayer && _m.hasLayer(sppgSebaranLayer)) { _m.removeLayer(sppgSebaranLayer); sppgSebaranLayer = null; }
    var chk = $('toggleSebaranPasar');
    if (chk) chk.checked = false;
    var chkSppg = $('toggleSppgLayer');
    if (chkSppg) chkSppg.checked = false;
    var chkSppgSebaran = $('toggleSppgSebaranLayer');
    if (chkSppgSebaran) chkSppgSebaran.checked = false;
    var resultEl = $('geopanganResult');
    if (resultEl) resultEl.innerHTML = '';
    var tableEl = $('geopanganTable');
    if (tableEl) tableEl.innerHTML = '';
    var sppgTbl = $('sppgSebaranTable');
    if (sppgTbl) sppgTbl.innerHTML = '';
    if (gpComparisonChart) { gpComparisonChart.destroy(); gpComparisonChart = null; }
    setGeopanganSheetTitle('Harga Pangan');
  };

  function setGeopanganSheetTitle(title) {
    var el = $('gpSheetTitleText');
    if (el) el.textContent = title || 'Harga Pangan';
  }

  function resetGeopanganSheetTitle() {
    var _m = getMap();
    var anyActive = (_m && sebaranPasarLayer && _m.hasLayer(sebaranPasarLayer)) ||
                    (_m && sppgLayer && _m.hasLayer(sppgLayer)) ||
                    (_m && sppgSebaranLayer && _m.hasLayer(sppgSebaranLayer));
    if (!anyActive) setGeopanganSheetTitle('Harga Pangan');
  }

  /* ── Sebaran Pasar Layer (BAPPENAS / Kementerian Perdagangan) ── */
  var SEBARAN_PASAR_URL = 'https://geospasial.bappenas.go.id/server/rest/services/TRPPB_Sebaran_Pasar_kemendag/MapServer/0';

  function toggleSebaranPasar(visible) {
    var _m = getMap();
    if (!visible) {
      if (_m && sebaranPasarLayer && _m.hasLayer(sebaranPasarLayer)) {
        _m.removeLayer(sebaranPasarLayer);
      }
      resetGeopanganSheetTitle();
      return;
    }
    setGeopanganSheetTitle('Sebaran Pasar Indonesia');
    if (sebaranPasarLayer) { sebaranPasarLayer.addTo(_m); return; }
    sebaranPasarLayer = L.markerClusterGroup({
      maxClusterRadius: 45,
      spiderfyOnMaxZoom: true,
      showCoverageOnHover: false,
      zoomToBoundsOnClick: true
    });
    var queryUrl = SEBARAN_PASAR_URL + '/query';
    var xhr = new XMLHttpRequest();
    var body = 'where=' + encodeURIComponent('1=1') +
      '&outFields=' + encodeURIComponent('*') +
      '&f=json&returnGeometry=true&resultRecordCount=5000';
    xhr.open('POST', queryUrl, true);
    xhr.setRequestHeader('Content-Type', 'application/x-www-form-urlencoded; charset=UTF-8');
    xhr.onreadystatechange = function () {
      if (xhr.readyState !== 4) return;
      if (xhr.status >= 200 && xhr.status < 300) {
        try {
          var json = JSON.parse(xhr.responseText);
          var features = json.features || [];
          for (var i = 0; i < features.length; i++) {
            var f = features[i];
            var geom = f.geometry;
            if (!geom || geom.x === undefined || geom.y === undefined) continue;
            var latlng = [geom.y, geom.x];
            var p = f.attributes || {};
            var name = p.NAMA_PASAR || p.nama_pasar || '-';
            var jenis = p.JENIS_PASAR || p.jenis_pasar || '-';
            var kabkota = p.NAMA_KOTA || p.nama_kota || p.NAMA_KAB || p.nama_kab || '-';
            var provinsi = p.NAMA_PROP || p.nama_prop || '-';
            var esc = function (value) {
              return String(value == null || value === '' ? '-' : value).replace(/[&<>"']/g, function (character) {
                return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[character];
              });
            };
            var marker = L.marker(latlng, {
              icon: L.divIcon({
                className: 'pasar-marker-icon',
                html: '<div style="width:14px;height:14px;background:#e67e22;border:2px solid #fff;border-radius:50%;box-shadow:0 1px 4px rgba(0,0,0,.35);"></div>',
                iconSize: [14, 14],
                iconAnchor: [7, 7],
                popupAnchor: [0, -8]
              })
            });
            marker.bindPopup(
              '<div class="agol-popup sebaran-pasar-feature">' +
                '<div class="agol-popup-header agol-geo-pasar">' +
                  '<div class="agol-popup-badge">Sebaran Pasar</div>' +
                  '<div class="agol-popup-title">' + esc(name) + '</div>' +
                  '<div class="agol-popup-subtitle">' + esc(jenis) + '</div>' +
                '</div>' +
                '<div class="agol-popup-body"><div class="agol-popup-fields">' +
                  '<div class="agol-popup-field"><span class="agol-popup-field-label">Jenis Pasar</span><span class="agol-popup-field-value">' + esc(jenis) + '</span></div>' +
                  '<div class="agol-popup-field"><span class="agol-popup-field-label">Kabupaten/Kota</span><span class="agol-popup-field-value">' + esc(kabkota) + '</span></div>' +
                  '<div class="agol-popup-field"><span class="agol-popup-field-label">Provinsi</span><span class="agol-popup-field-value">' + esc(provinsi) + '</span></div>' +
                '</div></div>' +
                '<div class="agol-popup-footer"><span>Sumber: Kementerian Perdagangan</span></div>' +
              '</div>',
              { className: 'sebaran-pasar-leaflet-popup' }
            );
            sebaranPasarLayer.addLayer(marker);
          }
          getMap().addLayer(sebaranPasarLayer);
          window.sebaranPasarLayer = sebaranPasarLayer;
        } catch (e) {
          console.error('[Geopangan] Gagal load Sebaran Pasar:', e);
        }
      }
    };
    xhr.send(body);
  }

  /* ── SPPG Layer (Sismonbgn / Kementerian PUPR) ── */
  var SPPG_URL = 'assets/data/SPPG.geojson';

  function escapeSppgPopupValue(value) {
    return String(value == null || value === '' ? '-' : value).replace(/[&<>"']/g, function (character) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[character];
    });
  }

  function toggleSppg(visible) {
    var _m = getMap();
    if (!visible) {
      if (_m && sppgLayer && _m.hasLayer(sppgLayer)) {
        _m.removeLayer(sppgLayer);
      }
      resetGeopanganSheetTitle();
      return;
    }
    setGeopanganSheetTitle('SPPG Indonesia');
    if (sppgLayer) { sppgLayer.addTo(_m); return; }
    var xhr = new XMLHttpRequest();
    xhr.open('GET', SPPG_URL, true);
    xhr.onreadystatechange = function () {
      if (xhr.readyState !== 4) return;
      if (xhr.status >= 200 && xhr.status < 300) {
        try {
          var geojson = JSON.parse(xhr.responseText);
          sppgLayer = L.markerClusterGroup({
            maxClusterRadius: 45,
            spiderfyOnMaxZoom: true,
            showCoverageOnHover: false,
            zoomToBoundsOnClick: true
          });
          var features = geojson.features || [];
          for (var i = 0; i < features.length; i++) {
            var f = features[i];
            var coords = f.geometry && f.geometry.coordinates;
            if (!coords || coords.length < 2) continue;
            var latlng = [coords[1], coords[0]];
            var p = f.properties || {};
            var popupRows = [
              ['Kategori', p.category],
              ['Alamat', p.desc]
            ];
            Object.keys(p).forEach(function (key) {
              if (key === 'name' || key === 'category' || key === 'desc' || p[key] == null || p[key] === '') return;
              popupRows.push([key.replace(/[_-]/g, ' '), p[key]]);
            });
            var popupFields = popupRows.map(function (row) {
              return '<div class="agol-popup-field"><span class="agol-popup-field-label">' + escapeSppgPopupValue(row[0]) + '</span><span class="agol-popup-field-value">' + escapeSppgPopupValue(row[1]) + '</span></div>';
            }).join('');
            var marker = L.marker(latlng, {
              icon: L.divIcon({
                className: 'sppg-marker-icon',
                html: '<div style="width:14px;height:14px;background:#8b5cf6;border:2px solid #fff;border-radius:50%;box-shadow:0 1px 4px rgba(0,0,0,.35);"></div>',
                iconSize: [14, 14],
                iconAnchor: [7, 7],
                popupAnchor: [0, -8]
              }),
              properties: { name: p.name, category: p.category, desc: p.desc }
            });
            marker.bindPopup(
              '<div class="agol-popup sppg-national-feature">' +
                '<div class="agol-popup-header agol-geo-pangan">' +
                  '<div class="agol-popup-badge">SPPG Nasional</div>' +
                  '<div class="agol-popup-title">' + escapeSppgPopupValue(p.name || 'Lokasi SPPG') + '</div>' +
                  '<div class="agol-popup-subtitle">' + escapeSppgPopupValue(p.category || 'Fasilitas layanan pangan') + '</div>' +
                '</div>' +
                '<div class="agol-popup-body"><div class="agol-popup-fields">' + popupFields + '</div></div>' +
                '<div class="agol-popup-footer"><span>Sumber: SPPG Nasional</span></div>' +
              '</div>',
              { className: 'sppg-national-leaflet-popup' }
            );
            sppgLayer.addLayer(marker);
          }
          getMap().addLayer(sppgLayer);
          window.sppgLayer = sppgLayer;
        } catch (e) {
          console.error('[Geopangan] Gagal load SPPG GeoJSON:', e);
        }
      }
    };
    xhr.send();
  }

  /* ── Sebaran SPPG Layer (Ditjen PKH — markercluster) ── */
  var SPPG_SEBARAN_URL = 'assets/data/SPPG_Sebaran.geojson';

  function toggleSppgSebaran(visible) {
    console.log('[SPPG Sebaran] toggleSppgSebaran called, visible:', visible);
    var _m = getMap();
    if (!visible) {
      if (_m && sppgSebaranLayer && _m.hasLayer(sppgSebaranLayer)) {
        _m.removeLayer(sppgSebaranLayer);
      }
      var sppgTbl = $('sppgSebaranTable');
      if (sppgTbl) sppgTbl.innerHTML = '';
      resetGeopanganSheetTitle();
      return;
    }
    hideSidebarForGeopangan();
    openGeopanganSheet();
    setGeopanganSheetTitle('Sebaran SPPG Indonesia');
    if (sppgSebaranLayer) {
      sppgSebaranLayer.addTo(_m);
      if (sppgFeaturesCache) renderSppgSebaranTable(sppgFeaturesCache);
      return;
    }
    var xhr = new XMLHttpRequest();
    xhr.open('GET', SPPG_SEBARAN_URL, true);
    xhr.onreadystatechange = function () {
      if (xhr.readyState !== 4) return;
      if (xhr.status >= 200 && xhr.status < 300) {
        try {
          var geojson = JSON.parse(xhr.responseText);
          console.log('[SPPG Sebaran] Features:', geojson.features ? geojson.features.length : 0);
          var features = geojson.features || [];
          sppgFeaturesCache = features;
          sppgSebaranLayer = L.markerClusterGroup({
            maxClusterRadius: 45,
            spiderfyOnMaxZoom: true,
            showCoverageOnHover: false,
            zoomToBoundsOnClick: true
          });
          for (var i = 0; i < features.length; i++) {
            var f = features[i];
            var coords = f.geometry && f.geometry.coordinates;
            if (!coords || coords.length < 2) continue;
            var latlng = [coords[1], coords[0]];
            var p = f.properties || {};
            var marker = L.marker(latlng, {
              icon: L.divIcon({
                className: 'sppg-marker-icon',
                html: '<div style="width:16px;height:16px;background:#8b5cf6;border:2px solid #fff;border-radius:50%;box-shadow:0 1px 4px rgba(0,0,0,.35);"></div>',
                iconSize: [16, 16],
                iconAnchor: [8, 8],
                popupAnchor: [0, -10]
              }),
              properties: { 'Nama SPPG': p['Nama SPPG'], 'Kode SPPG': p['Kode SPPG'], 'Provinsi': p.Provinsi, 'Kab/Kota': p['Kab/Kota'], 'Alamat': p.Alamat }
            });
            marker.bindPopup(
              '<div style="font-size:12px;line-height:1.6">' +
                '<strong style="color:#6d28d9">' + (p['Nama SPPG'] || p.name || p.nama || '-') + '</strong><br>' +
                (p['Kode SPPG'] ? 'Kode: ' + p['Kode SPPG'] + '<br>' : '') +
                (p.Provinsi ? 'Provinsi: ' + p.Provinsi + '<br>' : '') +
                (p['Kab/Kota'] ? 'Kab/Kota: ' + p['Kab/Kota'] + '<br>' : '') +
                (p.Alamat ? 'Alamat: ' + p.Alamat : '') +
              '</div>'
            );
            sppgSebaranLayer.addLayer(marker);
          }
          getMap().addLayer(sppgSebaranLayer);
          window.sppgSebaranLayer = sppgSebaranLayer;
          console.log('[SPPG Sebaran] Layer added to map');
          renderSppgSebaranTable(features);
        } catch (e) {
          console.error('[Geopangan] Gagal parse Sebaran SPPG:', e);
        }
      }
    };
    xhr.send();
  }

  /* ── Init on first load if already on tab ── */
  async function init() {
    await initializeGeopangan();
  }

  /* ── Event listeners ── */
  document.addEventListener('DOMContentLoaded', function () {
    var pihpsCard = $('geopangan-card-pihps');
    if (pihpsCard) {
      pihpsCard.addEventListener('toggle', function () {
        if (pihpsCard.open) window.geopanganAutoLoad().catch(function (error) {
          console.error('[Geopangan] Gagal menyiapkan card PIHPS:', error);
        });
      });
      if (pihpsCard.open) window.geopanganAutoLoad().catch(function (error) {
        console.error('[Geopangan] Gagal menyiapkan card PIHPS:', error);
      });
    }
    var loadBtn = $('geopanganLoadBtn');
    if (loadBtn) loadBtn.addEventListener('click', loadAndDisplay);
    var resetBtn = $('geopanganResetBtn');
    if (resetBtn) resetBtn.addEventListener('click', function () {
      if (typeof window.clearGeopanganLayers === 'function') window.clearGeopanganLayers();
    });
    var chkPasar = $('toggleSebaranPasar');
    if (chkPasar) chkPasar.addEventListener('change', function () { toggleSebaranPasar(this.checked); });
    var chkSppg = $('toggleSppgLayer');
    if (chkSppg) chkSppg.addEventListener('change', function () { toggleSppg(this.checked); });
    var chkSppgSebaran = $('toggleSppgSebaranLayer');
    if (chkSppgSebaran) chkSppgSebaran.addEventListener('change', function () { toggleSppgSebaran(this.checked); });
    if (window.currentActiveTab === 'tab-geopangan') init();
  });

})();
