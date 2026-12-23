// Rendering: one HDR target, one or more viewports (split screen), bloom, tone mapping, automatic quality.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { Pass } from 'three/addons/postprocessing/Pass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

class ViewsPass extends Pass {
  constructor() { super(); this.needsSwap = false; this.views = []; }
  render(renderer, _w, rt) {
    const W = rt.width, H = rt.height; rt.scissorTest = true; renderer.autoClear = true;
    let last = null;
    for (const v of this.views) {
      const x = Math.round(v.x * W), y = Math.round(v.y * H), w = Math.round((v.x + v.w) * W) - x, h = Math.round((v.y + v.h) * H) - y, a = w / h;
      rt.viewport.set(x, y, w, h); rt.scissor.set(x, y, w, h);
      const c = v.camera; if (c.isPerspectiveCamera) { const base = v.fov || c.userData.fov || (c.userData.fov = c.fov); // keep the action framed when the view gets narrow
        const f = a < 1.15 ? 2 * Math.atan(Math.tan(base * Math.PI / 360) * Math.min(1.9, 1.15 / a) ** 0.72) * 180 / Math.PI : base; if (Math.abs(c.aspect - a) > 1e-3 || Math.abs(c.fov - f) > 1e-3) { c.aspect = a; c.fov = f; c.updateProjectionMatrix(); } }
      v.before?.(); renderer.shadowMap.autoUpdate = v.scene !== last || !!v.fresh; last = v.scene; renderer.setRenderTarget(rt); renderer.render(v.scene, c); v.after?.();
    }
    rt.scissorTest = false; rt.viewport.set(0, 0, W, H); rt.scissor.set(0, 0, W, H);
  }
}
export class Engine {
  constructor(canvas) {
    const r = this.r = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, preserveDrawingBuffer: !!window.SHOT, powerPreference: 'high-performance', stencil: false });
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap; r.toneMapping = THREE.NeutralToneMapping; r.toneMappingExposure = 1.0; r.info.autoReset = false;
    const pm = new THREE.PMREMGenerator(r); this.env = pm.fromScene(new RoomEnvironment(), 0.04).texture; pm.dispose();
    this.comp = new EffectComposer(r, new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 }));
    this.vp = new ViewsPass(); this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.32, 0.5, 1.15);
    this.comp.addPass(this.vp); this.comp.addPass(this.bloom); this.comp.addPass(new OutputPass());
    this.q = 1; this.avg = 16; this.hold = 0; this.fx = 2; this.setMode('pc'); addEventListener('resize', () => this.resize());
  }
  // how sharp the picture is. tv: a big screen seen from the sofa, drawn above its own pixels so the edges stay clean;
  // phone: a small hot device; pc: in between. When frames get slow the effects go first, then the resolution.
  setMode(m) {
    const d = window.devicePixelRatio || 1; this.mode = m;
    // phones and iPads have 2-3 pixels per point: draw at up to 2 of them (1.25 looked smudgy), never below 1.3
    this.maxPR = m === 'tv' ? Math.min(2, Math.max(d, 1.25)) : m === 'phone' ? Math.min(d, 2) : Math.min(d, 1.5);
    this.minQ = m === 'tv' ? Math.min(1, 1 / this.maxPR) : m === 'phone' ? Math.min(1, 1.3 / this.maxPR) : 0.6;
    // a phone pays for the sharper picture with cheaper edges and shadows (hardly visible on a small screen)
    const s = m === 'phone' ? 2 : 4; for (const t of [this.comp.renderTarget1, this.comp.renderTarget2]) if (t.samples !== s) { t.samples = s; t.dispose(); }
    const sh = m === 'phone' ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap; if (this.r.shadowMap.type !== sh) { this.r.shadowMap.type = sh; this.r.shadowMap.needsUpdate = true; }
    this.q = 1; this.fx = 2; this.bloom.enabled = true; this.avg = 16; this.hold = 1.5; this.resize();
  }
  resize() {
    this.W = innerWidth || 1280; this.H = innerHeight || 720; const pr = this.maxPR * this.q; this.r.setPixelRatio(pr); this.r.setSize(this.W, this.H, false); this.comp.setPixelRatio(pr); this.comp.setSize(this.W, this.H); this.bloom.resolution.set(this.W / 2, this.H / 2);
  }
  get portrait() { return this.H > this.W * 1.05; }
  // where each player's picture sits; y grows upward. Player one is always on the left (or on top of a tall screen)
  rects(n) {
    if (n < 2) return [{ x: 0, y: 0, w: 1, h: 1 }];
    return this.portrait ? [{ x: 0, y: 0.5, w: 1, h: 0.5 }, { x: 0, y: 0, w: 1, h: 0.5 }] : [{ x: 0, y: 0, w: 0.5, h: 1 }, { x: 0.5, y: 0, w: 0.5, h: 1 }];
  }
  // build all shaders of a scene in the background so the first frame does not freeze
  async warm(scene, camera) { const r = this.r; r.setRenderTarget(this.comp.renderTarget1); const p = r.compileAsync(scene, camera); r.setRenderTarget(null); await Promise.race([p, new Promise((k) => setTimeout(k, 9000))]); }
  render(views, dt) {
    const R = this.rects(views.length); this.vp.views = views.map((v, i) => ({ ...R[i], ...v })); this.r.info.reset(); this.comp.render(dt);
    if (dt > 0 && dt < 0.2) { // slow frames: first the glow, then the resolution; quick frames for a while: back up again
      this.avg += (dt * 1000 - this.avg) * 0.04; this.hold -= dt;
      if (this.hold < 0 && this.avg > 22) { this.hold = 2; this.avg = 17; if (this.fx > 1) { this.fx = 1; this.bloom.enabled = false; } else if (this.q > this.minQ) { this.q = Math.max(this.minQ, this.q - 0.1); this.resize(); } }
      else if (this.hold < -6 && this.avg < 18) { this.hold = 0; if (this.q < 1) { this.q = Math.min(1, this.q + 0.1); this.resize(); } else if (this.fx < 2) { this.fx = 2; this.bloom.enabled = true; } }
    }
  }
}
