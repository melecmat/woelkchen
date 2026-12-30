// Weather by height for any area. Runs in the browser (window.Model) and in Node (module.exports).
// All times are hours since 1970 (UTC). x, y are metres east and north of the middle of the area.
(function (root) {
  'use strict';
  const Seen = root.Seen || require('./seen.js');
  const rad = Math.PI / 180, R = 6378137, LAPSE = 0.006, BW = 430, VS = 14000; // VS: 1000 m of height count like 14 km of distance
  const merc = (la) => Math.asinh(Math.tan(la * rad));
  let la0 = 0, lo0 = 0, k0 = 1;
  const origin = (la, lo) => { la0 = la; lo0 = lo; k0 = Math.cos(la * rad); };
  const proj = (la, lo) => [R * k0 * (lo - lo0) * rad, R * k0 * (merc(la) - merc(la0))];
  const geo = (x, y) => [Math.atan(Math.sinh(y / (R * k0) + merc(la0))) / rad, x / (R * k0) / rad + lo0];
  const at = (s, t, k) => { let a = 0, b = s.length - 1; if (b < 0 || t < s[0][0] - 1e-6 || t > s[b][0] + 1e-6) return null; while (b - a > 1) { const m = a + b >> 1; s[m][0] <= t ? a = m : b = m; } const p = s[a], q = s[b], f = q[0] === p[0] ? 0 : (t - p[0]) / (q[0] - p[0]); return p[k] + (q[k] - p[k]) * Math.min(1, Math.max(0, f)); };
  const clampAt = (s, t, k) => at(s, Math.max(s[0][0], Math.min(s[s.length - 1][0], t)), k);

  /* w.cells: [{lat, lon, z, e, s: [[hour, T, wind km/h, from °, cloud %, mm/h, low %, higher %, risk %, gust]]}]   e: 0 in a valley, 1 on a free summit
     w.air: [{lat, lon, s: [[hour, base, top]], lv: [[hour, z, T, wind, z, T, wind, …]]}], w.obs: [{name, lat, lon, z, t, h, ceil}]
     w.seen: what the satellite saw last, w.past: the same for the hours before (seen.js) */
  function build(w) {
    const cells = w.cells.map((c) => { const [x, y] = proj(c.lat, c.lon), s = c.s.filter((r) => isFinite(r[1] + r[2])).map((r) => [r[0], r[1], r[2], -Math.sin((r[3] || 0) * rad), -Math.cos((r[3] || 0) * rad), r[4] || 0, r[5] || 0, r[6], r[7] || 0, r[8] == null ? NaN : r[8], r[9] || 0]); return Object.assign({}, c, { x, y, s }); });
    const T0 = Math.max(...cells.map((c) => c.s[0][0])), T1 = Math.min(...cells.map((c) => c.s[c.s.length - 1][0]));
    // measurements from just before the forecast begins: the course of the next day, carried back
    cells.forEach((c) => { const first = c.s[0]; for (let i = 1; i <= 3; i++) { const p = at(c.s, first[0] - i + 24, 1), q = at(c.s, first[0] + 24, 1); if (p != null && q != null) c.s.unshift([first[0] - i, first[1] + p - q, ...first.slice(2)]); } });
    const air = (w.air || []).map((a) => { const [x, y] = proj(a.lat, a.lon); return Object.assign({}, a, { x, y }); });
    // the free atmosphere above the middle of the area
    const lv = air.length && air[0].lv && air[0].lv.length ? air[0].lv : null;
    const free = (z, t) => { if (!lv || t > lv[lv.length - 1][0]) return null; const n = (lv[0].length - 1) / 3; let p = null; for (let i = 0; i < n; i++) { const h = clampAt(lv, t, 1 + 3 * i); if (!isFinite(h)) continue; const q = [h, clampAt(lv, t, 2 + 3 * i), clampAt(lv, t, 3 + 3 * i)]; if (h >= z) { if (!p) return null; const f = (z - p[0]) / (h - p[0]); return [p[1] + (q[1] - p[1]) * f, p[2] + (q[2] - p[2]) * f]; } p = q; } return null; };
    function anchors(t) {
      return cells.map((a) => { let T = at(a.s, t, 1), W = at(a.s, t, 2); if (T == null) return null; let sp = 0;
        // Free summits follow the air around them, valleys at the same height do not (checked against 100 Austrian stations)
        if (a.z > 900 && a.e > 0.05) { const f = free(a.z, t); if (f) { const q = 0.45 * a.e; sp = Math.abs(T - f[0]) / 2; T += (f[0] - T) * q; W = Math.max(W, W + (f[1] - W) * a.e * 0.8); } }
        return { x: a.x, y: a.y, z: a.z, T, W, sx: at(a.s, t, 3), sy: at(a.s, t, 4), cl: at(a.s, t, 5), p: at(a.s, t, 6), pr: at(a.s, t, 9), sp }; }).filter(Boolean);
    }
    const top = Math.max(...cells.map((c) => c.z)) + 300, bot = Math.min(...cells.map((c) => c.z)) - 300;
    function profile(A) { // line through the anchors, weighted by nearness in height
      const step = 20, n = Math.ceil((top - bot) / step) + 2, o = new Float32Array(n);
      for (let i = 0; i < n; i++) { const z = bot + i * step; let s = 0, sz = 0, st = 0, szz = 0, szt = 0; for (const a of A) { const u = (a.z - z) / BW, g = Math.exp(-u * u / 2) + 1e-5, d = a.z - z; s += g; sz += g * d; st += g * a.T; szz += g * d * d; szt += g * d * a.T; } const D = s * szz - sz * sz, sl = D > 1 ? Math.max(-0.0105, Math.min(0.004, (s * szt - sz * st) / D)) : -LAPSE; o[i] = (st - sl * sz) / s; }
      return (z) => { const f = Math.max(0, Math.min(n - 1.001, (z - bot) / step)), i = f | 0; return o[i] + (o[i + 1] - o[i]) * (f - i); };
    }
    const wt = (a, x, y, z) => 1 / ((a.x - x) ** 2 + (a.y - y) ** 2 + ((a.z - z) * VS / 1000) ** 2 + 4e6);
    const memo = new Map();
    function field(t) { t = Math.round(t * 4) / 4; let f = memo.get(t); if (f) return f; const A = anchors(t), P = profile(A); A.forEach((a) => { a.r = a.T - P(a.z); }); f = { t, A, P }; if (memo.size > 400) memo.clear(); memo.set(t, f); return f; }
    function base(x, y, z, t) { const f = field(t); let s = 0, r = 0; for (const a of f.A) { const g = wt(a, x, y, z); s += g; r += g * a.r; } return f.P(z) + r / s; }
    // measurements pull the forecast towards them, near them and for the next hours
    const st = (w.obs || []).map((s) => { const [x, y] = proj(s.lat, s.lon); return Object.assign({}, s, { x, y }); }).filter((s) => s.h >= T0 - 3.1 && s.h <= T1);
    st.forEach((s) => { s.m = base(s.x, s.y, s.z, s.h); s.d = Math.max(-8, Math.min(8, s.t - s.m)); });
    // (how far they reach was fitted on 92 Austrian stations over 12 days: 25 km, and 1000 m of height count like 90 km)
    const W0 = 1 / (25e3 ** 2), near = (q, x, y, z) => 1 / ((q.x - x) ** 2 + (q.y - y) ** 2 + ((q.z - z) * 90) ** 2 + 4e7), corr = (x, y, z, skip) => { let s = W0, r = 0; for (const q of st) { if (q === skip) continue; const g = near(q, x, y, z); s += g; r += g * q.d; } return r / s; };
    const tobs = st.length ? st.reduce((a, s) => a + s.h, 0) / st.length : 0, fade = (t) => (st.length ? Math.exp(-Math.abs(t - tobs) / 12) : 0);
    // a thermometer that disagrees strongly with all its neighbours stands in the sun, in a cold hole or is broken
    if (st.length >= 8) { const odd = new Set(st.filter((s) => Math.abs(s.t - s.m - corr(s.x, s.y, s.z, s)) > 5.5)); if (odd.size && odd.size < st.length / 4) for (let i = st.length - 1; i >= 0; i--) if (odd.has(st[i])) st.splice(i, 1); }
    let e0 = 0, e1 = 0; st.forEach((s) => { s.loo = s.m + corr(s.x, s.y, s.z, s); e0 += Math.abs(s.t - s.m); e1 += Math.abs(s.t - s.loo); });
    const err = { n: st.length, raw: e0 / (st.length || 1), loo: e1 / (st.length || 1) };

    /* clouds */
    const low = cells.filter((c) => isFinite(c.s[c.s.length - 1][7])), have = air.filter((a) => a.s && a.s.length > 1), endC = have.length ? Math.min(...have.map((c) => c.s[c.s.length - 1][0])) : 0, skies = new Map();
    const mean = (L, x, y, e, k) => { let s = 0, r = 0; for (const a of L) { const g = 1 / ((a.x - x) ** 2 + (a.y - y) ** 2 + e * e); s += g; r += g * a[k]; } return r / s; };
    function sky(t) { t = Math.round(t * 4) / 4; let v = skies.get(t); if (v) return v; v = { air: have.map((c) => ({ x: c.x, y: c.y, b: clampAt(c.s, t, 1), o: clampAt(c.s, t, 2) })), low: low.map((c) => ({ x: c.x, y: c.y, c: clampAt(c.s, t, 7), h: clampAt(c.s, t, 8) })) }; if (skies.size > 400) skies.clear(); skies.set(t, v); return v; }
    const ceil = have.length ? st.filter((s) => s.ceil > 0).map((s) => ({ x: s.x, y: s.y, h: s.h, name: s.name, obs: s.ceil, m: mean(sky(s.h).air, s.x, s.y, 9e3, 'b') })) : [];
    ceil.forEach((c) => { c.d = Math.max(-1200, Math.min(1200, c.obs - c.m)); });
    // What was seen, minus what the models had said for that moment. On islands in the trade wind that helps for a day, elsewhere for some hours (both fitted on 12 days).
    const isle = w.isle, NG = 24, sees = []; const raw = (x, y, t) => { const v = sky(t); return [mean(v.low, x, y, 5e3, 'c'), mean(v.low, x, y, 5e3, 'h'), mean(v.air, x, y, 9e3, 'b'), mean(v.air, x, y, 9e3, 'o')]; };
    const off = w.seen && w.seen.how === 'land' && w.seen.z ? Math.max(-700, Math.min(700, w.seen.top - w.seen.z)) : 0; // the height layer is coarse: what the land said better counts for the hours before, too
    const compare = (w0) => {
      const q = w0 === w.seen || !w0.top ? w0 : Object.assign({}, w0, { top: w0.top + off }), h = q.half, dl = new Float32Array(NG * NG), dh = new Float32Array(NG * NG), dt = new Float32Array(NG * NG), blind = []; let said = 0;
      for (let k = 0; k < NG * NG; k++) { const [l, u, lo, up] = raw(h * (2 * (k % NG + 0.5) / NG - 1), -h * (2 * ((k / NG | 0) + 0.5) / NG - 1), q.t); said += 100 - (100 - l) * (100 - u) / 100; if (q.top) dt[k] = Math.max(-2500, Math.min(2500, q.top - Math.max(up, lo + 150))); if (q.c[k] < 0) { blind.push(k); continue; } const c = q.c[k] / 100, f = q.l[k] >= 0 ? q.l[k] / 100 : l + u > 0 ? l / (l + u * (1 - l / 100)) : 1; dl[k] = 100 * c * f + c * (1 - f) * l - l; dh[k] = 100 * c * (1 - f) - u; } // under high clouds the low ones stay as calculated
      // where the satellite is not sure, the difference seen around it counts
      const sure = new Set(blind); for (const k of blind) { let g = 0, a = 0, b = 0; for (let n = 0; n < NG * NG; n++) if (!sure.has(n)) { const e = 1 / ((n % NG - k % NG) ** 2 + ((n / NG | 0) - (k / NG | 0)) ** 2) ** 2; g += e; a += e * dl[n]; b += e * dh[n]; } if (g) { dl[k] = a / g; dh[k] = b / g; } }
      let mt = 0; if (q.top) for (let k = 0; k < NG * NG; k++) mt += (q.top - dt[k]) / NG / NG; return { t: q.t, half: h, dl, dh, dt, all: q.all, said: said / NG / NG, how: q.how, top: q.top, mt };
    };
    if (low.length && have.length) for (const q of (w.past || []).filter((q) => q.c && q.t >= T0 - 1 && !(w.seen && q.t > w.seen.t - 0.4)).concat(w.seen || []).sort((a, b) => a.t - b.t)) sees.push(compare(q));
    const see = sees[sees.length - 1] || null, when = sees.map((q) => q.t), tops = sees.filter((q) => q.top); if (tops.length) for (const q of sees) if (!q.top) q.dt = tops.reduce((a, b) => (Math.abs(b.t - q.t) < Math.abs(a.t - q.t) ? b : a)).dt;
    const sight = (t) => sees.reduce((a, b) => (Math.abs(b.t - t) < 1.5 && (!a || Math.abs(b.t - t) <= Math.abs(a.t - t)) ? b : a), null); // the picture next to that hour
    const grid = (a, x, y) => { const u = Math.max(0, Math.min(NG - 1.001, (x / see.half + 1) / 2 * NG - 0.5)), v = Math.max(0, Math.min(NG - 1.001, (1 - y / see.half) / 2 * NG - 0.5)), i = u | 0, j = v | 0, f = u - i, g = v - j, k = j * NG + i; return (a[k] * (1 - f) + a[k + 1] * f) * (1 - g) + (a[k + NG] * (1 - f) + a[k + NG + 1] * f) * g; };
    const told = see || !low.length || !have.length ? [] : st.filter((s) => s.cov != null).map((s) => ({ x: s.x, y: s.y, h: s.h, d: s.cov - raw(s.x, s.y, s.h)[0] })), pct = (v) => Math.max(0, Math.min(100, v));
    function clouds(x, y, t) {
      if (!have.length || !low.length || t > endC + 3) return null; const v = sky(t); let b = mean(v.air, x, y, 9e3, 'b'); const o = mean(v.air, x, y, 9e3, 'o');
      if (ceil.length) { let s = 1 / (35e3 ** 2), r = 0; for (const q of ceil) { const g = 1 / ((q.x - x) ** 2 + (q.y - y) ** 2 + 1e6); s += g; r += g * q.d; } b += r / s * Math.exp(-Math.abs(t - tobs) / (w.sea ? 24 : 8)); }
      let c = mean(v.low, x, y, 5e3, 'c'), h = mean(v.low, x, y, 5e3, 'h'), top = Math.max(o, b + 150);
      if (see) { for (const [i, f] of Seen.share(when, t, isle)) { c += f * grid(sees[i].dl, x, y); if (tops.length) top += f * grid(sees[i].dt, x, y); } for (const [i, f] of Seen.share(when, t, false)) h += f * grid(sees[i].dh, x, y); c = pct(c); h = pct(h); if (tops.length) b = Math.min(b, top - 120); }
      else if (told.length) { let s = 1 / (25e3 ** 2), r = 0; for (const q of told) { const g = 1 / ((q.x - x) ** 2 + (q.y - y) ** 2 + 4e6); s += g; r += g * q.d * Seen.last(t - q.h, isle); } c = pct(c + r / s); }
      return { base: b, top: Math.max(top, b + 120), cover: c, high: h };
    }
    const wet = (p, z, c) => (c && c.cover >= 20 && z > c.top + 100 && c.high < 50 ? 0 : p); // no rain above the clouds it falls from
    const chill = (T, W) => (T <= 10 && W > 4.8 ? Math.min(T, 13.12 + 0.6215 * T - 11.37 * W ** 0.16 + 0.3965 * T * W ** 0.16) : T);
    function query(x, y, z, t) {
      const f = field(t); let s = 0, r = 0, W = 0, sx = 0, sy = 0, cl = 0, p = 0, pr = 0, ps = 0; for (const a of f.A) { const g = wt(a, x, y, z); s += g; r += g * a.r; W += g * a.W; sx += g * a.sx; sy += g * a.sy; cl += g * a.cl; p += g * a.p; if (isFinite(a.pr)) { pr += g * a.pr; ps += g; } }
      const c = clouds(x, y, t), T = f.P(z) + r / s + corr(x, y, z) * fade(t), dry = wet(1, z, c) === 0; W /= s;
      return { T, W, F: chill(T, W), dir: (Math.atan2(-sx, -sy) / rad + 360) % 360, cloud: cl / s, rain: dry ? 0 : p / s, risk: ps ? (dry ? 0 : pr / ps) : null, sky: c, at: c && c.cover >= 30 ? (z < c.base ? 'under' : z > c.top ? 'over' : 'in') : '' };
    }
    return { T0, T1, cells, st, free, field, fade, corr, query, chill, err, wt, tobs, base, clouds, wet, ceil, see, sees, sight, hasSky: have.length > 0 && low.length > 0 };
  }
  root.Model = { build, proj, geo, origin }; if (typeof module !== 'undefined') module.exports = root.Model;
})(typeof window !== 'undefined' ? window : globalThis);
