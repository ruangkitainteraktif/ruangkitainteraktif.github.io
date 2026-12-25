  // ==============================================================
  // ALAT ANALISIS: MUAT GEOJSON, GPX, KML, KMZ & SHP KE PETA
  // ==============================================================
  const alatLayers = []; // [{ id, name, type, layer, geojson }]
  let alatLayerCounter = 0;

  function showAlatToast(message, type) {
    const status = document.getElementById('alatStatus');
    if (status) status.textContent = '';
    if (typeof window.showMapToast === 'function') {
      window.showMapToast(message, type || 'success');
    } else if (status) {
      status.textContent = message;
      status.style.color = type === 'error' ? '#c0392b' : '#567';
    }
  }

  function setAlatStatus(message, isError = false) {
    if (isError) {
      showAlatToast(message, 'error');
      return;
    }
    const status = document.getElementById('alatStatus');
    status.textContent = message;
    status.style.color = '#567';
  }

  function alatSectionTabSwitch(btn, panelId) {
    if (typeof removeDrawControl === 'function') removeDrawControl();
    if (typeof stopMeasureMode === 'function') stopMeasureMode();
  }

  function shpSafeProperties(properties) {
    const safe = {};
    Object.keys(properties || {}).forEach((key) => {
      const base = String(key || 'field').replace(/[^a-zA-Z0-9_]/g, '_').slice(0, 10) || 'field';
      let field = base;
      let suffix = 1;
      while (Object.prototype.hasOwnProperty.call(safe, field)) {
        const tail = String(suffix++);
        field = base.slice(0, 10 - tail.length) + tail;
      }
      const value = properties[key];
      safe[field] = value == null || (typeof value === 'number' && !Number.isFinite(value)) ? ''
        : typeof value === 'boolean' ? (value ? 1 : 0)
          : typeof value === 'object' ? JSON.stringify(value) : value;
    });
    return safe;
  }

  async function exportGeoServerShapefile(item) {
    const writer = window.shpwrite || (typeof shpwrite !== 'undefined' ? shpwrite : null);
    if (!writer || typeof writer.zip !== 'function') return { ok: false, message: 'Modul pembuat SHP belum siap. Muat ulang halaman lalu coba kembali.' };
    try {
      const features = (item.geojson && item.geojson.features || []).filter((feature) =>
        feature && feature.geometry && feature.geometry.type && Array.isArray(feature.geometry.coordinates));
      if (!features.length) return { ok: false, message: 'Layer tidak memiliki fitur geometri yang bisa diekspor.' };
      const types = {};
      features.forEach((feature) => {
        const type = feature.geometry.type;
        if (type === 'Point' || type === 'MultiPoint') types.point = 'points';
        else if (type === 'LineString' || type === 'MultiLineString') types.polyline = 'lines';
        else if (type === 'Polygon' || type === 'MultiPolygon') types.polygon = 'polygons';
      });
      if (!Object.keys(types).length) return { ok: false, message: 'Jenis geometri layer ini belum didukung oleh format SHP.' };
      const fileName = item.name.replace(/[^a-z0-9_-]+/gi, '_').replace(/^_+|_+$/g, '').slice(0, 60) || 'layer_geoserver';
      const collection = {
        type: 'FeatureCollection',
        features: features.map((feature) => Object.assign({}, feature, { properties: shpSafeProperties(feature.properties) }))
      };
      const zipData = await writer.zip(collection, {
        folder: fileName,
        filename: fileName,
        outputType: 'blob',
        types,
        prj: 'GEOGCS["WGS 84",DATUM["WGS_1984",SPHEROID["WGS 84",6378137,298.257223563]],PRIMEM["Greenwich",0],UNIT["degree",0.0174532925199433]]'
      });
      const blob = zipData instanceof Blob ? zipData : new Blob([zipData], { type: 'application/zip' });
      const objectUrl = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = objectUrl;
      link.download = fileName + '.zip';
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
      const partial = item.geojson.truncated ? ' (ekspor berisi sebagian fitur yang berhasil dimuat)' : '';
      return { ok: true, message: features.length.toLocaleString('id-ID') + ' fitur diekspor ke ' + fileName + '.zip' + partial + '.' };
    } catch (error) {
      return { ok: false, message: 'Gagal mengekspor SHP: ' + (error && error.message ? error.message : String(error)) };
    }
  }

  function createAlatLayerCard(item) {
    const card = document.createElement('div');
    card.className = 'alat-layer-card';
    const name = document.createElement('strong');
    name.textContent = item.name;
    const meta = document.createElement('small');
    meta.textContent = `${item.type} · ${item.geojson.features.length} fitur`;
    const btns = document.createElement('div');
    btns.className = 'alat-layer-card-btns';
    const toggle = document.createElement('button');
    toggle.type = 'button';
    const isVisible = map.hasLayer(item.layer);
    toggle.innerHTML = (isVisible
      ? '<svg viewBox="0 0 24 24" width="10" height="10" fill="none" stroke="currentColor" stroke-width="2"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg> Sembunyikan'
      : '<svg viewBox="0 0 24 24" width="10" height="10" fill="none" stroke="currentColor" stroke-width="2"><path d="M17.94 17.94A10.07 10.07 0 0112 20c-7 0-11-8-11-8a18.45 18.45 0 015.06-5.94"/><path d="M9.9 4.24a9.12 9.12 0 00-1.12 3.5"/><path d="M2.16 3.19L1.22 4.13"/><line x1="1" y1="1" x2="23" y2="23"/></svg> Tampilkan');
    toggle.addEventListener('click', () => {
      if (map.hasLayer(item.layer)) map.removeLayer(item.layer);
      else item.layer.addTo(map);
      renderAlatLayerList();
    });
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'alat-remove-btn';
    remove.innerHTML = '<svg viewBox="0 0 24 24" width="10" height="10" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 01-2 2H8a2 2 0 01-2-2l-1-14"/></svg> Hapus';
    remove.addEventListener('click', () => {
      map.removeLayer(item.layer);
      const idx = alatLayers.indexOf(item);
      if (idx > -1) alatLayers.splice(idx, 1);
      if (item.type === 'GPX' || item.type === 'KML') resetGpxAnimationControls();
      renderAlatLayerList();
    });
    btns.append(toggle, remove);
    if (item.type === 'GeoServer WFS') {
      const exportButton = document.createElement('button');
      exportButton.type = 'button';
      exportButton.className = 'alat-export-btn';
      exportButton.textContent = 'Export SHP';
      exportButton.title = 'Unduh fitur GeoServer sebagai shapefile ZIP';
      exportButton.addEventListener('click', () => {
        if (typeof window.RKRequireGoogleLogin !== 'function') {
          setAlatStatus('Login Google belum siap. Muat ulang halaman lalu coba kembali.', true);
          return;
        }
        window.RKRequireGoogleLogin(async () => {
          exportButton.disabled = true;
          exportButton.textContent = 'Menyiapkan SHP…';
          const result = await exportGeoServerShapefile(item);
          showAlatToast(result.message, result.ok ? 'success' : 'error');
          exportButton.disabled = false;
          exportButton.textContent = 'Export SHP';
        });
      });
      btns.append(exportButton);
    }
    card.append(name, meta, btns);
    return card;
  }

  function createArcGISLayerCard(record) {
    const card = document.createElement('div');
    card.className = 'alat-layer-card';
    const name = document.createElement('strong');
    name.textContent = record.descriptor.name;
    const meta = document.createElement('small');
    meta.textContent = record.descriptor.type + ' · ' + (record.descriptor.featureCount == null ? 'ArcGIS REST' : record.descriptor.featureCount + ' fitur');
    const btns = document.createElement('div');
    btns.className = 'alat-layer-card-btns';
    const toggle = document.createElement('button');
    toggle.type = 'button';
    const isVisible = map.hasLayer(record.layer);
    toggle.innerHTML = isVisible ? 'Sembunyikan' : 'Tampilkan';
    toggle.addEventListener('click', () => {
      if (map.hasLayer(record.layer)) map.removeLayer(record.layer);
      else record.layer.addTo(map);
      renderAlatLayerList();
    });
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'alat-remove-btn';
    remove.textContent = 'Hapus';
    remove.addEventListener('click', () => {
      if (window.ArcGISRestSourceManager) window.ArcGISRestSourceManager.remove(record.descriptor.key);
    });
    const exportButton = document.createElement('button');
    exportButton.type = 'button';
    exportButton.className = 'alat-export-btn';
    exportButton.textContent = 'Export SHP';
    exportButton.title = 'Unduh fitur layer ini sebagai shapefile ZIP';
    exportButton.addEventListener('click', () => {
      const manager = window.ArcGISRestSourceManager;
      if (!manager || typeof manager.exportShapefile !== 'function') {
        setAlatStatus('Fitur ekspor SHP belum siap.', true);
        return;
      }
      const runExport = async () => {
        exportButton.disabled = true;
        exportButton.textContent = 'Menyiapkan SHP…';
        const result = await manager.exportShapefile(record.descriptor.key);
        exportButton.disabled = false;
        exportButton.textContent = 'Export SHP';
        showAlatToast(result.message, result.ok ? 'success' : 'error');
      };
      if (typeof window.RKRequireGoogleLogin !== 'function') {
        setAlatStatus('Login Google belum siap. Muat ulang halaman lalu coba kembali.', true);
        return;
      }
      window.RKRequireGoogleLogin(runExport);
    });
    btns.append(toggle, remove, exportButton);
    card.append(name, meta, btns);
    return card;
  }

  function renderAlatLayerList() {
    const list = document.getElementById('alatLayerList');
    if (!list) return;
    /* KARTU "LAYER DIMUAT" DISSEMBUNYIKAN (2026-11-01) -- daftar layer
       unggahan kini menjadi baris di sheet Layer Aktif (lihat map-core.js:
       collectUploadedLayerEntries). Selama kartu tersembunyi, lewati render
       DOM ini supaya tidak ada kerja terbuang; data di alatLayers & seluruh
       API (addAlatLayer, removeAlatGeoJSONLayer, clearAlatLayers, dll.)
       TETAP berjalan normal. Untuk menampilkan kartu lagi: hapus penyembunyian
       di index.html, lalu panggil renderAlatLayerList() sekali (atau muat
       ulang halaman). */
    const card = list.closest('.alat-card');
    if (card && (card.hidden || getComputedStyle(card).display === 'none')) return;
    const cards = alatLayers.map(createAlatLayerCard);
    if (window.ArcGISRestSourceManager && typeof window.ArcGISRestSourceManager.getActive === 'function') {
      const active = window.ArcGISRestSourceManager.getActive();
      Object.keys(active).forEach(key => cards.push(createArcGISLayerCard(active[key])));
    }
    list.replaceChildren(...cards);
  }

  window.renderAlatLayerList = renderAlatLayerList;
  window.getAlatGeoJSONLayers = () => {
    const layers = alatLayers.map(item => ({ id: 'alat-' + item.id, name: item.name, type: item.type, geojson: item.geojson, leafletLayer: item.layer }));
    const known = new Set(layers.map(item => item.leafletLayer));
    if (typeof map !== 'undefined' && map && typeof map.eachLayer === 'function') {
      map.eachLayer(layer => {
        if (known.has(layer) || typeof layer.toGeoJSON !== 'function') return;
        try {
          const data = layer.toGeoJSON();
          const features = data && data.type === 'FeatureCollection' ? data.features : data && data.type === 'Feature' ? [data] : [];
          if (!features.some(feature => feature.geometry && /Point|Line|Polygon/.test(feature.geometry.type))) return;
          const id = 'map-' + (L.stamp ? L.stamp(layer) : layers.length);
          const props = features.find(feature => feature.properties && (feature.properties.name || feature.properties.NAMOBJ));
          const name = layer.options?.name || layer._name || (props && (props.properties.name || props.properties.NAMOBJ)) || 'Layer peta ' + (layers.length + 1);
          layers.push({ id, name, type: 'Layer proyek', geojson: { type: 'FeatureCollection', features }, leafletLayer: layer });
          known.add(layer);
        } catch (_) { /* layer peta yang tidak bisa dikonversi dilewati */ }
      });
    }
    if (window.ArcGISRestSourceManager && typeof window.ArcGISRestSourceManager.getActive === 'function') {
      Object.values(window.ArcGISRestSourceManager.getActive()).forEach(record => {
        const data = record.descriptor && record.descriptor.featureData;
        if (!data || known.has(record.layer)) return;
        const features = data.features || [];
        if (!features.length) return;
        layers.push({ id: 'arcgis-' + record.descriptor.key, name: record.descriptor.name, type: 'ArcGIS Feature Layer', geojson: { type: 'FeatureCollection', features }, leafletLayer: record.layer });
        known.add(record.layer);
      });
    }
    return layers;
  };

  function addAlatLayer(name, type, geojson) {
    const layer = L.geoJSON(geojson, {
      style: () => ({
        color: '#0879bf',
        weight: 2,
        fillColor: '#4aa3df',
        fillOpacity: 0.35
      }),
      pointToLayer: (feature, latlng) => L.circleMarker(latlng, {
        radius: 6,
        color: '#0879bf',
        weight: 2,
        fillColor: '#4aa3df',
        fillOpacity: 0.8
      }),
      onEachFeature: (feature, layer) => {
        if (feature.properties && Object.keys(feature.properties).length) {
          const rows = Object.entries(feature.properties)
            .map(([k, v]) => `<div class="agol-popup-field"><span class="agol-popup-field-label">${escapeBMKGHTML(k)}</span><span class="agol-popup-field-value">${escapeBMKGHTML(v)}</span></div>`)
            .join('');
          layer.bindPopup(
            `<div class="agol-popup">`
            + `<div class="agol-popup-header agol-modul">`
            + `<div class="agol-popup-badge"><span class="agol-popup-badge-dot" style="background:#93c5fd;"></span>${escapeBMKGHTML(type || 'Alat')}</div>`
            + `<div class="agol-popup-title">${escapeBMKGHTML(name)}</div>`
            + `</div>`
            + `<div class="agol-popup-body"><div class="agol-popup-fields">${rows}</div></div>`
            + `<div class="agol-popup-footer"><span>Sumber: GeoJSON yang dimuat pengguna</span></div>`
            + `</div>`,
            { maxWidth: 260, className: 'alat-leaflet-popup' });
        }
      }
    });
    layer.addTo(map);
    const id = ++alatLayerCounter;
    alatLayers.push({ id, name, type, layer, geojson });
    map.flyToBounds(layer.getBounds().pad(0.1), { maxZoom: 15, duration: 0.8 });
    renderAlatLayerList();
    showAlatToast(`${name} dimuat: ${geojson.features.length} fitur ditampilkan.`, 'success');
    return alatLayers[alatLayers.length - 1];
  }
  window.addAlatGeoJSONLayer = addAlatLayer;
  window.removeAlatGeoJSONLayer = function (item) {
    const index = alatLayers.indexOf(item);
    if (index < 0) return false;
    if (map.hasLayer(item.layer)) map.removeLayer(item.layer);
    alatLayers.splice(index, 1);
    renderAlatLayerList();
    return true;
  };

  function isEsriFeatureSet(obj) {
    return !!obj && typeof obj === 'object' &&
      Array.isArray(obj.features) &&
      (obj.geometryType || obj.fieldAliases || obj.spatialReference) &&
      obj.features.length > 0 &&
      obj.features[0] != null &&
      obj.features[0].attributes !== undefined &&
      obj.features[0].geometry !== undefined;
  }

  function esriRingsToPolygon(rings) {
    const outers = [], holes = [];
    for (let i = 0; i < rings.length; i++) {
      const r = rings[i];
      let a = 0;
      for (let j = 0; j < r.length - 1; j++) a += r[j][0] * r[j + 1][1] - r[j + 1][0] * r[j][1];
      if (a / 2 < 0) outers.push(r);
      else holes.push(r);
    }
    if (!outers.length) { outers.push(rings[0]); holes.push(...rings.slice(1)); }
    if (outers.length === 1) return { type: 'Polygon', coordinates: [outers[0]].concat(holes) };
    return {
      type: 'MultiPolygon',
      coordinates: outers.map((o, idx) => idx === 0 ? [o].concat(holes) : [o])
    };
  }

  function esriGeometryToGeoJSON(geom, geometryType) {
    if (!geom) return null;
    if (Array.isArray(geom.rings) && geom.rings.length) {
      return esriRingsToPolygon(geom.rings);
    }
    if (Array.isArray(geom.paths) && geom.paths.length) {
      if (geom.paths.length === 1) return { type: 'LineString', coordinates: geom.paths[0] };
      return { type: 'MultiLineString', coordinates: geom.paths };
    }
    if (typeof geom.x === 'number' && typeof geom.y === 'number') {
      return { type: 'Point', coordinates: [geom.x, geom.y] };
    }
    if (typeof geom.points === 'object' && geom.points) {
      return { type: 'MultiPoint', coordinates: geom.points };
    }
    const gt = String(geometryType || '');
    if (/Polygon/i.test(gt) && Array.isArray(geom.rings)) {
      return esriRingsToPolygon(geom.rings);
    }
    if (/Polyline/i.test(gt) && Array.isArray(geom.paths)) {
      return geom.paths.length === 1
        ? { type: 'LineString', coordinates: geom.paths[0] }
        : { type: 'MultiLineString', coordinates: geom.paths };
    }
    if (/Point/i.test(gt) && typeof geom.x === 'number') {
      return { type: 'Point', coordinates: [geom.x, geom.y] };
    }
    throw new Error('Geometri Esri tidak dikenali.');
  }

  function esriSpatialRefIsLonLat(sr) {
    if (!sr) return true;
    const wkid = sr.latestWkid || sr.wkid;
    if (wkid === 4326 || wkid === 4269) return true;
    if (wkid === 3857 || wkid === 102100 || wkid === 102113) return false;
    return true;
  }

  function esriJsonToGeoJSON(esri) {
    const sr = esri.spatialReference;
    if (sr && !esriSpatialRefIsLonLat(sr)) {
      throw new Error('Spatial Reference bukan WGS84 (EPSG:4326). Ekspor ulang dengan outSR=4326 atau f=geojson.');
    }
    const geometryType = esri.geometryType || '';
    const features = [];
    for (let i = 0; i < esri.features.length; i++) {
      const f = esri.features[i];
      if (!f) continue;
      const geometry = esriGeometryToGeoJSON(f.geometry, geometryType);
      if (!geometry) continue;
      features.push({
        type: 'Feature',
        properties: (f.attributes != null) ? f.attributes : {},
        geometry
      });
    }
    if (!features.length) throw new Error('Tidak ada fitur valid dalam Esri JSON.');
    return {
      geojson: { type: 'FeatureCollection', features },
      meta: {
        featureCount: features.length,
        exceededTransferLimit: esri.exceededTransferLimit === true
      }
    };
  }

  function loadGeoJSONFile() {
    const input = document.getElementById('geojsonFileInput');
    const file = input && input.files && input.files[0];
    if (!file) {
      setAlatStatus('⚠️ Pilih file GeoJSON terlebih dahulu.', true);
      return;
    }
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const parsed = JSON.parse(e.target.result);
        let geojson;
        let note = '';
        let typeLabel = 'GeoJSON';
        if (parsed && parsed.type === 'FeatureCollection' && Array.isArray(parsed.features)) {
          geojson = parsed;
        } else if (isEsriFeatureSet(parsed)) {
          const r = esriJsonToGeoJSON(parsed);
          geojson = r.geojson;
          typeLabel = 'Esri JSON';
          if (r.meta.exceededTransferLimit) {
            note = ` (peringatan: transfer terpotong — hanya ${r.meta.featureCount} fitur; ekspor ulang dengan paging atau f=geojson untuk data lengkap)`;
          }
        } else if (parsed && Array.isArray(parsed.features) && parsed.features.length &&
                   parsed.features[0] && parsed.features[0].geometry && parsed.features[0].attributes) {
          const r = esriJsonToGeoJSON(parsed);
          geojson = r.geojson;
          typeLabel = 'Esri JSON';
        } else {
          throw new Error(
            'Format tidak dikenali (harus GeoJSON FeatureCollection atau ArcGIS/Esri FeatureSet). ' +
            'Tips: jika unduhan dari ArcGIS REST, tambahkan &f=geojson&outSR=4326 pada URL query.'
          );
        }
        const name = file.name.replace(/\.(geojson|json)$/i, '');
        addAlatLayer(name, typeLabel, geojson);
        if (note) showAlatToast(`${name} dimuat: ${geojson.features.length} fitur ditampilkan${note}.`, 'warn');
        closeImportSheetsAfterMapLoad();
      } catch (err) {
        setAlatStatus(`❌ Gagal memuat GeoJSON: ${err.message}`, true);
      }
    };
    reader.onerror = () => setAlatStatus('❌ Gagal membaca file.', true);
    reader.readAsText(file);
  }

  function loadGPXFile(fileOverride) {
    const input = document.getElementById('gpxFileInput');
    const file = fileOverride || (input.files && input.files[0]);
    if (!file) {
      setAlatStatus('⚠️ Pilih file GPX atau KML terlebih dahulu.', true);
      return;
    }
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const text = e.target.result;
        const doc = new DOMParser().parseFromString(text, 'text/xml');
        const parseError = doc.querySelector('parsererror');
        if (parseError) throw new Error('XML tidak valid.');
        let geojson;
        const root = doc.documentElement.tagName.toLowerCase();
        if (root === 'gpx') {
          geojson = toGeoJSON.gpx(doc);
        } else if (root === 'kml') {
          geojson = toGeoJSON.kml(doc);
        } else {
          throw new Error('Format tidak dikenali (harus GPX atau KML).');
        }
        if (!geojson || geojson.type !== 'FeatureCollection' || !geojson.features.length) {
          throw new Error('Tidak ada fitur ditemukan dalam file.');
        }
        const fmt = root === 'gpx' ? 'GPX' : 'KML';
        const sourceItem = addAlatLayer(file.name.replace(/\.(gpx|kml)$/i, ''), fmt, geojson);
        gpxCollectTracks(geojson, sourceItem);
        closeImportSheetsAfterMapLoad();
      } catch (err) {
        setAlatStatus(`❌ Gagal memuat GPX/KML: ${err.message}`, true);
      }
    };
    reader.onerror = () => setAlatStatus('❌ Gagal membaca file.', true);
    reader.readAsText(file);
  }

  async function loadKMZFile(fileOverride) {
    const input = document.getElementById('kmzFileInput');
    const file = fileOverride || (input.files && input.files[0]);
    if (!file) {
      setAlatStatus('⚠️ Pilih file KMZ terlebih dahulu.', true);
      return;
    }
    setAlatStatus('⏳ Memproses file KMZ...');
    try {
      const buffer = await file.arrayBuffer();
      const zip = await JSZip.loadAsync(buffer);
      let kmlFile = null;
      zip.forEach((path, entry) => {
        if (path.toLowerCase().endsWith('.kml')) kmlFile = entry;
      });
      if (!kmlFile) throw new Error('File .kml tidak ditemukan di dalam KMZ.');
      const kmlString = await kmlFile.async('string');
      const doc = new DOMParser().parseFromString(kmlString, 'text/xml');
      const parseError = doc.querySelector('parsererror');
      if (parseError) throw new Error('KML di dalam KMZ tidak valid.');
      const geojson = toGeoJSON.kml(doc);
      if (!geojson || geojson.type !== 'FeatureCollection' || !geojson.features.length) {
        throw new Error('Tidak ada fitur ditemukan dalam KMZ.');
      }
      const sourceItem = addAlatLayer(file.name.replace(/\.kmz$/i, ''), 'KMZ', geojson);
      gpxCollectTracks(geojson, sourceItem);
      closeImportSheetsAfterMapLoad();
    } catch (err) {
      setAlatStatus(`❌ Gagal memuat KMZ: ${err.message}`, true);
    }
  }

  function loadManualTrackFile(input) {
    const file = input && input.files && input.files[0];
    if (!file) return;
    if (/\.gpx$/i.test(file.name)) loadGPXFile(file);
    else if (/\.kmz$/i.test(file.name)) loadKMZFile(file);
    else setAlatStatus('Pilih file dengan format .gpx atau .kmz.', true);
    input.value = '';
  }

  function closeImportSheetsAfterMapLoad() {
    if (!window.SheetDrag) return;
    ['geodata', 'geotools'].forEach(function (id) {
      if (window.SheetDrag.isOpen(id) || window.SheetDrag.isMinimized(id)) {
        window.SheetDrag.close(id);
      }
    });
  }

  async function loadSHPFile() {
    const input = document.getElementById('shpFileInput');
    const files = input.files;
    if (!files || !files.length) {
      setAlatStatus('⚠️ Pilih file SHP (.shp/.dbf/.shx) atau .zip terlebih dahulu.', true);
      return;
    }
    setAlatStatus('⏳ Memproses file SHP...');
    try {
      // Jika ada file .zip, gunakan shpjs langsung.
      const zipFile = [...files].find(f => f.name.toLowerCase().endsWith('.zip'));
      if (zipFile) {
        const geojson = await shp(await zipFile.arrayBuffer());
        const collection = Array.isArray(geojson) ? geojson[0] : geojson;
        if (!collection || collection.type !== 'FeatureCollection') {
          throw new Error('SHP tidak menghasilkan FeatureCollection.');
        }
        addAlatLayer(zipFile.name.replace(/\.zip$/i, ''), 'SHP (ZIP)', collection);
        closeImportSheetsAfterMapLoad();
        return;
      }

      // Jika file terpisah, parse geometri dan atribut sebelum digabungkan.
      const shpFile = [...files].find(f => f.name.toLowerCase().endsWith('.shp'));
      if (!shpFile) {
        throw new Error('File .shp tidak ditemukan.');
      }
      const baseName = shpFile.name.replace(/\.shp$/i, '');
      const baseNameLower = baseName.toLowerCase();
      const readBuffer = (file) => file ? file.arrayBuffer() : Promise.resolve(null);
      const [shpBuf, dbfBuf, prjText] = await Promise.all([
        readBuffer(shpFile),
        readBuffer([...files].find(f => f.name.toLowerCase() === `${baseNameLower}.dbf`)),
        (() => {
          const prjFile = [...files].find(f => f.name.toLowerCase() === `${baseNameLower}.prj`);
          return prjFile ? prjFile.text() : Promise.resolve(undefined);
        })()
      ]);
      if (!dbfBuf) throw new Error('File .dbf tidak ditemukan.');
      const geojson = await shpBuffersToGeoJSON(shpBuf, dbfBuf, prjText);
      if (!geojson || geojson.type !== 'FeatureCollection') {
        throw new Error('SHP tidak menghasilkan FeatureCollection.');
      }
      addAlatLayer(baseName, 'SHP', geojson);
      closeImportSheetsAfterMapLoad();
    } catch (err) {
      console.error('Gagal memuat SHP:', err);
      setAlatStatus(`❌ Gagal memuat SHP: ${err.message}`, true);
    }
  }

  function clearAlatLayers() {
    alatLayers.forEach(item => map.removeLayer(item.layer));
    if (typeof window.clearArcGISRestLayers === 'function') window.clearArcGISRestLayers();
    if (window.DemnasDownload && typeof window.DemnasDownload.clear === 'function') window.DemnasDownload.clear();
    alatLayers.length = 0;
    renderAlatLayerList();
    resetGpxAnimationControls();
    showAlatToast('Semua layer analisis dihapus.', 'success');
  }

  async function shpBuffersToGeoJSON(shpBuffer, dbfBuffer, prjText) {
    const [geometries, properties] = await Promise.all([
      shp.parseShp(shpBuffer, prjText),
      shp.parseDbf(dbfBuffer)
    ]);
    return shp.combine([geometries, properties]);
  }

  // ==============================================================
  // GOOGLE MAPS TIMELINE JSON → ANIMASI TRACK
  // ==============================================================
  // Timeline (Google Maps JSON → GeoJSON)

  function parseTimelinePoint(str) {
    if (!str) return null;
    const parts = str.split(',');
    if (parts.length < 2) return null;
    const lat = parseFloat(parts[0].replace('°', '').trim());
    const lng = parseFloat(parts[1].replace('°', '').trim());
    if (isNaN(lat) || isNaN(lng)) return null;
    return [lng, lat]; // GeoJSON order [lng, lat]
  }

  function timelineToGeoJSON(json) {
    const segs = json && json.semanticSegments ? json.semanticSegments : [];
    const points = [];
    segs.forEach(function (seg) {
      if (!seg.timelinePath || !seg.timelinePath.length) return;
      seg.timelinePath.forEach(function (pt) {
        const ll = parseTimelinePoint(pt.point);
        if (!ll) return;
        const t = pt.time ? new Date(pt.time) : null;
        points.push({ lng: ll[0], lat: ll[1], t: t });
      });
    });
    // Dedup titik berurutan yang hampir identik (posisi diam) agar animasi ringan
    const dedup = [];
    const EPS = 1e-6;
    points.forEach(function (p) {
      const prev = dedup[dedup.length - 1];
      if (!prev || Math.abs(prev.lat - p.lat) > EPS || Math.abs(prev.lng - p.lng) > EPS) {
        dedup.push(p);
      }
    });
    if (dedup.length < 2) return null;
    const coords = dedup.map(function (p) { return [p.lng, p.lat]; });
    const f = dedup[0].t;
    const l = dedup[dedup.length - 1].t;
    let name = 'Google Timeline';
    if (f && l) {
      const opt = { day: '2-digit', month: 'short' };
      name += ' ' + f.toLocaleDateString('id-ID', opt) + ' – ' + l.toLocaleDateString('id-ID', opt);
    }
    return {
      type: 'FeatureCollection',
      features: [{
        type: 'Feature',
        properties: { name: name },
        geometry: { type: 'LineString', coordinates: coords }
      }]
    };
  }

  function loadTimelineJSON() {
    const input = document.getElementById('timelineFileInput');
    function run(text) {
      try {
        const json = JSON.parse(text);
        const geojson = timelineToGeoJSON(json);
        if (!geojson) {
          setAlatStatus('Tidak ada timelinePath ditemukan dalam JSON.', true);
          return;
        }
        gpxCollectTracks(geojson);
        // Saat Muat & Animasi: basemap → Google Maps, zoom 15
        if (typeof setBaseMap === 'function') setBaseMap('google-maps');
        map.setZoom(8);
        showAlatToast('Timeline dimuat (' + geojson.features[0].geometry.coordinates.length + ' titik). Tekan Play untuk memutar animasi.', 'success');
      } catch (e) {
        setAlatStatus('Gagal memuat Timeline JSON: ' + e.message, true);
      }
    }
    if (input && input.files && input.files[0]) {
      const reader = new FileReader();
      reader.onload = function () { run(reader.result); };
      reader.onerror = function () { setAlatStatus('Gagal membaca file.', true); };
      reader.readAsText(input.files[0]);
    } else {
      setAlatStatus('Pilih file Timeline.json dari HP Anda terlebih dahulu.', true);
    }
  }

  // ==============================================================
  // GPX TRACK ANIMATION
  // ==============================================================
  let gpxTracks = [];          // [{ name, coords }]
  let gpxAnimMarker = null;
  let gpxAnimTodo = null;       // panduan rute utuh (faint)
  let gpxAnimComet = [];        // band trail memudar (comet)
  let gpxAnimRaf = null;
  let gpxAnimPlaying = false;
  let gpxAnimSourceItems = [];
  let gpxAnimPos = 0;           // posisi float untuk interpolasi halus
  let gpxAnimSpeed = 0.25;
  let gpxAnimLastTs = 0;
  let gpxAnimFinished = false;  // true bila animasi telah sampai ujung (jalur penuh menyala)
  let gpxAnimTileCache = {};   // cache tile gambar Carto untuk export
  let gpxProfileReady = false;
  let gpxProfileHoverIndex = -1;
  let gpxPointTableReady = false;
  let gpxPointTablePage = 0;
  const GPX_POINT_PAGE_SIZE = 100;
  const GPX_PTS_PER_SEC = 50;  // kecepatan dasar poin/detik (1x) — seimbang: ekor komet tetap terlihat (~12 dtk) & putar penuh ~2 menit
  const GPX_COMET_BASE_TAIL = 380;   // jumlah titik ekor komet pada 1x
  const GPX_COMET_SEGMENTS = 32;      // jumlah band → gradien halus kepala→ekor
  const GPX_COMET_HEAD = { color: [96, 165, 250], weight: 6, opacity: 0.95 };  // #60a5fa
  const GPX_COMET_TAIL = { color: [30, 64, 175], weight: 1, opacity: 0.0 };    // #1e40af
  function gpxCometStyle(k) {
    const f = k / (GPX_COMET_SEGMENTS - 1); // 0 = kepala, 1 = ekor
    const cr = Math.round(GPX_COMET_HEAD.color[0] + (GPX_COMET_TAIL.color[0] - GPX_COMET_HEAD.color[0]) * f);
    const cg = Math.round(GPX_COMET_HEAD.color[1] + (GPX_COMET_TAIL.color[1] - GPX_COMET_HEAD.color[1]) * f);
    const cb = Math.round(GPX_COMET_HEAD.color[2] + (GPX_COMET_TAIL.color[2] - GPX_COMET_HEAD.color[2]) * f);
    return {
      color: 'rgb(' + cr + ',' + cg + ',' + cb + ')',
      weight: GPX_COMET_HEAD.weight + (GPX_COMET_TAIL.weight - GPX_COMET_HEAD.weight) * f,
      opacity: GPX_COMET_HEAD.opacity + (GPX_COMET_TAIL.opacity - GPX_COMET_HEAD.opacity) * f,
      lineCap: 'round', lineJoin: 'round'
    };
  }

  function syncGpxPlayerSheetLayout() {
    if (window.SheetDrag && typeof window.SheetDrag.sinkronkanPeta === 'function') {
      window.SheetDrag.sinkronkanPeta();
    }
  }

  function gpxCollectTracks(geojson, sourceItem) {
    if (sourceItem && gpxAnimSourceItems.indexOf(sourceItem) === -1) gpxAnimSourceItems.push(sourceItem);
    gpxTracks = [];
    geojson.features.forEach(f => {
      if (f.geometry && f.geometry.type === 'LineString' && f.geometry.coordinates.length > 1) {
        gpxTracks.push(gpxPrepareTrack(f.properties && f.properties.name ? f.properties.name : 'Track ' + (gpxTracks.length + 1), f.geometry.coordinates));
      }
    });
    // Also collect MultiLineString
    geojson.features.forEach(f => {
      if (f.geometry && f.geometry.type === 'MultiLineString') {
        f.geometry.coordinates.forEach((line, i) => {
          gpxTracks.push(gpxPrepareTrack((f.properties && f.properties.name ? f.properties.name : 'Track') + (i > 0 ? ' ' + (i + 1) : ''), line));
        });
      }
    });
    const sel = document.getElementById('gpxTrackSelect');
    const ctrl = document.getElementById('gpxAnimControls');
    const mapOverlay = document.getElementById('gpxAnimMapOverlay');
    sel.replaceChildren();
    if (mapOverlay) {
      mapOverlay.style.display = '';
      mapOverlay.classList.remove('gpx-anim-minimized');
      document.body.classList.add('gpx-player-open');
      if (window.SheetDrag && typeof window.SheetDrag.minimizeTerbuka === 'function') window.SheetDrag.minimizeTerbuka();
      syncGpxPlayerSheetLayout();
    }
    if (!gpxTracks.length) {
      sel.appendChild(new Option('Tidak ada jalur di file ini', ''));
      sel.disabled = true;
      // KML polygon/point tetap mendapat kontrol tutup agar layer sumbernya
      // dapat dibersihkan meskipun tidak ada jalur yang bisa dianimasikan.
      ctrl.style.display = '';
      const body = ctrl.querySelector('.alat-card-body');
      if (body) body.style.display = 'none';
      return;
    }
    sel.disabled = false;
    const body = ctrl.querySelector('.alat-card-body');
    if (body) body.style.display = '';
    // Tutup sidebar terlebih dahulu, kemudian tampilkan panel animasi di atas peta.
    ctrl.style.display = 'none';
    const sidebar = document.getElementById('sidebar-left');
    if (sidebar) {
      sidebar.classList.add('collapsed');
      if (typeof setToggleIcon === 'function') setToggleIcon(true);
    }
    window.setTimeout(() => {
      // Panel sudah ditempatkan di overlay peta melalui markup index.html.
      if (mapOverlay && ctrl.parentElement !== mapOverlay) mapOverlay.appendChild(ctrl);
      ctrl.style.display = '';
      map.invalidateSize();
    }, 300);
    gpxTracks.forEach((t, i) => {
      const opt = document.createElement('option');
      opt.value = i;
      opt.textContent = t.name + ' (' + t.coords.length + ' titik)';
      sel.appendChild(opt);
    });
    document.getElementById('gpxAnimInfo').textContent = 'Pilih track lalu tekan Play.';
    gpxInitElevationProfile();
    gpxRenderElevationProfile(gpxTracks[0]);
    gpxInitPointTable();
    gpxRenderPointTable(gpxTracks[0], 0);
    if (gpxTracks[0]) window.setTimeout(function () { gpxFocusTrackPoint(gpxTracks[0].coords[0], 0.7); }, 360);
  }

  function gpxPrepareTrack(name, rawCoords) {
    const coords = [];
    const elevations = [];
    const cumulativeDistance = [0];
    let totalDistanceM = 0;
    let gainM = 0;
    let minElevation = Infinity;
    let maxElevation = -Infinity;
    let previousElevation = null;
    rawCoords.forEach(function (c, index) {
      coords.push([c[1], c[0]]);
      const elevation = c.length > 2 && c[2] !== null && c[2] !== '' && Number.isFinite(Number(c[2])) ? Number(c[2]) : null;
      elevations.push(elevation);
      if (elevation !== null) {
        minElevation = Math.min(minElevation, elevation);
        maxElevation = Math.max(maxElevation, elevation);
        if (previousElevation !== null && elevation > previousElevation) gainM += elevation - previousElevation;
        previousElevation = elevation;
      }
      if (index > 0) {
        totalDistanceM += L.latLng(coords[index - 1]).distanceTo(L.latLng(coords[index]));
        cumulativeDistance.push(totalDistanceM);
      }
    });
    return {
      name: name,
      coords: coords,
      elevations: elevations,
      cumulativeDistance: cumulativeDistance,
      totalDistanceM: totalDistanceM,
      gainM: gainM,
      minElevation: minElevation === Infinity ? null : minElevation,
      maxElevation: maxElevation === -Infinity ? null : maxElevation
    };
  }

  function gpxFocusTrackPoint(point, duration) {
    if (!map || !point || typeof map.flyTo !== 'function') return;
    const maxZoom = typeof map.getMaxZoom === 'function' ? map.getMaxZoom() : 18;
    map.flyTo(point, Math.min(17, Number.isFinite(maxZoom) ? maxZoom : 18), { duration: duration || 0.7 });
  }

  function gpxProfileTrack() {
    const select = document.getElementById('gpxTrackSelect');
    const index = select ? parseInt(select.value, 10) : 0;
    return gpxTracks[index] || null;
  }

  function gpxInitElevationProfile() {
    if (gpxProfileReady) return;
    const canvas = document.getElementById('gpxElevationProfile');
    if (!canvas) return;
    gpxProfileReady = true;
    const locate = function (event) {
      const rect = canvas.getBoundingClientRect();
      const pct = Math.max(0, Math.min(1, (event.clientX - rect.left) / Math.max(1, rect.width)));
      const track = gpxProfileTrack();
      if (!track) return;
      const targetDistance = pct * track.totalDistanceM;
      let low = 0, high = track.cumulativeDistance.length - 1;
      while (low < high) {
        const mid = Math.floor((low + high) / 2);
        if (track.cumulativeDistance[mid] < targetDistance) low = mid + 1;
        else high = mid;
      }
      const prev = Math.max(0, low - 1);
      const span = (track.cumulativeDistance[low] || 0) - (track.cumulativeDistance[prev] || 0);
      gpxProfileHoverIndex = prev + (span > 0 ? (targetDistance - track.cumulativeDistance[prev]) / span : 0);
      gpxDrawElevationProfile(track, gpxProfileHoverIndex);
      const hover = document.getElementById('gpxElevationHover');
      const i = Math.floor(gpxProfileHoverIndex), next = Math.min(i + 1, track.elevations.length - 1);
      const a = track.elevations[i], b = track.elevations[next], fraction = gpxProfileHoverIndex - i;
      const elevation = a == null ? b : (b == null ? a : a + (b - a) * fraction);
      if (hover) hover.textContent = gpxFormatDistance(targetDistance) + (elevation == null ? '' : ' | ' + Math.round(elevation) + ' m');
    };
    canvas.addEventListener('keydown', function (event) {
      const track = gpxProfileTrack();
      if (!track) return;
      const current = Math.round(gpxAnimPos);
      const target = event.key === 'ArrowRight' ? current + 1 : (event.key === 'ArrowLeft' ? current - 1 : -1);
      if (target < 0) return;
      event.preventDefault();
      gpxAnimSeek((Math.max(0, Math.min(track.coords.length - 1, target)) / (track.coords.length - 1)) * 100);
    });
    canvas.addEventListener('pointermove', locate);
    canvas.addEventListener('pointerleave', function () {
      gpxProfileHoverIndex = -1;
      gpxDrawElevationProfile(gpxProfileTrack(), Math.round(gpxAnimPos));
      const hover = document.getElementById('gpxElevationHover');
      if (hover) hover.textContent = 'Pilih titik pada grafik';
    });
    canvas.addEventListener('click', function (event) {
      locate(event);
      const track = gpxProfileTrack();
      if (!track || track.coords.length < 2) return;
      gpxAnimSeek((gpxProfileHoverIndex / (track.coords.length - 1)) * 100);
    });
    if (window.ResizeObserver) new ResizeObserver(function () { gpxDrawElevationProfile(gpxProfileTrack(), gpxAnimPos); }).observe(canvas);
  }

  function gpxFormatDistance(meters) {
    return meters >= 1000 ? (meters / 1000).toFixed(2) + ' km' : Math.round(meters) + ' m';
  }

  function gpxInitPointTable() {
    if (gpxPointTableReady) return;
    const card = document.getElementById('gpxPointTableCard');
    if (!card) return;
    gpxPointTableReady = true;
    card.addEventListener('click', function (event) {
      const target = event.target instanceof Element ? event.target : null;
      if (!target) return;
      const row = target.closest('[data-gpx-point-index]');
      if (row) {
        const track = gpxProfileTrack();
        if (!track) return;
        const index = Number(row.dataset.gpxPointIndex);
        gpxAnimSeek((index / Math.max(1, track.coords.length - 1)) * 100);
        return;
      }
      if (target.closest('#gpxPointPrev')) gpxRenderPointTable(gpxProfileTrack(), gpxPointTablePage - 1);
      if (target.closest('#gpxPointNext')) gpxRenderPointTable(gpxProfileTrack(), gpxPointTablePage + 1);
    });
    card.addEventListener('keydown', function (event) {
      const target = event.target instanceof Element ? event.target : null;
      if (target && (event.key === 'Enter' || event.key === ' ') && target.matches('[data-gpx-point-index]')) {
        event.preventDefault();
        target.click();
      }
    });
  }

  function gpxRenderPointTable(track, page) {
    const body = document.getElementById('gpxPointTableBody');
    const count = document.getElementById('gpxPointCount');
    const pageLabel = document.getElementById('gpxPointPage');
    const prev = document.getElementById('gpxPointPrev');
    const next = document.getElementById('gpxPointNext');
    if (!body || !count || !pageLabel) return;
    if (!track) {
      body.replaceChildren(); count.textContent = '0 titik'; pageLabel.textContent = 'Halaman 0 / 0';
      if (prev) prev.disabled = true;
      if (next) next.disabled = true;
      return;
    }
    const total = track.coords.length;
    const pages = Math.max(1, Math.ceil(total / GPX_POINT_PAGE_SIZE));
    gpxPointTablePage = Math.max(0, Math.min(pages - 1, Number(page) || 0));
    const start = gpxPointTablePage * GPX_POINT_PAGE_SIZE;
    const end = Math.min(total, start + GPX_POINT_PAGE_SIZE);
    count.textContent = total.toLocaleString('id-ID') + ' titik';
    pageLabel.textContent = 'Halaman ' + (gpxPointTablePage + 1) + ' / ' + pages;
    if (prev) prev.disabled = gpxPointTablePage === 0;
    if (next) next.disabled = gpxPointTablePage >= pages - 1;
    const rows = [];
    for (let index = start; index < end; index++) {
      const coord = track.coords[index];
      const elevation = track.elevations[index];
      const distance = track.cumulativeDistance[index] || 0;
      rows.push('<tr tabindex="0" data-gpx-point-index="' + index + '" aria-label="Pilih titik ' + (index + 1) + ', ' + gpxFormatDistance(distance) + (elevation == null ? '' : ', elevasi ' + Math.round(elevation) + ' meter') + '">'
        + '<td>' + (index + 1).toLocaleString('id-ID') + '</td><td>' + gpxFormatDistance(distance) + '</td>'
        + '<td>' + (elevation == null ? '—' : Math.round(elevation) + ' m') + '</td>'
        + '<td>' + coord[0].toFixed(5) + ', ' + coord[1].toFixed(5) + '</td></tr>');
    }
    body.innerHTML = rows.join('');
  }

  function gpxRenderElevationProfile(track) {
    const canvas = document.getElementById('gpxElevationProfile');
    const empty = document.getElementById('gpxElevationEmpty');
    const stats = document.getElementById('gpxElevationStats');
    const hover = document.getElementById('gpxElevationHover');
    if (!canvas || !track) return;
    const hasElevation = track.elevations.some(function (value) { return value !== null; });
    canvas.hidden = !hasElevation;
    if (empty) empty.hidden = hasElevation;
    if (hover) hover.textContent = hasElevation ? 'Pilih titik pada grafik' : 'Tanpa data elevasi';
    if (stats) stats.innerHTML = hasElevation
      ? '<span>Jarak <b>' + gpxFormatDistance(track.totalDistanceM) + '</b></span><span>Elevasi <b>' + Math.round(track.minElevation) + '–' + Math.round(track.maxElevation) + ' m</b></span><span>Tanjakan <b>+' + Math.round(track.gainM) + ' m</b></span>'
      : '<span>Jarak <b>' + gpxFormatDistance(track.totalDistanceM) + '</b></span><span>Elevasi <b>tidak tersedia</b></span>';
    gpxDrawElevationProfile(track, Math.round(gpxAnimPos));
  }

  function gpxDrawElevationProfile(track, cursorIndex) {
    const canvas = document.getElementById('gpxElevationProfile');
    if (!canvas || !track || canvas.hidden || !track.elevations) return;
    const rect = canvas.getBoundingClientRect();
    if (rect.width < 10 || rect.height < 10) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(rect.width * dpr);
    canvas.height = Math.round(rect.height * dpr);
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const width = rect.width, height = rect.height;
    const pad = { left: 36, right: 8, top: 8, bottom: 18 };
    const plotW = width - pad.left - pad.right, plotH = height - pad.top - pad.bottom;
    const values = track.elevations.filter(function (value) { return value !== null; });
    if (!values.length || plotW <= 0 || plotH <= 0) return;
    let min = Math.min.apply(null, values), max = Math.max.apply(null, values);
    if (max - min < 20) { const mid = (max + min) / 2; min = mid - 10; max = mid + 10; }
    const range = max - min;
    const xAt = function (i) {
      const index = Math.floor(i), next = Math.min(index + 1, track.elevations.length - 1), frac = i - index;
      const a = track.cumulativeDistance[index] || 0, b = track.cumulativeDistance[next] || a;
      const progress = track.totalDistanceM > 0 ? (a + (b - a) * frac) / track.totalDistanceM : i / Math.max(1, track.elevations.length - 1);
      return pad.left + progress * plotW;
    };
    const yAt = function (v) { return pad.top + ((max - v) / range) * plotH; };
    ctx.clearRect(0, 0, width, height);
    ctx.font = '9px system-ui, sans-serif';
    ctx.textBaseline = 'middle';
    for (let tick = 0; tick < 3; tick++) {
      const value = max - (range * tick / 2), y = pad.top + plotH * tick / 2;
      ctx.strokeStyle = 'rgba(120, 145, 165, .22)'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(pad.left, y); ctx.lineTo(width - pad.right, y); ctx.stroke();
      ctx.fillStyle = '#748397'; ctx.textAlign = 'right'; ctx.fillText(Math.round(value) + 'm', pad.left - 5, y);
    }
    ctx.beginPath();
    let started = false;
    const sampleStep = Math.max(1, Math.ceil(track.elevations.length / Math.max(160, Math.floor(plotW * 2))));
    for (let index = 0; index < track.elevations.length; index += sampleStep) {
      const value = track.elevations[index];
      if (value === null) { started = false; continue; }
      if (!started) { ctx.moveTo(xAt(index), yAt(value)); started = true; }
      else ctx.lineTo(xAt(index), yAt(value));
    }
    const gradient = ctx.createLinearGradient(0, pad.top, 0, pad.top + plotH);
    gradient.addColorStop(0, 'rgba(14, 165, 168, .30)'); gradient.addColorStop(1, 'rgba(14, 165, 168, .03)');
    ctx.strokeStyle = '#0e9f9a'; ctx.lineWidth = 1.8; ctx.lineJoin = 'round'; ctx.lineCap = 'round'; ctx.stroke();
    ctx.lineTo(width - pad.right, pad.top + plotH); ctx.lineTo(pad.left, pad.top + plotH); ctx.closePath();
    ctx.fillStyle = gradient; ctx.fill();
    ctx.fillStyle = '#748397'; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic'; ctx.fillText('0', pad.left, height - 3);
    ctx.textAlign = 'right'; ctx.fillText(gpxFormatDistance(track.totalDistanceM), width - pad.right, height - 3);
    const position = Math.max(0, Math.min(track.elevations.length - 1, Number(cursorIndex) || 0));
    const index = Math.floor(position), nextIndex = Math.min(index + 1, track.elevations.length - 1);
    const a = track.elevations[index], b = track.elevations[nextIndex];
    const value = a === null ? b : (b === null ? a : a + (b - a) * (position - index));
    if (value !== null) {
      const x = xAt(position), y = yAt(value);
      ctx.setLineDash([3, 3]); ctx.strokeStyle = '#334155'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(x, pad.top); ctx.lineTo(x, pad.top + plotH); ctx.stroke(); ctx.setLineDash([]);
      ctx.beginPath(); ctx.arc(x, y, 4, 0, Math.PI * 2); ctx.fillStyle = '#fff'; ctx.fill();
      ctx.lineWidth = 2; ctx.strokeStyle = '#0e7490'; ctx.stroke();
    }
  }

  window.loadGPXTracksIntoPlayer = function (geojson, sourceItem) {
    gpxAnimReset();
    gpxCollectTracks(geojson, sourceItem);
  };

  window.isGpxAnimationPlayerOpen = function () {
    const overlay = document.getElementById('gpxAnimMapOverlay');
    const ctrl = document.getElementById('gpxAnimControls');
    return !!(overlay && ctrl && overlay.style.display !== 'none' && ctrl.style.display !== 'none' && !overlay.classList.contains('gpx-anim-minimized'));
  };

  window.toggleGpxAnimationPlayer = function (open) {
    const overlay = document.getElementById('gpxAnimMapOverlay');
    const ctrl = document.getElementById('gpxAnimControls');
    if (!overlay || !ctrl) return;
    const shouldOpen = typeof open === 'boolean' ? open : !window.isGpxAnimationPlayerOpen();
    if (!shouldOpen) {
      overlay.style.display = 'none';
      overlay.classList.remove('gpx-anim-minimized');
      document.body.classList.remove('gpx-player-open');
      syncGpxPlayerSheetLayout();
      return;
    }
    overlay.style.display = '';
    overlay.classList.remove('gpx-anim-minimized');
    document.body.classList.add('gpx-player-open');
    if (window.SheetDrag && typeof window.SheetDrag.minimizeTerbuka === 'function') window.SheetDrag.minimizeTerbuka();
    syncGpxPlayerSheetLayout();
    ctrl.style.display = '';
    const body = ctrl.querySelector('.alat-card-body');
    if (body) body.style.display = '';
    const trackSelect = document.getElementById('gpxTrackSelect');
    if (trackSelect && !gpxTracks.length && !trackSelect.options.length) {
      trackSelect.appendChild(new Option('Pilih track dari katalog atau unggah file', ''));
      trackSelect.disabled = true;
    } else if (trackSelect) {
      trackSelect.disabled = false;
    }
    if (!gpxTracks.length) {
      const info = document.getElementById('gpxAnimInfo');
      if (info) info.textContent = 'Pilih track dari katalog GPX atau unggah file GPX/KMZ.';
    }
    if (typeof window.populateGpxCatalogForPlayer === 'function') {
      window.populateGpxCatalogForPlayer().catch(function (error) {
        console.warn('Katalog GPX tidak dapat dimuat:', error);
      });
    }
    window.setTimeout(function () { if (map && map.invalidateSize) map.invalidateSize(); }, 50);
  };

  window.gpxAnimSelectTrack = function (value) {
    gpxAnimReset();
    gpxProfileHoverIndex = -1;
    const index = parseInt(value, 10);
    gpxRenderElevationProfile(gpxTracks[index] || null);
    gpxPointTablePage = 0;
    gpxRenderPointTable(gpxTracks[index] || null, 0);
    if (gpxTracks[index]) gpxFocusTrackPoint(gpxTracks[index].coords[0], 0.7);
    const info = document.getElementById('gpxAnimInfo');
    if (info && gpxTracks[index]) info.innerHTML = '<b>' + gpxTracks[index].name + '</b> | pilih titik pada profil atau tekan Play.';
  };

  function gpxAnimReset() {
    if (gpxAnimRaf) cancelAnimationFrame(gpxAnimRaf);
    gpxAnimRaf = null;
    gpxAnimPlaying = false;
    gpxAnimPos = 0;
    gpxAnimLastTs = 0;
    gpxAnimFinished = false;
    if (gpxAnimMarker) { map.removeLayer(gpxAnimMarker); gpxAnimMarker = null; }
    if (gpxAnimTodo) { map.removeLayer(gpxAnimTodo); gpxAnimTodo = null; }
    gpxAnimComet.forEach(function (l) { if (l) map.removeLayer(l); });
    gpxAnimComet = [];
    const btn = document.getElementById('gpxAnimPlay');
    if (btn) { const s = btn.querySelector('span'); if (s) s.textContent = 'Play'; }
    const slider = document.getElementById('gpxAnimSlider');
    if (slider) slider.value = 0;
  }

  function resetGpxAnimationControls() {
    gpxAnimReset();
    gpxTracks = [];
    const ctrl = document.getElementById('gpxAnimControls');
    const select = document.getElementById('gpxTrackSelect');
    const info = document.getElementById('gpxAnimInfo');
    if (ctrl) ctrl.style.display = 'none';
    if (select) select.replaceChildren();
    if (info) info.textContent = 'Pilih track lalu tekan Play.';
  }

  function gpxAnimToggle() {
    if (gpxAnimPlaying) { gpxAnimPause(); } else { gpxAnimPlay(); }
  }

  function gpxAnimPlay() {
    const sel = document.getElementById('gpxTrackSelect');
    const tIdx = parseInt(sel.value, 10);
    if (isNaN(tIdx) || !gpxTracks[tIdx]) return;
    const track = gpxTracks[tIdx];

    // Jika mulai dari awal, setup trail
    if (gpxAnimPos === 0 || gpxAnimPos >= track.coords.length - 1) {
      gpxAnimReset();
      gpxAnimPos = 0;
      const latlngs = track.coords;
      gpxAnimTodo = L.polyline(latlngs, { color: '#94a3b8', weight: 2, opacity: 0.12 }).addTo(map);
      gpxAnimComet = [];
      for (let k = GPX_COMET_SEGMENTS - 1; k >= 0; k--) {
        gpxAnimComet[k] = L.polyline([], gpxCometStyle(k)).addTo(map);
      }
      gpxAnimMarker = L.marker(latlngs[0], {
        icon: L.divIcon({
          className: 'gpx-anim-dot',
          html: '<span class="gpx-anim-dot-inner"></span>',
          iconSize: [18, 18], iconAnchor: [9, 9]
        }),
        zIndexOffset: 1000
      }).addTo(map);
      gpxFocusTrackPoint(latlngs[0], 0.7);
    }

    gpxAnimPlaying = true;
    gpxAnimLastTs = 0;
    const playBtn = document.getElementById('gpxAnimPlay');
    const playSpan = playBtn.querySelector('span');
    const playSvg = playBtn.querySelector('svg');
    if (playSpan) playSpan.textContent = 'Pause';
    if (playSvg) playSvg.innerHTML = '<rect x="6" y="4" width="4" height="16"/><rect x="14" y="4" width="4" height="16"/>';
    gpxAnimRaf = requestAnimationFrame(gpxAnimStep);
  }

  function gpxAnimPause() {
    gpxAnimPlaying = false;
    if (gpxAnimRaf) cancelAnimationFrame(gpxAnimRaf);
    gpxAnimRaf = null;
    const playBtn = document.getElementById('gpxAnimPlay');
    const playSpan = playBtn.querySelector('span');
    const playSvg = playBtn.querySelector('svg');
    if (playSpan) playSpan.textContent = 'Play';
    if (playSvg) playSvg.innerHTML = '<polygon points="5 3 19 12 5 21 5 3"/>';
  }

  function gpxAnimStop() {
    gpxAnimReset();
    const ctrl = document.getElementById('gpxAnimControls');
    if (gpxTracks.length) ctrl.style.display = '';
  }

  function gpxAnimPanelMinimize() {
    const overlay = document.getElementById('gpxAnimMapOverlay');
    const button = overlay && overlay.querySelector('.gpx-anim-panel-btn[aria-label]');
    if (!overlay) return;
    const minimized = overlay.classList.toggle('gpx-anim-minimized');
    document.body.classList.toggle('gpx-player-open', !minimized);
    syncGpxPlayerSheetLayout();
    if (button) {
      button.title = minimized ? 'Perluas' : 'Minimalkan';
      button.setAttribute('aria-label', minimized ? 'Perluas player GPX' : 'Minimalkan player GPX');
      button.innerHTML = minimized
        ? '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>'
        : '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14"/></svg>';
    }
  }

  function gpxAnimPanelClose() {
    const overlay = document.getElementById('gpxAnimMapOverlay');
    const ctrl = document.getElementById('gpxAnimControls');
    gpxAnimReset();
    gpxAnimSourceItems.slice().forEach(function (item) {
      if (typeof window.removeAlatGeoJSONLayer === 'function') window.removeAlatGeoJSONLayer(item);
    });
    gpxAnimSourceItems = [];
    gpxTracks = [];
    if (ctrl) ctrl.style.display = 'none';
    if (overlay) {
      overlay.classList.remove('gpx-anim-minimized');
      overlay.style.display = 'none';
    }
    document.body.classList.remove('gpx-player-open');
    syncGpxPlayerSheetLayout();
    if (ctrl) ctrl.style.removeProperty('--gpx-player-height');
  }

  (function initGpxPlayerSheetDrag() {
    const ctrl = document.getElementById('gpxAnimControls');
    const handle = ctrl && ctrl.querySelector('.gpx-anim-sheet-handle');
    if (!ctrl || !handle) return;
    let drag = null;
    handle.addEventListener('pointerdown', function (event) {
      if (window.innerWidth > 768 || event.button !== 0) return;
      drag = { id: event.pointerId, y: event.clientY, height: ctrl.getBoundingClientRect().height };
      ctrl.classList.add('gpx-player-resizing');
      try { handle.setPointerCapture(event.pointerId); } catch (_) {}
      event.preventDefault();
    });
    handle.addEventListener('pointermove', function (event) {
      if (!drag || event.pointerId !== drag.id) return;
      const height = Math.max(150, Math.min(window.innerHeight * 0.86, drag.height + drag.y - event.clientY));
      ctrl.style.setProperty('--gpx-player-height', Math.round(height) + 'px');
      event.preventDefault();
    });
    function endDrag(event) {
      if (!drag || (event && event.pointerId !== drag.id)) return;
      drag = null;
      ctrl.classList.remove('gpx-player-resizing');
      try { if (event) handle.releasePointerCapture(event.pointerId); } catch (_) {}
    }
    handle.addEventListener('pointerup', endDrag);
    handle.addEventListener('pointercancel', endDrag);
    handle.addEventListener('lostpointercapture', endDrag);
  })();

  function gpxAnimSeek(pct) {
    const sel = document.getElementById('gpxTrackSelect');
    const tIdx = parseInt(sel.value, 10);
    if (isNaN(tIdx) || !gpxTracks[tIdx]) return;
    const track = gpxTracks[tIdx];
    const total = track.coords.length - 1;
    const target = (pct / 100) * total;
    if (Math.round(target) === Math.round(gpxAnimPos) && !gpxAnimFinished) return;

    // Bersihkan mode "selesai" agar kembali ke comet normal
    if (gpxAnimFinished || !gpxAnimComet.length) {
      if (gpxAnimMarker) { map.removeLayer(gpxAnimMarker); gpxAnimMarker = null; }
      if (gpxAnimTodo) { map.removeLayer(gpxAnimTodo); gpxAnimTodo = null; }
      gpxAnimComet.forEach(function (l) { if (l) map.removeLayer(l); });
      gpxAnimComet = [];
    gpxAnimFinished = false;
      gpxAnimTodo = L.polyline(track.coords, { color: '#94a3b8', weight: 2, opacity: 0.12 }).addTo(map);
      gpxAnimComet = [];
      for (let k = GPX_COMET_SEGMENTS - 1; k >= 0; k--) {
        gpxAnimComet[k] = L.polyline([], gpxCometStyle(k)).addTo(map);
      }
      gpxAnimMarker = L.marker(track.coords[0], {
        icon: L.divIcon({ className: 'gpx-anim-dot', html: '<span class="gpx-anim-dot-inner"></span>', iconSize: [18, 18], iconAnchor: [9, 9] }),
        zIndexOffset: 1000
      }).addTo(map);
      gpxFocusTrackPoint(track.coords[Math.round(target)] || track.coords[0], 0.6);
    }

    gpxAnimPos = target;
    gpxAnimUpdateView(track);

    if (target >= total) {
      gpxAnimFinished = true;
      gpxAnimRevealFull(track);
    }
  }

  function gpxAnimSetSpeed(v) { gpxAnimSpeed = parseFloat(v) || 0.25; }

  function gpxAnimStep(ts) {
    if (!gpxAnimPlaying) return;
    const sel = document.getElementById('gpxTrackSelect');
    const tIdx = parseInt(sel.value, 10);
    const track = gpxTracks[tIdx];
    if (!track) return;

    if (!gpxAnimLastTs) gpxAnimLastTs = ts;
    const delta = (ts - gpxAnimLastTs) / 1000;
    gpxAnimLastTs = ts;
    // Maju berbasis waktu agar pergerakan halus & konsisten antar kecepatan
    const step = Math.max(0.05, delta * GPX_PTS_PER_SEC * gpxAnimSpeed);
    gpxAnimPos = Math.min(gpxAnimPos + step, track.coords.length - 1);

    gpxAnimUpdateView(track);

    if (gpxAnimPos >= track.coords.length - 1) {
      gpxAnimPlaying = false;
      gpxAnimFinished = true;
      gpxAnimRevealFull(track);
      const playBtn = document.getElementById('gpxAnimPlay');
      const playSpan = playBtn.querySelector('span');
      const playSvg = playBtn.querySelector('svg');
      if (playSpan) playSpan.textContent = 'Selesai';
      if (playSvg) playSvg.innerHTML = '<polyline points="20 6 9 17 4 12"/>';
      return;
    }
    gpxAnimRaf = requestAnimationFrame(gpxAnimStep);
  }

  function gpxAnimUpdateView(track) {
    const coords = track.coords;
    const pos = gpxAnimPos;
    const last = coords.length - 1;
    const i = Math.max(0, Math.min(Math.floor(pos), last - 1));
    const frac = pos - i;
    const a = coords[i];
    const b = coords[Math.min(i + 1, last)];
    // Interpolasi posisi marker antar-titik → pergerakan halus
    const head = [a[0] + (b[0] - a[0]) * frac, a[1] + (b[1] - a[1]) * frac];
    gpxAnimMarker.setLatLng(head);
    if (gpxAnimPlaying) {
      /* Update immediately so each animation frame stays under the marker;
         repeated animated panTo calls otherwise trail behind the GPX point. */
      map.panTo(head, { animate: false });
      if (document.body.classList.contains('gpx-player-open') && window.SheetDrag &&
          typeof window.SheetDrag.pusatkanUlangDiAreaTerlihat === 'function') {
        window.SheetDrag.pusatkanUlangDiAreaTerlihat(map);
      }
    }

    // Comet halus: banyak band dengan gradien ketebalan & transparansi kepala→ekor
    if (!gpxAnimFinished) {
      const sp = gpxAnimSpeed || 1;
      const tailLen = Math.min(Math.round(GPX_COMET_BASE_TAIL * sp), last);
      const segLen = Math.max(1, tailLen / GPX_COMET_SEGMENTS);
      for (let k = 0; k < GPX_COMET_SEGMENTS; k++) {
        const end = i - Math.round(k * segLen);
        const start = i - Math.round((k + 1) * segLen);
        const s = Math.max(0, start);
        const e = Math.max(s, end);
        const pts = coords.slice(s, e + 1).map(function (c) { return [c[0], c[1]]; });
        if (k === 0) pts.push(head); // sambungkan ke posisi marker terinterpolasi
        gpxAnimComet[k].setLatLngs(pts);
      }
    }

    // Slider
    const pct = (pos / last) * 100;
    const slider = document.getElementById('gpxAnimSlider');
    if (slider) slider.value = pct;

    const distances = track.cumulativeDistance || [];
    const distance = (distances[i] || 0) + ((distances[Math.min(i + 1, last)] || 0) - (distances[i] || 0)) * frac;
    const elevA = track.elevations && track.elevations[i];
    const elevB = track.elevations && track.elevations[Math.min(i + 1, last)];
    const elevation = elevA == null ? elevB : (elevB == null ? elevA : elevA + (elevB - elevA) * frac);
    const fmtDist = gpxFormatDistance(distance);
    const fmtTotal = gpxFormatDistance(track.totalDistanceM || 0);
    const info = document.getElementById('gpxAnimInfo');
    if (info) info.innerHTML = '<b>' + track.name + '</b> | ' + fmtDist + ' / ' + fmtTotal
      + (elevation == null ? '' : ' | ' + Math.round(elevation) + ' m') + ' | titik ' + (i + 1) + '/' + coords.length;
    if (gpxProfileHoverIndex < 0) gpxDrawElevationProfile(track, pos);
  }

  // Seluruh jalur menyala dengan gaya comet (tiap band diisi penuh)
  function gpxAnimRevealFull(track) {
    for (let k = 0; k < GPX_COMET_SEGMENTS; k++) {
      if (gpxAnimComet[k]) gpxAnimComet[k].setLatLngs(track.coords);
    }
    if (gpxAnimTodo) { map.removeLayer(gpxAnimTodo); gpxAnimTodo = null; }
    gpxAnimMarker.setLatLng(track.coords[track.coords.length - 1]);
  }

  // ==============================================================
  // EXPORT MP4
  // ==============================================================
  const EXPORT_W = 720;
  const EXPORT_H = 720;
  const EXPORT_FPS = 30;

  function gpxAnimProject(c, center, zoom, W, H) {
    var ll = L.latLng(c[0], c[1]);
    var cl = L.latLng(center[0], center[1]);
    var world = L.CRS.EPSG3857.latLngToPoint(ll, zoom);
    var origin = L.CRS.EPSG3857.latLngToPoint(cl, zoom);
    return { x: world.x - origin.x + W / 2, y: world.y - origin.y + H / 2 };
  }

  function gpxAnimWarmTiles(bounds, zoom) {
    var TW = 256;
    var nw = L.CRS.EPSG3857.latLngToPoint(L.latLng(bounds.getNorth(), bounds.getWest()), zoom);
    var se = L.CRS.EPSG3857.latLngToPoint(L.latLng(bounds.getSouth(), bounds.getEast()), zoom);
    var minX = Math.floor(nw.x / TW), maxX = Math.floor(se.x / TW);
    var minY = Math.floor(nw.y / TW), maxY = Math.floor(se.y / TW);
    var subs = ['a', 'b', 'c', 'd'];
    var jobs = [];
    var count = 0;
    for (var x = minX; x <= maxX && count < 400; x++) {
      for (var y = minY; y <= maxY && count < 400; y++) {
        count++;
        var s = subs[Math.abs(x + y) % subs.length];
        var url = 'https://' + s + '.basemaps.cartocdn.com/light_all/' + zoom + '/' + x + '/' + y + '.png';
        if (gpxAnimTileCache[url]) continue;
        var img = new Image();
        img.crossOrigin = 'anonymous';
        var p = new Promise(function (res) { img.onload = res; img.onerror = res; });
        img.src = url;
        gpxAnimTileCache[url] = img;
        jobs.push(p);
      }
    }
    return Promise.all(jobs);
  }

  function gpxAnimDrawFrame(ctx, W, H, center, zoom, track, pos, last) {
    var coords = track.coords;
    var i = Math.max(0, Math.min(Math.floor(pos), last - 1));
    var frac = pos - i;
    var a = coords[i];
    var b = coords[Math.min(i + 1, last)];
    var head = [a[0] + (b[0] - a[0]) * frac, a[1] + (b[1] - a[1]) * frac];
    var isReveal = (pos >= last);
    var sp = 1;
    var tailLen = Math.min(Math.round(GPX_COMET_BASE_TAIL * sp), last);
    var segLen = Math.max(1, tailLen / GPX_COMET_SEGMENTS);

    // background
    ctx.fillStyle = '#f1f5f9';
    ctx.fillRect(0, 0, W, H);

    // basemap tiles
    var TW = 256;
    var nwPx = L.CRS.EPSG3857.latLngToPoint(L.latLng(center[0], center[1]), zoom);
    for (var key in gpxAnimTileCache) {
      var m = /light_all\/(\d+)\/(\d+)\/(\d+)\.png$/.exec(key);
      if (!m) continue;
      var tx = +m[2], ty = +m[3];
      var img = gpxAnimTileCache[key];
      if (!img.complete || !img.naturalWidth) continue;
      var sx = tx * TW - nwPx.x + W / 2;
      var sy = ty * TW - nwPx.y + H / 2;
      ctx.drawImage(img, sx, sy, TW, TW);
    }

    // faint full path
    ctx.strokeStyle = '#94a3b8';
    ctx.globalAlpha = 0.15;
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    for (var p = 0; p < coords.length; p++) {
      var px = gpxAnimProject(coords[p], center, zoom, W, H);
      if (p === 0) ctx.moveTo(px.x, px.y); else ctx.lineTo(px.x, px.y);
    }
    ctx.stroke();
    ctx.globalAlpha = 1;

    // comet bands
    if (!isReveal) {
      for (var k = 0; k < GPX_COMET_SEGMENTS; k++) {
        var end = i - Math.round(k * segLen);
        var start = i - Math.round((k + 1) * segLen);
        var ss = Math.max(0, start);
        var ee = Math.max(ss, end);
        var pts = coords.slice(ss, ee + 1);
        var style = gpxCometStyle(k);
        ctx.strokeStyle = style.color;
        ctx.globalAlpha = style.opacity;
        ctx.lineWidth = style.weight;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.beginPath();
        for (var q = 0; q < pts.length; q++) {
          var pp = gpxAnimProject(pts[q], center, zoom, W, H);
          if (q === 0) ctx.moveTo(pp.x, pp.y); else ctx.lineTo(pp.x, pp.y);
        }
        if (k === 0) {
          var hp = gpxAnimProject(head, center, zoom, W, H);
          ctx.lineTo(hp.x, hp.y);
        }
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    } else {
      for (var k2 = 0; k2 < GPX_COMET_SEGMENTS; k2++) {
        var style2 = gpxCometStyle(k2);
        ctx.strokeStyle = style2.color;
        ctx.globalAlpha = style2.opacity;
        ctx.lineWidth = style2.weight;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.beginPath();
        for (var q2 = 0; q2 < coords.length; q2++) {
          var pp2 = gpxAnimProject(coords[q2], center, zoom, W, H);
          if (q2 === 0) ctx.moveTo(pp2.x, pp2.y); else ctx.lineTo(pp2.x, pp2.y);
        }
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }

    // marker
    var mhp = gpxAnimProject(head, center, zoom, W, H);
    ctx.beginPath();
    ctx.arc(mhp.x, mhp.y, 9, 0, Math.PI * 2);
    ctx.fillStyle = '#2563eb';
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#ffffff';
    ctx.stroke();
  }

  function gpxAnimExportMP4() {
    var sel = document.getElementById('gpxTrackSelect');
    var tIdx = parseInt(sel.value, 10);
    if (isNaN(tIdx) || !gpxTracks[tIdx]) {
      setAlatStatus('Tidak ada track untuk di-export.', true);
      return;
    }
    var track = gpxTracks[tIdx];
    var bounds = L.latLngBounds(track.coords);
    var center = bounds.getCenter();
    var centerArr = [center.lat, center.lng];

    var nw = L.CRS.EPSG3857.latLngToPoint(bounds.getNorthWest(), 0);
    var se = L.CRS.EPSG3857.latLngToPoint(bounds.getSouthEast(), 0);
    var dx = Math.abs(se.x - nw.x);
    var dy = Math.abs(nw.y - se.y);
    var padX = 0, padY = 0;
    var zxf = Math.log2(Math.max(1, (EXPORT_W - padX) / Math.max(1, dx)));
    var zyf = Math.log2(Math.max(1, (EXPORT_H - padY) / Math.max(1, dy)));
    var exportZoom = Math.round(Math.min(zxf, zyf));
    exportZoom = Math.max(1, Math.min(exportZoom, 16));
    var drawZoom = Math.min(exportZoom + 2, 18);

    var sp = document.getElementById('gpxExportSpinner');
    if (sp) sp.classList.add('active');
    var btn = document.getElementById('gpxAnimExport');
    if (btn) btn.disabled = true;
    setAlatStatus('Memuat tile basemap untuk export…');

    var MAX_DURATION = 30;
    var len = track.coords.length - 1;
    var fullSec = len / (GPX_PTS_PER_SEC * gpxAnimSpeed);
    var dur = Math.min(fullSec, MAX_DURATION);
    var totalFrames = Math.max(1, Math.round(dur * EXPORT_FPS));

    gpxAnimWarmTiles(bounds, drawZoom).then(function () {
      setAlatStatus('Rendering ' + totalFrames + ' frame (' + dur.toFixed(1) + ' detik)…');

      var canvas = document.createElement('canvas');
      canvas.width = EXPORT_W;
      canvas.height = EXPORT_H;
      canvas.style.cssText = 'position:fixed;left:0;top:0;width:' + EXPORT_W + 'px;height:' + EXPORT_H + 'px;opacity:0.001;pointer-events:none;z-index:99998;display:block !important;margin:0 !important;padding:0 !important;border:none !important;outline:none !important;float:none !important;';
      document.body.appendChild(canvas);
      var ctx = canvas.getContext('2d');

      var stream = canvas.captureStream(0);
      var vTrack = stream.getVideoTracks()[0];

      var mimeType = 'video/webm;codecs=vp8';
      if (MediaRecorder.isTypeSupported('video/webm;codecs=vp9')) {
        mimeType = 'video/webm;codecs=vp9';
      }

      var recorder = new MediaRecorder(stream, {
        mimeType: mimeType,
        videoBitsPerSecond: 3000000
      });
      var chunks = [];
      recorder.ondataavailable = function (e) {
        if (e.data && e.data.size > 0) chunks.push(e.data);
      };
      recorder.onerror = function () {
        cleanup();
        setAlatStatus('Error perekaman video.', true);
      };

      var frameIdx = 0;
      var finished = false;

      function cleanup() {
        if (canvas.parentNode) canvas.parentNode.removeChild(canvas);
        if (sp) sp.classList.remove('active');
        if (btn) btn.disabled = false;
      }

      recorder.onstop = function () {
        cleanup();
        if (chunks.length === 0) {
          setAlatStatus('Export gagal: tidak ada data.', true);
          return;
        }
        var blob = new Blob(chunks, { type: mimeType });
        var url = URL.createObjectURL(blob);
        var a = document.createElement('a');
        a.href = url;
        a.download = 'timeline-animation.webm';
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        setTimeout(function () { URL.revokeObjectURL(url); }, 5000);
        showAlatToast('Export selesai: timeline-animation.webm (' + (blob.size / 1048576).toFixed(1) + ' MB).', 'success');
      };

      recorder.start();

      var frameInterval = 1000 / EXPORT_FPS;
      var lastTime = 0;

      function tick(timestamp) {
        if (finished) return;

        if (frameIdx >= totalFrames) {
          finished = true;
          setTimeout(function () {
            if (recorder.state === 'recording') recorder.stop();
          }, 500);
          return;
        }

        if (timestamp - lastTime < frameInterval - 4) {
          requestAnimationFrame(tick);
          return;
        }
        lastTime = timestamp;

        var pos = (frameIdx / totalFrames) * len;
        var coords = track.coords;
        var hi = Math.max(0, Math.min(Math.floor(pos), len - 1));
        var hfrac = pos - hi;
        var ha = coords[hi];
        var hb = coords[Math.min(hi + 1, len)];
        var headCenter = [ha[0] + (hb[0] - ha[0]) * hfrac, ha[1] + (hb[1] - ha[1]) * hfrac];
        gpxAnimDrawFrame(ctx, EXPORT_W, EXPORT_H, headCenter, drawZoom, track, pos, len);
        if (vTrack.requestFrame) vTrack.requestFrame();

        frameIdx++;
        if (frameIdx % 30 === 0) {
          setAlatStatus('Export… ' + Math.round(frameIdx / totalFrames * 100) + '% (' + frameIdx + '/' + totalFrames + ')');
        }
        requestAnimationFrame(tick);
      }

      requestAnimationFrame(tick);
    });
  }

  /* ── Dropzone init ── */
  (function initDropzones() {
    var DROPZONES = [
      { inputId: 'shpFileInput',    filenameId: null },
      { inputId: 'geojsonFileInput', filenameId: null },
      { inputId: 'gpxFileInput',    filenameId: null },
      { inputId: 'timelineFileInput', filenameId: null },
      { inputId: 'kmzFileInput',    filenameId: null }
    ];

    function updateFilename(input) {
      var label = input.closest('.geotools-dropzone');
      if (!label) return;
      var nameEl = label.querySelector('.geotools-dropzone-filename');
      if (!nameEl) return;
      if (input.files && input.files.length > 0) {
        var names = Array.from(input.files).map(function(f) { return f.name; });
        nameEl.textContent = names.join(', ');
        nameEl.classList.add('has-file');
      } else {
        nameEl.textContent = 'Tidak ada file yang dipilih';
        nameEl.classList.remove('has-file');
      }
    }

    DROPZONES.forEach(function(dz) {
      var input = document.getElementById(dz.inputId);
      if (!input) return;
      var label = input.closest('.geotools-dropzone');
      if (!label) return;

      input.addEventListener('change', function() { updateFilename(input); });

      label.addEventListener('dragover', function(e) {
        e.preventDefault();
        label.classList.add('dragover');
      });
      label.addEventListener('dragleave', function() {
        label.classList.remove('dragover');
      });
      label.addEventListener('drop', function(e) {
        e.preventDefault();
        label.classList.remove('dragover');
        if (e.dataTransfer.files.length > 0) {
          input.files = e.dataTransfer.files;
          updateFilename(input);
        }
      });
    });
  })();
