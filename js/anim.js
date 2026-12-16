// Body language: every function writes a full target pose; Actor blends toward it.
// Pose space: character faces +z, own left is +x. rot.x + = forward, rot.y + = turns to own left, rot.z + = tilts to own right.
import * as THREE from 'three';
import { Avatar, makePose, copyPose, mixPose } from './avatar.js';

const Q = new THREE.Quaternion(), Q1 = new THREE.Quaternion();

const REST = makePose(), V = new THREE.Vector3(), U = new THREE.Vector3(), X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0);
const S = Math.sin, C = Math.cos, clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const ease = (t) => { t = clamp(t); return t * t * (3 - 2 * t); };
export const outCubic = (t) => 1 - (1 - clamp(t)) ** 3;

// place a hand with a vector given in the character's own frame (not turned with the chest)
export function reach(p, side, x, y, z, k = 1) {
  const yaw = p.hipR.y + p.spineR.y + p.chestR.y, pit = p.hipR.x + p.spineR.x + p.chestR.x;
  V.set(x, y, z).applyAxisAngle(Y, -yaw).applyAxisAngle(X, -pit * 0.8); p['hand' + side].lerp(V, k);
}
const face = (p, k = 1) => { p.neckR.y -= (p.hipR.y + p.spineR.y + p.chestR.y) * 0.5 * k; p.headR.y -= (p.hipR.y + p.spineR.y + p.chestR.y) * 0.5 * k; p.neckR.x -= (p.hipR.x + p.spineR.x + p.chestR.x) * 0.45 * k; };
const squat = (p, d) => { p.hip.y -= d; p.hip.z -= d * 0.35; p.spineR.x += d * 1.5; };

