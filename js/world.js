// Shared set dressing: textures drawn in code, crowds, particles, trails, skies.
import * as THREE from 'three';
import { Avatar, randomLook, SKIN } from './avatar.js';

export const rand = (a = 1, b) => (b === undefined ? Math.random() * a : a + Math.random() * (b - a));
export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
export const ease = (t) => { t = clamp(t); return t * t * (3 - 2 * t); };
export function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

export function tex(w, h, draw, o = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c);
  t.colorSpace = o.data ? THREE.NoColorSpace : THREE.SRGBColorSpace; t.anisotropy = 8; if (o.repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...o.repeat); } return t;
}
export function speckle(g, w, h, n, a, dark = '0,0,0', light = '255,255,255', r = [0.5, 2]) {
  for (let i = 0; i < n; i++) { g.fillStyle = `rgba(${Math.random() < 0.5 ? dark : light},${Math.random() * a})`; const s = rand(...r); g.fillRect(Math.random() * w, Math.random() * h, s, s); }
}
export const DISPLAY = '"Lalezar","Readex Pro",system-ui,sans-serif';
export function text(g, s, x, y, size, fill, o = {}) {
  g.save(); g.font = `${o.weight || 400} ${size}px ${DISPLAY}`; g.textAlign = o.align || 'center'; g.textBaseline = 'middle'; g.translate(x, y); if (o.rot) g.rotate(o.rot); if (o.sx) g.scale(o.sx, 1);
  if (o.stroke) { g.lineJoin = 'round'; g.lineWidth = o.lw || size * 0.12; g.strokeStyle = o.stroke; g.strokeText(s, 0, 0); } g.fillStyle = fill; g.fillText(s, 0, 0); g.restore();
}
export function mesh(geo, mat, x = 0, y = 0, z = 0, o = {}) {
  const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = o.cast ?? true; m.receiveShadow = o.recv ?? true; if (o.parent) o.parent.add(m); return m;
}
export const M = (color, rough = 0.7, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: rough, envMapIntensity: 0.7, ...o });
export const glow = (color, k = 2) => { const m = new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(k), toneMapped: true }); return m; };

export function sky(scene, top, mid, bottom, r = 300) {
  const m = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { a: { value: new THREE.Color(top) }, b: { value: new THREE.Color(mid) }, c: { value: new THREE.Color(bottom) } },
    vertexShader: 'varying vec3 p;void main(){p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: 'varying vec3 p;uniform vec3 a,b,c;void main(){float h=normalize(p).y;vec3 k=h>0.?mix(b,a,pow(h,.55)):mix(b,c,pow(-h,.5));gl_FragColor=vec4(k,1.);}' });
  const s = new THREE.Mesh(new THREE.SphereGeometry(r, 32, 20), m); s.frustumCulled = false; s.renderOrder = -10; scene.add(s); return s;
}

