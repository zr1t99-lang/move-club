import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { Sfx } from './sfx.js?v=3';
import { Motion } from './motion.js?v=3';

// ------------------------------------------------------------------ basics
const $ = (id) => document.getElementById(id);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const ease = (t) => t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2;
let seed = 7; const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
const pick = (a) => a[Math.floor(rnd() * a.length)];
const R = Math.random;
const DEBUG = /[?&]debug\b/.test(location.search);

const LANE = 1.7, SEG = 8, NSEG = 17, ZFAR = -64, BACK = 48, NARROW = 0.45, ROADW = 6.5 - NARROW * 2;
const ARAB = '"Aref Ruqaa", "Geeza Pro", "Noto Naskh Arabic", serif';

// ------------------------------------------------------------------ renderer, scene
const canvas = $('game');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(68, 1, 0.1, 260);
scene.fog = new THREE.Fog(0xf3dfba, 40, 112);
scene.add(new THREE.HemisphereLight(0xd8ecff, 0xe4b77e, 1.3));
// the afternoon sun from the right: it is the one light that throws shadows on the street
const sun = new THREE.DirectionalLight(0xffe6bd, 1.65); sun.position.set(9, 14, 2); sun.target.position.set(0, 0, -3); scene.add(sun, sun.target);
sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); Object.assign(sun.shadow.camera, { left: -15, right: 15, top: 15, bottom: -15, near: 1, far: 50 }); sun.shadow.bias = -0.0008; sun.shadow.normalBias = 0.03;
const fill = new THREE.DirectionalLight(0xfff1dc, 0.6); fill.position.set(-2, 5, 10); scene.add(fill);
scene.add(new THREE.AmbientLight(0xffe2b8, 0.32));

let onResize = null;
function resize() {
  const w = innerWidth, h = innerHeight; renderer.setSize(w, h, false); camera.aspect = w / h;
  camera.fov = w / h < 0.7 ? 84 : 60; camera.updateProjectionMatrix(); onResize?.();
}
addEventListener('resize', resize); resize();

// ------------------------------------------------------------------ textures: the painted art, and a few drawn on canvases
const maxAniso = renderer.capabilities.getMaxAnisotropy();
function ctex(w, h, draw, { repeat = true, aniso = 4 } = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); draw(g, w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = Math.min(aniso, maxAniso);
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}
function itex(img, { repeat = false, mirror = false, aniso = 8 } = {}) {
  const t = new THREE.Texture(img); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = Math.min(aniso, maxAniso);
  if (repeat) t.wrapS = t.wrapT = mirror ? THREE.MirroredRepeatWrapping : THREE.RepeatWrapping; t.needsUpdate = true; return t;
}
const crop = (img, x, y, w, h, W, H, o) => ctex(W, H, (g) => g.drawImage(img, x, y, w, h, 0, 0, W, H), o);
const hsl = (h, s, l, a = 1) => `hsla(${h},${s}%,${l}%,${a})`;
function speckle(g, w, h, n, col, r = 2) { for (let i = 0; i < n; i++) { g.fillStyle = col(); g.fillRect(R() * w, R() * h, R() * r + 0.5, R() * r + 0.5); } }
function rrect(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }

// where each painted thing sits in its sheet: [x, y, w, h] in pixels
const ATLAS = {
  props: { w: 1536, h: 1024, r: { sackRed: [35, 32, 335, 297], sackYellow: [415, 31, 334, 302], sackOrange: [795, 33, 330, 298], sackGreen: [1174, 33, 326, 299], jar: [54, 349, 301, 324], pot: [440, 395, 255, 269], dallah: [756, 354, 377, 294], stack: [1168, 408, 338, 230], dates: [32, 726, 315, 265], table: [389, 744, 416, 246], lantern: [868, 663, 185, 346], rolls: [1133, 711, 383, 285] } },
  props2: { w: 1536, h: 1024, r: { sign: [26, 7, 342, 301], catRun: [408, 38, 343, 249], catSit: [884, 12, 201, 299], palm: [1184, 8, 327, 319], window: [60, 359, 265, 319], tower: [433, 355, 284, 312], lantern2: [883, 345, 153, 333], crate: [1202, 369, 286, 286], fruit: [9, 736, 359, 255], lamps: [427, 690, 290, 326], canopy: [770, 755, 388, 196], brass: [1177, 696, 349, 303] } },
  people: { w: 1536, h: 1024, r: [[101, 16, 226, 477], [460, 15, 220, 477], [846, 23, 219, 470], [1218, 26, 233, 467], [95, 523, 225, 490], [473, 527, 241, 486], [849, 533, 233, 478], [1262, 592, 174, 421]] },
  rugs: { w: 1280, h: 853, r: [[92, 16, 227, 385], [383, 16, 226, 385], [672, 16, 224, 385], [961, 16, 227, 385], [91, 438, 227, 396], [383, 439, 226, 395], [672, 439, 225, 395], [961, 439, 227, 395]] },
};
// a flat picture of one thing, h metres tall. anchor 0: stands on its base, 1: hangs from its top
function sprGeo(atlas, name, h, anchor = 0) {
  const A = ATLAS[atlas], [x, y, w, hh] = A.r[name], g = new THREE.PlaneGeometry(h * w / hh, h); g.translate(0, h * (0.5 - anchor), 0);
  const u0 = (x + 0.5) / A.w, u1 = (x + w - 0.5) / A.w, v1 = 1 - (y + 0.5) / A.h, v0 = 1 - (y + hh - 0.5) / A.h, a = g.attributes.uv;
  for (let i = 0; i < a.count; i++) a.setXY(i, lerp(u0, u1, a.getX(i)), lerp(v0, v1, a.getY(i)));
  return g;
}

