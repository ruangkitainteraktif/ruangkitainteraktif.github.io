/* ── TransJakarta — Koridor Transportasi Umum (2026) ──
 *
 * Dua layer dari satu FeatureServer:
 *   /0  Bus Stops  point
 *   /1  Bus Routes polyline
 *
 * TIGA TEMUAN YANG MENENTUKAN CARA KERJA MODUL INI. Semuanya diuji
 * langsung ke endpoint, bukan diasumsikan, karena tiga asumsi yang
 * paling wajar ternyata salah:
 *
 * 1. TIDAK ADA TILE. exportTilesAllowed=False dan /tile/... membalas
 *    400 di semua zoom. Jadi L.tileLayer mustahil, dan WMTS/vektor-tile
 *    juga tidak ada. Satu-satunya jalan adalah L.esri.featureLayer, yang
 *    memang querying REST per viewport -- cocok, karena datanya kecil:
 *    24 fitur, bukan nation-scale.
 *
 * 2. CORS AMAN TANPA PROXY. Server meng-echo Access-Control-Allow-Origin
 *    dari origin permintaan, jadi fetch langsung dari browser berhasil.
 *    Proxy kta-cors-proxy milik repo ini sengaja TIDAK dipakai di jalur
 *    utama. Ia tetap dipertahankan sebagai cadangan, karena server bisa
 *    berubah sewaktu-waktu tanpa pemberitahuan -- lihat ambilJson().
 *
 * 3. PROYEKTI SERVER BUKAN 3857. Data native-nya UTM zone 48S (WKID
 *    32748), sedangkan peta web ini 3857. Leaflet/esri-leaflet melakukan
 *    konversi sendiri untuk geometry, jadi TIDAK ADA proj4 yang perlu
 *    dimuat. Yang penting: selalu minta outSR=4326, dan tambahkan
 *    geometryPrecision supaya payload tidak membengkak. Tanpa precision,
 *    satu koridor punya ribuan titik desimal panjang; dengan precision 5
 *    (kira-kira 1 meter), turun jadi ~18 KB per koridor.
 *
 * KORIDOR DISIMPAN SEBAGAI STRING DI SERVER, BUKAN ANGKA. Field KORIDOR
 * bertipe esriFieldTypeString, jadi tidak boleh di-bandingkan dengan > 0
 * atau diurutkan secara numerik tanpa parse lebih dulu. Urutan koridor
 * di sheet sengaja diurutkan dengan parseInt, bukan sesuai urutan string
 * -- kalau tidak, koridor 10 dan 11 akan muncul sebelum koridor 2.
 *
 * 24 fitur = 12 koridor x 2 arah, dan setiap koridor punya dua record
 * dengan JURUSAN yang saling berlawanan ("KOTA - BLOK M" dan
 * "BLOK M - KOTA"). Sheet menjumlahkan keduanya jadi satu baris, karena
 * yang dilihat pengguna adalah satu koridor utuh, bukan dua arah.
 */
