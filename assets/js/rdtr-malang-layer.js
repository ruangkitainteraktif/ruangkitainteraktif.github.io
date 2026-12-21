(function () {
  'use strict';

  var sources = [
    { id: 'rdtr-1', label: 'RDTR Bululawang', name: 'Bululawang', url: 'https://epora.malangkab.go.id/frontend/data/peta_rdtr/1', color: '#4c8b35' },
    { id: 'rdtr-2', label: 'RDTR Karangploso', name: 'Karangploso', url: 'https://epora.malangkab.go.id/frontend/data/peta_rdtr/2', color: '#4c8b35' },
    { id: 'rdtr-3', label: 'RDTR Kepanjen', name: 'Kepanjen', url: 'https://epora.malangkab.go.id/frontend/data/peta_rdtr/3', color: '#4c8b35' },
    { id: 'rdtr-4', label: 'RDTR Lawang', name: 'Lawang', url: 'https://epora.malangkab.go.id/frontend/data/peta_rdtr/4', color: '#4c8b35' },
    { id: 'rdtr-5', label: 'RDTR Tumpang', name: 'Tumpang', url: 'https://epora.malangkab.go.id/frontend/data/peta_rdtr/5', color: '#4c8b35' },
    { id: 'rtrw-1', label: 'Kawasan Lindung', name: 'Kawasan Lindung', url: 'https://epora.malangkab.go.id/frontend/data/get_rtrw_geojson/1', color: '#397a42' },
    { id: 'rtrw-2', label: 'Kawasan Budidaya', name: 'Kawasan Budidaya', url: 'https://epora.malangkab.go.id/frontend/data/get_rtrw_geojson/2', color: '#d6a52d' },
    { id: 'rtrw-3', label: 'Eksisting RTRW', name: 'Eksisting RTRW', url: 'https://epora.malangkab.go.id/frontend/data/get_rtrw_geojson/3', color: '#687584' },
    { id: 'rtrw-4', label: 'Sistem Jaringan Transportasi LN', name: 'Sistem Jaringan Transportasi LN', url: 'https://epora.malangkab.go.id/frontend/data/get_rtrw_geojson/4', color: '#c94a3d' },
    { id: 'lp2b', label: 'LP2B', name: 'LP2B', url: 'https://epora.malangkab.go.id/frontend/data/peta_lp2b', color: '#247a35' },
    { id: 'kp2b', label: 'KP2B', name: 'KP2B', url: 'https://epora.malangkab.go.id/frontend/data/peta_kp2b', color: '#8cbb36' },
    { id: 'lsd', label: 'LSD', name: 'LSD', url: 'https://epora.malangkab.go.id/frontend/data/peta_lsd', color: '#d3a900' },
    { id: 'lbs', label: 'LBS', name: 'LBS', url: 'https://epora.malangkab.go.id/frontend/data/peta_lbs', color: '#2196b2' }
  ];
  var layers = {};
  var corsProxy = 'https://kta-cors-proxy.ms-ruang-imajinasi.workers.dev/?url=';
  var cacheDatabasePromise = null;
  var cacheMaxAge = 7 * 24 * 60 * 60 * 1000;
  var selectedFeatureLayer = null;
  var selectedFeatureColor = null;
  var categoryColors = {
    'lahan cadangan pertanian berkelanjutan':'#48ed00', 'lahan pertanian pangan berkelanjutan':'#087d18',
    'badan air':'#8bdced', 'pemakaman':'#46e900', 'perlindungan setempat':'#00cbb9', 'jalur hijau':'#80c944',
    'rimba kota':'#26955a', 'hutan lindung':'#0c6838', 'cagar budaya':'#a87a48', 'taman kecamatan':'#5a9c00',
    'taman kelurahan':'#309900', 'taman rw':'#81ad00', 'taman kota':'#4bb15f', 'taman nasional':'#135d34',
    'badan jalan':'#ed1825', 'hortikultura':'#c5f51c', 'kawasan peruntukan industri':'#780900', 'pariwisata':'#ef8be5',
    'pengelolaan persampahan':'#d99a27', 'perdagangan dan jasa skala swp':'#fa8990',
    'perdagangan dan jasa skala wp':'#f36570', 'perdagangan dan jasa skala kota':'#ed707b', 'pergudangan':'#3d3d3d',
    'perkantoran':'#999999', 'perkebunan':'#999d27', 'perkebunan rakyat':'#c2b544', 'pertahanan dan keamanan':'#b900ed',
    'perumahan kepadatan rendah':'#f7f018', 'perumahan kepadatan sangat rendah':'#f5d92b',
    'perumahan kepadatan sedang':'#fcad18', 'perumahan kepadatan tinggi':'#f36b27', 'peternakan':'#c9a6dc',
    'spu skala kecamatan':'#39b9d0', 'spu skala kelurahan':'#478ec4', 'spu skala kota':'#6575c2', 'spu skala rw':'#8a9ed0',
    'tanaman pangan':'#96d247', 'transportasi':'#8b5a3c', 'campuran intensitas menengah/sedang':'#cf8cbd',
    'campuran intensitas tinggi':'#ad4f94', 'hutan produksi tetap':'#629d50',
    'instalasi pengolahan air limbah (ipal)':'#51a8a4', 'instalasi pengolahan air minum (ipam)':'#3189ac',
    'perikanan budi daya':'#1da9c4', 'pembangkitan tenaga listrik':'#edb92d'
  };
  function featureColor(feature, source) {
    var props = feature && feature.properties || {};
    var keys = Object.keys(props);
    for (var c = 0; c < keys.length; c++) {
      var candidate = String(props[keys[c]] || '').trim();
      if (/warna|color|fill/i.test(keys[c]) && /^(#[0-9a-f]{3,8}|rgba?\(|[a-z]+$)/i.test(candidate)) return candidate;
    }
    var values = Object.keys(props).map(function (key) { return String(props[key] == null ? '' : props[key]).toLowerCase().trim(); });
    for (var i = 0; i < values.length; i++) if (categoryColors[values[i]]) return categoryColors[values[i]];
    for (var j = 0; j < values.length; j++) {
      var match = Object.keys(categoryColors).find(function (label) { return values[j].indexOf(label) !== -1 || (values[j].length > 7 && label.indexOf(values[j]) !== -1); });
      if (match) return categoryColors[match];
    }
    return source && source.color || '#777777';
  }

  function geoJsonFrom(value, depth) {
    if (!value || depth > 5) return null;
    if (typeof value === 'string') {
      try { return geoJsonFrom(JSON.parse(value), depth + 1); } catch (_) { return null; }
    }
    if (value.type === 'FeatureCollection' || value.type === 'Feature' || /^(Polygon|MultiPolygon|LineString|MultiLineString|Point|MultiPoint)$/.test(value.type || '')) return value;
    if (Array.isArray(value)) {
      if (value.length && value.every(function (item) { return item && (item.type === 'Feature' || item.type === 'Polygon' || item.type === 'MultiPolygon'); })) {
        return { type: 'FeatureCollection', features: value.map(function (item) {
          return item.type === 'Feature' ? item : { type: 'Feature', properties: {}, geometry: item };
        }) };
      }
      for (var i = 0; i < value.length; i++) {
        var found = geoJsonFrom(value[i], depth + 1);
        if (found) return found;
      }
    } else if (typeof value === 'object') {
      var keys = ['geojson', 'geoJSON', 'data', 'features', 'result', 'results', 'records'];
      for (var k = 0; k < keys.length; k++) {
        if (value[keys[k]] !== undefined) {
          var nested = geoJsonFrom(value[keys[k]], depth + 1);
          if (nested) return nested;
        }
      }
    }
    return null;
  }

  function escapeHtml(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, function (char) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char];
    });
  }

  function featureLabel(properties) {
    var keys = Object.keys(properties || {});
    var preferred = keys.find(function (key) { return /(nama|zon|pola|peruntuk|fungsi|jenis|kawasan|rencana)/i.test(key) && properties[key] != null && String(properties[key]).trim(); });
    return preferred ? String(properties[preferred]) : 'Bidang tata ruang';
  }

  function showFeature(properties, sourceLabel, info) {
    properties = properties || {};
    var entries = Object.keys(properties).filter(function (key) { return properties[key] != null && String(properties[key]).trim() !== ''; });
    info.innerHTML = '<h4>' + escapeHtml(featureLabel(properties)) + '</h4><p>' + escapeHtml(sourceLabel) + '</p>' +
      (entries.length ? '<dl>' + entries.map(function (key) { return '<div><dt>' + escapeHtml(key) + '</dt><dd>' + escapeHtml(properties[key]) + '</dd></div>'; }).join('') + '</dl>' : '<p>Atribut bidang tidak tersedia.</p>');
  }

  function openCacheDatabase() {
    if (cacheDatabasePromise) return cacheDatabasePromise;
    cacheDatabasePromise = new Promise(function (resolve) {
      if (!window.indexedDB) return resolve(null);
      var request = window.indexedDB.open('ruangkita-epora-layers', 1);
      request.onupgradeneeded = function () {
        var db = request.result;
        if (!db.objectStoreNames.contains('datasets')) db.createObjectStore('datasets', { keyPath: 'url' });
      };
      request.onsuccess = function () { resolve(request.result); };
      request.onerror = function () { resolve(null); };
      request.onblocked = function () { resolve(null); };
    });
    return cacheDatabasePromise;
  }

  function readCachedJson(url) {
    return openCacheDatabase().then(function (db) {
      if (!db) return null;
      return new Promise(function (resolve) {
        var request = db.transaction('datasets', 'readonly').objectStore('datasets').get(url);
        request.onsuccess = function () { resolve(request.result || null); };
        request.onerror = function () { resolve(null); };
      });
    }).catch(function () { return null; });
  }

  function writeCachedJson(url, payload) {
    return openCacheDatabase().then(function (db) {
      if (!db) return;
      return new Promise(function (resolve) {
        var transaction = db.transaction('datasets', 'readwrite');
        transaction.objectStore('datasets').put({ url: url, payload: payload, savedAt: Date.now() });
        transaction.oncomplete = resolve;
        transaction.onerror = resolve;
        transaction.onabort = resolve;
      });
    }).catch(function () {});
  }

  function fetchJson(url) {
    function request(target) {
      return fetch(target, { headers: { Accept: 'application/json' } }).then(function (response) {
        if (!response.ok) throw new Error('HTTP ' + response.status);
        return response.json();
      });
    }
    return readCachedJson(url).then(function (cached) {
      if (cached && Date.now() - cached.savedAt < cacheMaxAge) return cached.payload;
      return request(url).catch(function (directError) {
        return request(corsProxy + encodeURIComponent(url)).catch(function (proxyError) {
          if (cached && cached.payload) return cached.payload;
          throw new Error('EPORA tidak dapat diakses langsung maupun melalui proxy. ' + (proxyError.message || directError.message || 'Periksa koneksi.'));
        });
      }).then(function (payload) {
        writeCachedJson(url, payload);
        return payload;
      });
    });
  }

  function init() {
    var map = window.map;
    var section = document.getElementById('rdtrMalangSection');
    var list = document.getElementById('rdtrMalangLayers');
    var status = document.getElementById('rdtrMalangStatus');
    if (!section || !list || !status) return;
    if (!map) {
      status.textContent = 'Peta sedang disiapkan. Layer tata ruang akan tersedia sesaat lagi.';
      window.setTimeout(init, 300);
      return;
    }
    status.textContent = 'Pilih layer tata ruang untuk menampilkannya. Klik bidang pada peta untuk melihat atribut.';
    var info = document.getElementById('rdtrMalangFeatureInfo');
    if (!info) {
      info = document.createElement('div');
      info.id = 'rdtrMalangFeatureInfo';
      info.className = 'rdtr-malang-feature-info';
      info.setAttribute('aria-live', 'polite');
      info.innerHTML = '<h4>Informasi bidang tata ruang</h4><p>Pilih layer, lalu klik bidang pada peta.</p>';
      status.insertAdjacentElement('afterend', info);
    }

    var legend = document.getElementById('rdtrMalangOfficialLegend');
    if (legend && !legend.children.length) {
      var groups = [
        { title: 'LP2B', labels: ['Lahan Cadangan Pertanian Berkelanjutan', 'Lahan Pertanian Pangan Berkelanjutan'] },
        { title: 'Zona Lindung', labels: ['Badan Air', 'Cagar Budaya', 'Hutan Lindung', 'Jalur Hijau', 'Pemakaman', 'Perlindungan Setempat', 'Rimba Kota', 'Taman Kecamatan', 'Taman Kelurahan', 'Taman RW', 'Taman Kota', 'Taman Nasional'] },
        { title: 'Zona Budidaya', labels: ['Badan Jalan', 'Campuran Intensitas Menengah/Sedang', 'Campuran Intensitas Tinggi', 'Hortikultura', 'Hutan Produksi Tetap', 'Instalasi Pengolahan Air Limbah (IPAL)', 'Instalasi Pengolahan Air Minum (IPAM)', 'Kawasan Peruntukan Industri', 'Pariwisata', 'Pembangkitan Tenaga Listrik', 'Pengelolaan Persampahan', 'Perdagangan dan Jasa Skala Kota', 'Perdagangan dan Jasa Skala SWP', 'Perdagangan dan Jasa Skala WP', 'Perikanan Budi Daya', 'Pergudangan', 'Perkantoran', 'Perkebunan', 'Perkebunan Rakyat', 'Pertahanan dan Keamanan', 'Perumahan Kepadatan Rendah', 'Perumahan Kepadatan Sangat Rendah', 'Perumahan Kepadatan Sedang', 'Perumahan Kepadatan Tinggi', 'Peternakan', 'SPU Skala Kecamatan', 'SPU Skala Kelurahan', 'SPU Skala Kota', 'SPU Skala RW', 'Tanaman Pangan', 'Transportasi'] }
      ];
      groups.forEach(function (group) {
        var block = document.createElement('section');
        var heading = document.createElement('h4');
        heading.textContent = group.title;
        block.appendChild(heading);
        group.labels.forEach(function (label) {
          var row = document.createElement('div');
          row.className = 'rdtr-malang-legend-item';
          var swatch = document.createElement('i');
          swatch.style.backgroundColor = categoryColors[label.toLowerCase()] || '#888';
          var text = document.createElement('span');
          text.textContent = label;
          row.appendChild(swatch);
          row.appendChild(text);
          block.appendChild(row);
        });
        legend.appendChild(block);
      });
      var eporaBlock = document.createElement('section');
      var eporaHeading = document.createElement('h4');
      eporaHeading.textContent = 'Layer EPORA';
      eporaBlock.appendChild(eporaHeading);
      sources.filter(function (source) { return source.id.indexOf('rtrw-') === 0 || ['lp2b', 'kp2b', 'lsd', 'lbs'].indexOf(source.id) !== -1; }).forEach(function (source) {
        var row = document.createElement('div');
        row.className = 'rdtr-malang-legend-item';
        var swatch = document.createElement('i');
        swatch.style.backgroundColor = source.color;
        var label = document.createElement('span');
        label.textContent = source.label;
        row.appendChild(swatch);
        row.appendChild(label);
        eporaBlock.appendChild(row);
      });
      legend.appendChild(eporaBlock);
    }

    sources.forEach(function (source, index) {
      var row = document.createElement('div');
      row.className = 'rdtr-malang-row';
      var input = document.createElement('input');
      input.type = 'checkbox';
      input.setAttribute('aria-label', 'Tampilkan ' + source.label);
      var swatch = document.createElement('span');
      swatch.className = 'rdtr-malang-swatch';
      if (source.id.indexOf('rdtr-') !== 0) swatch.style.background = source.color;
      swatch.title = 'Simbologi layer ' + source.label;
      var name = document.createElement('div');
      name.className = 'rdtr-malang-name';
      var title = document.createElement('span');
      title.textContent = source.label;
      name.appendChild(title);
      row.appendChild(input);
      row.appendChild(swatch);
      row.appendChild(name);
      list.appendChild(row);

      input.addEventListener('change', function () {
        if (!input.checked) {
          if (selectedFeatureLayer && layers[source.id] && layers[source.id].hasLayer(selectedFeatureLayer)) {
            selectedFeatureLayer.setStyle({ color: selectedFeatureColor || '#777777', weight: 1.6, opacity: 0.95, fillColor: selectedFeatureColor || '#777777', fillOpacity: 0.48 });
            selectedFeatureLayer = null;
            selectedFeatureColor = null;
            info.innerHTML = '<h4>Informasi bidang tata ruang</h4><p>Pilih layer, lalu klik bidang pada peta.</p>';
          }
          if (layers[source.id]) map.removeLayer(layers[source.id]);
          status.textContent = source.label + ' disembunyikan.';
          return;
        }
        if (layers[source.id]) {
          layers[source.id].addTo(map);
          status.textContent = source.label + ' tampil. Klik bidang pada peta untuk melihat atribut.';
          return;
        }
        input.disabled = true;
        status.textContent = 'Memuat ' + source.label + ' dari EPORA...';
        fetchJson(source.url).then(function (payload) {
          var data = geoJsonFrom(payload, 0);
          if (!data) throw new Error('Respons tidak berisi GeoJSON yang dapat ditampilkan.');
          var featureCount = data.type === 'FeatureCollection' ? (data.features || []).length : 1;
          if (!featureCount) throw new Error('GeoJSON tidak memiliki fitur.');
          layers[source.id] = L.geoJSON(data, {
            style: function (feature) { var color = featureColor(feature, source); return { color: color, weight: 1.6, opacity: 0.95, fillColor: color, fillOpacity: 0.48, className: 'rdtr-malang-feature' }; },
            pointToLayer: function (feature, latlng) { var color = featureColor(feature, source); return L.circleMarker(latlng, { radius: 5, color: color, fillColor: '#fff', fillOpacity: 1, weight: 2.5, className: 'rdtr-malang-feature' }); },
            onEachFeature: function (feature, layer) {
              var properties = feature && feature.properties || {};
              var title = featureLabel(properties);
              var color = featureColor(feature, source);
              layer.on('click', function () {
                if (selectedFeatureLayer && selectedFeatureLayer !== layer) {
                  selectedFeatureLayer.setStyle({ color: selectedFeatureColor || '#777777', weight: 1.6, opacity: 0.95, fillColor: selectedFeatureColor || '#777777', fillOpacity: 0.48 });
                }
                selectedFeatureLayer = layer;
                selectedFeatureColor = color;
                if (typeof layer.setStyle === 'function') {
                  layer.setStyle({ color: '#d71920', weight: 4, opacity: 1, fillColor: '#ef3340', fillOpacity: 0.72 });
                  if (typeof layer.bringToFront === 'function') layer.bringToFront();
                }
                showFeature(properties, source.label, info);
                status.textContent = 'Bidang ' + title + ' dipilih dari ' + source.label + '.';
              });
            }
          }).addTo(map);
          var bounds = layers[source.id].getBounds();
          if (bounds.isValid()) map.fitBounds(bounds, { padding: [24, 24], maxZoom: 15 });
          status.textContent = source.label + ' tampil (' + featureCount + ' fitur). Klik bidang pada peta untuk melihat atribut.';
        }).catch(function (error) {
          input.checked = false;
          status.textContent = source.label + ' gagal dimuat. ' + (error.message || 'Periksa koneksi EPORA.');
          console.warn('[RDTR Kabupaten Malang]', source.url, error);
        }).finally(function () { input.disabled = false; });
      });
    });

  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
