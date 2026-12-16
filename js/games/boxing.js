// Boxing: arena ring, over-the-shoulder cameras, punches on body timing, guard, slips, stamina and a charged super punch.
import { THREE, V3, Game, rival, damp, clamp } from './base.js';
import { Pose, ease } from '../anim.js';
import { tex, text, speckle, mesh, M, glow, crowd, beam, Trail, rand, sky } from '../world.js';
import { sfx } from '../audio.js';
import { sporty } from '../avatar.js';
import { h, esc, num } from '../hud.js';

const D = 1.02, ring = 2.75;
export class Boxing extends Game {
  constructor(ctx, o) {
    super(ctx, o); this.id = 'boxing'; this.noise = 0.035; this.need = this.quick ? 1 : 2; this.len = this.quick ? 60 : 60; this.round = 1; this.time = this.len; this.build(); const R = rival(o.level || 0);
    const who = [this.P[0], this.P[1] || { name: R.name, look: R.look, color: '#19c7c0' }]; this.F = who.map((p, i) => this.fighter(p, i)); this.F[0].foe = this.F[1]; this.F[1].foe = this.F[0]; this.resetRound(); this.cams[0].snap(new V3(4.4, 2.6, 4.4), new V3(0, 0.9, 0)); this.cams[1].snap(new V3(-4.4, 2.6, -4.4), new V3(0, 0.9, 0)); this.L = o.level || 0;
  }
  fighter(p, i) {
    const a = this.actor(sporty(p.look, p.color, false)); a.a.setGloves(p.color); a.a.setHands(true); a.root.rotation.y = i ? 0 : Math.PI;
    const slot = this.slot(i); return { i, p, act: a, slot, cpu: !slot, hp: 100, shown: 100, en: 1, sp: 0, wins: 0, lean: 0, crouch: 0, block: 0, hits: [], hurt: 0, hurtX: 0, combo: 0, comboT: 0, counter: 0, x: 0, z: 0, dealt: 0, landed: 0, best: 0, think: 1.2 + i * 0.4, plan: null, down: 0, trail: [new Trail(this.scene, p.color, 12, 0.07, 1.1), new Trail(this.scene, p.color, 12, 0.07, 1.1)], s: {} };
  }
  resetRound() { for (const f of this.F) { f.hp = f.shown = 100; f.en = 1; f.hits = []; f.hurt = 0; f.down = 0; f.combo = 0; f.plan = null; f.think = 1 + Math.random(); f.x = 0; f.act.a.body.rotation.x = 0; f.act.a.body.position.set(0, 0, 0); f.act.a.setFace('focus'); f.act.a.setHands(true); } this.time = this.len; this.koT = 0; }

