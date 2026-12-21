(function () {
  'use strict';

  var sources = [
    { id: 'rtrw', label: 'RTRW Banyuwangi', url: 'https://sitaru.banyuwangikab.go.id/mapdata/newgeo/RTRW%20BWI%2024.geojson', color: '#397a42' },
    { id: 'rdtr-glagah-giri', label: 'RDTR Glagah Giri', url: 'https://sitaru.banyuwangikab.go.id/mapdata/newgeo/RDTR%20GLAGAH%20GIRI.geojson', color: '#d6a52d' },
    { id: 'rdtr-licin', label: 'RDTR Licin', url: 'https://sitaru.banyuwangikab.go.id/mapdata/newgeo/LICIN.geojson', color: '#4e9d67' },
    { id: 'rdtr-kabat', label: 'RDTR Kabat', url: 'https://sitaru.banyuwangikab.go.id/mapdata/newgeo/KABAT.geojson', color: '#5687b8' },
    { id: 'rdtr-rogowampi', label: 'RDTR Rogojampi', url: 'https://sitaru.banyuwangikab.go.id/mapdata/newgeo/ROGOJAMPI.geojson', color: '#a96a9b' },
    { id: 'rdtr-genteng', label: 'RDTR Genteng', url: 'https://sitaru.banyuwangikab.go.id/mapdata/newgeo/Genteng.geojson', color: '#d27642' },
    { id: 'rdtr-singojuruh', label: 'RDTR Singojuruh', url: 'https://sitaru.banyuwangikab.go.id/mapdata/newgeo/Singojuruh.geojson', color: '#678b47' }
  ];
  var layers = Object.create(null);
  var proxy = 'https://kta-cors-proxy.ms-ruang-imajinasi.workers.dev/?url=';
  var cacheDbPromise = null;
  var selectedLayer = null;
  var selectedHighlight = null;
  function rdtrColor(feature, fallback) {
    var palette = window.RDTRAtrbpnPalette;
    var props = feature && feature.properties || {};
    var keys = Object.keys(props);
    if (palette) {
      for (var i = 0; i < keys.length; i++) {
        if (/(kode|code|kod|sub.?zona|sub.?zone)/i.test(keys[i])) {
          var code = String(props[keys[i]] || '').trim().toLowerCase();
          if (palette.byCode[code]) return palette.byCode[code];
        }
      }
      var labels = Object.keys(palette.colors);
      for (var j = 0; j < keys.length; j++) {
        var value = String(props[keys[j]] == null ? '' : props[keys[j]]).toLowerCase().trim();
        if (palette.byCode[value]) return palette.byCode[value];
        if (palette.colors[value]) return palette.colors[value];
        var match = labels.find(function (label) { return value.indexOf(label) !== -1; });
        if (match) return palette.colors[match];
      }
    }
    return '#777777';
  }

  function openCache() {
    if (cacheDbPromise) return cacheDbPromise;
    cacheDbPromise = new Promise(function (resolve) {
      if (!window.indexedDB) return resolve(null);
      var request = window.indexedDB.open('ruangkita-epora-layers', 1);
      request.onupgradeneeded = function () {
        if (!request.result.objectStoreNames.contains('datasets')) request.result.createObjectStore('datasets', { keyPath: 'url' });
      };
      request.onsuccess = function () { resolve(request.result); };
      request.onerror = function () { resolve(null); };
      request.onblocked = function () { resolve(null); };
    });
    return cacheDbPromise;
  }

  function readCache(url) {
    return openCache().then(function (db) {
      if (!db) return null;
      return new Promise(function (resolve) {
        var request = db.transaction('datasets', 'readonly').objectStore('datasets').get(url);
        request.onsuccess = function () { resolve(request.result || null); };
        request.onerror = function () { resolve(null); };
      });
    }).catch(function () { return null; });
  }

  function writeCache(url, payload) {
    return openCache().then(function (db) {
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

  function requestJson(url) {
    return fetch(url, { headers: { Accept: 'application/geo+json, application/json' } }).then(function (response) {
      if (!response.ok) throw new Error('HTTP ' + response.status);
      return response.json();
    });
  }

  function fetchData(url) {
    return readCache(url).then(function (cached) {
      if (cached && Date.now() - cached.savedAt < 7 * 24 * 60 * 60 * 1000) return cached.payload;
      return requestJson(url).catch(function (directError) {
        return requestJson(proxy + encodeURIComponent(url)).catch(function (proxyError) {
          if (cached && cached.payload) return cached.payload;
          throw new Error('Data SITARU tidak dapat diakses. ' + (proxyError.message || directError.message || 'Periksa koneksi.'));
        });
      }).then(function (payload) {
        writeCache(url, payload);
        return payload;
      });
    });
  }

  function getGeoJson(value, depth) {
    if (!value || depth > 5) return null;
    if (typeof value === 'string') {
      try { return getGeoJson(JSON.parse(value), depth + 1); } catch (_) { return null; }
    }
    if (value.type === 'FeatureCollection' || value.type === 'Feature' || /^(Polygon|MultiPolygon|LineString|MultiLineString|Point|MultiPoint|GeometryCollection)$/.test(value.type || '')) return value;
    if (Array.isArray(value)) {
      if (value.length && value.every(function (item) { return item && (item.type === 'Feature' || item.type === 'Polygon' || item.type === 'MultiPolygon'); })) {
        return { type: 'FeatureCollection', features: value.map(function (item) { return item.type === 'Feature' ? item : { type: 'Feature', properties: {}, geometry: item }; }) };
      }
      for (var i = 0; i < value.length; i++) {
        var itemData = getGeoJson(value[i], depth + 1);
        if (itemData) return itemData;
      }
    } else if (typeof value === 'object') {
      var keys = ['geojson', 'geoJSON', 'data', 'features', 'result', 'results', 'records'];
      for (var k = 0; k < keys.length; k++) {
        if (value[keys[k]] !== undefined) {
          var nested = getGeoJson(value[keys[k]], depth + 1);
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
    var key = keys.find(function (name) { return /(nama|zon|pola|peruntuk|fungsi|jenis|kawasan|rencana)/i.test(name) && properties[name] != null && String(properties[name]).trim(); });
    return key ? String(properties[key]) : 'Bidang tata ruang';
  }

  function showFeature(feature, source, info) {
    var properties = feature && feature.properties || {};
    var keys = Object.keys(properties).filter(function (key) { return properties[key] != null && String(properties[key]).trim() !== ''; });
    info.innerHTML = '<h4>' + escapeHtml(featureLabel(properties)) + '</h4><p>' + escapeHtml(source.label) + '</p>' +
      (keys.length ? '<dl>' + keys.map(function (key) { return '<div><dt>' + escapeHtml(key) + '</dt><dd>' + escapeHtml(properties[key]) + '</dd></div>'; }).join('') + '</dl>' : '<p>Atribut bidang tidak tersedia.</p>');
  }

  function init() {
    var map = window.map;
    var list = document.getElementById('tataRuangBanyuwangiLayers');
    var status = document.getElementById('tataRuangBanyuwangiStatus');
    if (!list || !status) return;
    if (!map) {
      status.textContent = 'Peta sedang disiapkan. Layer Banyuwangi akan tersedia sesaat lagi.';
      window.setTimeout(init, 300);
      return;
    }
    if (list.dataset.ready === 'true') return;
    list.dataset.ready = 'true';
    status.textContent = 'Pilih layer untuk menampilkannya. Klik bidang pada peta untuk melihat atribut.';
    var info = document.createElement('div');
    info.className = 'rdtr-malang-feature-info';
    info.setAttribute('aria-live', 'polite');
    info.innerHTML = '<h4>Informasi bidang tata ruang</h4><p>Pilih layer, lalu klik bidang pada peta.</p>';
    status.insertAdjacentElement('afterend', info);
    var legend = document.createElement('details');
    legend.className = 'rdtr-malang-legend';
    var legendTitle = document.createElement('summary');
    legendTitle.textContent = 'Legenda RDTR Banyuwangi';
    var legendNote = document.createElement('p');
    legendNote.className = 'rdtr-malang-legend-note';
    legendNote.textContent = 'Warna zona mengikuti kode simbolisasi RDTR ATR/BPN.';
    var legendList = document.createElement('div');
    legendList.className = 'rdtr-malang-official-legend';
    [['Zona Lindung', ['BA','HL','LG','PS','RTH-1','RTH-2','RTH-3','RTH-4','RTH-5','RTH-6']], ['Zona Budidaya', ['P-1','P-2','P-3','P-4','IK-1','IK-2','KEG','MRA','MLG','MNL','MBT','BR','MG','PB','PTL','KPI','W','R-1','R-2','R-3','R-4','R-5','SPU-1','SPU-2','SPU-3','SPU-4','RTNH','C-1','C-2','K-1','K-2','K-3','KT','PL-1','PL-2','PL-3','PL-4','PL-5','PL-6','PP','TR','HK']]].forEach(function (group) {
      var block = document.createElement('section');
      var heading = document.createElement('h4');
      heading.textContent = group[0];
      block.appendChild(heading);
      group[1].forEach(function (code) {
        var entry = window.RDTRAtrbpnPalette && window.RDTRAtrbpnPalette.byCode[code.toLowerCase()];
        if (!entry) return;
        var row = document.createElement('div'); row.className = 'rdtr-malang-legend-item';
        var swatch = document.createElement('i'); swatch.style.backgroundColor = entry;
        var name = window.RDTRAtrbpnPalette.entries.find(function (item) { return item[0] === code; });
        var label = document.createElement('span'); label.textContent = name ? name[1] + ' (' + code + ')' : code;
        row.appendChild(swatch); row.appendChild(label); block.appendChild(row);
      });
      legendList.appendChild(block);
    });
    legend.appendChild(legendTitle); legend.appendChild(legendNote); legend.appendChild(legendList);
    var unknown = document.createElement('div'); unknown.className = 'rdtr-malang-legend-item';
    var unknownSwatch = document.createElement('i'); unknownSwatch.style.backgroundColor = '#777777';
    var unknownLabel = document.createElement('span'); unknownLabel.textContent = 'Kategori tidak dikenali';
    unknown.appendChild(unknownSwatch); unknown.appendChild(unknownLabel); legendList.appendChild(unknown);
    info.insertAdjacentElement('afterend', legend);

    sources.forEach(function (source) {
      var row = document.createElement('div');
      row.className = 'rdtr-malang-row';
      var input = document.createElement('input');
      input.type = 'checkbox';
      input.setAttribute('aria-label', 'Tampilkan ' + source.label);
      var swatch = document.createElement('span');
      swatch.className = 'rdtr-malang-swatch';
      swatch.style.background = source.color;
      var title = document.createElement('span');
      title.textContent = source.label;
      var name = document.createElement('div');
      name.className = 'rdtr-malang-name';
      name.appendChild(title);
      row.appendChild(input);
      row.appendChild(swatch);
      row.appendChild(name);
      list.appendChild(row);

      input.addEventListener('change', function () {
        if (!input.checked) {
          if (selectedLayer && layers[source.id] && layers[source.id].hasLayer(selectedLayer)) {
            selectedLayer = null;
            if (selectedHighlight) map.removeLayer(selectedHighlight);
            selectedHighlight = null;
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
        status.textContent = 'Memuat ' + source.label + '...';
        fetchData(source.url).then(function (payload) {
          var data = getGeoJson(payload, 0);
          if (!data) throw new Error('Respons tidak berisi GeoJSON yang dapat ditampilkan.');
          var count = data.type === 'FeatureCollection' ? (data.features || []).length : 1;
          if (!count) throw new Error('GeoJSON tidak memiliki fitur.');
          layers[source.id] = L.geoJSON(data, {
            interactive: true,
            style: function (feature) {
              var props = feature && feature.properties || {};
              var color = source.id.indexOf('rdtr-') === 0 ? rdtrColor(feature, source.color) : source.color;
              return { color: color, weight: 1.6, opacity: 0.95, fillColor: color, fillOpacity: 0.48, className: 'rdtr-malang-feature', interactive: true };
            },
            pointToLayer: function (feature, latlng) { var color = source.id.indexOf('rdtr-') === 0 ? rdtrColor(feature, source.color) : source.color; return L.circleMarker(latlng, { radius: 5, color: color, fillColor: '#fff', fillOpacity: 1, weight: 2.5, className: 'rdtr-malang-feature', interactive: true }); },
            onEachFeature: function (feature, layer) {
              var props = feature && feature.properties || {};
              var titleText = featureLabel(props);
              if (typeof layer.unbindPopup === 'function') layer.unbindPopup();
              layer.on('click', function () {
                if (selectedHighlight) map.removeLayer(selectedHighlight);
                selectedLayer = layer;
                selectedHighlight = L.geoJSON(feature, {
                  interactive: false,
                  style: { color: '#d71920', weight: 5, opacity: 1, fillColor: '#ef3340', fillOpacity: 0.68, interactive: false },
                  pointToLayer: function (selectedFeature, latlng) { return L.circleMarker(latlng, { radius: 8, color: '#d71920', fillColor: '#ef3340', fillOpacity: 0.82, weight: 4, interactive: false }); }
                }).addTo(map);
                showFeature(feature, source, info);
                status.textContent = titleText + ' dipilih dari ' + source.label + '.';
              });
            }
          }).addTo(map);
          var bounds = layers[source.id].getBounds();
          if (bounds.isValid()) map.fitBounds(bounds, { padding: [24, 24], maxZoom: 15 });
          status.textContent = source.label + ' tampil (' + count + ' fitur). Klik bidang pada peta untuk melihat atribut.';
        }).catch(function (error) {
          input.checked = false;
          status.textContent = source.label + ' gagal dimuat. ' + (error.message || 'Periksa koneksi SITARU.');
          console.warn('[Tata Ruang Banyuwangi]', source.url, error);
        }).finally(function () { input.disabled = false; });
      });
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
