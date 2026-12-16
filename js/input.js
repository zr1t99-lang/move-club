// One Slot per player. Camera body tracking, keyboard, mouse, touch pads and gamepads all end up as the same signals:
//   lean -1..1 (+ = player's right), crouch 0..1, block 0..1, arms (camera only), and a queue of events.
// events: {t:'punch',side,power} {t:'swing',power,dir,up} {t:'act'} {t:'dir',d:'L|U|R|D'} {t:'main'}
import * as THREE from 'three';
import { ARM } from './avatar.js';

const V3 = THREE.Vector3, clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const KEYS = [
  { L: 'KeyA', R: 'KeyD', U: 'KeyW', D: 'KeyS', a: 'KeyF', b: 'KeyG', m: 'Space' },
  { L: 'ArrowLeft', R: 'ArrowRight', U: 'ArrowUp', D: 'ArrowDown', a: 'KeyK', b: 'KeyL', m: 'Enter' },
];
export class Slot {
  constructor(i) { this.i = i; this.q = []; this.lean = 0; this.crouch = 0; this.block = 0; this.arms = null; this.seen = false; this.cam = false; this.body = new Body(); this.mouse = false; }
  push(e) { this.q.push(e); if (this.q.length > 12) this.q.shift(); }
  take() { const q = this.q; this.q = []; return q; }
  clear() { this.q.length = 0; }
}

// landmarks -> signals for one person
class Body {
  constructor() { this.reset(); }
  reset() { this.base = null; this.t = 0; this.cool = { L: 0, R: 0, S: 0 }; this.h = { L: null, R: null }; this.v = { L: new V3(), R: new V3() }; this.lean = 0; this.crouch = 0; this.block = 0; this.armLen = 0.5; this.x = 0.5; this.still = 0; this.dirHeld = null; }
  calibrate() { this.base = null; }
  // n: image landmarks (x already mirrored), w: world landmarks in metres
  update(n, w, dt, slot) {
    const sx = (n[11].x + n[12].x) / 2, sy = (n[11].y + n[12].y) / 2, hy = (n[23].y + n[24].y) / 2, sw = Math.max(0.03, Math.hypot(n[11].x - n[12].x, (n[11].y - n[12].y) * 0.75)), th = Math.max(0.05, hy - sy); this.x = sx; this.sw = sw; this.sy = sy; this.n = n;
    if (!this.base) this.base = { x: sx, y: sy, th, n: 0 }; const B = this.base; if (B.n < 20) { B.n++; const k = 1 / B.n; B.x += (sx - B.x) * k; B.y += (sy - B.y) * k; B.th += (th - B.th) * k; }
    const k = 1 - Math.exp(-dt * 16), tilt = Math.atan2(n[12].y - n[11].y, Math.abs(n[11].x - n[12].x) + 1e-3); // mirrored: own right shoulder (12) is on the right side
    this.lean += (clamp((sx - B.x) / (B.th * 0.42) + tilt * 1.1, -1, 1) - this.lean) * k; this.crouch += (clamp((sy - B.y) / (B.th * 0.42) - 0.15, 0, 1) - this.crouch) * k;
    const P = {}; let speed = { L: 0, R: 0 };
    for (const s of ['L', 'R']) {
      const a = s === 'L' ? 11 : 12, e = a + 2, h = a + 4, W = (i) => new V3(w[i].x, -w[i].y, -w[i].z); const S0 = W(a), len = S0.distanceTo(W(e)) + W(e).distanceTo(W(h)); if (len > 0.3 && len < 0.9) this.armLen += (len - this.armLen) * 0.05;
      const r = W(h).sub(S0).divideScalar(this.armLen); P[s] = r; const old = this.h[s]; if (!old) { this.h[s] = r.clone(); this.v[s].set(0, 0, 0); continue; }
      const vel = r.clone().sub(old).divideScalar(Math.max(dt, 0.008)); this.v[s].lerp(vel, 0.6); old.lerp(r, 1 - Math.exp(-dt * 26)); this.cool[s] -= dt; speed[s] = this.v[s].length();
      const grow = r.length() - (this['r' + s] || 0); this['r' + s] = (this['r' + s] || 0) + grow * 0.5;
      if (this.cool[s] <= 0 && speed[s] > 3.1 && (this.v[s].z > 1.7 || grow > 0.1) && r.length() > 0.5) { this.cool[s] = 0.3; slot.push({ t: 'punch', side: s, power: clamp(speed[s] / 7, 0.4, 1) }); }
    }
    this.cool.S -= dt; const f = speed.L > speed.R ? 'L' : 'R';
    if (this.cool.S <= 0 && speed[f] > 4) { this.cool.S = 0.38; const v = this.v[f]; slot.push({ t: 'swing', side: f, power: clamp(speed[f] / 9, 0.35, 1), dir: clamp(-v.x / 5, -1, 1), up: v.y }); slot.push({ t: 'act' }); }
    const hi = P.L && P.R && P.L.y > -0.1 && P.R.y > -0.1 && P.L.length() < 0.82 && P.R.length() < 0.82 ? 1 : 0; this.block += (hi - this.block) * k;
    // held body shapes used by the dance cards and menus
    const up = P.L?.y > 0.45 && P.R?.y > 0.45, out = P.L?.x > 0.55 && P.R?.x < -0.55 && P.L.y > 0.05 && P.R.y > 0.05, lf = P.L && P.L.x > 0.5 && P.R.x > -0.15 && P.L.y > -0.25, rt = P.R && P.R.x < -0.5 && P.L.x < 0.15 && P.R.y > -0.25;
    const d = this.crouch > 0.5 ? 'D' : out && up === false ? 'S' : up ? 'U' : lf ? 'L' : rt ? 'R' : null; if (d !== this.dirHeld) { this.dirHeld = d; if (d) slot.push({ t: 'dir', d, cam: 1 }); }
    slot.arms = { L: this.h.L.clone().multiplyScalar(ARM), R: this.h.R.clone().multiplyScalar(ARM) };
  }
}

