/* Balai Penyuluhan Pertanian Indonesia — Kementan FeatureServer. */
(function () {
  'use strict';

  var URL = 'https://geoportal.pertanian.go.id/arcgis/rest/services/Hosted/BPP_Ind/FeatureServer/0';
  var layer = null;

  function esc(value) {
    return String(value == null || value === '' ? '-' : value).replace(/[&<>"']/g, function (character) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character];
    });
  }

  function popup(properties) {
    var p = properties || {};
    var rows = [
      ['Pulau', p.pulau], ['Provinsi', p.provinsi], ['Kabupaten', p.kabupaten],
      ['Kecamatan', p.kecamatan], ['Alamat', p.alamat], ['Penyuluh PNS', p.penyuluh_p],
      ['THL-TBPP', p.thl_tbpp], ['Poktan', p.poktan], ['Gapoktan', p.gapoktan]
    ];
    var fields = rows.map(function (row) {
      return '<div class="agol-popup-field"><span class="agol-popup-field-label">' + esc(row[0])
        + '</span><span class="agol-popup-field-value">' + esc(row[1]) + '</span></div>';
    }).join('');
    return '<div class="agol-popup">'
      + '<div class="agol-popup-header agol-geo-kawasan">'
      + '<div class="agol-popup-badge"><span class="agol-popup-badge-dot" style="background:#86efac;"></span>BPP Indonesia</div>'
      + '<div class="agol-popup-title">Balai Penyuluhan Pertanian</div></div>'
      + '<div class="agol-popup-body"><div class="agol-popup-fields">' + fields + '</div></div>'
      + '<div class="agol-popup-footer"><span>Sumber: Kementerian Pertanian</span></div></div>';
  }

  window.toggleBppIndonesiaLayer = function (visible) {
    if (!visible) {
      if (layer && map.hasLayer(layer)) map.removeLayer(layer);
      return;
    }
    if (layer) {
      if (!map.hasLayer(layer)) layer.addTo(map);
      return;
    }
    if (!L.esri.Cluster || typeof L.esri.Cluster.featureLayer !== 'function') {
      console.error('Esri Leaflet Cluster belum tersedia untuk layer BPP Indonesia.');
      return;
    }
    layer = L.esri.Cluster.featureLayer({
      url: URL,
      where: '1=1',
      outFields: ['*'],
      maxClusterRadius: 45,
      spiderfyOnMaxZoom: true,
      showCoverageOnHover: false,
      zoomToBoundsOnClick: true,
      pointToLayer: function (feature, latlng) {
        return L.circleMarker(latlng, {
          radius: 5,
          color: '#fff',
          weight: 1.5,
          fillColor: '#2a8c00',
          fillOpacity: 0.9
        });
      },
      onEachFeature: function (feature, featureLayer) {
        featureLayer.bindPopup(popup(feature && feature.properties), { maxWidth: 300 });
      }
    }).addTo(map);
    window.bppIndonesiaLayerObj = layer;
  };

  window.getBppIndonesiaLayer = function () { return layer; };
})();
