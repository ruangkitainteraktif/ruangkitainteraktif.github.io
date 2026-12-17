(function () {
  'use strict';

  var PANEL_ID = 'geotoolsTabGeoFarm';
  var ANALYSIS_ID = 'geofarm-analysis-card';
  var WEATHER_CARD_IDS = ['weather-card-sekarang', 'weather-card-grafik-suhu', 'weather-card-prakiraan'];
  var STORAGE_KEY = 'ruangkitainteraktif.geotools.pinned-cards.v1';
  var MAX_PINS = 5;
  var panel;
  var pinnedIds = [];
  var activeCard = null;

  function getCardTitle(card) {
    var summary = card.querySelector(':scope > summary.gt-card-head');
    if (!summary) return 'Kartu GeoTools';
    var labelId = card.getAttribute('aria-labelledby');
    var label = labelId && document.getElementById(labelId);
    var title = label ? label.textContent : summary.querySelector('b')?.textContent;
    return (title || summary.textContent || 'Kartu GeoTools').trim().replace(/\s+/g, ' ');
  }

  function getCards() {
    if (!panel) return [];
    return Array.from(panel.querySelectorAll('details > summary.gt-card-head'))
      .map(function (summary) { return summary.parentElement; })
      .filter(function (card) { return card && card.tagName === 'DETAILS'; });
  }

  function assignCardIds(cards) {
    var used = new Set(cards.filter(function (card) { return !!card.id; }).map(function (card) { return card.id; }));
    cards.forEach(function (card, index) {
      if (card.id) return;
      var slug = getCardTitle(card).toLowerCase()
        .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'card';
      var base = 'geotools-card-' + slug;
      var id = base;
      var suffix = 2;
      while (used.has(id) || document.getElementById(id)) id = base + '-' + suffix++;
      card.id = id;
      used.add(id);
    });
  }

  function loadPins(cards) {
    var available = new Set(cards.map(function (card) { return card.id; }));
    var saved = [];
    try {
      var parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
      if (Array.isArray(parsed)) saved = parsed;
    } catch (err) {}
    pinnedIds = saved.filter(function (id, index) {
      return available.has(id) && saved.indexOf(id) === index && id !== ANALYSIS_ID;
    });
    pinnedIds.unshift(ANALYSIS_ID);
    pinnedIds = pinnedIds.slice(0, MAX_PINS);
    savePins();
  }

  function savePins() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(pinnedIds)); } catch (err) {}
  }

  function setStatus(message) {
    var status = panel && panel.querySelector('.gt-pinned-status');
    if (status) status.textContent = message;
  }

  function refreshBar(cards) {
    var bar = panel.querySelector('.gt-pinned-bar');
    var list = bar.querySelector('.gt-pinned-list');
    var count = bar.querySelector('.gt-pinned-count');
    var byId = new Map(cards.map(function (card) { return [card.id, card]; }));
    list.replaceChildren();

    pinnedIds.forEach(function (id) {
      var card = byId.get(id);
      if (!card) return;
      var button = document.createElement('button');
      button.type = 'button';
      button.className = 'gt-pinned-link';
      button.textContent = getCardTitle(card);
      button.title = 'Buka ' + getCardTitle(card);
      button.addEventListener('click', function () {
        var hiddenSubtab = card.closest('.gempa-subtab-panel');
        if (hiddenSubtab) {
          hiddenSubtab.style.removeProperty('display');
          if (typeof window.openGempaSubtabById === 'function') {
            window.openGempaSubtabById(hiddenSubtab.id);
          }
        }
        var ancestor = card.parentElement.closest('details');
        while (ancestor && panel.contains(ancestor)) {
          ancestor.open = true;
          ancestor = ancestor.parentElement.closest('details');
        }
        card.open = true;
        card.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
      list.appendChild(button);
    });

    count.textContent = pinnedIds.length + '/' + MAX_PINS;
    bar.querySelector('.gt-pinned-help').textContent = 'Analisis otomatis \u00b7 ' + (MAX_PINS - pinnedIds.length) + ' slot pilihan';
    bar.hidden = false;
  }

  function updatePinButton(card, button) {
    var pinned = pinnedIds.indexOf(card.id) !== -1;
    button.classList.toggle('is-pinned', pinned);
    button.setAttribute('aria-pressed', String(pinned));
    button.setAttribute('aria-label', card.id === ANALYSIS_ID
      ? 'GeoFarm Analisis otomatis jadi favorit'
      : (pinned ? 'Hapus ' + getCardTitle(card) + ' dari Favorit' : 'Tambah ' + getCardTitle(card) + ' ke Favorit'));
    button.title = card.id === ANALYSIS_ID
      ? 'Favorit otomatis'
      : (pinned ? 'Hapus dari Favorit' : 'Tambah ke Favorit');
    button.disabled = card.id === ANALYSIS_ID;
  }

  function addPinButtons(cards) {
    cards.forEach(function (card) {
      if (card.dataset.pinControlReady === 'true') return;
      var summary = card.querySelector(':scope > summary.gt-card-head');
      if (!summary) return;

      card.classList.add('gt-pinnable-card');
      var button = document.createElement('button');
      button.type = 'button';
      button.className = 'gt-card-pin';
      button.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M16 3l5 5-4 1-4 4 1 4-2 2-3-5-5 5-1-1 5-5-5-3 2-2 4 1 4-4z"/></svg>';
      button.addEventListener('click', function (event) {
        event.preventDefault();
        event.stopPropagation();
        if (card.id === ANALYSIS_ID) return;

        var index = pinnedIds.indexOf(card.id);
        if (index !== -1) {
          pinnedIds.splice(index, 1);
          setStatus('Dihapus dari Favorit: ' + getCardTitle(card) + '.');
        } else if (pinnedIds.length >= MAX_PINS) {
          setStatus('Favorit penuh (5). Hapus satu untuk memilih kartu lain.');
          return;
        } else {
          pinnedIds.push(card.id);
          setStatus('Ditambahkan ke Favorit: ' + getCardTitle(card) + '.');
        }
        savePins();
        refreshBar(cards);
        cards.forEach(function (item) {
          var pin = item.querySelector(':scope > summary.gt-card-head .gt-card-pin');
          if (pin) updatePinButton(item, pin);
        });
      });
      summary.appendChild(button);
      card.dataset.pinControlReady = 'true';
    });
  }

  function getCardCategory(card) {
    var current = card;
    while (current && current !== panel) {
      var sibling = current.previousElementSibling;
      while (sibling) {
        if (sibling.classList && sibling.classList.contains('gt-card-category')) return sibling;
        sibling = sibling.previousElementSibling;
      }
      current = current.parentElement;
    }
    return null;
  }

  function restoreCards(cards) {
    activeCard = null;
    Array.from(new Set(cards.concat(getCards()))).forEach(function (card) { card.hidden = false; });
    var weatherHost = panel.querySelector('#weather-extra-host');
    if (weatherHost) weatherHost.hidden = false;
    panel.querySelectorAll('.gt-card-category').forEach(function (category) { category.hidden = false; });
  }

  function focusCard(cards, card) {
    activeCard = card;
    var allCards = Array.from(new Set(cards.concat(getCards())));
    var isWeatherFocus = WEATHER_CARD_IDS.indexOf(card.id) !== -1;
    allCards.forEach(function (item) {
      if (item !== card && item.open) item.open = false;
      var keepVisible = isWeatherFocus
        ? WEATHER_CARD_IDS.indexOf(item.id) !== -1 || item === card || item.contains(card)
        : item === card || item.contains(card);
      item.hidden = !keepVisible;
    });
    var weatherHost = panel.querySelector('#weather-extra-host');
    if (weatherHost) weatherHost.hidden = !isWeatherFocus;
    var activeCategory = getCardCategory(card);
    panel.querySelectorAll('.gt-card-category').forEach(function (category) {
      category.hidden = !!activeCategory && category !== activeCategory;
    });
  }

  function enableCardFocus(cards) {
    cards.forEach(function (card) {
      card.addEventListener('toggle', function () {
        if (card.open) {
          focusCard(cards, card);
        } else if (activeCard === card || (activeCard && card.contains(activeCard))) {
          if (activeCard && card !== activeCard) activeCard.open = false;
          restoreCards(cards);
        }
      });
    });
    panel.addEventListener('click', function (event) {
      var summary = event.target.closest && event.target.closest('summary.gt-card-head');
      if (!summary || !panel.contains(summary)) return;
      var card = summary.parentElement;
      window.setTimeout(function () {
        var currentCards = getCards();
        if (card.open) {
          focusCard(currentCards, card);
        } else if (activeCard === card) {
          restoreCards(currentCards);
        }
      }, 0);
    });
    var initiallyOpen = cards.find(function (card) { return card.open; });
    if (initiallyOpen) focusCard(cards, initiallyOpen);
  }

  function initialize() {
    panel = document.getElementById(PANEL_ID);
    var analysis = panel && panel.querySelector('.geofarm-card[aria-labelledby="geofarmCardTitle"]');
    if (!panel || !analysis) return;

    analysis.id = ANALYSIS_ID;
    var bar = document.createElement('section');
    bar.className = 'gt-pinned-bar';
    bar.setAttribute('aria-label', 'Kartu favorit');
    bar.innerHTML = '<div class="gt-pinned-heading"><strong>Favorit</strong><span class="gt-pinned-count"></span></div><p class="gt-pinned-help"></p><div class="gt-pinned-list"></div><p class="gt-pinned-status" role="status" aria-live="polite"></p>';
    panel.insertBefore(bar, panel.firstChild);

    var cards = getCards();
    assignCardIds(cards);
    loadPins(cards);
    addPinButtons(cards);
    refreshBar(cards);
    enableCardFocus(cards);
    cards.forEach(function (card) {
      var button = card.querySelector(':scope > summary.gt-card-head .gt-card-pin');
      if (button) updatePinButton(card, button);
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initialize, { once: true });
  } else {
    initialize();
  }
})();