const TX = {}, IMG = {};
function makeTextures() {
  // street: the painted paving; a drawn one stands in if the picture is missing
  TX.road = IMG.road ? itex(IMG.road, { repeat: true, mirror: true }) : ctex(512, 512, (g, w, h) => {
    g.fillStyle = '#8f6c46'; g.fillRect(0, 0, w, h); const rows = 14, rh = h / rows;
    for (let r = 0; r < rows; r++) { let x = (r % 2) * -18; while (x < w) { const sw = 26 + R() * 22; g.fillStyle = hsl(32 + R() * 8, 32 + R() * 14, 58 + R() * 14); rrect(g, x + 2, r * rh + 2, sw - 4, rh - 4, 7); g.fill(); x += sw; } }
    speckle(g, w, h, 2500, () => `rgba(60,35,15,${R() * 0.25})`);
  });
  TX.walk = TX.road.clone(); TX.walk.needsUpdate = true;
  // the lighter stones between the lanes
  TX.band = ctex(32, 128, (g, w, h) => { g.fillStyle = '#b89a6c'; g.fillRect(0, 0, w, h); for (let i = 0; i < 4; i++) { g.fillStyle = hsl(42, 52, 84 + R() * 7); rrect(g, 2, i * 32 + 2, w - 4, 28, 6); g.fill(); g.fillStyle = 'rgba(255,255,255,0.35)'; rrect(g, 4, i * 32 + 3, w - 8, 9, 4); g.fill(); } });
  // soft shade from the awnings, lying over the street
  TX.shade = ctex(256, 512, (g, w, h) => {
    const blob = (x, y, rx, ry, a) => { for (const oy of [-h, 0, h]) { g.save(); g.translate(x, y + oy); g.scale(1, ry / rx); const gr = g.createRadialGradient(0, 0, 0, 0, 0, rx); gr.addColorStop(0, `rgba(64,30,18,${a})`); gr.addColorStop(0.6, `rgba(64,30,18,${a * 0.75})`); gr.addColorStop(1, 'rgba(64,30,18,0)'); g.fillStyle = gr; g.fillRect(-rx, -rx, rx * 2, rx * 2); g.restore(); } };
    blob(262, 70, 120, 90, 0.36); blob(266, 300, 105, 120, 0.33); blob(258, 455, 90, 60, 0.3); blob(-8, 180, 80, 100, 0.26); blob(-6, 400, 70, 70, 0.22);
  });
  TX.wall = IMG.plaster ? itex(IMG.plaster, { repeat: true, mirror: true }) : ctex(256, 256, (g, w, h) => { const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#e9d2a6'); gr.addColorStop(1, '#d4b07c'); g.fillStyle = gr; g.fillRect(0, 0, w, h); speckle(g, w, h, 2000, () => `rgba(120,85,45,${R() * 0.25})`, 3); });
  TX.wood = IMG.planks ? itex(IMG.planks, { repeat: true }) : ctex(256, 256, (g, w, h) => { for (let y = 0; y < h; y += 32) { g.fillStyle = hsl(26, 45, 28 + R() * 12); g.fillRect(0, y, w, 32); g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(0, y, w, 2); } });
  TX.crate = IMG.crate ? itex(IMG.crate) : ctex(256, 256, (g, w, h) => { g.fillStyle = '#9a6a38'; g.fillRect(0, 0, w, h); g.fillStyle = '#6e4420'; g.fillRect(0, 0, w, 26); g.fillRect(0, h - 26, w, 26); g.fillRect(0, 0, 26, h); g.fillRect(w - 26, 0, 26, h); g.save(); g.translate(w / 2, h / 2); g.rotate(Math.atan2(h, w)); g.fillRect(-w * 0.7, -12, w * 1.4, 24); g.restore(); }, { repeat: false });
  TX.lattice = IMG.lattice ? itex(IMG.lattice, { repeat: true }) : ctex(128, 128, (g, w, h) => { g.fillStyle = '#2b1a0e'; g.fillRect(0, 0, w, h); g.strokeStyle = '#8a5a2e'; g.lineWidth = 5; for (let y = 0; y < h; y += 16) for (let x = 0; x < w; x += 16) { g.beginPath(); g.arc(x + 8, y + 8, 5, 0, 7); g.stroke(); } });
  TX.barasti = IMG.barasti ? itex(IMG.barasti, { repeat: true }) : TX.wood;
  const inside = () => ctex(256, 128, (g, w, h) => { g.fillStyle = '#3a2416'; g.fillRect(0, 0, w, h); for (let y = 28; y < h; y += 34) { g.fillStyle = '#5a3a20'; g.fillRect(0, y, w, 5); for (let x = 4; x < w - 10; x += 10 + R() * 14) { g.fillStyle = pick(['#c99a3c', '#a8442e', '#e1c27a', '#6d8a4a', '#8c5a2b', '#d9d0b8']); const bh = 8 + R() * 16; g.fillRect(x, y - bh, 6 + R() * 6, bh); } } }, { repeat: false });
  TX.shop = [1, 2, 3].map((i) => IMG['shop' + i] ? itex(IMG['shop' + i]) : inside());
  for (const k of ['props', 'props2', 'people']) TX[k] = IMG[k] ? itex(IMG[k]) : null;
  TX.rugs = IMG.carpets ? itex(IMG.carpets) : null;
  // single rugs for the rolls on the cart and the rug you duck under
  TX.carpets = IMG.carpets ? ATLAS.rugs.r.map(([x, y, w, h]) => crop(IMG.carpets, x, y, w, h, 256, 432, { repeat: false })) : [0, 1, 2, 3, 4].map((i) => ctex(128, 256, (g, w, h) => {
    const pal = [['#9e1b22', '#e8c37a', '#1d3f6e'], ['#1f4f7a', '#e3b04b', '#8e1f1f'], ['#0f6e6a', '#f0c35a', '#8a1b2b'], ['#7a2a6e', '#e9b23f', '#1d5a4a'], ['#b5481f', '#1e3a5f', '#f0d290']][i];
    g.fillStyle = pal[0]; g.fillRect(0, 0, w, h); g.strokeStyle = pal[1]; g.lineWidth = 6; g.strokeRect(9, 9, w - 18, h - 18); for (let y = 50; y < h - 40; y += 52) { g.fillStyle = pal[1]; g.beginPath(); g.moveTo(w / 2, y - 22); g.lineTo(w / 2 + 34, y); g.lineTo(w / 2, y + 22); g.lineTo(w / 2 - 34, y); g.closePath(); g.fill(); g.fillStyle = pal[2]; g.fillRect(w / 2 - 6, y - 6, 12, 12); }
  }, { repeat: false }));
  TX.burlap = IMG.props ? crop(IMG.props, 115, 205, 180, 95, 256, 128) : ctex(128, 128, (g, w, h) => { g.fillStyle = '#b8935c'; g.fillRect(0, 0, w, h); g.strokeStyle = 'rgba(90,60,25,0.35)'; for (let i = 0; i < w; i += 4) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, h); g.stroke(); g.beginPath(); g.moveTo(0, i); g.lineTo(w, i); g.stroke(); } });
  TX.cloth = [['#2a5fb0', '#f3ead6'], ['#b0302a', '#f3e2bf'], ['#6a2a8a', '#e9c46a'], ['#12807a', '#f6ecd2']].map(([a, b]) => ctex(128, 128, (g, w, h) => { for (let x = 0; x < w; x += 32) { g.fillStyle = a; g.fillRect(x, 0, 18, h); g.fillStyle = b; g.fillRect(x + 18, 0, 14, h); } const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, 'rgba(255,255,255,0.12)'); gr.addColorStop(1, 'rgba(0,0,0,0.14)'); g.fillStyle = gr; g.fillRect(0, 0, w, h); }));
  TX.glow = ctex(128, 128, (g, w, h) => { const gr = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2); gr.addColorStop(0, 'rgba(255,214,120,0.85)'); gr.addColorStop(0.35, 'rgba(255,170,60,0.32)'); gr.addColorStop(1, 'rgba(255,150,40,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, h); }, { repeat: false });
  TX.blob = ctex(128, 128, (g, w, h) => { const gr = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2); gr.addColorStop(0, 'rgba(40,20,5,0.55)'); gr.addColorStop(1, 'rgba(40,20,5,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, h); }, { repeat: false });
  // plain gold coin with a star (no palm)
  TX.coin = ctex(256, 256, (g, w, h) => {
    const c = w / 2; let gr = g.createRadialGradient(c * 0.8, c * 0.7, 10, c, c, c); gr.addColorStop(0, '#fff6b8'); gr.addColorStop(0.5, '#ffcf2e'); gr.addColorStop(1, '#d08f0a'); g.fillStyle = gr; g.beginPath(); g.arc(c, c, c, 0, 7); g.fill();
    g.strokeStyle = '#b97c06'; g.lineWidth = 12; g.beginPath(); g.arc(c, c, c - 22, 0, 7); g.stroke(); g.strokeStyle = 'rgba(255,250,200,0.75)'; g.lineWidth = 4; g.beginPath(); g.arc(c, c, c - 14, 3.4, 5.2); g.stroke();
    const star = (rad, fill) => { g.fillStyle = fill; g.beginPath(); for (let i = 0; i < 16; i++) { const a = i * Math.PI / 8 - Math.PI / 2, r = i % 2 ? rad * 0.56 : rad; g.lineTo(c + Math.cos(a) * r, c + Math.sin(a) * r); } g.closePath(); g.fill(); };
    star(62, '#b97c06'); star(54, '#f2b214'); gr = g.createLinearGradient(0, c - 54, 0, c + 54); gr.addColorStop(0, 'rgba(255,248,190,0.9)'); gr.addColorStop(0.6, 'rgba(255,220,90,0)'); star(46, gr);
  }, { repeat: false });
  TX.ghutra = ctex(128, 128, (g, w, h) => { g.fillStyle = '#f7f1e8'; g.fillRect(0, 0, w, h); g.fillStyle = '#c42b30'; for (let y = 0; y < h; y += 16) for (let x = (y / 16 % 2) * 8; x < w; x += 16) g.fillRect(x, y, 8, 8); g.fillStyle = 'rgba(196,43,48,0.5)'; for (let y = 4; y < h; y += 16) g.fillRect(0, y, w, 2); });
  TX.vest = ctex(128, 64, (g, w, h) => { g.fillStyle = '#a8202a'; g.fillRect(0, 0, w, h); g.fillStyle = '#e2b450'; g.fillRect(0, 0, w, 6); g.fillRect(0, h - 6, w, 6); g.strokeStyle = '#e2b450'; g.lineWidth = 2; for (let x = 8; x < w; x += 16) { g.beginPath(); g.arc(x, h / 2, 5, 0, 7); g.stroke(); } }, { repeat: false });
  TX.sky = ctex(4, 256, (g, w, h) => { const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#1b78dc'); gr.addColorStop(0.5, '#5cb4f4'); gr.addColorStop(0.85, '#cfe6f2'); gr.addColorStop(1, '#f6e6c4'); g.fillStyle = gr; g.fillRect(0, 0, w, h); }, { repeat: false });
}
// hanging shop sign: the painted board with the shop's name written on it
const signTex = {}, signMats = {};
function sign(text) {
  if (signTex[text]) return signTex[text];
  return (signTex[text] = ctex(512, 448, (g, w, h) => {
    let cy = h * 0.67, mw = w * 0.62;
    if (IMG.props2) { const [x, y, sw, sh] = ATLAS.props2.r.sign; g.drawImage(IMG.props2, x, y, sw, sh, 0, 0, w, h); }
    else { g.fillStyle = '#5a3416'; rrect(g, 0, h * 0.3, w, h * 0.7, 14); g.fill(); g.fillStyle = '#ecd7a8'; rrect(g, 16, h * 0.3 + 16, w - 32, h * 0.7 - 32, 8); g.fill(); cy = h * 0.65; mw = w * 0.8; }
    g.fillStyle = '#34190a'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.direction = 'rtl'; let fs = 104; g.font = `700 ${fs}px ${ARAB}`; while (g.measureText(text).width > mw && fs > 24) { fs -= 4; g.font = `700 ${fs}px ${ARAB}`; } g.fillText(text, w * 0.51, cy);
  }, { repeat: false }));
}
const signMat = (text) => signMats[text] || (signMats[text] = Object.assign(cut(sign(text)), { side: THREE.FrontSide }));

// ------------------------------------------------------------------ materials
const M = {};
const lam = (o) => new THREE.MeshLambertMaterial(o);
// a cut-out picture: shown as painted (no scene lighting), smooth edges, no dark fringe
function cut(map) {
  const m = new THREE.MeshBasicMaterial({ map, alphaTest: 0.5, side: THREE.DoubleSide }); m.alphaToCoverage = true;
  m.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n\tdiffuseColor.rgb /= max( diffuseColor.a, 0.3 );'); };
  return m;
}
function makeMaterials() {
  M.road = lam({ map: TX.road }); M.walk = lam({ map: TX.walk, color: 0xe2cdb0 }); M.kerb = lam({ map: TX.wall, color: 0xc9ae8c });
  M.band = lam({ map: TX.band }); M.shade = new THREE.MeshBasicMaterial({ map: TX.shade, transparent: true, depthWrite: false });
  M.wall = lam({ map: TX.wall }); M.wallDark = lam({ map: TX.wall, color: 0xd2b68e });
  M.wood = lam({ map: TX.wood }); M.woodD = lam({ map: TX.wood, color: 0x9a7a60 });
  M.barasti = lam({ map: TX.barasti, side: THREE.DoubleSide }); M.lattice = lam({ map: TX.lattice });
  M.crate = lam({ map: TX.crate }); M.burlap = lam({ map: TX.burlap });
  M.shop = TX.shop.map((t) => new THREE.MeshBasicMaterial({ map: t, color: 0xeadccb }));
  for (const k of ['props', 'props2', 'people', 'rugs']) M[k] = TX[k] ? cut(TX[k]) : null;
  M.carpets = TX.carpets.map((t) => lam({ map: t, side: THREE.DoubleSide, alphaTest: 0.5 }));
  M.cloth = TX.cloth.map((t) => lam({ map: t, side: THREE.DoubleSide }));
  M.brass = lam({ color: 0x8a5e1e, emissive: 0x2a1500 });
  M.spice = [0xc8281e, 0xea7a1a, 0xf2b90f, 0x6f8c2a].map((c) => lam({ color: c }));
  M.dark = new THREE.MeshBasicMaterial({ color: 0x24160c });
  M.glowQ = new THREE.MeshBasicMaterial({ map: TX.glow, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false, side: THREE.DoubleSide });
  M.blob = new THREE.MeshBasicMaterial({ map: TX.blob, transparent: true, depthWrite: false });
  M.coinFace = lam({ map: TX.coin, emissive: 0x6a4a00, emissiveIntensity: 0.6 }); M.coinSide = lam({ color: 0xe0a216, emissive: 0x5a3800 });
  M.wheel = lam({ color: 0x5a3818 });
}

// ------------------------------------------------------------------ merging helper: one mesh per material
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3();
class Kit {
  constructor() { this.parts = new Map(); }
  put(geo, mat, x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
    const g = geo.index ? geo.toNonIndexed() : geo.clone(); _m.compose(_p.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz)), _s.set(sx, sy, sz)); g.applyMatrix4(_m);
    if (!this.parts.has(mat)) this.parts.set(mat, []); this.parts.get(mat).push(g); return this;
  }
  box(mat, w, h, d, x, y, z, rx, ry, rz) { return this.put(new THREE.BoxGeometry(w, h, d), mat, x, y, z, rx, ry, rz); }
  spr(atlas, name, h, x, y, z, ry = 0, anchor = 0, flip = false) { return M[atlas] ? this.put(sprGeo(atlas, name, h, anchor), M[atlas], x, y, z, 0, ry, 0, flip ? -1 : 1, 1, 1) : this; }
  glow(x, y, z, sz = 1.6) { return this.put(new THREE.PlaneGeometry(sz, sz), M.glowQ, x, y, z); }
  build() { const out = []; for (const [mat, gs] of this.parts) { const m = new THREE.Mesh(mergeGeometries(gs), mat); m.matrixAutoUpdate = false; m.updateMatrix(); out.push(m); } return out; }
}
const uvs = (g, su, sv) => { const a = g.attributes.uv; for (let i = 0; i < a.count; i++) a.setXY(i, a.getX(i) * su, a.getY(i) * sv); return g; };
const plane = (w, h, su = 1, sv = 1) => uvs(new THREE.PlaneGeometry(w, h), su, sv);
const lathe = (pts, n = 14) => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), n);
// a strip of cloth sagging between the two sides of the street
function drape(w, d, sag) { const g = new THREE.PlaneGeometry(w, d, 12, 1); g.rotateX(-Math.PI / 2); const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i) / (w / 2); p.setY(i, -sag * (1 - x * x)); } g.computeVertexNormals(); return uvs(g, 5, 1); }
const GEO = {};
function makeGeo() {
  GEO.sack = lathe([[0, 0], [0.28, 0.02], [0.36, 0.2], [0.33, 0.42], [0.27, 0.52], [0.3, 0.56]]);
  GEO.heap = new THREE.SphereGeometry(0.27, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2);
  GEO.blob = new THREE.PlaneGeometry(0.9, 0.6);
}

