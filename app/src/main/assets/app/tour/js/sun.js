// Where the sun stands, what the mountains hide from it, and how much warmer it feels in it.
// Angles in degrees, azimuth from north over east, times in hours since 1970 (UTC).
'use strict'; (function (root) {
  const rad = Math.PI / 180, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), CURVE = (1 - 0.13) / (2 * 6371e3); // the earth bends away, the air bends the light a little back

  /** Position of the sun (formulas of NOAA, good to about 0.01°), el with the bending of light near the horizon. */
  function at(la, lo, t) {
    const T = (t / 24 + 2440587.5 - 2451545) / 36525, L0 = (280.46646 + T * (36000.76983 + T * 0.0003032)) % 360, M = (357.52911 + T * (35999.05029 - 0.0001537 * T)) * rad, e = 0.016708634 - T * 0.000042037;
    const C = Math.sin(M) * (1.914602 - T * 0.004817) + Math.sin(2 * M) * (0.019993 - 0.000101 * T) + Math.sin(3 * M) * 0.000289, om = (125.04 - 1934.136 * T) * rad, lam = (L0 + C - 0.00569 - 0.00478 * Math.sin(om)) * rad, ob = (23.439291 - T * 0.0130042 + 0.00256 * Math.cos(om)) * rad;
    const de = Math.asin(Math.sin(ob) * Math.sin(lam)), y = Math.tan(ob / 2) ** 2, l = L0 * rad, eq = 4 / rad * (y * Math.sin(2 * l) - 2 * e * Math.sin(M) + 4 * e * y * Math.sin(M) * Math.cos(2 * l) - 0.5 * y * y * Math.sin(4 * l) - 1.25 * e * e * Math.sin(2 * M));
    const h = ((((t % 24 + 24) % 24) * 60 + eq + 4 * lo) / 4 - 180) * rad, p = la * rad, s = clamp(Math.sin(p) * Math.sin(de) + Math.cos(p) * Math.cos(de) * Math.cos(h), -1, 1), g = Math.asin(s) / rad;
    const az = (Math.atan2(Math.sin(h), Math.cos(h) * Math.sin(p) - Math.tan(de) * Math.cos(p)) / rad + 180 + 360) % 360, bend = 1.02 / Math.tan((Math.max(g, -1.5) + 10.3 / (Math.max(g, -1.5) + 5.11)) * rad) / 60;
    return { el: g + bend, az, geo: g };
  }

  /** Height of the skyline seen from (x, y, z), in the direction az. H: hAt(x, y), L: the land. */
  function skyline(L, hAt, x, y, z, az) {
    const dx = Math.sin(az * rad), dy = Math.cos(az * rad), half = L.w * L.cell / 2, st = L.cell * 0.7; let m = -1; const eye = Math.max(z, hAt(x, y)) + 2;
    for (let d = L.cell * 1.2, k = 1; ; d += st * k) { const X = x + dx * d, Y = y + dy * d; if (!(Math.abs(X) <= half && Math.abs(Y) <= half)) break; const v = (hAt(X, Y) - eye - d * d * CURVE) / d; if (v > m) m = v; if ((L.hi - eye - d * d * CURVE) / d < m) break; if (d > 12000) k = 2; }
    return Math.atan(m) / rad;
  }
  // share of the sun's disc (0.53° wide) above a skyline; without mountains the horizon lies at 0°
  const disc = (el, sky) => clamp((el - Math.max(sky, 0)) / 0.53 + 0.5, 0, 1);

  /** 0 … 1: how much of the sun is free at this point */
  const lit = (L, hAt, x, y, z, s) => (s.el < -0.3 ? 0 : disc(s.el, skyline(L, hAt, x, y, z, s.az)));

  /** The shadow over the whole land, line by line away from the sun. H: w × w heights from the north-west, cell in metres. Gives 0 … 255 (free). */
  function shadow(H, w, cell, s, out) {
    const o = out || new Uint8Array(w * w); if (s.el <= 0.05) { o.fill(0); return o; } if (s.el > 80) { o.fill(255); return o; }
    const dc = Math.sin(s.az * rad), dr = -Math.cos(s.az * rad), byCol = Math.abs(dc) >= Math.abs(dr), a = byCol ? dc : dr, b = byCol ? dr : dc, sl = b / Math.abs(a), drop = cell / Math.abs(a) * Math.tan(s.el * rad), from = a > 0 ? w - 1 : 0, step = a > 0 ? -1 : 1, soft = Math.max(6, cell * 0.16);
    // walking away from the sun, a line shifts by -sl per step
    const lo = Math.floor(Math.min(0, sl * (w - 1))), hi = Math.ceil(w - 1 + Math.max(0, sl * (w - 1)));
    for (let m = lo; m <= hi; m++) { let S = -1e9; for (let k = 0, i = from; k < w; k++, i += step) { const r = m - sl * k; S -= drop; if (r < 0 || r > w - 1) continue; const q = Math.min(w - 2, r | 0), f = r - q, n = r - q < 0.5 ? q : q + 1; const h = byCol ? H[q * w + i] * (1 - f) + H[(q + 1) * w + i] * f : H[i * w + q] * (1 - f) + H[i * w + q + 1] * f; const v = 0.5 - (S - h) / soft; o[byCol ? n * w + i : i * w + n] = v >= 1 ? 255 : v <= 0 ? 0 : v * 255; if (h > S) S = h; } }
    return o;
  }

  /** Direct sunlight in W/m² at height z (m) under a clear sky (Laue 1970). */
  function beam(el, z) { if (el <= 0) return 0; const am = 1 / (Math.sin(el * rad) + 0.50572 * (el + 6.07995) ** -1.6364), h = clamp(z / 1000, 0, 5); return 1353 * ((1 - 0.14 * h) * 0.7 ** (am ** 0.678) + 0.14 * h); }
  /** How many degrees warmer the sun feels: the sunlight term of Steadman's apparent temperature (as the Australian weather service uses it) for a walking person in normal clothes. W in km/h, p: share of the sun that arrives. */
  function warm(el, z, W, p) { if (el <= 0 || p <= 0) return 0; const fp = 0.308 * Math.cos(el * (0.998 - el * el / 50000) * rad), Q = 0.5 * fp * beam(el, z) * p; return Math.min(8, 0.7 * Q / (Math.max(0, W) / 3.6 + 10)); }

  root.Sun = { at, skyline, disc, lit, shadow, beam, warm }; if (typeof module !== 'undefined') module.exports = root.Sun;
})(typeof window !== 'undefined' ? window : globalThis);
