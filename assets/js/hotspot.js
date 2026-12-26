(function () {
  'use strict';

  var HOTSPOT_API = 'https://opsroom.sipongidata.my.id/api/opsroom/indoHotspot?wilayah=IN&filterperiode=false&from=&to=&late=24&satelit[]=NASA-MODIS&satelit[]=NASA-NOAA20&satelit[]=NASA-NOAA21&confidence[]=low&confidence[]=medium&confidence[]=high&provinsi=&kabkota=';

  var heatmapLayer = null;
  var hotspotMarkerGroup = null;
  var hotspotLegendControl = null;
  var hotspotMarkersVisible = true;
  var hotspotDataLoaded = false;
  var hotspotFeatures = [];
  var hotspotLoadPending = false;
  var hotspotPendingCallbacks = [];
  var spartanRun = null;
  var spartanIndex = 'fwi';
  var spartanModel = 'spartanobs';
  var spartanDate = null;
  var spartanVisible = false;
  var spartanRequestId = 0;
  var spartanOverlayPane = map.getPane('spartanOverlayPane') || map.createPane('spartanOverlayPane');
  spartanOverlayPane.style.zIndex = '450';
  var spartanLayer = L.tileLayer('', {
    pane: 'spartanOverlayPane',
    tileSize: 256,
    minZoom: 0,
    maxZoom: 12,
    maxNativeZoom: 8,
    opacity: 0.62,
    tms: true,
    attribution: 'Indeks kebakaran © BMKG SPARTAN'
  });
  var spartanGetTileUrl = spartanLayer.getTileUrl.bind(spartanLayer);
  spartanLayer.getTileUrl = function (coords) {
    return spartanGetTileUrl(coords);
  };

  function spartanRunStamp(date) {
    return date.getUTCFullYear().toString() +
      String(date.getUTCMonth() + 1).padStart(2, '0') +
      String(date.getUTCDate()).padStart(2, '0') + '0000';
  }

  function spartanTileUrl(model, index, run, valid, z, x, y) {
    return 'https://spartan.bmkg.go.id/map/rgb_req/' + model + '/' + index + '/0/' + run + '/' + valid + '/' + z + '/' + x + '/' + y + '.png';
  }

  function spartanProxyTileUrl(url) {
    // Spartan tiles are rendered as Leaflet <img> elements, so CORS is not
    // needed. Requesting them through the Worker causes BMKG to return 403.
    return url;
  }

  function spartanRequestUrl(upstreamUrl) {
    return upstreamUrl;
  }

  function checkSpartanRun(model, run) {
    return new Promise(function (resolve) {
      var image = new Image();
      var settled = false;
      var timer = window.setTimeout(function () {
        if (settled) return;
        settled = true;
        image.src = '';
        resolve(false);
      }, 4000);
      function finish(ok) {
        if (settled) return;
        settled = true;
        window.clearTimeout(timer);
        resolve(ok);
      }
      image.onload = function () { finish(true); };
      image.onerror = function () { finish(false); };
      image.src = spartanRequestUrl(spartanTileUrl(model, 'fwi', run, run, 5, 28, 14) + '?probe=' + Date.now());
    });
  }

  function populateSpartanDates() {
    var dateSelect = document.getElementById('spartanOverlayDate');
    if (!dateSelect || !spartanRun) return;
    var base = new Date(Date.UTC(
      Number(spartanRun.slice(0, 4)), Number(spartanRun.slice(4, 6)) - 1, Number(spartanRun.slice(6, 8))
    ));
    var optionCount = 8;
    var direction = spartanModel === 'spartan' ? 1 : -1;
    dateSelect.innerHTML = '';
    for (var offset = 0; offset < optionCount; offset++) {
      var date = new Date(base.getTime() + direction * offset * 86400000);
      var stamp = spartanRunStamp(date);
      var option = document.createElement('option');
      option.value = stamp;
      option.textContent = date.toLocaleDateString('id-ID', { timeZone: 'UTC', day: 'numeric', month: 'long', year: 'numeric' });
      dateSelect.appendChild(option);
    }
    dateSelect.disabled = false;
    if (!spartanDate || !Array.prototype.some.call(dateSelect.options, function (item) { return item.value === spartanDate; })) {
      spartanDate = dateSelect.options[0].value;
    }
    dateSelect.value = spartanDate;
    applySpartanTileUrl();
  }

  function applySpartanTileUrl() {
    if (!spartanRun) return;
    var valid = spartanDate || spartanRun;
    spartanLayer.setUrl(spartanProxyTileUrl(spartanTileUrl(spartanModel, spartanIndex, spartanRun, valid, '{z}', '{x}', '{y}')));
  }

  function refreshSpartanRun() {
    var requestId = ++spartanRequestId;
    var today = new Date();
    today.setUTCHours(0, 0, 0, 0);
    var candidates = [];
    for (var day = 0; day < 8; day++) {
      var candidateDate = new Date(today.getTime() - day * 86400000);
      candidates.push(spartanRunStamp(candidateDate));
    }
    if (!candidates.length) return Promise.resolve(spartanRun);
    function tryCandidate(position) {
      if (requestId !== spartanRequestId) return Promise.resolve(null);
      if (position >= candidates.length) {
        if (!spartanRun) {
          var dateSelect = document.getElementById('spartanOverlayDate');
          if (dateSelect) {
            dateSelect.innerHTML = '<option value="">Tanggal data tidak tersedia</option>';
            dateSelect.disabled = true;
          }
        }
        return Promise.resolve(spartanRun);
      }
      var run = candidates[position];
      return checkSpartanRun(spartanModel, run).then(function (available) {
        if (requestId !== spartanRequestId) return null;
        if (!available) return tryCandidate(position + 1);
        spartanRun = run;
        populateSpartanDates();
        if (spartanVisible && !map.hasLayer(spartanLayer)) spartanLayer.addTo(map);
        return run;
      });
    }
    return tryCandidate(0);
  }

  function setSpartanIndex(index) {
    spartanIndex = /^(ffmc|dmc|dc|bui|isi|fwi)$/.test(index) ? index : 'fwi';
    applySpartanTileUrl();
  }

  function setSpartanModel(model) {
    spartanModel = model === 'spartan' ? 'spartan' : 'spartanobs';
    spartanRun = null;
    spartanDate = null;
    var dateSelect = document.getElementById('spartanOverlayDate');
    if (dateSelect) {
      dateSelect.disabled = true;
      dateSelect.innerHTML = '<option value="">Memeriksa tanggal…</option>';
    }
    refreshSpartanRun();
  }

  function getConfidenceColor(level) {
    if (level === 'high') return '#dc2626';
    if (level === 'medium') return '#f59e0b';
    return '#22c55e';
  }

  function getConfidenceIntensity(level) {
    if (level === 'high') return 1.0;
    if (level === 'medium') return 0.6;
    return 0.3;
  }

  function escapeHotspotHtml(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, function (char) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char];
    });
  }

  function safeHotspotReportUrl(value) {
    try {
      var url = new URL(String(value || ''), window.location.href);
      return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : '';
    } catch (e) {
      return '';
    }
  }

  function buildHotspotDetailPopup(properties) {
    var p = properties || {};
    var level = String(p.confidence_level || '-').toLowerCase();
    var confidenceColor = getConfidenceColor(level);
    var confidence = level + (p.confidence != null ? ' (' + p.confidence + '%)' : '');
    var area = [p.desa, p.kecamatan].filter(Boolean).join(', ') || 'Lokasi tidak tersedia';
    var reportUrl = safeHotspotReportUrl(p.route_create);
    var fields = [
      ['Kabupaten/Kota', p.kabkota],
      ['Provinsi', p.nama_provinsi],
      ['Satelit', p.sumber],
      ['Confidence', '<span style="color:' + confidenceColor + ';">' + escapeHotspotHtml(confidence) + '</span>'],
      ['Waktu deteksi', p.date_hotspot]
    ];
    var rows = fields.map(function (field) {
      return '<div class="agol-popup-field"><span class="agol-popup-field-label">' + escapeHotspotHtml(field[0]) + '</span>' +
        '<span class="agol-popup-field-value">' + (field[0] === 'Confidence' ? field[1] : escapeHotspotHtml(field[1] || '-')) + '</span></div>';
    }).join('');
    var reportAction = reportUrl
      ? '<div class="hotspot-popup-actions"><a class="hotspot-popup-report" href="' + escapeHotspotHtml(reportUrl) + '" target="_blank" rel="noopener noreferrer">Laporkan Ground Check</a></div>'
      : '';

    return '<div class="agol-popup hotspot-detail-popup">' +
      '<div class="agol-popup-header agol-geo-hotspot">' +
        '<div class="agol-popup-badge"><span class="agol-popup-badge-dot" style="background:#fecaca;"></span>SIPONGI</div>' +
        '<div class="agol-popup-title">Hotspot Karhutla</div>' +
        '<div class="agol-popup-subtitle">' + escapeHotspotHtml(area) + '</div>' +
      '</div>' +
      '<div class="agol-popup-body"><div class="agol-popup-fields">' + rows + '</div>' + reportAction + '</div>' +
      '<div class="agol-popup-footer"><span>Sumber: SIPONGI Kementerian Kehutanan</span></div>' +
    '</div>';
  }
  window.buildHotspotDetailPopup = buildHotspotDetailPopup;

  function fetchHotspotData(callback) {
    fetch(HOTSPOT_API)
      .then(function (resp) {
        if (!resp.ok) throw new Error('HTTP ' + resp.status);
        return resp.json();
      })
      .then(function (json) { callback(null, json); })
      .catch(function (e) { callback(e, null); });
  }

  function loadHotspotData(callback) {
    if (hotspotDataLoaded) { callback(true); return; }
    if (hotspotLoadPending) {
      hotspotPendingCallbacks.push(callback);
      return;
    }
    hotspotLoadPending = true;
    hotspotPendingCallbacks.push(callback);
    var finish = function (ok) {
      hotspotLoadPending = false;
      var cbs = hotspotPendingCallbacks.slice();
      hotspotPendingCallbacks.length = 0;
      cbs.forEach(function (cb) {
        try { cb(ok); } catch (e) {}
      });
    };
    fetchHotspotData(function (err, geojson) {
      if (err || !geojson || !geojson.features) {
        console.error('[Hotspot] Gagal fetch:', err);
        finish(false);
        return;
      }
      hotspotFeatures = geojson.features;
      hotspotDataLoaded = true;
      finish(true);
    });
  }

  function createHotspotLegend(totalCount, high, medium, low) {
    if (typeof removeUnifiedLegend === 'function') removeUnifiedLegend('hotspot');
    hotspotLegendControl = null;

    if (typeof addUnifiedLegend !== 'function') return;
    var div = L.DomUtil.create('div', 'hotspot-legend hotspot-legend-karhutla');
    L.DomEvent.disableClickPropagation(div);

    div.innerHTML =
      '<div class="hotspot-legend-title">Hotspot Karhutla (24 Jam)</div>' +
      '<div class="hotspot-legend-total">' + totalCount.toLocaleString('id-ID') + ' titik aktif</div>' +
      '<div class="hotspot-legend-gradient">' +
        '<div class="hotspot-legend-bar"></div>' +
        '<div class="hotspot-legend-labels">' +
          '<span>Low</span><span>Medium</span><span>High</span>' +
        '</div>' +
      '</div>' +
      '<div class="hotspot-legend-items">' +
        '<div class="hotspot-legend-item">' +
          '<span class="hotspot-legend-dot" style="background:#dc2626;"></span>' +
          '<span>High (' + high + ')</span>' +
        '</div>' +
        '<div class="hotspot-legend-item">' +
          '<span class="hotspot-legend-dot" style="background:#f59e0b;"></span>' +
          '<span>Medium (' + medium + ')</span>' +
        '</div>' +
        '<div class="hotspot-legend-item">' +
          '<span class="hotspot-legend-dot" style="background:#22c55e;"></span>' +
          '<span>Low (' + low + ')</span>' +
        '</div>' +
      '</div>' +
      '<div class="hotspot-legend-source">Sumber: SIPONGI KEMENHUT</div>';

    addUnifiedLegend('hotspot', typeof createLegendWithToggle === 'function' ? createLegendWithToggle(div) : div);
    hotspotLegendControl = true;
  }

  function removeHotspotLegend() {
    if (typeof removeUnifiedLegend === 'function') removeUnifiedLegend('hotspot');
    hotspotLegendControl = null;
  }

  function showHotspotLayer() {
    loadHotspotData(function (ok) {
      if (!ok || !hotspotFeatures.length) {
        console.error('[Hotspot] Tidak ada data');
        return;
      }

      var high = 0, medium = 0, low = 0;
      var latlngs = [];

      for (var i = 0; i < hotspotFeatures.length; i++) {
        var p = hotspotFeatures[i].properties;
        if (p.lat == null || p.long == null) continue;

        if (p.confidence_level === 'high') high++;
        else if (p.confidence_level === 'medium') medium++;
        else low++;

        latlngs.push([p.lat, p.long, getConfidenceIntensity(p.confidence_level)]);
      }

      heatmapLayer = L.heatLayer(latlngs, {
        radius: 20,
        blur: 15,
        maxZoom: 17,
        max: 1.0,
        gradient: {
          0.2: '#22c55e',
          0.4: '#84cc16',
          0.6: '#f59e0b',
          0.8: '#ef4444',
          1.0: '#dc2626'
        },
        minOpacity: 0.4
      });
      heatmapLayer.addTo(map);

      hotspotMarkerGroup = L.layerGroup();

      for (var j = 0; j < hotspotFeatures.length; j++) {
        var f = hotspotFeatures[j];
        var pp = f.properties;
        if (pp.lat == null || pp.long == null) continue;

        var color = getConfidenceColor(pp.confidence_level);

        var marker = L.circleMarker([pp.lat, pp.long], {
          radius: 4,
          fillColor: color,
          color: '#fff',
          weight: 1,
          opacity: 0.9,
          fillOpacity: 0.85
        });

        var popupHtml = buildHotspotDetailPopup(pp);

        marker.bindPopup(popupHtml, { maxWidth: 280, className: 'hotspot-popup' });
        hotspotMarkerGroup.addLayer(marker);
      }

      if (hotspotMarkersVisible) hotspotMarkerGroup.addTo(map);

      var eyeBtn = document.getElementById('toggleHotspotMarkers');
      if (eyeBtn) {
        eyeBtn.style.display = 'flex';
        eyeBtn.classList.remove('markers-hidden');
        eyeBtn.setAttribute('aria-pressed', 'true');
        eyeBtn.setAttribute('aria-label', 'Sembunyikan heatmap hotspot');
        eyeBtn.title = 'Sembunyikan heatmap hotspot';
      }
      var pointsBtn = document.getElementById('toggleHotspotPoints');
      if (pointsBtn) {
        pointsBtn.style.display = 'flex';
        pointsBtn.classList.toggle('markers-hidden', !hotspotMarkersVisible);
        pointsBtn.setAttribute('aria-pressed', hotspotMarkersVisible ? 'true' : 'false');
        pointsBtn.setAttribute('aria-label', (hotspotMarkersVisible ? 'Sembunyikan' : 'Tampilkan') + ' marker hotspot');
        pointsBtn.title = (hotspotMarkersVisible ? 'Sembunyikan' : 'Tampilkan') + ' marker hotspot';
      }

      createHotspotLegend(hotspotFeatures.length, high, medium, low);
      renderHotspotSummaryCard(high, medium, low);
      if (typeof window.renderHotspotSheetContent === 'function') window.renderHotspotSheetContent();

      if (typeof window.loadHotspotTable === 'function') window.loadHotspotTable();
      if (typeof window.loadHotspotBar === 'function') window.loadHotspotBar();
    });
  }

  function renderHotspotSummaryCard(high, medium, low) {
    var container = document.getElementById('hotspot-summary-card');
    if (!container) return;

    var total = high + medium + low;

    // Find the latest hotspot by date
    var latest = null;
    var latestDate = null;
    for (var i = 0; i < hotspotFeatures.length; i++) {
      var p = hotspotFeatures[i].properties;
      if (!p.date_hotspot) continue;
      var d = new Date(p.date_hotspot);
      if (!latestDate || d > latestDate) {
        latestDate = d;
        latest = p;
      }
    }

    var latestProv = latest ? (latest.nama_provinsi || '-') : '-';
    var latestKab = latest ? (latest.kabkota || '-') : '-';
    var latestKec = latest ? (latest.kecamatan || '-') : '-';
    var latestDesa = latest ? (latest.desa || '-') : '-';
    var latestSatelit = latest ? (latest.sumber || '-') : '-';
    var latestConf = latest ? (latest.confidence_level || '-') : '-';
    var latestDateStr = latest ? (latest.date_hotspot || '-') : '-';

    container.innerHTML =
      '<div class="hotspot-summary">' +
        '<div class="hotspot-summary-main">' +
          '<div class="hotspot-summary-icon">&#x1F525;</div>' +
          '<div>' +
            '<h5 class="hotspot-summary-title">Hotspot Karhutla Terbaru</h5>' +
            '<div class="hotspot-summary-count">' + total.toLocaleString('id-ID') + ' titik aktif dalam 24 jam</div>' +
          '</div>' +
        '</div>' +
        '<div class="hotspot-summary-details">' +
          '<span>Lokasi<b>' + latestDesa + ', ' + latestKec + '</b></span>' +
          '<span>Satelit<b>' + latestSatelit + '</b></span>' +
          '<span>Confidence<b>' + latestConf + '</b></span>' +
        '</div>' +
        '<div class="hotspot-summary-waktu">' +
          '<span>Waktu<b>' + latestDateStr + '</b></span>' +
        '</div>' +
      '</div>';
  }

  function hideHotspotLayer() {
    if (heatmapLayer) {
      map.removeLayer(heatmapLayer);
      heatmapLayer = null;
    }
    if (hotspotMarkerGroup) {
      map.removeLayer(hotspotMarkerGroup);
      hotspotMarkerGroup = null;
    }
    removeHotspotLegend();
    var eyeBtn = document.getElementById('toggleHotspotMarkers');
    if (eyeBtn) {
      eyeBtn.style.display = 'none';
      eyeBtn.classList.remove('markers-hidden');
      eyeBtn.setAttribute('aria-pressed', 'false');
      eyeBtn.setAttribute('aria-label', 'Tampilkan heatmap hotspot');
      eyeBtn.title = 'Tampilkan heatmap hotspot';
    }
    var pointsBtn = document.getElementById('toggleHotspotPoints');
    if (pointsBtn) pointsBtn.style.display = 'none';
    var summaryCard = document.getElementById('hotspot-summary-card');
    if (summaryCard) summaryCard.innerHTML = '';

    if (typeof window.clearHotspotTable === 'function') window.clearHotspotTable();
    if (typeof window.clearHotspotBar === 'function') window.clearHotspotBar();
  }

  function toggleHotspotHeatmap() {
    if (!heatmapLayer) return;
    var eyeBtn = document.getElementById('toggleHotspotMarkers');
    if (map.hasLayer(heatmapLayer)) {
      map.removeLayer(heatmapLayer);
      if (eyeBtn) {
        eyeBtn.classList.add('markers-hidden');
        eyeBtn.setAttribute('aria-pressed', 'false');
        eyeBtn.setAttribute('aria-label', 'Tampilkan heatmap hotspot');
        eyeBtn.title = 'Tampilkan heatmap hotspot';
      }
    } else {
      heatmapLayer.addTo(map);
      if (eyeBtn) {
        eyeBtn.classList.remove('markers-hidden');
        eyeBtn.setAttribute('aria-pressed', 'true');
        eyeBtn.setAttribute('aria-label', 'Sembunyikan heatmap hotspot');
        eyeBtn.title = 'Sembunyikan heatmap hotspot';
      }
    }
  }

  function toggleHotspotPoints() {
    if (!hotspotMarkerGroup) return;
    var pointsBtn = document.getElementById('toggleHotspotPoints');
    if (map.hasLayer(hotspotMarkerGroup)) {
      map.removeLayer(hotspotMarkerGroup);
      hotspotMarkersVisible = false;
    } else {
      hotspotMarkerGroup.addTo(map);
      hotspotMarkersVisible = true;
    }
    if (pointsBtn) {
      pointsBtn.classList.toggle('markers-hidden', !hotspotMarkersVisible);
      pointsBtn.setAttribute('aria-pressed', hotspotMarkersVisible ? 'true' : 'false');
      pointsBtn.setAttribute('aria-label', (hotspotMarkersVisible ? 'Sembunyikan' : 'Tampilkan') + ' marker hotspot');
      pointsBtn.title = (hotspotMarkersVisible ? 'Sembunyikan' : 'Tampilkan') + ' marker hotspot';
    }
  }

  document.addEventListener('DOMContentLoaded', function () {
    var spartanToggle = document.getElementById('spartanOverlayToggle');
    if (spartanToggle) {
      spartanToggle.addEventListener('click', function () {
        spartanVisible = !spartanVisible;
        if (spartanVisible) {
          if (spartanRun) spartanLayer.addTo(map);
          else refreshSpartanRun();
        } else if (map.hasLayer(spartanLayer)) {
          map.removeLayer(spartanLayer);
        }
        spartanToggle.setAttribute('aria-pressed', spartanVisible ? 'true' : 'false');
        spartanToggle.textContent = spartanVisible ? 'Matikan overlay' : 'Tampilkan overlay';
        spartanToggle.classList.toggle('is-active', spartanVisible);
      });
    }
    var checkbox = document.getElementById('toggleHotspotLayer');
    if (checkbox) {
      checkbox.addEventListener('change', function () {
        if (this.checked) {
          showHotspotLayer();
        } else {
          hideHotspotLayer();
        }
      });
    }

    var eyeBtn = document.getElementById('toggleHotspotMarkers');
    if (eyeBtn) {
      eyeBtn.addEventListener('click', function (e) {
        e.preventDefault();
        e.stopPropagation();
        toggleHotspotHeatmap();
      });
    }
    var pointsBtn = document.getElementById('toggleHotspotPoints');
    if (pointsBtn) {
      pointsBtn.addEventListener('click', function (e) {
        e.preventDefault();
        e.stopPropagation();
        toggleHotspotPoints();
      });
    }
    var spartanSelect = document.getElementById('spartanOverlayIndex');
    if (spartanSelect) spartanSelect.addEventListener('change', function () { setSpartanIndex(this.value); });
    var spartanModelSelect = document.getElementById('spartanOverlayModel');
    if (spartanModelSelect) spartanModelSelect.addEventListener('change', function () { setSpartanModel(this.value); });
    var spartanDateSelect = document.getElementById('spartanOverlayDate');
    if (spartanDateSelect) spartanDateSelect.addEventListener('change', function () {
      spartanDate = this.value;
      applySpartanTileUrl();
    });
  });

  refreshSpartanRun();
  window.setInterval(refreshSpartanRun, 60 * 60 * 1000);

  window.showHotspotLayer = showHotspotLayer;
  window.hideHotspotLayer = hideHotspotLayer;
  window.getHotspotFeatures = function () { return hotspotFeatures; };
  window.ensureHotspotData = function () {
    return new Promise(function (resolve) {
      loadHotspotData(function (ok) { resolve(ok); });
    });
  };
})();

