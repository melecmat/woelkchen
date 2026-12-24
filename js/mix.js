/* The Wölkchen mix: learns from the last 30 days how far each model is off at this place, and weighs the models by it.
   The same rules are in Mix.java for widget and alerts. Pure functions, tested offline with tools/test/mix_test.js. */
(function (root) {
  'use strict';
  const LEADS = [1, 2, 3, 5, 7], POOL = ['aifs', 'ifs', 'icon', 'ukmo', 'gfs', 'mf', 'gem'], SIMPLE = ['aifs', 'ifs', 'icon', 'ukmo', 'gfs'], SPAN = 30;
  const ok = (x) => x != null && x === x;
  const mean = (a) => { let s = 0, n = 0; for (const x of a) if (ok(x)) { s += x; n++; } return n ? s / n : null; };
  const median = (a) => { const s = a.filter(ok).sort((x, y) => x - y), k = s.length >> 1; return s.length ? (s.length % 2 ? s[k] : (s[k - 1] + s[k]) / 2) : null; };

  /* One model against what was measured, hours i0 to i1 (index 0 is midnight UTC).
     Returns [weight, offset 0-6 h, 6-12 h, 12-18 h, 18-24 h UTC] or null when too little is known. */
  function judge(f, truth, i0, i1) {
    const s = [0, 0, 0, 0], n = [0, 0, 0, 0]; let S = 0, Q = 0, N = 0;
    for (let i = Math.max(0, i0); i < i1; i++) { const a = f[i], b = truth[i]; if (!ok(a) || !ok(b)) continue; const d = a - b, k = (i % 24) / 6 | 0; s[k] += d; n[k]++; S += d; Q += d * d; N++; }
    if (N < (i1 - i0) * 0.6 || n.some((x) => x < 20)) return null; const m = S / N; return [1 / Math.max(0.05, Q / N - m * m)].concat(s.map((x, k) => x / n[k]));
  }
  /* fc: {model: {lead: [hourly]}}. Looks at the last 30 days before hour "end". */
  function learn(fc, truth, end) {
    const out = {}; for (const l of LEADS) { const o = {}; let sum = 0; for (const m of POOL) { const f = fc[m] && fc[m][l], r = f && judge(f, truth, end - SPAN * 24, end); if (r) { o[m] = r; sum += r[0]; } } if (Object.keys(o).length >= 3) { for (const m in o) o[m][0] /= sum; out[l] = o; } } return Object.keys(out).length ? out : null;
  }
  // What was learned, for a forecast "days" ahead: in between the leads that were checked.
  function about(table, m, days) {
    const L = LEADS.filter((l) => table[l] && table[l][m]); if (!L.length) return null; let a = L[0], b = L[L.length - 1]; for (const l of L) { if (l <= days) a = l; } for (let i = L.length - 1; i >= 0; i--) if (L[i] >= days) b = L[i]; if (days <= L[0]) b = a; if (days >= L[L.length - 1]) a = b;
    const p = table[a][m], q = table[b][m], k = b > a ? (days - a) / (b - a) : 0; return p.map((x, i) => x + (q[i] - x) * k);
  }
  /* Temperature: values {model: t} at UTC hour h, "days" ahead. part: how much of the learned offset to take off (less when the station is far). */
  function temp(table, values, h, days, part) {
    let s = 0, w = 0, n = 0; for (const m of POOL) { const x = values[m]; if (!ok(x)) continue; const r = about(table, m, days); if (!r) continue; s += r[0] * (x - (part == null ? 1 : part) * r[1 + (h / 6 | 0)]); w += r[0]; n++; } return n < 2 ? null : s / w;
  }

  /* ---------- how far off was everybody? ---------- */
  // Hourly forecasts of the mix itself for past days, each made only with what was known "lead" days before.
  function past(fc, truth, v, lead, from, to) {
    const out = new Array(to).fill(null); for (let d = Math.floor(from / 24); d * 24 < to; d++) { let t = null; if (v === 'temperature_2m') { t = {}; const o = {}; for (const m of POOL) { const f = fc[m] && fc[m][lead], r = f && judge(f, truth, (d - lead - SPAN) * 24, (d - lead) * 24); if (r) o[m] = r; } t[lead] = o; if (Object.keys(o).length < 3) t = null; }
      for (let i = d * 24; i < Math.min(to, d * 24 + 24); i++) { const x = {}; for (const m of POOL) if (fc[m] && fc[m][lead] && ok(fc[m][lead][i])) x[m] = fc[m][lead][i]; const a = Object.values(x); if (a.length < 3) continue; out[i] = t ? temp(t, x, i % 24, lead) : v === 'precipitation' || v === 'cloud_cover' ? median(a) : mean(SIMPLE.map((m) => x[m])); } }
    return out;
  }
  // Values per calendar day: highest temperature, sum of rain, mean of the rest.
  function daily(a, from, to, v) { const o = []; for (let i = from; i < to; i += 24) { const d = a.slice(i, Math.min(to, i + 24)).filter(ok); o.push(d.length < 20 ? null : v === 'temperature_2m' ? Math.max(...d) : v === 'precipitation' ? d.reduce((s, x) => s + x, 0) : mean(d)); } return o; }
  function error(a, truth, from, to) { let s = 0, n = 0; for (let i = from; i < to; i++) if (ok(a[i]) && ok(truth[i])) { s += Math.abs(a[i] - truth[i]); n++; } return n > (to - from) * 0.5 ? s / n : null; }
  function rainDays(d, t) { let hit = 0, miss = 0, fake = 0, n = 0, off = 0; d.forEach((x, i) => { if (!ok(x) || !ok(t[i])) return; n++; off += Math.abs(x - t[i]); const a = x >= 1, b = t[i] >= 1; if (a && b) hit++; else if (b) miss++; else if (a) fake++; }); return n < d.length * 0.5 ? null : { n, hit, miss, fake, good: n - miss - fake, off: off / n }; }

  const api = { LEADS, POOL, SIMPLE, SPAN, learn, about, temp, past, daily, error, rainDays, mean, median, ok }; if (typeof module !== 'undefined') module.exports = api; else root.Mix = api;
})(typeof window === 'undefined' ? globalThis : window);
