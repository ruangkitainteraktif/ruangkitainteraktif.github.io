(function () {
  'use strict';

  var API_URL = 'https://opsroom.sipongidata.my.id/api/daops/pondok-kerja';
  var PROXY_URL = 'https://kta-cors-proxy.ms-ruang-imajinasi.workers.dev/?url=';
  var containerId = 'hs-sheet-pondok-kerja';
  var records = [];
  var markerLayer = L.layerGroup();
  var selectedIndex = -1;

  function escapeHtml(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, function (char) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char];
    });
  }

  function normalized(record) {
    var result = Object.create(null);
    Object.keys(record || {}).forEach(function (key) {
      result[key.toLowerCase().replace(/[^a-z0-9]/g, '')] = record[key];
    });
    return result;
  }

  function numeric(values, keys) {
    for (var i = 0; i < keys.length; i++) {
      var value = values[keys[i]];
      if (value != null && value !== '' && Number.isFinite(Number(value))) return Number(value);
    }
    return null;
  }

  function getPoint(record, feature) {
    var properties = record && (record.properties || record.attributes) || record;
    var values = normalized(properties);
    var lat = numeric(values, ['lat', 'latitude', 'lintang', 'y', 'latpondok', 'latitudepondok']);
    var lon = numeric(values, ['lon', 'lng', 'longitude', 'bujur', 'long', 'x', 'lngpondok', 'longpondok', 'longitudepondok']);
    var position = values.location || values.lokasi || values.position || values.koordinat || values.coordinate;
    if (position && typeof position === 'object') {
      var nested = normalized(position);
      if (!Number.isFinite(lat)) lat = numeric(nested, ['lat', 'latitude', 'lintang', 'y']);
      if (!Number.isFinite(lon)) lon = numeric(nested, ['lon', 'lng', 'longitude', 'bujur', 'long', 'x']);
    }
    var geometry = feature && feature.geometry;
    var coordinates = geometry && geometry.coordinates;
    if (!coordinates && Array.isArray(values.coordinates)) coordinates = values.coordinates;
    if ((!Number.isFinite(lat) || !Number.isFinite(lon)) && Array.isArray(coordinates) && coordinates.length >= 2) {
      lon = Number(coordinates[0]);
      lat = Number(coordinates[1]);
    }
    if ((!Number.isFinite(lat) || !Number.isFinite(lon)) && Array.isArray(position) && position.length >= 2) {
      lon = Number(position[0]);
      lat = Number(position[1]);
    }
    if ((!Number.isFinite(lat) || !Number.isFinite(lon)) && typeof position === 'string') {
      var pair = position.match(/(-?\d+(?:\.\d+)?)\s*[,; ]\s*(-?\d+(?:\.\d+)?)/);
      if (pair) { lat = Number(pair[1]); lon = Number(pair[2]); }
    }
    if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) return null;
    return { lat: lat, lon: lon };
  }

  function collect(payload) {
    var found = [];
    function visit(value, depth) {
      if (depth > 7 || value == null) return;
      if (Array.isArray(value)) {
        value.forEach(function (item) { visit(item, depth + 1); });
        return;
      }
      if (typeof value !== 'object') return;
      var feature = value.type === 'Feature' ? value : null;
      var attrs = value.properties || value.attributes || value;
      var attrsNorm = normalized(attrs);
      var hasName = ['namapondok', 'namapondokkerja', 'namadaops', 'nama', 'name', 'daops', 'kodepondok'].some(function (key) {
        return attrsNorm[key] != null && String(attrsNorm[key]).trim();
      });
      if (getPoint(value, feature) || (hasName && !value.type)) {
        found.push(value);
        return;
      }
      Object.keys(value).forEach(function (key) {
        if (value[key] && typeof value[key] === 'object') visit(value[key], depth + 1);
      });
    }
    visit(payload, 0);
    return found;
  }

  function propertiesOf(record) {
    return record && (record.properties || record.attributes) || record || {};
  }

  function firstText(record, keys, fallback) {
    var values = normalized(propertiesOf(record));
    for (var i = 0; i < keys.length; i++) {
      if (values[keys[i]] != null && String(values[keys[i]]).trim()) return String(values[keys[i]]);
    }
    return fallback;
  }

  function label(record, index) {
    return firstText(record, ['namapondok', 'namapondokkerja', 'namadaops', 'nama', 'name', 'daops', 'kodepondok'], 'Pondok Kerja ' + (index + 1));
  }

  function place(record) {
    return firstText(record, ['alamat', 'lokasi', 'kelurahan', 'desa', 'kecamatan', 'kabupaten', 'kabupatenkota', 'provinsi'], 'Lokasi tidak dicantumkan');
  }

  function displayValue(record, keys, fallback) {
    return firstText(record, keys, fallback);
  }

  function rowDetails(record, point) {
    var properties = propertiesOf(record);
    var rows = Object.keys(properties).filter(function (key) {
      return properties[key] == null || typeof properties[key] !== 'object';
    }).map(function (key) {
      return '<div class="agol-popup-field"><span class="agol-popup-field-label">' + escapeHtml(key) +
        '</span><span class="agol-popup-field-value">' + escapeHtml(properties[key]) + '</span></div>';
    }).join('');
    return '<div class="agol-popup"><div class="agol-popup-header agol-geo-geostruktur">' +
      '<div class="agol-popup-badge">SiPongi · Pondok Kerja</div><div class="agol-popup-title">' + escapeHtml(label(record, selectedIndex)) + '</div></div>' +
      '<div class="agol-popup-body"><div class="agol-popup-fields">' + rows +
      '<div class="agol-popup-field"><span class="agol-popup-field-label">Koordinat</span><span class="agol-popup-field-value">' +
      point.lat.toFixed(5) + ', ' + point.lon.toFixed(5) + '</span></div></div></div>' +
      '<div class="agol-popup-footer"><span>Sumber: SiPongi</span></div></div>';
  }

  function highlight(index) {
    var record = records[index];
    if (!record) return;
    var point = getPoint(record, record);
    if (!point) return;
    selectedIndex = index;
    var root = document.getElementById(containerId);
    if (root) root.querySelectorAll('[data-pondok-index]').forEach(function (row) {
      row.classList.toggle('is-selected', Number(row.dataset.pondokIndex) === index);
    });
    markerLayer.clearLayers();
    var marker = L.circleMarker([point.lat, point.lon], {
      radius: 10,
      color: '#fff',
      weight: 3,
      fillColor: '#059669',
      fillOpacity: 1,
      pane: 'markerPane',
      className: 'pondok-kerja-highlight'
    });
    marker.bindPopup(rowDetails(record, point), { maxWidth: 340, className: 'pondok-kerja-leaflet-popup' });
    markerLayer.addLayer(marker);
    markerLayer.addTo(map);
    map.flyTo([point.lat, point.lon], Math.max(map.getZoom(), 9), { duration: 0.65 });
    marker.openPopup();
  }

  function render() {
    var root = document.getElementById(containerId);
    if (!root) return;
    if (!records.length) {
      root.innerHTML = '<div class="pondok-kerja-table"><div class="hs-table-header"><div class="hs-table-title">Pondok Kerja</div></div>' +
        '<div class="pondok-kerja-state">Data pondok kerja tidak memiliki koordinat yang dapat dipetakan.</div></div>';
      return;
    }
    var rows = records.map(function (record, index) {
      var point = getPoint(record, record);
      var interactive = point ? ' data-pondok-index="' + index + '" tabindex="0" role="button" aria-label="Sorot ' + escapeHtml(label(record, index)) + '"' : '';
      return '<tr' + interactive + '>' +
        '<td class="pondok-nama"><strong>' + escapeHtml(label(record, index)) + '</strong></td>' +
        '<td class="pondok-lokasi">' + escapeHtml(place(record)) + '</td>' +
        '<td class="pondok-koordinat">' + (point ? point.lat.toFixed(4) + ', ' + point.lon.toFixed(4) : 'Koordinat tidak tersedia') + '</td></tr>';
    }).join('');
    root.innerHTML = '<div class="hs-table-wrap pondok-kerja-table" style="margin-top:12px">' +
      '<div class="hs-table-header"><div class="hs-table-title">Pondok Kerja</div><div class="hs-table-total">' + records.length + ' lokasi</div></div>' +
      '<div class="hs-table-scroll" style="max-height:240px;overflow:auto"><table class="hs-table"><thead><tr><th>Nama Pondok Kerja</th><th>Lokasi</th><th>Koordinat</th></tr></thead><tbody>' + rows + '</tbody></table></div>' +
      '<div class="pondok-kerja-hint">Pilih baris untuk menyorot lokasinya pada peta.</div></div>';
    root.querySelectorAll('[data-pondok-index]').forEach(function (row) {
      row.addEventListener('click', function () { highlight(Number(row.dataset.pondokIndex)); });
      row.addEventListener('keydown', function (event) {
        if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); highlight(Number(row.dataset.pondokIndex)); }
      });
    });
  }

  function requestJson(url) {
    return fetch(url).then(function (response) {
      if (!response.ok) throw new Error('HTTP ' + response.status);
      return response.json();
    });
  }

  function load() {
    var root = document.getElementById(containerId);
    if (!root) return;
    root.innerHTML = '<div class="pondok-kerja-state" role="status">Memuat data pondok kerja…</div>';
    requestJson(API_URL).catch(function (directError) {
      return requestJson(PROXY_URL + encodeURIComponent(API_URL)).catch(function () { throw directError; });
    }).then(function (payload) {
      records = collect(payload);
      render();
    }).catch(function (error) {
      root.innerHTML = '<div class="hs-table-wrap pondok-kerja-table"><div class="hs-table-header"><div class="hs-table-title">Pondok Kerja</div></div>' +
        '<div class="pondok-kerja-state">Data pondok kerja gagal dimuat. Coba muat ulang halaman.</div></div>';
      console.error('[Pondok Kerja] Gagal memuat data:', error);
    });
  }

  document.addEventListener('DOMContentLoaded', load);
})();