/* ── Luas Kebakaran Chart ── */
(function () {
  'use strict';

  var LUAS_URL = 'assets/data/luas-kebakaran.json';

  function parseIndoNum(str) {
    if (typeof str === 'number') return str;
    if (!str) return 0;
    return parseFloat(String(str).replace(/\./g, '').replace(',', '.')) || 0;
  }

  function formatLuasVal(val) {
    if (val >= 1000000) return (val / 1000000).toFixed(1) + ' Jt';
    if (val >= 1000) return (val / 1000).toFixed(1) + ' Rb';
    return val.toFixed(0);
  }

  function renderLuasChart(totalData, lastUpdate) {
    var container = document.getElementById('luas-chart-container');
    if (!container || !totalData || !totalData.length) return;

    var years = [];
    var values = [];
    var maxVal = 0;

    for (var i = 0; i < totalData.length; i++) {
      var t = totalData[i];
      var year = String(t.tahun);
      var val = parseIndoNum(t.total);
      years.push(year);
      values.push(val);
      if (val > maxVal) maxVal = val;
    }

    if (maxVal === 0) maxVal = 1;

    var barsHtml = '';
    for (var j = 0; j < years.length; j++) {
      var pct = (values[j] / maxVal) * 100;
      var barH = Math.max(2, pct);
      var label = formatLuasVal(values[j]);
      barsHtml +=
        '<div class="luas-chart-bar-wrap">' +
          '<div class="luas-chart-bar-val">' + label + '</div>' +
          '<div class="luas-chart-bar" style="height:' + barH + '%;"></div>' +
          '<div class="luas-chart-bar-label">' + years[j] + '</div>' +
        '</div>';
    }

    container.innerHTML =
      '<div class="luas-chart">' +
        '<div class="luas-chart-header">' +
          '<div class="luas-chart-title">Indikasi Luas Kebakaran Karhutla</div>' +
          '<div class="luas-chart-subtitle">Total nasional (ha) &middot; Update: ' + (lastUpdate || '-') + '</div>' +
        '</div>' +
        '<div class="luas-chart-body">' +
          '<div class="luas-chart-bars">' + barsHtml + '</div>' +
        '</div>' +
      '</div>';
  }

  function loadLuasData() {
    var container = document.getElementById('luas-chart-container');
    if (!container) return;

    var xhr = new XMLHttpRequest();
    xhr.open('GET', LUAS_URL, true);
    xhr.onreadystatechange = function () {
      if (xhr.readyState !== 4) return;
      if (xhr.status >= 200 && xhr.status < 300) {
        try {
          var json = JSON.parse(xhr.responseText);
          renderLuasChart(json.total, json.last);
        } catch (e) {
          console.error('[LuasChart] Parse error:', e);
          container.innerHTML = '<div style="text-align:center;padding:10px;color:#ef4444;font-size:8px;">Gagal memuat data luas kebakaran</div>';
        }
      } else {
        container.innerHTML = '<div style="text-align:center;padding:10px;color:#ef4444;font-size:8px;">Gagal memuat data luas kebakaran</div>';
      }
    };
    xhr.send();
  }

  loadLuasData();
})();

