(function () {
  'use strict';

  var SHEET_ID = 'gunung-track';
  var MANIFEST_URL = 'assets/data/gpx-gunung-manifest.json';
  var GPX_BASE_URL = 'assets/data/gpx-gunung/';
  var SAFELINK_BASE_URL = 'https://sfl.gl/st/?api=c8fb367594399d5805cdbcdc492640dfbe5fe965&url=';
  var manifest = null;
  var loadPromise = null;
  var activeLayer = null;
  var requestId = 0;

  function escapeHtml(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, function (char) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char];
    });
  }

  function body() {
    return document.getElementById('gunung-track-sheet-content');
  }

  function shell() {
    var el = body();
    if (!el) return;
    el.innerHTML = '<div class="mountain-track-catalog">'
      + '<div class="mountain-track-controls">'
      + '<input id="mountain-track-search" type="search" autocomplete="off" placeholder="Contoh: Merapi, Rinjani" aria-label="Cari track berdasarkan nama gunung">'
      + '<label class="mountain-track-region-label" for="mountain-track-region">Wilayah</label>'
      + '<select id="mountain-track-region" aria-label="Filter wilayah"></select>'
      + '</div>'
      + '<p id="mountain-track-status" class="mountain-track-status" role="status" aria-live="polite">Memuat katalog GPX…</p>'
      + '<div id="mountain-track-list" class="mountain-track-list"></div>'
      + '<p class="mountain-track-credit">Track GPX disimpan di proyek. Sumber data: '
      + 'Peta Pendakian Gunung di Indonesia.</p>'
      + '</div>';
    if (typeof window.RKEnsureSheetDonationBanner === 'function') window.RKEnsureSheetDonationBanner(el);
  }

  function filteredTracks() {
    var query = (document.getElementById('mountain-track-search') || {}).value || '';
    var region = (document.getElementById('mountain-track-region') || {}).value || '';
    query = query.trim().toLocaleLowerCase('id');
    return (manifest.tracks || []).map(function (track, index) {
      return { track: track, index: index };
    }).filter(function (item) {
      var track = item.track;
      var matchQuery = !query || (track.name + ' ' + track.province).toLocaleLowerCase('id').indexOf(query) !== -1;
      return matchQuery && (!region || track.province === region);
    });
  }

  function renderRows() {
    var list = document.getElementById('mountain-track-list');
    var status = document.getElementById('mountain-track-status');
    if (!list || !manifest) return;
    var items = filteredTracks();
    list.replaceChildren();
    if (status) status.textContent = items.length + ' track tersedia';
    if (!items.length) {
      list.innerHTML = '<p class="mountain-track-empty">Tidak ada gunung yang cocok dengan pencarian.</p>';
      return;
    }
    items.forEach(function (item) {
      var track = item.track;
      var row = document.createElement('article');
      row.className = 'mountain-track-row';
      var details = document.createElement('div');
      details.className = 'mountain-track-details';
      var title = document.createElement('h3');
      title.textContent = track.name;
      var region = document.createElement('p');
      region.textContent = track.province;
      details.appendChild(title);
      details.appendChild(region);
      var source = document.createElement('a');
      source.className = 'mountain-track-source';
      source.href = SAFELINK_BASE_URL + encodeURIComponent(track.sourceUrl);
      source.target = '_blank';
      source.rel = 'noopener noreferrer';
      source.textContent = 'Download GPX';
      source.setAttribute('aria-label', 'Download GPX ' + track.name);
      details.appendChild(source);
      var button = document.createElement('button');
      button.className = 'mountain-track-load';
      button.type = 'button';
      button.dataset.trackIndex = String(item.index);
      button.textContent = 'Muat track';
      button.setAttribute('aria-label', 'Muat track ' + track.name + ' ke peta dan player');
      row.appendChild(details);
      row.appendChild(button);
      list.appendChild(row);
    });
  }

  function loadManifest() {
    if (manifest) return Promise.resolve(manifest);
    if (loadPromise) return loadPromise;
    loadPromise = fetch(MANIFEST_URL, { cache: 'no-cache' }).then(function (response) {
      if (!response.ok) throw new Error('HTTP ' + response.status);
      return response.json();
    }).then(function (data) {
      if (!data || !Array.isArray(data.tracks)) throw new Error('Manifest katalog tidak valid');
      manifest = data;
      return data;
    }).finally(function () {
      loadPromise = null;
    });
    return loadPromise;
  }

  function populatePlayerCatalog() {
    var select = document.getElementById('gpxCatalogSelect');
    if (!select) return Promise.resolve();
    if (select.dataset.ready === 'true' && manifest) return Promise.resolve(manifest);
    select.disabled = true;
    select.replaceChildren(new Option('Memuat katalog tracking…', ''));
    return loadManifest().then(function (data) {
      var options = [new Option('Katalog tracking', '')];
      data.tracks.forEach(function (track, index) {
        options.push(new Option(track.name + ' · ' + track.province, String(index)));
      });
      select.replaceChildren.apply(select, options);
      select.dataset.ready = 'true';
      return data;
    }).catch(function (error) {
      select.replaceChildren(new Option('Katalog gagal dimuat · coba lagi', ''));
      select.dataset.ready = 'false';
      throw error;
    }).finally(function () {
      select.disabled = false;
    });
  }

  function renderCatalog() {
    shell();
    var status = document.getElementById('mountain-track-status');
    loadManifest().then(function (data) {
      var select = document.getElementById('mountain-track-region');
      if (!select) return;
      var regions = Array.from(new Set(data.tracks.map(function (track) { return track.province; })))
        .sort(function (a, b) { return a.localeCompare(b, 'id'); });
      select.innerHTML = '<option value="">Semua wilayah</option>' + regions.map(function (region) {
        return '<option value="' + escapeHtml(region) + '">' + escapeHtml(region) + '</option>';
      }).join('');
      renderRows();
    }).catch(function (error) {
      if (status) status.textContent = 'Katalog GPX tidak dapat dimuat: ' + error.message;
    });
  }

  function loadTrack(index, button, keepPlayerOpen) {
    var track = manifest && manifest.tracks[index];
    if (!track) return;
    var currentRequest = ++requestId;
    var status = document.getElementById('mountain-track-status');
    if (button) {
      button.disabled = true;
      button.textContent = 'Memuat…';
    }
    if (status) status.textContent = 'Membaca track ' + track.name + '…';
    fetch(GPX_BASE_URL + encodeURIComponent(track.file)).then(function (response) {
      if (!response.ok) throw new Error('HTTP ' + response.status);
      return response.text();
    }).then(function (text) {
      if (currentRequest !== requestId) return;
      var xml = new DOMParser().parseFromString(text, 'application/xml');
      if (xml.querySelector('parsererror')) throw new Error('File GPX rusak atau tidak terbaca');
      if (!window.toGeoJSON || typeof window.toGeoJSON.gpx !== 'function') throw new Error('Parser GPX belum siap');
      var parsed = window.toGeoJSON.gpx(xml);
      var routes = (parsed.features || []).filter(function (feature) {
        return feature.geometry && (feature.geometry.type === 'LineString' || feature.geometry.type === 'MultiLineString');
      });
      if (!routes.length) throw new Error('File tidak berisi garis track yang dapat diputar');
      routes.forEach(function (feature, routeIndex) {
        feature.properties = feature.properties || {};
        if (!feature.properties.name) feature.properties.name = routes.length > 1 ? track.name + ' · ' + (routeIndex + 1) : track.name;
      });
      var geojson = { type: 'FeatureCollection', features: routes };
      if (activeLayer && typeof window.removeAlatGeoJSONLayer === 'function') window.removeAlatGeoJSONLayer(activeLayer);
      if (typeof window.addAlatGeoJSONLayer !== 'function') throw new Error('Layer GPX belum siap');
      activeLayer = window.addAlatGeoJSONLayer(track.name + ' · ' + track.province, 'GPX', geojson);
      if (typeof window.loadGPXTracksIntoPlayer !== 'function') throw new Error('Player animasi belum siap');
      window.loadGPXTracksIntoPlayer(geojson, activeLayer);
      if (status) status.textContent = track.name + ' dimuat. Gunakan player Animasi Track untuk memutarnya.';
      if (keepPlayerOpen !== true && window.SheetDrag) window.SheetDrag.close(SHEET_ID);
    }).catch(function (error) {
      if (status) status.textContent = 'Track gagal dimuat: ' + error.message;
    }).finally(function () {
      if (button) {
        button.disabled = false;
        button.textContent = 'Muat track';
      }
    });
  }

  window.populateGpxCatalogForPlayer = populatePlayerCatalog;

  window.toggleGunungTrackCatalog = function (open) {
    if (!window.SheetDrag) return;
    if (open === true) window.SheetDrag.buka(SHEET_ID);
    else if (open === false) window.SheetDrag.close(SHEET_ID);
    else window.SheetDrag.toggle(SHEET_ID);
  };

  function init() {
    var sheet = document.getElementById('gunung-track-sheet');
    var content = body();
    if (!sheet || !content || !window.SheetDrag) return;
    window.SheetDrag.register(SHEET_ID, {
      el: 'gunung-track-sheet',
      openClass: 'sheet-open',
      minClass: 'sheet-minimized',
      bodyOpen: 'gunung-track-sheet-open',
      bodyMin: 'gunung-track-sheet-minimized',
      handle: '.tj-sheet-handle',
      header: '.tj-sheet-head',
      minButton: '.tj-sheet-minimize',
      labelMin: 'Minimalkan katalog track gunung',
      labelOpen: 'Perluas katalog track gunung',
      onOpen: renderCatalog
    });
    var close = document.getElementById('gunung-track-sheet-close');
    if (close) close.addEventListener('click', function () { window.SheetDrag.close(SHEET_ID); });
    var minimize = document.getElementById('gunung-track-sheet-minimize');
    if (minimize) minimize.addEventListener('click', function () { window.SheetDrag.toggleMinimize(SHEET_ID); });
    var playerCatalog = document.getElementById('gpxCatalogSelect');
    if (playerCatalog) playerCatalog.addEventListener('change', function () {
      var download = document.getElementById('gpxCatalogDownload');
      var index = Number(playerCatalog.value);
      var track = playerCatalog.value !== '' && Number.isInteger(index) ? manifest.tracks[index] : null;
      if (download) {
        if (track && track.sourceUrl) {
          download.href = SAFELINK_BASE_URL + encodeURIComponent(track.sourceUrl);
          download.target = '_blank';
          download.rel = 'noopener noreferrer';
          download.setAttribute('aria-disabled', 'false');
          download.removeAttribute('tabindex');
          download.setAttribute('aria-label', 'Unduh GPX ' + track.name);
        } else {
          download.removeAttribute('href');
          download.removeAttribute('target');
          download.setAttribute('aria-disabled', 'true');
          download.tabIndex = -1;
          download.setAttribute('aria-label', 'Pilih track untuk mengunduh GPX');
        }
      }
      if (track) loadTrack(index, null, true);
    });
    content.addEventListener('input', function (event) {
      if (event.target.id === 'mountain-track-search') renderRows();
    });
    content.addEventListener('change', function (event) {
      if (event.target.id === 'mountain-track-region') renderRows();
    });
    content.addEventListener('click', function (event) {
      var button = event.target.closest('.mountain-track-load');
      if (button) loadTrack(Number(button.dataset.trackIndex), button);
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
