// Move Club cast: loads the sculpted kit, dresses a skeleton, poses it with IK and plays faces.
// Space: metres, y up, the character faces +z and its own left side is +x.
import * as THREE from 'three';

const V3 = THREE.Vector3, Q4 = THREE.Quaternion, M4 = THREE.Matrix4;
let KIT = null;
export const ARM = 0.422;                        // full arm length, shoulder to wrist

// ------------------------------------------------------------------ catalogue
export const SKIN = ['#ffcea8', '#fab686', '#ec9f6e', '#d48654', '#b76d3f', '#93542d', '#703d20', '#4a2716'];
export const HAIRC = ['#1c1512', '#30201a', '#44291e', '#8a5a30', '#c08a45', '#e6c27a', '#a63d22', '#8d8f96', '#ff6fa5', '#3f6fe0'];
export const CLOTH = ['#cf5d08', '#3b8c95', '#ff4f8b', '#ffc933', '#4c6087', '#7b4fe0', '#2fb366', '#e5383b', '#f1f0f2', '#3d3f48', '#8b94a3', '#b98a5e'];
export const EYES = ['#4a2c18', '#7a4a22', '#4f7f3a', '#3778b8', '#6b7683'];
// what each build can wear; the traditional pieces are optional skins, never part of a random or default look
export const HAIRS = { m: ['curls', 'short', 'side', 'spiky', 'buzz', 'afro', 'none'], f: ['waves', 'long', 'bob', 'curly', 'pony', 'bun', 'afro'] };
export const TOPS = { m: ['hoodie', 'tee', 'jacket', 'thobe'], f: ['tee', 'hoodie', 'jacket', 'dress', 'abaya'] };
export const BOTTOMS = ['jeans', 'joggers', 'shorts'];
export const HATS = { m: ['none', 'cap', 'beanie', 'phones', 'ghutra', 'shemagh'], f: ['none', 'cap', 'beanie', 'phones', 'hijab', 'shayla', 'niqab'] };
export const BEARDS = ['none', 'short', 'full', 'mous', 'goat'];
export const GLASSES = ['none', 'clear', 'shades'];
const COVERS = new Set(['hijab', 'shayla', 'niqab', 'ghutra', 'shemagh']);
const ROBES = new Set(['thobe', 'abaya']);

export const BASE = {
  build: 'm', height: 1, skin: 1, hair: 'curls', hairC: 1, eye: 0, lip: 0, freckles: false, top: 'hoodie', topC: 0, topC2: 8, stripe: false, bottom: 'jeans', botC: 9, shoeC: 8, hat: 'none', hatC: 0, beard: 'none', glasses: 'none',
};
// keeps a look valid when the build changes
export function fitLook(l) {
  const L = { ...BASE, ...l }, b = L.build === 'f' ? 'f' : 'm', ok = (list, v) => (list.includes(v) ? v : list[0]);
  return { ...L, build: b, hair: ok(HAIRS[b], L.hair), top: ok(TOPS[b], L.top), hat: ok(HATS[b], L.hat), bottom: ok(BOTTOMS, L.bottom), beard: b === 'm' ? L.beard : 'none' };
}
const pick = (a, r) => a[Math.floor(r() * a.length)];
export function randomLook(r = Math.random) {
  const f = r() < 0.5, b = f ? 'f' : 'm', top = f && r() < 0.18 ? 'dress' : pick(['tee', 'tee', 'hoodie', 'jacket'], r), topC = Math.floor(r() * CLOTH.length);
  return {
    ...BASE, build: b, height: 0.95 + r() * 0.09, skin: Math.floor(r() * 7), hair: pick(HAIRS[b].slice(0, 6), r), hairC: pick([0, 1, 1, 2, 2, 3, 4, 6], r), eye: Math.floor(r() * EYES.length),
    lip: f && r() < 0.5 ? 1 : 0, freckles: r() < 0.12, beard: !f && r() < 0.35 ? pick(['short', 'full', 'mous', 'goat'], r) : 'none', hat: r() < 0.18 ? pick(['cap', 'beanie', 'phones'], r) : 'none', hatC: Math.floor(r() * CLOTH.length),
    glasses: r() < 0.16 ? pick(['clear', 'shades'], r) : 'none', top, topC, topC2: topC === 8 ? 9 : 8, stripe: top === 'tee' && r() < 0.35, bottom: pick(['jeans', 'jeans', 'joggers', 'shorts'], r), botC: pick([9, 4, 4, 10, 11], r), shoeC: pick([8, 8, 0, 1, 9, 7], r),
  };
}

// sports kit in the player's colour; robes and scarves chosen as a skin stay as they are
export const KITC = { '#ff7a1a': 0, '#19c7c0': 1, '#ff4f8b': 2, '#ffc933': 3 };
export function sporty(l, color, white = true) {
  if (['thobe', 'abaya', 'dress'].includes(l.top)) return { ...l }; const c = KITC[color] ?? 5;
  return { ...l, top: 'tee', topC: white ? 8 : c, topC2: white ? c : 8, stripe: false, bottom: 'shorts', botC: white ? c : 9 };
}

