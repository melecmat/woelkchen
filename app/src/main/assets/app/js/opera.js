/* The official radar picture of Europe (EUMETNET OPERA, CC BY 4.0). The files hold the whole continent, so only the squares that are
   needed are read. Values come out as in rain.js: sqrt(mm per hour) * 23, 255 = no radar here. The same is in Opera.java. */
(function (root) {
  'use strict';
  const B = 'https://s3.r1.cloud.eumetsat.int/openradar-24h/', S = 512, W = 3800, H = 4400;
  /* ---------- where is a place in the picture? Lambert azimuthal equal-area around 55 N, 10 E, in km from the top left corner ---------- */
  const E2 = 0.00669437999014, E = Math.sqrt(E2), D = Math.PI / 180, A = 6378.137, qs = (p) => { const s = Math.sin(p); return (1 - E2) * (s / (1 - E2 * s * s) - Math.log((1 - E * s) / (1 + E * s)) / (2 * E)); };
  const QP = qs(Math.PI / 2), RQ = A * Math.sqrt(QP / 2), B1 = Math.asin(qs(55 * D) / QP), SB = Math.sin(B1), CB = Math.cos(B1), DD = A * Math.cos(55 * D) / Math.sqrt(1 - E2 * Math.sin(55 * D) ** 2) / (RQ * CB);
  function xy(lat, lon) { const b = Math.asin(Math.min(1, qs(lat * D) / QP)), l = (lon - 10) * D, s = Math.sin(b), c = Math.cos(b), k = RQ * Math.sqrt(2 / (1 + SB * s + CB * c * Math.cos(l))); return [1950 + k * DD * c * Math.sin(l), 2100 - k / DD * (CB * s - SB * c * Math.cos(l))]; }
  const inside = (lat, lon) => { if (!(lat > 30 && lat < 74 && lon > -40 && lon < 60)) return false; const [x, y] = xy(lat, lon); return x > 0 && y > 0 && x < W && y < H; };

  /* ---------- reading ---------- */
  async function get(url, from, to) { const ac = new AbortController(), tm = setTimeout(() => ac.abort(), 15000); try { const r = await fetch(url, from == null ? { signal: ac.signal, cache: 'no-store' } : { signal: ac.signal, headers: { Range: `bytes=${from}-${to}` } }); if (!r.ok) throw new Error('HTTP ' + r.status); return from == null ? await r.text() : r.status === 200 ? (await r.arrayBuffer()).slice(from, to + 1) : await r.arrayBuffer(); } finally { clearTimeout(tm); } }
  const p2 = (n) => String(n).padStart(2, '0'), day = (d) => `${d.getUTCFullYear()}/${p2(d.getUTCMonth() + 1)}/${p2(d.getUTCDate())}/OPERA/COMP/`;
  let seen = null;
  async function list(now) { // the pictures of the last 80 minutes, oldest first
    if (seen && now - seen.at < 6e4 && now >= seen.at) return seen.l; const d0 = new Date(now - 80 * 6e4), days = [...new Set([day(d0), day(new Date(now))])], from = `${day(d0)}OPERA@${d0.toISOString().slice(0, 16).replace(/[-:]/g, '')}`, l = [];
    for (const d of days) { const x = await get(`${B}?list-type=2&prefix=${d}&start-after=${from}`); for (const m of x.matchAll(/<Key>([^<]*OPERA@(\d{4})(\d\d)(\d\d)T(\d\d)(\d\d)@0@DBZH\.tiff)<\/Key>/g)) l.push({ t: Date.UTC(m[2], m[3] - 1, m[4], m[5], m[6]), url: B + m[1] }); }
    l.sort((a, b) => a.t - b.t); seen = { at: now, l }; return l;
  }
  /* The head of a file says where each square lies, for the full picture (1 km) and for smaller ones (2, 4, 8, 16 km). */
  function parse(buf) {
    const v = new DataView(buf); if (v.getUint16(0, true) !== 0x4949 || v.getUint16(2, true) !== 42) throw new Error('not a picture'); const pages = []; let o = v.getUint32(4, true);
    while (o && pages.length < 8) { const n = v.getUint16(o, true), g = {}; for (let i = 0; i < n; i++) { const e = o + 2 + i * 12, tag = v.getUint16(e, true), ty = v.getUint16(e + 2, true), c = v.getUint32(e + 4, true); if (tag !== 256 && tag !== 257 && tag !== 259 && tag !== 277 && tag !== 322 && tag !== 324 && tag !== 325) continue; const z = ty === 3 ? 2 : 4, at = c * z > 4 ? v.getUint32(e + 8, true) : e + 8; g[tag] = Array.from({ length: c }, (_, k) => (z === 2 ? v.getUint16(at + k * 2, true) : v.getUint32(at + k * 4, true))); } if (g[322][0] !== S || g[259][0] !== 8 && g[259][0] !== 32946) throw new Error('new format'); pages.push({ w: g[256][0], h: g[257][0], nx: Math.ceil(g[256][0] / S), n: g[277] ? g[277][0] : 1, off: g[324], len: g[325] }); o = v.getUint32(o + 2 + n * 12, true); }
    return pages;
  }
  const heads = new Map(), parts = new Map(), LOW = 8, rate = (z) => Math.pow(Math.pow(10, z / 10) / 200, 1 / 1.6);
  const cap = (m, n) => { while (m.size > n) m.delete(m.keys().next().value); }, once = (m, k, f) => { if (!m.has(k)) { const p = f(); m.set(k, p); p.catch(() => m.delete(k)); } return m.get(k); };
  const head = (url) => { cap(heads, 24); return once(heads, url, async () => parse(await get(url, 0, 16383))); };
  async function square(buf, n) { // one square: numbers of 4 bytes, "n" for each pixel, the first is the echo in dBZ
    const f = new Float32Array(await new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer()), o = new Uint8Array(S * S); for (let i = 0; i < o.length; i++) { const z = f[i * n]; if (z >= LOW) o[i] = Math.min(254, Math.sqrt(rate(z)) * 23 + 0.5); else if (z < -1e5) o[i] = 255; } return o;
  }
  /* A window of picture "p" (0: 1 km, 1: 2 km ...), x y w h in its pixels. Squares outside the picture count as "no radar". */
  async function window_(url, p, x, y, w, h) {
    const g = (await head(url))[p], out = new Uint8Array(w * h).fill(255), need = []; cap(parts, 90);
    for (let j = Math.max(0, Math.floor(y / S)); j * S < Math.min(g.h, y + h); j++) for (let i = Math.max(0, Math.floor(x / S)); i * S < Math.min(g.w, x + w); i++) { const k = j * g.nx + i; if (g.len[k]) need.push({ i, j, k }); }
    const miss = need.filter((q) => !parts.has(url + p + '/' + q.k)).sort((a, b) => g.off[a.k] - g.off[b.k]), runs = []; for (const q of miss) { const r = runs[runs.length - 1], a = g.off[q.k], z = a + g.len[q.k]; if (r && a - r.to < 2048) { r.to = z; r.q.push(q); } else runs.push({ from: a, to: z, q: [q] }); } // neighbours in one go
    for (const r of runs) { const b = get(url, r.from, r.to - 1); for (const q of r.q) once(parts, url + p + '/' + q.k, async () => square((await b).slice(g.off[q.k] - r.from, g.off[q.k] - r.from + g.len[q.k]), g.n)); }
    await Promise.all(need.map(async (q) => { const s = await parts.get(url + p + '/' + q.k), X = q.i * S, Y = q.j * S; for (let b = Math.max(Y, y); b < Math.min(Y + S, y + h, g.h); b++) { const a0 = Math.max(X, x), a1 = Math.min(X + S, x + w, g.w); if (a1 > a0) out.set(s.subarray((b - Y) * S + a0 - X, (b - Y) * S + a1 - X), (b - y) * w + a0 - x); } }));
    return out;
  }
  // The newest pictures, "gap" minutes apart, oldest first. A missing one may be replaced by its neighbour.
  function pick(l, n, gap) { const o = [], end = l[l.length - 1]; for (let i = 0; i < n; i++) { const t = end.t - i * gap * 6e4, f = l.find((q) => q.t === t) || l.find((q) => Math.abs(q.t - t) <= 5 * 6e4); if (f && o[0] !== f) o.unshift(f); } return o; }

  /* ---------- for one place: four pictures of 800 x 800 km, 4 km fine ---------- */
  const none = new Set();
  async function around(lat, lon, now) {
    const key = lat.toFixed(3) + lon.toFixed(3); if (!inside(lat, lon) || none.has(key)) return null; const l = await list(now); if (!l.length || now - l[l.length - 1].t > 30 * 6e4) return null; const P = 2, K = 4, N = 200, [X, Y] = xy(lat, lon), x = Math.round(X / K) - N / 2, y = Math.round(Y / K) - N / 2, use = pick(l, 4, 10);
    const cx = X / K - 0.5 - x, cy = Y / K - 0.5 - y, newest = await window_(use[use.length - 1].url, P, x, y, N, N); if (newest[Math.round(cy) * N + Math.round(cx)] === 255) { none.add(key); return null; }
    const pics = (await Promise.all(use.map(async (f, i) => { try { return { q: i === use.length - 1 ? newest : await window_(f.url, P, x, y, N, N), t: f.t }; } catch (e) { return null; } }))).filter(Boolean); if (pics.length < 3) return null; // an older one may be missing
    return { n: N, km: K, x: cx, y: cy, pics: pics.map((p) => ({ t: p.t, f: Float32Array.from(p.q, (v) => (v === 255 ? 0 : v / 23)) })) };
  }

  /* ---------- for the map: o.b {w, e, s, n} drawn on w x h pixels ---------- */
  async function source(o) {
    const l = await list(o.now); if (!l.length || o.now - l[l.length - 1].t > 40 * 6e4) throw new Error('old'); const use = pick(l, 6, 10), { w, h, p, b } = o, K = 1 << p, my = (la) => Math.asinh(Math.tan(la * D)), y0 = my(b.n), y1 = my(b.s), st = 16, cw = Math.ceil(w / st) + 1, ch = Math.ceil(h / st) + 1, gx = new Float32Array(cw * ch), gy = new Float32Array(cw * ch); let x0 = 1e9, xa = -1e9, ya = 1e9, yb = -1e9;
    for (let j = 0; j < ch; j++) for (let i = 0; i < cw; i++) { const q = xy(Math.atan(Math.sinh(y0 + (y1 - y0) * (j * st + 0.5) / h)) / D, b.w + (b.e - b.w) * (i * st + 0.5) / w), X = q[0] / K - 0.5, Y = q[1] / K - 0.5; gx[j * cw + i] = X; gy[j * cw + i] = Y; x0 = Math.min(x0, X); xa = Math.max(xa, X); ya = Math.min(ya, Y); yb = Math.max(yb, Y); }
    x0 = Math.floor(x0) - 1; ya = Math.floor(ya) - 1; const ww = Math.ceil(xa) + 2 - x0, wh = Math.ceil(yb) + 2 - ya, dark = new Uint8Array(w * h);
    const get1 = async (k) => {
      const q = await window_(use[k].url, p, x0, ya, ww, wh), f = new Float32Array(w * h), last = k === use.length - 1;
      for (let y = 0; y < h; y++) { const j = y / st | 0, fy = y / st - j; for (let x = 0; x < w; x++) { const i = x / st | 0, fx = x / st - i, c = j * cw + i, a = (g) => (g[c] * (1 - fx) + g[c + 1] * fx) * (1 - fy) + (g[c + cw] * (1 - fx) + g[c + cw + 1] * fx) * fy, X = a(gx) - x0, Y = a(gy) - ya, u = X | 0, v = Y | 0, r = v * ww + u, A1 = q[r], B2 = q[r + 1], C = q[r + ww], E3 = q[r + ww + 1], sx = X - u, sy = Y - v, m = y * w + x;
        if (A1 === 255 || B2 === 255 || C === 255 || E3 === 255) { const z = q[(sy > 0.5 ? r + ww : r) + (sx > 0.5 ? 1 : 0)]; if (z === 255) { if (last) dark[m] = 1; } else f[m] = z / 23; continue; } if (A1 | B2 | C | E3) f[m] = ((A1 * (1 - sx) + B2 * sx) * (1 - sy) + (C * (1 - sx) + E3 * sx) * sy) / 23; } }
      return { f, bad: 0 };
    };
    return { list: use, w, h, km: 40075 * Math.cos((b.n + b.s) / 2 * D) * (b.e - b.w) / 360 / w, dark, cov: null, get: get1 };
  }
  const api = { xy, inside, list, head, parse, window: window_, around, source, pick }; if (typeof module !== 'undefined') module.exports = api; else root.Opera = api;
})(typeof window === 'undefined' ? (typeof self === 'undefined' ? globalThis : self) : window);
