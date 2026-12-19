(function () {
  'use strict';

  var LAYER_ID = 'pulaukecil-big-kkp';
  var API_SCRIPT = 'https://warm-bienenstitch-e6b19b.netlify.app/data/webmap_pulaukecil3_1.js';
  var FALLBACK_SCRIPT = 'assets/data/pulaukecil.js';
  var activeLayer = null;
  var loadPromise = null;
  var isActive = false;
  var searchMarker = null;
  var searchRecenterTimer = null;

  function loadScript(url) {
    return new Promise(function (resolve, reject) {
      window.json_webmap_pulaukecil3_1 = undefined;
      var script = document.createElement('script');
      script.src = url;
      script.onload = function () {
        var data = window.json_webmap_pulaukecil3_1;
        if (data && Array.isArray(data.features)) resolve(data);
        else reject(new Error('Sumber tidak memiliki daftar fitur pulau kecil yang valid.'));
      };
      script.onerror = function () {
        reject(new Error('Sumber data pulau kecil gagal dimuat: ' + url));
      };
      document.head.appendChild(script);
    });
  }

  function loadData() {
    if (window.json_webmap_pulaukecil3_1) return Promise.resolve(window.json_webmap_pulaukecil3_1);
    if (loadPromise) return loadPromise;

    loadPromise = loadScript(API_SCRIPT).catch(function (apiError) {
      console.warn('[Pulau Kecil] API gagal; memakai data lokal sebagai fallback.', apiError);
      return loadScript(FALLBACK_SCRIPT);
    }).catch(function (fallbackError) {
      loadPromise = null;
      throw fallbackError;
    });
    return loadPromise;
  }

  function popupContent(properties) {
    var box = document.createElement('div');
    box.className = 'agol-popup pulaukecil-popup';

    var header = document.createElement('div');
    header.className = 'agol-popup-header agol-geo-kawasan';
    var badge = document.createElement('div');
    badge.className = 'agol-popup-badge';
    var dot = document.createElement('span');
    dot.className = 'agol-popup-badge-dot';
    dot.style.background = '#0f766e';
    dot.setAttribute('aria-hidden', 'true');
    badge.append(dot, document.createTextNode('BIG · KKP'));
    var title = document.createElement('div');
    title.className = 'agol-popup-title';
    title.textContent = properties.NAMA_PULAU || 'Pulau kecil';
    header.append(badge, title);
    box.appendChild(header);

    var body = document.createElement('div');
    body.className = 'agol-popup-body';
    var fields = document.createElement('div');
    fields.className = 'agol-popup-fields';

    Object.keys(properties).forEach(function (key) {
      if (key === 'SUMBER') return;
      var rawValue = properties[key];
      if (rawValue == null || rawValue === '' || rawValue === '-') return;
      var row = document.createElement('div');
      row.className = 'agol-popup-field';
      var label = document.createElement('span');
      label.className = 'agol-popup-field-label';
      label.textContent = key.replace(/_/g, ' ');
      var value = document.createElement('span');
      value.className = 'agol-popup-field-value';
      value.textContent = typeof rawValue === 'number' ? rawValue.toLocaleString('id-ID', { maximumFractionDigits: 6 }) : String(rawValue);
      row.append(label, value);
      fields.appendChild(row);
    });
    body.appendChild(fields);
    box.appendChild(body);

    var footer = document.createElement('div');
    footer.className = 'agol-popup-footer';
    var source = document.createElement('span');
    source.textContent = 'Sumber: ' + (properties.SUMBER || 'BIG · KKP');
    footer.appendChild(source);
    box.appendChild(footer);
    return box;
  }

  function normalizeSearch(value) {
    return String(value || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  }

  window.searchPulauKecil = function (query, tokens) {
    return loadData().then(function (data) {
      var normalizedQuery = normalizeSearch(query).trim();
      var searchTokens = (tokens || normalizedQuery.split(/\s+/)).map(normalizeSearch).filter(function (token) { return token.length >= 2; });
      if (!normalizedQuery) return [];
      var matches = [];
      data.features.forEach(function (feature) {
        var properties = feature.properties || {};
        var name = String(properties.NAMA_PULAU || '');
        var searchText = normalizeSearch([
          name, properties.NAMMAP, properties.NAMGAZ, properties.ALIAS,
          properties.PROVINSI, properties.KABUPATEN, properties.KECAMATAN,
          properties.DESA, properties.ID_PULAU
        ].filter(Boolean).join(' '));
        var exact = searchText.includes(normalizedQuery);
        if (!exact && (!searchTokens.length || !searchTokens.every(function (token) { return searchText.includes(token); }))) return;
        var latlng = featureLatLng(feature);
        if (!latlng) return;
        matches.push({
          type: 'pulau-kecil',
          name: name || properties.NAMMAP || 'Pulau kecil',
          provinsi: properties.PROVINSI,
          kabupaten: properties.KABUPATEN,
          kecamatan: properties.KECAMATAN,
          latlng: latlng,
          feature: feature,
          rank: normalizeSearch(name) === normalizedQuery ? 0 : normalizeSearch(name).indexOf(normalizedQuery) === 0 ? 1 : exact ? 2 : 3
        });
      });
      return matches.sort(function (a, b) { return a.rank - b.rank || a.name.localeCompare(b.name, 'id'); })
        .slice(0, 8).map(function (item) { delete item.rank; return item; });
    });
  };

  window.showPulauKecilSearchResult = function (item) {
    if (!item || !item.latlng || !window.map) return false;
    if (searchMarker && window.map.hasLayer(searchMarker)) window.map.removeLayer(searchMarker);
    var properties = item.feature && item.feature.properties || {};
    searchMarker = L.marker(item.latlng, {
      title: item.name || 'Pulau kecil',
      zIndexOffset: 1200
    }).addTo(window.map);
    searchMarker.bindPopup(function () { return popupContent(properties); });
    searchMarker.openPopup();
    var m = window.map;
    var recenter = function () {
      if (searchRecenterTimer) {
        window.clearTimeout(searchRecenterTimer);
        searchRecenterTimer = null;
      }
      if (window.SheetDrag && typeof window.SheetDrag.pusatkanUlangDiAreaTerlihat === 'function') {
        window.SheetDrag.pusatkanUlangDiAreaTerlihat(m);
      }
    };
    if (searchRecenterTimer) window.clearTimeout(searchRecenterTimer);
    if (m.once) m.once('moveend', recenter);
    m.flyTo(item.latlng, Math.max(m.getZoom(), 14), { duration: 0.7 });
    searchRecenterTimer = window.setTimeout(recenter, 900);
    return true;
  };

  function firstCoordinate(geometry) {
    var value = geometry && geometry.coordinates;
    while (Array.isArray(value) && value.length) {
      if (typeof value[0] === 'number') return value;
      value = value[0];
    }
    return null;
  }

  function featureLatLng(feature) {
    var properties = feature.properties || {};
    var lng = parseFloat(properties.X);
    var lat = parseFloat(properties.Y);
    if (!isFinite(lat) || !isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) {
      var coordinate = firstCoordinate(feature.geometry);
      if (!coordinate) return null;
      lng = Number(coordinate[0]);
      lat = Number(coordinate[1]);
    }
    return isFinite(lat) && isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180 ? [lat, lng] : null;
  }

  function buildLayer(data) {
    var layer = typeof L.markerClusterGroup === 'function'
      ? L.markerClusterGroup({ maxClusterRadius: 45, showCoverageOnHover: false })
      : L.featureGroup();
    var bounds = L.latLngBounds([]);

    data.features.forEach(function (feature) {
      var latlng = featureLatLng(feature);
      if (!latlng) return;
      var properties = feature.properties || {};
      var marker = L.marker(latlng, { title: properties.NAMA_PULAU || 'Pulau kecil' });
      marker.bindPopup(function () { return popupContent(properties); });
      layer.addLayer(marker);
      bounds.extend(latlng);
    });
    layer._pulauKecilBounds = bounds;
    return layer;
  }

  function registerAttributeTable() {
    if (typeof window.registerDynamicAttrTable !== 'function') return;
    window.registerDynamicAttrTable(LAYER_ID, {
      name: 'Pulau kecil Indonesia (BIG · KKP)',
      type: 'vector',
      getFeaturesAsync: function () {
        return loadData().then(function (data) {
          return data.features.map(function (feature) {
            var row = Object.assign({}, feature.properties || {});
            row._ll = featureLatLng(feature);
            return row;
          });
        });
      },
      getLatLng: function (feature) { return feature && feature._ll; }
    });
  }

  window.isDynamicCatalogLayerActive = function (key) {
    return key === LAYER_ID && isActive;
  };

  window.toggleDynamicCatalogLayer = function (key, enabled) {
    if (key !== LAYER_ID) return;
    isActive = !!enabled;
    if (!isActive) {
      if (activeLayer && window.map && window.map.hasLayer(activeLayer)) window.map.removeLayer(activeLayer);
      return;
    }
    if (activeLayer) {
      if (window.map && !window.map.hasLayer(activeLayer)) activeLayer.addTo(window.map);
      return;
    }

    loadData().then(function (data) {
      if (!isActive || !window.map) return;
      activeLayer = buildLayer(data).addTo(window.map);
      var bounds = activeLayer._pulauKecilBounds || activeLayer.getBounds();
      if (bounds && bounds.isValid()) window.map.fitBounds(bounds, { padding: [24, 24], maxZoom: 6, animate: true, duration: 0.7 });
    }).catch(function (error) {
      isActive = false;
      if (typeof window.setLayerCatalogCheckboxState === 'function') {
        window.setLayerCatalogCheckboxState(LAYER_ID, false);
      }
      console.error('[Pulau Kecil] Gagal menampilkan layer:', error);
      if (typeof window.showToast === 'function') window.showToast(error.message, 'error');
    });
  };

  function registerCatalogLayer() {
    registerAttributeTable();
    if (typeof window.registerDynamicLayerCategory !== 'function') return;
    window.registerDynamicLayerCategory({
      signature: 'pulaukecil-big-kkp',
      title: 'Pulau Kecil',
      insertAfter: 'Batas & Referensi Wilayah',
      subcat: 'BIG · KKP',
      layers: [{ id: LAYER_ID, label: 'Pulau kecil Indonesia (BIG · KKP)', dynamicKey: LAYER_ID, dynamicAttrTable: true }]
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', registerCatalogLayer, { once: true });
  } else {
    registerCatalogLayer();
  }
})();