  // ---------------------------------------------------------------- the arena
  build() {
    const s = this.scene, E = this.E; s.background = new THREE.Color('#070a1c'); s.fog = new THREE.Fog('#0a0f2a', 9, 34); s.environmentIntensity = 0.3; sky(s, '#05071a', '#0c1236', '#05071a', 60);
    const key = new THREE.SpotLight('#fff1dc', 46, 14, 0.62, 0.55, 1.7); key.position.set(0.8, 6.2, 1.2); key.target.position.set(0, 0, 0); key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.bias = -0.0004; key.shadow.normalBias = 0.012; key.shadow.camera.near = 2; key.shadow.camera.far = 9; s.add(key, key.target);
    const rim = (c, x, z, k) => { const l = new THREE.DirectionalLight(c, k); l.position.set(x, 3.2, z); s.add(l); }; rim('#ff8a3a', -4, -1.5, 1.5); rim('#39d6ff', 4, 1.5, 1.4); rim('#ffe9d2', 0, 5, 0.75); rim('#ffe9d2', 0, -5, 0.75); s.add(new THREE.HemisphereLight('#aab8ff', '#3a2418', 0.4));
    // canvas
    const mat = tex(1024, 1024, (g, w) => { g.fillStyle = '#d9b48c'; g.fillRect(0, 0, w, w); speckle(g, w, w, 9000, 0.05, '120,70,30'); g.strokeStyle = '#ff7a1a'; g.lineWidth = 26; g.strokeRect(54, 54, w - 108, w - 108); g.lineWidth = 6; g.strokeStyle = '#16204a'; g.strokeRect(86, 86, w - 172, w - 172); g.fillStyle = '#ff7a1a'; g.beginPath(); g.arc(w / 2, w / 2, 214, 0, 7); g.fill(); g.fillStyle = '#16204a'; g.beginPath(); g.arc(w / 2, w / 2, 190, 0, 7); g.fill(); text(g, 'دوون', w / 2, w / 2 - 14, 190, '#e3c096'); text(g, 'MOVE CLUB', w / 2, w / 2 + 104, 44, '#ffb27a'); for (let i = 0; i < 26; i++) { g.strokeStyle = `rgba(90,50,30,${rand(0.02, 0.07)})`; g.lineWidth = rand(4, 14); g.beginPath(); const x = rand(w), y = rand(w); g.moveTo(x, y); g.lineTo(x + rand(-90, 90), y + rand(-90, 90)); g.stroke(); } });
    const fl = mesh(new THREE.BoxGeometry(ring * 2 + 0.9, 0.16, ring * 2 + 0.9), [M('#16204a'), M('#16204a'), M('#fff', 0.92, { map: mat, envMapIntensity: 0.3 }), M('#16204a'), M('#16204a'), M('#16204a')], 0, -0.08, 0); s.add(fl);
    const ap = tex(1024, 180, (g, w, hh) => { const q = g.createLinearGradient(0, 0, 0, hh); q.addColorStop(0, '#22306b'); q.addColorStop(1, '#0d1433'); g.fillStyle = q; g.fillRect(0, 0, w, hh); g.fillStyle = '#ff7a1a'; g.fillRect(0, 0, w, 12); text(g, 'ملاكمة', w / 2, hh / 2 + 4, 110, '#fff'); text(g, 'MOVE CLUB', 170, hh / 2 + 8, 46, '#ffb27a'); text(g, 'MOVE CLUB', w - 170, hh / 2 + 8, 46, '#ffb27a'); });
    for (let i = 0; i < 4; i++) { const p = mesh(new THREE.PlaneGeometry(ring * 2 + 0.9, 1), M('#fff', 0.8, { map: ap }), 0, -0.66, 0, { parent: s }); p.rotation.y = i * Math.PI / 2; p.position.add(new V3(Math.sin(i * Math.PI / 2), 0, Math.cos(i * Math.PI / 2)).multiplyScalar(ring + 0.452)); }
    const PC = ['#ff7a1a', '#fff', '#19c7c0', '#fff']; for (let i = 0; i < 4; i++) {
      const a = Math.PI / 4 + i * Math.PI / 2, x = Math.sin(a) * ring * 1.414, z = Math.cos(a) * ring * 1.414, po = mesh(new THREE.CylinderGeometry(0.055, 0.055, 1.5, 16), M('#c7cede', 0.3, { metalness: 0.8 }), x, 0.72, z, { parent: s }); po.castShadow = false; const pad = mesh(new THREE.CapsuleGeometry(0.1, 0.92, 6, 16), M(PC[i], 0.45), x * 0.968, 0.82, z * 0.968, { parent: s }); pad.castShadow = false; mesh(new THREE.SphereGeometry(0.075, 16, 12), M(PC[i], 0.3), x, 1.5, z, { parent: s, cast: false });
    }
    this.ropes = []; const RC = ['#ff7a1a', '#ffffff', '#19c7c0']; for (let r = 0; r < 3; r++) for (let i = 0; i < 4; i++) { const g = new THREE.CylinderGeometry(0.026, 0.026, ring * 2, 10, 24); g.rotateZ(Math.PI / 2); const p = g.attributes.position; for (let k = 0; k < p.count; k++) p.setY(k, p.getY(k) - 0.035 * (1 - (p.getX(k) / ring) ** 2)); g.computeVertexNormals(); const m = mesh(g, M(RC[r], 0.5), 0, 0.46 + r * 0.42, 0, { parent: s }); m.rotation.y = i * Math.PI / 2; m.position.x = Math.sin(i * Math.PI / 2) * ring; m.position.z = Math.cos(i * Math.PI / 2) * ring; }
    // hall
    const fm = M('#10183c', 0.35, { metalness: 0.2 }); mesh(new THREE.PlaneGeometry(60, 60).rotateX(-Math.PI / 2), fm, 0, -1.16, 0, { parent: s, cast: false });
    const seats = []; for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2, sn = Math.sin(a), cs = Math.cos(a); for (let r = 0; r < 10; r++) { const z = 5.0 + r * 0.82, y = -1.16 + Math.max(0, r - 1) * 0.42, hw = 4.6 + r * 0.78; for (let x = -hw; x <= hw; x += 0.66) if (Math.random() < 0.94) seats.push({ x: (x + rand(-0.08, 0.08)) * cs + z * sn, y, z: -(x) * sn + z * cs, ry: a + Math.PI }); if (r > 0) { const st = mesh(new THREE.BoxGeometry(hw * 2 + 1.2, 0.42, 0.82), M('#141d49', 0.85), 0, y - 0.21, 0, { parent: s, cast: false, recv: false }); st.rotation.y = a; st.position.x = (z + 0.1) * sn; st.position.z = (z + 0.1) * cs; } } }
    const cr = crowd(E, seats, { tint: '#8f9ad6', fog: '#0a0f2a', fogN: [9, 24] }); s.add(cr); this.crowds.push(cr); this.cr = cr;
    // light rig, beams, LED ribbon
    const rig = new THREE.Group(); s.add(rig); for (const [w, d, x, z] of [[6.6, 0.16, 0, 3.2], [6.6, 0.16, 0, -3.2], [0.16, 6.6, 3.2, 0], [0.16, 6.6, -3.2, 0]]) { for (const y of [5.1, 5.45]) mesh(new THREE.BoxGeometry(w, 0.05, d), M('#39426e', 0.4, { metalness: 0.7 }), x, y, z, { parent: rig, cast: false }); }
    this.beams = []; for (let i = 0; i < 12; i++) { const sd = i % 4, k = Math.floor(i / 4) - 1, x = sd < 2 ? k * 2.5 : (sd === 2 ? 3.2 : -3.2), z = sd < 2 ? (sd ? -3.2 : 3.2) : k * 2.5; mesh(new THREE.CylinderGeometry(0.09, 0.15, 0.24, 14), M('#1b2350', 0.4), x, 5.02, z, { parent: rig, cast: false }); mesh(new THREE.CircleGeometry(0.12, 18).rotateX(Math.PI / 2), glow(i % 3 ? '#fff0d8' : '#ffb070', 5), x, 4.895, z, { parent: rig, cast: false }); if (i % 2 === 0) this.beams.push(beam(s, new V3(x, 4.9, z), new V3(x * 0.2, 0, z * 0.2), i % 4 ? '#ffd2a0' : '#9fd8ff', 1.1, 0.05)); }
    const led = tex(2048, 128, (g, w, hh) => { g.fillStyle = '#060a20'; g.fillRect(0, 0, w, hh); for (let i = 0; i < 4; i++) { text(g, 'دوون', 120 + i * 512, hh / 2 + 4, 104, '#ff8a2a'); text(g, 'MOVE CLUB', 350 + i * 512, hh / 2 + 4, 58, '#62e6df'); } }, { repeat: [2, 1] }); this.led = led;
    for (let i = 0; i < 4; i++) { const p = mesh(new THREE.PlaneGeometry(22, 0.95), new THREE.MeshBasicMaterial({ map: led, color: new THREE.Color(1.5, 1.5, 1.5), fog: false }), 0, 4.1, 0, { parent: s, cast: false, recv: false }); p.rotation.y = i * Math.PI / 2 + Math.PI; p.position.x = Math.sin(i * Math.PI / 2) * 12.8; p.position.z = Math.cos(i * Math.PI / 2) * 12.8; }
  }

  // ---------------------------------------------------------------- interface
  ui() {
    const bar = (f, r) => `<div class="fb ${r ? 'r' : ''}" style="--pc:${f.p.color}"><div class="fn"><b>${esc(f.p.name)}</b><span class="wins">${'<i></i>'.repeat(this.need)}</span></div><div class="hp"><u></u><s></s></div><div class="en"><u></u></div><div class="sp"><u></u><em>ضربة قوية</em></div></div>`;
    this.bars = h('fight', bar(this.F[0], 0) + `<div class="clock"><b>${this.len}</b><small>جولة 1</small></div>` + bar(this.F[1], 1)); this.hud.all.append(this.bars); const q = [...this.bars.querySelectorAll('.fb')]; this.F.forEach((f, i) => { const e = q[i]; f.ui = { hp: e.querySelector('.hp s'), ghost: e.querySelector('.hp u'), en: e.querySelector('.en u'), sp: e.querySelector('.sp u'), box: e, wins: [...e.querySelectorAll('.wins i')] }; }); this.ck = this.bars.querySelector('.clock b'); this.rd = this.bars.querySelector('.clock small');
    this.combo = this.hud.boxes.map((b) => { const e = h('combo'); b.append(e); return e; });
  }
  paint() {
    if (this.att || !this.ck) return; for (const f of this.F) { const u = f.ui; u.hp.style.transform = `scaleX(${f.hp / 100})`; u.ghost.style.transform = `scaleX(${f.shown / 100})`; u.en.style.transform = `scaleX(${f.en})`; u.sp.style.transform = `scaleX(${f.sp})`; u.box.classList.toggle('full', f.sp >= 1); u.box.classList.toggle('low', f.hp < 28); u.wins.forEach((e, k) => e.classList.toggle('on', k < f.wins)); } this.ck.textContent = Math.ceil(this.time); this.ck.parentNode.classList.toggle('hot', this.time < 10); this.rd.textContent = 'جولة ' + this.round;
  }

  // ---------------------------------------------------------------- fighting
  start() { sfx.bell(); this.cr.mood = 0.35; if (!this.att) this.hud.say(-1, 'قاتل!', 'go', 800); }
  punch(f, side, power, kind, sup) {
    if (f.down || f.hurt > 0.75 || f.hits.some((x) => x.side === side && x.t < 0.26) || f.hits.length > 1) return false; const low = f.crouch > 0.5; kind = sup ? 'upper' : kind || (low ? 'straight' : Math.random() < 0.3 ? 'hook' : 'straight');
    f.hits.push({ side, kind, power, low, sup, t: 0, q: 0, done: false }); if (sup) { f.sp = 0; this.slowmo(0.3, 0.42); } f.en = Math.max(0, f.en - (sup ? 0 : 0.12)); sfx.whoosh(power); const o = f.foe; if (o.cpu && !o.hits.length) { const k = 0.14 + this.L * 0.07 + (this.round - 1) * 0.05; if (Math.random() < k) { o.guard = 0.5; o.dodge = Math.random() < 0.4 ? (Math.random() < 0.5 ? -1 : 1) : 0; } } return true;
  }
  land(f, x) {
    const o = f.foe, sg = x.side === 'L' ? 1 : -1; if (o.down || this.st !== 'play') return; const slip = !x.sup && ((!x.low && o.crouch > 0.5) || Math.abs(o.lean) > 0.52), v = this.n > 1 ? f.i : 0; const P = o.act.a.wPos('head', new V3()); P.y += x.low ? -0.32 : 0.06; P.z += (f.i ? -1 : 1) * 0.13; P.x -= (f.i ? -1 : 1) * sg * 0.04;
    if (slip) { o.counter = 0.9; this.hudPop(o, 'تفادي', P, 'teal'); sfx.whoosh(0.3); f.combo = 0; return; }
    if (o.block > 0.5 && !x.sup) { o.hp = Math.max(1, o.hp - 0.8); o.en = Math.max(0, o.en - 0.07); o.hurt = Math.max(o.hurt, 0.16); sfx.block(); this.sparks.burst(P.x, P.y, P.z, 6, { speed: 1.4, size: 0.05, colors: ['#cfd9ff'], life: 0.3 }); this.hudPop(f, 'صد', P, 'dim'); f.combo = 0; return; }
    let d = (x.side === 'L' ? 4.2 : 6) * (0.65 + 0.5 * x.power) * (0.45 + 0.55 * f.en) * (x.kind === 'hook' ? 1.15 : 1) * (f.counter > 0 ? 1.6 : 1); if (x.sup) d = 25; if (f.cpu && !this.att) d *= 0.62 + this.L * 0.12 + (this.round - 1) * 0.06; if (this.att) d *= 0.6;
    f.combo++; f.comboT = 1.5; f.best = Math.max(f.best, f.combo); d *= 1 + Math.min(0.5, (f.combo - 1) * 0.07); o.hp = Math.max(0, o.hp - d); f.dealt += d; f.landed++; f.sp = Math.min(1, f.sp + d / 62); o.sp = Math.min(1, o.sp + d / 130); o.hurt = 1; o.hurtX = sg; o.combo = 0; o.act.a.flash(0.16); o.act.a.setFace('hurt', 0.45); o.plan = Math.random() < 0.5 ? null : o.plan;
    const big = x.sup || d > 8; this.stop = big ? 0.09 : 0.045; sfx.punch(clamp(d / 12, 0.4, 1)); this.cams.forEach((c, i) => c.shake((this.n > 1 && i !== o.i ? 0.45 : 0.75) * (big ? 1 : 0.6))); this.sparks.burst(P.x, P.y, P.z, big ? 34 : 14, { speed: big ? 5 : 3, size: big ? 0.1 : 0.07, colors: ['#fff3d0', '#ffc933', f.p.color], k: 2.4, life: 0.4, drag: 3 }); this.sparks.add({ x: P.x, y: P.y, z: P.z, size: big ? 0.6 : 0.3, grow: 0.8, color: '#ffe9c0', k: 1.3, life: 0.11, a: 0.7 });
    this.hudPop(f, num(d * 10), P, big ? 'big' : ''); if (f.counter > 0) { this.hudSay(f, 'هجمة مرتدة!', 'teal'); f.counter = 0; } if (f.combo === 4) this.hudSay(f, 'كومبو!', ''); if (f.combo === 8) this.hudSay(f, 'ما يوقف!', 'hot'); this.cr.mood = Math.min(1, this.cr.mood + 0.08); if (big) sfx.cheer(0.4);
    if (o.hp <= 0) this.ko(o, f);
  }
  hudPop(f, t, P, cls) { if (!this.att && (f.slot || f.cpu)) { const i = this.n > 1 ? f.i : 0; this.hud.pop(i, t, P, this.cams[i].c, cls); } }
  hudSay(f, t, cls) { if (this.att || (this.n < 2 && f.cpu)) return; this.hud.say(this.n > 1 ? f.i : 0, t, cls, 800); }
  ko(o, f) { o.down = 0.001; o.act.a.setFace('ko'); o.act.a.setHands(false); f.kos = (f.kos || 0) + 1; this.slowmo(0.25, 0.7); sfx.ko(); sfx.cheer(1); this.cr.mood = 1; this.endRound(f, 'ضربة قاضية!'); this.sparks.confetti(0, 2.6, 0, 90, 1.8); }
  endRound(w, msg) { this.st = 'round'; this.stT = 0; if (w) { w.wins++; w.act.a.setFace('laugh'); } if (!this.att) this.hud.say(-1, msg, 'ko', 1700); this.paint(); this.winR = w; sfx.bell(); }
  cpu(f, dt) {
    const o = f.foe, lv = this.L + (this.round - 1) * 0.7 + (this.att ? 1.6 : 0); f.guard = Math.max(0, (f.guard || 0) - dt); f.block = damp(f.block, f.guard > 0 && !f.dodge ? 1 : 0, 14, dt); f.lean = damp(f.lean, f.guard > 0 && f.dodge ? f.dodge : Math.sin(this.T * 1.7 + f.i * 2) * 0.22, 12, dt); f.crouch = damp(f.crouch, f.plan?.low && f.plan.t > 0.1 ? 0.8 : 0, 9, dt);
    if (f.plan) { const p = f.plan; p.t += dt; const w = this.att ? 0.2 : Math.max(0.26, 0.52 - lv * 0.06); if (p.t >= w) { this.punch(f, p.side, 0.7, p.low ? 'straight' : p.kind, p.sup); p.n--; if (p.n > 0) { p.t = w - 0.2; p.side = p.side === 'L' ? 'R' : 'L'; p.low = false; } else { f.plan = null; f.think = rand(0.75, 1.9) / (1 + lv * 0.16); } } return; }
    f.think -= dt; if (f.think <= 0 && f.hurt < 0.3 && f.guard <= 0 && !o.down) f.plan = { side: Math.random() < 0.6 ? 'L' : 'R', kind: Math.random() < 0.3 ? 'hook' : 'straight', low: Math.random() < 0.16, sup: f.sp >= 1, t: 0, n: Math.random() < 0.25 + lv * 0.12 ? 2 + (Math.random() < lv * 0.12) : 1 };
  }
  step(dt) {
    const live = this.st === 'play'; if (live) { this.time -= dt * (this.slowT > 0 ? 1 : 1); if (this.time <= 0) { this.time = 0; const [a, b] = this.F; this.endRound(Math.abs(a.hp - b.hp) < 0.5 ? null : a.hp > b.hp ? a : b, 'انتهى الوقت'); } }
    if (this.st === 'round' && this.stT > (this.att ? 2.6 : 3.2)) { const w = this.F.find((f) => f.wins >= this.need); if (w || this.round >= 5 || (this.quick && this.round >= 1)) { const best = w || this.winR; this.finish(this.score(best)); } else { this.round++; this.resetRound(); this.st = 'play'; this.stT = 0; this.start(); } }
    for (const f of this.F) {
      const s = f.slot; if (s) { f.lean = s.lean; f.crouch = s.crouch; f.block = s.block; for (const e of s.take()) { if (!live) continue; if (e.t === 'punch') { const sup = f.sp >= 1 && s.cam && s.seen; this.punch(f, e.side, e.power, null, sup); } else if (e.t === 'main' && f.sp >= 1) this.punch(f, 'R', 1, 'upper', true); } } else if (live) this.cpu(f, dt); else { f.lean = damp(f.lean, 0, 5, dt); f.block = damp(f.block, 0, 5, dt); f.crouch = damp(f.crouch, 0, 5, dt); }
      f.en = Math.min(1, f.en + dt * (f.hits.length ? 0.08 : 0.34)); f.hurt = Math.max(0, f.hurt - dt * 3.4); f.comboT -= dt; if (f.comboT <= 0) f.combo = 0; f.counter = Math.max(0, f.counter - dt); f.shown = f.shown > f.hp ? Math.max(f.hp, f.shown - dt * 26) : f.hp;
      for (const x of f.hits) { x.t += dt; const a = x.sup ? 0.2 : 0.105, r = x.sup ? 0.34 : 0.2; x.wind = x.sup && x.t < 0.1 ? x.t / 0.1 : 0; x.q = x.t < a ? 1 - (1 - x.t / a) ** 3 : 1 - ease((x.t - a) / r); if (!x.done && x.t >= a * 0.92) { x.done = true; this.land(f, x); } } f.hits = f.hits.filter((x) => x.t < (x.sup ? 0.54 : 0.31));
      const A = f.act, S = f.s; S.t = this.T + f.i * 1.3; S.lean = f.lean; S.crouch = f.crouch; S.block = f.block; S.hurt = f.hurt; S.hurtX = f.hurtX; S.hits = f.plan && !f.hits.length ? [{ side: f.plan.side, kind: f.plan.kind, low: f.plan.low, q: 0, wind: clamp(f.plan.t / 0.25) }] : f.hits;
      const dir = f.i ? 1 : -1, sx = f.i ? -1 : 1; f.x = damp(f.x, f.lean * 0.13 * sx, 12, dt);
      if (f.down) { f.down += dt; const k = ease(f.down / 0.75); Pose.down(A.p, this.T); A.blend(dt, 7); A.a.body.rotation.x = -1.5 * k; A.a.body.position.y = 0.1 * k + Math.sin(Math.min(1, f.down / 0.75) * Math.PI) * 0.16; A.root.position.set(f.x, 0, -dir * (D / 2 + 0.25 * k)); }
      else {
        const won = (this.st === 'round' || this.st === 'end') && this.winR === f; if (this.st === 'intro' || this.st === 'count') Pose.box(A.p, { ...S, lean: 0 }); else if (won && this.stT > 0.5) (this.st === 'end' ? Pose.cheer : Pose.fist)(A.p, this.T); else if ((this.st === 'round' || this.st === 'end') && this.winR && !won) Pose.sad(A.p, this.T); else { Pose.box(A.p, S); if (s?.cam && s.seen && s.arms && !f.hits.length && f.block < 0.4) A.arms(s.arms, 0.75); }
        A.blend(dt, f.hits.length || f.hurt > 0.5 ? 38 : 16); const turn = 0; if (this.st === 'end' && this.winR && !won) A.root.position.set(0.95, 0, dir * (D / 2 + 1.0)); else A.root.position.set(f.x, 0, -dir * D / 2); A.root.rotation.y = this.st === 'end' && this.winR && !won ? (f.i ? Math.PI : 0) : damp(A.root.rotation.y, (f.i ? 0 : Math.PI) - (turn && !f.i ? Math.PI * 0.8 : 0), 4, dt);
      }
      const fx = f.hits[0]; f.trail.forEach((t, k) => { const x = f.hits.find((q) => q.side === (k ? 'R' : 'L')); f['tp' + k] = damp(f['tp' + k] || 0, x && x.t < 0.2 ? (x.sup ? 2 : 0.8) : 0, 22, dt); t.update(A.a.wPos(k ? 'handR' : 'handL', new V3()), this.cams[0].c, f['tp' + k]); if (x?.sup) { const p = t.pts[0]; this.sparks.add({ x: p.x, y: p.y, z: p.z, size: 0.2, color: f.p.color, k: 3, life: 0.25, vy: 0.4 }); } }); void fx;
    }
    this.cr.mood = damp(this.cr.mood, this.st === 'play' ? 0.3 : 0.75, 0.5, dt); this.led.offset.x += dt * 0.03; this.beams.forEach((b, i) => { b.u.a.value = 0.045 + 0.02 * Math.sin(this.T * 1.3 + i); }); if (Math.random() < dt * (3 + this.cr.mood * 12)) { const a = rand(6.28), r = rand(7, 12); this.sparks.add({ x: Math.sin(a) * r, y: rand(-0.2, 2.6), z: Math.cos(a) * r, size: 0.3, color: '#dfe9ff', k: 4, life: 0.09 }); }
    this.camera(dt); this.combo?.forEach((e, i) => { const f = this.F[i]; e.innerHTML = f.combo > 1 ? `<b>${f.combo}</b> ضربات` : ''; e.classList.toggle('on', f.combo > 1); }); this.paint();
  }
  introCam(dt) { const t = this.stT * 0.34 + 0.7, r = 3.5; this.cams[0].to(new V3(Math.sin(t) * r, 1.75, Math.cos(t) * r), new V3(0, 1.0, 0), dt, 3); if (this.n > 1) this.cams[1].to(new V3(Math.sin(t + Math.PI) * r, 1.75, Math.cos(t + Math.PI) * r), new V3(0, 1.0, 0), dt, 3); }
  camera(dt) {
    if (this.st === 'intro' && !this.att) return; if (this.att) { const t = this.T * 0.16 + 0.6, r = 2.75 + Math.sin(this.T * 0.23) * 0.45; this.cams[0].to(new V3(Math.sin(t) * r, 1.42, Math.cos(t) * r), new V3(0, 1.04, 0), dt, 2.5); return; }
    for (let i = 0; i < this.n; i++) {
      const f = this.F[i], o = f.foe, d = i ? 1 : -1, c = this.cams[i], w = this.st === 'round' || this.st === 'end'; // own right of the fighter in world x
      const rx = i ? -1 : 1, close = f.hits.some((x) => x.sup) ? 0.35 : 0; let p = new V3(f.x * 0.55 + rx * 1.22, 1.84 - f.crouch * 0.1, -d * (D / 2 + 1.5 - close)), l = new V3(o.x * 0.3 - rx * 0.04, 1.0 - f.crouch * 0.06, d * 0.16);
      if (w) { const W = this.winR || f, wd = W.i ? 1 : -1, t = this.T * 0.22 + i * 1.5; if (this.st === 'end') { p = new V3((W.i ? -1 : 1) * 0.6 + Math.sin(t) * 0.3, 1.3, wd * 1.75 - wd * D / 2); l = new V3(0, 1.08, -wd * D / 2);  } else { p = new V3(2.5 * rx, 1.5, -d * 1.7); l = new V3(0, 0.85, 0); } }
      c.to(p, l, dt, w ? 2.4 : 7);
    }
  }
  score(w) { const pts = (f) => Math.round(f.dealt * 10 + f.wins * 500 + (f.kos || 0) * 300 + f.best * 20); return { winner: w ? w.i : -1, scores: this.F.map(pts), stats: this.F.map((f) => [['لكمات ناجحة', f.landed], ['أطول كومبو', f.best], ['ضربات قاضية', f.kos || 0]]), names: this.F.map((f) => f.p.name) }; }
  finale(r) { const f = this.F[r.winner]; if (f) { f.act.a.setFace('laugh'); f.act.a.setHands(true); this.winR = f; this.sparks.confetti(0, 3, 0, 180, 2.2); sfx.cheer(1); if (this.n > 1 || r.winner === 0) sfx.win(); else sfx.lose(); } for (const o of this.F) if (o !== f) { o.down = 0; o.act.a.body.rotation.x = 0; o.act.a.body.position.set(0, 0, 0); o.act.a.setFace('sad'); } }
}
