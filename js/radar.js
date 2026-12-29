/* Wölkchen – rain map. German radar with its two-hour forecast; elsewhere RainViewer, the radar of Europe or satellites, with our own
   forecast (rain.js, opera.js, flow.js); ICON model for the next days. */
(function (root) {
  'use strict';
  const { $, esc, T, num, fmt, hm, now, inRadar } = W;
  const WMS = 'https://maps.dwd.de/geoserver/dwd/wms?service=WMS&version=1.3.0&request=GetMap&styles=&format=image/png&transparent=true&crs=EPSG:3857';
  // The weather service draws each amount in a fixed colour. They are mapped to one shared, friendlier scale (mm per hour).
  const SCALE = [[0.1, '#a8ddff'], [0.2, '#86cbfb'], [0.4, '#5fb2f3'], [1, '#3f93e8'], [2, '#2f75d8'], [3, '#3a5bc9'], [5, '#5547bd'], [7.5, '#7b3fb5'], [10, '#a639a8'], [15, '#d1398c'], [30, '#ee5a5f'], [45, '#f78b3d'], [75, '#ffc531'], [100, '#fff07a']];
  const DWD = { '33ffff': .1, '1acc9a': .2, '019934': .4, '4db31b': 1, '99cc01': 2, 'cce601': 3, 'ffff01': 5, 'ffc401': 7.5, 'ff8901': 10, 'ff4501': 15, 'fe0000': 30, 'e5004c': 45, 'cc0098': 75, '6600cb': 100, '0000fe': 100 };
  const ICON = { 'c0c0c0': .4, 'fefec0': 2, 'fefe5b': 5, 'cff200': 10, 'a0d625': 15, '36c969': 20, '00d7d7': 25, '00a6dd': 30, '0000fe': 45, '9730c2': 60, 'd926c7': 80, 'fe0000': 100, 'a00000': 130, '606060': 160 };
  const colour = (mm) => { let c = SCALE[0][1]; for (const [v, h] of SCALE) if (mm >= v - 1e-9) c = h; return [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)); };
  const lut = (src) => Object.keys(src).map((h) => ({ k: [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)), c: colour(src[h]) }));
  const LUT = { dwd: lut(DWD), icon: lut(ICON) };

  let map, marker, mode = 'live', src = null, frames = [], at = 0, playing = false, timer, box = null, my = 0, shown = false, theme = '', styled = false;

  /* ---------- the map underneath: OpenStreetMap data from OpenFreeMap, in the app's own colours ---------- */
  function style(night) {
    const c = night ? { land: '#1c2552', wood: '#1f2b58', water: '#111736', road: '#33407a', line: '#6f7cbd', ink: '#e4e8ff', soft: '#a9b4e6', halo: '#161d45' } : { land: '#f4f6f3', wood: '#e6eee4', water: '#c5dcec', road: '#ffffff', line: '#8d9bb5', ink: '#1f2c50', soft: '#56668a', halo: '#ffffff' };
    const name = ['coalesce', ['get', 'name:latin'], ['get', 'name']], place = (id, cls, min, size, font, col) => ({ id, type: 'symbol', source: 'm', 'source-layer': 'place', minzoom: min, filter: ['match', ['get', 'class'], cls, true, false], layout: { 'text-field': cls[0] === 'country' ? ['coalesce', ['get', 'name:' + W.lang()], name] : name, 'text-font': [font], 'text-size': size, 'text-max-width': 8, 'symbol-sort-key': ['coalesce', ['get', 'rank'], 99] }, paint: { 'text-color': col, 'text-halo-color': c.halo, 'text-halo-width': 1.4 } });
    const ln = (id, f, col, w, min) => ({ id, type: 'line', source: 'm', 'source-layer': f[0], minzoom: min || 0, filter: f[1], layout: { 'line-join': 'round', 'line-cap': 'round' }, paint: { 'line-color': col, 'line-width': w } });
    return { version: 8, glyphs: 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf', sources: { m: { type: 'vector', url: 'https://tiles.openfreemap.org/planet' } }, layers: [
      { id: 'bg', type: 'background', paint: { 'background-color': c.land } },
      { id: 'wood', type: 'fill', source: 'm', 'source-layer': 'landcover', filter: ['match', ['get', 'class'], ['wood', 'forest'], true, false], paint: { 'fill-color': c.wood } },
      { id: 'water', type: 'fill', source: 'm', 'source-layer': 'water', paint: { 'fill-color': c.water } },
      ln('river', ['waterway', ['==', ['get', 'class'], 'river']], c.water, ['interpolate', ['linear'], ['zoom'], 5, 0.6, 11, 2.4], 5),
      ln('road', ['transportation', ['match', ['get', 'class'], ['motorway', 'trunk'], true, false]], c.road, ['interpolate', ['linear'], ['zoom'], 5, 0.6, 11, 3], 5),
      ln('road2', ['transportation', ['match', ['get', 'class'], ['primary', 'secondary'], true, false]], c.road, ['interpolate', ['linear'], ['zoom'], 8, 0.5, 12, 2], 8),
      ln('state', ['boundary', ['all', ['==', ['get', 'admin_level'], 4], ['!=', ['get', 'maritime'], 1]]], c.line, 0.5, 5),
      ln('country', ['boundary', ['all', ['==', ['get', 'admin_level'], 2], ['!=', ['get', 'maritime'], 1]]], c.line, ['interpolate', ['linear'], ['zoom'], 3, 0.8, 9, 1.8]),
      place('village', ['village', 'suburb'], 9.5, 12, 'Noto Sans Regular', c.soft), place('town', ['town'], 7, ['interpolate', ['linear'], ['zoom'], 7, 11, 11, 15], 'Noto Sans Regular', c.ink),
      place('city', ['city'], 3.5, ['interpolate', ['linear'], ['zoom'], 4, 12, 10, 18], 'Noto Sans Bold', c.ink), place('land', ['country'], 2, ['interpolate', ['linear'], ['zoom'], 3, 11, 6, 15], 'Noto Sans Bold', c.soft)
    ] };
  }

  /* One picture layer for the rain, below borders and names. */
  const cv = document.createElement('canvas'); cv.width = cv.height = 2;
  const over = { show(im, b) {
    if (!styled) return; const s = map.getSource('rain'); if (b) s.setCoordinates([[b.w, b.n], [b.e, b.n], [b.e, b.s], [b.w, b.s]]);
    if (im) { if (cv.width !== im.width || cv.height !== im.height) { cv.width = im.width; cv.height = im.height; } const c = cv.getContext('2d'); c.clearRect(0, 0, cv.width, cv.height); c.drawImage(im, 0, 0); s.play(); map.once('render', () => s.pause()); map.triggerRepaint(); }
    map.setPaintProperty('rain', 'raster-opacity', im ? (mode === 'sat' ? 1 : 0.8) : 0);
  } };

  function recolour(img, kind) {
    const c = document.createElement('canvas'); c.width = img.width; c.height = img.height; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(img, 0, 0); const d = x.getImageData(0, 0, c.width, c.height), p = new Uint32Array(d.data.buffer), q = d.data, L0 = LUT[kind], memo = new Map();
    for (let i = 0; i < p.length; i++) { const v = p[i]; if (!(v >>> 24)) continue; let r = memo.get(v); if (r === undefined) { const al = v >>> 24, a = q[i * 4], b = q[i * 4 + 1], e = q[i * 4 + 2]; let best = null, bd = 1e9; for (const l of L0) { const s = (l.k[0] - a) ** 2 + (l.k[1] - b) ** 2 + (l.k[2] - e) ** 2; if (s < bd) { bd = s; best = l; } } r = al < 250 ? (al > 70 && al < 85 ? 0x24806a5a : 0) : bd < 500 ? (255 << 24 | best.c[2] << 16 | best.c[1] << 8 | best.c[0]) >>> 0 : 0; memo.set(v, r); } p[i] = r; }
    x.putImageData(d, 0, 0); return c;
  }
  /* ---------- German radar as numbers: all pictures in one answer, drawn here ---------- */
  // The grid is 1 km, polar stereographic (DWD "DE1200"). Checked against the corner positions that Bright Sky returns.
  const GA = 6378137, GE = Math.sqrt(1 - (6356752.3142451802 / GA) ** 2), tt = (p) => Math.tan(Math.PI / 4 - p / 2) / Math.pow((1 - GE * Math.sin(p)) / (1 + GE * Math.sin(p)), GE / 2), P60 = Math.PI / 3, GK = GA * Math.cos(P60) / Math.sqrt(1 - (GE * Math.sin(P60)) ** 2) / tt(P60);
  const grid = (lat, lon) => { const r = GK * tt(lat * Math.PI / 180), l = (lon - 10) * Math.PI / 180; return [(543196.83521776402 + r * Math.sin(l)) / 1000, (r * Math.cos(l) - 3622588.8619310018) / 1000]; };
  const RAMP = (() => { const n = 4096, a = new Uint32Array(n), st = SCALE.map(([v, h]) => [Math.sqrt(v), [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16))]); for (let i = 1; i < n; i++) { const q = i / (n - 1) * 11; if (q < 0.3) continue; let k = 0; while (k < st.length - 1 && st[k + 1][0] <= q) k++; const z = st[Math.min(k + 1, st.length - 1)], f = k < st.length - 1 ? Math.min(1, Math.max(0, (q - st[k][0]) / (z[0] - st[k][0]))) : 0, c = st[k][1].map((v, j) => Math.round(v + (z[1][j] - v) * f)), al = Math.round(255 * Math.min(1, (q - 0.3) / 0.16 * 0.75 + 0.2)); a[i] = (al << 24 | c[2] << 16 | c[1] << 8 | c[0]) >>> 0; } return a; })();
  async function unpack(b64) { const b = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)); const buf = await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer(); return new Uint16Array(buf); }
  async function german(run) {
    const c = map.getCenter(), v = view(), R = Math.min(420, Math.max(160, W.km(c.lat, c.lng, v.n, c.lng) * 1.14)), t0 = new Date(Math.floor(now() / 3e5) * 3e5 - 30 * 6e4), t1 = new Date(+t0 + 155 * 6e4), iso = (d) => d.toISOString().slice(0, 16) + 'Z';
    const r = await W.getJSON(`https://api.brightsky.dev/radar?lat=${c.lat.toFixed(4)}&lon=${c.lng.toFixed(4)}&distance=${Math.round(R) * 1000}&format=compressed&date=${iso(t0)}&last_date=${iso(t1)}`, 25000); if (run !== my) return true; if (!r.radar || r.radar.length < 10) return false;
    const [top, left, bottom, right] = r.bbox, gw = right - left + 1, gh = bottom - top + 1, g = r.geometry.coordinates.map((q) => q), b = { w: Math.min(...g.map((q) => q[0])), e: Math.max(...g.map((q) => q[0])), s: Math.min(...g.map((q) => q[1])), n: Math.max(...g.map((q) => q[1])) };
    const a = merc(b.s, b.w), z = merc(b.n, b.e), w = Math.min(900, Math.round(gw * 1.5)), h = Math.round(w * (z[1] - a[1]) / (z[0] - a[0])), ix = new Float32Array(w * h), iy = new Float32Array(w * h), dark = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) { const la = Math.atan(Math.sinh((z[1] - (y + 0.5) / h * (z[1] - a[1])) / GA)) * 180 / Math.PI, rr = GK * tt(la * Math.PI / 180); for (let x = 0; x < w; x++) { const lo = b.w + (x + 0.5) / w * (b.e - b.w), l = (lo - 10) * Math.PI / 180, k = y * w + x; ix[k] = (543196.83521776402 + rr * Math.sin(l)) / 1000 - left; iy[k] = (rr * Math.cos(l) - 3622588.8619310018) / 1000 - top; if (!(x & 3) && !(y & 3) && !inRadar(la, lo)) for (let j = 0; j < 4 && y + j < h; j++) for (let i = 0; i < 4 && x + i < w; i++) dark[k + j * w + i] = 1; } }
    const render = (u) => { const cnv = document.createElement('canvas'); cnv.width = w; cnv.height = h; const x = cnv.getContext('2d'), d = x.createImageData(w, h), p = new Uint32Array(d.data.buffer), q = new Float32Array(u.length); for (let i = 0; i < u.length; i++) if (u[i]) q[i] = Math.sqrt(u[i] * 0.12);
      for (let k = 0; k < p.length; k++) { const gx = ix[k], gy = iy[k], x0 = Math.floor(gx), y0 = Math.floor(gy); if (x0 < 0 || y0 < 0 || x0 >= gw - 1 || y0 >= gh - 1) continue; const i = y0 * gw + x0, fx = gx - x0, fy = gy - y0, m = (q[i] * (1 - fx) + q[i + 1] * fx) * (1 - fy) + (q[i + gw] * (1 - fx) + q[i + gw + 1] * fx) * fy; p[k] = m > 0.3 ? RAMP[Math.min(4095, m / 11 * 4095 | 0)] : dark[k] ? 0x24806a5a : 0; } x.putImageData(d, 0, 0); return cnv; };
    const raw = await Promise.all(r.radar.map((f) => unpack(f.precipitation_5))); if (run !== my) return true; if (raw.some((u) => u.length !== gw * gh)) return false;
    const n = now(); frames = r.radar.map((f, i) => { const o = { t: Date.parse(f.timestamp), raw: raw[i] }; o.kind = o.t <= n - 2 * 6e4 ? 'measured' : 'nowcast'; let im = null; Object.defineProperty(o, 'im', { get() { if (!im) { im = render(o.raw); o.raw = null; } return im; } }); return o; });
    // measured ends where the newest radar picture was taken; the source name carries its time
    const last = r.radar.map((f) => String(f.source).split('::').pop()).map(Date.parse).filter((x) => x > 0); const newest = last.length ? Math.max(...last) : 0; if (newest) frames.forEach((f) => { f.kind = f.t <= newest ? 'measured' : 'nowcast'; });
    box = { b, zoom: map.getZoom(), all: R >= 420 }; at = 0; frames.forEach((f, i) => { if (f.kind === 'measured' && f.t <= n + 6e4) at = i; }); frames.ready = true; return true;
  }

  /* ---------- everywhere else: worked out in a worker (rain.js), with our own forecast ---------- */
  const PAL = Array.from({ length: 256 }, (_, v) => (v === 255 ? 0x24806a5a : RAMP[Math.min(4095, v / 23 / 11 * 4095 | 0)])); let worker = null, used = null;
  const zoomOf = () => { const z = map.getZoom(); return z >= 6.9 ? 6 : z >= 4.9 ? 5 : z >= 3.9 ? 4 : 3; };
  const inEurope = (c) => root.Opera.inside(c.lat, c.lng);
  // Europe's radar comes as one big picture. This is the part to read: what is on the screen and 120 km more, as fine as is useful.
  function euBox() {
    const v = view(), c = map.getCenter(), kx = 111.32 * Math.cos(c.lat * Math.PI / 180), dx = Math.max((v.e - v.w) * 0.3, 120 / kx), dy = Math.max((v.n - v.s) * 0.25, 120 / 111.2), b = { w: Math.max(-60, v.w - dx), e: Math.min(80, v.e + dx), s: Math.max(28, v.s - dy), n: Math.min(75, v.n + dy) };
    const W0 = (b.e - b.w) * kx, H0 = (b.n - b.s) * 111.2, big = Math.max(W0, H0), p = big < 420 ? 0 : big < 900 ? 1 : big < 1900 ? 2 : 3, px = (1 << p) / 1.4, a = merc(b.s, b.w), z = merc(b.n, b.e), w = Math.max(64, Math.min(1000, Math.round(W0 / px))), h = Math.min(1400, Math.round(w * (z[1] - a[1]) / (z[0] - a[0]))); return { b, w, h, p };
  }
  function world(run) {
    const z = zoomOf(), n = 1 << z, c = map.getCenter(), mq = (la) => (1 - Math.asinh(Math.tan(la * Math.PI / 180)) / Math.PI) / 2, cx = (c.lng + 180) / 360 * n, cy = mq(c.lat) * n, nx = 2, ny = 3, x0 = Math.round(cx) - 1, y0 = Math.max(0, Math.min(n - ny, Math.floor(cy) - 1)); const lat = (y) => Math.atan(Math.sinh(Math.PI * (1 - 2 * y / n))) * 180 / Math.PI;
    const tiles = { z, x: x0, y: y0, nx, ny, cx: (cx - x0) / nx, cy: (cy - y0) / ny, b: { w: x0 / n * 360 - 180, e: (x0 + nx) / n * 360 - 180, n: lat(y0), s: lat(y0 + ny) } }, eur = inEurope(c); let eu = null; if (eur) { eu = euBox(); const q = mq(eu.b.n), r = mq(eu.b.s); eu.cx = (c.lng - eu.b.w) / (eu.b.e - eu.b.w); eu.cy = (mq(c.lat) - q) / (r - q); }
    const order = eur ? (W.prefs.radar === 'eu' ? ['eu', 'rv'] : ['rv', 'eu']) : ['rv']; order.push('sat', 'rv!'); const boxOf = (s) => (s === 'eu' ? { zoom: map.getZoom(), b: eu.b, eu: true } : { z, zoom: map.getZoom(), b: tiles.b });
    let w = nx * 512, h = ny * 512, id = null; const cnv = document.createElement('canvas'), x = cnv.getContext('2d'); box = boxOf(order[0]); used = null;
    const paint = (q) => { if (!id) { cnv.width = w; cnv.height = h; id = x.createImageData(w, h); } const p = new Uint32Array(id.data.buffer); for (let i = 0; i < p.length; i++) p[i] = PAL[q[i]]; x.putImageData(id, 0, 0); return cnv; };
    if (!worker) worker = new Worker('js/rainworker.js'); worker.onerror = () => { worker = null; if (run === my) panel(false, true); };
    worker.onmessage = (e) => {
      const m = e.data; if (m.id !== run || run !== my) return; if (m.error) { if (!frames.some((f) => f.q)) { frames = []; panel(false, true); } return; }
      if (m.plan) { used = m.src; box = boxOf(used); if (used === 'eu') { w = eu.w; h = eu.h; } else { w = nx * 512; h = ny * 512; } id = null; over.show(null, box.b); frames = m.plan.map(([t, kind]) => ({ t, kind, get im() { return this.q ? paint(this.q) : null; } })); at = frames.filter((f) => f.kind === 'measured').length - 1; panel(); return; }
      if (m.done) { const cur = frames[at], got = frames.filter((f) => f.q); if (got.length !== frames.length) { frames = got; at = Math.max(0, got.indexOf(cur)); panel(); } else bar(); label(); return; }
      const f = frames.find((q) => q.t === m.t); if (f) { f.q = m.data; if (frames[at] === f) show(at); bar(); }
    };
    over.show(null, box.b); worker.postMessage({ id: run, now: now(), order, tiles, eu });
  }

  const img = (u) => new Promise((ok, no) => { const i = new Image(); i.crossOrigin = 'anonymous'; const t = setTimeout(() => { i.src = ''; no(new Error('slow')); }, 25000); i.onload = () => { clearTimeout(t); ok(i); }; i.onerror = () => { clearTimeout(t); no(new Error('img')); }; i.src = u; });

  /* ---------- which source fits the map section? ---------- */
  // Satellites: Meteosat over Europe, Africa and the Atlantic, GOES over the Americas, Himawari over Asia. Each picture is one request.
  const EUM = 'https://view.eumetsat.int/geoserver/wms?service=WMS&version=1.3.0&request=GetMap&styles=&format=image/jpeg&crs=EPSG:3857&layers=mtg_fd:rgb_geocolour', GIBS = 'https://gibs.earthdata.nasa.gov/wms/epsg3857/best/wms.cgi?service=WMS&version=1.3.0&request=GetMap&styles=&format=image/jpeg&crs=EPSG:3857&layers=';
  const eye = (c) => (c.lng > -48 && c.lng < 62 ? { u: EUM, by: 'Meteosat, © EUMETSAT', late: 14, step: 10 } : c.lng >= 62 || c.lng < -170 ? { u: GIBS + 'Himawari_AHI_Band13_Clean_Infrared', by: 'Himawari, NASA GIBS', late: 45, step: 10 } : { u: GIBS + (c.lng < -115 ? 'GOES-West_ABI_GeoColor' : 'GOES-East_ABI_GeoColor'), by: 'GOES, NOAA / NASA GIBS', late: 55, step: 10 }); let sky = null;
  const inIconEu = (c) => c.lat > 30 && c.lat < 70 && c.lng > -23 && c.lng < 62;
  function pick() { const c = map.getCenter(); if (mode === 'sat') return 'sky'; if (mode === 'live') return inRadar(c.lat, c.lng) && map.getZoom() >= 4 ? 'dwd' : 'rv'; return inIconEu(c) && map.getZoom() >= 3 ? 'iconeu' : 'icon'; }

  function plan(s) {
    const n = now(); if (s === 'sky') { sky = eye(map.getCenter()); const st = sky.step * 6e4, t = Math.floor((n - sky.late * 6e4) / st) * st, f = []; for (let k = 12; k >= 0; k--) f.push({ t: t - k * st, kind: 'satSeen' }); return f; } if (s === 'dwd') { const t = Math.floor(n / 3e5) * 3e5 - 3e5; const f = []; for (let m = -60; m <= 110; m += 10) f.push({ t: t + m * 6e4, kind: m <= 0 ? 'measured' : 'nowcast', layer: 'Niederschlagsradar', pal: 'dwd' }); return f; }
    const h3 = s === 'icon', st = (h3 ? 3 : 1) * 36e5, f = []; let t = Math.ceil(n / st) * st; for (let k = 0; f.length < (h3 ? 20 : 36); k++) { f.push({ t, kind: 'icon', layer: h3 ? 'Icon_reg025_fd_sl_TOTPREC03H' : 'Icon-eu_reg00625_fd_sl_TOTPREC01H', pal: 'icon' }); t += st * (h3 ? 1 : k < 23 ? 1 : 3); } return f;
  }
  const merc = (lat, lon) => [lon * 111319.4908, Math.log(Math.tan((90 + lat) * Math.PI / 360)) * 6378137];
  const view = () => { const b = map.getBounds(); return { w: b.getWest(), e: b.getEast(), s: b.getSouth(), n: b.getNorth() }; };
  function section() {
    const v = view(), dx = (v.e - v.w) * 0.3, dy = (v.n - v.s) * 0.3, b = { w: Math.max(-180, v.w - dx), e: Math.min(180, v.e + dx), s: Math.max(-80, v.s - dy), n: Math.min(80, v.n + dy) }; const a = merc(b.s, b.w), z = merc(b.n, b.e), w = z[0] - a[0], h = z[1] - a[1], res = Math.max(w / (mode === 'sat' ? 900 : 760), mode === 'live' ? 700 : mode === 'sat' ? 550 : 2500);
    return { b, zoom: map.getZoom(), q: `&bbox=${a[0].toFixed(0)},${a[1].toFixed(0)},${z[0].toFixed(0)},${z[1].toFixed(0)}&width=${Math.max(64, Math.round(w / res))}&height=${Math.max(64, Math.round(h / res))}` };
  }

  // where a satellite has a gap, the service sends a black picture
  const spot = document.createElement('canvas'); spot.width = spot.height = 12; const blank = (i) => { const x = spot.getContext('2d', { willReadFrequently: true }); x.drawImage(i, 0, 0, 12, 12); return x.getImageData(0, 0, 12, 12).data.every((v, k) => k % 4 === 3 || v < 5); };

  async function reload() {
    if (!styled) return;
    const run = ++my, s = pick(); src = s; stop(); box = section(); const keepT = frames[at] && frames[at].t; if (worker) worker.postMessage({});
    if (s === 'rv') { frames = []; panel(true); world(run); return; }
    if (s === 'dwd') { frames = []; over.show(null, box.b); panel(true); let ok = false; try { ok = await german(run); } catch (e) { /* the map service below is slower but does the same */ } if (run !== my) return; if (ok) { panel(); show(at); warm(run); return; } box = section(); }
    frames = plan(s); at = s === 'dwd' ? frames.findIndex((f) => f.kind === 'nowcast') - 1 : s === 'sky' ? frames.length - 1 : 0; if (keepT && s !== 'sky') { let k = 0; frames.forEach((f, i) => { if (Math.abs(f.t - keepT) < Math.abs(frames[k].t - keepT)) k = i; }); if (Math.abs(frames[k].t - keepT) < 36e5) at = k; }
    over.show(null, box.b); panel(true); const order = frames.map((f, i) => i).sort((a, b) => Math.abs(a - at) - Math.abs(b - at)); let fail = 0, next = 0; const b = box;
    const one = async () => { while (next < order.length && run === my) { const f = frames[order[next++]]; try { const i = await img(s === 'sky' ? `${sky.u}${b.q}&time=${new Date(f.t).toISOString().slice(0, 19)}Z` : `${WMS}${b.q}&layers=dwd:${f.layer}&time=${new Date(f.t).toISOString()}`); if (run !== my) return; if (s === 'sky' && blank(i)) throw Error('no picture'); f.im = s === 'sky' ? i : recolour(i, f.pal); if (frames[at] === f) show(at); bar(); } catch (e) { f.bad = true; fail++; if (run === my && s === 'sky' && frames[at] === f) { let k = frames.length - 1; while (k >= 0 && frames[k].bad) k--; if (k >= 0) show(k); else panel(false, true); } else if (frames[at] === f) panel(false, true); } } };
    await Promise.all([one(), one(), one(), one(), one()]); if (run === my && s === 'sky' && fail && fail < frames.length) { const cur = frames[at]; frames = frames.filter((f) => !f.bad); at = Math.max(0, cur && !cur.bad ? frames.indexOf(cur) : frames.length - 1); fail = 0; panel(); show(at); } if (run === my && fail > frames.length / 2) panel(false, true); else if (run === my) label();
  }
  async function warm(run) { for (const f of frames) { if (run !== my) return; void f.im; await new Promise((ok) => setTimeout(ok, 15)); } }
  function show(i) {
    at = Math.max(0, Math.min(frames.length - 1, i)); const f = frames[at]; if (!f) return;
    if (has(f)) over.show(f.im, box.b); label();
  }
  const has = (f) => frames.ready || !!f.q || src !== 'rv' && !!f.im;
  function play() { if (playing) { stop(); label(); return; } playing = true; const step = () => { if (!playing) return; let n = (at + 1) % frames.length; for (let k = 0; k < frames.length && !has(frames[n]); k++) n = (n + 1) % frames.length; show(n); timer = setTimeout(step, n === frames.length - 1 ? 1300 : frames.ready ? 190 : src === 'iconeu' || src === 'icon' ? 420 : src === 'sky' ? 260 : 330); }; step(); label(); }
  function stop() { playing = false; clearTimeout(timer); }

  /* ---------- controls ---------- */
  const tz = () => (App.F ? App.F.tz : undefined) || Intl.DateTimeFormat().resolvedOptions().timeZone;
  function panel(loading, failed) {
    const p = $('#mapPanel'), n = frames.length; const q = (t) => (n > 1 ? (t - frames[0].t) / (frames[n - 1].t - frames[0].t) * 100 : 0); let tk = '';
    if (n) { const span = frames[n - 1].t - frames[0].t, days = span > 5e7, st = days ? 36e5 : 18e5, z = tz(); for (let t = Math.ceil(frames[0].t / st) * st; t <= frames[n - 1].t; t += st) { const x = q(t), h = hm(t, z); if (x < 5 || x > 95 || days && h !== '00:00' && h !== '12:00') continue; tk += `<span style="left:${x.toFixed(1)}%">${days ? `${fmt(t, z, { weekday: 'short' }).replace('.', '')} ${h.slice(0, 2)}` : h}</span>`; } }
    p.innerHTML = `<div class="mp1"><button class="round" id="mPlay" aria-label="Play"></button><div class="w"><b id="mT"></b><span id="mK"></span></div>${swap()}</div>${n > 1 ? `<div class="slider" id="mS" role="slider" tabindex="0" aria-valuemin="0" aria-valuemax="${n - 1}"><div class="rail"><i id="mB" style="left:0;width:0"></i></div>${src === 'dwd' || src === 'rv' ? `<div class="nowm" style="left:${q(now()).toFixed(1)}%"></div>` : ''}<div class="knob" id="mN"></div></div><div class="ticks num">${tk}</div>` : ''}<div class="scale"${src === 'sky' ? ' hidden' : ''}><span>${num(0.1, 1)}</span><div class="g">${SCALE.map((s) => `<i style="background:${s[1]}"></i>`).join('')}</div><span>100 mm/h</span></div><div class="credit">${{ dwd: 'Radar: Deutscher Wetterdienst, Bright Sky', rv: worldCredit(), sky: sky ? sky.by : '', iconeu: 'ICON-EU: Deutscher Wetterdienst', icon: 'ICON: Deutscher Wetterdienst (3 h)' }[src] || ''} · © OpenFreeMap, OpenMapTiles, OpenStreetMap</div>`;
    $('#mPlay').onclick = play; if ($('#mSrc')) $('#mSrc').onclick = () => { W.prefs.radar = used === 'eu' ? 'rv' : 'eu'; W.save(); reload(); }; p.dataset.state = failed ? 'bad' : loading ? 'load' : ''; const s = $('#mS'); if (s) { const go = (e) => { const r = s.getBoundingClientRect(), t = frames[0].t + Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)) * (frames[n - 1].t - frames[0].t); let k = 0; frames.forEach((f, i) => { if (Math.abs(f.t - t) < Math.abs(frames[k].t - t)) k = i; }); stop(); show(k); }; s.onpointerdown = (e) => { s.setPointerCapture(e.pointerId); go(e); s.onpointermove = go; }; s.onpointerup = s.onpointercancel = () => { s.onpointermove = null; }; s.onkeydown = (e) => { if (e.key === 'ArrowRight') show(at + 1); if (e.key === 'ArrowLeft') show(at - 1); }; } bar(); label();
  }
  const NAMES = { rv: 'RainViewer', eu: 'EUMETNET OPERA', sat: 'LibreWXR, NOAA' }, SHORT = { rv: 'RainViewer', eu: 'EUMETNET' };
  function worldCredit() {
    if (!used) return ''; const fl = frames.some((f) => f.kind === 'flow') ? ' ' + T('rvNote') : map && used !== 'eu' && zoomOf() < 4 ? ' ' + T('noFlow') : ''; return `${used === 'sat' ? T('satNote') + ' ' + T('satName') : 'Radar'}: ${NAMES[used]}${used === 'rv' ? '' : ' (CC BY 4.0)'}.${fl}`;
  }
  // In Europe two independent radar pictures can be compared.
  const swap = () => (src !== 'rv' || !used || used === 'sat' || !map || !inEurope(map.getCenter()) ? '' : `<button class="chip" id="mSrc" aria-label="${T('otherRadar', { s: NAMES[used === 'eu' ? 'rv' : 'eu'] })}">${LI.swap}${SHORT[used]}</button>`);
  function bar() { const b = $('#mB'); if (!b || !frames.length) return; b.style.width = (frames.ready ? 100 : frames.filter(has).length / frames.length * 100) + '%'; b.className = src === 'dwd' || src === 'rv' ? '' : 'f'; }
  function label() {
    const f = frames[at], a = $('#mT'), b = $('#mK'); if (!a) return; $('#mPlay').innerHTML = playing ? LI.pause : LI.play; const bad = $('#mapPanel').dataset.state === 'bad', RF = src === 'sky' ? 'satNoPic' : 'radarFail'; if (!f) { a.textContent = bad ? T(RF) : T(mode === 'sat' ? 'loadingS' : 'loadingR'); b.textContent = ''; return; }
    const d = Math.round((f.t - now()) / 6e4), day = fmt(f.t, tz(), { weekday: 'short' }).replace('.', ''); a.textContent = Math.abs(d) <= (src === 'rv' ? 21 : src === 'sky' ? 0 : 7) && f.kind === 'measured' && !(frames[at + 1] && frames[at + 1].kind === 'measured') ? T('now') : (Math.abs(d) > 300 ? day + ' ' : '') + hm(f.t, tz());
    const rel = a.textContent === T('now') ? hm(f.t, tz()) : Math.abs(d) < 180 ? `${d > 0 ? '+' : '−'}${Math.abs(d)} min` : `${d > 0 ? '+' : '−'}${num(Math.abs(d) / 60)} h`; const ready = has(f); b.textContent = !ready ? (f.bad ? T(RF) : T(mode === 'sat' ? 'loadingS' : 'loadingR')) : `${T(used === 'sat' && src === 'rv' ? (f.kind === 'measured' ? 'satellite' : 'satFlow') : f.kind)} · ${rel}`; const k = $('#mN'); if (k && frames.length > 1) k.style.left = ((f.t - frames[0].t) / (frames[frames.length - 1].t - frames[0].t) * 100) + '%'; const s = $('#mS'); if (s) { s.setAttribute('aria-valuenow', at); s.setAttribute('aria-valuetext', hm(f.t, tz())); }
  }
  function seg() { $('#radarMode').innerHTML = [['live', 'live'], ['sat', 'satPic'], ['model', 'model48']].map(([m, l]) => `<button data-m="${m}" aria-pressed="${mode === m}">${T(l)}</button>`).join(''); }
  $('#radarMode').onclick = (e) => { const b = e.target.closest('button'); if (!b || b.dataset.m === mode) return; mode = b.dataset.m; frames = []; seg(); if (mode === 'model' && map.getZoom() > 6) map.jumpTo({ zoom: 5 }); lines(); reload(); };
  /* The round button goes to the phone's real position, whatever place the forecast shows. */
  let me = null; const fly = (g) => map && map.easeTo({ center: [g.lon, g.lat], zoom: mode === 'live' ? Math.max(7, map.getZoom()) : 5 });
  $('#mapHere').innerHTML = LI.locate; $('#mapHere').onclick = () => { if (!map) return; const g = W.prefs.gps; if (g) { dot(g); fly(g); } $('#mapHere').classList.add('busy'); App.locate('map'); };
  function dot(g) { if (!map || !g) return; if (!me) { const d = document.createElement('div'); d.className = 'me'; me = new maplibregl.Marker({ element: d }).setLngLat([g.lon, g.lat]).addTo(map); } else me.setLngLat([g.lon, g.lat]); }
  function here(g, pan, more) { if (!more) $('#mapHere').classList.remove('busy'); if (!g || !map) return; dot(g); if (pan && shown) fly(g); }
  function pin(p) { const e = document.createElement('div'); e.className = 'pinm'; e.innerHTML = `<b>${esc(p.name)}</b><i></i>`; if (marker) marker.remove(); marker = p.id === 'gps' ? null : new maplibregl.Marker({ element: e, anchor: 'bottom' }).setLngLat([p.lon, p.lat]).addTo(map); }

  function dress() { // after every (re)styling: rain layer back in, then load
    styled = true; map.addSource('rain', { type: 'canvas', canvas: cv, animate: false, coordinates: [[0, 1], [1, 1], [1, 0], [0, 0]] }); map.addLayer({ id: 'rain', type: 'raster', source: 'rain', paint: { 'raster-opacity': 0, 'raster-opacity-transition': { duration: 0 }, 'raster-fade-duration': 0 } }, 'state'); lines(); reload(); frames.born = now();
  }
  // On a satellite picture borders, roads and names need light colours, by day as well
  function lines() { if (!styled) return; const s = mode === 'sat', n = style(App.theme() === 'night').layers; for (const l of n) for (const k of ['line-color', 'text-color', 'text-halo-color']) if (l.paint && l.paint[k]) map.setPaintProperty(l.id, k, s ? (k === 'text-halo-color' ? 'rgba(10,16,40,.75)' : k === 'line-color' ? (l.id === 'river' ? 'rgba(0,0,0,0)' : 'rgba(255,255,255,.55)') : '#ffffff') : l.paint[k]); }
  let lastPlace = '', tm, lib = null;
  // The map library is big. It is only read when the radar is opened, so the forecast starts quickly.
  const library = () => lib || (lib = new Promise((ok, no) => { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = 'vendor/maplibre-gl.css'; document.head.append(l); const j = document.createElement('script'); j.src = 'vendor/maplibre-gl.js'; j.onload = ok; j.onerror = () => { lib = null; no(new Error('library')); }; document.body.append(j); }));
  function show_() {
    shown = true; const p = App.place(), night = App.theme() === 'night', th = night + W.lang(); seg(); const key = p.lat + ',' + p.lon;
    if (!map) {
      if (!root.maplibregl) { panel(true); library().then(() => { if (shown) show_(); }, () => panel(false, true)); return; }
      theme = th; lastPlace = key; panel(true); try { map = new maplibregl.Map({ container: 'map', style: style(night), center: [p.lon, p.lat], zoom: 6.4, minZoom: 2.2, maxZoom: 11, attributionControl: false, dragRotate: false, pitchWithRotate: false, touchPitch: false, renderWorldCopies: false, fadeDuration: 150 }); } catch (e) { map = null; panel(false, true); return; }
      map.touchZoomRotate.disableRotation(); map.on('style.load', dress); pin(p); dot(W.prefs.gps); root.Radar.map = map;
      map.on('moveend', () => { clearTimeout(tm); tm = setTimeout(() => { if (!shown || !box || !styled) return; const s = pick(); if (s !== src) return reload(); const v = view(), b = box.b; const c = map.getCenter(); if (s === 'rv') { if ((box.eu ? map.getZoom() > box.zoom + 1.2 || map.getZoom() < box.zoom - 0.5 : zoomOf() !== box.z) || c.lng < b.w + (b.e - b.w) * 0.2 || c.lng > b.e - (b.e - b.w) * 0.2 || v.s < b.s - 0.5 && b.s > -80 || v.n > b.n + 0.5 && b.n < 80) reload(); return; } if (frames.ready) { if (c.lng < b.w + (b.e - b.w) * 0.2 || c.lng > b.e - (b.e - b.w) * 0.2 || c.lat < b.s + (b.n - b.s) * 0.2 || c.lat > b.n - (b.n - b.s) * 0.2 || !box.all && map.getZoom() < box.zoom - 0.5) reload(); return; } if (v.w < b.w || v.e > b.e || v.s < b.s || v.n > b.n || map.getZoom() - box.zoom >= 1.5) reload(); }, 450); }); return;
    }
    map.resize(); if (lastPlace !== key) { lastPlace = key; map.jumpTo({ center: [p.lon, p.lat], zoom: mode === 'live' ? 6.4 : 5 }); pin(p); box = null; frames = []; } dot(W.prefs.gps);
    if (theme !== th) { theme = th; styled = false; map.setStyle(style(night), { diff: false }); return; } if (!styled) return;
    if (!box || !frames.length || now() - (frames.born || 0) > 5 * 6e4) { reload(); frames.born = now(); } else panel();
  }
  root.Radar = { show: show_, here, get frames() { return frames; }, hide() { shown = false; stop(); }, pause() { if (playing) { stop(); label(); } }, relabel() { if (map && shown) show_(); } };
})(window);