export class Input {
  constructor(video) {
    this.slots = [new Slot(0), new Slot(1)]; this.n = 1; this.down = new Set(); this.video = video; this.cam = { on: false, state: 'off' }; this.mx = 0.5; this.my = 0.5; this.mt = -9; this.t = 0; this.gp = [{}, {}]; this.enabled = true;
    addEventListener('keydown', (e) => { if (e.target.tagName === 'INPUT') return; if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault(); if (!e.repeat) this.press(e.code); });
    addEventListener('keyup', (e) => this.release(e.code)); addEventListener('blur', () => this.down.clear());
    addEventListener('pointermove', (e) => { if (e.pointerType !== 'mouse') return; this.mx = e.clientX / innerWidth; this.my = e.clientY / innerHeight; this.mt = this.t; });
    addEventListener('pointerdown', (e) => { if (e.pointerType !== 'mouse' || !this.game || e.target.closest?.('button,a,input')) return; this.mt = this.t; this.act(0, e.button === 2 ? 'R' : 'L'); });
    addEventListener('contextmenu', (e) => { if (this.game) e.preventDefault(); });
  }
  who(i) { return this.n < 2 ? this.slots[0] : this.slots[i]; }
  act(i, side) { const s = this.who(i); s.push({ t: 'punch', side, power: 0.75 }); s.push({ t: 'swing', side, power: 0.75, dir: 0, up: 1, key: 1 }); s.push({ t: 'act' }); }
  press(code) {
    this.down.add(code); this.onKey?.(code); if (!this.enabled) return;
    KEYS.forEach((k, i) => {
      const s = this.who(i); for (const d of 'LRUD') if (k[d] === code) s.push({ t: 'dir', d });
      if (code === k.a) this.act(i, 'L'); if (code === k.b) this.act(i, 'R'); if (code === k.m) { s.push({ t: 'main' }); s.push({ t: 'swing', side: 'R', power: 0.95, dir: 0, up: 1, key: 1, main: 1 }); s.push({ t: 'act' }); s.push({ t: 'dir', d: 'S' }); }
    });
  }
  release(code) { this.down.delete(code); this.onUp?.(code); }
  calibrate() { for (const s of this.slots) { s.body.calibrate(); s.clear(); } }
  setPlayers(n) { this.n = n; for (const s of this.slots) { s.body.reset(); s.clear(); s.arms = null; s.seen = false; } }

