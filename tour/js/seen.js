// What the satellite just saw: how much of the land lies under clouds, how high the clouds reach, and where mountains look out.
// EUMETSAT every 10 to 15 minutes, day and night, for Europe, Africa and Asia up to about 100° east. Elsewhere, or when it is not sure: false.
// Checked over 12 days: on the Canaries all models saw too few clouds (13 points of 100 too few), airports agree with the satellite.
'use strict'; (function (root) { const Seen = (() => {
  const H = 36e5, R = 6378137, rad = Math.PI / 180, merc = (la) => R * Math.asinh(Math.tan(la * rad)), B = 'https://view.eumetsat.int/geoserver/wms?service=WMS&version=1.3.0&request=GetMap&styles=&format=image/png&crs=EPSG:3857&layers=';
  const angle = (la, lo, c) => Math.acos(Math.cos(la * rad) * Math.cos((lo - c) * rad)) / rad, disc = (la, lo) => { const a = angle(la, lo, 0), b = angle(la, lo, 45.5); return Math.min(a, b) > 66 ? '' : a <= b ? 'msg_fes' : 'msg_iodc'; };
  async function pic(layer, t, b, w) { // the pixels, or an error when there is no picture for that time
    const ac = new AbortController(), tm = setTimeout(() => ac.abort(), 12000); try { const r = await fetch(`${B}${layer}&bbox=${b.map(Math.round).join()}&width=${w}&height=${w}&time=${new Date(t).toISOString().slice(0, 19)}Z`, { signal: ac.signal }), im = await createImageBitmap(await r.blob()), c = document.createElement('canvas'); c.width = c.height = w; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(im, 0, 0); return x.getImageData(0, 0, w, w).data; } finally { clearTimeout(tm); }
  }
  async function latest(layer, step, late, b, w) { let slow = 0; for (let k = 0; k < 4; k++) { const t = (Math.floor((Date.now() - late * 6e4) / (step * 6e4)) - k) * step * 6e4; try { return { t, d: await pic(layer, t, b, w) }; } catch (e) { if (e.name === 'AbortError' && !slow++) k--; else if (k === 3 || e.name === 'AbortError') throw e; } } }
  // the mask of one past moment (or of the quarter of an hour next to it), or the newest one
  async function mask(D, b, w, at) { if (at == null) return latest(D + ':clm', 15, 24, b, w); for (const k of [0, 15, -15]) try { return { t: at + k * 6e4, d: await pic(D + ':clm', at + k * 6e4, b, w) }; } catch (e) { if (k < 0 || e.name === 'AbortError') throw e; } }
  // colours of the layer "cloud top height" up to 3500 m, in steps of about 320 m (read from its legend)
  const LOW = [[1, 0, 1, 420], [43, 18, 13, 760], [75, 30, 13, 1090], [103, 47, 0, 1370], [141, 32, 24, 1610], [177, 0, 63, 1870], [199, 0, 120, 2140], [192, 0, 192, 2610], [174, 0, 206, 2740], [149, 0, 221, 2870], [111, 0, 238, 3210]];
  const height = (r, g, b) => { let m = 40, z = 9999; for (const c of LOW) { const d = Math.abs(c[0] - r) + Math.abs(c[1] - g) + Math.abs(c[2] - b); if (d < m) { m = d; z = c[3]; } } return z; };
  function read(clm, cth, w, x0, x1, y0, y1) { // share of clouds, share of low ones among them, their heights
    let n = 0, c = 0, l = 0, k = 0, h = 0; const z = []; for (let y = Math.max(0, Math.floor(y0)); y < Math.min(w, y1); y++) for (let x = Math.max(0, Math.floor(x0)); x < Math.min(w, x1); x++) { const i = (y * w + x) * 4; if (clm[i + 3] < 128) continue; n++; c += clm[i] / 255; if (cth && cth[i + 3] > 128) h++; if (cth && cth[i + 3] > 200 && clm[i] > 128) { const q = height(cth[i], cth[i + 1], cth[i + 2]); k++; if (q < 4000) { l++; z.push(q); } } } // The mask takes cold ground at night for clouds. Then the height layer stays empty, and we would rather know nothing (sure: false).
    return n ? { c: c / n, f: k ? l / k : -1, z, n, sure: !cth || c / n < 0.3 || h >= 0.5 * c } : null;
  }
  const sun = (la, lo, t) => { const d = new Date(t), day = (Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) - Date.UTC(d.getUTCFullYear(), 0, 0)) / 864e5, de = -23.44 * Math.cos(2 * Math.PI * (day + 10) / 365.25) * rad, h = ((t / H % 24) * 15 + lo - 180) * rad; return Math.asin(Math.sin(la * rad) * Math.sin(de) + Math.cos(la * rad) * Math.cos(de) * Math.cos(h)) / rad; };
  // Where brown and green land looks out of a grey sea of clouds, its lower edge is the top of the clouds. Snow and high clouds give no answer.
  function edge(L, d, w) {
    const a = L.lat * rad, o = L.lon * rad, s = [42164 - 6378 * Math.cos(a) * Math.cos(o), -6378 * Math.cos(a) * Math.sin(o), -6378 * Math.sin(a)], up = s[0] * Math.cos(a) * Math.cos(o) + s[1] * Math.cos(a) * Math.sin(o) + s[2] * Math.sin(a), px = -(-Math.sin(o) * s[0] + Math.cos(o) * s[1]) / up, py = -(-Math.sin(a) * Math.cos(o) * s[0] - Math.sin(a) * Math.sin(o) * s[1] + Math.cos(a) * s[2]) / up; // high land appears shifted away from the satellite
    const N = new Float64Array(60), C = new Float64Array(60), S = L.w * L.cell, need = 1.5e6 / L.cell ** 2; for (let i = 0; i < L.w; i++) for (let j = 0; j < L.w; j++) { const z = L.H[i * L.w + j]; if (!(z > 0)) continue; const x = Math.floor((j * L.cell + px * z) / S * w), y = Math.floor((i * L.cell - py * z) / S * w); if (x < 0 || y < 0 || x >= w || y >= w) continue; const k = (y * w + x) * 4, q = Math.min(59, z / 100 | 0); N[q]++; if (d[k] - d[k + 2] > 14) C[q]++; }
    const f = []; for (let q = 0; q < 60; q++) if (N[q] >= need) f.push([q * 100, C[q] / N[q]]); const mean = (v) => v.reduce((x, y) => x + y[1], 0) / v.length;
    for (let i = 1; i < f.length - 2; i++) if (f[i - 1][1] < 0.5 && f[i][1] >= 0.5) { const lo = f.slice(Math.max(0, i - 4), i), hi = f.slice(i + 1, i + 4); if (mean(lo.slice(0, Math.max(1, lo.length - 1))) < 0.3 && mean(hi) > 0.8) return Math.round(f[i - 1][0] + 50 + 100 * (0.5 - f[i - 1][1]) / (f[i][1] - f[i - 1][1])); } return null;
  }
  const NG = 24;
  /** The whole area of the Tour, now or at a past moment (ms): t in hours, c[] % covered and l[] % of the clouds that are low on a grid of 24 × 24 from the north-west (-1: not known), top in metres, z: top by the height layer alone */
  async function area(L, past) {
    const D = disc(L.lat, L.lon); if (!D) return false; const S = L.w * L.cell, h = S / 2 / Math.cos(L.lat * rad), X = R * L.lon * rad, Y = merc(L.lat), b = [X - h, Y - h, X + h, Y + h], w = Math.min(200, Math.max(48, Math.round(S / 1000)));
    const m = await mask(D, b, w, past), cth = await pic(D + ':cth', m.t, b, w).catch(() => null), all = read(m.d, cth, w, 0, w, 0, w); if (!all || all.n < w * w / 2 || !all.sure) return false; const c = [], l = [], q = 3500 / S * w;
    for (let i = 0; i < NG; i++) for (let j = 0; j < NG; j++) { const x = (j + 0.5) / NG * w, y = (i + 0.5) / NG * w, r = read(m.d, cth, w, x - q, x + q, y - q, y + q); c.push(r && r.sure ? Math.round(r.c * 100) : -1); l.push(r && r.f >= 0 ? Math.round(r.f * 100) : all.f >= 0 ? Math.round(all.f * 100) : -1); }
    const z = all.z.sort((p, r) => p - r); const mid = z.length > w * w * 0.06 ? z[z.length >> 1] : null; let top = mid, how = 'height'; if (past == null && D === 'msg_fes' && sun(L.lat, L.lon, m.t) > 5 && L.hi > 900) { try { const v = Math.min(400, Math.round(S / 500)), g = await latest('mtg_fd:rgb_geocolour', 10, 20, b, v), e = edge(L, g.d, v); if (e) { top = e; how = 'land'; } } catch (e) { /* the height layer has to do */ } }
    return { t: m.t / H, half: S / 2, c, l, top, z: mid, how, all: Math.round(all.c * 100) };
  }
  /** One place, now or at a past moment: {t, c share covered around it, low share of low clouds} */
  async function at(la, lo, past) { const D = disc(la, lo); if (!D) return null; const h = 7000 / Math.cos(la * rad), X = R * lo * rad, Y = merc(la), b = [X - h, Y - h, X + h, Y + h], m = await mask(D, b, 14, past), cth = await pic(D + ':cth', m.t, b, 14).catch(() => null), r = read(m.d, cth, 14, 0, 14, 0, 14); return r && r.n > 100 && r.sure ? { t: m.t, c: r.c, low: r.f } : null; }
  /** The last day, every other hour. get(ms) asks for one moment, have: what is known already. Moments without a clear answer stay as {slot, no: 1}. */
  async function past(get, have) {
    const now = root.__NOW || Date.now(), S = 2 * H, o = new Map((have || []).filter((q) => q.slot > now - 27 * H).map((q) => [q.slot, q])), todo = []; for (let t = Math.floor((now - 0.7 * H) / S) * S; t > now - 25.9 * H; t -= S) if (!o.has(t)) todo.push(t);
    const one = async () => { while (todo.length) { const t = todo.shift(); try { const q = await get(t); o.set(t, q ? Object.assign(q, { slot: t }) : { slot: t, no: 1 }); } catch (e) { if (e.name !== 'InvalidStateError') todo.length = 0; /* no network: later */ } } }; await Promise.all([one(), one(), one(), one()]); return [...o.values()].sort((a, b) => a.slot - b.slot);
  }
  // Islands in the trade wind: their clouds lie on the sea around them and stay for days. Canaries, Madeira, Azores, Cape Verde, Hawaii, Réunion
  const isle = (la, lo) => [[27.4, 29.5, -18.3, -13.2], [32.4, 33.2, -17.4, -16.2], [36.8, 39.8, -31.4, -24.9], [14.7, 17.3, -25.5, -22.5], [18.8, 22.4, -160.4, -154.7], [-21.5, -20.8, 55.1, 55.9]].some(([s, n, w, e]) => la > s && la < n && lo > w && lo < e);
  // How long the difference between seen and calculated clouds helps: on such islands for about a day, elsewhere for some hours (both fitted on 12 days).
  const last = (h, is) => { h = Math.abs(h); return is ? (0.5 + 0.5 * Math.exp(-h / 5)) * Math.max(0, Math.min(1, 1 - (h - 24) / 36)) : Math.exp(-((h / 4.4) ** 2)); };
  /** Which of the moments T (hours, in order) speak for hour t, and how loudly: [[index, weight], …]. Between two of them both do, after the last one it fades. */
  function share(T, t, is) { const n = T.length; if (!n) return []; if (t >= T[n - 1]) return [[n - 1, last(t - T[n - 1], is)]]; if (t <= T[0]) return [[0, last(T[0] - t, is)]]; let i = 0; while (T[i + 1] < t) i++; const g = T[i + 1] - T[i], f = (t - T[i]) / g, far = g > 5; return [[i, (1 - f) * (far ? last(t - T[i], is) : 1)], [i + 1, f * (far ? last(T[i + 1] - t, is) : 1)]]; }
  return { area, at, past, edge, sun, disc, isle, last, share, NG };
})(); root.Seen = Seen; if (typeof module !== 'undefined') module.exports = Seen; })(typeof window !== 'undefined' ? window : globalThis);
