(function () {
  'use strict';

  var MAP = window.map;
  if (!MAP || !window.L) return;

  var BASE_RUN = Date.parse('2026-12-26T08:50:00Z');
  var CYCLE = '202612251200';
  var host = document.getElementById('wofiMaritimeLayerControls');
  var status = document.getElementById('wofiMaritimeStatus');
  var layers = Object.create(null);
  var flowUrl = 'https://maritim.bmkg.go.id/api-ofs/api/vectors/flow/u/v/{z}/{x}/{y}.png?cycle=' + CYCLE + '&time_idx=21&depth_idx=0';
  var currentSpeedUrl = 'https://maritim.bmkg.go.id/api-ofs/api/tiles/flow/current_speed_uv/{z}/{x}/{y}.png?cycle=' + CYCLE + '&time_idx=21&depth_idx=0';
  var waveHeightUrl = 'https://maritim.bmkg.go.id/api-ofs/api/tiles/wave/hs/{z}/{x}/{y}.png?cycle=' + CYCLE + '&time_idx=21&depth_idx=0';
  var waveDirectionUrl = 'https://maritim.bmkg.go.id/api-ofs/api/wave_dir_vectors/{z}/{x}/{y}.png?cycle=' + CYCLE + '&time_idx=21&depth_idx=0';

  function setStatus(message) { if (status) status.textContent = message || ''; }
  function satelliteUrl(minutesAgo) {
    var timestamp = new Date(BASE_RUN - minutesAgo * 60000).toISOString().replace(/\.\d{3}Z$/, 'Z');
    return 'https://maritim.bmkg.go.id/api-sat/tile/{z}/{x}/{y}.png?tiletype=himawari9&modelname=himawari9&param=EH&baserun=' + encodeURIComponent(timestamp);
  }
  function timeText(control, index) {
    if (control.satellite) return new Date(BASE_RUN - index * 60000).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) + ' WIB';
    return 'Indeks ' + index;
  }
  function makeTile(url, attribution, opacity, nativeZoom) {
    return L.tileLayer(url, { minZoom: 2, maxZoom: 12, maxNativeZoom: nativeZoom || 5, opacity: opacity || 0.88, attribution: attribution });
  }
  function addBoundaries(group) {
    var boundaries = window.WOFI_MARITIME_BOUNDARIES;
    if (!boundaries) return group;
    var casing = L.geoJSON(boundaries, { style: { color: '#fff', weight: 3, opacity: 0.92, fillOpacity: 0 } });
    var line = L.geoJSON(boundaries, { style: { color: '#334155', weight: 1.1, opacity: 0.9, fillOpacity: 0 } });
    casing._wofiBoundary = true; line._wofiBoundary = true;
    group.addLayer(casing); group.addLayer(line);
    return group;
  }
  function withBoundaries(layer) {
    var group = L.layerGroup();
    group.addLayer(layer);
    return addBoundaries(group);
  }
  function makeSatellite() {
    return withBoundaries(makeTile(satelliteUrl(0), 'Citra satelit: BMKG Maritim', 0.82, 5));
  }

  var controls = [
    { id: 'wofiMaritimeHimawariToggle', title: 'Himawari-9 IR', description: 'Citra inframerah · BMKG Maritim', swatch: 'wofi-maritime-satellite-swatch', legend: 'Interpretasi warna suhu puncak awan', legendType: 'himawari', satellite: true, initial: 0, max: 180, step: 10, create: makeSatellite },
    { id: 'wofiOceanFlowToggle', title: 'Arus laut', description: 'Vektor arus permukaan · BMKG OFS', swatch: 'wofi-ocean-flow-swatch', legend: 'Arah dan gerak arus permukaan', lut: 'flow_current_speed', min: '0', maxLabel: '386 cm/s', initial: 21, max: 72, step: 1, create: function () { return withBoundaries(makeTile(flowUrl, 'Arus laut: BMKG Ocean Forecast System', 0.95, 4)); } },
    { id: 'wofiWaveHeightToggle', title: 'Tinggi gelombang', description: 'Gelombang signifikan · BMKG OFS', swatch: 'wofi-wave-height-swatch', legend: 'Tinggi gelombang signifikan (Hs)', lut: 'wave_hs', min: '0 m', maxLabel: '12 m', initial: 21, max: 72, step: 1, create: function () { return withBoundaries(makeTile(waveHeightUrl, 'Tinggi gelombang: BMKG Ocean Forecast System')); } },
    { id: 'wofiWaveDirectionToggle', title: 'Arah gelombang', description: 'Arah rambat · BMKG OFS', swatch: 'wofi-wave-direction-swatch', legend: 'Arah rambat gelombang pada permukaan laut', legendType: 'direction', initial: 21, max: 72, step: 1, create: function () { return withBoundaries(makeTile(waveDirectionUrl, 'Arah gelombang: BMKG Ocean Forecast System', 0.95, 4)); } },
    { id: 'wofiWindSpeedToggle', title: 'Kecepatan angin', description: 'Angin permukaan · BMKG OFS', swatch: 'wofi-wind-speed-swatch', legend: 'Kecepatan angin permukaan', lut: 'wind_speed', min: '0 m/s', maxLabel: '30 m/s', initial: 7, max: 72, step: 1, create: function () { return withBoundaries(makeTile('https://maritim.bmkg.go.id/api-ofs/api/tiles/atmos/wind_speed_uv/{z}/{x}/{y}.png?cycle=' + CYCLE + '&time_idx=7&depth_idx=0', 'Kecepatan angin: BMKG Ocean Forecast System')); } },
    { id: 'wofiCurrentSpeedToggle', title: 'Kecepatan arus', description: 'Kecepatan arus permukaan · BMKG OFS', swatch: 'wofi-current-speed-swatch', legend: 'Kecepatan arus permukaan', lut: 'flow_current_speed', min: '0 cm/s', maxLabel: '386 cm/s', initial: 21, max: 72, step: 1, create: function () { return withBoundaries(makeTile(currentSpeedUrl, 'Kecepatan arus: BMKG Ocean Forecast System')); } },
    { id: 'wofiWavePeriodToggle', title: 'Periode gelombang', description: 'Periode dominan (T01) · BMKG OFS', swatch: 'wofi-wave-period-swatch', legend: 'Periode gelombang dominan (T01)', lut: 'wave_t01', min: '0 s', maxLabel: '20 s', initial: 21, max: 72, step: 1, create: function () { return withBoundaries(makeTile('https://maritim.bmkg.go.id/api-ofs/api/tiles/wave/t01/{z}/{x}/{y}.png?cycle=' + CYCLE + '&time_idx=21&depth_idx=0', 'Periode gelombang: BMKG Ocean Forecast System')); } },
    { id: 'wofiSwellHeightToggle', title: 'Tinggi alun', description: 'Alun (PHS01) · BMKG OFS', swatch: 'wofi-swell-height-swatch', legend: 'Tinggi alun (PHS01)', lut: 'wave_phs01', min: '0 m', maxLabel: '12 m', initial: 21, max: 72, step: 1, create: function () { return withBoundaries(makeTile('https://maritim.bmkg.go.id/api-ofs/api/tiles/wave/phs01/{z}/{x}/{y}.png?cycle=' + CYCLE + '&time_idx=21&depth_idx=0', 'Tinggi alun: BMKG Ocean Forecast System')); } }
  ];

  function makeRange(min, max, step, value, label) {
    var input = document.createElement('input');
    input.type = 'range'; input.min = String(min); input.max = String(max); input.step = String(step); input.value = String(value);
    input.setAttribute('aria-label', label);
    return input;
  }
  function setLayerOpacity(layer, opacity) {
    if (!layer) return;
    if (layer._wofiBoundary) return;
    if (layer.eachLayer) layer.eachLayer(function (child) { setLayerOpacity(child, opacity); });
    else if (layer.setOpacity) layer.setOpacity(opacity);
    else if (layer.setStyle) layer.setStyle({ opacity: opacity, fillOpacity: 0 });
  }
  function buildLegend(control) {
    var legend = document.createElement('div');
    legend.className = 'wofi-satellite-legend';
    var title = document.createElement('strong'); title.textContent = control.legend; legend.appendChild(title);
    if (control.legendType === 'himawari') {
      var infraredScale = document.createElement('span');
      infraredScale.className = 'wofi-himawari-legend-scale';
      infraredScale.setAttribute('role', 'img');
      infraredScale.setAttribute('aria-label', 'Skala kualitatif suhu puncak awan Himawari IR Enhanced');
      legend.appendChild(infraredScale);
      var infraredLabels = document.createElement('div'); infraredLabels.className = 'wofi-satellite-legend-labels';
      infraredLabels.innerHTML = '<span>Lebih hangat · cerah</span><span>Lebih dingin · awan tinggi</span>';
      legend.appendChild(infraredLabels);
      var infraredNote = document.createElement('small'); infraredNote.textContent = 'Warna jingga–merah menandai puncak awan lebih dingin dan pertumbuhan awan kuat.';
      legend.appendChild(infraredNote);
    } else if (control.legendType === 'direction') {
      var compass = document.createElement('div'); compass.className = 'wofi-wave-compass';
      compass.setAttribute('role', 'img'); compass.setAttribute('aria-label', 'Kompas arah rambat gelombang: utara, timur, selatan, dan barat');
      compass.innerHTML = '<span class="north">N</span><span class="east">E</span><span class="south">S</span><span class="west">W</span><span class="arrow nw">↖</span><span class="arrow n">↑</span><span class="arrow ne">↗</span><span class="arrow w">←</span><span class="arrow center">•</span><span class="arrow e">→</span><span class="arrow sw">↙</span><span class="arrow s">↓</span><span class="arrow se">↘</span>';
      legend.appendChild(compass);
      var directionNote = document.createElement('small'); directionNote.textContent = 'Orientasi panah menunjukkan arah rambat pada peta.';
      legend.appendChild(directionNote);
    } else if (control.lut) {
      var scale = document.createElement('img');
      scale.className = 'wofi-maritime-legend-image';
      var upper = control.lut === 'flow_current_speed' ? '386.0001370316379' : (control.lut === 'wind_speed' ? '30' : '12');
      scale.src = 'https://maritim.bmkg.go.id/api-ofs/api/colormap_lut?layer_id=' + encodeURIComponent(control.lut) + '&vmin=0&vmax=' + upper;
      scale.alt = 'Skala warna ' + control.title + ' BMKG';
      scale.onerror = function () {
        var fallback = document.createElement('span');
        fallback.className = 'wofi-maritime-legend-gradient';
        fallback.setAttribute('role', 'img');
        fallback.setAttribute('aria-label', 'Skala warna perkiraan ' + control.title + '; legenda BMKG tidak tersedia');
        scale.parentNode.replaceChild(fallback, scale);
        var note = document.createElement('small');
        note.className = 'wofi-maritime-legend-fallback-note';
        note.textContent = 'Skala warna BMKG tidak tersedia; ditampilkan sebagai acuan umum.';
        fallback.parentNode.appendChild(note);
      };
      legend.appendChild(scale);
      var labels = document.createElement('div'); labels.className = 'wofi-satellite-legend-labels';
      var low = document.createElement('span'); low.textContent = control.min;
      var high = document.createElement('span'); high.textContent = control.maxLabel;
      labels.appendChild(low); labels.appendChild(high); legend.appendChild(labels);
    } else {
      var note = document.createElement('small'); note.textContent = 'Simbol dan warna mengikuti overlay BMKG'; legend.appendChild(note);
    }
    return legend;
  }
  function addControl(control) {
    if (!host) return;
    var card = document.createElement('div'); card.className = 'wofi-satellite-overlay-option';
    var label = document.createElement('label'); label.className = 'wofi-layer-option'; label.htmlFor = control.id;
    var checkbox = document.createElement('input'); checkbox.type = 'checkbox'; checkbox.id = control.id;
    var swatch = document.createElement('span'); swatch.className = 'wofi-layer-swatch ' + control.swatch;
    var text = document.createElement('span');
    var title = document.createElement('strong'); title.textContent = control.title;
    var description = document.createElement('small'); description.textContent = control.description;
    text.appendChild(title); text.appendChild(description); label.appendChild(checkbox); label.appendChild(swatch); label.appendChild(text); card.appendChild(label);

    var details = document.createElement('details'); details.className = 'wofi-satellite-controls';
    var summary = document.createElement('summary'); summary.textContent = 'Legenda & waktu'; details.appendChild(summary);
    details.appendChild(buildLegend(control));

    var opacityWrap = document.createElement('label'); opacityWrap.className = 'wofi-satellite-opacity';
    var opacityCaption = document.createElement('span'); opacityCaption.textContent = 'Opasitas';
    var opacityValue = document.createElement('output'); opacityValue.textContent = '88%'; opacityCaption.appendChild(opacityValue);
    var opacityInput = makeRange(0, 100, 5, control.satellite ? 82 : 88, 'Opasitas ' + control.title);
    opacityValue.textContent = opacityInput.value + '%';
    opacityWrap.appendChild(opacityCaption); opacityWrap.appendChild(opacityInput); details.appendChild(opacityWrap);

    var timeWrap = document.createElement('label'); timeWrap.className = 'wofi-satellite-time';
    var timeCaption = document.createElement('span'); timeCaption.textContent = control.satellite ? 'Waktu citra' : 'Waktu prakiraan';
    var timeValue = document.createElement('output'); timeValue.textContent = timeText(control, control.initial); timeCaption.appendChild(timeValue);
    var timeInput = makeRange(0, control.max, control.step, control.initial, 'Pilih waktu ' + control.title);
    timeWrap.appendChild(timeCaption); timeWrap.appendChild(timeInput); details.appendChild(timeWrap); card.appendChild(details); host.appendChild(card);

    checkbox.addEventListener('change', function () {
      if (checkbox.checked) {
        if (!layers[control.id]) {
          layers[control.id] = control.create();
          if (layers[control.id] && layers[control.id].on) layers[control.id].on('tileerror', function () { setStatus('Layer ' + control.title + ' tidak dapat dimuat dari BMKG'); });
          if (!control.satellite && layers[control.id] && layers[control.id].setUrl) layers[control.id]._wofiBaseUrl = layers[control.id]._url;
        }
        layers[control.id].addTo(MAP); setLayerOpacity(layers[control.id], Number(opacityInput.value) / 100); setStatus(control.title + ' aktif');
      } else if (layers[control.id]) { MAP.removeLayer(layers[control.id]); setStatus(''); }
    });
    opacityInput.addEventListener('input', function () {
      opacityValue.textContent = opacityInput.value + '%';
      setLayerOpacity(layers[control.id], Number(opacityInput.value) / 100);
    });
    timeInput.addEventListener('input', function () {
      var selected = Number(timeInput.value); timeValue.textContent = timeText(control, selected);
      if (control.satellite) {
        if (layers[control.id] && layers[control.id].eachLayer) layers[control.id].eachLayer(function (child) { if (child.setUrl) child.setUrl(satelliteUrl(selected)); });
      } else if (layers[control.id] && layers[control.id].setUrl) {
        layers[control.id].setUrl(layers[control.id]._wofiBaseUrl.replace(/time_idx=\d+/, 'time_idx=' + selected));
      }
    });
  }

  controls.forEach(addControl);
}());
