// Body motion through the front camera: MediaPipe Pose (lite) runs on the phone itself; no video leaves it.
// Gives: lane (-1 left, 0 middle, 1 right, the player's own sides), jump events, crouch while held.
const CDN = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14';
const MODEL = 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task';
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

export class Motion {
  constructor(video) {
    this.video = video; this.lm = null; this.on = false; this.events = []; this.pts = null;
    this.lane = 0; this.crouch = false; this.seen = false; this.lost = 9; this.base = null; this.cal = null;
    this.ts = 0; this.lastT = -1; this.lastRun = 0; this.cool = 0; this.prevRise = 0; this.d = 0; this.rise = 0; this.ms = 0;
    this.sens = 1; this.hand = { x: 0.5, y: 0.5, on: false, lost: 0 };
  }
  async start(status) {
    const fail = (step, e) => { const x = e instanceof Error ? e : new Error(String(e?.message || e)); x.step = step; if (e?.name) try { x.name = e.name; } catch { /* read-only */ } throw x; };
    const within = (p, ms, what) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Error(what + ' timed out')), ms))]);
    if (!navigator.mediaDevices?.getUserMedia) fail('camera', Object.assign(new Error('no camera API'), { name: 'NoCamera' }));
    status?.('asking');
    const v = this.video;
    if (!v.srcObject) {
      let st; try { st = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } }, audio: false }); } catch (e) { fail('camera', e); }
      v.srcObject = st; v.muted = true; v.setAttribute('playsinline', ''); try { await v.play(); } catch (e) { fail('play', e); }
    }
    status?.('loading');
    if (!this.lm) {
      let V, fs; this.log = [];
      try { V = await within(import(`${CDN}/vision_bundle.mjs`), 30000, 'library'); } catch (e) { fail('library', e); }
      try { fs = await within(V.FilesetResolver.forVisionTasks(`${CDN}/wasm`), 30000, 'wasm'); } catch (e) { fail('wasm', e); }
      const o = (d) => ({ baseOptions: { modelAssetPath: MODEL, delegate: d }, runningMode: 'VIDEO', numPoses: 1, minPoseDetectionConfidence: 0.5, minPosePresenceConfidence: 0.5, minTrackingConfidence: 0.5 });
      // iPhone and iPad: the CPU path first, it is the steadier one in Safari; GPU elsewhere
      const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
      let last = null;
      for (const d of ios ? ['CPU', 'GPU'] : ['GPU', 'CPU']) {
        try { this.lm = await within(V.PoseLandmarker.createFromOptions(fs, o(d)), 40000, 'model ' + d); this.delegate = d; break; } catch (e) { last = e; this.log.push(d + ': ' + (e?.message || e)); }
      }
      if (!this.lm) { // one more time with a fresh copy of the library files
        try { const fs2 = await V.FilesetResolver.forVisionTasks(`${CDN}/wasm`); this.lm = await within(V.PoseLandmarker.createFromOptions(fs2, o('CPU')), 40000, 'model CPU'); this.delegate = 'CPU'; } catch (e) { this.log.push('retry: ' + (e?.message || e)); fail('model', last || e); }
      }
      // read one picture now, so a broken reader shows here and not mid-game
      try { this.ts = Math.max(this.ts + 1, Math.round(performance.now())); this.lm.detectForVideo(v, this.ts); }
      catch (e) {
        this.log.push('first frame ' + this.delegate + ': ' + (e?.message || e));
        if (this.delegate === 'GPU') { try { this.lm.close?.(); this.lm = await V.PoseLandmarker.createFromOptions(fs, o('CPU')); this.delegate = 'CPU'; } catch (e2) { this.lm = null; fail('model', e2); } }
        else { this.lm = null; fail('frame', e); }
      }
    }
    this.on = true; status?.('on');
  }
  stop() { this.on = false; this.hand.on = false; for (const t of this.video.srcObject?.getTracks() || []) t.stop(); this.video.srcObject = null; }
  calibrate() { this.cal = { t: 0, n: 0, cx: 0, sy: 0, T: 0, prog: 0, msg: '' }; this.base = null; this.lane = 0; this.crouch = false; }
  take() { const e = this.events; this.events = []; return e; }

  tick(now) {
    const v = this.video; if (!this.on || !this.lm || v.readyState < 2 || v.currentTime === this.lastT || now - this.lastRun < 28) return;
    const dt = clamp((now - (this.lastRun || now - 33)) / 1000, 0.01, 0.2); this.lastT = v.currentTime; this.lastRun = now; this.ts = Math.max(this.ts + 1, Math.round(now));
    let r; const t0 = performance.now(); try { r = this.lm.detectForVideo(v, this.ts); } catch { return; } this.ms += (performance.now() - t0 - this.ms) * 0.1;
    this.read(r?.landmarks?.[0], dt, (v.videoWidth / v.videoHeight) || 4 / 3);
  }

  read(L, dt, asp) {
    if (!L || (L[11].visibility ?? 1) < 0.5 || (L[12].visibility ?? 1) < 0.5) { this.lost += dt; if (this.lost > 0.5) { this.seen = false; this.pts = null; this.hand.on = false; } if (this.cal) { this.cal.n = 0; this.cal.t = 0; this.cal.msg = 'none'; } return; }
    this.lost = 0; this.seen = true; this.pts = L.map((p) => ({ x: 1 - p.x, y: p.y, v: p.visibility ?? 1 }));
    this.readHand(this.pts, asp, dt);
    const P = this.pts, X = (i) => P[i].x * asp, hipsOk = Math.min(P[23].v, P[24].v) > 0.4;
    const sx = (X(11) + X(12)) / 2, sy = (P[11].y + P[12].y) / 2, sw = Math.hypot(X(11) - X(12), P[11].y - P[12].y);
    const hx = (X(23) + X(24)) / 2, hy = (P[23].y + P[24].y) / 2, T = hipsOk ? Math.max(0.05, hy - sy) : sw * 1.25;
    const cx = hipsOk ? sx * 0.65 + hx * 0.35 : sx;
    const s = this.sm || (this.sm = { cx, sy, T }); const k = 1 - Math.exp(-dt * 22); s.cx += (cx - s.cx) * k; s.sy += (sy - s.sy) * k; s.T += (T - s.T) * (1 - Math.exp(-dt * 4));

    if (this.cal) { // stand still in the middle for a moment
      const c = this.cal, mid = Math.abs(s.cx / asp - 0.5), head = P[0].y;
      c.msg = s.T > 0.42 || head < 0.02 ? 'close' : s.T < 0.1 ? 'far' : mid > 0.22 ? (s.cx / asp < 0.5 ? 'goright' : 'goleft') : !hipsOk ? 'hips' : 'ok';
      const still = c.n > 0 && Math.abs(s.cx - c.cx / c.n) < 0.06 && Math.abs(s.sy - c.sy / c.n) < 0.05;
      if (c.msg !== 'ok' || (c.n > 3 && !still)) { c.n = 0; c.t = 0; c.cx = c.sy = c.T = 0; }
      if (c.msg === 'ok') { c.n++; c.t += dt; c.cx += s.cx; c.sy += s.sy; c.T += s.T; }
      c.prog = clamp(c.t / 1.3, 0, 1);
      if (c.t >= 1.3) { this.base = { cx: c.cx / c.n, sy: c.sy / c.n, T: c.T / c.n }; this.cal = null; this.events.push({ t: 'ready' }); }
      return;
    }
    const B = this.base; if (!B) return;
    // left/right: a small step or a lean; hysteresis keeps the lane steady near the edges
    const d = this.d = (s.cx - B.cx) / B.T, inn = 0.42 / this.sens, out = 0.22 / this.sens; let lane = this.lane;
    if (lane === 0) { if (d > inn) lane = 1; else if (d < -inn) lane = -1; }
    else if (lane === 1) { if (d < out) lane = d < -inn ? -1 : 0; }
    else if (d > -out) lane = d > inn ? 1 : 0;
    if (lane !== this.lane) { this.lane = lane; this.events.push({ t: 'lane', lane }); }
    // up and down: the shoulders against where they stood
    const rise = this.rise = (B.sy - s.sy) / B.T, rv = (rise - this.prevRise) / dt; this.prevRise = rise; this.cool -= dt;
    if (this.cool <= 0 && rise > 0.2 / this.sens && rv > 0.9) { this.cool = 0.55; this.events.push({ t: 'jump' }); }
    const cr = this.crouch ? rise < -0.14 / this.sens : rise < -0.27 / this.sens; if (cr && !this.crouch) this.events.push({ t: 'duck' }); this.crouch = cr;
    // slow drift back to centre while standing still, so the middle lane stays where the player stands
    if (lane === 0 && Math.abs(d) < 0.18) B.cx += (s.cx - B.cx) * dt * 0.35;
    if (!cr && Math.abs(rise) < 0.08) { B.sy += (s.sy - B.sy) * dt * 0.25; B.T += (s.T - B.T) * dt * 0.2; }
  }

  // the raised hand as a pointer for the menus: 0..1 across the screen, measured against the shoulders so it works at any distance
  readHand(P, asp, dt) {
    const sx = (P[11].x + P[12].x) / 2 * asp, sy = (P[11].y + P[12].y) / 2, sw = Math.max(0.04, Math.hypot((P[11].x - P[12].x) * asp, P[11].y - P[12].y));
    let best = null;
    for (const [w, f] of [[15, 19], [16, 20]]) {
      if (P[w].v < 0.5) continue; const tip = P[f].v > 0.4, y = tip ? (P[w].y + P[f].y) / 2 : P[w].y, x = (tip ? (P[w].x + P[f].x) / 2 : P[w].x) * asp;
      if (y > sy + sw * 1.15) continue; // hanging by the side: not pointing
      if (!best || y < best.y) best = { x, y };
    }
    const h = this.hand; if (!best) { h.lost += dt; if (h.lost > 0.35) h.on = false; return; }
    const nx = clamp(0.5 + (best.x - sx) / (sw * 3.0), 0, 1), ny = clamp((best.y - (sy - sw * 1.25)) / (sw * 2.2), 0, 1);
    if (!h.on) { h.x = nx; h.y = ny; } else { const k = 1 - Math.exp(-dt * 16); h.x += (nx - h.x) * k; h.y += (ny - h.y) * k; }
    h.on = true; h.lost = 0;
  }

  // skeleton on a small canvas over the camera picture (already mirrored)
  draw(cv) {
    const g = cv.getContext('2d'), w = cv.width, h = cv.height; g.clearRect(0, 0, w, h); const P = this.pts; if (!P) return;
    const v = this.video, vw = v.videoWidth || 640, vh = v.videoHeight || 480, sc = Math.max(w / vw, h / vh), ox = (w - vw * sc) / 2, oy = (h - vh * sc) / 2;
    const at = (i) => [ox + P[i].x * vw * sc, oy + P[i].y * vh * sc];
    g.lineWidth = Math.max(2, w / 60); g.strokeStyle = '#ffd34d'; g.lineCap = 'round';
    for (const [a, b] of [[11, 12], [11, 13], [13, 15], [12, 14], [14, 16], [11, 23], [12, 24], [23, 24], [23, 25], [25, 27], [24, 26], [26, 28]]) {
      if (P[a].v < 0.4 || P[b].v < 0.4) continue; const p = at(a), q = at(b); g.beginPath(); g.moveTo(p[0], p[1]); g.lineTo(q[0], q[1]); g.stroke();
    }
    g.fillStyle = '#ff7a1a'; for (const i of [0, 11, 12, 23, 24]) { if (P[i].v < 0.4) continue; const p = at(i); g.beginPath(); g.arc(p[0], p[1], g.lineWidth * 1.4, 0, 7); g.fill(); }
  }
}
