/* Ringkasan tematik dari titik yang dipilih pengguna. */
(function () {
  'use strict';

  var categories = [
    { id: 'wilayah', label: 'Wilayah', sources: [] },
    { id: 'penduduk', label: 'Penduduk', sources: [] },
    { id: 'iklim', label: 'Iklim', sources: [] },
    { id: 'bencana', label: 'Bencana', sources: [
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
    { id: 'pertanian', label: 'Pertanian', sources: [
      { label: 'Balai Penyuluhan Pertanian', url: 'https://geoportal.pertanian.go.id/arcgis/rest/services/Hosted/BPP_Ind/FeatureServer/0/query' },
      { label: 'Lahan baku sawah 2023', url: 'https://sig02.pertanian.go.id/server/rest/services/Sawah/Sawah2023/MapServer/0/query' }
    ] },
    { id: 'geologi', label: 'Geologi', sources: [
      { label: 'Peta geologi BNPB', url: 'https://gis.bnpb.go.id/server/rest/services/thematic/PETA_GEOLOGI/MapServer/1/query' },
      { label: 'Kerentanan likuifaksi BIG', url: 'https://kspservices.big.go.id/satupeta/rest/services/PUBLIK/SUMBER_DAYA_ALAM_DAN_LINGKUNGAN/MapServer/43/query' }
    ] },
    { id: 'lingkungan', label: 'Lingkungan', sources: [
      { label: 'Penggunaan tanah BIG', url: 'https://kspservices.big.go.id/satupeta/rest/services/PUBLIK/SUMBER_DAYA_ALAM_DAN_LINGKUNGAN/MapServer/3/query' },
      { label: 'Lahan sawah dilindungi BIG', url: 'https://kspservices.big.go.id/satupeta/rest/services/PUBLIK/SUMBER_DAYA_ALAM_DAN_LINGKUNGAN/MapServer/59/query' }
    ] },
    { id: 'kehutanan', label: 'Kehutanan', sources: [
      { label: 'Kawasan hutan Simontana', url: 'https://simontana.kehutanan.go.id/arcgis/rest/services/simontana/kh/MapServer/0/query' },
      { label: 'Kawasan hutan ESDM', url: 'https://geoportal.esdm.go.id/gis1/rest/services/Kawasan_Hutan/MapServer/0/query' }
    ] }
  ];

  var sheet, tabs, content, requestId = 0, disasterLoadToken = 0;
  var current = null, addressRequest = Promise.resolve(null);
  var boundaryCache = Object.create(null), boundaryLayer = null, activeBoundaryKey = '';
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
    WILAYAH: 'Wilayah', fungsi: 'Fungsi', kawasan: 'Kawasan'
  };

  function esc(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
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

  function nearbyItems(source, payload, point) {
    var list = source.kind === 'bmkg'
      ? ((payload && payload.Infogempa && payload.Infogempa.gempa) || [])
      : (Array.isArray(payload) ? payload : (payload && payload.features) || []);
    if (!Array.isArray(list)) list = [list];
    var found = list.map(function (item) {
      var props = item.properties || item, coords = item.geometry && item.geometry.coordinates;
      var lat = coords ? Number(coords[1]) : Number(props.Latitude || props.latitude || props.lat);
      var lon = coords ? Number(coords[0]) : Number(props.Longitude || props.longitude || props.lon);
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

  function loadDisasterCategory(category, point, token) {
    Promise.all(category.sources.map(function (source) {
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
    host.innerHTML = '<p class="gi-loading">Memuat nama wilayah…</p>';
    var url = 'https://geocode.arcgis.com/arcgis/rest/services/World/GeocodeServer/reverseGeocode?f=json&featureTypes=&location='
      + encodeURIComponent(point.lng + ',' + point.lat);
    return withTimeout(url, 10000).then(function (data) {
      if (token !== requestId) return null;
      var a = data && data.address;
      if (a) current.address = a;
      if (!a) {
        host.innerHTML = '<article class="gi-result"><h3>Geocode wilayah</h3><p class="gi-muted">Tidak ada alamat wilayah untuk titik ini.</p><span class="gi-source">Sumber: ArcGIS World Geocoding Service</span></article>';
        return null;
      }
      var rows = [
        ['Alamat', a.Match_addr || a.LongLabel],
        ['Desa / kelurahan', a.Neighborhood || a.District],
        ['Kecamatan', a.City], ['Kabupaten / kota', a.Subregion], ['Provinsi', a.Region]
      ];
      host.innerHTML = '<article class="gi-result"><h3>Detail Wilayah</h3>' + rows.map(function (row) {
        return '<div class="gi-row"><span>' + esc(row[0]) + '</span><b>' + esc(row[1] || 'Tidak tersedia pada hasil geocode') + '</b></div>';
      }).join('') + '<span class="gi-source">Sumber: ArcGIS World Geocoding Service</span>'
        + '<div class="gi-boundary-tools"><label for="gi-boundary-level">Batas Wilayah</label>'
        + '<select id="gi-boundary-level" data-gi-boundary-level><option value="4">Desa / kelurahan</option><option value="3">Kecamatan</option><option value="2">Kabupaten / kota</option><option value="1">Provinsi</option></select>'
        + '<button type="button" data-gi-boundary-show aria-pressed="false">Tampilkan</button>'
        + '<button type="button" data-gi-boundary-download>Unduh SHP</button>'
        + '<span class="gi-source">Sumber polygon: BIG RBI</span><p data-gi-boundary-status aria-live="polite"></p></div></article>';
      return a;
    }).catch(function () {
      if (token === requestId) host.innerHTML = '<article class="gi-result"><h3>Geocode wilayah</h3><p class="gi-muted">Layanan geocode belum merespons.</p><span class="gi-source">Sumber: ArcGIS World Geocoding Service</span></article>';
      return null;
    });
  }

  function normalizePlace(value) {
    var normalized = String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .toLowerCase().replace(/^(kabupaten|kab\.?|kota administrasi|kota)\s+/i, '')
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
    var response = await withTimeout(boundaryQueryUrl(level, admin.kode), 20000);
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
      if (bounds.isValid()) map.fitBounds(bounds, { padding: [28, 28], maxZoom: 13 });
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
        var district = normalizePlace(address.City || address.District);
        var regency = normalizePlace(address.Subregion);
        var village = normalizePlace(address.Neighborhood);
        var districtRows = rows.filter(function (row) {
          return normalizePlace(row.p) === province
            && (!regency || normalizePlace(row.b) === regency)
            && district && normalizePlace(row.c) === district;
        });
        var exactVillage = districtRows.find(function (row) { return village && normalizePlace(row.d) === village; });
        var selected = exactVillage ? [exactVillage] : districtRows;
        if (!selected.length) {
          host.innerHTML = '<article class="gi-result"><h3>Data kependudukan</h3><p class="gi-muted">Data lokal tidak cocok pada tingkat desa/kelurahan maupun kecamatan untuk titik ini.</p></article>';
          return;
        }
        var sum = function (key) { return selected.reduce(function (total, row) { return total + (Number(row[key]) || 0); }, 0); };
        var total = sum('pp');
        var area = sum('lw');
        var unit = exactVillage || selected[0];
        var fields = [
          ['Desa / kelurahan', exactVillage ? exactVillage.d : 'Agregat ' + selected.length + ' desa/kelurahan'],
          ['Kecamatan', unit.c], ['Kabupaten / kota', unit.b], ['Provinsi', unit.p],
          ['Jumlah penduduk', total], ['Laki-laki', sum('pd')], ['Perempuan', sum('wn')],
          ['Kepala keluarga', sum('kk')], ['Kepadatan (jiwa/km\u00b2)', area ? Math.round(total / area) : null]
        ];
        var html = '<article class="gi-result"><h3>' + esc(exactVillage ? exactVillage.d : unit.c) + '</h3>';
        fields.forEach(function (row) {
          var value = row[1];
          if (typeof value === 'number') value = value.toLocaleString('id-ID');
          html += '<div class="gi-row"><span>' + esc(row[0]) + '</span><b>' + esc(value == null || value === '' ? 'Tidak tersedia' : value) + '</b></div>';
        });
        html += '<p class="gi-muted">' + (exactVillage ? 'Data tingkat desa/kelurahan.' : 'Desa tidak cocok; angka dijumlahkan sebagai agregat kecamatan.') + ' Dataset lokal Dukcapil, DKB 2024 Semester 1.</p><span class="gi-source">Sumber: dataset Dukcapil lokal</span></article>';
        host.innerHTML = html;
      });
    }).catch(function () {
      if (token === requestId) host.innerHTML = '<article class="gi-result"><h3>Data kependudukan</h3><p class="gi-muted">Dataset Dukcapil lokal belum dapat dicocokkan dengan hasil geocode titik ini.</p></article>';
    });
  }

  function loadClimate(point, token) {
    var host = document.getElementById('gi-panel-iklim');
    var url = 'https://api.open-meteo.com/v1/forecast?latitude=' + encodeURIComponent(point.lat)
      + '&longitude=' + encodeURIComponent(point.lng)
      + '&current=temperature_2m,relative_humidity_2m,precipitation,wind_speed_10m'
      + '&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max'
      + '&timezone=auto&forecast_days=1';
    host.innerHTML = '<p class="gi-loading">Memuat cuaca saat ini…</p>';
    withTimeout(url, 10000).then(function (data) {
      if (token !== requestId) return;
      var c = data.current || {}, d = data.daily || {};
      var rows = [
        ['Suhu saat ini', c.temperature_2m == null ? null : c.temperature_2m + ' ' + (data.current_units && data.current_units.temperature_2m || '°C')],
        ['Kelembapan', c.relative_humidity_2m == null ? null : c.relative_humidity_2m + '%'],
        ['Curah hujan', c.precipitation == null ? null : c.precipitation + ' mm'],
        ['Kecepatan angin', c.wind_speed_10m == null ? null : c.wind_speed_10m + ' km/jam'],
        ['Peluang hujan hari ini', d.precipitation_probability_max && d.precipitation_probability_max[0] != null ? d.precipitation_probability_max[0] + '%' : null]
      ];
      host.innerHTML = '<article class="gi-result"><h3>Kondisi cuaca</h3>' + rows.map(function (row) {
        return '<div class="gi-row"><span>' + esc(row[0]) + '</span><b>' + esc(row[1] == null ? 'Tidak tersedia' : row[1]) + '</b></div>';
      }).join('') + '<span class="gi-source">Sumber: Open-Meteo · prakiraan, bukan pengamatan stasiun</span></article>';
    }).catch(function () {
      if (token === requestId) host.innerHTML = '<p class="gi-muted">Data iklim belum dapat dimuat.</p>';
    });
  }

  function selectCategory(id) {
    tabs.querySelectorAll('[data-gi-tab]').forEach(function (button) {
      var active = button.getAttribute('data-gi-tab') === id;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-selected', active ? 'true' : 'false');
    });
    content.querySelectorAll('[data-gi-panel]').forEach(function (panel) {
      panel.hidden = panel.getAttribute('data-gi-panel') !== id;
    });
    if (id === 'bencana' && current && disasterLoadToken !== requestId) {
      disasterLoadToken = requestId;
      var category = categories.find(function (item) { return item.id === 'bencana'; });
      if (category) loadDisasterCategory(category, current, requestId);
    }
  }

  function open(lat, lng) {
    if (!Number.isFinite(Number(lat)) || !Number.isFinite(Number(lng))) return;
    if (boundaryLayer && map.hasLayer(boundaryLayer)) map.removeLayer(boundaryLayer);
    boundaryLayer = null;
    activeBoundaryKey = '';
    current = { lat: Number(lat), lng: Number(lng) };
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
      map.flyTo([current.lat, current.lng], Math.max(map.getZoom(), 13), { duration: 0.8 });
    }, 380);
    document.getElementById('gi-coordinates').textContent = current.lat.toFixed(6) + ', ' + current.lng.toFixed(6);
    addressRequest = loadRegion(current, token);
    categories.forEach(function (category) {
      var panel = document.getElementById('gi-panel-' + category.id);
      if (panel) panel.innerHTML = category.id === 'wilayah' || category.id === 'iklim' || category.id === 'penduduk'
        ? '<p class="gi-loading">Memuat data…</p>'
        : category.sources.map(function (source) { return '<article class="gi-result"><h3>' + esc(source.label) + '</h3><p class="gi-loading">Memuat data…</p></article>'; }).join('');
      if (category.id === 'wilayah') return;
      else if (category.id === 'penduduk') addressRequest.then(function (address) { if (token === requestId) loadPopulation(address || {}, token); });
      else if (category.id === 'iklim') loadClimate(current, token);
      else if (category.id === 'bencana') return;
      else loadArcGisCategory(category, current, token);
    });
    selectCategory('wilayah');
  }

  function init() {
    sheet = document.getElementById('geointel-sheet');
    if (!sheet) return;
    tabs = document.getElementById('gi-tabs');
    content = document.getElementById('gi-panels');
    tabs.addEventListener('click', function (event) {
      var button = event.target.closest('[data-gi-tab]');
      if (button) selectCategory(button.getAttribute('data-gi-tab'));
    });
    content.addEventListener('click', function (event) {
      var show = event.target.closest('[data-gi-boundary-show]');
      var download = event.target.closest('[data-gi-boundary-download]');
      if (show) showSelectedBoundary();
      else if (download) exportSelectedBoundary(download);
    });
    window.SheetDrag && window.SheetDrag.register('geointel', {
      el: sheet, openClass: 'geointel-open', minClass: 'geointel-minimized',
      bodyOpen: 'geointel-open', bodyMin: 'geointel-minimized',
      handle: '.geointel-handle', header: '.geointel-head',
      minButton: '.geointel-minimize', labelMin: 'Minimalkan', labelOpen: 'Perluas ringkasan lokasi',
      onClose: function () {
        requestId++;
        disasterLoadToken = 0;
        if (window.GeoLokasi && typeof window.GeoLokasi.hapusPinMarker === 'function') {
          window.GeoLokasi.hapusPinMarker();
        }
      }
    });
    window.closeGeoIntelSheet = function () { if (window.SheetDrag) window.SheetDrag.close('geointel'); else sheet.classList.remove('geointel-open'); };
    window.minimizeGeoIntelSheet = function () { if (window.SheetDrag) window.SheetDrag.toggleMinimize('geointel'); };
    window.restoreGeoIntelSheet = function () { if (window.SheetDrag) window.SheetDrag.restore('geointel'); };
  }

  window.GeoIntel = { open: open };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true });
  else init();
})();