// ------------------------------------------------------------------ the souq, in recycled slices
const SIGNS = [['بهارات', 'زعفران وهيل'], ['نحاسيات', 'قهوة عربية', 'فوانيس'], ['سجاد', 'أقمشة'], ['فخار', 'تمور'], ['السوق الشعبي', 'عطور وبخور', 'حلويات']];
function lantern(k, x, yTop, z, h = 0.8, alt = false) {
  if (alt) k.spr('props2', 'lantern2', h * 1.25, x, yTop, z, 0, 1); else k.spr('props', 'lantern', h, x, yTop, z, 0, 1);
  k.glow(x, yTop - h * (alt ? 0.78 : 0.6), z + 0.08, h * 2.3);
}
function signAt(k, text, x, yTop, z) {
  const m = signMat(text), g = new THREE.PlaneGeometry(1.75, 1.53); g.translate(0, -0.765, 0);
  k.put(g, m, x, yTop, z); k.put(g, m, x, yTop, z - 0.03, 0, Math.PI); // readable from both ends of the street
}
function sideVariant(s, v) {
  // s = -1 left side, 1 right side; the slice runs z -4..4
  const k = new Kit(), ry = s > 0 ? -Math.PI / 2 : Math.PI / 2, ax = (x) => s * (x - NARROW), tw = -s * 0.42, theme = v % 5;
  const H = 7.3 + rnd() * 2.6, zr = (a, b) => a + rnd() * (b - a);
  // pavement and kerb
  k.put(plane(1.95, SEG, 0.5, 2), M.walk, ax(4.22), 0.1, 0, -Math.PI / 2); k.box(M.kerb, 0.16, 0.13, SEG, ax(3.3), 0.04, 0);
  // the building: the stall's mouth with its painted back wall, plaster above
  k.put(plane(SEG, H - 3.6, 2, (H - 3.6) / 4), M.wall, ax(4.65), 3.6 + (H - 3.6) / 2, 0, 0, ry);
  k.put(plane(SEG - 1.0, 3.6), M.shop[[0, 1, 2, 0, 1][theme]], ax(5.5), 1.8, 0, 0, ry);
  k.put(plane(0.95, SEG), M.dark, ax(5.08), 3.59, 0, Math.PI / 2);
  for (const z of [-3.72, 3.72]) k.box(M.wallDark, 0.9, 3.7, 0.56, ax(5.07), 1.85, z);
  k.box(M.wood, 0.34, 0.3, SEG, ax(4.62), 3.62, 0);
  // upstairs: carved windows, beam ends, the roof line, a wind tower or a palm behind
  const win = 1 + Math.floor(rnd() * 2);
  for (let i = 0; i < win; i++) {
    const z = win === 1 ? zr(-1.4, 1.4) : (i ? 2.0 : -2.0);
    if (M.props2) k.spr('props2', 'window', 2.0, ax(4.58), 4.5, z, ry); else k.put(plane(1.2, 1.6), M.lattice, ax(4.62), 5.5, z, 0, ry);
  }
  for (let z = -3.6; z <= 3.7; z += 0.8) k.put(new THREE.CylinderGeometry(0.08, 0.08, 0.6, 6), M.woodD, ax(4.42), H - 0.85, z, 0, 0, Math.PI / 2);
  for (let z = -3.5; z <= 3.6; z += 1) k.box(M.wall, 0.5, 0.45, 0.5, ax(4.88), H + 0.2, z);
  if (rnd() < 0.3) { const tz = zr(-2, 2); if (M.props2) k.spr('props2', 'tower', 3.8, ax(6.0), H - 0.3, tz); else k.box(M.wall, 1.9, 3.4, 1.9, ax(5.9), H + 1.7, tz); }
  if (rnd() < 0.4) k.spr('props2', 'palm', 7, ax(7.2), H - 4.2, zr(-3, 3), 0, 0, rnd() < 0.5);
  // awning over the stall, on posts
  const cloth = theme === 4 || rnd() < 0.3;
  { const ag = plane(1.7, SEG * 0.96, cloth ? 1 : 0.7, cloth ? 4 : 3); ag.rotateX(-Math.PI / 2); ag.rotateZ(s * 0.3); k.put(ag, cloth ? pick(M.cloth) : M.barasti, ax(3.92), 3.42, 0); }
  k.box(M.wood, 0.1, 0.1, SEG * 0.96, ax(3.12), 3.16, 0);
  for (const z of [-3.5, 3.5]) k.put(new THREE.CylinderGeometry(0.06, 0.07, 3.1, 6), M.wood, ax(3.24), 1.6, z);
  for (const z of [-1.9, 2.1]) lantern(k, ax(3.55), 3.14, z + zr(-0.3, 0.3), 0.6, rnd() < 0.5);
  // beams out over the street: woven banners, lanterns, the shop's sign
  [zr(-3.0, -1.6), zr(0.6, 2.6)].forEach((zb, i) => {
    k.box(M.wood, 2.9, 0.14, 0.14, ax(3.25), 5.3, zb);
    const what = (v + i + (s > 0 ? 1 : 0)) % 3, rug = () => Math.floor(rnd() * 8);
    if (what === 0) { k.spr('rugs', rug(), 2.15, ax(2.6), 5.24, zb + 0.06, 0, 1); lantern(k, ax(3.95), 5.24, zb, 0.8); }
    else if (what === 1) { signAt(k, pick(SIGNS[theme]), ax(2.75), 5.24, zb + 0.06); lantern(k, ax(4.05), 5.24, zb, 0.7, true); }
    else { k.spr('props2', 'lamps', 1.25, ax(2.5), 5.24, zb, 0, 1); if (M.props2) k.glow(ax(2.5), 4.4, zb + 0.1, 1.9); k.spr('rugs', rug(), 1.45, ax(3.95), 5.24, zb + 0.05, 0, 1); }
  });
  // the goods out on the pavement
  const P = (name, h, x, z, y = 0.1, flip = rnd() < 0.5) => k.spr('props', name, h, ax(x), y, z, tw, 0, flip);
  const P2 = (name, h, x, z, y = 0.1) => k.spr('props2', name, h, ax(x), y, z, tw);
  const SACKS = ['sackRed', 'sackYellow', 'sackOrange', 'sackGreen'];
  if (theme === 0) { // spices
    k.box(M.wood, 0.9, 0.42, SEG * 0.8, ax(4.45), 0.3, 0.4);
    for (let i = 0; i < 6; i++) { P(SACKS[(i + v) % 4], 0.82, 3.72, -3.3 + i * 1.18); P(SACKS[(i + v + 2) % 4], 0.74, 4.42, -2.71 + i * 1.18, 0.5); }
  } else if (theme === 1) { // brass, coffee pots, lanterns
    for (const z of [-2.3, 1.3]) P('table', 0.66, 3.85, z, 0.1, false);
    P('dallah', 0.62, 3.85, -2.24, 0.72); P2('brass', 0.66, 3.85, 1.36, 0.72);
    P('jar', 0.9, 3.6, -0.45); P('lantern', 0.7, 4.3, 0.1); P('pot', 0.55, 3.55, 3.1); P('stack', 0.5, 4.35, 3.0);
    k.spr('props2', 'lamps', 1.0, ax(4.05), 3.2, -0.7, 0, 1); if (M.props2) k.glow(ax(4.05), 2.55, -0.62, 1.6);
  } else if (theme === 2) { // carpets and cloth
    for (let i = 0; i < 3; i++) k.spr('rugs', (v + i * 3) % 8, 2.3, ax(4.5), 3.5, -2.5 + i * 2.5, ry, 1);
    P('stack', 0.55, 3.7, -2.9); P('rolls', 0.62, 3.75, -1.6); P('stack', 0.52, 4.3, -0.9); P('rolls', 0.6, 3.7, 0.5);
    for (const x of [3.42, 4.5]) k.box(M.wood, 0.08, 2.3, 0.08, ax(x), 1.25, 2.6); k.box(M.wood, 1.2, 0.08, 0.08, ax(3.96), 2.4, 2.6);
    k.spr('rugs', (v + 5) % 8, 1.95, ax(3.96), 2.36, 2.66, 0, 1); P('stack', 0.5, 3.65, 3.5);
  } else if (theme === 3) { // pottery, dates, fruit
    P('jar', 1.0, 3.65, -3.0); P('pot', 0.62, 4.25, -2.6); P('pot', 0.7, 3.6, -1.7); P('jar', 0.8, 4.3, -1.3);
    k.box(M.crate, 0.8, 0.8, 0.8, ax(3.9), 0.5, 0.3, 0, 0.2); P('dates', 0.6, 3.9, 0.36, 0.9);
    k.box(M.crate, 0.7, 0.7, 0.7, ax(4.0), 0.45, 1.5, 0, -0.15); P2('fruit', 0.6, 4.0, 1.56, 0.8);
    P('dates', 0.62, 3.6, 2.7); P('pot', 0.55, 4.3, 3.3);
  } else { // a bit of everything, and the cat
    k.box(M.crate, 0.9, 0.9, 0.9, ax(3.95), 0.55, -2.6, 0, 0.25); k.box(M.crate, 0.7, 0.7, 0.7, ax(3.9), 1.35, -2.55, 0, -0.2); if (v % 2) P2('catSit', 0.5, 3.9, -2.5, 1.7);
    P2('fruit', 0.62, 3.7, -1.1); P('table', 0.66, 3.9, 0.6, 0.1, false); P2('brass', 0.6, 3.9, 0.66, 0.72);
    P('sackYellow', 0.8, 3.65, 2.1); P('jar', 0.85, 4.35, 2.7); P('sackRed', 0.8, 3.7, 3.3);
  }
  return { meshes: k.build() };
}
function crossVariant(i) { // things strung across the street
  const k = new Kit();
  if (i === 0) { k.box(M.wood, 9.6, 0.3, 0.3, 0, 6.7, 0); k.box(M.woodD, 9.6, 0.18, 0.18, 0, 6.35, 0.25); for (const x of [-1.5, 1.5]) lantern(k, x, 6.26, 0.25, 0.95, x > 0); }
  else if (i === 1) { for (const [z, m, sag] of [[-1.2, 0, 1.1], [1.0, 2, 0.8]]) k.put(drape(9.6, 1.7, sag), M.cloth[m], 0, 7.0, z); }
  else if (i === 2) { for (const [z, m, sag] of [[0, 3, 1.0], [2.2, 1, 0.7]]) k.put(drape(9.6, 1.5, sag), M.cloth[m], 0, 7.1, z); }
  else { k.box(M.woodD, 9.6, 0.07, 0.07, 0, 6.6, 0); for (const x of [-2.6, 0, 2.6]) { k.spr('props2', 'lamps', 1.2, x, 6.6, 0, 0, 1); if (M.props2) k.glow(x, 5.8, 0.1, 1.8); } }
  return { meshes: k.build() };
}

const world = new THREE.Group(); scene.add(world);
const slices = []; let variants = [], crosses = [];
function dressSlice(sl) {
  for (const m of sl.items) sl.g.remove(m); sl.items = [];
  const add = (V) => { for (const m of V.meshes) { const c = new THREE.Mesh(m.geometry, m.material); c.matrixAutoUpdate = false; c.matrix.copy(m.matrix); sl.g.add(c); sl.items.push(c); } };
  add(pick(variants.filter((v) => v.s < 0))); add(pick(variants.filter((v) => v.s > 0))); if (rnd() < 0.4) add(pick(crosses));
}
function buildWorld() {
  for (let v = 0; v < 10; v++) for (const s of [-1, 1]) variants.push({ s, ...sideVariant(s, v) });
  for (let i = 0; i < 4; i++) crosses.push(crossVariant(i));
  for (let i = 0; i < NSEG; i++) { const g = new THREE.Group(); g.position.z = BACK - SEG / 2 - i * SEG; world.add(g); const sl = { g, items: [] }; dressSlice(sl); slices.push(sl); }
  // the street itself, the lighter lane stones, and the shade lying over it
  const flat = (geo, mat, x, y) => { const m = new THREE.Mesh(geo, mat); m.rotation.x = -Math.PI / 2; m.position.set(x, y, -35); scene.add(m); return m; };
  flat(uvs(new THREE.PlaneGeometry(ROADW, 170), ROADW / 3.25, 170 / 3.25), M.road, 0, 0).receiveShadow = true;
  for (const x of [-0.85, 0.85]) flat(uvs(new THREE.PlaneGeometry(0.24, 170), 1, 170 / 0.96), M.band, x, 0.012).receiveShadow = true;
  flat(uvs(new THREE.PlaneGeometry(ROADW, 170), 1, 170 / 16), M.shade, 0, 0.022);
  scene.background = TX.sky;
}
let gateFar, gateBack;
const GLB = {}; const mixers = []; const RAW = {};
async function loadArt() {
  const img = (u) => new Promise((ok) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => { console.warn('missing art', u); ok(null); }; i.src = u; });
  // the rigged 3D characters (Meshy); if they fail to load the game keeps the old drawn hero and flat pictures
  const GL = new GLTFLoader(), glb = (u) => GL.loadAsync(u).catch((e) => { console.warn('3D character failed', u, e); return null; });
  const names = ['gate', 'hammoudi', 'abu', 'road', 'plaster', 'planks', 'lattice', 'barasti', 'crate', 'shop1', 'shop2', 'shop3', 'props', 'props2', 'people', 'carpets'];
  const [hamG, abuG, ...imgs] = await Promise.all([glb('assets/hammoudi.glb'), glb('assets/abu.glb'), ...names.map((n) => img(`assets/${n}.webp`))]);
  names.forEach((n, i) => { IMG[n] = imgs[i]; }); RAW.ham = hamG; RAW.abu = abuG;
}
function addGate() {
  if (!IMG.gate) return; const gm = new THREE.MeshBasicMaterial({ map: itex(IMG.gate), transparent: true, alphaTest: 0.04, fog: false });
  const GW = 23, GH = GW * 325 / 360; gateFar = new THREE.Mesh(new THREE.PlaneGeometry(GW, GH), gm); gateFar.position.set(0, GH / 2 - 1.4, -70); scene.add(gateFar);
  gateBack = gateFar.clone(); gateBack.position.z = 52; gateBack.rotation.y = Math.PI; scene.add(gateBack);
}

