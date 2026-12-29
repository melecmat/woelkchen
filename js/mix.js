/* The Wölkchen mix: learns from the last 30 days how far each model is off at this place, and weighs the models by it.
   The same rules are in Mix.java for widget and alerts. Lead 0 is the newest run. Pure functions, tested offline with tools/test/mix_test.js. */
(function (root) {
  'use strict';
  const LEADS = [0, 1, 2, 3, 5, 7], SHOWN = [1, 2, 3, 5, 7], POOL = ['aifs', 'ifs', 'icon', 'ukmo', 'gfs', 'mf', 'gem'], SIMPLE = ['aifs', 'ifs', 'icon', 'ukmo', 'gfs'], SPAN = 30;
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
  /* Where the default forecast for today already comes from a fine local model (ICON-D2, 2 km). There it was as good as the mix for rain. */
  const local = (lat, lon) => lat > 43.2 && lat < 58 && lon > -3.9 && lon < 20.3;
  /* Rain and sky, hour by hour, for one day. P, C: amounts and weather codes, one row per model; sum: the middle model's amount for the day.
     Every hour gets the middle of all models, scaled to the day's amount. If that leaves a wet day without a wet hour, the rain goes where most models have it. */
  function rain(P, C, sum, wetDay) {
    const n = P[0].length, mm = [], code = []; let q = 0; for (let i = 0; i < n; i++) { const m = median(P.map((p) => p[i])); mm.push(m || 0); q += m || 0; } const f = q > 0 ? Math.min(4, sum / q) : 0; for (let i = 0; i < n; i++) mm[i] *= f;
    if (wetDay && sum >= 0.1 && !mm.some((x) => x >= 0.1)) {
      const k = Math.max(1, Math.floor(median(P.map((p) => p.filter((x) => x >= 0.1).length)) + 0.5)), o = []; for (let i = 0; i < n; i++) { const a = P.map((p) => p[i]).filter(ok); o.push([i, a.filter((x) => x >= 0.1).length + (mean(a.map((x) => Math.min(3, x))) || 0) / 4, mean(a.map((x) => Math.min(8, x))) || 0]); }
      o.sort((a, b) => b[1] - a[1] || a[0] - b[0]); const top = o.slice(0, k), s = top.reduce((a, x) => a + x[2], 0); mm.fill(0); for (const x of top) mm[x[0]] = Math.max(0.1, s > 0 ? x[2] * sum / s : 0);
    }
    for (let i = 0; i < n; i++) { const c = C.map((p) => p[i]).filter(ok).sort((a, b) => a - b), w = c.filter((x) => x >= 51 === mm[i] >= 0.1), u = w.length ? w : c; code.push(u.length ? u[(u.length - 1) >> 1] : null); }
    return { mm, code };
  }
  /* The sky of an hour without rain: the mean cloud cover of all models. Checked with the sunshine measured at 15 stations in all four seasons: below 50 %
     the sun shone 87 % of the time, from 85 % on 12 %. The models' own codes had it badly wrong three times as often. */
  const sky = (c) => (c < 50 ? 'clear' : c < 85 ? 'partly' : 'cloudy');
  /* Chance of rain per hour. best: percent from the ensembles; P: amounts, one row per model. How many models see rain (hours next to it count half),
     read off against measured rain, and then the mean of both: that was better than either of them (skill 0.50 instead of 0.40 and 0.46). */
  function chance(P, best) {
    const n = best.length; let s = []; for (let i = 0; i < n; i++) { const a = P.map((p) => p[i]).filter(ok); s.push(a.length > 3 ? a.filter((x) => x >= 0.1).length / a.length : null); }
    for (let k = 0; k < 2; k++) s = s.map((x, i) => { if (x == null) return null; let v = x, w = 1; for (const j of [i - 1, i + 1]) if (ok(s[j])) { v += s[j] / 2; w += 0.5; } return v / w; });
    return s.map((x, i) => { if (x == null) return ok(best[i]) ? best[i] : null; const q = 73 * x * x + 16.6 * x + 0.6; return Math.round(ok(best[i]) ? (best[i] + q) / 2 : q); });
  }
  /* Chance of rain (0.2 mm or more) for a whole day. sums: amounts of the models, most: the highest chance of an hour, lead: days ahead.
     Many hours with a small chance add up, so the highest hour alone was far too low (skill 0.47, this rule 0.72 for tomorrow and 0.41 five days ahead). */
  function dayChance(sums, most, lead) {
    const a = sums.filter(ok); if (a.length < 3) return ok(most) ? most : null; const s = mean([0.1, 0.3, 1].map((c) => a.filter((x) => x >= c).length / a.length)), L = Math.max(0, Math.min(6, lead - 1)), f = (x) => 1 / (1 + Math.exp(4.583 - 0.52 * L - (8.885 - 1.046 * L) * x));
    return Math.round(Math.max(ok(most) ? most : 0, 100 * (f(s) - f(0) * (1 - s))));
  }
  /* Does an hour deserve a rain symbol? From a chance of 25 % on, and on a wet day at least its most likely hours, so that day and hours tell the same. */
  const drops = (prob, most, wetDay) => prob == null || prob >= 25 || (wetDay && prob >= 0.9 * most);
  /* The symbol of a day comes from the hours that are shown for it. hs: {kind, cloud, night, hr (local hour), mm}; kind: what the models say about the whole day.
     Rain counts when it falls between 6 and 22 h (from the third day on at any hour, nobody knows the hour that early), otherwise the sky between sunrise and sunset does. */
  function day(hs, kind, lead) {
    const dry = (k) => k === 'clear' || k === 'partly' || k === 'cloudy' || k === 'fog'; if (!hs.length) return kind; if (!dry(kind) && hs.some((x) => x.mm >= 0.1 && (lead > 2 || (x.hr >= 6 && x.hr < 22)))) return kind;
    let L = hs.filter((x) => !x.night); if (!L.length) L = hs.filter((x) => x.hr >= 9 && x.hr < 16); if (L.length && L.filter((x) => x.kind === 'fog').length * 2 >= L.length) return 'fog'; const c = mean(L.map((x) => x.cloud)); return c == null ? (dry(kind) ? kind : 'cloudy') : sky(c);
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
    if (v === 'precipitation') for (let d = Math.floor(from / 24) * 24; d + 24 <= to; d += 24) { // the day's amount is the middle of the daily amounts, as in the forecast
      const s = []; for (const m of POOL) { const f = fc[m] && fc[m][lead]; if (f) { const a = f.slice(d, d + 24); if (a.every(ok)) s.push(a.reduce((x, y) => x + y, 0)); } } if (s.length < 3) continue; const want = median(s), h = out.slice(d, d + 24); if (!h.every(ok)) continue; const q = h.reduce((x, y) => x + y, 0); for (let i = d; i < d + 24; i++) out[i] = q > 0 ? out[i] * want / q : want / 24; }
    return out;
  }
  // Values per calendar day: highest temperature, sum of rain, mean of the rest.
  function daily(a, from, to, v) { const o = []; for (let i = from; i < to; i += 24) { const d = a.slice(i, Math.min(to, i + 24)).filter(ok); o.push(d.length < 20 ? null : v === 'temperature_2m' ? Math.max(...d) : v === 'precipitation' ? d.reduce((s, x) => s + x, 0) : mean(d)); } return o; }
  function error(a, truth, from, to) { let s = 0, n = 0; for (let i = from; i < to; i++) if (ok(a[i]) && ok(truth[i])) { s += Math.abs(a[i] - truth[i]); n++; } return n > (to - from) * 0.5 ? s / n : null; }
  function rainDays(d, t) { let hit = 0, miss = 0, fake = 0, n = 0, off = 0; d.forEach((x, i) => { if (!ok(x) || !ok(t[i])) return; n++; off += Math.abs(x - t[i]); const a = x >= 1, b = t[i] >= 1; if (a && b) hit++; else if (b) miss++; else if (a) fake++; }); return n < d.length * 0.5 ? null : { n, hit, miss, fake, good: n - miss - fake, off: off / n }; }

  const api = { LEADS, SHOWN, local, rain, sky, chance, dayChance, drops, day, POOL, SIMPLE, SPAN, learn, about, temp, past, daily, error, rainDays, mean, median, ok }; if (typeof module !== 'undefined') module.exports = api; else root.Mix = api;
})(typeof window === 'undefined' ? globalThis : window);
