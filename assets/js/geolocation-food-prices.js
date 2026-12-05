/* Harga pangan PIHPS Bank Indonesia dan SP2KP Kemendag untuk tab GeoLocation. */
(function () {
  'use strict';

  var BI_BASE = 'https://www.bi.go.id/hargapangan/WebSite/TabelHarga/GetGridDataKomoditas';
  var BI_CATALOG = 'assets/data/bi-hargapangan-commodities.json';
  var BI_PROXY = 'https://kta-cors-proxy.ms-ruang-imajinasi.workers.dev/?url=';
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

  function latestBiPrice(rows, province) {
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
    if (biMeta) biMeta.textContent = (province ? province.name : 'Indonesia') + ' · PIHPS · harga terbaru yang tersedia per komoditas.';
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
    var endDate = new Date();
    var startDate = new Date(endDate.getTime() - 6 * 86400000);
    function iso(date) { return date.getFullYear() + '-' + String(date.getMonth() + 1).padStart(2, '0') + '-' + String(date.getDate()).padStart(2, '0'); }
    var startText = iso(startDate), endText = iso(endDate);
    var kemendagDate = iso(new Date(endDate.getTime() - 86400000));
    var token = ++sequence;
    var cacheKey = [requestToken, provinceParam, endText].join('|');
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
              var latest = latestBiPrice(json && json.data, chosen);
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
      if (event.target.matches('[data-gi-food-province]')) loadPrices(window.GeoIntelFoodPricesAddress || {}, activeGeoToken);
    });
    panel.addEventListener('input', function (event) {
      if (!event.target.matches('[data-gi-food-search]')) return;
      renderTable(panel.querySelector('[data-gi-food-bi-table]'), cache.biRows, 'PIHPS tidak mengembalikan data untuk provinsi ini.');
      renderTable(panel.querySelector('[data-gi-food-kemendag-table]'), cache.kemendagRows, 'SP2KP tidak mengembalikan data untuk provinsi ini.');
    });
  }

  window.GeoIntelFoodPrices = {
    load: function (address, token) {
      window.GeoIntelFoodPricesAddress = address || {};
      activeGeoToken = token;
      var panel = document.getElementById('gi-panel-pertanian');
      if (!panel) return;
    populateProvinceSelect(panel.querySelector('[data-gi-food-province]'), address, true);
      loadPrices(address || {}, token);
    }
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true });
  else init();
})();
