/* Wölkchen – the animated weather landscape behind everything.
   One small world (hills, house, trees) that changes with weather, season and time of day,
   and a little cloud who lives in it. Plain canvas 2D, no dependencies. */
(function (root) {
  'use strict';

  const TAU = Math.PI * 2;
  const lerp = (a, b, t) => a + (b - a) * t;
  const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
  const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
  const mix = (a, b, t) => {
    const A = hex(a), B = hex(b);
    return '#' + A.map((v, i) => Math.round(lerp(v, B[i], t)).toString(16).padStart(2, '0')).join('');
  };
  const rgba = (h, a) => { const c = hex(h); return `rgba(${c[0]},${c[1]},${c[2]},${a})`; };
  function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

  /* ---------- Colours ---------- */
  const SKY = {
    clear:   { day: ['#2f8fe6', '#7cc4f7', '#d9f1ff'], golden: ['#4a5aa8', '#f08a7c', '#ffd39a'], night: ['#0d1440', '#26307a', '#5a5fae'] },
    partly:  { day: ['#4a9be0', '#93cdf4', '#e2f2fb'], golden: ['#555a9e', '#e08f88', '#ffcfa3'], night: ['#10173f', '#2a3373', '#5c62a3'] },
    cloudy:  { day: ['#7c9dbb', '#a9c0d3', '#dce6ec'], golden: ['#6b6b98', '#bb8f9b', '#eac3ad'], night: ['#151b3a', '#2d3560', '#555d88'] },
    fog:     { day: ['#a9b8c2', '#c8d2d8', '#e6ebed'], golden: ['#95909f', '#c9b4b0', '#ead8c9'], night: ['#20273f', '#3a4260', '#656d88'] },
    rain:    { day: ['#4d7396', '#7d9fba', '#bcd0dc'], golden: ['#545a85', '#95839b', '#ceb0ab'], night: ['#0f1733', '#253055', '#47547a'] },
    heavy:   { day: ['#37536f', '#5f7d97', '#9cb2c0'], golden: ['#40456b', '#70677f', '#a38f94'], night: ['#0a1128', '#1c2644', '#3a4564'] },
    thunder: { day: ['#39395f', '#5d5c84', '#9a93ab'], golden: ['#372f58', '#6a5478', '#a98a93'], night: ['#0b0b26', '#231f4b', '#463f70'] },
    snow:    { day: ['#8fb0cf', '#bcd2e5', '#edf4f9'], golden: ['#7c83b0', '#c8a5b5', '#f3d8cc'], night: ['#18204a', '#39457a', '#7280ad'] }
  };
  const LAND = {
    spring: { far: '#8fc5a4', mid: '#6fbf73', near: '#4ea95a', tree: ['#f7b5cb', '#f49ab8', '#7cc46f'], trunk: '#8a5a44' },
    summer: { far: '#7fbf9a', mid: '#55ad64', near: '#3a9450', tree: ['#3f9d55', '#58b05f', '#2f8a4b'], trunk: '#7c5140' },
    autumn: { far: '#b9b079', mid: '#b59a4c', near: '#977f3a', tree: ['#e8863a', '#d95f3b', '#f0b03f'], trunk: '#6e4637' },
    winter: { far: '#9db3b4', mid: '#8ba58d', near: '#728f76', tree: ['#5c7f72', '#4f7367', '#678b7c'], trunk: '#6b4d42' },
    snowy:  { far: '#d4e1ee', mid: '#e6eef6', near: '#f7fafd', tree: ['#4f7f77', '#447069', '#5c8c82'], trunk: '#6b4d42' }
  };

  function skyKey(kind) {
    return { clear: 'clear', partly: 'partly', cloudy: 'cloudy', fog: 'fog', drizzle: 'rain', rain: 'rain', heavy: 'heavy', thunder: 'thunder', snow: 'snow', sleet: 'rain' }[kind] || 'partly';
  }

  /* ---------- Cloud mascot ---------- */
  const CLOUD = [[-58, 14, 34], [-30, -14, 40], [10, -30, 48], [48, -6, 38], [66, 18, 28], [0, 18, 46], [-30, 22, 36], [36, 22, 36]];
  function cloudPath(c, grow) {
    c.beginPath();
    for (const [x, y, r] of CLOUD) { c.moveTo(x + r + grow, y); c.arc(x, y, r + grow, 0, TAU); }
  }

  function mascot(c, S, t, o) {
    // o: {x,y,scale,kind,phase,temp,wind}
    const night = o.phase === 'night';
    const k = o.kind;
    const stormy = k === 'thunder' || k === 'heavy';
    const mood = o.mood || ''; const bob = o.flat ? 0 : Math.sin(t * 1.3) * 4;
    c.save();
    c.translate(o.x, o.y + bob * o.scale);
    c.scale(o.scale, o.scale);
    const sq = o.flat ? 1 : 1 + Math.sin(t * 1.3 + 0.8) * 0.012;
    c.scale(1 / sq, sq);

    let top = '#ffffff', low = '#dcebf7', line = '#b9d0e4';
    if (stormy) { top = '#b6bfd6'; low = '#7f89ab'; line = '#69739a'; }
    else if (k === 'rain' || k === 'drizzle' || k === 'sleet') { top = '#eef4fa'; low = '#b4c8db'; line = '#93acc5'; }
    else if (k === 'cloudy' || k === 'fog') { top = '#fbfdff'; low = '#cfdbe6'; line = '#b1c2d2'; }
    if (night) { top = mix(top, '#8f9ae0', 0.22); low = mix(low, '#5d68b8', 0.38); line = mix(line, '#4a549c', 0.45); }
    if (o.phase === 'golden') { top = mix(top, '#ffe6d0', 0.45); low = mix(low, '#f2a9a0', 0.4); line = mix(line, '#d98e92', 0.4); }

    // soft glow, outline and body
    c.save(); c.globalAlpha = 0.16; c.fillStyle = night ? '#aab4ff' : '#ffffff'; cloudPath(c, 13); c.fill(); c.restore();
    c.fillStyle = line; cloudPath(c, 3); c.fill();
    const g = c.createLinearGradient(0, -78, 0, 62);
    g.addColorStop(0, top); g.addColorStop(0.55, mix(top, low, 0.35)); g.addColorStop(1, low);
    c.fillStyle = g; cloudPath(c, 0); c.fill();
    c.save(); cloudPath(c, 0); c.clip();
    c.globalAlpha = 0.55; c.fillStyle = top; c.beginPath(); c.ellipse(-4, -44, 34, 18, -0.25, 0, TAU); c.fill();
    c.restore();

    // face
    const ink = night ? '#232a5c' : '#2f3a56';
    const blink = (t % 4.6) < 0.13;
    const sleepy = !mood && (night && !stormy || k === 'fog');
    const eye = (x) => {
      c.strokeStyle = ink; c.fillStyle = ink; c.lineWidth = 4; c.lineCap = 'round';
      if (mood === 'giggle') { c.beginPath(); c.arc(x, 4, 7.5, 1.12 * Math.PI, 1.88 * Math.PI); c.stroke(); }
      else if (mood === 'dizzy') { c.lineWidth = 2.6; c.beginPath(); for (let a = 0; a < 11; a += 0.35) { const r = a * 0.82, q = a + t * 9; a ? c.lineTo(x + Math.cos(q) * r, Math.sin(q) * r) : c.moveTo(x, 0); } c.stroke(); }
      else if (mood === 'achoo') { const d = x < 3 ? 1 : -1; c.beginPath(); c.moveTo(x - 6 * d, -6); c.lineTo(x + 6 * d, 0); c.lineTo(x - 6 * d, 6); c.stroke(); }
      else if (mood === 'wow') { c.fillStyle = '#fff'; c.beginPath(); c.arc(x, -1, 10, 0, TAU); c.fill(); c.stroke(); c.fillStyle = ink; c.beginPath(); c.arc(x, -1, 4.5, 0, TAU); c.fill(); }
      else if (sleepy) { c.beginPath(); c.arc(x, -1, 7, 0.15 * Math.PI, 0.85 * Math.PI); c.stroke(); }
      else if (blink) { c.beginPath(); c.moveTo(x - 6, 2); c.lineTo(x + 6, 2); c.stroke(); }
      else {
        c.beginPath(); c.ellipse(x, 0, 6, 8, 0, 0, TAU); c.fill();
        c.fillStyle = '#fff'; c.beginPath(); c.arc(x + 2, -3, 2.3, 0, TAU); c.fill();
      }
    };
    const shades = (k === 'clear' && o.phase === 'day' && o.temp > 8) && (!mood || mood === 'cool');
    c.save(); c.globalAlpha = stormy ? 0.35 : 0.75; c.fillStyle = o.temp <= 3 ? '#ff8fa0' : '#ffb0b8';
    c.beginPath(); c.ellipse(-33, 14, 9, 6, 0, 0, TAU); c.ellipse(39, 14, 9, 6, 0, 0, TAU); c.fill(); c.restore();
    if (!shades) { eye(-19); eye(25); }
    c.strokeStyle = ink; c.lineWidth = 3.6; c.lineCap = 'round'; c.lineJoin = 'round';
    if (mood === 'giggle') { c.fillStyle = '#8c3b52'; c.beginPath(); c.moveTo(-12, 11); c.quadraticCurveTo(3, 38, 18, 11); c.closePath(); c.fill(); c.fillStyle = '#ff9aa8'; c.beginPath(); c.ellipse(3, 22, 7, 3.6, 0, 0, TAU); c.fill(); }
    else if (mood === 'wow' || mood === 'achoo') { c.fillStyle = '#8c3b52'; c.beginPath(); c.ellipse(3, 21, mood === 'wow' ? 6 : 9, mood === 'wow' ? 8 : 7, 0, 0, TAU); c.fill(); }
    else if (mood === 'dizzy') { c.beginPath(); c.moveTo(-9, 19); for (let i = 1; i <= 4; i++) c.quadraticCurveTo(-9 + i * 6 - 3, 19 + (i % 2 ? -6 : 6), -9 + i * 6, 19); c.stroke(); }
    else if (k === 'thunder') { // grumpy brows
      c.lineWidth = 4.5; c.beginPath(); c.moveTo(-31, -16); c.lineTo(-11, -9); c.moveTo(37, -16); c.lineTo(17, -9); c.stroke(); c.lineWidth = 3.6;
      c.beginPath(); c.moveTo(-5, 21); c.quadraticCurveTo(3, 14, 11, 21); c.stroke();
    } else if (k === 'heavy') {
      c.beginPath(); c.moveTo(-7, 18); c.quadraticCurveTo(-2, 13, 3, 18); c.quadraticCurveTo(8, 23, 13, 18); c.stroke();
    } else if (o.wind >= 45 && !sleepy) { // puffing
      c.fillStyle = ink; c.beginPath(); c.ellipse(3, 19, 5, 6, 0, 0, TAU); c.fill();
    } else if (sleepy) {
      c.beginPath(); c.arc(3, 14, 4.5, 0, TAU); c.globalAlpha = 0.85; c.stroke(); c.globalAlpha = 1;
    } else if (k === 'clear' || k === 'partly' || k === 'snow') {
      c.fillStyle = '#8c3b52'; c.beginPath(); c.moveTo(-8, 12); c.quadraticCurveTo(3, 30, 14, 12); c.closePath(); c.fill();
      c.fillStyle = '#ff9aa8'; c.beginPath(); c.ellipse(3, 20, 5, 2.6, 0, 0, TAU); c.fill();
    } else {
      c.beginPath(); c.moveTo(-5, 14); c.quadraticCurveTo(3, 21, 11, 14); c.stroke();
    }

    // accessories
    if (shades) {
      c.fillStyle = '#26304d';
      c.beginPath(); c.roundRect(-35, -11, 31, 21, [6, 6, 11, 11]); c.roundRect(10, -11, 31, 21, [6, 6, 11, 11]); c.fill();
      c.lineWidth = 4; c.strokeStyle = '#26304d'; c.beginPath(); c.moveTo(-6, -6); c.quadraticCurveTo(3, -10, 12, -6); c.stroke();
      c.fillStyle = 'rgba(255,255,255,.35)'; c.beginPath(); c.moveTo(-30, -7); c.lineTo(-21, -7); c.lineTo(-27, 4); c.closePath(); c.moveTo(15, -7); c.lineTo(24, -7); c.lineTo(18, 4); c.closePath(); c.fill();
    }
    if (night && !stormy && k !== 'snow') { // nightcap
      const sw = Math.sin(t * 1.1) * 4;
      c.fillStyle = '#6f7be0'; c.beginPath(); c.moveTo(-34, -49); c.quadraticCurveTo(-8, -92, 44, -92 + sw * 0.3); c.quadraticCurveTo(72, -90, 78, -58 + sw); c.quadraticCurveTo(58, -74, 46, -66); c.closePath(); c.fill();
      c.fillStyle = '#eef0ff'; c.beginPath(); c.roundRect(-40, -62, 92, 15, 8); c.fill();
      c.beginPath(); c.arc(79, -54 + sw, 9, 0, TAU); c.fill();
      c.fillStyle = 'rgba(255,255,255,.8)'; c.font = '600 20px Fredoka, sans-serif';
      if (!mood) for (let i = 0; i < 3; i++) { const p = ((t * 0.28 + i / 3) % 1); c.globalAlpha = Math.sin(p * Math.PI) * 0.8; c.fillText('z', 84 + p * 20 + i * 3, -66 - p * 52); }
      c.globalAlpha = 1;
    }
    if (k === 'snow' || (o.temp <= 1 && !stormy && k !== 'rain' && k !== 'drizzle' && k !== 'fog' && !(night))) { // beanie + scarf
      if (k === 'snow' || !shades) {
        c.fillStyle = '#e2556a'; c.beginPath(); c.moveTo(-32, -56); c.quadraticCurveTo(-28, -100, 12, -102); c.quadraticCurveTo(50, -100, 53, -54); c.closePath(); c.fill();
        c.fillStyle = '#fff3ee'; c.beginPath(); c.roundRect(-39, -66, 98, 17, 8); c.fill();
        c.beginPath(); c.arc(12, -106, 12, 0, TAU); c.fill();
      }
    }
    if (k === 'snow' || o.temp <= 1 && k !== 'thunder') {
      c.save(); cloudPath(c, 3); c.clip();
      c.strokeStyle = '#e2556a'; c.lineWidth = 15; c.beginPath(); c.moveTo(-84, 34); c.quadraticCurveTo(4, 62, 92, 34); c.stroke();
      c.strokeStyle = '#fff3ee'; c.lineWidth = 15; c.lineCap = 'butt'; c.setLineDash([9, 14]); c.beginPath(); c.moveTo(-84, 34); c.quadraticCurveTo(4, 62, 92, 34); c.stroke(); c.setLineDash([]);
      c.restore();
      const sw = Math.sin(t * 1.8) * 3 + clamp(o.wind / 6, 0, 10);
      c.strokeStyle = '#e2556a'; c.lineWidth = 14; c.lineCap = 'round'; c.beginPath(); c.moveTo(46, 50); c.quadraticCurveTo(52 + sw, 64, 50 + sw * 1.6, 84); c.stroke();
      c.strokeStyle = '#fff3ee'; c.lineWidth = 4; c.beginPath(); c.moveTo(44 + sw * 1.1, 74); c.lineTo(58 + sw * 1.3, 74); c.stroke();
    }
    if (k === 'rain' || k === 'drizzle' || k === 'sleet') { // umbrella
      c.save(); c.translate(70, -38); c.rotate(0.2 + Math.sin(t * 1.1) * 0.03);
      c.strokeStyle = '#7a4a3c'; c.lineWidth = 4.5; c.beginPath(); c.moveTo(0, -36); c.lineTo(0, 52); c.arc(-7, 52, 7, 0, Math.PI * 0.9); c.stroke();
      const cols = ['#ffcf4d', '#ff8a5c', '#ffcf4d', '#ff8a5c'];
      for (let i = 0; i < 4; i++) {
        const a0 = Math.PI + i * Math.PI / 4, a1 = a0 + Math.PI / 4, R = 74;
        c.fillStyle = cols[i]; c.beginPath(); c.moveTo(0, -84 + 12);
        const x0 = Math.cos(Math.PI + i * Math.PI / 4) * R, x1 = Math.cos(Math.PI + (i + 1) * Math.PI / 4) * R;
        const px0 = -R + i * R / 2, px1 = px0 + R / 2;
        c.quadraticCurveTo(px0 * 0.86, -66, px0, -26); c.quadraticCurveTo((px0 + px1) / 2, -38, px1, -26); c.quadraticCurveTo(px1 * 0.86, -66, 0, -72); c.closePath(); c.fill();
      }
      c.fillStyle = '#7a4a3c'; c.beginPath(); c.roundRect(-2.5, -82, 5, 12, 3); c.fill();
      c.restore();
    }
    if (o.temp >= 28 && !night && (k === 'clear' || k === 'partly')) { // ice lolly
      c.save(); c.translate(84, 22); c.rotate(0.32 + Math.sin(t * 1.4) * 0.05);
      c.fillStyle = '#d9a66c'; c.beginPath(); c.roundRect(-4, 14, 8, 22, 4); c.fill();
      c.fillStyle = '#ff7d9c'; c.beginPath(); c.roundRect(-13, -28, 26, 46, [13, 13, 5, 5]); c.fill();
      c.fillStyle = '#ffd25e'; c.fillRect(-13, -2, 26, 10);
      c.fillStyle = 'rgba(255,255,255,.45)'; c.beginPath(); c.roundRect(-8, -20, 5, 26, 3); c.fill();
      c.restore();
    }
    c.restore();
  }

  /* ---------- Landscape pieces ---------- */
  function puff(c, x, y, s, col, alpha) {
    c.save(); c.globalAlpha = alpha; c.fillStyle = col; c.translate(x, y); c.scale(s, s * 0.82);
    c.beginPath();
    for (const [a, b, r] of CLOUD) { c.moveTo(a + r, b); c.arc(a, b, r, 0, TAU); }
    c.rect(-60, 14, 128, 38); c.fill(); c.restore();
  }
  function hillY(x, W, base, amp, seed, wave) { return base - (Math.sin(x / W * wave + seed) * 0.6 + Math.sin(x / W * wave * 2.1 + seed * 1.7) * 0.4) * amp; }
  function hill(c, W, H, base, amp, seed, wave, colTop, colLow) {
    const g = c.createLinearGradient(0, base - amp, 0, H); g.addColorStop(0, colTop); g.addColorStop(1, colLow);
    c.fillStyle = g; c.beginPath(); c.moveTo(0, H); for (let x = 0; x <= W + 4; x += 4) c.lineTo(x, hillY(x, W, base, amp, seed, wave)); c.lineTo(W, H); c.closePath(); c.fill();
  }
  function roundTree(c, x, y, s, cols, trunk, snow) {
    c.save(); c.translate(x, y); c.scale(s, s);
    c.fillStyle = trunk; c.beginPath(); c.roundRect(-3.5, -24, 7, 27, 3); c.fill();
    c.fillStyle = cols[0]; c.beginPath(); c.arc(0, -42, 21, 0, TAU); c.arc(-14, -32, 14, 0, TAU); c.arc(14, -32, 14, 0, TAU); c.fill();
    c.fillStyle = cols[1]; c.beginPath(); c.arc(-5, -48, 12, 0, TAU); c.arc(9, -36, 7, 0, TAU); c.fill();
    if (snow) { c.fillStyle = '#fff'; c.beginPath(); c.ellipse(0, -59, 15, 6, 0, 0, TAU); c.ellipse(-15, -43, 8, 3.5, -0.4, 0, TAU); c.ellipse(15, -43, 8, 3.5, 0.4, 0, TAU); c.fill(); }
    c.restore();
  }
  function fir(c, x, y, s, col, col2, trunk, snow) {
    c.save(); c.translate(x, y); c.scale(s, s);
    c.fillStyle = trunk; c.fillRect(-3, -8, 6, 10);
    for (let i = 0; i < 3; i++) {
      const w = 21 - i * 5, b = -6 - i * 16;
      c.fillStyle = i % 2 ? col2 : col; c.beginPath(); c.moveTo(0, b - 28); c.quadraticCurveTo(w * 0.5, b - 10, w, b); c.quadraticCurveTo(0, b + 6, -w, b); c.quadraticCurveTo(-w * 0.5, b - 10, 0, b - 28); c.fill();
      if (snow) { c.fillStyle = '#fff'; c.beginPath(); c.moveTo(0, b - 28); c.quadraticCurveTo(w * 0.38, b - 14, w * 0.62, b - 8); c.quadraticCurveTo(w * 0.2, b - 12, 0, b - 7); c.quadraticCurveTo(-w * 0.2, b - 12, -w * 0.62, b - 8); c.quadraticCurveTo(-w * 0.38, b - 14, 0, b - 28); c.fill(); }
    }
    c.restore();
  }
  function bareTree(c, x, y, s, trunk) {
    c.save(); c.translate(x, y); c.scale(s, s); c.strokeStyle = trunk; c.lineCap = 'round';
    const br = (x0, y0, a, l, w) => { const x1 = x0 + Math.cos(a) * l, y1 = y0 + Math.sin(a) * l; c.lineWidth = w; c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke(); if (w > 1.4) { br(x1, y1, a - 0.45, l * 0.7, w * 0.62); br(x1, y1, a + 0.5, l * 0.66, w * 0.62); } };
    br(0, 2, -Math.PI / 2, 24, 6); c.restore();
  }
  function house(c, x, y, s, night, snow, glow) {
    c.save(); c.translate(x, y); c.scale(s, s);
    c.fillStyle = night ? '#8d86b5' : '#fff4e2'; c.beginPath(); c.roundRect(-30, -38, 60, 42, 4); c.fill();
    c.fillStyle = night ? '#7a74a3' : '#f0dfc6'; c.beginPath(); c.roundRect(10, -38, 20, 42, [0, 4, 4, 0]); c.fill();
    c.fillStyle = night ? '#5c3f62' : '#b4523f'; c.fillRect(14, -74, 10, 20); // chimney
    c.fillStyle = night ? '#73456c' : '#d8644a'; c.beginPath(); c.moveTo(-39, -35); c.lineTo(-2, -72); c.quadraticCurveTo(0, -74, 2, -72); c.lineTo(39, -35); c.quadraticCurveTo(40, -31, 35, -31); c.lineTo(-35, -31); c.quadraticCurveTo(-40, -31, -39, -35); c.fill();
    if (snow) { c.fillStyle = '#fff'; c.beginPath(); c.moveTo(-42, -32); c.lineTo(-2, -75); c.quadraticCurveTo(0, -77, 2, -75); c.lineTo(42, -32); c.quadraticCurveTo(36, -38, 30, -36); c.quadraticCurveTo(22, -44, 14, -42); c.quadraticCurveTo(4, -56, -6, -48); c.quadraticCurveTo(-16, -46, -20, -38); c.quadraticCurveTo(-32, -40, -42, -32); c.fill(); c.beginPath(); c.roundRect(12, -78, 14, 6, 3); c.fill(); }
    const lit = glow;
    c.fillStyle = lit ? '#ffd772' : '#8fc3e0'; c.beginPath(); c.roundRect(-22, -25, 14, 14, 3); c.fill(); c.beginPath(); c.roundRect(13, -25, 12, 14, 3); c.fill();
    c.strokeStyle = night ? '#4c4470' : '#fff'; c.lineWidth = 1.8; c.beginPath(); c.moveTo(-15, -25); c.lineTo(-15, -11); c.moveTo(-22, -18); c.lineTo(-8, -18); c.stroke();
    c.fillStyle = night ? '#543a5c' : '#a65a3f'; c.beginPath(); c.roundRect(-4, -20, 13, 24, [6, 6, 0, 0]); c.fill();
    c.fillStyle = '#ffd772'; c.beginPath(); c.arc(6, -7, 1.4, 0, TAU); c.fill();
    if (lit) { const g = c.createRadialGradient(-15, -18, 2, -15, -18, 40); g.addColorStop(0, 'rgba(255,215,114,.45)'); g.addColorStop(1, 'rgba(255,215,114,0)'); c.fillStyle = g; c.fillRect(-60, -60, 90, 80); }
    c.restore();
  }
  function snowman(c, x, y, s) {
    c.save(); c.translate(x, y); c.scale(s, s);
    c.fillStyle = '#d7e4f0'; c.beginPath(); c.arc(0, -9, 14.5, 0, TAU); c.arc(0, -30, 10.5, 0, TAU); c.fill();
    c.fillStyle = '#fff'; c.beginPath(); c.arc(-1, -10, 13.5, 0, TAU); c.arc(-1, -31, 9.7, 0, TAU); c.fill();
    c.fillStyle = '#3a3f55'; for (const [a, b, r] of [[-4, -33, 1.4], [3, -33, 1.4], [-1, -14, 1.5], [-1, -7, 1.5]]) { c.beginPath(); c.arc(a, b, r, 0, TAU); c.fill(); }
    c.fillStyle = '#ff8a3c'; c.beginPath(); c.moveTo(-1, -31); c.lineTo(10, -29); c.lineTo(-1, -28); c.fill();
    c.strokeStyle = '#5b9bd8'; c.lineWidth = 4; c.lineCap = 'round'; c.beginPath(); c.moveTo(-8, -22); c.quadraticCurveTo(-1, -18, 7, -22); c.moveTo(5, -21); c.lineTo(8, -12); c.stroke();
    c.strokeStyle = '#7c5a46'; c.lineWidth = 2; c.beginPath(); c.moveTo(11, -14); c.lineTo(22, -24); c.moveTo(-13, -14); c.lineTo(-24, -20); c.stroke();
    c.restore();
  }

  function moon(c, x, y, r, phase) {
    // phase 0 new … 0.5 full … 1 new (northern-hemisphere view)
    const g = c.createRadialGradient(x, y, r * 0.8, x, y, r * 3.4); g.addColorStop(0, 'rgba(255,244,205,.34)'); g.addColorStop(1, 'rgba(255,244,205,0)');
    c.fillStyle = g; c.beginPath(); c.arc(x, y, r * 3.4, 0, TAU); c.fill();
    c.save(); c.beginPath(); c.arc(x, y, r, 0, TAU); c.clip();
    c.fillStyle = 'rgba(120,130,190,.55)'; c.fillRect(x - r, y - r, 2 * r, 2 * r);
    const p = clamp(phase, 0.06, 0.94), wax = p <= 0.5, k = Math.cos(p * TAU); // k: 1 new → -1 full
    c.fillStyle = '#fff3c9'; c.beginPath();
    c.arc(x, y, r, -Math.PI / 2, Math.PI / 2, !wax);
    c.ellipse(x, y, Math.abs(k) * r, r, 0, Math.PI / 2, -Math.PI / 2, wax ? k > 0 : k < 0);
    c.fill();
    c.globalAlpha = 0.16; c.fillStyle = '#b98f3e'; for (const [a, b, q] of [[-0.3, -0.25, 0.2], [0.25, 0.1, 0.26], [-0.1, 0.45, 0.15], [0.4, -0.4, 0.12]]) { c.beginPath(); c.arc(x + a * r, y + b * r, q * r, 0, TAU); c.fill(); }
    c.restore();
  }
  function sun(c, x, y, r, t, golden) {
    const g = c.createRadialGradient(x, y, r * 0.6, x, y, r * 4.2);
    g.addColorStop(0, golden ? 'rgba(255,196,120,.75)' : 'rgba(255,240,170,.75)'); g.addColorStop(0.35, golden ? 'rgba(255,170,110,.28)' : 'rgba(255,236,160,.3)'); g.addColorStop(1, 'rgba(255,230,150,0)');
    c.fillStyle = g; c.beginPath(); c.arc(x, y, r * 4.2, 0, TAU); c.fill();
    c.save(); c.translate(x, y); c.rotate(t * 0.12); c.fillStyle = golden ? '#ffbd73' : '#ffdf6b';
    for (let i = 0; i < 12; i++) { c.rotate(TAU / 12); const l = r * (i % 2 ? 1.34 : 1.5) + Math.sin(t * 1.6 + i) * r * 0.04; c.beginPath(); c.moveTo(-r * 0.17, -r * 1.08); c.quadraticCurveTo(0, -l * 1.1, r * 0.17, -r * 1.08); c.closePath(); c.fill(); }
    c.restore();
    const b = c.createRadialGradient(x - r * 0.3, y - r * 0.35, r * 0.1, x, y, r); b.addColorStop(0, '#fff6c4'); b.addColorStop(1, golden ? '#ffad5c' : '#ffd247');
    c.fillStyle = b; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill();
  }

  /* ---------- Scene ---------- */
  class Scene {
    constructor(canvas, opts) {
      this.cv = canvas; this.c = canvas.getContext('2d');
      this.o = Object.assign({ horizon: 0.56, veil: 1, mascotX: 0.71, mascotY: 0.3, mascotScale: 1, sunX: 0.8, sunY: 0.155, goldX: 0.5, goldY: 0.44, dprMax: 2, fps: 30 }, opts || {});
      this.s = { kind: 'partly', phase: 'day', season: 'summer', temp: 15, wind: 10, moon: 0.4, snowCover: false };
      this.running = false; this.scroll = 0; this.flash = 0; this.nextFlash = 3;
    }
    set(s) { Object.assign(this.s, s); this.dirty = true; if (!this.running) this.frame(this.lastT || 1.2); }
    resize(w, h, dpr) {
      this.W = w; this.H = h; this.dpr = Math.min(dpr || root.devicePixelRatio || 1, this.o.dprMax);
      this.cv.width = Math.round(w * this.dpr); this.cv.height = Math.round(h * this.dpr); this.dirty = true;
      if (!this.running) this.frame(this.lastT || 1.2);
    }
    colors() {
      const s = this.s, sky = SKY[skyKey(s.kind)][s.phase === 'golden' ? 'golden' : s.phase];
      return sky;
    }
    build() {
      const { W, H, s } = this; const d = this.dpr;
      const mk = () => { const k = document.createElement('canvas'); k.width = Math.max(1, Math.round(W * d)); k.height = Math.max(1, Math.round(H * d)); const x = k.getContext('2d'); x.scale(d, d); return [k, x]; };
      const r = rng(7); const night = s.phase === 'night', golden = s.phase === 'golden';
      const sky = this.colors(); const hz = H * this.o.horizon;
      // sky
      const [A, a] = mk();
      const g = a.createLinearGradient(0, 0, 0, hz * 1.1); g.addColorStop(0, sky[0]); g.addColorStop(0.55, sky[1]); g.addColorStop(1, sky[2]); a.fillStyle = g; a.fillRect(0, 0, W, H);
      this.stars = [];
      if (night && (s.kind === 'clear' || s.kind === 'partly' || s.kind === 'snow')) {
        const n = s.kind === 'clear' ? 90 : 35;
        for (let i = 0; i < n; i++) this.stars.push([r() * W, r() * hz * 0.85, 0.5 + r() * 1.3, r() * TAU]);
      }
      if (night && (s.kind === 'clear' || s.kind === 'partly')) moon(a, W * this.o.sunX, H * this.o.sunY, Math.min(W, H) * 0.062 + 8, s.moon);
      if (!night && s.phase === 'day' && s.kind === 'cloudy') { const gg = a.createRadialGradient(W * this.o.sunX, H * this.o.sunY, 4, W * this.o.sunX, H * this.o.sunY, 130); gg.addColorStop(0, 'rgba(255,252,235,.7)'); gg.addColorStop(1, 'rgba(255,252,235,0)'); a.fillStyle = gg; a.fillRect(0, 0, W, H); }
      this.skyL = A;

      // land
      const [B, b] = mk();
      const land = LAND[s.snowCover ? 'snowy' : s.season]; const wet = /rain|drizzle|heavy|thunder|sleet/.test(s.kind);
      const tone = (c, f) => { let o = c; if (night) o = mix(o, '#1b2258', 0.62 - f * 0.08); else if (golden) o = mix(o, '#d9796a', 0.26 - f * 0.05); if (wet || s.kind === 'fog' || s.kind === 'cloudy') o = mix(o, night ? '#1d2547' : '#6c8296', wet ? 0.26 : 0.14); return o; };
      const haze = (c, k) => mix(c, sky[2], k);
      const u = Math.min(W / 400, 1.5) * clamp(H / 560, 0.62, 1.25); this.u = u;
      // Alps
      const mt = haze(tone(s.snowCover ? '#a9bed6' : '#86a5c4', 0), night ? 0.12 : 0.4), cap = haze(night ? '#8c97cf' : '#ffffff', night ? 0.25 : 0.12);
      const peaks = [[-0.05, 0.6, 0.30], [0.15, 1, 0.34], [0.4, 0.72, 0.30], [0.6, 1.12, 0.36], [0.86, 0.8, 0.32], [1.05, 0.95, 0.3]];
      for (const [px, ph, pw] of peaks) {
        const x = px * W, hh = ph * 92 * u, w = pw * Math.max(W, 330 * u) * 0.8, y0 = hz + 12 * u;
        b.fillStyle = mt; b.beginPath(); b.moveTo(x - w / 2, y0); b.lineTo(x - 5 * u, y0 - hh + 4 * u); b.quadraticCurveTo(x, y0 - hh - 3 * u, x + 5 * u, y0 - hh + 4 * u); b.lineTo(x + w / 2, y0); b.closePath(); b.fill();
        b.save(); b.clip(); const ch = hh * (s.snowCover || s.season === 'winter' ? 0.52 : 0.3); b.fillStyle = cap; b.beginPath(); b.moveTo(x - w, y0 - hh - 9 * u); b.lineTo(x + w, y0 - hh - 9 * u);
        b.lineTo(x + w, y0 - hh + ch * 0.4); for (let i = 6; i >= -6; i--) b.lineTo(x + i * w / 12, y0 - hh + ch * (Math.abs(i) % 2 ? 1.05 : 0.68)); b.lineTo(x - w, y0 - hh + ch * 0.4); b.closePath(); b.fill();
        b.globalAlpha = night ? 0.16 : 0.1; b.fillStyle = '#1f3a66'; b.beginPath(); b.moveTo(x, y0 - hh - 6 * u); b.lineTo(x + w / 2, y0); b.lineTo(x + w * 0.1, y0); b.lineTo(x + w * 0.04, y0 - hh * 0.5); b.closePath(); b.fill(); b.restore();
      }
      const f1 = hz + 8 * u, f2 = hz + 46 * u, f3 = hz + 100 * u;
      hill(b, W, H, f1, 17 * u, 0.6, 7, haze(tone(land.far, 0), 0.24), haze(tone(land.far, 0), 0.08));
      const tc = land.tree.map(x => haze(tone(x, 0), 0.22));
      const winter = s.season === 'winter' || s.snowCover;
      for (let i = 0; i < 16; i++) { const x = (i + 0.3 + r() * 0.5) / 16 * W, y = hillY(x, W, f1, 17 * u, 0.6, 7) + 3 * u; if (r() < 0.62) fir(b, x, y, (0.28 + r() * 0.16) * u, haze(tone('#4d7f72', 0), 0.28), haze(tone('#447167', 0), 0.28), haze(tone(land.trunk, 0), 0.2), s.snowCover && r() < 0.6); }
      hill(b, W, H, f2, 22 * u, 2.4, 5.2, tone(land.mid, 1), mix(tone(land.mid, 1), '#103040', 0.08));
      if (!s.snowCover && s.season !== 'winter') { b.globalAlpha = 0.16; b.strokeStyle = tone('#ffffff', 1); b.lineWidth = 2 * u; for (let i = 0; i < 4; i++) { b.beginPath(); for (let x = 0; x <= W; x += 8) { const y = hillY(x, W, f2, 22 * u, 2.4, 5.2) + (12 + i * 9) * u; x ? b.lineTo(x, y) : b.moveTo(x, y); } b.stroke(); } b.globalAlpha = 1; }
      const lit = night || golden || wet && s.kind !== 'drizzle' || s.kind === 'fog' || s.kind === 'snow';
      const hx = W * 0.24, hy = hillY(hx, W, f2, 22 * u, 2.4, 5.2) + 7 * u; this.chim = [hx + 19 * 0.92 * u, hy - 76 * 0.92 * u];
      const T = (x, sc) => { const y = hillY(x, W, f2, 22 * u, 2.4, 5.2) + 5 * u; const t3 = land.tree.map(q => tone(q, 1)); if (winter) (r() < 0.5 ? fir(b, x, y, sc * u, tone('#4d7f72', 1), tone('#447167', 1), tone(land.trunk, 1), s.snowCover) : bareTree(b, x, y, sc * 0.95 * u, tone(land.trunk, 1))); else roundTree(b, x, y, sc * u, s.season === 'spring' ? [t3[0], t3[1]] : r() < 0.5 ? [t3[0], t3[1]] : [t3[2], t3[0]], tone(land.trunk, 1)); };
      T(W * 0.05, 0.8); T(W * 0.115, 1.02); house(b, hx, hy, 0.92 * u, night, s.snowCover, lit); T(W * 0.4, 0.86); T(W * 0.63, 0.72); T(W * 0.93, 1);
      hill(b, W, H, f3, 18 * u, 4.4, 4.4, tone(land.near, 2), mix(tone(land.near, 2), night ? '#0c1233' : s.snowCover ? '#c8d8e8' : '#1f4a3a', 0.35));
      const rr = rng(21);
      if (!s.snowCover) {
        const fl = { spring: ['#fff', '#ffe27a', '#f7a6c4'], summer: ['#fff', '#ffd84f', '#f2637a', '#8fa2ff'], autumn: ['#e98a3c', '#d9603b', '#f2bf4e'], winter: ['#a9bfae'] }[s.season];
        for (let i = 0; i < (s.season === 'winter' ? 12 : 46); i++) { const x = rr() * W, y = hillY(x, W, f3, 18 * u, 4.4, 4.4) + (8 + rr() * 70) * u; b.fillStyle = tone(fl[Math.floor(rr() * fl.length)], 2); b.beginPath(); b.arc(x, y, (1.4 + rr() * 1.5) * u, 0, TAU); b.fill(); }
        b.strokeStyle = tone(mix(land.near, '#163f2e', 0.25), 2); b.lineWidth = 1.6 * u; b.lineCap = 'round';
        for (let i = 0; i < 40; i++) { const x = rr() * W, y = hillY(x, W, f3, 18 * u, 4.4, 4.4) + (4 + rr() * 60) * u; b.beginPath(); b.moveTo(x, y); b.lineTo(x - 2 * u, y - 6 * u); b.moveTo(x, y); b.lineTo(x + 2.5 * u, y - 5 * u); b.stroke(); }
      } else {
        const sx = W * 0.56, sy = hillY(sx, W, f3, 18 * u, 4.4, 4.4) + 10 * u; b.save(); if (night) b.globalAlpha = 0.8; snowman(b, sx, sy, 1.05 * u); b.restore();
        b.fillStyle = night ? 'rgba(180,195,255,.25)' : 'rgba(255,255,255,.9)'; for (let i = 0; i < 24; i++) { b.beginPath(); b.arc(rr() * W, f3 + rr() * 90 * u, 1.3, 0, TAU); b.fill(); }
      }
      this.landL = B; this.f3 = f3;

      // moving things
      const K = s.kind; const area = W * H / 300000; this.p = [];
      const n = { drizzle: 46, rain: 100, heavy: 180, thunder: 150, snow: 100, sleet: 80 }[K] || 0;
      for (let i = 0; i < Math.min(260, n * clamp(area, 0.5, 1.4)); i++) this.p.push({ x: r() * 1.3 - 0.15, y: r(), z: 0.4 + r() * 0.6, q: r() * TAU, ice: K === 'sleet' && r() < 0.45 || K === 'snow' });
      const clouds = { clear: 1, partly: 4, cloudy: 7, fog: 4, drizzle: 7, rain: 8, heavy: 9, thunder: 9, snow: 7, sleet: 8 }[K];
      this.cl = []; for (let i = 0; i < clouds; i++) this.cl.push({ x: (i + r() * 0.6) / clouds, y: 0.02 + r() * (K === 'clear' || K === 'partly' ? 0.3 : 0.2), s: 0.45 + r() * 0.65, v: 0.4 + r() * 0.8 });
      const dark = { heavy: '#566a82', thunder: '#4c4a72' }[K]; this.clCol = night ? mix(dark || '#6f79b5', '#1a2150', dark ? 0.5 : 0.35) : golden ? '#ffe0cb' : dark ? mix(dark, '#ffffff', 0.1) : { rain: '#dbe6ee', drizzle: '#e4edf3', sleet: '#dbe6ee', cloudy: '#f2f6f9', fog: '#eef1f2' }[K] || '#ffffff';
      this.clA = { clear: 0.5, partly: 0.8, cloudy: 0.72, fog: 0.4, snow: 0.75 }[K] || 0.6; if (night) this.clA *= 0.75;
      this.leaf = []; if ((s.season === 'autumn' && !s.snowCover || s.wind >= 38) && !this.p.length || s.season === 'spring' && (K === 'clear' || K === 'partly') && !night) for (let i = 0; i < 12; i++) this.leaf.push({ x: r(), y: r(), z: 0.6 + r() * 0.7, q: r() * TAU, c: s.season === 'spring' ? '#ffc4d6' : ['#e8863a', '#d95f3b', '#f0b03f'][i % 3] });
      this.fly = []; if (night && s.season === 'summer' && (K === 'clear' || K === 'partly')) for (let i = 0; i < 16; i++) this.fly.push([r(), r(), r() * TAU]);
      this.dirty = false;
    }
    frame(t) {
      if (!this.W) return; if (this.dirty) this.build();
      this.lastT = t; const { c, W, H, s, o, u } = this; const d = this.dpr; const night = s.phase === 'night', golden = s.phase === 'golden';
      const par = o.layered ? 0 : this.scroll; // px scrolled, small parallax
      c.setTransform(1, 0, 0, 1, 0, 0); c.drawImage(this.skyL, 0, 0); c.setTransform(d, 0, 0, d, 0, 0);
      for (const [x, y, r, q] of this.stars) { c.globalAlpha = 0.45 + 0.5 * Math.sin(t * 1.4 + q); c.fillStyle = '#fff'; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); } c.globalAlpha = 1;
      if (!night && (s.kind === 'clear' || s.kind === 'partly')) sun(c, W * (golden ? o.goldX : o.sunX), H * (golden ? o.goldY : o.sunY), (Math.min(W, H) * 0.066 + 10) * (s.kind === 'clear' ? 1.12 : 0.95), t, golden);
      const ws = 0.004 + s.wind * 0.0004;
      for (const k of this.cl) { const x = ((k.x + t * ws * k.v * 0.5) % 1.3 - 0.15) * W; puff(c, x, (k.y * H) - par * 0.12 * k.v, k.s * 0.75 * u, this.clCol, this.clA); }
      if (o.veil && !(s.phase === 'day' && /snow|fog|cloudy/.test(s.kind))) { // keeps clouds faint behind the white words
        const q = golden ? '#4b4a86' : mix(this.colors()[0], '#0e2a5c', night ? 0 : 0.12), g = c.createLinearGradient(0, 0, W * 0.72, 0); g.addColorStop(0, rgba(q, 0.8)); g.addColorStop(0.45, rgba(q, 0.62)); g.addColorStop(1, rgba(q, 0)); c.save(); c.globalCompositeOperation = 'source-over'; const m = c.createLinearGradient(0, 0, 0, H * 0.46); if (!this.vl || this.vlW !== W || this.vlK !== q + H) { const k = document.createElement('canvas'); k.width = Math.ceil(W / 2); k.height = Math.ceil(H * 0.23); const x = k.getContext('2d'); x.scale(0.5, 0.5); x.fillStyle = g; x.fillRect(0, 0, W, H * 0.46); x.globalCompositeOperation = 'destination-in'; m.addColorStop(0, '#000'); m.addColorStop(0.62, '#000'); m.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = m; x.fillRect(0, 0, W, H * 0.46); this.vl = k; this.vlW = W; this.vlK = q + H; } c.drawImage(this.vl, 0, 0, W, H * 0.46); c.restore();
      }
      if (this.flash > 0) { c.globalAlpha = this.flash * 0.5; c.fillStyle = '#f3ecff'; c.fillRect(0, 0, W, H); c.globalAlpha = 1; }
      c.save(); c.translate(0, par * 0.06); c.drawImage(this.landL, 0, 0, W, H); c.restore();
      // chimney smoke
      if (s.temp < 12 && this.chim) for (let i = 0; i < 5; i++) { const p = (t * 0.13 + i / 5) % 1; c.globalAlpha = (1 - p) * 0.42; c.fillStyle = night ? '#9aa3d8' : '#f3f5f7'; c.beginPath(); c.arc(this.chim[0] + p * (8 + s.wind * 0.9) * u + Math.sin(t + i) * 2, this.chim[1] + par * 0.06 - p * 36 * u, (2.5 + p * 7) * u, 0, TAU); c.fill(); } c.globalAlpha = 1;
      // lightning
      if (s.kind === 'thunder') {
        if (t > this.nextFlash) { this.flash = 1; this.nextFlash = t + 3.5 + ((t * 97) % 5); this.bolt = [W * (0.35 + ((t * 31) % 1) * 0.5), ((t * 13) % 1)]; }
        this.flash = Math.max(0, this.flash - 0.055);
        if (this.flash > 0.25 && this.bolt || o.still) { const bx = o.still ? W * (o.mascotX + 0.01) : this.bolt[0], by = H * o.mascotY + 34 * u; c.save(); c.translate(bx, by); c.scale(u * 1.1, u * 1.1); c.fillStyle = '#ffe05c'; c.shadowColor = '#fff3a8'; c.shadowBlur = 18; c.beginPath(); c.moveTo(8, 0); c.lineTo(-16, 46); c.lineTo(0, 46); c.lineTo(-12, 92); c.lineTo(24, 34); c.lineTo(8, 34); c.lineTo(22, 0); c.closePath(); c.fill(); c.restore(); }
      }
      // precipitation behind the mascot
      const wind = clamp(s.wind, 0, 70), half = o.layered ? this.p.length : Math.floor(this.p.length / 2);
      const drops = (from, to) => this.drops(c, t, from, to);
      drops(0, half);
      if (s.kind === 'fog') for (let i = 0; i < 6; i++) { const y = H * (o.horizon - 0.1 + i * 0.055), off = Math.sin(t * 0.12 + i * 1.3) * 30; const g = c.createLinearGradient(0, y - 34 * u, 0, y + 34 * u); const q = night ? '150,160,200' : '240,243,245'; g.addColorStop(0, `rgba(${q},0)`); g.addColorStop(0.5, `rgba(${q},${0.42 - i * 0.03})`); g.addColorStop(1, `rgba(${q},0)`); c.fillStyle = g; c.beginPath(); c.ellipse(W * (i % 2 ? 0.7 : 0.3) + off, y, W * 0.75, 34 * u, 0, 0, TAU); c.fill(); }
      if (!o.noMascot && !o.layered) mascot(c, this, t, { x: W * (o.mascotX - (/rain|drizzle|sleet/.test(s.kind) ? 0.045 : 0)) + Math.sin(t * 0.35) * 5 * u, y: H * o.mascotY - par * 0.25, scale: 0.66 * u * o.mascotScale, kind: s.kind, phase: s.phase, temp: s.temp, wind: s.wind });
      if (!o.layered) drops(half, this.p.length);
      for (const l of this.leaf) { const x = ((l.x + t * (0.02 + wind * 0.0025) * l.z) % 1.1 - 0.05) * W, y = ((l.y + t * 0.035 * l.z) % 1) * H * 0.95 + Math.sin(t * 1.6 + l.q) * 12; c.save(); c.translate(x, y); c.rotate(t * 1.4 + l.q); c.globalAlpha = night ? 0.5 : 0.9; c.fillStyle = l.c; c.beginPath(); c.ellipse(0, 0, 5 * l.z * u, 2.6 * l.z * u, 0, 0, TAU); c.fill(); c.restore(); }
      for (const [x, y, q] of this.fly) { const a = Math.max(0, Math.sin(t * 1.2 + q)); const X = x * W + Math.sin(t * 0.5 + q) * 18, Y = this.f3 - 14 * u + y * 70 * u + Math.cos(t * 0.6 + q) * 9; c.globalAlpha = a * 0.9; c.fillStyle = '#fff3a0'; c.beginPath(); c.arc(X, Y, 1.9 * u, 0, TAU); c.fill(); c.globalAlpha = a * 0.22; c.beginPath(); c.arc(X, Y, 6 * u, 0, TAU); c.fill(); } c.globalAlpha = 1;
      // rain ripples
      if (/rain|heavy|thunder|drizzle/.test(s.kind)) for (let i = 0; i < 9; i++) { const p = (t * 0.9 + i * 0.37) % 1, k = Math.floor(t * 0.9 + i * 0.37), x = ((Math.sin(i * 91.7 + k * 12.9) + 1) / 2) * W, y = this.f3 + 16 * u + ((Math.sin(i * 37.1 + k * 7.7) + 1) / 2) * 60 * u; c.globalAlpha = (1 - p) * 0.5; c.strokeStyle = '#e6f3ff'; c.lineWidth = 1.2; c.beginPath(); c.ellipse(x, y, 2 + p * 9 * u, 1 + p * 3 * u, 0, 0, TAU); c.stroke(); } c.globalAlpha = 1;
    }
    drops(c, t, from, to) {
      const { W, H, s, u } = this, wind = clamp(s.wind, 0, 70), night = s.phase === 'night';
      const base = s.kind === 'heavy' || s.kind === 'thunder' ? 1.25 : s.kind === 'drizzle' ? 0.55 : 0.9;
      c.lineCap = 'round';
      for (let i = from; i < to; i++) {
        const q = this.p[i];
        if (q.ice) {
          const y = ((q.y + t * (0.055 + q.z * 0.06)) % 1) * (H + 20) - 10, x = ((q.x + Math.sin(t * 0.8 + q.q) * 0.015 + t * wind * 0.0011 * q.z) % 1.15) * W - 0.06 * W;
          c.globalAlpha = 0.55 + q.z * 0.45; c.fillStyle = '#fff'; c.beginPath(); c.arc(x, y, (1 + q.z * 2.4) * Math.min(u, 1.1), 0, TAU); c.fill();
        } else {
          const len = (10 + q.z * 15) * base * u, y = ((q.y + t * (0.75 + q.z * 0.65) * base) % 1) * (H + len) - len, x = ((q.x + t * wind * 0.004) % 1.3 - 0.15) * W;
          c.globalAlpha = 0.28 + q.z * 0.42; c.strokeStyle = night ? '#b4c6ff' : '#eaf5ff'; c.lineWidth = (1 + q.z * 1.1) * Math.min(u, 1.1); c.beginPath(); c.moveTo(x, y); c.lineTo(x + wind * 0.12, y + len); c.stroke();
        }
      } c.globalAlpha = 1;
    }
    /* Only the little cloud, on its own small canvas (layered mode). Unit: 1 = the cloud's drawing size. */
    cloud(cv, t, mood) {
      if (!this.u) return; const S = 0.66 * this.u * this.o.mascotScale, w = 290 * S, h = 270 * S, d = Math.min(root.devicePixelRatio || 1, 3); const pw = Math.round(w * d), ph = Math.round(h * d);
      if (cv.width !== pw || cv.height !== ph) { cv.width = pw; cv.height = ph; cv.style.width = w + 'px'; cv.style.height = h + 'px'; }
      const c = cv.getContext('2d'), s = this.s; c.setTransform(d, 0, 0, d, 0, 0); c.clearRect(0, 0, w, h);
      mascot(c, this, t, { x: w * 0.46, y: h * 0.56, scale: S, kind: s.kind, phase: s.phase, temp: s.temp, wind: s.wind, mood, flat: true });
    }
    start() {
      if (this.running) return; this.running = true; const t0 = performance.now() - (this.lastT || 1.2) * 1000; let last = 0;
      const loop = (n) => { if (!this.running) return; const gap = 1000 / this.o.fps - 2; if (n - last >= gap) {
          last = n; this.frame((n - t0) / 1000); const took = performance.now() - n; this.cost = (this.cost || 6) * 0.9 + Math.min(took, 200) * 0.1; this.seen = (this.seen || 0) + 1;
          // Weak graphics: first draw coarser, then less often, so that touch always stays quick.
          if (this.seen > 25 && this.cost > 14) { this.seen = 0; this.cost = 6; if (this.o.dprMax > 1.2) { this.o.dprMax = 1.2; this.resize(this.W, this.H); } else if (this.o.fps > 12) { this.o.fps = 12; } else { this.stop(); return; } }
        } this.raf = requestAnimationFrame(loop); };
      this.raf = requestAnimationFrame(loop);
    }
    stop() { this.running = false; cancelAnimationFrame(this.raf); }
  }
  root.Scene = Scene; root.SCENE_SKY = SKY; root.sceneSkyKey = skyKey;
})(window);
