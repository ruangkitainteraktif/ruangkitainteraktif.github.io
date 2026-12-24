(function () {
  'use strict';

  var BASE = 'https://sig.bps.go.id';
  var PROXY = 'https://kta-cors-proxy.ms-ruang-imajinasi.workers.dev/?url=';
  var URLS = {
    national: BASE + '/api/inflasi/tren?tahun=2026&jumlah_tahun=1&kode=9999',
    trend: BASE + '/api/inflasi/tren?tahun=2026&jumlah_tahun=1',
    capitals: BASE + '/api/v1/peta-inflasi/titik-ibukota',
    boundaries: BASE + '/api/v1/peta-inflasi/batas-kabupaten',
    month: BASE + '/api/inflasi?bulan=11&tahun=2026'
  };
  var cache = null;
  var map = null;
  var geoLayer = null;
  var capitalLayer = null;
  var chart = null;
  var loaded = false;
  var $ = function (id) { return document.getElementById(id); };
  var esc = function (v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]; }); };

  function status(message, error) {
    var el = $('inflasi-status');
    if (!el) return;
    el.textContent = message;
    el.classList.toggle('is-error', !!error);
    el.classList.toggle('is-busy', !error && /memuat|menyiapkan/i.test(message));
  }
  function fetchJson(url) {
    var target = PROXY + encodeURIComponent(url);
    return fetch(target, { headers: { Accept: 'application/json' }, cache: 'no-store' }).then(function (res) {
      return res.text().then(function (text) {
        var body;
        try { body = JSON.parse(text); } catch (_) { body = null; }
        if (!res.ok) {
          var message = body && (body.detail || body.message || body.error);
          throw new Error('HTTP ' + res.status + (message ? ': ' + message : ''));
        }
        if (!body) throw new Error('Jawaban data tidak dapat dibaca.');
        return body;
      });
    });
  }
  function findArrays(value, out, depth) {
    out = out || [];
    if (!value || depth > 7) return out;
    if (Array.isArray(value)) {
      if (value.length && value.some(function (x) { return x && typeof x === 'object' && !Array.isArray(x); })) out.push(value);
      value.forEach(function (x) { if (x && typeof x === 'object') findArrays(x, out, depth + 1); });
    } else if (typeof value === 'object') Object.keys(value).forEach(function (k) { if (value[k] && typeof value[k] === 'object') findArrays(value[k], out, depth + 1); });
    return out;
  }
  function getRows(value) {
    var arrays = findArrays(value, [], 0).sort(function (a, b) { return b.length - a.length; });
    return arrays[0] || [];
  }
  function pick(obj, tests) {
    var keys = Object.keys(obj || {});
    for (var i = 0; i < tests.length; i++) {
      var key = keys.find(function (k) { return tests[i].test(k); });
      if (key != null && obj[key] != null && obj[key] !== '') return obj[key];
    }
    return null;
  }
  function num(value) {
    if (typeof value === 'number') return isFinite(value) ? value : null;
    if (typeof value !== 'string') return null;
    var cleaned = value.trim().replace('%', '').replace(/\s/g, '');
    if (!cleaned) return null;
    if (cleaned.indexOf(',') >= 0 && cleaned.indexOf('.') >= 0) cleaned = cleaned.replace(/\./g, '').replace(',', '.');
    else if (cleaned.indexOf(',') >= 0) cleaned = cleaned.replace(',', '.');
    var n = Number(cleaned);
    return isFinite(n) ? n : null;
  }
  function normalizeRows(json, fallbackLabel) {
    return getRows(json).map(function (row, i) {
      var name = pick(row, [/nama/i, /wilayah/i, /kabupaten/i, /kota/i, /provinsi/i, /daerah/i, /^label$/i, /^name$/i]);
      var value = pick(row, [/inflasi/i, /persen/i, /nilai/i, /angka/i, /value/i, /yoy/i, /m.?to.?m/i]);
      var month = pick(row, [/bulan/i, /periode/i, /month/i]);
      var year = pick(row, [/tahun/i, /year/i]);
      if (value == null) {
        var numericKey = Object.keys(row).find(function (k) { return num(row[k]) != null; });
        if (numericKey) value = row[numericKey];
      }
      var parsed = num(value);
      if (parsed == null) return null;
      var timeLabel = [month, year].filter(Boolean).join(' ');
      return { name: String(name || (fallbackLabel === 'Indonesia' && timeLabel ? timeLabel : fallbackLabel) || ('Data ' + (i + 1))), value: parsed, month: month, year: year, raw: row };
    }).filter(Boolean);
  }
  function allFeatures(json) {
    if (json && json.type === 'FeatureCollection' && Array.isArray(json.features)) return json.features;
    if (json && json.data && json.data.type === 'FeatureCollection') return json.data.features || [];
    var rows = getRows(json);
    return rows.filter(function (row) { return row && row.type === 'Feature' && row.geometry; });
  }
  function geoJson(json) {
    if (json && json.type === 'FeatureCollection') return json;
    if (json && json.data && json.data.type === 'FeatureCollection') return json.data;
    var features = allFeatures(json);
    return features.length ? { type: 'FeatureCollection', features: features } : null;
  }
  function nameOf(properties) { return pick(properties, [/kabupaten/i, /nama/i, /wilayah/i, /kota/i, /provinsi/i, /^name$/i]) || 'Wilayah'; }
  function metricOf(properties) {
    var v = pick(properties, [/inflasi/i, /persen/i, /nilai/i, /angka/i, /value/i, /yoy/i, /m.?to.?m/i]);
    return num(v);
  }
  function buildRegionOptions(rows) {
    var select = $('inflasi-region');
    if (!select) return;
    var names = rows.map(function (r) { return r.name; }).filter(function (n) { return n && n !== 'Indonesia'; });
    var seen = Object.create(null);
    names.sort(function (a, b) { return a.localeCompare(b, 'id'); }).forEach(function (name, i) {
      if (seen[name.toLowerCase()]) return;
      seen[name.toLowerCase()] = true;
      select.add(new Option(name, String(i + 1)));
    });
  }
  function format(value) { return Number(value).toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + '%'; }
  function selectedRows() {
    if (!cache) return [];
    var mode = $('inflasi-mode').value;
    var rows = mode === 'tren' ? normalizeRows(cache.national || cache.trend, 'Indonesia') : normalizeRows(cache.month || cache.trend, 'Wilayah');
    var selected = $('inflasi-region').value;
    if (mode === 'wilayah' && selected !== '9999') {
      var name = $('inflasi-region').selectedOptions[0] && $('inflasi-region').selectedOptions[0].textContent;
      var match = rows.find(function (r) { return r.name.toLowerCase() === String(name).toLowerCase(); });
      return match ? [match] : rows.slice(0, 1);
    }
    return rows;
  }
  function renderSummary(rows) {
    var box = $('inflasi-summary');
    if (!box) return;
    if (!rows.length) {
      box.innerHTML = '<strong>Data belum tersedia</strong><span>Respons BPS belum memuat angka yang dapat ditampilkan. Coba muat ulang beberapa saat lagi.</span>';
      return;
    }
    var sorted = rows.slice().sort(function (a, b) { return b.value - a.value; });
    var lead = rows.length === 1 ? rows[0].name + ': ' + format(rows[0].value) : 'Rentang ' + format(sorted[sorted.length - 1].value) + ' sampai ' + format(sorted[0].value);
    box.innerHTML = '<strong>' + esc(lead) + '</strong><span>' + (rows.length > 1 ? esc(sorted[0].name) + ' tertinggi dari ' + rows.length.toLocaleString('id-ID') + ' wilayah yang tersedia.' : 'Angka ditampilkan seperti yang diterbitkan BPS.') + '</span>';
  }
  function renderChart(rows) {
    var canvas = $('inflasi-chart');
    if (!canvas || !window.Chart || !rows.length) return;
    if (chart) chart.destroy();
    var ordered = rows.slice().sort(function (a, b) { return a.value - b.value; }).slice(0, 20);
    chart = new Chart(canvas.getContext('2d'), {
      type: $('inflasi-mode').value === 'tren' ? 'line' : 'bar',
      data: { labels: ordered.map(function (r) { return r.name; }), datasets: [{ label: 'Inflasi (%)', data: ordered.map(function (r) { return r.value; }), backgroundColor: ordered.map(function (r) { return r.value < 0 ? '#0f766e' : '#f97316'; }), borderColor: '#ea580c', borderWidth: 1.5, fill: false, tension: 0.25 }] },
      options: { responsive: true, maintainAspectRatio: false, indexAxis: $('inflasi-mode').value === 'wilayah' ? 'y' : 'x', plugins: { legend: { display: false }, tooltip: { callbacks: { label: function (ctx) { return ' ' + format(ctx.parsed.x != null ? ctx.parsed.x : ctx.parsed.y); } } } }, scales: { x: { ticks: { maxRotation: 0, autoSkip: true }, title: { display: true, text: $('inflasi-mode').value === 'wilayah' ? 'Inflasi (%)' : 'Periode' } } } }
    });
  }
  function renderMap(rows) {
    var wrap = $('inflasi-map-wrap');
    if (!$('inflasi-show-map').checked) {
      wrap.hidden = true;
      if (map && geoLayer && map.hasLayer(geoLayer)) map.removeLayer(geoLayer);
      if (map && capitalLayer && map.hasLayer(capitalLayer)) map.removeLayer(capitalLayer);
      return;
    }
    wrap.hidden = false;
    if (!window.L || !window.map || !cache) return;
    if (!map) map = window.map;
    if (geoLayer && map.hasLayer(geoLayer)) map.removeLayer(geoLayer);
    var geo = geoJson(cache.boundaries);
    if (!geo) { $('inflasi-map-note').textContent = 'Batas wilayah belum tersedia dari BPS; grafik dan pilihan wilayah tetap dapat digunakan.'; return; }
    var regionKey = function (value) { return String(value || '').toLowerCase().replace(/^(kabupaten|kota|kab\.?|kab\s+)/, '').replace(/[^a-z0-9]/g, ''); };
    var byName = Object.create(null);
    rows.forEach(function (r) { byName[regionKey(r.name)] = r.value; });
    geoLayer = L.geoJSON(geo, {
      style: function (feature) {
        var name = regionKey(nameOf(feature.properties || {}));
        var val = byName[name];
        var fill = val == null ? '#94a3b8' : val < 0 ? '#0f766e' : val < 2 ? '#fbbf24' : val < 4 ? '#f97316' : '#b91c1c';
        return { color: '#fff', weight: 0.7, fillColor: fill, fillOpacity: 0.72 };
      },
      onEachFeature: function (feature, layer) {
        var name = nameOf(feature.properties || {});
        var val = metricOf(feature.properties || {});
        layer.bindPopup('<b>' + esc(name) + '</b><br>' + (val == null ? 'Pilih nama wilayah untuk melihat angka inflasi.' : 'Inflasi: ' + format(val)));
      }
    }).addTo(map);
    if (geoLayer.getBounds().isValid()) map.fitBounds(geoLayer.getBounds(), { padding: [18, 18], maxZoom: 8 });
    if (capitalLayer && map.hasLayer(capitalLayer)) map.removeLayer(capitalLayer);
    var points = geoJson(cache.capitals);
    if (points) capitalLayer = L.geoJSON(points, { pointToLayer: function (feature, latlng) { return L.circleMarker(latlng, { radius: 4, color: '#1d4ed8', weight: 1.5, fillColor: '#fff', fillOpacity: 0.95 }); }, onEachFeature: function (feature, layer) { layer.bindTooltip(esc(nameOf(feature.properties || {}))); } }).addTo(map);
    $('inflasi-map-note').textContent = 'Klik area pada peta utama untuk melihat rincian. Wilayah abu-abu berarti angkanya belum tersedia untuk dipasangkan.';
  }
  function render() {
    if (!cache) return;
    var rows = selectedRows();
    renderSummary(rows);
    renderChart(rows);
    renderMap(rows);
  }
  function load(force) {
    if (loaded && !force) { render(); return Promise.resolve(); }
    if (!force) {
      try {
        var saved = JSON.parse(localStorage.getItem('geotools-inflasi-cache-v1') || 'null');
        if (saved && Date.now() - saved.savedAt < 6 * 60 * 60 * 1000 && saved.data) {
          cache = saved.data;
          loaded = true;
          buildRegionOptions(normalizeRows(cache.month, 'Wilayah'));
          status('Data tersimpan dari pemuatan sebelumnya.');
          render();
          return Promise.resolve();
        }
      } catch (_) {}
    }
    status('Memuat data inflasi dari BPS…');
    $('inflasi-reload').disabled = true;
    return Promise.all(Object.keys(URLS).map(function (key) { return fetchJson(URLS[key]).then(function (json) { return [key, json, null]; }).catch(function (error) { return [key, null, error]; }); })).then(function (pairs) {
      cache = {};
      var failures = [];
      var names = { national: 'Tren Indonesia', trend: 'Tren wilayah', capitals: 'Titik ibu kota', boundaries: 'Batas kabupaten/kota', month: 'Data bulanan' };
      var errorBox = $('inflasi-errors');
      var errorList = $('inflasi-errors-list');
      errorList.replaceChildren();
      pairs.forEach(function (pair) {
        cache[pair[0]] = pair[1];
        if (pair[2]) {
          failures.push(pair[2].message);
          var item = document.createElement('li');
          item.textContent = names[pair[0]] + ': ' + pair[2].message;
          errorList.appendChild(item);
        }
      });
      errorBox.hidden = !failures.length;
      loaded = true;
      try { localStorage.setItem('geotools-inflasi-cache-v1', JSON.stringify({ savedAt: Date.now(), data: cache })); } catch (_) {}
      var regions = normalizeRows(cache.month || cache.trend, 'Wilayah');
      buildRegionOptions(regions);
      status(failures.length ? 'Sebagian data berhasil dimuat. ' + failures.length + ' sumber gagal; buka “Rincian koneksi data” untuk melihat alasannya.' : 'Data BPS berhasil dimuat.');
      render();
    }).catch(function (error) {
      status('Data belum berhasil dimuat: ' + error.message, true);
      $('inflasi-summary').innerHTML = '<strong>Belum bisa mengambil data</strong><span>Periksa koneksi, lalu pilih “Muat ulang data”. Jika muncul HTTP 429, batas permintaan harian pada layanan perantara sudah tercapai.</span>';
    }).finally(function () { $('inflasi-reload').disabled = false; });
  }
  function init() {
    var card = $('geotools-inflasi-card');
    if (!card) return;
    card.addEventListener('toggle', function () { if (card.open && !loaded) load(false); });
    $('inflasi-mode').addEventListener('change', function () { $('inflasi-region').disabled = this.value === 'tren'; if (cache) render(); });
    $('inflasi-region').addEventListener('change', function () { if (cache) render(); });
    $('inflasi-show-map').addEventListener('change', function () { if (cache) renderMap(selectedRows()); });
    $('inflasi-reload').addEventListener('click', function () { loaded = false; load(true); });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
}());