(function () {
  'use strict';

  var DASAR = 'https://services8.arcgis.com/mpSDBlkEzjS62WgX/ArcGIS/rest/services/TransJakarta_Network/FeatureServer/';
  var DATA_JALUR_DASHBOARD = 'assets/data/transjakarta-dashboard-routes.geojson';
  var DASAR_JAKARTASATU = 'https://jakartasatu.jakarta.go.id/server/rest/services/JakartaSatu/Transjakarta/MapServer/';
  var DASAR_JANGKAUAN_TJ = 'https://services5.arcgis.com/h1YxcBX0SJlA4Mtf/arcgis/rest/services/JANGKAUAN_TRANSJAKARTA_KARINA/FeatureServer/';
  var DATA_TRANSPORTASI_JAKARTA = 'https://gis-dpmptsp.jakarta.go.id/arcgis/rest/services/Hosted/Transportasi_Umum_Jakarta_v2/FeatureServer/0/query';
  var DASAR_JALAN_JAKARTASATU = 'https://jakartasatu.jakarta.go.id/server/rest/services/JakartaSatu/Peta_Jalan/MapServer/';
  var ID_HALTE = 0;
  var ID_JALUR = 0;
  var ID_JALUR_JAKARTASATU = 1;

  var PROXY = 'https://kta-cors-proxy.ms-ruang-imajinasi.workers.dev/?url=';

  var FIELD_JALUR = ['route_short_name', 'route_long_name', 'route_desc', 'route_type', 'route_type_text', 'route_color', 'route_text_color', 'Shape__Length'];
  var WARNA_DEFAULT = '#94a3b8';

  /* Z pane. Peta dibuat dengan preferCanvas:true (map-core.js), jadi
   * bringToFront() tidak mengubah urutan DOM -- urutan hanya bisa
   * dikendalikan lewat pane.
   *
   * 100  batnasPane   = hillshade + batimetri (bringToBack)
   * 400  overlayPane  = layer vektor biasa
   * 455  lbsVtPane    = vektor tile pertanian
   * 430  (dipakai di sini, di atas overlayPane, di bawah lbsVtPane)
   * 2000 labelsPane  = label basemap, selalu paling atas
   *
   * Dipilih di atas terrain/hillshade supaya jalur tidak hilang di
   * bawahnya, dan di bawah label supaya nama jalan tetap terbaca. */
  var Z_PANE = 430;

  /* Halte memakai pane sendiri, satu tingkat di atas jalur.
   *
   * Alasannya bukan sekadar "supaya kelihatan". Dengan pane yang sama,
   * urutan gambar hanya bergantung pada urutan penambahan layer -- dan
   * urutan itu berubah begitu salah satu dinyalakan lewat toggle
   * terpisah. Akibatnya titik halte bisa tertimpa garis koridor,
   * persis di tempat orang justru butuh melihatnya. Pane terpisah
   * menutup masalah itu secara permanen, bukan bergantung pada urutan
   * penambahan yang bisa berubah sewaktu-waktu. */
  var Z_PANE_HALTE = 431;

  /* 12 koridor. Warna dipilih per hue agar mudah dibedakan pasangkan
   * dua garis bersebelahan, dan seluruhnya brightness tinggi supaya
   * tetap terbaca di atas peta satelit dan terrain, bukan cuma di atas
   * basemap terang.
   *
   * "halo" adalah garis luar putih transparan. Tanpa itu, koridor
   * berwarna terang yang lewat di atas jalan abu-abu atau area hijau
   * rastafel ownership jadi sulit dibaca -- dan yang penting, dua
   * koridor yang bersilangan di pusat kota akan terlihat sebagai satu
   * gumpalan. */
  var KORIDOR = {
    '1':  { nama: 'Koridor 1', line: '#ff4d6d', halo: 'rgba(255,255,255,.85)' },
    '2':  { nama: 'Koridor 2', line: '#ff7a18', halo: 'rgba(255,255,255,.85)' },
    '3':  { nama: 'Koridor 3', line: '#ffc300', halo: 'rgba(60,40,0,.85)' },
    '4':  { nama: 'Koridor 4', line: '#7ed321', halo: 'rgba(0,50,0,.85)' },
    '5':  { nama: 'Koridor 5', line: '#00e5a0', halo: 'rgba(0,50,35,.85)' },
    '6':  { nama: 'Koridor 6', line: '#22d3ee', halo: 'rgba(0,40,50,.85)' },
    '7':  { nama: 'Koridor 7', line: '#3b82f6', halo: 'rgba(255,255,255,.85)' },
    '8':  { nama: 'Koridor 8', line: '#a855f7', halo: 'rgba(255,255,255,.85)' },
    '9':  { nama: 'Koridor 9', line: '#f472b6', halo: 'rgba(60,0,35,.85)' },
    '10': { nama: 'Koridor 10', line: '#ffd60a', halo: 'rgba(60,40,0,.85)' },
    '11': { nama: 'Koridor 11', line: '#5eead4', halo: 'rgba(0,50,45,.85)' },
    '12': { nama: 'Koridor 12', line: '#c084fc', halo: 'rgba(45,0,60,.85)' }
  };

  var KODE_URUT = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12'];

  var layerJalur = null;
  var layerJalurGTFS = null;
  var layerJalurJakartaSatu = null;
  var layerHalte = null;
var tableFocusHalteLayer = null;
  var layerJangkauan500 = null;
  var layerJangkauan1000 = null;
  var layerBangunanUsaha = null;
  var layerAntarmoda = null;
  var cacheJalur = null;
  var cacheJalurGTFS = null;
  var promiseJalurGTFS = null;
  var cacheHalte = null;
  var cacheAntarmoda = null;
  var cacheJangkauanTJ = null;
  var promiseJangkauanTJ = null;
  var visibleJalur = false;
  var visibleJalurGTFS = false;
  var selectedGTFSRouteId = null;
  var visibleJalurJakartaSatu = false;
  var visibleHalte = false;
  var visibleAntarmoda = false;
  var visibleJangkauan500 = false;
  var visibleJangkauan1000 = false;
  var visibleBangunanUsaha = false;
  var visibleBusRealtime = false;
  var busRealtimeClient = null;
  var busRealtimeLayer = null;
  var busRealtime = Object.create(null);
  var busRealtimeStatus = 'mati';
  var busRealtimeLastAt = 0;
  var busRealtimeSeen = 0;
  var BUS_REALTIME_URL = 'wss://mqtt.tj.co.id:8084/mqtt';
  var BUS_REALTIME_TOPIC = '/mobile_armada/#';
  var BUS_REALTIME_STALE_MS = 45000;
  var BUS_REALTIME_REMOVE_MS = 120000;
  var moduleActive = false;
  var promiseMuatData = null;
  var koridorTerpilih = null;
  var koridorDisorot = null;
  var jenisDisorot = null;

  /* Sheet harus terbuka saat layer dinyalakan, tapi TIDAK boleh memaksa
   * buka ulang setelah user menutup manual. Tanpa flag ini, toggle
   * on-off-on akan selalu membHoyat sheet ke layar even kalau user
   * sengaja menutupnya. */
  var userTutupSheet = false;

  /* Peta sudah pernah terbang ke jaringan jalur. Mencegah pola
   * toggle on-off-on Terbang berulang kali dan mengubah posisi kerja
   * pengguna di peta tanpa diminta. */
  var sudahTerbang = false;

  var state = {
    dimuat: false,
    gagal: false,
    ringkas: [],
    ringkasJakartaSatu: [],
    sumberJalurSekunder: 'JakartaSatu',
    jalurSekunderFallback: false,
    totalKm: 0,
    halte: null,
    halteError: false,
    jangkauanTJ: null,
    jangkauanTJError: '',
    antarmoda: 0,
    antarmodaError: '',
    gtfsError: '',
    ringkasGTFS: [],
    filter: { q: '', kategori: 'all', jenis: {}, sumber: 'all' }
  };

  function normalizeLayanan(v) {
    var s = String(v == null ? '' : v).trim();
    if (!s) return 'Layanan umum';
    var lower = s.toLowerCase();
    if (lower.indexOf('brt') !== -1 || lower.indexOf('bus rapid transit') !== -1) return 'BRT';
    if (lower.indexOf('feeder') !== -1) return 'Feeder';
    if (lower.indexOf('mikro') !== -1 || lower.indexOf('micro') !== -1) return 'Mikrotrans';
    if (lower.indexOf('non-brt') !== -1 || lower.indexOf('non brt') !== -1) return 'Non-BRT';
    if (lower.indexOf('angkot') !== -1 || lower.indexOf('bus') !== -1) return 'Bus';
    if (lower.indexOf('transit') !== -1) return 'Transit';
    return s;
  }

  function opsiJenisLayanan() {
    var map = {};
    state.ringkas.forEach(function (r) {
      var label = normalizeLayanan(r.tipe || 'Layanan umum');
      map[label] = (map[label] || 0) + 1;
    });
    return Object.keys(map).sort(function (a, b) {
      return a.localeCompare(b, 'id');
    });
  }

  function siapkanFilterJenis() {
    var opsi = opsiJenisLayanan();
    if (!state.filter.jenis) state.filter.jenis = {};
    opsi.forEach(function (jenis) {
      if (typeof state.filter.jenis[jenis] !== 'boolean') state.filter.jenis[jenis] = true;
    });
    Object.keys(state.filter.jenis).forEach(function (jenis) {
      if (opsi.indexOf(jenis) === -1) delete state.filter.jenis[jenis];
    });
    return opsi;
  }

  function cocokFilterKoridor(r) {
    var q = (state.filter.q || '').trim().toLowerCase();
    var nama = (r.nama || '').toLowerCase();
    var kode = String(r.kode || '').toLowerCase();
    var tipe = normalizeLayanan(r.tipe || 'Layanan umum');

    if (q) {
      var haystack = [nama, kode, tipe, (r.ruas || []).join(' ')].join(' ').toLowerCase();
      if (haystack.indexOf(q) === -1) return false;
    }

    return true;
  }

  function filterFeatureByState(f) {
    var p = f && f.properties ? f.properties : {};
    var q = (state.filter.q || '').trim().toLowerCase();
    var tipe = normalizeLayanan(p.route_type_text || p.route_desc || p.Type || 'Layanan umum');
    var haystack = [
      p.route_short_name || '',
      p.KORIDOR || '',
      p.route_long_name || '',
      p.JURUSAN || '',
      p.route_desc || '',
      p.route_info || '',
      p.stop_name || '',
      p.NAMA || '',
      tipe
    ].join(' ').toLowerCase();

    if (q && haystack.indexOf(q) === -1) return false;
    return true;
  }

  function fiturTerfilterJalur() {
    if (!cacheJalur || !cacheJalur.features) return { type: 'FeatureCollection', features: [] };
    var fitur = cacheJalur.features.filter(function (f) {
      return filterFeatureByState(f);
    });
    /* Klik baris memilih satu koridor dan meredupkan koridor lain. */
    if (koridorTerpilih) fitur = fitur.filter(function (f) { return kunciKoridor((f.properties || {}).KORIDOR) === koridorTerpilih; });
    return {
      type: 'FeatureCollection',
      features: fitur
    };
  }

  function refreshLayerJalur() {
    if (!cacheJalur) return;
    var fitur = fiturTerfilterJalur().features;
    function muatKeLayer(layer, jakartaSatu) {
      if (!layer) return;
      var data = {
        type: 'FeatureCollection',
        features: fitur.filter(function (f) {
          var tambahan = (f.properties || {}).__rangkumanRoute === false;
          return tambahan === jakartaSatu;
        })
      };
      layer.halo.clearLayers();
      layer.utama.clearLayers();
      layer.halo.addData(data);
      layer.utama.addData(data);
    }
    if (visibleJalur) muatKeLayer(layerJalur, false);
    if (visibleJalurJakartaSatu) muatKeLayer(layerJalurJakartaSatu, true);
    refreshStyleKoridorTerpilih();
  }

  function fiturTerfilterHalte() {
    if (!cacheHalte || !cacheHalte.features) return { type: 'FeatureCollection', features: [] };
    return {
      type: 'FeatureCollection',
      features: cacheHalte.features.filter(filterFeatureByState)
    };
  }

  function esc(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;' }[c];
    });
  }

  function nomor(n) {
    return Number(n || 0).toLocaleString('id-ID');
  }

  /* KORIDOR dari server bisa bernapas/spasi di beberapa baris halte.
   * Semua akses ke tabel warna HARUS lewat fungsi ini, bukan langsung
   * mengindeks KORIDOR[v], kalau tidak koridor dengan spasi akan
   * jatuh ke warna abu-abu tanpa alasan yang kelihatan. */
  function kunciKoridor(v) {
    return String(v == null ? '' : v).trim();
  }

  function infoKoridor(v) {
    return KORIDOR[kunciKoridor(v)] || null;
  }

  function warnaKoridor(v) {
    var f = cacheJalur && cacheJalur.features || [];
    for (var i = 0; i < f.length; i++) {
      var p = f[i].properties || {};
      if (kunciKoridor(p.KORIDOR) === kunciKoridor(v) && /^[0-9a-f]{6}$/i.test(p.route_color || '')) return '#' + p.route_color;
    }
    var info = infoKoridor(v);
    if (info) return info.line;
    return WARNA_DEFAULT;
  }

  function warnaFiturJalur(f) {
    var p = f && f.properties || {};
    var mentah = String(p.route_color || '').trim().replace(/^#/, '');
    return /^[0-9a-f]{6}$/i.test(mentah) ? '#' + mentah : warnaKoridor(p.KORIDOR);
  }

  function haloKoridor(v) {
    var info = infoKoridor(v);
    return info ? info.halo : 'rgba(255,255,255,.8)';
  }

  function getStyleJalur(f, selectedKode) {
    var p = f && f.properties || {};
    var kode = kunciKoridor(p.KORIDOR);
    var tipe = normalizeLayanan(p.route_type_text || p.route_desc || p.Type || 'Layanan umum');
    var sorot = koridorDisorot ? kode === koridorDisorot : !!(jenisDisorot && tipe === jenisDisorot);
    var gtfsDipilih = p.__sumberRute === 'TransJakarta Network (GTFS)' && String(p.route_id || '') === String(selectedGTFSRouteId || '');
    var aktif = gtfsDipilih || sorot || !!(selectedKode != null ? (kode === selectedKode) : (kode === koridorTerpilih));
    return {
      color: aktif ? '#f97316' : warnaFiturJalur(f),
      weight: aktif ? 5.2 : 3.5,
      opacity: 1,
      lineCap: 'round',
      lineJoin: 'round'
    };
  }

  function getStyleHaloJalur(f, selectedKode) {
    var p = f && f.properties || {};
    var kode = kunciKoridor(p.KORIDOR);
    var tipe = normalizeLayanan(p.route_type_text || p.route_desc || p.Type || 'Layanan umum');
    var sorot = koridorDisorot ? kode === koridorDisorot : !!(jenisDisorot && tipe === jenisDisorot);
    var gtfsDipilih = p.__sumberRute === 'TransJakarta Network (GTFS)' && String(p.route_id || '') === String(selectedGTFSRouteId || '');
    var aktif = gtfsDipilih || sorot || !!(selectedKode != null ? (kode === selectedKode) : (kode === koridorTerpilih));
    return {
      color: aktif ? '#fff7ed' : haloKoridor(kode),
      weight: aktif ? 10 : 7,
      opacity: 0.95,
      lineCap: 'round',
      lineJoin: 'round'
    };
  }

  function refreshStyleKoridorTerpilih() {
    [layerJalur, layerJalurJakartaSatu].forEach(function (group) {
      if (!group) return;
      if (group.halo && group.halo.eachLayer) {
        group.halo.eachLayer(function (layer) {
          if (layer && layer.feature) layer.setStyle(getStyleHaloJalur(layer.feature));
        });
      }
      if (group.utama && group.utama.eachLayer) {
        group.utama.eachLayer(function (layer) {
          if (layer && layer.feature) layer.setStyle(getStyleJalur(layer.feature));
        });
      }
    });
  }

  function pilihKoridor(kode, opts) {
    var target = kunciKoridor(kode);
    koridorTerpilih = target || null;
    refreshLayerJalur();
    refreshStyleKoridorTerpilih();
    if (opts && opts.zoom !== false && target && cacheJalur && cacheJalur.features) {
      var feats = cacheJalur.features.filter(function (f) {
        return kunciKoridor((f.properties || {}).KORIDOR) === target;
      });
      if (feats.length) {
        var group = L.geoJSON({ type: 'FeatureCollection', features: feats });
        try {
          map.fitBounds(group.getBounds(), { padding: [36, 36], maxZoom: 15 });
        } catch (e) {} 
      }
    }
  }

  /* ── ambil data ──
   * outSR=4326 wajib supaya Leaflet bisa memplot hasilnya; tanpa itu
   * koordinatnya UTM 48S dan layer muncul di Samudra Hindia.
   * geometryPrecision=5 memangkas desimal yang tidak ada gunanya.
   */
  function urlQuery(id, params) {
    var q = ['where=1%3D1', 'returnGeometry=true', 'outSR=4326', 'geometryPrecision=5', 'f=json'];
    for (var i = 0; i < params.length; i++) q.push(params[i]);
    return DASAR + id + '/query?' + q.join('&');
  }

  function urlQueryJalur(params) {
    var q = ['where=1%3D1', 'returnGeometry=true', 'outSR=4326', 'geometryPrecision=5', 'f=json'];
    for (var i = 0; i < params.length; i++) q.push(params[i]);
    return DASAR_JALUR + ID_JALUR + '/query?' + q.join('&');
  }

  function urlQueryJakartaSatu(id, params) {
    var q = ['where=1%3D1', 'returnGeometry=true', 'outSR=4326', 'geometryPrecision=5', 'f=json'];
    for (var i = 0; i < params.length; i++) q.push(params[i]);
    return DASAR_JAKARTASATU + id + '/query?' + q.join('&');
  }

  function ambilJson(url) {
    return fetch(url, { headers: { Accept: 'application/json' } })
      .then(function (r) {
        if (!r.ok) throw new Error('HTTP ' + r.status);
        return r.json();
      })
      .catch(function () {
        /* Cadangan saja. Jalur utama hampir selalu berhasil karena
         * server meng-echo CORS header; proxy dipakai kalau ada yang
         * berubah di sisi server. */
        return fetch(PROXY + encodeURIComponent(url), { headers: { Accept: 'application/json' } })
          .then(function (r) {
            if (!r.ok) throw new Error('HTTP ' + r.status);
            return r.json();
          });
      });
  }

  /* esriJSON -> GeoJSON.
   *
   * INI BUKAN DETAIL KECIL. ArcGIS REST /query dengan returnGeometry=true
   * TIDAK mengembalikan GeoJSON, melainkan esriJSON, dan bentuknya beda
   * total:
   *
   *   polyline  { paths: [[ [x,y], [x,y] ]] }   (bukan "coordinates")
   *   point     { x: 106.8, y: -6.1 }          (bukan "coordinates")
   *
   * Leaflet hanya mencari kunci "coordinates". Kalau objek mentah
   * diteruskan apa adanya, L.geoJSON tidak melempar error -- dia diam,
   * karena "geometry" yang dia terima dianggap bukan geometri yang dia
   * kenal. Akibatnya layer tidak pernah muncul di peta, tanpa jejak
   * error di konsol, dan getBounds() mengembalikan batas yang tidak
   * masuk akal sehingga fitBounds juga tidak bergerak ke mana pun.
   *
   * Konversi dilakukan di sini, bukan lewat esri-leaflet, karena modul
   * ini memakai L.geoJSON untukcersuaikanwarnadan halo -- bukan
   * L.esri.featureLayer yang sudah mengonversi sendiri. */
  function esriRingsKeGeoJson(rings) {
    var polygons = [];
    var holes = [];
    function luasBertanda(ring) {
      var luas = 0;
      for (var i = 0; i < ring.length - 1; i++) {
        luas += ring[i][0] * ring[i + 1][1] - ring[i + 1][0] * ring[i][1];
      }
      return luas / 2;
    }
    function titikDiRing(titik, ring) {
      var diDalam = false;
      for (var i = 0, j = ring.length - 1; i < ring.length; j = i++) {
        var xi = ring[i][0], yi = ring[i][1];
        var xj = ring[j][0], yj = ring[j][1];
        var memotong = ((yi > titik[1]) !== (yj > titik[1]))
          && (titik[0] < (xj - xi) * (titik[1] - yi) / ((yj - yi) || 1e-12) + xi);
        if (memotong) diDalam = !diDalam;
      }
      return diDalam;
    }
    rings.forEach(function (ring) {
      var luas = luasBertanda(ring);
      /* ArcGIS menyimpan ring luar searah jarum jam dan lubang
       * berlawanan arah. Pisahkan dulu agar pulau-pulau buffer tidak
       * keliru dianggap sebagai lubang pada satu poligon besar. */
      if (luas < 0) polygons.push({ coordinates: [ring], luas: Math.abs(luas) });
      else holes.push(ring);
    });
    if (!polygons.length) {
      polygons = rings.map(function (ring) { return { coordinates: [ring], luas: Math.abs(luasBertanda(ring)) }; });
      holes = [];
    }
    holes.forEach(function (hole) {
      var target = null;
      polygons.forEach(function (polygon) {
        if (polygon.luas < (target ? target.luas : Infinity) && titikDiRing(hole[0], polygon.coordinates[0])) target = polygon;
      });
      if (target) target.coordinates.push(hole);
    });
    var coordinates = polygons.map(function (polygon) { return polygon.coordinates; });
    return coordinates.length === 1
      ? { type: 'Polygon', coordinates: coordinates[0] }
      : { type: 'MultiPolygon', coordinates: coordinates };
  }

  function esriGeometryKeGeoJson(g) {
    if (!g) return null;

    /* Sudah GeoJSON (mis. dari cache atau sumber lain) -> teruskan. */
    if (g.coordinates) return g;

    /* Polyline. Satu path = LineString, lebih dari satu = MultiLineString.
     * Layer Jalur di sini satu path per fitur (masing-masing arah), tapi
     * kasus MultiLineString tetap ditangani supaya modul tidak rapuh
     * kalau nanti server mengubah cara simpan geometri. */
    if (g.paths && g.paths.length) {
      if (g.paths.length === 1) {
        return { type: 'LineString', coordinates: g.paths[0] };
      }
      return { type: 'MultiLineString', coordinates: g.paths };
    }

    /* Point. srcPoint="web" berarti x/y sudahDegrees, bukan meter --
     * yang terjadi kalau outSR=4326 dipakai, dan itu yang kita minta. */
    if (g.x != null && g.y != null) {
      return { type: 'Point', coordinates: [g.x, g.y] };
    }

    /* Polygon / MultiPolygon, untuk kelengkapan. */
    if (g.rings && g.rings.length) {
      return esriRingsKeGeoJson(g.rings);
    }

    return null;
  }

  function featuresKeGeoJson(data) {
    var feats = (data && data.features) || [];
    return {
      type: 'FeatureCollection',
      features: feats.map(function (f) {
        return {
          type: 'Feature',
          geometry: esriGeometryKeGeoJson(f.geometry),
          properties: f.attributes || {}
        };
      }).filter(function (f) {
        /* Fitur tanpa geometri yang bisa dikonversi dibuang, bukan
         * dibiarkan ikut. Kalau dibiarkan, L.geoJSON akan melempar
         * "Invalid GeoJSON" untuk satu fitur dan seluruh layer hilang. */
        return !!f.geometry;
      })
    };
  }

  function muatDataJangkauanTransjakarta() {
    if (cacheJangkauanTJ) return Promise.resolve(cacheJangkauanTJ);
    if (promiseJangkauanTJ) return promiseJangkauanTJ;
    var opsi = 'where=1%3D1&outFields=*&returnGeometry=true&outSR=4326&geometryPrecision=5&resultRecordCount=1000&f=json';
    promiseJangkauanTJ = Promise.all([
      ambilJson(DASAR_JANGKAUAN_TJ + '3/query?' + opsi),
      ambilJson(DASAR_JANGKAUAN_TJ + '0/query?' + opsi),
      ambilJson(DASAR_JANGKAUAN_TJ + '1/query?where=1%3D1&returnCountOnly=true&f=json'),
      ambilJson(DASAR_JANGKAUAN_TJ + '2/query?where=1%3D1&returnCountOnly=true&f=json')
    ]).then(function (hasil) {
      if ((hasil[0] && hasil[0].error) || (hasil[1] && hasil[1].error)
        || (hasil[2] && hasil[2].error) || (hasil[3] && hasil[3].error)) {
        var err = (hasil[0] && hasil[0].error) || (hasil[1] && hasil[1].error)
          || (hasil[2] && hasil[2].error) || (hasil[3] && hasil[3].error);
        throw new Error(err.message || 'Data jangkauan TransJakarta gagal dimuat');
      }
      var jangkauan = featuresKeGeoJson(hasil[0]);
      var usaha = featuresKeGeoJson(hasil[1]);
      var data = { jangkauan: { 500: [], 1000: [] }, usaha: usaha };
      var luas = { 500: 0, 1000: 0 };
      jangkauan.features.forEach(function (fitur) {
        var jarak = Number((fitur.properties || {}).distance);
        if (jarak !== 500 && jarak !== 1000) return;
        data.jangkauan[jarak].push(fitur);
        luas[jarak] += Number((fitur.properties || {}).Shape__Area) || 0;
      });
      state.jangkauanTJ = {
        luas500: luas[500],
        luas1000: luas[1000],
        area500Count: data.jangkauan[500].length,
        area1000Count: data.jangkauan[1000].length,
        usahaCount: usaha.features.length,
        halteCount: Number(hasil[2].count) || 0,
        ruasCount: Number(hasil[3].count) || 0
      };
      state.jangkauanTJError = '';
      cacheJangkauanTJ = data;
      return data;
    }).then(function (data) {
      promiseJangkauanTJ = null;
      return data;
    }, function (err) {
      promiseJangkauanTJ = null;
      throw err;
    });
    return promiseJangkauanTJ;
  }

  /* ── rekap per koridor ──
   * 24 fitur server = 12 koridor x 2 arah. Sheet butuh satu baris per
   * koridor, jadi SHAPE.LEN dijumlahkan dan ruas digabung.
   *
   * Panjang total dijumlah dari semua record, bukan dari baris
   * setelah digabung, karena keduanya harus sama -- kalau tidak, ada
   * koridor yang somehow tidak terhitung dan angka besar di header
   * tidak bisa dipercaya. */
  function rekapKoridor(geojson) {
    var peta = {};
    geojson.features.forEach(function (f) {
      var p = f.properties || {};
      if (p.__rangkumanRoute === false) return;
      var k = kunciKoridor(p.KORIDOR);
      if (!k) k = 'Rute';
      if (!peta[k]) peta[k] = { kode: k, nama: (infoKoridor(k) || {}).nama || ('Rute ' + k), warna: warnaKoridor(k), tipe: p.route_desc || '', panjangM: 0, ruas: [], fitur: [] };
      var len = Number(p['SHAPE.LEN']) || 0;
      peta[k].panjangM += len;
      if (p.JURUSAN) peta[k].ruas.push(String(p.JURUSAN));
      peta[k].fitur.push(f);
    });

    return Object.keys(peta).sort(function (a, b) { return a.localeCompare(b, 'id', { numeric: true }); }).map(function (k) { return peta[k]; });
  }

  function normalisasiHalteUtama(data) {
    var hasil = featuresKeGeoJson(data);
    hasil.features.forEach(function (f) {
      var p = f.properties || {};
      p.stop_name = p.stop_name || p.NAMOBJ || p.NAMA_HALTE || p.NAME || p.NAMA || '';
      p.NAMA = p.stop_name;
      p.JENIS = p.Type || p.type || p.JENIS || 'Halte';
      p.KORIDOR = p.route_info || p.KORIDOR || p.Koridor || '';
      p.ALAMAT = p.stop_desc || p.ALAMAT || p.alamat || '';
    });
    return hasil.features;
  }

  function normalisasiHalteJakartaSatu(data) {
    var hasil = featuresKeGeoJson(data);
    hasil.features.forEach(function (f) {
      var p = f.properties || {};
      p.stop_name = p.NAMOBJ || p.NAMA_HALTE || p.NAME || 'Halte Transjakarta';
      p.NAMA = p.stop_name;
      p.JENIS = p.JENIS || 'Halte';
      p.KORIDOR = p.Koridor || p.KORIDOR || '';
      p.route_info = p.route_info || p.KORIDOR;
      p.ALAMAT = p.Alamat || p.ALAMAT || p.ALAMAT_HALTE || '';
    });
    return hasil.features;
  }

  function normalisasiJalurJakartaSatu(data) {
    var hasil = featuresKeGeoJson(data);
    hasil.features.forEach(function (f) {
      var p = f.properties || {};
      p.KORIDOR = p.KORIDOR || p.Koridor || p.route_short_name || p.ROUTE_SHORT_NAME || p.KODE_RUTE || p.kode_rute || p.ID_RUTE || p.RUTE || p.ROUTE_ID || p.route_id || p.NAMOBJ || p.NAMRUTE || p.OBJECTID || '';
      p.JURUSAN = p.JURUSAN || p.route_long_name || p.ROUTE_LONG_NAME || p.NAMA_RUTE || p.nama_rute || p.NAMRUTE || p.NAMOBJ || p.NAME || p.NAMA || p.ROUTE_NAME || '';
      p.route_desc = p.route_desc || p.ROUTE_DESC || p.routes_desc || p.JENIS_LAYANAN || p.JENIS || '';
      p.route_color = p.route_color || p.ROUTE_COLOR || p.WARNA || '';
      p['SHAPE.LEN'] = p['SHAPE.LEN'] || p.Shape__Length || p.Shape_Length || p.SHAPE_LEN || p.SHAPE_LENGTH;
      p.__rangkumanRoute = false;
    });
    return hasil.features;
  }

  function normalisasiJalurGTFS(data) {
    var hasil = featuresKeGeoJson(data);
    hasil.features.forEach(function (f) {
      var p = f.properties || {};
      p.KORIDOR = p.route_short_name || p.route_id || p.OBJECTID || 'GTFS';
      p.JURUSAN = p.route_long_name || p.route_desc || p.route_short_name || 'Rute bus';
      p.route_desc = p.route_type_text || p.route_desc || 'Bus';
      p['SHAPE.LEN'] = p['SHAPE.LEN'] || p.Shape__Length || p.Shape_Length || 0;
      p.__rangkumanRoute = false;
      p.__sumberRute = 'TransJakarta Network (GTFS)';
    });
    return hasil.features;
  }

  function rekapJalurGTFS(features) {
    var kelompok = Object.create(null);
    (features || []).forEach(function (f) {
      var p = f.properties || {};
      var id = String(p.route_id || p.KORIDOR || p.OBJECTID || '').trim();
      if (!id) return;
      if (!kelompok[id]) {
        kelompok[id] = {
          idRute: id,
          kode: String(p.route_short_name || p.KORIDOR || id),
          nama: String(p.route_long_name || p.JURUSAN || p.route_desc || ('Rute ' + id)),
          tipe: String(p.route_type_text || p.route_desc || 'Bus'),
          panjangM: 0,
          ruas: [],
          fitur: []
        };
      }
      var item = kelompok[id];
      item.panjangM += Number(p['SHAPE.LEN']) || 0;
      if (p.JURUSAN && item.ruas.indexOf(String(p.JURUSAN)) === -1) item.ruas.push(String(p.JURUSAN));
      item.fitur.push(f);
    });
    return Object.keys(kelompok).map(function (id) { return kelompok[id]; }).sort(function (a, b) {
      return a.kode.localeCompare(b.kode, 'id', { numeric: true }) || a.nama.localeCompare(b.nama, 'id');
    });
  }

  function muatJalurGTFS() {
    if (cacheJalurGTFS) return Promise.resolve(cacheJalurGTFS);
    if (promiseJalurGTFS) return promiseJalurGTFS;
    var fitur = [];
    function halaman(offset) {
      return ambilJson(urlQuery(1, ['outFields=*', 'resultRecordCount=1000', 'resultOffset=' + offset]))
        .then(function (data) {
          if (data && data.error) throw new Error(data.error.message || 'Data GTFS gagal dimuat');
          var batch = data && data.features || [];
          fitur = fitur.concat(batch);
          if (data && data.exceededTransferLimit && batch.length) return halaman(offset + batch.length);
          var geojson = { type: 'FeatureCollection', features: normalisasiJalurGTFS({ features: fitur }) };
          if (!geojson.features.length) throw new Error('Data GTFS tidak berisi jalur dengan geometri');
          cacheJalurGTFS = geojson;
          state.ringkasGTFS = rekapJalurGTFS(geojson.features);
          return geojson;
        });
    }
    promiseJalurGTFS = halaman(0).then(function (data) {
      promiseJalurGTFS = null;
      return data;
    }, function (err) {
      promiseJalurGTFS = null;
      throw err;
    });
    return promiseJalurGTFS;
  }

  function setJalurGTFS(aktif) {
    visibleJalurGTFS = !!aktif;
    if (!visibleJalurGTFS) {
      if (layerJalurGTFS) {
        if (map.hasLayer(layerJalurGTFS.halo)) map.removeLayer(layerJalurGTFS.halo);
        if (map.hasLayer(layerJalurGTFS.utama)) map.removeLayer(layerJalurGTFS.utama);
        layerJalurGTFS.halo.clearLayers();
        layerJalurGTFS.utama.clearLayers();
      }
      state.gtfsError = '';
      renderSheet();
      return;
    }
    if (!layerJalurGTFS) layerJalurGTFS = buatLayerJalur();
    state.gtfsError = '';
    renderSheet();
    muatJalurGTFS().then(function (data) {
      if (!visibleJalurGTFS) return;
      renderLayerGTFS();
      renderSheet();
    }).catch(function (err) {
      state.gtfsError = err && err.message ? err.message : 'Data GTFS tidak bisa dimuat.';
      renderSheet();
    });
  }

  function renderLayerGTFS() {
    if (!layerJalurGTFS) return;
    layerJalurGTFS.halo.clearLayers();
    layerJalurGTFS.utama.clearLayers();
    if (!visibleJalurGTFS || !cacheJalurGTFS || !selectedGTFSRouteId) {
      if (map.hasLayer(layerJalurGTFS.halo)) map.removeLayer(layerJalurGTFS.halo);
      if (map.hasLayer(layerJalurGTFS.utama)) map.removeLayer(layerJalurGTFS.utama);
      return;
    }
    var fitur = cacheJalurGTFS.features.filter(function (f) {
      return String((f.properties || {}).route_id || '') === String(selectedGTFSRouteId);
    });
    if (!fitur.length) return;
    var data = { type: 'FeatureCollection', features: fitur };
    layerJalurGTFS.halo.addData(data);
    layerJalurGTFS.utama.addData(data);
    if (!map.hasLayer(layerJalurGTFS.halo)) layerJalurGTFS.halo.addTo(map);
    if (!map.hasLayer(layerJalurGTFS.utama)) layerJalurGTFS.utama.addTo(map);
  }

  function normalisasiJalurKarina(data) {
    var hasil = featuresKeGeoJson(data);
    hasil.features.forEach(function (f) {
      var p = f.properties || {};
      var nama = String(p.name || p.NAME || p.NAMOBJ || '').trim();
      var cocok = nama.match(/koridor\s+([0-9]+(?:\s*,\s*[0-9]+)*)/i);
      if (!cocok) return;
      p.KORIDOR = cocok[1].replace(/\s*,\s*/g, ', ');
      p.JURUSAN = nama;
      p.route_desc = 'Busway';
      p['SHAPE.LEN'] = Number(p.Shape__Length || p.Shape_Leng || p.Shape_Le_1) || 0;
      p.__rangkumanRoute = false;
      p.__sumberRute = 'Jangkauan TransJakarta Karina';
    });
    return hasil.features.filter(function (f) { return !!(f.properties || {}).KORIDOR; });
  }

  function muatJalurKarina() {
    var q = 'where=1%3D1&outFields=*&returnGeometry=true&outSR=4326&geometryPrecision=5&resultRecordCount=1000&f=json';
    return ambilJson(DASAR_JANGKAUAN_TJ + '2/query?' + q).then(function (data) {
      if (data && data.error) throw new Error(data.error.message || 'Layer jalur Karina gagal dimuat');
      var fitur = normalisasiJalurKarina(data);
      if (!fitur.length) throw new Error('Layer jalur Karina tidak berisi geometri koridor yang dikenali');
      state.sumberJalurSekunder = 'Karina';
      state.jalurSekunderFallback = true;
      return fitur;
    });
  }

  function rekapJalurJakartaSatu(features) {
    var peta = Object.create(null);
    (features || []).forEach(function (f) {
      var p = f.properties || {};
      var kode = kunciKoridor(p.KORIDOR);
      if (!kode) return;
      if (!peta[kode]) {
        peta[kode] = {
          kode: kode,
          nama: p.JURUSAN || (infoKoridor(kode) || {}).nama || ('Koridor ' + kode),
          warna: warnaKoridor(kode),
          tipe: p.route_desc || '',
          panjangM: 0,
          ruas: [],
          fitur: []
        };
      }
      var item = peta[kode];
      var panjang = Number(p['SHAPE.LEN']) || 0;
      item.panjangM += panjang;
      if (p.route_desc && !item.tipe) item.tipe = String(p.route_desc);
      if (p.JURUSAN && item.ruas.indexOf(String(p.JURUSAN)) === -1) item.ruas.push(String(p.JURUSAN));
      item.fitur.push(f);
    });
    return Object.keys(peta).sort(function (a, b) {
      return a.localeCompare(b, 'id', { numeric: true });
    }).map(function (kode) { return peta[kode]; });
  }

  function kunciGeometriJalur(feature) {
    var p = feature.properties || {};
    var geometri = feature.geometry;
    if (!p.KORIDOR || !geometri || !geometri.coordinates) return '';

    var titik = geometri.type === 'LineString'
      ? geometri.coordinates
      : geometri.type === 'MultiLineString'
        ? geometri.coordinates.reduce(function (semua, path) { return semua.concat(path); }, [])
        : [];
    if (titik.length < 2) return '';

    var indeks = [0, Math.floor((titik.length - 1) / 4), Math.floor((titik.length - 1) / 2), Math.floor((titik.length - 1) * 3 / 4), titik.length - 1];
    var sampel = indeks.map(function (i) {
      return Number(titik[i][0]).toFixed(3) + ',' + Number(titik[i][1]).toFixed(3);
    }).sort();
    return String(p.KORIDOR).trim().toLowerCase() + '|' + sampel.join(';');
  }

  function gabungDataJalur(kumpulan) {
    var fitur = [];
    var kunci = Object.create(null);
    kumpulan.forEach(function (features, sumber) {
      (features || []).forEach(function (feature) {
        var props = feature.properties || (feature.properties = {});
        if (sumber === 0) props.__rangkumanRoute = true;
        var geometri = kunciGeometriJalur(feature);
        var idGeometri = geometri ? sumber + '|' + geometri : '';
        if (idGeometri && kunci[idGeometri]) return;
        if (idGeometri) kunci[idGeometri] = true;
        fitur.push(feature);
      });
    });
    return fitur;
  }

  function gabungDataHalte(kumpulan) {
    var gabungan = [];
    var grid = Object.create(null);
    var ukuranSel = 0.0002;
    var jarakMaksimum = 15;

    kumpulan.forEach(function (features) {
      (features || []).forEach(function (feature) {
        var geometry = feature.geometry;
        var coords = geometry && geometry.coordinates;
        if (!coords || coords.length < 2) return;

        var lon = Number(coords[0]);
        var lat = Number(coords[1]);
        if (!Number.isFinite(lon) || !Number.isFinite(lat)) return;
        var cellX = Math.floor(lon / ukuranSel);
        var cellY = Math.floor(lat / ukuranSel);
        var cocok = null;

        for (var dxCell = -1; dxCell <= 1 && !cocok; dxCell++) {
          for (var dyCell = -1; dyCell <= 1 && !cocok; dyCell++) {
            var kandidat = grid[cellX + dxCell + ':' + (cellY + dyCell)] || [];
            for (var i = 0; i < kandidat.length; i++) {
              var titik = kandidat[i];
              var dy = (lat - titik.lat) * 111320;
              var dx = (lon - titik.lon) * 111320 * Math.cos((lat + titik.lat) * Math.PI / 360);
              if (dx * dx + dy * dy <= jarakMaksimum * jarakMaksimum) {
                cocok = titik.feature;
                break;
              }
            }
          }
        }

        if (cocok) {
          var target = cocok.properties || (cocok.properties = {});
          var tambahan = feature.properties || {};
          Object.keys(tambahan).forEach(function (key) {
            var nilai = tambahan[key];
            if ((target[key] == null || String(target[key]).trim() === '') && nilai != null && String(nilai).trim() !== '') {
              target[key] = nilai;
            }
          });
          return;
        }

        gabungan.push(feature);
        var keySel = cellX + ':' + cellY;
        if (!grid[keySel]) grid[keySel] = [];
        grid[keySel].push({ feature: feature, lon: lon, lat: lat });
      });
    });

    return gabungan;
  }

  function muatData() {
    if (state.dimuat || state.gagal) return Promise.resolve();
    if (promiseMuatData) return promiseMuatData;
    var pJalur = ambilJson(DATA_JALUR_DASHBOARD).then(function (data) {
        if (!data || !Array.isArray(data.features) || !data.features.length) throw new Error('Data jalur dashboard kosong');
        var fitur = data.features.filter(function (f) { return f && f.geometry && f.properties; });
        fitur.forEach(function (f) {
          var p = f.properties;
          p.KORIDOR = p.KORIDOR || p.Koridor || '';
          p.JURUSAN = p.JURUSAN || p.NAMOBJ || '';
          p.route_desc = p.route_desc || 'Bus TransJakarta';
          p.__rangkumanRoute = true;
          p.__sumberRute = 'ArcGIS Dashboard Aksesibilitas TransJakarta';
        });
        cacheJalur = { type: 'FeatureCollection', features: fitur };
        if (!cacheJalur.features.length) throw new Error('Tidak ada data jalur dari kedua sumber');
        state.ringkas = rekapKoridor(cacheJalur);
        state.ringkasJakartaSatu = [];
        state.sumberJalurSekunder = 'Dashboard ArcGIS';
        state.jalurSekunderFallback = false;
        state.totalKm = state.ringkas.reduce(function (a, b) { return a + b.panjangM; }, 0) / 1000;
      });

    var sumberHalteGagal = 0;
    var pHalteUtama = ambilJson(urlQuery(ID_HALTE, ['outFields=*']))
      .then(function (d) {
        if (d && d.error) throw new Error(d.error.message || 'ArcGIS error');
        return normalisasiHalteUtama(d);
      }).catch(function (e) {
        sumberHalteGagal++;
        if (window.console) console.warn('[TransJakarta] sumber halte utama gagal:', e);
        return [];
      });
    var pHalteJakartaSatu = ambilJson(urlQueryJakartaSatu(0, ['outFields=*']))
      .then(function (d) {
        if (d && d.error) throw new Error(d.error.message || 'JakartaSatu error');
        return normalisasiHalteJakartaSatu(d);
      }).catch(function (e) {
        sumberHalteGagal++;
        if (window.console) console.warn('[TransJakarta] sumber halte JakartaSatu gagal:', e);
        return [];
      });
    var pHalte = Promise.all([pHalteUtama, pHalteJakartaSatu]).then(function (hasil) {
      cacheHalte = { type: 'FeatureCollection', features: gabungDataHalte(hasil) };
      state.halte = cacheHalte.features.length;
      state.halteError = sumberHalteGagal === 2;
      if (typeof window.setTransjakartaHalteData === 'function') window.setTransjakartaHalteData(cacheHalte);
    });

    /* Koridor ditampilkan segera setelah GeoJSON siap. Pemuatan halte
     * datang dari dua layanan terpisah dan tidak perlu menahan panel.
     * Sebelumnya Promise.all membuat status koridor tetap loading sampai
     * kedua layanan halte selesai merespons. */
    pHalte.then(function () {
      if (state.dimuat) renderSheet();
    });

    promiseMuatData = pJalur
      .then(function () {
        state.dimuat = true;
        siapkanFilterJenis();
        renderSheet();
      })
      .catch(function (e) {
        state.gagal = true;
        if (window.console) console.error('[TransJakarta] gagal memuat data:', e);
        renderSheet();
      }).then(function () {
        promiseMuatData = null;
      });
    return promiseMuatData;
  }

/* Gelapkan warna koridor untuk dasar header popup.
   *
   * Header popup di repo ini memakai pola yang sama seperti modul lain:
   * .agol-popup-header hanya mengatur color:#fff, dan LATARNYA datang
   * dari kelas tema seperti agol-geo-geologi. Tanpa kelas itu, header
   * menjadi putih di atas putih: teks putih di atas latar putih, dan
   * dari sisi pengguna itu sama dengan header kosong.
   *
   * Di sini latarnya diturunkan dari warna koridor, bukan dari kelas
   * tema yang tetap, supaya popup tetap milik koridor itu. Warnanya
   * digelapkan dulu: beberapa warna koridor terang seperti kuning dan
   * hijau muda membuat teks putih di atasnya nyaris tidak terbaca --
   * dan teks popup yang tak terbaca sama buruknya dengan header kosong.
   */
  function gelapkan(hex, f) {
    var h = String(hex || '').replace('#', '');
    if (h.length !== 6) return '#0f172a';
    var r = parseInt(h.slice(0, 2), 16);
    var g = parseInt(h.slice(2, 4), 16);
    var b = parseInt(h.slice(4, 6), 16);
    r = Math.max(0, Math.round(r * f));
    g = Math.max(0, Math.round(g * f));
    b = Math.max(0, Math.round(b * f));
    return '#' + ((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1);
  }

/* Header popup: satu tag utuh, isi sudah termasuk di dalamnya.
 *
 * INI PERBAIKAN BUG NYATA, bukan rapikan. Versi sebelumnya
 * mengembalikan fragmen ' class="..." style="..."' tanpa <div pembuka
 * maupun tanda > penutup. Akibatnya header tidak pernah menjadi
 * elemen: atributnya tercetak sebagai teks di dalam .agol-popup, dan
 * badge + judul langsung menempel ke container tanpa latar. Dari
 * sisi pengguna itu tampil sebagai kotak aneh dengan barisan
 * atribut HTML di dalamnya.
 *
 * Isi header sengaja hanya nama koridor. Badge "Jalur TransJakarta"
 * dan nama ruas sebagai subtitle_info yang sama sudah ada di
 * badan popup -- tiga kali pengulangan yang sama dalam satu kotak kecil
 * membuat orang tidak tahu harus lihat mana.
 */
function headerPopup(warna, isi) {
  return '<div class="agol-popup-header agol-modul"'
    + ' style="background:linear-gradient(135deg,'
    + gelapkan(warna, 0.42) + ',' + gelapkan(warna, 0.62) + ')">'
    + isi
    + '</div>';
}

function popupJalur(p) {
  if (p.__rangkumanRoute === false) return popupJalurJakartaSatu(p);
  var kode = kunciKoridor(p.KORIDOR);
  var info = infoKoridor(kode);
  var warna = warnaKoridor(kode);
  var km = (Number(p['SHAPE.LEN']) || 0) / 1000;
  var nama = info ? info.nama : 'Koridor ' + (kode || '-');
  var jenisLayanan = p.route_type_text || p.route_desc || 'TransJakarta';
  if (jenisLayanan === '-') jenisLayanan = 'TransJakarta';

  var html = '<div class="agol-popup" style="min-width:210px">';
  html += headerPopup(warna,
    '<div class="agol-popup-title">'
    + '<span class="agol-popup-badge-dot" style="background:' + warna + ';"></span>'
    + esc(nama) + '</div>');

  html += '<div class="agol-popup-body"><div class="agol-popup-fields">';
  html += '<div class="agol-popup-field"><span class="agol-popup-field-label">Ruas</span><span class="agol-popup-field-value">' + esc(p.JURUSAN || '-') + '</span></div>';
  html += '<div class="agol-popup-field"><span class="agol-popup-field-label">Jenis layanan</span><span class="agol-popup-field-value">' + esc(jenisLayanan) + '</span></div>';
  html += '<div class="agol-popup-field"><span class="agol-popup-field-label">Panjang</span><span class="agol-popup-field-value">' + esc(km.toLocaleString('id-ID', { maximumFractionDigits: 1 })) + ' km</span></div>';
  html += '</div></div>';
  html += '<div class="agol-popup-footer"><span>Sumber: ' + esc(p.__sumberRute || 'ArcGIS Dashboard Aksesibilitas TransJakarta') + '</span></div>';
  html += '</div>';
  return html;
}

function popupJalurJakartaSatu(p) {
  var kode = kunciKoridor(p.KORIDOR) || '-';
  var nama = p.JURUSAN || p.NAMOBJ || p.NAMRUTE || p.NAMA_RUTE || p.NAME || (infoKoridor(kode) || {}).nama || '-';
  var jenis = p.route_desc || p.ROUTE_DESC || p.routes_desc || p.JENIS_LAYANAN || p.JENIS || 'TransJakarta';
  if (jenis === '-') jenis = 'TransJakarta';
  var km = (Number(p['SHAPE.LEN']) || 0) / 1000;
  var warna = warnaKoridor(kode);
  var html = '<div class="agol-popup" style="min-width:210px">';
  html += headerPopup(warna,
    '<div class="agol-popup-title">'
    + '<span class="agol-popup-badge-dot" style="background:' + warna + ';"></span>'
    + esc(nama) + '</div>');
  html += '<div class="agol-popup-body"><div class="agol-popup-fields">';
  html += '<div class="agol-popup-field"><span class="agol-popup-field-label">Kode koridor</span><span class="agol-popup-field-value">' + esc(kode) + '</span></div>';
  html += '<div class="agol-popup-field"><span class="agol-popup-field-label">Jenis layanan</span><span class="agol-popup-field-value">' + esc(jenis) + '</span></div>';
  html += '<div class="agol-popup-field"><span class="agol-popup-field-label">Rute</span><span class="agol-popup-field-value">' + esc(nama) + '</span></div>';
  if (km > 0) html += '<div class="agol-popup-field"><span class="agol-popup-field-label">Panjang</span><span class="agol-popup-field-value">' + esc(km.toLocaleString('id-ID', { maximumFractionDigits: 1 })) + ' km</span></div>';
  html += '</div></div>';
  html += '<div class="agol-popup-footer"><span>Sumber: ' + esc(p.__sumberRute || 'JakartaSatu · Jalur Transjakarta') + '</span></div>';
  html += '</div>';
  return html;
}

function popupHalte(p) {
  var kode = kunciKoridor(p.KORIDOR);
  var warna = warnaKoridor(kode);
  var nama = p.NAMA || 'Halte';

  var html = '<div class="agol-popup" style="min-width:210px">';
  html += headerPopup(warna,
    '<div class="agol-popup-title">'
    + '<span class="agol-popup-badge-dot" style="background:' + warna + ';"></span>'
    + esc(nama) + '</div>');

  html += '<div class="agol-popup-body"><div class="agol-popup-fields">';
  if (kode) html += '<div class="agol-popup-field"><span class="agol-popup-field-label">Rute yang dilayani</span><span class="agol-popup-field-value">' + esc(kode) + '</span></div>';
  if (p.JENIS) {
    html += '<div class="agol-popup-field"><span class="agol-popup-field-label">Tipe halte</span><span class="agol-popup-field-value">' + esc(p.JENIS === 'BRT' ? 'Halte BRT' : 'Pemberhentian non-BRT') + '</span></div>';
  }
  if (p.KECAMATAN || p.KELURAHAN) {
    html += '<div class="agol-popup-field"><span class="agol-popup-field-label">Wilayah</span><span class="agol-popup-field-value">'
      + esc([p.KELURAHAN, p.KECAMATAN].filter(Boolean).join(', ') || '-') + '</span></div>';
  }
  if (p.ALAMAT) {
    html += '<div class="agol-popup-field"><span class="agol-popup-field-label">Alamat</span><span class="agol-popup-field-value">' + esc(p.ALAMAT) + '</span></div>';
  }
  html += '</div></div>';
  html += '<div class="agol-popup-footer"><span>Sumber: TransJakarta Network (GTFS)</span></div>';
  html += '</div>';
  return html;
}
/* ── pane ──
   Dua pane terpisah: jalur di 430, halte di 431. Angka 430 dipilih
   di atas batnasPane (100 = hillshade dan terrain) dan di bawah
   labelsPane (2000), supaya jalur tidak hilang di bawah relief tapi
   nama jalan tetap terbaca. */
var KELAS_ANTARMODA = {
  'STASIUN KA BANDARA': { nama: 'Kereta Bandara', warna: '#a855f7' },
  'STASIUN KRL': { nama: 'KRL Commuter Line', warna: '#ef4444' },
  'STASIUN LRT - FASE 1': { nama: 'LRT Jakarta', warna: '#0ea5e9' },
  'STASIUN LRT - JABODEBEK': { nama: 'LRT Jabodebek', warna: '#f59e0b' },
  'STASIUN MRT - FASE 1': { nama: 'MRT Jakarta', warna: '#14b8a6' },
  'STASIUN UTAMA': { nama: 'Stasiun utama', warna: '#6366f1' }
};

function popupAntarmoda(p) {
  var kelas = String(p.kelas || p.KELAS || '').toUpperCase();
  var info = KELAS_ANTARMODA[kelas] || { nama: 'Transportasi publik', warna: '#64748b' };
  var nama = p.nama || p.NAMA || p.alamat || p.ALAMAT || info.nama;
  var html = '<div class="agol-popup" style="min-width:210px">';
  html += headerPopup(info.warna, '<div class="agol-popup-title"><span class="agol-popup-badge-dot" style="background:' + info.warna + ';"></span>' + esc(nama) + '</div>');
  html += '<div class="agol-popup-body"><div class="agol-popup-fields">';
  html += '<div class="agol-popup-field"><span class="agol-popup-field-label">Moda</span><span class="agol-popup-field-value">' + esc(info.nama) + '</span></div>';
  if (p.jenis || p.JENIS) html += '<div class="agol-popup-field"><span class="agol-popup-field-label">Jenis</span><span class="agol-popup-field-value">' + esc(p.jenis || p.JENIS) + '</span></div>';
  if (p.koridor || p.KORIDOR) html += '<div class="agol-popup-field"><span class="agol-popup-field-label">Koridor / jalur</span><span class="agol-popup-field-value">' + esc(p.koridor || p.KORIDOR) + '</span></div>';
  if (p.alamat || p.ALAMAT) html += '<div class="agol-popup-field"><span class="agol-popup-field-label">Alamat</span><span class="agol-popup-field-value">' + esc(p.alamat || p.ALAMAT) + '</span></div>';
  html += '</div></div><div class="agol-popup-footer"><span>Sumber: DPMPTSP DKI Jakarta · Transportasi Umum Jakarta</span></div></div>';
  return html;
}

function muatDataAntarmoda() {
  if (cacheAntarmoda) return Promise.resolve(cacheAntarmoda);
  var fitur = [];
  function halaman(offset) {
    var q = 'where=1%3D1&outFields=*&returnGeometry=true&outSR=4326&resultRecordCount=2000&resultOffset=' + offset + '&f=json';
    return ambilJson(DATA_TRANSPORTASI_JAKARTA + '?' + q).then(function (data) {
      if (data && data.error) throw new Error(data.error.message || 'Data simpul antarmoda gagal dimuat');
      var batch = data && data.features || [];
      fitur = fitur.concat(batch);
      if (data && data.exceededTransferLimit && batch.length) return halaman(offset + batch.length);
      var geojson = featuresKeGeoJson({ features: fitur });
      geojson.features = geojson.features.filter(function (f) {
        var kelas = String((f.properties || {}).kelas || '').toUpperCase();
        return !!KELAS_ANTARMODA[kelas];
      });
      cacheAntarmoda = geojson;
      state.antarmoda = geojson.features.length;
      state.antarmodaError = '';
      return geojson;
    });
  }
  return halaman(0);
}

function buatLayerAntarmoda() {
  if (!map.getPane('antarmodaPane')) map.createPane('antarmodaPane');
  map.getPane('antarmodaPane').style.zIndex = '432';
  return L.geoJSON(null, {
    pane: 'antarmodaPane',
    pointToLayer: function (f, latlng) {
      var p = f.properties || {};
      var info = KELAS_ANTARMODA[String(p.kelas || '').toUpperCase()] || {};
      return L.circleMarker(latlng, { pane: 'antarmodaPane', radius: 6, color: '#fff', weight: 1.5, fillColor: info.warna || '#64748b', fillOpacity: .95 });
    },
    onEachFeature: function (f, layer) {
      layer.bindPopup(popupAntarmoda(f.properties || {}), { maxWidth: 320, className: 'agol-leaflet-popup' });
    }
  });
}

function tampilkanAntarmoda(v) {
  visibleAntarmoda = !!v;
  if (!v) {
    if (layerAntarmoda && map.hasLayer(layerAntarmoda)) map.removeLayer(layerAntarmoda);
    renderSheet();
    return;
  }
  if (!layerAntarmoda) layerAntarmoda = buatLayerAntarmoda();
  renderSheet();
  muatDataAntarmoda().then(function (data) {
    if (!visibleAntarmoda) return;
    layerAntarmoda.clearLayers();
    layerAntarmoda.addData(data);
    if (!map.hasLayer(layerAntarmoda)) layerAntarmoda.addTo(map);
    renderSheet();
  }).catch(function (err) {
    state.antarmodaError = err && err.message ? err.message : 'Data simpul antarmoda tidak tersedia.';
    visibleAntarmoda = false;
    renderSheet();
  });
}

function siapkanPane() {
  if (!map.getPane('transjakartaPane')) map.createPane('transjakartaPane');
  var p = map.getPane('transjakartaPane');
  if (p) p.style.zIndex = String(Z_PANE);
  if (!map.getPane('transjakartaHaltePane')) map.createPane('transjakartaHaltePane');
  var ph = map.getPane('transjakartaHaltePane');
  if (ph) ph.style.zIndex = String(Z_PANE_HALTE);
}

/* ── layer jalur ──
   Dua geoJSON: halo dan garis utama. Keduanya di pane yang sama,
   dan halo ditambahkan lebih dulu supaya garis utama menimpanya.
   Leaflet tidak punya outline multi-garis untuk polyline, jadi ini
   cara paling murah mendapatkan garis luar yang tidak menutupi
   warna -- tanpa itu dua koridor yang bersilangan di pusat kota
   terlihat sebagai satu gumpalan di atas peta satelit. */
function buatLayerJalur() {
  siapkanPane();
  var utama = L.geoJSON(null, {
    pane: 'transjakartaPane',
    style: function (f) {
      return getStyleJalur(f);
    },
    onEachFeature: function (f, l) {
      l.bindPopup(popupJalur(f.properties || {}), { maxWidth: 320, className: 'agol-leaflet-popup' });
      l.on('click', function () {
        var props = f.properties || {};
        if (props.__sumberRute === 'TransJakarta Network (GTFS)') {
          selectedGTFSRouteId = String(props.route_id || '');
          renderLayerGTFS();
          zoomKeRuteGTFS(selectedGTFSRouteId);
          renderSheet();
          return;
        }
        var kode = kunciKoridor((f.properties || {}).KORIDOR);
        if (kode) pilihKoridor(kode, { zoom: true });
      });
    }
  });

  var halo = L.geoJSON(null, {
    pane: 'transjakartaPane',
    interactive: false,
    style: function (f) {
      return getStyleHaloJalur(f);
    }
  });

  return { utama: utama, halo: halo };
}

function tampilkanJalur(v) {
  if (!v) {
    if (layerJalur) {
      if (map.hasLayer(layerJalur.halo)) map.removeLayer(layerJalur.halo);
      if (map.hasLayer(layerJalur.utama)) map.removeLayer(layerJalur.utama);
    }
    visibleJalur = false;
    return;
  }

  if (!layerJalur) layerJalur = buatLayerJalur();
  visibleJalur = true;

  /* Tampilkan panel segera agar pengguna mendapat umpan balik saat data
   * jaringan masih dimuat. */
  if (!userTutupSheet) bukaSheet();

  var perluTerbang = !sudahTerbang;
  sudahTerbang = true;
  muatData().then(function () {
    if (!visibleJalur || !cacheJalur) return;

    refreshLayerJalur();
    if (!map.hasLayer(layerJalur.halo)) layerJalur.halo.addTo(map);
    if (!map.hasLayer(layerJalur.utama)) layerJalur.utama.addTo(map);
    if (perluTerbang) terbangKeSeluruhJalur();
  });
}

function tampilkanJalurJakartaSatu(v) {
  if (!v) {
    if (layerJalurJakartaSatu) {
      if (map.hasLayer(layerJalurJakartaSatu.halo)) map.removeLayer(layerJalurJakartaSatu.halo);
      if (map.hasLayer(layerJalurJakartaSatu.utama)) map.removeLayer(layerJalurJakartaSatu.utama);
    }
    visibleJalurJakartaSatu = false;
    return;
  }

  if (!layerJalurJakartaSatu) layerJalurJakartaSatu = buatLayerJalur();
  visibleJalurJakartaSatu = true;
  if (!userTutupSheet) bukaSheet();

  var perluTerbang = !sudahTerbang;
  sudahTerbang = true;
  muatData().then(function () {
    if (!visibleJalurJakartaSatu || !cacheJalur) return;
    refreshLayerJalur();
    if (!map.hasLayer(layerJalurJakartaSatu.halo)) layerJalurJakartaSatu.halo.addTo(map);
    if (!map.hasLayer(layerJalurJakartaSatu.utama)) layerJalurJakartaSatu.utama.addTo(map);
    if (perluTerbang) terbangKeSeluruhJalur();
  });
}

function terbangKeSeluruhJalur() {
  if (!cacheJalur || !cacheJalur.features || !cacheJalur.features.length) return;
  try {
    var fc = { type: 'FeatureCollection', features: cacheJalur.features.filter(function (f) {
      return !!(f && f.geometry);
    }) };
    var group = L.geoJSON(fc);
    var bounds = group.getBounds();
    if (bounds && bounds.isValid && bounds.isValid()) {
      map.fitBounds(bounds, { padding: [48, 48], maxZoom: 13 });
    }
  } catch (e) {
    if (window.console && console.warn) console.warn('[TransJakarta] gagal menghitung batas jalur:', e);
  }
}

/* ── layer halte ── */
function buatLayerHalte() {
  return L.geoJSON(null, {
    pane: 'transjakartaHaltePane',
    pointToLayer: function (f, latlng) {
      var kode = kunciKoridor((f.properties || {}).KORIDOR);
      /* pane WAJIB diulang di sini. Leaflet mewariskan options dari
       * L.geoJSON ke layer yang dibuatnya sendiri, TETAPI tidak
       * mewariskannya ke object yang dikembalikan pointToLayer --
       * marker itu dibangun dari options baru di sini. Kalau pane
       * tidak disebut, tiap halte diam-diam jatuh ke overlayPane
       * dan tergambar di bawah garis koridor. */
      return L.circleMarker(latlng, {
        pane: 'transjakartaHaltePane',
        radius: 5,
        color: haloKoridor(kode),
        weight: 1.6,
        opacity: 1,
        fillColor: warnaKoridor(kode),
        fillOpacity: 1
      });
    },
    onEachFeature: function (f, l) {
      l.bindPopup(popupHalte(f.properties || {}), { maxWidth: 320, className: 'agol-leaflet-popup' });
    }
  });
}

function tampilkanHalte(v) {
  if (!v) {
    if (layerHalte && map.hasLayer(layerHalte)) map.removeLayer(layerHalte);
    visibleHalte = false;
    return;
  }
  if (!layerHalte) {
    siapkanPane();
    layerHalte = buatLayerHalte();
  }
  visibleHalte = true;
  if (!userTutupSheet) bukaSheet();
  muatData().then(function () {
    if (!visibleHalte || !cacheHalte) return;
    layerHalte.clearLayers();
    layerHalte.addData(cacheHalte);
    if (!map.hasLayer(layerHalte)) layerHalte.addTo(map);
  });
}

function fokusHalteDatabase(feature) {
  if (!feature || !feature.geometry || !Array.isArray(feature.geometry.coordinates)) return;
  var coords = feature.geometry.coordinates;
  var lon = Number(coords[0]);
  var lat = Number(coords[1]);
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return;
  siapkanPane();
  if (tableFocusHalteLayer && map.hasLayer(tableFocusHalteLayer)) map.removeLayer(tableFocusHalteLayer);
  tableFocusHalteLayer = L.geoJSON(feature, {
    pane: 'transjakartaHaltePane',
    pointToLayer: function (f, latlng) {
      return L.circleMarker(latlng, {
        pane: 'transjakartaHaltePane', radius: 9, color: '#fff', weight: 3,
        fillColor: warnaKoridor(kunciKoridor((f.properties || {}).KORIDOR)), fillOpacity: 1
      });
    },
    onEachFeature: function (f, layer) {
      layer.bindPopup(popupHalte(f.properties || {}), { maxWidth: 320, className: 'agol-leaflet-popup' });
    }
  }).addTo(map);
  map.flyTo([lat, lon], 17, { duration: 0.5 });
  window.setTimeout(function () {
    if (tableFocusHalteLayer && map.hasLayer(tableFocusHalteLayer)) tableFocusHalteLayer.eachLayer(function (layer) { layer.openPopup(); });
  }, 550);
}

function bersihkanSorotHalteDatabase() {
  if (tableFocusHalteLayer && map.hasLayer(tableFocusHalteLayer)) map.removeLayer(tableFocusHalteLayer);
  tableFocusHalteLayer = null;
}

function formatAreaJangkauan(meterPersegi) {
  return (Number(meterPersegi || 0) / 1000000).toLocaleString('id-ID', { maximumFractionDigits: 1 }) + ' km²';
}

function popupJangkauanTransjakarta(jarak, luas) {
  var warna = jarak === 500 ? '#0f766e' : '#0284c7';
  return '<div class="agol-popup" style="min-width:210px">'
    + headerPopup(warna, '<div class="agol-popup-title">Jangkauan jalur ' + nomor(jarak) + ' m</div>')
    + '<div class="agol-popup-body"><div class="agol-popup-fields">'
    + '<div class="agol-popup-field"><span class="agol-popup-field-label">Jarak analisis</span><span class="agol-popup-field-value">' + nomor(jarak) + ' meter</span></div>'
    + '<div class="agol-popup-field"><span class="agol-popup-field-label">Luas poligon</span><span class="agol-popup-field-value">' + esc(formatAreaJangkauan(luas)) + '</span></div>'
    + '</div></div><div class="agol-popup-footer"><span>Sumber: Jangkauan TransJakarta Karina</span></div></div>';
}

function buatLayerJangkauanTransjakarta(jarak) {
  var pane = jarak === 500 ? 'transjakartaJangkauan500Pane' : 'transjakartaJangkauan1000Pane';
  if (!map.getPane(pane)) map.createPane(pane);
  map.getPane(pane).style.zIndex = jarak === 500 ? '428' : '427';
  return L.geoJSON(null, {
    pane: pane,
    style: function () {
      return {
        color: jarak === 500 ? '#0f766e' : '#0284c7',
        weight: jarak === 500 ? 2 : 1.5,
        opacity: .9,
        fillColor: jarak === 500 ? '#14b8a6' : '#38bdf8',
        fillOpacity: jarak === 500 ? .18 : .09,
        dashArray: jarak === 500 ? null : '6 5'
      };
    },
    onEachFeature: function (f, layer) {
      layer.bindPopup(popupJangkauanTransjakarta(jarak, (f.properties || {}).Shape__Area), { maxWidth: 320, className: 'agol-leaflet-popup' });
    }
  });
}

function zoomKeJangkauanTransjakarta(layer) {
  var bounds = layer && layer.getBounds ? layer.getBounds() : null;
  if (!bounds || !bounds.isValid || !bounds.isValid()) return;
  try { map.fitBounds(bounds, { padding: [48, 48], maxZoom: 12 }); } catch (e) { /* batas geometri tidak valid */ }
}

function buatLayerBangunanUsaha() {
  if (!map.getPane('transjakartaUsahaPane')) map.createPane('transjakartaUsahaPane');
  map.getPane('transjakartaUsahaPane').style.zIndex = '432';
  return L.geoJSON(null, {
    pane: 'transjakartaUsahaPane',
    pointToLayer: function (f, latlng) {
      return L.circleMarker(latlng, { pane: 'transjakartaUsahaPane', radius: 5, color: '#fff', weight: 1.4, fillColor: '#f97316', fillOpacity: .9 });
    },
    onEachFeature: function (f, layer) {
      var kategori = (f.properties || {}).REMARK || 'Bangunan usaha';
      var isi = '<div class="agol-popup" style="min-width:210px">'
        + headerPopup('#c2410c', '<div class="agol-popup-title">Bangunan usaha</div>')
        + '<div class="agol-popup-body"><div class="agol-popup-fields">'
        + '<div class="agol-popup-field"><span class="agol-popup-field-label">Kategori</span><span class="agol-popup-field-value">' + esc(kategori) + '</span></div>'
        + '</div></div><div class="agol-popup-footer"><span>Sumber: Jangkauan TransJakarta Karina</span></div></div>';
      layer.bindPopup(isi, { maxWidth: 320, className: 'agol-leaflet-popup' });
    }
  });
}

function setLayerJangkauanTransjakarta(jarak, aktif) {
  var dataKey = jarak === 500 ? '500' : '1000';
  var layer = jarak === 500 ? layerJangkauan500 : layerJangkauan1000;
  if (jarak === 500) visibleJangkauan500 = !!aktif;
  else visibleJangkauan1000 = !!aktif;
  if (!aktif) {
    if (layer && map.hasLayer(layer)) map.removeLayer(layer);
    renderSheet();
    return;
  }
  if (!layer) {
    layer = buatLayerJangkauanTransjakarta(jarak);
    if (jarak === 500) layerJangkauan500 = layer;
    else layerJangkauan1000 = layer;
  }
  renderSheet();
  muatDataJangkauanTransjakarta().then(function (data) {
    if (!(jarak === 500 ? visibleJangkauan500 : visibleJangkauan1000)) return;
    layer.clearLayers();
    layer.addData(data.jangkauan[dataKey]);
    if (!map.hasLayer(layer)) layer.addTo(map);
    zoomKeJangkauanTransjakarta(layer);
    renderSheet();
  }).catch(function (err) {
    state.jangkauanTJError = err && err.message ? err.message : 'Data jangkauan tidak tersedia.';
    if (jarak === 500) visibleJangkauan500 = false;
    else visibleJangkauan1000 = false;
    renderSheet();
  });
}

function setLayerBangunanUsaha(aktif) {
  visibleBangunanUsaha = !!aktif;
  if (!aktif) {
    if (layerBangunanUsaha && map.hasLayer(layerBangunanUsaha)) map.removeLayer(layerBangunanUsaha);
    renderSheet();
    return;
  }
  if (!layerBangunanUsaha) layerBangunanUsaha = buatLayerBangunanUsaha();
  renderSheet();
  muatDataJangkauanTransjakarta().then(function (data) {
    if (!visibleBangunanUsaha) return;
    layerBangunanUsaha.clearLayers();
    layerBangunanUsaha.addData(data.usaha);
    if (!map.hasLayer(layerBangunanUsaha)) layerBangunanUsaha.addTo(map);
    renderSheet();
  }).catch(function (err) {
    state.jangkauanTJError = err && err.message ? err.message : 'Data bangunan usaha tidak tersedia.';
    visibleBangunanUsaha = false;
    renderSheet();
  });
}

  /* ── legend ── */
  function buatLegend() {
    if (typeof addUnifiedLegend !== 'function' || typeof createLegendWithToggle !== 'function') return;
    var items = '';
    (state.ringkas.length ? state.ringkas : KODE_URUT.map(function (k) { return { kode: k, nama: KORIDOR[k].nama, warna: KORIDOR[k].line }; })).forEach(function (info) {
      items += '<div class="hotspot-legend-item">'
        + '<span class="hotspot-legend-dot" style="background:' + (info.warna || info.line) + ';"></span>'
        + '<span>' + esc(info.nama) + '</span>'
        + '</div>';
    });
    var div = L.DomUtil.create('div', 'hotspot-legend');
    L.DomEvent.disableClickPropagation(div);
    div.innerHTML = '<div class="hotspot-legend-title">Rute TransJakarta</div>'
      + '<div class="hotspot-legend-items">' + items + '</div>'
      + '<div class="hotspot-legend-source">BRT & bus non-BRT · Sumber: GTFS</div>';
    addUnifiedLegend('transjakarta', createLegendWithToggle(div));
  }

  function buangLegend() {
    if (typeof removeUnifiedLegend === 'function') removeUnifiedLegend('transjakarta');
  }

  /* ── sheet ── */
  var SHEET_ID = 'transjakarta';
  var routingKoridor = null;
  var routingHalteAsal = '';
  var routingHalteTujuan = '';
  var layerRuteJalan = null;
  var cacheJalanRute = Object.create(null);

  function jarakKoordinat(a, b) {
    var rad = Math.PI / 180;
    var dLat = (b[1] - a[1]) * rad;
    var dLon = (b[0] - a[0]) * rad;
    var lat1 = a[1] * rad;
    var lat2 = b[1] * rad;
    var h = Math.sin(dLat / 2) * Math.sin(dLat / 2)
      + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
    return 6371000 * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
  }

  function muatRuasJalan(awal, akhir) {
    var titikAwal = awal.map(function (v) { return Number(v).toFixed(5); }).join(',');
    var titikAkhir = akhir.map(function (v) { return Number(v).toFixed(5); }).join(',');
    var key = [titikAwal, titikAkhir].sort().join('|');
    if (cacheJalanRute[key]) return Promise.resolve(cacheJalanRute[key]);

    /* Query sepanjang koridor lurus, bukan satu envelope raksasa yang
     * ikut mengambil seluruh jaringan di antara dua titik berjauhan. */
    var jarakLurus = jarakKoordinat(awal, akhir);
    var jumlahTile = Math.max(1, Math.ceil(jarakLurus / 800));
    var tiles = [];
    for (var ti = 0; ti <= jumlahTile; ti++) {
      var t = ti / jumlahTile;
      var lon = awal[0] + (akhir[0] - awal[0]) * t;
      var lat = awal[1] + (akhir[1] - awal[1]) * t;
      tiles.push([lon - 0.0075, lat - 0.006, lon + 0.0075, lat + 0.006]);
    }
    var limit = 1000;
    var unik = Object.create(null);
    var jumlahUnik = 0;
    function identitas(f) {
      var a = f.attributes || {};
      var idKey = Object.keys(a).filter(function (k) { return /^(objectid|fid|id)$/i.test(k); })[0];
      if (idKey && a[idKey] != null) return 'id:' + a[idKey];
      var g = f.geometry || {};
      var paths = g.paths || [];
      var line = paths[0] || [];
      if (line.length) return 'geo:' + line.length + ':' + line[0].join(',') + ':' + line[line.length - 1].join(',');
      return 'raw:' + JSON.stringify(g);
    }
    function bacaTile(index) {
      if (index >= tiles.length || jumlahUnik >= 30000) return Promise.resolve();
      var box = tiles[index];
      function halaman(offset, jumlahTileFitur) {
      var q = [
        'where=1%3D1', 'returnGeometry=true', 'outFields=*', 'outSR=4326',
        'geometry=' + box.join('%2C'),
        'geometryType=esriGeometryEnvelope', 'inSR=4326',
        'spatialRel=esriSpatialRelIntersects', 'resultRecordCount=' + limit,
        'resultOffset=' + offset, 'f=json'
      ].join('&');
      return ambilJson(DASAR_JALAN_JAKARTASATU + '0/query?' + q).then(function (data) {
        if (data && data.error) throw new Error(data.error.message || 'Layanan Peta Jalan menolak permintaan');
        var batch = data && data.features || [];
        batch.forEach(function (f) {
          var id = identitas(f);
          if (unik[id]) return;
          unik[id] = f;
          jumlahUnik++;
        });
        jumlahTileFitur += batch.length;
        if (jumlahTileFitur >= 6000 && (data.exceededTransferLimit || batch.length === limit)) {
          throw new Error('Satu area jalan terlalu padat untuk diproses. Pilih halte di area yang lebih dekat.');
        }
        if (jumlahUnik < 30000 && ((data && data.exceededTransferLimit) || batch.length === limit) && batch.length) {
          return halaman(offset + batch.length, jumlahTileFitur);
        }
        return bacaTile(index + 1);
      });
      }
      return halaman(0, 0);
    }
    return bacaTile(0).then(function () {
      var features = Object.keys(unik).map(function (id) { return unik[id]; });
      var geojson = featuresKeGeoJson({ features: features });
      cacheJalanRute[key] = geojson.features;
      return geojson.features;
    });
  }

  function grafJalan(features) {
    var nodes = Object.create(null);
    function nodeUntuk(c) {
      var lon = Number(c[0]), lat = Number(c[1]);
      if (!Number.isFinite(lon) || !Number.isFinite(lat)) return null;
      var k = lon.toFixed(5) + ':' + lat.toFixed(5);
      if (!nodes[k]) nodes[k] = { key: k, c: [lon, lat], edges: [] };
      return nodes[k];
    }
    function tambahGaris(coords) {
      for (var i = 1; i < coords.length; i++) {
        var a = nodeUntuk(coords[i - 1]), b = nodeUntuk(coords[i]);
        if (!a || !b || a.key === b.key) continue;
        var d = jarakKoordinat(a.c, b.c);
        if (!(d > 0) || d > 2000) continue;
        a.edges.push({ ke: b.key, jarak: d });
        b.edges.push({ ke: a.key, jarak: d });
      }
    }
    (features || []).forEach(function (f) {
      var g = f.geometry;
      if (!g) return;
      if (g.type === 'LineString') tambahGaris(g.coordinates || []);
      else if (g.type === 'MultiLineString') (g.coordinates || []).forEach(tambahGaris);
    });
    return nodes;
  }

  function nodeTerdekat(nodes, c) {
    var terdekat = null, dMin = Infinity;
    Object.keys(nodes).forEach(function (k) {
      var d = jarakKoordinat(nodes[k].c, c);
      if (d < dMin) { dMin = d; terdekat = nodes[k]; }
    });
    return terdekat && dMin <= 1200 ? terdekat : null;
  }

  function jalurTerpendek(nodes, sumber, tujuan) {
    if (!sumber || !tujuan) return null;
    var jarak = Object.create(null), sebelum = Object.create(null), selesai = Object.create(null);
    var antrean = [];
    function push(item) {
      var i = antrean.length;
      antrean.push(item);
      while (i > 0) {
        var parent = Math.floor((i - 1) / 2);
        if (antrean[parent].d <= item.d) break;
        antrean[i] = antrean[parent]; i = parent;
      }
      antrean[i] = item;
    }
    function pop() {
      var first = antrean[0], last = antrean.pop();
      if (antrean.length) {
        var i = 0;
        while (true) {
          var left = i * 2 + 1, right = left + 1;
          if (left >= antrean.length) break;
          var child = right < antrean.length && antrean[right].d < antrean[left].d ? right : left;
          if (antrean[child].d >= last.d) break;
          antrean[i] = antrean[child]; i = child;
        }
        antrean[i] = last;
      }
      return first;
    }
    jarak[sumber.key] = 0;
    push({ key: sumber.key, d: 0 });
    while (antrean.length) {
      var kini = pop();
      if (selesai[kini.key]) continue;
      if (kini.key === tujuan.key) break;
      selesai[kini.key] = true;
      nodes[kini.key].edges.forEach(function (e) {
        if (selesai[e.ke]) return;
        var baru = kini.d + e.jarak;
        if (jarak[e.ke] == null || baru < jarak[e.ke]) {
          jarak[e.ke] = baru;
          sebelum[e.ke] = kini.key;
          push({ key: e.ke, d: baru });
        }
      });
    }
    if (jarak[tujuan.key] == null) return null;
    var keys = [], k = tujuan.key;
    while (k) { keys.push(k); if (k === sumber.key) break; k = sebelum[k]; }
    if (keys[keys.length - 1] !== sumber.key) return null;
    keys.reverse();
    return { coordinates: keys.map(function (id) { return nodes[id].c; }), distanceM: jarak[tujuan.key] };
  }

  function halteDenganNama(nama) {
    var q = String(nama || '').trim().toLowerCase();
    return (cacheHalte && cacheHalte.features || []).filter(function (f) {
      var p = f.properties || {};
      return String(p.stop_name || p.NAMA || '').trim().toLowerCase() === q;
    })[0] || null;
  }

  function proyeksiKeRuas(titik, a, b) {
    var lat0 = titik[1] * Math.PI / 180;
    var skalaX = 111320 * Math.cos(lat0), skalaY = 110574;
    var bx = (b[0] - a[0]) * skalaX, by = (b[1] - a[1]) * skalaY;
    var px = (titik[0] - a[0]) * skalaX, py = (titik[1] - a[1]) * skalaY;
    var panjang2 = bx * bx + by * by;
    var t = panjang2 ? Math.max(0, Math.min(1, (px * bx + py * by) / panjang2)) : 0;
    var c = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
    return { t: t, koordinat: c, jarak: jarakKoordinat(titik, c) };
  }

  function posisiTerdekatPadaGaris(garis, titik) {
    var kumulatif = 0, hasil = null;
    for (var i = 1; i < garis.length; i++) {
      var a = garis[i - 1], b = garis[i];
      var segmen = jarakKoordinat(a, b);
      var proyeksi = proyeksiKeRuas(titik, a, b);
      if (!hasil || proyeksi.jarak < hasil.jarak) {
        hasil = { jarak: proyeksi.jarak, posisi: kumulatif + segmen * proyeksi.t };
      }
      kumulatif += segmen;
    }
    return hasil;
  }

  function perbandinganKoridor(awal, akhir, kodeTerpilih, sumberTerpilih) {
    if (!cacheJalur || !cacheJalur.features) return [];
    var hasil = Object.create(null);
    cacheJalur.features.forEach(function (f) {
      var p = f.properties || {};
      var kode = kunciKoridor(p.KORIDOR || p.route_short_name || p.ROUTE_ID);
      if (!kode || !f.geometry) return;
      var paths = f.geometry.type === 'LineString' ? [f.geometry.coordinates]
        : f.geometry.type === 'MultiLineString' ? f.geometry.coordinates : [];
      var terbaik = null;
      paths.forEach(function (line) {
        if (!line || line.length < 2) return;
        var a = posisiTerdekatPadaGaris(line, awal);
        var b = posisiTerdekatPadaGaris(line, akhir);
        if (!a || !b || a.jarak > 450 || b.jarak > 450) return;
        var jarak = a.jarak + Math.abs(a.posisi - b.posisi) + b.jarak;
        if (!terbaik || jarak < terbaik.jarakM) terbaik = { jarakM: jarak, celahAsalM: a.jarak, celahTujuanM: b.jarak };
      });
      if (!terbaik) return;
      var tipe = normalizeLayanan(p.route_type_text || p.route_desc || p.Type || 'Layanan umum');
      var sumber = p.__rangkumanRoute === false ? 'jakartasatu' : 'gtfs';
      var key = sumber + ':' + kode + ':' + tipe;
      if (!hasil[key] || terbaik.jarakM < hasil[key].jarakM) {
        hasil[key] = {
          kode: kode,
          nama: (infoKoridor(kode) || {}).nama || p.route_short_name || p.JURUSAN || ('Koridor ' + kode),
          tipe: tipe,
          sumber: sumber,
          jarakM: terbaik.jarakM,
          celahAsalM: terbaik.celahAsalM,
          celahTujuanM: terbaik.celahTujuanM,
          terpilih: kode === kunciKoridor(kodeTerpilih) && sumber === sumberTerpilih
        };
      }
    });
    return Object.keys(hasil).map(function (key) { return hasil[key]; }).sort(function (a, b) { return a.jarakM - b.jarakM; });
  }

  function htmlPerbandinganRute(awal, akhir) {
    var pilihan = perbandinganKoridor(awal, akhir, routingKoridor && routingKoridor.kode,
      routingKoridor && routingKoridor.sumber === 'jakartasatu' ? 'jakartasatu' : 'gtfs');
    if (!pilihan.length) {
      return '<div class="tj-route-compare"><b>Perbandingan layanan</b><p>Belum ada satu koridor langsung yang terdeteksi dekat dengan kedua halte. Pertimbangkan perpindahan koridor; urutan transfer belum dihitung.</p></div>';
    }
    var baris = pilihan.slice(0, 6).map(function (r) {
      return '<tr' + (r.terpilih ? ' class="is-selected"' : '') + '><td>' + esc(r.tipe) + '</td><td>'
        + esc(r.nama) + (r.terpilih ? ' <small>dipilih</small>' : '') + '</td><td>'
        + esc((r.jarakM / 1000).toLocaleString('id-ID', { maximumFractionDigits: 2 })) + ' km</td></tr>';
    }).join('');
    return '<div class="tj-route-compare"><b>Perbandingan koridor langsung</b>'
      + '<p>Jarak mengikuti geometri layanan dan mencakup akses lurus halte ke jalur. Urut dari jarak terpendek.</p>'
      + '<div class="tj-route-compare-table"><table><thead><tr><th>Jenis layanan</th><th>Koridor</th><th>Jarak</th></tr></thead><tbody>'
      + baris + '</tbody></table></div></div>';
  }

  function hitungRuteJalan(awal, akhir) {
    return muatRuasJalan(awal, akhir).then(function (features) {
      if (!features.length) throw new Error('Tidak ada ruas jalan JakartaSatu di sekitar kedua halte.');
      var nodes = grafJalan(features);
      var mulai = nodeTerdekat(nodes, awal), selesai = nodeTerdekat(nodes, akhir);
      if (!mulai || !selesai) throw new Error('Halte terlalu jauh dari jaringan jalan yang ditemukan.');
      var hasil = jalurTerpendek(nodes, mulai, selesai);
      if (!hasil) throw new Error('Rute jalan tidak tersambung di area ini.');
      hasil.coordinates.unshift(awal);
      hasil.coordinates.push(akhir);
      hasil.distanceM += jarakKoordinat(awal, mulai.c) + jarakKoordinat(akhir, selesai.c);
      hasil.jumlahRuas = features.length;
      return hasil;
    });
  }

  function routingEl() { return document.getElementById('transjakarta-routing'); }
  function panelHasilRouting() {
    var panel = routingEl();
    return panel && panel.querySelector('[data-tj-routing-result]');
  }

  function namaNamaHalte() {
    if (!cacheHalte || !cacheHalte.features) return [];
    var seen = Object.create(null);
    return cacheHalte.features.map(function (f) {
      var p = f.properties || {};
      return String(p.stop_name || p.NAMA || '').trim();
    }).filter(function (nama) {
      var key = nama.toLowerCase();
      if (!nama || seen[key]) return false;
      seen[key] = true;
      return true;
    });
  }

  function renderSaranHalte(input) {
    var label = input && input.closest('label');
    var list = label && label.querySelector('.tj-stop-suggestions');
    if (!list) return;
    var query = input.value.trim().toLocaleLowerCase('id-ID');
    var matches = namaNamaHalte().filter(function (nama) {
      return !query || nama.toLocaleLowerCase('id-ID').indexOf(query) !== -1;
    }).slice(0, 8);
    list.innerHTML = matches.length ? matches.map(function (nama) {
      return '<button type="button" role="option" class="tj-stop-suggestion" data-tj-stop-name="' + esc(nama) + '">' + esc(nama) + '</button>';
    }).join('') : '<span class="tj-stop-no-suggestion">Halte tidak ditemukan</span>';
    list.hidden = false;
    input.setAttribute('aria-expanded', 'true');
  }

  function renderRouting() {
    var panel = routingEl();
    if (!panel || !routingKoridor) return;
    var r = routingKoridor;
    var nama = r.nama || ('Koridor ' + r.kode);
    var ruas = (r.ruas || []).filter(Boolean).join(' · ') || 'Informasi arah belum tersedia';
    var idAsal = 'tj-routing-halte-asal';
    var idTujuan = 'tj-routing-halte-tujuan';
    panel.innerHTML = '<div class="tj-routing-head">'
      + '<div><span class="tj-routing-eyebrow">PERENCANA PERJALANAN</span><h3>Rute TransJakarta</h3></div>'
      + '<button type="button" class="tj-routing-minimize" data-tj-routing-minimize aria-label="Minimalkan panel routing" title="Minimalkan panel"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M5 12h14"/></svg></button>'
      + '<button type="button" class="tj-routing-close" data-tj-routing-close aria-label="Tutup perencana rute">&times;</button>'
      + '</div>'
      + '<div class="tj-routing-corridor"><span class="tj-routing-dot"></span><div><b>' + esc(nama) + '</b>'
      + '<small>' + esc(r.tipe || 'Layanan TransJakarta') + ' · ' + esc((Number(r.panjangM || 0) / 1000).toLocaleString("id-ID", { maximumFractionDigits: 1 })) + ' km jalur</small></div></div>'
      + '<div class="tj-routing-fields">'
      + '<label for="' + idAsal + '"><span class="tj-routing-origin-dot"></span>'
      + '<input id="' + idAsal + '" aria-label="Halte asal" role="combobox" aria-autocomplete="list" aria-expanded="false" value="' + esc(routingHalteAsal) + '" placeholder="Pilih halte keberangkatan" autocomplete="off">'
      + '<div class="tj-stop-suggestions" role="listbox" hidden></div></label>'
      + '<div class="tj-routing-connector"></div>'
      + '<label for="' + idTujuan + '"><span class="tj-routing-dest-dot"></span>'
      + '<input id="' + idTujuan + '" aria-label="Halte tujuan" role="combobox" aria-autocomplete="list" aria-expanded="false" value="' + esc(routingHalteTujuan) + '" placeholder="Pilih halte tujuan" autocomplete="off">'
      + '<div class="tj-stop-suggestions" role="listbox" hidden></div></label>'
      + '</div>'
      + '<div class="tj-routing-note"><b>Arah layanan</b><span>' + esc(ruas) + '</span>'
      + '<small>Jalur jalan dihitung dari geometri Peta Jalan JakartaSatu. Data ini belum memuat jadwal bus, arah satu arah, penutupan jalan, atau lalu lintas langsung.</small></div>'
      + '<div class="tj-routing-result" data-tj-routing-result aria-live="polite">Pilih dua halte untuk menghitung jalur jalan pendukung.</div>'
      + '<div class="tj-routing-actions"><button type="button" data-tj-routing-swap aria-label="Tukar halte asal dan tujuan" title="Tukar halte">↕</button>'
      + '<button type="button" class="tj-routing-submit" data-tj-routing-submit>Hitung &amp; bandingkan</button></div>';
    panel.hidden = false;
    document.body.classList.add('tj-routing-open');
  }

  function tutupRouting(pulihkanSheet) {
    routingKoridor = null;
    var panel = routingEl();
    if (panel) { panel.hidden = true; panel.classList.remove('is-minimized'); panel.innerHTML = ''; }
    document.body.classList.remove('tj-routing-open');
    var el = sheetEl();
    if (el) { el.classList.remove('tj-routing-mode'); el.style.removeProperty('--sheet-h'); }
    if (pulihkanSheet && el && el.classList.contains('sheet-open')) document.body.classList.add('transjakarta-sheet-open');
  }

  function sheetEl() {
    return document.getElementById('transjakarta-sheet');
  }

  function sheetBody() {
    return document.getElementById('transjakarta-sheet-content');
  }

  function bukaSheet() {
    renderSheet();
    muatData();
    if (typeof window.loadMitraDarat === 'function') window.loadMitraDarat().catch(function () {});
    if (window.SheetDrag) window.SheetDrag.buka(SHEET_ID);
  }

  function tutupSheet() {
    if (window.SheetDrag) window.SheetDrag.close(SHEET_ID);
    else resetTransjakartaSheet();
  }

  function resetTransjakartaSheet() {
    userTutupSheet = true;
    if (typeof window.clearMitraDaratLayers === 'function') window.clearMitraDaratLayers();
    moduleActive = false;
    visibleJalur = false;
    visibleJalurJakartaSatu = false;
    visibleHalte = false;
    visibleAntarmoda = false;
    sementaraHalte = false;
    koridorTerpilih = null;
    koridorDisorot = null;
    jenisDisorot = null;
    sudahTerbang = false;
    state.filter.q = '';
    if (layerAntarmoda && map.hasLayer(layerAntarmoda)) map.removeLayer(layerAntarmoda);
    tutupRouting();
    routingHalteAsal = '';
    routingHalteTujuan = '';
    if (layerRuteJalan && map.hasLayer(layerRuteJalan)) map.removeLayer(layerRuteJalan);
    layerRuteJalan = null;
    var cb = document.getElementById('toggleTransjakarta');
    if (cb) cb.checked = false;
    if (layerJalur) {
      if (map.hasLayer(layerJalur.halo)) map.removeLayer(layerJalur.halo);
      if (map.hasLayer(layerJalur.utama)) map.removeLayer(layerJalur.utama);
      layerJalur.halo.clearLayers();
      layerJalur.utama.clearLayers();
    }
    if (layerJalurJakartaSatu) {
      if (map.hasLayer(layerJalurJakartaSatu.halo)) map.removeLayer(layerJalurJakartaSatu.halo);
      if (map.hasLayer(layerJalurJakartaSatu.utama)) map.removeLayer(layerJalurJakartaSatu.utama);
      layerJalurJakartaSatu.halo.clearLayers();
      layerJalurJakartaSatu.utama.clearLayers();
    }
    if (layerHalte) {
      if (map.hasLayer(layerHalte)) map.removeLayer(layerHalte);
      layerHalte.clearLayers();
    }
    buangLegend();
    renderSheet();
  }

  function barisKoridor(r, sumber) {
    var km = r.panjangM / 1000;
    /* Pemisah ruas memakai karakter "·" langsung, BUKAN entitas
     * &middot;. Baris ini dikunci dengan esc() di bawah, dan esc()
     * mengubah "&" jadi "&amp;" -- jadi &middot; akan tampil apa adanya
     * sebagai teks "&middot;" di layar. Karakter titik tengah itu
     * terpengaruh esc(). */
    var ruas = r.ruas.join(' · ');
    var tipe = r.tipe && r.tipe !== '-' ? r.tipe : 'TransJakarta';
    var kodeKoridor = r.kode && r.kode !== 'Rute' ? String(r.kode) : '-';
    var koridor = r.nama || ('Koridor ' + kodeKoridor);
    var dipilih = sumber === 'gtfs'
      ? String(r.idRute || '') === String(selectedGTFSRouteId || '')
      : kunciKoridor(r.kode) === koridorTerpilih;
    return '<tr class="tj-row' + (dipilih ? ' is-selected' : '') + '" data-koridor="' + esc(r.kode) + '"'
      + (sumber === 'gtfs' ? ' data-tj-route-id="' + esc(r.idRute || '') + '"' : '')
      + (sumber ? ' data-tj-sumber="' + esc(sumber) + '"' : '') + ' tabindex="0">'
      + '<td class="tj-td-koridor"><span class="tj-koridor-toggle">'
      + '<span><b>' + esc(sumber === 'gtfs' ? 'GTFS' : sumber === 'jakartasatu' ? 'JakartaSatu' : 'TransJakarta') + '</b><small>' + esc('Koridor ' + kodeKoridor) + '</small></span></span></td>'
      + '<td class="tj-td-nama"><b>' + esc(koridor) + '</b><small>' + esc(tipe + (sumber === 'gtfs' ? ' · GTFS' : '') + ' · ' + (ruas || '-')) + '</small></td>'
      + '<td class="tj-td-km">' + esc(km.toLocaleString('id-ID', { maximumFractionDigits: 1 })) + ' km</td>'
      + '</tr>';
  }

  function tombolLayer(key, nyala, jumlah, warna, label) {
    return '<button type="button" class="tj-switch' + (nyala ? ' is-on' : '') + '"'
      + ' data-tj-layer="' + key + '"'
      + ' aria-pressed="' + (nyala ? 'true' : 'false') + '">'
      + '<span class="tj-switch-dot"' + (warna ? ' style="background:' + warna + '"' : '') + '></span>'
      + '<span class="tj-switch-label">' + esc(label) + '</span>'
      + '<span class="tj-switch-count">' + esc(jumlah) + '</span>'
      + '</button>';
  }

  function warnaRuteRealtime(kode) {
    var key = String(kode || '').trim();
    var info = infoKoridor(key);
    if (info) return info.line;
    var hue = 0;
    for (var i = 0; i < key.length; i++) hue = (hue * 31 + key.charCodeAt(i)) % 360;
    return 'hsl(' + hue + ', 78%, 48%)';
  }

  function usiaRealtime(waktu) {
    var detik = Math.max(0, Math.floor((Date.now() - waktu) / 1000));
    return detik < 60 ? detik + ' dtk lalu' : Math.floor(detik / 60) + ' mnt lalu';
  }

  function ringkasanRealtime() {
    var jumlah = 0;
    var rute = Object.create(null);
    Object.keys(busRealtime).forEach(function (key) {
      var bus = busRealtime[key];
      if (Date.now() - bus.receivedAt > BUS_REALTIME_REMOVE_MS) return;
      jumlah++;
      rute[bus.route_code] = (rute[bus.route_code] || 0) + 1;
    });
    var daftar = Object.keys(rute).sort(function (a, b) { return a.localeCompare(b, 'id', { numeric: true }); });
    return { jumlah: jumlah, rute: daftar, teks: daftar.map(function (kode) { return kode + ' (' + rute[kode] + ')'; }).join(' · ') };
  }

  function teksTombolRealtime(ringkas) {
    if (ringkas && ringkas.jumlah) return nomor(ringkas.jumlah) + ' bus';
    if (!visibleBusRealtime) return 'lihat';
    return ({ memuat: 'menghubungkan', tersambung: 'menunggu', jeda: 'jeda', gagal: 'offline' })[busRealtimeStatus] || 'menunggu';
  }

  function htmlPopupBusRealtime(bus) {
    var namaKendaraan = bus.bus_body_no || bus.vehicle_id || bus.key;
    var tujuan = bus.trip_headsign || bus.headsign || '-';
    var stopAktif = bus.curr_stops || bus.current_stop || '';
    var stopBerikut = bus.next_stops || bus.next_stop || '';
    function namaStop(v) { return String(v || '').replace(/^[^-]+-/, ''); }
    var eta = Number(bus.next_gate_eta);
    var etaTeks = Number.isFinite(eta) && eta >= 0 ? Math.max(1, Math.round(eta)) + ' menit' : '';
    var html = '<div class="agol-popup tj-bus-popup" style="min-width:220px">';
    html += headerPopup(warnaRuteRealtime(bus.route_code), '<div class="agol-popup-title"><span class="agol-popup-badge-dot" style="background:' + warnaRuteRealtime(bus.route_code) + '"></span>Bus ' + esc(namaKendaraan) + '</div>');
    html += '<div class="agol-popup-body"><div class="agol-popup-fields">';
    html += '<div class="agol-popup-field"><span class="agol-popup-field-label">Rute / tujuan</span><span class="agol-popup-field-value">' + esc(bus.route_code || '-') + ' · ' + esc(tujuan) + '</span></div>';
    if (bus.bus_type) html += '<div class="agol-popup-field"><span class="agol-popup-field-label">Tipe bus</span><span class="agol-popup-field-value">' + esc(bus.bus_type) + '</span></div>';
    if (stopAktif) html += '<div class="agol-popup-field"><span class="agol-popup-field-label">Halte terakhir</span><span class="agol-popup-field-value">' + esc(namaStop(stopAktif)) + '</span></div>';
    if (stopBerikut) html += '<div class="agol-popup-field"><span class="agol-popup-field-label">Halte berikut</span><span class="agol-popup-field-value">' + esc(namaStop(stopBerikut)) + (etaTeks ? ' · ' + esc(etaTeks) : '') + '</span></div>';
    html += '<div class="agol-popup-field"><span class="agol-popup-field-label">Posisi</span><span class="agol-popup-field-value">' + Number(bus.lat).toFixed(5) + ', ' + Number(bus.lon).toFixed(5) + '</span></div>';
    if (bus.bearing != null && Number.isFinite(Number(bus.bearing))) html += '<div class="agol-popup-field"><span class="agol-popup-field-label">Arah kendaraan</span><span class="agol-popup-field-value">' + Math.round(Number(bus.bearing)) + '°</span></div>';
    html += '<div class="agol-popup-field"><span class="agol-popup-field-label">Pembaruan data</span><span class="agol-popup-field-value">' + esc(usiaRealtime(bus.receivedAt)) + '</span></div>';
    html += '</div></div><div class="agol-popup-footer"><span>Sumber: feed MQTT TransJakarta · indikatif</span></div></div>';
    return html;
  }

  function gayaBusRealtime(bus) {
    var stale = Date.now() - bus.receivedAt > BUS_REALTIME_STALE_MS;
    return { pane: 'transjakartaRealtimePane', radius: 5, color: '#fff', weight: 1.2, opacity: stale ? .55 : 1, fillColor: warnaRuteRealtime(bus.route_code), fillOpacity: stale ? .45 : .95 };
  }

  function tampilkanStatusRealtime() {
    var status = document.getElementById('tj-realtime-status');
    var detail = document.getElementById('tj-realtime-detail');
    var tombol = document.querySelector('#transjakarta-sheet [data-tj-layer="realtime"]');
    var ringkas = ringkasanRealtime();
    if (tombol) {
      var hitung = tombol.querySelector('.tj-switch-count');
      if (hitung) hitung.textContent = teksTombolRealtime(ringkas);
    }
    if (!status) return;
    status.className = 'tj-realtime-status is-' + busRealtimeStatus;
    var label = {
      mati: 'Pelacakan nonaktif',
      memuat: 'Menghubungkan ke feed real-time…',
      tersambung: 'Terhubung · menunggu posisi bus',
      live: 'LIVE · ' + nomor(ringkas.jumlah) + ' bus terpantau',
      jeda: 'Feed tersambung, tetapi data bus sedang jeda',
      gagal: 'Feed real-time tidak tersedia'
    };
    status.innerHTML = '<span class="tj-realtime-pulse" aria-hidden="true"></span><b>' + esc(label[busRealtimeStatus] || label.mati) + '</b>';
    if (detail) {
      var bagian = [];
      if (ringkas.teks) bagian.push('Rute: ' + ringkas.teks);
      if (busRealtimeLastAt) bagian.push('Data terakhir ' + usiaRealtime(busRealtimeLastAt));
      if (!visibleBusRealtime) bagian.push('Aktifkan untuk menampilkan armada di peta');
      detail.textContent = bagian.join(' · ') || 'Posisi bus dan halte berikutnya akan tampil jika tersedia di feed.';
    }
  }

  function terimaBusRealtime(topic, payload) {
    var data;
    try { data = JSON.parse(payload && payload.toString ? payload.toString() : String(payload)); }
    catch (e) { return; }
    if (!data || typeof data !== 'object') return;
    var route = String(data.route_code || '').trim().toUpperCase();
    var key = String(topic || '').split('/').pop() || String(data.bus_body_no || data.vehicle_id || '');
    var lat = Number(data.snap_latitude != null ? data.snap_latitude : data.latitude);
    var lon = Number(data.snap_longitude != null ? data.snap_longitude : data.longitude);
    if (!route || !key || !Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) return;
    var bus = busRealtime[key] || { key: key, marker: null };
    Object.keys(data).forEach(function (field) { bus[field] = data[field]; });
    bus.key = key;
    bus.route_code = route;
    bus.lat = lat;
    bus.lon = lon;
    bus.bearing = data.bearing != null && Number.isFinite(Number(data.bearing)) ? Number(data.bearing) : null;
    bus.receivedAt = Date.now();
    busRealtime[key] = bus;
    busRealtimeLastAt = bus.receivedAt;
    busRealtimeSeen++;
    if (visibleBusRealtime && busRealtimeLayer) {
      if (!bus.marker) {
        bus.marker = L.circleMarker([lat, lon], gayaBusRealtime(bus));
        bus.marker.bindPopup(htmlPopupBusRealtime(bus), { maxWidth: 320, className: 'agol-leaflet-popup' });
        bus.marker.addTo(busRealtimeLayer);
      } else {
        bus.marker.setLatLng([lat, lon]);
        bus.marker.setStyle(gayaBusRealtime(bus));
        if (bus.marker.isPopupOpen()) bus.marker.getPopup().setContent(htmlPopupBusRealtime(bus));
      }
    }
    if (busRealtimeStatus !== 'live') {
      busRealtimeStatus = 'live';
      tampilkanStatusRealtime();
    }
  }

  function setRealtimeBus(aktif) {
    visibleBusRealtime = !!aktif;
    if (visibleBusRealtime) {
      if (!map.getPane('transjakartaRealtimePane')) map.createPane('transjakartaRealtimePane');
      map.getPane('transjakartaRealtimePane').style.zIndex = '433';
      if (!busRealtimeLayer) busRealtimeLayer = L.layerGroup([], { pane: 'transjakartaRealtimePane' });
      Object.keys(busRealtime).forEach(function (key) {
        var bus = busRealtime[key];
        if (Date.now() - bus.receivedAt > BUS_REALTIME_REMOVE_MS) return;
        if (!bus.marker) {
          bus.marker = L.circleMarker([bus.lat, bus.lon], gayaBusRealtime(bus));
          bus.marker.bindPopup(htmlPopupBusRealtime(bus), { maxWidth: 320, className: 'agol-leaflet-popup' });
        }
        bus.marker.addTo(busRealtimeLayer);
      });
      if (!map.hasLayer(busRealtimeLayer)) busRealtimeLayer.addTo(map);
      sambungkanRealtimeBus();
    } else {
      if (busRealtimeLayer && map.hasLayer(busRealtimeLayer)) map.removeLayer(busRealtimeLayer);
      if (busRealtimeClient) {
        try { busRealtimeClient.end(true); } catch (e) {}
        busRealtimeClient = null;
      }
      busRealtimeStatus = 'mati';
    }
    tampilkanStatusRealtime();
    renderSheet();
  }

  function sambungkanRealtimeBus() {
    if (!visibleBusRealtime || busRealtimeClient) return;
    if (!window.mqtt || typeof window.mqtt.connect !== 'function') {
      busRealtimeStatus = 'gagal';
      tampilkanStatusRealtime();
      return;
    }
    busRealtimeStatus = 'memuat';
    tampilkanStatusRealtime();
    try {
      busRealtimeClient = window.mqtt.connect(BUS_REALTIME_URL, {
        clientId: 'ruangkita_' + Math.random().toString(16).slice(2, 10),
        reconnectPeriod: 4000,
        connectTimeout: 10000,
        keepalive: 45,
        clean: true
      });
      busRealtimeClient.on('connect', function () {
        if (!visibleBusRealtime) return;
        busRealtimeStatus = busRealtimeLastAt && Date.now() - busRealtimeLastAt < BUS_REALTIME_STALE_MS ? 'live' : 'tersambung';
        busRealtimeClient.subscribe(BUS_REALTIME_TOPIC, function (err) {
          if (err) { busRealtimeStatus = 'gagal'; tampilkanStatusRealtime(); }
        });
        tampilkanStatusRealtime();
      });
      busRealtimeClient.on('reconnect', function () { if (visibleBusRealtime) { busRealtimeStatus = 'memuat'; tampilkanStatusRealtime(); } });
      busRealtimeClient.on('close', function () { if (visibleBusRealtime && busRealtimeStatus !== 'gagal') { busRealtimeStatus = 'jeda'; tampilkanStatusRealtime(); } });
      busRealtimeClient.on('error', function () { if (visibleBusRealtime && !busRealtimeLastAt) { busRealtimeStatus = 'gagal'; tampilkanStatusRealtime(); } });
      busRealtimeClient.on('message', terimaBusRealtime);
    } catch (e) {
      busRealtimeClient = null;
      busRealtimeStatus = 'gagal';
      tampilkanStatusRealtime();
    }
  }

  window.setInterval(function () {
    var now = Date.now();
    Object.keys(busRealtime).forEach(function (key) {
      var bus = busRealtime[key];
      var age = now - bus.receivedAt;
      if (age > BUS_REALTIME_REMOVE_MS) {
        if (bus.marker && busRealtimeLayer) busRealtimeLayer.removeLayer(bus.marker);
        delete busRealtime[key];
      } else if (bus.marker) {
        bus.marker.setStyle(gayaBusRealtime(bus));
        if (bus.marker.isPopupOpen()) bus.marker.getPopup().setContent(htmlPopupBusRealtime(bus));
      }
    });
    if (visibleBusRealtime && busRealtimeLastAt && now - busRealtimeLastAt > BUS_REALTIME_STALE_MS && busRealtimeStatus === 'live') busRealtimeStatus = 'jeda';
    tampilkanStatusRealtime();
  }, 5000);

  function renderSheet() {
    var body = sheetBody();
    if (!body) return;

    if (state.gagal) {
      body.innerHTML = '<div class="tj-kosong">'
        + '<b>Data TransJakarta belum bisa dimuat.</b>'
        + '<span>Layanan jaringan TransJakarta sedang tidak terjangkau. Coba beberapa saat lagi.</span>'
        + '</div>';
      return;
    }

    if (!state.dimuat) {
      body.innerHTML = '<div class="tj-kosong"><b>Memuat data koridor&hellip;</b></div>';
      return;
    }

    var filtered = state.ringkas.filter(cocokFilterKoridor).sort(function (a, b) {
      var urutJenis = String(a.tipe || '').localeCompare(String(b.tipe || ''), 'id', { sensitivity: 'base' });
      return urutJenis || String(a.nama || a.kode || '').localeCompare(String(b.nama || b.kode || ''), 'id', { sensitivity: 'base', numeric: true });
    });
    var filteredJakartaSatu = state.ringkasJakartaSatu.filter(cocokFilterKoridor).sort(function (a, b) {
      var urutJenis = String(a.tipe || '').localeCompare(String(b.tipe || ''), 'id', { sensitivity: 'base' });
      return urutJenis || String(a.nama || a.kode || '').localeCompare(String(b.nama || b.kode || ''), 'id', { sensitivity: 'base', numeric: true });
    });
    var filteredGTFS = state.ringkasGTFS.filter(cocokFilterKoridor).sort(function (a, b) {
      var urutJenis = String(a.tipe || '').localeCompare(String(b.tipe || ''), 'id', { sensitivity: 'base' });
      return urutJenis || String(a.nama || a.kode || '').localeCompare(String(b.nama || b.kode || ''), 'id', { sensitivity: 'base', numeric: true });
    });
    var baris = filtered.map(barisKoridor).join('');
    var barisJakartaSatu = filteredJakartaSatu.map(function (r) { return barisKoridor(r, 'jakartasatu'); }).join('');
    var barisGTFS = filteredGTFS.map(function (r) { return barisKoridor(r, 'gtfs'); }).join('');
    var ada = filtered.filter(function (r) { return r.panjangM > 0; }).length;
    var totalKm = filtered.reduce(function (sum, r) { return sum + r.panjangM; }, 0) / 1000;
    var km = esc(totalKm.toLocaleString('id-ID', { maximumFractionDigits: 0 }));
    var ringkasanJangkauan = state.jangkauanTJ || {};

    body.innerHTML =
      '<div class="tj-stat tj-stat-has-gtfs" style="grid-template-columns:repeat(4,minmax(0,1fr))">'
      + '<div class="tj-stat-item"><b>' + nomor(ada) + '</b><span>koridor</span></div>'
      + '<div class="tj-stat-item"><b>' + km + '</b><span>km total</span></div>'
      + '<div class="tj-stat-item"><b>' + (state.halte === null || state.halteError ? '—' : nomor(state.halte)) + '</b><span>' + (state.halteError ? 'data gagal' : (state.halte === null ? 'memuat halte' : 'halte')) + '</span></div>'
      + '<button type="button" class="tj-stat-item tj-cardGTFS' + (visibleJalurGTFS ? ' is-on' : '') + '"'
      + ' data-tj-layer="gtfs"'
      + ' aria-pressed="' + (visibleJalurGTFS ? 'true' : 'false') + '"'
      + ' aria-label="Tampilkan jalur GTFS TransJakarta">'
      + '<b>' + (cacheJalurGTFS ? nomor(state.ringkasGTFS.length) : '—') + '</b><span>rute GTFS</span></button>'
      + '</div>'
      + '<div class="tj-ctrl">'
      + tombolLayer('antarmoda', visibleAntarmoda, state.antarmodaError ? 'gagal' : (state.antarmoda ? nomor(state.antarmoda) + ' simpul' : 'lihat'), '', 'KRL · MRT · LRT · Kereta Bandara')
      + tombolLayer('jalur', visibleJalur, ada + ' koridor', '', 'TransJakarta · Jalur Koridor')
      + tombolLayer('halte', visibleHalte, state.halteError ? 'gagal' : (state.halte === null ? 'memuat' : nomor(state.halte) + ' titik'), '#0e7490', 'Titik halte TransJakarta')
      + tombolLayer('gtfs', visibleJalurGTFS, state.gtfsError ? 'gagal' : (cacheJalurGTFS ? nomor(cacheJalurGTFS.features.length) + ' jalur' : 'lihat'), '#0ea5e9', 'Rute GTFS · Bus & feeder')
      + tombolLayer('mitra-darat', !!(document.getElementById('geotransLayerMaster') && document.getElementById('geotransLayerMaster').checked), 'API', '#078b86', 'Mitra Darat')
      + '</div>'
      + (state.gtfsError ? '<p class="tj-info-jangkauan-error">' + esc(state.gtfsError) + '</p>' : '')
      + '<section class="tj-info-tarif" aria-label="Tarif dan jam layanan TransJakarta">'
      + '<h4>Tarif &amp; jam layanan</h4>'
      + '<div class="tj-info-tarif-grid">'
      + '<div><b>Rp2.000</b><span>Tarif pagi, pukul 05.00–07.00 WIB</span></div>'
      + '<div><b>Rp3.500</b><span>Tarif reguler, pukul 07.01–04.59 WIB</span></div>'
      + '<div><b>Rp0</b><span>Mikrotrans</span></div>'
      + '<div><b>Jam layanan</b><span>Koridor utama 24 jam; feeder dan Mikrotrans umumnya 05.00–22.00 WIB</span></div>'
      + '</div>'
      + '<p>Jam dapat berbeda menurut rute dan berubah saat ada penyesuaian layanan. Tarif khusus atau gratis bagi kelompok tertentu mengikuti ketentuan yang berlaku.</p>'
      + '<div class="tj-info-sumber">Sumber: <a href="https://transjakarta.co.id/about/company-profile" target="_blank" rel="noopener noreferrer">TransJakarta</a> · <a href="https://jdih.jakarta.go.id/dokumenPeraturanDirectory/0031/2025absPERGUB003133.pdf" target="_blank" rel="noopener noreferrer">Pergub DKI Jakarta No. 33/2025</a></div>'
      + '</section>'
      + '<section class="tj-info-jangkauan" aria-label="Analisis jangkauan TransJakarta">'
      + '<h4>Jangkauan &amp; aktivitas sekitar</h4>'
      + '<div class="tj-info-jangkauan-grid">'
      + '<div><b>' + (ringkasanJangkauan.luas500 != null ? esc(formatAreaJangkauan(ringkasanJangkauan.luas500)) : 'Memuat') + '</b><span>Buffer jaringan 500 m</span></div>'
      + '<div><b>' + (ringkasanJangkauan.luas1000 != null ? esc(formatAreaJangkauan(ringkasanJangkauan.luas1000)) : 'Memuat') + '</b><span>Buffer jaringan 1 km</span></div>'
      + '<div><b>' + (ringkasanJangkauan.ruasCount != null ? nomor(ringkasanJangkauan.ruasCount) : 'Memuat') + '</b><span>segmen jaringan</span></div>'
      + '<div><b>' + (ringkasanJangkauan.halteCount != null ? nomor(ringkasanJangkauan.halteCount) : 'Memuat') + '</b><span>halte dalam dataset</span></div>'
      + '<div><b>' + (ringkasanJangkauan.usahaCount != null ? nomor(ringkasanJangkauan.usahaCount) : 'Memuat') + '</b><span>titik bangunan usaha</span></div>'
      + '</div>'
      + '<div class="tj-info-jangkauan-layers">'
      + tombolLayer('jangkauan-500', visibleJangkauan500, ringkasanJangkauan.area500Count != null ? nomor(ringkasanJangkauan.area500Count) + ' area' : 'lihat', '#14b8a6', 'Area 500 m')
      + tombolLayer('jangkauan-1000', visibleJangkauan1000, ringkasanJangkauan.area1000Count != null ? nomor(ringkasanJangkauan.area1000Count) + ' area' : 'lihat', '#38bdf8', 'Area 1 km')
      + tombolLayer('bangunan-usaha', visibleBangunanUsaha, ringkasanJangkauan.usahaCount != null ? nomor(ringkasanJangkauan.usahaCount) + ' titik' : 'lihat', '#f97316', 'Bangunan usaha')
      + '</div>'
      + (state.jangkauanTJError ? '<p class="tj-info-jangkauan-error">Data analisis jangkauan belum bisa dimuat. Coba aktifkan layer lagi.</p>' : '')
      + '<p class="tj-info-jangkauan-note">Buffer mengukur jarak dari jaringan TransJakarta, bukan estimasi waktu tempuh. Luas dihitung dari poligon pada dataset.</p>'
      + '<div class="tj-info-sumber">Sumber: <a href="https://services5.arcgis.com/h1YxcBX0SJlA4Mtf/arcgis/rest/services/JANGKAUAN_TRANSJAKARTA_KARINA/FeatureServer" target="_blank" rel="noopener noreferrer">Jangkauan TransJakarta Karina</a></div>'
      + '</section>'
      + '<div class="tj-filter-box">'
      + '<div class="tj-filter-row">'
      + '<label class="tj-filter-label" for="tj-filter-search">Cari koridor</label>'
      + '<input id="tj-filter-search" class="tj-filter-search" type="search" value="' + esc(state.filter.q || '') + '" placeholder="Cari kode atau nama koridor" aria-label="Cari koridor TransJakarta">'
      + '</div>'
      + '</div>'
      + '<div class="tj-table-wrap tj-corridor-table-wrap"><table class="tj-table tj-corridor-table">'
      + '<thead><tr><th class="tj-th-koridor">Sumber / jenis</th><th class="tj-th-nama">Nama jaringan / koridor</th><th class="tj-th-km">Informasi</th></tr></thead>'
      + '<tbody id="tj-unified-table-body">' + (baris + barisJakartaSatu + barisGTFS) + '</tbody></table></div>'
      + '<section class="tj-halte-table-section" aria-labelledby="tj-halte-table-title">'
      + '<div class="tj-halte-table-head"><h3 id="tj-halte-table-title">Database Halte</h3><label class="tj-halte-search"><input id="tj-halte-search" type="search" placeholder="Cari nama halte" aria-label="Cari nama halte"></label><label class="tj-halte-region"><span>Wilayah</span><select id="tj-halte-region-filter" aria-label="Filter halte menurut wilayah"><option value="">Semua wilayah</option></select></label></div>'
      + '<div class="tj-table-wrap tj-halte-table-wrap"><table class="tj-table"><thead><tr><th>Halte</th><th>Koridor</th></tr></thead><tbody id="tj-halte-table-body"></tbody></table></div>'
      + '<div id="tj-halte-pagination" class="tj-halte-pagination"></div>'
      + '</section>'
      + '<div class="tj-sumber">Sumber jalur koridor: <a href="https://www.arcgis.com/apps/dashboards/0dd76316c0b5471ea4d593b9a3a30f49" target="_blank" rel="noopener noreferrer">Dashboard Aksesibilitas TransJakarta</a>. Jalur tambahan GTFS dimuat hanya saat sakelarnya diaktifkan.</div>';
    if (window.renderMitraDaratRows) window.renderMitraDaratRows();
    tampilkanStatusRealtime();
    if (!state.jangkauanTJ && !state.jangkauanTJError && !promiseJangkauanTJ) {
      muatDataJangkauanTransjakarta().then(function () { renderSheet(); }).catch(function (err) {
        state.jangkauanTJError = err && err.message ? err.message : 'Data jangkauan tidak tersedia.';
        renderSheet();
      });
    }
  }

  /* Klik baris = zoom ke koridor itu. Dipakai bersama klik+tap karena
   * sheet ini dipakai di HP. */
  function pasangInteraksiSheet() {
    var body = sheetBody();
    if (!body || body.__tjPasang) return;
    body.__tjPasang = true;

    function keTombolLayer(e) {
      var btn = e.target.closest ? e.target.closest('[data-tj-layer]') : null;
      if (!btn || !body.contains(btn)) return false;
      var key = btn.dataset.tjLayer;
      if (key === 'jalur') setJalur(!visibleJalur);
      else if (key === 'gtfs') setJalurGTFS(!visibleJalurGTFS);
      else if (key === 'jakartasatu-jalur') setJalurJakartaSatu(!visibleJalurJakartaSatu);
      else if (key === 'antarmoda') tampilkanAntarmoda(!visibleAntarmoda);
      else if (key === 'halte') setHalte(!visibleHalte);
      else if (key === 'mitra-darat') {
        var mitraDaratToggle = document.getElementById('geotransLayerMaster');
        if (!mitraDaratToggle) return false;
        mitraDaratToggle.checked = !mitraDaratToggle.checked;
        mitraDaratToggle.dispatchEvent(new Event('change'));
        renderSheet();
      }
      else if (key === 'jangkauan-500') setLayerJangkauanTransjakarta(500, !visibleJangkauan500);
      else if (key === 'jangkauan-1000') setLayerJangkauanTransjakarta(1000, !visibleJangkauan1000);
      else if (key === 'bangunan-usaha') setLayerBangunanUsaha(!visibleBangunanUsaha);
      else return false;
      return true;
    }

    function keBaris(e) {
      var tr = e.target.closest ? e.target.closest('.tj-row') : null;
      if (!tr) return;
      var kode = tr.dataset.koridor;
      var sumberGTFS = tr.dataset.tjSumber === 'gtfs';
      var sumberJakartaSatu = tr.dataset.tjSumber === 'jakartasatu';
      if (sumberGTFS) {
        /* Layer dashboard/JakartaSatu bisa tetap aktif dari quicklayer.
         * Matikan keduanya saat pengguna memilih rute GTFS supaya peta
         * hanya menonjolkan satu rute yang sedang dipilih. */
        if (visibleJalur) setJalur(false);
        if (visibleJalurJakartaSatu) setJalurJakartaSatu(false);
        selectedGTFSRouteId = tr.dataset.tjRouteId || null;
        if (!visibleJalurGTFS) setJalurGTFS(true);
        renderLayerGTFS();
        zoomKeRuteGTFS(tr.dataset.tjRouteId);
      } else if (sumberJakartaSatu) {
        if (!visibleJalurJakartaSatu) setJalurJakartaSatu(true);
      } else if (!visibleJalur) {
        setJalur(true);
      }
      if (!sumberGTFS) {
        pilihKoridor(kode, { zoom: false });
        zoomKeKoridor(kode);
      }
      if (layerRuteJalan && map.hasLayer(layerRuteJalan)) map.removeLayer(layerRuteJalan);
      layerRuteJalan = null;
      var daftarKoridor = sumberGTFS ? state.ringkasGTFS : (sumberJakartaSatu ? state.ringkasJakartaSatu : state.ringkas);
      routingKoridor = daftarKoridor.filter(function (r) {
        return sumberGTFS ? String(r.idRute) === String(tr.dataset.tjRouteId) : kunciKoridor(r.kode) === kunciKoridor(kode);
      })[0]
        || { kode: kode, nama: 'Koridor ' + kode, tipe: 'Layanan TransJakarta', panjangM: 0, ruas: [] };
      routingKoridor.sumber = sumberGTFS ? 'gtfs' : (sumberJakartaSatu ? 'jakartasatu' : 'gtfs');
      var el = sheetEl();
      if (el) {
        el.classList.add('tj-routing-mode');
      }
      var panelAktif = routingEl();
      if (panelAktif) panelAktif.classList.remove('is-minimized');
      document.body.classList.remove('transjakarta-sheet-open', 'transjakarta-sheet-minimized');
      renderRouting();
      renderSheet();
    }

    body.addEventListener('click', function (e) {
      if (keTombolLayer(e)) return;
      keBaris(e);
    });

    body.addEventListener('input', function (e) {
      var target = e.target;
      if (!target || !body.contains(target)) return;
      if (target.matches && target.matches('.tj-filter-search')) {
        state.filter.q = target.value;
        koridorDisorot = null;
        jenisDisorot = null;
        renderSheet();
        refreshLayerJalur();
        return;
      }
    });

    var panelRouting = routingEl();
    if (panelRouting) panelRouting.addEventListener('click', function (e) {
      var close = e.target.closest && e.target.closest('[data-tj-routing-close]');
      if (close) { tutupRouting(true); return; }
      var minimize = e.target.closest && e.target.closest('[data-tj-routing-minimize]');
      if (minimize) {
        var minimized = panelRouting.classList.toggle('is-minimized');
        document.body.classList.toggle('tj-routing-open', !minimized && !panelRouting.hidden);
        minimize.setAttribute('aria-label', minimized ? 'Perluas panel routing' : 'Minimalkan panel routing');
        minimize.setAttribute('title', minimized ? 'Perluas panel' : 'Minimalkan panel');
        minimize.innerHTML = minimized
          ? '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M5 12h14M12 5v14"/></svg>'
          : '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M5 12h14"/></svg>';
        return;
      }
      var swap = e.target.closest && e.target.closest('[data-tj-routing-swap]');
      if (swap) {
        var asal = document.getElementById('tj-routing-halte-asal');
        var tujuan = document.getElementById('tj-routing-halte-tujuan');
        routingHalteAsal = tujuan ? tujuan.value : routingHalteTujuan;
        routingHalteTujuan = asal ? asal.value : routingHalteAsal;
        renderRouting();
        return;
      }
      var submit = e.target.closest && e.target.closest('[data-tj-routing-submit]');
      if (submit && routingKoridor) {
        var asalEl = document.getElementById('tj-routing-halte-asal');
        var tujuanEl = document.getElementById('tj-routing-halte-tujuan');
        routingHalteAsal = asalEl ? asalEl.value.trim() : '';
        routingHalteTujuan = tujuanEl ? tujuanEl.value.trim() : '';
        if (!routingHalteAsal || !routingHalteTujuan) {
          submit.textContent = 'Pilih halte asal dan tujuan';
          return;
        }
        if (routingHalteAsal.toLowerCase() === routingHalteTujuan.toLowerCase()) {
          submit.textContent = 'Pilih dua halte yang berbeda';
          return;
        }
        var asalFeature = halteDenganNama(routingHalteAsal);
        var tujuanFeature = halteDenganNama(routingHalteTujuan);
        if (!asalFeature || !tujuanFeature) {
          var hasilInvalid = panelHasilRouting();
          if (hasilInvalid) hasilInvalid.textContent = 'Pilih halte dari daftar saran agar nama dan lokasinya dikenali.';
          return;
        }
        var awal = asalFeature.geometry && asalFeature.geometry.coordinates;
        var akhir = tujuanFeature.geometry && tujuanFeature.geometry.coordinates;
        if (!awal || !akhir) return;
        submit.disabled = true;
        submit.textContent = 'Menghitung jalur jalan…';
        var hasilEl = panelHasilRouting();
        if (hasilEl) hasilEl.textContent = 'Memuat ruas jalan JakartaSatu di sekitar perjalanan…';
        hitungRuteJalan(awal, akhir).then(function (hasil) {
          if (layerRuteJalan && map.hasLayer(layerRuteJalan)) map.removeLayer(layerRuteJalan);
          if (!map.getPane('transjakartaRoutingPane')) map.createPane('transjakartaRoutingPane');
          map.getPane('transjakartaRoutingPane').style.zIndex = 460;
          layerRuteJalan = L.polyline(hasil.coordinates.map(function (c) { return [c[1], c[0]]; }), {
            pane: 'transjakartaRoutingPane', color: '#06b6d4', weight: 6, opacity: .95,
            lineCap: 'round', lineJoin: 'round'
          }).addTo(map);
          map.fitBounds(layerRuteJalan.getBounds(), { padding: [44, 44], maxZoom: 16 });
          var km = (hasil.distanceM / 1000).toLocaleString('id-ID', { maximumFractionDigits: 2 });
          if (hasilEl) hasilEl.innerHTML = '<div class="tj-route-road-summary"><b>Akses jalan pendukung: ' + esc(km) + ' km</b><span>Jaringan JakartaSatu · ' + esc(hasil.jumlahRuas) + ' fitur jalan di area rute</span></div>'
            + htmlPerbandinganRute(awal, akhir);
          submit.textContent = 'Hitung ulang jalur jalan';
        }).catch(function (err) {
          if (hasilEl) hasilEl.textContent = err && err.message ? err.message : 'Jaringan jalan gagal dimuat. Periksa koneksi lalu coba lagi.';
          submit.textContent = 'Coba hitung lagi';
        }).then(function () { submit.disabled = false; });
        return;
      }
    });

    if (panelRouting) panelRouting.addEventListener('input', function (e) {
      if (e.target.id === 'tj-routing-halte-asal') routingHalteAsal = e.target.value;
      if (e.target.id === 'tj-routing-halte-tujuan') routingHalteTujuan = e.target.value;
      if (e.target.matches && e.target.matches('.tj-routing-fields input')) renderSaranHalte(e.target);
    });
    if (panelRouting) panelRouting.addEventListener('focusin', function (e) {
      if (e.target.matches && e.target.matches('.tj-routing-fields input')) renderSaranHalte(e.target);
    });
    if (panelRouting) panelRouting.addEventListener('click', function (e) {
      var option = e.target.closest && e.target.closest('[data-tj-stop-name]');
      if (option) {
        var label = option.closest('label');
        var input = label && label.querySelector('input');
        if (input) {
          input.value = option.getAttribute('data-tj-stop-name');
          input.setAttribute('aria-expanded', 'false');
          if (input.id === 'tj-routing-halte-asal') routingHalteAsal = input.value;
          if (input.id === 'tj-routing-halte-tujuan') routingHalteTujuan = input.value;
          var list = label.querySelector('.tj-stop-suggestions');
          if (list) list.hidden = true;
        }
      }
    });
    if (panelRouting) panelRouting.addEventListener('focusout', function (e) {
      var input = e.target;
      if (!input.matches || !input.matches('.tj-routing-fields input')) return;
      window.setTimeout(function () {
        if (document.activeElement && document.activeElement.closest('.tj-stop-suggestions')) return;
        var label = input.closest('label');
        var list = label && label.querySelector('.tj-stop-suggestions');
        if (list) list.hidden = true;
        input.setAttribute('aria-expanded', 'false');
      }, 180);
    });

    body.addEventListener('keydown', function (e) {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      if (e.target.closest && e.target.closest('[data-tj-layer]')) return;
      if (!e.target.closest || !e.target.closest('.tj-row')) return;
      e.preventDefault();
      keBaris(e);
    });
  }

  /* Baris sheet dipakai untuk menelusuri koridor, jadi harus punya
   * akibat yang nyata: kalau tidak ada layer di layar, zoomToBounds
   * tidak terlihat efeknya dan klik baris terasa mati. Karena itu
   * halte ikut dinyalakan sementara supaya titik-titiknya terlihat,
   * lalu dikembalikan ke kondisi semula -- bukan dipaksa nyala. */
  var sementaraHalte = false;
  function zoomKeKoridor(kode) {
    if (!cacheJalur) return;
    var feats = cacheJalur.features.filter(function (f) {
      return kunciKoridor((f.properties || {}).KORIDOR) === kode;
    });
    if (!feats.length) return;

    var group = L.geoJSON({ type: 'FeatureCollection', features: feats });
    try { map.fitBounds(group.getBounds(), { padding: [40, 40], maxZoom: 15 }); } catch (e) { /* geometri rusak */ }

    if (!layerHalte) return;
    if (!visibleHalte) {
      sementaraHalte = true;
      tampilkanHalte(true);
    }
  }

  function zoomKeRuteGTFS(idRute) {
    if (!cacheJalurGTFS) return;
    var fitur = cacheJalurGTFS.features.filter(function (f) {
      return String((f.properties || {}).route_id || '') === String(idRute || '');
    });
    if (!fitur.length) return;
    try {
      map.fitBounds(L.geoJSON({ type: 'FeatureCollection', features: fitur }).getBounds(), { padding: [40, 40], maxZoom: 15 });
    } catch (e) { /* geometri rusak */ }
  }

  /* Sakelar dalam sheet hanya mengatur visibilitas sublayer. Layer utama
   * dan sheet tetap hidup sampai sakelar utama Transjakarta dimatikan. */
  function setJalur(v) {
    if (v) {
      /* Saat layer dinyalakan kembali, tampilkan seluruh koridor dari
       * dataset. Pilihan koridor sebelumnya hanya berlaku untuk sorotan
       * sementara dan tidak boleh menyisakan satu rute saja di peta. */
      if (!visibleJalur) koridorTerpilih = null;
      tampilkanJalur(true);
      buatLegend();
    }
    else {
      koridorDisorot = null;
      jenisDisorot = null;
      tampilkanJalur(false);
      if (!visibleJalurJakartaSatu) buangLegend();
    }
    renderSheet();
  }

  function setJalurJakartaSatu(v) {
    if (v) { tampilkanJalurJakartaSatu(true); buatLegend(); }
    else {
      koridorDisorot = null;
      jenisDisorot = null;
      tampilkanJalurJakartaSatu(false);
      if (!visibleJalur) buangLegend();
    }
    renderSheet();
  }

  function setHalte(v) {
    if (v) { tampilkanHalte(true); }
    else {
      tampilkanHalte(false);
      /* Kalau halte hanya dinyalakan sementara untuk zoom koridor,
       * matikan lagi supaya tidak menggantung tanpa disengaja. */
      if (sementaraHalte) sementaraHalte = false;
    }
    renderSheet();
  }

  /* ── init ── */
  document.addEventListener('DOMContentLoaded', function () {
    pasangInteraksiSheet();

    /* Checkbox individual tidak lagi dipakai. Kontrol Jalur dan Halte
     * pindah ke dalam sheet; Layer Catalog menyimpan satu sakelar
     * utama (toggleTransjakarta). Listener di bawah hanya untuk itu,
     * supaya mengaktifkan dari mana pun melewati setter yang sama. */
    var cbUtama = document.getElementById('toggleTransjakarta');
    if (cbUtama) {
      cbUtama.addEventListener('change', function () {
        userTutupSheet = false;
        window.toggleTransjakarta(this.checked);
      });
    }

    if (window.SheetDrag) {
      window.SheetDrag.register(SHEET_ID, {
        el: 'transjakarta-sheet',
        openClass: 'sheet-open',
        minClass: 'sheet-minimized',
        bodyOpen: 'transjakarta-sheet-open',
        bodyMin: 'transjakarta-sheet-minimized',
        handle: '.tj-sheet-handle',
        header: '.tj-sheet-head',
        minButton: '.tj-sheet-minimize',
        labelMin: 'Minimalkan sheet Transportasi Umum',
        labelOpen: 'Perluas sheet Transportasi Umum',
        onClose: resetTransjakartaSheet
      });
    }

    var btnTutup = document.getElementById('transjakarta-sheet-close');
    if (btnTutup) btnTutup.addEventListener('click', function () { tutupSheet(); });
    var btnMin = document.getElementById('transjakarta-sheet-minimize');
    if (btnMin) btnMin.addEventListener('click', function () {
      if (window.SheetDrag) window.SheetDrag.toggleMinimize(SHEET_ID);
    });
  });

  /* Sakelar utama Layer Catalog. Menyala = buka sheet dan nyalakan
   * jaringan koridor. Mati = matikan semuanya.
   *
   * Toggle Jalur dan Toggle Halte tidak lagi punya checkbox sendiri di
   * Layer Catalog; keduanya hidup di dalam sheet. Fungsi lama
   * toggleTransjakartaJalur / toggleTransjakartaHalte tetap
   * dipertahankan karena resetAllLayers dan harness memakainya. */
  window.toggleTransjakarta = function (v) {
    var cb = document.getElementById('toggleTransjakarta');
    if (cb && cb.checked !== v) cb.checked = v;
    if (v) {
      moduleActive = true;
      userTutupSheet = false;
      setJalurJakartaSatu(false);
      setJalur(true);
      setHalte(false);
    } else {
      moduleActive = false;
      setRealtimeBus(false);
      setLayerJangkauanTransjakarta(500, false);
      setLayerJangkauanTransjakarta(1000, false);
      setLayerBangunanUsaha(false);
      setJalur(false);
      setJalurGTFS(false);
      setJalurJakartaSatu(false);
      tampilkanAntarmoda(false);
      setHalte(false);
      buangLegend();
      tutupSheet();
    }
  };

  window.toggleTransjakartaJalur = function (v) { setJalur(v); };
  window.toggleTransjakartaJakartaSatuJalur = function (v) { setJalurJakartaSatu(v); };
  window.toggleTransjakartaHalte = function (v) { setHalte(v); };
  window.focusTransjakartaHalte = fokusHalteDatabase;
  window.clearTransjakartaHalteFocus = bersihkanSorotHalteDatabase;

  window.isTransjakartaJalurActive = function () { return visibleJalur; };
  window.isTransjakartaJakartaSatuJalurActive = function () { return visibleJalurJakartaSatu; };
  window.isTransjakartaHalteActive = function () { return visibleHalte; };
  window.isTransjakartaActive = function () { return moduleActive || visibleJalur || visibleJalurGTFS || visibleJalurJakartaSatu || visibleHalte || visibleAntarmoda || visibleBusRealtime; };
  window.isTransjakartaRealtimeActive = function () { return visibleBusRealtime; };
  window.getTransjakartaRealtimeStatus = function () { return { status: busRealtimeStatus, jumlah: ringkasanRealtime().jumlah, rute: ringkasanRealtime().rute, lastUpdate: busRealtimeLastAt || null, pesanDiterima: busRealtimeSeen }; };
  window.transjakartaCleanup = function () {
    window.toggleTransjakarta(false);
  };
  Object.defineProperty(window, 'transjakartaLayerObj', { get: function () { return layerJalur ? layerJalur.utama : null; } });
  Object.defineProperty(window, 'transjakartaHalteLayerObj', { get: function () { return layerHalte; } });

  /* Diekspor untuk harness: koridor apa yang dikenali, warna apa yang
   * dipakai, dan data mentahnya. */
  window.__transjakarta = {
    KORIDOR: KORIDOR,
    KODE_URUT: KODE_URUT,
    warnaKoridor: warnaKoridor,
    infoKoridor: infoKoridor,
    kunciKoridor: kunciKoridor,
    rekapKoridor: rekapKoridor,
    featuresKeGeoJson: featuresKeGeoJson,
    esriGeometryKeGeoJson: esriGeometryKeGeoJson,
    Z_PANE: Z_PANE,
    DASAR: DASAR,
    ID_JALUR: ID_JALUR,
    ID_HALTE: ID_HALTE,
    urlQuery: urlQuery,
    state: state,
    muatData: muatData,
    bukaSheet: bukaSheet,
    terbangKeSeluruhJalur: terbangKeSeluruhJalur,
    sudahTerbang: function () { return sudahTerbang; },
    tampilkanJalur: tampilkanJalur,
    tampilkanHalte: tampilkanHalte,
    setJalur: setJalur,
    setHalte: setHalte,
    Z_PANE_HALTE: Z_PANE_HALTE,
    siapkanPane: siapkanPane,
    renderSheet: renderSheet,
    gelapkan: gelapkan,
    headerPopup: headerPopup,
    popupJalur: popupJalur,
    popupHalte: popupHalte,
    setRealtimeBus: setRealtimeBus,
    getRealtimeStatus: window.getTransjakartaRealtimeStatus
  };
})();