/* ── CO2 Emissions Chart ── */
(function () {
  'use strict';

  var CO2_URL = 'assets/data/emisi-co2.json';

  function parseIndoNum(str) {
    if (typeof str === 'number') return str;
    if (!str) return 0;
    return parseFloat(String(str).replace(/\./g, '').replace(',', '.')) || 0;
  }

  function formatCo2Val(val) {
    if (val >= 1000000000) return (val / 1000000000).toFixed(1) + ' M';
    if (val >= 1000000) return (val / 1000000).toFixed(1) + ' Jt';
    if (val >= 1000) return (val / 1000).toFixed(1) + ' Rb';
    return val.toFixed(0);
  }

  function renderCo2Chart(json) {
    var container = document.getElementById('co2-chart-container');
    if (!container || !json || !json.tahun || !json.data) return;

    var years = json.tahun.map(String);
    var totalPerYear = [];

    for (var yi = 0; yi < years.length; yi++) {
      var sum = 0;
      var provKeys = Object.keys(json.data);
      for (var pi = 0; pi < provKeys.length; pi++) {
        var arr = json.data[provKeys[pi]];
        for (var di = 0; di < arr.length; di++) {
          if (String(arr[di].tahun) === years[yi]) {
            sum += parseIndoNum(arr[di].luas);
          }
        }
      }
      totalPerYear.push(sum);
    }

    var maxVal = 0;
    for (var k = 0; k < totalPerYear.length; k++) {
      if (totalPerYear[k] > maxVal) maxVal = totalPerYear[k];
    }
    if (maxVal === 0) maxVal = 1;

    var barsHtml = '';
    for (var j = 0; j < years.length; j++) {
      var pct = (totalPerYear[j] / maxVal) * 100;
      var barH = Math.max(2, pct);
      var label = formatCo2Val(totalPerYear[j]);
      barsHtml +=
        '<div class="co2-chart-bar-wrap">' +
          '<div class="co2-chart-bar-val">' + label + '</div>' +
          '<div class="co2-chart-bar" style="height:' + barH + '%;"></div>' +
          '<div class="co2-chart-bar-label">' + years[j] + '</div>' +
        '</div>';
    }

    container.innerHTML =
      '<div class="co2-chart">' +
        '<div class="co2-chart-header">' +
          '<div class="co2-chart-title">Emisi CO2 Karhutla</div>' +
          '<div class="co2-chart-subtitle">Total nasional (ha)</div>' +
        '</div>' +
        '<div class="co2-chart-body">' +
          '<div class="co2-chart-bars">' + barsHtml + '</div>' +
        '</div>' +
      '</div>';
  }

  function loadCo2Data() {
    var container = document.getElementById('co2-chart-container');
    if (!container) return;

    var xhr = new XMLHttpRequest();
    xhr.open('GET', CO2_URL, true);
    xhr.onreadystatechange = function () {
      if (xhr.readyState !== 4) return;
      if (xhr.status >= 200 && xhr.status < 300) {
        try {
          var json = JSON.parse(xhr.responseText);
          renderCo2Chart(json);
        } catch (e) {
          console.error('[CO2Chart] Parse error:', e);
          container.innerHTML = '<div style="text-align:center;padding:10px;color:#ef4444;font-size:8px;">Gagal memuat data emisi CO2</div>';
        }
      } else {
        container.innerHTML = '<div style="text-align:center;padding:10px;color:#ef4444;font-size:8px;">Gagal memuat data emisi CO2</div>';
      }
    };
    xhr.send();
  }

  loadCo2Data();
})();

