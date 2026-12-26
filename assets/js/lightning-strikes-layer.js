(function () {
  'use strict';

  var ENDPOINT = 'https://inasiam.bmkg.go.id/api/lightningserver/strikes?last=15m';
  var PROXY = 'https://kta-cors-proxy.ms-ruang-imajinasi.workers.dev/?url=';
  var REFRESH_MS = 60000;
  var toggle = null;
  var status = null;
  var layer = null;
  var refreshTimer = null;
  var requestToken = 0;

  function escapeHtml(value) {
    return String(value == null || value === '' ? '-' : value).replace(/[&<>"']/g, function (char) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char];
    });
  }

  function number(value) {
    if (typeof value === 'string') value = value.trim().replace(',', '.');
    var result = Number(value);
    return Number.isFinite(result) ? result : null;
  }

  function pointFrom(record) {
    if (!record || typeof record !== 'object') return null;
    var props = record.properties && typeof record.properties === 'object'
      ? Object.assign({}, record, record.properties) : record;
    var coordinates = record.geometry && record.geometry.coordinates;
    var lat = coordinates && coordinates.length >= 2 ? number(coordinates[1]) : null;
    var lon = coordinates && coordinates.length >= 2 ? number(coordinates[0]) : null;
    if (lat === null) lat = number(props.lat != null ? props.lat : (props.latitude != null ? props.latitude : (props.Latitude != null ? props.Latitude : (props.strike_lat != null ? props.strike_lat : props.LAT))));
    if (lon === null) lon = number(props.lon != null ? props.lon : (props.lng != null ? props.lng : (props.longitude != null ? props.longitude : (props.Longitude != null ? props.Longitude : (props.strike_lon != null ? props.strike_lon : props.LON)))));
    if (lat === null || lon === null || Math.abs(lat) > 90 || Math.abs(lon) > 180) return null;
    return {
      lat: lat,
      lon: lon,
      time: props.time || props.timestamp || props.datetime || props.dateTime || props.date_time || props.strike_time || props.date || props.waktu || props.created_at || '',
      current: props.peak_current || props.peakCurrent || props.current || props.amplitude || props.intensity || props.kuat_arus || '',
      polarity: props.polarity || props.polarity_type || props.polaritas || '',
      type: props.type || props.strike_type || props.jenis || '',
      id: props.id || props.strike_id || props.uuid || ''
    };
  }

  function extractRecords(payload) {
    if (Array.isArray(payload)) {
      return payload.map(pointFrom).filter(Boolean);
    }
    if (!payload || typeof payload !== 'object') return [];
    if (payload.type === 'FeatureCollection' && Array.isArray(payload.features)) {
      return payload.features.map(pointFrom).filter(Boolean);
    }
    if (payload.type === 'Feature') {
      var single = pointFrom(payload);
      return single ? [single] : [];
    }
    var keys = ['strikes', 'data', 'results', 'result', 'records', 'features', 'points', 'items'];
    for (var i = 0; i < keys.length; i++) {
      if (payload[keys[i]] != null) {
        var found = extractRecords(payload[keys[i]]);
        if (found.length || Array.isArray(payload[keys[i]])) return found;
      }
    }
    var fallback = pointFrom(payload);
    return fallback ? [fallback] : [];
  }

  function requestJson(url, timeoutMs) {
    var controller = new AbortController();
    var timeout = setTimeout(function () { controller.abort(); }, timeoutMs);
    return fetch(url, { cache: 'no-store', signal: controller.signal })
      .then(function (response) {
        if (!response.ok) throw new Error('HTTP ' + response.status);
        return response.json();
      })
      .finally(function () { clearTimeout(timeout); });
  }

  function loadData() {
    return requestJson(ENDPOINT, 12000).catch(function () {
      return requestJson(PROXY + encodeURIComponent(ENDPOINT), 15000);
    });
  }

  function popupHtml(point) {
    var rows = [
      ['Waktu', point.time],
      ['Arus puncak', point.current],
      ['Polaritas', point.polarity],
      ['Jenis', point.type],
      ['Koordinat', point.lat.toFixed(4) + ', ' + point.lon.toFixed(4)]
    ].filter(function (row) { return row[1] !== '' && row[1] != null; });
    return '<div class="agol-popup wofi-lightning-popup">'
      + '<div class="agol-popup-header agol-modul wofi-lightning-popup-header">'
      + '<div class="agol-popup-badge"><span class="agol-popup-badge-dot"></span>Petir · BMKG</div>'
      + '<div class="agol-popup-title">Sambaran terdeteksi</div>'
      + '</div>'
      + '<div class="agol-popup-body"><div class="agol-popup-fields">'
      + rows.map(function (row) {
        return '<div class="agol-popup-field"><span class="agol-popup-field-label">' + escapeHtml(row[0]) + '</span>'
          + '<span class="agol-popup-field-value">' + escapeHtml(row[1]) + '</span></div>';
      }).join('')
      + '</div></div>'
      + '<div class="agol-popup-footer"><span>Sumber: BMKG InaSIAM · data 15 menit terakhir</span></div>'
      + '</div>';
  }

  function render(records) {
    layer.clearLayers();
    records.forEach(function (point) {
      var marker = window.L.marker([point.lat, point.lon], {
        pane: 'markerPane',
        keyboard: true,
        icon: window.L.divIcon({
          className: 'wofi-lightning-icon-wrap',
          html: '<span class="wofi-lightning-marker" aria-hidden="true">⚡</span>',
          iconSize: [22, 22],
          iconAnchor: [11, 11],
          popupAnchor: [0, -10]
        })
      });
      marker.bindPopup(popupHtml(point), { className: 'agol-leaflet-popup wofi-lightning-popup-shell', maxWidth: 320 });
      layer.addLayer(marker);
    });
    var count = new Intl.NumberFormat('id-ID').format(records.length);
    setStatus(count, false, records.length ? count + ' sambaran petir, diperbarui sekarang.' : 'Tidak ada sambaran dalam 15 menit terakhir.');
  }

  function setStatus(message, isError, detail) {
    if (!status) return;
    status.textContent = message;
    status.title = detail || message;
    status.classList.toggle('is-error', !!isError);
  }

  function refresh() {
    var token = ++requestToken;
    setStatus('…', false, 'Memuat data sambaran petir.');
    loadData().then(function (payload) {
      if (token !== requestToken || !toggle.checked) return;
      render(extractRecords(payload));
    }).catch(function () {
      if (token !== requestToken || !toggle.checked) return;
      setStatus('!', true, 'Data sambaran petir belum dapat dimuat.');
    });
  }

  function setEnabled(enabled) {
    if (enabled) {
      if (!window.map || !window.L) {
        toggle.checked = false;
        setStatus('!', true, 'Peta belum siap. Coba lagi sebentar.');
        return;
      }
      if (!layer) layer = window.L.layerGroup();
      if (!window.map.hasLayer(layer)) layer.addTo(window.map);
      refresh();
      refreshTimer = setInterval(refresh, REFRESH_MS);
    } else {
      requestToken++;
      if (refreshTimer) clearInterval(refreshTimer);
      refreshTimer = null;
      if (layer && window.map && window.map.hasLayer(layer)) window.map.removeLayer(layer);
      if (status) {
        status.textContent = '';
        status.removeAttribute('title');
        status.classList.remove('is-error');
      }
    }
  }

  function init() {
    toggle = document.getElementById('wofiLightningToggle');
    status = document.getElementById('wofiLightningStatus');
    if (!toggle || toggle.dataset.lightningBound) return;
    toggle.dataset.lightningBound = 'true';
    toggle.addEventListener('change', function () { setEnabled(toggle.checked); });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true });
  else init();
})();
