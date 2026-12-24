/* Where is the rain going? Follows rain areas through the last radar pictures and moves them on.
   Same idea in Flow.java (alerts, widget). Fields hold sqrt(mm per hour), row 0 is north. */
(function (root) {
  'use strict';
  function pool(f, w, h, k) { // mean over k x k pixels
    const W = Math.floor(w / k), H = Math.floor(h / k), o = new Float32Array(W * H); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { let s = 0; for (let j = 0; j < k; j++) { const r = (y * k + j) * w + x * k; for (let i = 0; i < k; i++) s += f[r + i]; } o[y * W + x] = s / (k * k); } return { f: o, w: W, h: H };
  }
  function bil(g, x, y) { const x0 = Math.floor(x), y0 = Math.floor(y); if (x0 < 0 || y0 < 0 || x0 >= g.w - 1 || y0 >= g.h - 1) return 0; const i = y0 * g.w + x0, fx = x - x0, fy = y - y0, f = g.f; return (f[i] * (1 - fx) + f[i + 1] * fx) * (1 - fy) + (f[i + g.w] * (1 - fx) + f[i + g.w + 1] * fx) * fy; }

  /* pics: [{f, t}] oldest first, all w x h, km = size of a pixel. The last one is "now". */
  function prepare(pics, w, h, km) {
    const a = Math.max(1, Math.round(12 / km)), b = Math.max(1, Math.round(4.6 / km)), n = pics[pics.length - 1]; const use = pics.slice(-4);
    return { w, h, km, t: n.t, now: { f: n.f, w, h }, c: use.map((p) => Object.assign(pool(p.f, w, h, a), { dt: (n.t - p.t) / 36e5 })), m: use.map((p) => Object.assign(pool(p.f, w, h, b), { dt: (n.t - p.t) / 36e5 })), ka: a * km, kb: b * km, a, b };
  }
  // How well do the old pictures, moved with speed (u,v) in km/h, match the new one around a point?
  function score(lv, kmpx, X, Y, sig, u, v, stride) {
    const now = lv[lv.length - 1], r = Math.ceil(2 * sig / kmpx), x0 = Math.max(0, Math.round(X / kmpx) - r), x1 = Math.min(now.w - 1, Math.round(X / kmpx) + r), y0 = Math.max(0, Math.round(Y / kmpx) - r), y1 = Math.min(now.h - 1, Math.round(Y / kmpx) + r); let S = 0, N = 0;
    const wx = new Float32Array(Math.max(0, x1 - x0 + 1)); for (let i = 0; i < wx.length; i++) { const e = ((x0 + i) * kmpx - X) / sig; wx[i] = Math.exp(-0.5 * e * e); }
    for (let k = 0; k < lv.length - 1; k++) {
      const p = lv[k], w = p.w, h = p.h, f = p.f, dx = u * p.dt / kmpx, dy = v * p.dt / kmpx, ix = Math.floor(-dx), iy = Math.floor(-dy), fx = -dx - ix, fy = -dy - iy, c00 = (1 - fx) * (1 - fy), c10 = fx * (1 - fy), c01 = (1 - fx) * fy, c11 = fx * fy; let ab = 0, aa = 0, bb = 0;
      for (let y = y0; y <= y1; y += stride) { const ey = (y * kmpx - Y) / sig, wy = Math.exp(-0.5 * ey * ey), q = y + iy, row = y * now.w; const inY = q >= 0 && q < h - 1; for (let x = x0; x <= x1; x += stride) { const b = now.f[row + x], g = x + ix; let a = 0; if (inY && g >= 0 && g < w - 1) { const i = q * w + g; a = f[i] * c00 + f[i + 1] * c10 + f[i + w] * c01 + f[i + w + 1] * c11; } if (a === 0 && b === 0) continue; const m = wy * wx[x - x0]; ab += m * a * b; aa += m * a * a; bb += m * b * b; } }
      if (aa > 1e-6 && bb > 1e-6) { S += ab / Math.sqrt(aa * bb); N++; }
    }
    return N ? S / N : 0;
  }
  function energy(g, kmpx, X, Y, sig) { const r = Math.ceil(2 * sig / kmpx), cx = Math.round(X / kmpx), cy = Math.round(Y / kmpx); let s = 0; for (let y = Math.max(0, cy - r); y <= Math.min(g.h - 1, cy + r); y += 2) for (let x = Math.max(0, cx - r); x <= Math.min(g.w - 1, cx + r); x += 2) { const ex = (x * kmpx - X) / sig, ey = (y * kmpx - Y) / sig; s += Math.exp(-0.5 * (ex * ex + ey * ey)) * g.f[y * g.w + x]; } return s * 4 * kmpx * kmpx; }
  /* Speed of the rain around X, Y (km from the top left corner). Returns {u, v, q, e}: km/h east and south, match 0..1, amount of rain. */
  function speed(P, X, Y, sig) {
    const e = energy(P.m[P.m.length - 1], P.kb, X, Y, sig); if (e < 60) return { u: 0, v: 0, q: 0, e }; let best = -1, bu = 0, bv = 0;
    for (let u = -125; u <= 125; u += 25) for (let v = -125; v <= 125; v += 25) { const s = score(P.c, P.ka, X, Y, sig, u, v, 1) - (u * u + v * v) * 1.2e-6; if (s > best) { best = s; bu = u; bv = v; } }
    for (const st of [10, 4]) { const u0 = bu, v0 = bv; best = -1; for (let i = -1.5; i <= 1.5; i += 0.75) for (let j = -1.5; j <= 1.5; j += 0.75) { const s = score(P.m, P.kb, X, Y, sig, u0 + i * st, v0 + j * st, 2); if (s > best) { best = s; bu = u0 + i * st; bv = v0 + j * st; } } }
    return { u: bu, v: bv, q: best, e };
  }
  /* A grid of speeds over the whole picture, calmed by its neighbours. */
  function field(P, n, sig) {
    const g = [], W = P.w * P.km, H = P.h * P.km, nx = n, ny = Math.max(2, Math.round(n * H / W)); for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) g.push(speed(P, (i + 0.5) / nx * W, (j + 0.5) / ny * H, sig));
    const wt = (s) => Math.max(0, s.q - 0.25) ** 2 * Math.min(1, s.e / 4000); let su = 0, sv = 0, sw = 1e-9; for (const s of g) { const w = wt(s); su += w * s.u; sv += w * s.v; sw += w; } su /= sw; sv /= sw;
    const U = new Float32Array(nx * ny), V = new Float32Array(nx * ny); for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { let a = 0.02 * su, b = 0.02 * sv, w = 0.02; for (let y = Math.max(0, j - 2); y <= Math.min(ny - 1, j + 2); y++) for (let x = Math.max(0, i - 2); x <= Math.min(nx - 1, i + 2); x++) { const s = g[y * nx + x], q = wt(s) * Math.exp(-0.7 * ((x - i) ** 2 + (y - j) ** 2)); a += q * s.u; b += q * s.v; w += q; } U[j * nx + i] = a / w; V[j * nx + i] = b / w; }
    return { U, V, nx, ny, W, H, ok: sw > 0.05 };
  }
  function at(F, X, Y) { const x = Math.min(F.nx - 1.001, Math.max(0, X / F.W * F.nx - 0.5)), y = Math.min(F.ny - 1.001, Math.max(0, Y / F.H * F.ny - 0.5)), i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j, k = j * F.nx + i, m = (A) => (A[k] * (1 - fx) + A[k + 1] * fx) * (1 - fy) + (A[k + F.nx] * (1 - fx) + A[k + F.nx + 1] * fx) * fy; return [m(F.U), m(F.V)]; }
  /* The picture moved on by h hours (negative: back). Traced backwards in short steps on a coarse grid, then filled in between. */
  function move(P, F, f, hours, out) {
    const w = P.w, h = P.h, km = P.km, st = 16, cw = Math.ceil(w / st) + 1, ch = Math.ceil(h / st) + 1, DX = new Float32Array(cw * ch), DY = new Float32Array(cw * ch), steps = Math.max(1, Math.ceil(Math.abs(hours) / 0.25)), dt = hours / steps;
    for (let j = 0; j < ch; j++) for (let i = 0; i < cw; i++) { let X = i * st * km, Y = j * st * km; for (let s = 0; s < steps; s++) { const [u, v] = at(F, X, Y); X -= u * dt; Y -= v * dt; } DX[j * cw + i] = X / km - i * st; DY[j * cw + i] = Y / km - j * st; }
    const o = out || new Float32Array(w * h), g = { f, w, h }; for (let y = 0; y < h; y++) { const gy = y / st, j = gy | 0, fy = gy - j; for (let x = 0; x < w; x++) { const gx = x / st, i = gx | 0, fx = gx - i, k = j * cw + i; const dx = (DX[k] * (1 - fx) + DX[k + 1] * fx) * (1 - fy) + (DX[k + cw] * (1 - fx) + DX[k + cw + 1] * fx) * fy, dy = (DY[k] * (1 - fx) + DY[k + 1] * fx) * (1 - fy) + (DY[k + cw] * (1 - fx) + DY[k + cw + 1] * fx) * fy; o[y * w + x] = bil(g, x + dx, y + dy); } } return o;
  }
  /* Rain at one point for the next minutes: [{m, mm}]. The sampled area grows with time, as the forecast gets less sharp. */
  function point(P, X, Y, minutes, step) {
    let s = speed(P, X, Y, 130); if (s.q > 0.2) { const t = speed(P, X - s.u * 0.8, Y - s.v * 0.8, 130); if (t.q > s.q - 0.1) s = t; } const o = [], g = P.now;
    for (let m = 0; m <= minutes; m += step) { const x = (X - s.u * m / 60) / P.km, y = (Y - s.v * m / 60) / P.km, r = (1.2 + m * 0.035) / P.km; let a = 0, n = 0; for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) { const w = Math.exp(-0.25 * (i * i + j * j)), v = bil(g, x + i * r / 2, y + j * r / 2); a += w * v * v; n += w; } o.push({ m, mm: a / n }); } return { steps: o, u: s.u, v: s.v, q: s.q };
  }
  const api = { prepare, speed, field, move, point, at }; if (typeof module !== 'undefined') module.exports = api; else root.Flow = api;
})(typeof window === 'undefined' ? globalThis : window);
