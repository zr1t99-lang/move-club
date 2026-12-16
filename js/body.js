// Camera landmarks of one person -> steady, quick game signals. No three.js in here, so node can test it (dev/body-test.mjs).
// Units: picture positions are in picture heights (x already mirrored, so the player's right is +x);
//        arm vectors are in arm lengths, from the shoulder, x = own left, y = up, z = towards the camera.
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), hyp = Math.hypot, al = (fc, dt) => 1 / (1 + 1 / (6.2832 * fc * dt));

// One Euro filter for a point: very steady when slow, almost no lag when fast
export class Pt {
  constructor(min, beta, d = 1.5, floor = 0) { this.min = min; this.beta = beta; this.dc = d; this.fl = floor; this.v = null; this.d = null; this.s = 0; }
  f(p, dt, k = 1) {
    if (!this.v) { this.v = [...p]; this.d = p.map(() => 0); return this.v; } const a = al(this.dc, dt); let s = 0;
    for (let i = 0; i < p.length; i++) { this.d[i] += ((p[i] - this.v[i]) / dt - this.d[i]) * a; s += this.d[i] ** 2; } this.s = Math.sqrt(s); const c = al((this.min + this.beta * Math.max(0, this.s - this.fl)) * k, dt);
    for (let i = 0; i < p.length; i++) this.v[i] += (p[i] - this.v[i]) * c; return this.v;
  }
}
const dz = (v, d) => Math.sign(v) * Math.max(0, Math.abs(v) - d);
const THR = { punch: 1.8, swing: 3.1, bowl: 2.6 };
// speed as the slope through the last few camera frames: one noisy frame can not look like a hit
const slope = (H) => { const n = H.length, o = [0, 0, 0, 0]; if (n < 3) return o; let mt = 0; for (const h of H) mt += h.t / n; let d = 0; for (const h of H) d += (h.t - mt) ** 2; for (let j = 0; j < 4; j++) { let m = 0; for (const h of H) m += h.p[j] / n; for (const h of H) o[j] += (h.t - mt) * (h.p[j] - m); o[j] /= d || 1; } return o; };
// points the on-screen silhouette needs
export const GHOST = [0, 11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28];