// ------------------------------------------------------------------ kit loading
export async function loadKit(base = 'assets/data/') {
  if (KIT) return KIT;
  const [meta, bin] = await Promise.all([fetch(base + 'cast.json').then((r) => r.json()), fetch(base + 'cast.bin').then((r) => r.arrayBuffer())]);
  const geo = {};
  for (const [name, p] of Object.entries(meta.parts)) {
    const g = new THREE.BufferGeometry(), n = p.v;
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(bin, p.pos, n * 3), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(bin, p.nor, n * 4), 4, true));
    g.setAttribute('color', new THREE.BufferAttribute(new Uint8Array(bin, p.ao, n * 4), 4, true));
    if (p.uv !== undefined) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(bin, p.uv, n * 2), 2));
    if (p.ji !== undefined) {
      g.setAttribute('skinIndex', new THREE.BufferAttribute(new Uint8Array(bin, p.ji, n * 4), 4));
      g.setAttribute('skinWeight', new THREE.BufferAttribute(new Uint8Array(bin, p.jw, n * 4), 4, true));
    }
    g.setIndex(new THREE.BufferAttribute(n > 65535 ? new Uint32Array(bin, p.idx, p.i) : new Uint16Array(bin, p.idx, p.i), 1));
    g.computeBoundingSphere();
    geo[name] = g;
  }
  KIT = { skel: meta.skel, geo, variants: new Map() };
  return KIT;
}
const sstep = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
function variant(name, key, fn) {
  const id = name + '|' + key;
  if (!KIT.variants.has(id)) {
    const src = KIT.geo[name], g = src.clone(), p = src.attributes.position.array.slice();
    for (let i = 0; i < p.length; i += 3) fn(p, i);
    g.setAttribute('position', new THREE.BufferAttribute(p, 3));
    KIT.variants.set(id, g);
  }
  return KIT.variants.get(id);
}
// hair tucked under a hat (head design units)
const tuck = (p, i) => {
  const y = p[i + 1], x = p[i] / 0.1425, yy = (y - 1.53) / 0.151, z = (p[i + 2] + 0.01) / 0.154, n = Math.hypot(x, yy, z), w = sstep(1.475, 1.6, y);
  if (n > 0.95 && w > 0) { const s = 1 + (0.95 / n - 1) * w; p[i] *= s; p[i + 1] = 1.53 + (y - 1.53) * s; p[i + 2] = -0.01 + (p[i + 2] + 0.01) * s; }
};

const flatEars = (p, i) => { const ax = Math.abs(p[i]); if (ax > 0.116 && p[i + 2] < 0.04) p[i] = Math.sign(p[i]) * (0.116 + (ax - 0.116) * 0.08); };

// ------------------------------------------------------------------ materials
const patch = (m, { tint = [0.35, 0.3, 0.42], rim = 0.35, stripe = null, grain = 0, soft = [0, 0, 0], strands = 0 } = {}) => {
  m.userData.u = { uTint: { value: new THREE.Vector3(...tint) }, uRim: { value: rim }, uStripe: { value: new THREE.Color(stripe || '#fff') }, uFlash: { value: 0 }, uGrain: { value: grain }, uStrand: { value: strands }, uSoft: { value: new THREE.Vector3(...soft) } };
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, m.userData.u);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vBind; varying vec2 vLock;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvBind = position; vLock = uv;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vBind; varying vec2 vLock; uniform float uStrand; uniform vec3 uTint; uniform float uRim; uniform vec3 uStripe; uniform float uFlash; uniform float uGrain; uniform vec3 uSoft;
        float h3(vec3 p){p=fract(p*.3183+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
        float n3(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z);}`)
      .replace('#include <color_fragment>', `
        #ifdef STRIPED
          float sb = smoothstep(.0,.0025, .0125-abs(mod(vBind.y, .050)-.025)) ;
          diffuseColor.rgb = mix(diffuseColor.rgb, uStripe, sb);
        #endif
        #if defined( USE_COLOR_ALPHA ) || defined( USE_COLOR )
          diffuseColor.rgb *= mix(uTint, vec3(1.), vColor.r);
        #endif
        if (uStrand > 0.) { float k = n3(vec3(vLock.x*46., vLock.y*2.2, 3.)) - .5 + .6*(n3(vec3(vLock.x*110., vLock.y*4., 9.)) - .5); diffuseColor.rgb *= (1. + k*uStrand) * mix(.80, 1.06, smoothstep(.0, .35, vLock.y)); }
        if (uGrain > 0.) { float gd = 1. - smoothstep(.0007, .0030, length(fwidth(vBind))); diffuseColor.rgb *= 1. + (n3(vBind*vec3(620.,420.,620.))-.5+.6*(n3(vBind*170.)-.5)) * uGrain * gd; }`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        float fr = pow(1. - saturate(dot(normal, normalize(vViewPosition))), 3.2);
        totalEmissiveRadiance += (diffuseColor.rgb * .75 + .06) * fr * uRim * smoothstep(-.6, .7, normal.y) + diffuseColor.rgb * uSoft + vec3(1., .9, .8) * uFlash;`);
  };
  m.customProgramCacheKey = () => 'mc' + (m.defines?.STRIPED ? 1 : 0);
  return m;
};
const std = (color, rough = 0.75, o = {}) => patch(new THREE.MeshStandardMaterial({ color, roughness: rough, vertexColors: true, envMapIntensity: 0.6 }), o);

