/* SIHKA water resources dashboard for GeoFarm. */
(function () {
  'use strict';

  var BASE = 'https://sihka.dev-tunnels.id';
  var ENDPOINTS = {
    tma: BASE + '/api/v1/tma_last',
    rainfall: BASE + '/api/v1/rainfall',
    telemetry: BASE + '/api/v1s/telemetry-list',
    waterQualityCount: BASE + '/api/v1s/count/water-quality',
    posCount: BASE + '/api/v1s/count/pos',
    positions: BASE + '/api/v1s/pos-list'
  };
  var state = { loaded: false, loading: false, results: {}, layer: null, query: '', source: '', type: '', area: '', page: 1, filtersReady: false };
  var PAGE_SIZE = 50;
  var aliases = {
    name: ['nama_pos', 'nama', 'name', 'pos_name', 'station_name', 'nama_lokasi', 'lokasi', 'site_name'],
    type: ['jenis_pos', 'tipe_pos', 'jenis', 'type', 'kategori', 'sensor_type', 'parameter'],
    area: ['kabupaten', 'kab_kota', 'kota', 'kab', 'provinsi', 'wilayah', 'das'],
    time: ['waktu', 'timestamp', 'recorded_at', 'created_at', 'updated_at', 'tanggal', 'date', 'time', 'last_update'],
    lat: ['latitude_pos', 'lat_pos', 'latitude_coordinate', 'lat_coordinate', 'coordinate_lat', 'latitude', 'lat', 'lintang_pos', 'lintang', 'latitude_decimal', 'lat_decimal', 'latitude_dd', 'lat_dd', 'lat_dec', 'gps_latitude', 'koord_lat', 'y'],
    lng: ['longitude_pos', 'long_pos', 'longitude_coordinate', 'long_coordinate', 'coordinate_lon', 'longitude', 'long', 'lng', 'lon', 'bujur_pos', 'bujur', 'longitude_decimal', 'long_decimal', 'longitude_dd', 'lon_dd', 'lon_dec', 'gps_longitude', 'koord_lon', 'x'],
    value: ['tma', 'tinggi_muka_air', 'tinggi_air', 'water_level', 'rainfall', 'curah_hujan', 'hujan', 'rain', 'nilai', 'value', 'current_value']
  };

  function el(id) { return document.getElementById(id); }
  function norm(value) { return String(value == null ? '' : value).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, ''); }
  function text(value) {
    if (value == null || value === '') return '—';
    if (typeof value === 'object') return Array.isArray(value) ? value.join(', ') : '';
    return String(value);
  }
  function format(value) {
    var n = Number(value);
    return value !== '' && value != null && Number.isFinite(n) ? n.toLocaleString('id-ID', { maximumFractionDigits: 2 }) : text(value);
  }
  function pick(object, names) {
    if (!object || typeof object !== 'object') return null;
    var keys = Object.keys(object);
    for (var n = 0; n < names.length; n++) {
      var wanted = norm(names[n]);
      for (var i = 0; i < keys.length; i++) if (norm(keys[i]) === wanted && object[keys[i]] != null && object[keys[i]] !== '') return object[keys[i]];
    }
    return null;
  }
  function records(payload, depth) {
    function normalizeRecord(item) {
      if (!item || typeof item !== 'object') return null;
      if (item.properties && typeof item.properties === 'object') {
        var props = Object.assign({}, item.properties);
        if (item.geometry) props.geometry = item.geometry;
        return props;
      }
      return item;
    }
    if (Array.isArray(payload)) return payload.map(normalizeRecord).filter(Boolean);
    if (!payload || typeof payload !== 'object' || depth > 5) return [];
    var keys = ['data', 'items', 'results', 'records', 'list', 'rows', 'features', 'pos', 'pos_list', 'stations', 'telemetry', 'latest', 'last', 'last_data', 'tma_last', 'rainfall', 'result'];
    for (var i = 0; i < keys.length; i++) {
      var child = pick(payload, [keys[i]]);
      if (Array.isArray(child)) return child.map(normalizeRecord).filter(Boolean);
      if (child && typeof child === 'object') {
        var nested = records(child, depth + 1);
        if (nested.length) return nested;
      }
    }
    if (pick(payload, ['message', 'status', 'error']) != null) return [];
    return [normalizeRecord(payload)];
  }
  function findCount(payload, depth) {
    if (typeof payload === 'number' || (typeof payload === 'string' && /^\d+$/.test(payload.trim()))) return Number(payload);
    if (!payload || typeof payload !== 'object' || depth > 4) return null;
    var direct = pick(payload, ['count', 'total', 'jumlah', 'total_count', 'total_data', 'count_water_quality', 'total_water_quality', 'count_pos']);
    if (direct != null && Number.isFinite(Number(direct))) return Number(direct);
    var children = ['data', 'result', 'meta'];
    for (var i = 0; i < children.length; i++) {
      var nested = pick(payload, [children[i]]);
      if (nested != null) { var result = findCount(nested, depth + 1); if (result != null) return result; }
    }
    return null;
  }
  function fetchJson(url) {
    var controller = new AbortController();
    var timer = setTimeout(function () { controller.abort(); }, 18000);
    return fetch(url, { signal: controller.signal, headers: { Accept: 'application/json' } }).then(function (response) {
      if (!response.ok) throw new Error('HTTP ' + response.status);
      return response.json();
    }).finally(function () { clearTimeout(timer); });
  }
  function element(tag, className, content) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (content != null) node.textContent = content;
    return node;
  }
  function status(message, kind) {
    var node = el('geofarm-sda-status');
    if (!node) return;
    node.textContent = message;
    node.className = 'gf-sda-status' + (kind ? ' is-' + kind : '');
    var dot = document.querySelector('#geofarm-sda-card .gf-sda-live-dot');
    if (dot) dot.classList.toggle('is-live', kind === 'ok');
  }
  function requestAll() {
    if (state.loading) return;
    state.loading = true;
    var button = el('geofarm-sda-refresh');
    button.disabled = true;
    button.textContent = 'Memuat…';
    status('Mengambil data dari SIHKA…', 'busy');
    Promise.all(Object.keys(ENDPOINTS).map(function (key) {
      return fetchJson(ENDPOINTS[key]).then(function (data) { return { key: key, data: data }; }, function (error) { return { key: key, error: error }; });
    })).then(function (items) {
      items.forEach(function (item) { state.results[item.key] = item; });
      state.loaded = true;
      state.filtersReady = false;
      render();
      var failures = items.filter(function (item) { return item.error; }).length;
      status(failures ? failures + ' dari ' + items.length + ' sumber belum dapat dimuat. Periksa koneksi, ketersediaan API, atau izin CORS.' : 'Semua sumber berhasil diperbarui.', failures ? 'warn' : 'ok');
      el('geofarm-sda-updated').textContent = 'Diperbarui ' + new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
    }).finally(function () {
      state.loading = false;
      button.disabled = false;
      button.textContent = 'Perbarui';
    });
  }
  function resultRecords(key) {
    var result = state.results[key];
    return result && !result.error ? records(result.data, 0) : [];
  }
  function renderMetrics() {
    var host = el('geofarm-sda-metrics');
    host.replaceChildren();
    var items = [
      { key: 'posCount', label: 'Pos hidrologi', fallback: state.results.positions && !state.results.positions.error ? resultRecords('positions').length : null, suffix: 'pos' },
      { key: 'telemetry', label: 'Perangkat telemetri', fallback: state.results.telemetry && !state.results.telemetry.error ? resultRecords('telemetry').length : null, suffix: 'perangkat' },
      { key: 'waterQualityCount', label: 'Pos kualitas air', fallback: null, suffix: 'pos' }
    ];
    items.forEach(function (item) {
      var result = state.results[item.key];
      var count = result && !result.error ? findCount(result.data, 0) : null;
      if (count == null && item.fallback != null) count = item.fallback;
      var card = element('div', 'gf-sda-metric');
      card.append(element('span', 'gf-sda-metric-label', item.label), element('strong', 'gf-sda-metric-value', count == null ? (result && result.error ? '—' : item.fallback == null ? '—' : format(item.fallback)) : format(count)), element('small', 'gf-sda-metric-unit', item.suffix));
      host.appendChild(card);
    });
  }
  function measurementValue(record, kind) {
    var keys = kind === 'tma' ? ['tma', 'tinggi_muka_air', 'tinggi_air', 'water_level', 'level', 'nilai', 'value', 'current_value'] : ['curah_hujan', 'rainfall', 'rain', 'hujan', 'rr', 'nilai', 'value', 'current_value'];
    var value = pick(record, keys);
    if (value != null) return value;
    var key = Object.keys(record || {}).find(function (name) { return typeof record[name] === 'number' && !/id|lat|lon|long/i.test(name); });
    return key ? record[key] : null;
  }
  function newest(rows) {
    return rows.slice().sort(function (a, b) {
      var ta = Date.parse(pick(a, aliases.time) || '') || 0;
      var tb = Date.parse(pick(b, aliases.time) || '') || 0;
      return tb - ta;
    })[0] || null;
  }
  function measurementCard(kind, record) {
    var label = kind === 'tma' ? 'Tinggi muka air' : 'Curah hujan';
    var card = element('article', 'gf-sda-observation');
    card.appendChild(element('span', 'gf-sda-observation-label', label));
    if (!record) {
      card.append(element('strong', 'gf-sda-observation-value', 'Belum tersedia'), element('small', 'gf-sda-observation-meta', state.results[kind] && state.results[kind].error ? 'Sumber tidak dapat dihubungi' : 'Belum ada rekaman'));
      return card;
    }
    var value = measurementValue(record, kind);
    var unit = pick(record, ['satuan', 'unit', 'units']) || (kind === 'tma' ? 'm' : 'mm');
    var title = pick(record, aliases.name) || pick(record, ['nama_sungai', 'nama_das', 'station', 'lokasi']) || 'Pengukuran terbaru';
    var time = pick(record, aliases.time);
    card.append(element('strong', 'gf-sda-observation-value', value == null ? 'Data tersedia' : format(value) + ' ' + unit), element('small', 'gf-sda-observation-meta', text(title) + (time ? ' · ' + text(time) : '')));
    return card;
  }
  function renderMeasurements() {
    var tma = newest(resultRecords('tma'));
    var rain = newest(resultRecords('rainfall'));
    var summary = el('geofarm-sda-observations');
    var list = el('geofarm-sda-observation-list');
    summary.replaceChildren(measurementCard('tma', tma), measurementCard('rainfall', rain));
    list.replaceChildren();
    [['tma', resultRecords('tma')], ['rainfall', resultRecords('rainfall')]].forEach(function (group) {
      var heading = element('h5', 'gf-sda-group-title', group[0] === 'tma' ? 'Tinggi muka air' : 'Curah hujan');
      list.appendChild(heading);
      if (!group[1].length) {
        list.appendChild(element('p', 'gf-sda-empty', state.results[group[0]] && state.results[group[0]].error ? 'Data tidak dapat dimuat dari SIHKA.' : 'Belum ada data pengukuran.'));
        return;
      }
      group[1].slice(0, 30).forEach(function (row) {
        var title = pick(row, aliases.name) || pick(row, ['nama_sungai', 'nama_das', 'station', 'lokasi']) || 'Pos pengamatan';
        var value = measurementValue(row, group[0]);
        var unit = pick(row, ['satuan', 'unit', 'units']) || (group[0] === 'tma' ? 'm' : 'mm');
        var meta = [pick(row, aliases.area), pick(row, aliases.time)].filter(Boolean).map(text).join(' · ');
        var card = element('article', 'gf-sda-observation gf-sda-observation-row');
        card.append(element('span', 'gf-sda-observation-label', text(title)), element('strong', 'gf-sda-observation-value', value == null ? '—' : format(value) + ' ' + unit));
        if (meta) card.appendChild(element('small', 'gf-sda-observation-meta', meta));
        list.appendChild(card);
      });
    });
  }
  function coordinates(record) {
    var sources = [record];
    ['koordinat', 'coordinate', 'location', 'lokasi', 'position'].forEach(function (key) {
      var nested = pick(record, [key]);
      if (nested && typeof nested === 'object' && !Array.isArray(nested)) sources.push(nested);
    });
    function valid(latValue, lngValue) {
      var lat = Number(latValue), lng = Number(lngValue);
      /* SIHKA stations are in Indonesia; (0, 0) commonly signals an empty
         database coordinate and must never send the map to the Gulf of Guinea. */
      return Number.isFinite(lat) && Number.isFinite(lng) && lat >= -12 && lat <= 8 && lng >= 93 && lng <= 143 ? [lat, lng] : null;
    }
    function values(source, names) {
      var found = [];
      if (!source || typeof source !== 'object') return found;
      names.forEach(function (name) {
        var wanted = norm(name);
        Object.keys(source).forEach(function (key) {
          if (norm(key) === wanted && source[key] != null && source[key] !== '') found.push(source[key]);
        });
      });
      return found;
    }
    for (var i = 0; i < sources.length; i++) {
      var lats = values(sources[i], aliases.lat), lngs = values(sources[i], aliases.lng);
      for (var a = 0; a < lats.length; a++) {
        for (var b = 0; b < lngs.length; b++) {
          var result = valid(lats[a], lngs[b]);
          if (result) return result;
        }
      }
    }
    var geom = record && record.geometry && record.geometry.coordinates;
    if (Array.isArray(geom) && geom.length >= 2) return valid(geom[1], geom[0]);
    var pair = pick(record, ['koordinat', 'coordinate', 'koordinat_gps', 'gps_coordinate']);
    if (typeof pair === 'string') {
      var values = pair.match(/-?\d+(?:\.\d+)?/g);
      if (values && values.length >= 2) return valid(values[0], values[1]);
    }
    return null;
  }
  function showOnMap(record, kind) {
    var point = coordinates(record);
    if (!point || !window.map || !window.L) return;
    if (state.layer && window.map.hasLayer(state.layer)) window.map.removeLayer(state.layer);
    var marker = window.L.circleMarker(point, { radius: 9, color: '#075985', weight: 3, fillColor: '#38bdf8', fillOpacity: 1, className: 'gf-sda-map-marker' });
    state.layer = window.L.layerGroup([marker]).addTo(window.map);
    window.map.setView(point, Math.max(window.map.getZoom(), 12));
    var detail = element('div', 'gf-sda-detail');
    var heading = element('div', 'gf-sda-detail-head');
    heading.append(element('span', 'gf-sda-detail-kicker', kind || 'Pos SIHKA'), element('strong', 'gf-sda-detail-title', text(pick(record, aliases.name) || pick(record, ['nama_sungai', 'nama_bendung', 'lokasi']) || 'Pos tanpa nama')));
    detail.appendChild(heading);
    var rows = [
      ['Jenis pos', pick(record, aliases.type)],
      ['Wilayah', pick(record, aliases.area)],
      ['Tinggi muka air', kind === 'Pos hidrologi' ? measurementValue(record, 'tma') : null],
      ['Pembaruan', pick(record, aliases.time)]
    ].filter(function (row) { return row[1] != null && row[1] !== ''; });
    var list = element('dl', 'gf-sda-detail-list');
    rows.forEach(function (row) { list.append(element('dt', '', row[0]), element('dd', '', text(row[1]))); });
    detail.appendChild(list);
    if (typeof window.showDetailLayerInMainSheet === 'function') window.showDetailLayerInMainSheet(detail, 'Detail Pos SDA');
    window.setTimeout(function () {
      if (window.map && typeof window.map.invalidateSize === 'function') window.map.invalidateSize({ pan: false });
      if (window.map) window.map.panTo(point, { animate: true, duration: .45 });
    }, 420);
  }
  function renderStations() {
    var host = el('geofarm-sda-stations');
    host.replaceChildren();
    var rows = resultRecords('positions').map(function (row) { return { data: row, kind: 'Pos hidrologi' }; }).concat(resultRecords('telemetry').map(function (row) { return { data: row, kind: 'Telemetri' }; }));
    if (!state.filtersReady) {
      fillFilter(el('geofarm-sda-filter-type'), 'Semua jenis', rows.map(function (entry) { return pick(entry.data, aliases.type); }));
      fillFilter(el('geofarm-sda-filter-area'), 'Semua wilayah', rows.map(function (entry) { return pick(entry.data, aliases.area); }));
      state.type = el('geofarm-sda-filter-type').value;
      state.area = el('geofarm-sda-filter-area').value;
      state.filtersReady = true;
    }
    var query = norm(state.query);
    var filtered = rows.filter(function (entry) {
      if (state.source && entry.kind !== state.source) return false;
      if (state.type && norm(pick(entry.data, aliases.type)) !== norm(state.type)) return false;
      if (state.area && norm(pick(entry.data, aliases.area)) !== norm(state.area)) return false;
      return !query || norm(JSON.stringify(entry.data)).indexOf(query) !== -1;
    });
    var pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
    state.page = Math.max(1, Math.min(state.page, pageCount));
    var start = (state.page - 1) * PAGE_SIZE;
    var pageRows = filtered.slice(start, start + PAGE_SIZE);
    var end = Math.min(start + pageRows.length, filtered.length);
    el('geofarm-sda-list-status').textContent = rows.length ? 'Menampilkan ' + (filtered.length ? (start + 1).toLocaleString('id-ID') + '–' + end.toLocaleString('id-ID') : '0') + ' dari ' + filtered.length.toLocaleString('id-ID') + ' hasil cocok · ' + rows.length.toLocaleString('id-ID') + ' total.' : 'Daftar belum tersedia.';
    var pagination = el('geofarm-sda-pagination');
    pagination.hidden = pageCount <= 1;
    el('geofarm-sda-page-prev').disabled = state.page <= 1;
    el('geofarm-sda-page-next').disabled = state.page >= pageCount;
    el('geofarm-sda-page-label').textContent = 'Halaman ' + state.page.toLocaleString('id-ID') + ' dari ' + pageCount.toLocaleString('id-ID');
    if (!rows.length) {
      host.appendChild(element('p', 'gf-sda-empty', 'Data pos dan telemetri belum dapat ditampilkan. Periksa koneksi lalu perbarui data.'));
      return;
    }
    if (!filtered.length) { host.appendChild(element('p', 'gf-sda-empty', 'Tidak ada pos yang cocok dengan pencarian.')); return; }
    pageRows.forEach(function (entry) {
      var row = entry.data;
      var name = pick(row, aliases.name) || pick(row, ['nama_sungai', 'nama_bendung', 'nama_das', 'station', 'lokasi']) || 'Pos tanpa nama';
      var meta = [entry.kind, pick(row, aliases.type), pick(row, aliases.area)].filter(Boolean).map(text).join(' · ');
      var item = element('article', 'gf-sda-station');
      var details = element('div', 'gf-sda-station-copy');
      details.append(element('strong', 'gf-sda-station-name', text(name)), element('small', 'gf-sda-station-meta', meta));
      var point = coordinates(row);
      item.appendChild(details);
      if (point) {
        item.classList.add('is-mappable');
        item.setAttribute('role', 'button');
        item.setAttribute('tabindex', '0');
        item.setAttribute('aria-label', 'Tampilkan ' + text(name) + ' pada peta');
        item.title = 'Tampilkan pada peta';
        item.addEventListener('click', function () { showOnMap(row, entry.kind); });
        item.addEventListener('keydown', function (event) {
          if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); showOnMap(row, entry.kind); }
        });
      }
      host.appendChild(item);
    });
  }
  function fillFilter(select, label, values) {
    if (!select) return;
    var selected = select.value;
    var options = Array.from(new Set(values.filter(function (value) { return value != null && value !== ''; }).map(text))).sort(function (a, b) { return a.localeCompare(b, 'id'); });
    select.replaceChildren(element('option', '', label));
    select.firstChild.value = '';
    options.forEach(function (value) {
      var option = element('option', '', value);
      option.value = value;
      select.appendChild(option);
    });
    if (options.indexOf(selected) !== -1) select.value = selected;
  }
  function render() { renderMetrics(); renderMeasurements(); renderStations(); }
  function setView(name) {
    document.querySelectorAll('#geofarm-sda-card [data-sda-view]').forEach(function (button) {
      var active = button.getAttribute('data-sda-view') === name;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-selected', active ? 'true' : 'false');
    });
    document.querySelectorAll('#geofarm-sda-card [data-sda-panel]').forEach(function (panel) {
      var active = panel.getAttribute('data-sda-panel') === name;
      panel.hidden = !active;
      panel.classList.toggle('is-active', active);
    });
  }
  function init() {
    var card = el('geofarm-sda-card');
    if (!card || card.__sdaBound) return;
    card.__sdaBound = true;
    card.addEventListener('toggle', function () { if (card.open && !state.loaded) requestAll(); });
    el('geofarm-sda-refresh').addEventListener('click', requestAll);
    card.querySelectorAll('[data-sda-view]').forEach(function (button) { button.addEventListener('click', function () { setView(button.getAttribute('data-sda-view')); }); });
    el('geofarm-sda-search').addEventListener('input', function (event) { state.query = event.target.value; state.page = 1; renderStations(); });
    el('geofarm-sda-filter-source').addEventListener('change', function (event) { state.source = event.target.value; state.page = 1; renderStations(); });
    el('geofarm-sda-filter-type').addEventListener('change', function (event) { state.type = event.target.value; state.page = 1; renderStations(); });
    el('geofarm-sda-filter-area').addEventListener('change', function (event) { state.area = event.target.value; state.page = 1; renderStations(); });
    el('geofarm-sda-page-prev').addEventListener('click', function () { if (state.page > 1) { state.page--; renderStations(); el('geofarm-sda-stations').scrollTop = 0; } });
    el('geofarm-sda-page-next').addEventListener('click', function () { state.page++; renderStations(); el('geofarm-sda-stations').scrollTop = 0; });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
