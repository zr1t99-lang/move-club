// The end of every match: the winner in front on the podium, the others behind, music, and everybody dances with their own body.
// People are copied by the camera (or hold shapes with the keys); only computer players dance by themselves.
import * as THREE from 'three';
import { Actor, Pose, mirror } from './anim.js';
import { tex, text, mesh, M, crowd, beam, rand, damp, clamp, ease, Sparks, Cam, DISPLAY } from './world.js';
import { sfx, music, beatNow, bpm, crowdLevel } from './audio.js';
import { h } from './hud.js';

const V3 = THREE.Vector3, COL = ['#ff7a1a', '#19c7c0', '#ff4f8b', '#ffc933'], HOLD = 8, BACK = [[1.45], [-1.5, 1.5], [-1.5, 1.5, 2.75]];
const VS = 'varying vec2 u;void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}';

export class Stage {
  constructor(E, hud) { this.E = E; this.hud = hud; this.C = []; }
  build() {
    const s = this.s = new THREE.Scene(), E = this.E; s.background = new THREE.Color('#0d1233'); s.fog = new THREE.Fog('#131a4a', 11, 30); s.environment = E.env; s.environmentIntensity = 0.4; s.add(new THREE.HemisphereLight('#ffe1c4', '#5a3bb0', 0.75));
    const k = new THREE.SpotLight('#fff1de', 130, 18, 0.5, 0.7, 1.6); k.position.set(1.6, 6, 6.6); k.target.position.set(0, 0.7, 0.2); k.castShadow = true; k.shadow.mapSize.set(2048, 2048); k.shadow.bias = -0.0004; k.shadow.normalBias = 0.015; s.add(k, k.target); for (const [c, x] of [['#ff4f8b', -5], ['#19c7c0', 5]]) { const l = new THREE.DirectionalLight(c, 1.6); l.position.set(x, 3, -4); s.add(l); }
    // sun rays behind the winner, turning with the music
    this.sun = new THREE.ShaderMaterial({ uniforms: { t: { value: 0 }, p: { value: 0 } }, vertexShader: VS, fragmentShader: 'uniform float t,p;varying vec2 u;void main(){vec2 q=(u-vec2(.5,.36))*vec2(2.,1.);float a=atan(q.y,q.x)/6.2832,r=length(q);float s=fract(a*18.+t*.12);float e=smoothstep(0.,.02,s)*smoothstep(.5,.48,s);vec3 c=mix(vec3(.93,.2,.05),vec3(1.,.55,.1),e);c=mix(vec3(.98,.5,.16),c,smoothstep(.02,.3+.04*p,r));c=mix(c,vec3(.05,.07,.2),smoothstep(.42,1.02,r));gl_FragColor=vec4(c*(.82+.16*p),1.);}' });
    mesh(new THREE.PlaneGeometry(26, 13), this.sun, 0, 4.1, -6.2, { parent: s, cast: false, recv: false });
    // floor with light rings that run out on every beat
    this.fl = new THREE.ShaderMaterial({ uniforms: { b: { value: 0 } }, vertexShader: VS, fragmentShader: 'uniform float b;varying vec2 u;void main(){float r=length(u-.5)*2.,f=fract(b),i=floor(b);float k=smoothstep(.07,0.,abs(r-f*1.1-.1))*(1.-f);float g=smoothstep(.012,0.,abs(fract(r*7.)-.5)/7.);vec3 c=mod(i,3.)<1.?vec3(1.,.48,.1):mod(i,3.)<2.?vec3(.1,.78,.75):vec3(1.,.31,.55);vec3 o=vec3(.055,.07,.2)+vec3(.1,.13,.34)*g+c*k*1.5;gl_FragColor=vec4(mix(o,vec3(.05,.07,.2),smoothstep(.75,1.,r)),1.);}' });
    mesh(new THREE.PlaneGeometry(60, 60).rotateX(-Math.PI / 2), M('#0d1233', 0.9, { envMapIntensity: 0.2 }), 0, -0.012, 0, { parent: s, cast: false }); mesh(new THREE.CircleGeometry(6, 72).rotateX(-Math.PI / 2), this.fl, 0, 0, 0, { parent: s, cast: false }); const sh = mesh(new THREE.CircleGeometry(6, 48).rotateX(-Math.PI / 2), new THREE.ShadowMaterial({ opacity: 0.5 }), 0, 0.006, 0, { parent: s, cast: false }); sh.renderOrder = 1;
    // podium in front, a low step for each of the others
    const drum = (r, y, c, n) => { const g = new THREE.Group(), side = tex(2048, 128, (x, w, hh) => { x.fillStyle = c; x.fillRect(0, 0, w, hh); const c8 = n.length > 5 ? 4 : 8; for (let i = 0; i < c8; i++) text(x, n, (i + 0.5) * w / c8, hh / 2 + 6, 112, '#16204a'); }), top = tex(512, 512, (x, w) => { x.fillStyle = '#16204a'; x.fillRect(0, 0, w, w); x.strokeStyle = c; x.lineWidth = 26; x.beginPath(); x.arc(w / 2, w / 2, w * 0.45, 0, 7); x.stroke(); }); mesh(new THREE.CylinderGeometry(r, r * 1.05, y, 72), [M('#fff', 0.5, { map: side }), M('#fff', 0.5, { map: top }), M('#16204a')], 0, y / 2, 0, { parent: g }); const ring = mesh(new THREE.TorusGeometry(r * 1.0, 0.018, 8, 72).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffe7c7').multiplyScalar(1.5) }), 0, y, 0, { parent: g, cast: false }); void ring; s.add(g); return g; };
    this.top = drum(1.05, 0.36, '#ff7a1a', 'دوون'); this.low = [0, 1, 2].map(() => drum(0.72, 0.12, '#19c7c0', 'MOVE CLUB')); this.name = null;
    const seats = []; for (let r = 0; r < 5; r++) for (const d of [-1, 1]) for (let i = 0; i < 9; i++) { const a = (0.5 + i * 0.085) * d, R = 5.3 + r * 0.85; seats.push({ x: Math.sin(a * 1.9) * R + rand(-0.1, 0.1), y: r * 0.3, z: -Math.cos(a * 1.9) * R * 0.75 + 0.4 + rand(-0.1, 0.1), ry: Math.atan2(-Math.sin(a * 1.9), Math.cos(a * 1.9)) }); } this.cr = crowd(E, seats, { tint: '#e0b8c8', fog: '#131a4a', fogN: [9, 22] }); this.cr.mood = 0.8; s.add(this.cr);
    this.beams = Array.from({ length: 6 }, (_, i) => { const x = (i - 2.5) * 1.9, b = beam(s, new V3(x, 6.4, -4.4), new V3(x * 0.3, 0, 0.4), COL[i % 4], 1, 0.08); return b; }); this.sp = new Sparks(s, 900); this.cam = new Cam(33);
  }
  // cast: [{name, look, color, slot}], win: index of the winner, -1 when nobody won
  async open(cast, win) {
    if (!this.s) this.build(); this.close(); this.t = 0; this.side = 0; this.shown = false; this.bt = 0; this.shot = -1; this.tie = win < 0; const rest = cast.filter((_, i) => i !== win), B = BACK[Math.min(2, rest.length - 1)] || [];
    this.low.forEach((g, i) => { g.visible = !this.tie && i < rest.length; if (g.visible) g.position.set(B[i], 0, -1.15); }); this.top.scale.set(this.tie ? 1.75 : 1, 1, 1); this.top.position.set(0, 0, 0.75);
    this.C = cast.map((c, i) => { const f = { ...c, act: new Actor(c.look, this.s), win: this.tie || i === win, i, card: 1, ck: 0, ok: 0 }, j = rest.indexOf(c); f.pos = this.tie ? new V3((i - (cast.length - 1) / 2) * 1.5, 0.36, 0.75) : f.win ? new V3(0, 0.36, 0.75) : new V3(B[j], 0.12, -1.15); f.act.root.position.copy(f.pos); f.act.a.setFace(f.win ? 'laugh' : 'sad', f.win ? 0 : 2.5); Pose.idle(f.act.p, i); f.act.snap(); return f; });
    const W = this.tie ? 'تعادل!' : cast[win].name; const nt = tex(2048, 420, (g, w, hh) => { g.clearRect(0, 0, w, hh); let z = 330; g.font = `${z}px Lalezar`; const m = g.measureText(W).width; if (m > w * 0.92) z *= w * 0.92 / m; g.lineJoin = 'round'; g.lineWidth = 44; g.strokeStyle = '#16204a'; g.direction = 'rtl'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `${z}px ${DISPLAY}`; g.strokeText(W, w / 2, hh / 2 + 14); text(g, W, w / 2, hh / 2 + 14, z, '#ffe7c7'); }); if (this.name) { this.name.material.map.dispose(); this.name.material.map = nt; } else this.name = mesh(new THREE.PlaneGeometry(7.2, 1.48), new THREE.MeshBasicMaterial({ map: nt, transparent: true, fog: false }), 0, 3.2, -4.6, { parent: this.s, cast: false, recv: false });
    this.cam.snap(new V3(0, 1.1, 4.2), new V3(0, 1.3, 0.75)); this.hud.reset(1, [{ color: cast[Math.max(0, win)].color }]); this.hud.root.classList.remove('pre'); const cam = cast.some((c) => c.slot?.cam && c.slot.seen), me = cast.some((c) => c.slot); this.tip = h('hint', me ? (cam ? 'ارقص! الشخصية تسوي حركتك بالضبط' : (document.documentElement.classList.contains('tch') ? 'ارقص بالأزرار' : 'ارقص بأزرار الاتجاه والمسافة')) : ''); if (!me) this.tip.hidden = true; this.hud.all.append(this.tip);
    for (let i = 0; i < 2; i++) this.update(0.016); await this.E.warm(this.s, this.cam.c);
  }
  begin(after) { this.after = after; this.on = true; music('dance'); crowdLevel(0.05); sfx.win(); sfx.cheer(1); this.hud.say(-1, this.tie ? 'تعادل!' : 'البطل!', 'ko', 1700); }
  skip() { if (!this.shown && this.on) { this.shown = true; this.tip.remove(); this.after?.(); } }
  // a small room on the stage for real steps
  step(f, dt) {
    const s = f.slot, A = f.act, eye = !!(s && s.cam && s.seen && s.arms && s.move), bt = this.bt; let x = 0, z = 0; f.ok = damp(f.ok, eye ? 1 : 0, 10, dt);
    if (s) { Pose.free(A.p, A.t, s); if (f.ok > 0.01 && s.arms && s.move) { A.body(s.move, f.ok); A.arms(s.arms, f.ok * 0.98); x = s.move.x; z = s.move.z * 0.6; } mirror(A.p); } // they face the player, so the picture works like a mirror
    else if (f.win) { const q = Math.floor(bt / 2); if (q !== f.q) { f.q = q; f.card = Math.floor(Math.random() * 5); } const u = (bt / 2) % 1; Pose.dance(A.p, bt, f.card, ease(Math.min(u, 1 - u) * 5), f.i); } else Pose.clap(A.p, (bt * Math.PI) / 8);
    const R = f.win ? 0.5 : 0.42; f.x = damp(f.x || 0, clamp(x, -R, R), 14, dt); f.z = damp(f.z || 0, clamp(z, -R, R * 0.8), 10, dt); A.blend(dt, eye ? 32 : 18); A.root.position.set(f.pos.x + f.x, f.pos.y, f.pos.z + f.z); A.root.rotation.y = f.win ? 0 : -f.pos.x * 0.1;
  }
  update(dt) {
    this.t += dt; const a = this.on ? beatNow() : null; this.bt = a ?? this.bt + dt * bpm('dance') / 60; const bt = this.bt, p = 1 - (((bt % 1) + 1) % 1); this.sun.uniforms.t.value = this.t; this.sun.uniforms.p.value = p * p; this.fl.uniforms.b.value = bt + 300; this.cr.mood = 0.6 + p * 0.3; this.cr.tick(dt); this.beams.forEach((b, i) => { b.rotation.z = Math.sin(this.t * 0.8 + i * 1.3) * 0.4; b.u.a.value = 0.05 + p * p * 0.07; });
    for (const f of this.C) this.step(f, dt); const n = Math.floor(this.t / (this.t < 9 ? 1.6 : 5)); if (this.on && n !== this.shot) { this.shot = n; for (const x of [-2.6, 2.6]) this.sp.burst(x, 0.3, 0.6, 42, { speed: 1.5, up: 5.4, spread: 1, size: 0.085, colors: [...COL, '#ffffff'], g: 4.6, drag: 0.6, life: 2.4, flat: 1 }); } this.sp.update(dt);
    const P = this.E.portrait, w = clamp(this.t / 2.2), z = (P ? 9.6 : 6.7) - (1 - ease(w)) * 1.6; this.cam.to(new V3(Math.sin(this.t * 0.3) * 0.35, 1.5, z), new V3(this.C.length > 1 && !this.tie ? 0.22 : 0, 1.32, 0), dt, 3); this.cam.apply(dt); this.side = damp(this.side, this.shown ? 1 : 0, 5, dt); if (this.on && this.t > HOLD) this.skip();
  }
  views() { const c = this.cam.c, W = this.E.W, H = this.E.H, k = this.side; if (this.E.portrait) c.setViewOffset(W, H, 0, H * 0.2 * k, W, H); else c.setViewOffset(W, H, W * 0.19 * k, 0, W, H); return [{ scene: this.s, camera: c, fov: c.userData.fov }]; }
  close() { for (const f of this.C) { this.s.remove(f.act.root); f.act.dispose(); } this.C = []; this.on = false; this.after = null; }
}
