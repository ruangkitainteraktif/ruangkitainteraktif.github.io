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
  // RGB values from Permen ATR/BPN 14/2021, Lampiran VII, Tabel VII.17.
  var rdtrPalette = [
    ['BA','Badan Air','#97dbf2'], ['HL','Hutan Lindung','#325f28'], ['LG','Lindung Gambut','#696900'], ['PS','Perlindungan Setempat','#05d7d7'],
    ['RTH-1','Rimba Kota','#37550a'], ['RTH-2','Taman Kota','#416900'], ['RTH-3','Taman Kecamatan','#468700'], ['RTH-4','Taman Kelurahan','#4ba500'], ['RTH-5','Taman RW','#50c300'], ['RTH-6','Taman RT','#55e100'],
    ['P-1','Tanaman Pangan','#c8f546'], ['P-2','Hortikultura','#e6ff4b'], ['P-3','Perkebunan','#afaf37'], ['P-4','Peternakan','#b9ebb9'],
    ['IK-1','Perikanan Tangkap','#649bd2'], ['IK-2','Perikanan Budi Daya','#82b9d2'], ['KEG','Pergaraman','#b49678'],
    ['MRA','Pertambangan Mineral Radioaktif','#fe4b4b'], ['MLG','Pertambangan Mineral Logam','#2d3d5f'], ['MNL','Pertambangan Mineral Bukan Logam','#415573'], ['MBT','Pertambangan Batuan','#5f7391'], ['BR','Pertambangan Batubara','#7d91af'], ['MG','Pertambangan Minyak dan Gas Bumi','#9bafcd'], ['PB','Panas Bumi','#cd0000'],
    ['PTL','Pembangkitan Tenaga Listrik','#00ffcd'], ['KPI','Kawasan Peruntukan Industri','#690000'], ['W','Pariwisata','#ffa5ff'],
    ['R-1','Perumahan Kepadatan Sangat Tinggi','#ffbe00'], ['R-2','Perumahan Kepadatan Tinggi','#ffdc00'], ['R-3','Perumahan Kepadatan Sedang','#fff005'], ['R-4','Perumahan Kepadatan Rendah','#fffa4b'], ['R-5','Perumahan Kepadatan Sangat Rendah','#ffff9b'],
    ['SPU-1','SPU Skala Kota','#7d197d'], ['SPU-2','SPU Skala Kecamatan','#9b329b'], ['SPU-3','SPU Skala Kelurahan','#b94bb9'], ['SPU-4','SPU Skala RW','#d764d7'],
    ['RTNH','Ruang Terbuka Non Hijau','#005f5f'], ['C-1','Campuran Intensitas Tinggi','#f05500'], ['C-2','Campuran Intensitas Menengah/Sedang','#f0731e'], ['K-1','Perdagangan dan Jasa Skala Kota','#ff6464'], ['K-2','Perdagangan dan Jasa Skala WP','#ff8282'], ['K-3','Perdagangan dan Jasa Skala SWP','#ffa5a5'],
    ['KT','Perkantoran','#9b9b9b'], ['PL-1','Tempat Evakuasi Sementara','#ff699b'], ['PL-2','Tempat Evakuasi Akhir','#ff3769'], ['PL-3','Instalasi Pengolahan Air Minum (IPAM)','#ffc869'], ['PL-4','Instalasi Pengolahan Air Limbah (IPAL)','#ffe687'], ['PL-5','Pengembangan Nuklir','#87001e'], ['PL-6','Pergudangan','#373737'], ['PP','Pengelolaan Persampahan','#d79b37'], ['TR','Transportasi','#d73700'], ['HK','Pertahanan dan Keamanan','#9b00ff']
  ];
  var categoryColors = Object.create(null);
  var categoryByCode = Object.create(null);
  rdtrPalette.forEach(function (entry) {
    categoryByCode[entry[0].toLowerCase()] = entry[2];
    categoryColors[entry[1].toLowerCase()] = entry[2];
  });
  [['jalur hijau','RTH-1'],['perkebunan rakyat','P-3'],['perdagangan dan jasa skala kota','K-1'],['perdagangan dan jasa skala wp','K-2'],['perdagangan dan jasa skala swp','K-3'],['campuran intensitas tinggi','C-1'],['campuran intensitas menengah/sedang','C-2'],['spu skala kota','SPU-1'],['spu skala kecamatan','SPU-2'],['spu skala kelurahan','SPU-3'],['spu skala rw','SPU-4']].forEach(function (alias) { categoryColors[alias[0]] = categoryByCode[alias[1].toLowerCase()]; });
  function featureColor(feature, source) {
    var props = feature && feature.properties || {};
    var keys = Object.keys(props);
    // Prefer the statutory zone/sub-zone code over source-specific display colors.
    for (var i = 0; i < keys.length; i++) {
      if (/(kode|code|kod|sub.?zona|sub.?zone)/i.test(keys[i])) {
        var code = String(props[keys[i]] || '').trim().toLowerCase();
        if (categoryByCode[code]) return categoryByCode[code];
      }
    }
    var values = keys.map(function (key) { return String(props[key] == null ? '' : props[key]).toLowerCase().trim(); });
    for (var j = 0; j < values.length; j++) {
      if (categoryByCode[values[j]]) return categoryByCode[values[j]];
      if (categoryColors[values[j]]) return categoryColors[values[j]];
    }
    for (var k = 0; k < values.length; k++) {
      var match = Object.keys(categoryColors).find(function (label) { return values[k].indexOf(label) !== -1 || (values[k].length > 7 && label.indexOf(values[k]) !== -1); });
      if (match) return categoryColors[match];
    }
    return '#777777';
  }
  window.RDTRAtrbpnPalette = { colors: categoryColors, byCode: categoryByCode, entries: rdtrPalette };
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
    var legendDetails = legend && legend.closest('details.rdtr-malang-legend');
    if (legendDetails && info) info.insertAdjacentElement('afterend', legendDetails);
    if (legend && !legend.children.length) {
      var groups = [
        { title: 'Zona Lindung', codes: ['BA','HL','LG','PS','RTH-1','RTH-2','RTH-3','RTH-4','RTH-5','RTH-6'] },
        { title: 'Zona Budidaya', codes: ['P-1','P-2','P-3','P-4','IK-1','IK-2','KEG','MRA','MLG','MNL','MBT','BR','MG','PB','PTL','KPI','W','R-1','R-2','R-3','R-4','R-5','SPU-1','SPU-2','SPU-3','SPU-4','RTNH','C-1','C-2','K-1','K-2','K-3','KT','PL-1','PL-2','PL-3','PL-4','PL-5','PL-6','PP','TR','HK'] }
      ];
      groups.forEach(function (group) {
        var block = document.createElement('section');
        var heading = document.createElement('h4');
        heading.textContent = group.title;
        block.appendChild(heading);
        group.codes.forEach(function (code) {
          var entry = rdtrPalette.find(function (item) { return item[0] === code; });
          if (!entry) return;
          var row = document.createElement('div');
          row.className = 'rdtr-malang-legend-item';
          var swatch = document.createElement('i');
          swatch.style.backgroundColor = entry[2];
          var text = document.createElement('span');
          text.textContent = entry[1] + ' (' + code + ')';
          row.appendChild(swatch);
          row.appendChild(text);
          block.appendChild(row);
        });
        legend.appendChild(block);
      });
      var unknown = document.createElement('div');
      unknown.className = 'rdtr-malang-legend-item';
      var unknownSwatch = document.createElement('i'); unknownSwatch.style.backgroundColor = '#777777';
      var unknownLabel = document.createElement('span'); unknownLabel.textContent = 'Kategori tidak dikenali';
      unknown.appendChild(unknownSwatch); unknown.appendChild(unknownLabel); legend.appendChild(unknown);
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
