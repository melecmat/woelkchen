/* Radar outside Germany: pictures turned back into amounts, and our own forecast from how the rain moves (flow.js). Sources: RainViewer
   (rv), the official radar of Europe (eu, opera.js) and, where nobody has a radar, rain estimated from satellites by LibreWXR (sat).
   Runs in the page (one place) and in a worker (the map). The same for one place is in WorldRadar.java. */
(function (root) {
  'use strict';
  const INDEX = { rv: 'https://api.rainviewer.com/public/weather-maps.json', sat: 'https://api.librewxr.net/public/weather-maps.json' }, Z1 = 15;
  // Against the radars of Europe and Germany, RainViewer's pictures were 3 to 6 minutes older than their time says (13 pictures, tools/data).
  const LATE = 5 * 6e4;
  // Colours of the scheme "Universal Blue" for 15, 16, 17 … dBZ. Weaker echoes differ in their transparency.
  const HEX = '88ddee6cd1eb51c5e836bae51baee200a3e0009ad50091ca0088bf007fb40077aa0070a300699c006295005b8e005588005180004e78004a70004768ffee00ffe000ffd200ffc500ffb700ffaa00ff9f00ff9500ff8b00ff8100ff4400f23600e62800d91b00cd0d00c10000a800008f00007600005d0000ffaaffff9fffff95ffff8bffff81ffff77ffff6cffff62ffff58ffff4effffffff', ALPHA = { 0x82: 8, 0x8c: 9, 0x96: 10, 0xa0: 11, 0xaa: 12, 0xb4: 13, 0xbe: 14 };
  const rate = (z) => Math.pow(Math.pow(10, z / 10) / 200, 1 / 1.6); // Marshall-Palmer: echo to mm per hour
  const lut = new Map(), alpha = new Float32Array(256); for (let i = 0; i * 6 < HEX.length; i++) { const k = parseInt(HEX.substr(i * 6, 6), 16); if (!lut.has(k)) lut.set(k, Math.sqrt(rate(Z1 + i))); } for (const a in ALPHA) alpha[a] = Math.sqrt(rate(ALPHA[a])); for (let a = 1, l = 0; a < 255; a++) { if (alpha[a]) l = alpha[a]; else alpha[a] = l; }
  // LibreWXR draws in steps of 5 dBZ. Each colour stands for the middle of its step.
  const steps = new Map(Object.entries({ '88ddee': 17, '0099cc': 22, '0077aa': 27, '005588': 32, 'ffee00': 37, 'ffaa00': 42, 'ff7700': 47, 'ff4400': 52, '990000': 57 }).map(([h, z]) => [parseInt(h, 16), Math.sqrt(rate(z))]));
  function canvas(w, h) { if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(w, h); const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
  const picture = (url) => load(url).catch(() => new Promise((ok) => setTimeout(ok, 700)).then(() => load(url)));
  async function load(url) { const ac = new AbortController(), tm = setTimeout(() => ac.abort(), 12000); try { const r = await fetch(url, { signal: ac.signal }); if (!r.ok) throw new Error('HTTP ' + r.status); return await createImageBitmap(await r.blob()); } finally { clearTimeout(tm); } }
  function pixels(im) { const c = canvas(im.width, im.height), x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(im, 0, 0); return x.getImageData(0, 0, im.width, im.height).data; }
  /* sqrt(mm per hour) for every pixel, written into "out" (width ow) at ox, oy */
  function decode(im, out, ow, ox, oy, table) { const d = pixels(im), w = im.width, h = im.height, lut_ = table || lut; let last = -1, v = 0; for (let y = 0; y < h; y++) { let o = (oy + y) * ow + ox, q = y * w * 4; for (let x = 0; x < w; x++, o++, q += 4) { const a = d[q + 3]; if (!a) continue; if (a < 250) { out[o] = alpha[a]; continue; } const k = d[q] << 16 | d[q + 1] << 8 | d[q + 2]; if (k !== last) { last = k; v = lut_.get(k) || 0; } out[o] = v; } } }
  const idx = {}; async function index(now, from) {
    const s = from || 'rv'; if (idx[s] && now - idx[s].at < 2 * 6e4) return idx[s]; const ac = new AbortController(), tm = setTimeout(() => ac.abort(), 12000); try { const r = await fetch(INDEX[s], { cache: 'no-store', signal: ac.signal }); if (!r.ok) throw new Error('HTTP ' + r.status); const j = await r.json(); return (idx[s] = { at: now, host: j.host, past: j.radar.past.map((f) => ({ t: f.time * 1000 - (s === 'rv' ? LATE : 0), path: f.path })) }); } finally { clearTimeout(tm); }
  }

  /* Rain at one place from now on, every 5 minutes: from RainViewer, or if that fails from the radar of Europe. Returns null where no radar looks. */
  const known = {};
  async function at(lat, lon, now) {
    let oops = null; try { const r = await fromTiles(lat, lon, now); if (r) return r; } catch (e) { oops = e; }
    if (root.Opera && root.Opera.inside(lat, lon)) { const a = await root.Opera.around(lat, lon, now); if (a) return line(a.pics, a.n, a.km, a.x * a.km, a.y * a.km, now, 'eu'); } if (oops) throw oops; return null;
  }
  function line(pics, n, km, X, Y, now, src) { const P = root.Flow.prepare(pics, n, n, km), t0 = P.t, r = root.Flow.point(P, X, Y, Math.ceil((now - t0) / 3e5) * 5 + 125, 5); return { t: t0, src, u: r.u, v: r.v, q: r.q, steps: r.steps.map((s) => ({ t: t0 + s.m * 6e4, mm: s.mm })).filter((s) => s.t > now - 5 * 6e4).slice(0, 25) }; }
  async function fromTiles(lat, lon, now) {
    const ix = await index(now), q = lat.toFixed(4) + '/' + lon.toFixed(4), last = ix.past.slice(-4); if (last.length < 3 || now - last[last.length - 1].t > 30 * 6e4) return null;
    if (known[q] == null) { const d = pixels(await picture(`${ix.host}/v2/coverage/0/256/6/${q}/0/0_0.png`)); known[q] = d[(128 * 256 + 128) * 4 + 3] < 128; } if (!known[q]) return null;
    // one older picture may be missing, the newest may not
    const pics = (await Promise.all(last.map(async (f, i) => { try { const a = new Float32Array(65536); decode(await picture(`${ix.host}${f.path}/256/5/${q}/2/0_0.png`), a, 256, 0, 0); return { f: a, t: f.t }; } catch (e) { if (i === last.length - 1) throw e; return null; } }))).filter(Boolean); if (pics.length < 3) return null;
    const km = 40075 * Math.cos(lat * Math.PI / 180) / 8192; return line(pics, 256, km, 128 * km, 128 * km, now, 'rv');
  }

  // An estimate should not look sharper than it is: mean over 2r + 1 pixels, twice in both directions.
  function soft(f, w, h, r) { const g = new Float32Array(Math.max(w, h)); for (let k = 0; k < 2; k++) { for (let y = 0; y < h; y++) line_(y * w, 1, w); for (let x = 0; x < w; x++) line_(x, w, h); }
    function line_(o, st, n) { let s = 0; for (let i = 0; i < n; i++) g[i] = f[o + i * st]; for (let i = -r; i < n + r; i++) { if (i + r < n) s += g[i + r]; if (i - r - 1 >= 0) s -= g[i - r - 1]; if (i >= 0 && i < n) f[o + i * st] = Math.max(0, s) / (2 * r + 1); } } }
  /* nx x ny tiles of 512 pixels from RainViewer or LibreWXR */
  async function tiled(o, src) {
    const ix = await index(o.now, src), w = o.nx * 512, h = o.ny * 512, n = 1 << o.z, list = ix.past.slice(-6), tiles = []; if (!list.length || o.now - list[list.length - 1].t > 45 * 6e4) throw new Error('old'); for (let y = 0; y < o.ny; y++) for (let x = 0; x < o.nx; x++) if (o.y + y >= 0 && o.y + y < n) tiles.push([x, y, ((o.x + x) % n + n) % n, o.y + y]);
    const dark = new Uint8Array(w * h), cov = src === 'sat' ? null : Promise.all(tiles.map(async ([x, y, tx, ty]) => { const im = await picture(`${ix.host}/v2/coverage/0/512/${o.z}/${tx}/${ty}/0/0_0.png`), d = pixels(im); for (let j = 0; j < 512; j++) for (let i = 0; i < 512; i++) if (d[(j * 512 + i) * 4 + 3] > 127) dark[(y * 512 + j) * w + x * 512 + i] = 1; })).catch(() => {});
    const get = async (k) => { const f = new Float32Array(w * h); let bad = 0; await Promise.all(tiles.map(async ([x, y, tx, ty]) => { try { decode(await picture(`${ix.host}${list[k].path}/512/${o.z}/${tx}/${ty}/2/0_0.png`), f, w, x * 512, y * 512, src === 'sat' ? steps : null); } catch (e) { bad++; } })); if (bad === tiles.length) throw new Error('no pictures'); if (src === 'sat') soft(f, w, h, 3 << Math.max(0, o.z - 5)); return { f, bad }; };
    const lat = Math.atan(Math.sinh(Math.PI * (1 - 2 * (o.y + o.ny / 2) / n))); return { list, w, h, dark, cov, get, coarse: o.z < 4, km: 40075 * Math.cos(lat) / n / 512 };
  }

  /* The map. Calls plan(list, src) and then give(t, kind, Uint8Array) for each picture, value = sqrt(mm/h) * 23, 255 = no radar here.
     o.order: which sources to try. One that has no radar at the middle of the map (o.cx, o.cy: 0..1) hands over to the next. */
  async function area(o, give, plan, stopped) {
    let oops = null; for (const s of o.order) { if (stopped()) return; const src = s.replace('!', ''), force = s.endsWith('!'); try { return await draw(src, force, src === 'eu' ? Object.assign({ now: o.now }, o.eu) : Object.assign({ now: o.now }, o.tiles), give, plan, stopped); } catch (e) { oops = oops || e; } } throw oops || new Error('no source');
  }
  async function draw(src, force, o, give, plan, stopped) {
    const S = src === 'eu' ? await root.Opera.source(o) : await tiled(o, src), { list, w, h, dark } = S; if (stopped()) return; const end = list[list.length - 1].t;
    const bytes = (f) => { const b = new Uint8Array(w * h); for (let i = 0; i < b.length; i++) { const v = f[i]; b[i] = v > 0.3 ? Math.min(254, v * 23) : dark[i] ? 255 : 0; } return b; };
    const pics = []; for (let k = list.length - 1; k >= 0; k--) {
      if (stopped()) return; let r = null; try { r = await S.get(k); } catch (e) { if (k === list.length - 1) throw e; continue; }
      if (k === list.length - 1) { await S.cov; if (stopped()) return; if (!force && src !== 'sat' && dark[Math.floor(o.cy * h) * w + Math.floor(o.cx * w)]) throw new Error('no radar here'); plan(list.map((f) => [f.t, 'measured']).concat(S.coarse ? [] : Array.from({ length: 12 }, (_, i) => [end + (i + 1) * 6e5, 'flow'])), src); }
      give(list[k].t, 'measured', bytes(r.f)); if (!r.bad && pics.length < 4) pics.unshift({ f: r.f, t: list[k].t });
    }
    if (pics.length < 3 || S.coarse || stopped()) return; // too coarse for a forecast
    const k = S.km > 2.2 ? 1 : 2; // motion from pictures of about 3 km per pixel
    const half = (f) => { if (k === 1) return f; const W = w >> 1, H = h >> 1, q = new Float32Array(W * H); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = 2 * y * w + 2 * x; q[y * W + x] = (f[i] + f[i + 1] + f[i + w] + f[i + w + 1]) / 4; } return q; };
    const P = root.Flow.prepare(pics.map((p) => ({ f: half(p.f), t: p.t })), Math.floor(w / k), Math.floor(h / k), S.km * k), F = root.Flow.field(P, 14, 70); if (!F.ok || stopped()) return;
    const fine = { w, h, km: S.km }, now = pics[pics.length - 1], out = new Float32Array(w * h); for (let m = 10; m <= 120; m += 10) { if (stopped()) return; give(now.t + m * 6e4, 'flow', bytes(root.Flow.move(fine, F, now.f, m / 60, out))); await new Promise((ok) => setTimeout(ok, 0)); }
  }
  root.Rain = { at, area, index, decode, rate };
})(typeof window === 'undefined' ? self : window);