/* ── Hotspot Sebaran Table ── */
(function () {
  'use strict';

  var HOTSPOT_API = 'https://opsroom.sipongidata.my.id/api/opsroom/indoHotspot?wilayah=IN&filterperiode=false&from=&to=&late=24&satelit[]=NASA-MODIS&satelit[]=NASA-NOAA20&satelit[]=NASA-NOAA21&confidence[]=low&confidence[]=medium&confidence[]=high&provinsi=&kabkota=';
  var REFRESH_INTERVAL = 5 * 60 * 1000;
  var refreshTimer = null;
  var allData = [];
  var filteredData = [];
  var currentPage = 1;
  var perPage = 10;

  function aggregateFeatures(features) {
    var result = [];
    for (var i = 0; i < features.length; i++) {
      var p = features[i].properties;
      if (p.lat == null || p.long == null) continue;
      var conf = p.confidence_level || '-';
      if (conf === 'high') conf = 'High';
      else if (conf === 'medium') conf = 'Medium';
      else conf = 'Low';
      result.push({
        provinsi: p.nama_provinsi || '-',
        kabupaten: p.kabkota || '-',
        sumber: p.sumber || '-',
        confidence: conf,
        tanggal: p.date_hotspot || '-'
      });
    }
    return result;
  }

  function loadData() {
    var container = document.getElementById('hotspot-table-container');
    if (!container) return;
    container.innerHTML = '<div style="text-align:center;padding:10px;color:#94a3b8;font-size:8px;">Memuat data hotspot...</div>';

    fetch(HOTSPOT_API)
      .then(function (resp) {
        if (!resp.ok) throw new Error('HTTP ' + resp.status);
        return resp.json();
      })
      .then(function (geojson) {
        if (!geojson || !geojson.features) throw new Error('No features');
        allData = aggregateFeatures(geojson.features);
        filteredData = allData.slice();
        renderTable();
      })
      .catch(function () {
        container.innerHTML = '<div style="text-align:center;padding:10px;color:#ef4444;font-size:8px;">Gagal memuat data hotspot</div>';
      });
  }

  function startAutoRefresh() {
    if (refreshTimer) clearInterval(refreshTimer);
    refreshTimer = setInterval(function () {
      fetch(HOTSPOT_API)
        .then(function (r) { return r.json(); })
        .then(function (geojson) {
          if (geojson && geojson.features) {
            allData = aggregateFeatures(geojson.features);
            filteredData = allData.slice();
            applyFilters();
          }
        })
        .catch(function () {});
    }, REFRESH_INTERVAL);
  }

  function getProvinsiList() {
    var map = {};
    for (var i = 0; i < allData.length; i++) {
      map[allData[i].provinsi] = 1;
    }
    return Object.keys(map).sort();
  }

  function getCategories() {
    var map = {};
    for (var i = 0; i < allData.length; i++) {
      var c = allData[i].confidence;
      if (!map[c]) map[c] = 0;
      map[c]++;
    }
    return map;
  }

  function applyFilters() {
    var search = (document.getElementById('hotspotSearch') || {}).value || '';
    var provFilter = (document.getElementById('hotspotProvFilter') || {}).value || '';
    var confFilter = (document.getElementById('hotspotConfFilter') || {}).value || '';
    search = search.toLowerCase();

    filteredData = [];
    for (var i = 0; i < allData.length; i++) {
      var d = allData[i];
      if (search && d.kabupaten.toLowerCase().indexOf(search) === -1 && d.provinsi.toLowerCase().indexOf(search) === -1 && d.tanggal.toLowerCase().indexOf(search) === -1) continue;
      if (provFilter && d.provinsi !== provFilter) continue;
      if (confFilter && d.confidence !== confFilter) continue;
      filteredData.push(d);
    }
    currentPage = 1;
    renderTableBody();
    renderPagination();
  }

  function renderTable() {
    var container = document.getElementById('hotspot-table-container');
    if (!container) return;

    var cats = getCategories();
    var provList = getProvinsiList();

    var catHtml = '<div class="hs-cat-items">';
    var catColors = { High: '#ef4444', Medium: '#f59e0b', Low: '#22c55e' };
    var catKeys = ['High', 'Medium', 'Low'];
    for (var k = 0; k < catKeys.length; k++) {
      var ck = catKeys[k];
      if (cats[ck] !== undefined) {
        catHtml += '<div class="hs-cat-item"><span class="hs-cat-dot" style="background:' + (catColors[ck] || '#94a3b8') + ';"></span>' + ck + ': <b>' + cats[ck] + '</b></div>';
      }
    }
    catHtml += '</div>';

    var provOpts = '<option value="">Semua Provinsi</option>';
    for (var p = 0; p < provList.length; p++) {
      provOpts += '<option value="' + provList[p] + '">' + provList[p] + '</option>';
    }

    var confOpts = '<option value="">Semua Confidence</option>';
    for (var ci = 0; ci < catKeys.length; ci++) {
      if (cats[catKeys[ci]] !== undefined) {
        confOpts += '<option value="' + catKeys[ci] + '">' + catKeys[ci] + ' (' + cats[catKeys[ci]] + ')</option>';
      }
    }

    container.innerHTML =
      '<div class="hs-table-wrap">' +
        '<div class="hs-table-header">' +
          '<div class="hs-table-title">Sebaran Hotspot (24 Jam)</div>' +
          '<div class="hs-table-total">' + allData.length.toLocaleString('id-ID') + ' titik panas</div>' +
        '</div>' +
        catHtml +
        '<div class="hs-table-controls">' +
          '<input type="text" id="hotspotSearch" class="hs-search-input" placeholder="Cari provinsi / kabupaten...">' +
          '<select id="hotspotProvFilter" class="hs-select">' + provOpts + '</select>' +
          '<select id="hotspotConfFilter" class="hs-select">' + confOpts + '</select>' +
          '<button id="hotspotExportCsv" class="gp-btn-csv" title="Export CSV"><svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg> CSV</button>' +
        '</div>' +
        '<div class="hs-table-scroll">' +
          '<table class="hs-table">' +
            '<thead><tr>' +
              '<th>No</th><th>Provinsi</th><th>Kabupaten</th><th>Sumber</th><th>Confidence</th><th>Tanggal</th>' +
            '</tr></thead>' +
            '<tbody id="hotspotTableBody"></tbody>' +
          '</table>' +
        '</div>' +
        '<div id="hotspotPagination" class="hs-pagination"></div>' +
      '</div>';

    document.getElementById('hotspotSearch').addEventListener('input', applyFilters);
    document.getElementById('hotspotProvFilter').addEventListener('change', applyFilters);
    document.getElementById('hotspotConfFilter').addEventListener('change', applyFilters);
    document.getElementById('hotspotExportCsv').addEventListener('click', exportHotspotCSV);

    renderTableBody();
    renderPagination();
  }

  function renderTableBody() {
    var tbody = document.getElementById('hotspotTableBody');
    if (!tbody) return;

    var start = (currentPage - 1) * perPage;
    var end = Math.min(start + perPage, filteredData.length);
    var rows = '';

    for (var i = start; i < end; i++) {
      var d = filteredData[i];
      var confClass = 'hs-conf-' + d.confidence.toLowerCase();
      rows += '<tr>' +
        '<td>' + (i + 1) + '</td>' +
        '<td>' + d.provinsi + '</td>' +
        '<td>' + d.kabupaten + '</td>' +
        '<td>' + d.sumber + '</td>' +
        '<td><span class="hs-conf-badge ' + confClass + '">' + d.confidence + '</span></td>' +
        '<td>' + d.tanggal + '</td>' +
      '</tr>';
    }

    if (filteredData.length === 0) {
      rows = '<tr><td colspan="6" style="text-align:center;color:#94a3b8;padding:16px;">Tidak ada data</td></tr>';
    }

    tbody.innerHTML = rows;
  }

  function renderPagination() {
    var pag = document.getElementById('hotspotPagination');
    if (!pag) return;

    var totalPages = Math.ceil(filteredData.length / perPage);
    if (totalPages <= 1) { pag.innerHTML = ''; return; }

    var html = '<button class="hs-page-btn" data-page="prev" ' + (currentPage <= 1 ? 'disabled' : '') + '>&laquo;</button>';
    for (var i = 1; i <= totalPages; i++) {
      if (i === 1 || i === totalPages || Math.abs(i - currentPage) <= 2) {
        html += '<button class="hs-page-btn ' + (i === currentPage ? 'active' : '') + '" data-page="' + i + '">' + i + '</button>';
      } else if (Math.abs(i - currentPage) === 3) {
        html += '<span class="hs-page-dots">...</span>';
      }
    }
    html += '<button class="hs-page-btn" data-page="next" ' + (currentPage >= totalPages ? 'disabled' : '') + '>&raquo;</button>';
    pag.innerHTML = html;

    var btns = pag.querySelectorAll('.hs-page-btn');
    for (var b = 0; b < btns.length; b++) {
      btns[b].addEventListener('click', function () {
        var pg = this.getAttribute('data-page');
        var totalPages = Math.ceil(filteredData.length / perPage);
        if (pg === 'prev' && currentPage > 1) currentPage--;
        else if (pg === 'next' && currentPage < totalPages) currentPage++;
        else if (pg !== 'prev' && pg !== 'next') currentPage = parseInt(pg);
        renderTableBody();
        renderPagination();
      });
    }
  }

  function exportHotspotCSV() {
    var data = filteredData.length ? filteredData : allData;
    if (!data.length) return;

    var lines = ['No,Provinsi,Kabupaten,Sumber,Confidence,Tanggal'];
    for (var i = 0; i < data.length; i++) {
      var d = data[i];
      lines.push([
        i + 1,
        '"' + d.provinsi.replace(/"/g, '""') + '"',
        '"' + d.kabupaten.replace(/"/g, '""') + '"',
        '"' + d.sumber.replace(/"/g, '""') + '"',
        d.confidence,
        '"' + d.tanggal.replace(/"/g, '""') + '"'
      ].join(','));
    }

    var blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    var url = URL.createObjectURL(blob);
    var today = new Date();
    var dd = String(today.getDate()).padStart(2, '0');
    var mm = String(today.getMonth() + 1).padStart(2, '0');
    var yyyy = today.getFullYear();
    var filename = 'hotspot_karhutla_' + yyyy + '-' + mm + '-' + dd + '.csv';

    var a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  }

  function clearTable() {
    allData = [];
    filteredData = [];
    var container = document.getElementById('hotspot-table-container');
    if (container) container.innerHTML = '';
  }

  window.loadHotspotTable = loadData;
  window.clearHotspotTable = clearTable;
})();

/* ── Hotspot Bar Chart per Provinsi ── */
(function () {
  'use strict';

  var HOTSPOT_API = 'https://opsroom.sipongidata.my.id/api/opsroom/indoHotspot?wilayah=IN&filterperiode=false&from=&to=&late=24&satelit[]=NASA-MODIS&satelit[]=NASA-NOAA20&satelit[]=NASA-NOAA21&confidence[]=low&confidence[]=medium&confidence[]=high&provinsi=&kabkota=';
  var REFRESH_INTERVAL = 5 * 60 * 1000;
  var refreshTimer = null;

  function aggregateByProvinsi(features) {
    var map = {};
    for (var i = 0; i < features.length; i++) {
      var p = features[i].properties;
      if (p.lat == null || p.long == null) continue;
      var prov = p.nama_provinsi || '-';
      if (!map[prov]) map[prov] = 0;
      map[prov]++;
    }
    var arr = [];
    var keys = Object.keys(map);
    for (var k = 0; k < keys.length; k++) {
      arr.push({ provinsi: keys[k], counter: map[keys[k]] });
    }
    return arr;
  }

  function formatNum(val) {
    if (val >= 1000) return (val / 1000).toFixed(1) + ' Rb';
    return String(val);
  }

  function renderHotspotBar(data) {
    var container = document.getElementById('hotspot-bar-container');
    if (!container || !data || !data.length) return;

    var provMap = {};
    for (var i = 0; i < data.length; i++) {
      var p = data[i].provinsi;
      if (!provMap[p]) provMap[p] = 0;
      provMap[p] += data[i].counter;
    }

    var arr = [];
    var keys = Object.keys(provMap);
    for (var k = 0; k < keys.length; k++) {
      arr.push({ name: keys[k], total: provMap[keys[k]] });
    }
    arr.sort(function (a, b) { return b.total - a.total; });

    var maxVal = arr.length > 0 ? arr[0].total : 1;
    if (maxVal === 0) maxVal = 1;

    var barsHtml = '';
    for (var j = 0; j < arr.length; j++) {
      var pct = (arr[j].total / maxVal) * 100;
      var barH = Math.max(2, pct);
      barsHtml +=
        '<div class="hs-bar-wrap">' +
          '<div class="hs-bar-tooltip">' + arr[j].name + ' — ' + formatNum(arr[j].total) + ' titik panas</div>' +
          '<div class="hs-bar-val">' + formatNum(arr[j].total) + '</div>' +
          '<div class="hs-bar-area"><div class="hs-bar" style="height:' + barH + '%;"></div></div>' +
          '<div class="hs-bar-label">' + arr[j].name + '</div>' +
        '</div>';
    }

    container.innerHTML =
      '<div class="hs-bar-chart">' +
        '<div class="hs-bar-header">' +
          '<div class="hs-bar-title">Distribusi Hotspot per Provinsi (24 Jam)</div>' +
          '<div class="hs-bar-subtitle">Sumber: NASA-MODIS, SNPP, NOAA20</div>' +
        '</div>' +
        '<div class="hs-bar-body">' +
          '<div class="hs-bar-bars">' + barsHtml + '</div>' +
        '</div>' +
      '</div>';
  }

  function loadData() {
    var container = document.getElementById('hotspot-bar-container');
    if (!container) return;
    container.innerHTML = '<div style="text-align:center;padding:10px;color:#94a3b8;font-size:8px;">Memuat data hotspot...</div>';

    fetch(HOTSPOT_API)
      .then(function (resp) {
        if (!resp.ok) throw new Error('HTTP ' + resp.status);
        return resp.json();
      })
      .then(function (geojson) {
        if (!geojson || !geojson.features) throw new Error('No features');
        renderHotspotBar(aggregateByProvinsi(geojson.features));
      })
      .catch(function () {
        container.innerHTML = '<div style="text-align:center;padding:10px;color:#ef4444;font-size:8px;">Gagal memuat data hotspot</div>';
      });
  }

  function startAutoRefresh() {
    if (refreshTimer) clearInterval(refreshTimer);
    refreshTimer = setInterval(function () {
      fetch(HOTSPOT_API)
        .then(function (r) { return r.json(); })
        .then(function (geojson) {
          if (geojson && geojson.features) renderHotspotBar(aggregateByProvinsi(geojson.features));
        })
        .catch(function () {});
    }, REFRESH_INTERVAL);
  }

  function clearBar() {
    var container = document.getElementById('hotspot-bar-container');
    if (container) container.innerHTML = '';
  }

  window.loadHotspotBar = loadData;
  window.clearHotspotBar = clearBar;
})();

/* ═══════════════════════════════════════════════════════
   HOTSPOT BOTTOM SHEET
   ═══════════════════════════════════════════════════════ */
(function () {
  'use strict';

  /* ── Hotspot sheet ──
     State buka/tutup/minimal pindah ke assets/js/sheet-drag.js supaya
     gestur geser tinggi ikut berlaku. Yang tersisa di sini hanya
     lapisan hotspot di peta dan pengicidean isi sheet. */
  window.SheetDrag && window.SheetDrag.register('hotspot', {
    el: 'hotspot-sheet',
    openClass: 'sheet-open',
    minClass: 'sheet-minimized',
    bodyOpen: 'hotspot-sheet-open',
    bodyMin: 'hotspot-sheet-minimized',
    handle: '.hs-sheet-handle',
    header: '.hs-sheet-head',
    minButton: '.hs-sheet-minimize',
    labelMin: 'Minimalkan panel Hotspot',
    labelOpen: 'Perluas panel Hotspot',
    /* Hotspot menutup diri penuh saat semua sheet diminimalkan: layer
       titiknya harus ikut hilang, tidak boleh menggantung sebagai chip. */
    tutupSaatMinimizeSemua: true,
    onOpen: function () {
      if (typeof showHotspotLayer === 'function') showHotspotLayer();
      renderSheetContent();
    },
    onClose: function () {
      if (typeof hideHotspotLayer === 'function') hideHotspotLayer();
    }
  });

  function toggleHotspotSheet() { if (window.SheetDrag) window.SheetDrag.toggle('hotspot'); }
  function toggleHotspotMinimize() { if (window.SheetDrag) window.SheetDrag.toggleMinimize('hotspot'); }

  window.toggleHotspotSheet = toggleHotspotSheet;
  window.toggleHotspotMinimize = toggleHotspotMinimize;
  window.renderHotspotSheetContent = renderSheetContent;

  function renderSheetContent() {
    renderSheetSummary();
    renderSheetTable();
    renderSheetLuas();
    renderSheetCo2();
  }

  /* ── Summary Card ── */
  function renderSheetSummary() {
    var container = document.getElementById('hs-sheet-summary');
    if (!container) return;

    var features = typeof window.getHotspotFeatures === 'function' ? window.getHotspotFeatures() : [];
    if (!features.length) {
      container.innerHTML = '<div style="text-align:center;padding:16px;color:#64748b;font-size:11px;">Memuat data hotspot...</div>';
      return;
    }

    var high = 0, medium = 0, low = 0;
    var latest = null;
    var latestDate = null;

    for (var i = 0; i < features.length; i++) {
      var p = features[i].properties;
      if (p.confidence_level === 'high') high++;
      else if (p.confidence_level === 'medium') medium++;
      else low++;
      if (p.date_hotspot) {
        var d = new Date(p.date_hotspot);
        if (!latestDate || d > latestDate) { latestDate = d; latest = p; }
      }
    }

    var total = high + medium + low;
    var latestProv = latest ? (latest.nama_provinsi || '-') : '-';
    var latestKab = latest ? (latest.kabkota || '-') : '-';
    var latestKec = latest ? (latest.kecamatan || '-') : '-';
    var latestDesa = latest ? (latest.desa || '-') : '-';
    var latestSatelit = latest ? (latest.sumber || '-') : '-';
    var latestConf = latest ? (latest.confidence_level || '-') : '-';
    var latestDateStr = latest ? (latest.date_hotspot || '-') : '-';

    container.innerHTML =
      '<div class="hotspot-summary">' +
        '<div class="hotspot-summary-main">' +
          '<div class="hotspot-summary-icon">&#x1F525;</div>' +
          '<div>' +
            '<h5 class="hotspot-summary-title">Hotspot Karhutla</h5>' +
            '<div class="hotspot-summary-count">' + total.toLocaleString('id-ID') + ' titik aktif 24 jam</div>' +
          '</div>' +
        '</div>' +
        '<div class="hotspot-summary-details">' +
          '<span>Lokasi<b>' + latestDesa + ', ' + latestKec + '</b></span>' +
          '<span>Satelit<b>' + latestSatelit + '</b></span>' +
          '<span>Confidence<b>' + latestConf + '</b></span>' +
        '</div>' +
        '<div class="hotspot-summary-waktu">' +
          '<span>Waktu<b>' + latestDateStr + '</b></span>' +
        '</div>' +
      '</div>';
  }

  /* ── Table ── */
  var provinceTableRequestId = 0;

  function escapeProvinceTableText(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, function (char) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char];
    });
  }

  function provinceFeaturesFrom(json) {
    if (json && Array.isArray(json.features)) return json.features;
    if (json && json.data && Array.isArray(json.data.features)) return json.data.features;
    if (json && Array.isArray(json.data)) return json.data;
    if (Array.isArray(json)) return json;
    return [];
  }

  function loadProvinceTable(late, satellites, table, status, total) {
    var requestId = ++provinceTableRequestId;
    if (!satellites.length) {
      status.textContent = 'Pilih minimal satu satelit.';
      total.textContent = '0 titik';
      table.innerHTML = '';
      return;
    }
    var url = new URL('https://opsroom.sipongidata.my.id/api/opsroom/indoHotspot');
    url.searchParams.set('wilayah', 'IN');
    url.searchParams.set('filterperiode', 'false');
    url.searchParams.set('from', '');
    url.searchParams.set('to', '');
    url.searchParams.set('late', late);
    url.searchParams.append('satelit[]', satellites[0]);
    satellites.slice(1).forEach(function (satellite) { url.searchParams.append('satelit[]', satellite); });
    ['low', 'medium', 'high'].forEach(function (level) { url.searchParams.append('confidence[]', level); });
    url.searchParams.set('provinsi', '');
    url.searchParams.set('kabkota', '');
    var requestUrl = url.toString();
    status.textContent = 'Memuat data hotspot…';
    total.textContent = 'Memuat…';
    table.innerHTML = '';

    function request(target) {
      return fetch(target).then(function (response) {
        if (!response.ok) throw new Error('HTTP ' + response.status);
        return response.json();
      });
    }

    request(requestUrl).catch(function (directError) {
      return request('https://kta-cors-proxy.ms-ruang-imajinasi.workers.dev/?url=' + encodeURIComponent(requestUrl))
        .catch(function () { throw directError; });
    }).then(function (json) {
      if (requestId !== provinceTableRequestId) return;
      var features = provinceFeaturesFrom(json);
      var byProvince = Object.create(null);
      features.forEach(function (feature) {
        var props = feature && (feature.properties || feature.attributes) || feature || {};
        var province = props.nama_provinsi || props.provinsi || props.province || props.NAMA_PROV || 'Tidak Diketahui';
        var key = String(province);
        if (!byProvince[key]) byProvince[key] = { total: 0, high: 0, medium: 0, low: 0 };
        byProvince[key].total++;
        var confidence = String(props.confidence_level || props.confidence || props.tingkat_kepercayaan || '').toLowerCase();
        if (confidence.indexOf('high') !== -1 || confidence.indexOf('tinggi') !== -1) byProvince[key].high++;
        else if (confidence.indexOf('medium') !== -1 || confidence.indexOf('sedang') !== -1) byProvince[key].medium++;
        else byProvince[key].low++;
      });
      var provinces = Object.keys(byProvince).sort(function (a, b) { return byProvince[b].total - byProvince[a].total; });
      total.textContent = features.length.toLocaleString('id-ID') + ' titik';
      status.textContent = 'Satelit: ' + satellites.map(function (satellite) { return satellite.replace('NASA-', ''); }).join(', ') + ' · ' + late + ' jam terakhir';
      if (!provinces.length) {
        table.innerHTML = '<tr><td colspan="5" class="hotspot-table-empty">Tidak ada hotspot pada filter ini.</td></tr>';
        return;
      }
      table.innerHTML = provinces.map(function (province) {
        var item = byProvince[province];
        return '<tr><td>' + escapeProvinceTableText(province) + '</td>' +
          '<td>' + item.total.toLocaleString('id-ID') + '</td>' +
          '<td class="hotspot-table-high">' + item.high.toLocaleString('id-ID') + '</td>' +
          '<td class="hotspot-table-medium">' + item.medium.toLocaleString('id-ID') + '</td>' +
          '<td class="hotspot-table-low">' + item.low.toLocaleString('id-ID') + '</td></tr>';
      }).join('');
    }).catch(function (error) {
      if (requestId !== provinceTableRequestId) return;
      status.textContent = 'Data hotspot gagal dimuat. Coba ubah filter atau muat ulang sheet.';
      total.textContent = 'Gagal dimuat';
      table.innerHTML = '';
      console.error('[Hotspot] Gagal memuat tabel provinsi:', error);
    });
  }

  function renderSheetTable() {
    var container = document.getElementById('hs-sheet-table');
    if (!container) return;
    container.innerHTML =
      '<div class="hs-table-wrap" style="margin-top:12px;">' +
        '<div class="hs-table-header">' +
          '<div class="hs-table-title">Sebaran Hotspot per Provinsi</div>' +
          '<div class="hs-table-total" id="hsProvinceTableTotal">Memuat…</div>' +
        '</div>' +
        '<div class="hotspot-province-filters">' +
          '<label>Rentang waktu<select id="hsProvinceLate"><option value="12">12 jam</option><option value="24" selected>24 jam</option><option value="48">48 jam</option></select></label>' +
          '<fieldset><legend>Satelit</legend>' +
            '<label><input type="checkbox" value="NASA-MODIS" checked> MODIS</label>' +
            '<label><input type="checkbox" value="NASA-NOAA20" checked> NOAA-20</label>' +
            '<label><input type="checkbox" value="NASA-NOAA21" checked> NOAA-21</label>' +
          '</fieldset>' +
        '</div>' +
        '<div class="hotspot-province-status" id="hsProvinceTableStatus" aria-live="polite"></div>' +
        '<div class="hs-table-scroll" style="max-height:200px;overflow-y:auto;">' +
          '<table class="hs-table">' +
            '<thead><tr>' +
              '<th>Provinsi</th><th style="text-align:center;">Total</th>' +
              '<th style="text-align:center;">High</th><th style="text-align:center;">Med</th><th style="text-align:center;">Low</th>' +
            '</tr></thead><tbody id="hsProvinceTableRows"></tbody>' +
          '</table>' +
        '</div>' +
      '</div>';
    var lateSelect = document.getElementById('hsProvinceLate');
    var satelliteInputs = container.querySelectorAll('.hotspot-province-filters input[type="checkbox"]');
    var rows = document.getElementById('hsProvinceTableRows');
    var status = document.getElementById('hsProvinceTableStatus');
    var total = document.getElementById('hsProvinceTableTotal');
    function refresh() {
      var selected = Array.prototype.filter.call(satelliteInputs, function (input) { return input.checked; }).map(function (input) { return input.value; });
      loadProvinceTable(lateSelect.value, selected, rows, status, total);
    }
    lateSelect.addEventListener('change', refresh);
    Array.prototype.forEach.call(satelliteInputs, function (input) { input.addEventListener('change', refresh); });
    refresh();
  }

  /* ── Luas Kebakaran ── */
  function renderSheetLuas() {
    var container = document.getElementById('hs-sheet-luas');
    if (!container) return;

    container.innerHTML = '<div style="text-align:center;padding:8px;color:#94a3b8;font-size:10px;">Memuat...</div>';

    var xhr = new XMLHttpRequest();
    xhr.open('GET', 'assets/data/luas-kebakaran.json', true);
    xhr.onreadystatechange = function () {
      if (xhr.readyState !== 4) return;
      if (xhr.status >= 200 && xhr.status < 300) {
        try {
          var json = JSON.parse(xhr.responseText);
          buildLuasHtml(container, json.total, json.last);
        } catch (e) {
          container.innerHTML = '';
        }
      }
    };
    xhr.send();
  }

  function buildLuasHtml(container, totalData, lastUpdate) {
    if (!totalData || !totalData.length) { container.innerHTML = ''; return; }

    function parseNum(s) { return parseFloat(String(s).replace(/\./g, '').replace(',', '.')) || 0; }
    function fmtVal(v) { return v >= 1000000 ? (v/1000000).toFixed(1)+' Jt' : v >= 1000 ? (v/1000).toFixed(1)+' Rb' : v.toFixed(0); }

    var years = [], vals = [], max = 0;
    for (var i = 0; i < totalData.length; i++) {
      var v = parseNum(totalData[i].total);
      years.push(String(totalData[i].tahun));
      vals.push(v);
      if (v > max) max = v;
    }
    if (max === 0) max = 1;

    var bars = '';
    for (var j = 0; j < years.length; j++) {
      var pct = (vals[j] / max) * 100;
      bars += '<div class="luas-chart-bar-wrap">' +
        '<div class="luas-chart-bar-val">' + fmtVal(vals[j]) + '</div>' +
        '<div class="luas-chart-bar" style="height:' + Math.max(2, pct) + '%;"></div>' +
        '<div class="luas-chart-bar-label">' + years[j] + '</div>' +
      '</div>';
    }

    container.innerHTML =
      '<div class="luas-chart">' +
        '<div class="luas-chart-header">' +
          '<div class="luas-chart-title">Indikasi Luas Kebakaran</div>' +
          '<div class="luas-chart-subtitle">Total nasional (ha) &middot; ' + (lastUpdate || '') + '</div>' +
        '</div>' +
        '<div class="luas-chart-body"><div class="luas-chart-bars">' + bars + '</div></div>' +
      '</div>';
  }

  /* ── CO2 Emissions ── */
  function renderSheetCo2() {
    var container = document.getElementById('hs-sheet-co2');
    if (!container) return;

    container.innerHTML = '<div style="text-align:center;padding:8px;color:#94a3b8;font-size:10px;">Memuat...</div>';

    var xhr = new XMLHttpRequest();
    xhr.open('GET', 'assets/data/emisi-co2.json', true);
    xhr.onreadystatechange = function () {
      if (xhr.readyState !== 4) return;
      if (xhr.status >= 200 && xhr.status < 300) {
        try {
          var json = JSON.parse(xhr.responseText);
          buildCo2Html(container, json);
        } catch (e) {
          container.innerHTML = '';
        }
      }
    };
    xhr.send();
  }

  function buildCo2Html(container, json) {
    if (!json || !json.tahun || !json.data) { container.innerHTML = ''; return; }

    function parseNum(s) { return parseFloat(String(s).replace(/\./g, '').replace(',', '.')) || 0; }
    function fmtVal(v) { return v >= 1e9 ? (v/1e9).toFixed(1)+' M' : v >= 1e6 ? (v/1e6).toFixed(1)+' Jt' : v >= 1000 ? (v/1000).toFixed(1)+' Rb' : v.toFixed(0); }

    var years = json.tahun.map(String);
    var totals = [];
    for (var yi = 0; yi < years.length; yi++) {
      var sum = 0;
      var provs = Object.keys(json.data);
      for (var pi = 0; pi < provs.length; pi++) {
        var arr = json.data[provs[pi]];
        for (var di = 0; di < arr.length; di++) {
          if (String(arr[di].tahun) === years[yi]) sum += parseNum(arr[di].luas);
        }
      }
      totals.push(sum);
    }

    var max = 0;
    for (var k = 0; k < totals.length; k++) { if (totals[k] > max) max = totals[k]; }
    if (max === 0) max = 1;

    var bars = '';
    for (var j = 0; j < years.length; j++) {
      var pct = (totals[j] / max) * 100;
      bars += '<div class="co2-chart-bar-wrap">' +
        '<div class="co2-chart-bar-val">' + fmtVal(totals[j]) + '</div>' +
        '<div class="co2-chart-bar" style="height:' + Math.max(2, pct) + '%;"></div>' +
        '<div class="co2-chart-bar-label">' + years[j] + '</div>' +
      '</div>';
    }

    container.innerHTML =
      '<div class="co2-chart">' +
        '<div class="co2-chart-header">' +
          '<div class="co2-chart-title">Emisi CO2 Karhutla</div>' +
          '<div class="co2-chart-subtitle">Total nasional (ha)</div>' +
        '</div>' +
        '<div class="co2-chart-body"><div class="co2-chart-bars">' + bars + '</div></div>' +
      '</div>';
  }

  })();