function canvas(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
const texCache = new Map();
const cached = (k, f) => { if (!texCache.has(k)) texCache.set(k, f()); return texCache.get(k); };

const eyeTex = (hex) => cached('eye' + hex, () => canvas(512, 512, (g) => {
  g.fillStyle = '#fdfcfa'; g.fillRect(0, 0, 512, 512);
  const c = new THREE.Color(hex), st = (k) => '#' + c.clone().multiplyScalar(k).getHexString(), RX = 120, RY = 152;
  g.save(); g.translate(256, 256); g.scale(RX / 100, RY / 100); let gr = g.createRadialGradient(0, 34, 10, 0, 0, 100);
  gr.addColorStop(0, st(1.7)); gr.addColorStop(0.6, st(1.15)); gr.addColorStop(0.88, st(0.75)); gr.addColorStop(1, st(0.3)); g.fillStyle = gr; g.beginPath(); g.arc(0, 0, 100, 0, 7); g.fill();
  gr = g.createLinearGradient(0, -100, 0, 60); gr.addColorStop(0, 'rgba(22,11,8,.95)'); gr.addColorStop(0.45, 'rgba(22,11,8,.75)'); gr.addColorStop(1, 'rgba(22,11,8,0)'); g.fillStyle = gr; g.beginPath(); g.arc(0, 0, 100, 0, 7); g.fill();
  gr = g.createRadialGradient(0, -4, 44, 0, -4, 66); gr.addColorStop(0, '#140a08'); gr.addColorStop(1, 'rgba(20,10,8,0)'); g.fillStyle = gr; g.beginPath(); g.arc(0, -4, 66, 0, 7); g.fill(); g.restore();
  g.fillStyle = '#fff'; g.beginPath(); g.ellipse(292, 176, 23, 27, 0.2, 0, 7); g.fill();
}));

// the mouth is a small patch that follows the face; every expression is a drawing on it
const LIPS = [null, '#c9566a', '#b3273d'];
const mouthTex = (kind, lip, dark) => cached(`m${kind}${lip}${dark}`, () => canvas(416, 288, (g) => {
  const L = LIPS[lip], line = dark ? '#3a1613' : '#b2542e', inside = '#5b1420';
  g.lineCap = g.lineJoin = 'round'; g.translate(208, 144); g.scale(...(kind === 'smile' ? [0.92, 0.92] : [1.22, 1.15]));
  const stroke = (w, c, f) => { g.lineWidth = w; g.strokeStyle = c; g.beginPath(); f(); g.stroke(); };
  const open = (w, top, bot, teeth = true, tongue = true) => {
    const p = new Path2D(); p.moveTo(-w, top); p.quadraticCurveTo(0, top + 16, w, top); p.bezierCurveTo(w * 0.86, bot * 0.92, w * 0.42, bot, 0, bot); p.bezierCurveTo(-w * 0.42, bot, -w * 0.86, bot * 0.92, -w, top); p.closePath();
    if (L) { g.lineWidth = 22; g.strokeStyle = L; g.stroke(p); }
    g.fillStyle = inside; g.fill(p); g.save(); g.clip(p);
    if (tongue) { g.fillStyle = '#e8697a'; g.beginPath(); g.ellipse(0, bot + 6, w * 0.6, (bot - top) * 0.42, 0, 0, 7); g.fill(); }
    if (teeth) { g.fillStyle = '#fffdf9'; g.beginPath(); g.moveTo(-w, top - 8); g.lineTo(w, top - 8); g.lineTo(w * 0.86, top + 22); g.quadraticCurveTo(0, top + 46, -w * 0.86, top + 22); g.fill(); }
    g.restore(); if (!L) { g.lineWidth = 6; g.strokeStyle = line; g.stroke(p); }
  };
  const lips = (w, up) => { if (!L) return; g.fillStyle = L; g.beginPath(); g.moveTo(-w, -up * 0.5); g.quadraticCurveTo(-w * 0.35, -22, 0, -10); g.quadraticCurveTo(w * 0.35, -22, w, -up * 0.5); g.quadraticCurveTo(0, 48 + up * 0.4, -w, -up * 0.5); g.fill(); };
  if (kind === 'smile') {
    const soft = dark ? '90,35,25' : '190,84,48'; let gr;
    if (L) { g.fillStyle = L; g.beginPath(); g.moveTo(-112, -26); g.quadraticCurveTo(-40, -22, -14, -12); g.quadraticCurveTo(0, -6, 14, -12); g.quadraticCurveTo(40, -22, 112, -26); g.quadraticCurveTo(0, 92, -112, -26); g.fill(); }
    g.save(); g.scale(1, 0.42); gr = g.createRadialGradient(0, 110, 4, 0, 110, 70); gr.addColorStop(0, `rgba(${soft},.34)`); gr.addColorStop(1, `rgba(${soft},0)`); g.fillStyle = gr; g.fillRect(-90, 30, 180, 160); g.restore();
    const p = new Path2D(); p.moveTo(-148, -42); p.bezierCurveTo(-84, 28, 84, 28, 148, -42); p.bezierCurveTo(86, 19, -86, 19, -148, -42); g.fillStyle = L ? '#6b1524' : line; g.strokeStyle = g.fillStyle; g.lineWidth = 5; g.stroke(p); g.fill(p);
    for (const s of [-1, 1]) { gr = g.createRadialGradient(s * 154, -46, 1, s * 154, -46, 24); gr.addColorStop(0, `rgba(${soft},.28)`); gr.addColorStop(1, `rgba(${soft},0)`); g.fillStyle = gr; g.fillRect(s * 154 - 26, -72, 52, 52); stroke(5, line, () => { g.moveTo(s * 152, -54); g.quadraticCurveTo(s * 156, -43, s * 147, -33); }); }
  }
  else if (kind === 'grin') open(104, -34, 62);
  else if (kind === 'laugh') open(112, -52, 104);
  else if (kind === 'o') { g.fillStyle = inside; g.beginPath(); g.ellipse(0, 12, 36, 48, 0, 0, 7); g.fill(); stroke(L ? 18 : 8, L || line, () => g.ellipse(0, 12, 36, 48, 0, 0, 7)); }
  else if (kind === 'grit') {
    const p = new Path2D(); p.roundRect(-84, -24, 168, 58, 26); g.fillStyle = '#fffdf9'; g.fill(p); g.save(); g.clip(p); stroke(4, '#c9bdb8', () => { g.moveTo(-90, 5); g.lineTo(90, 5); for (const x of [-56, -28, 0, 28, 56]) { g.moveTo(x, -30); g.lineTo(x, 40); } }); g.restore(); g.lineWidth = L ? 14 : 8; g.strokeStyle = L || line; g.stroke(p);
  } else if (kind === 'sad') { lips(66, 0); stroke(9, L ? '#6b1524' : line, () => { g.moveTo(-70, 26); g.quadraticCurveTo(0, -24, 70, 26); }); }
  else if (kind === 'smirk') { lips(76, 10); stroke(9, L ? '#6b1524' : line, () => { g.moveTo(-64, 12); g.quadraticCurveTo(20, 34, 88, -22); }); }
  else { lips(66, 6); stroke(9, L ? '#6b1524' : line, () => { g.moveTo(-62, 4); g.quadraticCurveTo(0, 16, 62, 4); }); }
}));
const blushTex = (freckles, dark, f) => cached(`b${freckles}${dark}${f}`, () => canvas(256, 256, (g) => {
  const c = dark ? '190,60,40' : '244,88,52', spot = (x, y, r, a) => { const gr = g.createRadialGradient(x, y, 1, x, y, r); gr.addColorStop(0, `rgba(${c},${a})`); gr.addColorStop(0.5, `rgba(${c},${a * 0.5})`); gr.addColorStop(1, `rgba(${c},0)`); g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2); };
  const cy = f ? 170 : 160; for (const s of [-1, 1]) spot(128 + s * 82, cy, 44, 0.22); spot(128, f ? 166 : 146, 24, 0.14);
  if (freckles) { g.fillStyle = 'rgba(150,80,45,.55)'; for (const [x, y] of [[-62, 142], [-74, 150], [-52, 152], [-66, 160], [62, 142], [74, 150], [52, 152], [66, 160], [-8, 128], [9, 131]]) { g.beginPath(); g.arc(128 + x, y + 8, 2.4, 0, 7); g.fill(); } }
}));
const shemaghTex = (hex) => cached('sh' + hex, () => {
  const t = canvas(64, 64, (g) => { g.fillStyle = '#fbf8f2'; g.fillRect(0, 0, 64, 64); g.fillStyle = hex; for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) if ((i + j) % 2 === 0) { g.fillRect(i * 16 + 1, j * 16 + 1, 13, 13); } g.fillRect(0, 30, 64, 3); g.fillRect(30, 0, 3, 64); });
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(26, 26); return t;
});
const EYE = { r: 0.046, z: 0.0745, m: { x: 0.063, y: 1.4905, by: 1.549, bx: 0.064 }, f: { x: 0.0698, y: 1.4725, by: 1.543, bx: 0.07 } };
let eyeGeo, lidGeo;
function eyeGeos() {
  if (eyeGeo) return; const R = EYE.r;
  eyeGeo = new THREE.SphereGeometry(R, 48, 32); const p = eyeGeo.attributes.position, uv = eyeGeo.attributes.uv;
  for (let i = 0; i < p.count; i++) p.getZ(i) > -0.004 ? uv.setXY(i, 0.5 + p.getX(i) / (2 * R), 0.5 + p.getY(i) / (2 * R)) : uv.setXY(i, 0.02, 0.5);
  lidGeo = new THREE.SphereGeometry(R + 0.0016, 32, 14, 0, Math.PI * 2, 0, Math.PI / 2);
  lidGeo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(lidGeo.attributes.position.count * 4).fill(0.95), 4));
}