// ------------------------------------------------------------------ the rigged 3D characters
function rigged(gltf, height) {
  const model = gltf.scene;
  model.traverse((o) => { if (o.isMesh) { o.material = new THREE.MeshLambertMaterial({ map: o.material.map }); o.frustumCulled = false; o.castShadow = true; } });
  const box = new THREE.Box3().setFromObject(model), s = height / (box.max.y - box.min.y);
  model.scale.setScalar(s); model.position.y = -box.min.y * s;
  model.rotation.y = Math.PI; // the model faces +z; the run goes down the street to -z
  const bones = {}, rest = []; model.traverse((o) => { if (o.isBone) { bones[o.name.replace(/^mixamorig:?/, '')] = o; rest.push([o, o.quaternion.clone(), o.position.clone()]); } });
  const mixer = new THREE.AnimationMixer(model); mixers.push(mixer);
  const clip = (n) => gltf.animations.find((a) => a.name === n) || gltf.animations[0];
  const run = mixer.clipAction(clip('Running')); run.play();
  return { model, mixer, run, walk: mixer.clipAction(clip('Walking')), bones, rest };
}
function heroExtras(root) {
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 0.8), M.blob); shadow.rotation.x = -Math.PI / 2; shadow.position.y = 0.04; root.add(shadow);
  const shield = new THREE.Mesh(new THREE.SphereGeometry(0.95, 24, 16), new THREE.MeshBasicMaterial({ color: 0x5fd0ff, transparent: true, opacity: 0.22, depthWrite: false, blending: THREE.AdditiveBlending })); shield.position.y = 0.85; shield.visible = false; root.add(shield);
  return { shadow, shield };
}
function makeHero3D(c) {
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body); body.add(c.model);
  return { root, body, ...heroExtras(root), run: c.run, c, g3d: true };
}
function makeAbu3D(c) { // stands in for the flat Abu picture: same position (y = picture centre) and opacity handles
  const root = new THREE.Group(); c.model.position.y -= 1.15; root.add(c.model); scene.add(root);
  const mats = []; c.model.traverse((o) => { if (o.isMesh) mats.push(o.material); });
  root.material = { rotation: 0, set opacity(a) { for (const m of mats) { m.transparent = a < 1; m.opacity = a; m.depthWrite = a > 0.98; } }, get opacity() { return mats[0].opacity; } };
  return root;
}

// ---- Hammoudi waiting in the menu: he stands in the street, breathes, looks at you, and his arm follows your hand
const ptr = { x: 0.5, y: 0.45, t: -99 }; // where the player points, 0..1 across the screen (hand through the camera, mouse, or finger)
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _d = new THREE.Vector3(), _u = new THREE.Vector3(), _f = new THREE.Vector3();
const _q1 = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _q3 = new THREE.Quaternion(), _eu = new THREE.Euler();
function turnBone(bone, q) { bone.updateWorldMatrix(true, false); bone.getWorldQuaternion(_q2); bone.parent.getWorldQuaternion(_q3); bone.quaternion.copy(_q3.invert().multiply(_q1.copy(q).multiply(_q2))); }
function aimBone(bone, child, dir) { // swing a bone so that it points along dir (world)
  bone.updateWorldMatrix(true, false); child.updateWorldMatrix(false, false);
  _a.setFromMatrixPosition(bone.matrixWorld); _b.setFromMatrixPosition(child.matrixWorld).sub(_a).normalize(); turnBone(bone, _q1.setFromUnitVectors(_b, dir));
}
function idlePose(h, dt) {
  const B = h.c.bones, t = S.t; if (!B.Hips || !B.LeftArm || !B.RightArm) return;
  for (const [b, q, p] of h.c.rest) { b.quaternion.copy(q); b.position.copy(p); }
  const active = t - ptr.t < 2.2; h.pw = (h.pw || 0) + ((active ? 1 : 0) - (h.pw || 0)) * (1 - Math.exp(-dt * 7));
  // the spot just in front of him that the pointer is over
  _c.set(ptr.x * 2 - 1, 1 - ptr.y * 2, 0.5).unproject(camera).sub(camera.position); _c.multiplyScalar((h.root.position.z - 0.75 - camera.position.z) / (_c.z || 1e-6)).add(camera.position);
  _c.x = clamp(_c.x, -2.2, 2.2); _c.y = clamp(_c.y, 0.25, 2.7);
  if (!h.tg) h.tg = _c.clone(); h.tg.lerp(_c, 1 - Math.exp(-dt * 12)); const tg = h.tg;
  if (tg.x < h.root.position.x - 0.1) h.arm = 'Left'; else if (tg.x > h.root.position.x + 0.1) h.arm = 'Right'; h.arm = h.arm || 'Right';
  // a wave now and then when nobody is pointing
  h.waveT = (h.waveT ?? 1) - dt; if (active) h.waveT = Math.max(h.waveT, 5); if (h.waveT < -2.2) h.waveT = 7 + R() * 5;
  h.ww = (h.ww || 0) + ((h.waveT < 0 ? 1 : 0) - (h.ww || 0)) * (1 - Math.exp(-dt * 8));
  // weight from foot to foot, breathing
  const sway = Math.sin(t * 0.9); B.Hips.position.x += sway * 0.8; B.Hips.position.y -= (1 - Math.cos(t * 1.8)) * 0.2;
  turnBone(B.Hips, _q1.setFromEuler(_eu.set(0, sway * 0.03, sway * 0.018, 'XYZ')));
  if (B.Spine1) turnBone(B.Spine1, _q1.setFromEuler(_eu.set(Math.sin(t * 1.8) * 0.018, 0, -sway * 0.02, 'XYZ')));
  // head: to the pointer, or to the camera
  if (B.Head) {
    B.Head.updateWorldMatrix(true, false); _a.setFromMatrixPosition(B.Head.matrixWorld); _d.copy(camera.position).lerp(tg, h.pw).sub(_a);
    const yaw = clamp(Math.atan2(-_d.x, -_d.z), -0.8, 0.8) * 0.65, pitch = clamp(Math.atan2(_d.y, Math.hypot(_d.x, _d.z)), -0.5, 0.5) * 0.6;
    turnBone(B.Head, _q1.setFromEuler(_eu.set(pitch, yaw, 0, 'YXZ')));
  }
  // arms: hanging loosely, one waving, or one reaching to where the player points (his left arm is on the right of the screen)
  for (const [side, sx] of [['Left', -1], ['Right', 1]]) {
    const up = B[side + 'Arm'], fo = B[side + 'ForeArm'], ha = B[side + 'Hand']; if (!up || !fo || !ha) continue;
    const wP = side === h.arm ? h.pw : 0, wW = side === 'Right' ? h.ww * (1 - h.pw) : 0, sw = Math.sin(t * 1.8 + sx) * 0.03;
    up.updateWorldMatrix(true, false); _c.setFromMatrixPosition(up.matrixWorld); _d.copy(tg).sub(_c).normalize();
    _u.set(sx * 0.17, -1, -0.03 + sw).normalize(); if (wW > 0.001) _u.lerp(_f.set(sx * 0.8, 0.45, -0.25).normalize(), wW); if (wP > 0.001) _u.lerp(_d, wP); aimBone(up, fo, _u.normalize());
    _u.set(sx * 0.1, -1, -0.2).normalize(); if (wW > 0.001) _u.lerp(_f.set(sx * (0.2 + 0.5 * Math.sin(t * 9)), 1, -0.2).normalize(), wW); if (wP > 0.001) _u.lerp(_f.copy(_d).setY(_d.y + 0.2).normalize(), wP); aimBone(fo, ha, _u.normalize());
  }
}

// ------------------------------------------------------------------ Hammoudi from behind, built from simple shapes (only if the 3D file is missing)
function makeHero() {
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  const white = lam({ color: 0xf6f2ea }), skin = lam({ color: 0xd99a70 }), hair = lam({ color: 0x24140c }), brown = lam({ color: 0x6b3e1f }), black = lam({ color: 0x161616 }), gh = lam({ map: TX.ghutra, side: THREE.DoubleSide }), gold = lam({ color: 0xe2b450 });
  const mk = (geo, mat, x = 0, y = 0, z = 0, p = body) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); p.add(m); return m; };
  mk(new THREE.CylinderGeometry(0.2, 0.34, 0.74, 16, 1, true), lam({ color: 0xf6f2ea, side: THREE.DoubleSide }), 0, 0.5, 0);
  mk(new THREE.CylinderGeometry(0.205, 0.2, 0.44, 16), white, 0, 1.07, 0);
  const vest = mk(new THREE.CylinderGeometry(0.218, 0.214, 0.36, 16, 1, true, -1.7, 3.4), lam({ map: TX.vest, side: THREE.DoubleSide }), 0, 1.09, 0);
  mk(new THREE.SphereGeometry(0.19, 18, 14), skin, 0, 1.46, 0); mk(new THREE.SphereGeometry(0.18, 14, 10), hair, 0, 1.43, 0.035);
  mk(new THREE.SphereGeometry(0.218, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.56), gh, 0, 1.47, 0.0);
  for (const y of [1.585, 1.545]) { const t = mk(new THREE.TorusGeometry(0.165, 0.026, 8, 22), black, 0, y, 0.01); t.rotation.x = Math.PI / 2; }
  const drapeG = new THREE.PlaneGeometry(0.5, 0.6, 6, 8); const drape = mk(drapeG, gh, 0, 1.2, 0.2); drape.rotation.x = -0.12; drape.userData.base = drapeG.attributes.position.array.slice();
  const tails = []; for (const sx of [-1, 1]) { const tg = new THREE.PlaneGeometry(0.12, 0.55, 1, 6); tg.translate(0, -0.27, 0); const t = mk(tg, gh, sx * 0.17, 1.42, 0.12); t.rotation.set(-1.0, 0, sx * 0.22); t.userData.sx = sx; tails.push(t); const ts = mk(new THREE.SphereGeometry(0.035, 8, 6), gold, 0, -0.56, 0, t); ts.scale.y = 1.6; }
  mk(new THREE.BoxGeometry(0.2, 0.17, 0.09), brown, 0.27, 0.8, 0.04).rotation.z = 0.15;
  const strap = mk(new THREE.BoxGeometry(0.035, 0.78, 0.02), lam({ color: 0x4a2a14 }), 0.04, 1.0, 0.21); strap.rotation.z = 0.62;
  const limb = (x, y, len, r, mat, endGeo, endMat, endY) => { const p = new THREE.Group(); p.position.set(x, y, 0); body.add(p); mk(new THREE.CylinderGeometry(r, r * 1.08, len, 10), mat, 0, -len / 2, 0, p); if (endGeo) mk(endGeo, endMat, 0, endY, 0, p); return p; };
  const arms = [limb(-0.25, 1.24, 0.42, 0.068, white, new THREE.SphereGeometry(0.065, 10, 8), skin, -0.46), limb(0.25, 1.24, 0.42, 0.068, white, new THREE.SphereGeometry(0.065, 10, 8), skin, -0.46)];
  mk(new THREE.ConeGeometry(0.08, 0.12, 3), lam({ color: 0xc98a2a }), 0, -0.54, -0.02, arms[1]).rotation.x = 0.4;
  const legs = [limb(-0.1, 0.5, 0.42, 0.055, skin, new THREE.BoxGeometry(0.12, 0.045, 0.25), brown, -0.45), limb(0.1, 0.5, 0.42, 0.055, skin, new THREE.BoxGeometry(0.12, 0.045, 0.25), brown, -0.45)];
  for (const l of legs) l.children[1].position.z = -0.04;
  return { root, body, arms, legs, drape, tails, vest, ...heroExtras(root) };
}

