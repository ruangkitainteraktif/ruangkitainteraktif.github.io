/* ═══════════════════════════════════════════════════════
   Attribute Table — Dynamic feature attribute viewer
   ═══════════════════════════════════════════════════════ */
(function () {
  'use strict';

  var PAGE_SIZE = 100;
  var ARC_PROXY_PREFIX = 'https://kta-cors-proxy.ms-ruang-imajinasi.workers.dev/?url=';
  var _currentLayer = null;
  var _currentFeatures = [];
  var _currentPage = 1;
  var _searchQuery = '';
  var _sortField = '';
  var _sortDirection = 1;
  var _highlightMarker = null;
  var _highlightMarkerTimer = null;
  var _highlightedFeatureLayer = null;
  var _highlightedFeatureStyle = null;
  var _highlightedFeatureTemporary = false;
  var _wmsClickHandler = null;
  var _wmsQueryLatLng = null;
  var _attrTableOpen = false;
  var _attrTableMinimized = false;
  var _pickerLayerId = null;
  var _loadToken = 0;

  function pickerLayerActive(id) {
    var on = false;
    var el = document.getElementById(id);
    if (el && el.type === 'checkbox' && el.checked) on = true;
    var catCb = document.querySelector('.lc-item input[data-layer-id="' + id + '"]');
    if (catCb && catCb.checked) on = true;
    return on;
  }

  function setPickerLayerActive(id, on) {
    if (!id || pickerLayerActive(id) === on) return;
    if (typeof window.buildLayerCatalogIfNeeded === 'function') window.buildLayerCatalogIfNeeded();
    var catCb = document.querySelector('.lc-item input[data-layer-id="' + id + '"]');
    if (catCb) {
      if (catCb.checked !== on) {
        catCb.checked = on;
        catCb.dispatchEvent(new Event('change', { bubbles: true }));
      }
      return;
    }
    var sideCb = document.getElementById(id);
    if (sideCb && sideCb.type === 'checkbox') {
      if (sideCb.checked !== on) {
        sideCb.checked = on;
        sideCb.dispatchEvent(new Event('change', { bubbles: true }));
      }
    }
  }

  function releasePickerLayer() {
    var id = _pickerLayerId;
    _pickerLayerId = null;
    if (id && pickerLayerActive(id)) setPickerLayerActive(id, false);
  }

  /* ── Layer Registry ── */
  var DSS_QUERY_BASE = 'https://simontana.kehutanan.go.id/arcgis/rest/services/dss/';
  function waitForVectorFeatures(getter) {
    return new Promise(function (resolve) {
      var deadline = Date.now() + 15000;
      function check() {
        var data = getter();
        if ((Array.isArray(data) && data.length) || Date.now() >= deadline) {
          resolve(Array.isArray(data) ? data : []);
          return;
        }
        setTimeout(check, 250);
      }
      check();
    });
  }

  function dssTableConfig(name, service, layer, props) {
    return {
      name: name,
      type: 'arcgis',
      sourceType: 'dss',
      url: DSS_QUERY_BASE + service + '/MapServer/' + layer + '/query',
      outFields: ['*'],
      props: props
    };
  }

  var ATTR_LAYER_REGISTRY = {
    'isee-soil-boundaries': {
      name: 'Batas Administrasi Global (ISee)',
      type: 'arcgis',
      url: 'https://mapsweb.lib.purdue.edu/arcgis/rest/services/Isee/WLD_Admin_Boundaries/MapServer/3/query',
      outFields: ['name', 'featurecla', 'adm0_left', 'adm0_right', 'type', 'scalerank'],
      props: ['name', 'featurecla', 'adm0_left', 'adm0_right', 'type', 'scalerank']
    },
    toggleJenisTanahJateng: {
      name: 'Jenis Tanah Jawa Tengah',
      type: 'geojson',
      getLayer: function () { return window.getJenisTanahJatengLayer ? window.getJenisTanahJatengLayer() : null; },
      props: ['MACAM_TANA', 'BAHAN_INDU', 'FISIOGRAFI', 'TANAH_ID', 'ID']
    },
    toggleGeologiArcGISOnline: {
      name: 'Peta Geologi Yogyakarta',
      type: 'geojson',
      getLayer: function () { return window.getGeologiArcGISOnlineLayer ? window.getGeologiArcGISOnlineLayer() : null; },
      props: function () { return window.getGeologiArcGISOnlineFields ? window.getGeologiArcGISOnlineFields() : []; }
    },
    toggleSignificantMarkers: {
      name: '15 Gempa M 5.0+ (BMKG)',
      type: 'vector',
      getFeatures: function () { return earthquakeSignificantData || []; },
      getFeaturesAsync: function () {
        return window.ensureEarthquakeData().then(function (data) { return data.significant || []; });
      },
      props: ['Tanggal', 'Jam', 'Magnitude', 'Kedalaman', 'Wilayah', 'Potensi', 'Dirasakan', 'Coordinates'],
      getLatLng: function (item) {
        var c = (item.Coordinates || '').split(',');
        return [parseFloat(c[0]), parseFloat(c[1])];
      }
    },
    toggleFeltMarkers: {
      name: '15 Gempa Dirasakan (BMKG)',
      type: 'vector',
      getFeatures: function () { return earthquakeFeltData || []; },
      getFeaturesAsync: function () {
        return window.ensureEarthquakeData().then(function (data) { return data.felt || []; });
      },
      props: ['Tanggal', 'Jam', 'Magnitude', 'Kedalaman', 'Wilayah', 'Potensi', 'Dirasakan', 'Coordinates'],
      getLatLng: function (item) {
        var c = (item.Coordinates || '').split(',');
        return [parseFloat(c[0]), parseFloat(c[1])];
      }
    },
    toggleLatestEarthquake: {
      name: 'Gempa Terbaru (BMKG)',
      type: 'vector',
      getFeatures: function () { return earthquakeLatestData ? [earthquakeLatestData] : []; },
      props: ['Tanggal', 'Jam', 'Magnitude', 'Kedalaman', 'Wilayah', 'Potensi', 'Dirasakan', 'Shakemap', 'Coordinates'],
      getLatLng: function (item) {
        var c = (item.Coordinates || '').split(',');
        return [parseFloat(c[0]), parseFloat(c[1])];
      }
    },
    toggleTollRoad: {
      name: 'Jalan Tol Pulau Jawa',
      type: 'geojson',
      getLayer: function () { return typeof tollRoadLayer !== 'undefined' ? tollRoadLayer : null; },
      props: ['NAMA', 'STATUS', 'REMARK'],
      getLatLng: function (f) {
        if (f.geometry && f.geometry.coordinates) {
          var c = f.geometry.coordinates;
          if (f.geometry.type === 'LineString' && c.length) return [c[0][1], c[0][0]];
          if (f.geometry.type === 'MultiLineString' && c.length && c[0].length) return [c[0][0][1], c[0][0][0]];
        }
        return null;
      }
    },
    toggleNonTollRoad: {
      name: 'Jalan Non Tol (BIG)',
      type: 'geojson',
      getLayer: function () { return typeof nonTollRoadLayer !== 'undefined' ? nonTollRoadLayer : null; },
      props: ['NAMA', 'REMARK', 'STATUS'],
      getLatLng: function (f) {
        if (f.geometry && f.geometry.coordinates) {
          var c = f.geometry.coordinates;
          if (f.geometry.type === 'LineString' && c.length) return [c[0][1], c[0][0]];
          if (f.geometry.type === 'MultiLineString' && c.length && c[0].length) return [c[0][0][1], c[0][0][0]];
        }
        return null;
      }
    },
    toggleNationalRoad: {
      name: 'Jalan Nasional',
      type: 'geojson',
      getLayer: function () { return typeof nationalRoadLayer !== 'undefined' ? nationalRoadLayer : null; },
      props: ['NAMA', 'REMARK'],
      getLatLng: function (f) {
        if (f.geometry && f.geometry.coordinates) {
          var c = f.geometry.coordinates;
          if (f.geometry.type === 'LineString' && c.length) return [c[0][1], c[0][0]];
          if (f.geometry.type === 'MultiLineString' && c.length && c[0].length) return [c[0][0][1], c[0][0][0]];
        }
        return null;
      }
    },
    toggleVolcanoLayer: {
      name: 'Gunung Api Indonesia (PVMBG)',
      type: 'cluster',
      getLayer: function () { return window.volcanoClusterGroup || null; },
      props: ['ga_nama_gapi', 'ga_status', 'ga_kab_gapi', 'ga_prov_gapi', 'ga_elev_gapi', 'ga_koter_gapi'],
      getLatLng: function (m) {
        var ll = m.getLatLng();
        return [ll.lat, ll.lng];
      }
    },
    toggleSebaranPasar: {
      name: 'Sebaran Pasar Indonesia',
      type: 'cluster',
      getLayer: function () { return window.sebaranPasarLayer || null; },
      props: ['NAMA_PASAR', 'JENIS_PASAR', 'NAMA_KOTA', 'NAMA_PROP'],
      getLatLng: function (m) {
        var ll = m.getLatLng();
        return [ll.lat, ll.lng];
      }
    },
    toggleSppgLayer: {
      name: 'SPPG Indonesia',
      type: 'cluster',
      getLayer: function () { return window.sppgLayer || null; },
      props: ['name', 'category', 'desc'],
      getLatLng: function (m) {
        var ll = m.getLatLng();
        return [ll.lat, ll.lng];
      }
    },
    toggleSppgDistrictLayer: {
      name: 'SPPG per Kabupaten/Kota',
      type: 'vector',
      getFeatures: function () { return typeof window.getSppgDistrictData === 'function' ? window.getSppgDistrictData() : []; },
      getFeaturesAsync: function () { return waitForVectorFeatures(function () { return window.getSppgDistrictData ? window.getSppgDistrictData() : []; }); },
      props: ['id', 'name', 'province', 'district', 'subDistrict', 'village'],
      getLatLng: function (item) {
        var lat = parseFloat(item.latitude);
        var lng = parseFloat(item.longitude);
        if (isFinite(lat) && isFinite(lng)) return [lat, lng];
        return null;
      }
    },
    toggleConcessionsLayer: {
      name: 'Konsesi (GFW)',
      type: 'geojson',
      getLayer: function () { return typeof concessionsHighlightLayer !== 'undefined' ? concessionsHighlightLayer : null; },
      props: ['concession_name', 'company', 'area_type', 'permit_type'],
      getLatLng: function (f) {
        if (f.geometry && f.geometry.coordinates) {
          var c = f.geometry.coordinates;
          if (f.geometry.type === 'Polygon' && c.length && c[0].length) return [c[0][0][1], c[0][0][0]];
          if (f.geometry.type === 'MultiPolygon' && c.length && c[0].length && c[0][0].length) return [c[0][0][0][1], c[0][0][0][0]];
        }
        return null;
      }
    },
    toggleKatalogGempa: {
      name: 'Katalog Gempa BMKG',
      type: 'cluster',
      getLayer: function () { return window.katalogGempaLayer || null; },
      props: ['date', 'mag', 'depth', 'lokasi', 'pusat', 'tsunami', 'dirasakan'],
      getLatLng: function (m) {
        var ll = m.getLatLng();
        return [ll.lat, ll.lng];
      }
    },
    toggleHistoryGempa: {
      name: 'Riwayat Gempa BMKG',
      type: 'cluster',
      getLayer: function () { return window.historyGempaLayer || null; },
      props: ['time', 'mag', 'depth', 'place', 'id', 'status'],
      getLatLng: function (m) {
        var ll = m.getLatLng();
        return [ll.lat, ll.lng];
      }
    },
    toggleHistoricalQuakes: {
      name: 'Katalog Gempa Global (USGS)',
      type: 'cluster',
      getLayer: function () { return window.historicalQuakesLayerObj || null; },
      props: ['mag', 'place', 'depth', 'time', 'alert', 'tsunami', 'status', 'id'],
      getLatLng: function (m) {
        var ll = m.getLatLng();
        return [ll.lat, ll.lng];
      }
    },
    toggleViirsHotspots: {
      name: 'Hotspot VIIRS (Global)',
      type: 'cluster',
      getLayer: function () { return window.viirsHotspotsLayerObj || null; },
      props: ['OBJECTID', 'confidence', 'frp', 'satellite', 'acq_time', 'hours_old', 'daynight', 'bright_ti4'],
      getLatLng: function (m) {
        var ll = m.getLatLng();
        return [ll.lat, ll.lng];
      }
    },
    toggleModisHotspots48: {
      name: 'Hotspot MODIS (48 Jam)',
      type: 'cluster',
      getLayer: function () { return window.modisHotspots48LayerObj || null; },
      props: ['OBJECTID', 'CONFIDENCE', 'FRP', 'SATELLITE', 'ACQ_DATE', 'HOURS_OLD', 'DAYNIGHT', 'BRIGHTNESS'],
      getLatLng: function (m) {
        var ll = m.getLatLng();
        return [ll.lat, ll.lng];
      }
    },
    toggleModisHotspots7d: {
      name: 'Hotspot MODIS (7 Hari)',
      type: 'cluster',
      getLayer: function () { return window.modisHotspots7dLayerObj || null; },
      props: ['OBJECTID', 'CONFIDENCE', 'FRP', 'SATELLITE', 'ACQ_DATE', 'HOURS_OLD', 'DAYNIGHT', 'BRIGHTNESS'],
      getLatLng: function (m) {
        var ll = m.getLatLng();
        return [ll.lat, ll.lng];
      }
    },
    toggleOpenaqPm25: {
      name: 'PM2.5 (OpenAQ)',
      type: 'cluster',
      getLayer: function () { return window.openaqPm25LayerObj || null; },
      props: ['OBJECTID', 'location', 'city', 'country_name', 'value', 'unit', 'lastUpdated', 'owner_name'],
      getLatLng: function (m) {
        var ll = m.getLatLng();
        return [ll.lat, ll.lng];
      }
    },
    toggleOpenaqPm10: {
      name: 'PM10 (OpenAQ)',
      type: 'cluster',
      getLayer: function () { return window.openaqPm10LayerObj || null; },
      props: ['OBJECTID', 'location', 'city', 'country_name', 'value', 'unit', 'lastUpdated', 'owner_name'],
      getLatLng: function (m) {
        var ll = m.getLatLng();
        return [ll.lat, ll.lng];
      }
    },
    toggleOpenaqPm1: {
      name: 'PM1 (OpenAQ)',
      type: 'cluster',
      getLayer: function () { return window.openaqPm1LayerObj || null; },
      props: ['OBJECTID', 'location', 'city', 'country_name', 'value', 'unit', 'lastUpdated', 'owner_name'],
      getLatLng: function (m) {
        var ll = m.getLatLng();
        return [ll.lat, ll.lng];
      }
    },
    toggleSpi1m: {
      name: 'SPI 1 Bulan',
      type: 'geojson',
      getLayer: function () { return window.spi1mLayerObj || null; },
      props: ['OBJECTID', 'gridcode', 'Rec_Date']
    },
    toggleSpi3m: {
      name: 'SPI 3 Bulan',
      type: 'geojson',
      getLayer: function () { return window.spi3mLayerObj || null; },
      props: ['OBJECTID', 'gridcode', 'Rec_Date']
    },
    toggleSpi6m: {
      name: 'SPI 6 Bulan',
      type: 'geojson',
      getLayer: function () { return window.spi6mLayerObj || null; },
      props: ['OBJECTID', 'gridcode', 'Rec_Date']
    },
    toggleSpi9m: {
      name: 'SPI 9 Bulan',
      type: 'geojson',
      getLayer: function () { return window.spi9mLayerObj || null; },
      props: ['OBJECTID', 'gridcode', 'Rec_Date']
    },
    toggleSpi12m: {
      name: 'SPI 12 Bulan',
      type: 'geojson',
      getLayer: function () { return window.spi12mLayerObj || null; },
      props: ['OBJECTID', 'gridcode', 'Rec_Date']
    },
    toggleSpei1m: {
      name: 'SPEI 1 Bulan',
      type: 'geojson',
      getLayer: function () { return window.spei1mLayerObj || null; },
      props: ['OBJECTID', 'gridcode', 'Rec_Date']
    },
    toggleSpei3m: {
      name: 'SPEI 3 Bulan',
      type: 'geojson',
      getLayer: function () { return window.spei3mLayerObj || null; },
      props: ['OBJECTID', 'gridcode', 'Rec_Date']
    },
    toggleSpei6m: {
      name: 'SPEI 6 Bulan',
      type: 'geojson',
      getLayer: function () { return window.spei6mLayerObj || null; },
      props: ['OBJECTID', 'gridcode', 'Rec_Date']
    },
    toggleSpei9m: {
      name: 'SPEI 9 Bulan',
      type: 'geojson',
      getLayer: function () { return window.spei9mLayerObj || null; },
      props: ['OBJECTID', 'gridcode', 'Rec_Date']
    },
    toggleSpei12m: {
      name: 'SPEI 12 Bulan',
      type: 'geojson',
      getLayer: function () { return window.spei12mLayerObj || null; },
      props: ['OBJECTID', 'gridcode', 'Rec_Date']
    },
    toggleSensorSeismic: {
      name: 'Sensor Seismic BMKG',
      type: 'cluster',
      getLayer: function () { return window.sensorSeismicLayer || null; },
      props: ['id', 'stakeholder', 'uptbmkg'],
      getLatLng: function (m) {
        var ll = m.getLatLng();
        return [ll.lat, ll.lng];
      }
    },
    toggleSensorGlobal: {
      name: 'Sensor Global (GEOFON)',
      type: 'cluster',
      getLayer: function () { return window.sensorGlobalLayer || null; },
      props: ['id', 'description', 'net', 'sta'],
      getLatLng: function (m) {
        var ll = m.getLatLng();
        return [ll.lat, ll.lng];
      }
    },
    toggleCuacaPelabuhanLayer: {
      name: 'Cuaca Pelabuhan (BMKG)',
      type: 'vector',
      getFeatures: function () { return window._cuacaPelabuhanData || []; },
      getFeaturesAsync: function () {
        return Promise.resolve(window._cuacaPelabuhanPromise).then(function () {
          return window._cuacaPelabuhanData || [];
        });
      },
      props: ['name', 'code', 'weather', 'weather_desc', 'wave_cat', 'wave_desc', 'wind_from', 'wind_to', 'wind_speed_min', 'wind_speed_max', 'current_from', 'current_to', 'current_speed_min', 'current_speed_max', 'visibility', 'temp_min', 'temp_max', 'rh_min', 'rh_max', 'warning_desc', 'valid_from', 'valid_to'],
      getLatLng: function (item) {
        if (item.latitude && item.longitude) return [parseFloat(item.latitude), parseFloat(item.longitude)];
        if (item.lat && item.lon) return [parseFloat(item.lat), parseFloat(item.lon)];
        if (item.lat && item.lng) return [parseFloat(item.lat), parseFloat(item.lng)];
        return null;
      }
    },
    toggleCuacaPerairanLayer: {
      name: 'Cuaca Perairan (BMKG)',
      type: 'vector',
      getFeaturesAsync: function () {
        return Promise.resolve(window._cuacaPerairanPromise).then(function () {
          var data = window._cuacaPerairanData;
          return data && data.geojson && data.geojson.features
            ? data.geojson.features.map(function (feature) {
              var item = Object.assign({}, feature.properties || {});
              item.geometry = feature.geometry;
              return item;
            })
            : [];
        });
      },
      getLayer: function () { return window._cuacaPerairanGroup || null; },
      props: ['name', 'ID_MAR', 'WP_IMM', 'WilPel', 'weather', 'weather_desc', 'wave_cat', 'wave_desc', 'wind_from', 'wind_to', 'wind_speed_min', 'wind_speed_max', 'warning_desc', 'valid_from', 'valid_to'],
      getLatLng: function (f) {
        if (f.geometry && f.geometry.coordinates) {
          var c = f.geometry.coordinates;
          if (f.geometry.type === 'Polygon' && c.length && c[0].length) return [c[0][0][1], c[0][0][0]];
          if (f.geometry.type === 'MultiPolygon' && c.length && c[0].length && c[0][0].length) return [c[0][0][0][1], c[0][0][0][0]];
        }
        return null;
      }
    },
    toggleSekolahLayer: {
      name: 'Sekolah Indonesia (BNPB)',
      type: 'featureLayer',
      getLayer: function () { return window.sekolahLayerObj || null; },
      props: ['nama', 'infrastruk', 'kabkot', 'provinsi', 'kecamatan', 'desa'],
      getLatLng: function (m) {
        var ll = m.getLatLng ? m.getLatLng() : null;
        return ll ? [ll.lat, ll.lng] : null;
      }
    },
    togglePetaGeologi: {
      name: 'Peta Geologi (BIG)',
      type: 'featureLayer',
      getLayer: function () { return window.petaGeologiLayerObj || null; },
      props: ['namobj', 'umurobj', 'remark'],
      getLatLng: function (m) {
        var ll = m.getLatLng ? m.getLatLng() : null;
        return ll ? [ll.lat, ll.lng] : null;
      }
    },
    toggleGeostruktur: {
      name: 'Geologi Geostruktur (BIG)',
      type: 'featureLayer',
      getLayer: function () { return window.geostrukturLayerObj || null; },
      props: ['namaobj', 'klsstr', 'remark'],
      getLatLng: function (m) {
        var ll = m.getLatLng ? m.getLatLng() : null;
        return ll ? [ll.lat, ll.lng] : null;
      }
    },
    toggleKrbGunungApi: {
      name: 'KRB Gunung Api (BIG)',
      type: 'featureLayer',
      getLayer: function () { return window.krbGunungApiLayerObj || null; },
      props: ['namobj', 'clapi', 'eru', 'indga', 'lav', 'matga', 'vei', 'remark'],
      getLatLng: function (m) {
        var ll = m.getLatLng ? m.getLatLng() : null;
        return ll ? [ll.lat, ll.lng] : null;
      }
    },
    toggleKrbTitik: {
      name: 'Gas Vulkanik Gunung Api (BIG)',
      type: 'featureLayer',
      getLayer: function () { return window.krbTitikLayerObj || null; },
      props: ['namobj', 'indga', 'gasvul', 'eru', 'lav', 'matga', 'remark'],
      getLatLng: function (m) {
        var ll = m.getLatLng ? m.getLatLng() : null;
        return ll ? [ll.lat, ll.lng] : null;
      }
    },
    toggleKarst: {
      name: 'Kawasan Bentang Alam Karst (BIG)',
      type: 'featureLayer',
      getLayer: function () { return window.karstLayerObj || null; },
      props: ['namobj', 'skkbak', 'datstr', 'klskbak', 'remark'],
      getLatLng: function (m) {
        var ll = m.getLatLng ? m.getLatLng() : null;
        return ll ? [ll.lat, ll.lng] : null;
      }
    },
    toggleLikuifaksi: {
      name: 'Kerentanan Likuifaksi (BIG)',
      type: 'featureLayer',
      getLayer: function () { return window.likuifaksiLayerObj || null; },
      props: ['namobj', 'kerentanan', 'keterangan'],
      getLatLng: function (m) {
        var ll = m.getLatLng ? m.getLatLng() : null;
        return ll ? [ll.lat, ll.lng] : null;
      }
    },
    togglePatahanAktif: {
      name: 'Patahan Aktif 1:50K (BIG)',
      type: 'featureLayer',
      getLayer: function () { return window.patahanAktifLayerObj || null; },
      props: ['namobj', 'jenispthn', 'pjgpthn', 'lokasi', 'geologi', 'sjrhgempa', 'remark'],
      getLatLng: function (m) {
        var ll = m.getLatLng ? m.getLatLng() : null;
        return ll ? [ll.lat, ll.lng] : null;
      }
    },
    toggleGambutLayer: {
      name: 'Lahan Gambut (SIMONTANA)',
      type: 'featureLayer',
      getLayer: function () { return window.gambutLayerObj || null; },
      props: ['lg_50', 'l', 'lpdc', 'lcyll'],
      getLatLng: function (m) {
        var ll = m.getLatLng ? m.getLatLng() : null;
        return ll ? [ll.lat, ll.lng] : null;
      }
    },
    toggleKhLayer: {
      name: 'Kawasan Hutan (Kemenhut)',
      type: 'featureLayer',
      getLayer: function () { return window.khLayerObj || null; },
      props: ['namobj', 'wadmkk', 'wadmpr', 'fungsikws', 'noskpnjk', 'lskpnjk', 'keterangan'],
      getLatLng: function (m) {
        var ll = m.getLatLng ? m.getLatLng() : null;
        return ll ? [ll.lat, ll.lng] : null;
      }
    },
    togglePippibLayer: {
      name: 'PIPPIB 2023 Periode I',
      type: 'featureLayer',
      getLayer: function () { return window.pippibLayerObj || null; },
      props: ['namaobj', 'remark', 'pippib23_1'],
      getLatLng: function (m) {
        var ll = m.getLatLng ? m.getLatLng() : null;
        return ll ? [ll.lat, ll.lng] : null;
      }
    },
    toggleKawasanHutanLayer: {
      name: 'Kawasan Hutan (ESDM)',
      type: 'featureLayer',
      getLayer: function () { return window.kawasanHutanLayerObj || null; },
      props: ['namobj', 'deskripsi', 'noskkws', 'lskkws'],
      getLatLng: function (m) {
        var ll = m.getLatLng ? m.getLatLng() : null;
        return ll ? [ll.lat, ll.lng] : null;
      }
    },
    /* Gempa NTT attribute table entry removed */
    toggleSawahDilindungi: {
      name: 'Sawah Dilindungi (BIG)',
      type: 'featureLayer',
      getLayer: function () { return window.sawahDilindungiLayerObj || null; },
      props: ['lsd', 'wadmpr', 'wadmkk', 'luasha', 'remark'],
      getLatLng: function (m) {
        var ll = m.getLatLng ? m.getLatLng() : null;
        return ll ? [ll.lat, ll.lng] : null;
      }
    },
    toggleSawahNasional50k: {
      name: 'Sawah Nasional (Kementan LBS 2019)',
      type: 'featureLayer',
      getLayer: function () { return window.sawahNasionalLayerObj || null; },
      props: [],
      getLatLng: function (m) {
        var ll = m.getLatLng ? m.getLatLng() : null;
        return ll ? [ll.lat, ll.lng] : null;
      }
    },
    toggleSawitNasionalLayer: dssTableConfig('Sawit Nasional', 'sawit_nasional', 0, ['namaobj', 'remark', 'pippib23_1']),
    toggleSawitPerkebunanLayer: dssTableConfig('Sawit dan Perkebunan', 'sawit_dan_perkebunan', 0, ['namaobj', 'remark']),
    toggleRehabDasLayer: dssTableConfig('Rehab DAS', 'REHAB_DAS', 0, ['namaobj', 'remark']),
    togglePerkebunanPl24Layer: dssTableConfig('Perkebunan PL24', 'perkebunan_pl24', 0, ['namaobj', 'remark']),
    toggleRktnSumateraLayer: dssTableConfig('RKTN Sumatera', 'rktn', 0, ['namaobj', 'remark']),
    toggleRktnSulawesiLayer: dssTableConfig('RKTN Sulawesi', 'rktn', 1, ['namaobj', 'remark']),
    toggleRktnPapuaLayer: dssTableConfig('RKTN Papua', 'rktn', 2, ['namaobj', 'remark']),
    toggleRktnMalukuLayer: dssTableConfig('RKTN Maluku', 'rktn', 3, ['namaobj', 'remark']),
    toggleRktnKalimantanLayer: dssTableConfig('RKTN Kalimantan', 'rktn', 4, ['namaobj', 'remark']),
    toggleRktnJawaLayer: dssTableConfig('RKTN Jawa', 'rktn', 5, ['namaobj', 'remark']),
    toggleRktnBaliNtLayer: dssTableConfig('RKTN Bali & NT', 'rktn', 6, ['namaobj', 'remark']),
    /* TransJakarta.

       Kuncinya toggleTransjakarta, satu-satunya id yang ada di Layer
       Catalog. Dua id lama (toggleTransjakartaJalur dan
       toggleTransjakartaHalte) dihapus bersama checkbox-nya di
       katalog, jadi entri dengan kunci itu tidak akan pernah
       dipanggil -- hanya jadi kode mati.

       Sheet menampilkan ringkasan satu baris per nama rute. Tabel
       atribut menyimpan satu baris per geometri arah agar bentuk dan
       panjang masing-masing ruas tetap bisa ditelusuri. */
    toggleTransjakarta: {
      name: 'Koridor Transportasi Umum — TransJakarta Network (2026)',
      type: 'arcgis',
      url: 'https://services8.arcgis.com/mpSDBlkEzjS62WgX/ArcGIS/rest/services/TransJakarta_Network/FeatureServer/1/query',
      outFields: ['route_short_name', 'route_long_name', 'route_desc', 'route_type_text', 'route_color', 'Shape__Length'],
      props: ['route_short_name', 'route_long_name', 'route_desc', 'route_type_text', 'route_color', 'Shape__Length']
    },
    toggleJalurEvakuasi: {
      name: 'Jalur Evakuasi (BNPB)',
      type: 'arcgis',
      url: 'https://gis.bnpb.go.id/server/rest/services/inarisk/Jalur_evakuasi/MapServer/0/query',
      outFields: ['NAMA', 'JNS_JLN', 'KLNJTN', 'LEBAR', 'KET'],
      props: ['NAMA', 'JNS_JLN', 'KLNJTN', 'LEBAR', 'KET']
    },
    toggleFaultLayerNew: {
      name: 'Patahan Indonesia Baru (PUSGEN 2024)',
      type: 'arcgis',
      url: 'https://gis.bnpb.go.id/server/rest/services/inarisk/Faults_new/MapServer/1/query',
      outFields: ['Name', 'Segment', 'Type', 'Mmax', 'Sliprate_m', 'Length_km', 'Region', 'LCLASSSTR'],
      props: ['Name', 'Segment', 'Type', 'Mmax', 'Sliprate_m', 'Length_km', 'Region', 'LCLASSSTR']
    },
    toggleGeologiBNPB: {
      name: 'Peta Geologi (BNPB)',
      type: 'arcgis',
      url: 'https://gis.bnpb.go.id/server/rest/services/thematic/PETA_GEOLOGI/MapServer/1/query',
      outFields: ['*'],
      props: ['UMUROBJ']
    },
    'arcgis-sawah-2023': {
      name: 'LBS 2023 (Kementan)',
      type: 'arcgis',
      url: 'https://sig02.pertanian.go.id/server/rest/services/Sawah/Sawah2023/MapServer/0/query',
      outFields: ['*'],
      props: []
    },
    'arcgis-sawah-2019': {
      name: 'LBS 2019 (Kementan)',
      type: 'arcgis',
      url: 'https://sig02.pertanian.go.id/server/rest/services/Sawah/LBS2019/MapServer/23/query',
      outFields: ['*'],
      props: []
    },
    'arcgis-kawasan-padi': {
      name: 'Kawasan Padi (Kementan)',
      type: 'arcgis',
      url: 'https://sig02.pertanian.go.id/server/rest/services/Kawasan/Peta_Kawasan_Padi/MapServer/0/query',
      outFields: ['*'],
      props: []
    },
    'arcgis-kawasan-jagung': {
      name: 'Kawasan Jagung (Kementan)',
      type: 'arcgis',
      url: 'https://sig02.pertanian.go.id/server/rest/services/Kawasan/Peta_Kawasan_Jagung/MapServer/0/query',
      outFields: ['*'],
      props: []
    },
     'arcgis-kawasan-kedelai': {
      name: 'Kawasan Kedelai (Kementan)',
      type: 'arcgis',
      url: 'https://sig02.pertanian.go.id/server/rest/services/Kawasan/Peta_Kawasan_Kedelai/MapServer/0/query',
      outFields: ['*'],
      props: []
    },
    'arcgis-sumber-air-bendung': {
      name: 'Bendung (Kementerian PU)', type: 'arcgis',
      url: 'https://sig02.pertanian.go.id/server/rest/services/simotandi/Sumber_Air_KemenPU/MapServer/0/query',
      outFields: ['*'], props: []
    },
    'arcgis-sumber-air-bendungan-operasional': {
      name: 'Bendungan Operasional (Kementerian PU)', type: 'arcgis',
      url: 'https://sig02.pertanian.go.id/server/rest/services/simotandi/Sumber_Air_KemenPU/MapServer/1/query',
      outFields: ['*'], props: []
    },
    'arcgis-sumber-air-danau': {
      name: 'Danau (Kementerian PU)', type: 'arcgis',
      url: 'https://sig02.pertanian.go.id/server/rest/services/simotandi/Sumber_Air_KemenPU/MapServer/2/query',
      outFields: ['*'], props: []
    },
    'arcgis-sumber-air-embung': {
      name: 'Embung (Kementerian PU)', type: 'arcgis',
      url: 'https://sig02.pertanian.go.id/server/rest/services/simotandi/Sumber_Air_KemenPU/MapServer/3/query',
      outFields: ['*'], props: []
    },
    'arcgis-sumber-air-mata-air': {
      name: 'Mata Air (Kementerian PU)', type: 'arcgis',
      url: 'https://sig02.pertanian.go.id/server/rest/services/simotandi/Sumber_Air_KemenPU/MapServer/4/query',
      outFields: ['*'], props: []
    },
    'arcgis-sumber-air-situ': {
      name: 'Situ (Kementerian PU)', type: 'arcgis',
      url: 'https://sig02.pertanian.go.id/server/rest/services/simotandi/Sumber_Air_KemenPU/MapServer/5/query',
      outFields: ['*'], props: []
    },
    'arcgis-sumber-air-sumur': {
      name: 'Sumur (Kementerian PU)', type: 'arcgis',
      url: 'https://sig02.pertanian.go.id/server/rest/services/simotandi/Sumber_Air_KemenPU/MapServer/6/query',
      outFields: ['*'], props: []
    },
    'bpp-indonesia': {
      name: 'Balai Penyuluhan Pertanian (BPP) Indonesia',
      type: 'arcgis',
      url: 'https://geoportal.pertanian.go.id/arcgis/rest/services/Hosted/BPP_Ind/FeatureServer/0/query',
      outFields: ['*'],
      props: ['pulau', 'provinsi', 'kabupaten', 'kecamatan', 'alamat', 'nama_pimpi', 'no_hp', 'bangunan__', 'kondisi_ba', 'penyuluh_p', 'thl_tbpp', 'penyuluh_s', 'penyuluh_1', 'poktan', 'gapoktan', 'kep', 'alokasi']
    },
    toggleProtectedLayer: {
      name: 'Kawasan Konservasi (WDPA)',
      type: 'pmtiles',
      getLayer: function () { return window.protectedPmtilesLayer || null; },
      props: ['name', 'type', 'status', 'provinsi', 'kabupaten', 'area_ha']
    },
    toggleMangroveLayer: {
      name: 'Mangrove (GMW v3)',
      type: 'pmtiles',
      getLayer: function () { return window.mangrovePmtilesLayer || null; },
      props: ['name', 'type', 'status', 'provinsi', 'kabupaten', 'area_ha']
    },
    togglePeatlandLayer: {
      name: 'Lahan Gambut (GFW)',
      type: 'pmtiles',
      getLayer: function () { return window.peatlandPmtilesLayer || null; },
      props: ['name', 'type', 'status', 'provinsi', 'kabupaten', 'area_ha']
    },
    toggleBumiPersilLayer: { name: 'Persil Tanah (BHUMI)', type: 'raster' },
    toggleGistaruPersilLayer: { name: 'Persil Tanah (GISTARU)', type: 'raster' },
    toggleRtrwTmsLayer: { name: 'RTRW Kabupaten/Kota', type: 'raster' },
    toggleLsdTmsLayer: { name: 'Lahan Sawah Dilindungi (LSD)', type: 'raster' },
    toggleLbsTmsLayer: { name: 'Lahan Baku Sawah (LBS)', type: 'raster' },
    toggleDiTmsLayer: { name: 'Daerah Irigasi', type: 'raster' },
    toggleSaluranIrTmsLayer: { name: 'Saluran Irigasi', type: 'raster' },
    'bps-lbs-2024': { name: 'LBS Nasional 2024', type: 'raster' },
    toggleDemnasOverlay: { name: 'Terrain Overlay (SRTM)', type: 'raster' },
    toggleProvinceBoundary: { name: 'Batas Provinsi (PBF)', type: 'raster' },
    toggleWindRgb: { name: 'Wind Speed and Direction (GFS)', type: 'raster' },
    toggleRhRgb: { name: 'Relative Humidity (GFS)', type: 'raster' },
    toggleTp24Rgb: { name: 'Total Precipitation 24 Jam (GFS)', type: 'raster' },
    togglePm25Rgb: { name: 'PM2.5 Air Quality (BMKG PCM)', type: 'raster' },
    toggleHthRgb: { name: 'Hari Tanpa Hujan (BMKG HTH)', type: 'raster' },
    toggleMaritimeAngin: { name: 'Angin Laut (Wind Speed)', type: 'raster' },
    toggleGhrsstSstAnomali: { name: 'SST Anomaly (GHRSST MUR)', type: 'raster' },
    toggleMaritimeGelombang: { name: 'Tinggi Gelombang', type: 'raster' },
    toggleMaritimeSwell: { name: 'Swell (Primary Swell)', type: 'raster' },
    toggleMaritimeWindSea: { name: 'Gelombang Angin (Wind Sea)', type: 'raster' },
    toggleChlorophyllOverlay: { name: 'Chlorophyll-a Laut (NASA)', type: 'raster' },
    toggleParOverlay: { name: 'PAR - Radiasi Fotosintesis (NASA)', type: 'raster' },
    'omi-aerosol-index': { name: 'UV Aerosol Index (OMI/Aura)', type: 'raster' },
    'omi-aod-abs': { name: 'Absorbing AOD Near-UV (OMI/Aura)', type: 'raster' },
    'omi-modis-terra-aod': { name: 'Aerosol Optical Depth (MODIS Terra)', type: 'raster' },
    'omi-modis-aqua-aod': { name: 'Aerosol Optical Depth (MODIS Aqua)', type: 'raster' },
    'omi-so2': { name: 'SO2 Lower Troposphere (OMI/Aura)', type: 'raster' },
    'omi-so2-pbl': { name: 'SO2 Planetary Boundary Layer (OMI/Aura)', type: 'raster' },
    'omps-noaa20-so2-lt': { name: 'SO2 Lower Troposphere (OMPS NOAA-20)', type: 'raster' },
    'omi-no2': { name: 'NO2 Tropospheric Column (OMI/Aura)', type: 'raster' },
    toggleAirVisualPm25: { name: 'PM2.5 (AirVisual)', type: 'raster' },
    toggleAirVisualPm10: { name: 'PM10 (AirVisual)', type: 'raster' },
    toggleAirVisualO3: { name: 'O3 - Ozon (AirVisual)', type: 'raster' },
    toggleAirVisualNo2: { name: 'NO2 - Nitrogen Dioksida (AirVisual)', type: 'raster' },
    toggleAirVisualSo2: { name: 'SO2 - Sulfur Dioksida (AirVisual)', type: 'raster' },
    toggleAirVisualCo: { name: 'CO - Karbon Monoksida (AirVisual)', type: 'raster' },
    'st2023:batas_desa': { name: 'Batas Desa (SP2023)', type: 'raster' },
    'st2023:batas_kecamatan': { name: 'Batas Kecamatan (SP2023)', type: 'raster' },
    'st2023:batas_kabupaten': { name: 'Batas Kabupaten (SP2023)', type: 'raster' },
    'st2023:batas_provinsi': { name: 'Batas Provinsi (SP2023)', type: 'raster' },
    'st2023:dasymetric_utp': { name: 'Dasymetric UTP (SP2023)', type: 'raster' },
    'st2023:dasymetric_utp_tp': { name: 'Dasymetric UTP Tanaman Pangan (SP2023)', type: 'raster' },
    'st2023:dasymetric_utp_horti': { name: 'Dasymetric UTP Hortikultura (SP2023)', type: 'raster' },
    'st2023:dasymetric_utp_holti': { name: 'Dasymetric UTP Holtikultura (SP2023)', type: 'raster' },
    'st2023:dasymetric_utp_hutan': { name: 'Dasymetric UTP Hutan (SP2023)', type: 'raster' },
    'st2023:dasymetric_utp_ikan': { name: 'Dasymetric UTP Perikanan (SP2023)', type: 'raster' },
    'st2023:dasymetric_utp_kebun': { name: 'Dasymetric UTP Perkebunan (SP2023)', type: 'raster' },
    'st2023:dasymetric_utp_milenial': { name: 'Dasymetric UTP Petani Milenial (SP2023)', type: 'raster' },
    'st2023:dasymetric_utp_ternak': { name: 'Dasymetric UTP Peternakan (SP2023)', type: 'raster' },
    'st2023:dasymetric_utp_urban': { name: 'Dasymetric UTP Urban (SP2023)', type: 'raster' },
    'st2023:geotagging': { name: 'Geotagging Semua (SP2023)', type: 'raster' },
    'st2023:geotagging_tanaman_pangan': { name: 'Geotagging Tanaman Pangan (SP2023)', type: 'raster' },
    'st2023:geotagging_hortikultura': { name: 'Geotagging Hortikultura (SP2023)', type: 'raster' },
    'st2023:geotagging_kebun': { name: 'Geotagging Perkebunan (SP2023)', type: 'raster' },
    'st2023:geotagging_hutan': { name: 'Geotagging Hutan (SP2023)', type: 'raster' },
    'st2023:geotagging_ikan': { name: 'Geotagging Perikanan (SP2023)', type: 'raster' },
    'st2023:geotagging_ternak': { name: 'Geotagging Peternakan (SP2023)', type: 'raster' },
    'st2023:infrastruktur_pertanian': { name: 'Infrastruktur Pertanian (SP2023)', type: 'raster' },
    'st2023:gurem_lahan_vw': { name: 'Gurem Lahan (SP2023)', type: 'raster' },
    'st2023:utp_ihk_01': { name: 'UTP IHK 01 (SP2023)', type: 'raster' },
    'st2023:utp_ihk_02': { name: 'UTP IHK 02 (SP2023)', type: 'raster' },
    'st2023:utp_ihk_03': { name: 'UTP IHK 03 (SP2023)', type: 'raster' },
    'st2023:utp_ihk_04': { name: 'UTP IHK 04 (SP2023)', type: 'raster' },
    'st2023:utp_ihk_05': { name: 'UTP IHK 05 (SP2023)', type: 'raster' },
    'st2023:utp_ihk_06': { name: 'UTP IHK 06 (SP2023)', type: 'raster' },
    'st2023:utp_ihk_07': { name: 'UTP IHK 07 (SP2023)', type: 'raster' },
    'st2023:utp_ihk_08': { name: 'UTP IHK 08 (SP2023)', type: 'raster' },
    'st2023:utp_ihk_09': { name: 'UTP IHK 09 (SP2023)', type: 'raster' },
    'st2023:utp_ihk_10': { name: 'UTP IHK 10 (SP2023)', type: 'raster' },
    'st2023:utp_ihk_11': { name: 'UTP IHK 11 (SP2023)', type: 'raster' },
    'st2023:utp_ihk_12': { name: 'UTP IHK 12 (SP2023)', type: 'raster' },
    'st2023:utp_ihk_13': { name: 'UTP IHK 13 (SP2023)', type: 'raster' },
    'st2023:utp_ihk_14': { name: 'UTP IHK 14 (SP2023)', type: 'raster' },
    'st2023:utp_ihk_15': { name: 'UTP IHK 15 (SP2023)', type: 'raster' },
    'st2023:utp_ihk_16': { name: 'UTP IHK 16 (SP2023)', type: 'raster' },
    'st2023:utp_ihk_17': { name: 'UTP IHK 17 (SP2023)', type: 'raster' },
    toggleHillshade: {
      name: 'Hillshade',
      type: 'raster'
    },
    toggleBatnas: {
      name: 'Batnas (Batimetri)',
      type: 'raster'
    },
    toggleFuPadang: {
      name: 'Foto Udara Padang 0715 (BIG)',
      type: 'raster'
    },
    toggleFuKendari: {
      name: 'Foto Udara Kendari 2024 (BIG)',
      type: 'raster'
    },
    toggleFuBitung: {
      name: 'Foto Udara Bitung 2024 (BIG)',
      type: 'raster'
    },
    toggleFuMakassar: {
      name: 'Foto Udara Makassar 2024 (BIG)',
      type: 'raster'
    },
    toggleFuPlanetScope: {
      name: 'Basemap PlanetScope Des 2025 (BIG)',
      type: 'raster'
    }
  };

  /* ── Registry dinamis (2026-11-02) ──────────────────────
     Konfigurasi tabel yang didaftarkan dari luar berkas ini: baris layer
     unggahan di sheet Layer Aktif (SHP/GeoJSON/GPX/KMZ, WFS GeoServer, dan
     ArcGIS REST yang ditambahkan lewat panel GeoData). Layer unggahan tidak
     punya id di katalog, jadi tidak bisa memakai ATTR_LAYER_REGISTRY statis
     di atas. Cara pakai: registerDynamicAttrTable(id, config) lalu
     openAttrTableForLayer(id) -- config memakai bentuk yang sama dengan
     entri registry biasa (lihat type 'vector' di loadFeatures). */
  var DYNAMIC_ATTR_REGISTRY = {};
  function registerDynamicAttrTable(id, config) {
    if (!id || !config) return;
    DYNAMIC_ATTR_REGISTRY[id] = config;
  }
  function unregisterDynamicAttrTable(id) {
    if (id) delete DYNAMIC_ATTR_REGISTRY[id];
  }
  window.registerDynamicAttrTable = registerDynamicAttrTable;
  window.unregisterDynamicAttrTable = unregisterDynamicAttrTable;

  /* ── WMS GetFeatureInfo Layers ── */
  var WMS_ATTR_REGISTRY = {
    toggleFaultLayer: { name: 'Patahan Indonesia (BNPB)' },
    toggleWorldPlatesLayer: { name: 'Zona Patahan Dunia (USGS)' },
    toggleFsvaLayer: { name: 'FSVA 2025 (Badan Pangan)' }
  };

  /* ── Escape HTML ── */
  function escAttr(v) {
    return String(v == null ? '-' : v).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;' }[c];
    });
  }

  /* ── Get Filtered Features ── */
  function getFilteredFeatures(features) {
    var result = features || [];
    if (_searchQuery) {
      var q = _searchQuery.toLowerCase();
      result = result.filter(function (f) {
        if (!f || typeof f !== 'object') return false;
        for (var k in f) {
          if (k.charAt(0) === '_' || f[k] == null) continue;
          if (String(f[k]).toLowerCase().indexOf(q) !== -1) return true;
        }
        return false;
      });
    }
    if (_sortField) {
      result = result.slice().sort(function (a, b) {
        var av = a && a[_sortField], bv = b && b[_sortField];
        if (av == null && bv == null) return 0;
        if (av == null) return 1;
        if (bv == null) return -1;
        var an = typeof av === 'number' ? av : (String(av).trim() !== '' ? Number(String(av).replace(',', '.')) : NaN);
        var bn = typeof bv === 'number' ? bv : (String(bv).trim() !== '' ? Number(String(bv).replace(',', '.')) : NaN);
        var cmp = isFinite(an) && isFinite(bn) ? an - bn : String(av).localeCompare(String(bv), 'id', { numeric: true, sensitivity: 'base' });
        return cmp * _sortDirection;
      });
    }
    return result;
  }

  function exportAttrCsv(features, props) {
    var aliases = _currentLayer && _currentLayer.config && _currentLayer.config.fieldAliases || {};
    var formatters = _currentLayer && _currentLayer.config && _currentLayer.config.fieldFormatters || {};
    var rows = [props.map(function (prop) { return aliases[prop] || prop; })];
    features.forEach(function (feature) {
      rows.push(props.map(function (prop) {
        var value = feature && feature[prop] != null ? feature[prop] : '';
        return typeof formatters[prop] === 'function' ? formatters[prop](value) : value;
      }));
    });
    var csv = '\uFEFF' + rows.map(function (row) {
      return row.map(function (value) { return '"' + String(value == null ? '' : value).replace(/"/g, '""') + '"'; }).join(',');
    }).join('\r\n');
    var blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    var url = URL.createObjectURL(blob);
    var link = document.createElement('a');
    var name = (_currentLayer && _currentLayer.config && _currentLayer.config.name || 'tabel-atribut')
      .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'tabel-atribut';
    link.href = url;
    link.download = name + '.csv';
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  }

  /* ── Extract features from geojson layer ── */
  function extractGeoJsonFeatures(layer) {
    var features = [];
    if (!layer) return features;
    layer.eachLayer(function (l) {
      if (l.feature && l.feature.properties) {
        var f = {};
        for (var k in l.feature.properties) f[k] = l.feature.properties[k];
        f._latlng = l.getLatLng ? l.getLatLng() : null;
        f._layer = l;
        features.push(f);
      }
    });
    return features;
  }

  /* ── Extract features from cluster/layerGroup ── */
  function extractClusterFeatures(layer) {
    var features = [];
    if (!layer) return features;
    var iterator = layer.eachLayer || layer.eachFeature;
    if (!iterator) return features;
    iterator.call(layer, function (m) {
      var props = {};
      if (m.feature && m.feature.properties) {
        props = m.feature.properties;
      } else if (m.options && m.options.properties) {
        props = m.options.properties;
      }
      var f = {};
      for (var k in props) f[k] = props[k];
      var ll = null;
      if (m.getLatLng) {
        ll = m.getLatLng();
      } else if (m.feature && m.feature.geometry && m.feature.geometry.coordinates) {
        var c = m.feature.geometry.coordinates;
        var t = m.feature.geometry.type;
        if (t === 'Point') { ll = [c[1], c[0]]; }
        else if (t === 'Polygon' && c[0] && c[0].length) { ll = [c[0][0][1], c[0][0][0]]; }
        else if (t === 'MultiPolygon' && c[0] && c[0][0] && c[0][0].length) { ll = [c[0][0][0][1], c[0][0][0][0]]; }
        else if (t === 'LineString' && c.length) { ll = [c[0][1], c[0][0]]; }
        else if (t === 'MultiLineString' && c[0] && c[0].length) { ll = [c[0][0][1], c[0][0][0]]; }
      } else if (m.getBounds) {
        var b = m.getBounds();
        ll = [(b.getNorth() + b.getSouth()) / 2, (b.getEast() + b.getWest()) / 2];
      }
      if (ll) f._latlng = ll;
      f._marker = m;
      features.push(f);
    });
    return features;
  }

  /* ── Open Attribute Table ── */

  /* Judul sheet selalu "Tabel". Panel ini dipakai bersama untuk semua tabel
     atribut (vector, WMS, raster, GeoJSON, cluster, foto udara), sehingga
     judul per-lapisan hanya membuat judul yang berbeda-beda. Nama layer yang
     dulunya jadi judul tidak dibuang: dipindah ke subjudul di dalam body
     (atLayerSubtitle) supaya user tetap tahu sedang melihat tabel apa. */
  function setAttrSheetTitle() {
    var el = document.getElementById('atSheetTitleText');
    if (el) el.textContent = 'Tabel';
  }

  function openAttrTableShell() {
    if (window.SheetDrag) {
      window.SheetDrag.buka('attr');
      return;
    }
    var sheet = document.getElementById('attr-table-sheet');
    if (!sheet) return;
    sheet.classList.add('attr-table-sheet-open');
    sheet.classList.remove('attr-table-sheet-minimized');
    document.body.classList.add('attr-table-sheet-open');
    document.body.classList.remove('attr-table-sheet-minimized');
    document.body.classList.add('sheet-terbuka');
  }

    function atLayerSubtitle(name) {
      var teks = name == null ? '' : String(name).trim();
      if (!teks) return '';
      // Nama layer berasal dari katalog dan bisa berisi HTML, jadi harus
      // di-escape sebelum disisipkan.
      return '<div class="at-layer-subtitle">' + escAttr(teks) + '</div>';
    }

  /* Membuka sheet tabel untuk satu layer tertentu.
     Namanya sengaja TIDAK `openAttrTable`: fungsi itu sudah dipakai wrapper
     lain di bawah (lihat catatan deklarasi ganda). Dulu nama ini sama, dan
     deklarasi kedua menimpa yang ini karena hoisting -- sehingga pemanggil
     yang mengirim ID layer diam-diam kehilangan argumennya, sheet terbuka
     tapi loadFeatures() tidak pernah jalan dan isinya kosong. */
  function openAttrTableForLayer(toggleId) {
    var sheet = document.getElementById('attr-table-sheet');
    if (!sheet) return;
    sheet.classList.toggle('at-soil-table-mode', toggleId === 'toggleJenisTanahJateng');
    sheet.classList.remove('at-table-scroll-mode');
    var config = ATTR_LAYER_REGISTRY[toggleId];
    // Support dynamic OPT pest toggles via window.OPT_ATTR_DATA
    if (!config && toggleId.indexOf('opt-') === 0 && window.OPT_ATTR_DATA && window.OPT_ATTR_DATA[toggleId]) {
      config = window.OPT_ATTR_DATA[toggleId];
    }
    if (!config && toggleId.indexOf('optp-') === 0 && window.OPTP_ATTR_DATA && window.OPTP_ATTR_DATA[toggleId]) {
      config = window.OPTP_ATTR_DATA[toggleId];
    }
    if (!config && toggleId.indexOf('opth-') === 0 && window.OPTH_ATTR_DATA && window.OPTH_ATTR_DATA[toggleId]) {
      config = window.OPTH_ATTR_DATA[toggleId];
    }
    if (!config && window.KATEGORI_OPT_ATTR_DATA && window.KATEGORI_OPT_ATTR_DATA[toggleId]) {
      config = window.KATEGORI_OPT_ATTR_DATA[toggleId];
    }
    // BIG imagery / foto udara registry (dynamic)
    if (!config && toggleId.indexOf('toggleFu') === 0 && window.getFuLayerDefs) {
      var fuDef = window.getFuLayerDefs()[toggleId];
      if (fuDef) config = { name: fuDef.label, type: 'raster' };
    }
    // Layer unggahan (GeoData: ArcGIS REST, WFS GeoServer, SHP/GeoJSON/…)
    // didaftarkan lewat registerDynamicAttrTable; lihat catatannya di atas.
    if (!config) config = DYNAMIC_ATTR_REGISTRY[toggleId];
    if (!config) return;

    _currentLayer = { id: toggleId, config: config };
    _currentPage = 1;
    _searchQuery = '';
    _sortField = '';
    _sortDirection = 1;

    setAttrSheetTitle();
    var backBtn = document.getElementById('atSheetBackBtn');
    if (backBtn) backBtn.style.display = '';
    _attrTableOpen = true;
    _attrTableMinimized = false;
    openAttrTableShell();

    loadFeatures();
  }
  /* Dipakai map-core.js dari tombol tabel di katalog layer, jadi harus
     dippasang ke window -- fungsi ini hidup di dalam IIFE. */
  window.openAttrTableForLayer = openAttrTableForLayer;

  /* ── Open WMS GetFeatureInfo mode ── */
  function openWmsAttrTable(toggleId) {
    var config = WMS_ATTR_REGISTRY[toggleId];
    if (!config) return;

    _currentLayer = { id: toggleId, config: config, isWms: true };
    _currentPage = 1;
    _searchQuery = '';
    _sortField = '';
    _sortDirection = 1;

    var sheet = document.getElementById('attr-table-sheet');
    if (!sheet) return;
    sheet.classList.remove('at-table-scroll-mode');

    setAttrSheetTitle();
    var backBtn = document.getElementById('atSheetBackBtn');
    if (backBtn) backBtn.style.display = '';
    _attrTableOpen = true;
    _attrTableMinimized = false;
    openAttrTableShell();

    var content = document.getElementById('at-sheet-content');
    content.innerHTML = atLayerSubtitle(config.name) +
      '<div class="at-wms-hint">' +
        '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg>' +
        '<span>Klik di peta untuk melihat atribut layer ini.</span>' +
      '</div>';

    enableWmsClick(toggleId);
  }
  window.openWmsAttrTable = openWmsAttrTable;

  /* ── Load Features ── */
  function loadFeatures() {
    if (!_currentLayer || !_currentLayer.config) return;
    var loadToken = ++_loadToken;
    var config = _currentLayer.config;
    var configId = _currentLayer.id;
    var features = [];

    if (config.type === 'raster') {
      _currentFeatures = [];
      _currentPage = 1;
      renderAttrContent();
      return;
    } else if (config.type === 'vector') {
      if (typeof config.getFeaturesAsync === 'function') {
        var vectorContent = document.getElementById('at-sheet-content');
        if (vectorContent) vectorContent.innerHTML = '<div class="at-loading">Memuat data BMKG…</div>';
        config.getFeaturesAsync().then(function (rawAsync) {
          if (loadToken !== _loadToken || !_currentLayer || _currentLayer.id !== configId) return;
          _currentFeatures = (rawAsync || []).map(function (item) {
            var f = {};
            for (var k in item) {
              if (typeof item[k] !== 'object' || item[k] == null) f[k] = item[k];
            }
            var ll = config.getLatLng(item);
            if (ll && isFinite(ll[0]) && isFinite(ll[1])) f._latlng = ll;
            return f;
          });
          _currentPage = 1;
          renderAttrContent();
        }).catch(function (error) {
          if (loadToken !== _loadToken) return;
          console.error('[Tabel atribut] Gagal memuat fitur asinkron:', error);
          if (vectorContent) vectorContent.innerHTML = '<div class="at-empty">Gagal memuat data atribut. Coba lagi.</div>';
        });
        return;
      }
      var raw = config.getFeatures();
      features = raw.map(function (item) {
        var f = {};
        for (var k in item) {
          if (typeof item[k] !== 'object' || item[k] == null) f[k] = item[k];
        }
        var ll = config.getLatLng(item);
        if (ll && isFinite(ll[0]) && isFinite(ll[1])) f._latlng = ll;
        return f;
      });
    } else if (config.type === 'geojson') {
      features = extractGeoJsonFeatures(config.getLayer());
    } else if (config.type === 'cluster') {
      var clusterLayer = config.getLayer();
      features = extractClusterFeatures(clusterLayer);
      if (features.length) {
        _currentLayer._clusterRetryCount = 0;
      } else {
        var clusterRetryCount = _currentLayer._clusterRetryCount || 0;
        if (clusterRetryCount < 20) {
          var clusterContent = document.getElementById('at-sheet-content');
          if (clusterContent) clusterContent.innerHTML = '<div class="at-loading">Menunggu data layer…</div>';
          _currentLayer._clusterRetryCount = clusterRetryCount + 1;
          setTimeout(function () {
            if (loadToken === _loadToken && _currentLayer && _currentLayer.id === configId) loadFeatures();
          }, 500);
          return;
        }
        _currentLayer._clusterRetryCount = 0;
      }
    } else if (config.type === 'featureLayer') {
      var fl = config.getLayer();
      var currentId = _currentLayer.id;
      var retryCount = _currentLayer._flRetryCount || 0;
      if (fl) {
        features = extractClusterFeatures(fl);
      }
      if (features.length === 0 && fl) {
        if (retryCount >= 4) {
          features = extractClusterFeatures(fl);
          if (features.length === 0) {
            var emptyMsg = document.getElementById('at-sheet-content');
            if (emptyMsg) emptyMsg.innerHTML = '<div class="at-empty">Tidak ada data atribut untuk layer ini.</div>';
            return;
          }
        } else {
          var content = document.getElementById('at-sheet-content');
          if (content) content.innerHTML = '<div class="at-loading">Memuat data layer…</div>';
          _currentLayer._flRetryCount = retryCount + 1;
          var onFeature = function () {
            fl.off('createfeature', onFeature);
            fl.off('addfeature', onFeature);
            clearTimeout(retryTimer);
            if (_currentLayer && _currentLayer.config && _currentLayer.id === currentId) {
              loadFeatures();
            }
          };
          var retryTimer = setTimeout(function () {
            fl.off('createfeature', onFeature);
            fl.off('addfeature', onFeature);
            if (_currentLayer && _currentLayer.config && _currentLayer.id === currentId) {
              loadFeatures();
            }
          }, 5000);
          fl.on('createfeature', onFeature);
          fl.on('addfeature', onFeature);
          if (typeof fl.isLoading === 'function' && !fl.isLoading()) {
            setTimeout(function () { onFeature(); }, 0);
          }
          return;
        }
      } else {
        _currentLayer._flRetryCount = 0;
      }
    } else if (config.type === 'arcgis') {
      var arcId = _currentLayer.id;
      var loadId = loadToken;
      var arcContent = document.getElementById('at-sheet-content');
      if (arcContent) arcContent.innerHTML = '<div class="at-loading">Memuat data dari server…</div>';
      var baseQ = config.url + (config.url.indexOf('?') === -1 ? '?' : '&') +
        'where=1%3D1&outFields=' + encodeURIComponent((config.outFields || ['*']).join(',')) +
        '&returnGeometry=true&outSR=4326&f=json';
      var PAGE = 100;
      var total = 0;
      var paginationWarning = '';
      function isCurrentArcRequest() {
        return _currentLayer && _currentLayer.id === arcId && loadId === _loadToken;
      }
      function parseArcFeatures(data) {
        var feats = (data && data.features) || [];
        return feats.map(function (feat) {
          var a = feat.attributes || {};
          var f = {};
          for (var k in a) { if (a[k] !== null && a[k] !== undefined) f[k] = a[k]; }
          if (feat.geometry) {
            f._arcGeometry = feat.geometry;
            var ll = null;
            if (feat.geometry.x != null && feat.geometry.y != null) ll = [feat.geometry.y, feat.geometry.x];
            else if (feat.geometry.paths && feat.geometry.paths[0] && feat.geometry.paths[0][0]) { var p = feat.geometry.paths[0][0]; ll = [p[1], p[0]]; }
            else if (feat.geometry.rings && feat.geometry.rings[0] && feat.geometry.rings[0][0]) { var p2 = feat.geometry.rings[0][0]; ll = [p2[1], p2[0]]; }
            if (ll) f._latlng = ll;
          }
          return f;
        });
      }
      function readJsonResponse(response) {
        if (!response.ok) throw new Error('HTTP ' + response.status);
        return response.json();
      }
      function fetchJsonWithTimeout(url) {
        var controller = typeof AbortController === 'function' ? new AbortController() : null;
        var timer = setTimeout(function () { if (controller) controller.abort(); }, 15000);
        var options = controller ? { signal: controller.signal } : undefined;
        return fetch(url, options).then(readJsonResponse).finally(function () { clearTimeout(timer); });
      }
      function fetchJsonChecked(url) {
        return fetchJsonWithTimeout(url).catch(function (directError) {
          return fetchJsonWithTimeout(ARC_PROXY_PREFIX + encodeURIComponent(url)).catch(function (proxyError) {
            var timedOut = (proxyError && proxyError.name === 'AbortError') || (directError && directError.name === 'AbortError');
            throw new Error('Server tidak merespons. ' + (timedOut ? 'Waktu tunggu habis.' : (proxyError && proxyError.message) || (directError && directError.message) || 'Periksa koneksi atau layanan data.'));
          });
        }).then(function (data) {
          if (data && data.error) {
            var error = new Error('ArcGIS ' + (data.error.code || '') + ': ' + (data.error.message || 'service error'));
            error.arcgis = data.error;
            throw error;
          }
          return data;
        });
      }
      function isPaginationError(error) {
        var details = error && error.arcgis && error.arcgis.details || [];
        var text = String(error && error.message || '') + ' ' + JSON.stringify(details);
        return /pagination|resultOffset|resultRecordCount|offset/i.test(text) || (config.noPagination && /invalid request/i.test(text));
      }
      function fetchUnpaginated() {
        return fetchJsonChecked(baseQ).then(function (data) {
          return parseArcFeatures(data);
        });
      }
      function fetchSequential(offset, collected) {
        if (!isCurrentArcRequest()) return Promise.resolve(collected);
        return fetchJsonChecked(baseQ + '&resultOffset=' + offset + '&resultRecordCount=' + PAGE)
          .then(function (data) {
            if (!isCurrentArcRequest()) return collected;
            var page = parseArcFeatures(data);
            var merged = collected.concat(page);
            var nextOffset = offset + page.length;
            var hasMore = page.length > 0 && (total > 0 ? merged.length < total : (data.exceededTransferLimit === true || page.length >= PAGE));
            if (arcContent) {
              var progress = 'Memuat ' + merged.length.toLocaleString('id-ID') + ' data';
              if (total) progress += ' / ' + total.toLocaleString('id-ID');
              arcContent.innerHTML = '<div class="at-loading">' + progress + '…</div>';
            }
            if (!hasMore) {
              if (!total) total = merged.length;
              return merged;
            }
            return fetchSequential(nextOffset, merged);
          })
          .catch(function (error) {
            if (!isCurrentArcRequest()) return collected;
            if (!isPaginationError(error)) throw error;
            return fetchUnpaginated().then(function (features) {
              paginationWarning = 'Server tidak mendukung pagination; data mungkin tidak lengkap.';
              return features;
            });
          });
      }
      fetchJsonChecked(baseQ + '&returnCountOnly=true')
        .catch(function () { return { count: 0 }; })
        .then(function (countData) {
          if (!isCurrentArcRequest()) return;
          total = Number(countData && countData.count) || 0;
          return fetchSequential(0, []).then(function (allFeats) {
            if (!isCurrentArcRequest()) return;
            _currentFeatures = allFeats;
            _currentPage = 1;
            renderAttrContent();
            if (total > allFeats.length && !paginationWarning && arcContent) {
              var info = document.createElement('div');
              info.className = 'at-info-bar';
              info.textContent = 'Menampilkan ' + allFeats.length.toLocaleString('id-ID') + ' dari ' + total.toLocaleString('id-ID') + ' data.';
              arcContent.insertBefore(info, arcContent.firstChild);
            }
          });
        })
        .catch(function (error) {
          if (isCurrentArcRequest() && arcContent) {
            arcContent.innerHTML = '<div class="at-empty">Gagal memuat data atribut: ' + (error && error.message ? error.message : 'server error') + '</div>';
          }
        });
      return;
    } else if (config.type === 'pmtiles') {
      var pmtId = _currentLayer.id;
      var pmtContent = document.getElementById('at-sheet-content');
      var pLayer = config.getLayer();
      if (pLayer && typeof pLayer.queryTileFeaturesDebug === 'function') {
        if (pmtContent) pmtContent.innerHTML = '<div class="at-loading">Memuat data PMTiles…</div>';
        var center = map.getCenter();
        pLayer.queryTileFeaturesDebug(center.lng, center.lat).then(function (results) {
          if (!_currentLayer || _currentLayer.id !== pmtId) return;
          var feats = [];
          if (results && results.data) feats = results.data;
          else if (Array.isArray(results)) feats = results;
          _currentFeatures = feats.map(function (item) {
            var f = {};
            var props = item.properties || item;
            for (var k in props) { if (k !== 'geometry' && props[k] !== null) f[k] = props[k]; }
            if (item.geometry && item.geometry.coordinates) {
              var c = item.geometry.coordinates;
              if (item.geometry.type === 'Point') f._latlng = [c[1], c[0]];
            }
            return f;
          });
          _currentPage = 1;
          renderAttrContent();
        }).catch(function () {
          if (_currentLayer && _currentLayer.id === pmtId && pmtContent)
            pmtContent.innerHTML = '<div class="at-empty">Tidak ada data atribut di viewport ini.</div>';
        });
        return;
      }
    } else if (config.type === 'dss') {
      var dssLayers = window.dssLayersById;
      if (dssLayers && dssLayers[config.toggleId]) {
        var layerArr = dssLayers[config.toggleId];
        for (var i = 0; i < layerArr.length; i++) {
          if (layerArr[i] && layerArr[i].eachLayer) {
            features = features.concat(extractClusterFeatures(layerArr[i]));
          }
        }
      }
    }

    _currentFeatures = features;
    _currentPage = 1;
    renderAttrContent();
  }

  /* ── Render Content ── */
  function renderAttrContent() {
    var content = document.getElementById('at-sheet-content');
    if (!content) return;
    var sheet = document.getElementById('attr-table-sheet');
    if (sheet) sheet.classList.add('at-table-scroll-mode');

    var all = getFilteredFeatures(_currentFeatures);
    var totalPages = Math.max(1, Math.ceil(all.length / PAGE_SIZE));
    if (_currentPage > totalPages) _currentPage = totalPages;

    var start = (_currentPage - 1) * PAGE_SIZE;
    var page = all.slice(start, start + PAGE_SIZE);
    var props = typeof _currentLayer.config.props === 'function'
      ? _currentLayer.config.props()
      : (_currentLayer.config.props || []);
    // If no explicit props defined, infer from first feature's keys (exclude internal keys)
    if ((!props || props.length === 0) && _currentFeatures && _currentFeatures.length > 0) {
      var sample = _currentFeatures[0] || {};
      props = Object.keys(sample).filter(function (k) { return k && k.indexOf('_') !== 0; });
    }

    if (_currentFeatures.length === 0) {
      if (_currentLayer.config.type === 'raster') {
        content.innerHTML =
          '<div class="at-empty">' +
            '<svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" style="margin-bottom:8px;opacity:0.5"><circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg>' +
            '<div>Layer raster tidak memiliki tabel atribut.</div>' +
          '</div>';
      } else {
        content.innerHTML = '<div class="at-empty">Tidak ada fitur untuk layer ini.</div>';
      }
      return;
    }

    var html = '';

    // Nama layer sebagai subjudul. Sebelumnya ini jadi judul sheet; sekarang
    // judul sheet seragam "Tabel" dan nama layer pindah ke sini, supaya tidak
    // ada informasi yang hilang saat panel ini dipakai bersama semua layer.
    html += atLayerSubtitle(_currentLayer && _currentLayer.config ? _currentLayer.config.name : '');
    if (_currentLayer && _currentLayer.id === 'isee-soil-boundaries') {
      html += '<div class="at-info-bar">Klik baris untuk mengarahkan peta dan menyorot geometri batas.</div>';
    }

    html += '<div class="at-controls">';
    html += '<input type="text" class="at-search" id="atSearchInput" placeholder="Cari fitur..." value="' + escAttr(_searchQuery) + '" />';
    html += '<div class="at-controls-meta"><div class="at-info">' + all.length.toLocaleString('id-ID') + ' dari ' + _currentFeatures.length.toLocaleString('id-ID') + ' fitur';
    if (totalPages > 1) html += ' &middot; Halaman ' + _currentPage + ' / ' + totalPages;
    html += '</div><button type="button" class="at-export-btn" id="atExportCsv">Unduh CSV</button></div>';
    html += '</div>';

    html += '<div class="at-table-wrap">';
    html += '<table class="at-table">';
    html += '<thead><tr>';
    html += '<th class="at-th-no">No</th>';
    props.forEach(function (p) {
      var active = _sortField === p;
      var fieldLabel = _currentLayer.config.fieldAliases && _currentLayer.config.fieldAliases[p] || p;
      html += '<th class="at-sortable" data-sort-field="' + escAttr(p) + '" aria-sort="' + (active ? (_sortDirection === 1 ? 'ascending' : 'descending') : 'none') + '">' + escAttr(fieldLabel) + (active ? (_sortDirection === 1 ? ' ▲' : ' ▼') : ' ↕') + '</th>';
    });
    html += '</tr></thead>';
    html += '<tbody>';

    page.forEach(function (f, i) {
      var latlng = f._latlng;
      var dataIdx = start + i;
      html += '<tr class="at-row" data-idx="' + dataIdx + '"' + (latlng ? ' data-lat="' + latlng[0] + '" data-lng="' + latlng[1] + '"' : '') + '>';
      html += '<td class="at-td-no">' + (start + i + 1) + '</td>';
      props.forEach(function (p) {
        var val = f[p];
        var formatters = _currentLayer.config.fieldFormatters || {};
        if (val != null && typeof formatters[p] === 'function') val = formatters[p](val);
        if (p === 'ga_status') {
          var labels = { 1: 'Normal', 2: 'Waspada', 3: 'Siaga', 4: 'Awas' };
          val = labels[val] || val || '-';
        }
        html += '<td title="' + escAttr(val) + '">' + escAttr(val) + '</td>';
      });
      html += '</tr>';
    });

    html += '</tbody></table>';
    html += '</div>';

    if (totalPages > 1) {
      html += '<div class="at-pagination">';
      html += '<button class="at-page-btn" data-page="prev"' + (_currentPage <= 1 ? ' disabled' : '') + '>&lsaquo; Prev</button>';
      html += '<span class="at-page-info">' + _currentPage + ' / ' + totalPages + '</span>';
      html += '<button class="at-page-btn" data-page="next"' + (_currentPage >= totalPages ? ' disabled' : '') + '>Next &rsaquo;</button>';
      html += '</div>';
    }

    content.innerHTML = html;
    if (typeof window.RKEnsureAttrTableAd === 'function') window.RKEnsureAttrTableAd(content);

    var searchInput = document.getElementById('atSearchInput');
    if (searchInput) {
      searchInput.addEventListener('input', function () {
        _searchQuery = this.value;
        var caret = this.selectionStart;
        _currentPage = 1;
        renderAttrContent();
        var refreshedInput = document.getElementById('atSearchInput');
        if (refreshedInput) { refreshedInput.focus(); refreshedInput.setSelectionRange(caret, caret); }
      });
    }

    var exportButton = document.getElementById('atExportCsv');
    if (exportButton) exportButton.addEventListener('click', function () {
      if (typeof window.RKRequireGoogleLogin !== 'function') {
        window.alert('Login Google belum siap. Muat ulang halaman lalu coba kembali.');
        return;
      }
      window.RKRequireGoogleLogin(function () { exportAttrCsv(all, props); });
    });
    content.querySelectorAll('.at-sortable').forEach(function (header) {
      header.tabIndex = 0;
      header.addEventListener('click', function () {
        var field = header.dataset.sortField;
        _sortDirection = _sortField === field ? -_sortDirection : 1;
        _sortField = field;
        _currentPage = 1;
        renderAttrContent();
      });
      header.addEventListener('keydown', function (event) {
        if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); header.click(); }
      });
    });

    content.querySelectorAll('.at-row').forEach(function (row) {
      row.addEventListener('click', function () {
        var idx = parseInt(row.dataset.idx, 10);
        if (!isFinite(idx)) return;
        // Baris lain yang aktif dilepas lebih dulu, jadi hanya satu baris
        // yang pernah ditandai menyala.
        content.querySelectorAll('.at-row-active').forEach(function (r) {
          r.classList.remove('at-row-active');
        });
        var fitur = getFilteredFeatures(_currentFeatures)[idx];
        if (!fitur) return;
        row.classList.add('at-row-active');
        focusFeatureRowOnMap(fitur, row);
      });
    });

    content.querySelectorAll('.at-page-btn').forEach(function (btn) {
      btn.addEventListener('click', function () {
        if (btn.dataset.page === 'prev' && _currentPage > 1) {
          _currentPage--;
          renderAttrContent();
        } else if (btn.dataset.page === 'next' && _currentPage < totalPages) {
          _currentPage++;
          renderAttrContent();
        }
      });
    });
  }

  /* ── Highlight marker on map ── */
  function highlightMarkerOnMap(lat, lng, rowEl) {
    if (_highlightMarkerTimer) {
      clearTimeout(_highlightMarkerTimer);
      _highlightMarkerTimer = null;
    }
    if (_highlightMarker) {
      map.removeLayer(_highlightMarker);
      _highlightMarker = null;
    }
    _highlightMarker = L.circleMarker([lat, lng], {
      radius: 14,
      color: '#2563eb',
      weight: 3,
      fillColor: '#2563eb',
      fillOpacity: 0.3,
      className: 'at-highlight-pulse'
    }).addTo(map);

    _highlightMarkerTimer = setTimeout(function () {
      if (_highlightMarker) { map.removeLayer(_highlightMarker); _highlightMarker = null; }
      _highlightMarkerTimer = null;
    }, 3000);

    var content = document.getElementById('at-sheet-content');
    if (content) content.querySelectorAll('.at-row').forEach(function (r) { r.classList.remove('at-row-active'); });
    if (rowEl) rowEl.classList.add('at-row-active');
  }

  function highlightFeatureLayerOnMap(layer, isTemporary) {
    clearFeatureLayerHighlight();
    if (_highlightMarker) {
      map.removeLayer(_highlightMarker);
      _highlightMarker = null;
    }
    if (_highlightMarkerTimer) {
      clearTimeout(_highlightMarkerTimer);
      _highlightMarkerTimer = null;
    }
    if (isTemporary && layer && typeof layer.addTo === 'function') layer.addTo(map);
    if (layer.setStyle) {
      var keys = ['color', 'weight', 'opacity', 'fillColor', 'fillOpacity', 'dashArray', 'lineCap', 'lineJoin'];
      var original = {};
      keys.forEach(function (key) {
        if (layer.options && layer.options[key] !== undefined) original[key] = layer.options[key];
      });
      _highlightedFeatureLayer = layer;
      _highlightedFeatureStyle = original;
      _highlightedFeatureTemporary = !!isTemporary;
      layer.setStyle({ color: '#f97316', weight: 4, opacity: 1, fillColor: '#f59e0b', fillOpacity: 0.55 });
      if (layer.bringToFront) layer.bringToFront();
    }
    if (layer.getBounds) {
      var bounds = layer.getBounds();
      if (bounds && bounds.isValid()) {
        var fitBounds = bounds.pad(0.12);
        var fitOptions = { padding: [32, 32], maxZoom: 15, duration: 0.75 };
        if (window.SheetDrag && typeof window.SheetDrag.flyToBoundsInVisibleMap === 'function') {
          window.SheetDrag.flyToBoundsInVisibleMap(fitBounds, fitOptions);
        } else {
          map.flyToBounds(fitBounds, fitOptions);
        }
      }
    }
  }

  function focusFeatureRowOnMap(feature, row) {
    if (!feature) return;
    /* GeoPortal Hub WFS rows menyimpan geometri sebagai JSON agar atribut
       tetap ringan. Gunakan geometri utuh untuk menyorot polygon/garis,
       bukan hanya menerbangkan peta ke titik pertama. */
    if (feature._geoGeometry && window.L) {
      try {
        var geoGeometry = JSON.parse(feature._geoGeometry);
        if (geoGeometry && geoGeometry.type && geoGeometry.type !== 'Point' && geoGeometry.type !== 'MultiPoint') {
          var geoLayer = window.L.geoJSON({ type: 'Feature', properties: {}, geometry: geoGeometry });
          highlightFeatureLayerOnMap(geoLayer, true);
          if (row) row.classList.add('at-row-active');
          return;
        }
      } catch (e) { /* Geometri rusak: lanjutkan dengan penanda titik */ }
    }
    if (feature._arcGeometry && window.L) {
      var geometry = feature._arcGeometry;
      var geometryLayer = null;
      if (Array.isArray(geometry.paths)) {
        geometryLayer = window.L.polyline(geometry.paths.map(function (path) {
          return path.map(function (point) { return [point[1], point[0]]; });
        }));
      } else if (Array.isArray(geometry.rings)) {
        geometryLayer = window.L.polygon(geometry.rings.map(function (ring) {
          return ring.map(function (point) { return [point[1], point[0]]; });
        }));
      }
      if (geometryLayer) {
        highlightFeatureLayerOnMap(geometryLayer, true);
        if (row) row.classList.add('at-row-active');
        return;
      }
    }
    var target = feature._layer || feature._marker;
    if (target && typeof target.setStyle === 'function' && typeof target.getBounds === 'function') {
      highlightFeatureLayerOnMap(target);
      if (row) row.classList.add('at-row-active');
      return;
    }
    var lat = NaN;
    var lng = NaN;
    if (feature._latlng) {
      if (Array.isArray(feature._latlng)) {
        lat = parseFloat(feature._latlng[0]);
        lng = parseFloat(feature._latlng[1]);
      } else {
        lat = parseFloat(feature._latlng.lat);
        lng = parseFloat(feature._latlng.lng);
      }
    }
    if (!isFinite(lat)) lat = parseFloat(row && row.dataset.lat);
    if (!isFinite(lng)) lng = parseFloat(row && row.dataset.lng);
    if (!isFinite(lat) || !isFinite(lng)) return;
    clearFeatureLayerHighlight();
    var targetZoom = Math.max(map.getZoom(), 13);
    if (window.SheetDrag && typeof window.SheetDrag.flyToBoundsInVisibleMap === 'function' && window.L) {
      var pointBounds = window.L.latLngBounds([lat, lng], [lat, lng]);
      window.SheetDrag.flyToBoundsInVisibleMap(pointBounds, { maxZoom: targetZoom, duration: 0.65 });
    } else {
      map.flyTo([lat, lng], targetZoom, { duration: 0.65 });
    }
    highlightMarkerOnMap(lat, lng, row);
  }

  function clearFeatureLayerHighlight() {
    if (_highlightedFeatureTemporary && _highlightedFeatureLayer && map.hasLayer(_highlightedFeatureLayer)) {
      map.removeLayer(_highlightedFeatureLayer);
    } else if (_highlightedFeatureLayer && _highlightedFeatureLayer.setStyle && _highlightedFeatureStyle) {
      _highlightedFeatureLayer.setStyle(_highlightedFeatureStyle);
    }
    _highlightedFeatureLayer = null;
    _highlightedFeatureStyle = null;
    _highlightedFeatureTemporary = false;
  }

  /* ── Highlight row from map click ── */
  function highlightRowByLatLng(lat, lng) {
    var content = document.getElementById('at-sheet-content');
    if (!content) return;

    content.querySelectorAll('.at-row').forEach(function (row) {
      var rlat = parseFloat(row.dataset.lat);
      var rlng = parseFloat(row.dataset.lng);
      if (isFinite(rlat) && isFinite(rlng) && Math.abs(rlat - lat) < 0.001 && Math.abs(rlng - lng) < 0.001) {
        row.classList.add('at-row-active');
        row.scrollIntoView({ behavior: 'smooth', block: 'center' });
      } else {
        row.classList.remove('at-row-active');
      }
    });
  }
  window.highlightAttrRow = highlightRowByLatLng;

  /* ── WMS GetFeatureInfo ── */
  function enableWmsClick(toggleId) {
    disableWmsClick();
    _wmsClickHandler = function (e) {
      fetchWmsFeatureInfo(e.latlng, toggleId);
    };
    map.on('click', _wmsClickHandler);
  }

  function disableWmsClick() {
    if (_wmsClickHandler) {
      map.off('click', _wmsClickHandler);
      _wmsClickHandler = null;
    }
  }

  function fetchWmsFeatureInfo(latlng, toggleId) {
    _wmsQueryLatLng = latlng ? { lat: latlng.lat, lng: latlng.lng } : null;
    var zoom = map.getZoom();
    var size = map.getSize();
    var point = map.latLngToContainerPoint(latlng);

    var layerMap = {
      toggleFaultLayer: { url: 'https://tanahair.indonesia.go.id/demnas/rest/services/Demnas_Infrastruktur/MapServer', layers: '0' },
      toggleKrbGunungApi: { url: 'https://tanahair.indonesia.go.id/demnas/rest/services/Demnas_GunungApi/MapServer', layers: '0' },
      toggleKrbTitik: { url: 'https://tanahair.indonesia.go.id/demnas/rest/services/Demnas_GunungApi/MapServer', layers: '1' },
      togglePetaGeologi: { url: 'https://tanahair.indonesia.go.id/demnas/rest/services/Demnas_Geologi/MapServer', layers: '0' },
      toggleGeostruktur: { url: 'https://tanahair.indonesia.go.id/demnas/rest/services/Demnas_Geologi/MapServer', layers: '1' },
      togglePatahanAktif: { url: 'https://tanahair.indonesia.go.id/demnas/rest/services/Demnas_Geologi/MapServer', layers: '2' },
      toggleLikuifaksi: { url: 'https://tanahair.indonesia.go.id/demnas/rest/services/Demnas_Geologi/MapServer', layers: '3' },
      toggleKarst: { url: 'https://tanahair.indonesia.go.id/demnas/rest/services/Demnas_Geologi/MapServer', layers: '4' },
      toggleWorldPlatesLayer: { url: 'https://earthquake.usgs.gov/arcgis/services/eqcenter/MapServer/WMSServer', layers: '0' },
      toggleFsvaLayer: { url: 'https://geoportal.badanpangan.go.id/geoserver/palapa/wms', layers: 'palapa:FSVA_2025' }
    };

    var cfg = layerMap[toggleId];
    if (!cfg) return;

    var params = [
      'SERVICE=WMS', 'VERSION=1.1.1', 'REQUEST=GetFeatureInfo',
      'LAYERS=' + cfg.layers, 'QUERY_LAYERS=' + cfg.layers,
      'INFO_FORMAT=application/json', 'FEATURE_COUNT=10',
      'SRS=EPSG:4326',
      'BBOX=' + (latlng.lng - 0.5) + ',' + (latlng.lat - 0.5) + ',' + (latlng.lng + 0.5) + ',' + (latlng.lat + 0.5),
      'WIDTH=' + size.x, 'HEIGHT=' + size.y,
      'X=' + Math.round(point.x), 'Y=' + Math.round(point.y)
    ];

    var url = cfg.url + (cfg.url.indexOf('?') === -1 ? '?' : '&') + params.join('&');

    var content = document.getElementById('at-sheet-content');
    if (content) content.innerHTML = '<div class="at-loading">Memuat data...</div>';

    fetch(url)
      .then(function (r) { return r.json(); })
      .then(function (data) {
        if (data && data.features && data.features.length > 0) {
          renderWmsResults(data.features);
        } else {
          if (content) content.innerHTML = '<div class="at-empty">Tidak ada data atribut di lokasi ini.</div>';
        }
      })
      .catch(function () {
        if (content) content.innerHTML = '<div class="at-empty">Gagal memuat data atribut.</div>';
      });
  }

  function renderWmsResults(features) {
    var content = document.getElementById('at-sheet-content');
    if (!content) return;
    var sheet = document.getElementById('attr-table-sheet');
    if (sheet) sheet.classList.add('at-table-scroll-mode');
    var allProps = {};
    features.forEach(function (f) {
      var attrs = f.attributes || f.properties || {};
      for (var k in attrs) allProps[k] = 1;
    });
    var props = Object.keys(allProps);

    var html = '';
    html += '<div class="at-controls"><div class="at-info">' + features.length + ' fitur ditemukan</div></div>';
    html += '<div class="at-table-wrap">';
    html += '<table class="at-table">';
    html += '<thead><tr>';
    props.forEach(function (p) { html += '<th>' + escAttr(p) + '</th>'; });
    html += '</tr></thead><tbody>';
    features.forEach(function (f, i) {
      var attrs = f.attributes || f.properties || {};
      // Baris WMS juga diberi kelas .at-row dan data-idx supaya handler klik
      // yang sama berlaku. Sebelumnya baris ini tanpa handler sama sekali,
      // jadi klik di tabel hasil GetFeatureInfo tidak melakukan apa pun.
      html += '<tr class="at-row" data-idx="' + i + '"' + (_wmsQueryLatLng ? ' data-lat="' + _wmsQueryLatLng.lat + '" data-lng="' + _wmsQueryLatLng.lng + '"' : '') + '>';
      props.forEach(function (p) { html += '<td title="' + escAttr(attrs[p]) + '">' + escAttr(attrs[p]) + '</td>'; });
      html += '</tr>';
    });
    html += '</tbody></table></div>';

    content.innerHTML = html;
    if (typeof window.RKEnsureAttrTableAd === 'function') window.RKEnsureAttrTableAd(content);

    // GetFeatureInfo tidak mengembalikan geometri per fitur. Simpan lokasi
    // query agar barisnya tetap bisa mengarahkan peta dan menandai titiknya.
    _currentFeatures = features;
    if (_wmsQueryLatLng) features.forEach(function (feature) { feature._latlng = [_wmsQueryLatLng.lat, _wmsQueryLatLng.lng]; });
    content.querySelectorAll('.at-row').forEach(function (row) {
      row.addEventListener('click', function () {
        var idx = parseInt(row.dataset.idx, 10);
        if (!isFinite(idx)) return;
        content.querySelectorAll('.at-row-active').forEach(function (r) {
          r.classList.remove('at-row-active');
        });
        var feature = features[idx];
        if (!feature) return;
        row.classList.add('at-row-active');
        focusFeatureRowOnMap(feature, row);
      });
    });
  }

  /* ── Unified Attribute Table Picker ── */
  function isRasterPickerLayer(toggleId) {
    var config = ATTR_LAYER_REGISTRY[toggleId];
    if (config) return config.type === 'raster';
    if (toggleId.indexOf('toggleFu') === 0 && window.getFuLayerDefs) {
      return !!window.getFuLayerDefs()[toggleId];
    }
    return false;
  }

  function attrPickerBadge(toggleId) {
    if (WMS_ATTR_REGISTRY[toggleId]) return { label: 'WMS', cls: 'badge-wms' };
    if (toggleId.indexOf('opt-') === 0 || toggleId.indexOf('optp-') === 0 || toggleId.indexOf('opth-') === 0 || toggleId.indexOf('kategori-opt-') === 0) return { label: 'ArcGIS', cls: 'badge-arcgis' };
    var cfg = ATTR_LAYER_REGISTRY[toggleId];
    var t = cfg && cfg.type ? cfg.type : '';
    if (isRasterPickerLayer(toggleId)) return { label: 'Raster', cls: 'badge-raster' };
    if (cfg && cfg.sourceType === 'dss') return { label: 'DSS', cls: 'badge-dss' };
    if (t === 'cluster') return { label: 'Cluster', cls: 'badge-cluster' };
    if (t === 'dss') return { label: 'DSS', cls: 'badge-dss' };
    if (t === 'feature' || t === 'vector') return { label: 'Feature', cls: 'badge-feature' };
    return { label: 'Vektor', cls: 'badge-vektor' };
  }

  function collectAttrPickerItems() {
    var catalog = typeof window.getLayerCatalogData === 'function' ? window.getLayerCatalogData() : null;
    var items = [];
    if (!catalog) return items;
    var seen = {};
    function pushLayer(id, label, catName) {
      if (!id || seen[id] || !hasAttrSupport(id)) return;
      seen[id] = true;
      items.push({ id: id, label: label || id, cat: catName || '' });
    }
    catalog.forEach(function (cat) {
      if (cat.type === 'basemap') return;
      var catName = cat.cat || '';
      (cat.subcats || []).forEach(function (sc) {
        (sc.layers || []).forEach(function (l) { pushLayer(l.id, l.label, catName); });
      });
      (cat.layers || []).forEach(function (l) { pushLayer(l.id, l.label, catName); });
      (cat.groups || []).forEach(function (g) {
        (g.layers || []).forEach(function (l) { pushLayer(l.id, l.label, catName); });
      });
    });
    return items;
  }

  function openAttrTablePicker() {
    var sheet = document.getElementById('attr-table-sheet');
    if (!sheet) return;
    sheet.classList.remove('at-table-scroll-mode');
    _loadToken++;
    releasePickerLayer();
    disableWmsClick();
    _currentLayer = null;
    _currentFeatures = [];
    _searchQuery = '';

  // Judul sheet tetap sama supaya konsisten dengan tampilan satu tabel.
  setAttrSheetTitle();
  var backBtn = document.getElementById('atSheetBackBtn');
  // Sedang menampilkan daftar, jadi tombol "kembali ke daftar" disembunyikan.
  if (backBtn) backBtn.style.display = 'none';

    _attrTableOpen = true;
    _attrTableMinimized = false;
    openAttrTableShell();

    var items = collectAttrPickerItems().map(function (it) {
      var b = attrPickerBadge(it.id);
      it.badge = b;
      it.labelLc = (it.cat + ' ' + it.label).toLowerCase();
      return it;
    });
    var content = document.getElementById('at-sheet-content');
    if (!content) return;

    var cats = [];
    var types = [];
    items.forEach(function (it) {
      if (it.cat && cats.indexOf(it.cat) === -1) cats.push(it.cat);
      if (types.indexOf(it.badge.label) === -1) types.push(it.badge.label);
    });
    cats.sort(function (a, b) { return a.localeCompare(b, 'id'); });
    types.sort(function (a, b) { return a.localeCompare(b, 'id'); });

    // Tanpa subjudul: daftar ini bukan satu layer, jadi nama layer tidak
    // berlaku. Jumlah tabel sudah tampil sendiri di baris info di bawah.
    var html = '<div class="at-picker-toolbar">' +
      '<input type="text" class="at-picker-search" id="atPickerSearch" placeholder="Cari layer…" autocomplete="off">' +
      '<div class="at-picker-filters">' +
        '<select class="at-picker-select" id="atPickerCat" aria-label="Filter kategori"><option value="">Semua kategori</option>' +
          cats.map(function (c) { return '<option value="' + escAttr(c) + '">' + escAttr(c) + '</option>'; }).join('') +
        '</select>' +
        '<select class="at-picker-select" id="atPickerType" aria-label="Filter tipe"><option value="">Semua tipe</option>' +
          types.map(function (t) { return '<option value="' + escAttr(t) + '">' + escAttr(t) + '</option>'; }).join('') +
        '</select>' +
        '<select class="at-picker-select" id="atPickerSort" aria-label="Urutkan">' +
          '<option value="name-asc" selected>Nama A–Z</option>' +
          '<option value="name-desc">Nama Z–A</option>' +
          '<option value="cat-asc">Kategori</option>' +
        '</select>' +
      '</div>' +
      '</div>';
    html += '<div class="at-info" id="atPickerCount">' + items.length + ' layer</div>';
    html += '<ul class="at-picker-list" id="atPickerList"></ul>';
    html += '<div class="at-picker-empty" id="atPickerEmpty" style="display:none">Tidak ada layer cocok</div>';
    content.innerHTML = html;

    function renderPickerList() {
      var q = (search.value || '').trim().toLowerCase();
      var catSel = (catF && catF.value) || '';
      var typeSel = (typeF && typeF.value) || '';
      var sortSel = (sortF && sortF.value) || 'name-asc';

      var filtered = items.filter(function (it) {
        if (q && it.labelLc.indexOf(q) === -1) return false;
        if (catSel && it.cat !== catSel) return false;
        if (typeSel && it.badge.label !== typeSel) return false;
        return true;
      });
      filtered.sort(function (a, b) {
        var rasterOrder = Number(isRasterPickerLayer(a.id)) - Number(isRasterPickerLayer(b.id));
        if (rasterOrder !== 0) return rasterOrder;
        if (sortSel === 'name-desc') return b.label.localeCompare(a.label, 'id');
        if (sortSel === 'cat-asc') {
          var c = (a.cat || '').localeCompare(b.cat || '', 'id');
          return c !== 0 ? c : a.label.localeCompare(b.label, 'id');
        }
        return a.label.localeCompare(b.label, 'id');
      });

      list.innerHTML = filtered.map(function (it) {
        return '<li class="at-picker-item" data-picker-id="' + escAttr(it.id) + '">' +
          '<span class="at-picker-label">' + escAttr(it.label) + (it.cat ? ' <span class="at-info">· ' + escAttr(it.cat) + '</span>' : '') + '</span>' +
          '<span class="at-picker-badge ' + it.badge.cls + '">' + it.badge.label + '</span></li>';
      }).join('');

      list.querySelectorAll('.at-picker-item').forEach(function (li) {
        li.addEventListener('click', function () {
          var id = li.getAttribute('data-picker-id');
          if (!id) return;
          releasePickerLayer();
          if (!pickerLayerActive(id)) {
            setPickerLayerActive(id, true);
            _pickerLayerId = id;
          }
          if (isWmsAttrLayer(id)) openWmsAttrTable(id);
          else openAttrTableForLayer(id);
        });
      });

      var count = document.getElementById('atPickerCount');
      if (count) count.textContent = filtered.length + ' layer';
      var empty = document.getElementById('atPickerEmpty');
      if (empty) empty.style.display = filtered.length ? 'none' : '';
    }

    var search = document.getElementById('atPickerSearch');
    var catF = document.getElementById('atPickerCat');
    var typeF = document.getElementById('atPickerType');
    var sortF = document.getElementById('atPickerSort');
    var list = document.getElementById('atPickerList');

    if (search) search.addEventListener('input', renderPickerList);
    if (catF) catF.addEventListener('change', renderPickerList);
    if (typeF) typeF.addEventListener('change', renderPickerList);
    if (sortF) sortF.addEventListener('change', renderPickerList);
    if (list) renderPickerList();

    if (_highlightMarker) { map.removeLayer(_highlightMarker); _highlightMarker = null; }
    clearFeatureLayerHighlight();
  }
  window.openAttrTablePicker = openAttrTablePicker;

  /* ── Sheet Controls ──
     State buka/minimal pindah ke assets/js/sheet-drag.js. Hook onClose
     tetap memegang pembersihan khusus Atribut Tabel: menaikkan token
     permintaan supaya hasil query yang sedang berjalan dibatalkan,
     melepas klik WMS, melepas lapisan pemilih, dan menghapus marker
     sorotan. */
  window.SheetDrag && window.SheetDrag.register('attr', {
    el: 'attr-table-sheet',
    openClass: 'attr-table-sheet-open',
    minClass: 'attr-table-sheet-minimized',
    bodyOpen: 'attr-table-sheet-open',
    bodyMin: 'attr-table-sheet-minimized',
    handle: '.at-sheet-handle',
    header: '.at-sheet-head',
    minButton: '.at-sheet-minimize',
    labelMin: 'Minimalkan',
    labelOpen: 'Perluas Atribut Tabel',
    /* Dua variabel lokal ini masih dibaca refreshAttrTable() dan beberapa
       jalur buka di berkas ini. Schreiber disinkronkan di sini supaya
       tidak jadi sumber kebenaran kedua yang bisa melenceng. */
    onOpen: function () { _attrTableOpen = true; _attrTableMinimized = false; },
    onMinimize: function (min) { _attrTableMinimized = min === true; },
    onClose: function () {
      _attrTableOpen = false;
      _attrTableMinimized = false;
      _loadToken++;
      disableWmsClick();
      releasePickerLayer();
      _currentLayer = null;
      _currentFeatures = [];
      _searchQuery = '';
      var backBtn = document.getElementById('atSheetBackBtn');
      if (backBtn) backBtn.style.display = 'none';
      if (_highlightMarker) { map.removeLayer(_highlightMarker); _highlightMarker = null; }
      clearFeatureLayerHighlight();
    }
  });

  function openAttrTable() { if (window.SheetDrag) window.SheetDrag.buka('attr'); }
  function closeAttrTableSheet() { if (window.SheetDrag) window.SheetDrag.close('attr'); }
  function minimizeAttrTableSheet() { if (window.SheetDrag) window.SheetDrag.toggleMinimize('attr'); }
  function restoreAttrTableSheet() { if (window.SheetDrag) window.SheetDrag.restore('attr'); }
  function toggleAttrTableSheet() {
    if (!window.SheetDrag) return;
    /* Tiga cabang seperti versi lama: dari chip dipulihkan dulu, dari
       sheet yang terbuka ditutup, dan kalau belum ada layer yang
       dipilih maka yang dibuka adalah pemilih layer. */
    if (window.SheetDrag.isMinimized('attr')) window.SheetDrag.restore('attr');
    else if (window.SheetDrag.isOpen('attr')) window.SheetDrag.close('attr');
    else if (_currentLayer) window.SheetDrag.buka('attr');
    else openAttrTablePicker();
  }
  window.openAttrTable = openAttrTable;
  window.closeAttrTableSheet = closeAttrTableSheet;
  window.minimizeAttrTableSheet = minimizeAttrTableSheet;
  window.restoreAttrTableSheet = restoreAttrTableSheet;
  window.toggleAttrTableSheet = toggleAttrTableSheet;

  /* ── Check if layer has attr support ── */
  function hasAttrSupport(toggleId) {

    if (toggleId.indexOf('opt-') === 0 && window.OPT_ATTR_DATA && window.OPT_ATTR_DATA[toggleId]) return true;
    if (toggleId.indexOf('optp-') === 0 && window.OPTP_ATTR_DATA && window.OPTP_ATTR_DATA[toggleId]) return true;
    if (toggleId.indexOf('opth-') === 0 && window.OPTH_ATTR_DATA && window.OPTH_ATTR_DATA[toggleId]) return true;
    if (window.KATEGORI_OPT_ATTR_DATA && window.KATEGORI_OPT_ATTR_DATA[toggleId]) return true;
    if (toggleId.indexOf('toggleFu') === 0 && window.getFuLayerDefs && window.getFuLayerDefs()[toggleId]) return true;
    // Entri hasil registerDynamicAttrTable (layer unggahan GeoData).
    if (DYNAMIC_ATTR_REGISTRY[toggleId]) return true;
    return !!(ATTR_LAYER_REGISTRY[toggleId] || WMS_ATTR_REGISTRY[toggleId]);
  }
  window.hasAttrSupport = hasAttrSupport;

  /* ── Check if WMS layer ── */
  function isWmsAttrLayer(toggleId) {
    return !!WMS_ATTR_REGISTRY[toggleId];
  }
  window.isWmsAttrLayer = isWmsAttrLayer;

  /* ── Refresh current table if open ── */
  function refreshAttrTable() {
    if (_attrTableOpen && _currentLayer && !_currentLayer.isWms) {
      loadFeatures();
    }
  }
  window.refreshAttrTable = refreshAttrTable;

})();