// ------------------------------------------------------------------ crowd: real characters photographed once, then instanced
let ATLAS = null; const CW = 8, CH = 4, CELL = 192;
export async function loadCrowd(url = 'assets/data/crowd.png') { // baked by dev/bake.html
  const t = await new THREE.TextureLoader().loadAsync(url); t.colorSpace = THREE.SRGBColorSpace; t.premultiplyAlpha = true; t.anisotropy = 4; t.userData.keep = 1; return (ATLAS = t);
}
export function crowdAtlas(E) {
  if (ATLAS) return ATLAS;
  const s = new THREE.Scene(), cam = new THREE.OrthographicCamera(-0.42, 0.42, 1.94, 0.74, 0.1, 10), k = new THREE.DirectionalLight('#fff4e4', 2.3), b = new THREE.DirectionalLight('#9fbcff', 1.2); cam.position.z = 4; k.position.set(1.5, 3, 4); b.position.set(-2, 2, -2); s.add(k, b, new THREE.AmbientLight('#b9c6ff', 0.7)); s.environment = E.env; s.environmentIntensity = 0.5;
  const rt = new THREE.WebGLRenderTarget(CW * CELL, CH * CELL * 1.43 | 0, { type: THREE.HalfFloatType, samples: 4, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }), r = E.r, pc = new THREE.Color(), pa = r.getClearAlpha(); r.getClearColor(pc); r.setClearColor(0, 0);
  const R = rng(77), av = new Avatar(); av.blink = 99; s.add(av.root); rt.scissorTest = true; const H = rt.height / CH;
  for (let i = 0; i < CW * CH / 2; i++) {
    const l = randomLook(R); l.height = 1; av.setLook(l);
    for (let p = 0; p < 2; p++) {
      av.setFace(p ? 'laugh' : 'happy'); av.pose.handL.set(...(p ? [0.14, 0.38, 0.1] : [0.02, -0.2, 0.2])); av.pose.handR.set(...(p ? [-0.1, 0.4, 0.12] : [-0.02, -0.18, 0.22])); av.setHands(!!p); av.pose.chestR.z = p ? 0.06 : 0; for (let n = 0; n < 12; n++) av.update(0.05);
      const c = i * 2 + p; rt.viewport.set((c % CW) * CELL, (c / CW | 0) * H, CELL, H); rt.scissor.copy(rt.viewport); r.setRenderTarget(rt); r.render(s, cam);
    }
  }
  r.setRenderTarget(null); r.setClearColor(pc, pa); av.dispose(); return (ATLAS = rt.texture);
}
// seats: [{x,y,z,ry}], mood 0..1 drives the jumping
export function crowd(E, seats, o = {}) {
  const n = seats.length, g = new THREE.InstancedBufferGeometry(), q = new THREE.PlaneGeometry(0.84, 1.2); q.translate(0, 0.6, 0); g.index = q.index; g.setAttribute('position', q.attributes.position); g.setAttribute('uv', q.attributes.uv);
  const a = new Float32Array(n * 4), c = new Float32Array(n * 3); seats.forEach((s, i) => { a.set([s.x, s.y, s.z, s.ry || 0], i * 4); c.set([Math.floor(rand(CW * CH / 2)), Math.random(), rand(0.86, 1.1)], i * 3); });
  g.setAttribute('seat', new THREE.InstancedBufferAttribute(a, 4)); g.setAttribute('who', new THREE.InstancedBufferAttribute(c, 3)); g.instanceCount = n;
  const m = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { map: { value: crowdAtlas(E) }, t: { value: 0 }, mood: { value: 0.15 }, tint: { value: new THREE.Color(o.tint || '#ffffff') }, fogC: { value: new THREE.Color(o.fog || '#000') }, fogN: { value: new THREE.Vector2(...(o.fogN || [900, 1000])) } },
    vertexShader: `attribute vec4 seat;attribute vec3 who;uniform float t,mood;varying vec2 u;varying float d,sh;
      void main(){float ph=t*(5.+who.y*3.)+who.y*40.;float up=step(1.-mood*.85,fract(who.y*7.3+floor(t*.55+who.y*9.)*.37));float j=up*abs(sin(ph))*.2+sin(t*1.4+who.y*30.)*.012;
      float cell=who.x*2.+up;vec2 c=vec2(mod(cell,${CW}.),floor(cell/${CW}.));u=(c+vec2(uv.x*.98+.01,uv.y*.985+.005))/vec2(${CW}.,${CH}.);
      vec3 p=position*who.z;p.x+=sin(ph*.5)*.03*(1.+up)*p.y;float s=sin(seat.w),k=cos(seat.w);vec3 w=vec3(p.x*k,p.y+j,-p.x*s)+seat.xyz;sh=.62+.38*uv.y;vec4 mv=modelViewMatrix*vec4(w,1.);d=-mv.z;gl_Position=projectionMatrix*mv;}`,
    fragmentShader: `uniform sampler2D map;uniform vec3 tint,fogC;uniform vec2 fogN;varying vec2 u;varying float d,sh;void main(){vec4 c=texture2D(map,u);if(c.a<.5)discard;gl_FragColor=vec4(mix(c.rgb/max(c.a,.5)*tint*sh,fogC,smoothstep(fogN.x,fogN.y,d)*.9),1.);}` });
  const x = new THREE.Mesh(g, m); x.frustumCulled = false; x.u = m.uniforms; x.mood = 0.15; x.tick = (dt) => { m.uniforms.t.value += dt; m.uniforms.mood.value += (x.mood - m.uniforms.mood.value) * Math.min(1, dt * 3); }; return x;
}

