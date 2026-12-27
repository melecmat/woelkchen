/* What the Android app does natively, done by the browser: position with a place name, waking up, installing, updates.
   Only part of the web version (tools/web.py). Loaded before all other scripts. */
(function (root) {
  'use strict';
  const ua = navigator.userAgent, ios = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const installed = navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
  const inside = ios && !installed && (!/Safari\//.test(ua) || /FBAN|FBAV|Instagram|Line\//.test(ua)); // a browser inside another app cannot install anything
  document.documentElement.classList.add('web', ios ? 'ios' : 'other', installed ? 'installed' : 'tab');
  const X = {
    en: { t: 'Get Wölkchen on your Home Screen', s: 'Do this first: the installed app remembers its own places.', a: 'Tap {i} Share. It is at the bottom, or behind the ⋯ button.', b: 'Choose “Add to Home Screen”, then “Add”.', c: 'Open Wölkchen from the new icon.', in: 'Open this page in Safari first, then you can install it.', go: 'Install', no: 'Not now', head: 'Install', use: 'Changes the forecast in the whole app.', on: 'Installed. New versions arrive by themselves.', geo: 'Place names: Nominatim, © OpenStreetMap contributors.', here: 'Here' },
    de: { t: 'Wölkchen auf den Home-Bildschirm', s: 'Am besten zuerst: Die installierte App merkt sich ihre eigenen Orte.', a: 'Tippe auf {i} Teilen. Das ist unten oder hinter dem Knopf ⋯.', b: 'Wähle „Zum Home-Bildschirm“, dann „Hinzufügen“.', c: 'Öffne Wölkchen über das neue Symbol.', in: 'Öffne diese Seite zuerst in Safari, dann kannst du sie installieren.', go: 'Installieren', no: 'Später', head: 'Installieren', use: 'Gilt für die Vorhersage in der ganzen App.', on: 'Installiert. Neue Versionen kommen von selbst.', geo: 'Ortsnamen: Nominatim, © OpenStreetMap-Mitwirkende.', here: 'Hier' },
    cs: { t: 'Wölkchen na plochu', s: 'Nejlépe hned: nainstalovaná aplikace si pamatuje vlastní místa.', a: 'Klepni na {i} Sdílet. Je dole, nebo pod tlačítkem ⋯.', b: 'Vyber „Přidat na plochu“ a pak „Přidat“.', c: 'Otevři Wölkchen novou ikonou na ploše.', in: 'Nejdřív tuto stránku otevři v Safari, pak ji můžeš nainstalovat.', go: 'Nainstalovat', no: 'Teď ne', head: 'Instalace', use: 'Platí pro předpověď v celé aplikaci.', on: 'Nainstalováno. Nové verze přijdou samy.', geo: 'Názvy míst: Nominatim, © přispěvatelé OpenStreetMap.', here: 'Tady' }
  };
  const t = (k) => X[root.W ? W.lang() : 'en'][k];
  const SHARE = '<svg class="shr" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 15V3M8 6.500 12 2.500l4 4M8 10H5.500v11h13V10H16"/></svg>';

  /* ---------- position ---------- */
  const near = (a, b) => Math.abs(a.lat - b.lat) < 0.004 && Math.abs(a.lon - b.lon) < 0.006; let known = null;
  async function name(g) { // rounded to about 100 m before it leaves the phone
    if (known && near(known, g)) return known; const r = await W.getJSON(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=14&addressdetails=1&accept-language=${W.lang()}&lat=${g.lat.toFixed(3)}&lon=${g.lon.toFixed(3)}`, 9000), a = r.address || {};
    const town = a.city || a.town || a.village || a.municipality || a.hamlet || a.county || r.name; if (!town) return null; return (known = { lat: g.lat, lon: g.lon, name: town, sub: a.suburb || a.city_district || a.state || a.country || '', cc: (a.country_code || '').toUpperCase() });
  }
  function locate(fresh) {
    if (!navigator.geolocation) return onNative('location', { error: 'off' });
    navigator.geolocation.getCurrentPosition(async (p) => {
      const g = { lat: p.coords.latitude, lon: p.coords.longitude }; let told = false; const tell = (n) => { told = true; onNative('location', { lat: g.lat, lon: g.lon, at: Date.now(), name: n ? n.name : t('here'), sub: n ? n.sub : '', cc: n ? n.cc : '' }); };
      const tm = setTimeout(() => tell(null), 2500); try { const n = await name(g); clearTimeout(tm); if (n || !told) tell(n); } catch (e) { clearTimeout(tm); if (!told) tell(null); }
    }, (e) => onNative('location', { error: e.code === 1 ? 'denied' : 'fail' }), { enableHighAccuracy: false, timeout: 20000, maximumAge: fresh ? 45000 : 300000 });
  }
  // Look quietly only when the browser will not ask again.
  const quiet = async () => { try { return (await navigator.permissions.query({ name: 'geolocation' })).state === 'granted'; } catch (e) { return false; } };

  /* ---------- installing ---------- */
  let ask = null; addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); ask = e; offer(); }); addEventListener('appinstalled', () => { ask = null; hide(); });
  const steps = () => (inside ? `<p>${t('in')}</p>` : ask ? `<p>${t('s')}</p><button class="btn" data-install>${t('go')}</button>` : ios ? `<ol><li>${t('a').replace('{i}', SHARE)}</li><li>${t('b')}</li><li>${t('c')}</li></ol>` : '');
  const wire = (el) => { const b = el.querySelector('[data-install]'); if (b) b.onclick = () => { ask.prompt(); ask = null; hide(); }; };
  function hide() { const e = document.getElementById('install'); if (e) e.remove(); document.body.classList.remove('offer'); }
  function offer() {
    hide(); let later = 0; try { later = +localStorage.getItem('later') || 0; } catch (e) { /* no storage */ } if (installed || Date.now() - later < 30 * 864e5 || !steps()) return;
    const e = document.createElement('section'); e.id = 'install'; e.innerHTML = `<h2>${t('t')}</h2>${ios && !inside ? `<p>${t('s')}</p>` : ''}${steps()}<button class="later">${t('no')}</button>`; document.body.append(e); document.body.classList.add('offer'); wire(e);
    e.querySelector('.later').onclick = () => { try { localStorage.setItem('later', Date.now()); } catch (x) { /* no storage */ } hide(); };
  }
  const section = () => { const s = installed ? `<p class="hint">${t('on')}</p>` : steps(); return s ? `<div class="lbl">${t('head')}</div><div class="set how">${s}</div>` : ''; };

  /* ---------- waking up, updates ---------- */
  let newer = false; document.addEventListener('visibilitychange', () => { if (document.hidden) { onNative('pause'); return; } if (newer) { location.reload(); return; } onNative('resume'); if (reg) reg.update().catch(() => {}); });
  let reg = null; if ('serviceWorker' in navigator && location.protocol === 'https:' || location.hostname === '127.0.0.1') addEventListener('load', () => { const had = !!navigator.serviceWorker.controller; navigator.serviceWorker.register('sw.js').then((r) => { reg = r; }).catch(() => {}); navigator.serviceWorker.addEventListener('controllerchange', () => { if (had) newer = true; }); });
  addEventListener('DOMContentLoaded', offer);
  root.WEB = { version: '1.2-4664746', installed, ios, t, locate, quiet, section, wire, offer };
})(window);
