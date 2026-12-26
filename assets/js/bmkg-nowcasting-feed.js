(function () {
  'use strict';

  var FEED_URL = 'https://www.bmkg.go.id/alerts/nowcast/id';
  var PROXY_URL = 'https://kta-cors-proxy.ms-ruang-imajinasi.workers.dev/?url=';
  var REFRESH_MS = 5 * 60 * 1000;

  function text(node, name) {
    if (!node) return '';
    var children = node.getElementsByTagName('*');
    for (var i = 0; i < children.length; i += 1) {
      if (children[i].localName === name) return String(children[i].textContent || '').trim();
    }
    return '';
  }

  function escapeHtml(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, function (char) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char];
    });
  }

  function formatDate(value) {
    var date = new Date(value);
    if (!Number.isFinite(date.getTime())) return '';
    return new Intl.DateTimeFormat('id-ID', {
      day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit',
      hourCycle: 'h23', timeZone: 'Asia/Jakarta'
    }).format(date) + ' WIB';
  }

  function fetchText(url) {
    function request(target) {
      var controller = typeof AbortController === 'function' ? new AbortController() : null;
      var timer = controller ? window.setTimeout(function () { controller.abort(); }, 10000) : null;
      return fetch(target, { cache: 'no-cache', signal: controller ? controller.signal : undefined }).then(function (response) {
        if (!response.ok) throw new Error('HTTP ' + response.status);
        return response.text();
      }).finally(function () { if (timer) window.clearTimeout(timer); });
    }
    return request(url).catch(function () { return request(PROXY_URL + encodeURIComponent(url)); });
  }

  function loadFeed() {
    var host = document.getElementById('wofiNowcastingFeed');
    if (!host) return;
    fetchText(FEED_URL).then(function (source) {
      var doc = new DOMParser().parseFromString(source, 'application/xml');
      if (doc.querySelector('parsererror')) throw new Error('RSS BMKG tidak valid');
      var items = Array.prototype.slice.call(doc.getElementsByTagName('item')).map(function (item) {
        var url = text(item, 'link');
        var parsedDate = Date.parse(text(item, 'pubDate'));
        return {
          title: text(item, 'title'),
          summary: text(item, 'description'),
          date: Number.isFinite(parsedDate) ? parsedDate : 0,
          url: /^https:\/\/(www\.)?bmkg\.go\.id\/alerts\/nowcast\//i.test(url) ? url : ''
        };
      }).filter(function (item) { return item.title || item.summary; })
        .sort(function (a, b) { return b.date - a.date; }).slice(0, 6);

      if (!items.length) {
        host.innerHTML = '<p class="wofi-nowcasting-feed-status">Tidak ada peringatan dini aktif saat ini.</p>';
        return;
      }
      host.innerHTML = items.map(function (item) {
        var body = '<article class="wofi-nowcasting-news">'
          + '<div class="wofi-nowcasting-news-head"><strong>' + escapeHtml(item.title || 'Peringatan dini cuaca BMKG') + '</strong>'
          + (item.date ? '<time datetime="' + new Date(item.date).toISOString() + '">' + escapeHtml(formatDate(item.date)) + '</time>' : '') + '</div>'
          + (item.summary ? '<p>' + escapeHtml(item.summary.replace(/\s+/g, ' ')) + '</p>' : '');
        if (item.url) body += '<a href="' + escapeHtml(item.url) + '" target="_blank" rel="noopener noreferrer">Detail BMKG <span aria-hidden="true">↗</span></a>';
        return body + '</article>';
      }).join('');
    }).catch(function () {
      host.innerHTML = '<p class="wofi-nowcasting-feed-status">Feed peringatan BMKG belum dapat dimuat.</p>';
    });
  }

  function init() {
    if (!document.getElementById('wofiNowcastingFeed')) return;
    loadFeed();
    window.setInterval(loadFeed, REFRESH_MS);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
