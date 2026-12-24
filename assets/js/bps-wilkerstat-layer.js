(function () {
  'use strict';

  var ID = 'bps-wilkerstat-desa-2025';
  var URL = 'https://sig.bps.go.id/geoapi/proxy.php?https://geoserver.bps.go.id/wilkerstat/wms';
  var active = null;
  var selectedPopup = null;
  var selectedPolygon = null;
  var requestController = null;
  var requestNumber = 0;

  window.toggleBpsWilkerstatLayer = function (visible) {
    if (!window.map || !window.L) return;
    if (visible) {
      if (!active) {
        active = L.tileLayer.wms(URL, {
          layers: 'wilkerstat:desa_2025_1',
          styles: 'wilkerstat:desa',
          format: 'image/png',
          transparent: true,
          version: '1.3.0',
          key: 'aanganteng',
          opacity: 0.82,
          minZoom: 9,
          maxZoom: 22,
          attribution: 'Wilkerstat Desa 2025 · Badan Pusat Statistik (BPS)'
        });
        active.on('tileerror', function (event) {
          console.warn('[Wilkerstat BPS] Tile gagal dimuat', event && event.tile && event.tile.src);
        });
      }
      if (!window.map.hasLayer(active)) active.addTo(window.map);
      if (!selectedPopup) selectedPopup = L.popup({ closeButton: true, autoPan: true, closeOnClick: true, className: 'agol-popup-container' });
      window.map.off('click', handleMapClick);
      window.map.on('click', handleMapClick);
    } else {
      window.map.off('click', handleMapClick);
      if (requestController) requestController.abort();
      if (selectedPopup && window.map.hasLayer(selectedPopup)) window.map.closePopup(selectedPopup);
      clearSelectedPolygon();
      if (active && window.map.hasLayer(active)) window.map.removeLayer(active);
    }
  };

  function escapeHtml(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, function (character) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[character];
    });
  }

  function findVillageName(properties) {
    var props = properties || {};
    var keys = Object.keys(props);
    var candidates = ['nmdesa', 'nama_desa', 'namadesa', 'nm_desa', 'desa', 'namobj', 'name', 'label'];
    for (var i = 0; i < candidates.length; i++) {
      var key = keys.find(function (candidate) { return candidate.toLowerCase().replace(/[^a-z0-9]/g, '') === candidates[i].replace(/[^a-z0-9]/g, ''); });
      if (key && props[key] != null && String(props[key]).trim()) return String(props[key]).trim();
    }
    var fallback = keys.find(function (key) { return /desa/i.test(key) && props[key] != null && String(props[key]).trim(); });
    return fallback ? String(props[fallback]).trim() : '';
  }

  function makePopupHtml(properties) {
    var name = findVillageName(properties);
    if (!name) return '';
    var rows = '<div class="agol-popup-field"><span class="agol-popup-field-label">Tahun data</span>'
      + '<span class="agol-popup-field-value">2025</span></div>';
    var labels = [
      { match: /^(kd|kode)(desa|desaid)?$/i, label: 'Kode desa' },
      { match: /^(nmkec|namakec|kecamatan)$/i, label: 'Kecamatan' },
      { match: /^(nmkab|namakab|kabupaten|kota)$/i, label: 'Kabupaten/kota' },
      { match: /^(nmprov|namaprov|provinsi)$/i, label: 'Provinsi' }
    ];
    Object.keys(properties || {}).forEach(function (key) {
      var value = properties[key];
      var descriptor = labels.find(function (item) { return item.match.test(key); });
      if (!descriptor || value == null || String(value).trim() === '') return;
      rows += '<div class="agol-popup-field"><span class="agol-popup-field-label">' + escapeHtml(descriptor.label)
        + '</span><span class="agol-popup-field-value">' + escapeHtml(value) + '</span></div>';
    });
    return '<div class="agol-popup">'
      + '<div class="agol-popup-header agol-geo-geostruktur">'
      + '<div class="agol-popup-badge"><span class="agol-popup-badge-dot" style="background:#93c5fd;"></span>BPS · Wilkerstat 2025</div>'
      + '<div class="agol-popup-title">' + escapeHtml(name) + '</div></div>'
      + '<div class="agol-popup-body"><div class="agol-popup-fields">' + rows + '</div></div>'
      + '<div class="agol-popup-footer"><span>Sumber: Badan Pusat Statistik (BPS)</span></div></div>';
  }

  function clearSelectedPolygon() {
    if (selectedPolygon && window.map && window.map.hasLayer(selectedPolygon)) window.map.removeLayer(selectedPolygon);
    selectedPolygon = null;
  }

  function showSelectedPolygon(feature) {
    clearSelectedPolygon();
    if (!feature || !feature.geometry || !window.map) return;
    selectedPolygon = L.geoJSON(feature, {
      interactive: false,
      style: { color: '#b91c1c', weight: 4, opacity: 1, fillColor: '#ef2020', fillOpacity: 0.68 }
    }).addTo(window.map);
    if (selectedPolygon.bringToFront) selectedPolygon.bringToFront();
  }

  function fetchFeatureGeometry(feature, signal) {
    if (feature && feature.geometry) return Promise.resolve(feature);
    if (!feature) return Promise.resolve(feature);
    var properties = feature.properties || {};
    var featureId = feature.id || properties.fid || properties.gid || properties.id || properties.objectid || properties.ogc_fid;
    var wfsUrl = 'https://sig.bps.go.id/geoapi/proxy.php?https://geoserver.bps.go.id/wilkerstat/ows';
    var attempts = [];
    if (featureId) {
      attempts.push({ service: 'WFS', version: '1.1.0', request: 'GetFeature', typeName: 'wilkerstat:desa_2025_1', featureID: String(featureId), outputFormat: 'application/json', key: 'aanganteng' });
      attempts.push({ service: 'WFS', version: '1.0.0', request: 'GetFeature', typeName: 'wilkerstat:desa_2025_1', featureId: String(featureId), outputFormat: 'application/json', key: 'aanganteng' });
    }
    var codeClauses = Object.keys(properties).filter(function (key) {
      return /^kd(prov|kab|kec|desa)$/i.test(key.replace(/[^a-z0-9]/gi, '')) && properties[key] != null && String(properties[key]).trim() !== '';
    }).map(function (key) {
      return key + "='" + String(properties[key]).replace(/'/g, "''") + "'";
    });
    if (codeClauses.length) {
      attempts.push({ service: 'WFS', version: '1.1.0', request: 'GetFeature', typeName: 'wilkerstat:desa_2025_1', CQL_FILTER: codeClauses.join(' AND '), outputFormat: 'application/json', key: 'aanganteng' });
    }
    function requestAttempt(index) {
      if (index >= attempts.length) return Promise.resolve(feature);
      var params = new URLSearchParams(attempts[index]);
      return fetch(wfsUrl + '&' + params.toString(), { headers: { Accept: 'application/json' }, signal: signal, cache: 'no-store' })
        .then(function (response) { if (!response.ok) throw new Error('HTTP ' + response.status); return response.json(); })
        .then(function (json) {
          var geometryFeature = json && Array.isArray(json.features) ? json.features.find(function (item) { return item && item.geometry; }) : null;
          if (!geometryFeature) return requestAttempt(index + 1);
          geometryFeature.properties = Object.assign({}, feature.properties || {}, geometryFeature.properties || {});
          return geometryFeature;
        })
        .catch(function (error) {
          if (error && error.name === 'AbortError') throw error;
          return requestAttempt(index + 1);
        });
    }
    return requestAttempt(0);
  }

  function handleMapClick(event) {
    if (!active || !window.map.hasLayer(active)) return;
    clearSelectedPolygon();
    if (selectedPopup && window.map.hasLayer(selectedPopup)) window.map.closePopup(selectedPopup);
    var size = window.map.getSize();
    var point = window.map.latLngToContainerPoint(event.latlng);
    var sw = window.map.options.crs.project(window.map.getBounds().getSouthWest());
    var ne = window.map.options.crs.project(window.map.getBounds().getNorthEast());
    var params = new URLSearchParams({
      service: 'WMS', version: '1.3.0', request: 'GetFeatureInfo',
      layers: 'wilkerstat:desa_2025_1', query_layers: 'wilkerstat:desa_2025_1',
      styles: 'wilkerstat:desa', info_format: 'application/json', feature_count: '1',
      key: 'aanganteng', crs: 'EPSG:3857', width: String(size.x), height: String(size.y),
      bbox: [sw.x, sw.y, ne.x, ne.y].join(','), i: String(Math.max(0, Math.min(size.x - 1, Math.round(point.x)))),
      j: String(Math.max(0, Math.min(size.y - 1, Math.round(point.y))))
    });
    if (requestController) requestController.abort();
    requestController = new AbortController();
    var currentRequest = ++requestNumber;
    fetch(URL + '&' + params.toString(), { headers: { Accept: 'application/json' }, signal: requestController.signal, cache: 'no-store' })
      .then(function (response) { if (!response.ok) throw new Error('HTTP ' + response.status); return response.json(); })
      .then(function (json) {
        if (currentRequest !== requestNumber || !window.map.hasLayer(active)) return;
        var feature = json && Array.isArray(json.features) ? json.features[0] : null;
        return fetchFeatureGeometry(feature, requestController.signal).then(function (fullFeature) {
          if (currentRequest !== requestNumber || !window.map.hasLayer(active)) return;
          var html = fullFeature && makePopupHtml(fullFeature.properties);
          if (!html) return;
          showSelectedPolygon(fullFeature);
          selectedPopup.setLatLng(event.latlng).setContent(html).openOn(window.map);
        });
      })
      .catch(function (error) { if (!error || error.name !== 'AbortError') console.warn('[Wilkerstat BPS] Detail desa tidak tersedia.', error); });
  }

  window.isBpsWilkerstatLayerActive = function () {
    return !!(active && window.map && window.map.hasLayer(active));
  };

  window.BPS_WILKERSTAT_CATALOG_ID = ID;
}());
