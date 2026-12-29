/* Keeps the app itself on the phone, so that it opens at once and without a net. Weather data never goes through here. */
const V = 'woelkchen-__VERSION__', FILES = __FILES__;
// One lost file must not spoil the whole installation.
const save = (c, f, tries) => fetch(f, { cache: 'reload' }).then((r) => { if (!r.ok) throw new Error(f); return c.put(f, r); }).catch((e) => { if (tries < 2) throw e; return new Promise((ok) => setTimeout(ok, 1500)).then(() => save(c, f, tries - 1)); });
addEventListener('install', (e) => { e.waitUntil(caches.open(V).then((c) => Promise.all(FILES.map((f) => save(c, f, 3)))).then(() => skipWaiting())); });
addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((x) => x.startsWith('woelkchen-') && x !== V).map((x) => caches.delete(x)))).then(() => clients.claim())); });
addEventListener('fetch', (e) => { const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin || !u.href.startsWith(registration.scope)) return; e.respondWith(caches.open(V).then((c) => c.match(e.request.mode === 'navigate' && !u.pathname.includes('/tour/') ? './' : e.request, { ignoreSearch: true })).then((r) => r || fetch(e.request))); });
