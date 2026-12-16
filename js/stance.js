// The see-through player on the screen: a standing check before every camera game, and a small reminder
// during play when someone drifts out of the good distance. Draws on one 2D canvas above the game.
import { h } from './hud.js';
import { sfx } from './audio.js';

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), TAU = Math.PI * 2;
const SAY = { none: 'ما أشوفك، أوقف قدام الكاميرا', close: 'بعد شوية', far: 'قرب شوية', left: 'تحرك يسار شوية', right: 'تحرك يمين شوية', ok: 'تمام، خلك هني' };
// one real try before each game: shows the player what counts and lets the tracker learn how strong their move is
const TRY = {
  boxing: { t: 'الحين الكم لكمة', ev: ['punch'], kind: 'punch' }, tennis: { t: 'الحين لوّح بيدك كأنها مضرب', ev: ['swing'], kind: 'swing' }, bowling: { t: 'الحين مرجح يدك من تحت لقدام', ev: ['bowl'], kind: 'bowl' },
  dance: { t: 'الحين ارفع يديك الثنتين فوق', ev: ['dirU'] }, ski: { t: 'الحين مِل بجسمك على جنب', lean: 1 },
};

export class Stance {
  constructor(canvas, input, E) { this.c = canvas; this.x = canvas.getContext('2d'); this.o = document.createElement('canvas'); this.ox = this.o.getContext('2d'); this.input = input; this.E = E; this.mode = null; this.warn = []; this.tips = []; this.t = 0; }
  tx(i, n) { return n > 1 ? (i ? 0.72 : 0.28) : 0.5; }
  // full check. done() is called once everybody stood well and tried the move
  begin(g, done) { this.mode = 'check'; this.g = g; this.done = done; this.P = g.P.map((p, i) => ({ i, p, slot: p.slot, st: 'none', hold: 0, step: 0, t: 0, fl: 0, at: 0 })); this.box(); }
  watch(g) { this.mode = 'watch'; this.g = g; this.P = g.P.map((p, i) => ({ i, p, slot: p.slot, st: 'ok', bad: 0, a: 0, seen: false })); this.box(); }
  stop() { this.mode = null; this.g = null; this.P = []; for (const t of this.tips) t.remove(); this.tips = []; if (this.dirty) { this.x.clearRect(0, 0, this.c.width, this.c.height); this.dirty = false; } }
  box() { for (const t of this.tips) t.remove(); this.tips = this.P.map((q) => { const e = h('gtip ' + (this.mode === 'check' ? 'big' : ''), '<b></b>'); e.style.setProperty('--pc', q.p.color); document.getElementById('play').append(e); return e; }); this.said = []; }
  say(i, t, cls) { const k = t + cls; if (this.said[i] === k) return; this.said[i] = k; const e = this.tips[i]; e.className = `gtip ${this.mode === 'check' ? 'big' : ''} ${t ? 'on' : ''} ${cls}`; if (t) e.firstChild.textContent = t; }

