/**
 * CS Widget embed loader.
 * Usage:
 *   <script async src="http://your-host/embed.js" data-org="your-slug"></script>
 *
 * This script creates a launcher button + lazily loads the iframe widget.
 * Public API exposed on window.CSWidget = { open, close, identify, track, on, off }.
 */
(function () {
  if (window.CSWidget) return;

  var script =
    document.currentScript ||
    (function () {
      var s = document.getElementsByTagName('script');
      return s[s.length - 1];
    })();

  var origin = new URL(script.src).origin;
  var orgSlug = script.getAttribute('data-org') || 'demo';
  var color = script.getAttribute('data-color') || '#2563eb';
  var position = script.getAttribute('data-position') || 'right';

  var iframe = null;
  var launcher = null;
  var isOpen = false;
  var visitor = loadVisitor();
  var unread = 0;
  var handlers = {};

  function loadVisitor() {
    try {
      var stored = JSON.parse(localStorage.getItem('cs_visitor') || '{}');
      if (stored.id) return stored;
    } catch (e) {}
    var fresh = {
      id: 'v_' + Math.random().toString(36).slice(2) + Date.now().toString(36),
      createdAt: Date.now(),
    };
    try { localStorage.setItem('cs_visitor', JSON.stringify(fresh)); } catch (e) {}
    return fresh;
  }

  function createLauncher() {
    var btn = document.createElement('button');
    btn.setAttribute('aria-label', '联系客服');
    btn.style.cssText = [
      'position:fixed',
      position === 'left' ? 'left:24px' : 'right:24px',
      'bottom:24px',
      'width:56px',
      'height:56px',
      'border-radius:9999px',
      'background:' + color,
      'border:none',
      'cursor:pointer',
      'box-shadow:0 10px 25px -5px rgba(0,0,0,0.2)',
      'display:flex',
      'align-items:center',
      'justify-content:center',
      'z-index:2147483646',
      'transition:transform 200ms ease',
    ].join(';');
    btn.innerHTML =
      '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2">' +
      '<path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/>' +
      '</svg>';

    var badge = document.createElement('span');
    badge.id = 'cs-unread';
    badge.style.cssText = [
      'position:absolute',
      'top:-4px',
      'right:-4px',
      'min-width:18px',
      'height:18px',
      'padding:0 4px',
      'border-radius:9999px',
      'background:#ef4444',
      'color:white',
      'font-size:11px',
      'font-weight:600',
      'display:none',
      'align-items:center',
      'justify-content:center',
    ].join(';');
    btn.appendChild(badge);

    btn.onmouseenter = function () { btn.style.transform = 'scale(1.05)'; };
    btn.onmouseleave = function () { btn.style.transform = 'scale(1)'; };
    btn.onclick = function () { isOpen ? close() : open(); };

    document.body.appendChild(btn);
    launcher = btn;
  }

  function createIframe() {
    if (iframe) return iframe;
    iframe = document.createElement('iframe');
    iframe.src =
      origin + '/widget?org=' + encodeURIComponent(orgSlug) + '&v=' + encodeURIComponent(visitor.id) +
      '&page=' + encodeURIComponent(location.href);
    iframe.title = '在线客服';
    iframe.style.cssText = [
      'position:fixed',
      position === 'left' ? 'left:24px' : 'right:24px',
      'bottom:96px',
      'width:380px',
      'height:600px',
      'max-width:calc(100vw - 32px)',
      'max-height:calc(100vh - 120px)',
      'border:none',
      'border-radius:16px',
      'box-shadow:0 25px 50px -12px rgba(0,0,0,0.25)',
      'z-index:2147483645',
      'background:white',
      'display:none',
    ].join(';');
    iframe.setAttribute('allow', 'clipboard-write; microphone; camera');
    document.body.appendChild(iframe);

    window.addEventListener('message', function (ev) {
      if (ev.source !== iframe.contentWindow) return;
      var msg = ev.data;
      if (!msg || !msg.cs) return;
      if (msg.type === 'unread') updateUnread(msg.count);
      if (msg.type === 'close') close();
      if (msg.type === 'ready') {
        post({ cs: 1, type: 'identify', visitor: visitor, pageUrl: location.href, referrer: document.referrer });
      }
      emit(msg.type, msg.payload);
    });
    return iframe;
  }

  function post(msg) {
    if (iframe && iframe.contentWindow) {
      try { iframe.contentWindow.postMessage(msg, '*'); } catch (e) {}
    }
  }

  function open() {
    createIframe();
    iframe.style.display = 'block';
    isOpen = true;
    updateUnread(0);
  }

  function close() {
    if (iframe) iframe.style.display = 'none';
    isOpen = false;
  }

  function updateUnread(n) {
    unread = n;
    var badge = document.getElementById('cs-unread');
    if (!badge) return;
    if (n > 0 && !isOpen) {
      badge.style.display = 'flex';
      badge.textContent = n > 99 ? '99+' : String(n);
    } else {
      badge.style.display = 'none';
    }
  }

  function identify(data) {
    visitor = Object.assign(visitor, data);
    try { localStorage.setItem('cs_visitor', JSON.stringify(visitor)); } catch (e) {}
    post({ cs: 1, type: 'identify', visitor: visitor });
  }

  function track(event, props) {
    post({ cs: 1, type: 'track', event: event, props: props || {} });
  }

  function on(event, handler) {
    handlers[event] = handlers[event] || [];
    handlers[event].push(handler);
  }
  function off(event, handler) {
    if (!handlers[event]) return;
    handlers[event] = handlers[event].filter(function (h) { return h !== handler; });
  }
  function emit(event, payload) {
    (handlers[event] || []).forEach(function (h) { try { h(payload); } catch (e) {} });
  }

  // Optional retention: detect mouseleave to trigger return-intent prompt
  var retentionShown = false;
  document.addEventListener('mouseleave', function (e) {
    if (retentionShown) return;
    if (e.clientY < 5) {
      retentionShown = true;
      // Don't auto-open if user explicitly closed it
      var dismissed = sessionStorage.getItem('cs_dismissed');
      if (!dismissed && !isOpen) {
        open();
      }
    }
  });

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', createLauncher);
  } else {
    createLauncher();
  }

  window.CSWidget = { open: open, close: close, identify: identify, track: track, on: on, off: off };
})();
