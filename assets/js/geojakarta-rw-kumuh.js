(function () {
  'use strict';
  const DATA_URL = 'assets/data/bps/rw-kumuh-dki.geojson';
  const SNAPSHOT_DATE = '24 Desember 2026';
  const COLORS = ['#b91c1c', '#ea580c', '#ca8a04', '#15803d', '#2563eb', '#7c3aed', '#0f766e'];
  let data = null;
  let layer = null;
  let categories = [];
  const $ = id => document.getElementById(id);
  const esc = value => String(value == null ? '—' : value).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  const prop = (feature, key) => feature.properties && feature.properties[key];
  function status(message, error) {
    const node = $('rwkumuh-status');
    node.textContent = message;
    node.classList.toggle('is-error', !!error);
    node.classList.toggle('is-busy', !error && /memuat|mengunduh/i.test(message));
  }
  function label(feature) {
    const p = feature.properties || {};
    return [p.nmdesa, p.nmkkec, p.nkab, p.rw].filter(Boolean).join(' · ') || feature.id || 'RW';
  }
  function popup(feature) {
    const p = feature.properties || {};
    const field = (name, value) => `<div class="agol-popup-field"><span class="agol-popup-field-label">${esc(name)}</span><span class="agol-popup-field-value">${esc(value)}</span></div>`;
    const mainFields = [
      ['Kota/kabupaten', p.nkab], ['Kecamatan', p.nmkkec], ['Kelurahan', p.nmdesa],
      ['RW', p.rw], ['Klasifikasi', p.klasifikasi], ['Total skor', p.total_skor]
    ].map(([name, value]) => field(name, value)).join('');
    const indicators = Array.from({ length: 11 }, (_, i) => field(`x${i + 1}`, p[`x${i + 1}`])).join('');
    return `<section class="agol-popup rwkumuh-agol-popup"><header class="agol-popup-header agol-geo-rw-kumuh"><div class="agol-popup-badge"><span class="agol-popup-badge-dot" aria-hidden="true"></span>BPS DKI</div><div class="agol-popup-title">${esc(label(feature))}</div><div class="agol-popup-subtitle">RW Kumuh DKI Jakarta</div></header><div class="agol-popup-body"><div class="agol-popup-fields">${mainFields}</div><details class="rwkumuh-indicators"><summary>11 indikator</summary><div class="agol-popup-fields">${indicators}</div></details></div><footer class="agol-popup-footer"><span>Sumber: BPS</span></footer></section>`;
  }
  function selectedFeatures() {
    const features = data.features || [];
    if ($('rwkumuh-show-all').checked) return features;
    const chosen = $('rwkumuh-village').value;
    const klass = $('rwkumuh-class').value;
    if (!chosen && !klass) return [];
    return features.filter((feature, index) =>
      (!klass || String(prop(feature, 'klasifikasi') || '') === klass) && (!chosen || String(index) === chosen)
    );
  }
  function render() {
    if (!data || !window.L || !window.map) return;
    const features = selectedFeatures();
    if (layer && window.map.hasLayer(layer)) window.map.removeLayer(layer);
    if (!features.length) {
      layer = null;
      $('rwkumuh-clear').disabled = true;
      $('rwkumuh-stats').innerHTML = `0 dari ${((data.features || []).length).toLocaleString('id-ID')} RW ditampilkan`;
      status('Tidak ada layer yang sedang ditampilkan.');
      return;
    }
    layer = L.geoJSON({ type: 'FeatureCollection', features }, {
      style: feature => {
        const index = Math.max(0, categories.indexOf(String(prop(feature, 'klasifikasi') || '')));
        const color = COLORS[index % COLORS.length];
        return { color, weight: 1.4, fillColor: color, fillOpacity: 0.42 };
      },
      onEachFeature: (feature, item) => item.bindPopup(popup(feature), { maxWidth: 320 }).bindTooltip(label(feature))
    }).addTo(window.map);
    const total = (data.features || []).length;
    const countByClass = features.reduce((acc, f) => { const k = String(prop(f, 'klasifikasi') || 'Tanpa klasifikasi'); acc[k] = (acc[k] || 0) + 1; return acc; }, {});
    const summary = Object.entries(countByClass).map(([k, n]) => `${esc(k)}: ${n.toLocaleString('id-ID')}`).join(' · ');
    $('rwkumuh-stats').innerHTML = `<strong>${features.length.toLocaleString('id-ID')}</strong> dari ${total.toLocaleString('id-ID')} RW ditampilkan${summary ? `<br><span>${summary}</span>` : ''}`;
    $('rwkumuh-clear').disabled = false;
    status('Salinan data BPS (' + SNAPSHOT_DATE + ') dimuat. Klik poligon untuk melihat skor dan indikator.');
  }
  async function load() {
    if (data) {
      $('rwkumuh-show-all').checked = true;
      $('rwkumuh-class').value = '';
      $('rwkumuh-village').value = '';
      render();
      return;
    }
    const button = $('rwkumuh-load');
    button.disabled = true;
    status('Memuat salinan lokal RW Kumuh…');
    try {
      const response = await fetch(DATA_URL, { headers: { Accept: 'application/geo+json, application/json' }, cache: 'no-cache' });
      let json = {};
      try { json = await response.json(); } catch (_) {}
      if (!response.ok) {
        const reason = json.detail || json.message || json.error || '';
        throw new Error(`HTTP ${response.status}${reason ? ': ' + reason : ''}`);
      }
      if (!Array.isArray(json.features)) throw new Error(json.message || json.error || 'Berkas lokal belum berisi GeoJSON RW Kumuh yang valid.');
      data = json;
      categories = Array.from(new Set(data.features.map(f => String(prop(f, 'klasifikasi') || '')).filter(Boolean))).sort((a, b) => a.localeCompare(b, 'id', { numeric: true }));
      const select = $('rwkumuh-class');
      categories.forEach(value => select.add(new Option(value, value)));
      const villageSelect = $('rwkumuh-village');
      const options = data.features.map((feature, index) => ({ feature, index, name: label(feature) }))
        .sort((a, b) => a.name.localeCompare(b.name, 'id', { numeric: true, sensitivity: 'base' }));
      villageSelect.replaceChildren(new Option('Semua RW', ''));
      options.forEach(item => villageSelect.add(new Option(item.name, String(item.index))));
      villageSelect.disabled = false;
      $('rwkumuh-show-all').checked = true;
      render();
      if (layer && layer.getBounds().isValid()) window.map.flyToBounds(layer.getBounds().pad(0.08), { maxZoom: 15, duration: 0.7 });
    } catch (error) {
      status('Data gagal dimuat: ' + error.message, true);
      $('rwkumuh-stats').textContent = 'Pastikan berkas assets/data/bps/rw-kumuh-dki.geojson tersedia dan buka halaman melalui server lokal (Go Live), bukan file://.';
    } finally { button.disabled = false; }
  }
  function init() {
    if (!$('rwkumuh-load')) return;
    $('rwkumuh-load').addEventListener('click', load);
    $('rwkumuh-show-all').addEventListener('change', () => {
      if ($('rwkumuh-show-all').checked) {
        $('rwkumuh-class').value = '';
        $('rwkumuh-village').value = '';
        load();
      } else if (data) render();
    });
    $('rwkumuh-class').addEventListener('change', () => {
      $('rwkumuh-show-all').checked = false;
      $('rwkumuh-village').value = '';
      render();
    });
    $('rwkumuh-village').addEventListener('change', () => {
      $('rwkumuh-show-all').checked = false;
      render();
      if (!data || !$('rwkumuh-village').value || !layer) return;
      const bounds = layer.getBounds();
      if (bounds.isValid()) window.map.flyToBounds(bounds.pad(0.12), { maxZoom: 16, duration: 0.6 });
    });
    $('rwkumuh-clear').addEventListener('click', () => {
      if (layer && window.map && window.map.hasLayer(layer)) window.map.removeLayer(layer);
      $( 'rwkumuh-show-all' ).checked = false;
      layer = null;
      $('rwkumuh-clear').disabled = true;
      $('rwkumuh-stats').textContent = data ? 'Layer dihapus dari peta. Data tetap tersimpan; tekan “Tampilkan data di peta” untuk menampilkan lagi.' : 'Data belum dimuat.';
      status(data ? 'Layer dihapus dari peta.' : 'Data belum dimuat.');
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true }); else init();
})();
