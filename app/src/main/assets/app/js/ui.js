/* Wölkchen – forecast screen, places, settings, navigation. */
(function (root) {
  'use strict';
  const web = root.WEB; // the web version for iPhones (web/web.js), absent in the Android app
  const { $, esc, N, prefs, save, info, T, nd, num, deg, fmt, hm, hh, dayKey, toMs, now, kindOf, kindName, WET, load, pk, km } = W;
  const H = 36e5;
  const scene = new Scene($('#sky'), { layered: true }), cloud = new Cloud(scene);
  let F = null, tab = 'home', stack = [];
  root.App = { place, get F() { return F; }, toast, go, theme: () => document.body.dataset.theme };

  /* ---------- places ---------- */
  function place(id) {
    id = id || prefs.sel;
    if (id === 'gps' && prefs.gps) return Object.assign({ id: 'gps' }, prefs.gps);
    return prefs.places.find((p) => p.id === id) || prefs.places[0] || (prefs.gps ? Object.assign({ id: 'gps' }, prefs.gps) : null);
  }

  /* ---------- putting the forecast together ---------- */
  const mean = (a) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : null);
  const pct = (a, q) => { const s = a.filter((x) => x != null).sort((x, y) => x - y); if (s.length < 8) return null; const k = (s.length - 1) * q, f = Math.floor(k); return s[f] + (s[Math.min(f + 1, s.length - 1)] - s[f]) * (k - f); };

  /* What the satellite saw moves the calculated clouds: in the hours before to what was really there, after that less and less.
     Thin high clouds stay with the models, because the sun shines through them. */
  const cloudAt = (hs, t) => { const i = Math.floor((t - hs[0].t) / H), a = hs[i], b = hs[i + 1] || a; return !a || a.cloud == null || b.cloud == null ? null : a.cloud + (b.cloud - a.cloud) * ((t - a.t) / H); };
  function bend(hs, seen, p) {
    const at = [], by = []; for (const s of seen || []) { const m = cloudAt(hs, s.t); if (m == null) continue; const d = s.c * 100 - m; at.push(s.t / H); by.push(d > 0 ? d * (s.low < 0 ? 0.5 : s.low) : d); } if (!at.length) return;
    const isle = Seen.isle(p.lat, p.lon); for (const x of hs) if (x.cloud != null) x.cloud = Math.max(0, Math.min(100, x.cloud + Seen.share(at, x.t / H, isle).reduce((s, [i, f]) => s + f * by[i], 0)));
  }

  function build(p, main, mods, ens, learned, seen) {
    const d = main.d, off = d.utc_offset_seconds, tz = d.timezone, h = d.hourly, y = d.daily, t0 = now();
    const hours = h.time.map((t, i) => ({ i, t: toMs(t, off), temp: h.temperature_2m[i], feels: h.apparent_temperature[i], prob: h.precipitation_probability[i], mm: h.precipitation[i], snow: h.snowfall[i], code: h.weather_code[i], cloud: h.cloud_cover[i], wind: h.wind_speed_10m[i], gust: h.wind_gusts_10m[i], dir: h.wind_direction_10m[i], hum: h.relative_humidity_2m[i], dew: h.dew_point_2m[i], uv: h.uv_index[i], vis: h.visibility[i], night: !h.is_day[i], pres: h.pressure_msl[i], depth: h.snow_depth && h.snow_depth[i] }));
    let days = y.time.map((t, i) => ({ i, key: t, t: toMs(t, off) + 12 * H, start: toMs(t, off), hi: y.temperature_2m_max[i], lo: y.temperature_2m_min[i], mm: y.precipitation_sum[i], snow: y.snowfall_sum[i], prob: y.precipitation_probability_max[i], code: y.weather_code[i], rise: y.sunrise[i] && toMs(y.sunrise[i], off), set: y.sunset[i] && toMs(y.sunset[i], off), uv: y.uv_index_max[i], gust: y.wind_gusts_10m_max[i], wind: y.wind_speed_10m_max[i], sun: y.sunshine_duration[i], moon: y.moon_phase ? y.moon_phase[i] : null }));
    const key0 = dayKey(t0, tz), first = Math.max(0, days.findIndex((x) => x.key >= key0)), byKey = {}; days.forEach((x) => { x.i -= first; byKey[x.key] = x; x.hs = []; }); /* i: days ahead, yesterday is -1 */ hours.forEach((x) => { const s = h.time[x.i], d = byKey[s.slice(0, 10)]; x.hr = +s.slice(11, 13); if (d) d.hs.push(x); });
    const want = prefs.model;
    if (mods && want !== 'best') {
      const mh = mods.d.hourly, md = mods.d.daily; const ti = {}; mh.time.forEach((t, i) => { ti[t] = i; }); const di = {}; md.time.forEach((t, i) => { di[t] = i; });
      const g = (o, k, m, i) => { const a = o[k + '_' + W.model(m).api]; return a && i != null ? a[i] : null; };
      for (const x of days) {
        const i = di[x.key]; if (i == null) continue;
        if (want === 'mix') { blend(x, i); continue; }
        const a = g(md, 'temperature_2m_max', want, i), b = g(md, 'temperature_2m_min', want, i), c = g(md, 'weather_code', want, i), r = g(md, 'precipitation_sum', want, i);
        if (a != null && b != null) { x.hi = a; x.lo = b; x.src = want; } if (c != null) x.code = c; if (r != null) x.mm = r;
        for (const q of x.hs) { const k = ti[h.time[q.i]]; if (k == null) continue; const a1 = g(mh, 'temperature_2m', want, k), c1 = g(mh, 'weather_code', want, k), r1 = g(mh, 'precipitation', want, k), w1 = g(mh, 'wind_speed_10m', want, k), s1 = g(mh, 'cloud_cover', want, k); if (s1 != null) q.cloud = s1; if (a1 != null) q.temp = a1; if (c1 != null) q.code = c1; if (r1 != null) q.mm = r1; if (w1 != null) q.wind = w1; }
      }
      if (want === 'mix') { const pr = Mix.chance(Mix.POOL.map((m) => hours.map((x) => { const k = ti[h.time[x.i]]; return k == null ? null : g(mh, 'precipitation', m, k); })), hours.map((x) => x.prob)); hours.forEach((x, i) => { x.prob = pr[i]; }); for (const x of days) { const v = x.hs.map((q) => q.prob).filter((q) => q != null), i = di[x.key]; x.prob = Mix.dayChance(i == null ? [] : Mix.POOL.map((m) => g(md, 'precipitation_sum', m, i)), v.length ? Math.max(...v) : x.prob, x.i); } }
      /* One day of the mix. The same rules are in Weather.java: temperature as learned (or the plain mean), rain from the middle of all models.
         Where the default has a fine local model (Mix.local), it keeps today's wind, and without anything learned also the temperature until tomorrow. */
      function blend(x, i) {
        const fine = Mix.local(p.lat, p.lon), all = x.i > 0 || !fine;
        const ps = Mix.POOL.map((m) => [m, g(md, 'precipitation_sum', m, i), g(md, 'weather_code', m, i)]).filter((q) => q[1] != null && q[2] != null); x.n = ps.length;
        if (ps.length > 2) {
          const cs = ps.map((q) => q[2]).sort((a, b) => a - b), ks = x.hs.map((q) => ti[h.time[q.i]]); x.code = cs[(cs.length - 1) >> 1]; x.mm = Mix.median(ps.map((q) => q[1]));
          const row = (v) => ps.map((q) => ks.map((k) => g(mh, v, q[0], k))), r = Mix.rain(row('precipitation'), row('weather_code'), x.mm, !!WET[kindOf(x.code)]); x.hs.forEach((q, j) => { if (ks[j] == null || r.code[j] == null) return; q.code = r.code[j]; q.mm = r.mm[j]; });
        }
        const ts = []; for (const q of x.hs) {
          const k = ti[h.time[q.i]]; if (k == null) continue;
          const ws = Mix.SIMPLE.map((m) => g(mh, 'wind_speed_10m', m, k)).filter((v) => v != null); if (all && ws.length > 1) q.wind = mean(ws); const sky = Mix.POOL.map((m) => g(mh, 'cloud_cover', m, k)).filter((v) => v != null); if (sky.length > 1) q.cloud = mean(sky);
          let t = null; if (learned) { const v = {}; for (const m of Mix.POOL) v[m] = g(mh, 'temperature_2m', m, k); t = Mix.temp(learned.leads, v, new Date(q.t).getUTCHours(), (q.t - t0) / 864e5, learned.part); } else if (x.i > 1 || !fine) { const v = Mix.SIMPLE.map((m) => g(mh, 'temperature_2m', m, k)).filter((c) => c != null); if (v.length > 1) t = mean(v); }
          ts.push(t);
        }
        if (ts.length === x.hs.length && ts.length > 20 && ts.every((t) => t != null)) { x.hs.forEach((q, j) => { q.shift = ts[j] - q.temp; if (q.feels != null) q.feels += q.shift; q.temp = ts[j]; }); x.hi = Math.max(...ts); x.lo = Math.min(...ts); x.mixed = true; }
      }
    }
    spread(days, ens, want === 'mix' ? learned : null, want === 'mix');
    days = days.filter((x) => x.i >= 0 && x.hi != null && x.lo != null); bend(hours, seen, p);
    for (const x of hours) { x.kind = kindOf(x.code, x.cloud); if (x.kind === 'drizzle' && x.mm >= 0.6) x.kind = 'rain'; if (WET[x.kind] && x.kind !== 'thunder' && !(x.mm >= 0.05) && x.cloud != null) x.kind = Mix.sky(x.cloud); if (x.gust != null && x.wind != null) x.gust = Math.max(x.gust, x.wind * 1.25); /* mean and gusts may come from different models */ }
    for (const d of days) { const w = !!WET[kindOf(d.code)], m = Math.max(0, ...d.hs.map((x) => x.prob || 0)); for (const x of d.hs) if (WET[x.kind] && x.t > t0 - H && x.cloud != null && !Mix.drops(x.prob, m, w)) x.kind = Mix.sky(x.cloud); }
    for (const x of days) { x.kind = Mix.day(x.hs, kindOf(x.code), x.i); x.gust = Math.max(x.gust || 0, ...x.hs.map((q) => q.gust || 0)); x.wind = Math.max(0, ...x.hs.map((q) => q.wind || 0)) || x.wind; }
    const cur = d.current, fresh = t0 - toMs(cur.time, off) < 50 * 6e4; let hi = hours.findIndex((x) => x.t > t0) - 1; if (hi < 0) hi = 0; const hr = hours[hi] || hours[0];
    const nx = hours[hi + 1] || hr, sh = (hr.shift || 0) + ((nx.shift || 0) - (hr.shift || 0)) * Math.min(1, Math.max(0, (t0 - hr.t) / H)); // now: measured nearby and calculated, moved by what the mix knows better
    const sky = cloudAt(hours, t0), c = fresh ? { temp: want === 'mix' || want === 'best' ? cur.temperature_2m + sh : hr.temp, feels: cur.apparent_temperature + sh, code: cur.weather_code, kind: kindOf(cur.weather_code, sky), wind: cur.wind_speed_10m, gust: cur.wind_gusts_10m, dir: cur.wind_direction_10m, hum: cur.relative_humidity_2m, pres: cur.pressure_msl } : Object.assign({}, hr);
    if (c.kind === 'clear') c.code = sky == null || sky < 15 ? 0 : 1; c.dew = hr.dew; c.vis = hr.vis; c.uv = hr.uv; c.depth = hr.depth || 0;
    return { p, tz, off, at: main.at, stale: main.stale, hours, days, hi, cur: c, main };
  }

  /* Where high and low will land with about 80 % probability. From 51 runs of one model, but never much tighter than real forecasts
     were off in the test (tools/test), and never tighter just because the runs end. */
  const OFF = [[0, 1], [1, 1.4], [2, 1.55], [3, 1.8], [5, 2.3], [7, 3.1], [10, 3.9], [15, 4.8]];
  function typical(i) { for (let k = 1; k < OFF.length; k++) if (i <= OFF[k][0]) { const [a, b] = OFF[k - 1], [c, d] = OFF[k]; return b + (d - b) * (i - a) / (c - a); } return 5; }
  function spread(days, ens, learned, blend) {
    const e = ens && ens.d.daily, ks = (v) => (e ? Object.keys(e).filter((k) => k.startsWith(v)) : []), A = ks('temperature_2m_max'), B = ks('temperature_2m_min'), idx = {}; if (e) e.time.forEach((t, i) => { idx[t] = i; }); const last = [];
    const r = learned && Mix.about(learned.leads, 'aifs', 7), bias = r ? mean(r.slice(1)) * learned.part : 0;
    for (const x of days) {
      const i = idx[x.key], a = i == null ? [] : A.map((k) => e[k][i]).filter((q) => q != null), b = i == null ? [] : B.map((k) => e[k][i]).filter((q) => q != null), fl = typical(x.i) * 0.8; let w;
      if (a.length > 7 && b.length > 7) {
        const ma = mean(a), mb = mean(b); w = [pct(a, 0.9) - ma, ma - pct(a, 0.1), mb - pct(b, 0.1), pct(b, 0.9) - mb]; last.push(w); if (last.length > 4) last.shift();
        const k = blend && x.i > 7 ? Math.min(1, (x.i - 7) / 5) * 0.7 : 0; if (k) { const hi = x.hi + (ma - bias - x.hi) * k, lo = x.lo + (mb - bias - x.lo) * k, d = x.hi - x.lo; (x.hs || []).forEach((q) => { q.temp = d > 0.5 ? lo + (q.temp - x.lo) / d * (hi - lo) : q.temp + hi - x.hi; }); x.hi = hi; x.lo = lo; }
      } else w = [0, 1, 2, 3].map((k) => (last.length ? Math.max(...last.map((q) => q[k])) * 1.05 : typical(x.i)));
      w = w.map((q) => Math.max(q, fl)); x.hi90 = x.hi + w[0]; x.hi10 = x.hi - w[1]; x.lo10 = x.lo - w[2]; x.lo90 = x.lo + w[3]; x.wide = (w[0] + w[1] + w[2] + w[3]) / 2;
    }
  }

  function phase(f) {
    const d = f.days[0], t = now(); if (!d || !d.rise) return f.hours[f.hi] && f.hours[f.hi].night ? 'night' : 'day';
    if (t < d.rise - 25 * 6e4 || t > d.set + 25 * 6e4) return 'night'; if (t < d.rise + 45 * 6e4 || t > d.set - 45 * 6e4) return 'golden'; return 'day';
  }
  function season(f) { let m = +dayKey(now(), f.tz).slice(5, 7) - 1; if (f.p.lat < 0) m = (m + 6) % 12; return m < 2 || m === 11 ? 'winter' : m < 5 ? 'spring' : m < 8 ? 'summer' : 'autumn'; }

  // The radar knows better than any model whether it is raining right now.
  function heroKind(f) {
    let k = f.cur.kind; const r = f.rain; if (f.nc && f.nc.src !== 'model' && r) {
      const wet = r.state === 'wet' || r.state === 'stops'; if (wet && !WET[k]) k = f.cur.temp <= 1 ? 'snow' : r.now < 0.6 ? 'drizzle' : 'rain'; else if (!wet && WET[k] && k !== 'thunder' && f.nc.src === 'radar') k = 'cloudy';
    } return k;
  }

  function paintSky(f) {
    const ph = phase(f), k = heroKind(f); const light = ph === 'day' && (k === 'snow' || k === 'fog' || k === 'cloudy');
    document.body.dataset.theme = ph; document.body.dataset.sky = light ? 'light' : 'deep'; f.kind = k; f.ph = ph;
    const moon = f.days[0] && f.days[0].moon; scene.set({ kind: k, phase: ph, season: season(f), temp: f.cur.temp, wind: f.cur.wind || 0, moon: moon == null ? 0.4 : moon > 1 ? moon / 360 : moon, snowCover: f.cur.depth >= 0.01 }); cloud.place();
    bars();
  }
  let barsWere = ''; // dark or bright icons in the status bar, also when cards have moved under it
  function bars() { const top = tab === 'home' && !stack.length && $('#home').scrollTop < $('#hero').offsetHeight - 10, dark = top ? document.body.dataset.sky === 'light' : document.body.dataset.theme !== 'night'; if (N && barsWere !== String(dark)) { barsWere = String(dark); N.bars(dark); } }

  /* ---------- drawing the forecast screen ---------- */
  const dname = (t, i) => (i === 0 ? T('today') : fmt(t, F.tz, { weekday: 'short' }).replace('.', ''));
  const mmTxt = (x) => (x == null ? '' : x < 0.05 ? '' : x < 10 ? num(x, 1) : num(x)) ;

  function hero() {
    const f = F, c = f.cur, d = f.days[0]; const k = f.kind; const name = k === c.kind ? kindName(k, f.ph === 'night', c.code) : T(k);
    $('#placeName').textContent = f.p.name; $('#placeDown').innerHTML = LI.down;
    $('#hero').innerHTML = `<div class="temp num">${deg(c.temp)}</div><div class="cond">${esc(name)}</div><div class="hilo">${T('feels')} ${deg(c.feels)}<br>↑ ${deg(d && d.hi)}&ensp;↓ ${deg(d && d.lo)}</div>${f.stale ? `<div class="state">${T('offline', { t: hm(f.at, f.tz) })}</div>` : ''}`;
  }

  function rainCard() {
    const r = F.rain, nc = F.nc; if (!r) return ''; const snow = F.cur.temp <= 1 || F.kind === 'snow'; const lvl = r.level ? T(r.level) : '';
    const what = snow ? T('snow') : r.level === 'strong' ? T('heavy') : T('rain'); const mins = (t) => Math.max(1, Math.round((t - now()) / 6e4 / 5) * 5);
    let a, b = ''; if (r.state === 'dry') {
      const nx = F.hours.find((x) => x.t > now() + 2 * H && WET[x.kind] && x.mm >= 0.05), far = nx ? (nx.t - now()) / 864e5 : 99;
      if (far > 7) { a = T('drySight'); b = T('drySub', { n: nd(Math.min(7, F.days.length)) }); }
      else { const k = dayKey(nx.t, F.tz), same = k === F.days[0].key; a = T('dryTill', { t: same ? hm(nx.t, F.tz) : F.days[1] && k === F.days[1].key ? T('tomorrow').toLowerCase() + ' ' + hm(nx.t, F.tz) : far < 3 ? fmt(nx.t, F.tz, { weekday: 'short' }).replace('.', '') + ' ' + hm(nx.t, F.tz) : fmt(nx.t, F.tz, { weekday: 'long' }) }); const d = F.days.find((x) => x.key === k), p = Math.max(nx.prob || 0, far < 3 ? 0 : (d && d.prob) || 0); b = T(p && p < 30 ? 'thenMaybe' : 'thenWet', { w: W.lang() === 'de' ? T(nx.kind) : T(nx.kind).toLowerCase() }) + (p ? ', ' + T('chance', { p }) : ''); }
    }
    else if (r.state === 'soon') { a = T('rainIn', { w: what, m: mins(r.at) }); b = lvl + (r.until ? ', ' + T('rainUntil', { t: hm(r.until, F.tz) }) : ''); }
    else if (r.state === 'stops') { a = T('rainStops', { w: what, m: mins(r.at) }); b = lvl; } else { a = T('rainNow', { w: what }); b = lvl; }
    const ic = r.state === 'dry' ? (F.ph === 'night' ? icon('partly', true) : icon('partly', false)) : icon(snow ? 'snow' : r.level === 'strong' ? 'heavy' : 'rain');
    const src = nc.src === 'radar' ? T('live') + ' DWD' : nc.src === 'flow' ? T('flowShort') : T('srcModel');
    return `<section class="card" id="rain"><div class="rainline">${ic}<div><b>${esc(a)}</b><span class="soft">${esc([b, src].filter(Boolean).join(' · '))}</span></div></div>${r.state === 'dry' ? '' : ncChart(nc)}</section>`;
  }
  function ncChart(nc) {
    const W0 = 330, H0 = 74, base = 56, s = nc.steps, w = W0 / s.length, top = Math.max(2.5, ...s.map((x) => x.mm)); const y = (v) => Math.sqrt(v / top) * 46; let o = '';
    s.forEach((x, i) => { const h = x.mm >= 0.05 ? Math.max(3, y(x.mm)) : 0; if (h) { const bw = Math.max(3, w - 2.5); o += `<path d="M${(i * w).toFixed(1)} ${base}v-${(h - Math.min(3, h / 2)).toFixed(1)}q0 -${Math.min(3, h / 2)} 3 -${Math.min(3, h / 2)}h${(bw - 6).toFixed(1)}q3 0 3 ${Math.min(3, h / 2)}v${(h - Math.min(3, h / 2)).toFixed(1)}z" fill="var(--wet)"/>`; } });
    const lab = [0, 30, 60, 90, 120].map((m) => { const t = s[0].t + m * 6e4, x = m * 6e4 / (s.length * nc.step * 6e4) * W0; return x > W0 - 2 ? '' : `<text x="${x > W0 - 20 ? W0 : x.toFixed(1)}" y="72" text-anchor="${!m ? 'start' : x > W0 - 20 ? 'end' : 'middle'}">${m ? hm(t, F.tz) : T('now')}</text>`; }).join('');
    return `<div class="ncbars"><svg viewBox="0 0 ${W0} ${H0}" role="img" aria-label="${T('next2')}"><path d="M0 ${base + .5}H${W0}" stroke="var(--line)"/>${o}${lab}<text x="${W0}" y="9" text-anchor="end">max ${num(Math.max(...s.map((x) => x.mm)), 1)} mm/h</text></svg></div>`;
  }

  /* Wind by the strength of its gusts: calm hours stay grey, from 40 km/h on it gets noticeable. The German weather service warns from 50, 65 (storm) and 90 km/h (heavy storm). */
  const gale = (g) => (g >= 90 ? 4 : g >= 65 ? 3 : g >= 50 ? 2 : g >= 40 ? 1 : 0), GC = ['var(--whisk)', 'var(--s3)', 'var(--warm)', 'var(--s8)', 'var(--r7)'];
  const windBar = (x, y, w, top, v, g) => { const q = (k) => Math.max(2, Math.min(k, 90) / 90 * top), a = q(Math.max(g || 0, v || 0)), b = Math.min(a, q(v || 0)), c = GC[gale(g || 0)], r = Math.min(5, a / 2); return `<rect x="${x - w / 2}" y="${(y - a).toFixed(1)}" width="${w}" height="${a.toFixed(1)}" rx="${r.toFixed(1)}" fill="${c}" opacity=".42"/><rect x="${x - w / 2}" y="${(y - b).toFixed(1)}" width="${w}" height="${b.toFixed(1)}" rx="${Math.min(5, b / 2).toFixed(1)}" fill="${c}"/>`; };
  const CW = 54, BACK = 24, cap = (t) => t[0].toUpperCase() + t.slice(1);

  function hourly() {
    const n0 = Math.min(BACK, F.hi), hs = F.hours.slice(F.hi - n0, F.hi + 49), cw = CW, W0 = hs.length * cw, H0 = 294, P0 = n0 * cw; const ts = hs.map((x) => x.temp), mi = Math.min(...ts), ma = Math.max(...ts), sp = Math.max(ma - mi, 4); const Y = (v) => 112 - (v - mi) / sp * 34, X = (i) => i * cw + cw / 2;
    const mx = Math.max(2, ...hs.map((x) => x.mm || 0)); let s = '', pts = hs.map((x, i) => [X(i), Y(x.temp)]);
    const curve = (a, b) => { let path = `M${pts[a]}`; for (let i = a + 1; i <= b; i++) { const [p, q] = pts[i - 1], [c, d] = pts[i], m = (p + c) / 2; path += `C${m.toFixed(1)} ${q.toFixed(1)} ${m.toFixed(1)} ${d.toFixed(1)} ${c.toFixed(1)} ${d.toFixed(1)}`; } return path; };
    hs.forEach((x, i) => {
      const hr = hh(x.t, F.tz), mid = hr === '00', is = i === n0, old = i < n0; const k = is ? F.kind : x.kind; if (mid && i) s += `<path d="M${i * cw} 6V${H0 - 6}" stroke="var(--line)"/>`;
      s += `<text x="${X(i)}" y="17" text-anchor="middle" class="${is || mid ? 'd' : ''}">${is ? T('now') : mid ? fmt(x.t, F.tz, { weekday: 'short' }).replace('.', '') : hr}</text>`;
      s += icon(k, is ? F.ph === 'night' : x.night).replace('<svg class="wi"', `<svg x="${X(i) - 17}" y="22" width="34" height="34"`);
      s += `<text class="t" x="${X(i) + 2}" y="${(Y(x.temp) - 10).toFixed(1)}" text-anchor="middle">${deg(is ? F.cur.temp : x.temp)}</text>`;
      // Rain: the bar and the lower number are the amount, the upper number is the chance (for hours to come)
      const h = x.mm >= 0.05 ? Math.max(3, Math.sqrt(Math.min(x.mm, mx) / mx) * 24) : 0; if (h) s += `<rect x="${X(i) - 12}" y="${148 - h}" width="24" height="${h}" rx="4" fill="var(--wet)"/>`;
      if (!old && x.prob != null) s += `<text x="${X(i)}" y="165" text-anchor="middle" class="${x.prob >= 20 ? 'w' : x.prob < 5 ? 'f' : ''}">${x.prob}%</text>`; if (h) s += `<text x="${X(i)}" y="${old ? 165 : 180}" text-anchor="middle" class="w">${mmTxt(x.mm)}</text>`;
      // Wind: the arrow flies with the wind, the bar shows mean (full) and gusts (light) on a fixed scale, so a windy day stands out
      const wv = is && F.cur.wind != null ? F.cur.wind : x.wind, gv = is && F.cur.gust != null ? Math.max(F.cur.gust, wv) : x.gust, wd = is && F.cur.dir != null ? F.cur.dir : x.dir; if (wv != null) { const top = Math.min(gv == null ? wv : gv, 90) / 90 * 46;
        s += `<g transform="translate(${X(i)} 264) rotate(${(wd || 0) + 180}) scale(${(0.62 + Math.min(wv, 60) / 60 * 0.4).toFixed(2)})"><path d="M0 -10L6 7Q0 3 -6 7Z" fill="${gale(gv) ? GC[gale(gv)] : 'var(--soft)'}"/></g>${windBar(X(i), 248, 22, 46, wv, gv)}${gv == null ? '' : `<text class="${gale(gv) ? 'd' : ''}" x="${X(i)}" y="${(248 - Math.max(2, top) - 5).toFixed(1)}" text-anchor="middle">${num(gv)}</text>`}<text x="${X(i)}" y="287" text-anchor="middle">${num(wv)}</text>`; }
    });
    const g = Math.max(...hs.slice(n0, n0 + 25).map((x) => x.gust || 0)), path = (a, b, o) => (b > a ? `<path d="${curve(a, b)}" fill="none" stroke="var(--warm)" stroke-width="3" stroke-linecap="round" opacity="${o}"/>` : ''), line = (y) => `<path d="M0 ${y}H${W0}" stroke="var(--line)"/>`;
    return `<section class="card"><header><h2>${T('hourly')}</h2><span class="soft">${g >= 40 ? `${cap(T('gustsTo'))} ${num(g)} km/h` : ''}</span></header><div class="scroll" id="hours" data-now="${P0}"><svg width="${W0}" height="${H0}" viewBox="0 0 ${W0} ${H0}" role="img" aria-label="${T('hourly')}">${P0 ? `<rect width="${P0}" height="${H0}" rx="16" fill="var(--fill)"/>` : ''}${line(148.5)}${line(248.5)}${path(0, n0, 0.55)}${path(n0, hs.length - 1, 1)}${s}</svg></div><p class="leg"><span><i style="background:var(--wet)"></i>${T('rainLeg')}</span><span><i style="background:linear-gradient(0deg,var(--whisk) 55%,color-mix(in srgb,var(--whisk) 42%,transparent) 0)"></i>${T('windLeg')}</span></p></section>`;
  }

  function daily() {
    const ds = F.days; const lo = Math.min(...ds.map((d) => Math.min(d.lo, d.lo10 == null ? 99 : d.lo10))), hi = Math.max(...ds.map((d) => Math.max(d.hi, d.hi90 == null ? -99 : d.hi90))), q = (v) => (v - lo) / Math.max(hi - lo, 1) * 100;
    const rows = ds.map((d, i) => {
      const wet = d.prob >= 5 || d.mm >= 0.3, few = d.prob < 20 && d.mm < 0.3, gu = gale(d.gust); const wk = d.hi90 == null ? '' : `<u style="left:${q(d.lo10).toFixed(1)}%;right:${(100 - q(d.hi90)).toFixed(1)}%"></u>`;
      return `<button class="day" data-day="${i}" aria-expanded="false"><span class="n">${esc(dname(d.t, i))}<small>${fmt(d.t, F.tz, { day: 'numeric', month: 'numeric' })}</small></span>${icon(d.kind, false)}<span class="p num${few ? ' few' : ''}">${wet ? (d.prob == null ? '' : d.prob + '%') + `<small>${d.snow >= 0.5 ? num(d.snow) + ' cm' : mmTxt(d.mm) ? mmTxt(d.mm) + ' mm' : ''}</small>` : ''}</span><span class="lo num">${deg(d.lo)}</span><span class="bar${gu ? ' wy' : ''}">${wk}<i style="left:${q(d.lo).toFixed(1)}%;right:${(100 - q(d.hi)).toFixed(1)}%;opacity:${Math.max(0.42, Math.min(1, 1.12 - Math.max(0, (d.wide || 0) - 2) * 0.075)).toFixed(2)}"></i>${gu ? `<em class="num" style="--c:${GC[gu]}">${LI.wind}${num(d.gust)} km/h</em>` : ''}</span><span class="hi num">${deg(d.hi)}</span></button><div class="more" hidden></div>`;
    }).join('');
    return `<section class="card" id="daily"><header><h2>${nd(ds.length)}</h2><span class="soft">${modelName(prefs.model)}</span></header>${rows}<p class="hint" style="margin-top:8px">${T('dailyHint')}</p></section>`;
  }
  function dayMore(d) {
    const hs = d.hs, cells = [], top = (g, k) => { const v = g.map((x) => x[k]).filter((x) => x != null); return v.length ? Math.max(...v) : null; }; for (let i = 0; i < hs.length; i += 3) {
      const g = hs.slice(i, i + 3), m = g[1] || g[0], mm = g.reduce((s, x) => s + (x.mm || 0), 0), w = g.find((x) => WET[x.kind] && x.mm >= 0.1), c = mean(g.map((x) => x.cloud).filter((x) => x != null)), pr = top(g, 'prob'), gu = top(g, 'gust'), wi = top(g, 'wind');
      cells.push(`<div>${hh(m.t, F.tz)}${icon(w ? w.kind : m.kind === 'fog' || c == null ? m.kind : Mix.sky(c), m.night)}<b class="num">${deg(m.temp)}</b><em>${pr >= 5 ? pr + '%' : ''}</em><em>${mmTxt(mm)}</em>${wi == null ? '' : `<svg viewBox="0 0 16 30" width="16" height="30">${windBar(8, 30, 14, 30, wi, gu)}</svg><span class="num${gale(gu) ? ' g' : ''}">${num(gu == null ? wi : gu)}</span>`}</div>`); }
    const f = []; const add = (l, v) => f.push(`<span>${l} <b>${v}</b></span>`); add(T('wind'), `${num(d.wind)} km/h`); add(T('gusts'), `${num(d.gust)}`); if (d.sun != null) add(T('sunshine'), `${num(d.sun / 3600, 1)} h`); if (d.uv != null) add('UV', num(d.uv)); if (d.rise) add('☀', `${hm(d.rise, F.tz)} – ${hm(d.set, F.tz)}`); if (d.hi10 != null) { add('↑', `${deg(d.hi10)} ${T('to')} ${deg(d.hi90)}`); add('↓', `${deg(d.lo10)} ${T('to')} ${deg(d.lo90)}`); }
    return `<div class="six num">${cells.join('')}</div><div class="facts num">${f.join('')}</div>`;
  }

  function weeks() {
    const s = F.weeks && F.weeks.d; if (!s || !s.weekly) return ''; const w = s.weekly, m = s.monthly; const last = F.days.length ? F.days[F.days.length - 1].key : ''; const rows = [];
    const line = (n, sub, t, a, p, pa) => {
      const wd = Math.min(Math.abs(a) / 5, 1) * 50; const base = p - pa, rel = base > 0 ? pa / base : 0; const r = Math.abs(a) < 0.3 ? T('usual') : `${num(Math.abs(a), 1)}° ${T(a > 0 ? 'warmer' : 'colder')}`; const rr = Math.abs(rel) < 0.12 ? `${T('rainw')} ${T('usual')}` : T(rel > 0 ? 'wetter' : 'drier');
      return `<div class="wk"><span class="n">${n}<small>${sub}</small></span><span class="a"><i class="${a >= 0 ? 'up' : 'dn'}" style="width:${wd.toFixed(1)}%"></i></span><span class="x"><b>${r}</b><br>${rr}</span></div>`;
    };
    const dm = (k) => fmt(W.keyDate(k), 'UTC', { day: 'numeric', month: 'short' }).replace('.', ''); let endW = '';
    w.time.forEach((k, i) => { const e = new Date(W.keyDate(k) + 6 * 864e5).toISOString().slice(0, 10); if (w.temperature_2m_anomaly[i] == null || e <= last) return; endW = e; rows.push(line(`${dm(k)}`, `${T('to')} ${dm(e)} · ⌀ ${deg(w.temperature_2m_mean[i])}`, 0, w.temperature_2m_anomaly[i], w.precipitation_mean[i], w.precipitation_anomaly[i])); });
    if (m) m.time.forEach((k, i) => { if (m.temperature_2m_anomaly[i] == null || k < endW) return; rows.push(line(fmt(W.keyDate(k), 'UTC', { month: 'long' }), `⌀ ${deg(m.temperature_2m_mean[i])}`, 0, m.temperature_2m_anomaly[i], m.precipitation_mean[i], m.precipitation_anomaly[i])); });
    if (!rows.length) return ''; return `<section class="card"><header><h2>${T('weeks')}</h2><span class="soft">ECMWF</span></header>${rows.join('')}<p class="hint" style="margin-top:8px">${T('weeksHint')}</p></section>`;
  }

  function tiles() {
    const c = F.cur, d = F.days[0] || {}; const uvw = (u) => T(u < 3 ? 'uv0' : u < 6 ? 'uv1' : u < 8 ? 'uv2' : 'uv3'); const mo = d.moon == null ? null : d.moon > 1 ? d.moon / 360 : d.moon;
    const dirs = T('dirs').split(','); const dir = dirs[Math.round((c.dir || 0) / 45) % 8]; const p = F.days.length && d.rise ? Math.min(1, Math.max(0, (now() - d.rise) / (d.set - d.rise))) : 0; const up = now() > d.rise && now() < d.set; const sx = 10 + p * 80, sy = 46 - Math.sin(p * Math.PI) * 36;
    const moonSvg = () => { const k = Math.cos(mo * 2 * Math.PI), wax = mo <= .5; return `<svg width="52" height="52" viewBox="-26 -26 52 52"><circle r="23" fill="var(--whisk)" opacity=".45"/><path d="M0 -23A23 23 0 0 ${wax ? 1 : 0} 0 23A${(Math.abs(k) * 23).toFixed(1)} 23 0 0 ${(wax ? k > 0 : k < 0) ? 0 : 1} 0 -23z" fill="#ffd978"/></svg>`; };
    return `<div class="tiles"><section class="tile row"><div><h3>${T('wind')}</h3><div class="v num">${num(c.wind)} <small>km/h</small></div><div class="s">${dir}, ${T('gusts')} ${num(c.gust)}</div></div><svg width="54" height="54" viewBox="-27 -27 54 54"><circle r="24" fill="none" stroke="var(--line)" stroke-width="3"/><g transform="rotate(${(c.dir || 0) + 180})"><path d="M0 -17L8 11Q0 5 -8 11Z" fill="var(--accent)"/></g></svg></section>
      <section class="tile"><h3>${T('sun')}</h3><svg viewBox="0 0 100 52" style="width:100%;max-height:62px"><path d="M10 46A46 41 0 0 1 90 46" fill="none" stroke="var(--line)" stroke-width="3" stroke-linecap="round"/>${up ? `<circle cx="${sx.toFixed(1)}" cy="${sy.toFixed(1)}" r="6.5" fill="var(--warm)"/>` : ''}</svg><div class="s num" style="display:flex;justify-content:space-between"><span>${d.rise ? hm(d.rise, F.tz) : '–'}</span><span>${d.set ? hm(d.set, F.tz) : '–'}</span></div></section>
      <section class="tile"><h3>${T('humidity')}</h3><div class="v num">${num(c.hum)} <small>%</small></div><div class="s">${T('dew')} ${deg(c.dew)}</div></section>
      <section class="tile"><h3>${T('uv')}</h3><div class="v num">${num(c.uv)} <small>${uvw(c.uv || 0)}</small></div><div class="s">${T('uvmax')} ${num(d.uv)}</div></section>
      <section class="tile"><h3>${T('pressure')}</h3><div class="v num">${num(c.pres)} <small>hPa</small></div><div class="s">${T('vis')} ${c.vis == null ? '–' : c.vis >= 1e4 ? num(c.vis / 1000) : num(c.vis / 1000, 1)} km</div></section>
      ${mo == null ? '' : `<section class="tile row"><div><h3>${T('moon')}</h3><div style="font:500 16px/1.25 var(--disp)">${T('m' + Math.round(mo * 8) % 8)}</div></div>${moonSvg()}</section>`}</div>`;
  }
  const modelName = (id) => (id === 'mix' ? T('mix') : id === 'best' ? 'Best match' : W.model(id).name);

  const sea = () => { try { return Sea.card(F, F.sea, { dname }); } catch (e) { console.warn('sea', e.message); return ''; } }, link = (u) => { if (N && N.openUrl) N.openUrl(u); else root.open(u, '_blank', 'noopener'); };
  let roll = -24; const unroll = () => { const s = $('#hours'); if (s) s.scrollLeft = +s.dataset.now + roll; }; // a hidden tab forgets where it was
  function draw() {
    if (!F) return; paintSky(F); hero(); if (draw.at !== pk(F.p)) { draw.at = pk(F.p); roll = -24; } // the hours stay where they were, seen from now
    $('#cards').innerHTML = rainCard() + hourly() + daily() + sea() + tiles() + weeks() + `<div class="credits"><b>${T('updated', { t: hm(F.at, F.tz) })}</b>${T('src')}</div>`;
    { const s = $('#hours'); unroll(); s.addEventListener('scroll', () => { if (s.clientWidth && s.isConnected) roll = s.scrollLeft - s.dataset.now; }, { passive: true }); } hint(); if (tab === 'models') Models.draw();
  }
  $('#cards').addEventListener('click', (e) => { if (Sea.click(e, link)) return; const b = e.target.closest('.day'); if (!b) return; const m = b.nextElementSibling, open = m.hidden; if (open && !m.innerHTML) m.innerHTML = dayMore(F.days[+b.dataset.day]); m.hidden = !open; b.setAttribute('aria-expanded', open); });

  /* ---------- loading: show the quick parts first, add the rest as it arrives ---------- */
  let ticket = 0;
  async function refresh(force) {
    const my = ++ticket, p = place(); if (!p) return welcome(); $('#home').classList.remove('empty'); document.body.classList.remove('new'); const part = { mods: W.peek('x:' + pk(p)), ens: W.peek('e:' + pk(p)), weeks: W.peek('w:' + pk(p)), learned: Learn.table(p) }; let past = (W.peek('y:' + pk(p)) || {}).list || [], latest = null; const sights = () => { const o = past.filter((q) => !q.no && q.t > now() - 27 * H && !(latest && q.t > latest.t - 0.4 * H)); if (latest) o.push(latest); return o; };
    const old = W.peek('m:' + pk(p)); let main = old; let nc = null;
    const show = () => { if (my !== ticket || !main) return; F = build(p, main, part.mods, part.ens, part.learned, sights()); F.learned = part.learned; F.weeks = part.weeks; F.sea = part.sea; F.nc = nc || modelNc(main); F.rain = W.readNowcast(F.nc); draw(); };
    if (old && now() - old.at < 6 * H) show(); else if (!F || F.p.id !== p.id) splash(p);
    try { main = await load.main(p, force); } catch (e) { if (my !== ticket) return; if (old) { main = Object.assign({ stale: true }, old); show(); } else splash(p, true); return; }
    if (my !== ticket) return; show();
    const jobs = [W.nowcast(p, main, force).then((x) => { nc = x; }), load.models(p, force).then((x) => { part.mods = x; }), load.ens(p).then((x) => { part.ens = x; }), load.weeks(p).then((x) => { part.weeks = x; })];
    jobs.push(jobs[1].then(() => Promise.allSettled(jobs.slice(0, 4))).then(() => (my === ticket ? Learn.learn(p, main.d.elevation) : null)).then((x) => { if (x) part.learned = x; }));
    jobs.push(Sea.load(p, force).then((x) => { part.sea = x; }));
    jobs.push(Seen.at(p.lat, p.lon).then((x) => { latest = x; })); jobs.push(Seen.past((t) => Seen.at(p.lat, p.lon, t), past).then((x) => { past = x; W.put('y:' + pk(p), { at: now(), list: x }); }));
    let pend = false; jobs.forEach((j) => j.then(() => { if (!pend) { pend = true; setTimeout(() => { pend = false; const top = $('#home').scrollTop, open = [...document.querySelectorAll('.day[aria-expanded=true]')].map((b) => b.dataset.day); show(); open.forEach((i) => { const b = document.querySelector(`.day[data-day="${i}"]`); if (b) b.click(); }); $('#home').scrollTop = top; }, 120); } }).catch(() => { /* the main forecast stands on its own */ }));
    await Promise.allSettled(jobs);
  }
  function modelNc(main) { const m = main.d.minutely_15, off = main.d.utc_offset_seconds; return { src: 'model', step: 15, steps: m ? m.time.map((t, i) => ({ t: toMs(t, off), mm: (m.precipitation[i] || 0) * 4 })).filter((s) => s.t >= now() - 15 * 6e4).slice(0, 9) : [] }; }
  function welcome() {
    F = null; document.body.classList.add('new'); document.body.dataset.theme = 'day'; document.body.dataset.sky = 'deep'; scene.set({ kind: 'partly', phase: 'day', season: 'spring', temp: 18, wind: 8, moon: 0.4, snowCover: false }); cloud.place(); $('#placeName').textContent = ''; $('#placeDown').innerHTML = ''; $('#cards').innerHTML = '';
    $('#hero').innerHTML = `<div class="welcome"><div class="hello">${T('welcome')}</div><p>${T('welcomeSub')}</p><button class="btn" id="wLoc">${LI.locate}<span>${T('useLoc')}</span></button><button class="btn quiet" id="wFind">${LI.search}<span>${T('findPlace')}</span></button></div>`; $('#wLoc').onclick = () => { $('#wLoc span').textContent = T('locating'); locate('use'); }; $('#wFind').onclick = openSearch;
  }
  function splash(p, failed) {
    F = null; $('#placeName').textContent = p.name; $('#placeDown').innerHTML = LI.down; $('#cards').innerHTML = ''; $('#hero').innerHTML = `<div class="splash"><div class="cond" style="margin-top:24px">${T(failed ? 'fail' : 'loading')}</div>${failed ? `<button class="btn" id="retry">${T('retry')}</button>` : ''}</div>`;
    clearTimeout(splash.t); if (failed) { $('#retry').onclick = () => refresh(true); splash.t = setTimeout(() => { if (!F && awake) refresh(); }, 15000); }
  }

  /* ---------- where is the phone? ---------- */
  let why = ''; // what the position is for: use (show it), map (radar), peek (quietly, for the hint), keep (alerts, widget)
  function locate(w) { why = w; if (N) w === 'use' || w === 'map' ? N.locateNow() : N.locate(); else if (web) web.locate(w === 'use' || w === 'map'); else if (navigator.geolocation) navigator.geolocation.getCurrentPosition((g) => onNative('location', { lat: g.coords.latitude, lon: g.coords.longitude, name: T('here'), at: now() }), () => onNative('location', { error: 'denied' })); else onNative('location', { error: 'fail' }); }
  let waved = '';
  function hint() {
    const b = $('#hereHint'), g = prefs.gps, p = place(), far = g && p && prefs.sel !== 'gps' && now() - g.at < 6 * H && km(p.lat, p.lon, g.lat, g.lon) > 25 && waved !== pk(g); b.hidden = !far; if (!far) return;
    b.innerHTML = `${LI.pin}<span>${esc(T('youAre', { p: g.name }))}</span><button id="hhGo">${T('showIt')}</button><button id="hhNo" aria-label="${T('hidden')}">${LI.close}</button>`; $('#hhGo').onclick = () => choose('gps'); $('#hhNo').onclick = () => { waved = pk(g); hint(); };
  }
  const stale = () => !prefs.gps || now() - prefs.gps.at > (prefs.gps.cc ? 15 : 0.5) * 6e4; // without a country the phone did not know the name yet
  function whereabouts() { hint(); if (N && info().loc && stale()) locate(prefs.sel === 'gps' ? 'keep' : 'peek'); else if (web && stale()) { if (prefs.sel === 'gps') locate('keep'); else web.quiet().then((y) => { if (y && !why) locate('peek'); }); } }

  /* ---------- navigation ---------- */
  function nav() { $('#nav').innerHTML = [['home', 'forecast'], ['radar', 'radar'], ['tour', 'trail'], ['models', 'models']].map(([id, l]) => `<button data-tab="${id}" ${tab === id ? 'aria-current="page"' : ''}>${LI[id]}<span>${T(l)}</span></button>`).join(''); }
  function go(t) {
    if (t === tab) { if (t === 'home') $('#home').scrollTo({ top: 0, behavior: 'smooth' }); return; }
    if (tab === 'radar') Radar.hide(); tab = t; document.body.dataset.tab = t; for (const s of ['home', 'radar', 'tour', 'models']) $('#' + s).hidden = s !== t; if (t === 'home') unroll(); nav(); motion(); bars(); if (t === 'radar') Radar.show(); if (t === 'models') Models.draw(); if (t === 'tour') Tour.show(); else Tour.hide();
  }
  $('#nav').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) go(b.dataset.tab); });

  // A slow finger is still a finger: a long press on a button counts as a tap.
  document.addEventListener('contextmenu', (e) => { if (e.target.closest('input')) return; e.preventDefault(); const b = e.target.closest('button'); if (b) b.click(); else if (e.target.closest('#home') && !e.target.closest('.cards') && cloud.hit(e.clientX, e.clientY)) cloud.poke(); });

  let awake = true; const calm = matchMedia('(prefers-reduced-motion:reduce)');
  function motion() { const on = awake && tab === 'home' && !stack.length && $('#home').scrollTop < innerHeight * 0.8 && !calm.matches; if (on) { scene.start(); cloud.start(); } else { scene.stop(); cloud.stop(); } }
  // The cloud moves with the page in the browser's own scroll animation (app.css). Only old browsers need a hand.
  const box = $('#cloudBox'), smooth = root.CSS && CSS.supports('animation-timeline', 'scroll()') && CSS.supports('timeline-scope', '--x');
  $('#home').addEventListener('scroll', () => { if (!smooth) box.style.transform = `translate3d(0,${(-Math.min($('#home').scrollTop, innerHeight) * 0.25).toFixed(1)}px,0)`; motion(); bars(); }, { passive: true });
  function size() { scene.resize(innerWidth, Math.max(innerHeight, 480)); cloud.place(); } addEventListener('resize', size);
  $('#home').addEventListener('click', (e) => { if (!e.target.closest('button,.cards') && cloud.hit(e.clientX, e.clientY)) cloud.poke(); });

  function toast(s) { const t = $('#toast'); t.textContent = s; t.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('on'), 3400); }
  function sheet(html, on) { const s = $('#sheet'); s.innerHTML = html; if (s.hidden) { s.hidden = false; } stack = [1]; on(s); const x = s.querySelector('[data-close]'); if (x) x.onclick = close; motion(); bars(); }
  function close() { $('#sheet').hidden = true; $('#sheet').innerHTML = ''; stack = []; motion(); bars(); }
  root.onBack = () => { if (stack.length) { close(); return true; } if (tab === 'tour' && Tour.back()) return true; if (tab !== 'home') { go('home'); return true; } return false; };

  /* ---------- search and saved places ---------- */
  $('#placeBtn').onclick = openSearch; $('#gearBtn').innerHTML = LI.gear; $('#gearBtn').onclick = openSettings;
  let temps = {};
  function openSearch() {
    sheet(`<header><button class="round" data-close aria-label="${T('back') || ''}">${LI.back}</button><label class="field">${LI.search}<input id="q" type="text" inputmode="search" enterkeyhint="search" autocomplete="off" autocorrect="off" spellcheck="false" placeholder="${T('search')}" aria-label="${T('search')}"></label></header><div class="body" id="sb"></div>`, (s) => {
      const q = s.querySelector('#q'); let tm, seq = 0; saved(); q.oninput = () => { clearTimeout(tm); const v = q.value.trim(); if (v.length < 2) { seq++; saved(); return; } tm = setTimeout(async () => { const my = ++seq; const r = await find(v).catch(() => null); if (my !== seq || !$('#sb')) return; hits(r); }, 260); };
      q.onkeydown = (e) => { if (e.key === 'Enter') { const b = $('#sb .it[data-hit]'); if (b) b.click(); q.blur(); } }; setTimeout(() => q.focus(), 260);
    });
  }
  const item = (p, o) => `<div class="it ${p.id === prefs.sel ? 'sel' : ''}" data-id="${esc(p.id)}">${o.lead || ''}<button class="g" data-pick="${esc(p.id)}"><b>${esc(p.name)}</b><span>${esc(p.sub || '')}</span></button>${o.tail || ''}</div>`;
  function saved() {
    const b = $('#sb'); if (!b) return; const ps = prefs.places; const tail = (p) => { const t = temps[pk(p)]; return (t ? icon(kindOf(t.c), !t.d) + `<span class="q num">${deg(t.t)}</span>` : '') + `<button class="round on" data-star="${esc(p.id)}" aria-label="${T('remove')}">${LI.starOn}</button>`; };
    b.innerHTML = `<div class="list"><div class="it ${prefs.sel === 'gps' ? 'sel' : ''}">${LI.locate}<button class="g" id="useGps"><b>${T('here')}</b><span>${esc(prefs.gps ? prefs.gps.name : T('hereSub'))}</span></button></div></div>${ps.length ? `<div class="lbl">${T('saved')}</div>` : ''}<div class="list">${ps.map((p) => item(p, { tail: tail(p) })).join('')}</div><p class="hint" style="padding:0 6px">${T('searchHint')}</p>`;
    $('#useGps').onclick = () => { $('#useGps span').textContent = T('locating'); locate('use'); };
    b.onclick = (e) => { const st = e.target.closest('[data-star]'), pi = e.target.closest('[data-pick]'); if (st) { if (prefs.places.length < 2 && !prefs.gps) return; prefs.places = prefs.places.filter((p) => p.id !== st.dataset.star); if (prefs.sel === st.dataset.star) { prefs.sel = prefs.places.length ? prefs.places[0].id : 'gps'; refresh(); } save(); saved(); } else if (pi) choose(pi.dataset.pick); };
    if (ps.length && ps.some((p) => !temps[pk(p)] || now() - temps[pk(p)].at > 10 * 6e4)) load.multi(ps).then((r) => { (Array.isArray(r) ? r : [r]).forEach((x, i) => { temps[pk(ps[i])] = { t: x.current.temperature_2m, c: x.current.weather_code, d: x.current.is_day, at: now() }; }); if ($('#q') && $('#q').value.trim().length < 2) saved(); }).catch(() => {});
  }
  // Ask in both languages and keep the name that the person typed: "Znojmo" stays Znojmo, "München" stays München.
  async function find(v) {
    const g = (l) => W.getJSON(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(v)}&count=12&language=${l}`, 9000).then((r) => r.results || []); const [a, b] = await Promise.all([g(W.lang()), g(W.lang() === 'de' ? 'en' : 'de').catch(() => [])]); const fold = (s) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''); const q = fold(v.split(',')[0]); const other = {}; b.forEach((x) => { other[x.id] = x; }); const ids = new Set(a.map((x) => x.id)); let all = a.concat(b.filter((x) => !ids.has(x.id)));
    const top = all[0], fits = (x) => x && fold(x.name).startsWith(q); const L3 = top && { CZ: 'cs', SK: 'sk', PL: 'pl', ES: 'es', IT: 'it', FR: 'fr', PT: 'pt', HU: 'hu', DK: 'da', SE: 'sv', NL: 'nl', BE: 'nl', RO: 'ro', HR: 'hr', SI: 'sl', TR: 'tr' }[top.country_code];
    if (top && L3 && L3 !== W.lang() && !fits(top) && !fits(other[top.id])) (await g(L3).catch(() => [])).forEach((x) => { if (fits(x)) other[x.id] = x; }); // Praha, Sevilla, Firenze …
    if (/^\d+$/.test(v)) all = all.filter((x) => x.country_code === 'DE').concat(all.filter((x) => x.country_code !== 'DE'));
    return all.map((x) => { const o = other[x.id]; let name = x.name; if (!fold(name).startsWith(q) && o && fold(o.name).startsWith(q)) name = o.name; return { id: String(x.id), name, sub: [x.admin2 && x.admin2 !== name && x.country_code !== 'DE' ? null : null, x.admin1, x.country].filter(Boolean).join(', '), cc: x.country_code, lat: x.latitude, lon: x.longitude, tz: x.timezone, elev: x.elevation }; }).slice(0, 14);
  }
  function hits(r) {
    const b = $('#sb'); if (!r) { b.innerHTML = `<p class="hint" style="padding:12px 6px">${T('fail')}</p>`; return; } if (!r.length) { b.innerHTML = `<p class="hint" style="padding:12px 6px">${T('noHit')}</p>`; return; }
    const draw = () => { b.innerHTML = `<div class="list">${r.map((p) => item(Object.assign({}, p, { sub: p.sub + (p.elev ? ` · ${num(p.elev)}\u00a0m` : '') }), { tail: `<button class="round ${prefs.places.some((x) => x.id === p.id) ? 'on' : ''}" data-star="${p.id}" aria-label="${T('savep')}">${prefs.places.some((x) => x.id === p.id) ? LI.starOn : LI.star}</button>` }).replace('class="it', 'data-hit class="it')).join('')}</div>`; }; draw();
    b.onclick = (e) => { const st = e.target.closest('[data-star]'), it = e.target.closest('.it'); if (!it) return; const p = r.find((x) => x.id === it.dataset.id); if (st) { const i = prefs.places.findIndex((x) => x.id === p.id); if (i < 0) prefs.places.push(p); else if (prefs.places.length > 1) prefs.places.splice(i, 1); save(); draw(); } else { if (!prefs.places.some((x) => x.id === p.id)) prefs.places.push(p); choose(p.id); } };
  }
  function choose(id) { prefs.sel = id; save(); close(); hint(); $('#home').scrollTop = 0; if (tab !== 'home') go('home'); refresh(); }

  /* ---------- settings ---------- */
  function openSettings() {
    const i = info(), a = prefs.alerts; const opt = (v, l, c) => `<option value="${esc(v)}" ${String(v) === String(c) ? 'selected' : ''}>${esc(l)}</option>`; const sw = (id, on) => `<button class="sw" role="switch" id="${id}" aria-checked="${!!on}"></button>`; const places = (c, same) => (same ? opt('sel', T('sameApp'), c) : '') + opt('gps', T('here'), c) + prefs.places.map((p) => opt(p.id, p.name, c)).join('');
    const ok = (good, label, id, sub) => `<div class="row"><div><b>${label}</b>${sub ? `<span>${sub}</span>` : ''}</div>${good ? `<span class="okay">${LI.check}${T('ok')}</span>` : `<button class="btn small" id="${id}">${T(id === 'fAuto' ? 'open' : 'allow')}</button>`}</div>`;
    const hrs = (c) => Array.from({ length: 24 }, (_, h) => opt(h, String(h).padStart(2, '0') + ':00', c)).join('');
    const top = $('#sheet .body') ? $('#sheet .body').scrollTop : 0;
    sheet(`<header><button class="round" data-close>${LI.back}</button><h2>${T('settings')}</h2></header><div class="body">
      ${web ? web.section() : `<div class="lbl">${T('alerts')}</div><div class="set"><div class="row"><div><b>${T('alertsOn')}</b><span>${T('alertsSub')}</span></div>${sw('aOn', a.on)}</div>${a.on ? `
        <div class="row"><b>${T('forPlace')}</b><select id="aPlace">${places(a.place)}</select></div>
        <div class="row"><b>${T('lead')}</b><select id="aLead">${[15, 30, 45, 60, 90].map((m) => opt(m, T('min', { n: m }), a.lead)).join('')}</select></div>
        <div class="row"><b>${T('strength')}</b><select id="aMin">${opt('any', T('any'), a.min)}${opt('mod', T('mod'), a.min)}</select></div>
        <div class="row"><div><b>${T('quiet')}</b><span>${T('quietSub', { a: String(a.from).padStart(2, '0') + ':00', b: String(a.to).padStart(2, '0') + ':00' })}</span></div>${sw('aQuiet', a.quiet)}</div>${a.quiet ? `<div class="row"><select id="aFrom" aria-label="${T('quiet')}">${hrs(a.from)}</select><select id="aTo" aria-label="${T('quiet')}">${hrs(a.to)}</select></div>` : ''}
        ${a.place === 'gps' ? `<div class="row"><div><b>${T('bg')}</b><span>${T('bgSub')}</span></div>${sw('aBg', a.bg && i.bg)}</div>` : ''}` : ''}</div>
      ${a.on ? `<div class="lbl">${T('reliable')}</div><div class="set">${ok(i.notif, T(i.notif ? 'notifOk' : 'notifFix'), 'fNotif')}${ok(i.battery, T(i.battery ? 'batOk' : 'batFix'), 'fBat')}${i.xiaomi ? ok(false, T('auto'), 'fAuto', T('autoSub')) : ''}<button class="btn quiet" id="fTest">${LI.bell}${T('test')}</button></div>` : ''}
      <div class="lbl">${T('widget')}</div><div class="set">${i.widget ? `<button class="btn" id="wAdd">${T('widgetAdd')}</button>` : ''}<div class="row"><b>${T('widgetPlace')}</b><select id="wPlace">${places(prefs.widgetPlace, true)}</select></div>${(prefs.widgetPlace === 'gps' || prefs.widgetPlace === 'sel' && prefs.sel === 'gps') && !i.bg && N ? `<div class="row"><span>${T('widgetGps')}</span><button class="btn small" id="wBg">${T('allow')}</button></div>` : ''}</div>`}
      <div class="lbl">${T('models')}</div><div class="set"><div class="row"><div><b>${T('use')}</b><span>${web ? web.t('use') : T('useHint')}</span></div></div>${modelSelect()}<button class="btn quiet" id="sHow">${LI.info}${T('how')}</button></div>
      <div class="lbl">${T('lang')}</div><div class="set"><div class="row"><b>${T('lang')}</b><select id="sLang">${opt('auto', T('auto2'), prefs.lang)}${opt('de', 'Deutsch', prefs.lang)}${opt('en', 'English', prefs.lang)}${opt('cs', 'Čeština', prefs.lang)}</select></div></div>
      <div class="lbl">${T('sources')}</div><div class="set"><p class="hint">${T('src')}${web ? ' ' + web.t('geo') : ''}</p><p class="hint">Wölkchen ${esc(web ? web.version : i.version || '')}</p></div></div>`, (s) => {
      s.querySelector('.body').scrollTop = top; if (web) web.wire(s); const q = (id, ev, f) => { const e = s.querySelector('#' + id); if (e) e[ev] = () => f(e); }; const again = () => { save(); openSettings(); };
      q('aOn', 'onclick', () => { a.on = !a.on; if (a.on && N && !info().notif) N.askNotifications(); if (a.on && a.place === 'gps' && !prefs.gps) locate('keep'); again(); });
      q('aPlace', 'onchange', (e) => { a.place = e.value; if (e.value === 'gps' && !prefs.gps) locate('keep'); again(); }); q('aLead', 'onchange', (e) => { a.lead = +e.value; again(); }); q('aMin', 'onchange', (e) => { a.min = e.value; again(); }); q('aQuiet', 'onclick', () => { a.quiet = !a.quiet; again(); }); q('aFrom', 'onchange', (e) => { a.from = +e.value; again(); }); q('aTo', 'onchange', (e) => { a.to = +e.value; again(); });
      q('aBg', 'onclick', () => { a.bg = !(a.bg && i.bg); if (a.bg && N && !i.bg) N.askBackground(); again(); });
      q('fNotif', 'onclick', () => N && N.askNotifications()); q('fBat', 'onclick', () => N && N.askBattery()); q('fAuto', 'onclick', () => N && N.openAutostart()); q('fTest', 'onclick', () => { if (N && !N.testAlert()) N.askNotifications(); });
      q('wBg', 'onclick', () => N && N.askBackground()); q('sHow', 'onclick', () => Models.how()); q('wAdd', 'onclick', () => N && N.pinWidget()); q('wPlace', 'onchange', (e) => { prefs.widgetPlace = e.value; if (e.value === 'gps' && !prefs.gps) locate('keep'); again(); }); q('sModel', 'onchange', (e) => setModel(e.value)); q('sLang', 'onchange', (e) => { prefs.lang = e.value; W.setLang(); nav(); if (F) draw(); else refresh(); Radar.relabel(); if (web) web.offer(); again(); });
    });
  }
  function modelSelect() { return `<select id="sModel" style="max-width:none;width:100%">${[['mix', T('mix')], ['best', 'Best match (Open-Meteo)']].concat(W.MODELS.filter((m) => !m.ens).map((m) => [m.id, `${m.name}, ${T('range', { n: nd(m.n) })}`])).map(([v, l]) => `<option value="${v}" ${v === prefs.model ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>`; }
  function setModel(id) { prefs.model = id; save(); refresh(); }
  Object.assign(root.App, { modelSelect, setModel, modelName, refresh, locate, stale, sheet });

  /* ---------- the Tour tab: a page of its own in tour/, loaded when first opened. It only gets what it needs to look and speak like us. ---------- */
  const Tour = root.Tour = (() => {
    let f = null, up = false, on = false; const wait = [];
    const css = getComputedStyle(document.documentElement), state = () => { if (!up) return; const p = place(), g = prefs.gps; f.contentWindow.onHost('state', { on, lang: W.lang(), theme: document.body.dataset.theme, st: css.getPropertyValue('--st'), sb: css.getPropertyValue('--sb'), native: !!N, place: p && { id: p.id, name: p.name, lat: p.lat, lon: p.lon, cc: p.cc || '' }, gps: g && { lat: g.lat, lon: g.lon, at: g.at } }); };
    const send = (what, v) => { if (up) f.contentWindow.onHost(what, v); else if (what !== 'resume' && what !== 'http') { wait.push([what, v]); if (!f) make(); } };
    function make() { f = document.createElement('iframe'); f.title = T('trail'); f.src = 'tour/index.html'; $('#tour').append(f); }
    root.onTour = (what, v) => { if (what === 'ready') { up = true; state(); wait.splice(0).forEach((m) => f.contentWindow.onHost(...m)); } else if (what === 'cover') document.body.classList.toggle('covered', !!v); else if (what === 'locate') locate('peek'); else if (what === 'toast') toast(v); else if (what === 'open' && /^https:\/\//.test(v)) link(v); };
    return { send, state, show() { on = true; if (!f) make(); else state(); }, hide() { if (!on) return; on = false; document.body.classList.remove('covered'); state(); }, back: () => up && f.contentWindow.onBack() };
  })();

  /* ---------- messages from the phone ---------- */
  root.onNative = (what, v) => {
    if (what === 'http') { if (String(v.id)[0] === 'x') Tour.send('http', v); else W.answer(v.id, v.ok, v.body); }
    else if (what === 'gpx' || what === 'mapylink' || what === 'text' || what === 'badfile') { if (tab !== 'tour') go('tour'); Tour.send(what, v); }
    else if (what === 'insets') { const r = document.documentElement.style; r.setProperty('--st', v.top + 'px'); r.setProperty('--sb', v.bottom + 'px'); Tour.state(); }
    else if (what === 'location') {
      const w = why; why = v.more ? (w === 'map' ? w : 'keep') : ''; if (v.error) { if (w !== 'peek' && w !== 'keep') toast(T(v.error === 'fail' ? 'locFail' : 'locDenied')); if ($('#useGps')) saved(); if ($('#wLoc')) welcome(); if (w === 'map') Radar.here(null); return; }
      const g = prefs.gps, moved = !g || km(g.lat, g.lon, v.lat, v.lon) > 1.5; if (g && !moved && !v.cc && g.cc) { v.name = g.name; v.sub = g.sub; v.cc = g.cc; } /* keep the name we already know */ const renamed = g && g.name !== v.name; prefs.gps = { name: v.name, sub: v.sub || '', cc: v.cc || '', lat: v.lat, lon: v.lon, at: v.at }; save();
      if (w === 'use') choose('gps'); else if (prefs.sel === 'gps' && (moved || renamed || !F)) refresh(); else if (w !== 'map' && $('#aOn')) openSettings(); Radar.here(prefs.gps, w === 'map', v.more); hint();
    } else if (what === 'info') { if ($('#aOn')) { if (prefs.alerts.bg && !info().bg) { prefs.alerts.bg = false; save(); } openSettings(); } }
    else if (what === 'pause') { awake = false; motion(); Radar.pause(); }
    else if (what === 'resume') { awake = true; motion(); Tour.send('resume'); if (F && now() - F.at > 10 * 6e4) refresh(); else if (F) draw(); if (!document.body.classList.contains('new')) whereabouts(); if ($('#aOn')) openSettings(); }
  };

  if (N && N.ready) N.ready();
  nav(); size(); document.fonts.ready.then(() => { if (!scene.running) scene.frame(scene.lastT || 1); }); motion(); refresh(); if (place()) whereabouts();
  setInterval(() => { if (awake && F && now() - F.at > 10 * 6e4) refresh(); }, 6e4);
})(window);