  update(dt, hide) {
    this.t += dt; if (!this.mode) return; const cam = this.input.cam.on; if (!cam || hide) { if (this.dirty) { this.x.clearRect(0, 0, this.c.width, this.c.height); this.dirty = false; } this.P.forEach((q, i) => this.say(i, '', '')); return; }
    const W = innerWidth, H = innerHeight, d = Math.min(1.5, devicePixelRatio || 1), c = this.c; if (c.width !== Math.round(W * d) || c.height !== Math.round(H * d)) { c.width = this.o.width = Math.round(W * d); c.height = this.o.height = Math.round(H * d); } this.d = d; this.x.clearRect(0, 0, c.width, c.height); this.dirty = true;
    const R = this.E.rects(this.P.length); this.P.forEach((q, i) => { const r = R[i], v = { x: r.x * W, y: (1 - r.y - r.h) * H, w: r.w * W, h: r.h * H }; if (this.mode === 'check') this.check(q, dt, v); else this.remind(q, dt, v); });
    if (this.mode === 'check' && this.P.every((q) => q.step === 2 && q.at > 0.7)) { const f = this.done; this.mode = null; f?.(); }
  }
  // ---------------------------------------------------------------- before the game
  check(q, dt, v) {
    const s = q.slot, b = s.body, st = s.seen ? b.place(this.tx(q.i, this.P.length), q.step > 0) : 'none', T = TRY[this.g.id]; q.at += dt;
    if (st !== q.st) { q.stT = (q.stT || 0) + dt; if (q.stT > 0.12) { q.st = st; q.stT = 0; } } else q.stT = 0; const ok = q.st === 'ok'; // no flicker at the edges
    if (q.step === 0) { q.hold = clamp(q.hold + (ok ? dt / 1.3 : -dt * 1.5)); if (q.hold >= 1) { q.step = 1; q.at = 0; b.calibrate(); s.log = {}; if (T.kind) b.learn(T.kind); sfx.sel(); } }
    else if (q.step === 1) {
      const hit = T.lean ? q.at > 0.9 && Math.abs(s.lean) > 0.55 : T.ev.some((e) => s.log[e]); if (T.kind && q.at > 4 && !b.eased) { b.eased = true; b.gain[T.kind] = 0.72; } // a gentle mover: listen more closely
      if (hit || q.at > 11) { q.step = 2; q.at = 0; q.got = hit; b.eased = false; if (hit && (T.kind === 'swing' || T.kind === 'bowl')) s.hand = s.last || 'R'; if (hit) sfx.good(); } if (q.st === 'none' && q.stLost > 1.2) { q.step = 0; q.hold = 0; } q.stLost = q.st === 'none' ? (q.stLost || 0) + dt : 0;
    }
    const good = q.step > 0 || ok; this.draw(q, v, 0.62, 0.8, good, q.step === 0 ? q.hold : 1, true);
    const t = q.step === 0 ? (ok ? SAY.ok : q.st === 'none' ? 'أوقف في هالمكان' : SAY[q.st]) : q.step === 1 ? (q.st !== 'ok' ? SAY[q.st] : T.t) : q.got ? 'ممتاز!' : 'يلا نبدأ'; this.say(q.i, t, good && q.st === 'ok' ? 'good' : ''); const e = this.tips[q.i].style; e.left = v.x + v.w / 2 + 'px'; e.top = v.y + v.h * 0.055 + 'px';
  }
  // ---------------------------------------------------------------- during the game
  remind(q, dt, v) {
    const s = q.slot; if (s.seen) q.seen = true; if (!q.seen || s.keys) { q.bad = 0; q.a = 0; this.say(q.i, '', ''); return; } const pl = s.body.place(this.tx(q.i, this.P.length), true, this.g.id === 'tennis' ? (this.P.length > 1 ? 0.06 : 0.14) : 0), st = s.seen || pl === 'close' ? pl : 'none', side = st === 'left' || st === 'right'; if (st !== 'ok') { q.bad = Math.min(1.2, q.bad + dt * (side ? 0.6 : 1)); q.st = st; } else q.bad = Math.max(0, q.bad - dt * 2.2);
    if (q.bad > 0.8) q.on = true; if (q.bad < 0.3) q.on = false; q.a += ((q.on ? 1 : 0) - q.a) * (1 - Math.exp(-dt * 10)); if (q.a > 0.02) { this.x.globalAlpha = q.a; this.draw(q, v, 0.23, 0.33, false, 0, false); this.x.globalAlpha = 1; } this.say(q.i, q.on ? SAY[q.st] : '', ''); const e = this.tips[q.i].style; e.left = v.x + v.w / 2 + 'px'; e.top = v.y + v.h * 0.4 + 'px';
  }
  // ---------------------------------------------------------------- the figure
  // v: view in px, size: figure height as a part of the view, base: where the feet are
  draw(q, v, size, base, good, prog, target) {
    const x = this.x, d = this.d, b = q.slot.body, seen = q.slot.seen && b.n, cx = (v.x + v.w / 2) * d, fy = (v.y + v.h * base) * d, full = Math.min(v.h * size, v.w * 1.25) * d, T0 = 0.215, k = full / (T0 * 3.45), col = good ? '#19c7c0' : '#ff7a1a', ga = x.globalAlpha; // k: px for one picture height, at the ideal distance the figure is exactly `full` tall
    // floor ring that fills while the player stands well
    const rx = full * 0.3, ry = rx * 0.3, pulse = 1 + 0.03 * Math.sin(this.t * 4); x.save(); x.translate(cx, fy); x.scale(1, 0.3); x.lineCap = 'round'; x.globalAlpha = ga * 0.2; x.fillStyle = col; x.beginPath(); x.arc(0, 0, rx * pulse, 0, TAU); x.fill(); x.globalAlpha = ga * 0.55; x.strokeStyle = '#ffe7c7'; x.lineWidth = full * 0.014; x.stroke(); if (prog > 0) { x.globalAlpha = ga * 0.95; x.strokeStyle = '#19c7c0'; x.lineWidth = full * 0.032; x.beginPath(); x.arc(0, 0, rx * pulse, -Math.PI / 2, -Math.PI / 2 + TAU * prog); x.stroke(); } x.restore(); void ry;
    if (target && !good) { const T = seen ? clamp(b.T, 0.17, 0.32) : T0; this.figure(this.ideal(T), cx, fy, k, T, '#ffe7c7', 0.2 + 0.06 * Math.sin(this.t * 4), ga); }
    if (seen) {
      const G = b.g, tx = this.tx(q.i, this.P.length) * b.asp, T = b.T, hip = (G[23].v[1] + G[24].v[1]) / 2, P = {}; for (const i in G) P[i] = [G[i].v[0] - tx, G[i].v[1] - hip + T * -1.75]; for (const [a, kn, an, sg] of [[23, 25, 27, -1], [24, 26, 28, 1]]) { const n = b.n; if ((n[kn].v ?? 1) < 0.45) P[kn] = [P[a][0] + sg * T * 0.03, P[a][1] + T * 0.85]; if ((n[an].v ?? 1) < 0.45 || P[an][1] > T * 0.15) P[an] = [P[kn][0], Math.min(P[kn][1] + T * 0.85, T * 0.02)]; }
      this.figure(P, cx, fy, k, T, good ? '#7ff3ec' : '#ffffff', 0.5, ga); this.arrow(q.st, cx, fy, full, ga);
    }
  }
  ideal(T) { const s = T * 0.36, p = T * 0.2, u = (x, y) => [x * T, y * T]; return { 0: u(0, -3.2), 11: [-s, -2.75 * T], 12: [s, -2.75 * T], 13: u(-0.5, -2.2), 14: u(0.5, -2.2), 15: u(-0.56, -1.65), 16: u(0.56, -1.65), 23: [-p, -1.75 * T], 24: [p, -1.75 * T], 25: u(-0.22, -0.9), 26: u(0.22, -0.9), 27: u(-0.24, -0.04), 28: u(0.24, -0.04) }; }
  figure(P, cx, fy, k, T, col, alpha, ga) {
    const o = this.ox, w = T * k, at = (i) => [cx + P[i][0] * k, fy + P[i][1] * k]; o.clearRect(0, 0, this.o.width, this.o.height); o.fillStyle = o.strokeStyle = col; o.lineCap = o.lineJoin = 'round'; const line = (ids, lw) => { o.lineWidth = lw * w; o.beginPath(); ids.forEach((i, j) => { const p = at(i); if (j) o.lineTo(...p); else o.moveTo(...p); }); o.stroke(); };
    const sh = [at(11), at(12)], hp = [at(23), at(24)], mx = (sh[0][0] + sh[1][0]) / 2, my = (sh[0][1] + sh[1][1]) / 2, hd = at(0); o.lineWidth = 0.24 * w; o.beginPath(); o.moveTo(...sh[0]); o.lineTo(...sh[1]); o.lineTo(...hp[1]); o.lineTo(...hp[0]); o.closePath(); o.fill(); o.stroke();
    o.lineWidth = 0.2 * w; o.beginPath(); o.moveTo(mx, my); o.lineTo(hd[0], hd[1]); o.stroke(); o.beginPath(); o.ellipse(hd[0], hd[1] - 0.05 * w, 0.235 * w, 0.3 * w, 0, 0, TAU); o.fill(); line([11, 13], 0.2); line([12, 14], 0.2); line([13, 15], 0.16); line([14, 16], 0.16); line([23, 25], 0.3); line([24, 26], 0.3); line([25, 27], 0.21); line([26, 28], 0.21); for (const i of [15, 16]) { const p = at(i); o.beginPath(); o.arc(p[0], p[1], 0.115 * w, 0, TAU); o.fill(); } for (const i of [27, 28]) { const p = at(i); o.beginPath(); o.ellipse(p[0], p[1] + 0.02 * w, 0.15 * w, 0.085 * w, 0, 0, TAU); o.fill(); }
    const x = this.x; x.save(); x.globalAlpha = ga * alpha; x.shadowColor = col; x.shadowBlur = 0.12 * w; x.drawImage(this.o, 0, 0); x.restore();
  }
  // which way to go: down the floor = towards the camera
  arrow(st, cx, fy, full, ga) {
    const D = { far: [0, 1], close: [0, -1], left: [-1, 0], right: [1, 0] }[st]; if (!D) return; const x = this.x, s = full * 0.07, m = (this.t * 1.6) % 1; x.save(); x.lineCap = x.lineJoin = 'round'; x.strokeStyle = '#ffc933'; x.lineWidth = s * 0.42; for (let i = 0; i < 3; i++) { const f = (i + m) / 3, px = cx + D[0] * full * (0.36 + f * 0.22), py = D[0] ? fy - full * 0.42 : fy + full * (0.05 + (D[1] > 0 ? f : 1 - f) * 0.2); x.globalAlpha = ga * Math.sin(f * Math.PI); x.beginPath(); if (D[0]) { x.moveTo(px - D[0] * s * 0.5, py - s); x.lineTo(px + D[0] * s * 0.5, py); x.lineTo(px - D[0] * s * 0.5, py + s); } else { x.moveTo(px - s * 1.3, py - D[1] * s * 0.4); x.lineTo(px, py + D[1] * s * 0.4); x.lineTo(px + s * 1.3, py - D[1] * s * 0.4); } x.stroke(); } x.restore();
  }
}