// mouth, brow lift, brow tilt (inner end down = angry), upper lid (0 open, 1 shut)
export const FACES = {
  happy: ['smile', 0.002, 0, 0.04], grin: ['grin', 0.006, 0.02, 0.06], laugh: ['laugh', 0.009, 0.05, 0.5], wow: ['o', 0.013, 0.08, 0],
  focus: ['flat', -0.005, -0.16, 0.2], angry: ['grit', -0.008, -0.3, 0.2], sad: ['sad', 0.003, 0.24, 0.24], hurt: ['grit', -0.004, 0.2, 0.75], cool: ['smirk', 0.004, -0.06, 0.22], ko: ['o', 0.006, 0.25, 0.97],
};

// ------------------------------------------------------------------ pose description
export const makePose = () => ({
  hip: new V3(), hipR: new THREE.Euler(), spineR: new THREE.Euler(), chestR: new THREE.Euler(), neckR: new THREE.Euler(), headR: new THREE.Euler(),
  handL: new V3(0.07, -0.405, 0.05), handR: new V3(-0.07, -0.405, 0.05),                    // from the shoulder, in chest space
  poleL: new V3(0.45, -0.1, -1), poleR: new V3(-0.45, -0.1, -1), twistL: 0, twistR: 0,
  footL: new V3(0.122, 0, 0), footR: new V3(-0.122, 0, 0), yawL: 0.14, yawR: -0.14, pitchL: 0, pitchR: 0, // on the floor, in root space
});
export function copyPose(a, b) { // a <- b
  for (const k in b) { if (typeof b[k] === 'number') a[k] = b[k]; else a[k].copy(b[k]); }
  return a;
}
export function mixPose(a, b, t) { // a moves toward b
  for (const k in b) {
    const x = a[k], y = b[k];
    if (typeof y === 'number') a[k] = x + (y - x) * t;
    else if (y.isEuler) x.set(x.x + (y.x - x.x) * t, x.y + (y.y - x.y) * t, x.z + (y.z - x.z) * t);
    else x.lerp(y, t);
  }
  return a;
}

