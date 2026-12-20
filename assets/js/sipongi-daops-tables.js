(function () {
  'use strict';

  var PROXY = 'https://kta-cors-proxy.ms-ruang-imajinasi.workers.dev/?url=';
  var DATASETS = [
    { key: 'pemadaman', title: 'Kegiatan Pemadaman', url: 'https://opsroom.sipongidata.my.id/api/daops/pemadaman?from=2026-11-20&to=2026-12-20' },
    { key: 'groundcheck', title: 'Ground Check', url: 'https://opsroom.sipongidata.my.id/api/daops/groundcheck?from=2026-11-20&to=2026-12-20' },
    { key: 'konsesi', title: 'Konsesi TMAT', url: 'https://opsroom.sipongidata.my.id/api/tmat/konsesi' },
    { key: 'masyarakat', title: 'Masyarakat TMAT', url: 'https://opsroom.sipongidata.my.id/api/tmat/masyarakat' }
  ];
  var CATEGORY_KEYS = ['kategori', 'category', 'jenis', 'tipe', 'type', 'status', 'statuskegiatan', 'statuspemadaman', 'kelompok', 'klasifikasi'];
  var PRIORITY_FIELDS = ['tanggal', 'waktu', 'nama', 'namadaops', 'daops', 'lokasi', 'alamat', 'desa', 'kelurahan', 'kecamatan', 'kabupaten', 'kabupatenkota', 'provinsi', 'kategori', 'jenis', 'status', 'kegiatan', 'luas', 'jumlah', 'perusahaan', 'pemegangizin'];
  var EXCLUDED_FIELDS = ['id', 'uuid', 'geom', 'geometry', 'createdat', 'updatedat', 'deletedat'];
  var highlightLayer = L.layerGroup();
  var activeSelection = null;

  function escapeHtml(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, function (char) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char];
    });
  }

  function normalizeKey(key) { return String(key).toLowerCase().replace(/[^a-z0-9]/g, ''); }

  function getRows(payload) {
    var rows = [];
    var visited = [];
    function visit(value, depth, fromArray) {
      if (depth > 8 || value == null || typeof value !== 'object') return;
      if (visited.indexOf(value) !== -1) return;
      visited.push(value);
      if (Array.isArray(value)) {
        value.forEach(function (item) { visit(item, depth + 1, true); });
        return;
      }
      if (value.type === 'Feature' && value.properties) {
        var featureRow = Object.assign({}, value.properties);
        featureRow.__mapGeometry = value.geometry;
        rows.push(featureRow);
        return;
      }
      if (value.attributes && typeof value.attributes === 'object') {
        var attributeRow = Object.assign({}, value.attributes);
        if (value.geometry) attributeRow.__mapGeometry = value.geometry;
        rows.push(attributeRow);
        return;
      }
      var keys = Object.keys(value);
      var childKeys = keys.filter(function (key) { return value[key] && typeof value[key] === 'object'; });
      var scalarKeys = keys.filter(function (key) { return value[key] == null || typeof value[key] !== 'object'; });
      var wrapper = ['data', 'results', 'result', 'items', 'records', 'features', 'rows', 'list', 'content'].some(function (key) {
        return value[key] != null && typeof value[key] === 'object';
      });
      if ((fromArray || !wrapper) && scalarKeys.length >= 2) { rows.push(value); return; }
      childKeys.forEach(function (key) { visit(value[key], depth + 1, false); });
    }
    visit(payload, 0, false);
    return rows;
  }

  function scalarEntries(row) {
    return Object.keys(row || {}).filter(function (key) {
      return row[key] != null && typeof row[key] !== 'object' && EXCLUDED_FIELDS.indexOf(normalizeKey(key)) === -1;
    });
  }

  function display(value) {
    if (value == null || value === '') return '-';
    if (typeof value === 'boolean') return value ? 'Ya' : 'Tidak';
    if (typeof value === 'number') return value.toLocaleString('id-ID', { maximumFractionDigits: 2 });
    return String(value);
  }

  function rowCoordinates(row) {
    var values = Object.create(null);
    Object.keys(row || {}).forEach(function (key) { values[normalizeKey(key)] = row[key]; });
    function number(keys) {
      for (var i = 0; i < keys.length; i++) {
        var value = values[keys[i]];
        if (value != null && value !== '' && Number.isFinite(Number(value))) return Number(value);
      }
      return null;
    }
    var lat = number(['lat', 'latitude', 'lintang', 'y', 'latitudedaops', 'latitudelokasi']);
    var lon = number(['lon', 'lng', 'longitude', 'bujur', 'long', 'x', 'longitudedaops', 'longitudelokasi']);
    var position = values.koordinat || values.coordinates || values.location || values.lokasi;
    var geometry = row && (row.__mapGeometry || row.geometry || row.geom);
    if (position && typeof position === 'object' && !Array.isArray(position)) {
      var nested = Object.create(null);
      Object.keys(position).forEach(function (key) { nested[normalizeKey(key)] = position[key]; });
      if (!Number.isFinite(lat)) lat = Number(nested.lat != null ? nested.lat : nested.latitude != null ? nested.latitude : nested.lintang);
      if (!Number.isFinite(lon)) lon = Number(nested.lon != null ? nested.lon : nested.lng != null ? nested.lng : nested.longitude != null ? nested.longitude : nested.bujur);
    }
    var coords = Array.isArray(position) ? position : geometry && geometry.coordinates;
    if (geometry && !coords && geometry.x != null && geometry.y != null) {
      lon = Number(geometry.x);
      lat = Number(geometry.y);
    }
    if ((!Number.isFinite(lat) || !Number.isFinite(lon)) && Array.isArray(coords) && coords.length >= 2) {
      lon = Number(coords[0]);
      lat = Number(coords[1]);
    }
    if ((!Number.isFinite(lat) || !Number.isFinite(lon)) && typeof position === 'string') {
      var pair = position.match(/(-?\d+(?:\.\d+)?)\s*[,; ]\s*(-?\d+(?:\.\d+)?)/);
      if (pair) { lat = Number(pair[1]); lon = Number(pair[2]); }
    }
    if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) return null;
    return { lat: lat, lon: lon };
  }

  function rowPopup(row, dataset, point) {
    var fields = scalarEntries(row).slice(0, 30).map(function (field) {
      return '<div class="agol-popup-field"><span class="agol-popup-field-label">' + escapeHtml(friendlyLabel(field)) +
        '</span><span class="agol-popup-field-value">' + escapeHtml(display(row[field])) + '</span></div>';
    }).join('');
    return '<div class="agol-popup"><div class="agol-popup-header agol-geo-geostruktur">' +
      '<div class="agol-popup-badge">SiPongi · ' + escapeHtml(dataset.title) + '</div>' +
      '<div class="agol-popup-title">Detail data</div></div>' +
      '<div class="agol-popup-body"><div class="agol-popup-fields">' + fields +
      '<div class="agol-popup-field"><span class="agol-popup-field-label">Koordinat</span><span class="agol-popup-field-value">' +
      point.lat.toFixed(5) + ', ' + point.lon.toFixed(5) + '</span></div></div></div>' +
      '<div class="agol-popup-footer"><span>Sumber: SiPongi</span></div></div>';
  }

  function highlightRow(state, row, index) {
    var point = rowCoordinates(row);
    if (!point) return;
    activeSelection = state.dataset.key + ':' + index;
    document.querySelectorAll('.sipongi-data-table tr[data-map-row]').forEach(function (item) {
      item.classList.toggle('is-selected', item.dataset.selectionKey === activeSelection);
    });
    highlightLayer.clearLayers();
    var marker = L.circleMarker([point.lat, point.lon], {
      radius: 10,
      color: '#fff',
      weight: 3,
      fillColor: '#059669',
      fillOpacity: 1,
      pane: 'markerPane',
      className: 'sipongi-data-highlight'
    });
    marker.bindPopup(rowPopup(row, state.dataset, point), { maxWidth: 340, className: 'sipongi-data-leaflet-popup' });
    highlightLayer.addLayer(marker).addTo(map);
    map.flyTo([point.lat, point.lon], Math.max(map.getZoom(), 9), { duration: 0.65 });
    marker.openPopup();
  }

  function friendlyLabel(key) {
    var cleaned = String(key).replace(/[_-]+/g, ' ').replace(/([a-z])([A-Z])/g, '$1 $2').trim();
    return cleaned.replace(/\b\w/g, function (char) { return char.toUpperCase(); });
  }

  function categoryField(rows) {
    var fields = rows.length ? scalarEntries(rows[0]) : [];
    for (var i = 0; i < CATEGORY_KEYS.length; i++) {
      var match = fields.find(function (key) { return normalizeKey(key) === CATEGORY_KEYS[i]; });
      if (match) return match;
    }
    var candidates = fields.filter(function (field) {
      var key = normalizeKey(field);
      if (EXCLUDED_FIELDS.indexOf(key) !== -1 || /(^|)(id|kode|tanggal|waktu|date|time|nama|alamat|lat|lng|long|bujur|lintang)/.test(key)) return false;
      var distinct = Object.create(null);
      rows.forEach(function (row) { if (row[field] != null) distinct[String(row[field])] = true; });
      var count = Object.keys(distinct).length;
      return count > 1 && count <= 16 && count <= Math.max(2, Math.ceil(rows.length * 0.35));
    });
    return candidates[0] || '';
  }

  function tableFields(rows) {
    if (!rows.length) return [];
    var fields = scalarEntries(rows[0]);
    var ordered = [];
    PRIORITY_FIELDS.forEach(function (target) {
      fields.forEach(function (field) {
        if (normalizeKey(field) === target && ordered.indexOf(field) === -1) ordered.push(field);
      });
    });
    fields.forEach(function (field) { if (ordered.indexOf(field) === -1) ordered.push(field); });
    return ordered.slice(0, 5);
  }

  function filteredRows(state) {
    var query = state.search.value.trim().toLocaleLowerCase('id-ID');
    var category = state.category.value;
    return state.rows.filter(function (row) {
      if (category && String(row[state.categoryField] == null ? '' : row[state.categoryField]) !== category) return false;
      if (!query) return true;
      return scalarEntries(row).some(function (field) { return String(display(row[field])).toLocaleLowerCase('id-ID').indexOf(query) !== -1; });
    });
  }

  function renderTable(state) {
    var rows = filteredRows(state);
    var fields = state.fields;
    state.count.textContent = rows.length === state.rows.length ? state.rows.length + ' data' : rows.length + ' dari ' + state.rows.length + ' data';
    if (!rows.length) {
      state.tableHost.innerHTML = '<div class="sipongi-data-table-empty">Tidak ada data yang cocok. Coba ubah kategori atau kata pencarian.</div>';
      return;
    }
    var head = fields.map(function (field) { return '<th scope="col" data-field="' + escapeHtml(normalizeKey(field)) + '">' + escapeHtml(friendlyLabel(field)) + '</th>'; }).join('');
    var body = rows.map(function (row) {
      var index = state.rows.indexOf(row);
      var point = rowCoordinates(row);
      var key = state.dataset.key + ':' + index;
      return '<tr' + (point ? ' data-map-row data-row-index="' + index + '" data-selection-key="' + escapeHtml(key) + '" tabindex="0" role="button" aria-label="Sorot lokasi pada peta"' : '') +
        (key === activeSelection ? ' class="is-selected"' : '') + '>' +
        fields.map(function (field) { return '<td data-field="' + escapeHtml(normalizeKey(field)) + '">' + escapeHtml(display(row[field])) + '</td>'; }).join('') + '</tr>';
    }).join('');
    state.tableHost.innerHTML = '<div class="sipongi-data-scroll" role="region" tabindex="0" aria-label="' + escapeHtml(state.dataset.title) + ', geser horizontal untuk melihat kolom"><table class="sipongi-data-table sipongi-data-table-' + escapeHtml(state.dataset.key) + '"><thead><tr>' + head + '</tr></thead><tbody>' + body + '</tbody></table></div>';
    state.tableHost.querySelectorAll('tr[data-map-row]').forEach(function (rowElement) {
      function selectRow() { highlightRow(state, state.rows[Number(rowElement.dataset.rowIndex)], Number(rowElement.dataset.rowIndex)); }
      rowElement.addEventListener('click', selectRow);
      rowElement.addEventListener('keydown', function (event) {
        if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); selectRow(); }
      });
    });
  }

  function renderError(state) {
    state.count.textContent = 'Gagal dimuat';
    state.tableHost.innerHTML = '<div class="sipongi-data-error">Data belum dapat dimuat. Muat ulang halaman untuk mencoba lagi.</div>';
  }

  function requestJson(url) {
    return fetch(url).then(function (response) {
      if (!response.ok) throw new Error('HTTP ' + response.status);
      return response.json();
    });
  }

  function loadDataset(dataset, state) {
    requestJson(dataset.url).catch(function (directError) {
      return requestJson(PROXY + encodeURIComponent(dataset.url)).catch(function () { throw directError; });
    }).then(function (payload) {
      state.rows = getRows(payload);
      state.categoryField = categoryField(state.rows);
      state.fields = tableFields(state.rows);
      if (!state.rows.length || !state.fields.length) {
        state.count.textContent = '0 data';
        state.tableHost.innerHTML = '<div class="sipongi-data-table-empty">Belum ada data untuk ditampilkan.</div>';
        return;
      }
      var categories = Object.create(null);
      if (state.categoryField) state.rows.forEach(function (row) {
        if (row[state.categoryField] != null && String(row[state.categoryField]).trim()) categories[String(row[state.categoryField])] = true;
      });
      Object.keys(categories).sort(function (a, b) { return a.localeCompare(b, 'id'); }).forEach(function (category) {
        var option = document.createElement('option');
        option.value = category;
        option.textContent = category;
        state.category.appendChild(option);
      });
      state.category.disabled = !Object.keys(categories).length;
      renderTable(state);
    }).catch(function (error) {
      renderError(state);
      console.error('[SiPongi ' + dataset.key + '] Gagal memuat data:', error);
    });
  }

  function createCard(dataset, parent, index) {
    var details = document.createElement('details');
    details.className = 'sipongi-data-card';
    if (index === 0) details.open = true;
    details.innerHTML = '<summary><span>' + escapeHtml(dataset.title) + '</span><span class="sipongi-data-count">Memuat…</span></summary>' +
      '<div class="sipongi-data-tools"><select aria-label="Filter kategori ' + escapeHtml(dataset.title) + '" disabled><option value="">Semua kategori</option></select>' +
      '<input type="search" placeholder="Cari data…" aria-label="Cari ' + escapeHtml(dataset.title) + '"></div>' +
      '<div class="sipongi-data-host"><div class="sipongi-data-table-empty" role="status">Mengambil data…</div></div>';
    parent.appendChild(details);
    var count = details.querySelector('.sipongi-data-count');
    var category = details.querySelector('select');
    var search = details.querySelector('input');
    var tableHost = details.querySelector('.sipongi-data-host');
    var state = { dataset: dataset, rows: [], fields: [], categoryField: '', count: count, category: category, search: search, tableHost: tableHost };
    category.addEventListener('change', function () { renderTable(state); });
    search.addEventListener('input', function () { renderTable(state); });
    loadDataset(dataset, state);
  }

  document.addEventListener('DOMContentLoaded', function () {
    var parent = document.getElementById('hs-sheet-daops-data');
    if (!parent) return;
    parent.innerHTML = '<div class="hs-table-wrap sipongi-daops-tables"><div class="hs-table-header"><div class="hs-table-title">Data Operasional SiPongi</div><div class="hs-table-total">Daops &amp; TMAT</div></div></div>';
    var list = parent.querySelector('.sipongi-daops-tables');
    DATASETS.forEach(function (dataset, index) { createCard(dataset, list, index); });
  });
})();
