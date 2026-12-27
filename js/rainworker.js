/* Works out the rain map away from the page, so that the app stays smooth. */
importScripts('flow.js', 'opera.js', 'rain.js');
let run = 0;
onmessage = async (e) => { const o = e.data, my = ++run; if (!o.order) return; try { await Rain.area(o, (t, kind, data) => { if (my === run) postMessage({ id: o.id, t, kind, data }, [data.buffer]); }, (p, src) => { if (my === run) postMessage({ id: o.id, plan: p, src }); }, () => my !== run); if (my === run) postMessage({ id: o.id, done: true }); } catch (x) { postMessage({ id: o.id, error: String(x && x.message || x) }); } };
