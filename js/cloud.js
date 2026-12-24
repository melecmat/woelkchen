/* The little cloud as its own layer: moved by the browser's compositor (smooth while scrolling), and it likes to be poked. */
(function (root) {
  'use strict';
  const $ = (s) => document.querySelector(s), TAU = Math.PI * 2; const R = (a, b) => a + Math.random() * (b - a);
  class Cloud {
    constructor(scene) {
      this.scene = scene; this.cv = $('#cloudC'); this.fly = $('#cloudFly'); this.box = $('#cloudBox'); this.fx = $('#fxC'); this.x = this.fx.getContext('2d'); this.parts = []; this.mood = ''; this.n = 0; this.calm = matchMedia('(prefers-reduced-motion:reduce)');
    }
    place() { const o = this.scene.o, w = innerWidth, h = Math.max(innerHeight, 480), wet = /rain|drizzle|sleet/.test(this.scene.s.kind); this.draw(); const r = this.cv; this.box.style.left = (w * (o.mascotX - (wet ? 0.045 : 0)) - parseFloat(r.style.width || 0) * 0.46) + 'px'; this.box.style.top = (h * o.mascotY - parseFloat(r.style.height || 0) * 0.56) + 'px'; }
    draw(t) { this.t = t == null ? this.t || 1.2 : t; this.scene.cloud(this.cv, this.t, this.mood); }
    start() { if (this.on) return; this.on = true; document.body.classList.add('awake'); const t0 = performance.now() - (this.t || 0) * 1000; let last = 0; const loop = (n) => { if (!this.on) return; if (n - last > (this.mood || this.parts.length ? 14 : 31)) { last = n; this.draw((n - t0) / 1000); if (this.parts.length || this.bow) this.effects(n); } this.raf = requestAnimationFrame(loop); }; this.raf = requestAnimationFrame(loop); }
    stop() { if (!this.on) return; this.on = false; this.parts = []; this.bow = null; if (this.bowC) this.bowC.remove(); this.x.setTransform(1, 0, 0, 1, 0, 0); this.x.clearRect(0, 0, this.fx.width, this.fx.height); this.fly.getAnimations().forEach((a) => a.finish()); document.body.classList.remove('awake'); cancelAnimationFrame(this.raf); }
    hit(x, y) { const r = this.cv.getBoundingClientRect(); const dx = (x - (r.left + r.width * 0.46)) / (r.width * 0.36), dy = (y - (r.top + r.height * 0.56)) / (r.height * 0.3); return dx * dx + dy * dy < 1.15; }

    /* ---------- what happens when you poke it ---------- */
    poke() {
      if (this.busy || !this.on) return; const { kind, phase } = this.scene.s, sleeping = phase === 'night' && !/thunder|heavy/.test(kind) || kind === 'fog'; let acts = ['giggle', 'sneeze', 'loop', 'spin', 'rainbow'];
      if (sleeping) acts = ['wake', 'giggle', 'loop', 'sneeze', 'spin']; if (kind === 'thunder') acts = ['bolt', 'spin', 'bolt', 'loop', 'sneeze'];
      const a = this.n < acts.length ? acts[this.n] : acts[Math.floor(Math.random() * acts.length)]; this.n++; try { navigator.vibrate && navigator.vibrate(14); } catch (e) { /* no motor */ }
      this.busy = true; Promise.resolve(this[a]()).catch(() => {}).then(() => { this.mood = ''; this.busy = false; });
    }
    anim(k, ms, e) { return this.calm.matches ? new Promise((ok) => setTimeout(ok, 500)) : this.fly.animate(k, { duration: ms, easing: e || 'linear' }).finished; }
    mid() { const r = this.cv.getBoundingClientRect(); return [r.left + r.width * 0.46, r.top + r.height * 0.56, r.width / 290]; }
    squash(ms) { return this.anim([{ transform: 'scale(1,1)' }, { transform: 'scale(1.2,.76)' }, { transform: 'scale(.86,1.16)' }, { transform: 'scale(1.1,.91)' }, { transform: 'scale(.96,1.05)' }, { transform: 'scale(1,1)' }], ms || 720, 'ease-in-out'); }
    async giggle() { this.mood = 'giggle'; this.burst('heart', 9); await this.squash(); await this.anim([{ transform: 'rotate(0)' }, { transform: 'rotate(-6deg)' }, { transform: 'rotate(6deg)' }, { transform: 'rotate(-4deg)' }, { transform: 'rotate(0)' }], 620, 'ease-in-out'); }
    async wake() { this.mood = 'wow'; await this.anim([{ transform: 'translateY(0)' }, { transform: 'translateY(-34px) scale(.95,1.08)' }, { transform: 'translateY(0) scale(1.08,.9)' }, { transform: 'translateY(0)' }], 520, 'ease-out'); await new Promise((ok) => setTimeout(ok, 900)); this.mood = 'giggle'; this.burst('star', 7); await this.squash(900); }
    async sneeze() {
      this.mood = 'wow'; await this.anim([{ transform: 'scale(1)' }, { transform: 'scale(1.08) rotate(-4deg)' }, { transform: 'scale(1.05) rotate(-3deg)' }, { transform: 'scale(1.17) rotate(-9deg)' }], 900, 'ease-in-out');
      this.mood = 'achoo'; const cold = this.scene.s.temp <= 1; this.burst(cold ? 'flake' : 'drop', 34, -1); this.say({ de: 'Hatschi!', cs: 'Hepčí!', en: 'Achoo!' }[W.lang()] || 'Achoo!');
      await this.anim([{ transform: 'scale(1.17) rotate(-9deg)' }, { transform: 'translateX(34px) scale(.84,1.04) rotate(10deg)', offset: 0.25 }, { transform: 'translateX(12px) scale(1.04,.96) rotate(-3deg)', offset: 0.6 }, { transform: 'none' }], 900, 'ease-out'); this.mood = 'giggle'; await this.squash(500);
    }
    async loop() {
      this.mood = 'giggle'; const [cx, cy] = this.mid(), w = innerWidth, r = Math.min(w * 0.3, cy * 0.62, 120), k = []; const dx = -w * 0.42;
      for (let i = 0; i <= 40; i++) { const p = i / 40, a = p * TAU; const x = dx * Math.sin(p * Math.PI) * 0.9 + Math.sin(a) * r * 0.55, y = -(1 - Math.cos(a)) * r * 0.55 + Math.sin(p * Math.PI) * r * 0.4; k.push({ transform: `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) rotate(${(-p * 360).toFixed(0)}deg) scale(${(1 - Math.sin(p * Math.PI) * 0.18).toFixed(3)})` }); }
      const f = this.anim(k, 1900, 'ease-in-out'); let go = true; f.then(() => { go = false; }); while (go) { const [x, y, s] = this.mid(); this.add({ type: 'puff', x: x + R(-16, 16), y: y + R(-10, 14), vx: R(-8, 8), vy: R(-6, 12), r: R(7, 15) * s * 1.6, life: 1.1 }); await new Promise((ok) => setTimeout(ok, 45)); if (document.hidden) break; } await f; await this.squash(600);
    }
    async spin() { this.mood = 'wow'; await this.anim([{ transform: 'rotate(0) scale(1)' }, { transform: 'rotate(720deg) scale(.86)' }, { transform: 'rotate(1080deg) scale(1)' }], 1300, 'cubic-bezier(.3,0,.5,1)'); this.mood = 'dizzy'; this.burst('star', 6); await this.anim([{ transform: 'translateX(0) rotate(0)' }, { transform: 'translateX(-15px) rotate(-9deg)' }, { transform: 'translateX(14px) rotate(8deg)' }, { transform: 'translateX(-9px) rotate(-5deg)' }, { transform: 'translateX(6px) rotate(3deg)' }, { transform: 'none' }], 2100, 'ease-in-out'); }
    async bolt() { this.mood = 'achoo'; await this.anim([{ transform: 'scale(1)' }, { transform: 'scale(1.16)' }, { transform: 'scale(.95)' }, { transform: 'scale(1)' }], 500, 'ease-in'); const s = this.scene; s.nextFlash = 0; this.burst('spark', 16); await this.anim([{ transform: 'translateX(0)' }, { transform: 'translateX(-9px)' }, { transform: 'translateX(9px)' }, { transform: 'translateX(-6px)' }, { transform: 'none' }], 420); }
    async rainbow() {
      const w = innerWidth, [cx, cy] = this.mid(), R0 = Math.min(w * 0.4, 230), ox = w * 0.5, oy = cy + R0 * 0.95; const b = document.createElement('canvas'); b.id = 'bowC'; b.width = w * 2; b.height = innerHeight * 2; this.box.before(b); this.bowC = b; this.bow = { x: ox, y: oy, r: R0, t: performance.now() }; this.mood = 'giggle'; const k = [], a0 = Math.atan2(cy - oy, cx - ox);
      const at = (a) => [ox + Math.cos(a) * (R0 + 6) - cx, oy + Math.sin(a) * (R0 + 6) - cy]; k.push({ transform: 'none', offset: 0 }); const s0 = at(-0.35); k.push({ transform: `translate(${s0[0]}px,${s0[1]}px) rotate(38deg) scale(.7)`, offset: 0.22 });
      for (let i = 1; i <= 24; i++) { const a = -0.35 - (Math.PI - 0.7) * i / 24, q = at(a); k.push({ transform: `translate(${q[0].toFixed(1)}px,${q[1].toFixed(1)}px) rotate(${((a + Math.PI / 2) * 57.3).toFixed(1)}deg) scale(.7)`, offset: 0.22 + 0.5 * i / 24 }); } k.push({ transform: 'none', offset: 1 });
      await this.anim(k, 3600, 'ease-in-out'); this.burst('heart', 8); await this.squash(600); if (this.bow) this.bow.out = performance.now(); await new Promise((ok) => setTimeout(ok, 700)); this.bow = null; b.remove();
    }

    /* ---------- small things that fly around ---------- */
    add(p) { if (this.parts.length < 140) { p.age = 0; this.parts.push(p); } }
    say(text) { const [x, y, s] = this.mid(); this.add({ type: 'text', text, x: x - 92 * s, y: y - 60 * s, vx: -16, vy: -26, life: 1.5, r: 24 }); }
    burst(type, n, dir) { const [x, y, s] = this.mid(); for (let i = 0; i < n; i++) { const a = dir ? Math.PI + R(-0.5, 0.35) : R(0, TAU), v = dir ? R(160, 420) : R(60, 190); this.add({ type, x: x + (dir ? -20 * s : Math.cos(a) * 50 * s), y: y + (dir ? 20 * s : Math.sin(a) * 30 * s), vx: Math.cos(a) * v, vy: Math.sin(a) * v - (dir ? 0 : 60), g: type === 'heart' || type === 'star' ? -10 : 420, r: R(6, 11), life: R(0.8, 1.5), q: R(-0.5, 0.5), c: ['#ff7d9c', '#ff9ab0', '#ffb84d'][i % 3] }); } }
    effects(n) {
      const c = this.x, d = Math.min(devicePixelRatio || 1, 2), w = innerWidth, h = innerHeight; if (this.fx.width !== Math.round(w * d)) { this.fx.width = Math.round(w * d); this.fx.height = Math.round(h * d); } c.setTransform(d, 0, 0, d, 0, 0); c.clearRect(0, 0, w, h); const dt = Math.min(0.05, (n - (this.ln || n)) / 1000); this.ln = n;
      if (this.bow) { const c = this.bowC.getContext('2d'); c.setTransform(2, 0, 0, 2, 0, 0); c.clearRect(0, 0, w, h); const b = this.bow, p = Math.min(1, (n - b.t) / 900), o = b.out ? Math.max(0, 1 - (n - b.out) / 650) : 1; ['#ff6b6b', '#ff9f45', '#ffd93d', '#6bcb77', '#4d96ff', '#9b72f2'].forEach((col, i) => { c.globalAlpha = 0.72 * o; c.strokeStyle = col; c.lineWidth = 9; c.lineCap = 'butt'; c.beginPath(); c.arc(b.x, b.y, b.r - i * 9, -0.12, -0.12 - (Math.PI - 0.24) * p, true); c.stroke(); }); }
      this.parts = this.parts.filter((p) => (p.age += dt) < p.life); for (const p of this.parts) {
        p.vy += (p.g || 0) * dt; p.x += p.vx * dt; p.y += p.vy * dt; const k = 1 - p.age / p.life; c.globalAlpha = Math.min(1, k * 1.8); c.save(); c.translate(p.x, p.y);
        if (p.type === 'heart') { c.rotate(p.q); c.fillStyle = p.c; const r = p.r; c.beginPath(); c.moveTo(0, r); c.bezierCurveTo(-r * 1.9, -r * 0.2, -r * 0.8, -r * 1.5, 0, -r * 0.5); c.bezierCurveTo(r * 0.8, -r * 1.5, r * 1.9, -r * 0.2, 0, r); c.fill(); }
        else if (p.type === 'star' || p.type === 'spark') { c.rotate(p.q + p.age * 3); c.fillStyle = p.type === 'spark' ? '#ffe05c' : '#ffd95e'; c.beginPath(); for (let i = 0; i < 10; i++) { const r = i % 2 ? p.r * 0.45 : p.r; c.lineTo(Math.cos(i * Math.PI / 5) * r, Math.sin(i * Math.PI / 5) * r); } c.closePath(); c.fill(); }
        else if (p.type === 'drop') { c.rotate(Math.atan2(p.vy, p.vx)); c.fillStyle = '#4fa8f2'; c.beginPath(); c.ellipse(0, 0, p.r * 0.95, p.r * 0.45, 0, 0, TAU); c.fill(); }
        else if (p.type === 'flake') { c.fillStyle = '#fff'; c.beginPath(); c.arc(0, 0, p.r * 0.55, 0, TAU); c.fill(); }
        else if (p.type === 'puff') { c.globalAlpha = k * 0.75; c.fillStyle = '#fff'; c.beginPath(); c.arc(0, 0, p.r * (1.5 - k * 0.5), 0, TAU); c.fill(); }
        else if (p.type === 'text') { c.font = `500 ${p.r}px Fredoka,sans-serif`; c.textAlign = 'center'; c.lineWidth = 6; c.lineJoin = 'round'; c.strokeStyle = '#fff'; c.strokeText(p.text, 0, 0); c.fillStyle = '#2f3a66'; c.fillText(p.text, 0, 0); }
        c.restore();
      } c.globalAlpha = 1; if (!this.parts.length && !this.bow) { c.clearRect(0, 0, w, h); this.ln = 0; }
    }
  }
  root.Cloud = Cloud;
})(window);
