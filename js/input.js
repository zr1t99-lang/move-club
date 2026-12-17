// One Slot per player. Camera body tracking, keyboard, mouse, touch pads and gamepads all end up as the same signals:
//   lean -1..1 (+ = player's right), crouch 0..1, block 0..1, arms (camera only), and a queue of events.
// events: {t:'punch',side,power} {t:'swing',side,power,dir,up} {t:'bowl',side,power,dir} {t:'act'} {t:'dir',d:'L|U|R|D|S'} {t:'jump'} {t:'main'}; cam:1 = seen by the camera, key:1 = a button
// The camera maths lives in body.js (tested by dev/body-test.mjs).
import * as THREE from 'three';
import { ARM } from './avatar.js';
import { Body } from './body.js';

const V3 = THREE.Vector3, clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const T1 = new V3();
const KEYS = [
  { L: 'KeyA', R: 'KeyD', U: 'KeyW', D: 'KeyS', a: 'KeyF', b: 'KeyG', m: 'Space' },
  { L: 'ArrowLeft', R: 'ArrowRight', U: 'ArrowUp', D: 'ArrowDown', a: 'KeyK', b: 'KeyL', m: 'Enter' },
];
export class Slot {
  constructor(i) { this.i = i; this.q = []; this.lean = 0; this.crouch = 0; this.block = 0; this.arms = null; this.seen = false; this.cam = false; this.body = new Body(); this.mouse = false; this.log = {}; this.hand = 'R'; this.move = null; this.card = -1; this.ck = this.dx = this.dz = 0; this.mx = null; }
  push(e) { const k = e.cam ? e.t + (e.d || '') : 0; if (k) { this.log[k] = (this.log[k] || 0) + 1; if (e.t === 'swing' || e.t === 'bowl') this.last = e.side; } this.q.push(e); if (this.q.length > 12) this.q.shift(); }
  take() { const q = this.q; this.q = []; return q; }
  clear() { this.q.length = 0; }
  // the real arms, smoothed between camera frames; e = where the elbow points
  follow(dt) {
    const on = this.cam && this.seen && this.body.n; if (!on) { this.arms = this.move = null; return; } const k = this.arms ? 1 - Math.exp(-dt * 34) : 1, A = this.arms || (this.arms = { L: new V3(), R: new V3(), eL: new V3(), eR: new V3() });
    for (const s of ['L', 'R']) { const a = this.body.A[s], r = a.r, e = a.el; A[s].lerp(T1.set(r[0], r[1], r[2]).multiplyScalar(ARM), k); A['e' + s].lerp(T1.set(e[0], e[1], e[2]).multiplyScalar(ARM), k); }
    const b = this.body.M, m = this.move || (this.move = { fL: new V3(b.f[0], b.f[1], b.f[2]).multiplyScalar(ARM), fR: new V3(b.f[3], b.f[4], b.f[5]).multiplyScalar(ARM) }); for (const n of ['x', 'y', 'z', 'roll', 'yaw', 'hip', 'bend', 'hz', 'hy', 'hx', 'leg']) { const v = b[n] * (n === 'x' || n === 'y' || n === 'z' ? ARM : 1); m[n] = m[n] === undefined ? v : m[n] + (v - m[n]) * k; } m.fL.lerp(T1.set(b.f[0], b.f[1], b.f[2]).multiplyScalar(ARM), k); m.fR.lerp(T1.set(b.f[3], b.f[4], b.f[5]).multiplyScalar(ARM), k);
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
  // look for as many people as there are players: one person costs half the time of two
  async poses() { if (this.wk) { if (this.np !== this.n) { this.np = this.n; this.wk.postMessage({ k: 'n', n: this.n }); } return; } if (!this.lm ||this.np === this.n || this.hold) return; this.hold = true; try { do { this.np = this.n; await this.lm.setOptions({ numPoses: this.np }); } while (this.np !== this.n); } catch { /* keeps the old number */ } this.hold = false; if (this.cost) this.cost = { n: -12, ms: 0 }; }
  setPlayers(n) { this.n = n; if (this.cam.on) this.poses(); this.onPlayers?.(n); for (const s of this.slots) { s.body.reset(); s.clear(); s.arms = null; s.seen = false; s.log = {}; s.hand = 'R'; s.last = null; } }

  // ---------------------------------------------------------------- camera
  async startCamera(onState) {
    const st = (s) => { this.cam.state = s; onState?.(s); };
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw new Error('nocam'); st('asking');
      const ms = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 60 } }, audio: false });
      this.video.srcObject = ms; await this.video.play(); st('loading');
      this.model = matchMedia('(pointer:coarse)').matches ? 'lite' : 'full'; this.np = this.n; this.vt = this.ct = -1; this.ts = 0; this.inflight = false;
      if (await this.worker()) { this.cam.on = true; this.frames(); st('on'); return true; } // reads the body on its own thread
      await this.local(); this.cam.on = true; this.frames(); st('on'); return true;
    } catch (e) { this.stopCamera(); st(e.name === 'NotAllowedError' ? 'denied' : 'failed'); return false; }
  }
  // the body read on the game thread (the old way): browsers without workers, or a computer where the worker turned out slow
  async local() {
      const V = await import('https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/vision_bundle.mjs'), fs = await V.FilesetResolver.forVisionTasks('https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm');
      this.mk = async (m) => { const o = (d) => ({ baseOptions: { modelAssetPath: `https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_${m}/float16/1/pose_landmarker_${m}.task`, delegate: d }, runningMode: 'VIDEO', numPoses: this.n, minPoseDetectionConfidence: 0.6, minPosePresenceConfidence: 0.6, minTrackingConfidence: 0.6 }); try { return await V.PoseLandmarker.createFromOptions(fs, o('GPU')); } catch { return V.PoseLandmarker.createFromOptions(fs, o('CPU')); } };
      this.model = matchMedia('(pointer:coarse)').matches ? 'lite' : 'full'; this.np = this.n; this.lm = await this.mk(this.model); this.poses(); this.cost = { n: 0, ms: 0 }; this.vt = this.ct = -1;
  }
  // every 4 s: if the worker reads far fewer pictures than the camera gives (its GPU is busy with the game), go back to the game thread
  rate(w) {
    const now = performance.now(), R = this.wr || (this.wr = { t: now, n: 0, v: this.vf || 0 }); R.n++; if (now - R.t < 4000) return;
    const got = R.n / ((now - R.t) / 1000), cam = ((this.vf || 0) - R.v) / ((now - R.t) / 1000); this.wrate = got; this.wr = null;
    if (got < 12 && cam > 20 && this.wk === w && !this.hold) { this.hold = true; this.wk = null; w.terminate(); this.inflight = false; this.local().catch(() => this.stopCamera()).finally(() => { this.hold = false; }); }
  }
  // every real camera picture once, with the time it was taken (currentTime alone also moves between pictures)
  frames() { const v = this.video; if (!v.requestVideoFrameCallback) return; const cb = (now, m) => { if (!v.srcObject) return; this.fresh = (m.captureTime ?? m.expectedDisplayTime ?? now) / 1000; this.vf = (this.vf || 0) + 1; v.requestVideoFrameCallback(cb); }; v.requestVideoFrameCallback(cb); }
  // the body is read in js/pose-worker.js; if that cannot start (old browser), the game thread reads it as before
  worker() {
    if (/[?&]main\b/.test(location.search) || typeof Worker === 'undefined' || typeof createImageBitmap === 'undefined' || typeof OffscreenCanvas === 'undefined') return Promise.resolve(false);
    return new Promise((ok) => {
      let w; try { w = new Worker(new URL('./pose-worker.js', import.meta.url)); } catch { return ok(false); }
      const fail = () => { clearTimeout(tm); w.terminate(); if (this.wk === w) this.wk = null; ok(false); }, tm = setTimeout(fail, 30000);
      w.onerror = (e) => { e.preventDefault?.(); if (this.wk !== w) fail(); };
      w.onmessage = (e) => {
        const m = e.data;
        if (m.k === 'ready') { clearTimeout(tm); this.wk = w; this.wr = null; this.model = m.model; this.wgpu = m.gpu; ok(true); }
        else if (m.k === 'err') fail();
        else if (m.k === 'r' || m.k === 'skip') { this.inflight = false; if (m.k === 'r' && this.wk === w && this.cam.on) { this.model = m.model; this.wms = m.ms; this.people(m.lm, m.wl, m.dt, m.a); this.rate(w); } }
      };
      w.postMessage({ k: 'init', model: this.model, n: this.n });
    });
  }
  stopCamera() { if (this.wk) { this.wk.terminate(); this.wk = null; } this.inflight = false; for (const t of this.video.srcObject?.getTracks() || []) t.stop(); this.video.srcObject = null; this.cam.on = false; this.cam.state = 'off'; for (const s of this.slots) { s.cam = s.seen = false; s.arms = null; } }
  track() {
    const v = this.video; if (!this.cam.on || this.hold || this.inflight || v.readyState < 2 || (v.requestVideoFrameCallback && this.fresh === null ? performance.now() - (this.last || 0) < 150 || v.currentTime === this.ct : v.currentTime === this.ct)) return; this.ct = v.currentTime; const now = performance.now(), ft = this.fresh ?? v.currentTime, vd = ft - this.vt, dt = vd > 0.008 && vd < 0.2 ? vd : clamp((now - (this.last || now - 33)) / 1000, 0.008, 0.12); this.vt = ft; this.fresh = null; this.last = now; this.ts = Math.max(this.ts + 1, now);
    if (this.wk) { this.inflight = true; const w = this.wk, ts = this.ts, a = v.videoWidth / v.videoHeight || 4 / 3; createImageBitmap(v, { resizeWidth: 320, resizeHeight: Math.round(320 / a), resizeQuality: 'low' }).then((bmp) => { if (this.wk !== w) { bmp.close(); return; } w.postMessage({ k: 'f', bmp, ts, dt, a }, [bmp]); }, () => { this.inflight = false; }); return; } // the worker reads it; the answer comes back in worker()
    let r; try { r = this.lm.detectForVideo(v, this.ts); } catch { return; } const C = this.cost; if (++C.n > 8) C.ms += (performance.now() - now - C.ms) * (C.n < 20 ? 0.3 : 0.05); if (C.n === 90 && C.ms > 24 && this.model === 'full') { this.model = 'lite'; this.mk('lite').then((l) => { const o = this.lm; this.lm = l; this.np = 0; o?.close?.(); return this.poses(); }).catch(() => 0); } // slow computer: use the light model
    this.people(r.landmarks || [], r.worldLandmarks || [], dt, v.videoWidth / v.videoHeight || 4 / 3);
  }
  people(lm, wl, dt, asp) {
    const L = lm.map((n, i) => ({ n: n.map((p) => ({ x: 1 - p.x, y: p.y, v: p.visibility ?? 1 })), w: wl[i] })).filter((p) => p.n[11].v > 0.5 && p.n[12].v > 0.5); for (const p of L) { p.x = (p.n[11].x + p.n[12].x) / 2; p.size = Math.hypot((p.n[11].x + p.n[12].x - p.n[23].x - p.n[24].x) / 2 * asp, (p.n[11].y + p.n[12].y - p.n[23].y - p.n[24].y) / 2); } L.sort((a, b) => a.x - b.x);
    const got = [null, null], near = (i) => L.reduce((a, b) => (Math.abs(a.x - this.slots[i].body.px) < Math.abs(b.x - this.slots[i].body.px) ? a : b)), big = () => L.reduce((a, b) => (a.size > b.size ? a : b));
    if (this.n < 2) { if (L.length) got[0] = this.slots[0].seen ? near(0) : big(); } else if (L.length > 1) { if (L.length > 2) { L.sort((a, b) => b.size - a.size); L.length = 2; L.sort((a, b) => a.x - b.x); } got[0] = L[0]; got[1] = L[1]; } else if (L.length) { const [a, b] = this.slots, q = L[0].x; got[a.seen && b.seen ? (Math.abs(a.body.px - q) < Math.abs(b.body.px - q) ? 0 : 1) : q < 0.5 ? 0 : 1] = L[0]; }
    for (let i = 0; i < this.n; i++) { const s = this.slots[i], p = got[i]; s.cam = true; if (p) { if (!s.seen && (s.lost || 0) > 0.4) s.body.reset(); s.seen = true; s.lost = 0; s.body.update(p.n, p.w, dt, s, asp); } else { s.lost = (s.lost || 0) + dt; if (s.lost > 0.4) s.seen = false; } }
  }
  // ---------------------------------------------------------------- a phone as the camera (link.js): the phone reads the picture, only the body points come here
  remote(on) { if (on) { if (this.video.srcObject) this.stopCamera(); this.rm = { t: this.t, s: -1, a: 4 / 3 }; this.cam.on = true; this.cam.state = 'on'; this.cam.remote = true; } else if (this.rm) { this.rm = null; this.cam.on = false; this.cam.state = 'off'; this.cam.remote = false; for (const s of this.slots) { s.cam = s.seen = false; s.arms = null; } } }
  feed(m, lm, wl) { const r = this.rm; if (!r || m.s <= r.s) return; r.s = m.s; r.t = this.t; r.a = m.a || r.a; this.people(lm, wl, m.dt || 0.033, r.a); }
  // pointer driven by a raised hand, for menus
  hand() { const s = this.slots[0], a = this.cam.on && s.seen ? s.body.hand() : null; return a && { x: clamp(0.5 + a.v[0], 0.01, 0.99), y: clamp(0.5 + a.v[1], 0.01, 0.99) }; }

  // ---------------------------------------------------------------- gamepads
  pads() {
    const P = navigator.getGamepads?.() || []; let j = 0; for (const p of P) {
      if (!p || j > 1) continue; const o = this.gp[j], b = p.buttons.map((x) => x.pressed), was = o.b || [], hit = (i) => b[i] && !was[i]; o.x = Math.abs(p.axes[0]) > 0.18 ? p.axes[0] : (b[15] ? 1 : 0) - (b[14] ? 1 : 0); o.y = Math.abs(p.axes[1]) > 0.25 ? p.axes[1] : (b[13] ? 1 : 0) - (b[12] ? 1 : 0); o.block = b[4] || b[5]; o.on = true;
      const d = Math.abs(o.x) > 0.6 ? (o.x > 0 ? 'R' : 'L') : Math.abs(o.y) > 0.6 ? (o.y > 0 ? 'D' : 'U') : null; if (d !== o.d) { o.d = d; if (d) { this.who(j).push({ t: 'dir', d }); this.onPad?.(d); } }
      if (hit(2) || hit(6)) this.act(j, 'L'); if (hit(1) || hit(7)) this.act(j, 'R'); if (hit(0)) { const s = this.who(j); s.push({ t: 'main' }); s.push({ t: 'swing', side: 'R', power: 0.95, dir: 0, up: 1, key: 1, main: 1 }); s.push({ t: 'act' }); s.push({ t: 'dir', d: 'S' }); this.onPad?.('A'); } if (hit(1)) this.onPad?.('B'); if (hit(9)) this.onPad?.('start'); o.b = b; j++;
    } for (; j < 2; j++) this.gp[j].on = false;
  }
  update(dt) {
    this.t += dt; this.pads(); this.track(); if (this.rm && this.t - this.rm.t > 0.25) { this.rm.t = this.t; this.people([], [], 0.25, this.rm.a); } /* nothing from the phone: nobody is seen */ const D = this.down, k = 1 - Math.exp(-dt * 13);
    for (let i = 0; i < this.n; i++) {
      const s = this.slots[i]; s.follow(dt); let x = 0, c = 0, b = 0, st = 0; KEYS.forEach((m, j) => { if (this.n > 1 && j !== i) return; st |= D.has(m.m) ? 1 : 0; x += (D.has(m.R) ? 1 : 0) - (D.has(m.L) ? 1 : 0); c = Math.max(c, D.has(m.D) ? 1 : 0); b = Math.max(b, D.has(m.U) ? 1 : 0); });
      for (let j = 0; j < 2; j++) { const g = this.gp[j]; if (!g.on || (this.n > 1 && j !== i)) continue; x += g.x; c = Math.max(c, g.y > 0.5 ? 1 : 0); b = Math.max(b, g.block || g.y < -0.5 ? 1 : 0); st |= g.b?.[0] ? 1 : 0; }
      x = clamp(x, -1, 1); s.dx = x; s.dz = b - c; const cd = st ? 4 : b ? 1 : c ? 3 : x < -0.3 ? 0 : x > 0.3 ? 2 : -1; if (cd >= 0) s.card = cd; s.ck += ((cd >= 0 ? 1 : 0) - s.ck) * (1 - Math.exp(-dt * 14)); /* keys held down: where to go, or which shape to make */ s.keys = x || c || b; if (!s.keys && this.n < 2 && this.t - this.mt < 3 && !(s.cam && s.seen)) s.mx = x = clamp((this.mx - 0.5) * 2.6, -1, 1); else s.mx = null;
      if (s.cam && s.seen && !s.keys) { s.lean = s.body.lean; s.crouch = s.body.crouch; s.block = s.body.block; } else { s.lean += (x - s.lean) * k; s.crouch += (c - s.crouch) * k; s.block += (b - s.block) * k; }
    }
  }
}
