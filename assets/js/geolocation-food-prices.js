/* Harga pangan PIHPS Bank Indonesia dan SP2KP Kemendag untuk tab GeoLocation. */
(function () {
  'use strict';

  var BI_BASE = 'https://www.bi.go.id/hargapangan/WebSite/TabelHarga/GetGridDataKomoditas';
  var BI_CATALOG = 'assets/data/bi-hargapangan-commodities.json';
  var BI_PROXY = 'https://kta-cors-proxy.ms-ruang-imajinasi.workers.dev/?url=';
  var KEMENDAG_MARKETS = 'https://geospasial.bappenas.go.id/server/rest/services/TRPPB_Sebaran_Pasar_kemendag/MapServer/0/query';
  var SPPG_DATA = 'assets/data/SPPG_Sebaran.geojson';
  var FSVA_WMS = 'https://geoportal.badanpangan.go.id/geoserver/palapa/wms';
  var SP2KP_VARIANTS = 'https://api-sp2kp.kemendag.go.id/master/api/variant?take=1000000&is_active=true&sort=%5B%7B%22selector%22%3A%22nama%22%2C%22desc%22%3Afalse%7D%5D';
  var SP2KP_PRICE = 'https://api-sp2kp.kemendag.go.id/report/api/average-price/hnt-disparity';
  var provinces = [
    { id: '1', code: '11', name: 'Aceh', aliases: ['Nanggroe Aceh Darussalam'] },
    { id: '2', code: '12', name: 'Sumatera Utara', aliases: ['North Sumatra'] },
    { id: '3', code: '13', name: 'Sumatera Barat', aliases: ['West Sumatra'] },
    { id: '4', code: '14', name: 'Riau' },
    { id: '5', code: '21', name: 'Kepulauan Riau', aliases: ['Riau Islands'] },
    { id: '6', code: '15', name: 'Jambi' },
    { id: '7', code: '17', name: 'Bengkulu' },
    { id: '8', code: '16', name: 'Sumatera Selatan', aliases: ['South Sumatra'] },
    { id: '9', code: '19', name: 'Kepulauan Bangka Belitung', aliases: ['Bangka Belitung Islands'] },
    { id: '10', code: '18', name: 'Lampung' },
    { id: '11', code: '36', name: 'Banten' },
    { id: '12', code: '32', name: 'Jawa Barat', aliases: ['West Java'] },
    { id: '13', code: '31', name: 'DKI Jakarta', aliases: ['Jakarta', 'Daerah Khusus Ibukota Jakarta', 'Special Capital Region of Jakarta'] },
    { id: '14', code: '33', name: 'Jawa Tengah', aliases: ['Central Java'] },
    { id: '15', code: '34', name: 'DI Yogyakarta', aliases: ['Yogyakarta', 'Daerah Istimewa Yogyakarta'] },
    { id: '16', code: '35', name: 'Jawa Timur', aliases: ['East Java'] },
    { id: '17', code: '51', name: 'Bali' },
    { id: '18', code: '52', name: 'Nusa Tenggara Barat', aliases: ['West Nusa Tenggara'] },
    { id: '19', code: '53', name: 'Nusa Tenggara Timur', aliases: ['East Nusa Tenggara'] },
    { id: '20', code: '61', name: 'Kalimantan Barat', aliases: ['West Kalimantan'] },
    { id: '22', code: '62', name: 'Kalimantan Tengah', aliases: ['Central Kalimantan'] },
    { id: '21', code: '63', name: 'Kalimantan Selatan', aliases: ['South Kalimantan'] },
    { id: '23', code: '64', name: 'Kalimantan Timur', aliases: ['East Kalimantan'] },
    { id: '24', code: '65', name: 'Kalimantan Utara', aliases: ['North Kalimantan'] },
    { id: '29', code: '71', name: 'Sulawesi Utara', aliases: ['North Sulawesi'] },
    { id: '28', code: '72', name: 'Sulawesi Tengah', aliases: ['Central Sulawesi'] },
    { id: '26', code: '73', name: 'Sulawesi Selatan', aliases: ['South Sulawesi'] },
    { id: '27', code: '74', name: 'Sulawesi Tenggara', aliases: ['Southeast Sulawesi'] },
    { id: '30', code: '76', name: 'Sulawesi Barat', aliases: ['West Sulawesi'] },
    { id: '31', code: '81', name: 'Maluku' },
    { id: '32', code: '82', name: 'Maluku Utara', aliases: ['North Maluku'] },
    { id: '33', code: '92', name: 'Papua' },
    { id: '34', code: '91', name: 'Papua Barat', aliases: ['West Papua'] }
  ];
  var cache = { catalog: null, variants: null, loadedKey: '', biRows: [], kemendagRows: [] };
  var sequence = 0;
  var activeGeoToken = 0;
  var marketLayer = null;
  var marketCenter = null;
  var activeMarketCount = 0;
  var nearbyMarkets = [];
  var marketDataCenter = '';
  var foodSecurityCenter = '';
  var foodSecurityToken = 0;
  var sppgFeatures = null;
  var sppgLoadPromise = null;
  var nearbySppg = [];
  var sppgLayer = null;
  var sppgCenter = '';

  function normalize(value) {
    return String(value || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]/g, '');
  }

  function escapeHtml(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, function (char) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char];
    });
  }

  function fetchJson(url, timeout) {
    function request(target) {
      var controller = new AbortController();
      var timer = setTimeout(function () { controller.abort(); }, timeout || 12000);
      return fetch(target, { cache: 'no-store', signal: controller.signal }).then(function (response) {
        if (!response.ok) throw new Error('HTTP ' + response.status);
        return response.json();
      }).finally(function () { clearTimeout(timer); });
    }
    return request(url).catch(function () { return request(BI_PROXY + encodeURIComponent(url)); });
  }

  function getProvince(address) {
    var region = normalize(address && (address.Region || address.region || address.provinsi));
    return provinces.find(function (province) {
      return [province.name].concat(province.aliases || []).some(function (name) { return normalize(name) === region; });
    }) || null;
  }

  function populateProvinceSelect(select, address, forceMatch) {
    if (!select) return;
    var previous = select.value;
    var hadOptions = select.options.length > 0;
    var matched = getProvince(address);
    select.innerHTML = '<option value="9999">Indonesia (nasional)</option>' + provinces.map(function (province) {
      return '<option value="' + province.id + '"' + (matched && matched.id === province.id ? ' selected' : '') + '>' + escapeHtml(province.name) + '</option>';
    }).join('');
    if (hadOptions && !forceMatch && Array.prototype.some.call(select.options, function (option) { return option.value === previous; })) select.value = previous;
    else if (!matched) select.value = '9999';
  }

  function latestBiPrice(rows, province, requestedDate) {
    if (!Array.isArray(rows)) return null;
    var datedRows = rows.filter(function (row) { return Number(row.level) === 1; });
    if (!datedRows.length) return null;
    if (province && province.id !== '9999') {
      var names = [province.name].concat(province.aliases || []).map(normalize);
      var matchingRows = datedRows.filter(function (row) { return names.indexOf(normalize(row.name)) !== -1; });
      if (matchingRows.length) datedRows = matchingRows;
      else if (datedRows.length > 1) return null;
    }
    var dateColumns = Object.keys(datedRows[0]).filter(function (key) { return /^\d{2}\/\d{2}\/\d{4}$/.test(key); });
    dateColumns.sort(function (a, b) {
      var pa = a.split('/'), pb = b.split('/');
      return new Date(+pa[2], +pa[1] - 1, +pa[0]) - new Date(+pb[2], +pb[1] - 1, +pb[0]);
    });
    if (requestedDate) dateColumns = dateColumns.filter(function (date) { return date.replace(/^(\d{2})\/(\d{2})\/(\d{4})$/, '$3-$2-$1') === requestedDate; });
    for (var d = dateColumns.length - 1; d >= 0; d--) {
      var value = datedRows[0][dateColumns[d]];
      var price = parseBiPrice(value);
      if (Number.isFinite(price) && price > 0) return { price: price, date: dateColumns[d].replace(/^(\d{2})\/(\d{2})\/(\d{4})$/, '$3-$2-$1') };
    }
    return null;
  }

  function displayDate(value) {
    if (!value) return '—';
    var parts = String(value).split('-');
    return parts.length === 3 ? parts[2] + '/' + parts[1] + '/' + parts[0] : value;
  }

  function rupiah(value) {
    return value == null ? '—' : 'Rp ' + Number(value).toLocaleString('id-ID', { maximumFractionDigits: 2 });
  }

  function parseBiPrice(value) {
    if (value == null || value === '' || value === '-') return null;
    var price = parseInt(String(value).replace(/,/g, ''), 10);
    return Number.isFinite(price) && price > 0 ? price : null;
  }

  function parseKemendagPrice(value) {
    if (value == null || value === '' || value === '-') return null;
    var price = Number(value);
    if (!Number.isFinite(price)) price = Number(String(value).replace(/,/g, ''));
    return Number.isFinite(price) && price > 0 ? price : null;
  }

  function renderTable(target, rows, emptyMessage) {
    if (!target) return;
    var query = normalize(document.querySelector('[data-gi-food-search]') && document.querySelector('[data-gi-food-search]').value);
    var filtered = rows.filter(function (row) { return !query || normalize(row.name).indexOf(query) !== -1; });
    if (!filtered.length) {
      target.innerHTML = '<p class="gi-muted">' + escapeHtml(query ? 'Tidak ada komoditas yang cocok.' : emptyMessage) + '</p>';
      return;
    }
    target.innerHTML = '<table class="gi-food-table"><thead><tr><th>Komoditas</th><th>Harga</th><th>Tanggal</th></tr></thead><tbody>' + filtered.map(function (row) {
      return '<tr><td>' + escapeHtml(row.name) + (row.unit ? '<small>' + escapeHtml(row.unit) + '</small>' : '') + '</td><td>' + rupiah(row.price) + '</td><td>' + escapeHtml(displayDate(row.date)) + '</td></tr>';
    }).join('') + '</tbody></table>';
  }

  function renderResults(token, province, biRows, kemendagRows, requestedDate) {
    if (token !== sequence) return;
    cache.biRows = biRows;
    cache.kemendagRows = kemendagRows;
    var biMeta = document.querySelector('[data-gi-food-bi-meta]');
    var kemendagMeta = document.querySelector('[data-gi-food-kemendag-meta]');
    if (biMeta) biMeta.textContent = (province ? province.name : 'Indonesia') + ' · PIHPS · tanggal pilihan ' + displayDate(requestedDate) + '.';
    if (kemendagMeta) kemendagMeta.textContent = (province ? province.name : 'Indonesia') + ' · SP2KP · tanggal permintaan ' + displayDate(requestedDate) + '.';
    renderTable(document.querySelector('[data-gi-food-bi-table]'), biRows, 'PIHPS tidak mengembalikan data untuk provinsi ini.');
    renderTable(document.querySelector('[data-gi-food-kemendag-table]'), kemendagRows, 'SP2KP tidak mengembalikan data untuk provinsi ini.');
  }

  function loadPrices(address, requestToken, force) {
    var panel = document.getElementById('gi-panel-pertanian');
    if (!panel) return;
    var select = panel.querySelector('[data-gi-food-province]');
    var status = panel.querySelector('[data-gi-food-status]');
    var button = panel.querySelector('[data-gi-food-reload]');
    populateProvinceSelect(select, address);
    var chosen = provinces.find(function (province) { return select && select.value === province.id; }) || null;
    var provinceId = select ? select.value : '9999';
    var provinceParam = provinceId;
    function iso(date) { return date.getFullYear() + '-' + String(date.getMonth() + 1).padStart(2, '0') + '-' + String(date.getDate()).padStart(2, '0'); }
    var dateInput = panel.querySelector('[data-gi-food-date]');
    if (dateInput && !dateInput.value) dateInput.value = iso(new Date());
    var chosenDate = dateInput && dateInput.value || iso(new Date());
    var startText = chosenDate, endText = chosenDate;
    var kemendagDate = chosenDate;
    var token = ++sequence;
    var cacheKey = [requestToken, provinceParam, chosenDate].join('|');
    function isCurrent() {
      return token === sequence && (!requestToken || !window.GeoIntel || typeof window.GeoIntel.getRequestId !== 'function' || window.GeoIntel.getRequestId() === requestToken);
    }
    if (!force && cache.loadedKey === cacheKey) {
      renderResults(token, chosen, cache.biRows, cache.kemendagRows, kemendagDate);
      return;
    }
    if (status) status.textContent = 'Memuat katalog komoditas dan harga dari BI serta Kemendag…';
    if (button) button.disabled = true;
    panel.querySelectorAll('.gi-food-table-wrap').forEach(function (el) { el.innerHTML = '<p class="gi-loading">Memuat data harga…</p>'; });

    var catalogPromise = cache.catalog ? Promise.resolve(cache.catalog) : fetchJson(new URL(BI_CATALOG, document.baseURI).toString()).then(function (json) {
      var items = (json && Array.isArray(json.data) ? json.data : []).filter(function (item) { return item && item.cat_id; });
      if (!items.length) throw new Error('Katalog komoditas PIHPS kosong.');
      cache.catalog = items;
      return items;
    });
    var variantsPromise = cache.variants ? Promise.resolve(cache.variants) : fetchJson(SP2KP_VARIANTS).then(function (json) {
      var items = json && Array.isArray(json.data) ? json.data : [];
      if (!items.length) throw new Error('Katalog komoditas SP2KP kosong.');
      cache.variants = items;
      return items;
    });

    Promise.all([catalogPromise.catch(function () { return null; }), variantsPromise.catch(function () { return null; })]).then(function (catalogs) {
      if (!isCurrent()) return;
      var biCatalog = catalogs[0] || [], kemendagCatalog = catalogs[1] || [];
      var biRows = new Array(biCatalog.length), kemendagRows = new Array(kemendagCatalog.length);
      var biCursor = 0, kemendagCursor = 0, biDone = 0, kemendagDone = 0;
      function updateProgress() {
        if (status) status.textContent = 'Memuat harga: PIHPS ' + biDone + '/' + biCatalog.length + ' · SP2KP ' + kemendagDone + '/' + kemendagCatalog.length + ' komoditas.';
      }
      function renderPartial() {
        if (!isCurrent()) return;
        renderResults(token, chosen, biRows.filter(Boolean), kemendagRows.filter(Boolean), kemendagDate);
      }
      function runBiWorker() {
        return new Promise(function (resolve) {
          function next() {
            if (!isCurrent()) { resolve(); return; }
            if (biCursor >= biCatalog.length) { resolve(); return; }
            var index = biCursor++;
            var item = biCatalog[index];
            var params = new URLSearchParams({ price_type_id: '1', comcat_id: item.id, province_id: provinceParam, regency_id: '', showKota: 'false', showPasar: 'false', tipe_laporan: '1', start_date: startText, end_date: endText });
            fetchJson(BI_BASE + '?' + params.toString()).then(function (json) {
              var latest = latestBiPrice(json && json.data, chosen, chosenDate);
              biRows[index] = { name: item.name, unit: item.denomination || 'kg', price: latest && latest.price, date: latest && latest.date };
            }).catch(function () { biRows[index] = { name: item.name, unit: item.denomination || 'kg', price: null, date: null }; })
              .finally(function () { biDone++; updateProgress(); renderPartial(); next(); });
          }
          next();
        });
      }
      function runKemendagWorker() {
        return new Promise(function (resolve) {
          function next() {
            if (!isCurrent()) { resolve(); return; }
            if (kemendagCursor >= kemendagCatalog.length) { resolve(); return; }
            var index = kemendagCursor++;
            var item = kemendagCatalog[index];
            var url = SP2KP_PRICE + '?variant_id=' + encodeURIComponent(item.id) + '&tanggal=' + encodeURIComponent(kemendagDate);
            fetchJson(url).then(function (json) {
              var data = json && json.data || {};
              var items = Array.isArray(data.items) ? data.items : [];
              var provinceItem = chosen && chosen.id !== '9999' ? items.find(function (row) {
                var names = [row.nama_provinsi, row.provinsi, row.nama].map(normalize);
                return names.indexOf(normalize(chosen.name)) !== -1 || String(row.kode_provinsi || '').replace(/\D/g, '').padStart(2, '0') === chosen.code;
              }) : null;
              var nationalPrice = parseKemendagPrice(data.hnt);
              var price = provinceItem ? parseKemendagPrice(provinceItem.harga) : (chosen && chosen.id === '9999' ? nationalPrice : null);
              var rawUnit = item.satuan || item.denomination || (item.komoditas && item.komoditas.satuan) || '';
              var unit = typeof rawUnit === 'object' ? (rawUnit.nama || rawUnit.satuan || '') : rawUnit;
              kemendagRows[index] = { name: item.nama || (item.komoditas && item.komoditas.nama) || 'Komoditas ' + item.id, unit: unit, price: Number.isFinite(price) ? price : null, date: kemendagDate };
            }).catch(function () {
              kemendagRows[index] = { name: item.nama || (item.komoditas && item.komoditas.nama) || 'Komoditas ' + item.id, unit: item.satuan || '', price: null, date: null };
            }).finally(function () { kemendagDone++; updateProgress(); renderPartial(); next(); });
          }
          next();
        });
      }
      updateProgress();
      var biWork = biCatalog.length ? Promise.all([runBiWorker(), runBiWorker(), runBiWorker(), runBiWorker()]) : Promise.resolve();
      var kemendagWork = kemendagCatalog.length ? Promise.all([runKemendagWorker(), runKemendagWorker(), runKemendagWorker()]) : Promise.resolve();
      return Promise.all([biWork, kemendagWork]).then(function () {
        if (!isCurrent()) return;
        cache.loadedKey = cacheKey;
        renderResults(token, chosen, biRows, kemendagRows, kemendagDate);
        var availableBi = biRows.filter(function (row) { return row.price != null; }).length;
        var availableKemendag = kemendagRows.filter(function (row) { return row.price != null; }).length;
        if (!biCatalog.length) {
          var biTarget = panel.querySelector('[data-gi-food-bi-table]');
          if (biTarget) biTarget.innerHTML = '<p class="gi-muted">Katalog PIHPS belum dapat dimuat.</p>';
        }
        if (!kemendagCatalog.length) {
          var kemendagTarget = panel.querySelector('[data-gi-food-kemendag-table]');
          if (kemendagTarget) kemendagTarget.innerHTML = '<p class="gi-muted">Katalog SP2KP belum dapat dimuat.</p>';
        }
        if (status) status.textContent = 'Selesai · PIHPS ' + availableBi + '/' + biRows.length + ' harga · SP2KP ' + availableKemendag + '/' + kemendagRows.length + ' harga. Sumber dapat memiliki tanggal pembaruan berbeda.';
      });
    }).catch(function (error) {
      if (!isCurrent()) return;
      if (status) status.textContent = 'Data harga gagal dimuat: ' + (error && error.message || 'layanan tidak merespons') + '.';
      var biTarget = panel.querySelector('[data-gi-food-bi-table]');
      var kemendagTarget = panel.querySelector('[data-gi-food-kemendag-table]');
      if (biTarget) biTarget.innerHTML = '<p class="gi-muted">Katalog PIHPS belum dapat dimuat.</p>';
      if (kemendagTarget) kemendagTarget.innerHTML = '<p class="gi-muted">Katalog SP2KP belum dapat dimuat.</p>';
    }).finally(function () { if (button) button.disabled = false; });
  }

  function init() {
    var panel = document.getElementById('gi-panel-pertanian');
    if (!panel) return;
    panel.addEventListener('click', function (event) {
      if (event.target.closest('[data-gi-food-reload]')) loadPrices(window.GeoIntelFoodPricesAddress || {}, activeGeoToken, true);
    });
    panel.addEventListener('change', function (event) {
      if (event.target.matches('[data-gi-food-province], [data-gi-food-date]')) loadPrices(window.GeoIntelFoodPricesAddress || {}, activeGeoToken);
    });
    panel.addEventListener('input', function (event) {
      if (!event.target.matches('[data-gi-food-search]')) return;
      renderTable(panel.querySelector('[data-gi-food-bi-table]'), cache.biRows, 'PIHPS tidak mengembalikan data untuk provinsi ini.');
      renderTable(panel.querySelector('[data-gi-food-kemendag-table]'), cache.kemendagRows, 'SP2KP tidak mengembalikan data untuk provinsi ini.');
    });
    panel.addEventListener('click', function (event) {
      var toggle = event.target.closest('[data-gi-markets-toggle]');
      if (toggle) toggleMarkets(toggle);
      var sppgToggle = event.target.closest('[data-gi-sppg-toggle]');
      if (sppgToggle) toggleSppgMarkers(sppgToggle);
    });
  }

  function publishFoodInsight(id, value, detail) {
    if (window.GeoIntel && typeof window.GeoIntel.setInsight === 'function') window.GeoIntel.setInsight(id, value, detail);
  }

  function loadNearbyMarkets(coords, token) {
    var count = document.querySelector('[data-gi-markets-count]');
    var list = document.querySelector('[data-gi-markets-list]');
    var key = coords.lat.toFixed(5) + ',' + coords.lng.toFixed(5);
    if (marketDataCenter === key) return Promise.resolve(nearbyMarkets);
    if (count) count.textContent = 'Memuat data pasar (radius 5 km).';
    if (list) list.textContent = '';
    var latDelta = 5000 / 111320;
    var lngDelta = 5000 / (111320 * Math.max(0.01, Math.cos(coords.lat * Math.PI / 180)));
    var params = new URLSearchParams({
      f: 'json', where: '1=1', outFields: '*', returnGeometry: 'true', outSR: '4326',
      geometry: [coords.lng - lngDelta, coords.lat - latDelta, coords.lng + lngDelta, coords.lat + latDelta].join(','),
      geometryType: 'esriGeometryEnvelope', inSR: '4326', spatialRel: 'esriSpatialRelIntersects', resultRecordCount: '2000'
    });
    return fetchJson(KEMENDAG_MARKETS + '?' + params.toString(), 30000).then(function (json) {
      if (!window.GeoIntel || window.GeoIntel.getRequestId() !== token) return [];
      var features = json && Array.isArray(json.features) ? json.features : [];
      var items = features.map(function (feature) {
        var geometry = feature.geometry || {};
        var props = feature.attributes || {};
        return {
          lat: Number(geometry.y), lng: Number(geometry.x),
          name: props.NAMA_PASAR || props.nama_pasar || 'Pasar tanpa nama',
          kind: props.JENIS_PASAR || props.jenis_pasar || '',
          city: props.NAMA_KOTA || props.nama_kota || props.NAMA_KAB || props.nama_kab || '',
          province: props.NAMA_PROP || props.nama_prop || '',
          id: props.OBJECTID || props.objectid || ''
        };
      }).filter(function (item) {
        if (!Number.isFinite(item.lat) || !Number.isFinite(item.lng)) return false;
        item.distance = distanceMeters(coords.lat, coords.lng, item.lat, item.lng);
        return item.distance <= 5000;
      });
      nearbyMarkets = items.filter(function (item, i) {
        return items.findIndex(function (other) { return (item.id && other.id === item.id) || (other.lat === item.lat && other.lng === item.lng); }) === i;
      });
      marketDataCenter = key;
      activeMarketCount = nearbyMarkets.length;
      if (count) count.textContent = activeMarketCount + ' pasar Kemendag dalam radius 5 km.';
      if (list) list.innerHTML = activeMarketCount ? '<ul>' + nearbyMarkets.map(function (item) {
        return '<li>' + escapeHtml(item.name) + (item.city ? ' - ' + escapeHtml(item.city) : '') + '</li>';
      }).join('') + '</ul>' : '<span>Tidak ada pasar Kemendag yang tercatat di area ini.</span>';
      publishFoodInsight('pasar', activeMarketCount + ' pasar', 'Sebaran Pasar Kemendag - radius 5 km');
      return nearbyMarkets;
    }).catch(function (error) {
      if (window.GeoIntel && window.GeoIntel.getRequestId() === token) {
        if (count) count.textContent = 'Data pasar tidak dapat dimuat saat ini.';
        publishFoodInsight('pasar', 'Gagal dimuat', 'Sebaran Pasar Kemendag - radius 5 km');
      }
      throw error;
    });
  }

  function showMarketMarkers(button, map, coords) {
    var key = coords.lat.toFixed(5) + ',' + coords.lng.toFixed(5);
    if (marketCenter === key && marketLayer) map.addLayer(marketLayer);
    else {
      if (marketLayer && map.hasLayer(marketLayer)) map.removeLayer(marketLayer);
      marketLayer = window.L.layerGroup();
      nearbyMarkets.forEach(function (item) {
        var marker = window.L.circleMarker([item.lat, item.lng], { radius: 7, color: '#8a4f08', weight: 2, fillColor: '#f2a93b', fillOpacity: .95 });
        marker.bindPopup('<strong>' + escapeHtml(item.name) + '</strong>' + (item.kind ? '<br>' + escapeHtml(item.kind) : '') + (item.city || item.province ? '<br><small>' + escapeHtml([item.city, item.province].filter(Boolean).join(', ')) + '</small>' : '') + '<br><small>' + (item.distance / 1000).toFixed(1) + ' km - Sebaran Pasar Kemendag</small>');
        marketLayer.addLayer(marker);
      });
      marketLayer.addTo(map);
      marketCenter = key;
    }
    button.setAttribute('aria-pressed', 'true');
    button.textContent = 'Sembunyikan';
    var count = document.querySelector('[data-gi-markets-count]');
    if (count) count.textContent = activeMarketCount + ' pasar Kemendag dalam radius 5 km.';
  }

  function toggleMarkets(button) {
    var count = document.querySelector('[data-gi-markets-count]');
    var coords = window.GeoIntel && window.GeoIntel.getLocation ? window.GeoIntel.getLocation() : null;
    var map = window.map || window._map;
    if (button.getAttribute('aria-pressed') === 'true') {
      if (marketLayer && map && map.hasLayer(marketLayer)) map.removeLayer(marketLayer);
      marketCenter = '';
      button.setAttribute('aria-pressed', 'false');
      button.textContent = 'Tampilkan';
      return;
    }
    if (!coords || !window.L || !map) {
      if (count) count.textContent = 'Peta atau titik analisis belum tersedia.';
      return;
    }
    var key = coords.lat.toFixed(5) + ',' + coords.lng.toFixed(5);
    if (marketDataCenter === key) {
      showMarketMarkers(button, map, coords);
      return;
    }
    button.disabled = true;
    loadNearbyMarkets(coords, activeGeoToken).then(function () {
      if (window.GeoIntel && window.GeoIntel.getRequestId() === activeGeoToken) showMarketMarkers(button, map, coords);
    }).catch(function () {
      if (window.GeoIntel && window.GeoIntel.getRequestId() === activeGeoToken && count) count.textContent = 'Data pasar tidak dapat dimuat saat ini.';
    }).finally(function () { button.disabled = false; });
  }

  function distanceMeters(aLat, aLng, bLat, bLng) {
    var rad = Math.PI / 180;
    var dLat = (bLat - aLat) * rad;
    var dLng = (bLng - aLng) * rad;
    var a = Math.sin(dLat / 2) * Math.sin(dLat / 2) + Math.cos(aLat * rad) * Math.cos(bLat * rad) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
    return 6371000 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }

  function loadSppgDataset() {
    if (Array.isArray(sppgFeatures)) return Promise.resolve(sppgFeatures);
    if (sppgLoadPromise) return sppgLoadPromise;
    var url = new URL(SPPG_DATA, document.baseURI).toString();
    function readWithXhr() {
      return new Promise(function (resolve, reject) {
        var xhr = new XMLHttpRequest();
        xhr.open('GET', url, true);
        xhr.onload = function () {
          if ((xhr.status >= 200 && xhr.status < 300) || (xhr.status === 0 && xhr.responseText)) resolve(xhr.responseText);
          else reject(new Error('HTTP ' + xhr.status));
        };
        xhr.onerror = function () { reject(new Error('Dataset SPPG tidak dapat dibaca.')); };
        xhr.send();
      });
    }
    sppgLoadPromise = fetch(url, { cache: 'force-cache' }).then(function (response) {
      if (!response.ok) throw new Error('HTTP ' + response.status);
      return response.text();
    }).catch(readWithXhr).then(function (text) {
      var json = JSON.parse(text.charCodeAt(0) === 65279 ? text.slice(1) : text);
      sppgFeatures = json && Array.isArray(json.features) ? json.features : [];
      return sppgFeatures;
    }).catch(function (error) {
      sppgLoadPromise = null;
      throw error;
    });
    return sppgLoadPromise;
  }

  function loadNearbySppg(coords, token) {
    var count = document.querySelector('[data-gi-sppg-count]');
    var list = document.querySelector('[data-gi-sppg-list]');
    loadSppgDataset().then(function (features) {
      if (!window.GeoIntel || window.GeoIntel.getRequestId() !== token) return;
      nearbySppg = features.map(function (feature) {
        var props = feature.properties || {};
        var point = feature.geometry && feature.geometry.coordinates || [];
        return {
          lat: Number(point[1] != null ? point[1] : props.Latitude),
          lng: Number(point[0] != null ? point[0] : props.Longitude),
          name: props['Nama SPPG'] || props.name || props.nama || 'SPPG',
          code: props['Kode SPPG'] || '', province: props.Provinsi || '',
          city: props['Kab/Kota'] || '', district: props.Kecamata || props.Kecamatan || '',
          village: props.Kelurahan || '', address: props.Alamat || '',
          operational: props['Tanggal Operasional'] || ''
        };
      }).filter(function (item) {
        if (!Number.isFinite(item.lat) || !Number.isFinite(item.lng)) return false;
        item.distance = distanceMeters(coords.lat, coords.lng, item.lat, item.lng);
        return item.distance <= 5000;
      }).sort(function (a, b) { return a.distance - b.distance; });
      var key = coords.lat.toFixed(5) + ',' + coords.lng.toFixed(5);
      sppgCenter = key;
      if (count) count.textContent = nearbySppg.length + ' titik SPPG tercatat dalam radius 5 km.';
      if (list) list.innerHTML = nearbySppg.length ? '<ul>' + nearbySppg.map(function (item) {
        return '<li>' + escapeHtml(item.name) + ' - ' + (item.distance / 1000).toFixed(1) + ' km</li>';
      }).join('') + '</ul>' : '<span>Tidak ada titik SPPG dalam radius 5 km pada dataset ini.</span>';
      var nearest = nearbySppg[0];
      publishFoodInsight('sppg', nearbySppg.length + ' SPPG', nearest ? nearest.name + ' · ' + (nearest.distance / 1000).toFixed(1) + ' km terdekat' : 'Dataset Sebaran SPPG · radius 5 km');
    }).catch(function () {
      if (window.GeoIntel && window.GeoIntel.getRequestId() === token) {
        if (count) count.textContent = 'Data SPPG tidak dapat dimuat.';
        if (list) list.textContent = '';
        publishFoodInsight('sppg', 'Gagal dimuat', 'Dataset Sebaran SPPG · radius 5 km');
      }
    });
  }

  function toggleSppgMarkers(button) {
    var map = window.map || window._map;
    var count = document.querySelector('[data-gi-sppg-count]');
    if (button.getAttribute('aria-pressed') === 'true') {
      if (sppgLayer && map && map.hasLayer(sppgLayer)) map.removeLayer(sppgLayer);
      button.setAttribute('aria-pressed', 'false');
      button.textContent = 'Tampilkan';
      return;
    }
    if (!window.L || !map || !nearbySppg.length) {
      if (count && !nearbySppg.length) count.textContent = 'Tidak ada marker SPPG untuk ditampilkan di radius 5 km.';
      return;
    }
    if (sppgLayer && sppgCenter && sppgLayer._giCenter === sppgCenter) map.addLayer(sppgLayer);
    else {
      if (sppgLayer && map.hasLayer(sppgLayer)) map.removeLayer(sppgLayer);
      sppgLayer = window.L.layerGroup();
      nearbySppg.forEach(function (item) {
        var marker = window.L.circleMarker([item.lat, item.lng], { radius: 7, color: '#5b21b6', weight: 2, fillColor: '#8b5cf6', fillOpacity: .95 });
        marker.bindPopup('<strong>' + escapeHtml(item.name) + '</strong>' +
          (item.code ? '<br>Kode: ' + escapeHtml(item.code) : '') +
          (item.city || item.province ? '<br>' + escapeHtml([item.city, item.province].filter(Boolean).join(', ')) : '') +
          (item.district || item.village ? '<br>' + escapeHtml([item.district, item.village].filter(Boolean).join(', ')) : '') +
          (item.address ? '<br><small>' + escapeHtml(item.address) + '</small>' : '') +
          '<br><small>' + (item.distance / 1000).toFixed(1) + ' km · Dataset Sebaran SPPG</small>');
        sppgLayer.addLayer(marker);
      });
      sppgLayer._giCenter = sppgCenter;
      sppgLayer.addTo(map);
    }
    button.setAttribute('aria-pressed', 'true');
    button.textContent = 'Sembunyikan';
  }

  function loadFsva(coords, token) {
    var host = document.querySelector('[data-gi-fsva-content]');
    if (!host) return;
    var latSpan = 0.02;
    var lngSpan = latSpan / Math.max(0.1, Math.cos(coords.lat * Math.PI / 180));
    var params = new URLSearchParams({
      service: 'WMS', version: '1.1.1', request: 'GetFeatureInfo',
      layers: 'palapa:FSVA_2025', query_layers: 'palapa:FSVA_2025',
      info_format: 'application/json', srs: 'EPSG:4326',
      bbox: [coords.lng - lngSpan, coords.lat - latSpan, coords.lng + lngSpan, coords.lat + latSpan].join(','),
      width: '101', height: '101', x: '50', y: '50', feature_count: '1'
    });
    fetchJson(FSVA_WMS + '?' + params.toString(), 18000).then(function (json) {
      if (!window.GeoIntel || window.GeoIntel.getRequestId() !== token) return;
      var feature = json && json.features && json.features[0];
      var props = feature && (feature.properties || feature.attributes);
      if (!props) {
        host.innerHTML = '<p class="gi-muted">Data FSVA tidak tersedia untuk titik ini.</p>';
        publishFoodInsight('fsva', 'Tidak tersedia', 'FSVA 2025 untuk wilayah titik ini');
        return;
      }
      publishFoodInsight('fsva', props.RANK ? 'Peringkat #' + props.RANK : 'Data tersedia', [props.WADMKK, props.WADMPR].filter(Boolean).join(' · ') || 'FSVA 2025 · Badan Pangan Nasional');
      var indicators = [
        ['Penduduk miskin', 'NCPR', 'P_NCPR', '%'], ['Ketersediaan energi', 'ENERGI', 'P_ENERG', '%'],
        ['Protein hewani', 'PROHE', 'P_PROHE', '%'], ['Konsumsi beras', 'CBPD', 'P_CBPD', '%'],
        ['Kemiskinan', 'MISKIN', 'P_MISKIN', '%'], ['Harga & ketersediaan pangan', 'CVHARGA', 'P_CVHARGA', ''],
        ['Pelayanan air minum', 'POU', 'P_POU', '%'], ['Rasio lahan sawah', 'RLSP', 'P_RLSP', '%'],
        ['Tanaman pangan', 'TNPAIR', 'P_TNPAIR', '%'], ['Indeks ketahanan pangan', 'AMANPANGN', 'P_AMANPANG', '%'],
        ['Pencemaran habitat', 'PPH', 'P_PPH', '%'], ['Prevalensi stunting', 'STUNTING', 'P_STUNTING', '%']
      ];
      function risk(rank) {
        if (rank == null || rank === '') return 'Peringkat tidak tersedia';
        var value = Number(rank);
        if (!Number.isFinite(value)) return 'Peringkat tidak tersedia';
        if (value <= 2) return 'Sangat rentan';
        if (value <= 4) return 'Rentan';
        return 'Aman';
      }
      var rows = indicators.filter(function (item) { return props[item[1]] != null && props[item[1]] !== ''; }).map(function (item) {
        var value = Number(props[item[1]]);
        var formatted = Number.isFinite(value) ? value.toLocaleString('id-ID', { maximumFractionDigits: 1 }) : props[item[1]];
        return '<div class="gi-fsva-row"><span>' + escapeHtml(item[0]) + '</span><strong>' + escapeHtml(formatted + item[3]) + '<small>' + escapeHtml(risk(props[item[2]])) + '</small></strong></div>';
      }).join('');
      host.innerHTML = '<div class="gi-fsva-region"><div class="gi-fsva-place"><strong>' + escapeHtml(props.WADMKK || 'Wilayah tidak diketahui') + '</strong><span>' + escapeHtml(props.WADMPR || '') + '</span></div>' +
        (props.RANK ? '<div class="gi-fsva-rank"><strong>#' + escapeHtml(props.RANK) + '</strong><span>Peringkat nasional dari 514</span></div>' : '') + '</div>' +
        (rows ? '<div class="gi-fsva-indicators">' + rows + '</div>' : '<p class="gi-muted">Indikator FSVA tidak tersedia.</p>') +
        '<p class="gi-fsva-source">Sumber: FSVA 2025 · Badan Pangan Nasional. Peringkat indikator lebih kecil menunjukkan kerentanan lebih tinggi.</p>';
    }).catch(function () {
      if (window.GeoIntel && window.GeoIntel.getRequestId() === token) {
        host.innerHTML = '<p class="gi-muted">Data FSVA gagal dimuat. Coba buka layer FSVA dari peta.</p>';
        publishFoodInsight('fsva', 'Gagal dimuat', 'FSVA 2025 · Badan Pangan Nasional');
      }
    });
  }

  function loadFoodSecurity(coords, token) {
    if (!coords) return;
    var key = coords.lat.toFixed(5) + ',' + coords.lng.toFixed(5);
    if (foodSecurityCenter === key && foodSecurityToken === token) return;
    foodSecurityCenter = key;
    foodSecurityToken = token;
    activeGeoToken = token;
    var map = window.map || window._map;
    if (marketLayer && map && map.hasLayer(marketLayer)) map.removeLayer(marketLayer);
    if (sppgLayer && map && map.hasLayer(sppgLayer)) map.removeLayer(sppgLayer);
    marketLayer = null;
    marketCenter = '';
    activeMarketCount = 0;
    nearbyMarkets = [];
    marketDataCenter = '';
    sppgLayer = null;
    sppgCenter = '';
    nearbySppg = [];
    var marketButton = document.querySelector('[data-gi-markets-toggle]');
    if (marketButton) { marketButton.setAttribute('aria-pressed', 'false'); marketButton.textContent = 'Tampilkan'; }
    var marketCount = document.querySelector('[data-gi-markets-count]');
    if (marketCount) marketCount.textContent = 'Memuat data pasar (radius 5 km).';
    var marketList = document.querySelector('[data-gi-markets-list]');
    if (marketList) marketList.textContent = '';
    var sppgButton = document.querySelector('[data-gi-sppg-toggle]');
    if (sppgButton) { sppgButton.setAttribute('aria-pressed', 'false'); sppgButton.textContent = 'Tampilkan'; }
    var sppgCount = document.querySelector('[data-gi-sppg-count]');
    if (sppgCount) sppgCount.textContent = 'Memuat data titik SPPG...';
    var sppgList = document.querySelector('[data-gi-sppg-list]');
    if (sppgList) sppgList.textContent = '';
    var fsvaHost = document.querySelector('[data-gi-fsva-content]');
    if (fsvaHost) fsvaHost.innerHTML = '<p class="gi-muted">Mengambil data wilayah...</p>';
    publishFoodInsight('pasar', 'Memuat...', 'Sebaran Pasar Kemendag - radius 5 km');
    publishFoodInsight('sppg', 'Memuat...', 'Dataset Sebaran SPPG - radius 5 km');
    publishFoodInsight('fsva', 'Memuat...', 'FSVA 2025 - Badan Pangan Nasional');
    loadNearbyMarkets(coords, token).catch(function () {});
    loadNearbySppg(coords, token);
    loadFsva(coords, token);
  }

  window.GeoIntelFoodPrices = {
    loadFoodSecurity: loadFoodSecurity,
    load: function (address, token) {
      window.GeoIntelFoodPricesAddress = address || {};
      activeGeoToken = token;
      var panel = document.getElementById('gi-panel-pertanian');
      if (!panel) return;
      var coords = window.GeoIntel && window.GeoIntel.getLocation ? window.GeoIntel.getLocation() : null;
      loadFoodSecurity(coords, token);
      populateProvinceSelect(panel.querySelector('[data-gi-food-province]'), address, true);
      loadPrices(address || {}, token);
    }
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true });
  else init();
})();
