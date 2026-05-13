/**
 * Co-browsing client snippet (lightweight DOM mirror).
 * Loaded by widget when visitor accepts co-browse request.
 * Sends DOM mutations + scroll + mouse position via postMessage to the iframe,
 * which forwards over WebSocket to the agent console.
 */
(function () {
  if (window.__csCobrowse) return;
  var session = null;
  var mask = ['input[type=password]', 'input[name*=card]', 'input[name*=cvv]', '[data-private]'];

  function snapshot() {
    // Capture HTML, mask sensitive fields
    var html = document.documentElement.outerHTML;
    mask.forEach(function (sel) {
      var nodes = document.querySelectorAll(sel);
      nodes.forEach(function (n) {
        html = html.replace(n.outerHTML, '<input type="text" value="***" />');
      });
    });
    return { url: location.href, title: document.title, html: html, w: window.innerWidth, h: window.innerHeight };
  }

  function send(type, payload) {
    parent.postMessage({ cs: 1, type: 'cobrowse:' + type, payload: payload }, '*');
  }

  function start(sid) {
    session = sid;
    send('start', { sessionId: sid, snapshot: snapshot() });
    // periodic snapshot refresh
    var iv = setInterval(function () {
      if (!session) { clearInterval(iv); return; }
      send('refresh', snapshot());
    }, 1000);

    // Mouse + scroll
    document.addEventListener('mousemove', function (e) {
      if (!session) return;
      send('mouse', { x: e.clientX, y: e.clientY });
    });
    document.addEventListener('scroll', function () {
      if (!session) return;
      send('scroll', { x: window.scrollX, y: window.scrollY });
    });
  }

  function stop() {
    session = null;
    send('stop', {});
  }

  window.__csCobrowse = { start: start, stop: stop };
})();