  // ---------------------------------------------------------------- camera
  async startCamera(onState) {
    const st = (s) => { this.cam.state = s; onState?.(s); };
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw new Error('nocam'); st('asking');
      const ms = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 60 } }, audio: false });
      this.video.srcObject = ms; await this.video.play(); st('loading');
      const V = await import('https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/vision_bundle.mjs'), fs = await V.FilesetResolver.forVisionTasks('https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm');
      const mk = (d) => V.PoseLandmarker.createFromOptions(fs, { baseOptions: { modelAssetPath: 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task', delegate: d }, runningMode: 'VIDEO', numPoses: 2, minPoseDetectionConfidence: 0.55, minTrackingConfidence: 0.55 });
      try { this.lm = await mk('GPU'); } catch { this.lm = await mk('CPU'); } this.cam.on = true; this.vt = -1; this.ts = 0; st('on'); return true;
    } catch (e) { this.stopCamera(); st(e.name === 'NotAllowedError' ? 'denied' : 'failed'); return false; }
  }
  stopCamera() { for (const t of this.video.srcObject?.getTracks() || []) t.stop(); this.video.srcObject = null; this.cam.on = false; this.cam.state = 'off'; for (const s of this.slots) { s.cam = s.seen = false; s.arms = null; } }
  track() {
    const v = this.video; if (!this.cam.on || v.readyState < 2 || v.currentTime === this.vt) return; const now = performance.now(), dt = clamp((now - (this.last || now - 33)) / 1000, 0.008, 0.12); this.vt = v.currentTime; this.last = now; this.ts = Math.max(this.ts + 1, now);
    let r; try { r = this.lm.detectForVideo(v, this.ts); } catch { return; }
    const L = (r.landmarks || []).map((n, i) => ({ n: n.map((p) => ({ x: 1 - p.x, y: p.y, v: p.visibility ?? 1 })), w: r.worldLandmarks[i] })).filter((p) => p.n[11].v > 0.5 && p.n[12].v > 0.5); for (const p of L) p.x = (p.n[11].x + p.n[12].x) / 2; L.sort((a, b) => a.x - b.x);
    const got = [null, null];
    if (this.n < 2) { if (L.length) got[0] = L.reduce((a, b) => (Math.abs(a.x - this.slots[0].body.x) < Math.abs(b.x - this.slots[0].body.x) ? a : b)); } else if (L.length > 1) { got[0] = L[0]; got[1] = L[1]; } else if (L.length) got[L[0].x < 0.5 ? 0 : 1] = L[0];
    for (let i = 0; i < this.n; i++) { const s = this.slots[i], p = got[i]; s.cam = true; if (p) { s.seen = true; s.lost = 0; s.body.update(p.n, p.w, dt, s); } else { s.lost = (s.lost || 0) + dt; if (s.lost > 0.4) { s.seen = false; s.arms = null; } } }
  }
  // pointer driven by a raised hand, for menus
  hand() { const s = this.slots[0], b = s.body; if (!this.cam.on || !s.seen || !b.n) return null; const n = b.n, l = n[15], r = n[16], h = l.y < r.y ? l : r; if (h.y > b.sy + b.sw * 0.9) return null; return { x: clamp(0.5 + (h.x - b.x) / (b.sw * 3.2), 0, 1), y: clamp(0.45 + (h.y - b.sy) / (b.sw * 2.4), 0, 1) }; }

  // ---------------------------------------------------------------- gamepads
  pads() {
    const P = navigator.getGamepads?.() || []; let j = 0; for (const p of P) {
      if (!p || j > 1) continue; const o = this.gp[j], b = p.buttons.map((x) => x.pressed), was = o.b || [], hit = (i) => b[i] && !was[i]; o.x = Math.abs(p.axes[0]) > 0.18 ? p.axes[0] : (b[15] ? 1 : 0) - (b[14] ? 1 : 0); o.y = Math.abs(p.axes[1]) > 0.25 ? p.axes[1] : (b[13] ? 1 : 0) - (b[12] ? 1 : 0); o.block = b[4] || b[5]; o.on = true;
      const d = Math.abs(o.x) > 0.6 ? (o.x > 0 ? 'R' : 'L') : Math.abs(o.y) > 0.6 ? (o.y > 0 ? 'D' : 'U') : null; if (d !== o.d) { o.d = d; if (d) { this.who(j).push({ t: 'dir', d }); this.onPad?.(d); } }
      if (hit(2) || hit(6)) this.act(j, 'L'); if (hit(1) || hit(7)) this.act(j, 'R'); if (hit(0)) { const s = this.who(j); s.push({ t: 'main' }); s.push({ t: 'swing', side: 'R', power: 0.95, dir: 0, up: 1, key: 1, main: 1 }); s.push({ t: 'act' }); s.push({ t: 'dir', d: 'S' }); this.onPad?.('A'); } if (hit(1)) this.onPad?.('B'); if (hit(9)) this.onPad?.('start'); o.b = b; j++;
    } for (; j < 2; j++) this.gp[j].on = false;
  }
  update(dt) {
    this.t += dt; this.pads(); this.track(); const D = this.down, k = 1 - Math.exp(-dt * 13);
    for (let i = 0; i < this.n; i++) {
      const s = this.slots[i]; let x = 0, c = 0, b = 0; KEYS.forEach((m, j) => { if (this.n > 1 && j !== i) return; x += (D.has(m.R) ? 1 : 0) - (D.has(m.L) ? 1 : 0); c = Math.max(c, D.has(m.D) ? 1 : 0); b = Math.max(b, D.has(m.U) ? 1 : 0); });
      for (let j = 0; j < 2; j++) { const g = this.gp[j]; if (!g.on || (this.n > 1 && j !== i)) continue; x += g.x; c = Math.max(c, g.y > 0.5 ? 1 : 0); b = Math.max(b, g.block || g.y < -0.5 ? 1 : 0); }
      x = clamp(x, -1, 1); s.keys = x || c || b; if (!s.keys && this.n < 2 && this.t - this.mt < 3 && !(s.cam && s.seen)) x = clamp((this.mx - 0.5) * 2.6, -1, 1);
      if (s.cam && s.seen && !s.keys) { s.lean = s.body.lean; s.crouch = s.body.crouch; s.block = s.body.block; } else { s.lean += (x - s.lean) * k; s.crouch += (c - s.crouch) * k; s.block += (b - s.block) * k; }
    }
  }
}
