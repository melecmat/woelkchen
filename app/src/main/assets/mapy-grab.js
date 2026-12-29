(function () {
  if (window.top !== window || window.__woelk) return;
  window.__woelk = true;
  var say = function (t) { try { WoelkGrab.postMessage(t); } catch (e) {} };
  var test = function (t, via) { if (typeof t === 'string' && t.indexOf('<gpx') >= 0) { say('LOG found via ' + via + ' ' + t.length); say(t); } };
  // the page is laid out for a wide screen, where the Export button is in view
  var wide = function () {
    var m = document.querySelector('meta[name=viewport]');
    if (m && m.content !== 'width=1200') m.content = 'width=1200';
    if (!m && document.head) { m = document.createElement('meta'); m.name = 'viewport'; m.content = 'width=1200'; document.head.appendChild(m); }
  };
  new MutationObserver(wide).observe(document, { childList: true, subtree: true });
  var mk = URL.createObjectURL;
  URL.createObjectURL = function (b) {
    try { if (b && b.size && b.size < 3e7 && !/image|javascript|video/.test(b.type || '')) b.text().then(function (t) { test(t, 'blob'); }); } catch (e) {}
    return mk.apply(URL, arguments);
  };
  var f = window.fetch;
  window.fetch = function (r) {
    var u = typeof r === 'string' ? r : (r && r.url) || String(r);
    return f.apply(this, arguments).then(function (x) {
      if (/export|gpx/i.test(u)) { say('LOG fetch ' + u); try { x.clone().text().then(function (t) { test(t, 'fetch'); }); } catch (e) {} }
      return x;
    });
  };
  var o = XMLHttpRequest.prototype.open;
  XMLHttpRequest.prototype.open = function (m, u) {
    if (/export|gpx/i.test(u)) { say('LOG xhr ' + u); this.addEventListener('load', function () { try { test(this.responseText, 'xhr'); } catch (e) {} }); }
    return o.apply(this, arguments);
  };
  var c = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function () { say('LOG a.click ' + String(this.href).slice(0, 200)); return c.apply(this, arguments); };
  var s = HTMLFormElement.prototype.submit;
  HTMLFormElement.prototype.submit = function () { say('LOG form ' + this.action); return s.apply(this, arguments); };
  // press Export for the user: first in the route panel, then in the small window
  var step = 0, n = 0;
  var tick = setInterval(function () {
    if (++n > 90) return clearInterval(tick);
    var b = [].filter.call(document.querySelectorAll('button'), function (x) { return /^\s*export/i.test(x.textContent) && x.offsetParent !== null; });
    if (step === 0 && b.length) { step = 1; say('LOG export button'); b[0].click(); }
    else if (step >= 1 && step < 4 && b.length > 1) { step++; say('LOG export confirm'); b[b.length - 1].click(); if (step > 2) clearInterval(tick); }
  }, 700);
})();
