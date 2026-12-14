(function () {
  'use strict';

  var SERVICE_URL = 'https://nowcasting.bmkg.go.id/arcgis/rest/services/production/nowcasting_publik_phase2/MapServer';
  var PREFIX = 'bmkg-nowcasting-';
  var layers = new Map();

  function getMap() {
    if (typeof map !== 'undefined' && map) return map;
    return window.map || null;
  }

  function layerId(key) {
    if (typeof key !== 'string' || key.indexOf(PREFIX) !== 0) return null;
    var id = Number(key.slice(PREFIX.length));
    return Number.isInteger(id) && id >= 0 && id <= 2 ? id : null;
  }

  window.toggleBmkgNowcastingLayer = function (key, visible) {
    var id = layerId(key);
    var currentMap = getMap();
    if (id === null || !currentMap || !window.L || !L.esri || !L.esri.dynamicMapLayer) return;

    var layer = layers.get(id);
    if (visible) {
      if (!layer) {
        layer = L.esri.dynamicMapLayer({
          url: SERVICE_URL,
          layers: [id],
          opacity: id === 2 ? 0.88 : 0.72,
          format: 'png32',
          transparent: true,
          attribution: 'BMKG Nowcasting'
        });
        layers.set(id, layer);
      }
      if (!currentMap.hasLayer(layer)) currentMap.addLayer(layer);
    } else if (layer && currentMap.hasLayer(layer)) {
      currentMap.removeLayer(layer);
    }
  };

  window.isBmkgNowcastingLayerActive = function (key) {
    var id = layerId(key);
    var currentMap = getMap();
    var layer = id === null ? null : layers.get(id);
    return !!(currentMap && layer && currentMap.hasLayer(layer));
  };
})();