// ------------------------------------------------------------------ obstacles, coins, power-ups
const pool = { crate: [], sacks: [], stack: [], cart: [], beam: [] };
function makeObstacle(type) {
  const k = new Kit();
  if (type === 'crate') { k.box(M.crate, 1.15, 0.95, 0.95, 0, 0.475, 0); }
  else if (type === 'sacks') { for (const [x, z, c] of [[-0.36, 0.02, 0], [0.36, 0.06, 2], [0, -0.32, 1]]) { k.put(GEO.sack, M.burlap, x, 0, z, 0, c * 2); k.put(GEO.heap, M.spice[c], x, 0.5, z, 0, 0, 0, 1, 0.75, 1); } }
  else if (type === 'stack') { k.box(M.crate, 1.15, 0.95, 0.95, 0, 0.475, 0); k.box(M.crate, 1.0, 0.85, 0.85, 0.04, 1.38, 0.02, 0, 0.15); k.box(M.crate, 0.7, 0.6, 0.65, -0.1, 2.1, 0, 0, -0.2); }
  else if (type === 'cart') {
    k.box(M.wood, 1.3, 0.16, 2.3, 0, 0.75, 0); k.box(M.wood, 0.08, 0.35, 2.3, -0.62, 0.98, 0); k.box(M.wood, 0.08, 0.35, 2.3, 0.62, 0.98, 0); k.box(M.wood, 1.3, 0.35, 0.08, 0, 0.98, -1.12); k.box(M.wood, 1.3, 0.35, 0.08, 0, 0.98, 1.12);
    for (const x of [-0.72, 0.72]) { k.put(new THREE.CylinderGeometry(0.45, 0.45, 0.08, 16), M.wheel, x, 0.45, 0.35, 0, 0, Math.PI / 2); k.put(new THREE.CylinderGeometry(0.1, 0.1, 0.12, 8), M.brass, x, 0.45, 0.35, 0, 0, Math.PI / 2); }
    k.box(M.wood, 0.08, 0.08, 1.4, -0.45, 0.62, -1.7, 0.25); k.box(M.wood, 0.08, 0.08, 1.4, 0.45, 0.62, -1.7, 0.25);
    for (let i = 0; i < 5; i++) k.put(new THREE.CylinderGeometry(0.17, 0.17, 1.15, 12), M.carpets[i % M.carpets.length], (i % 3 - 1) * 0.36, 1.12 + Math.floor(i / 3) * 0.3, -0.5 + (i % 2) * 0.9, 0, 0, Math.PI / 2);
    k.put(new THREE.CylinderGeometry(0.17, 0.17, 1.15, 12), M.carpets[2], 0, 1.4, 0.6, 0, 0, Math.PI / 2);
  }
  else if (type === 'beam') { // a rail of rugs across the lane: slide under it
    for (const x of [-0.82, 0.82]) k.box(M.wood, 0.12, 2.25, 0.12, x, 1.12, 0);
    k.box(M.wood, 1.8, 0.14, 0.14, 0, 2.2, 0);
    for (const x of [-0.38, 0.38]) k.put(plane(0.72, 1.2), pick(M.carpets), x, 1.56, 0.02);
  }
  const g = new THREE.Group(); for (const m of k.build()) { m.castShadow = true; g.add(m); }
  const sh = new THREE.Mesh(new THREE.PlaneGeometry(type === 'cart' ? 1.8 : 1.5, type === 'cart' ? 2.8 : 1.4), M.blob); sh.rotation.x = -Math.PI / 2; sh.position.y = 0.035; if (type !== 'beam') g.add(sh);
  g.userData.type = type; return g;
}
const OB = { crate: { d: 0.5, kind: 'jump', h: 0.85 }, sacks: { d: 0.45, kind: 'jump', h: 0.6 }, stack: { d: 0.5, kind: 'block' }, cart: { d: 1.2, kind: 'block' }, beam: { d: 0.12, kind: 'duck' } };
const live = { obs: [], coins: [], pows: [], people: [] };
function getOb(type) { const o = pool[type].pop() || makeObstacle(type); o.visible = true; o.rotation.set(0, 0, 0); world.add(o); return o; }
function freeOb(o) { world.remove(o); pool[o.userData.type].push(o); }
let coinGeo; const coinPool = [];
function getCoin() { let c = coinPool.pop(); if (!c) { c = new THREE.Mesh(coinGeo, [M.coinSide, M.coinFace, M.coinFace]); c.rotation.x = Math.PI / 2; } c.visible = true; world.add(c); return c; }
const powTex = {};
function powSprite(kind) {
  if (!powTex[kind]) powTex[kind] = ctex(128, 128, (g, w, h) => { const gr = g.createRadialGradient(64, 64, 10, 64, 64, 64); gr.addColorStop(0, kind === 'shield' ? 'rgba(120,220,255,0.95)' : 'rgba(255,120,120,0.95)'); gr.addColorStop(0.7, kind === 'shield' ? 'rgba(40,140,220,0.7)' : 'rgba(200,40,60,0.7)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, h); g.font = '64px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(kind === 'shield' ? '🛡️' : '🧲', 64, 68); }, { repeat: false });
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: powTex[kind], transparent: true })); s.scale.setScalar(1.1); s.userData.kind = kind; return s;
}

// ------------------------------------------------------------------ game state
const sfx = new Sfx();
const motion = new Motion($('cam'));
const S = {
  phase: 'loading', mode: 'swipe', lives: 3, score: 0, coins: 0, dist: 0, speed: 0, lane: 0, x: 0, y: 0, vy: 0, slide: 0, inv: 0, shield: false, magnet: 0,
  nextRow: 30, rows: 0, abu: 0, t: 0, best: +(localStorage.getItem('souqBest') || 0), bank: +(localStorage.getItem('souqBank') || 0), gateAt: 600, shake: 0, paused: false, lostT: 0, voice: true, hand: false,
};
let hero, spriteHam, spriteAbu, introCoins = [], decor = [];
const LINES_HIT = ['وقف يا ولد!', 'حاسب على السمبوسة أول!', 'تعال تعال، ما بسوي لك شي!', 'يا ساتر، من وين لك هالسرعة؟'];

function say(text, ms = 2200) {
  const b = $('bubble'); b.textContent = text; b.classList.add('on'); clearTimeout(say.t); say.t = setTimeout(() => b.classList.remove('on'), ms);
  if (S.voice && 'speechSynthesis' in window) { try { const u = new SpeechSynthesisUtterance(text); u.lang = 'ar-SA'; u.rate = 1.08; u.pitch = 0.8; const vs = speechSynthesis.getVoices().filter((v) => v.lang?.startsWith('ar')); if (vs.length) u.voice = vs[0]; speechSynthesis.cancel(); speechSynthesis.speak(u); } catch { /* no voice: the bubble is enough */ } }
}
function toast(text, ms = 1400) { const t = $('toast'); t.textContent = text; t.classList.remove('on'); void t.offsetWidth; t.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('on'), ms); }
const fmt = (n) => Math.floor(n).toLocaleString('en-US');

const H0 = {}; const setT = (id, v) => { if (H0[id] !== v) { H0[id] = v; $(id).textContent = v; } };
function hud() {
  setT('score', fmt(S.score)); setT('coins', fmt(S.coins));
  if (H0.lives !== S.lives) { H0.lives = S.lives; $('hearts').innerHTML = [0, 1, 2].map((i) => `<i class="${i < S.lives ? '' : 'off'}">♥</i>`).join(''); }
  $('prog').style.width = `${clamp(1 - (S.gateAt - S.dist) / 600, 0, 1) * 100}%`;
  $('mirror').style.opacity = clamp(S.abu * 1.4, 0, 1); $('mirror').style.transform = `scale(${0.75 + S.abu * 0.35})`;
  const pw = (S.shield ? '<span>🛡️</span>' : '') + (S.magnet > 0 ? `<span>🧲 ${Math.ceil(S.magnet)}</span>` : ''); if (H0.pw !== pw) { H0.pw = pw; $('pw').innerHTML = pw; }
}

// ------------------------------------------------------------------ spawning rows
function spawnRow(z) {
  const lvl = clamp(S.dist / 1400, 0, 1), motionMode = S.mode === 'motion', early = S.dist < (motionMode ? 260 : 120);
  const free = Math.floor(R() * 3) - 1; const lanes = [-1, 0, 1];
  const p = early ? 0.0 : 0.3 + lvl * 0.4;
  const types = motionMode ? ['crate', 'crate', 'sacks', 'cart', 'stack', 'beam'] : ['crate', 'sacks', 'cart', 'stack', 'beam', 'beam', 'cart'];
  const first = lanes.filter((l) => l !== free)[Math.floor(R() * 2)];
  for (const l of lanes) {
    if (l === free) continue; if (l !== first && R() > p) continue;
    const type = pick(types), o = getOb(type); o.position.set(l * LANE, 0, z - (type === 'cart' ? 0.6 : 0)); o.userData.lane = l; o.userData.hit = false; live.obs.push({ o, ...OB[type], type, lane: l });
  }
  // coins: a line in the free lane, or an arc over a crate
  S.rows++;
  if (S.rows % (motionMode ? 14 : 18) === 0) { const s = powSprite(R() < 0.5 ? 'shield' : 'magnet'); s.position.set(free * LANE, 1.0, z); world.add(s); live.pows.push(s); return; }
  const jumpOb = live.obs.find((q) => q.o.position.z === z && q.kind === 'jump');
  if (jumpOb && R() < 0.5) { for (let i = -3; i <= 3; i++) { const c = getCoin(); c.position.set(jumpOb.lane * LANE, 0.8 + 1.1 * Math.cos(i / 3.4 * 1.5), z + i * 0.9); live.coins.push(c); } }
  else if (R() < 0.85) { const n = 4 + Math.floor(R() * 2); for (let i = 0; i < n; i++) { const c = getCoin(); c.position.set(free * LANE, 0.75, z + 3 + i * 1.6); live.coins.push(c); } }
}
function clearRun() {
  for (const q of live.obs) freeOb(q.o); live.obs = []; for (const c of live.coins) { world.remove(c); coinPool.push(c); } live.coins = []; for (const s of live.pows) world.remove(s); live.pows = [];
}
// the crowd: painted people strolling along both edges of the street, and a cat that darts across now and then
function dressPerson(g, away) {
  const u = g.userData; u.q.geometry = u.geos[(away ? 0 : 4) + Math.floor(R() * 4)]; u.v = (away ? -1 : 1) * (0.7 + R() * 0.7);
  g.position.x = (R() < 0.5 ? -1 : 1) * (2.46 + R() * 0.3); u.q.scale.x = R() < 0.5 ? -1 : 1;
}
let cat = null;
function spawnPeople() {
  if (M.people) {
    const geos = ATLAS.people.r.map((_, i) => sprGeo('people', i, i === 7 ? 1.28 : i === 3 ? 1.7 : 1.8));
    for (let i = 0; i < 18; i++) {
      const g = new THREE.Group(), q = new THREE.Mesh(geos[0], M.people), b = new THREE.Mesh(GEO.blob, M.blob); b.rotation.x = -Math.PI / 2; b.position.y = 0.03; g.add(q, b);
      g.userData = { q, geos, ph: R() * 6 }; dressPerson(g, i % 2 === 0); g.position.z = BACK - 4 - i * 7.2 - R() * 3; world.add(g); live.people.push(g);
    }
  }
  if (M.props2) {
    const g = new THREE.Group(), q = new THREE.Mesh(sprGeo('props2', 'catRun', 0.44), M.props2), b = new THREE.Mesh(GEO.blob, M.blob); b.rotation.x = -Math.PI / 2; b.position.y = 0.03; b.scale.setScalar(0.7); g.add(q, b); g.visible = false; world.add(g);
    cat = { g, q, t: 2.5 + R() * 3, on: false, dir: 1 };
  }
}
function crowd(dt, dz) {
  for (const g of live.people) {
    const u = g.userData, w = Math.sin(S.t * 5.5 + u.ph); g.position.z += dz + u.v * dt; u.q.position.y = Math.abs(w) * 0.035; u.q.rotation.z = w * 0.025;
    if (g.position.z > BACK) { g.position.z -= 134; dressPerson(g, R() < 0.5); } else if (g.position.z < BACK - 134) { g.position.z += 134; dressPerson(g, R() < 0.5); }
  }
  if (!cat) return;
  if (!cat.on) { cat.t -= dt; if (cat.t <= 0) { cat.on = true; cat.dir = R() < 0.5 ? -1 : 1; cat.g.position.set(-cat.dir * 2.9, 0, S.phase === 'play' ? -22 - R() * 8 : 3.5 + R() * 4); cat.q.scale.x = cat.dir < 0 ? 1 : -1; cat.g.visible = true; } }
  else { cat.g.position.x += cat.dir * 5 * dt; cat.g.position.z += dz; cat.q.position.y = Math.abs(Math.sin(S.t * 13)) * 0.14; if (Math.abs(cat.g.position.x) > 3.0 || cat.g.position.z > 12) { cat.on = false; cat.g.visible = false; cat.t = 6 + R() * 9; } }
}

