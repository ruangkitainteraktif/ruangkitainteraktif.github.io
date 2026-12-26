/* Ringkasan tematik dari titik yang dipilih pengguna. */
(function () {
  'use strict';

  var categories = [
    { id: 'wilayah', label: 'Wilayah', sources: [] },
    { id: 'penduduk', label: 'Penduduk', sources: [] },
    { id: 'iklim', label: 'Iklim', sources: [] },
    { id: 'bencana', label: 'Bencana', sources: [
      { label: 'Hotspot karhutla · SIPONGI', kind: 'sipongi', radius: 25 },
      { label: 'Gunung api terdekat · PVMBG/MAGMA', kind: 'volcano', radius: 200, url: 'assets/data/gunung.json' },
      { label: 'Gempa terbaru · BMKG', kind: 'bmkg', radius: 200, url: 'https://data.bmkg.go.id/DataMKG/TEWS/autogempa.json' },
      { label: 'Gempa M5+ · BMKG', kind: 'bmkg', radius: 200, url: 'https://data.bmkg.go.id/DataMKG/TEWS/gempaterkini.json' },
      { label: 'Gempa dirasakan · BMKG', kind: 'bmkg', radius: 200, url: 'https://data.bmkg.go.id/DataMKG/TEWS/gempadirasakan.json' },
      { label: 'Riwayat gempa · BMKG', kind: 'geojson', radius: 200, url: 'https://bmkg-content-inatews.storage.googleapis.com/histori.json' },
      { label: 'Katalog gempa · BMKG', kind: 'geojson', radius: 200, url: 'https://bmkg-content-inatews.storage.googleapis.com/katalog_gempa.json' },
      { label: 'Sensor seismic · BMKG', kind: 'sensor', radius: 200, url: 'https://bmkg-content-inatews.storage.googleapis.com/sensor_seismic.json' },
      { label: 'Katalog gempa global · USGS', distance: 200000, url: 'https://services9.arcgis.com/RHVPKKiFTONKtxq3/ArcGIS/rest/services/Historical_Quakes/FeatureServer/0/query' },
      { label: 'Sensor global · GEOFON/GSN', kind: 'sensor', radius: 200, url: 'https://bmkg-content-inatews.storage.googleapis.com/sensor_global.json' },
      { label: 'Patahan Indonesia · BNPB · 1', distance: 50000, url: 'https://gis.bnpb.go.id/server/rest/services/inarisk/Faults/MapServer/0/query' },
      { label: 'Patahan Indonesia · BNPB · 2', distance: 50000, url: 'https://gis.bnpb.go.id/server/rest/services/inarisk/Faults/MapServer/1/query' },
      { label: 'Patahan Indonesia · BNPB · 3', distance: 50000, url: 'https://gis.bnpb.go.id/server/rest/services/inarisk/Faults/MapServer/2/query' },
      { label: 'Patahan Indonesia · BNPB · 4', distance: 50000, url: 'https://gis.bnpb.go.id/server/rest/services/inarisk/Faults/MapServer/3/query' },
      { label: 'Patahan Indonesia · BNPB · 5', distance: 50000, url: 'https://gis.bnpb.go.id/server/rest/services/inarisk/Faults/MapServer/4/query' },
      { label: 'Patahan Indonesia · BNPB · 6', distance: 50000, url: 'https://gis.bnpb.go.id/server/rest/services/inarisk/Faults/MapServer/5/query' },
      { label: 'Patahan Indonesia · BNPB · 7', distance: 50000, url: 'https://gis.bnpb.go.id/server/rest/services/inarisk/Faults/MapServer/6/query' },
      { label: 'Patahan PUSGEN 2024 · BNPB', distance: 50000, url: 'https://gis.bnpb.go.id/server/rest/services/inarisk/Faults_new/MapServer/0/query' },
      { label: 'Patahan PUSGEN 2024 · BNPB · lapisan 2', distance: 50000, url: 'https://gis.bnpb.go.id/server/rest/services/inarisk/Faults_new/MapServer/1/query' },
      { label: 'Zona patahan dunia · USGS · lempeng', distance: 50000, url: 'https://earthquake.usgs.gov/arcgis/rest/services/eq/map_plateboundaries/MapServer/0/query' },
      { label: 'Zona patahan dunia · USGS · batas', distance: 50000, url: 'https://earthquake.usgs.gov/arcgis/rest/services/eq/map_plateboundaries/MapServer/1/query' },
      { label: 'Jalur evakuasi · BNPB · arteri utama', distance: 10000, url: 'https://gis.bnpb.go.id/server/rest/services/inarisk/Jalur_evakuasi/MapServer/0/query' },
      { label: 'Jalur evakuasi · BNPB · kolektor', distance: 10000, url: 'https://gis.bnpb.go.id/server/rest/services/inarisk/Jalur_evakuasi/MapServer/1/query' },
      { label: 'Jalur evakuasi · BNPB · jalan lokal', distance: 10000, url: 'https://gis.bnpb.go.id/server/rest/services/inarisk/Jalur_evakuasi/MapServer/2/query' },
      { label: 'Jalur evakuasi · BNPB · jalan lain', distance: 10000, url: 'https://gis.bnpb.go.id/server/rest/services/inarisk/Jalur_evakuasi/MapServer/3/query' },
      { label: 'Hotspot VIIRS · Global', distance: 10000, url: 'https://services9.arcgis.com/RHVPKKiFTONKtxq3/ArcGIS/rest/services/Satellite_VIIRS_Thermal_Hotspots_and_Fire_Activity/FeatureServer/0/query' },
      { label: 'Hotspot MODIS · 48 jam', distance: 10000, url: 'https://services9.arcgis.com/RHVPKKiFTONKtxq3/ArcGIS/rest/services/MODIS_Thermal_v1/FeatureServer/0/query', where: 'HOURS_OLD <= 48' },
      { label: 'Hotspot MODIS · 7 hari', distance: 10000, url: 'https://services9.arcgis.com/RHVPKKiFTONKtxq3/ArcGIS/rest/services/MODIS_Thermal_v1/FeatureServer/1/query', where: 'DAY_OF_ACQ <= 7' }
    ] },
    { id: 'pertanian', label: 'Ekonomi', sources: [] },
    { id: 'agri', label: 'Pertanian', sources: [] },
    { id: 'utility', label: 'Utilitas', sources: [] },
    { id: 'geologi', label: 'Geologi', sources: [
      { label: 'Peta Geologi - BNPB', url: 'https://gis.bnpb.go.id/server/rest/services/thematic/PETA_GEOLOGI/MapServer/1/query' },
      { label: 'Kerentanan Likuifaksi - BIG', url: 'https://kspservices.big.go.id/satupeta/rest/services/PUBLIK/SUMBER_DAYA_ALAM_DAN_LINGKUNGAN/MapServer/43/query' }
    ] },
    { id: 'lingkungan', label: 'Lingkungan', sources: [
      { label: 'Penggunaan Tanah - BIG', url: 'https://kspservices.big.go.id/satupeta/rest/services/PUBLIK/SUMBER_DAYA_ALAM_DAN_LINGKUNGAN/MapServer/3/query' },
    ] },
    { id: 'kehutanan', label: 'Kehutanan', sources: [
      { label: 'Kawasan Hutan - Simontana', url: 'https://simontana.kehutanan.go.id/arcgis/rest/services/simontana/kh/MapServer/0/query' }
    ] }
  ];

  var bigUtilityLayers = [
    [0,'Pelabuhan perikanan','Transportasi'],[1,'Pelabuhan umum','Transportasi'],[2,'Pelabuhan penyeberangan','Transportasi'],[3,'Terminal khusus','Transportasi'],[4,'Bandara','Transportasi'],
    [6,'Jaringan rel','Transportasi'],[7,'Stasiun kereta api','Transportasi'],[8,'Jaringan listrik','Energi'],[9,'Gardu induk','Energi'],[10,'Pembangkit listrik (area)','Energi'],[11,'Pembangkit listrik','Energi'],
    [13,'Jalan nasional non-tol','Jalan'],[14,'Jalan nasional tol','Jalan'],[15,'TPA','Sanitasi & air'],[16,'IPAL','Sanitasi & air'],[17,'IPLT','Sanitasi & air'],[18,'SPAM','Sanitasi & air'],[19,'Bendungan eksisting','Sanitasi & air'],[20,'Bendungan rencana','Sanitasi & air'],[21,'Sabo dam','Sanitasi & air'],[22,'Pengaman pantai','Maritim & udara'],
    [23,'Rusunawa','Permukiman'],[25,'Terminal BBM','Energi'],[26,'Terminal LPG','Energi'],[27,'Kilang minyak','Energi'],[28,'Pasar rakyat dan pasar desa','Perdagangan'],[29,'Alur pelayaran laut','Maritim & udara'],[30,'Ruang udara','Maritim & udara'],[31,'Lingkungan kerja dan kepentingan pelabuhan','Maritim & udara'],[32,'KKOP','Maritim & udara'],[33,'Sarana bantu navigasi pelayaran','Maritim & udara'],
    [35,'Daerah irigasi rawa potensial','Irigasi'],[36,'Daerah irigasi rawa fungsional','Irigasi'],[37,'Daerah irigasi rawa baku','Irigasi'],[39,'Daerah irigasi teknis potensial','Irigasi'],[40,'Daerah irigasi teknis fungsional','Irigasi'],[41,'Daerah irigasi teknis baku','Irigasi'],[43,'Gudang','Logistik'],[44,'Pusat distribusi','Logistik'],[45,'Layanan keuangan','Layanan'],[46,'Aset tanah/gedung/bangunan BUMN','Aset BUMN'],[47,'Kawasan gudang BUMN','Aset BUMN']
  ].map(function (row) {
    var infrastructureIds = [6, 8, 13, 14, 22, 29, 30, 31, 32, 35, 36, 37, 39, 40, 41];
    return { id: row[0], label: row[1], group: row[2], type: infrastructureIds.indexOf(row[0]) >= 0 ? 'Prasarana' : 'Sarana', url: 'https://kspservices.big.go.id/satupeta/rest/services/PUBLIK/SARANA_PRASARANA/MapServer/' + row[0] + '/query' };
  });

  var sheet, tabs, content, requestId = 0, disasterLoadToken = 0;
  var current = null, addressRequest = Promise.resolve(null);
  var boundaryCache = Object.create(null), boundaryLayer = null, activeBoundaryKey = '';
  var bmkgLocationsPromise = null;
  var volcanoDataPromise = null;
  var nearbyCctv = [], cctvMarkerLayer = null, cctvMarkersVisible = false, nearbyCctvLoading = false;
  var cctvGeoJsonPromise = null;
  var nearbyPorts = [], nearbyPortsLoading = false, bmkgPortsPromise = null, selectedPortCode = '', portMarkerLayer = null;
  var nearbyPlaces = [], nearbyPlacesLoading = false, nearbyPlacesError = false, nearbyPlacesMarkerLayer = null, selectedNearbyPlaceIndex = -1;
  var bigUtilityResults = [], bigUtilityLoading = false;
  var bigUtilityHighlightLayer = null, activeBigUtilityKey = '';
  var bigUtilityInsightExpanded = { Sarana: false, Prasarana: false };
  var insightState = {};
  var inflationChart = null, inflationChartData = null;
  var fieldNames = {
    NAMOBJ: 'Nama', UMUROBJ: 'Umur geologi', SIMOBJ: 'Simbol', FCODE: 'Kode',
    WADMKD: 'Desa', WADMKK: 'Kabupaten/kota', WADMPR: 'Provinsi',
    pulau: 'Pulau', provinsi: 'Provinsi', kabupaten: 'Kabupaten', kecamatan: 'Kecamatan',
    alamat: 'Alamat', nama_pimpi: 'Nama pimpinan', penyuluh_p: 'Penyuluh PNS',
    poktan: 'Kelompok tani', gapoktan: 'Gapoktan', q_name19: 'Nama lahan', Qname_2023: 'Nama lahan',
    Luas_Ha: 'Luas (ha)', lsd: 'Jenis lahan', ptnobjname: 'Penggunaan tanah',
    kerentanan: 'Kerentanan', namaobj: 'Nama objek', klas_erosi: 'Kelas erosi',
    Name: 'Nama', Segment: 'Segmen', Type: 'Jenis', Mmax: 'Magnitudo maksimum',
    acq_date: 'Tanggal', confidence: 'Keyakinan', satellite: 'Satelit',
    WILAYAH: 'Wilayah', fungsi: 'Fungsi', FUNGSI: 'Fungsi', kawasan: 'Kawasan', NAMA: 'Nama',
    NAMAOBJ: 'Nama objek', WADMKK: 'Kabupaten/kota', WADMPR: 'Provinsi',
    JENIS: 'Jenis', STATUS: 'Status', KONDISI: 'Kondisi', ALAMAT: 'Alamat', KAPASITAS: 'Kapasitas',
    KETERANGAN: 'Keterangan', NAMA_KAWASAN: 'Nama kawasan', TAHUN: 'Tahun'
  };

  function esc(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function renderInsightCards() {
    var host = document.getElementById('gi-panel-insight');
    if (!host) return;
    host.querySelectorAll('[data-gi-utility-summary]').forEach(function (details) {
      bigUtilityInsightExpanded[details.getAttribute('data-gi-utility-summary')] = details.open;
    });
    var place = insightState.wilayah || {};
    var weather = insightState.iklim || {};
    var population = insightState.penduduk || {};
    var coord = current ? Math.abs(current.lat).toFixed(5) + '°' + (current.lat < 0 ? 'S' : 'N') + ', ' + Math.abs(current.lng).toFixed(5) + '°' + (current.lng < 0 ? 'W' : 'E') : '—';
    var row = function (icon, title, value, note, tone) {
      return '<div class="gi-summary-row"><span class="gi-summary-row-icon gi-tone-' + tone + '" aria-hidden="true">' + icon + '</span><span class="gi-summary-row-label"><b>' + title + '</b><small>' + esc(note) + '</small></span><strong>' + esc(value) + '</strong></div>';
    };
    host.innerHTML = '<div class="gi-summary-card">' +
      '<div class="gi-summary-place"><div class="gi-summary-place-copy"><h2>' + esc(place.value || 'Mencari lokasi…') + '</h2><p>' + esc(place.detail || 'Mengidentifikasi wilayah dari titik pin') + '</p><div class="gi-summary-coordinates"><span aria-hidden="true">◎</span>' + esc(coord) + '</div><small class="gi-gps-status" data-gi-gps-status aria-live="polite"></small></div><button type="button" class="gi-gps-button" data-gi-gps aria-label="Gunakan lokasi GPS saya" title="Gunakan lokasi GPS saya"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.5"/></svg></button></div>' +
      '<div class="gi-summary-weather" aria-label="Cuaca saat ini">' +
        '<div><span class="gi-weather-metric-icon gi-weather-temperature" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none"><path d="M14 14.76V5a2 2 0 0 0-4 0v9.76a4 4 0 1 0 4 0Z"/><path d="M12 11v7"/></svg></span><strong>' + esc(weather.temperature || '—') + '</strong><span class="gi-weather-metric-label">Suhu</span></div>' +
        '<div><span class="gi-weather-metric-icon gi-weather-humidity" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none"><path d="M12 3s-6 6.4-6 11a6 6 0 0 0 12 0c0-4.6-6-11-6-11Z"/><path d="M9 15a3 3 0 0 0 3 3"/></svg></span><strong>' + esc(weather.humidity || '—') + '</strong><span class="gi-weather-metric-label">Kelembapan</span></div>' +
        '<div><span class="gi-weather-metric-icon gi-weather-wind" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none"><path d="M3 8h12a3 3 0 1 0-3-3"/><path d="M2 12h17a3 3 0 1 1-3 3"/><path d="M4 16h7a2 2 0 1 1-2 2"/></svg></span><strong>' + esc(weather.wind || '—') + '</strong><span class="gi-weather-metric-label">Angin</span></div>' +
      '</div>' +
      '<div class="gi-summary-population"><span>Penduduk sekitar</span><strong>' + esc(population.value || 'Memuat data…') + '</strong><small>' + esc(population.detail || 'Dataset Dukcapil tingkat desa/kecamatan') + '</small></div>' +
      '<div class="gi-summary-list">' +
        row('☂', 'Hujan', weather.rain || 'Memuat…', weather.rainNote || 'Prakiraan titik lokasi', weather.rainTone || 'blue') +
        row('☀', 'UV', weather.uvIndex || weather.uv || 'Memuat…', weather.uvIndex ? weather.uv : 'Indeks UV harian · model prakiraan', weather.uvTone || 'orange') +
        row('⚠', 'Peringatan dini', insightState.nowcasting && insightState.nowcasting.value || 'Memuat…', insightState.nowcasting && insightState.nowcasting.detail || 'Peringatan aktif BMKG · titik lokasi', insightState.nowcasting && insightState.nowcasting.tone || 'orange') +
        row('≋', 'AQI (PM2.5)', insightState.aqi && insightState.aqi.value || 'Memuat…', insightState.aqi && insightState.aqi.detail || 'Indeks kualitas udara', insightState.aqi && insightState.aqi.tone || 'gold') +
        row('⌁', 'Elevasi', insightState.elevation && insightState.elevation.value || 'Memuat…', 'Model elevasi global · estimasi', 'slate') +
        row('◈', 'Tutupan lahan', insightState.landcover && insightState.landcover.value || 'Memuat…', 'Sentinel‑2 · resolusi 10 m', 'green') +
        row('&#9638;', 'RTRW', insightState.rtrw && insightState.rtrw.value || 'Memuat…', insightState.rtrw && insightState.rtrw.detail || 'Rencana Tata Ruang Wilayah · KKP', 'blue') +
      '</div>' +
      '<div class="gi-summary-risk"><h3>Risiko wilayah</h3>' +
        row('&#127755;', 'Gunung api', insightState.volcano && insightState.volcano.value || 'Memuat…', insightState.volcano && insightState.volcano.detail || 'Status PVMBG/MAGMA · radius 200 km', 'orange') +
        row('&#128293;', 'Hotspot SIPONGI', insightState.hotspot && insightState.hotspot.value || 'Memuat…', insightState.hotspot && insightState.hotspot.detail || 'Titik panas 24 jam · radius 25 km', 'orange') +
        row('⌁', 'Gempa bumi', insightState.gempa && insightState.gempa.value || 'Memuat…', insightState.gempa && insightState.gempa.detail || 'Katalog gempa dirasakan BMKG · radius 200 km', 'orange') +
        row('⌂', 'Banjir', insightState.banjir && insightState.banjir.value || 'Memuat…', insightState.banjir && insightState.banjir.detail || 'Indeks bahaya BNPB', 'blue') +
      '</div>' +
      '<div class="gi-summary-food-security"><h3>Ketahanan pangan</h3>' +
        row('&#128200;', 'Inflasi provinsi', insightState.inflasi && insightState.inflasi.value || 'Memuat…', insightState.inflasi && insightState.inflasi.detail || 'BPS · tingkat provinsi', 'gold') +
        row('&#127978;', 'Pasar sekitar', insightState.pasar && insightState.pasar.value || 'Memuat…', insightState.pasar && insightState.pasar.detail || 'Sebaran Pasar Kemendag · radius 5 km', 'gold') +
        row('&#127968;', 'SPPG sekitar', insightState.sppg && insightState.sppg.value || 'Memuat…', insightState.sppg && insightState.sppg.detail || 'Dataset Sebaran SPPG · radius 5 km', 'purple') +
        row('&#127807;', 'FSVA wilayah', insightState.fsva && insightState.fsva.value || 'Memuat…', insightState.fsva && insightState.fsva.detail || 'FSVA 2025 · Badan Pangan Nasional', 'green') +
        row('&#127793;', 'Layanan penyuluhan', insightState.bpp && insightState.bpp.value || 'Memuat…', insightState.bpp && insightState.bpp.detail || 'BPP Kementerian Pertanian · radius 5 km', 'green') +
        row('&#128167;', 'Sumber air PU', insightState.sumberair && insightState.sumberair.value || 'Memuat…', insightState.sumberair && insightState.sumberair.detail || '7 jenis data Kementerian PU · radius 5 km', 'blue') +
      '</div>' +
      '<div class="gi-summary-utility"><h3>Utilitas sekitar</h3>' +
        row('&#128249;', 'CCTV terdekat', insightState.cctv && insightState.cctv.value || 'Memuat…', insightState.cctv && insightState.cctv.detail || 'GeoWatch · radius 1 km', 'blue') +
        '<details class="gi-summary-utility-group" data-gi-utility-summary="Geoapify"' + (bigUtilityInsightExpanded.Geoapify ? ' open' : '') + '><summary><span class="gi-summary-row-icon" aria-hidden="true">⌖</span><span class="gi-summary-row-label"><b>Fasilitas sekitar</b><small>Geoapify · ' + esc(nearbyPlacesLoading ? 'sedang mencari' : nearbyPlacesError ? 'data tidak tersedia' : 'tempat terdekat') + '</small></span><strong>' + esc(nearbyPlacesLoading ? 'Memuat…' : nearbyPlacesError ? 'Gagal' : nearbyPlaces.length + ' tempat') + '</strong><span class="gi-summary-utility-chevron" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="m6 9 6 6 6-6"/></svg></span></summary><div class="gi-summary-utility-rows">' +
          (nearbyPlaces.length ? nearbyPlaces.slice(0, 3).map(function (item, index) {
            return '<div class="gi-summary-place-row"><span><b>' + esc(item.name) + '</b><small>' + esc(item.categoryLabel) + ' · ' + item.distance.toFixed(1) + ' km</small></span><button type="button" data-gi-place-highlight="' + index + '" aria-pressed="' + (selectedNearbyPlaceIndex === index ? 'true' : 'false') + '">' + (selectedNearbyPlaceIndex === index ? 'Ditandai' : 'Sorot') + '</button></div>';
          }).join('') : '<p class="gi-muted">' + esc(nearbyPlacesLoading ? 'Hasil Geoapify sedang dimuat.' : nearbyPlacesError ? 'Layanan Geoapify tidak merespons.' : 'Belum ada hasil untuk titik ini.') + '</p>') +
          (nearbyPlaces.length ? '<button type="button" class="gi-summary-places-open" data-gi-open="utility">Lihat semua di Utilitas</button>' : '') +
        '</div></details>' +
        ['Sarana', 'Prasarana'].map(function (type) {
          var layers = bigUtilityResults.filter(function (item) { return item.type === type; });
          if (!layers.length) return '<details class="gi-summary-utility-group" data-gi-utility-summary="' + type + '"><summary><span class="gi-summary-row-icon" aria-hidden="true">&#9881;</span><span class="gi-summary-row-label"><b>' + type + '</b><small>Mencari layer BIG dalam radius 5 km</small></span><strong>Memuat…</strong><span class="gi-summary-utility-chevron" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="m6 9 6 6 6-6"/></svg></span></summary></details>';
          var total = layers.reduce(function (sum, item) { return sum + item.count; }, 0);
          var rows = layers.map(function (item) {
            return row('&#8226;', item.label, item.error ? 'Gagal dimuat' : item.count.toLocaleString('id-ID') + ' fitur', item.group + ' · radius 5 km · BIG', item.error ? 'slate' : item.count ? 'green' : 'slate');
          }).join('');
          return '<details class="gi-summary-utility-group" data-gi-utility-summary="' + type + '"' + (bigUtilityInsightExpanded[type] ? ' open' : '') + '><summary><span class="gi-summary-row-icon" aria-hidden="true">&#9881;</span><span class="gi-summary-row-label"><b>' + type + '</b><small>' + layers.filter(function (item) { return item.count > 0; }).length + ' dari ' + layers.length + ' layer · radius 5 km</small></span><strong>' + total.toLocaleString('id-ID') + ' fitur</strong><span class="gi-summary-utility-chevron" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="m6 9 6 6 6-6"/></svg></span></summary><div class="gi-summary-utility-rows">' + rows + '</div></details>';
        }).join('') +
      '</div>' +
      '<p class="gi-insight-footnote">Cuaca dan kualitas udara merupakan estimasi model. Risiko mengikuti cakupan peta sumber.</p>' +
    '</div>';
  }

  function setInsight(id, value, detail, extra) {
    insightState[id] = Object.assign({ value: value, detail: detail }, extra || {});
    renderInsightCards();
    if (id === 'rtrw') renderRtrwSheetData();
  }

  var RTRW_WMS_URL = 'https://portaldata.kkp.go.id/gis/wms';
  var RTRW_WMS_LAYER = 'data_spasial_dasar:RTRW_Kab1';
  var rtrwPolygonLayer = null, rtrwPolygonVisible = false;

  function clearRtrwPolygon() {
    var activeMap = window.map || window._map;
    if (activeMap && rtrwPolygonLayer && activeMap.hasLayer(rtrwPolygonLayer)) activeMap.removeLayer(rtrwPolygonLayer);
    rtrwPolygonLayer = null;
    rtrwPolygonVisible = false;
  }

  function rtrwGeoJsonFeature(feature, crsName) {
    if (!feature || !feature.geometry || !feature.geometry.coordinates) return null;
    var coordinates = feature.geometry.coordinates;
    var first = coordinates;
    while (Array.isArray(first) && Array.isArray(first[0])) first = first[0];
    var projected = /3857/.test(String(crsName || '')) || (Array.isArray(first) && Math.abs(Number(first[0])) > 180);
    function convert(value) {
      if (!Array.isArray(value)) return value;
      if (value.length >= 2 && Number.isFinite(Number(value[0])) && Number.isFinite(Number(value[1]))) {
        if (!projected) return value;
        var latlng = L.CRS.EPSG3857.unproject(L.point(Number(value[0]), Number(value[1])));
        return [latlng.lng, latlng.lat].concat(value.length > 2 ? value.slice(2) : []);
      }
      return value.map(convert);
    }
    return {
      type: 'Feature',
      properties: feature.properties || feature.attributes || {},
      geometry: { type: feature.geometry.type, coordinates: convert(coordinates) }
    };
  }

  function showRtrwPolygon(feature) {
    clearRtrwPolygon();
    var activeMap = window.map || window._map;
    if (!activeMap || !feature || !feature.geometry || !window.L) return false;
    var paneName = 'geointelRtrwSelected';
    var pane = activeMap.getPane(paneName) || activeMap.createPane(paneName);
    pane.style.zIndex = 650;
    rtrwPolygonLayer = L.geoJSON(feature, {
      pane: paneName,
      style: { color: '#d64045', weight: 3, opacity: 1, fillColor: '#f4c542', fillOpacity: 0.32 }
    }).addTo(activeMap);
    if (rtrwPolygonLayer.bringToFront) rtrwPolygonLayer.bringToFront();
    rtrwPolygonVisible = true;
    return true;
  }

  function toggleRtrwPolygon(button) {
    var state = insightState.rtrw || {};
    var feature = state.geoJsonFeatures && state.geoJsonFeatures[0];
    if (rtrwPolygonVisible) clearRtrwPolygon();
    else if (!showRtrwPolygon(feature)) return;
    if (button) {
      button.textContent = rtrwPolygonVisible ? 'Sembunyikan polygon' : 'Tampilkan polygon';
      button.setAttribute('aria-pressed', rtrwPolygonVisible ? 'true' : 'false');
    }
  }

  function renderRtrwCard() {
    var state = insightState.rtrw || {};
    var features = state.features || [];
    var legendParams = new URLSearchParams({
      service: 'WMS', version: '1.3.0', request: 'GetLegendGraphic',
      format: 'image/png', layer: state.layerName || RTRW_WMS_LAYER,
      legend_options: 'fontName:Arial;fontSize:12;forceLabels:on;dpi:120'
    });
    var legendUrl = RTRW_WMS_URL + '?' + legendParams.toString();
    var html = '<article class="gi-result"><h3>Rencana Tata Ruang Wilayah (RTRW)</h3>';
    if (state.loading || !state.value) {
      html += '<p class="gi-loading">Memeriksa data RTRW pada titik ini…</p>';
    } else if (!features.length) {
      html += '<p class="gi-muted">' + esc(state.detail || state.value) + '</p>';
    } else {
      var firstProperties = features[0].properties || features[0].attributes || {};
      var classificationKey = Object.keys(firstProperties).find(function (key) {
        return /(rencana.*tata|zon|peruntuk|pola|fungsi|system|kawasan)/i.test(key)
          && firstProperties[key] != null && String(firstProperties[key]).trim() !== '';
      });
      if (classificationKey) {
        html += '<div class="gi-rtrw-classification"><span>Kelas ruang pada titik ini</span><b>' + esc(firstProperties[classificationKey]) + '</b><small>' + esc(classificationKey.replace(/_/g, ' ')) + '</small></div>';
      }
      features.slice(0, 3).forEach(function (feature) {
        var properties = feature.properties || feature.attributes || {};
        var fields = Object.keys(properties).filter(function (key) {
          return !/^(objectid|fid|shape|globalid|bbox)$/i.test(key)
            && properties[key] != null && String(properties[key]).trim() !== '';
        }).slice(0, 8);
        html += '<div class="gi-feature">' + (features.length > 1 ? '<b>Zona ' + (features.indexOf(feature) + 1) + '</b>' : '');
        if (!fields.length) html += '<p class="gi-muted">Zona ditemukan, atribut tidak tersedia.</p>';
        fields.forEach(function (key) {
          var value = properties[key];
          if (typeof value === 'object') value = JSON.stringify(value);
          html += '<div class="gi-row"><span>' + esc(fieldNames[key] || key.replace(/_/g, ' ')) + '</span><b>' + esc(value) + '</b></div>';
        });
        html += '</div>';
      });
      if (state.geoJsonFeatures && state.geoJsonFeatures.length) {
        html += '<button type="button" class="gi-rtrw-toggle" data-gi-rtrw-toggle aria-pressed="' + (rtrwPolygonVisible ? 'true' : 'false') + '">' + (rtrwPolygonVisible ? 'Sembunyikan polygon' : 'Tampilkan polygon') + '</button>';
        html += '<p class="gi-muted">Garis merah dan arsiran menandai polygon yang dipilih pada peta.</p>';
      } else html += '<p class="gi-muted">Geometri polygon tidak disertakan dalam respons layanan KKP.</p>';
    }
    html += '<div class="gi-rtrw-legend"><b>Legenda RTRW</b>'
      + '<div class="gi-rtrw-legend-key"><i aria-hidden="true"></i><span>Polygon terpilih: garis merah dengan arsiran kuning.</span></div>'
      + '<details class="gi-rtrw-legend-details"><summary>Lihat legenda lengkap dari KKP</summary>'
      + '<div class="gi-rtrw-legend-scroll"><img src="' + esc(legendUrl) + '" alt="Legenda resmi RTRW dari Portal Data KKP" onerror="this.hidden=true;this.nextElementSibling.hidden=false"><p class="gi-muted" hidden>Legenda KKP tidak tersedia saat ini.</p></div>'
      + '<small>Warna dan kategori mengikuti tampilan pada peta.</small></details></div>';
    return html + '<span class="gi-source">Sumber: Portal Data KKP</span></article>';
  }

  function renderRtrwSheetData() {
    var host = document.querySelector('[data-rtrw-sheet-data]');
    var state = insightState.rtrw || {};
    var features = state.features || [];
    if (!host) return;
    var layerName = state.layerName || RTRW_WMS_LAYER;
    var shortLayerName = layerName.replace(/^data_spasial_dasar:/, '');
    var html = '<p class="gi-rtrw-data-meta">Layer: ' + esc(shortLayerName.replace(/_/g, ' ')) + '</p>';
    if (state.loading || !state.value) {
      html += '<p class="gi-muted">Memeriksa atribut zona dari Portal Data KKP...</p>';
    } else if (!features.length) {
      html += '<p class="gi-muted">' + esc(state.detail || 'Tidak ada atribut zona untuk titik ini.') + '</p>';
    } else {
      var coords = current ? Math.abs(current.lat).toFixed(5) + (current.lat < 0 ? '°LS' : '°LU') + ', ' + Math.abs(current.lng).toFixed(5) + (current.lng < 0 ? '°BB' : '°BT') : '';
      html += '<p class="gi-rtrw-data-meta">' + features.length + ' fitur pada titik ini' + (features.length === 20 ? ' (batas 20 fitur per permintaan)' : '') + (coords ? ' · ' + esc(coords) : '') + '</p>';
      html += '<p class="gi-muted">Pilih zona untuk melihat informasi lengkapnya.</p>';
      html += features.map(function (feature, index) {
        var attrs = feature.properties || feature.attributes || {};
        var keys = Object.keys(attrs).filter(function (key) { return attrs[key] != null && String(attrs[key]).trim() !== ''; });
        var titleKey = keys.find(function (key) { return /(rencana.*tata|zon|peruntuk|pola|fungsi|system|kawasan|nama)/i.test(key); });
        var title = titleKey ? String(attrs[titleKey]) : 'Zona ' + (index + 1);
        var rows = keys.map(function (key) {
          var value = attrs[key];
          if (typeof value === 'object') value = JSON.stringify(value);
          return '<tr><th scope="row">' + esc(fieldNames[key] || key.replace(/_/g, ' ')) + '</th><td>' + esc(value) + '</td></tr>';
        }).join('');
        return '<details class="gi-rtrw-data-feature" open><summary><span>' + esc(title) + '</span><b>' + keys.length + ' atribut</b></summary><div class="gi-rtrw-data-fields"><table class="gi-rtrw-attribute-table"><tbody>' + (rows || '<tr><td colspan="2">Atribut tidak tersedia.</td></tr>') + '</tbody></table></div></details>';
      }).join('');
    }
    host.innerHTML = html;
  }

  function loadRtrw(point, token) {
    if (!window.L || !L.CRS || !L.CRS.EPSG3857) return Promise.resolve();
    var layerName = window.activeRtrwWmsLayer && /^data_spasial_dasar:RTRW_/i.test(window.activeRtrwWmsLayer) ? window.activeRtrwWmsLayer : RTRW_WMS_LAYER;
    clearRtrwPolygon();
    var projected = L.CRS.EPSG3857.project(L.latLng(point.lat, point.lng));
    var radius = 50, size = 101, pixel = 50;
    var params = new URLSearchParams({
      service: 'WMS', version: '1.3.0', request: 'GetFeatureInfo',
      layers: layerName, query_layers: layerName, styles: '',
      format: 'image/png', transparent: 'true', crs: 'EPSG:3857',
      bbox: [projected.x - radius, projected.y - radius, projected.x + radius, projected.y + radius].join(','),
      width: String(size), height: String(size), i: String(pixel), j: String(pixel),
      info_format: 'application/json', feature_count: '20'
    });
    var target = RTRW_WMS_URL + '?' + params.toString();
    var proxy = 'https://kta-cors-proxy.ms-ruang-imajinasi.workers.dev/?url=' + encodeURIComponent(target);
    setInsight('rtrw', 'Memuat…', 'Rencana Tata Ruang Wilayah · KKP', { loading: true, features: [], layerName: layerName });
    return withTimeout(proxy, 18000).then(function (data) {
      if (token !== requestId) return;
      var features = data && (data.features || data.results) || [];
      if (!Array.isArray(features)) features = [];
      if (!features.length) {
        setInsight('rtrw', 'Tidak ditemukan', 'Tidak ada zona RTRW KKP pada titik ini', { features: [], layerName: layerName });
      } else {
        var first = features[0].properties || features[0].attributes || {};
        var labelKey = Object.keys(first).find(function (key) {
          return /(rencana.*tata|zon|peruntuk|pola|fungsi|rtrw|nama|jenis|kawasan|system)/i.test(key)
            && first[key] != null && String(first[key]).trim() !== '';
        });
        var label = labelKey ? String(first[labelKey]) : features.length + ' zona';
        var crsName = data.crs && data.crs.properties && data.crs.properties.name || data.crs && data.crs.name || '';
        var geoJsonFeatures = features.map(function (feature) { return rtrwGeoJsonFeature(feature, crsName); }).filter(Boolean);
        setInsight('rtrw', label, (features.length > 1 ? features.length + ' fitur' : 'Zona pada titik terpilih') + ' · RTRW KKP', { features: features, geoJsonFeatures: geoJsonFeatures, layerName: layerName });
        if (geoJsonFeatures.length) showRtrwPolygon(geoJsonFeatures[0]);
      }
      var host = document.getElementById('gi-panel-wilayah');
      var cardHost = host && host.querySelector('[data-gi-rtrw-card]');
      if (cardHost) cardHost.innerHTML = renderRtrwCard();
    }).catch(function () {
      if (token !== requestId) return;
      setInsight('rtrw', 'Gagal dimuat', 'Layanan RTRW KKP tidak merespons', { features: [], layerName: layerName });
      var host = document.getElementById('gi-panel-wilayah');
      var cardHost = host && host.querySelector('[data-gi-rtrw-card]');
      if (cardHost) cardHost.innerHTML = renderRtrwCard();
    });
  }

  function loadPointElevation(point, token) {
    var url = 'https://api.open-meteo.com/v1/elevation?latitude=' + encodeURIComponent(point.lat) + '&longitude=' + encodeURIComponent(point.lng);
    withTimeout(url, 9000).then(function (data) {
      if (token !== requestId) return;
      var rawElevation = data && data.elevation && data.elevation[0];
      var elevation = rawElevation == null ? NaN : Number(rawElevation);
      setInsight('elevation', Number.isFinite(elevation) ? Math.round(elevation).toLocaleString('id-ID') + ' mdpl' : 'Tidak ditemukan', 'Nilai elevasi tidak tersedia untuk titik ini · Copernicus DEM');
    }).catch(function () {
      if (token === requestId) setInsight('elevation', 'Gagal dimuat', 'Layanan elevasi tidak merespons');
    });
  }

  function loadPointAirQuality(point, token) {
    var url = 'https://air-quality-api.open-meteo.com/v1/air-quality?latitude=' + encodeURIComponent(point.lat)
      + '&longitude=' + encodeURIComponent(point.lng) + '&current=us_aqi,pm2_5&timezone=auto';
    withTimeout(url, 10000).then(function (data) {
      if (token !== requestId) return;
      var currentAir = data.current || {};
      var aqi = currentAir.us_aqi, pm25 = currentAir.pm2_5;
      var category = aqi == null ? null : aqi <= 50 ? 'Baik' : aqi <= 100 ? 'Sedang' : aqi <= 150 ? 'Tidak sehat bagi kelompok sensitif' : aqi <= 200 ? 'Tidak sehat' : aqi <= 300 ? 'Sangat tidak sehat' : 'Berbahaya';
      var tone = aqi == null ? 'gold' : aqi <= 50 ? 'green' : aqi <= 100 ? 'gold' : aqi <= 150 ? 'orange' : aqi <= 300 ? 'red' : 'purple';
      var detail = [aqi == null ? null : 'AQI ' + aqi, pm25 == null ? null : 'PM2.5 ' + pm25 + ' µg/m³'].filter(Boolean).join(' · ');
      setInsight('aqi', category || (pm25 == null ? 'Tidak ditemukan' : pm25 + ' µg/m³'), detail || 'Data kualitas udara tidak tersedia untuk titik ini', { tone: tone });
    }).catch(function () {
      if (token === requestId) setInsight('aqi', 'Gagal dimuat', 'Layanan kualitas udara tidak merespons');
    });
  }

  function loadPointLandcover(point, token) {
    var params = new URLSearchParams({
      f: 'json', geometryType: 'esriGeometryPoint',
      geometry: JSON.stringify({ x: point.lng, y: point.lat, spatialReference: { wkid: 4326 } }),
      sampleCount: '1', returnFirstValueOnly: 'true'
    });
    var url = 'https://ic.imagery1.arcgis.com/arcgis/rest/services/Sentinel2_10m_LandCover/ImageServer/getSamples?' + params.toString();
    withTimeout(url, 10000).then(function (data) {
      if (token !== requestId) return;
      var sample = data && data.samples && data.samples[0];
      var code = sample ? Number(String(sample.value || '').trim().split(/\s+/)[0]) : NaN;
      var classes = { 1: 'Air', 2: 'Vegetasi tinggi', 4: 'Vegetasi tergenang', 5: 'Tanaman pangan', 7: 'Area terbangun', 8: 'Tanah terbuka', 9: 'Salju / es', 10: 'Awan', 11: 'Padang rumput' };
      setInsight('landcover', classes[code] || 'Tidak ditemukan', 'Tidak ada kelas tutupan lahan untuk titik ini · Sentinel‑2');
    }).catch(function () {
      if (token === requestId) setInsight('landcover', 'Gagal dimuat', 'Layanan tutupan lahan tidak merespons');
    });
  }

  function loadPointHazards(point, token) {
    loadSipongiInsight(point, token);
    loadVolcanoInsight(point, token);
    var quakeCategory = categories.find(function (category) { return category.id === 'bencana'; });
    var quakeSource = quakeCategory && quakeCategory.sources.find(function (source) { return source.label.indexOf('Gempa dirasakan') === 0; });
    if (quakeSource) {
      withTimeout(quakeSource.url, 12000).then(function (data) {
        if (token !== requestId) return;
        var nearby = nearbyItems(quakeSource, data, point);
        var nearest = nearby.items[0];
        if (!nearest) {
          setInsight('gempa', 'Tidak ditemukan', 'BMKG · radius 200 km');
          return;
        }
        var props = nearest.props;
        var magnitude = props.Magnitude || props.Magnitudo || props.mag;
        var date = props.Tanggal || props.date || '';
        var label = magnitude ? 'M' + magnitude + ' · ' + nearest.distance.toFixed(1) + ' km' : nearest.distance.toFixed(1) + ' km';
        setInsight('gempa', nearby.total + ' kejadian', label + (date ? ' · ' + date : '') + ' · BMKG');
      }).catch(function () {
        if (token === requestId) setInsight('gempa', 'Gagal dimuat', 'Katalog gempa BMKG tidak merespons');
      });
    } else {
      setInsight('gempa', 'Gagal dimuat', 'Sumber katalog gempa BMKG tidak ditemukan');
    }

    var floodService = { id: 'banjir', name: 'Indeks bahaya banjir', url: 'https://gis.bnpb.go.id/server/rest/services/inarisk/INDEKS_BAHAYA_BANJIR/ImageServer/identify' };
    [floodService].forEach(function (service) {
      var params = new URLSearchParams({
        f: 'json', geometryType: 'esriGeometryPoint',
        geometry: JSON.stringify({ x: point.lng, y: point.lat, spatialReference: { wkid: 4326 } }),
        sr: '4326', returnGeometry: 'false', returnCatalogItems: 'false'
      });
      withTimeout(service.url + '?' + params.toString(), 12000).then(function (data) {
        if (token !== requestId) return;
        var raw = data && data.value;
        var numeric = Number(raw);
        var value = raw == null || raw === 'NoData' || !Number.isFinite(numeric) || numeric < 0 || numeric > 1
          ? 'Tidak ditemukan' : numeric.toFixed(2) + ' / 1';
        setInsight(service.id, value, value === 'Tidak ditemukan' ? 'Tidak ada hasil untuk titik ini · BNPB' : service.name + ' · BNPB');
      }).catch(function () {
        if (token === requestId) setInsight(service.id, 'Gagal dimuat', service.name + ' tidak merespons');
      });
    });
  }

  function nearbyPlaceCategoryLabel(categories) {
    var labels = [
      [/commercial\.supermarket/, 'Supermarket'], [/commercial\.convenience/, 'Minimarket'],
      [/education\.school/, 'Sekolah'], [/education\.university/, 'Universitas'],
      [/healthcare\.hospital/, 'Rumah sakit'], [/service\.financial\.atm/, 'ATM'],
      [/accommodation\.hotel/, 'Hotel'], [/commercial\.books/, 'Toko buku']
    ];
    for (var i = 0; i < labels.length; i++) {
      if ((categories || []).some(function (category) { return labels[i][0].test(category); })) return labels[i][1];
    }
    return 'Fasilitas umum';
  }

  function renderNearbyPlaces(token) {
    if (token !== requestId) return;
    var count = document.querySelector('[data-gi-places-count]');
    var list = document.querySelector('[data-gi-places-list]');
    var showMorePlaces = !!(list && list.querySelector('.gi-nearby-place-more[open]'));
    if (count) count.textContent = nearbyPlacesLoading ? 'Mencari fasilitas terdekat…' : nearbyPlacesError
      ? 'Data fasilitas belum dapat dimuat.'
      : nearbyPlaces.length ? nearbyPlaces.length + ' fasilitas terdekat ditemukan.' : 'Tidak ada fasilitas untuk titik ini.';
    if (list) list.innerHTML = nearbyPlacesLoading ? '<p class="gi-muted">Mengambil data supermarket, sekolah, rumah sakit, ATM, hotel, dan toko buku…</p>'
      : nearbyPlacesError ? '<p class="gi-muted">Geoapify tidak merespons. Coba pilih titik lain.</p>'
      : nearbyPlaces.length ? '<ul class="gi-nearby-place-list">' + nearbyPlaces.slice(0, 5).map(renderNearbyPlaceRow).join('') + '</ul>'
        + (nearbyPlaces.length > 5 ? '<details class="gi-nearby-place-more"' + (showMorePlaces ? ' open' : '') + '><summary>Lihat ' + (nearbyPlaces.length - 5) + ' fasilitas lainnya</summary><ul class="gi-nearby-place-list">' + nearbyPlaces.slice(5).map(function (item, index) { return renderNearbyPlaceRow(item, index + 5); }).join('') + '</ul></details>' : '')
      : '<p class="gi-muted">Coba pilih titik lain untuk mencari fasilitas.</p>';
    renderInsightCards();
  }

  function renderNearbyPlaceRow(item, index) {
    var selected = selectedNearbyPlaceIndex === index;
    return '<li><div><b>' + esc(item.name) + '</b><small>' + esc(item.categoryLabel) + ' · ' + item.distance.toFixed(1) + ' km</small>' + (item.address ? '<small>' + esc(item.address) + '</small>' : '') + '</div><button type="button" class="gi-nearby-place-highlight' + (selected ? ' is-active' : '') + '" data-gi-place-highlight="' + index + '" aria-pressed="' + (selected ? 'true' : 'false') + '">' + (selected ? 'Tandai aktif' : 'Sorot di peta') + '</button></li>';
  }

  function clearNearbyPlaceHighlight() {
    var activeMap = window.map || window._map;
    if (activeMap && nearbyPlacesMarkerLayer && activeMap.hasLayer(nearbyPlacesMarkerLayer)) activeMap.removeLayer(nearbyPlacesMarkerLayer);
    if (nearbyPlacesMarkerLayer) nearbyPlacesMarkerLayer.clearLayers();
    nearbyPlacesMarkerLayer = null;
    selectedNearbyPlaceIndex = -1;
  }

  function showNearbyPlace(index) {
    var item = nearbyPlaces[Number(index)];
    var activeMap = window.map || window._map;
    if (!item || !activeMap || !window.L) return;
    if (selectedNearbyPlaceIndex === Number(index)) clearNearbyPlaceHighlight();
    else {
      clearNearbyPlaceHighlight();
      selectedNearbyPlaceIndex = Number(index);
      nearbyPlacesMarkerLayer = window.L.layerGroup();
      var icon = window.L.divIcon({ className: 'gi-nearby-place-marker-wrap', html: '<span class="gi-nearby-place-marker" aria-hidden="true">●</span>', iconSize: [32, 32], iconAnchor: [16, 29], popupAnchor: [0, -26] });
      var marker = window.L.marker([item.lat, item.lng], { icon: icon, title: item.name, alt: item.categoryLabel + ': ' + item.name }).addTo(nearbyPlacesMarkerLayer);
      marker.bindPopup('<b>' + esc(item.name) + '</b><br>' + esc(item.categoryLabel) + '<br>' + esc(item.address || 'Alamat tidak tersedia') + '<br>' + item.distance.toFixed(1) + ' km dari pin');
      nearbyPlacesMarkerLayer.addTo(activeMap);
      activeMap.flyTo([item.lat, item.lng], Math.max(activeMap.getZoom(), 16), { duration: 0.6 });
      marker.openPopup();
    }
    renderNearbyPlaces(requestId);
  }

  function loadNearbyPlaces(point, token) {
    clearNearbyPlaceHighlight();
    nearbyPlaces = [];
    nearbyPlacesLoading = true;
    nearbyPlacesError = false;
    renderNearbyPlaces(token);
    var params = new URLSearchParams({
      categories: 'commercial.supermarket,commercial.convenience,education.school,education.university,healthcare.hospital,service.financial.atm,accommodation.hotel,commercial.books',
      bias: 'proximity:' + point.lng + ',' + point.lat,
      limit: '50', lang: 'id', apiKey: '9babe437b7aa4d84b359813bfdd4ff7a'
    });
    withTimeout('https://api.geoapify.com/v2/places?' + params.toString(), 15000).then(function (data) {
      if (token !== requestId) return;
      nearbyPlaces = (data.features || []).map(function (feature) {
        var props = feature.properties || {}, coords = feature.geometry && feature.geometry.coordinates || [];
        var lng = Number(coords[0] != null ? coords[0] : props.lon), lat = Number(coords[1] != null ? coords[1] : props.lat);
        if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
        var categories = Array.isArray(props.categories) ? props.categories : [];
        return {
          name: props.name || (props.datasource && props.datasource.raw && props.datasource.raw.name) || props.address_line1 || 'Tempat tanpa nama',
          categoryLabel: nearbyPlaceCategoryLabel(categories),
          address: props.address_line2 || props.formatted || '',
          lat: lat, lng: lng, distance: pointDistanceKm(point.lat, point.lng, lat, lng)
        };
      }).filter(Boolean).sort(function (a, b) { return a.distance - b.distance; }).slice(0, 50);
      nearbyPlacesLoading = false;
      renderNearbyPlaces(token);
    }).catch(function () {
      if (token !== requestId) return;
      nearbyPlacesLoading = false;
      nearbyPlacesError = true;
      renderNearbyPlaces(token);
    });
  }

  function renderBigUtilities(token) {
    var host = document.querySelector('[data-gi-big-utility-list]');
    var count = document.querySelector('[data-gi-big-utility-count]');
    if (token !== requestId) return;
    var openSections = Object.create(null);
    if (host) host.querySelectorAll('details[open][data-gi-big-open]').forEach(function (details) { openSections[details.getAttribute('data-gi-big-open')] = true; });
    var totalFeatures = bigUtilityResults.reduce(function (sum, item) { return sum + item.count; }, 0);
    if (count) count.textContent = bigUtilityLoading ? 'Memuat data BIG...' : totalFeatures.toLocaleString('id-ID') + ' fitur dalam radius 5 km.';
    if (!host) return;
    if (bigUtilityLoading && !bigUtilityResults.length) { host.innerHTML = '<p class="gi-muted">Mencari sarana dan prasarana di sekitar titik...</p>'; return; }
    host.innerHTML = ['Sarana', 'Prasarana'].map(function (type) {
      var layers = bigUtilityResults.filter(function (item) { return item.type === type; });
      if (bigUtilityLoading && !layers.length) return '';
      var total = layers.reduce(function (sum, item) { return sum + item.count; }, 0);
      var groups = [];
      layers.forEach(function (item) {
        var group = groups.find(function (entry) { return entry.name === item.group; });
        if (!group) { group = { name: item.group, items: [] }; groups.push(group); }
        group.items.push(item);
      });
      var categories = groups.map(function (group) {
        var groupTotal = group.items.reduce(function (sum, item) { return sum + item.count; }, 0);
        var groupKey = type + ':' + group.name;
        return '<details class="gi-big-utility-group" data-gi-big-open="' + esc(groupKey) + '"' + (openSections[groupKey] ? ' open' : '') + '><summary><b>' + esc(group.name) + '</b><span>' + groupTotal.toLocaleString('id-ID') + ' fitur</span></summary>' + group.items.map(function (item) {
          var records = item.features || [];
          var details = item.error ? '<p class="gi-muted">Data layer ini belum dapat dimuat.</p>' : !records.length ? '<p class="gi-muted">Tidak ada fitur dalam radius 5 km.</p>' : '<div class="gi-big-utility-records">' + records.map(function (feature, index) {
            var attrs = feature.attributes || {}, fields = getFields(attrs);
            return '<article class="gi-big-utility-record' + (activeBigUtilityKey === item.id + ':' + index ? ' is-highlighted' : '') + '"><b>' + esc(item.label) + (records.length > 1 ? ' · ' + (index + 1) : '') + '</b>' + (fields.length ? fields.map(function (field) {
              var value = attrs[field]; if (typeof value === 'object') value = JSON.stringify(value);
              return '<div><span>' + esc(fieldNames[field] || field.replace(/_/g, ' ')) + '</span><strong>' + esc(value) + '</strong></div>';
            }).join('') : '<p class="gi-muted">Atribut tidak tersedia.</p>') + '<button type="button" class="gi-big-utility-highlight' + (activeBigUtilityKey === item.id + ':' + index ? ' is-active' : '') + '" data-gi-big-utility-highlight="' + item.id + ':' + index + '" aria-pressed="' + (activeBigUtilityKey === item.id + ':' + index ? 'true' : 'false') + '">Sorot di peta</button></article>';
          }).join('') + (item.count > records.length ? '<p class="gi-muted">Menampilkan ' + records.length + ' dari ' + item.count.toLocaleString('id-ID') + ' fitur.</p>' : '') + '</div>';
          var layerKey = type + ':' + item.id;
          return '<details class="gi-big-utility-layer" data-gi-big-open="' + esc(layerKey) + '"' + (openSections[layerKey] ? ' open' : '') + '><summary><span>' + esc(item.label) + '</span><b>' + esc(item.error ? 'Gagal dimuat' : item.count.toLocaleString('id-ID') + ' fitur') + '</b></summary><div class="gi-big-utility-layer-details">' + details + '</div></details>';
        }).join('') + '</details>';
      }).join('');
      var typeKey = 'type:' + type;
      return '<details class="gi-big-utility-type" data-gi-big-open="' + esc(typeKey) + '"' + (openSections[typeKey] ? ' open' : '') + '><summary class="gi-food-market-head"><div><h3>' + type + '</h3><p class="gi-food-meta">' + layers.filter(function (item) { return item.count > 0; }).length + ' dari ' + layers.length + ' layer berisi data · radius 5 km</p></div><strong>' + total.toLocaleString('id-ID') + ' fitur</strong></summary><div class="gi-big-utility-type-content">' + categories + '</div></details>';
    }).join('') + (bigUtilityLoading ? '<p class="gi-muted">Masih memuat layer lainnya...</p>' : '');
  }
  function clearBigUtilityHighlight() {
    var activeMap = window.map || window._map;
    if (activeMap && bigUtilityHighlightLayer && activeMap.hasLayer(bigUtilityHighlightLayer)) activeMap.removeLayer(bigUtilityHighlightLayer);
    if (bigUtilityHighlightLayer && typeof bigUtilityHighlightLayer.clearLayers === 'function') bigUtilityHighlightLayer.clearLayers();
    bigUtilityHighlightLayer = null;
    activeBigUtilityKey = '';
    document.querySelectorAll('[data-gi-big-utility-highlight]').forEach(function (button) {
      button.classList.remove('is-active'); button.setAttribute('aria-pressed', 'false');
      var card = button.closest('.gi-big-utility-record'); if (card) card.classList.remove('is-highlighted');
    });
  }

  function arcGisGeometryToGeoJSON(geometry) {
    if (!geometry) return null;
    if (Number.isFinite(Number(geometry.x)) && Number.isFinite(Number(geometry.y))) return { type: 'Point', coordinates: [Number(geometry.x), Number(geometry.y)] };
    if (geometry.paths && geometry.paths.length) return { type: geometry.paths.length === 1 ? 'LineString' : 'MultiLineString', coordinates: geometry.paths.length === 1 ? geometry.paths[0] : geometry.paths };
    if (geometry.rings && geometry.rings.length) {
      var polygons = [];
      geometry.rings.forEach(function (ring) {
        var area = 0;
        for (var i = 0; i < ring.length; i++) { var next = ring[(i + 1) % ring.length]; area += ring[i][0] * next[1] - next[0] * ring[i][1]; }
        if (area < 0 || !polygons.length) polygons.push([ring]);
        else polygons[polygons.length - 1].push(ring);
      });
      return polygons.length === 1 ? { type: 'Polygon', coordinates: polygons[0] } : { type: 'MultiPolygon', coordinates: polygons };
    }
    return null;
  }

  function highlightBigUtilityFeature(key, button) {
    var pair = String(key || '').split(':'), layerId = Number(pair[0]), featureIndex = Number(pair[1]);
    var layer = bigUtilityLayers.find(function (item) { return item.id === layerId; });
    var result = bigUtilityResults.find(function (item) { return item.id === layerId; });
    var feature = result && result.features && result.features[featureIndex];
    var activeMap = window.map || window._map;
    if (!layer || !feature || !activeMap || !window.L) return;
    var attrs = feature.attributes || {}, oidKey = Object.keys(attrs).find(function (name) { return /^(objectid|fid|ogc_fid)$/i.test(name); });
    var params = new URLSearchParams({ f: 'json', outFields: '*', returnGeometry: 'true', outSR: '4326' });
    if (oidKey && attrs[oidKey] != null) {
      var oid = attrs[oidKey], where = Number.isFinite(Number(oid)) ? oidKey + '=' + Number(oid) : oidKey + "='" + String(oid).replace(/'/g, "''") + "'";
      params.set('where', where);
    } else {
      params.set('where', '1=1');
      params.set('geometry', JSON.stringify({ x: current.lng, y: current.lat, spatialReference: { wkid: 4326 } }));
      params.set('geometryType', 'esriGeometryPoint'); params.set('inSR', '4326'); params.set('spatialRel', 'esriSpatialRelIntersects');
      params.set('distance', '5000'); params.set('units', 'esriSRUnit_Meter'); params.set('resultRecordCount', String(Math.min(result.count, 8)));
    }
    withTimeout(layer.url + '?' + params.toString(), 12000).then(function (data) {
      var picked = data && data.features && (oidKey ? data.features[0] : data.features[featureIndex]);
      if (!picked || !picked.geometry) throw new Error('Geometri fitur tidak tersedia');
      clearBigUtilityHighlight();
      activeBigUtilityKey = layerId + ':' + featureIndex;
      if (button) {
        button.classList.add('is-active'); button.setAttribute('aria-pressed', 'true');
        var card = button.closest('.gi-big-utility-record'); if (card) card.classList.add('is-highlighted');
      }
      var geojson = arcGisGeometryToGeoJSON(picked.geometry);
      if (!geojson) throw new Error('Jenis geometri belum didukung');
      var properties = picked.attributes || attrs;
      var popup = '<b>' + esc(layer.label) + '</b>' + getFields(properties).map(function (field) {
        var value = properties[field]; if (typeof value === 'object') value = JSON.stringify(value);
        return '<br><span>' + esc(fieldNames[field] || field.replace(/_/g, ' ')) + ':</span> ' + esc(value);
      }).join('');
      bigUtilityHighlightLayer = window.L.geoJSON({ type: 'Feature', geometry: geojson, properties: properties }, {
        pointToLayer: function (geoFeature, latlng) {
          var icon = window.L.divIcon({ className: 'gi-big-utility-marker-wrap', html: '<span class="gi-big-utility-marker" aria-hidden="true">&#9679;</span>', iconSize: [30, 30], iconAnchor: [15, 15] });
          return window.L.marker(latlng, { icon: icon, title: layer.label, alt: layer.label });
        },
        style: function () { return { color: '#ef4444', weight: 4, opacity: 1, fillColor: '#facc15', fillOpacity: 0.36 }; }
      }).addTo(activeMap);
      bigUtilityHighlightLayer.bindPopup(popup);
      var bounds = bigUtilityHighlightLayer.getBounds();
      if (bounds && bounds.isValid()) {
        if (geojson.type === 'Point') activeMap.flyTo(bounds.getCenter(), Math.max(activeMap.getZoom(), 15), { duration: 0.6 });
        else activeMap.fitBounds(bounds, { maxZoom: 16, padding: [32, 32] });
      }
      bigUtilityHighlightLayer.eachLayer(function (mapLayer) { if (mapLayer.openPopup) mapLayer.openPopup(); });
    }).catch(function () {
      if (button) button.textContent = 'Geometri tidak tersedia';
    });
  }

  function loadBigUtilities(point, token) {
    clearBigUtilityHighlight();
    bigUtilityResults = []; bigUtilityLoading = true;
    setInsight('bigUtility', 'Memuat...', bigUtilityLayers.length + ' dataset BIG · radius 5 km'); renderBigUtilities(token);
    var cursor = 0, finished = 0, concurrency = 5;
    function worker() {
      if (token !== requestId) return Promise.resolve();
      var index = cursor++, layer = bigUtilityLayers[index];
      if (!layer) return Promise.resolve();
      var params = new URLSearchParams({ f: 'json', where: '1=1', geometry: JSON.stringify({ x: point.lng, y: point.lat, spatialReference: { wkid: 4326 } }), geometryType: 'esriGeometryPoint', inSR: '4326', spatialRel: 'esriSpatialRelIntersects', distance: '5000', units: 'esriSRUnit_Meter', returnCountOnly: 'true' });
      return withTimeout(layer.url + '?' + params.toString(), 12000).then(function (data) {
        var count = Number(data && data.count || 0);
        var item = { id: layer.id, label: layer.label, group: layer.group, type: layer.type, count: count, features: [] };
        if (!count) return item;
        var featureParams = new URLSearchParams({ f: 'json', where: '1=1', geometry: JSON.stringify({ x: point.lng, y: point.lat, spatialReference: { wkid: 4326 } }), geometryType: 'esriGeometryPoint', inSR: '4326', spatialRel: 'esriSpatialRelIntersects', distance: '5000', units: 'esriSRUnit_Meter', outFields: '*', returnGeometry: 'false', resultRecordCount: String(Math.min(count, 8)) });
        return withTimeout(layer.url + '?' + featureParams.toString(), 12000).then(function (features) { item.features = features && features.features || []; return item; });
      }).then(function (item) {
        bigUtilityResults.push(item);
      }).catch(function () { bigUtilityResults.push({ id: layer.id, label: layer.label, group: layer.group, type: layer.type, count: 0, features: [], error: true }); }).then(function () {
        finished++; if (token !== requestId) return;
        bigUtilityResults.sort(function (a, b) { return a.id - b.id; });
        if (finished === bigUtilityLayers.length) {
          bigUtilityLoading = false;
          var total = bigUtilityResults.reduce(function (sum, item) { return sum + item.count; }, 0);
          setInsight('bigUtility', total ? total.toLocaleString('id-ID') + ' fitur' : 'Tidak ditemukan', total ? bigUtilityResults.filter(function (item) { return item.count; }).length + ' dari ' + bigUtilityLayers.length + ' layer · radius 5 km · BIG' : 'Tidak ada data dalam radius 5 km · BIG', { tone: total ? 'blue' : 'slate' });
        } else renderBigUtilities(token);
        return worker();
      });
    }
    return Promise.all(Array.from({ length: concurrency }, worker));
  }

  function queryUrl(source, lat, lng) {
    var params = new URLSearchParams({
      f: 'json', geometry: JSON.stringify({ x: lng, y: lat, spatialReference: { wkid: 4326 } }),
      geometryType: 'esriGeometryPoint', inSR: '4326', spatialRel: 'esriSpatialRelIntersects',
      outFields: '*', returnGeometry: 'false', resultRecordCount: '4'
    });
    if (source.distance) {
      params.set('distance', String(source.distance));
      params.set('units', 'esriSRUnit_Meter');
    }
    if (source.where) params.set('where', source.where);
    return source.url + '?' + params.toString();
  }

  function pointDistanceKm(lat1, lon1, lat2, lon2) {
    var rad = Math.PI / 180, dLat = (lat2 - lat1) * rad, dLon = (lon2 - lon1) * rad;
    var a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(dLon / 2) ** 2;
    return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }

  function renderNearbyCctv(token) {
    if (token !== requestId) return;
    var count = document.querySelector('[data-gi-cctv-count]');
    var list = document.querySelector('[data-gi-cctv-list]');
    var toggle = document.querySelector('[data-gi-cctv-toggle]');
    if (count) count.textContent = nearbyCctvLoading ? 'Memuat data CCTV…' : nearbyCctv.length
      ? nearbyCctv.length + ' CCTV dalam radius 1 km · terdekat ' + nearbyCctv[0].distance.toFixed(1) + ' km.'
      : 'Tidak ada CCTV dalam radius 1 km dari titik ini.';
    if (list) {
      list.innerHTML = nearbyCctvLoading ? '<p class="gi-muted">Mencari CCTV terdekat…</p>' : nearbyCctv.length ? '<ul class="gi-cctv-list">' + nearbyCctv.slice(0, 20).map(function (item) {
        return '<li><span><b>' + esc(item.name) + '</b><small>' + esc(item.area) + ' · ' + item.distance.toFixed(1) + ' km</small></span>'
          + '<button type="button" data-gi-cctv-open="' + esc(item.id) + '">Tayangkan</button></li>';
      }).join('') + '</ul>' : '<p class="gi-muted">Coba pilih titik lain untuk mencari CCTV terdekat.</p>';
      if (nearbyCctv.length > 20) list.insertAdjacentHTML('beforeend', '<p class="gi-muted">Menampilkan 20 dari ' + nearbyCctv.length + ' titik terdekat.</p>');
    }
    if (toggle) {
      toggle.disabled = nearbyCctvLoading || !nearbyCctv.length;
      toggle.textContent = cctvMarkersVisible ? 'Sembunyikan' : 'Tampilkan';
      toggle.setAttribute('aria-pressed', cctvMarkersVisible ? 'true' : 'false');
    }
  }

  function renderNearbyPorts(token) {
    if (token !== requestId) return;
    var count = document.querySelector('[data-gi-port-count]');
    var list = document.querySelector('[data-gi-port-list]');
    if (count) count.textContent = nearbyPortsLoading ? 'Memuat lokasi pelabuhan BMKG…' : nearbyPorts.length
      ? 'Menampilkan ' + nearbyPorts.length + ' pelabuhan terdekat dari titik pilihan.'
      : 'Data pelabuhan terdekat tidak ditemukan.';
    if (list) list.innerHTML = nearbyPortsLoading ? '<p class="gi-muted">Mencari pelabuhan terdekat…</p>' : nearbyPorts.length
      ? '<ul class="gi-port-list">' + nearbyPorts.map(function (item, index) {
        var selected = String(item.code) === selectedPortCode;
        return '<li><button type="button" class="gi-port-select' + (selected ? ' is-selected' : '') + '" data-gi-port-select="' + esc(item.code) + '" aria-pressed="' + (selected ? 'true' : 'false') + '"><span class="gi-port-rank" aria-hidden="true">' + (index + 1) + '</span><span class="gi-port-copy"><b>' + esc(item.name) + '</b><small>' + esc(item.province || 'Indonesia') + ' · ' + item.distance.toLocaleString('id-ID', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + ' km</small></span><span class="gi-port-action">' + (selected ? 'Ditandai' : 'Lihat di peta') + '</span>' + (index === 0 ? '<span class="gi-port-nearest">Terdekat</span>' : '') + '</button></li>';
      }).join('') + '</ul>'
      : '<p class="gi-muted">Coba pilih titik lain untuk melihat pelabuhan terdekat.</p>';
  }

  function clearNearbyPortMarker() {
    var activeMap = window.map || window._map;
    if (!portMarkerLayer) return;
    if (activeMap && activeMap.hasLayer(portMarkerLayer)) activeMap.removeLayer(portMarkerLayer);
    portMarkerLayer.clearLayers();
  }

  function showNearbyPort(code) {
    var port = nearbyPorts.find(function (item) { return String(item.code) === String(code); });
    if (!port) return;
    selectedPortCode = String(port.code);
    renderNearbyPorts(requestId);
    var activeMap = window.map || window._map;
    if (!activeMap || !window.L) return;
    if (!portMarkerLayer) portMarkerLayer = window.L.layerGroup();
    portMarkerLayer.clearLayers();
    var icon = window.L.divIcon({
      className: 'gi-port-marker-wrap',
      html: '<span class="gi-port-marker"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v18m0-15 6 5-6 2-6-2 6-5Zm-9 14c3 2 5 2 9 0s6-2 9 0"/></svg></span>',
      iconSize: [36, 36], iconAnchor: [18, 30], popupAnchor: [0, -27]
    });
    var marker = window.L.marker([port.lat, port.lng], { icon: icon, title: port.name, alt: 'Pelabuhan ' + port.name }).addTo(portMarkerLayer);
    marker.bindPopup('<b>' + esc(port.name) + '</b><br>' + esc(port.province || 'Indonesia') + '<br>' + port.distance.toLocaleString('id-ID', { maximumFractionDigits: 1 }) + ' km dari pin');
    portMarkerLayer.addTo(activeMap);
    if (typeof activeMap.flyTo === 'function') activeMap.flyTo([port.lat, port.lng], Math.max(activeMap.getZoom(), 13), { duration: 0.7 });
    marker.openPopup();
  }

  function loadNearbyPorts(point, token) {
    nearbyPorts = [];
    nearbyPortsLoading = true;
    selectedPortCode = '';
    clearNearbyPortMarker();
    setInsight('pelabuhan', 'Memuat…', 'Lokasi pelabuhan BMKG Maritim');
    renderNearbyPorts(token);
    if (!bmkgPortsPromise) {
      bmkgPortsPromise = withTimeout('https://maritim.bmkg.go.id/marine2026-data/meta/pelabuhan.json', 12000)
        .then(function (data) {
          return (data.features || []).map(function (feature) {
            var props = feature.properties || {}, coords = feature.geometry && feature.geometry.coordinates || [];
            return { code: props.code || '', name: props.name || 'Pelabuhan', province: props.province || '', lng: Number(coords[0]), lat: Number(coords[1]) };
          }).filter(function (item) { return Number.isFinite(item.lat) && Number.isFinite(item.lng); });
        }).catch(function (error) {
          bmkgPortsPromise = null;
          throw error;
        });
    }
    bmkgPortsPromise.then(function (ports) {
      if (token !== requestId) return;
      nearbyPorts = ports.map(function (port) {
        return Object.assign({}, port, { distance: pointDistanceKm(point.lat, point.lng, port.lat, port.lng) });
      }).filter(function (port) { return Number.isFinite(port.distance); })
        .sort(function (a, b) { return a.distance - b.distance; }).slice(0, 5);
      nearbyPortsLoading = false;
      var nearest = nearbyPorts[0];
      setInsight('pelabuhan', nearest ? nearest.distance.toLocaleString('id-ID', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + ' km' : 'Tidak ditemukan', nearest
        ? nearest.name + (nearest.province ? ' · ' + nearest.province : '') + ' · BMKG Maritim'
        : 'Data koordinat pelabuhan BMKG tidak tersedia', { tone: nearest ? 'blue' : 'slate' });
      renderNearbyPorts(token);
    }).catch(function () {
      if (token !== requestId) return;
      nearbyPortsLoading = false;
      nearbyPorts = [];
      setInsight('pelabuhan', 'Gagal dimuat', 'Data pelabuhan BMKG Maritim tidak dapat diakses', { tone: 'slate' });
      renderNearbyPorts(token);
    });
  }

  function loadNearbyCctv(point, token) {
    nearbyCctv = [];
    nearbyCctvLoading = true;
    cctvMarkersVisible = false;
    if (cctvMarkerLayer) {
      var activeMap = window.map || window._map;
      if (activeMap && activeMap.hasLayer(cctvMarkerLayer)) activeMap.removeLayer(cctvMarkerLayer);
      cctvMarkerLayer.clearLayers();
    }
    setInsight('cctv', 'Memuat…', 'Data CCTV GeoWatch · radius 1 km');
    renderNearbyCctv(token);
    if (!cctvGeoJsonPromise) {
      cctvGeoJsonPromise = fetch(new URL('assets/data/cctv/cctv_updated.geojson', document.baseURI).href)
        .then(function (response) {
          if (!response.ok) throw new Error('HTTP ' + response.status);
          return response.json();
        }).then(function (data) {
          return (data.features || []).map(function (feature, index) {
            var props = feature.properties || {}, coords = feature.geometry && feature.geometry.coordinates || [];
            return {
              id: String(props.id || index), name: props.name || 'CCTV', area: props.area || 'Area tidak diketahui',
              mode: props.mode || 'embed', url: props.url || '', lon: Number(coords[0]), lat: Number(coords[1])
            };
          }).filter(function (item) { return item.url && Number.isFinite(item.lat) && Number.isFinite(item.lon); });
        }).catch(function (error) {
          cctvGeoJsonPromise = null;
          throw error;
        });
    }
    var dataPromise = cctvGeoJsonPromise;
    dataPromise.then(function (items) {
      if (token !== requestId) return;
      nearbyCctvLoading = false;
      nearbyCctv = (items || []).map(function (item) {
        var lat = Number(item.lat), lon = Number(item.lon);
        return Object.assign({}, item, { lat: lat, lon: lon, distance: pointDistanceKm(point.lat, point.lng, lat, lon) });
      }).filter(function (item) {
        return Number.isFinite(item.lat) && Number.isFinite(item.lon) && Number.isFinite(item.distance) && item.distance <= 1;
      }).sort(function (a, b) { return a.distance - b.distance; });
      var nearest = nearbyCctv[0];
      setInsight('cctv', nearbyCctv.length + ' titik', nearest
        ? 'Dalam radius 1 km · terdekat ' + nearest.distance.toFixed(1) + ' km · GeoWatch'
        : 'Tidak ada CCTV dalam radius 1 km · GeoWatch');
      renderNearbyCctv(token);
    }).catch(function () {
      if (token !== requestId) return;
      nearbyCctvLoading = false;
      nearbyCctv = [];
      setInsight('cctv', 'Gagal dimuat', 'Data CCTV GeoWatch tidak dapat diakses');
      var count = document.querySelector('[data-gi-cctv-count]');
      var list = document.querySelector('[data-gi-cctv-list]');
      var toggle = document.querySelector('[data-gi-cctv-toggle]');
      if (count) count.textContent = 'Data CCTV belum dapat dimuat.';
      if (list) list.innerHTML = '';
      if (toggle) toggle.disabled = true;
    });
  }

  function toggleNearbyCctvMarkers(button) {
    var activeMap = window.map || window._map;
    if (!activeMap || !window.L || !nearbyCctv.length) return;
    cctvMarkersVisible = !cctvMarkersVisible;
    if (cctvMarkersVisible) {
      if (!cctvMarkerLayer) cctvMarkerLayer = window.L.layerGroup();
      cctvMarkerLayer.clearLayers();
      nearbyCctv.forEach(function (item) {
        var icon = window.L.divIcon({ className: 'gi-cctv-marker-wrap', html: '<span class="gi-cctv-marker" aria-hidden="true">📹</span>', iconSize: [28, 28], iconAnchor: [14, 14] });
        var marker = window.L.marker([item.lat, item.lon], { icon: icon, title: item.name, alt: 'CCTV ' + item.name }).addTo(cctvMarkerLayer);
        marker.bindTooltip(esc(item.name) + ' · ' + item.distance.toFixed(1) + ' km');
        marker.on('click', function () {
          var api = window.GeoWatchCCTV;
          if (api && typeof api.openItem === 'function') api.openItem(item);
          else if (api && typeof api.open === 'function') api.open(item.id);
        });
      });
      cctvMarkerLayer.addTo(activeMap);
    } else if (cctvMarkerLayer && activeMap.hasLayer(cctvMarkerLayer)) activeMap.removeLayer(cctvMarkerLayer);
    if (button) {
      button.textContent = cctvMarkersVisible ? 'Sembunyikan' : 'Tampilkan';
      button.setAttribute('aria-pressed', cctvMarkersVisible ? 'true' : 'false');
    }
  }

  function nearbyItems(source, payload, point) {
    var list = source.kind === 'bmkg'
      ? ((payload && payload.Infogempa && payload.Infogempa.gempa) || [])
      : (Array.isArray(payload) ? payload : (payload && payload.features) || []);
    if (!Array.isArray(list)) list = [list];
    var found = list.map(function (item) {
      var props = item.properties || item, coords = item.geometry && item.geometry.coordinates;
      var lat = coords ? Number(coords[1]) : Number(props.Latitude || props.latitude || props.lat);
      var lon = coords ? Number(coords[0]) : Number(props.Longitude || props.longitude || props.long || props.lon);
      if ((!Number.isFinite(lat) || !Number.isFinite(lon)) && props.Coordinates) {
        var pair = String(props.Coordinates).split(',');
        lat = parseFloat(pair[0]); lon = parseFloat(pair[1]);
      }
      if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
      var distance = pointDistanceKm(point.lat, point.lng, lat, lon);
      return distance <= source.radius ? { props: props, lat: lat, lon: lon, distance: distance } : null;
    }).filter(Boolean).sort(function (a, b) { return a.distance - b.distance; });
    return { total: found.length, items: found.slice(0, 4) };
  }

  function renderNearbySource(source, result) {
    var html = '<article class="gi-result"><h3>' + esc(source.label) + '</h3>';
    if (!result.total) return html + '<p class="gi-muted">Tidak ada data dalam radius ' + source.radius + ' km dari titik ini.</p><span class="gi-source">Sumber: ' + esc(new URL(source.url).hostname) + '</span></article>';
    html += '<p class="gi-muted">' + result.total + ' data dalam radius ' + source.radius + ' km' + (result.total > result.items.length ? ' · menampilkan ' + result.items.length + ' terdekat' : '') + '.</p>';
    result.items.forEach(function (item) {
      var p = item.props;
      var title = p.Wilayah || p.place || p.description || p.sta || p.stakeholder || p.place_name || p.nama || 'Data bencana';
      var detail = p.Magnitude ? 'Magnitudo ' + p.Magnitude : (p.mag ? 'Magnitudo ' + p.mag : (p.id || p.sta || p.net || ''));
      var date = p.Tanggal || p.time || p.date || p.acq_date || '';
      html += '<div class="gi-feature"><div class="gi-row"><span>Lokasi</span><b>' + esc(title) + '</b></div>';
      if (detail) html += '<div class="gi-row"><span>Info</span><b>' + esc(detail) + '</b></div>';
      if (date) html += '<div class="gi-row"><span>Waktu</span><b>' + esc(date) + '</b></div>';
      html += '<div class="gi-row"><span>Jarak dari pin</span><b>' + item.distance.toFixed(1) + ' km</b></div></div>';
    });
    return html + '<span class="gi-source">Sumber: ' + esc(new URL(source.url).hostname) + '</span></article>';
  }

  function withTimeout(url, ms) {
    var controller = typeof AbortController === 'function' ? new AbortController() : null;
    var timer = controller ? setTimeout(function () { controller.abort(); }, ms) : null;
    return fetch(url, controller ? { signal: controller.signal } : undefined)
      .then(function (response) {
        if (!response.ok) throw new Error('HTTP ' + response.status);
        return response.json();
      }).then(function (data) {
        if (data && data.error) throw new Error(data.error.message || 'Layanan menolak permintaan');
        return data;
      }).finally(function () { if (timer) clearTimeout(timer); });
  }

  function loadVolcanoData() {
    if (!volcanoDataPromise) {
      volcanoDataPromise = withTimeout('assets/data/gunung.json', 10000).then(function (data) {
        if (!Array.isArray(data)) throw new Error('Format data gunung api tidak valid.');
        return data;
      }).catch(function (error) {
        volcanoDataPromise = null;
        throw error;
      });
    }
    return volcanoDataPromise;
  }

  function nearbyVolcanoes(point, data, radius) {
    return data.map(function (volcano) {
      var lat = Number(volcano.ga_lat_gapi), lon = Number(volcano.ga_lon_gapi);
      if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
      var distance = pointDistanceKm(point.lat, point.lng, lat, lon);
      return distance <= radius ? { volcano: volcano, distance: distance } : null;
    }).filter(Boolean).sort(function (a, b) { return a.distance - b.distance; });
  }

  function volcanoStatus(volcano) {
    return ({ 1: 'Normal', 2: 'Waspada', 3: 'Siaga', 4: 'Awas' })[Number(volcano.ga_status)] || 'Tidak diketahui';
  }

  function loadVolcanoInsight(point, token) {
    loadVolcanoData().then(function (data) {
      if (token !== requestId) return;
      var nearby = nearbyVolcanoes(point, data, 200);
      var nearest = nearby[0];
      var detail = nearest
        ? nearest.volcano.ga_nama_gapi + ' · ' + nearest.distance.toFixed(1) + ' km · ' + volcanoStatus(nearest.volcano)
        : 'Tidak ada gunung api dalam radius 200 km';
      setInsight('volcano', nearby.length ? nearby.length + ' dalam 200 km' : 'Tidak ditemukan', detail);
    }).catch(function () {
      if (token === requestId) setInsight('volcano', 'Gagal dimuat', 'Data gunung api lokal tidak dapat dibaca');
    });
  }

  function renderNearbyVolcanoes(source, point, data) {
    var nearby = nearbyVolcanoes(point, data, source.radius);
    var html = '<article class="gi-result"><h3>' + esc(source.label) + '</h3>';
    if (!nearby.length) {
      return html + '<p class="gi-muted">Tidak ada gunung api dalam radius ' + source.radius + ' km dari titik ini.</p>'
        + '<span class="gi-source">Sumber: PVMBG/MAGMA · data lokal</span></article>';
    }
    html += '<p class="gi-muted">' + nearby.length + ' gunung api dalam radius ' + source.radius + ' km · menampilkan ' + Math.min(nearby.length, 5) + ' terdekat.</p>';
    nearby.slice(0, 5).forEach(function (item) {
      var v = item.volcano;
      var area = [v.ga_kab_gapi, v.ga_prov_gapi].filter(Boolean).join(', ') || 'Wilayah tidak tersedia';
      html += '<div class="gi-feature"><div class="gi-row"><span>Gunung api</span><b>' + esc(v.ga_nama_gapi || 'Tanpa nama') + '</b></div>'
        + '<div class="gi-row"><span>Status</span><b>' + esc(volcanoStatus(v)) + '</b></div>'
        + '<div class="gi-row"><span>Wilayah</span><b>' + esc(area) + '</b></div>'
        + '<div class="gi-row"><span>Jarak dari pin</span><b>' + item.distance.toFixed(1) + ' km</b></div>'
        + (v.has_vona ? '<div class="gi-row"><span>Peringatan VONA</span><b>Aktif</b></div>' : '')
        + '</div>';
    });
    return html + '<span class="gi-source">Sumber: PVMBG/MAGMA · data lokal</span></article>';
  }

  function getFields(attributes) {
    return Object.keys(attributes || {}).filter(function (key) {
      return !/^(objectid|fid|shape|globalid|shape_|created_user|last_edited)/i.test(key)
        && attributes[key] != null && String(attributes[key]).trim() !== '';
    }).slice(0, 6);
  }

  function renderFeature(source, data) {
    var features = data && data.features || [];
    var html = '<article class="gi-result"><h3>' + esc(source.label) + '</h3>';
    if (!features.length) return html + '<p class="gi-muted">Tidak ada fitur yang mencakup titik ini.</p></article>';
    features.slice(0, 3).forEach(function (feature, index) {
      var attrs = feature.attributes || {};
      var fields = getFields(attrs);
      html += '<div class="gi-feature">' + (features.length > 1 ? '<b>Rekaman ' + (index + 1) + '</b>' : '');
      if (!fields.length) html += '<p class="gi-muted">Fitur ditemukan, tetapi tidak memiliki atribut yang dapat ditampilkan.</p>';
      fields.forEach(function (key) {
        var value = attrs[key];
        if (typeof value === 'object') value = JSON.stringify(value);
        html += '<div class="gi-row"><span>' + esc(fieldNames[key] || key.replace(/_/g, ' ')) + '</span><b>' + esc(value) + '</b></div>';
      });
      html += '</div>';
    });
    html += '<span class="gi-source">Sumber: ' + esc(new URL(source.url).hostname) + '</span></article>';
    return html;
  }

  function loadArcGisCategory(category, point, token) {
    if (!category.sources.length) return;
    Promise.all(category.sources.map(function (source) {
      return withTimeout(queryUrl(source, point.lat, point.lng), 10000)
        .then(function (data) { return renderFeature(source, data); })
        .catch(function (error) {
          return '<article class="gi-result"><h3>' + esc(source.label) + '</h3><p class="gi-muted">Data belum dapat dimuat (' + esc(error.name === 'AbortError' ? 'waktu tunggu habis' : 'layanan tidak merespons') + ').</p></article>';
        });
    })).then(function (results) {
      if (token !== requestId) return;
      var host = document.getElementById('gi-panel-' + category.id);
      if (host) host.innerHTML = results.join('');
    });
  }

  function loadSipongiNearby(point, radius, token) {
    if (typeof window.ensureHotspotData !== 'function' || typeof window.getHotspotFeatures !== 'function') {
      return Promise.reject(new Error('Pemuat SIPONGI tidak tersedia'));
    }
    var timeout;
    var timeoutPromise = new Promise(function (_, reject) {
      timeout = window.setTimeout(function () { reject(new Error('Waktu tunggu data SIPONGI habis')); }, 12000);
    });
    return Promise.race([window.ensureHotspotData(), timeoutPromise]).then(function (ok) {
      if (!ok) throw new Error('Data SIPONGI tidak tersedia');
      if (token !== requestId) return { total: 0, items: [] };
      return nearbyItems({ kind: 'sipongi', radius: radius }, { features: window.getHotspotFeatures() || [] }, point);
    }).finally(function () { window.clearTimeout(timeout); });
  }

  function renderSipongiNearby(source, result) {
    var html = '<article class="gi-result"><h3>' + esc(source.label) + '</h3>';
    if (!result.total) {
      return html + '<p class="gi-muted">Tidak ada hotspot dalam radius ' + source.radius + ' km pada 24 jam terakhir.</p>'
        + '<span class="gi-source">Sumber: <a href="https://sipongi.menlhk.go.id/" target="_blank" rel="noopener noreferrer">SIPONGI · Kementerian Kehutanan</a></span></article>';
    }
    html += '<p class="gi-muted">' + result.total.toLocaleString('id-ID') + ' hotspot dalam radius ' + source.radius + ' km · menampilkan titik terdekat.</p>';
    result.items.forEach(function (item) {
      var p = item.props;
      var area = [p.desa, p.kecamatan, p.kabkota, p.nama_provinsi].filter(Boolean).join(', ') || 'Lokasi tidak tersedia';
      var confidence = String(p.confidence_level || 'Tidak tersedia') + (p.confidence == null ? '' : ' (' + p.confidence + '%)');
      var rows = [
        ['Lokasi', area], ['Satelit', p.sumber || 'Tidak tersedia'], ['Confidence', confidence],
        ['Waktu deteksi', p.date_hotspot || 'Tidak tersedia'], ['Jarak dari pin', item.distance.toFixed(1) + ' km']
      ];
      html += '<div class="gi-feature">' + rows.map(function (row) {
        return '<div class="gi-row"><span>' + esc(row[0]) + '</span><b>' + esc(row[1]) + '</b></div>';
      }).join('') + '</div>';
    });
    return html + '<span class="gi-source">Sumber: <a href="https://sipongi.menlhk.go.id/" target="_blank" rel="noopener noreferrer">SIPONGI · Kementerian Kehutanan</a></span></article>';
  }

  function loadSipongiInsight(point, token) {
    loadSipongiNearby(point, 25, token).then(function (nearby) {
      if (token !== requestId) return;
      var nearest = nearby.items[0];
      var detail = nearest
        ? nearest.distance.toFixed(1) + ' km · confidence ' + (nearest.props.confidence_level || 'tidak tersedia') + ' · 24 jam'
        : 'Titik panas 24 jam · radius 25 km';
      setInsight('hotspot', nearby.total ? nearby.total.toLocaleString('id-ID') + ' titik' : 'Tidak ditemukan', detail);
    }).catch(function () {
      if (token === requestId) setInsight('hotspot', 'Gagal dimuat', 'Layanan SIPONGI tidak merespons');
    });
  }

  function loadDisasterCategory(category, point, token) {
    Promise.all(category.sources.map(function (source) {
      if (source.kind === 'sipongi') {
        return loadSipongiNearby(point, source.radius, token).then(function (nearby) {
          return renderSipongiNearby(source, nearby);
        }).catch(function () {
          return '<article class="gi-result"><h3>' + esc(source.label) + '</h3><p class="gi-muted">Data hotspot SIPONGI belum dapat dimuat.</p><span class="gi-source">Sumber: <a href="https://sipongi.menlhk.go.id/" target="_blank" rel="noopener noreferrer">SIPONGI · Kementerian Kehutanan</a></span></article>';
        });
      }
      if (source.kind === 'volcano') {
        return loadVolcanoData().then(function (data) {
          return renderNearbyVolcanoes(source, point, data);
        }).catch(function () {
          return '<article class="gi-result"><h3>' + esc(source.label) + '</h3><p class="gi-muted">Data gunung api belum dapat dimuat.</p><span class="gi-source">Sumber: PVMBG/MAGMA · data lokal</span></article>';
        });
      }
      var url = source.kind ? source.url : queryUrl(source, point.lat, point.lng);
      return withTimeout(url, 12000).then(function (data) {
        if (source.kind) return renderNearbySource(source, nearbyItems(source, data, point));
        return renderFeature(source, data);
      }).catch(function (error) {
        return '<article class="gi-result"><h3>' + esc(source.label) + '</h3><p class="gi-muted">Data belum dapat dimuat (' + esc(error.name === 'AbortError' ? 'waktu tunggu habis' : 'layanan tidak merespons') + ').</p></article>';
      });
    })).then(function (results) {
      if (token !== requestId) return;
      var host = document.getElementById('gi-panel-bencana');
      if (host) host.innerHTML = results.join('');
    });
  }

  function loadRegion(point, token) {
    var host = document.getElementById('gi-panel-wilayah');
    if (!host) return Promise.resolve(null);
    host.innerHTML = '<p class="gi-loading">Memuat nama wilayah…</p><div data-gi-rtrw-card>' + renderRtrwCard() + '</div>';
    var url = 'https://geocode.arcgis.com/arcgis/rest/services/World/GeocodeServer/reverseGeocode?f=json&langCode=id&featureTypes=&location='
      + encodeURIComponent(point.lng + ',' + point.lat);
    return withTimeout(url, 10000).then(function (data) {
      if (token !== requestId) return null;
      var a = data && data.address;
      if (a) current.address = a;
      if (!a) {
        loadInflationInsight(null, token);
        setInsight('wilayah', 'Wilayah tidak ditemukan', 'Coba pasang pin pada titik yang lebih dekat ke daratan');
        host.innerHTML = '<article class="gi-result"><h3>Geocode wilayah</h3><p class="gi-muted">Tidak ada alamat wilayah untuk titik ini.</p><span class="gi-source">Sumber: ArcGIS World Geocoding Service</span></article><div data-gi-rtrw-card>' + renderRtrwCard() + '</div>';
        return null;
      }
      var placeName = a.Neighborhood || a.District || a.City || a.Subregion || a.Region || 'Lokasi terpilih';
      var placeDetail = [a.City, a.Subregion, a.Region].filter(Boolean).filter(function (value, index, list) { return list.indexOf(value) === index; }).join(' · ');
      setInsight('wilayah', placeName, placeDetail || a.Match_addr || 'Detail administrasi tersedia');
      loadInflationInsight(a, token);
      var rows = [
        ['Alamat', a.Match_addr || a.LongLabel],
        ['Desa / kelurahan', a.Neighborhood || a.District],
        ['Luas wilayah', 'Menghitung dari batas desa…'],
        ['Kecamatan', a.City], ['Kabupaten / kota', a.Subregion], ['Provinsi', a.Region]
      ];
      host.innerHTML = '<article class="gi-result"><h3>Detail Wilayah</h3>' + rows.map(function (row) {
        return '<div class="gi-row"' + (row[0] === 'Luas wilayah' ? ' data-gi-area-row' : '') + '><span>' + esc(row[0]) + '</span><b>' + esc(row[1] || 'Tidak tersedia pada hasil geocode') + '</b></div>';
      }).join('') + '<span class="gi-source">Nama wilayah: ArcGIS World Geocoding Service · Luas: dihitung dari polygon desa BIG RBI</span>'
        + '<div class="gi-boundary-tools"><label for="gi-boundary-level">Batas Wilayah</label>'
        + '<select id="gi-boundary-level" data-gi-boundary-level><option value="4">Desa / kelurahan</option><option value="3">Kecamatan</option><option value="2">Kabupaten / kota</option><option value="1">Provinsi</option></select>'
        + '<button type="button" data-gi-boundary-show aria-pressed="false">Tampilkan</button>'
        + '<button type="button" data-gi-boundary-download>Unduh SHP</button>'
        + '<span class="gi-source">Sumber polygon: BIG RBI</span><p data-gi-boundary-status aria-live="polite"></p></div></article><div data-gi-rtrw-card>' + renderRtrwCard() + '</div>';
      var areaRow = host.querySelector('[data-gi-area-row] b');
      getBoundaryCollection(a, 4).then(function (boundary) {
        if (token !== requestId || !areaRow) return;
        var areaM2 = window.geoArea && typeof window.geoArea.areaM2FromGeoJSON === 'function'
          ? window.geoArea.areaM2FromGeoJSON(boundary.collection) : 0;
        if (!Number.isFinite(areaM2) || areaM2 <= 0) throw new Error('Luas batas tidak dapat dihitung.');
        var format = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 2 });
        var areaHa = areaM2 / 10000;
        var areaKm2 = areaM2 / 1000000;
        areaRow.textContent = format.format(areaKm2) + ' km² · ' + format.format(areaHa) + ' ha';
      }).catch(function () {
        if (token === requestId && areaRow) areaRow.textContent = 'Tidak tersedia';
      });
      return a;
    }).catch(function () {
      if (token === requestId) {
        loadInflationInsight(null, token);
        setInsight('wilayah', 'Wilayah belum tersedia', 'Layanan geocode belum merespons');
        host.innerHTML = '<article class="gi-result"><h3>Geocode wilayah</h3><p class="gi-muted">Layanan geocode belum merespons.</p><span class="gi-source">Sumber: ArcGIS World Geocoding Service</span></article><div data-gi-rtrw-card>' + renderRtrwCard() + '</div>';
      }
      return null;
    });
  }

  function loadInflationInsight(address, token) {
    var province = address && address.Region;
    var card = document.querySelector('[data-gi-inflation-content]');
    inflationChartData = null;
    if (inflationChart) { inflationChart.destroy(); inflationChart = null; }
    if (!province || typeof window.getGeoPanganInflation !== 'function') {
      setInsight('inflasi', 'Data belum tersedia', province ? 'Sumber BPS belum siap dimuat' : 'Provinsi tidak teridentifikasi');
      if (card) card.innerHTML = '<p class="gi-muted">Data inflasi belum tersedia untuk wilayah ini.</p>';
      return;
    }
    setInsight('inflasi', 'Memuat data...', 'BPS - ' + province);
    if (card) card.innerHTML = '<p class="gi-muted">Memuat grafik inflasi...</p>';
    window.getGeoPanganInflation(province).then(function (data) {
      if (token !== requestId) return;
      if (!data || (!data.annual && !data.monthly && !(data.annualSeries || []).length && !(data.monthlySeries || []).length)) throw new Error('Data inflasi tidak ditemukan');
      inflationChartData = data;
      var annual = data.annual;
      var headline = annual || data.monthly;
      var rate = headline && Number.isFinite(headline.val) ? headline.val.toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + '%' : 'Tidak tersedia';
      var period = headline ? headline.month + '/' + headline.year : 'periode terbaru';
      setInsight('inflasi', rate, (annual ? 'Tahunan (y-on-y)' : 'Bulanan (m-to-m)') + ' - ' + period + ' - BPS', { annual: annual, monthly: data.monthly, province: data.province || province });
      if (card) card.innerHTML = '<div class="gi-inflation-chart-wrap"><canvas data-gi-inflation-chart role="img" aria-label="Grafik inflasi tahunan dan bulanan provinsi ' + esc(data.province || province) + '"></canvas></div>'
        + '<p class="gi-food-meta">' + esc(data.province || province) + ' - tingkat provinsi - BPS</p>';
      if (tabs && tabs.value === 'pertanian') renderInflationChart();
    }).catch(function () {
      if (token !== requestId) return;
      setInsight('inflasi', 'Data tidak tersedia', 'BPS - ' + province);
      if (card) card.innerHTML = '<p class="gi-muted">Data inflasi BPS belum tersedia untuk ' + esc(province) + '.</p>';
    });
  }

  function renderInflationChart() {
    if (!inflationChartData || !window.Chart) return;
    var canvas = document.querySelector('[data-gi-inflation-chart]');
    if (!canvas || !canvas.getBoundingClientRect().width) return;
    if (inflationChart) { inflationChart.destroy(); inflationChart = null; }
    var data = inflationChartData;
    var annual = data.annualSeries || [];
    var monthly = data.monthlySeries || [];
    var labels = Array.from(new Set(annual.concat(monthly).map(function (item) { return item.label; })));
    if (!labels.length) return;
    function values(series) {
      var index = Object.create(null);
      series.forEach(function (item) { index[item.label] = item.val; });
      return labels.map(function (label) { return Object.prototype.hasOwnProperty.call(index, label) ? index[label] : null; });
    }
    var monthlyName = /indeks|ihk/i.test(data.monthlySeriesLabel || '') ? 'IHK bulanan' : 'Inflasi bulanan (m-to-m)';
    var monthlyIsIndex = monthlyName === 'IHK bulanan';
    inflationChart = new window.Chart(canvas.getContext('2d'), {
      type: 'line',
      data: { labels: labels, datasets: [
        { label: 'Inflasi tahunan (y-on-y)', data: values(annual), borderColor: '#d68b36', backgroundColor: 'rgba(214,139,54,.12)', pointBackgroundColor: '#d68b36', borderWidth: 2, pointRadius: 2.5, pointHoverRadius: 5, tension: .28, spanGaps: false, yAxisID: 'y' },
        { label: monthlyName, data: values(monthly), borderColor: '#13828b', backgroundColor: 'rgba(19,130,139,.1)', pointBackgroundColor: '#13828b', borderWidth: 2, pointRadius: 2.5, pointHoverRadius: 5, tension: .28, spanGaps: false, yAxisID: monthlyIsIndex ? 'yIndex' : 'y' }
      ] },
      options: {
        responsive: true, maintainAspectRatio: false,
        interaction: { mode: 'index', intersect: false },
        plugins: {
          legend: { position: 'bottom', labels: { usePointStyle: true, boxWidth: 7, padding: 12, font: { size: 10 } } },
          tooltip: { callbacks: { label: function (context) { return context.dataset.label + ': ' + (context.parsed.y == null ? '-' : context.parsed.y.toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + (context.dataset.yAxisID === 'yIndex' ? '' : '%')); } } }
        },
        scales: {
          x: { grid: { display: false }, ticks: { maxTicksLimit: 8, maxRotation: 0, font: { size: 9 } } },
          y: { title: { display: true, text: 'Inflasi (%)', font: { size: 9 } }, grid: { color: 'rgba(120,140,150,.12)' }, ticks: { font: { size: 9 }, callback: function (value) { return value + '%'; } } },
          yIndex: { display: monthlyIsIndex, position: 'right', title: { display: monthlyIsIndex, text: 'IHK', font: { size: 9 } }, grid: { drawOnChartArea: false } }
        }
      }
    });
  }

  function normalizePlace(value) {
    var normalized = String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .toLowerCase().replace(/^(kabupaten|kab\.?|kota administrasi|kota|provinsi|daerah khusus ibukota|daerah khusus ibu kota|daerah istimewa|dki|di)\s+/i, '')
      .replace(/[^a-z0-9]/g, '');
    return normalized === 'diyogyakarta' ? 'daerahistimewayogyakarta' : normalized;
  }

  function boundaryLevelCode(address, rows, level) {
    function matchChild(parent, depth, candidates) {
      var names = (candidates || []).map(normalizePlace).filter(Boolean);
      if (!names.length) return null;
      var prefix = parent ? parent + '.' : '';
      return rows.find(function (row) {
        var code = String(row.kode || '');
        return code.split('.').length === depth && (!parent || code.indexOf(prefix) === 0)
          && names.indexOf(normalizePlace(row.nama)) !== -1;
      }) || null;
    }
    var province = matchChild('', 1, [address.Region]);
    if (!province) return null;
    if (level === 1) return province;
    var regency = matchChild(province.kode, 2, [address.Subregion, address.City]);
    if (!regency) return null;
    if (level === 2) return regency;
    var district = matchChild(regency.kode, 3, [address.City, address.District]);
    if (!district) return null;
    if (level === 3) return district;
    return matchChild(district.kode, 4, [address.Neighborhood, address.District]);
  }

  function boundaryQueryUrl(level, code) {
    var configs = {
      1: { url: 'https://geoservices.big.go.id/rbi/rest/services/BATASWILAYAH/BATAS_WILAYAH/MapServer/12/query', field: 'kdppum', fields: 'namobj,kdppum' },
      2: { url: 'https://geoservices.big.go.id/rbi/rest/services/BATASWILAYAH/BATAS_KABKOTA_AR/MapServer/0/query', field: 'KDPKAB', fields: 'NAMOBJ,KDPKAB,WADMPR' },
      3: { url: 'https://geoservices.big.go.id/rbi/rest/services/BATASWILAYAH/BATAS_KECAMATAN_AR/MapServer/0/query', field: 'KDCPUM', fields: 'NAMOBJ,KDCPUM,WADMKK,WADMPR' },
      4: { url: 'https://geoservices.big.go.id/rbi/rest/services/BATASWILAYAH/BATAS_DESAKEL_AR/MapServer/0/query', field: 'KDEPUM', fields: 'NAMOBJ,KDEPUM,WADMKD,WADMKC,WADMKK,WADMPR,LUASWH' }
    }[level];
    var params = new URLSearchParams({
      where: configs.field + " = '" + String(code).replace(/'/g, "''") + "'",
      f: 'json', returnGeometry: 'true', outSR: '4326', outFields: configs.fields, geometryPrecision: '5'
    });
    return configs.url + '?' + params.toString();
  }

  async function getBoundaryCollection(address, level) {
    var rows = await fetch('assets/data/kode_wilayah.json').then(function (response) {
      if (!response.ok) throw new Error('Daftar kode wilayah lokal tidak dapat dibaca.');
      return response.json();
    });
    var admin = boundaryLevelCode(address, rows, level);
    if (!admin) throw new Error('Nama wilayah dari geocode belum cocok dengan kode wilayah untuk tingkat ini.');
    var cacheKey = level + ':' + admin.kode;
    if (boundaryCache[cacheKey]) return { key: cacheKey, name: admin.nama, collection: boundaryCache[cacheKey] };
    var queryUrl = boundaryQueryUrl(level, admin.kode);
    var response;
    try {
      response = await withTimeout(queryUrl, 12000);
    } catch (directError) {
      var proxyUrl = 'https://kta-cors-proxy.ms-ruang-imajinasi.workers.dev/?url=' + encodeURIComponent(queryUrl);
      try {
        response = await withTimeout(proxyUrl, 20000);
      } catch (proxyError) {
        throw new Error('Layanan batas BIG RBI belum dapat dijangkau. Coba lagi beberapa saat.');
      }
    }
    var features = response && response.features || [];
    if (!features.length) throw new Error('Polygon batas wilayah tidak ditemukan pada BIG RBI.');
    if (!window.L || !L.esri || !L.esri.Util || typeof L.esri.Util.arcgisToGeoJSON !== 'function') {
      throw new Error('Konverter geometri ArcGIS belum siap.');
    }
    var collection = {
      type: 'FeatureCollection',
      features: features.map(function (feature) { return L.esri.Util.arcgisToGeoJSON(feature); })
        .filter(function (feature) { return feature && feature.geometry; })
    };
    if (!collection.features.length) throw new Error('Geometri polygon tidak dapat dibaca.');
    boundaryCache[cacheKey] = collection;
    return { key: cacheKey, name: admin.nama, collection: collection };
  }

  function safeShapeProperties(properties) {
    var output = {};
    Object.keys(properties || {}).forEach(function (key) {
      var base = key.replace(/[^a-z0-9_]/gi, '_').slice(0, 10) || 'field';
      var field = base, suffix = 1;
      while (Object.prototype.hasOwnProperty.call(output, field)) {
        var tail = String(suffix++);
        field = base.slice(0, 10 - tail.length) + tail;
      }
      var value = properties[key];
      output[field] = value == null || (typeof value === 'number' && !Number.isFinite(value)) ? ''
        : typeof value === 'boolean' ? (value ? 1 : 0)
          : typeof value === 'object' ? JSON.stringify(value) : value;
    });
    return output;
  }

  async function downloadBoundaryShapefile(result) {
    var writer = window.shpwrite || (typeof shpwrite !== 'undefined' ? shpwrite : null);
    if (!writer || typeof writer.zip !== 'function') throw new Error('Pembuat file SHP belum siap.');
    var base = ('batas_' + result.name).normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9_-]+/gi, '_').replace(/^_+|_+$/g, '').slice(0, 55) || 'batas_wilayah';
    var collection = {
      type: 'FeatureCollection',
      features: result.collection.features.map(function (feature) {
        return Object.assign({}, feature, { properties: safeShapeProperties(feature.properties) });
      })
    };
    var zip = await writer.zip(collection, {
      folder: base, filename: base, outputType: 'blob', types: { polygon: 'polygons' },
      prj: 'GEOGCS["WGS 84",DATUM["WGS_1984",SPHEROID["WGS 84",6378137,298.257223563]],PRIMEM["Greenwich",0],UNIT["degree",0.0174532925199433]]'
    });
    var blob = zip instanceof Blob ? zip : new Blob([zip], { type: 'application/zip' });
    var url = URL.createObjectURL(blob), link = document.createElement('a');
    link.href = url; link.download = base + '.zip';
    document.body.appendChild(link); link.click(); link.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  }

  async function showSelectedBoundary() {
    var host = document.getElementById('gi-panel-wilayah');
    var select = host && host.querySelector('[data-gi-boundary-level]');
    var button = host && host.querySelector('[data-gi-boundary-show]');
    var status = host && host.querySelector('[data-gi-boundary-status]');
    if (!current || !current.address || !select || !button) return;
    var run = requestId;
    button.disabled = true;
    if (status) status.textContent = 'Memuat polygon batas wilayah...';
    try {
      var result = await getBoundaryCollection(current.address, Number(select.value));
      if (run !== requestId) return;
      if (boundaryLayer && activeBoundaryKey === result.key && map.hasLayer(boundaryLayer)) {
        map.removeLayer(boundaryLayer);
        boundaryLayer = null;
        activeBoundaryKey = '';
        button.textContent = 'Tampilkan';
        button.setAttribute('aria-pressed', 'false');
        if (status) status.textContent = 'Polygon disembunyikan.';
        return;
      }
      if (boundaryLayer) map.removeLayer(boundaryLayer);
      boundaryLayer = L.geoJSON(result.collection, {
        style: { color: '#137f89', weight: 2, opacity: 0.9, fillColor: '#52aaa5', fillOpacity: 0.12 }
      }).addTo(map);
      activeBoundaryKey = result.key;
      var bounds = boundaryLayer.getBounds();
      if (bounds.isValid()) map.fitBounds(bounds, { padding: [36, 36], maxZoom: 17 });
      button.textContent = 'Sembunyikan';
      button.setAttribute('aria-pressed', 'true');
      if (status) status.textContent = 'Batas ' + result.name + ' ditampilkan di peta.';
    } catch (error) {
      if (status) status.textContent = error.message || 'Polygon batas wilayah gagal dimuat.';
    } finally {
      button.disabled = false;
    }
  }

  async function exportSelectedBoundary(button) {
    var host = document.getElementById('gi-panel-wilayah');
    var select = host && host.querySelector('[data-gi-boundary-level]');
    var status = host && host.querySelector('[data-gi-boundary-status]');
    if (!current || !current.address || !select || !button) return;
    button.disabled = true;
    if (status) status.textContent = 'Menyiapkan shapefile...';
    try {
      var result = await getBoundaryCollection(current.address, Number(select.value));
      await downloadBoundaryShapefile(result);
      if (status) status.textContent = 'SHP wilayah ' + result.name + ' berhasil diunduh sebagai ZIP.';
    } catch (error) {
      if (status) status.textContent = error.message || 'Shapefile gagal dibuat.';
    } finally {
      button.disabled = false;
    }
  }

  function loadPopulation(address, token) {
    var host = document.getElementById('gi-panel-penduduk');
    if (!host) return;
    host.innerHTML = '<p class="gi-loading">Mencari data penduduk lokal...</p>';
    Promise.all([
      fetch('assets/data/kode_wilayah.json').then(function (response) { if (!response.ok) throw new Error(); return response.json(); }),
      fetch('assets/data/dukcapil/index.json').then(function (response) { if (!response.ok) throw new Error(); return response.json(); })
    ]).then(function (files) {
      if (token !== requestId) return;
      var province = normalizePlace(address.Region);
      var provinceRow = files[0].find(function (row) { return normalizePlace(row.nama) === province; });
      var provinceCode = provinceRow && String(provinceRow.kode).slice(0, 2);
      if (!provinceCode || !files[1][provinceCode]) throw new Error('province');
      return fetch('assets/data/dukcapil/' + provinceCode + '.json').then(function (response) {
        if (!response.ok) throw new Error('data');
        return response.json();
      }).then(function (rows) {
        if (token !== requestId) return;
        var districtNames = [address.City, address.District].map(normalizePlace).filter(Boolean);
        var regencyNames = [address.Subregion, address.City, address.District].map(normalizePlace).filter(Boolean);
        var village = normalizePlace(address.Neighborhood);
        var provinceRows = rows.filter(function (row) {
          return normalizePlace(row.p) === province;
        });
        var districtRows = provinceRows.filter(function (row) {
          return districtNames.indexOf(normalizePlace(row.c)) !== -1;
        });
        var isRegencyAggregate = false;
        if (!districtRows.length) {
          var regencyRows = provinceRows.filter(function (row) {
            return regencyNames.indexOf(normalizePlace(row.b)) !== -1;
          });
          if (regencyRows.length) {
            districtRows = regencyRows;
            isRegencyAggregate = true;
          }
        }
        var exactVillage = districtRows.find(function (row) { return village && normalizePlace(row.d) === village; });
        var selected = exactVillage ? [exactVillage] : districtRows;
        if (!selected.length) {
          setInsight('penduduk', 'Data tidak ditemukan', 'Wilayah belum cocok dengan dataset Dukcapil');
          host.innerHTML = '<article class="gi-result"><h3>Data kependudukan</h3><p class="gi-muted">Data lokal tidak cocok pada tingkat desa/kelurahan maupun kecamatan untuk titik ini.</p></article>';
          return;
        }
        var sum = function (key) { return selected.reduce(function (total, row) { return total + (Number(row[key]) || 0); }, 0); };
        var total = sum('pp');
        var area = sum('lw');
        var density = area ? Math.round(total / area) : null;
        var unit = exactVillage || selected[0];
        setInsight('penduduk', total.toLocaleString('id-ID') + ' jiwa', (density == null ? 'Data kepadatan tidak tersedia' : density.toLocaleString('id-ID') + ' jiwa/km²') + ' · ' + (exactVillage ? unit.d : isRegencyAggregate ? unit.b : unit.c));
        var fields = [
          ['Desa / kelurahan', exactVillage ? exactVillage.d : isRegencyAggregate ? 'Agregat kabupaten/kota' : 'Agregat ' + selected.length + ' desa/kelurahan'],
          ['Kecamatan', unit.c], ['Kabupaten / kota', unit.b], ['Provinsi', unit.p],
          ['Jumlah penduduk', total], ['Laki-laki', sum('pd')], ['Perempuan', sum('wn')],
          ['Kepala keluarga', sum('kk')], ['Kepadatan (jiwa/km\u00b2)', density]
        ];
        var html = '<article class="gi-result"><h3>' + esc(exactVillage ? exactVillage.d : unit.c) + '</h3>';
        fields.forEach(function (row) {
          var value = row[1];
          if (typeof value === 'number') value = value.toLocaleString('id-ID');
          html += '<div class="gi-row"><span>' + esc(row[0]) + '</span><b>' + esc(value == null || value === '' ? 'Tidak tersedia' : value) + '</b></div>';
        });
        html += '<p class="gi-muted gi-population-source-note">' + (exactVillage ? 'Data tingkat desa/kelurahan.' : isRegencyAggregate ? 'Nama kecamatan tidak cocok; angka dijumlahkan sebagai agregat kabupaten/kota.' : 'Desa tidak cocok; angka dijumlahkan sebagai agregat kecamatan.') + ' Dataset lokal Dukcapil, DKB 2024 Semester 1.</p><span class="gi-source">Sumber: dataset Dukcapil lokal</span></article>';
        host.innerHTML = html;
      });
    }).catch(function () {
      if (token === requestId) {
        setInsight('penduduk', 'Data belum tersedia', 'Dataset Dukcapil belum cocok dengan wilayah ini');
        host.innerHTML = '<article class="gi-result"><h3>Data kependudukan</h3><p class="gi-muted">Dataset Dukcapil lokal belum dapat dicocokkan dengan hasil geocode titik ini.</p></article>';
      }
    });
  }

  function bmkgLocations() {
    if (!bmkgLocationsPromise) {
      bmkgLocationsPromise = Promise.resolve().then(function () {
        if (window.KODE_WILAYAH_DATA) return window.KODE_WILAYAH_DATA;
        return fetch('assets/data/kode_wilayah.json').then(function (response) {
          if (!response.ok) throw new Error('Daftar kode wilayah tidak tersedia');
          return response.json();
        });
      }).then(function (payload) {
        var rows = Array.isArray(payload) ? payload : payload && payload.value;
        if (!Array.isArray(rows)) throw new Error('Format kode wilayah tidak valid');
        var byCode = Object.create(null);
        rows.forEach(function (row) { byCode[String(row.kode)] = row.nama || ''; });
        return rows.filter(function (row) { return /^\d{2}\.\d{2}\.\d{2}\.\d{4}$/.test(String(row.kode || '')); })
          .map(function (row) {
            var parts = String(row.kode).split('.');
            return { kode: String(row.kode), desa: row.nama || '', kecamatan: byCode[parts.slice(0, 3).join('.')], kabkota: byCode[parts.slice(0, 2).join('.')], provinsi: byCode[parts[0]] };
          });
      }).catch(function (error) {
        bmkgLocationsPromise = null;
        throw error;
      });
    }
    return bmkgLocationsPromise;
  }

  function matchBmkgLocation(address, locations) {
    if (!address) return null;
    function norm(value) {
      return normalizePlace(value).replace(/^(desa|kelurahan|kel|kecamatan|kec)/, '');
    }
    function narrow(pool, values, key) {
      for (var i = 0; i < values.length; i++) {
        var needle = norm(values[i]);
        if (!needle) continue;
        var exact = pool.filter(function (item) { return norm(item[key]) === needle; });
        if (exact.length) return exact;
      }
      return pool;
    }
    var pool = locations;
    pool = narrow(pool, [address.Region], 'provinsi');
    pool = narrow(pool, [address.Subregion, address.MetroArea], 'kabkota');

    // Nama desa adalah kunci utama. Jangan diam-diam memilih desa pertama
    // di kecamatan ketika geocoder memberi nama lokal yang tidak cocok.
    var villageValues = [address.Neighborhood, address.PlaceName, address.District, address.City];
    var villageMatches = [];
    for (var j = 0; j < villageValues.length; j++) {
      var villageName = norm(villageValues[j]);
      if (!villageName) continue;
      villageMatches = pool.filter(function (item) { return norm(item.desa) === villageName; });
      if (villageMatches.length) break;
    }
    if (!villageMatches.length) return null;

    var districtValues = [address.City, address.District];
    var districtMatches = narrow(villageMatches, districtValues, 'kecamatan');
    return districtMatches[0] || villageMatches[0] || null;
  }

  function bmkgWeatherIcon(period) {
    var code = Number(period.weather);
    var description = String(period.weather_desc || '').toLowerCase();
    var kind = (code === 17 || code >= 95) || /petir|thunder|badai/.test(description) ? 'thunder'
      : (code >= 60 && code <= 65) || /hujan|rain/.test(description) ? 'rain'
      : code === 10 || code === 45 || /kabut|kabur|asap|fog|haze/.test(description) ? 'fog'
      : code === 0 || code === 1 || /cerah|sunny/.test(description) && !/berawan|cloud/.test(description) ? 'sun'
      : code === 2 || /sebagian|partly/.test(description) ? 'partly' : 'cloud';
    var svg = {
      sun: '<circle cx="16" cy="16" r="5"/><path d="M16 3v4m0 18v4M3 16h4m18 0h4M6.8 6.8l2.9 2.9m12.6 12.6 2.9 2.9m0-18.4-2.9 2.9M9.7 22.3l-2.9 2.9"/>',
      partly: '<circle cx="21" cy="10" r="4"/><path d="M21 2v2m0 12v2m-8-8h2m12 0h2m-13.7-5.7 1.4 1.4m8.6 8.6 1.4 1.4M9 23h14a6 6 0 0 0 .2-12A8 8 0 0 0 8 14a4.5 4.5 0 0 0 1 9Z"/>',
      cloud: '<path d="M8.5 23h15a6 6 0 0 0 .2-12A8 8 0 0 0 8 14a4.5 4.5 0 0 0 .5 9Z"/>',
      fog: '<path d="M9 19h14a5 5 0 0 0 .2-10A7 7 0 0 0 9 12a4 4 0 0 0 0 7Zm-4 4h16m-12 4h17"/>',
      rain: '<path d="M8.5 19h15a6 6 0 0 0 .2-12A8 8 0 0 0 8 10a4.5 4.5 0 0 0 .5 9Z"/><path d="m11 22-1 3m8-3-1 3m8-3-1 3"/>',
      thunder: '<path d="M8.5 18h15a6 6 0 0 0 .2-12A8 8 0 0 0 8 9a4.5 4.5 0 0 0 .5 9Z"/><path d="m18 18-5 7h4l-1 5 6-8h-4l2-4Z"/>'
    }[kind];
    var className = kind === 'sun' ? ' gi-bmkg-icon-sun' : kind === 'rain' || kind === 'thunder' ? ' gi-bmkg-icon-rain' : '';
    return '<span class="gi-bmkg-icon' + className + '" aria-hidden="true"><svg viewBox="0 0 32 32" fill="none">' + svg + '</svg></span>';
  }

  function formatNowcastingDate(value) {
    if (value == null || value === '') return 'Tidak tersedia';
    var date = new Date(typeof value === 'number' ? value : Date.parse(value));
    if (!Number.isFinite(date.getTime())) return String(value);
    return new Intl.DateTimeFormat('id-ID', {
      day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit',
      hourCycle: 'h23', timeZone: 'Asia/Jakarta'
    }).format(date) + ' WIB';
  }

  function formatNowcastingCategory(value) {
    var label = String(value == null ? '' : value).trim();
    var key = label.toLowerCase().replace(/[\s_-]+/g, '');
    var labels = {
      'hujansedanglebat': 'Hujan sedang hingga lebat',
      'kilat/petir': 'Kilat dan petir',
      'anginkencang': 'Angin kencang'
    };
    if (labels[key]) return labels[key];
    return label
      .replace(/([a-z])([A-Z])/g, '$1 $2')
      .replace(/[-_]+/g, ' ')
      .replace(/\s*\/\s*/g, ' dan ')
      .replace(/\s+/g, ' ')
      .replace(/^./, function (first) { return first.toUpperCase(); });
  }

  function nowcastingCategoryValues(value) {
    if (Array.isArray(value)) return value.map(formatNowcastingCategory).filter(Boolean);
    var source = String(value == null ? '' : value).trim();
    if (!source) return [];
    try {
      var parsed = JSON.parse(source);
      if (Array.isArray(parsed)) return parsed.map(formatNowcastingCategory).filter(Boolean);
    } catch (error) { /* BMKG may serialize arrays with single quotes. */ }
    source = source.replace(/^\[|\]$/g, '');
    return source.split(/\s*,\s*/).map(function (part) {
      return formatNowcastingCategory(part.replace(/^['\"]|['\"]$/g, '').trim());
    }).filter(Boolean);
  }

  function nowcastingCategoryIcon(category) {
    var key = category.toLowerCase();
    if (/hujan/.test(key)) return '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 15.5h10a4 4 0 0 0 .2-8A6 6 0 0 0 5.5 9a3.5 3.5 0 0 0 1.5 6.5Z"/><path d="m8 18-1 2m6-2-1 2m6-2-1 2"/></svg>';
    if (/kilat|petir/.test(key)) return '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M13.5 2 5 13h6l-.5 9L19 10h-6l.5-8Z"/></svg>';
    if (/angin/.test(key)) return '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 8h13a3 3 0 1 0-3-3M2 12h17a3 3 0 1 1-3 3M4 16h7a2 2 0 1 1-2 2"/></svg>';
    return '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 3 9 17H3l9-17Z"/><path d="M12 9v5m0 3h.01"/></svg>';
  }

  function renderNowcastingCategories(value) {
    var items = nowcastingCategoryValues(value);
    if (!items.length) items = ['Tidak tersedia'];
    return '<div class="gi-nowcasting-categories">' + items.map(function (category) {
      var type = /hujan/i.test(category) ? 'rain' : /kilat|petir/i.test(category) ? 'storm' : /angin/i.test(category) ? 'wind' : 'other';
      return '<span class="gi-nowcasting-category gi-nowcasting-category-' + type + '">' + nowcastingCategoryIcon(category) + '<b>' + esc(category) + '</b></span>';
    }).join('') + '</div>';
  }

  function xmlText(node, name) {
    if (!node) return '';
    var children = node.getElementsByTagName('*');
    for (var i = 0; i < children.length; i += 1) {
      if (children[i].localName === name) return String(children[i].textContent || '').trim();
    }
    return '';
  }

  function xmlNodes(node, name) {
    return Array.prototype.slice.call(node ? node.getElementsByTagName('*') : []).filter(function (child) {
      return child.localName === name;
    });
  }

  function pointInNowcastPolygon(lat, lng, polygon) {
    var coords = String(polygon || '').trim().split(/\s+/).map(function (pair) {
      var values = pair.split(',').map(Number);
      return values.length >= 2 && Number.isFinite(values[0]) && Number.isFinite(values[1])
        ? [values[0], values[1]] : null;
    }).filter(Boolean);
    if (coords.length < 3) return false;
    var inside = false;
    for (var i = 0, j = coords.length - 1; i < coords.length; j = i, i += 1) {
      var yi = coords[i][0], xi = coords[i][1], yj = coords[j][0], xj = coords[j][1];
      if ((yi > lat) !== (yj > lat) && lng < (xj - xi) * (lat - yi) / (yj - yi) + xi) inside = !inside;
    }
    return inside;
  }

  function loadCapNowcasting(point) {
    var feedUrl = 'https://www.bmkg.go.id/alerts/nowcast/id';
    function textRequest(url) {
      var controller = typeof AbortController === 'function' ? new AbortController() : null;
      var timer = controller ? setTimeout(function () { controller.abort(); }, 12000) : null;
      return fetch(url, controller ? { signal: controller.signal } : undefined).then(function (response) {
        if (!response.ok) throw new Error('HTTP ' + response.status);
        return response.text();
      }).finally(function () { if (timer) clearTimeout(timer); });
    }
    function fetchText(url) {
      return textRequest(url).catch(function () {
        return textRequest('https://kta-cors-proxy.ms-ruang-imajinasi.workers.dev/?url=' + encodeURIComponent(url));
      });
    }
    return fetchText(feedUrl).then(function (feedText) {
      var feed = new DOMParser().parseFromString(feedText, 'application/xml');
      if (feed.querySelector('parsererror')) throw new Error('RSS BMKG tidak valid');
      var links = Array.prototype.slice.call(feed.getElementsByTagName('item')).map(function (item) {
        return xmlText(item, 'link');
      }).filter(function (url) { return /^https:\/\/(www\.)?bmkg\.go\.id\/alerts\/nowcast\//i.test(url); }).slice(0, 30);
      return Promise.all(links.map(function (url) {
        return fetchText(url).then(function (detailText) {
          var doc = new DOMParser().parseFromString(detailText, 'application/xml');
          if (doc.querySelector('parsererror')) return null;
          var info = xmlNodes(doc, 'info')[0] || doc;
          var areas = xmlNodes(info, 'area');
          var matched = areas.some(function (area) {
            return Array.prototype.slice.call(area.getElementsByTagName('*')).some(function (node) {
              return node.localName === 'polygon' && pointInNowcastPolygon(point.lat, point.lng, node.textContent);
            });
          });
          if (!matched) return null;
          var event = xmlText(info, 'event') || 'Peringatan cuaca aktif';
          var areaDescription = areas.map(function (area) { return xmlText(area, 'areaDesc'); }).filter(Boolean).join('; ');
          var effective = Date.parse(xmlText(info, 'effective'));
          var expires = Date.parse(xmlText(info, 'expires'));
          return { attributes: {
            namakecamatan: areaDescription || 'Wilayah terdampak',
            namakotakab: '', namaprovinsi: '', kategoridampak: event,
            waktuberlaku: Number.isFinite(effective) ? effective : null,
            waktuberakhir: Number.isFinite(expires) ? expires : null,
            tipearea: 'CAP', laporanlapangan: xmlText(info, 'description')
          } };
        }).catch(function () { return null; });
      }));
    }).then(function (items) { return items.filter(Boolean); });
  }

  function loadNowcastingWarning(point, token) {
    var target = document.getElementById('gi-climate-nowcasting');
    if (!target || !point) return;
    var serviceUrl = 'https://nowcasting.bmkg.go.id/arcgis/rest/services/production/nowcasting_publik_phase2/MapServer/2/query';
    var geometry = JSON.stringify({ x: Number(point.lng), y: Number(point.lat), spatialReference: { wkid: 4326 } });
    var params = new URLSearchParams({
      geometry: geometry,
      geometryType: 'esriGeometryPoint',
      inSR: '4326',
      spatialRel: 'esriSpatialRelIntersects',
      where: '1=1',
      outFields: 'namakecamatan,namakotakab,namaprovinsi,kategoridampak,waktuberlaku,waktuberakhir,tipearea,approval,indeksrisiko,upt,laporanlapangan',
      returnGeometry: 'false',
      resultRecordCount: '25',
      f: 'json'
    });
    var url = serviceUrl + '?' + params.toString();
    function request(requestUrl) {
      return withTimeout(requestUrl, 12000).then(function (data) {
        if (data.error) throw new Error(data.error.message || 'Permintaan Nowcasting gagal');
        return data;
      });
    }
    request(url).catch(function () {
      return request('https://kta-cors-proxy.ms-ruang-imajinasi.workers.dev/?url=' + encodeURIComponent(url));
    }).then(function (data) {
      var attributes = (data.features || []).map(function (feature) { return feature.attributes || {}; });
      var active = attributes.filter(function (item) {
        var end = item.waktuberakhir == null ? NaN : Number(item.waktuberakhir);
        return !Number.isFinite(end) || end >= Date.now();
      });
      return active.length ? active.map(function (item) { return { attributes: item }; }) : loadCapNowcasting(point);
    }).catch(function () {
      return loadCapNowcasting(point);
    }).then(function (features) {
      if (token !== requestId) return;
      var now = Date.now();
      features = features.map(function (feature) { return feature.attributes || {}; }).filter(function (item) {
        var end = item.waktuberakhir == null ? NaN : Number(item.waktuberakhir);
        return !Number.isFinite(end) || end >= now;
      });
      var categories = Array.from(new Set(features.reduce(function (all, item) { return all.concat(nowcastingCategoryValues(item.kategoridampak)); }, [])));
      var note = features.length
        ? (categories.join(', ') || 'Peringatan cuaca aktif') + (features.length > 1 ? ' · ' + features.length + ' area' : '')
        : 'Tidak ada peringatan aktif pada titik ini';
      setInsight('nowcasting', features.length ? (features.length + ' peringatan') : 'Tidak ada', note, { tone: features.length ? 'red' : 'green' });
      var html = '<article class="gi-result gi-nowcasting-result"><h3>Peringatan dini cuaca BMKG</h3>';
      if (!features.length) {
        html += '<p class="gi-muted">Tidak ada area peringatan dini aktif yang mencakup titik ini.</p>';
      } else {
        features.forEach(function (item) {
          html += '<section class="gi-nowcasting-item">'
            + '<h4>' + esc(item.namakecamatan || 'Wilayah terdampak') + ', ' + esc(item.namakotakab || '') + '</h4>'
            + '<div class="gi-nowcasting-category-panel"><strong class="gi-nowcasting-category-label"><span aria-hidden="true">⚠</span> Dampak cuaca</strong>' + renderNowcastingCategories(item.kategoridampak) + '</div>'
            + '<div class="gi-row"><span>Tipe area</span><b>' + esc(item.tipearea || 'Tidak tersedia') + '</b></div>'
            + '<div class="gi-row"><span>Berlaku mulai</span><b>' + esc(formatNowcastingDate(item.waktuberlaku)) + '</b></div>'
            + '<div class="gi-row"><span>Berakhir</span><b>' + esc(formatNowcastingDate(item.waktuberakhir)) + '</b></div>';
          if (item.indeksrisiko != null) html += '<div class="gi-row"><span>Indeks risiko</span><b>' + esc(Number(item.indeksrisiko).toLocaleString('id-ID', { maximumFractionDigits: 2 })) + '</b></div>';
          if (item.laporanlapangan) html += '<p class="gi-muted">' + esc(item.laporanlapangan) + '</p>';
          html += '</section>';
        });
      }
      html += '<span class="gi-source">Sumber: <a href="https://nowcasting.bmkg.go.id/arcgis/rest/services/production/nowcasting_publik_phase2/MapServer/2" target="_blank" rel="noopener noreferrer">BMKG Nowcasting</a></span></article>';
      var currentTarget = document.getElementById('gi-climate-nowcasting');
      if (currentTarget) currentTarget.innerHTML = html;
    }).catch(function () {
      if (token !== requestId) return;
      setInsight('nowcasting', 'Tidak tersedia', 'Layanan Nowcasting BMKG belum merespons', { tone: 'slate' });
      var currentTarget = document.getElementById('gi-climate-nowcasting');
      if (currentTarget) currentTarget.innerHTML = '<article class="gi-result gi-nowcasting-result"><h3>Peringatan dini cuaca BMKG</h3><p class="gi-muted">Data peringatan dini belum dapat dimuat.</p><span class="gi-source">Sumber: BMKG Nowcasting</span></article>';
    });
  }

  function loadBmkgClimate(address, token) {
    var host = document.getElementById('gi-climate-bmkg');
    if (!host) return;
    bmkgLocations().then(function (locations) {
      if (token !== requestId) return;
      var location = matchBmkgLocation(address, locations);
      if (!location) throw new Error('Kode desa BMKG untuk lokasi ini tidak ditemukan');
      return withTimeout('https://www.bmkg.go.id/publik/cuaca/' + encodeURIComponent(location.kode), 12000)
        .then(function (data) {
          if (token !== requestId) return;
          var periods = [];
          (data.data || []).forEach(function (day) {
            (day.cuaca || []).forEach(function (group) {
              (Array.isArray(group) ? group : []).forEach(function (period) { if (period) periods.push(period); });
            });
          });
          if (!periods.length) throw new Error('Prakiraan BMKG belum tersedia untuk wilayah ini');
          var html = '<article class="gi-result gi-bmkg-result"><h3>Prakiraan BMKG · ' + esc(location.desa) + '</h3>'
            + '<p class="gi-muted">' + esc(location.desa) + ', ' + esc(location.kecamatan) + ', ' + esc(location.kabkota) + ' · 3 hari, per 3 jam</p>'
            + '<div class="gi-bmkg-forecast">';
          periods.slice(0, 24).forEach(function (period) {
            var date = String(period.local_datetime || '');
            var time = date.match(/\d{2}:\d{2}/);
            var dayLabel = date.match(/\d{4}-\d{2}-\d{2}/);
            var dayDate = dayLabel ? new Date(dayLabel[0] + 'T12:00:00') : null;
            var dayText = dayDate && !Number.isNaN(dayDate.getTime())
              ? dayDate.toLocaleDateString('id-ID', { weekday: 'short', day: 'numeric', month: 'short' })
              : '';
            var details = [
              period.hu == null ? null : 'RH ' + period.hu + '%',
              period.ws == null ? null : 'Angin ' + period.ws + ' km/j' + (period.wd ? ' ' + period.wd : ''),
              period.tcc == null ? null : 'Awan ' + period.tcc + '%',
              period.vs_text || null
            ].filter(Boolean).join(' · ');
            html += '<div class="gi-bmkg-period"><div class="gi-bmkg-time"><b>' + esc(time ? time[0] : 'Waktu tidak tersedia') + '</b>'
              + '<span>' + esc(dayText) + '</span></div>' + bmkgWeatherIcon(period) + '<strong>' + esc(period.weather_desc || 'Cuaca tidak tersedia') + '</strong>'
              + '<span class="gi-bmkg-temp">' + esc(period.t == null ? '—' : period.t + '°C') + '</span>'
              + (details ? '<small>' + esc(details) + '</small>' : '') + '</div>';
          });
          html += '</div><span class="gi-source">Sumber: <a href="https://data.bmkg.go.id/prakiraan-cuaca/" target="_blank" rel="noopener noreferrer">BMKG · prakiraan cuaca terbuka</a></span></article>';
          host.innerHTML = html;
        });
    }).catch(function () {
      if (token === requestId) host.innerHTML = '<article class="gi-result gi-bmkg-result"><h3>Prakiraan BMKG</h3><p class="gi-muted">Prakiraan untuk desa/kelurahan titik ini belum dapat dimuat.</p><span class="gi-source">Sumber: BMKG · Data Terbuka</span></article>';
    });
  }

  function loadClimate(point, token, regionPromise) {
    var host = document.getElementById('gi-panel-iklim');
    var url = 'https://api.open-meteo.com/v1/forecast?latitude=' + encodeURIComponent(point.lat)
      + '&longitude=' + encodeURIComponent(point.lng)
      + '&current=temperature_2m,relative_humidity_2m,precipitation,wind_speed_10m,weather_code'
      + '&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max,uv_index_max'
      + '&timezone=auto&forecast_days=1';
    host.innerHTML = '<div id="gi-climate-openmeteo"><p class="gi-loading">Memuat cuaca saat ini…</p></div><div id="gi-climate-nowcasting"><p class="gi-loading">Memeriksa peringatan dini cuaca…</p></div><div id="gi-climate-bmkg"><p class="gi-loading">Mencari prakiraan BMKG untuk wilayah…</p></div>';
    loadNowcastingWarning(point, token);
    withTimeout(url, 10000).then(function (data) {
      if (token !== requestId) return;
      var c = data.current || {}, d = data.daily || {};
      var rows = [
        ['Suhu saat ini', c.temperature_2m == null ? null : c.temperature_2m + ' ' + (data.current_units && data.current_units.temperature_2m || '°C')],
        ['Kelembapan', c.relative_humidity_2m == null ? null : c.relative_humidity_2m + '%'],
        ['Curah hujan', c.precipitation == null ? null : c.precipitation + ' mm'],
        ['Kecepatan angin', c.wind_speed_10m == null ? null : c.wind_speed_10m + ' km/jam'],
        ['Peluang hujan hari ini', d.precipitation_probability_max && d.precipitation_probability_max[0] != null ? d.precipitation_probability_max[0] + '%' : null],
        ['Indeks UV maksimum hari ini', d.uv_index_max && d.uv_index_max[0] != null ? d.uv_index_max[0] : null]
      ];
      var temperature = c.temperature_2m == null ? null : Math.round(c.temperature_2m) + '°';
      var rainProbability = d.precipitation_probability_max && d.precipitation_probability_max[0];
      var uvIndex = d.uv_index_max && d.uv_index_max[0];
      var rainLevel = rainProbability == null ? 'Tidak ditemukan' : rainProbability <= 30 ? 'Rendah' : rainProbability <= 60 ? 'Sedang' : 'Tinggi';
      var uvLevel = uvIndex == null ? 'Tidak ditemukan' : uvIndex <= 2 ? 'Rendah' : uvIndex <= 5 ? 'Sedang' : uvIndex <= 7 ? 'Tinggi' : uvIndex <= 10 ? 'Sangat tinggi' : 'Ekstrem';
      var rainTone = rainProbability == null ? 'slate' : rainProbability <= 30 ? 'green' : rainProbability <= 60 ? 'gold' : 'blue';
      var uvTone = uvIndex == null ? 'slate' : uvIndex <= 2 ? 'green' : uvIndex <= 5 ? 'gold' : uvIndex <= 7 ? 'orange' : 'red';
      var climateDetail = [c.relative_humidity_2m == null ? null : 'Kelembapan ' + c.relative_humidity_2m + '%', rainProbability == null ? null : 'Peluang hujan ' + rainProbability + '% hari ini'].filter(Boolean).join(' · ');
      setInsight('iklim', temperature || 'Data belum tersedia', climateDetail || 'Kondisi cuaca lokal saat ini', {
        temperature: temperature || '—', humidity: c.relative_humidity_2m == null ? '—' : c.relative_humidity_2m + '%',
        wind: c.wind_speed_10m == null ? '—' : Math.round(c.wind_speed_10m) + ' km/j',
        rain: rainLevel,
        uv: uvLevel,
        uvIndex: uvIndex == null ? '' : String(uvIndex),
        uvTone: uvTone,
        rainTone: rainTone,
        rainNote: rainProbability == null ? 'Curah hujan model saat ini' : 'Peluang hujan ' + rainProbability + '% hari ini'
      });
      var currentHost = document.getElementById('gi-climate-openmeteo');
      if (currentHost) currentHost.innerHTML = '<article class="gi-result"><h3>Info Cuaca</h3>' + rows.map(function (row) {
        return '<div class="gi-row"><span>' + esc(row[0]) + '</span><b>' + esc(row[1] == null ? 'Tidak tersedia' : row[1]) + '</b></div>';
      }).join('') + '<span class="gi-source">Sumber: Open-Meteo · model prakiraan</span></article>';
    }).catch(function () {
      if (token === requestId) {
        setInsight('iklim', 'Gagal dimuat', 'Layanan cuaca tidak merespons', {
          temperature: '—', humidity: '—', wind: '—', rain: 'Gagal dimuat', uv: 'Gagal dimuat', uvDetail: 'Layanan cuaca tidak merespons', rainNote: 'Layanan cuaca tidak merespons'
        });
        var currentHost = document.getElementById('gi-climate-openmeteo');
        if (currentHost) currentHost.innerHTML = '<article class="gi-result"><h3>Info Cuaca</h3><p class="gi-muted">Data Open-Meteo belum dapat dimuat.</p></article>';
      }
    });
    Promise.resolve(regionPromise).then(function (address) { loadBmkgClimate(address, token); });
  }

  function selectCategory(id) {
    tabs.value = id;
    content.querySelectorAll('[data-gi-panel]').forEach(function (panel) {
      panel.hidden = panel.getAttribute('data-gi-panel') !== id;
    });
    if (id === 'bencana' && current && disasterLoadToken !== requestId) {
      disasterLoadToken = requestId;
      var category = categories.find(function (item) { return item.id === 'bencana'; });
      if (category) loadDisasterCategory(category, current, requestId);
    }
    if (id === 'pertanian' && current && window.GeoIntelFoodPrices) {
      var token = requestId;
      Promise.resolve(addressRequest).then(function (address) {
        if (token === requestId) window.GeoIntelFoodPrices.load(address || {}, token);
      });
      renderInflationChart();
    }
    if (id === 'agri' && current && window.GeoIntelAgriculture) window.GeoIntelAgriculture.load(current, requestId);
    if (id === 'utility' && current) {
      renderNearbyPlaces(requestId);
      renderNearbyPorts(requestId);
      renderNearbyCctv(requestId);
      renderBigUtilities(requestId);
    }
  }

  function open(lat, lng) {
    if (!Number.isFinite(Number(lat)) || !Number.isFinite(Number(lng))) return;
    if (boundaryLayer && map.hasLayer(boundaryLayer)) map.removeLayer(boundaryLayer);
    boundaryLayer = null;
    activeBoundaryKey = '';
    clearRtrwPolygon();
    current = { lat: Number(lat), lng: Number(lng) };
    insightState = {};
    renderInsightCards();
    var point = current;
    var pinButton = document.querySelector('.map-fab-item.geointel-fab');
    if (pinButton) {
      pinButton.classList.remove('is-placing');
      pinButton.title = 'Pin Pintar';
    }
    var token = ++requestId;
    if (window.SheetDrag) {
      if (window.SheetDrag.isOpen && window.SheetDrag.isOpen('dm')) window.SheetDrag.close('dm');
      window.SheetDrag.buka('geointel');
    } else if (sheet) sheet.classList.add('geointel-open');
    /* SheetDrag menggeser pusat peta ke ruang yang tersisa di antara
       quick layer dan sheet. Tunggu sampai ukuran serta posisi itu stabil,
       lalu tempatkan pin tepat di pusat area yang terlihat tersebut. */
    window.setTimeout(function () {
      if (token !== requestId) return;
      var map = window.map || window._map;
      if (!map || typeof map.flyTo !== 'function') return;
      if (typeof map.invalidateSize === 'function') map.invalidateSize({ pan: true });
      if (typeof map.once === 'function' && window.SheetDrag && typeof window.SheetDrag.pusatkanUlangDiAreaTerlihat === 'function') {
        map.once('moveend', function () {
          if (token === requestId) window.SheetDrag.pusatkanUlangDiAreaTerlihat(map);
        });
      }
      map.flyTo([current.lat, current.lng], Math.max(map.getZoom(), 18), { duration: 0.8 });
    }, 380);
    document.getElementById('gi-coordinates').textContent = current.lat.toFixed(6) + ', ' + current.lng.toFixed(6);
    var metaCoordinates = document.getElementById('gi-meta-coordinates');
    if (metaCoordinates) metaCoordinates.textContent = current.lat.toFixed(6) + ', ' + current.lng.toFixed(6);
    var metaChecked = document.getElementById('gi-meta-checked');
    if (metaChecked) metaChecked.textContent = new Date().toLocaleString('id-ID', { timeZone: 'Asia/Jakarta', dateStyle: 'medium', timeStyle: 'short' }) + ' WIB';
    addressRequest = loadRegion(current, token);
    loadRtrw(current, token);
    categories.forEach(function (category) {
      var panel = document.getElementById('gi-panel-' + category.id);
      if (panel && category.id !== 'pertanian' && category.id !== 'agri' && category.id !== 'utility') panel.innerHTML = category.id === 'wilayah' || category.id === 'iklim' || category.id === 'penduduk'
        ? '<p class="gi-loading">Memuat data…</p>'
        : category.sources.map(function (source) { return '<article class="gi-result"><h3>' + esc(source.label) + '</h3><p class="gi-loading">Memuat data…</p></article>'; }).join('');
      if (category.id === 'wilayah') return;
      else if (category.id === 'penduduk') addressRequest.then(function (address) { if (token === requestId) loadPopulation(address || {}, token); });
      else if (category.id === 'iklim') loadClimate(current, token, addressRequest);
      else if (category.id === 'bencana' || category.id === 'pertanian' || category.id === 'agri' || category.id === 'utility') return;
      else loadArcGisCategory(category, current, token);
    });
    loadPointAirQuality(point, token);
    loadPointElevation(point, token);
    loadPointLandcover(point, token);
    loadPointHazards(point, token);
    if (window.GeoIntelFoodPrices && typeof window.GeoIntelFoodPrices.loadFoodSecurity === 'function') {
      window.GeoIntelFoodPrices.loadFoodSecurity(point, token);
    }
    if (window.GeoIntelAgriculture && typeof window.GeoIntelAgriculture.load === 'function') {
      window.GeoIntelAgriculture.load(point, token);
    }
    loadNearbyCctv(point, token);
    loadNearbyPorts(point, token);
    loadNearbyPlaces(point, token);
    loadBigUtilities(point, token);
    selectCategory('insight');
  }

  function init() {
    sheet = document.getElementById('geointel-sheet');
    if (!sheet) return;
    var insightHost = document.getElementById('gi-panel-insight');
    if (insightHost) insightHost.addEventListener('toggle', function (event) {
      var details = event.target.closest('[data-gi-utility-summary]');
      if (details) bigUtilityInsightExpanded[details.getAttribute('data-gi-utility-summary')] = details.open;
    }, true);
    tabs = document.getElementById('gi-tabs');
    content = document.getElementById('gi-panels');
    tabs.addEventListener('change', function () {
      selectCategory(tabs.value);
    });
    content.addEventListener('click', function (event) {
      var gpsButton = event.target.closest('[data-gi-gps]');
      var copyCoordinates = event.target.closest('[data-gi-copy-coordinates]');
      var openCategory = event.target.closest('[data-gi-open]');
      var scrollTabs = event.target.closest('[data-gi-scroll-tabs]');
      var show = event.target.closest('[data-gi-boundary-show]');
      var download = event.target.closest('[data-gi-boundary-download]');
      var cctvToggle = event.target.closest('[data-gi-cctv-toggle]');
      var cctvOpen = event.target.closest('[data-gi-cctv-open]');
      var portSelect = event.target.closest('[data-gi-port-select]');
      var rtrwToggle = event.target.closest('[data-gi-rtrw-toggle]');
      var bigUtilityHighlight = event.target.closest('[data-gi-big-utility-highlight]');
      var nearbyPlaceHighlight = event.target.closest('[data-gi-place-highlight]');
      if (gpsButton) updateFromGps(gpsButton);
      else if (copyCoordinates) copyCurrentCoordinates(copyCoordinates);
      else if (openCategory) selectCategory(openCategory.getAttribute('data-gi-open'));
      else if (scrollTabs) tabs.focus({ preventScroll: true });
      else if (show) showSelectedBoundary();
      else if (download) exportSelectedBoundary(download);
      else if (cctvToggle) toggleNearbyCctvMarkers(cctvToggle);
      else if (portSelect) showNearbyPort(portSelect.getAttribute('data-gi-port-select'));
      else if (rtrwToggle) toggleRtrwPolygon(rtrwToggle);
      else if (bigUtilityHighlight) highlightBigUtilityFeature(bigUtilityHighlight.getAttribute('data-gi-big-utility-highlight'), bigUtilityHighlight);
      else if (nearbyPlaceHighlight) showNearbyPlace(nearbyPlaceHighlight.getAttribute('data-gi-place-highlight'));
      else if (cctvOpen) {
        var cctvApi = window.GeoWatchCCTV;
        var selectedCctv = nearbyCctv.find(function (item) { return String(item.id) === cctvOpen.getAttribute('data-gi-cctv-open'); });
        if (cctvApi && selectedCctv && typeof cctvApi.openItem === 'function') cctvApi.openItem(selectedCctv);
        else if (cctvApi && typeof cctvApi.open === 'function') cctvApi.open(cctvOpen.getAttribute('data-gi-cctv-open'));
      }
    });
    window.SheetDrag && window.SheetDrag.register('geointel', {
      el: sheet, openClass: 'geointel-open', minClass: 'geointel-minimized',
      bodyOpen: 'geointel-open', bodyMin: 'geointel-minimized',
      handle: '.geointel-handle', header: '.geointel-head',
      minButton: '.geointel-minimize', labelMin: 'Minimalkan', labelOpen: 'Perluas ringkasan lokasi',
      onClose: function () {
        requestId++;
        disasterLoadToken = 0;
        selectedPortCode = '';
        clearNearbyPortMarker();
        clearNearbyPlaceHighlight();
        clearBigUtilityHighlight();
        clearRtrwPolygon();
        if (window.GeoLokasi && typeof window.GeoLokasi.hapusPinMarker === 'function') {
          window.GeoLokasi.hapusPinMarker();
        }
      }
    });
    window.closeGeoIntelSheet = function () { if (window.SheetDrag) window.SheetDrag.close('geointel'); else sheet.classList.remove('geointel-open'); };
    window.minimizeGeoIntelSheet = function () { if (window.SheetDrag) window.SheetDrag.toggleMinimize('geointel'); };
    window.restoreGeoIntelSheet = function () { if (window.SheetDrag) window.SheetDrag.restore('geointel'); };
  }

  function copyCurrentCoordinates(button) {
    if (!current) return;
    var value = current.lat.toFixed(6) + ', ' + current.lng.toFixed(6);
    var status = button.querySelector('[data-gi-copy-status]');
    function copied() {
      button.classList.add('is-copied');
      button.setAttribute('aria-label', 'Koordinat tersalin');
      button.title = 'Koordinat tersalin';
      if (status) status.textContent = 'Tersalin';
      window.setTimeout(function () {
        button.classList.remove('is-copied');
        button.setAttribute('aria-label', 'Salin koordinat');
        button.title = 'Salin koordinat';
        if (status) status.textContent = '';
      }, 1800);
    }
    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(value).then(copied).catch(function () { fallbackCopy(value, copied); });
    } else fallbackCopy(value, copied);
  }

  function fallbackCopy(value, onSuccess) {
    var field = document.createElement('textarea');
    field.value = value;
    field.setAttribute('readonly', '');
    field.style.position = 'fixed';
    field.style.opacity = '0';
    document.body.appendChild(field);
    field.select();
    try { if (document.execCommand('copy')) onSuccess(); }
    finally { document.body.removeChild(field); }
  }

  function updateFromGps(button) {
    var status = content && content.querySelector('[data-gi-gps-status]');
    function report(message) { if (status) status.textContent = message; }
    if (!navigator.geolocation) {
      report('GPS tidak tersedia di browser ini.');
      return;
    }
    button.disabled = true;
    button.classList.add('is-loading');
    report('Mencari lokasi GPS…');
    navigator.geolocation.getCurrentPosition(function (position) {
      button.disabled = false;
      button.classList.remove('is-loading');
      var lat = position.coords.latitude;
      var lng = position.coords.longitude;
      /* GPS opens the insight sheet directly, so it must also place the
         same reusable map pin used by the coordinate checker. */
      if (window.GeoLokasi && typeof window.GeoLokasi.tampilkanMarker === 'function') {
        window.GeoLokasi.tampilkanMarker(lat, lng);
      }
      open(lat, lng);
    }, function (error) {
      button.disabled = false;
      button.classList.remove('is-loading');
      var message = error.code === 1 ? 'Izin lokasi ditolak. Aktifkan izin lokasi di browser.'
        : error.code === 2 ? 'Lokasi belum dapat ditentukan.'
        : 'Permintaan lokasi melewati batas waktu. Coba lagi.';
      report(message);
    }, { enableHighAccuracy: true, timeout: 15000, maximumAge: 60000 });
  }

  window.GeoIntel = {
    open: open,
    getRequestId: function () { return requestId; },
    getLocation: function () { return current ? { lat: current.lat, lng: current.lng } : null; },
    setInsight: setInsight,
    showRtrwFeatureInfo: function (features, layerName) {
      features = Array.isArray(features) ? features : [];
      if (!features.length) return;
      var first = features[0].properties || features[0].attributes || {};
      var key = Object.keys(first).find(function (name) { return /(rencana.*tata|zon|peruntuk|pola|fungsi|rtrw|nama|jenis|kawasan|system)/i.test(name) && first[name] != null; });
      var label = key ? String(first[key]) : features.length + ' fitur RTRW';
      var crsName = '';
      var geoJsonFeatures = features.map(function (feature) { return rtrwGeoJsonFeature(feature, crsName); }).filter(Boolean);
      setInsight('rtrw', label, 'Hasil GetFeatureInfo pada titik yang diklik', {
        features: features, geoJsonFeatures: geoJsonFeatures, layerName: layerName, value: label
      });
      if (geoJsonFeatures.length) showRtrwPolygon(geoJsonFeatures[0]);
    },
    clearRtrwSelection: clearRtrwPolygon,
    refreshRtrw: function () {
      var panel = document.getElementById('geointel-sheet');
      if (current && panel && panel.classList.contains('geointel-open')) return loadRtrw(current, requestId);
      return Promise.resolve();
    }
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true });
  else init();
})();