export const Pose = {
  idle(p, t, o = {}) {
    copyPose(p, REST); const b = S(t * 1.9), w = S(t * 0.8);
    p.hip.set(w * 0.012, -0.012 - b * 0.003, 0); p.hipR.z = w * 0.02; p.chestR.x = 0.02 + b * 0.014; p.spineR.z = -w * 0.02; p.headR.z = S(t * 0.6 + 1) * 0.035; p.headR.y = S(t * 0.43) * 0.1;
    p.handL.set(0.105, -0.385 + b * 0.004, 0.06 + w * 0.01); p.handR.set(-0.105, -0.385 + b * 0.004, 0.06 - w * 0.01); p.footL.x = 0.135; p.footR.x = -0.135;
    if (o.lean) { p.spineR.z += o.lean * 0.16; p.hip.x -= o.lean * 0.03; } return p;
  },
  wave(p, t) { Pose.idle(p, t); p.handR.set(-0.2, 0.24 + S(t * 9) * 0.02, 0.1); p.handR.x += S(t * 9) * 0.09; p.poleR.set(-0.8, -0.6, -0.2); p.chestR.z = 0.05; p.headR.z = 0.09; return p; },
  proud(p, t) { Pose.idle(p, t); p.handL.set(0.085, -0.265, 0.02); p.handR.set(-0.085, -0.265, 0.02); p.poleL.set(1, 0.1, -0.35); p.poleR.set(-1, 0.1, -0.35); p.chestR.x = -0.07; p.headR.x = -0.03; p.footL.x = 0.17; p.footR.x = -0.17; return p; },
  cheer(p, t) {
    copyPose(p, REST); const k = t * 2.6, j = Math.abs(S(k * Math.PI / 2)), h = j * 0.24, l = 1 - j; p.hip.set(0, h - l * 0.09, 0); p.spineR.x = l * 0.16; p.footL.set(0.15, Math.max(0, h - 0.02), 0); p.footR.set(-0.15, Math.max(0, h - 0.02), 0); p.pitchL = p.pitchR = j * 0.5;
    p.handL.set(0.16 + l * 0.06, 0.37 - l * 0.26, 0.04); p.handR.set(-0.16 - l * 0.06, 0.37 - l * 0.26, 0.04); p.poleL.set(1, -0.2, -0.3); p.poleR.set(-1, -0.2, -0.3); p.headR.x = -0.12 * j; return p;
  },
  fist(p, t) { Pose.idle(p, t); const j = Math.abs(S(t * 5)); squat(p, 0.05 * (1 - j)); p.handR.set(-0.12, 0.16 + j * 0.12, 0.16); p.poleR.set(-1, -0.4, -0.1); p.handL.set(0.1, -0.22, 0.14); p.chestR.z = 0.08; p.headR.x = -0.08; return p; },
  clap(p, t) { Pose.idle(p, t); const o = 0.05 + Math.abs(S(t * 8)) * 0.1; reach(p, 'L', -0.11 + o, 0.02, 0.3); reach(p, 'R', 0.11 - o, 0.02, 0.3); p.hip.y -= Math.abs(S(t * 4)) * 0.02; return p; },
  sad(p, t) { Pose.idle(p, t); p.spineR.x = 0.2; p.chestR.x = 0.14; p.headR.x = 0.34; p.handL.set(0.04, -0.39, 0.09); p.handR.set(-0.04, -0.39, 0.09); p.headR.y = S(t * 1.4) * 0.16; return p; },

  // ---------------------------------------------------------------- boxing. s: {t, lean, crouch, block, hits:[{side,kind,q}], hurt, hurtX, win, super}
  box(p, s) {
    copyPose(p, REST); const t = s.t, q0 = 1 - (s.still || 0), bob = S(t * 5.2) * q0, b2 = C(t * 2.6) * q0, L = s.lean || 0, cr = s.crouch || 0, bl = s.block || 0;
    p.hipR.y = -0.38; p.footL.set(0.135, Math.max(0, bob) * 0.012, 0.17); p.footR.set(-0.155, Math.max(0, -bob) * 0.012, -0.17); p.yawL = 0.1; p.yawR = -0.8; p.pitchR = 0.16;
    p.hip.set(b2 * 0.012 - L * 0.11, -0.058 + bob * 0.012, 0); p.spineR.x = 0.1; p.chestR.x = 0.07; p.spineR.z = L * 0.34; p.chestR.z = L * 0.16; p.headR.z = -L * 0.12; squat(p, cr * 0.27);
    reach(p, 'L', -0.055, 0.035 + bob * 0.008, 0.275); reach(p, 'R', 0.075, 0.03 - bob * 0.008, 0.215); p.poleL.set(0.5, -1, -0.35); p.poleR.set(-0.5, -1, -0.35);
    if (bl) { reach(p, 'L', -0.045, 0.16, 0.185, bl); reach(p, 'R', 0.055, 0.16, 0.18, bl); p.spineR.x += 0.1 * bl; p.headR.x += 0.12 * bl; p.hip.y -= 0.03 * bl; }
    for (const h of s.hits || []) {
      const q = h.q, sg = h.side === 'L' ? 1 : -1, low = h.low ? 1 : 0, w = h.wind || 0;
      if (w) { p.chestR.y += sg * 0.45 * w; p.hip.z -= 0.05 * w; reach(p, h.side, -sg * -0.06, -0.02, -0.04, w * 0.85); }
      if (q > 0) {
        p.chestR.y -= sg * (h.side === 'L' ? 0.28 : 0.78) * q; p.hipR.y -= sg * (h.side === 'L' ? 0.08 : 0.3) * q; p.hip.z += 0.11 * q; p.spineR.x += 0.1 * q; const other = h.side === 'L' ? 'R' : 'L';
        const ty = low ? -0.2 : 0.075;
        if (h.kind === 'hook') reach(p, h.side, -sg * 0.17 * q, ty + 0.03, 0.335, q); else if (h.kind === 'upper') reach(p, h.side, -sg * 0.1, -0.1 + 0.34 * q, 0.33, q); else reach(p, h.side, -sg * 0.1, ty, 0.43, q);
        reach(p, other, sg * 0.07, 0.07, 0.2, q * 0.7); if (h.side === 'R') { p.yawR = -0.8 + 0.5 * q; p.pitchR = 0.16 + 0.4 * q; }
      }
    }
    if (s.hurt > 0) { const k = s.hurt; p.headR.x -= 0.5 * k; p.headR.y += (s.hurtX || 0) * 0.6 * k; p.chestR.x -= 0.24 * k; p.hip.z -= 0.09 * k; p.chestR.z -= (s.hurtX || 0) * 0.16 * k; }
    face(p, 0.9); return p;
  },
  down(p, t) { copyPose(p, REST); p.handL.set(0.3, -0.2, -0.05); p.handR.set(-0.31, -0.16, -0.05); p.poleL.set(0, -1, 0); p.poleR.set(0, -1, 0); p.footL.set(0.2, 0.03, 0.03); p.footR.set(-0.22, 0, 0); p.yawL = 0.6; p.yawR = -0.6; p.headR.y = 0.3 + S(t * 3) * 0.03; return p; },

  // ---------------------------------------------------------------- tennis. s: {t, run:-1..1, runZ, phase, ready, sw:{q:-1..1, side, power}, toss}
  tennis(p, s) {
    copyPose(p, REST); const t = s.t, r = Math.min(1, Math.hypot(s.run || 0, s.runZ || 0)), dx = s.run || 0, f = s.phase || 0, b = S(t * 6) * 0.5 + 0.5;
    p.footL.set(0.19, 0, 0.05); p.footR.set(-0.19, 0, -0.02); p.hip.set(0, -0.1 + b * 0.015, -0.02); p.spineR.x = 0.22; p.chestR.x = 0.06; p.yawL = 0.3; p.yawR = -0.3; p.pitchL = p.pitchR = 0.1 * b;
    reach(p, 'R', 0.03, -0.17, 0.25); reach(p, 'L', -0.02, -0.16, 0.26); p.poleR.set(-1, -0.6, -0.5); p.poleL.set(1, -0.6, -0.5);
    if (r > 0.04) {
      const st = 0.2 * r, a = S(f), c = C(f), lx = -dx * st, lz = (s.runZ || 0) * st; p.footL.set(0.12 + a * lx, Math.max(0, c) * 0.13 * r, 0.02 + a * lz + 0.02); p.footR.set(-0.12 - a * lx, Math.max(0, -c) * 0.13 * r, -a * lz); p.pitchL = Math.max(0, -a) * 0.5 * r; p.pitchR = Math.max(0, a) * 0.5 * r;
      p.hip.y = -0.07 + Math.abs(c) * 0.03; p.hipR.y = -dx * 0.75 * r; p.spineR.y = dx * 0.3 * r; p.spineR.z = dx * 0.12 * r; p.hipR.z = dx * 0.06; const sw = p.yawL; p.yawL = sw - dx * 0.8 * r; p.yawR = -sw - dx * 0.8 * r; reach(p, 'L', 0.1 + a * 0.05, -0.2, 0.2 - a * 0.12, r);
    }
    if (s.toss > 0) { const k = s.toss; p.hipR.y = -0.7 * k; p.hip.y = -0.04; reach(p, 'L', 0.02, 0.4 * ease(k * 1.4) - 0.1, 0.16, k); reach(p, 'R', -0.2, 0.05 + 0.1 * k, -0.2, k); p.headR.x = -0.4 * k; p.chestR.x -= 0.16 * k; p.poleR.set(-1, 0.3, -0.6); }
    const w = s.sw;
    if (w) { // q -1 back .. 0 contact .. 1 follow through
      const q = clamp(w.q, -1, 1.2), back = clamp(-q), fol = clamp(q), k = w.k === undefined ? 1 : w.k, sd = w.side; // side 1 = forehand (own right), -1 = backhand, 2 = smash
      if (sd === 2) { p.hipR.y = -0.6 * back + 0.3 * fol; p.chestR.y = -0.4 * back + 0.35 * fol; p.chestR.x = -0.2 * back + 0.45 * fol; reach(p, 'R', -0.12 + 0.2 * fol, 0.12 * back + (1 - back) * 0.4 - fol * 0.55, -0.22 * back + (1 - back) * 0.14 + fol * 0.1, k); reach(p, 'L', 0.1, 0.25 * back - 0.15, 0.2, k); p.poleR.set(-1, 0.2, -0.5); p.hip.y = 0.02; }
      else if (sd > 0) { p.hipR.y = -0.75 * back + 0.35 * fol; p.spineR.y = -0.25 * back + 0.2 * fol; p.chestR.y = -0.45 * back + 0.5 * fol; reach(p, 'R', -0.3 * (1 - fol) + 0.2 * fol - 0.06 * back, -0.12 + 0.3 * fol - 0.02 * back, -0.24 * back + 0.27 * (1 - back), k); reach(p, 'L', 0.16 - 0.1 * back, -0.05, 0.24 * back - 0.02 * fol, k); p.poleR.set(-0.7, -0.9, -0.4); p.twistR = -0.35; }
      else { p.hipR.y = 0.75 * back - 0.3 * fol; p.spineR.y = 0.3 * back - 0.2 * fol; p.chestR.y = 0.5 * back - 0.4 * fol; reach(p, 'R', 0.32 * back + 0.06 * (1 - back) * (1 - fol) - 0.32 * fol, -0.14 + 0.28 * fol, 0.1 * back + 0.36 * (1 - back) - 0.14 * fol, k); reach(p, 'L', 0.02 + 0.1 * back + 0.14 * fol, -0.14, 0.12 * back + 0.3 * (1 - back) - 0.3 * fol, k); p.poleR.set(-0.6, -0.8, -0.1); }
      p.footL.z += (sd > 0 ? 0.14 : 0) * k; p.footR.z += (sd < 0 ? 0.14 : -0.04) * k;
    }
    face(p); return p;
  },

  // ---------------------------------------------------------------- bowling. s: {t, hold, q: 0..1 approach + swing, done}
  bowl(p, s) {
    copyPose(p, REST); const t = s.t, b = S(t * 1.8);
    if (s.q <= 0) { Pose.idle(p, t); p.spineR.x = 0.1; reach(p, 'R', 0.09, -0.12 + b * 0.004, 0.25); reach(p, 'L', -0.09, -0.16 + b * 0.004, 0.25); p.poleR.set(-0.6, -1, -0.3); p.poleL.set(0.6, -1, -0.3); p.hip.y -= 0.02; face(p); return p; }
    const q = s.q, step = clamp(q / 0.72), f = step * Math.PI * 3, a = S(f), sl = ease((q - 0.62) / 0.2), sw = q < 0.45 ? -ease(q / 0.45) : -1 + 2 * ease((q - 0.45) / 0.33), fol = ease((q - 0.78) / 0.2);
    p.footL.set(0.1, Math.max(0, C(f)) * 0.07 * (1 - sl), a * 0.2 * (1 - sl) + 0.26 * sl); p.footR.set(-0.1 + 0.2 * sl, Math.max(0, -C(f)) * 0.07 * (1 - sl) + 0.015 * sl, -a * 0.2 * (1 - sl) - 0.36 * sl); p.pitchR = 0.5 * sl; p.yawR = -0.5 * sl;
    p.hip.set(0, -0.05 - 0.2 * sl, 0.02 * sl); p.spineR.x = 0.16 + 0.42 * sl; p.chestR.x = 0.08; p.hipR.y = -0.18 * Math.max(0, -sw); p.chestR.y = -0.25 * Math.max(0, -sw) + 0.25 * fol;
    const an = sw * 1.25 + fol * 0.75; reach(p, 'R', -0.06 + 0.06 * fol, -C(an) * 0.41, S(an) * 0.41); p.poleR.set(-0.4, 0, -1); reach(p, 'L', 0.3 * ease(q * 2), -0.16, 0.02 + 0.2 * (1 - ease(q * 2)), 1); face(p, 1); return p;
  },

  // ---------------------------------------------------------------- dance. beat = phase in beats, card = 0 left 1 up 2 right 3 down 4 star, k = how deep in the pose
  dance(p, beat, card = -1, k = 0, v = 0) {
    copyPose(p, REST); const f = beat * Math.PI, d = Math.abs(C(f)), s = S(f), h = S(f / 2), m = Math.floor(beat / 8 + v) % 3;
    p.footL.set(0.17, 0, 0.03); p.footR.set(-0.17, 0, 0); p.yawL = 0.35; p.yawR = -0.35; p.hip.set(h * 0.055, -0.03 - d * 0.05, 0); p.hipR.z = h * 0.12; p.spineR.z = -h * 0.1; p.chestR.x = 0.05 + d * 0.06; p.headR.z = h * 0.08; p.headR.x = -0.05 + d * 0.09; p.poleL.set(1, -0.5, -0.3); p.poleR.set(-1, -0.5, -0.3); p.pitchL = Math.max(0, -h) * 0.35; p.pitchR = Math.max(0, h) * 0.35;
    if (m === 0) { reach(p, 'L', 0.12, -0.16 + s * 0.06, 0.2 + h * 0.06); reach(p, 'R', -0.12, -0.16 - s * 0.06, 0.2 - h * 0.06); }
    else if (m === 1) { reach(p, 'L', 0.16, 0.1 + h * 0.12, 0.18); reach(p, 'R', -0.16, 0.1 - h * 0.12, 0.18); }
    else { p.chestR.y = h * 0.4; reach(p, 'L', 0.05 + h * 0.1, 0.02 + s * 0.05, 0.28); reach(p, 'R', -0.05 + h * 0.1, 0.02 - s * 0.05, 0.28); }
    if (card >= 0 && k > 0) mixPose(p, Pose.shape(card, k), Math.min(1, k));
    return p;
  },
  // one held shape: 0 left arm, 1 both up, 2 right arm, 3 down, 4 star
  shape(card, k = 1) {
      const g = POSE_TMP; copyPose(g, REST); g.poleL.set(1, -0.4, -0.4); g.poleR.set(-1, -0.4, -0.4); g.footL.set(0.2, 0, 0.02); g.footR.set(-0.2, 0, 0.02); g.yawL = 0.45; g.yawR = -0.45; g.hip.y = -0.06;
      const side = card === 2 ? -1 : 1; // own left is +x
      if (card === 0 || card === 2) { const A = side > 0 ? 'L' : 'R', B = side > 0 ? 'R' : 'L'; g['hand' + A].set(side * 0.36, 0.2, 0.06); g['hand' + B].set(side * 0.2, 0.06, 0.26); g.hip.x = -side * 0.07; g.spineR.z = -side * 0.06; g.chestR.z = -side * 0.12; g.hipR.z = side * 0.1; g.headR.y = side * 0.5; g['foot' + B].x = -side * 0.3; g['pitch' + A] = 0.35; }
      if (card === 1) { g.handL.set(0.15, 0.385, 0.05); g.handR.set(-0.15, 0.385, 0.05); g.headR.x = -0.2; g.hip.y = -0.01; g.chestR.x = -0.08; }
      if (card === 3) { g.hip.y = -0.3; g.spineR.x = 0.34; g.handL.set(0.27, -0.2, 0.2); g.handR.set(-0.27, -0.2, 0.2); g.footL.x = 0.29; g.footR.x = -0.29; g.yawL = 0.8; g.yawR = -0.8; g.headR.x = -0.24; }
      if (card === 4) { const j = 0.2 * S(Math.min(1, k) * Math.PI * 0.5); g.hip.y = j; g.footL.set(0.33, j, 0); g.footR.set(-0.33, j, 0); g.pitchL = g.pitchR = 0.4; g.handL.set(0.34, 0.24, 0.04); g.handR.set(-0.34, 0.24, 0.04); }
      return g;
  },
  // a person without a camera: stands still, and the keys they hold make the shapes
  free(p, t, s) { Pose.idle(p, t); if (s && s.ck > 0.01 && s.card >= 0) mixPose(p, Pose.shape(s.card, 1), s.ck); return p; },

  // ---------------------------------------------------------------- ski. s: {t, turn, tuck, air, push}
  ski(p, s) {
    copyPose(p, REST); const T = s.turn, k = s.tuck, a = s.air || 0, w = S(s.t * 17) * 0.006 * (1 - a);
    p.footL.set(0.1, 0.035, 0.02 + T * 0.04); p.footR.set(-0.1, 0.035, 0.02 - T * 0.04); p.yawL = p.yawR = 0; p.hip.set(T * 0.09, -0.16 - k * 0.15 + w + a * 0.06, -0.06 - k * 0.04); p.spineR.x = 0.4 + k * 0.5 - a * 0.1; p.chestR.x = 0.12 + k * 0.2; p.hipR.z = T * 0.1; p.spineR.z = -T * 0.16; p.hipR.y = T * 0.22;
    reach(p, 'L', 0.16 - k * 0.14 + a * 0.2, -0.2 + k * 0.05 + a * 0.25, 0.26 + k * 0.04 - a * 0.1); reach(p, 'R', -0.16 + k * 0.14 - a * 0.2, -0.2 + k * 0.05 + a * 0.25, 0.26 + k * 0.04 - a * 0.1); p.poleL.set(1, -0.6, -0.4); p.poleR.set(-1, -0.6, -0.4);
    if (s.push > 0) { const q = S(s.push * Math.PI); reach(p, 'L', 0.14, -0.3, -0.15 * q + 0.2 * (1 - q), 1); reach(p, 'R', -0.14, -0.3, -0.15 * q + 0.2 * (1 - q), 1); p.spineR.x += 0.2 * q; }
    p.neckR.x -= (p.spineR.x + p.chestR.x) * 0.5; p.headR.x -= (p.spineR.x + p.chestR.x) * 0.36; return p;
  },
};
const POSE_TMP = makePose();
// swap left and right, for left-handed players
export function mirror(p) {
  for (const k of ['hand', 'pole', 'foot']) { const a = p[k + 'L'], b = p[k + 'R']; V.copy(a); a.set(-b.x, b.y, b.z); b.set(-V.x, V.y, V.z); } for (const [k, g] of [['yaw', -1], ['pitch', 1], ['twist', -1]]) { const a = p[k + 'L']; p[k + 'L'] = g * p[k + 'R']; p[k + 'R'] = g * a; }
  p.hip.x *= -1; for (const k of ['hipR', 'spineR', 'chestR', 'neckR', 'headR']) { p[k].y *= -1; p[k].z *= -1; } return p;
}