// ------------------------------------------------------------------ particles
export class Sparks {
  constructor(scene, n = 600) {
    this.n = n; this.i = 0; this.p = []; const g = new THREE.InstancedBufferGeometry(), q = new THREE.PlaneGeometry(1, 1); g.index = q.index; g.setAttribute('position', q.attributes.position); g.setAttribute('uv', q.attributes.uv);
    this.a = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4); this.c = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4); this.s = new THREE.InstancedBufferAttribute(new Float32Array(n * 2), 2); g.setAttribute('pos', this.a); g.setAttribute('col', this.c); g.setAttribute('rt', this.s); g.instanceCount = n;
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, vertexShader: 'attribute vec4 pos,col;attribute vec2 rt;varying vec4 c;varying vec2 u;varying float k;void main(){c=col;u=uv-.5;k=rt.y;float s=sin(rt.x),o=cos(rt.x);vec2 p=mat2(o,s,-s,o)*(position.xy*vec2(1.,k>.5?.55*abs(sin(rt.x*1.7))+.15:1.))*pos.w;vec4 mv=modelViewMatrix*vec4(pos.xyz,1.);mv.xy+=p;gl_Position=projectionMatrix*mv;}',
      fragmentShader: 'varying vec4 c;varying vec2 u;varying float k;void main(){float a=k>.5?1.:smoothstep(.5,.12,length(u));if(a*c.a<.01)discard;gl_FragColor=vec4(c.rgb,a*c.a);}' });
    this.m = new THREE.Mesh(g, m); this.m.frustumCulled = false; this.m.renderOrder = 8; scene.add(this.m); this.col = new THREE.Color();
  }
  add(o) { this.p[this.i] = { life: 1, size: 0.1, vx: 0, vy: 0, vz: 0, g: 0, drag: 0, r: rand(6), vr: 0, grow: 0, flat: 0, a: 1, ...o, t: 0 }; this.col.set(o.color || '#fff').multiplyScalar(o.k || 1); this.p[this.i].c = [this.col.r, this.col.g, this.col.b]; this.i = (this.i + 1) % this.n; }
  burst(x, y, z, n, o = {}) { const { speed = 3, colors = ['#fff'], spread = 1, up = 0, ...r } = o; for (let i = 0; i < n; i++) { const a = rand(6.283), e = Math.acos(rand(-1, 1)), v = speed * rand(0.35, 1); this.add({ x, y, z, vx: Math.sin(e) * Math.cos(a) * v * spread, vy: Math.cos(e) * v + up, vz: Math.sin(e) * Math.sin(a) * v * spread, color: colors[i % colors.length], vr: rand(-9, 9), ...r, size: (r.size || 0.1) * rand(0.6, 1.3), life: (r.life || 0.7) * rand(0.7, 1.2) }); } }
  confetti(x, y, z, n = 120, w = 2) { const C = ['#ff7a1a', '#19c7c0', '#ff4f8b', '#ffc933', '#ffffff', '#7b4fe0']; for (let i = 0; i < n; i++) this.add({ x: x + rand(-w, w), y: y + rand(-0.5, 1.2), z: z + rand(-w, w), vx: rand(-1.4, 1.4), vy: rand(0, 3), vz: rand(-1.4, 1.4), g: 3.2, drag: 1.5, size: rand(0.05, 0.1), life: rand(2.2, 4), color: C[i % 6], flat: 1, vr: rand(-7, 7) }); }
  update(dt) {
    const { a, c, s } = this; for (let i = 0; i < this.n; i++) {
      const p = this.p[i]; if (!p || p.t >= p.life) { if (a.array[i * 4 + 3]) a.array[i * 4 + 3] = 0; continue; }
      p.t += dt; p.vy -= p.g * dt; const d = Math.exp(-p.drag * dt); p.vx *= d; p.vy *= d; p.vz *= d; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.r += p.vr * dt; const k = p.t / p.life; a.array.set([p.x, p.y, p.z, p.size * (1 + p.grow * k)], i * 4); c.array.set([...p.c, p.a * (1 - k * k)], i * 4); s.array.set([p.r, p.flat], i * 2);
    }
    a.needsUpdate = c.needsUpdate = s.needsUpdate = true;
  }
}
// ribbon that follows a moving point (racket, glove, ball)
export class Trail {
  constructor(scene, color, n = 22, w = 0.07, k = 1.6) {
    this.n = n; this.w = w; this.pts = []; this.on = false; const g = this.g = new THREE.BufferGeometry(); this.pa = new THREE.BufferAttribute(new Float32Array(n * 6), 3); this.al = new THREE.BufferAttribute(new Float32Array(n * 2), 1); g.setAttribute('position', this.pa); g.setAttribute('al', this.al); const ix = []; for (let i = 0; i < n - 1; i++) ix.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); g.setIndex(ix);
    this.mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { c: { value: new THREE.Color(color).multiplyScalar(k) } }, vertexShader: 'attribute float al;varying float a;void main(){a=al;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'uniform vec3 c;varying float a;void main(){gl_FragColor=vec4(c*a,a);}' });
    this.m = new THREE.Mesh(g, this.mat); this.m.frustumCulled = false; this.m.renderOrder = 7; scene.add(this.m); this.v = new THREE.Vector3(); this.u = new THREE.Vector3();
  }
  reset() { this.pts.length = 0; }
  update(p, cam, power = 1) {
    this.pts.unshift(p.clone()); if (this.pts.length > this.n) this.pts.pop(); const P = this.pts, A = this.pa.array; for (let i = 0; i < this.n; i++) {
      const q = P[Math.min(i, P.length - 1)], b = P[Math.min(i + 1, P.length - 1)], f = 1 - i / this.n; this.v.subVectors(q, b); this.u.subVectors(cam.position, q).cross(this.v); const L = this.u.length(); this.u.multiplyScalar(L > 1e-6 ? this.w * f / L : 0); A.set([q.x + this.u.x, q.y + this.u.y, q.z + this.u.z, q.x - this.u.x, q.y - this.u.y, q.z - this.u.z], i * 6); this.al.array[i * 2] = this.al.array[i * 2 + 1] = i < P.length - 1 ? f * f * power : 0;
    } this.pa.needsUpdate = this.al.needsUpdate = true;
  }
}
// camera with follow damping and shake
export class Cam {
  constructor(fov = 45) { this.c = new THREE.PerspectiveCamera(fov, 1, 0.05, 600); this.c.userData.fov = fov; this.p = new THREE.Vector3(0, 2, 5); this.l = new THREE.Vector3(); this.sh = 0; this.t = rand(9); this.roll = 0; }
  snap(p, l) { this.p.copy(p); this.l.copy(l); this.apply(0); }
  to(p, l, dt, k = 5, kl = k) { this.p.lerp(p, 1 - Math.exp(-k * dt)); this.l.lerp(l, 1 - Math.exp(-kl * dt)); }
  shake(v) { this.sh = Math.min(1, Math.max(this.sh, v)); }
  apply(dt) { this.t += dt; this.sh = Math.max(0, this.sh - dt * 2.2); const s = this.sh * this.sh * 0.14, t = this.t * 34; this.c.position.copy(this.p).add(new THREE.Vector3(Math.sin(t) * s, Math.sin(t * 1.31 + 1) * s, Math.sin(t * 0.83 + 2) * s)); this.c.lookAt(this.l); this.c.rotateZ(this.roll + Math.sin(t * 1.1) * s * 0.25); }
}
// light pool + soft cone for arena spots
export function beam(scene, from, to, color, r = 1.6, a = 0.1) {
  const d = new THREE.Vector3().subVectors(to, from), L = d.length(), g = new THREE.CylinderGeometry(0.12, r, L, 28, 1, true); g.translate(0, -L / 2, 0);
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { c: { value: new THREE.Color(color) }, a: { value: a } }, vertexShader: 'varying vec2 u;varying vec3 n,v;void main(){u=uv;n=normalize(normalMatrix*normal);vec4 p=modelViewMatrix*vec4(position,1.);v=normalize(-p.xyz);gl_Position=projectionMatrix*p;}', fragmentShader: 'uniform vec3 c;uniform float a;varying vec2 u;varying vec3 n,v;void main(){float e=pow(abs(dot(n,v)),1.6);gl_FragColor=vec4(c*a*e*u.y*u.y,1.);}' });
  const b = new THREE.Mesh(g, m); b.position.copy(from); b.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), d.normalize()); b.renderOrder = 6; scene.add(b); b.u = m.uniforms; return b;
}
// free everything a scene owns (shared kit geometry is kept by the avatar module)
export function disposeScene(s) {
  s.traverse((o) => { if (o.isSkinnedMesh || o.userData.keep) return; if (o.isMesh || o.isInstancedMesh || o.isPoints || o.isLine) { if (!o.userData.sharedGeo) o.geometry?.dispose(); for (const m of [].concat(o.material || [])) { for (const k of ['map', 'emissiveMap', 'roughnessMap', 'bumpMap']) if (m[k]?.isCanvasTexture && !m[k].userData.keep) m[k].dispose(); m.dispose(); } } if (o.isLight && o.shadow?.map) o.shadow.map.dispose(); });
}
