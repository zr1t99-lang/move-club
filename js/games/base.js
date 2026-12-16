// Shared match flow: intro sweep -> countdown -> play -> finale -> result.
import * as THREE from 'three';
import { Sparks, Cam, disposeScene, damp, clamp } from '../world.js';
import { Actor, Pose } from '../anim.js';
import { sfx, music, crowdLevel } from '../audio.js';
import { randomLook } from '../avatar.js';

export { THREE, damp, clamp };
export const V3 = THREE.Vector3;
export const RIVALS = [
  { name: 'صقر', look: { build: 'm', hair: 'short', hairC: 0, skin: 3, beard: 'short', top: 'tee', topC: 9, bottom: 'shorts', botC: 9, shoeC: 7 } },
  { name: 'لولوة', look: { build: 'f', hair: 'pony', hairC: 1, skin: 1, top: 'tee', topC: 5, bottom: 'joggers', botC: 9, shoeC: 8 } },
  { name: 'الذيب', look: { build: 'm', hair: 'afro', hairC: 0, skin: 6, beard: 'goat', top: 'jacket', topC: 7, topC2: 8, bottom: 'joggers', botC: 9, shoeC: 9 } },
  { name: 'نجمة', look: { build: 'f', hair: 'curly', hairC: 2, skin: 4, top: 'hoodie', topC: 3, bottom: 'jeans', botC: 4, shoeC: 8 } },
  { name: 'فهد', look: { build: 'm', hair: 'spiky', hairC: 3, skin: 0, top: 'hoodie', topC: 4, bottom: 'joggers', botC: 10, shoeC: 0, glasses: 'shades' } },
];
export const rival = (k) => RIVALS[((k % RIVALS.length) + RIVALS.length) % RIVALS.length];

export class Game {
  constructor(ctx, o) {
    this.ctx = ctx; this.E = ctx.E; this.hud = ctx.hud; this.input = ctx.input; this.o = o; this.mode = o.mode; this.att = o.mode === 'attract'; this.split = o.mode === 'split'; this.n = this.split ? 2 : 1; this.quick = !!o.quick; this.P = o.players;
    this.scene = new THREE.Scene(); this.scene.environment = this.E.env; this.scene.environmentIntensity = 0.45; this.cams = [new Cam(this.fov || 45), new Cam(this.fov || 45)]; this.sparks = new Sparks(this.scene, 700); this.actors = []; this.crowds = []; this.T = 0; this.st = 'intro'; this.stT = 0; this.slow = 1; this.slowT = 0; this.stop = 0; this.over = false;
  }
  actor(look) { const a = new Actor(look, this.scene); this.actors.push(a); return a; }
  // true while the camera sees this player: the character then copies the real arms
  live(f) { const s = f.slot; return !!(s && s.cam && s.seen && s.arms && s.move); }
  // a person standing free: the camera copies all of them, keys hold shapes. The game itself never moves them
  own(f, dt, o) { const A = f.act, s = f.slot; Pose.free(A.p, this.T + f.i * 2, s); f.ok = damp(f.ok || 0, this.live(f) ? 1 : 0, 12, dt); if (f.ok > 0.01 && s.arms && s.move) { A.body(s.move, f.ok, o); A.arms(s.arms, f.ok * 0.97); } return f.ok; }
  slot(i) { return this.att ? null : this.P[i]?.slot || null; }
  begin() { // called once the scene is ready to be shown
    if (this.att) { this.st = 'play'; this.start?.(); return; } this.hud.reset(this.n, this.P); this.ui?.(); music(this.song || this.id); crowdLevel(this.noise || 0); this.hud.root.classList.add('pre');
    this.ctx.card?.(this);
  }
  go() { if (this.st !== 'intro') return; this.st = 'count'; this.stT = 0; this.cnt = 4; this.input.calibrate(); this.hud.root.classList.remove('pre'); }
  skipIntro() { this.st = 'play'; this.hud.root.classList.remove('pre'); this.start?.(); }
  slowmo(k, t) { this.slow = k; this.slowT = t; }
  finish(result) { if (this.over) return; this.over = true; this.result = result; this.st = 'end'; this.stT = 0; if (!this.att) this.finale?.(result); }
  update(dt) {
    this.T += dt; this.stT += dt; if (this.stop > 0) { this.stop -= dt; dt *= 0.06; } else if (this.slowT > 0) { this.slowT -= dt; dt *= this.slow; }
    if (this.st === 'intro' && !this.att) this.introCam?.(dt); if (this.st === 'count') { const c = 3 - Math.floor(this.stT / 0.75); if (c !== this.cnt) { this.cnt = c; if (c > 0) { this.hud.say(-1, c, 'count', 700); sfx.count(); } else { this.hud.say(-1, 'يلا!', 'go', 800); sfx.go(); this.st = 'play'; this.stT = 0; for (const p of this.P) p.slot?.clear(); this.start?.(); } } }
    this.step(dt); for (const c of this.crowds) c.tick(dt); this.sparks.update(dt); for (const c of this.cams) c.apply(dt);
    if (this.st === 'end' && this.stT > (this.endWait || 3.4) && !this.sent) { this.sent = true; if (this.att) this.ctx.loop?.(this); else this.ctx.done?.(this, this.result); }
  }
  views() { return this.cams.slice(0, this.n).map((c) => ({ scene: this.scene, camera: c.c, fov: c.c.userData.fov })); }
  dispose() { for (const a of this.actors) a.dispose(); disposeScene(this.scene); }
}
// players of an attract loop or a missing opponent
export const filler = (seed = 1) => { let s = seed * 7919; const r = () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; for (let i = 0; i < 5; i++) r(); return randomLook(r); };
