/* Looks back: what was measured, what had the models said? Feeds the Wölkchen mix and "Who was right lately?". */
(function (root) {
  'use strict';
  const { N, T, num, now, pk, km, cached, peek, put, MODELS, model } = W, DAY = 864e5, M = root.Mix;
  const iso = (ms) => new Date(ms).toISOString().slice(0, 10), NOBIG = new Set(['US', 'CA', 'DE', 'BR', 'AU', 'RU', 'CN', 'IN']); // those lists of airports are split up or far too long
  const api = (id) => (id === 'best' ? 'best_match' : model(id).api), IDS = ['best'].concat(MODELS.filter((m) => !m.ens).map((m) => m.id));

  /* ---------- measurements ---------- */
  // {name, km, lat, lon, by, v: {variable: [hourly from "from", UTC]}} or null
  let oops = false; // the last look for measurements failed, instead of finding none
  async function station(p, from, to, elev) {
    oops = false;
    const n = Math.round((to - from) / 36e5), empty = () => new Array(n).fill(null), slot = (t) => Math.round((t - from) / 36e5), low = (h) => elev == null || h == null || Math.abs(h - elev) <= 250;
    if (p.lat > 47.1 && p.lat < 55.2 && p.lon > 5.7 && p.lon < 15.2) try {
      const r = await W.getJSON(`https://api.brightsky.dev/weather?lat=${p.lat.toFixed(3)}&lon=${p.lon.toFixed(3)}&max_dist=25000&date=${iso(from)}&last_date=${iso(to)}&tz=UTC`, 30000); const s = r.sources.find((x) => r.weather.some((w) => w.source_id === x.id && w.temperature != null)); if (s && low(s.height)) {
        const v = { temperature_2m: empty(), precipitation: empty(), wind_speed_10m: empty(), cloud_cover: empty() }; for (const w of r.weather) { const i = slot(Date.parse(w.timestamp)); if (i < 0 || i >= n) continue; v.temperature_2m[i] = w.temperature; v.precipitation[i] = w.precipitation; v.wind_speed_10m[i] = w.wind_speed; v.cloud_cover[i] = w.cloud_cover; }
        if (full(v.temperature_2m)) return { name: s.station_name, km: s.distance / 1000, lat: s.lat, lon: s.lon, by: 'DWD', v };
      }
    } catch (e) { if (!/^HTTP 404/.test(e.message)) oops = true; }
    const cc = (p.cc || '').toUpperCase(); if (!/^[A-Z]{2}$/.test(cc) || NOBIG.has(cc)) return null;
    try {
      const net = await cached('n:' + cc, `https://mesonet.agron.iastate.edu/geojson/network/${cc}__ASOS.geojson`, 60 * DAY); const all = net.d.features.filter((f) => f.properties.online && !f.properties.archive_end).map((f) => ({ id: f.properties.sid, name: f.properties.sname, h: f.properties.elevation, lon: f.geometry.coordinates[0], lat: f.geometry.coordinates[1] })).map((s) => Object.assign(s, { km: km(p.lat, p.lon, s.lat, s.lon) })).filter((s) => s.km < 45 && low(s.h)).sort((a, b) => a.km - b.km).slice(0, 2);
      for (const s of all) {
        const a = new Date(from), b = new Date(to), ac = new AbortController(), tm = setTimeout(() => ac.abort(), 25000); let text; const url = `https://mesonet.agron.iastate.edu/cgi-bin/request/asos.py?station=${s.id}&data=tmpc&data=sknt&year1=${a.getUTCFullYear()}&month1=${a.getUTCMonth() + 1}&day1=${a.getUTCDate()}&year2=${b.getUTCFullYear()}&month2=${b.getUTCMonth() + 1}&day2=${b.getUTCDate()}&tz=Etc/UTC&format=onlycomma&latlon=no&elev=no&missing=empty&trace=empty&direct=no&report_type=3`; try { let r = await fetch(url, { signal: ac.signal }); if (r.status === 429) { await new Promise((ok) => setTimeout(ok, 3000)); r = await fetch(url, { signal: ac.signal }); } if (!r.ok) throw new Error('HTTP ' + r.status); text = await r.text(); } finally { clearTimeout(tm); }
        const v = { temperature_2m: empty(), wind_speed_10m: empty() }, near = new Array(n).fill(99); for (const l of text.split('\n').slice(1)) { const c = l.split(','); if (c.length < 4) continue; const t = Date.parse(c[1].replace(' ', 'T') + 'Z'), i = slot(t), d = Math.abs(t - from - i * 36e5) / 6e4; if (!(i >= 0 && i < n) || d > 15 || d >= near[i]) continue; near[i] = d; if (c[2] !== '') v.temperature_2m[i] = +c[2]; if (c[3] !== '') v.wind_speed_10m[i] = +c[3] * 1.852; }
        if (full(v.temperature_2m)) return { name: s.name, km: s.km, lat: s.lat, lon: s.lon, by: 'METAR', v };
      }
    } catch (e) { oops = true; }
    return null;
  }
  const full = (a) => a.filter((x) => x != null).length > a.length * 0.7;

  /* ---------- what the models had said, for the spot where the measurements come from ---------- */
  async function said(at, v, from, to, leads) {
    const r = await W.getJSON(`https://previous-runs-api.open-meteo.com/v1/forecast?latitude=${at.lat.toFixed(4)}&longitude=${at.lon.toFixed(4)}&timezone=GMT&hourly=${v},${leads.filter((l) => l).map((l) => `${v}_previous_day${l}`).join()}&models=${IDS.map(api).join()}&start_date=${iso(from)}&end_date=${iso(to - DAY)}`, 60000); const h = r.hourly, fc = {};
    for (const id of IDS) { const o = {}; for (const l of leads) { const a = h[l ? `${v}_previous_day${l}_${api(id)}` : `${v}_${api(id)}`]; if (a && a.some((x) => x != null)) o[l] = a; } if (Object.keys(o).length) fc[id] = o; } return { fc, later: h[`${v}_best_match`] };
  }
  const today = () => Math.floor(now() / DAY) * DAY;
  const ref = (s) => (s && s.name ? T('scoreObs', { s: title(s.name), d: num(s.km, s.km < 10 ? 1 : 0) }) : T('scoreAna')); const title = (s) => (s === s.toUpperCase() ? s.toLowerCase().replace(/(^|[\s/-])(\S)/g, (m, a, b) => a + b.toUpperCase()) : s);

  /* ---------- learning, once a day per place ---------- */
  const busy = {};
  const table = (p) => { const t = peek('l:' + pk(p)); return t && now() - t.at < 10 * DAY ? t : null; };
  async function learn(p, elev) {
    const key = pk(p), old = peek('l:' + key); if (old && now() - old.at < 20 * 36e5 && (old.st || old.cc || !p.cc)) return old; // again once the country is known: then there may be a station if (busy[key]) return busy[key];
    return (busy[key] = (async () => { const to = today(), from = to - 31 * DAY, s = await station(p, from, to, elev), bad = oops, q = await said(s || p, 'temperature_2m', from, to, s ? M.LEADS : M.SHOWN); const t = M.learn(q.fc, s ? s.v.temperature_2m : q.later, (to - from) / 36e5); if (!t) throw new Error('too little'); return keep(p, t, s, bad); })().finally(() => { delete busy[key]; }));
  }
  function keep(p, t, s, again) { const o = { at: now() - (again ? 18 * 36e5 : 0), leads: t, part: s && s.km > 15 ? 0.7 : 1, cc: p.cc || '', st: s ? { name: s.name, km: s.km } : null }; put('l:' + pk(p), o); if (N && N.saveMix) N.saveMix(pk(p), JSON.stringify(round(o))); return o; }
  const round = (o) => { const L = {}; for (const l in o.leads) { L[l] = {}; for (const m in o.leads[l]) L[l][m] = o.leads[l][m].map((x) => Math.round(x * 1e4) / 1e4); } return { at: o.at, part: o.part, leads: L }; };

  /* ---------- the last 30 days for the accuracy card; temperature needs 30 more for the mix to learn from ---------- */
  const seen = {};
  async function look(p, v, elev) {
    const key = pk(p) + v; if (busy[pk(p)]) await busy[pk(p)].catch(() => {}); if (seen[key] && now() - seen[key].at < 6 * 36e5) return seen[key]; const to = today(), from = to - (v === 'temperature_2m' ? 68 : 30) * DAY; const s = await station(p, from, to, elev), q = await said(s || p, v, from, to, s && v === 'temperature_2m' ? M.LEADS : M.SHOWN); const own = s && s.v[v] && full(s.v[v]);
    const o = { at: now(), v, from, hours: (to - from) / 36e5, fc: q.fc, truth: own ? s.v[v] : q.later, st: own ? s : null, mix: {} }; if (v === 'temperature_2m' && !table(p)) { const t = M.learn(q.fc, o.truth, o.hours); if (t) keep(p, t, o.st); } seen[key] = o; return o;
  }
  function review(o, lead, days) {
    const end = o.hours, a = end - days * 24; if (!o.mix[lead]) o.mix[lead] = M.past(o.fc, o.truth, o.v, lead, end - 30 * 24, end); const all = { mix: o.mix[lead] }; for (const m in o.fc) if (o.fc[m][lead]) all[m] = o.fc[m][lead];
    const td = M.daily(o.truth, a, end, o.v), rows = []; for (const m in all) { const d = M.daily(all[m], a, end, o.v); if (o.v === 'precipitation') { const r = M.rainDays(d, td); if (r) rows.push({ m, d, h: all[m], err: r.off, r, rank: r.good / r.n * 100 - r.off }); } else { const e = M.error(all[m], o.truth, a, end); if (e != null) rows.push({ m, d, h: all[m], err: e, rank: -e }); } }
    rows.sort((x, y) => y.rank - x.rank); return { rows, td, a, end, t0: o.from };
  }
  root.Learn = { learn, table, look, review, ref, known: (p, v) => !!seen[pk(p) + v] };
})(window);
