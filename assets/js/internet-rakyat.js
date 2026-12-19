(() => {
  'use strict';

  const DATA_DIR = 'assets/data/internet-rakyat/';
  const PAGE_SIZE = 100;
  const card = document.getElementById('internetRakyatCard');
  const status = document.getElementById('irStatus');
  const retryButton = document.getElementById('irRetry');
  const tableBody = document.getElementById('irTableBody');
  const searchInput = document.getElementById('irSearch');
  const mapToggle = document.getElementById('irMapToggle');
  const detail = document.getElementById('irDetail');
  const prevButton = document.getElementById('irPrev');
  const nextButton = document.getElementById('irNext');
  const pageLabel = document.getElementById('irPage');
  if (!card || !status || !tableBody || !window.map || !window.L) return;

  const map = window.map;
  const L = window.L;
  const allLayer = L.layerGroup();
  const selectedLayer = L.layerGroup();
  let sites = [];
  let polygons = [];
  let rows = [];
  let manifest = null;
  let polygonRows = [];
  let pageRows = [];
  const siteChunks = new Map();
  const siteChunkPromises = new Map();
  const geometryChunkPromises = new Map();
  let allSiteRowsPromise = null;
  let renderToken = 0;
  let loaded = false;
  let loading = null;
  let page = 0;
  let selectedKey = null;

  const NAME_KEYS = ['name', 'nama', 'site_name', 'siteName', 'location', 'lokasi', 'title', 'label', 'area_name', 'polygon_name', 'nama_area'];
  const REGION_KEYS = ['province', 'provinsi', 'province_name', 'kabupaten', 'kabupaten_kota', 'city', 'city_name', 'district', 'region', 'wilayah', 'area'];
  const ID_KEYS = ['id', 'site_id', 'siteid', 'site_code', 'sitecode', 'code', 'kode', 'polygon_id', 'polygonid', 'area_id', 'areaid'];

  function normalize(value) {
    return String(value == null ? '' : value).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('id').trim();
  }

  function safeText(value) {
    if (value == null || value === '') return '—';
    if (typeof value === 'object') return JSON.stringify(value);
    return String(value);
  }

  function firstValue(properties, keys) {
    if (!properties || typeof properties !== 'object') return '';
    const byNormalizedKey = new Map(Object.entries(properties).map(([key, value]) => [normalize(key).replace(/[\s_-]/g, ''), value]));
    for (const key of keys) {
      const value = byNormalizedKey.get(normalize(key).replace(/[\s_-]/g, ''));
      if (value != null && String(value).trim()) return value;
    }
    return '';
  }

  function itemList(payload, preferredKeys) {
    if (Array.isArray(payload)) return payload;
    if (!payload || typeof payload !== 'object') return [];
    if (Array.isArray(payload.features)) return payload.features;
    for (const key of preferredKeys.concat(['data', 'results', 'items', 'records', 'features'])) {
      if (Array.isArray(payload[key])) return payload[key];
      if (payload[key] && typeof payload[key] === 'object') {
        if (Array.isArray(payload[key].features)) return payload[key].features;
        const nestedValues = Object.values(payload[key]);
        if (nestedValues.length && nestedValues.every(value => value && typeof value === 'object')) return nestedValues;
      }
    }
    const values = Object.values(payload);
    return values.length && values.every(value => value && typeof value === 'object') ? values : [payload];
  }

  function propertiesOf(item) {
    if (!item || typeof item !== 'object') return {};
    const properties = item.type === 'Feature' && item.properties && typeof item.properties === 'object'
      ? item.properties
      : item.properties && typeof item.properties === 'object' ? item.properties : item;
    const clean = {};
    Object.entries(properties).forEach(([key, value]) => {
      if (key !== 'geometry' && key !== 'coordinates' && key !== 'type') clean[key] = value;
    });
    return clean;
  }

  function geometryFromCoordinates(coordinates) {
    if (!Array.isArray(coordinates) || !coordinates.length) return null;
    const first = coordinates[0];
    if (Array.isArray(first) && typeof first[0] === 'number') return { type: 'Polygon', coordinates: [coordinates] };
    if (Array.isArray(first) && Array.isArray(first[0]) && typeof first[0][0] === 'number') return { type: 'Polygon', coordinates };
    if (Array.isArray(first) && Array.isArray(first[0]) && Array.isArray(first[0][0]) && typeof first[0][0][0] === 'number') return { type: 'MultiPolygon', coordinates };
    return null;
  }

  function polygonGeometry(item) {
    if (!item || typeof item !== 'object') return null;
    if (item.type === 'Feature' && item.geometry && item.geometry.type) return item.geometry;
    if (item.geometry && item.geometry.type && item.geometry.coordinates) return item.geometry;
    if ((item.type === 'Polygon' || item.type === 'MultiPolygon') && item.coordinates) return item;
    for (const key of ['coordinates', 'polygon', 'boundary', 'rings', 'paths', 'geometry_json']) {
      let value = item[key];
      if (typeof value === 'string') {
        try { value = JSON.parse(value); } catch (error) { continue; }
      }
      if (value && value.type === 'Feature' && value.geometry) return value.geometry;
      if (value && typeof value === 'object' && value.type && value.coordinates) return value;
      const geometry = geometryFromCoordinates(value);
      if (geometry) return geometry;
    }
    return null;
  }

  function sitePoint(item) {
    const props = propertiesOf(item);
    const rawLat = firstValue(props, ['lat', 'latitude', 'y', 'site_lat', 'siteLatitude']);
    const rawLng = firstValue(props, ['lng', 'lon', 'long', 'longitude', 'x', 'site_lng', 'site_lon', 'siteLongitude']);
    const lat = Number(rawLat);
    const lng = Number(rawLng);
    if (String(rawLat).trim() && String(rawLng).trim() && Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180) return [lat, lng];
    const geometry = item && item.geometry;
    const coords = geometry && geometry.coordinates || (item && item.coordinates);
    if (geometry && geometry.type === 'Point' && Array.isArray(coords)) {
      const pair = coords;
      if (Number.isFinite(Number(pair[0])) && Number.isFinite(Number(pair[1]))) return [Number(pair[1]), Number(pair[0])];
    }
    if (Array.isArray(coords) && coords.length >= 2 && Number.isFinite(Number(coords[0])) && Number.isFinite(Number(coords[1]))) {
      return [Number(coords[1]), Number(coords[0])];
    }
    if (coords && typeof coords === 'object' && !Array.isArray(coords)) {
      const coordinateLat = Number(coords.lat ?? coords.latitude);
      const coordinateLng = Number(coords.lng ?? coords.lon ?? coords.longitude);
      if (Number.isFinite(coordinateLat) && Number.isFinite(coordinateLng) && Math.abs(coordinateLat) <= 90 && Math.abs(coordinateLng) <= 180) return [coordinateLat, coordinateLng];
    }
    return null;
  }

  function makeFeature(item, index, kind) {
    const properties = propertiesOf(item);
    if (kind === 'polygon') {
      const geometry = polygonGeometry(item);
      return geometry ? { type: 'Feature', id: item.id == null ? index : item.id, geometry, properties } : null;
    }
    const point = sitePoint(item);
    return point ? { type: 'Feature', id: item.id == null ? index : item.id, geometry: { type: 'Point', coordinates: [point[1], point[0]] }, properties } : null;
  }

  function polygonItems(payload) {
    return itemList(payload, ['polygons', 'areas', 'coverage', 'coverage_areas']).map((item, index) => makeFeature(item, index, 'polygon')).filter(Boolean);
  }

  function siteItems(payload) {
    return itemList(payload, ['sites', 'locations', 'stations', 'towers']).map((item, index) => makeFeature(item, index, 'site')).filter(Boolean);
  }

  function featureName(feature, fallback) {
    return String(firstValue(feature.properties, NAME_KEYS) || fallback);
  }

  function featureRegion(feature) {
    return String(firstValue(feature.properties, REGION_KEYS) || 'Wilayah tidak dicantumkan');
  }

  function featureTokens(feature) {
    return new Set(ID_KEYS.map(key => normalize(firstValue(feature.properties, [key]))).filter(Boolean));
  }

  function pointInRing(point, ring) {
    let inside = false;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const xi = Number(ring[i][0]), yi = Number(ring[i][1]);
      const xj = Number(ring[j][0]), yj = Number(ring[j][1]);
      const crosses = ((yi > point[1]) !== (yj > point[1])) && (point[0] < (xj - xi) * (point[1] - yi) / ((yj - yi) || 1e-15) + xi);
      if (crosses) inside = !inside;
    }
    return inside;
  }

  function pointInGeometry(point, geometry) {
    if (!geometry || !geometry.coordinates) return false;
    const polygonsToCheck = geometry.type === 'Polygon' ? [geometry.coordinates]
      : geometry.type === 'MultiPolygon' ? geometry.coordinates : [];
    return polygonsToCheck.some(polygon => polygon.length && pointInRing([point[1], point[0]], polygon[0]) && !polygon.slice(1).some(hole => pointInRing([point[1], point[0]], hole)));
  }

  function createRecord(feature, type, index) {
    const name = featureName(feature, type === 'polygon' ? `Area cakupan ${index + 1}` : `Situs ${index + 1}`);
    const region = featureRegion(feature);
    return {
      key: `${type}-${index}`, type, feature, index,
      sites: type === 'site' ? [feature] : [],
      name, region,
      searchable: normalize(`${name} ${region} ${JSON.stringify(feature.properties)}`)
    };
  }

  function loadLocalScript(url, isReady) {
    if (isReady()) return Promise.resolve();
    return new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = url;
      script.async = true;
      script.onload = () => isReady()
        ? resolve()
        : reject(new Error(`Berkas ${url} tidak berisi data yang dikenali.`));
      script.onerror = () => { script.remove(); reject(new Error(`Tidak dapat membaca berkas lokal ${url}.`)); };
      document.head.appendChild(script);
    });
  }

  function loadSiteChunk(chunkIndex) {
    if (siteChunks.has(chunkIndex)) return Promise.resolve(siteChunks.get(chunkIndex));
    if (siteChunkPromises.has(chunkIndex)) return siteChunkPromises.get(chunkIndex);
    const url = `${DATA_DIR}sites-${String(chunkIndex).padStart(2, '0')}.js`;
    const promise = loadLocalScript(url, () => !!(window.__IRA_DATA__ && window.__IRA_DATA__.sites && window.__IRA_DATA__.sites[chunkIndex]))
      .then(() => {
        const source = window.__IRA_DATA__.sites[chunkIndex] || [];
        const start = chunkIndex * manifest.sitePageSize;
        const records = source.map((item, offset) => {
          const feature = makeFeature(item, start + offset, 'site');
          return feature ? createRecord(feature, 'site', start + offset) : null;
        }).filter(Boolean);
        siteChunks.set(chunkIndex, records);
        return records;
      }).catch(error => { siteChunkPromises.delete(chunkIndex); throw error; });
    siteChunkPromises.set(chunkIndex, promise);
    return promise;
  }

  async function ensureSites(start, end) {
    if (end <= start) return [];
    const first = Math.floor(start / manifest.sitePageSize);
    const last = Math.floor((end - 1) / manifest.sitePageSize);
    const chunks = await Promise.all(Array.from({ length: last - first + 1 }, (_, offset) => loadSiteChunk(first + offset)));
    return chunks.flat().filter(record => record.index >= start && record.index < end);
  }

  function ensurePolygonGeometries(indices) {
    const chunks = [...new Set(indices.map(index => Math.floor(index / manifest.geometryPageSize)))];
    return Promise.all(chunks.map(chunkIndex => {
      if (window.__IRA_DATA__ && window.__IRA_DATA__.geometries && window.__IRA_DATA__.geometries[chunkIndex]) return Promise.resolve();
      if (!geometryChunkPromises.has(chunkIndex)) {
        const url = `${DATA_DIR}geometry-${String(chunkIndex).padStart(2, '0')}.js`;
        const promise = loadLocalScript(url, () => !!(window.__IRA_DATA__ && window.__IRA_DATA__.geometries && window.__IRA_DATA__.geometries[chunkIndex]))
          .catch(error => { geometryChunkPromises.delete(chunkIndex); throw error; });
        geometryChunkPromises.set(chunkIndex, promise);
      }
      return geometryChunkPromises.get(chunkIndex);
    })).then(() => {
      const data = window.__IRA_DATA__.geometries || {};
      indices.forEach(index => {
        const chunkIndex = Math.floor(index / manifest.geometryPageSize);
        const chunk = data[chunkIndex] || [];
        const match = chunk.find(item => item.index === index);
        if (match && polygons[index]) polygons[index].geometry = match.geometry;
      });
    });
  }

  function ensureAllSites() {
    if (allSiteRowsPromise) return allSiteRowsPromise;
    setStatus('Memuat indeks situs untuk pencarian lengkap…', false);
    allSiteRowsPromise = ensureSites(0, manifest.siteCount).then(siteRows => {
      sites = siteRows.map(record => record.feature);
      rows = polygonRows.concat(siteRows);
      return rows;
    }).catch(error => { allSiteRowsPromise = null; throw error; });
    return allSiteRowsPromise;
  }

  function setStatus(message, isError) {
    status.textContent = message;
    status.classList.toggle('is-error', !!isError);
  }

  function makeGeoJsonLayer(features, style) {
    return L.geoJSON({ type: 'FeatureCollection', features }, { style, pointToLayer: (feature, latlng) => L.circleMarker(latlng, {
      radius: 5, color: '#f8fcfb', weight: 1.5, fillColor: '#087e79', fillOpacity: .92
    }) });
  }

  function setMapLayerVisible(visible) {
    if (visible) {
      if (!map.hasLayer(allLayer)) allLayer.addTo(map);
    } else if (map.hasLayer(allLayer)) map.removeLayer(allLayer);
  }

  async function initializeMapLayers() {
    allLayer.clearLayers();
    if (mapToggle.checked) {
      const polygonIndices = pageRows.filter(record => record.type === 'polygon').map(record => record.index);
      if (polygonIndices.length) await ensurePolygonGeometries(polygonIndices);
    }
    const pagePolygons = pageRows.filter(record => record.type === 'polygon' && record.feature.geometry);
    const pageSites = pageRows.filter(record => record.type === 'site').map(record => record.feature);
    if (pagePolygons.length) allLayer.addLayer(makeGeoJsonLayer(pagePolygons.map(record => record.feature), {
      color: '#087e79', weight: 1.4, opacity: .8, fillColor: '#25b5a3', fillOpacity: .13
    }));
    if (pageSites.length) allLayer.addLayer(makeGeoJsonLayer(pageSites, {}));
    setMapLayerVisible(mapToggle.checked);
  }

  function escapeHtml(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
  }

  function popupText(record) {
    const siteNames = record.sites.map((site, index) => escapeHtml(featureName(site, `Situs ${index + 1}`))).slice(0, 12);
    return `<strong>${escapeHtml(record.name)}</strong><br>${escapeHtml(record.region)}${siteNames.length ? `<br><small>Situs: ${siteNames.join(', ')}</small>` : ''}`;
  }

  function showDetail(record) {
    detail.hidden = false;
    detail.replaceChildren();
    const heading = document.createElement('div');
    heading.className = 'ir-detail-heading';
    const title = document.createElement('h4');
    title.textContent = record.name;
    const meta = document.createElement('span');
    meta.textContent = record.type === 'polygon' ? 'Area cakupan' : 'Lokasi situs';
    heading.append(title, meta);
    const region = document.createElement('p');
    region.textContent = record.region;
    const relation = document.createElement('p');
    relation.className = 'ir-detail-sites';
    const recordPoint = record.type === 'site' ? sitePoint(record.feature) : null;
    relation.textContent = recordPoint
      ? `Koordinat: ${recordPoint[0].toFixed(6)}, ${recordPoint[1].toFixed(6)}`
      : record.type === 'polygon' && firstValue(record.feature.properties, NAME_KEYS)
        ? `Situs cakupan: ${firstValue(record.feature.properties, NAME_KEYS)}`
        : record.sites.length
        ? `Situs terkait: ${record.sites.map((site, index) => featureName(site, `Situs ${index + 1}`)).join(', ')}`
        : 'Tidak ditemukan situs terkait dalam berkas lokasi.';
    const table = document.createElement('table');
    table.className = 'ir-attributes';
    const tbody = document.createElement('tbody');
    Object.entries(record.feature.properties).forEach(([key, value]) => {
      if (value == null || value === '') return;
      const row = document.createElement('tr');
      const label = document.createElement('th');
      label.scope = 'row';
      label.textContent = key.replace(/[_-]/g, ' ');
      const cell = document.createElement('td');
      cell.textContent = safeText(value);
      row.append(label, cell);
      tbody.appendChild(row);
    });
    table.appendChild(tbody);
    detail.append(heading, region, relation, table);
    if (record.type === 'polygon' && record.sites.length) {
      const siteSection = document.createElement('div');
      siteSection.className = 'ir-detail-site-section';
      const siteHeading = document.createElement('h5');
      siteHeading.textContent = `Situs terkait (${record.sites.length})`;
      siteSection.appendChild(siteHeading);
      const siteList = document.createElement('ul');
      record.sites.slice(0, 12).forEach((site, index) => {
        const item = document.createElement('li');
        const siteTitle = document.createElement('strong');
        siteTitle.textContent = featureName(site, `Situs ${index + 1}`);
        const siteRegion = document.createElement('span');
        const point = sitePoint(site);
        siteRegion.textContent = `${featureRegion(site)}${point ? ` · ${point[0].toFixed(5)}, ${point[1].toFixed(5)}` : ''}`;
        item.append(siteTitle, siteRegion);
        siteList.appendChild(item);
      });
      siteSection.appendChild(siteList);
      if (record.sites.length > 12) {
        const more = document.createElement('small');
        more.textContent = `dan ${record.sites.length - 12} situs lainnya`;
        siteSection.appendChild(more);
      }
      detail.appendChild(siteSection);
    }
  }

  async function focusRecord(record) {
    selectedKey = record.key;
    tableBody.querySelectorAll('tr[data-ir-key]').forEach(row => row.classList.toggle('is-selected', row.dataset.irKey === selectedKey));
    selectedLayer.clearLayers();
    if (record.type === 'polygon') {
      setStatus('Memuat geometri area terpilih…', false);
      await ensurePolygonGeometries([record.index]);
      if (!record.feature.geometry) {
        setStatus('Geometri area ini tidak tersedia di berkas lokal.', true);
        return;
      }
      const layer = makeGeoJsonLayer([record.feature], {
        color: '#f5b942', weight: 4, opacity: 1, fillColor: '#f5b942', fillOpacity: .25
      });
      layer.bindPopup(popupText(record));
      selectedLayer.addLayer(layer).addTo(map);
      const bounds = layer.getBounds();
      if (bounds.isValid()) map.flyToBounds(bounds, { padding: [36, 36], maxZoom: 13, duration: .65 });
    } else {
      const point = sitePoint(record.feature);
      if (point) {
        const marker = L.circleMarker(point, { radius: 9, color: '#fff', weight: 3, fillColor: '#f59e0b', fillOpacity: 1 }).bindPopup(popupText(record));
        selectedLayer.addLayer(marker).addTo(map);
        map.flyTo(point, Math.max(map.getZoom(), 13), { duration: .65 });
      }
    }
    showDetail(record);
    if (mapToggle.checked) await initializeMapLayers();
  }

  function filteredRows() {
    const query = normalize(searchInput.value);
    return rows.filter(record => !query || record.searchable.includes(query));
  }

  function renderRows(visible, total, startIndex) {
    pageRows = visible;
    tableBody.replaceChildren();
    if (!visible.length) {
      const tr = document.createElement('tr');
      const td = document.createElement('td');
      td.colSpan = 4;
      td.className = 'ir-empty';
      td.textContent = 'Tidak ada hasil yang cocok dengan pilihan ini.';
      tr.appendChild(td);
      tableBody.appendChild(tr);
    }
    visible.forEach(record => {
      const tr = document.createElement('tr');
      tr.dataset.irKey = record.key;
      tr.classList.toggle('is-selected', record.key === selectedKey);
      const nameCell = document.createElement('td');
      const typeBadge = document.createElement('span');
      typeBadge.className = `ir-type-badge ir-type-badge--${record.type}`;
      typeBadge.textContent = record.type === 'polygon' ? 'Area' : 'Situs';
      const selectButton = document.createElement('button');
      selectButton.type = 'button';
      selectButton.className = 'ir-row-select';
      selectButton.dataset.irKey = record.key;
      selectButton.textContent = record.name;
      selectButton.title = 'Sorot pada peta';
      nameCell.append(typeBadge, selectButton);
      const regionCell = document.createElement('td');
      regionCell.textContent = record.region;
      const sitesCell = document.createElement('td');
      if (record.type === 'site') {
        const point = sitePoint(record.feature);
        sitesCell.textContent = point ? `${point[0].toFixed(5)}, ${point[1].toFixed(5)}` : 'Koordinat tidak tersedia';
      } else {
        sitesCell.textContent = firstValue(record.feature.properties, NAME_KEYS) || '—';
      }
      const countCell = document.createElement('td');
      countCell.textContent = `${Object.keys(record.feature.properties).length} atribut`;
      tr.append(nameCell, regionCell, sitesCell, countCell);
      tableBody.appendChild(tr);
    });
    pageLabel.textContent = total ? `${(startIndex + 1).toLocaleString('id-ID')}–${Math.min(startIndex + visible.length, total).toLocaleString('id-ID')} dari ${total.toLocaleString('id-ID')}` : '0 hasil';
    const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
    prevButton.disabled = page <= 0;
    nextButton.disabled = page >= pages - 1;
    if (mapToggle.checked) initializeMapLayers().catch(error => setStatus(`Layer halaman gagal dimuat: ${error.message}`, true));
    const mode = normalize(searchInput.value) ? 'Hasil pencarian' : 'Halaman';
    setStatus(`${mode} ${page + 1} memuat ${visible.length} baris. Layer peta mengikuti halaman aktif; pilih area untuk memuat geometri dan menyorotnya.`, false);
  }

  function populateCounts() {
    document.getElementById('irSiteCount').textContent = manifest.siteCount.toLocaleString('id-ID');
    document.getElementById('irPolygonCount').textContent = manifest.polygonCount.toLocaleString('id-ID');
    document.getElementById('irRegionCount').textContent = (manifest.regions || []).length.toLocaleString('id-ID');
  }

  async function renderTable() {
    if (!loaded) return;
    const token = ++renderToken;
    const queryActive = !!normalize(searchInput.value);
    let matched;
    let total;
    let startIndex;
    if (queryActive) {
      setStatus('Memuat halaman yang cocok dari indeks situs…', false);
      await ensureAllSites();
      if (token !== renderToken) return;
      matched = filteredRows();
      total = matched.length;
      const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
      page = Math.min(page, pages - 1);
      startIndex = page * PAGE_SIZE;
      renderRows(matched.slice(startIndex, startIndex + PAGE_SIZE), total, startIndex);
      return;
    }

    total = manifest.polygonCount + manifest.siteCount;
    const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
    page = Math.min(page, pages - 1);
    startIndex = page * PAGE_SIZE;
    const endIndex = Math.min(startIndex + PAGE_SIZE, total);
    const visible = [];
    if (startIndex < manifest.polygonCount) {
      visible.push(...polygonRows.slice(startIndex, Math.min(endIndex, manifest.polygonCount)));
    }
    if (endIndex > manifest.polygonCount) {
      const siteStart = Math.max(0, startIndex - manifest.polygonCount);
      const siteEnd = endIndex - manifest.polygonCount;
      setStatus('Memuat halaman situs…', false);
      visible.push(...await ensureSites(siteStart, siteEnd));
      if (token !== renderToken) return;
    }
    renderRows(visible, total, startIndex);
  }

  async function loadData() {
    if (loaded) return;
    if (loading) return loading;
    retryButton.hidden = true;
    setStatus('Memuat indeks data lokal…', false);
    loading = Promise.all([
      loadLocalScript(`${DATA_DIR}manifest.js`, () => !!window.__IRA_MANIFEST__),
      loadLocalScript(`${DATA_DIR}polygon-index.js`, () => !!window.__IRA_POLYGON_INDEX__)
    ]).then(() => {
      manifest = window.__IRA_MANIFEST__;
      polygons = window.__IRA_POLYGON_INDEX__.map((item, index) => ({
        type: 'Feature', id: item.id == null ? index : item.id, properties: item.properties || {}, geometry: null
      }));
      polygonRows = polygons.map((feature, index) => createRecord(feature, 'polygon', index));
      rows = polygonRows;
      loaded = true;
      populateCounts();
      return renderTable();
    }).catch(error => {
      setStatus(`Data lokal Internet Rakyat gagal dimuat: ${error.message}`, true);
      tableBody.innerHTML = '<tr><td colspan="4" class="ir-empty">Data belum tersedia. Periksa koneksi, lalu coba lagi.</td></tr>';
      retryButton.hidden = false;
      throw error;
    }).finally(() => { loading = null; });
    return loading;
  }

  card.addEventListener('toggle', () => {
    if (card.open) loadData().catch(() => {});
    else {
      setMapLayerVisible(false);
      selectedLayer.clearLayers();
      allLayer.clearLayers();
      selectedKey = null;
      mapToggle.checked = false;
      detail.hidden = true;
    }
  });
  retryButton.addEventListener('click', () => loadData().catch(() => {}));
  searchInput.addEventListener('input', () => { page = 0; if (loaded) renderTable().catch(error => setStatus(`Pencarian gagal: ${error.message}`, true)); });
  mapToggle.addEventListener('change', () => {
    if (mapToggle.checked) initializeMapLayers().catch(error => setStatus(`Layer halaman gagal dimuat: ${error.message}`, true));
    else { allLayer.clearLayers(); setMapLayerVisible(false); }
  });
  tableBody.addEventListener('click', event => {
    const button = event.target.closest('[data-ir-key]');
    if (!button) return;
    const record = pageRows.find(item => item.key === button.dataset.irKey) || rows.find(item => item.key === button.dataset.irKey);
    if (record) focusRecord(record).catch(error => setStatus(`Fitur gagal disorot: ${error.message}`, true));
  });
  prevButton.addEventListener('click', () => { if (page > 0) { page--; renderTable().catch(error => setStatus(`Halaman gagal dimuat: ${error.message}`, true)); } });
  nextButton.addEventListener('click', () => { page++; renderTable().catch(error => setStatus(`Halaman gagal dimuat: ${error.message}`, true)); });
})();
