/* Weather icons as small SVGs. The same drawings are exported to PNG for the home-screen widget. */
(function (root) {
  const C = '<path d="M17 45a10.5 10.5 0 0 1-.8-21A15 15 0 0 1 44.6 20 12.6 12.6 0 0 1 47 45z" fill="{f}" stroke="{s}" stroke-width="1.6" stroke-linejoin="round"/><path d="M22 23.5a9.5 9.5 0 0 1 9-6" fill="none" stroke="#fff" stroke-opacity=".85" stroke-width="2.6" stroke-linecap="round"/>';
  const cloud = (f, s, tr) => `<g transform="${tr || ''}">${C.replace('{f}', f).replace('{s}', s)}</g>`;
  const W = ['#f7fbff', '#a9c3db'], G = ['#d5e0ea', '#93aac0'], D = ['#a4b3cc', '#6f80a3'];
  const rays = (x, y, r) => { let o = ''; for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, q = (k) => `${(x + Math.cos(a) * k).toFixed(1)} ${(y + Math.sin(a) * k).toFixed(1)}`; o += `M${q(r + 4)}L${q(r + 7.5)}`; } return `<path d="${o}" stroke="#ffb52e" stroke-width="3.6" stroke-linecap="round"/>`; };
  const sun = (x, y, r) => `${rays(x, y, r)}<circle cx="${x}" cy="${y}" r="${r}" fill="#ffce3d" stroke="#f9ad1e" stroke-width="1.6"/>`;
  const moon = (x, y, k) => `<path transform="translate(${x} ${y}) scale(${k})" d="M6.5-15.5A16 16 0 1 0 15.6 5.4 13 13 0 0 1 6.5-15.5z" fill="#ffe39a" stroke="#eabf55" stroke-width="1.6" stroke-linejoin="round"/>`;
  const star = (x, y, r) => `<path d="M${x} ${y - r}q${r * .2} ${r * .8} ${r} ${r}q-${r * .8} ${r * .2}-${r} ${r}q-${r * .2}-${r * .8}-${r}-${r}q${r * .8}-${r * .2} ${r}-${r}z" fill="#ffe39a"/>`;
  const drop = (x, y, l) => `<path d="M${x} ${y}l-${(l * .34).toFixed(1)} ${l}" stroke="#3f9bee" stroke-width="3.6" stroke-linecap="round"/>`;
  const flake = (x, y) => `<g stroke="#79b8ee" stroke-width="2.1" stroke-linecap="round"><path d="M${x - 4} ${y}h8M${x - 2} ${y - 3.5}l4 7M${x + 2} ${y - 3.5}l-4 7"/></g>`;
  const up = 'translate(0 -5)';
  const I = {
    'clear-day': sun(32, 32, 13.5),
    'clear-night': moon(31, 33, 1.12) + star(49, 18, 5) + star(54, 33, 3),
    'partly-day': sun(42, 22, 10) + cloud(...W, 'translate(-3 8)'),
    'partly-night': moon(43, 20, .82) + cloud(...W, 'translate(-3 8)'),
    'cloudy': cloud(...G, 'translate(13 -3) scale(.8)') + cloud(...W, 'translate(-2 6)'),
    'fog': cloud(...W, 'translate(0 -8)') + '<path d="M12 45h31M50 45h3M19 52h33M11 52h1" stroke="#9fb2c3" stroke-width="3.6" stroke-linecap="round"/>',
    'drizzle': cloud(...W, up) + drop(25, 47, 6) + drop(41, 47, 6),
    'rain': cloud(...G, up) + drop(21.5, 46, 9) + drop(33, 48, 9) + drop(45, 46, 9),
    'heavy': cloud(...D, up) + drop(18, 45, 12) + drop(27, 48, 12) + drop(37, 45, 12) + drop(47, 48, 12),
    'sleet': cloud(...G, up) + drop(22, 46, 9) + flake(33, 53) + drop(47, 46, 9),
    'snow': cloud(...W, up) + flake(20, 49) + flake(32.5, 54) + flake(45, 49),
    'thunder': cloud(...D, up) + '<path d="M34 37l-9 12h7l-3 11 12-15h-7.5l4-8z" fill="#ffd23e" stroke="#f0a51a" stroke-width="1.4" stroke-linejoin="round"/>' + drop(19, 46, 8) + drop(49, 46, 8)
  };
  root.ICON_NAMES = Object.keys(I);
  root.icon = (kind, night, cls) => {
    const k = I[kind] ? kind : kind + (night ? '-night' : '-day');
    return `<svg class="${cls || 'wi'}" viewBox="0 0 64 64" fill="none" aria-hidden="true">${I[k] || I.cloudy}</svg>`;
  };
  root.iconRaw = (k) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" fill="none" width="192" height="192">${I[k]}</svg>`;
  const L = (d, e) => `<svg class="li" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}${e || ''}</svg>`;
  root.LI = {
    home: L('<path d="M7 18.5a4.5 4.5 0 0 1-.4-9 6 6 0 0 1 11.5 1.1 4 4 0 0 1-.6 7.9z"/>'),
    radar: L('<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="4.5"/><path d="M12 12l6-6.2"/>'),
    tour: L('<path d="M2.500 19.500l6.500-12 4.300 7.400 2.400-3.900 5.800 8.500z"/><path d="M7 11.400l2 1.600 2-1.600"/>'),
    models: L('<path d="M3 17c3-1 4-9 8-9s4 6 10 3"/><path d="M3 12c4 2 6 5 10 4s5-9 8-10"/>'),
    gear: L('<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2.2"/><circle cx="9" cy="17" r="2.2"/>'),
    search: L('<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/>'),
    pin: L('<path d="M12 21s7-6.2 7-11.5a7 7 0 0 0-14 0C5 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.4"/>'),
    locate: L('<circle cx="12" cy="12" r="6.5"/><path d="M12 2.500v3M12 18.500v3M2.5 12h3M18.5 12h3"/><circle cx="12" cy="12" r="1.6" fill="currentColor"/>'),
    info: L('<circle cx="12" cy="12" r="9"/><path d="M12 11v5.500M12 7.6v.2" stroke-width="2.6"/>'),
    close: L('<path d="M6 6l12 12M18 6L6 18"/>'), back: L('<path d="M15 5l-7 7 7 7"/>'), down: L('<path d="M6 9.500l6 6 6-6"/>'),
    wind: L('<path d="M3 9h10.500a2.900 2.900 0 1 0-2.800-3.700M3 13h15a2.900 2.900 0 1 1-2.800 3.700M3 17h7.500" stroke-width="2.4"/>'),
    star: L('<path d="M12 4l2.4 5 5.6.7-4.1 3.8 1.1 5.5-5-2.8-5 2.8 1.1-5.500L4 9.7 9.6 9z"/>'),
    starOn: L('<path fill="currentColor" d="M12 4l2.4 5 5.6.7-4.1 3.8 1.1 5.5-5-2.8-5 2.8 1.1-5.500L4 9.7 9.6 9z"/>'),
    swap: L('<path d="M7 8h11l-3.200-3.200M17 16H6l3.200 3.200" stroke-width="2.2"/>'), play: L('<path fill="currentColor" d="M8 5.500v13l10.5-6.500z"/>'), pause: L('<path d="M8.5 6v12M15.5 6v12" stroke-width="3.4"/>'),
    check: L('<path d="M5 12.500l4.5 4.500L19 7.5"/>'), bell: L('<path d="M6 16.500V11a6 6 0 0 1 12 0v5.500l1.5 1.500h-15z"/><path d="M10.5 21h3"/>'), umbrella: L('<path d="M3.5 12.500a8.5 8.5 0 0 1 17 0z"/><path d="M12 12.500V18a2 2 0 0 1-4 0M12 4V2.5"/>')
  };
})(window);