// an avatar with a smoothed target pose and a small state machine for reactions
export class Actor {
  constructor(look, scene) { this.a = new Avatar(look); this.p = makePose(); this.t = Math.random() * 20; this.k = 14; this.root = this.a.root; scene?.add(this.root); }
  blend(dt, k = this.k) { mixPose(this.a.pose, this.p, 1 - Math.exp(-k * dt)); this.t += dt; this.a.update(dt); }
  snap() { copyPose(this.a.pose, this.p); this.a.update(0.016); }
  // copy the player's real arms, elbows included
  arms(arms, k, only) {
    if (!arms) return; const p = this.p; Q.setFromEuler(p.hipR).multiply(Q1.setFromEuler(p.spineR)).multiply(Q1.setFromEuler(p.chestR)).invert(); // the arms hang on a chest that leans and turns
    for (const s of ['L', 'R']) { if (only && only !== s) continue; const a = arms[s]; p['hand' + s].lerp(V.copy(a).applyQuaternion(Q), k); const l = a.length() || 1; U.copy(a).divideScalar(l); V.copy(arms['e' + s]); V.addScaledVector(U, -V.dot(U)); const m = V.length(), w = clamp((m - 0.02) / 0.05) * k; if (w > 0) { V.divideScalar(m).applyQuaternion(Q); p['pole' + s].normalize().lerp(V, w); } }
  }
  // and the rest of the body: lean, turn, bend, squat, hop, head, and the legs when the camera sees them. o: how much of each part
  body(m, k = 1, o = {}) {
    if (!m) return; const p = this.p, t = (o.turn ?? 1) * k, r = (o.roll ?? 1) * k, b = (o.bend ?? 1) * k, l = (o.legs ?? 1) * m.leg * k, tw = (m.yaw - m.hip) / 2;
    p.hipR.y += m.hip * t; p.spineR.y += tw * t; p.chestR.y += tw * t; p.hipR.z += m.roll * 0.2 * r; p.spineR.z += m.roll * 0.45 * r; p.chestR.z += m.roll * 0.35 * r; p.spineR.x += m.bend * 0.6 * b; p.chestR.x += m.bend * 0.4 * b;
    const hy = m.hy - m.yaw * (o.turn ?? 1), hz = m.hz - m.roll * (o.roll ?? 1); p.neckR.y += hy * 0.4 * k; p.headR.y += hy * 0.6 * k; p.neckR.z += hz * 0.4 * k; p.headR.z += hz * 0.6 * k; p.headR.x += m.hx * k;
    const y = clamp(m.y, -0.34, 0.5) * (o.y ?? 1) * k; p.hip.y += y; if (y < 0) p.hip.z += y * 0.25 * (1 - l); for (const [s, f] of [['L', m.fL], ['R', m.fR]]) { const q = p['foot' + s]; if (l > 0.01) { V.set(clamp(f.x, s === 'L' ? -0.12 : -0.5, s === 'L' ? 0.5 : 0.12), q.y + Math.min(0.5, f.y), f.z); q.lerp(V, l); p['pitch' + s] += Math.min(0.7, f.y * 2) * l; p['yaw' + s] += m.hip * 0.7 * l; } if (y > 0) { q.y += y; p['pitch' + s] += Math.min(0.6, y * 3); } }
  }
  dispose() { this.a.dispose(); }
}