const _a = new V3(), _b = new V3(), _c = new V3(), _d = new V3(), _u = new V3(), _m1 = new M4(), _m2 = new M4(), _q = new Q4(), _q2 = new Q4(), _qi = new Q4(), X = new V3(1, 0, 0), Y = new V3(0, 1, 0);
function basis(m, d, n) { _c.crossVectors(d, n); return m.makeBasis(d, n, _c); }
class Limb { // two bones with a hinge, posed in model space
  constructor(a, b, e, bend) { // a,b,e: rest joint positions; bend: where the joint points at rest
    this.d1 = new V3().subVectors(b, a); this.l1 = this.d1.length(); this.d1.normalize(); this.d2 = new V3().subVectors(e, b); this.l2 = this.d2.length(); this.d2.normalize();
    const inv = (d) => { const u = bend.clone().addScaledVector(d, -bend.dot(d)).normalize(), n = new V3().crossVectors(u, d).normalize(); return new M4().copy(basis(new M4(), d, n)).transpose(); };
    this.i1 = inv(this.d1); this.i2 = inv(this.d2); this.q1 = new Q4(); this.q2 = new Q4();
  }
  solve(S, T, P) {
    const L1 = this.l1, L2 = this.l2, d = _a.subVectors(T, S); let D = d.length(); if (D < 1e-5) { d.set(0, -1, 0); D = 1; } d.divideScalar(D);
    D = Math.min(L1 + L2 - 0.0012, Math.max(Math.abs(L1 - L2) + 0.07, D));
    const u = _u.copy(P).addScaledVector(d, -P.dot(d)); if (u.lengthSq() < 1e-6) u.set(0, 0, 1).addScaledVector(d, -d.z); u.normalize();
    const ca = (L1 * L1 + D * D - L2 * L2) / (2 * L1 * D), sa = Math.sqrt(Math.max(0, 1 - ca * ca)), n = _d.crossVectors(u, d).normalize();
    const up = _b.copy(d).multiplyScalar(ca).addScaledVector(u, sa); this.q1.setFromRotationMatrix(basis(_m1, up, n).multiply(this.i1));
    const fo = d.multiplyScalar(D).addScaledVector(up, -L1).normalize(); this.q2.setFromRotationMatrix(basis(_m2, fo, n).multiply(this.i2));
  }
}

