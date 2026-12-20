(function () {
  'use strict';

  var API_URL = 'https://opsroom.sipongidata.my.id/api/aqms';
  var PROXY_URL = 'https://kta-cors-proxy.ms-ruang-imajinasi.workers.dev/?url=';
  var checkboxId = 'toggleSipongiAqms';
  var markerLayer = L.layerGroup();
  var visible = false;
  var loaded = false;
  var requestSeq = 0;

  function setInfo(message) {
    var info = document.getElementById('sipongiAqmsInfo');
    if (info) info.textContent = message;
  }

  function escapeHtml(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, function (char) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char];
    });
  }

  function normalizedKeys(record) {
    var result = Object.create(null);
    Object.keys(record || {}).forEach(function (key) {
      result[key.toLowerCase().replace(/[^a-z0-9]/g, '')] = record[key];
    });
    return result;
  }

  function pickNumber(values, keys) {
    for (var i = 0; i < keys.length; i++) {
      var value = values[keys[i]];
      if (value != null && value !== '' && Number.isFinite(Number(value))) return Number(value);
    }
    return null;
  }

  function findNumberDeep(record, keys, depth) {
    if (!record || typeof record !== 'object' || depth > 3) return null;
    var values = normalizedKeys(record);
    var direct = pickNumber(values, keys);
    if (Number.isFinite(direct)) return direct;
    var names = Object.keys(record);
    for (var i = 0; i < names.length; i++) {
      var value = record[names[i]];
      if (value && typeof value === 'object') {
        var nested = findNumberDeep(value, keys, depth + 1);
        if (Number.isFinite(nested)) return nested;
      }
    }
    return null;
  }

  function pointFor(record, feature) {
    var props = record && record.properties ? record.properties : record;
    var values = normalizedKeys(props);
    var coordinates = feature && feature.geometry && feature.geometry.coordinates;
    var locationValue = values.location || values.lokasi || values.position || values.coordinate || values.koordinat;
    var location = locationValue && typeof locationValue === 'object' ? normalizedKeys(locationValue) : null;
    var lat = pickNumber(values, ['lat', 'latitude', 'y', 'latitudest', 'latitudevalue']);
    var lon = pickNumber(values, ['lon', 'lng', 'long', 'longitude', 'x', 'longitudevalue']);
    if (location) {
      if (!Number.isFinite(lat)) lat = pickNumber(location, ['lat', 'latitude', 'y']);
      if (!Number.isFinite(lon)) lon = pickNumber(location, ['lon', 'lng', 'long', 'longitude', 'x']);
      if (!coordinates && Array.isArray(location.coordinates)) coordinates = location.coordinates;
    }
    if (!coordinates && Array.isArray(values.coordinates)) coordinates = values.coordinates;
    if ((!Number.isFinite(lat) || !Number.isFinite(lon)) && coordinates && coordinates.length >= 2) {
      lon = Number(coordinates[0]);
      lat = Number(coordinates[1]);
    }
    if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) return null;
    return { lat: lat, lon: lon };
  }

  function recordsFrom(payload) {
    if (Array.isArray(payload)) return payload.reduce(function (all, item) { return all.concat(recordsFrom(item)); }, []);
    if (!payload || typeof payload !== 'object') return [];
    if (payload.type === 'Feature' && payload.geometry) return [{ properties: payload.properties || {}, geometry: payload.geometry }];
    if (pointFor(payload, payload)) return [payload];

    var preferred = ['data', 'results', 'result', 'stations', 'aqms', 'items', 'features', 'records'];
    for (var i = 0; i < preferred.length; i++) {
      if (payload[preferred[i]] != null) {
        var found = recordsFrom(payload[preferred[i]]);
        if (found.length) return found;
      }
    }
    return Object.keys(payload).reduce(function (all, key) {
      var child = payload[key];
      if (Array.isArray(child)) return all.concat(recordsFrom(child));
      if (child && typeof child === 'object') return all.concat(recordsFrom(child));
      return all;
    }, []);
  }

  function numberText(value) {
    return value == null ? '–' : value.toLocaleString('id-ID', { maximumFractionDigits: 1 });
  }

  function aqmsValue(record) {
    var props = record && record.properties ? record.properties : record;
    var values = normalizedKeys(props);
    return findNumberDeep(props, ['aqms', 'aqmsvalue', 'valueaqms', 'nilaiaqms', 'value', 'nilai', 'ispu', 'aqi', 'pm25', 'pm10'], 0);
  }

  function stationName(record) {
    var props = record && record.properties ? record.properties : record;
    var values = normalizedKeys(props);
    var candidates = ['namastasiun', 'namalokasi', 'stationname', 'station', 'nama', 'lokasi', 'location', 'site'];
    for (var i = 0; i < candidates.length; i++) {
      if (values[candidates[i]] != null && String(values[candidates[i]]).trim()) return String(values[candidates[i]]);
    }
    return 'Stasiun AQMS';
  }

  function popupHtml(record, point, value) {
    var props = record && record.properties ? record.properties : record;
    var rows = Object.keys(props || {}).filter(function (key) {
      return key.toLowerCase() !== 'geometry' && props[key] != null && typeof props[key] !== 'object';
    }).map(function (key) {
      var label = key.replace(/[_-]+/g, ' ').replace(/\b\w/g, function (letter) { return letter.toUpperCase(); });
      return '<div class="agol-popup-field"><span class="agol-popup-field-label">' + escapeHtml(label) + '</span>' +
        '<span class="agol-popup-field-value">' + escapeHtml(props[key]) + '</span></div>';
    }).join('');
    var valueRow = '<div class="agol-popup-field"><span class="agol-popup-field-label">AQMS</span>' +
      '<span class="agol-popup-field-value"><strong>' + escapeHtml(numberText(value)) + '</strong></span></div>';
    var coordinateRow = '<div class="agol-popup-field"><span class="agol-popup-field-label">Koordinat</span>' +
      '<span class="agol-popup-field-value">' + point.lat.toFixed(5) + ', ' + point.lon.toFixed(5) + '</span></div>';
    return '<div class="agol-popup aqms-agol-popup">' +
      '<div class="agol-popup-header agol-geo-geostruktur">' +
      '<div class="agol-popup-badge"><span class="agol-popup-badge-dot" style="background:#34d399;"></span>SiPongi · AQMS</div>' +
      '<div class="agol-popup-title">' + escapeHtml(stationName(record)) + '</div>' +
      '</div><div class="agol-popup-body"><div class="agol-popup-fields">' + valueRow + rows + coordinateRow + '</div></div>' +
      '<div class="agol-popup-footer"><span>Sumber: SiPongi</span></div></div>';
  }

  function makeMarker(record) {
    var point = pointFor(record, record);
    if (!point) return null;
    var value = aqmsValue(record);
    var display = numberText(value);
    var marker = L.marker([point.lat, point.lon], {
      icon: L.divIcon({
        className: 'aqms-value-marker-wrap',
        html: '<span class="aqms-value-marker">' + escapeHtml(display) + '</span>',
        iconSize: [54, 30],
        iconAnchor: [27, 15]
      }),
      title: stationName(record),
      keyboard: true
    });
    marker.bindPopup(popupHtml(record, point, value), { maxWidth: 340, className: 'aqms-leaflet-popup' });
    return marker;
  }

  function requestJson(url) {
    return fetch(url).then(function (response) {
      if (!response.ok) throw new Error('HTTP ' + response.status);
      return response.json();
    });
  }

  function fetchAqms() {
    return requestJson(API_URL).catch(function (directError) {
      return requestJson(PROXY_URL + encodeURIComponent(API_URL)).catch(function () { throw directError; });
    });
  }

  function loadLayer() {
    var seq = ++requestSeq;
    setInfo('Memuat data AQMS SiPongi…');
    fetchAqms().then(function (payload) {
      if (seq !== requestSeq) return;
      var records = recordsFrom(payload);
      markerLayer.clearLayers();
      records.forEach(function (record) {
        var marker = makeMarker(record);
        if (marker) markerLayer.addLayer(marker);
      });
      loaded = true;
      if (visible && !map.hasLayer(markerLayer)) markerLayer.addTo(map);
      var count = markerLayer.getLayers().length;
      setInfo(count ? count + ' stasiun AQMS ditampilkan' : 'Data diterima, tetapi koordinat stasiun tidak dikenali');
      if (!count) console.warn('[SiPongi AQMS] Tidak ada stasiun dengan koordinat valid.', payload);
    }).catch(function (error) {
      if (seq === requestSeq) {
        setInfo('Gagal memuat AQMS. Coba centang ulang.');
        console.error('[SiPongi AQMS] Gagal memuat data:', error);
      }
    });
  }

  function setVisible(enabled) {
    visible = !!enabled;
    [checkboxId, 'toggleSipongiAqmsHotspot'].forEach(function (id) {
      var checkbox = document.getElementById(id);
      if (!checkbox) return;
      if (checkbox.tagName === 'BUTTON') {
        checkbox.setAttribute('aria-pressed', visible ? 'true' : 'false');
        checkbox.classList.toggle('active', visible);
      } else checkbox.checked = visible;
    });
    if (visible) {
      setInfo('Memuat data AQMS SiPongi…');
      if (loaded) markerLayer.addTo(map);
      else loadLayer();
    } else {
      requestSeq += 1;
      if (map.hasLayer(markerLayer)) map.removeLayer(markerLayer);
      setInfo('Nilai AQMS dan detail stasiun');
    }
  }

  window.toggleSipongiAqms = setVisible;
  window.sipongiAqmsLayerObj = markerLayer;
  window.setInterval(function () {
    if (visible) loadLayer();
  }, 30 * 60 * 1000);

  document.addEventListener('DOMContentLoaded', function () {
    [checkboxId, 'toggleSipongiAqmsHotspot'].forEach(function (id) {
      var checkbox = document.getElementById(id);
      if (!checkbox) return;
      if (checkbox.tagName === 'BUTTON') checkbox.addEventListener('click', function () { setVisible(!visible); });
      else checkbox.addEventListener('change', function () { setVisible(checkbox.checked); });
    });
  });
})();
