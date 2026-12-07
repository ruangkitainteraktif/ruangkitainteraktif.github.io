/* Data penyuluhan dan sumber air di sekitar pin GeoLocation. */
(function () {
  'use strict';

  var radius = 5000;
  var CORS_PROXY = 'https://kta-cors-proxy.ms-ruang-imajinasi.workers.dev/?url=';
  var currentKey = '';
  var currentToken = 0;
  var requests = [];
  var layers = Object.create(null);
  var localDataLoads = Object.create(null);
  var sources = [
    { id: 'bpp', label: 'Layanan penyuluhan', type: 'Balai Penyuluhan Pertanian (BPP)', url: 'https://geoportal.pertanian.go.id/arcgis/rest/services/Hosted/BPP_Ind/FeatureServer/0/query', color: '#27833d' },
    { id: 'bendung', label: 'Bendung', localData: 'assets/data/sumber-air-kemenpu/bendung.js', color: '#167d9a' },
    { id: 'bendungan', label: 'Bendungan Operasional', localData: 'assets/data/sumber-air-kemenpu/bendungan.js', color: '#167d9a' },
    { id: 'danau', label: 'Danau', localData: 'assets/data/sumber-air-kemenpu/danau.js', color: '#167d9a' },
    { id: 'embung', label: 'Embung', localData: 'assets/data/sumber-air-kemenpu/embung.js', color: '#167d9a' },
    { id: 'mata-air', label: 'Mata Air', localData: 'assets/data/sumber-air-kemenpu/mata-air.js', color: '#167d9a' },
    { id: 'situ', label: 'Situ', localData: 'assets/data/sumber-air-kemenpu/situ.js', color: '#167d9a' },
    { id: 'sumur', label: 'Sumur', localData: 'assets/data/sumber-air-kemenpu/sumur.js', color: '#167d9a' }
  ];

  function escapeHtml(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, function (character) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character];
    });
  }

  function distanceMeters(aLat, aLng, bLat, bLng) {
    var rad = Math.PI / 180;
    var dLat = (bLat - aLat) * rad;
    var dLng = (bLng - aLng) * rad;
    var a = Math.sin(dLat / 2) ** 2 + Math.cos(aLat * rad) * Math.cos(bLat * rad) * Math.sin(dLng / 2) ** 2;
    return 6371000 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }

  function getPoint(feature) {
    var geometry = feature && feature.geometry || {};
    if (geometry.x != null && geometry.y != null) return { lat: Number(geometry.y), lng: Number(geometry.x) };
    var point = geometry.coordinates;
    if (point && Number.isFinite(Number(point[0])) && Number.isFinite(Number(point[1]))) return { lat: Number(point[1]), lng: Number(point[0]) };
    return null;
  }

  function fetchJson(url) {
    function request(target) {
      var controller = new AbortController();
      var timer = setTimeout(function () { controller.abort(); }, 18000);
      return fetch(target, { cache: 'no-store', signal: controller.signal }).then(function (response) {
        if (!response.ok) throw new Error('HTTP ' + response.status);
        return response.json();
      }).finally(function () { clearTimeout(timer); });
    }
    return request(url).catch(function (directError) {
      return request(CORS_PROXY + encodeURIComponent(url)).catch(function (proxyError) {
        throw new Error('Akses langsung dan proxy gagal: ' + (proxyError && proxyError.message || directError && directError.message || 'layanan tidak merespons'));
      });
    });
  }

  function loadLocalWaterData(source) {
    if (window.RKWaterData && window.RKWaterData[source.id]) return Promise.resolve(window.RKWaterData[source.id]);
    if (localDataLoads[source.id]) return localDataLoads[source.id];
    localDataLoads[source.id] = new Promise(function (resolve, reject) {
      var script = document.createElement('script');
      script.src = source.localData + '?v=20261207-water-local';
      script.async = true;
      script.onload = function () {
        var data = window.RKWaterData && window.RKWaterData[source.id];
        if (data && Array.isArray(data.features)) resolve(data);
        else reject(new Error('Berkas lokal ' + source.label + ' tidak berisi data yang valid.'));
      };
      script.onerror = function () {
        delete localDataLoads[source.id];
        reject(new Error('Berkas lokal ' + source.label + ' tidak dapat dibaca.'));
      };
      document.head.appendChild(script);
    });
    return localDataLoads[source.id];
  }

  function filterLocalWaterData(source, coords, token) {
    return loadLocalWaterData(source).then(function (data) {
      if (token !== currentToken) return [];
      var items = data.features.map(function (feature) {
        var point = getPoint(feature);
        if (!point || !Number.isFinite(point.lat) || !Number.isFinite(point.lng)) return null;
        point.distance = distanceMeters(coords.lat, coords.lng, point.lat, point.lng);
        point.properties = feature.attributes || feature.properties || {};
        return point;
      }).filter(function (item) { return item && item.distance <= radius; });
      items.localSnapshotDate = data.downloadedAt;
      return items;
    });
  }

  function fetchAll(source, coords, token) {
    if (source.localData) return filterLocalWaterData(source, coords, token);
    var latDelta = radius / 111320;
    var lngDelta = radius / (111320 * Math.max(0.01, Math.cos(coords.lat * Math.PI / 180)));
    var params = new URLSearchParams({
      f: 'json', where: '1=1', outFields: '*', returnGeometry: 'true', outSR: '4326',
      geometry: [coords.lng - lngDelta, coords.lat - latDelta, coords.lng + lngDelta, coords.lat + latDelta].join(','),
      geometryType: 'esriGeometryEnvelope', inSR: '4326', spatialRel: 'esriSpatialRelIntersects',
      resultRecordCount: '1000'
    });
    return fetchJson(source.url + '?' + params.toString()).then(function (json) {
      if (json && json.error) throw new Error(json.error.message || 'Layanan ArcGIS gagal');
      if (token !== currentToken) return [];
      var features = json && Array.isArray(json.features) ? json.features : [];
      if (json && json.exceededTransferLimit && window.console && console.warn) {
        console.warn('[GeoLocation] Hasil ' + source.label + ' dibatasi oleh server pada 1.000 rekaman.');
      }
      return features.map(function (feature) {
        var point = getPoint(feature);
        if (!point || !Number.isFinite(point.lat) || !Number.isFinite(point.lng)) return null;
        point.distance = distanceMeters(coords.lat, coords.lng, point.lat, point.lng);
        point.properties = feature.attributes || feature.properties || {};
        return point;
      }).filter(function (item) { return item && item.distance <= radius; });
    });
  }

  function featureName(source, properties, index) {
    var preferred = source.localData
      ? ['nama_infra', 'nama_aset', 'nama_mata_', 'nama_sumur', 'NAMA', 'NAMOBJ', 'namobjek']
      : ['NAMA', 'NAMOBJ', 'NAMA_BPP', 'NAMA_BANGUNAN', 'nama_bpp', 'nama', 'namobj', 'namobjek', 'WADMKC', 'KABUPATEN', 'OBJECTID'];
    var keys = Object.keys(properties || {});
    for (var i = 0; i < preferred.length; i++) {
      var key = keys.find(function (candidate) { return candidate.toLowerCase() === preferred[i].toLowerCase(); });
      if (key && properties[key] != null && String(properties[key]).trim()) return String(properties[key]);
    }
    return source.label + ' ' + (index + 1);
  }

  function bppPopup(properties, name, distance) {
    var fields = [
      ['Pulau', ['pulau']],
      ['Provinsi', ['provinsi']],
      ['Kabupaten', ['kabupaten']],
      ['Kecamatan', ['kecamatan']],
      ['Alamat', ['alamat']],
      ['Pimpinan BPP', ['nama_pimpi', 'nama_pimpinan']],
      ['Telepon', ['no_hp', 'nomor_hp']],
      ['Kondisi bangunan', ['kondisi_ba', 'kondisi_bangunan']],
      ['Penyuluh PNS', ['penyuluh_p']],
      ['THL-TBPP', ['thl_tbpp']],
      ['Penyuluh swadaya', ['penyuluh_s']],
      ['Kelompok tani', ['poktan']],
      ['Gapoktan', ['gapoktan']],
      ['Kelembagaan ekonomi petani', ['kep']],
      ['Alokasi', ['alokasi']]
    ];
    var rows = fields.map(function (field) {
      var key = Object.keys(properties || {}).find(function (candidate) {
        return field[1].indexOf(candidate.toLowerCase()) !== -1;
      });
      var value = key && properties[key];
      if (value == null || String(value).trim() === '') return '';
      return '<div class="agol-popup-field"><span class="agol-popup-field-label">'
        + escapeHtml(field[0]) + '</span><span class="agol-popup-field-value">'
        + escapeHtml(value) + '</span></div>';
    }).filter(Boolean).join('');
    rows += '<div class="agol-popup-field"><span class="agol-popup-field-label">Jarak</span>'
      + '<span class="agol-popup-field-value">' + (distance / 1000).toFixed(2)
      + ' km dari titik analisis</span></div>';
    return '<div class="agol-popup"><div class="agol-popup-header agol-geo-kawasan">'
      + '<div class="agol-popup-badge"><span class="agol-popup-badge-dot" style="background:#86efac"></span>BPP · Layanan penyuluhan</div>'
      + '<div class="agol-popup-title">' + escapeHtml(name) + '</div></div>'
      + '<div class="agol-popup-body"><div class="agol-popup-fields">' + rows
      + '</div></div><div class="agol-popup-footer"><span>Sumber: Kementerian Pertanian</span></div></div>';
  }

  function waterPopup(source, properties, name, distance) {
    var fields = [
      ['Jenis infrastruktur', ['tipe_infra', 'kelompok_d', 'teknis_jen', 'teknis_typ']],
      ['Provinsi', ['provinsi']],
      ['Kabupaten/kota', ['kota_kabup', 'kabupaten', 'kota']],
      ['Kecamatan', ['kecamatan']],
      ['Desa/kelurahan', ['kelurahan', 'desa']],
      ['Wilayah sungai', ['wilayah_su', 'daerah_ali']],
      ['Pengelola', ['pengelola']],
      ['Kewenangan', ['kewenangan', 'lintas_kew']],
      ['Kondisi', ['kondisi_ba', 'teknis_kon']],
      ['Status', ['status_inf', 'status_pek', 'status_pem']],
      ['Tahun pembangunan', ['tahun_pemb', 'selesai_pe']],
      ['Volume/tampungan', ['volume_inf', 'teknis_vol', 'teknis_d_1']],
      ['Debit', ['teknis_deb']],
      ['Manfaat', ['manfaat_ir', 'manfaat__1', 'manfaat__2', 'manfaat_su', 'manfaat_ai', 'manfaat_ma']],
      ['Keterangan', ['deskripsi_', 'keterangan', 'teknis_ket']]
    ];
    var keys = Object.keys(properties || {});
    var rows = fields.map(function (field) {
      var key = keys.find(function (candidate) {
        return field[1].indexOf(candidate.toLowerCase()) !== -1;
      });
      var value = key && properties[key];
      if (value == null || String(value).trim() === '') return '';
      return '<div class="agol-popup-field"><span class="agol-popup-field-label">'
        + escapeHtml(field[0]) + '</span><span class="agol-popup-field-value">'
        + escapeHtml(value) + '</span></div>';
    }).filter(Boolean);
    rows.push('<div class="agol-popup-field"><span class="agol-popup-field-label">Jarak</span>'
      + '<span class="agol-popup-field-value">' + (distance / 1000).toFixed(2)
      + ' km dari titik analisis</span></div>');
    return '<div class="agol-popup"><div class="agol-popup-header agol-geo-kawasan">'
      + '<div class="agol-popup-badge"><span class="agol-popup-badge-dot" style="background:#7dd3fc"></span>Sumber daya air · ' + escapeHtml(source.label) + '</div>'
      + '<div class="agol-popup-title">' + escapeHtml(name) + '</div></div>'
      + '<div class="agol-popup-body"><div class="agol-popup-fields">' + rows.join('')
      + '</div></div><div class="agol-popup-footer"><span>Sumber: Kementerian Pekerjaan Umum</span></div></div>';
  }

  function renderSource(source, items, failed) {
    var card = document.querySelector('[data-ga-card="' + source.id + '"]');
    if (!card) return;
    var count = card.querySelector('[data-ga-count]');
    var list = card.querySelector('[data-ga-list]');
    var button = card.querySelector('[data-ga-toggle]');
    if (button) { button.disabled = failed || !items.length; button.setAttribute('aria-pressed', 'false'); button.textContent = 'Tampilkan marker'; }
    if (count) {
      var countText = failed
        ? 'Gagal dimuat: ' + String(failed.message || failed).slice(0, 160)
        : items.length + (source.id === 'bpp' ? ' lokasi BPP' : ' titik') + ' dalam radius 5 km.';
      if (!failed && items.localSnapshotDate) {
        var snapshotDate = new Date(items.localSnapshotDate);
        if (!isNaN(snapshotDate.getTime())) countText += ' · salinan lokal ' + snapshotDate.toLocaleDateString('id-ID', { timeZone: 'UTC', day: 'numeric', month: 'short', year: 'numeric' });
      }
      count.textContent = countText;
    }
    if (!list) return;
    if (failed) { list.innerHTML = '<p class="gi-muted">' + escapeHtml(failed.message || 'Sumber data belum merespons.') + '</p>'; return; }
    if (!items.length) { list.innerHTML = '<p class="gi-muted">Tidak ada data dalam radius 5 km.</p>'; return; }
    list.innerHTML = '<ol>' + items.map(function (item, index) {
      var name = featureName(source, item.properties, index);
      var fields = Object.keys(item.properties).filter(function (key) {
        var value = item.properties[key];
        return value != null && String(value).trim() !== '' && !/^OBJECTID$/i.test(key);
      }).map(function (key) {
        return '<div><span>' + escapeHtml(key.replace(/_/g, ' ')) + '</span><b>' + escapeHtml(item.properties[key]) + '</b></div>';
      }).join('');
      return '<li><details><summary><span>' + escapeHtml(name) + '</span><small>' + (item.distance / 1000).toFixed(1) + ' km</small></summary><div class="gi-agri-fields">' + (fields || '<span>Atribut tidak tersedia.</span>') + '</div></details></li>';
    }).join('') + '</ol>';
  }

  function setInsight(id, value, detail) {
    if (window.GeoIntel && typeof window.GeoIntel.setInsight === 'function') window.GeoIntel.setInsight(id, value, detail);
  }

  function renderInsight() {
    var pending = requests.some(function (result) { return result.pending; });
    var bpp = requests[0];
    var water = requests.slice(1);
    var bppCount = bpp && bpp.ok ? bpp.items.length : null;
    var waterCount = water.reduce(function (sum, result) { return sum + (result.ok ? result.items.length : 0); }, 0);
    var waterErrors = water.filter(function (result) { return !result.ok && !result.pending; }).length;
    setInsight('bpp', bpp && bpp.pending ? 'Memuat...' : bppCount == null ? 'Gagal dimuat' : bppCount + ' lokasi', 'Layanan penyuluhan - radius 5 km');
    setInsight('sumberair', pending ? 'Memuat...' : waterErrors ? waterCount + ' titik (sebagian gagal)' : waterCount + ' titik', 'Sumber air Kementerian PU - radius 5 km');
  }

  function load(coords, token) {
    if (!coords) return;
    var key = coords.lat.toFixed(5) + ',' + coords.lng.toFixed(5);
    if (key === currentKey && token === currentToken) return;
    currentKey = key;
    currentToken = token;
    var map = window.map || window._map;
    Object.keys(layers).forEach(function (id) {
      if (map && layers[id] && map.hasLayer(layers[id])) map.removeLayer(layers[id]);
      delete layers[id];
    });
    requests = sources.map(function () { return { ok: false, pending: true, items: [] }; });
    sources.forEach(function (source) {
      var card = document.querySelector('[data-ga-card="' + source.id + '"]');
      if (!card) return;
      var count = card.querySelector('[data-ga-count]');
      var list = card.querySelector('[data-ga-list]');
      var button = card.querySelector('[data-ga-toggle]');
      if (count) count.textContent = 'Memuat data radius 5 km...';
      if (list) list.textContent = '';
      if (button) { button.disabled = true; button.setAttribute('aria-pressed', 'false'); button.textContent = 'Memuat...'; }
    });
    setInsight('bpp', 'Memuat...', 'Layanan penyuluhan - radius 5 km');
    setInsight('sumberair', 'Memuat...', 'Sumber air Kementerian PU - radius 5 km');
    Promise.all(sources.map(function (source, index) {
      return fetchAll(source, coords, token).then(function (items) {
        if (token !== currentToken) return;
        requests[index] = { ok: true, pending: false, items: items };
        renderSource(source, items, false);
        renderInsight();
      }).catch(function (error) {
        if (token !== currentToken) return;
        requests[index] = { ok: false, pending: false, items: [] };
        renderSource(source, [], error || new Error('Sumber data belum merespons.'));
        renderInsight();
      });
    }));
  }

  function toggleMarkers(button) {
    var id = button.getAttribute('data-ga-toggle');
    var index = sources.findIndex(function (source) { return source.id === id; });
    var result = requests[index];
    var map = window.map || window._map;
    if (!result || !result.ok || !result.items.length || !window.L || !map) return;
    if (button.getAttribute('aria-pressed') === 'true') {
      if (layers[id] && map.hasLayer(layers[id])) map.removeLayer(layers[id]);
      button.setAttribute('aria-pressed', 'false');
      button.textContent = 'Tampilkan marker';
      return;
    }
    var source = sources[index];
    var group = window.L.layerGroup();
    result.items.forEach(function (item, itemIndex) {
      var marker = window.L.circleMarker([item.lat, item.lng], { radius: 6, color: '#fff', weight: 1.5, fillColor: source.color, fillOpacity: .95 });
      var properties = item.properties;
      var name = featureName(source, properties, itemIndex);
      marker.bindPopup(source.id === 'bpp'
        ? bppPopup(properties, name, item.distance)
        : waterPopup(source, properties, name, item.distance),
        { maxWidth: 320, className: 'agol-leaflet-popup' });
      group.addLayer(marker);
    });
    group.addTo(map);
    layers[id] = group;
    button.setAttribute('aria-pressed', 'true');
    button.textContent = 'Sembunyikan marker';
  }

  document.addEventListener('click', function (event) {
    var button = event.target.closest('[data-ga-toggle]');
    if (button) toggleMarkers(button);
  });

  window.GeoIntelAgriculture = { load: load };
})();