// ------------------------------------------------------------------ avatar
export class Avatar {
  constructor(look = BASE) {
    eyeGeos(); this.root = new THREE.Group(); this.body = new THREE.Group(); this.root.add(this.body); this.parts = new THREE.Group(); this.headG = new THREE.Group(); this.mats = [];
    this.pose = makePose(); this.face = 'happy'; this.faceT = 0; this.blink = 1 + Math.random() * 3; this.t = Math.random() * 9; this.lid = 0.04; this.by = 0; this.br = 0; this.gaze = new THREE.Vector2(); this.gazeNow = new THREE.Vector2();
    this.gloves = null; this.fists = false; this.setLook(look); this.apply();
  }
  rig(build) {
    if (this.build === build) return; this.build = build; this.skel?.dispose(); this.body.clear(); const K = KIT.skel[build], P = this.pos = {}, list = []; this.B = {};
    for (const [n, p, h] of K.bones) {
      const b = new THREE.Bone(); b.name = n; P[n] = new V3(...h); b.position.copy(P[n]); if (p) b.position.sub(P[p]); (p ? this.B[p] : this.body).add(b); this.B[n] = b; list.push(b);
    }
    const keep = [this.root.position.clone(), this.root.quaternion.clone(), this.root.scale.clone(), this.root.parent]; keep[3]?.remove(this.root); this.root.position.set(0, 0, 0); this.root.quaternion.identity(); this.root.scale.set(1, 1, 1); this.root.updateMatrixWorld(true); this.skel = new THREE.Skeleton(list);
    this.root.position.copy(keep[0]); this.root.quaternion.copy(keep[1]); this.root.scale.copy(keep[2]); keep[3]?.add(this.root);
    this.hipY = P.hips.y; const back = new V3(0, 0, -1), fwd = new V3(0, 0, 1); this.limb = { armL: new Limb(P.armL, P.foreL, P.handL, back), armR: new Limb(P.armR, P.foreR, P.handR, back), legL: new Limb(P.legL, P.shinL, P.footL, fwd), legR: new Limb(P.legR, P.shinR, P.footR, fwd) };
    this.axL = new V3().subVectors(P.handL, P.foreL).normalize(); this.axR = new V3().subVectors(P.handR, P.foreR).normalize(); this.body.add(this.parts);
    const f = K.fit; this.headG.scale.setScalar(f.s); this.headG.position.set(0, f.y, f.z).sub(P.head); this.B.head.add(this.headG); this.footZ = P.footL.z;
  }
  clear() {
    for (const m of this.mats) m.dispose(); this.mats = []; this.parts.clear(); this.headG.clear();
  }
  mat(m) { this.mats.push(m); return m; }
  skin(name, mat, geo = KIT.geo[name]) {
    const m = new THREE.SkinnedMesh(geo, mat); m.bind(this.skel, new M4()); m.frustumCulled = false; m.castShadow = true; m.receiveShadow = true; m.name = name; this.parts.add(m); return m;
  }
  rigid(name, mat, geo = KIT.geo[name], parent = this.headG) {
    const m = new THREE.Mesh(geo, mat); m.castShadow = !mat.transparent; m.receiveShadow = !mat.transparent; m.name = name; parent.add(m); return m;
  }
  setLook(look) {
    this.clear(); const L = this.look = fitLook(look), b = L.build === 'f' ? 'f' : 'm', f = b === 'f', dark = L.skin >= 5, col = (i) => CLOTH[i] || CLOTH[0], N = (n) => `${n}_${b}`; this.rig(b);
    this.root.scale.setScalar(L.height); const E = EYE[b], warm = dark ? [0.05, 0.02, 0.012] : [0.13, 0.062, 0.034];
    const skinO = { tint: dark ? [0.42, 0.24, 0.2] : [0.66, 0.3, 0.2], rim: 0.3, soft: warm }, skinM = this.mat(std(SKIN[L.skin], 0.56, skinO)); this.skinM = skinM;
    const hairM = this.mat(std(HAIRC[L.hairC], 0.66, { tint: [0.30, 0.22, 0.20], rim: 0.30, soft: [0.1, 0.08, 0.07], strands: 0.42 })); hairM.envMapIntensity = 0.45; const capM = this.mat(std(new THREE.Color(HAIRC[L.hairC]).multiplyScalar(0.62), 0.9, { rim: 0 })), c1 = this.mat(std(col(L.topC), 0.9, { tint: [0.5, 0.3, 0.26], rim: 0.08, grain: 0.2 })), c2 = this.mat(std(col(L.topC2), 0.7)), botM = this.mat(std(col(L.botC), 0.92, { tint: [0.5, 0.49, 0.53], rim: 0.12, grain: 0.5 }));
    // head
    this.rigid(N('head'), skinM, COVERS.has(L.hat) ? variant(N('head'), 'ears', flatEars) : undefined); this.eyes = []; this.lids = []; this.brows = [];
    const eyeM = this.mat(new THREE.MeshStandardMaterial({ map: eyeTex(EYES[L.eye]), roughness: 0.75, envMapIntensity: 0 })), lidM = this.mat(std(new THREE.Color(SKIN[L.skin]).multiplyScalar(0.94), 0.6, { ...skinO, rim: 0 })), lashM = this.mat(new THREE.MeshStandardMaterial({ color: '#20120d', roughness: 0.7 })), browM = this.mat(std(new THREE.Color(HAIRC[L.hairC]).multiplyScalar(L.hairC > 4 ? 0.6 : 0.8), 0.8, { rim: 0.1 }));
    for (const s of [1, -1]) {
      const e = new THREE.Mesh(eyeGeo, eyeM); e.position.set(E.x * s, E.y, EYE.z); this.headG.add(e); this.eyes.push(e); const l = new THREE.Mesh(lidGeo, lidM); l.position.copy(e.position); this.headG.add(l); this.lids.push(l);
      const g = new THREE.Group(), w = new THREE.Group(), bm = new THREE.Mesh(KIT.geo[N('brow')], browM); g.position.set(E.bx * s, E.by, 0); bm.position.set(-E.bx, -E.by, 0); w.scale.x = s; w.add(bm); g.add(w); this.headG.add(g); this.brows.push(g);
    }
    this.browY = E.by; this.rigid(N('lash'), lashM).castShadow = false;
    const decal = (o) => this.mat(new THREE.MeshStandardMaterial({ transparent: true, depthWrite: false, roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, ...o }));
    this.rigid(N('face'), decal({ map: blushTex(L.freckles, dark, f) })).renderOrder = 1; this.mouth = this.rigid(N('mouth'), decal({ roughness: 0.5 })); this.mouth.renderOrder = 2;
    const hc = col(L.hatC), cover = COVERS.has(L.hat), robe = ROBES.has(L.top), cloth = { tint: [0.5, 0.3, 0.26], rim: 0.08, grain: 0.2 }, shade = (c, k) => new THREE.Color(c).multiplyScalar(k);
    if (L.hair !== 'none' && !cover) {
      const hat = L.hat === 'cap' || L.hat === 'beanie', g = (n) => (hat && KIT.geo[n] ? variant(n, 'tuck', tuck) : KIT.geo[n]); this.rigid('hair_' + L.hair, hairM, g('hair_' + L.hair)); if (KIT.geo[`hair_${L.hair}_cap`]) this.rigid(`hair_${L.hair}_cap`, capM, g(`hair_${L.hair}_cap`));
      if (L.hair === 'pony') this.rigid('band_pony', c1);
    }
    if (!f && L.beard !== 'none') this.rigid('beard_' + L.beard, L.beard === 'short' ? this.mat(std(new THREE.Color(HAIRC[L.hairC]).lerp(new THREE.Color(SKIN[L.skin]), 0.28), 0.85, { rim: 0.1 })) : this.mat(std(HAIRC[L.hairC], 0.8, { rim: 0.2 })));
    if (L.glasses !== 'none' && L.hat !== 'niqab') { this.rigid(N('glasses'), this.mat(std(L.glasses === 'shades' ? '#16171c' : '#2a2230', 0.35, { rim: 0.2 }))); this.rigid(N('lens'), this.mat(new THREE.MeshStandardMaterial(L.glasses === 'shades' ? { color: '#14161d', roughness: 0.12, metalness: 0.4, envMapIntensity: 1.2 } : { color: '#dff2ff', roughness: 0.08, transparent: true, opacity: 0.16, depthWrite: false }))).renderOrder = 3; }
    if (L.hat === 'cap' || L.hat === 'beanie' || L.hat === 'phones') { const a = { cap: ['cap', 'cap_brim'], beanie: ['beanie', 'beanie_fold'], phones: ['phones', 'phones_cup'] }[L.hat], ph = L.hat === 'phones'; this.rigid(a[0], this.mat(std(ph ? '#22252e' : hc, ph ? 0.4 : 0.85, ph ? {} : cloth))); this.rigid(a[1], this.mat(std(L.hat === 'cap' ? shade(hc, 0.82) : ph ? hc : shade(hc, 0.9), ph ? 0.35 : 0.85, ph ? {} : cloth))); const kids = this.headG.children.slice(-2); if (ph) { const k = { waves: 1.2, long: 1.12, bob: 1.12, curly: 1.36, afro: 1.22 }[L.hair] || 1; for (const m of kids) { m.scale.set(k, L.hair === 'afro' ? 1.1 : 1, 1); if (L.hair === 'afro') m.position.y = -0.13; } } else for (const m of kids) { m.scale.setScalar(1.035); m.position.y = -0.066; } }
    if (f && cover) this.skin(L.hat + '_f', this.mat(std(hc, 0.85, { tint: [0.45, 0.4, 0.45], rim: 0.15 })));
    if (!f && cover) { const t = shemaghTex(hc), m = this.mat(L.hat === 'shemagh' ? patch(new THREE.MeshStandardMaterial({ map: t, roughness: 0.9, vertexColors: true, side: THREE.DoubleSide, envMapIntensity: 0.6 }), { tint: [0.6, 0.52, 0.55] }) : std('#fbf9f5', 0.85, { tint: [0.6, 0.55, 0.6] })); m.side = THREE.DoubleSide; this.skin('ghutra_m', m); this.skin('agal_m', this.mat(std('#17151a', 0.7))); }
    // body and clothes
    const hood = L.top === 'hoodie', jack = L.top === 'jacket', tee = L.top === 'tee' || L.top === 'dress', dress = L.top === 'dress';
    this.skin(N('neck'), skinM); if (!hood && !jack) this.skin(N('arms'), skinM); this.handOpen = this.skin(N('hand_open'), skinM); this.handFist = this.skin(N('hand_fist'), skinM);
    if (hood) { this.skin(N('hoodie'), c1); this.skin(N('hood'), c1); this.skin(N('hoodie_rib'), c1); this.skin(N('hoodie_seam'), this.mat(std(shade(col(L.topC), 0.72), 0.9))); this.skin(N('cord'), c2); this.skin(N('cordtip'), this.mat(new THREE.MeshStandardMaterial({ color: '#efeae6', metalness: 0, roughness: 0.5 }))); }
    if (jack) { const sl = this.mat(std(col(L.topC2), 0.8, cloth)); this.skin(N('jacket'), c1); this.skin(N('jacket_slv'), sl); this.skin(N('jacket_col'), c1); this.skin(N('hoodie_rib'), c1); this.skin(N('jacket_btn'), this.mat(std(col(L.topC2), 0.4))); }
    if (tee) { const t = L.stripe && !dress ? this.mat(std(col(L.topC), 0.9, { ...cloth, stripe: col(L.topC2) })) : c1; if (L.stripe && !dress) { t.defines = { ...t.defines, STRIPED: 1 }; } this.skin(N('tee'), t); this.skin(N('tee_trim'), c1); }
    if (dress) { this.skin('skirt_f', c1).material.side = THREE.DoubleSide; this.skin('belt_f', c2); }
    if (robe) { this.skin(N(L.top), c1); this.skin(N(L.top + '_trim'), L.top === 'abaya' ? this.mat(std(col(L.topC2), 0.6, cloth)) : c1); if (L.top === 'thobe') this.skin('thobe_btn_m', this.mat(std('#e9e4dc', 0.4))); }
    const jeans = L.bottom === 'jeans', bare = dress || (!robe && L.bottom === 'shorts'), belt = f && !hood && !jack;
    if (bare) this.skin(N('legs'), skinM);
    if (!robe && !dress) {
      if (jeans) { this.skin(N('jeans'), botM); if (belt) this.skin(N('waist'), botM); this.skin(N('stitch'), this.mat(std(L.botC === 4 ? '#94745c' : shade(col(L.botC), 1.5).lerp(new THREE.Color('#8a6a50'), 0.5), 0.85))); if (belt) this.skin(N('button'), this.mat(new THREE.MeshStandardMaterial({ color: '#c9b08a', metalness: 0.7, roughness: 0.35 }))); }
      else if (L.bottom === 'joggers') { this.skin(N('joggers'), botM); this.skin(N('joggers_rib'), botM); } else { this.skin(N('shorts'), botM); this.skin(N('shorts_trim'), this.mat(std(L.botC === 8 ? '#3d3f48' : '#f1f0f2', 0.85, cloth))); }
    } else if (robe) { this.skin(N('joggers'), this.mat(std(L.top === 'abaya' ? '#2b2a31' : '#f1eee8', 0.9))); this.skin(N('joggers_rib'), this.mat(std(L.top === 'abaya' ? '#2b2a31' : '#f1eee8', 0.9))); }
    const sm = this.mat(std(col(L.shoeC), 0.55, { tint: [0.78, 0.72, 0.72] })), so = this.mat(std(L.shoeC === 8 ? '#e9e4e4' : '#fbf8f2', 0.6, { tint: [0.5, 0.45, 0.5] })), lace = L.shoeC === 8 ? sm : so; this.skin(N('shoe'), sm); this.skin(N('shoe_over'), sm); this.skin(N('sole'), so); this.skin(N('lace'), lace); this.skin(N(bare ? 'sock' : 'ankle'), f && !bare ? skinM : this.mat(std('#f4f1f2', 0.9)));
    if (this.gloves) this.setGloves(this.gloves); this.setHands(this.fists); this.setFace(this.face, 0); return this;
  }
  setHands(fists) { this.fists = fists; const g = !!this.gloves; this.handOpen.visible = !g && !fists; this.handFist.visible = !g && fists; }
  setGloves(color) {
    for (const m of this.gloveM || []) this.parts.remove(m); this.gloveM = []; this.gloves = color;
    if (color) { const b = this.build, m = this.mat(std(color, 0.28, { tint: [0.42, 0.25, 0.32], rim: 0.5, soft: [0.06, 0.05, 0.05] })), c = this.mat(std('#fbf8f2', 0.5)), d = this.mat(std(new THREE.Color(color).multiplyScalar(0.6), 0.5)); this.gloveM = [this.skin('glove_' + b, m), this.skin('glove_cuff_' + b, c), this.skin('glove_band_' + b, d)]; }
    this.setHands(this.fists);
  }
  setFace(name, hold = 0) { // hold > 0: go back to the resting face after that many seconds
    if (!FACES[name]) return; if (hold) { this.faceT = hold; } else { this.rest = name; this.faceT = 0; }
    this.face = name; this.mouth.material.map = mouthTex(FACES[name][0], this.look.lip, this.look.skin >= 5); this.mouth.material.needsUpdate = true;
  }
  flash(v = 0.5) { this.fl = v; }
  wPos(bone, out = new V3()) { return this.B[bone].getWorldPosition(out); }
  // close the hand around something: dir = where the held thing points (world, unit). Turns the wrist to suit and returns the middle of the fist.
  hold(s, dir, out = new V3()) {
    const hb = this.B['hand' + s], ax = this['ax' + s], K = 'palm' + s; if (this.palmB !== this.build) { this.palmB = this.build; this.palmL = this.palmR = null; }
    if (!this[K]) { const g = this.handFist.geometry.attributes.position, P = this.pos['hand' + s], m = new V3(), v = new V3(); let n = 0; for (let i = 0; i < g.count; i++) { v.fromBufferAttribute(g, i); if (Math.sign(v.x) !== Math.sign(P.x)) continue; v.sub(P); if (v.dot(ax) > 0.035) { m.add(v); n++; } } this[K] = n ? m.divideScalar(n) : ax.clone().multiplyScalar(0.07); }
    hb.quaternion.identity(); hb.updateWorldMatrix(true, false); hb.getWorldQuaternion(_q); const a = _a.copy(ax).applyQuaternion(_q), z = _b.set(0, 0, 1).applyQuaternion(_q), u = _d.copy(dir).addScaledVector(a, -a.dot(dir)), w = 'tw' + s; let t = this[w] || 0;
    if (u.length() > 0.12) t = Math.atan2(_c.crossVectors(z, u).dot(a), z.dot(u)); t = Math.min(1.9, Math.max(-1.9, t)); this[w] = (this[w] || 0) + (t - (this[w] || 0)) * 0.5; hb.quaternion.setFromAxisAngle(ax, this[w]); hb.updateWorldMatrix(false, true); return out.copy(this[K]).applyMatrix4(hb.matrixWorld);
  }
  // world matrices of the body bones are derived from the pose, limbs are solved in model space
  apply() {
    const B = this.B, p = this.pose, P = this.pos; B.hips.position.set(p.hip.x, this.hipY + p.hip.y, p.hip.z); B.hips.quaternion.setFromEuler(p.hipR); B.spine.quaternion.setFromEuler(p.spineR); B.chest.quaternion.setFromEuler(p.chestR); B.neck.quaternion.setFromEuler(p.neckR); B.head.quaternion.setFromEuler(p.headR);
    const qh = B.hips.quaternion, qc = this._qc || (this._qc = new Q4()); qc.copy(qh).multiply(B.spine.quaternion).multiply(B.chest.quaternion);
    const cp = this._cp || (this._cp = new V3()); cp.copy(B.chest.position).applyQuaternion(_q.copy(qh).multiply(B.spine.quaternion)).add(_a.copy(B.spine.position).applyQuaternion(qh)).add(B.hips.position);
    const S = this._S || (this._S = new V3()), T = this._T || (this._T = new V3()), O = this._O || (this._O = new V3());
    for (const s of ['L', 'R']) {
      const L = this.limb['arm' + s]; S.copy(B['arm' + s].position).applyQuaternion(qc).add(cp); T.copy(p['hand' + s]).applyQuaternion(qc).add(S); O.copy(p['pole' + s]).applyQuaternion(qc); L.solve(S, T, O);
      B['arm' + s].quaternion.copy(_qi.copy(qc).invert()).multiply(L.q1); B['fore' + s].quaternion.copy(_qi.copy(L.q1).invert()).multiply(L.q2); B['hand' + s].quaternion.setFromAxisAngle(this['ax' + s], p['twist' + s]);
      const G = this.limb['leg' + s], yaw = p['yaw' + s], pit = p['pitch' + s]; S.copy(B['leg' + s].position).applyQuaternion(qh).add(B.hips.position);
      _q2.setFromAxisAngle(Y, yaw).multiply(_q.setFromAxisAngle(X, pit)); // ankle sits above the sole; a lifted heel pivots on the toes
      const fy = P.footL.y; T.copy(p['foot' + s]).add(_b.set(0, fy, this.footZ).sub(_c.set(0, 0, 0.12)).applyQuaternion(_q2)).add(_c.set(0, 0, 0.12).applyAxisAngle(Y, yaw));
      O.set(Math.sin(yaw) * 0.9, 0, 1).applyQuaternion(qh); O.y = Math.max(O.y, 0); G.solve(S, T, O);
      B['leg' + s].quaternion.copy(_qi.copy(qh).invert()).multiply(G.q1); B['shin' + s].quaternion.copy(_qi.copy(G.q1).invert()).multiply(G.q2); B['foot' + s].quaternion.copy(_qi.copy(G.q2).invert()).multiply(_q2);
    }
  }
  update(dt) {
    this.t += dt; if (this.faceT > 0 && (this.faceT -= dt) <= 0) this.setFace(this.rest || 'happy');
    const F = FACES[this.face], k = 1 - Math.exp(-dt * 16); this.blink -= dt; let lid = F[3]; if (this.blink < 0.13 && this.face !== 'ko') lid = Math.max(lid, 1); if (this.blink < 0) this.blink = 1.6 + Math.random() * 3.4;
    this.lid += (lid - this.lid) * (1 - Math.exp(-dt * 42)); this.by += (F[1] - this.by) * k; this.br += (F[2] - this.br) * k; this.gazeNow.lerp(this.gaze, k);
    for (let i = 0; i < 2; i++) {
      const s = i ? -1 : 1; this.lids[i].rotation.x = -0.82 + this.lid * 1.52; this.eyes[i].rotation.set(-this.gazeNow.y * 0.3, this.gazeNow.x * 0.35 - s * 0.17, 0);
      const b = this.brows[i]; b.position.y = this.browY + this.by; b.rotation.z = -this.br * s;
    }
    if (this.fl > 0) this.fl = Math.max(0, this.fl - dt * 3.5); if (this.fl !== undefined) for (const m of this.mats) if (m.userData.u) m.userData.u.uFlash.value = this.fl;
    this.apply();
  }
  dispose() { this.clear(); this.skel.dispose(); this.root.removeFromParent(); }
}
