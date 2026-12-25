(function () {
  'use strict';

  var SERVICE_URL = 'https://nowcasting.bmkg.go.id/arcgis/rest/services/production/nowcasting_publik_phase2/MapServer';
  var CORS_PROXY = 'https://kta-cors-proxy.ms-ruang-imajinasi.workers.dev/?url=';
  var PREFIX = 'bmkg-nowcasting-';
  var layers = new Map();
  var identifyRequest = 0;

  var layerConfigs = {
    0: {
      name: 'Peringatan Dini Cuaca · Provinsi',
      titleField: 'namaprovinsi',
      fields: ['namaprovinsi', 'kodewilayah', 'upt'],
      tableFields: ['namaprovinsi', 'kodewilayah', 'upt']
    },
    1: {
      name: 'Peringatan Dini Cuaca · Kabupaten/Kota',
      titleField: 'nama_kotakab',
      fields: ['nama_kotakab', 'kode_provinsi', 'kode_kotakab'],
      tableFields: ['nama_kotakab', 'kode_provinsi', 'kode_kotakab']
    },
    2: {
      name: 'Peringatan Dini Cuaca · Nowcasting Aktif',
      titleField: 'namakecamatan',
      fields: ['namakecamatan', 'namakotakab', 'namaprovinsi', 'kategoridampak', 'waktuberlaku', 'waktupembuatan', 'waktuberakhir', 'tipearea', 'approval', 'laporanlapangan', 'indeksrisiko', 'upt'],
      tableFields: ['namakecamatan', 'namakotakab', 'namaprovinsi', 'kategoridampak', 'waktuberlaku', 'waktupembuatan', 'waktuberakhir', 'tipearea', 'approval', 'laporanlapangan', 'indeksrisiko', 'upt']
    }
  };

  var fieldLabels = {
    namaprovinsi: 'Provinsi', kodewilayah: 'Kode Wilayah', upt: 'UPT',
    nama_kotakab: 'Kabupaten/Kota', kode_provinsi: 'Kode Provinsi',
    kode_kotakab: 'Kode Kabupaten/Kota', namakecamatan: 'Kecamatan',
    namakotakab: 'Kabupaten/Kota', kategoridampak: 'Kategori Dampak',
    waktuberlaku: 'Berlaku Mulai', waktupembuatan: 'Dibuat Pada',
    waktuberakhir: 'Berakhir Pada', tipearea: 'Tipe Area', approval: 'Status Persetujuan',
    laporanlapangan: 'Laporan Lapangan', indeksrisiko: 'Indeks Risiko'
  };

  var fieldFormatters = {
    waktuberlaku: function (value) { return formatValue('waktuberlaku', value); },
    waktupembuatan: function (value) { return formatValue('waktupembuatan', value); },
    waktuberakhir: function (value) { return formatValue('waktuberakhir', value); },
    indeksrisiko: function (value) { return formatValue('indeksrisiko', value); }
  };

  function getMap() {
    if (typeof map !== 'undefined' && map) return map;
    return window.map || null;
  }

  function layerId(key) {
    if (typeof key !== 'string' || key.indexOf(PREFIX) !== 0) return null;
    var id = Number(key.slice(PREFIX.length));
    return Number.isInteger(id) && id >= 0 && id <= 2 ? id : null;
  }

  function syncCheckboxes(key, visible) {
    document.querySelectorAll('.lc-item input[data-layer-id], input[data-nowcasting-layer]').forEach(function (input) {
      if (input.dataset.layerId === key || input.dataset.nowcastingLayer === key) {
        input.checked = !!visible;
      }
    });
  }

  function escapeHtml(value) {
    return String(value == null ? '—' : value).replace(/[&<>"']/g, function (char) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;' }[char];
    });
  }

  function formatValue(field, value) {
    if (value == null || value === '') return '—';
    if (/^waktu/.test(field) && isFinite(Number(value))) {
      return new Intl.DateTimeFormat('id-ID', {
        dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Jakarta'
      }).format(new Date(Number(value))) + ' WIB';
    }
    if (field === 'indeksrisiko' && typeof value === 'number') return value.toLocaleString('id-ID', { maximumFractionDigits: 2 });
    return String(value);
  }

  function popupMarkup(id, attributes) {
    var config = layerConfigs[id];
    var title = attributes[config.titleField] || config.name;
    var html = '<div class="agol-popup bmkg-nowcasting-popup">' +
      '<div class="agol-popup-header" style="background:linear-gradient(135deg,#0e7490,#155e75)">' +
      '<div class="agol-popup-badge"><span class="agol-popup-badge-dot"></span>BMKG · Nowcasting</div>' +
      '<div class="agol-popup-title">' + escapeHtml(title) + '</div>' +
      '<div class="agol-popup-subtitle">' + escapeHtml(config.name) + '</div></div>' +
      '<div class="agol-popup-body"><div class="agol-popup-fields">';
    config.fields.forEach(function (field) {
      if (attributes[field] == null || attributes[field] === '') return;
      html += '<div class="agol-popup-field"><span class="agol-popup-field-label">' +
        escapeHtml(fieldLabels[field] || field) + '</span><span class="agol-popup-field-value">' +
        escapeHtml(formatValue(field, attributes[field])) + '</span></div>';
    });
    html += '</div></div><div class="agol-popup-footer"><span>Sumber: BMKG</span>' +
      '<button type="button" class="bmkg-nowcasting-table-btn" data-nowcasting-table="' + PREFIX + id + '">Tabel atribut</button>' +
      '</div></div>';
    return html;
  }

  function queryAtPoint(id, latlng) {
    var geometry = JSON.stringify({ x: latlng.lng, y: latlng.lat, spatialReference: { wkid: 4326 } });
    var params = new URLSearchParams({
      geometry: geometry,
      geometryType: 'esriGeometryPoint',
      inSR: '4326',
      spatialRel: 'esriSpatialRelIntersects',
      outFields: '*',
      returnGeometry: 'false',
      resultRecordCount: '1',
      f: 'json'
    });
    var url = SERVICE_URL + '/' + id + '/query?' + params.toString();
    return fetch(url).then(function (response) {
      if (!response.ok) throw new Error('HTTP ' + response.status);
      return response.json();
    }).catch(function () {
      return fetch(CORS_PROXY + encodeURIComponent(url)).then(function (response) {
        if (!response.ok) throw new Error('HTTP ' + response.status);
        return response.json();
      });
    }).then(function (data) {
      if (data.error) throw new Error(data.error.message || 'ArcGIS query gagal');
      return data.features && data.features[0] ? data.features[0].attributes || {} : null;
    });
  }

  function installIdentifyHandler() {
    var currentMap = getMap();
    if (!currentMap || currentMap._bmkgNowcastingIdentifyInstalled) return;
    currentMap._bmkgNowcastingIdentifyInstalled = true;
    currentMap.on('click', function (event) {
      var activeIds = [2, 1, 0].filter(function (id) {
        var layer = layers.get(id);
        return layer && currentMap.hasLayer(layer);
      });
      if (!activeIds.length) return;
      var requestId = ++identifyRequest;
      Promise.all(activeIds.map(function (id) {
        return queryAtPoint(id, event.latlng).then(function (attributes) {
          return attributes ? { id: id, attributes: attributes } : null;
        }).catch(function () { return null; });
      })).then(function (results) {
        if (requestId !== identifyRequest) return;
        var found = results.filter(Boolean);
        if (!found.length) return;
        var html = found.map(function (item) { return popupMarkup(item.id, item.attributes); }).join('');
        var popup = L.popup({ maxWidth: 360, className: 'agol-leaflet-popup' })
          .setLatLng(event.latlng)
          .setContent(html);
        currentMap.once('popupopen', function (popupEvent) {
          var element = popupEvent.popup.getElement();
          if (!element) return;
          element.querySelectorAll('[data-nowcasting-table]').forEach(function (button) {
            button.addEventListener('click', function () {
              if (typeof window.openAttrTableForLayer === 'function') {
                window.openAttrTableForLayer(button.dataset.nowcastingTable);
              }
            });
          });
        });
        popup.openOn(currentMap);
      });
    });
  }

  function registerAttributeTables() {
    if (typeof window.registerDynamicAttrTable !== 'function') return;
    Object.keys(layerConfigs).forEach(function (rawId) {
      var id = Number(rawId);
      var config = layerConfigs[id];
      window.registerDynamicAttrTable(PREFIX + id, {
        name: config.name,
        type: 'arcgis',
        url: SERVICE_URL + '/' + id + '/query',
        outFields: config.tableFields,
        props: config.tableFields,
        fieldAliases: fieldLabels,
        fieldFormatters: fieldFormatters
      });
    });
  }

  function arcGeometryToGeoJSON(geometry) {
    if (!geometry) return null;
    if (geometry.x != null && geometry.y != null) return { type: 'Point', coordinates: [geometry.x, geometry.y] };
    if (geometry.rings && geometry.rings.length) return { type: 'Polygon', coordinates: geometry.rings };
    if (geometry.paths && geometry.paths.length) {
      return geometry.paths.length === 1
        ? { type: 'LineString', coordinates: geometry.paths[0] }
        : { type: 'MultiLineString', coordinates: geometry.paths };
    }
    return null;
  }

  function fetchNowcastingFeatures(id, bounds) {
    var params = new URLSearchParams({
      geometry: [bounds.getWest(), bounds.getSouth(), bounds.getEast(), bounds.getNorth()].join(','),
      geometryType: 'esriGeometryEnvelope',
      inSR: '4326',
      spatialRel: 'esriSpatialRelIntersects',
      outFields: '*',
      returnGeometry: 'true',
      outSR: '4326',
      resultRecordCount: '500',
      f: 'json'
    });
    var baseUrl = SERVICE_URL + '/' + id + '/query?' + params.toString();
    function fetchPage(offset) {
      var url = baseUrl + '&resultOffset=' + offset;
      function getJson(target) {
        return fetch(target).then(function (response) {
          if (!response.ok) throw new Error('HTTP ' + response.status);
          return response.json();
        }).then(function (data) {
          if (data && data.error) throw new Error(data.error.message || 'ArcGIS query gagal');
          return data;
        });
      }
      return getJson(url).catch(function () { return getJson(CORS_PROXY + encodeURIComponent(url)); });
    }
    var collected = [];
    function next(offset, pageNumber) {
      return fetchPage(offset).then(function (data) {
        var page = data.features || [];
        collected = collected.concat(page.map(function (feature) {
          return {
            type: 'Feature',
            properties: feature.attributes || {},
            geometry: arcGeometryToGeoJSON(feature.geometry)
          };
        }).filter(function (feature) { return !!feature.geometry; }));
        if (page.length === 500 && (data.exceededTransferLimit || pageNumber === 0) && pageNumber < 5) {
          return next(offset + page.length, pageNumber + 1);
        }
        return collected;
      });
    }
    return next(0, 0);
  }

  function createNowcastingMapLayer(id, opacity) {
    return L.Layer.extend({
      options: { attribution: 'BMKG Nowcasting' },
      initialize: function () {
        this._nowcastingId = id;
        this._nowcastingOpacity = opacity;
        this._featureLayer = null;
        this._requestId = 0;
        this._refreshBound = this._refresh.bind(this);
      },
      onAdd: function (currentMap) {
        this._map = currentMap;
        if (!currentMap.getPane('bmkgNowcastingPane')) {
          currentMap.createPane('bmkgNowcastingPane');
          currentMap.getPane('bmkgNowcastingPane').style.zIndex = '450';
        }
        currentMap.on('moveend resize', this._refreshBound, this);
        this._featureLayer = L.geoJSON([], {
          pane: 'bmkgNowcastingPane',
          style: function (feature) {
            if (id === 2) {
              var kind = String((feature.properties || {}).tipearea || '').toLowerCase();
              var color = kind.indexOf('meluas') !== -1 ? '#facc15' : '#f97316';
              return { color: '#9a3412', weight: 1.6, opacity: 0.95, fillColor: color, fillOpacity: opacity * 0.52 };
            }
            return { color: id === 0 ? '#0e7490' : '#155e75', weight: id === 0 ? 1 : 1.25, opacity: 0.95, fill: false };
          }
        }).addTo(currentMap);
        this._refresh();
      },
      onRemove: function (currentMap) {
        currentMap.off('moveend resize', this._refreshBound, this);
        this._requestId += 1;
        if (this._featureLayer && currentMap.hasLayer(this._featureLayer)) currentMap.removeLayer(this._featureLayer);
        this._featureLayer = null;
        this._map = null;
      },
      _refresh: function () {
        if (!this._map) return;
        var requestId = ++this._requestId;
        var currentMap = this._map;
        fetchNowcastingFeatures(this._nowcastingId, currentMap.getBounds()).then(function (features) {
          if (!this._map || this._map !== currentMap || requestId !== this._requestId) return;
          this._featureLayer.clearLayers();
          this._featureLayer.addData({ type: 'FeatureCollection', features: features });
          this._featureLayer.bringToFront();
          if (!features.length) console.info('[BMKG Nowcasting] Tidak ada fitur pada area peta saat ini untuk layer ' + this._nowcastingId + '.');
        }.bind(this)).catch(function (error) {
          if (this._map === currentMap && requestId === this._requestId) {
            console.error('[BMKG Nowcasting] Gagal memuat geometri layer ' + this._nowcastingId + ':', error);
          }
        }.bind(this));
      }
    })();
  }

  window.toggleBmkgNowcastingLayer = function (key, visible) {
    var id = layerId(key);
    var currentMap = getMap();
    identifyRequest += 1;
    syncCheckboxes(key, visible);
    if (id === null || !currentMap || !window.L) return;

    var layer = layers.get(id);
    if (visible) {
      if (!layer) {
        layer = new (createNowcastingMapLayer(id, id === 2 ? 0.88 : 0.72))();
        layers.set(id, layer);
      }
      if (!currentMap.hasLayer(layer)) currentMap.addLayer(layer);
    } else if (layer && currentMap.hasLayer(layer)) {
      currentMap.removeLayer(layer);
    }
    installIdentifyHandler();
  };

  window.isBmkgNowcastingLayerActive = function (key) {
    var id = layerId(key);
    var currentMap = getMap();
    var layer = id === null ? null : layers.get(id);
    return !!(currentMap && layer && currentMap.hasLayer(layer));
  };

  document.querySelectorAll('input[data-nowcasting-layer]').forEach(function (input) {
    input.addEventListener('change', function () {
      window.toggleBmkgNowcastingLayer(input.dataset.nowcastingLayer, input.checked);
    });
  });

  registerAttributeTables();
  installIdentifyHandler();
})();