// ------------------------------------------------------------------ input
function act(a) {
  if (S.phase !== 'play' || S.paused) return;
  if (a === 'L') { if (S.lane > -1) { S.lane--; sfx.lane(); } }
  else if (a === 'R') { if (S.lane < 1) { S.lane++; sfx.lane(); } }
  else if (a === 'U') { if (S.y <= 0.001) { S.vy = S.mode === 'motion' ? 8.2 : 7.6; S.slide = 0; sfx.jump(); } }
  else if (a === 'D') { if (S.y > 0.05) S.vy = -16; if (S.slide <= 0) sfx.slide(); S.slide = Math.max(S.slide, 0.75); }
}
addEventListener('keydown', (e) => { const k = { ArrowLeft: 'L', KeyA: 'L', ArrowRight: 'R', KeyD: 'R', ArrowUp: 'U', KeyW: 'U', Space: 'U', ArrowDown: 'D', KeyS: 'D' }[e.code]; if (k) { e.preventDefault(); act(k); } if (e.code === 'KeyP' || e.code === 'Escape') togglePause(); });
let tStart = null;
canvas.addEventListener('touchstart', (e) => { const t = e.changedTouches[0]; tStart = { x: t.clientX, y: t.clientY, done: false }; }, { passive: true });
canvas.addEventListener('touchmove', (e) => { if (!tStart || tStart.done) return; const t = e.changedTouches[0], dx = t.clientX - tStart.x, dy = t.clientY - tStart.y; if (Math.hypot(dx, dy) > 28) { tStart.done = true; act(Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 'L' : 'R') : (dy < 0 ? 'U' : 'D')); } }, { passive: true });
canvas.addEventListener('touchend', () => { tStart = null; }, { passive: true });
document.addEventListener('touchmove', (e) => { if (e.target === canvas) e.preventDefault(); }, { passive: false });
let mStart = null; canvas.addEventListener('mousedown', (e) => { mStart = { x: e.clientX, y: e.clientY }; }); addEventListener('mouseup', (e) => { if (!mStart) return; const dx = e.clientX - mStart.x, dy = e.clientY - mStart.y; mStart = null; if (Math.hypot(dx, dy) > 28) act(Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 'L' : 'R') : (dy < 0 ? 'U' : 'D')); });
// the mouse or a finger moves Hammoudi's arm in the menu, the same way the hand through the camera does
for (const ev of ['pointermove', 'pointerdown']) addEventListener(ev, (e) => { ptr.x = e.clientX / innerWidth; ptr.y = e.clientY / innerHeight; ptr.t = S.t; });

