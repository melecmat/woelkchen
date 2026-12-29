// The land of any area: heights from Mapterhorn (AWS terrain tiles as a second source), names from OpenFreeMap.
// A loaded area stays on the phone (IndexedDB), so it opens without a network.
'use strict'; window.Land = (() => {
  const RE = 6378137, rad = Math.PI / 180;
  const store = (() => { let p; const open = () => p || (p = new Promise((ok, no) => { const r = indexedDB.open('tour', 1); r.onupgradeneeded = () => r.result.createObjectStore('kv'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); })); const run = async (m, f) => { const d = await open(); return new Promise((ok, no) => { const t = d.transaction('kv', m), q = f(t.objectStore('kv')); t.oncomplete = () => ok(q && q.result); t.onerror = () => no(t.error); }); };
    return { get: (k) => run('readonly', (s) => s.get(k)).catch(() => null), put: (k, v) => run('readwrite', (s) => s.put(v, k)).catch(() => null), del: (k) => run('readwrite', (s) => s.delete(k)).catch(() => null), keys: () => run('readonly', (s) => s.getAllKeys()).catch(() => []) }; })();
  // keep the newest few of a kind
  async function keep(kind, id, v, n) { await store.put(kind + id, Object.assign({ at: Date.now() }, v)); const all = []; for (const k of await store.keys()) if (String(k).startsWith(kind)) { const q = await store.get(k); all.push([q ? q.at : 0, k]); } all.sort((a, b) => b[0] - a[0]).slice(n).forEach(([, k]) => store.del(k)); }
  const grab = async (u, ms) => { const c = new AbortController(), t = setTimeout(() => c.abort(), ms || 25000); try { const r = await fetch(u, { signal: c.signal }); if (r.status === 404) return null; if (!r.ok) throw Error('HTTP ' + r.status); return await r.blob(); } finally { clearTimeout(t); } };
  async function pixels(b, n) { const im = await createImageBitmap(b, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }), c = document.createElement('canvas'); c.width = c.height = n; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(im, 0, 0, n, n); im.close(); return x.getImageData(0, 0, n, n).data; }
  const my = (la) => (1 - Math.asinh(Math.tan(la * rad)) / Math.PI) / 2;

  /** {lat, lon} is the middle, span the width in km. tick(0…1) tells how far it is. */
  async function load(o, tick) {
    let Z = 10, N, c, W; const size = () => { N = 512 * 2 ** Z; c = 2 * Math.PI * RE * Math.cos(o.lat * rad) / N; W = Math.round(o.span * 1000 / c / 4) * 4; }; size(); while (W > 1120 && Z > 6) { Z--; size(); }
    const px = Math.round((o.lon + 180) / 360 * N) - W / 2, py = Math.round(my(o.lat) * N) - W / 2, id = [Z, px, py, W].join('/'), old = await store.get('land:' + id);
    const lon = (px + W / 2) / N * 360 - 180, lat = Math.atan(Math.sinh(Math.PI * (1 - 2 * (py + W / 2) / N))) / rad; // the exact middle of the grid
    const G = { id, w: W, h: W, cell: c, x0: (0.5 - W / 2) * c, y0: (W / 2 - 0.5) * c, lat, lon }; let H, names;
    if (old && old.h) { H = Float32Array.from(old.h, (v) => v / 3); names = old.names; tick(0.95); } else {
      H = new Float32Array(W * W); const jobs = [], n = 2 ** Z; let done = 0, got = 0;
      for (let ty = Math.floor(py / 512); ty <= Math.floor((py + W - 1) / 512); ty++) for (let tx = Math.floor(px / 512); tx <= Math.floor((px + W - 1) / 512); tx++) if (ty >= 0 && ty < n) jobs.push([tx, ty]);
      const paste = (d, m, ox, oy) => { for (let j = 0; j < m; j++) { const y = oy + j - py; if (y < 0 || y >= W) continue; for (let i = 0; i < m; i++) { const x = ox + i - px; if (x < 0 || x >= W) continue; const k = (j * m + i) * 4; H[y * W + x] = d[k] * 256 + d[k + 1] + d[k + 2] / 256 - 32768; } } };
      const one = async () => { for (let q; (q = jobs.shift());) { const [tx, ty] = q, X = ((tx % n) + n) % n; let ok = false;
        try { const b = await grab(`https://tiles.mapterhorn.com/${Z}/${X}/${ty}.webp`); if (b) { paste(await pixels(b, 512), 512, tx * 512, ty * 512); ok = true; } } catch (e) { /* the second source does the same */ }
        if (!ok) await Promise.all([0, 1, 2, 3].map(async (k) => { try { const a = k & 1, b = k >> 1, p = await grab(`https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${Z + 1}/${X * 2 + a}/${ty * 2 + b}.png`); if (p) { paste(await pixels(p, 256), 256, (tx * 2 + a) * 256, (ty * 2 + b) * 256); ok = true; } } catch (e) { /* counted below */ } }));
        if (ok) got++; tick(++done / (done + jobs.length + 3) * 0.95); } };
      const total = jobs.length; await Promise.all([one(), one(), one(), one()]); if (got < total * 0.6) throw Error('land');
      for (let i = 0; i < H.length; i++) if (!(H[i] > -450 && H[i] < 9000)) H[i] = 0;
      names = await labels(lat, lon, W * c).catch(() => null);
      if (got === total) keep('land:', id, { h: Int16Array.from(H, (v) => Math.max(-3000, Math.min(32000, v * 3))), names }, 6);
    }
    let sea = 0, hi = -1e9, lo = 1e9; for (let i = 0; i < H.length; i++) { const v = H[i]; if (v <= 0.4) { sea++; if (v < 0) H[i] = 0; } else { if (v > hi) hi = v; if (v < lo) lo = v; } }
    return Object.assign(G, { H, names: names || [], hi: Math.max(hi, 1), lo: lo > 1e8 ? 0 : lo, sea: sea / H.length > 0.02, seaPart: sea / H.length });
  }

  /** Peaks, towns and huts from the vector map. */
  let tpl = null;
  async function labels(lat, lon, size) {
    if (!tpl) tpl = (await (await fetch('https://tiles.openfreemap.org/planet')).json()).tiles[0]; const Z = 10, n = 2 ** Z, dx = size / 2 / (111320 * Math.cos(lat * rad)), dy = size / 2 / 110574, o = [], jobs = [];
    for (let y = Math.floor(my(lat + dy) * n); y <= Math.floor(my(lat - dy) * n); y++) for (let x = Math.floor((lon - dx + 180) / 360 * n); x <= Math.floor((lon + dx + 180) / 360 * n); x++) jobs.push([x, y]);
    await Promise.all(jobs.slice(0, 16).map(async ([x, y]) => { const r = await fetch(tpl.replace('{z}', Z).replace('{x}', x).replace('{y}', y)); if (!r.ok) return; const t = readTile(new Uint8Array(await r.arrayBuffer()));
      const each = (l, f) => { const L = t.layers[l]; if (L) for (let i = 0; i < L.length; i++) { const q = L.feature(i), g = q.loadGeometry()[0]; if (!g || !g[0]) continue; const a = g[0].x / L.extent, b = g[0].y / L.extent; if (a < 0 || b < 0 || a >= 1 || b >= 1) continue; f(q.properties, Math.atan(Math.sinh(Math.PI * (1 - 2 * (y + b) / n))) / rad, (x + a) / n * 360 - 180); } }, nm = (p) => p['name:latin'] || p.name || '';
      each('mountain_peak', (p, la, lo) => { if (nm(p) && p.class !== 'saddle') o.push({ k: 'peak', n: nm(p), lat: la, lon: lo, r: 30 + (+p.ele || 0) / 90, ele: +p.ele || 0 }); });
      each('place', (p, la, lo) => { const r = { city: 90, town: 74, village: 40, hamlet: 14 }[p.class]; if (nm(p) && r) o.push({ k: p.class, n: nm(p), lat: la, lon: lo, r: r - (p.rank || 0) }); }); }));
    return o.sort((a, b) => b.r - a.r).slice(0, 140);
  }

  /** Mean height around every grid point (about 4 km), to tell free summits from valleys. */
  function around(L) { const { w, H } = L, r = Math.max(2, Math.round(4000 / L.cell)), s = new Float64Array((w + 1) * (w + 1)); for (let y = 0; y < w; y++) { let a = 0; for (let x = 0; x < w; x++) { a += H[y * w + x]; s[(y + 1) * (w + 1) + x + 1] = s[y * (w + 1) + x + 1] + a; } }
    return (i, j) => { const x0 = Math.max(0, j - r), x1 = Math.min(w, j + r + 1), y0 = Math.max(0, i - r), y1 = Math.min(w, i + r + 1); return (s[y1 * (w + 1) + x1] - s[y0 * (w + 1) + x1] - s[y1 * (w + 1) + x0] + s[y0 * (w + 1) + x0]) / ((x1 - x0) * (y1 - y0)); }; }

  /** Twelve points that cover the area in width and height: summit, the given places, then always the one that is missing most. */
  function points(L, must, n = 12) {
    const { w, H } = L, m = around(L), cand = [], b = Math.max(6, Math.round(w / 34)), e = Math.round(w * 0.06), P = (i, j) => { const z = H[i * w + j]; return { i, j, x: L.x0 + j * L.cell, y: L.y0 - i * L.cell, z, e: Math.max(0, Math.min(1, (z - m(i, j)) / 260)) }; };
    for (let i = e; i < w - e - b; i += b) for (let j = e; j < w - e - b; j += b) { let lo = null, hi = null, a = 1e9, z = -1; for (let y = i; y < i + b; y += 2) for (let x = j; x < j + b; x += 2) { const v = H[y * w + x]; if (v > 0.4) { if (v < a) { a = v; lo = [y, x]; } if (v > z) { z = v; hi = [y, x]; } } } if (lo) { cand.push(P(...lo)); if (z - a > 120) cand.push(P(...hi)); } }
    if (!cand.length) cand.push(P(w >> 1, w >> 1)); const out = [cand.reduce((a, q) => (q.z > a.z ? q : a))];
    for (const [x, y] of must || []) { const j = Math.round((x - L.x0) / L.cell), i = Math.round((L.y0 - y) / L.cell); if (i > 1 && j > 1 && i < w - 1 && j < w - 1 && out.length < n - 4) { const q = P(i, j); if (q.z > 0.4 && out.every((o) => Math.hypot(o.x - q.x, o.y - q.y, (o.z - q.z) * 14) > 1200)) out.push(q); } }
    const d = (a, q) => Math.hypot(a.x - q.x, a.y - q.y, (a.z - q.z) * 14); while (out.length < n) { let best = null, bd = 1500; for (const q of cand) { let k = 1e12; for (const o of out) k = Math.min(k, d(o, q)); if (k > bd) { bd = k; best = q; } } if (!best) break; out.push(best); }
    return out;
  }

  /** Light from the north-west plus a soft second one, as a picture to lay over the land. */
  function shade(L) {
    const { w, H } = L, c = document.createElement('canvas'); c.width = c.height = w; const x = c.getContext('2d'), d = x.createImageData(w, w), q = new Uint32Array(d.data.buffer), v = new Float32Array(w * w), f = 1.5 / (2 * L.cell), dir = (az, el) => { const a = az * rad, e = el * rad; return [Math.sin(a) * Math.cos(e), Math.cos(a) * Math.cos(e), Math.sin(e)]; }, A = dir(315, 38), B = dir(225, 50); const hist = new Uint32Array(1024);
    for (let i = 0; i < w; i++) for (let j = 0; j < w; j++) { const k = i * w + j, gx = (H[j < w - 1 ? k + 1 : k] - H[j ? k - 1 : k]) * f, gy = (H[i < w - 1 ? k + w : k] - H[i ? k - w : k]) * f, n = 1 / Math.sqrt(gx * gx + gy * gy + 1), nx = -gx * n, ny = gy * n; const s = 0.62 * Math.max(0, nx * A[0] + ny * A[1] + n * A[2]) + 0.2 * Math.max(0, nx * B[0] + ny * B[1] + n * B[2]) + 0.18 * n; v[k] = s; hist[Math.min(1023, s * 1023 | 0)]++; }
    let a = 0, z = 1023, s = 0; const cut = w * w * 0.005; while (s < cut) s += hist[a++]; s = 0; while (s < cut) s += hist[z--]; const lo = Math.min(a / 1023, 0.45), hi = Math.max(z / 1023, lo + 0.12);
    for (let k = 0; k < v.length; k++) { const g = Math.max(0, Math.min(255, 28 + (v[k] - lo) / (hi - lo) * 220)) | 0; q[k] = 0xff000000 | g << 16 | g << 8 | g; } x.putImageData(d, 0, 0); return c;
  }
  return { load, points, shade, around, store, keep };
})();