export class Body {
  constructor() { this.gain = { punch: 1, swing: 1, bowl: 1 }; this.reset(); }
  reset() {
    this.base = this.home = null; this.n = null; this.g = {}; this.M = { x: 0, z: 0, y: 0, roll: 0, yaw: 0, hip: 0, bend: 0, hz: 0, hy: 0, hx: 0, leg: 0, f: [0.3, 0, 0, -0.3, 0, 0] }; this.Tq = 0; this.tilt = 0; this.ft = new Pt(0.7, 1.6, 1.2, 0.2); this.fp = new Pt(0.4, 1.4, 0.8, 0.3); this.fd = new Pt(1.1, 1.5, 1.5, 0.1); this.fg = new Pt(1.3, 2.4, 1.5, 0.1); this.T = this.sw = 0; this.rs = []; this.lean = this.crouch = this.block = this.rise = 0; this.up = null; this.U = 0.54; this.F = 0.46; this.age = 0; this.cool = { sw: 0, bowl: 0, jump: 0 }; this.dirHeld = null; this.dirT = 0; this.dirNext = null; this.blockT = 0; this.learning = null; this.px = 0.5; this.vis = 0; this.pit = 0;
    this.fs = new Pt(1.6, 5); this.fh = new Pt(1.2, 4); this.A = {}; for (const s of ['L', 'R']) this.A[s] = { xy: new Pt(1.2, 2.2, 1.5, 0.1), z: new Pt(0.6, 2.6, 0.9, 0.5), e: new Pt(1.1, 1.3), H: [], q: [0, -1, 0], r: [0, -1, 0], rv: [0, 0, 0], v: [0, 0, 0], el: [0, -0.5, -0.1], last: null, bad: 0, armed: true, peak: 0, ext: 1, cool: 0, low: 9, vis: 0, sp: 0, mu: 0.4, mf: 0.4 };
  }
  calibrate() { this.base = this.home = null; }
  learn(kind) { if (kind) this.gain[kind] = 1; this.learning = kind ? { kind, t: -1, peak: 0 } : null; }
  // n: picture landmarks 0..1 (x mirrored), w: world landmarks in metres, asp: picture width / height
  update(n, w, dt, slot, asp = 4 / 3) {
    dt = clamp(dt, 0.008, 0.12); this.n = n; this.asp = asp; this.age += dt; const X = (i) => n[i].x * asp, V = (i) => n[i].v ?? 1;
    for (const i of GHOST) (this.g[i] = this.g[i] || new Pt(1.2, 14, 1.5, 0.03)).f([X(i), n[i].y], dt, V(i) < 0.4 ? 0.35 : 1);
    const S = this.fs.f([(X(11) + X(12)) / 2, (n[11].y + n[12].y) / 2], dt), H = this.fh.f([(X(23) + X(24)) / 2, (n[23].y + n[24].y) / 2], dt), th = Math.max(0.04, hyp(S[0] - H[0], S[1] - H[1])); this.T = this.T ? this.T + (th - this.T) * al(0.35, dt) : th; const sw = hyp(X(11) - X(12), n[11].y - n[12].y); this.sw = this.sw ? this.sw + (sw - this.sw) * al(0.5, dt) : sw; this.px = S[0] / asp; this.vis = Math.min(V(11), V(12)); this.hipY = H[1]; this.hipV = (V(23) + V(24)) / 2; this.headY = this.g[0].v[1];
    this.aim(dt, X);
    // how the camera is tilted: a standing back points straight up
    const ux = [(w[11].x + w[12].x - w[23].x - w[24].x) / 2, -(w[11].y + w[12].y - w[23].y - w[24].y) / 2, -(w[11].z + w[12].z - w[23].z - w[24].z) / 2], pit = Math.atan2(ux[2], Math.max(0.05, ux[1])), ang = Math.atan2(S[0] - H[0], H[1] - S[1]);
    if (!this.base) this.base = { x: S[0], y: S[1], th: this.T, sw: this.sw, a: ang, p: pit, n: 0 }; const B = this.base; if (B.n < 24) { B.n++; const k = 1 / B.n; B.x += (S[0] - B.x) * k; B.y += (S[1] - B.y) * k; B.th += (th - B.th) * k; B.sw += (sw - B.sw) * k; B.a += (clamp(ang, -0.15, 0.15) - B.a) * k; B.p += (clamp(pit, -0.5, 0.5) - B.p) * k; }
    // lean, crouch, jump
    const la = (ang - B.a) / 0.25, lx = (S[0] - B.x) / (B.th * 0.8), L = la + lx, za = this.T / B.th, zb = this.sw / B.sw, zoom = za < 1 && zb < 1 ? Math.max(za, zb) : za > 1 && zb > 1 ? Math.min(za, zb) : 1, rs = (S[1] - 0.5 - (B.y - 0.5) * zoom) / (B.th * zoom); // walking back or forth is not a crouch: then the back and the shoulders change size together
    this.tilt = clamp(dz(la, 0.12), -1, 1); this.lean = clamp(Math.sign(L) * Math.max(0, Math.abs(L) - 0.1) / 0.9, -1, 1); this.crouch = clamp((rs - 0.1) / 0.28); if (Math.abs(la) < 0.3) B.x += (S[0] - B.x) * dt * (Math.abs(L) < 0.3 ? 0.5 : 0.12); if (this.crouch < 0.1) { B.y += (S[1] - B.y) * dt * 0.25; B.th += (this.T - B.th) * dt * 0.25; B.sw += (this.sw - B.sw) * dt * 0.25; }
    const rise = -rs, rv = (rise - this.rise) / dt; this.rise = rise; for (const k in this.cool) this.cool[k] -= dt; this.rs.push([this.age, rise]); while (this.age - this.rs[0][0] > 0.28) this.rs.shift(); if (this.cool.jump <= 0 && rise > 0.15 && rv > 0.7 && rise - Math.min(...this.rs.map((x) => x[1])) > 0.17 && B.n > 20) { this.cool.jump = 0.9; slot.push({ t: 'jump' }); }

    this.moves(dt, X, V, w, H, zoom, ang, pit);
    // arms: left/right and up/down come from the picture. Depth too: an arm part that looks shorter than it is points at the camera
    // (or away from it: the 3D guess only decides which). The 3D guess alone hardly moves in a straight punch, see dev/camtest.js record/replay
    const cp = Math.cos(B.p), sp = Math.sin(B.p), Sc = B.th * zoom, part = (p, q, len) => { const x = -(X(q) - X(p)) / Sc, y = -(n[q].y - n[p].y) / Sc, zw = (w[p].z - w[q].z) * cp + (w[q].y - w[p].y) * sp, f = hyp(x, y); return [x, y, Math.sqrt(Math.max(0, len * len - f * f)) * clamp(zw / 0.05 + 0.6, -1, 1), f, zw * 1.9]; };
    for (const s of ['L', 'R']) {
      const a = this.A[s], i = s === 'L' ? 11 : 12, u = part(i, i + 2, this.U), o = part(i + 2, i + 4, this.F), K = this.U + this.F, hx = (u[0] + o[0]) / K, hy = (u[1] + o[1]) / K, fade = Math.sqrt(Math.max(0, 1 - (hyp(hx, hy) / 0.97) ** 2)), gz = (u[2] + o[2]) / K;
      // both clues are wrong in opposite ways when the arm is bent, so the arm on screen uses their middle; punches use the picture only
      const e = [u[0] / K, u[1] / K, u[2] / K * 0.5 + u[4] * (0.3 + 0.7 * fade) * 0.5], h = [hx, hy, Math.min(gz, Math.sqrt(Math.max(0, 1 - hx * hx - hy * hy))) * 0.5 + (u[4] + o[4]) * fade * 0.5];
      if (Math.min(V(i), V(i + 2), V(i + 4)) > 0.7) { a.mu += (u[3] - a.mu) * al(1.2, dt); a.mf += (o[3] - a.mf) * al(1.2, dt); if (a.mu > this.U) this.U = Math.min(0.78, this.U + (a.mu - this.U) * 0.15); if (a.mf > this.F) this.F = Math.min(0.7, this.F + (a.mf - this.F) * 0.15); } let r = h;
      a.vis += (V(i + 4) - a.vis) * 0.4; const jump = a.last ? hyp(r[0] - a.last[0], r[1] - a.last[1], r[2] - a.last[2]) : 0; if (a.last && jump > (V(i + 4) < 0.5 ? 0.45 : 0.95) && a.bad < 2) { a.bad++; r = a.last; } else { a.bad = 0; a.last = r; }
      const slow = V(i + 4) < 0.35 ? 0.25 : 1, p = a.xy.f([r[0], r[1]], dt, slow), z = a.z.f([r[2]], dt, slow * (1 + a.xy.s * 0.25)); a.r = [p[0], p[1], z[0]]; a.rv = [a.xy.d[0], a.xy.d[1], a.z.d[0]]; a.el = a.e.f(e, dt, slow);
      // the last few frames find punches and swings
      a.H.push({ t: this.age, p: [...r, r === a.last ? gz : a.gz ?? gz] }); a.gz = gz; while (a.H.length > 3 && this.age - a.H[0].t > 0.145) a.H.shift(); const m = a.H.length, q = a.q = a.H[m - 1].p.map((v, j) => (v + (m > 1 ? a.H[m - 2].p[j] : v)) / 2), v = a.v = slope(a.H), ext = hyp(q[0], q[1], q[3]), ps = slow === 1 ? hyp(v[0], v[1], v[3]) : 0; a.ext += (hyp(q[0], q[1], q[2]) - a.ext) * 0.7; a.sp = slow === 1 ? hyp(v[0], v[1], v[2]) : 0; a.cool -= dt; a.low = q[1] < -0.62 && Math.abs(q[0]) < 0.6 ? 0 : a.low + dt;
      a.X = a.X || []; a.X.push([this.age, ext]); while (this.age - a.X[0][0] > 0.3) a.X.shift(); const grow = ext - Math.min(...a.X.map((x) => x[1])); a.peak = Math.max(ext, a.peak - dt * 0.35); if (!a.armed && (ext < 0.72 || ext < a.peak - 0.2)) a.armed = true; const tp = THR.punch * this.gain.punch, up = ext > 0.6 && q[3] > 0.45 * ext && q[1] > -0.45 * ext;
      if (a.armed && a.cool <= 0 && up && grow > 0.2 && ps > tp && v[3] > tp * 0.8 && v[1] > -0.7 * ps && v[1] < 0.75 * ps) { a.cool = 0.22; a.armed = false; a.peak = ext; slot.push({ t: 'punch', side: s, power: clamp(ps / (tp * 2.2), 0.45, 1), cam: 1 }); this.fired('punch'); }
    }
    this.swing(slot); this.throwing(slot); if (this.learning?.t >= 0) { const l = this.learning; l.t += dt; l.peak = Math.max(l.peak, this.A.L.sp, this.A.R.sp); if (l.t > 0.22) { this.gain[l.kind] = clamp(l.peak * 0.4 / THR[l.kind], 0.7, 1.1); this.learning = null; } }

    // both fists up by the face; the normal boxing stance stays below this
    const l = this.A.L.r, r = this.A.R.r, hi = l[1] > 0.19 && r[1] > 0.19 && this.A.L.ext < 0.86 && this.A.R.ext < 0.86 && l[0] < 0.35 && r[0] > -0.35; this.blockT = hi ? this.blockT + dt : 0; this.block += ((this.blockT > 0.05 ? 1 : 0) - this.block) * al(4, dt); this.shapes(slot, dt);
  }
  // the whole body, for a character that only does what its player does. Lengths in arm lengths, angles like the ones in anim.js
  // x, z: steps to the own right / towards the camera, counted from where the game began; y: hop (+) or squat (-); f: both feet, seen from the hips
  moves(dt, X, V, w, H, zoom, ang, pit) {
    const n = this.n, B = this.base, M = this.M, c = this.asp / 2, Sc = B.th * zoom, th = this.Tq = this.Tq ? this.Tq + (hyp(this.fs.v[0] - H[0], this.fs.v[1] - H[1]) - this.Tq) * al(0.9, dt) : this.T, turn = (a, b) => Math.atan2(w[a].z - w[b].z, w[a].x - w[b].x), ys = turn(11, 12), yh = turn(23, 24), ear = n[7] && n[8], eh = ear ? (X(8) - X(7)) / 2 : 0, hp = ear ? (n[0].y - (n[7].y + n[8].y) / 2) / Sc : 0;
    if (B.n < 24 || B.hy === undefined) { const k = B.hy === undefined ? 1 : 1 / B.n; B.hy = (B.hy ?? 0) + (H[1] - (B.hy ?? 0)) * k; B.yw = (B.yw ?? 0) + (clamp(ys, -0.4, 0.4) - (B.yw ?? 0)) * k; B.hp = (B.hp ?? 0) + (hp - (B.hp ?? 0)) * k; }
    const h = this.home || (this.home = { x: H[0], T: th, sw: this.sw, n: 0 }); if (h.n < 24) { const k = 1 / ++h.n; h.x += (H[0] - h.x) * k; h.T += (th - h.T) * k; h.sw += (this.sw - h.sw) * k; }
    const za = th / h.T, zb = this.sw / h.sw, z = za < 1 && zb < 1 ? Math.max(za, zb) : za > 1 && zb > 1 ? Math.min(za, zb) : 1, gx = (H[0] - c) / (h.T * z) - (h.x - c) / h.T, gz = (0.95 / h.T) * (1 - 1 / z); M.x += dz(gx - M.x, 0.03); M.z += dz(gz - M.z, 0.1) * al(3, dt); // a short leash: standing still stands still
    const hy = -(H[1] - 0.5 - (B.hy - 0.5) * zoom) / Sc; if (this.crouch < 0.1 && Math.abs(hy) < 0.12) B.hy += (H[1] - B.hy) * dt * 0.3; M.y = hy > 0 ? Math.max(0, Math.min(hy, this.rise) - 0.06) : Math.min(0, hy + 0.05); M.roll = clamp(dz(ang - B.a, 0.025), -0.9, 0.9);
    const t = this.ft.f([clamp(ys - B.yw, -1.3, 1.3), clamp(pit - B.p, -0.5, 1.2)], dt), hh = this.fp.f([clamp((ys + yh) / 2 - B.yw, -1.3, 1.3)], dt); M.yaw = dz(t[0], 0.07); M.hip = dz(hh[0], 0.1); M.bend = dz(t[1], 0.12);
    if (ear && Math.min(V(7), V(8)) > 0.5) { const d = this.fd.f([clamp(Math.atan2(n[8].y - n[7].y, Math.max(0.02, X(8) - X(7))), -0.7, 0.7), clamp(-Math.atan2((X(0) - (X(7) + X(8)) / 2) * 0.62, Math.max(0.01, eh)), -1.1, 1.1), clamp((hp - B.hp) * 2.6, -0.5, 0.6)], dt); M.hz = d[0]; M.hy = d[1]; M.hx = dz(d[2], 0.06); }
    const see = Math.min(V(27), V(28)) > 0.5; M.leg += ((see ? 1 : 0) - M.leg) * al(0.8, dt); if (!see) return; const gy = Math.max(n[27].y, n[28].y), wy = Math.max(w[27].y, w[28].y), mz = (w[27].z + w[28].z) / 2, foot = (i) => [clamp(-(X(i) - H[0]) / Sc, -1.3, 1.3), clamp(Math.min((gy - n[i].y) / Sc, (wy - w[i].y) * 1.9) - 0.07, 0, 1.4), clamp(-(w[i].z - mz) * 1.1, -0.6, 0.6)]; M.f = this.fg.f([...foot(27), ...foot(28)], dt); // a foot is only up when the picture and the 3D guess agree
  }
  fired(kind) { if (this.learning?.kind === kind && this.learning.t < 0) this.learning.t = 0; }
  // a racket swing is the stroke itself, not the wind-up before it
  swing(slot) {
    const t0 = THR.swing * this.gain.swing; let best = null; for (const s of ['L', 'R']) { const a = this.A[s], sg = s === 'L' ? 1 : -1, v = a.v, q = a.q, out = q[0] * sg, vo = v[0] * sg; if (a.sp < t0 || a.vis < 0.4) continue; const fore = out > 0.1 && vo < -t0 * 0.5, back = out < 0.12 && vo > t0 * 0.6 && v[2] > -0.35 * a.sp, over = q[1] > 0.3 && v[1] < -t0 * 0.5, push = v[2] > t0 * 0.55 && v[1] > -0.5 * a.sp; if ((fore || back || over || push) && (!best || a.sp > best.sp)) best = { s, sp: a.sp, v, kind: over ? 'over' : back && !fore ? 'back' : 'fore' }; }
    if (this.A.L.sp < t0 * 0.6 && this.A.R.sp < t0 * 0.6) this.swOk = true; if (!best || this.cool.sw > 0 || this.swOk === false) return; this.cool.sw = 0.8; this.swOk = false; slot.push({ t: 'swing', side: best.s, kind: best.kind, power: clamp(best.sp / (t0 * 2.3), 0.4, 1), dir: clamp(-best.v[0] / 5, -1, 1), up: best.v[1], cam: 1 }); this.fired('swing');
  }
  // underarm throw: the arm hangs, then comes up in front of the body (higher than the swing back ever gets). One arm only, so lifting both hands is no throw
  throwing(slot) {
    const t0 = THR.bowl * this.gain.bowl; if (this.cool.bowl > 0) return; for (const s of ['L', 'R']) { const a = this.A[s], v = a.v, q = a.q, b = this.A[s === 'L' ? 'R' : 'L']; if (a.sp > t0 && b.sp < a.sp * 0.55 && a.low < 0.45 && a.ext > 0.82 && q[2] > 0.2 && v[1] > t0 * 0.3 && v[2] > -0.5 && q[1] > -0.68 && q[1] < 0.25 && Math.abs(q[0]) < 0.6) { this.cool.bowl = 1; slot.push({ t: 'bowl', side: s, power: clamp(a.sp / (t0 * 3.3), 0.3, 1), dir: clamp(-v[0] / 3.5, -1, 1), cam: 1 }); this.fired('bowl'); return; } }
  }
  // held shapes for the dance cards: L left arm out, R right arm out, U both up, S star, D down
  shapes(slot, dt) {
    const f = (s) => { const r = this.A[s].r, o = r[0] * (s === 'L' ? 1 : -1), m = hyp(r[0], r[1]), k = this.dirHeld ? 0.08 : 0; return { up: r[1] > 0.5 - k && o < 0.5 + k, out: m > 0.55 - k && o > 0.4 - k && r[1] > -0.28 - k, star: r[1] > 0.05 && o > 0.42 - k && m > 0.6 - k }; }, l = f('L'), r = f('R');
    const d = this.crouch > (this.dirHeld === 'D' ? 0.35 : 0.55) ? 'D' : l.up && r.up ? 'U' : l.star && r.star ? 'S' : l.out && !r.out && !r.up ? 'L' : r.out && !l.out && !l.up ? 'R' : null;
    if (d !== this.dirNext) { this.dirNext = d; this.dirT = 0; } else this.dirT += dt; if (d !== this.dirHeld && this.dirT >= (d ? 0.03 : 0.1)) { this.dirHeld = d; if (d) slot.push({ t: 'dir', d, cam: 1 }); }
  }
  // ---- is the player standing well? tx: where they should be across the picture; loose: during play only real problems count
  place(tx = 0.5, loose = false, wide = 0) {
    const k = loose ? 1 : 0; if (!this.n || this.vis < 0.5) return 'none'; if (this.T > 0.4 + k * 0.1 || this.hipY > 0.97 + k * 0.1 || (this.hipV < 0.35 && !loose) || this.headY < (loose ? -0.02 : 0.05)) return 'close'; if (this.T < 0.135 - k * 0.03) return 'far'; const d = this.px - tx, m = 0.16 + k * 0.1 + wide; return d < -m ? 'right' : d > m ? 'left' : 'ok';
  }
  // ---- menu pointer: the raised hand moves inside a box in front of its own shoulder. One filter only, on the raw wrist.
  aim(dt, X) {
    const P = this.P || (this.P = { s: null, t: 0, f: new Pt(0.5, 7, 0.8, 0.17), v: null, oth: 0, on: 0 }), n = this.n, S = this.fs.v, half = this.T * 0.36, rel = (s) => { const i = s === 'L' ? 15 : 16; return [(X(i) - S[0] + (s === 'L' ? half : -half)) / this.T, (n[i].y - S[1]) / this.T]; };
    const L = rel('L'), R = rel('R'), cur = P.s === 'L' ? L : R, oth = P.s === 'L' ? R : L;
    if (P.s) { P.t = cur[1] > 0.78 ? P.t + dt : 0; P.oth = oth[1] < 0.1 && cur[1] > 0.5 ? P.oth + dt : 0; if (P.t > 0.25 || P.oth > 0.2) { P.s = null; P.f.v = P.v = null; } } if (!P.s) { const s = R[1] < L[1] ? 'R' : 'L', r = s === 'R' ? R : L; P.on = r[1] < 0.35 ? P.on + dt : 0; if (P.on < 0.12) return; P.s = s; P.t = P.oth = P.on = 0; }
    if ((n[P.s === 'L' ? 15 : 16].v ?? 1) < 0.3) return; const c = P.s === 'L' ? L : R, sg = P.s === 'R' ? 1 : -1; P.f.f([(c[0] - sg * 0.15) / 1.35, (c[1] + 0.22) / 1.0], dt);
    const o = P.v || (P.v = [...P.f.v]), dx = P.f.v[0] - o[0], dy = P.f.v[1] - o[1], d = hyp(dx * 1.6, dy), k = d > 0.02 ? 1 - 0.02 / d : 0; o[0] += dx * k; o[1] += dy * k; // a short leash: nothing moves until the hand really does
  }
  hand() { return this.P?.s && this.P.v ? this.P : null; } // v: -0.5..0.5 across the screen
}