// ---- the hand as a pointer: raise your hand in front of the camera, hold it on a button, and it presses it
const hand = { el: null, acc: 0, cool: 0 }, HOLD = 1.1;
function handTick(dt) {
  const cur = $('hcur'), ok = motion.on && motion.hand.on && !S.calibrating && (S.phase === 'menu' || S.paused || $('over').classList.contains('on') || $('set').classList.contains('on'));
  cur.classList.toggle('on', ok);
  if (!ok) { if (hand.el) { hand.el.classList.remove('hov'); hand.el = null; } hand.acc = 0; return; }
  const x = motion.hand.x * innerWidth, y = motion.hand.y * innerHeight; cur.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`;
  ptr.x = motion.hand.x; ptr.y = motion.hand.y; ptr.t = S.t; hand.cool = Math.max(0, hand.cool - dt);
  const hit = hand.cool > 0 ? null : document.elementFromPoint(x, y)?.closest('button'), el = hit && !hit.disabled ? hit : null;
  if (el !== hand.el) { hand.el?.classList.remove('hov'); hand.el = el; hand.acc = 0; el?.classList.add('hov'); }
  if (el) { hand.acc += dt; if (hand.acc >= HOLD) { hand.acc = 0; hand.cool = 0.9; el.classList.remove('hov'); hand.el = null; sfx.init(); sfx.lane(); el.click(); } }
  $('hring').style.strokeDashoffset = (201 * (1 - clamp(hand.acc / HOLD, 0, 1))).toFixed(1);
}
function syncUi() {
  $('bSound').textContent = sfx.muted ? '🔇' : '🔊'; $('sSound').textContent = sfx.muted ? 'الصوت: مقفل 🔇' : 'الصوت: شغّال 🔊';
  $('sHand').textContent = S.hand ? 'التحكم باليد: شغّال ✋' : 'التحكم باليد: مقفل';
  $('bHand').innerHTML = S.hand ? '✋ يدك هي المؤشر<small>أشّر على الزر واثبت ثانية. اضغط هنا للإيقاف</small>' : '🖐️ تحكّم بيدك<small>الكاميرا تشوف يدك وتصير هي المؤشر بالقائمة</small>';
}
async function enableHand(on) {
  if (!on) { S.hand = false; localStorage.removeItem('souqHand'); if (S.phase === 'menu') { motion.stop(); show('pip', false); } syncUi(); return; }
  if (enableHand.busy) return; enableHand.busy = true; $('bHand').innerHTML = 'قاعد أجهّز الكاميرا...<small>أول مرة تاخذ ثواني</small>';
  try {
    await motion.start(); S.hand = true; localStorage.setItem('souqHand', '1');
    const pv = $('pipVid'); pv.srcObject = $('cam').srcObject; pv.play().catch(() => 0); if (S.phase === 'menu') show('pip'); toast('ارفع يدك وأشّر على الزر ✋', 2400);
  } catch (e) {
    S.hand = false; motion.stop(); toast(e?.step === 'camera' ? 'ما قدرت أفتح الكاميرا' : 'ما قدرت أشغّل تتبع اليد', 2400); console.warn('hand control', e);
  }
  enableHand.busy = false; syncUi();
}

// ------------------------------------------------------------------ camera shots
const wide = () => innerWidth / innerHeight > 0.8;
// the menu: Hammoudi stands facing us; on a wide screen he stands to the left and the buttons take the right
function shotFront() {
  if (wide()) return { p: new THREE.Vector3(0.5, 1.3, -3.9), t: new THREE.Vector3(-3.4, 1.0, 6) };
  const H = innerHeight, a = document.querySelector('#menu .tag').getBoundingClientRect(), b = document.querySelector('#menu .mBtns').getBoundingClientRect();
  const top = a.height ? a.bottom : 240, bot = b.height ? b.top : H - 190, g = clamp((bot - top) / H, 0.22, 0.62), vis = 1.9 / (g * 0.92);
  const d = clamp(vis / (2 * Math.tan(camera.fov * Math.PI / 360)), 2.3, 4.6), ly = 0.95 + ((top + bot) / 2 / H - 0.5) * vis, p = new THREE.Vector3(0.3, 1.25, -d), k = (6 + d) / d;
  return { p, t: new THREE.Vector3(p.x - k * p.x, p.y + k * (ly - p.y), 6) };
}
const shotBack = () => wide() ? { p: new THREE.Vector3(S.x * 0.6, 2.45, 4.3), t: new THREE.Vector3(S.x * 0.4, 1.15, -8) } : { p: new THREE.Vector3(S.x * 0.6, 2.8, 4.9), t: new THREE.Vector3(S.x * 0.4, 0.95, -8) };
let tween = null; const camT = new THREE.Vector3();
function moveCam(to, dur, done, over = true) { tween = { from: { p: camera.position.clone(), t: camT.clone() }, to, dur, t: 0, done, over }; }
function placeCam(shot) { camera.position.copy(shot.p); camT.copy(shot.t); camera.lookAt(camT); }
onResize = () => { if (S.phase === 'menu') placeCam(shotFront()); };

// ------------------------------------------------------------------ flow
function show(id, on = true) { $(id).classList.toggle('on', on); }
function setPhase(p) { S.phase = p; document.body.dataset.phase = p; }
function toMenu() {
  setPhase('menu'); clearRun(); S.x = 0; S.lane = 0; S.y = 0; hero.root.visible = !!hero.g3d; hero.body.visible = true; hero.root.position.set(0, 0, 0); hero.waveT = 0.7; spriteHam.position.set(0, 0.95, 0); for (const d of decor) d.visible = true;
  spriteHam.visible = true; spriteAbu.visible = !hero.g3d; spriteHam.material.opacity = spriteAbu.material.opacity = 1; spriteAbu.position.set(0.4, 1.15, 6.5);
  for (const c of introCoins) c.visible = true; show('menu'); placeCam(shotFront()); show('over', false); show('pause', false); show('hud', false); show('set', false);
  $('best').textContent = fmt(S.best); $('bank').textContent = fmt(S.bank); $('mirror').style.opacity = 0; S.abu = 0; sfx.stopMusic();
  if (S.hand && motion.on) show('pip'); else { S.hand = false; motion.stop?.(); show('pip', false); } syncUi();
}
function newRun() {
  Object.assign(S, { lives: 3, score: 0, coins: 0, dist: 0, speed: 0, lane: 0, x: 0, y: 0, vy: 0, slide: 0, inv: 0, shield: false, magnet: 0, nextRow: 34, rows: 0, abu: 0, gateAt: 600, paused: false, lostT: 0 });
  clearRun(); hud();
}
function startIntro() {
  newRun(); show('menu', false); show('over', false); show('set', false); setPhase('intro'); sfx.init(); sfx.bell(); say('وقف يا ولد!', 1800);
  spriteHam.position.set(0, 0.95, 0); spriteAbu.position.set(0.4, 1.15, 11); spriteHam.visible = spriteAbu.visible = true; spriteAbu.material.opacity = 1; for (const c of introCoins) c.visible = false; for (const d of decor) d.visible = false; hero.root.visible = true; hero.body.visible = true; setHeroOpacity(0);
  placeCam(shotFront());
  moveCam(shotBack(), 1.7, () => { show('hud'); countdown(() => { setPhase('play'); sfx.startMusic(); }); });
}
function setHeroOpacity(a) { if (hero.g3d) return; /* the 3D Hammoudi is the same one in every scene, no picture swap */ hero.root.traverse((m) => { if (m.material && m !== hero.shadow && m !== hero.shield) { const ms = Array.isArray(m.material) ? m.material : [m.material]; for (const x of ms) { x.transparent = a < 1; x.opacity = a; } } }); }
function countdown(done) { S.cd = { t: 0, shown: -1, done }; show('count'); }
function countTick(dt) {
  const c = S.cd; if (!c) return; c.t += dt; const i = Math.floor(c.t / 0.65); if (i === c.shown) return; c.shown = i; const el = $('count');
  if (i < 3) { el.textContent = 3 - i; sfx.tone(660, 0.12, { type: 'square', vol: 0.08 }); } else if (i === 3) { el.textContent = 'اركض!'; sfx.tone(990, 0.25, { type: 'square', vol: 0.1 }); } else { show('count', false); S.cd = null; c.done(); return; }
  el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop');
}
function gameOver() {
  setPhase('caught'); sfx.stopMusic(); sfx.bell(); say('حاسب على السمبوسة أول!', 2600);
  spriteHam.position.set(S.x, 0.95, 0); spriteAbu.position.set(S.x + 0.4, 1.15, 9); spriteHam.visible = spriteAbu.visible = true; spriteHam.material.opacity = 0; spriteAbu.material.opacity = 1;
  moveCam({ p: new THREE.Vector3(S.x + 0.7, 1.5, -5.2), t: new THREE.Vector3(S.x, 1.3, 6) }, 1.3, () => {
    S.score = Math.floor(S.score); const nb = S.score > S.best; if (nb) { S.best = S.score; localStorage.setItem('souqBest', S.best); }
    S.bank += S.coins; localStorage.setItem('souqBank', S.bank);
    $('oScore').textContent = fmt(S.score); $('oCoins').textContent = fmt(S.coins); $('oDist').textContent = fmt(S.dist); $('oBest').textContent = nb ? 'رقم قياسي جديد! 🎉' : `أفضل نتيجة: ${fmt(S.best)}`;
    setTimeout(() => { show('over'); show('hud', false); show('pip', false); }, 900);
  });
}
function togglePause(force) { if (S.phase !== 'play') return; S.paused = force ?? !S.paused; show('pause', S.paused); if (S.paused) sfx.stopMusic(); else sfx.startMusic(); }

// ------------------------------------------------------------------ the camera mode screens
async function motionMode() {
  sfx.init(); S.mode = 'motion'; show('menu', false); show('pip', false); show('calib'); $('calMsg').textContent = 'اسمح للكاميرا من النافذة اللي بتطلع'; $('calBar').style.width = '0%'; $('calTips').style.display = 'block'; $('calRetry').style.display = 'none'; $('calSwipe').style.display = 'none'; $('calErr').style.display = 'none';
  try {
    await motion.start((st) => { if (st === 'loading') $('calMsg').textContent = 'قاعد أجهّز تتبع الحركة... (أول مرة تاخذ ثواني)'; });
  } catch (e) {
    const denied = e?.step === 'camera' && (e?.name === 'NotAllowedError' || e?.name === 'SecurityError');
    const why = { camera: 'ما قدرت أفتح الكاميرا.', play: 'الكاميرا انفتحت بس الصورة ما اشتغلت.', library: 'ما قدرت أحمّل مكتبة تتبع الحركة من النت. تأكد من الإنترنت وجرّب مرة ثانية.', wasm: 'ما قدرت أحمّل ملفات تتبع الحركة. تأكد من الإنترنت وجرّب مرة ثانية.', model: 'ما قدرت أشغّل تتبع الحركة على هالجهاز.', frame: 'تتبع الحركة ما قدر يقرا صورة الكاميرا.' }[e?.step] || 'صار خطأ بتشغيل تتبع الحركة.';
    $('calMsg').textContent = denied ? 'الكاميرا مقفلة. اسمح للكاميرا من إعدادات Safari، أو العب بالسحب.' : why + ' تقدر تضغط «جرّب مرة ثانية» أو تلعب بالسحب.';
    const ce = $('calErr'); ce.textContent = String((e?.step || '') + ': ' + (e?.message || e)).slice(0, 220) + (motion.log?.length ? ' | ' + motion.log.join(' | ').slice(0, 300) : ''); ce.style.display = 'block'; $('calTips').style.display = 'none';
    $('calSwipe').style.display = 'inline-block'; $('calRetry').style.display = 'inline-block'; return;
  }
  $('calTips').style.display = 'none'; motion.calibrate(); S.calibrating = true;
  const pv = $('pipVid'); pv.srcObject = $('cam').srcObject; pv.play().catch(() => 0);
}
function calibTick() {
  if (!S.calibrating) return; const c = motion.cal, cv = $('calSk'); const r = cv.getBoundingClientRect(); if (cv.width !== Math.round(r.width)) { cv.width = Math.round(r.width); cv.height = Math.round(r.height); } motion.draw(cv);
  if (c) { const msgs = { none: 'ما أشوفك. اوقف قدام الكاميرا 👀', close: 'ارجع لورا شوي، أبي أشوفك من راسك لركبك', far: 'قرّب شوي', goright: 'تحرّك شوي لليمين، خلك بالنص', goleft: 'تحرّك شوي لليسار، خلك بالنص', hips: 'ارجع لورا لين يبين خصرك', ok: 'ممتاز! اثبت مكانك...' }; $('calMsg').textContent = msgs[c.msg] || msgs.none; $('calBar').style.width = `${c.prog * 100}%`; }
  for (const e of motion.take()) if (e.t === 'ready') { S.calibrating = false; $('calMsg').textContent = 'جاهز! 🎉'; sfx.power(); setTimeout(() => { show('calib', false); show('pip'); startIntro(); }, 700); }
}

// ------------------------------------------------------------------ main loop
const clock = new THREE.Clock(); let fpsT = 0, fpsN = 0, fps = 60;
function update(dt) {
  const t = S.t += dt;
  if (!S.paused) for (const m of mixers) m.update(dt);
  // camera tween (an arc over the runner when going between the front and the back)
  if (tween) {
    tween.t += dt; const k = ease(clamp(tween.t / tween.dur, 0, 1)), a = tween.from, b = tween.to;
    camera.position.lerpVectors(a.p, b.p, k); if (tween.over) camera.position.y += Math.sin(k * Math.PI) * 4.2; camT.lerpVectors(a.t, b.t, k); camera.lookAt(camT);
    if (S.phase === 'intro') { const f = clamp((k - 0.3) / 0.35, 0, 1); spriteHam.material.opacity = 1 - f; setHeroOpacity(f); spriteAbu.material.opacity = 1 - clamp((k - 0.15) / 0.4, 0, 1); spriteAbu.position.z = lerp(11, 6, clamp(k / 0.5, 0, 1)); }
    if (S.phase === 'caught') { const f = clamp((k - 0.25) / 0.4, 0, 1); spriteHam.material.opacity = f; setHeroOpacity(1 - f); spriteAbu.position.z = lerp(9, 1.6, k); }
    if (tween.t >= tween.dur) { const d = tween.done; tween = null; if (S.phase === 'intro') { spriteHam.visible = spriteAbu.visible = false; setHeroOpacity(1); } if (S.phase === 'caught' && !hero.g3d) hero.root.visible = false; d?.(); }
  }
  // menu: a little life in the key-art shot
  if (S.phase === 'menu' || S.phase === 'over' || S.phase === 'caught' || S.phase === 'intro') {
    const b = Math.abs(Math.sin(t * 7)); spriteHam.position.y = 0.95 + b * 0.07; spriteAbu.position.y = 1.15 + Math.abs(Math.sin(t * 6 + 1)) * 0.06; spriteAbu.material.rotation = Math.sin(t * 6) * 0.04; spriteHam.material.rotation = Math.sin(t * 7) * 0.03;
    for (const c of introCoins) { c.rotation.z = t * 2.5 + c.userData.ph; c.position.y = c.userData.y + Math.sin(t * 2 + c.userData.ph) * 0.08; }
  }
  // body tracking
  if (motion.on) {
    motion.tick(performance.now());
    if (S.phase === 'play' && S.mode === 'motion') {
      for (const e of motion.take()) { if (e.t === 'lane') { if (e.lane !== S.lane) sfx.lane(); S.lane = e.lane; } else if (e.t === 'jump') act('U'); else if (e.t === 'duck') act('D'); }
      if (motion.crouch && S.slide < 0.3) S.slide = 0.3;
      if (!motion.seen) { S.lostT += dt; if (S.lostT > 0.8 && !S.paused) { togglePause(true); $('pauseMsg').textContent = 'ما أشوفك! ارجع قدام الكاميرا وبنكمل'; S.autoPaused = true; } } else { S.lostT = 0; if (S.paused && S.autoPaused) { S.autoPaused = false; $('pauseMsg').textContent = 'وقفة'; togglePause(false); } }
    } else if (!S.calibrating) motion.take();
    const pip = $('pipSk'); if ((S.mode === 'motion' && S.phase === 'play') || (S.hand && S.phase === 'menu')) { if (pip.width !== 108) { pip.width = 108; pip.height = 144; } motion.draw(pip); }
  }
  handTick(dt); calibTick(); countTick(dt);
  if (S.phase !== 'play' || S.paused) { if (!S.paused) crowd(dt, 0); animHero(dt, false); return; }

  // speed and distance
  const vmax = S.mode === 'motion' ? 17 : 23, base = S.mode === 'motion' ? 9.5 : 11;
  S.speed = Math.min(lerp(S.speed || base, Math.min(vmax, base + S.dist * 0.008), 1 - Math.exp(-dt * 0.8)), vmax);
  const dz = S.speed * dt; S.dist += dz; S.score += dz * 1.5;
  // the world slides towards the camera
  for (const sl of slices) { sl.g.position.z += dz; if (sl.g.position.z > BACK + SEG / 2) { sl.g.position.z -= NSEG * SEG; dressSlice(sl); } }
  TX.road.offset.y += dz / 3.25; TX.band.offset.y += dz / 0.96; TX.shade.offset.y += dz / 16;
  crowd(dt, dz);
  S.nextRow -= dz; if (S.nextRow <= 0) { const lvl = clamp(S.dist / 1400, 0, 1); spawnRow(ZFAR); S.nextRow = S.mode === 'motion' ? lerp(30, 19, lvl) : lerp(24, 14, lvl); }
  // runner
  S.x += (S.lane * LANE - S.x) * (1 - Math.exp(-dt * 14));
  S.vy -= (S.mode === 'motion' ? 21 : 23) * dt; S.y = Math.max(0, S.y + S.vy * dt); if (S.y === 0 && S.vy < 0) S.vy = 0;
  S.slide = Math.max(0, S.slide - dt); S.inv = Math.max(0, S.inv - dt); S.magnet = Math.max(0, S.magnet - dt); S.abu = Math.max(0, S.abu - dt * 0.22);
  const sliding = S.slide > 0 && S.y < 0.3;
  // obstacles
  for (let i = live.obs.length - 1; i >= 0; i--) {
    const q = live.obs[i], o = q.o; o.position.z += dz;
    if (!o.userData.hit && Math.abs(o.position.z) < q.d + 0.3 && Math.abs(o.position.x - S.x) < 0.95) {
      const pass = q.kind === 'jump' ? S.y > q.h - 0.12 : q.kind === 'duck' ? sliding : false;
      if (!pass) { o.userData.hit = true; hurt(q); }
    }
    if (o.position.z > 14) { freeOb(o); live.obs.splice(i, 1); }
  }
  // coins
  for (let i = live.coins.length - 1; i >= 0; i--) {
    const c = live.coins[i]; c.position.z += dz; c.rotation.z = t * 4 + i;
    if (S.magnet > 0 && c.position.z > -16 && c.position.z < 1) { const k = 1 - Math.exp(-dt * 9); c.position.x += (S.x - c.position.x) * k; c.position.y += (S.y + 0.8 - c.position.y) * k; c.position.z += (0 - c.position.z) * k * 0.5; }
    if (Math.abs(c.position.z) < 0.7 && Math.abs(c.position.x - S.x) < 0.75 && Math.abs(c.position.y - (S.y + 0.75)) < 0.95) { S.coins++; S.score += 10; sfx.coin(); world.remove(c); coinPool.push(c); live.coins.splice(i, 1); continue; }
    if (c.position.z > 10) { world.remove(c); coinPool.push(c); live.coins.splice(i, 1); }
  }
  for (let i = live.pows.length - 1; i >= 0; i--) {
    const s = live.pows[i]; s.position.z += dz; s.position.y = 1.0 + Math.sin(t * 4) * 0.15;
    if (Math.abs(s.position.z) < 0.8 && Math.abs(s.position.x - S.x) < 0.9) { sfx.power(); if (s.userData.kind === 'shield') { S.shield = true; toast('درع السوق 🛡️'); } else { S.magnet = 12; toast('مغناطيس الفلوس 🧲'); } world.remove(s); live.pows.splice(i, 1); continue; }
    if (s.position.z > 10) { world.remove(s); live.pows.splice(i, 1); }
  }
  if (S.dist >= S.gateAt) { S.gateAt += 600; S.score += 500; sfx.gate(); toast('عديت البوابة! +500'); }
  animHero(dt, true, sliding);
  // follow camera
  const sb = shotBack(); camera.position.lerp(sb.p, 1 - Math.exp(-dt * 6)); camT.lerp(sb.t, 1 - Math.exp(-dt * 6));
  if (S.shake > 0) { S.shake -= dt; camera.position.x += (R() - 0.5) * S.shake * 0.6; camera.position.y += (R() - 0.5) * S.shake * 0.6; }
  camera.lookAt(camT);
  hud();
}
function hurt(q) {
  if (S.inv > 0) return;
  if (S.shield) { S.shield = false; S.inv = 1; sfx.shieldPop(); toast('الدرع حماك!'); q.o.visible = false; return; }
  S.lives--; S.inv = 1.6; S.speed *= 0.72; S.abu = 1; S.shake = 0.35; sfx.hit(); setTimeout(() => sfx.bell(), 120); q.o.visible = q.kind !== 'block';
  if (navigator.vibrate) navigator.vibrate(120);
  if (S.lives <= 0) { hud(); gameOver(); return; }
  say(pick(LINES_HIT)); hud();
}
function animHero(dt, running, sliding = false) {
  if (!hero.root.visible) return; const h = hero; h.root.position.set(S.x, S.y, 0);
  if (h.g3d) {
    // in the menu he stands and waits; everywhere else the running clip, faster with speed, held mid-stride in the air
    const idle = S.phase === 'menu'; if (idle !== !!h.idle) { h.idle = idle; if (idle) h.run.stop(); else h.run.reset().play(); }
    if (idle) { h.root.rotation.set(0, 0, 0); h.body.rotation.x = 0; h.body.position.set(0, 0, 0); h.body.visible = true; h.shadow.position.y = 0.04; h.shadow.scale.setScalar(1); h.shield.visible = false; idlePose(h, dt); return; }
    const air = S.y > 0.02;
    h.run.timeScale = S.phase === 'caught' ? 0.45 : !running ? 1 : air ? 0.12 : clamp(0.55 + S.speed * 0.045, 0.9, 1.6);
    const sl = sliding ? 1 : 0; h.sl = (h.sl || 0) + (sl - (h.sl || 0)) * (1 - Math.exp(-dt * 18));
    h.body.rotation.x = h.sl * 1.15; h.body.position.y = h.sl * 0.05; h.body.position.z = -h.sl * 0.95; // feet first, leaning back, still in frame
    h.root.rotation.z = -(S.lane * LANE - S.x) * 0.12; h.root.rotation.y = (S.lane * LANE - S.x) * -0.08;
    h.shadow.position.y = -S.y + 0.04; h.shadow.scale.setScalar(1 - Math.min(0.5, S.y * 0.3));
    h.shield.visible = S.shield; if (S.shield) h.shield.material.opacity = 0.16 + Math.sin(S.t * 8) * 0.06;
    h.body.visible = S.phase === 'play' && S.inv > 0 ? Math.floor(S.t * 14) % 2 === 0 : true;
    if (GLB.abu) GLB.abu.run.timeScale = S.phase === 'caught' && !tween ? 0.35 : 1;
    return;
  }
  const ph = (h.ph = (h.ph || 0) + dt * (running ? 1.9 + S.speed * 0.28 : 9));
  const air = S.y > 0.02;
  const sw = air ? 0 : Math.sin(ph), legA = air ? -0.9 : sw * 0.95, armA = air ? -2.2 : -sw * 0.85;
  h.legs[0].rotation.x = legA; h.legs[1].rotation.x = air ? 0.5 : -legA; h.arms[0].rotation.x = armA; h.arms[1].rotation.x = air ? -2.0 : -armA * 0.9 - 0.3;
  h.arms[0].rotation.z = air ? -0.3 : -0.12; h.arms[1].rotation.z = air ? 0.3 : 0.12;
  h.body.position.y = air ? 0 : Math.abs(Math.cos(ph)) * 0.07;
  const sl = sliding ? 1 : 0; h.sl = (h.sl || 0) + (sl - (h.sl || 0)) * (1 - Math.exp(-dt * 18));
  h.body.rotation.x = -0.16 + h.sl * 1.05; h.body.position.y -= h.sl * 0.42; h.body.position.z = h.sl * 0.35;
  h.root.rotation.z = -(S.lane * LANE - S.x) * 0.12; h.root.rotation.y = (S.lane * LANE - S.x) * -0.08;
  // ghutra in the wind
  const g = h.drape.geometry.attributes.position, b = h.drape.userData.base; for (let i = 0; i < g.count; i++) { const y = b[i * 3 + 1], f = clamp((0.3 - y) / 0.6, 0, 1); g.setZ(i, b[i * 3 + 2] + f * f * (0.25 + Math.sin(ph * 1.3 + b[i * 3] * 6 + y * 5) * 0.08)); } g.needsUpdate = true;
  for (const tl of h.tails) tl.rotation.x = -1.25 + Math.sin(ph * 1.6 + tl.userData.sx) * 0.25;
  h.shadow.position.y = -S.y + 0.04; h.shadow.scale.setScalar(1 - Math.min(0.5, S.y * 0.3));
  h.shield.visible = S.shield; if (S.shield) h.shield.material.opacity = 0.16 + Math.sin(S.t * 8) * 0.06;
  h.body.visible = S.inv > 0 ? Math.floor(S.t * 14) % 2 === 0 : true;
}
function loop() {
  requestAnimationFrame(loop); const dt = Math.min(clock.getDelta(), 0.05);
  if (S.phase !== 'loading') update(dt);
  renderer.render(scene, camera);
  fpsN++; fpsT += dt; if (fpsT > 1) { fps = fpsN / fpsT; fpsN = 0; fpsT = 0; if (DEBUG) $('souqDbg').textContent = `fps ${fps.toFixed(0)} | pose ${motion.ms.toFixed(0)}ms | d ${motion.d.toFixed(2)} rise ${motion.rise.toFixed(2)} lane ${motion.lane} crouch ${motion.crouch} | hand ${motion.hand.on ? motion.hand.x.toFixed(2) + ',' + motion.hand.y.toFixed(2) : '-'} | calls ${renderer.info.render.calls} tris ${renderer.info.render.triangles}`; }
}

// ------------------------------------------------------------------ boot
async function boot() {
  const fontWait = Promise.race([Promise.all([document.fonts.load(`700 64px "Aref Ruqaa"`), document.fonts.load('800 20px Cairo')]).catch(() => 0), new Promise((r) => setTimeout(r, 2500))]);
  await Promise.all([fontWait, loadArt()]);
  makeTextures(); makeMaterials(); makeGeo(); coinGeo = new THREE.CylinderGeometry(0.33, 0.33, 0.08, 28);
  if (RAW.ham && RAW.abu) { GLB.ham = rigged(RAW.ham, 1.72); GLB.abu = rigged(RAW.abu, 2.2); }
  buildWorld(); addGate(); spawnPeople();
  hero = GLB.ham ? makeHero3D(GLB.ham) : makeHero(); scene.add(hero.root); hero.root.visible = false;
  const sm = (img, h, aspect) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: img ? itex(img) : null, transparent: true })); s.scale.set(h * aspect, h, 1); scene.add(s); return s; };
  spriteHam = sm(IMG.hammoudi, 1.85, 530 / 600); spriteHam.position.set(0, 0.95, 0);
  if (hero.g3d) spriteHam.material.visible = false; // the 3D Hammoudi plays every scene himself
  spriteAbu = GLB.abu ? makeAbu3D(GLB.abu) : sm(IMG.abu, 2.3, 496 / 600);
  // a few coins hanging in the air behind him, and the stall boxes of the key art beside the start
  for (const [x, y, z] of [[1.3, 0.9, 2.4], [1.45, 0.95, 3.8], [1.55, 0.9, 5.2], [-1.5, 1.2, 2.0]]) { const c = new THREE.Mesh(coinGeo, [M.coinSide, M.coinFace, M.coinFace]); c.rotation.x = Math.PI / 2; c.position.set(x, y, z); c.userData = { ph: R() * 6, y }; scene.add(c); introCoins.push(c); }
  for (const [type, x, z] of [['stack', 2.2, 3.4], ['cart', -2.0, 9]]) { const o = makeObstacle(type); o.position.set(x, 0, z); o.scale.setScalar(0.9); world.add(o); decor.push(o); }
  if (M.props2) { const c = new THREE.Mesh(sprGeo('props2', 'catSit', 0.46), M.props2); c.position.set(-1.25, 0, 0.9); world.add(c); decor.push(c); }
  $('loading').classList.add('gone'); toMenu(); loop.started || loop(); loop.started = true;
  // the hand pointer comes back by itself if it was on last time and the camera is already allowed
  if (localStorage.getItem('souqHand') === '1') navigator.permissions?.query({ name: 'camera' }).then((p) => { if (p.state === 'granted' && S.phase === 'menu') enableHand(true); }).catch(() => 0);
}
// buttons
$('bMotion').onclick = () => motionMode();
$('bSwipe').onclick = () => { S.mode = 'swipe'; startIntro(); };
$('bHand').onclick = () => enableHand(!S.hand);
$('calSwipe').onclick = () => { show('calib', false); S.mode = 'swipe'; S.calibrating = false; S.hand = false; motion.stop(); startIntro(); };
$('calRetry').onclick = () => { $('calRetry').style.display = 'none'; motionMode(); };
$('calBack').onclick = () => { show('calib', false); S.calibrating = false; toMenu(); };
$('bPause').onclick = () => togglePause();
$('bResume').onclick = () => { S.autoPaused = false; togglePause(false); };
$('bQuit').onclick = () => { show('pause', false); S.paused = false; toMenu(); };
$('bAgain').onclick = () => { show('over', false); if (S.mode === 'motion' && motion.on) { show('pip'); motion.lane = 0; } startIntro(); };
$('bMenu').onclick = () => toMenu();
const setSound = () => { sfx.setMuted(!sfx.muted); S.voice = !sfx.muted; syncUi(); };
$('bSound').onclick = setSound; $('sSound').onclick = setSound;
$('bSet').onclick = () => show('set'); $('sClose').onclick = () => show('set', false); $('sHand').onclick = () => enableHand(!S.hand);
for (const id of ['sens', 'sens2']) $(id).oninput = (e) => { motion.sens = +e.target.value; $('sens').value = $('sens2').value = e.target.value; };
if (DEBUG) $('souqDbg').style.display = 'block';
window.__souq = { S, act, startIntro, motion, toMenu, live, ptr, fakeHand: (x, y, on = true) => { motion.on = true; motion.tick = () => 0; Object.assign(motion.hand, { x, y, on, lost: 0 }); } };
boot().catch((e) => { $('loading').innerHTML = `<p>صار خطأ بالتحميل 😕<br><small>${String(e).slice(0, 160)}</small></p>`; console.error(e); });
