import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Sfx } from './sfx.js';
import { Motion } from './motion.js';

// ------------------------------------------------------------------ basics
const $ = (id) => document.getElementById(id);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const ease = (t) => t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2;
let seed = 7; const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
const pick = (a) => a[Math.floor(rnd() * a.length)];
const R = Math.random;
const DEBUG = /[?&]debug\b/.test(location.search);

const LANE = 1.7, SEG = 8, NSEG = 17, ZFAR = -64, BACK = 48;
const ARAB = '"Aref Ruqaa", "Geeza Pro", "Noto Naskh Arabic", serif';

// ------------------------------------------------------------------ renderer, scene
const canvas = $('game');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(68, 1, 0.1, 260);
scene.fog = new THREE.Fog(0xead7b2, 34, 104);
scene.add(new THREE.HemisphereLight(0xcfe8ff, 0xd8b07a, 1.25));
const sun = new THREE.DirectionalLight(0xfff0d0, 1.9); sun.position.set(-6, 12, 5); scene.add(sun);
scene.add(new THREE.AmbientLight(0xffe2b8, 0.35));

function resize() {
  const w = innerWidth, h = innerHeight; renderer.setSize(w, h, false); camera.aspect = w / h;
  camera.fov = w / h < 0.7 ? 78 : 60; camera.updateProjectionMatrix();
}
addEventListener('resize', resize); resize();

// ------------------------------------------------------------------ textures drawn on canvases
const maxAniso = renderer.capabilities.getMaxAnisotropy();
function ctex(w, h, draw, { repeat = true, aniso = 4 } = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); draw(g, w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = Math.min(aniso, maxAniso);
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}
const hsl = (h, s, l, a = 1) => `hsla(${h},${s}%,${l}%,${a})`;
function speckle(g, w, h, n, col, r = 2) { for (let i = 0; i < n; i++) { g.fillStyle = col(); g.fillRect(R() * w, R() * h, R() * r + 0.5, R() * r + 0.5); } }
function rrect(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }

const TX = {};
function makeTextures() {
  // road: warm cobbles with lighter stone bands between the lanes, like the picture
  TX.road = ctex(512, 512, (g, w, h) => {
    g.fillStyle = '#8f6c46'; g.fillRect(0, 0, w, h);
    const rows = 14, rh = h / rows;
    for (let r = 0; r < rows; r++) { let x = (r % 2) * -18; while (x < w) { const sw = 26 + R() * 22; g.fillStyle = hsl(32 + R() * 8, 32 + R() * 14, 58 + R() * 14); rrect(g, x + 2, r * rh + 2, sw - 4, rh - 4, 7); g.fill(); g.fillStyle = 'rgba(255,240,210,0.18)'; rrect(g, x + 4, r * rh + 3, sw - 10, rh * 0.35, 5); g.fill(); x += sw; } }
    for (const u of [0.367, 0.633]) { const cx = u * w; for (let r = 0; r < 18; r++) { g.fillStyle = hsl(40, 45, 80 + R() * 8); rrect(g, cx - 10, r * (h / 18) + 3, 20, h / 18 - 6, 4); g.fill(); } }
    speckle(g, w, h, 2500, () => `rgba(60,35,15,${R() * 0.25})`);
  });
  TX.walk = ctex(256, 256, (g, w, h) => { g.fillStyle = '#7a5b3b'; g.fillRect(0, 0, w, h); for (let y = 0; y < h; y += 32) for (let x = (y / 32 % 2) * 20; x < w; x += 40) { g.fillStyle = hsl(30, 25, 48 + R() * 12); g.fillRect(x + 2, y + 2, 36, 28); } speckle(g, w, h, 900, () => `rgba(40,25,10,${R() * 0.3})`); });
  TX.wall = ctex(512, 512, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#e9d2a6'); gr.addColorStop(1, '#d4b07c'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 70; i++) { g.fillStyle = `rgba(${150 + R() * 60},${110 + R() * 40},${60 + R() * 30},${0.08 + R() * 0.1})`; g.beginPath(); g.ellipse(R() * w, R() * h, 20 + R() * 60, 10 + R() * 30, R() * 3, 0, 7); g.fill(); }
    speckle(g, w, h, 4000, () => `rgba(120,85,45,${R() * 0.25})`, 3);
    g.strokeStyle = 'rgba(110,75,40,0.35)'; g.lineWidth = 1.5; for (let i = 0; i < 6; i++) { g.beginPath(); let x = R() * w, y = R() * h; g.moveTo(x, y); for (let k = 0; k < 5; k++) { x += (R() - 0.5) * 30; y += R() * 20; g.lineTo(x, y); } g.stroke(); }
  });
  TX.wood = ctex(256, 256, (g, w, h) => { for (let y = 0; y < h; y += 32) { g.fillStyle = hsl(26, 45, 28 + R() * 12); g.fillRect(0, y, w, 32); g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(0, y, w, 2); for (let k = 0; k < 6; k++) { g.strokeStyle = `rgba(255,220,170,${0.05 + R() * 0.06})`; g.beginPath(); g.moveTo(0, y + R() * 32); g.bezierCurveTo(w * 0.3, y + R() * 32, w * 0.7, y + R() * 32, w, y + R() * 32); g.stroke(); } } });
  TX.crate = ctex(256, 256, (g, w, h) => {
    g.fillStyle = '#9a6a38'; g.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 43) { g.fillStyle = hsl(28, 48, 40 + R() * 10); g.fillRect(0, y + 2, w, 40); for (let k = 0; k < 5; k++) { g.strokeStyle = `rgba(60,30,10,${0.15 + R() * 0.15})`; g.beginPath(); g.moveTo(0, y + 4 + R() * 36); g.lineTo(w, y + 4 + R() * 36); g.stroke(); } }
    g.fillStyle = '#6e4420'; g.fillRect(0, 0, w, 26); g.fillRect(0, h - 26, w, 26); g.fillRect(0, 0, 26, h); g.fillRect(w - 26, 0, 26, h);
    g.save(); g.translate(w / 2, h / 2); g.rotate(Math.atan2(h, w)); g.fillRect(-w * 0.7, -12, w * 1.4, 24); g.restore();
    g.fillStyle = '#3b2412'; for (const [x, y] of [[13, 13], [w - 13, 13], [13, h - 13], [w - 13, h - 13]]) { g.beginPath(); g.arc(x, y, 4, 0, 7); g.fill(); }
  }, { repeat: false });
  TX.burlap = ctex(128, 128, (g, w, h) => { g.fillStyle = '#b8935c'; g.fillRect(0, 0, w, h); g.strokeStyle = 'rgba(90,60,25,0.35)'; for (let i = 0; i < w; i += 4) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, h); g.stroke(); g.beginPath(); g.moveTo(0, i); g.lineTo(w, i); g.stroke(); } });
  TX.interior = ctex(256, 128, (g, w, h) => {
    g.fillStyle = '#3a2416'; g.fillRect(0, 0, w, h);
    for (let y = 28; y < h; y += 34) { g.fillStyle = '#5a3a20'; g.fillRect(0, y, w, 5); for (let x = 4; x < w - 10; x += 10 + R() * 14) { g.fillStyle = pick(['#c99a3c', '#a8442e', '#e1c27a', '#6d8a4a', '#8c5a2b', '#d9d0b8']); const bh = 8 + R() * 16; g.fillRect(x, y - bh, 6 + R() * 6, bh); } }
  }, { repeat: false });
  TX.carpets = [0, 1, 2, 3, 4].map((i) => ctex(128, 256, (g, w, h) => {
    const pal = [['#9e1b22', '#e8c37a', '#1d3f6e', '#f2e6cc'], ['#1f4f7a', '#e3b04b', '#8e1f1f', '#efe3c4'], ['#0f6e6a', '#f0c35a', '#8a1b2b', '#f5ecd5'], ['#7a2a6e', '#e9b23f', '#1d5a4a', '#f6e7cc'], ['#b5481f', '#1e3a5f', '#f0d290', '#2d6b4a']][i];
    g.fillStyle = pal[0]; g.fillRect(0, 0, w, h); g.strokeStyle = pal[1]; g.lineWidth = 6; g.strokeRect(9, 9, w - 18, h - 18); g.fillStyle = pal[2]; g.fillRect(16, 16, w - 32, 10); g.fillRect(16, h - 26, w - 32, 10);
    for (let y = 50; y < h - 40; y += 52) { g.fillStyle = pal[1]; g.beginPath(); g.moveTo(w / 2, y - 22); g.lineTo(w / 2 + 34, y); g.lineTo(w / 2, y + 22); g.lineTo(w / 2 - 34, y); g.closePath(); g.fill(); g.fillStyle = pal[2]; g.beginPath(); g.moveTo(w / 2, y - 12); g.lineTo(w / 2 + 18, y); g.lineTo(w / 2, y + 12); g.lineTo(w / 2 - 18, y); g.closePath(); g.fill(); g.fillStyle = pal[3]; g.fillRect(w / 2 - 3, y - 3, 6, 6); for (const sx of [22, w - 22]) { g.fillStyle = pal[3]; g.fillRect(sx - 4, y - 4, 8, 8); } }
    g.fillStyle = pal[3]; for (let x = 4; x < w; x += 6) g.fillRect(x, h - 8, 2, 8);
  }, { repeat: false }));
  TX.cloth = [['#1f6f8b', '#f3ead6'], ['#b0302a', '#f3e2bf'], ['#2c4f8f', '#e9c46a']].map(([a, b]) => ctex(128, 128, (g, w, h) => { for (let x = 0; x < w; x += 32) { g.fillStyle = a; g.fillRect(x, 0, 18, h); g.fillStyle = b; g.fillRect(x + 18, 0, 14, h); } g.fillStyle = 'rgba(0,0,0,0.1)'; g.fillRect(0, h - 10, w, 10); }));
  TX.lantern = ctex(128, 128, (g, w, h) => {
    const gr = g.createRadialGradient(w / 2, h / 2, 4, w / 2, h / 2, w * 0.6); gr.addColorStop(0, '#fff6c8'); gr.addColorStop(0.5, '#ffc04a'); gr.addColorStop(1, '#d87a10'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#4a2e10'; g.lineWidth = 5; for (let x = 0; x <= w; x += 32) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); } g.lineWidth = 3; for (let y = 16; y < h; y += 32) for (let x = 16; x < w; x += 32) { g.beginPath(); g.arc(x, y, 9, 0, 7); g.stroke(); }
  });
  TX.glow = ctex(128, 128, (g, w, h) => { const gr = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2); gr.addColorStop(0, 'rgba(255,214,120,0.9)'); gr.addColorStop(0.35, 'rgba(255,170,60,0.35)'); gr.addColorStop(1, 'rgba(255,150,40,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, h); }, { repeat: false });
  TX.blob = ctex(128, 128, (g, w, h) => { const gr = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2); gr.addColorStop(0, 'rgba(40,20,5,0.55)'); gr.addColorStop(1, 'rgba(40,20,5,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, h); }, { repeat: false });
  TX.mash = ctex(128, 256, (g, w, h) => { g.fillStyle = '#2b1a0e'; g.fillRect(0, 0, w, h); g.strokeStyle = '#8a5a2e'; g.lineWidth = 5; for (let y = 0; y < h; y += 16) for (let x = 0; x < w; x += 16) { g.beginPath(); g.arc(x + 8, y + 8, 5, 0, 7); g.stroke(); } g.lineWidth = 12; g.strokeRect(0, 0, w, h); });
  TX.tower = ctex(256, 512, (g, w, h) => { g.drawImage(TX.wall.image, 0, 0); g.fillStyle = '#3d2614'; for (let i = 0; i < 4; i++) { rrect(g, 22 + i * 58, 60, 36, 300, 16); g.fill(); } g.fillStyle = '#6d4523'; g.fillRect(0, 390, w, 14); }, { repeat: false });
  // gold coin with a palm, like the picture
  TX.coin = ctex(128, 128, (g, w, h) => {
    const gr = g.createRadialGradient(w * 0.4, h * 0.35, 6, w / 2, h / 2, w / 2); gr.addColorStop(0, '#fff3a6'); gr.addColorStop(0.55, '#f5c227'); gr.addColorStop(1, '#c78a0c'); g.fillStyle = gr; g.beginPath(); g.arc(w / 2, h / 2, w / 2, 0, 7); g.fill();
    g.strokeStyle = '#b07a08'; g.lineWidth = 6; g.beginPath(); g.arc(w / 2, h / 2, w / 2 - 10, 0, 7); g.stroke();
    g.fillStyle = '#c58a0e'; g.strokeStyle = '#c58a0e'; g.lineWidth = 6; g.beginPath(); g.moveTo(64, 98); g.quadraticCurveTo(60, 70, 66, 50); g.stroke();
    for (const a of [-2.6, -2.1, -1.5, -0.95, -0.45]) { g.save(); g.translate(66, 48); g.rotate(a); g.beginPath(); g.ellipse(18, 0, 20, 6, 0.25, 0, 7); g.fill(); g.restore(); }
    g.fillRect(48, 96, 34, 6);
  }, { repeat: false });
  TX.ghutra = ctex(128, 128, (g, w, h) => { g.fillStyle = '#f7f1e8'; g.fillRect(0, 0, w, h); g.fillStyle = '#c42b30'; for (let y = 0; y < h; y += 16) for (let x = (y / 16 % 2) * 8; x < w; x += 16) g.fillRect(x, y, 8, 8); g.fillStyle = 'rgba(196,43,48,0.5)'; for (let y = 4; y < h; y += 16) g.fillRect(0, y, w, 2); });
  TX.vest = ctex(128, 64, (g, w, h) => { g.fillStyle = '#a8202a'; g.fillRect(0, 0, w, h); g.fillStyle = '#e2b450'; g.fillRect(0, 0, w, 6); g.fillRect(0, h - 6, w, 6); g.strokeStyle = '#e2b450'; g.lineWidth = 2; for (let x = 8; x < w; x += 16) { g.beginPath(); g.arc(x, h / 2, 5, 0, 7); g.stroke(); } }, { repeat: false });
  TX.people = [0, 1, 2, 3, 4, 5].map((i) => ctex(64, 160, (g, w, h) => {
    const woman = i % 3 === 1, kid = i === 5; const s = kid ? 0.7 : 1; g.save(); g.translate(w / 2, h); g.scale(s, s); g.translate(-w / 2, -h);
    g.fillStyle = woman ? '#141414' : i === 4 ? '#d9cdb5' : '#f3efe6'; g.beginPath(); g.moveTo(14, 156); g.lineTo(18, 52); g.quadraticCurveTo(32, 40, 46, 52); g.lineTo(50, 156); g.closePath(); g.fill();
    g.fillStyle = '#c98f66'; if (!woman) { g.beginPath(); g.arc(32, 34, 11, 0, 7); g.fill(); }
    g.fillStyle = woman ? '#0d0d0d' : i % 2 ? '#c42b30' : '#f7f4ee'; g.beginPath(); g.moveTo(17, 60); g.quadraticCurveTo(16, 18, 32, 18); g.quadraticCurveTo(48, 18, 47, 60); g.closePath(); g.fill();
    if (!woman) { g.fillStyle = '#c98f66'; g.beginPath(); g.ellipse(32, 36, 8, 10, 0, 0, 7); g.fill(); g.fillStyle = '#1a1a1a'; g.fillRect(21, 22, 22, 4); }
    g.restore();
  }, { repeat: false }));
  TX.sky = ctex(4, 256, (g, w, h) => { const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#2f84d6'); gr.addColorStop(0.55, '#7fc0ec'); gr.addColorStop(1, '#e9e1c8'); g.fillStyle = gr; g.fillRect(0, 0, w, h); }, { repeat: false });
}
const signTex = {};
function sign(text) {
  if (signTex[text]) return signTex[text];
  return (signTex[text] = ctex(256, 128, (g, w, h) => {
    g.fillStyle = '#5a3416'; rrect(g, 0, 0, w, h, 10); g.fill(); g.fillStyle = '#ecd7a8'; rrect(g, 10, 10, w - 20, h - 20, 6); g.fill();
    g.strokeStyle = '#8a5a2a'; g.lineWidth = 3; rrect(g, 16, 16, w - 32, h - 32, 4); g.stroke();
    g.fillStyle = '#2a170a'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.direction = 'rtl'; let fs = 64; g.font = `700 ${fs}px ${ARAB}`; while (g.measureText(text).width > w - 50 && fs > 20) { fs -= 4; g.font = `700 ${fs}px ${ARAB}`; } g.fillText(text, w / 2, h / 2 + 4);
  }, { repeat: false }));
}

// ------------------------------------------------------------------ materials
const M = {};
const lam = (o) => new THREE.MeshLambertMaterial(o);
function makeMaterials() {
  M.road = lam({ map: TX.road }); M.walk = lam({ map: TX.walk });
  M.wall = lam({ map: TX.wall }); M.wallDark = lam({ map: TX.wall, color: 0xc9a77a });
  M.wood = lam({ map: TX.wood }); M.woodD = lam({ map: TX.wood, color: 0x9a7a60 }); M.woodS = lam({ map: TX.wood, side: THREE.DoubleSide });
  M.crate = lam({ map: TX.crate }); M.burlap = lam({ map: TX.burlap }); M.interior = new THREE.MeshBasicMaterial({ map: TX.interior, color: 0xb89a80, fog: true });
  M.carpets = TX.carpets.map((t) => lam({ map: t, side: THREE.DoubleSide })); M.cloth = TX.cloth.map((t) => lam({ map: t, side: THREE.DoubleSide }));
  M.lantern = new THREE.MeshBasicMaterial({ map: TX.lantern }); M.brass = lam({ color: 0x8a5e1e, emissive: 0x2a1500 });
  M.gold = lam({ color: 0xe0a92a, emissive: 0x4a2a00 }); M.pot = lam({ color: 0x9a5a34 }); M.potBlue = lam({ color: 0x2e6f8e });
  M.spice = [0xc0392b, 0xe67e22, 0xf1c40f, 0x7f8c3a, 0x8e3b1f].map((c) => lam({ color: c }));
  M.dates = lam({ color: 0x4a1d0e }); M.dark = new THREE.MeshBasicMaterial({ color: 0x24160c }); M.mash = lam({ map: TX.mash }); M.tower = lam({ map: TX.tower });
  M.glow = new THREE.SpriteMaterial({ map: TX.glow, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false });
  M.blob = new THREE.MeshBasicMaterial({ map: TX.blob, transparent: true, depthWrite: false });
  M.coinFace = lam({ map: TX.coin, emissive: 0x6a4a00, emissiveIntensity: 0.6 }); M.coinSide = lam({ color: 0xd99a12, emissive: 0x5a3800 });
  M.cartRed = M.carpets[0]; M.wheel = lam({ color: 0x5a3818 });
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
  build() { const out = []; for (const [mat, gs] of this.parts) { const m = new THREE.Mesh(mergeGeometries(gs), mat); m.matrixAutoUpdate = false; m.updateMatrix(); out.push(m); } return out; }
}
const uvs = (g, su, sv) => { const a = g.attributes.uv; for (let i = 0; i < a.count; i++) a.setXY(i, a.getX(i) * su, a.getY(i) * sv); return g; };
const plane = (w, h, su = 1, sv = 1) => uvs(new THREE.PlaneGeometry(w, h), su, sv);
const lathe = (pts, n = 14) => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), n);
const GEO = {};
function makeGeo() {
  GEO.dallah = lathe([[0, 0], [0.13, 0.01], [0.15, 0.08], [0.1, 0.2], [0.06, 0.26], [0.08, 0.3], [0.05, 0.38], [0.02, 0.42], [0, 0.44]]);
  GEO.vase = lathe([[0, 0], [0.14, 0.02], [0.22, 0.2], [0.2, 0.38], [0.1, 0.5], [0.12, 0.56], [0, 0.56]]);
  GEO.lanternTop = new THREE.ConeGeometry(0.17, 0.18, 6); GEO.lanternBody = new THREE.CylinderGeometry(0.15, 0.12, 0.36, 6, 1); GEO.lanternBot = new THREE.ConeGeometry(0.12, 0.12, 6);
}

// ------------------------------------------------------------------ the souq, in recycled slices
const SIGNS = ['بهارات', 'السوق الشعبي', 'سجاد', 'تمور', 'عطور وبخور', 'قهوة عربية', 'حلويات', 'فخار'];
let glowSprites = [];
function lantern(k, x, y, z, glows) {
  k.put(GEO.lanternTop, M.brass, x, y + 0.27, z); k.put(GEO.lanternBody, M.lantern, x, y, z); k.put(GEO.lanternBot, M.brass, x, y - 0.24, z, Math.PI);
  k.box(M.brass, 0.02, 0.5, 0.02, x, y + 0.6, z); glows.push([x, y, z]);
}
function sideVariant(s, v) {
  // s = -1 left side, 1 right side; the slice runs z -4..4
  const k = new Kit(), glows = [], ry = s > 0 ? -Math.PI / 2 : Math.PI / 2, ax = (x) => s * x;
  const H = 7.4 + rnd() * 2.6;
  k.put(plane(1.9, SEG, 1.9 / 3, SEG / 3), M.walk, ax(4.15), 0.03, 0, -Math.PI / 2);
  k.put(plane(SEG, H - 3.75, SEG / 4, (H - 3.75) / 4), M.wall, ax(4.65), 3.75 + (H - 3.75) / 2, 0, 0, ry);
  k.put(plane(SEG - 1.2, 3.75, 1, 1), M.interior, ax(5.5), 1.87, 0, 0, ry);
  for (const z of [-3.7, 3.7]) k.box(M.wallDark, 0.9, 3.8, 0.6, ax(5.05), 1.9, z);
  k.box(M.wood, 0.35, 0.32, SEG, ax(4.62), 3.75, 0);
  // the floor above: a mashrabiya window or two, beam ends, a crenellated top
  const win = 1 + Math.floor(rnd() * 2);
  for (let i = 0; i < win; i++) { const z = win === 1 ? (rnd() - 0.5) * 2 : (i ? 1.9 : -1.9); k.put(plane(1.2, 1.6), M.mash, ax(4.62), 5.6, z, 0, ry); k.box(M.wood, 0.14, 0.12, 1.45, ax(4.62), 4.75, z); k.box(M.wood, 0.14, 0.12, 1.45, ax(4.62), 6.45, z); }
  for (let z = -3.6; z <= 3.7; z += 0.8) k.put(new THREE.CylinderGeometry(0.08, 0.08, 0.55, 6), M.woodD, ax(4.45), H - 0.9, z, 0, 0, Math.PI / 2);
  for (let z = -3.5; z <= 3.6; z += 1) k.box(M.wall, 0.5, 0.45, 0.5, ax(4.85), H + 0.2, z);
  if (rnd() < 0.22) { const tz = (rnd() - 0.5) * 3; k.box(M.tower, 1.9, 3.4, 1.9, ax(5.9), H + 1.7, tz); k.box(M.wall, 2.1, 0.3, 2.1, ax(5.9), H + 3.5, tz); }
  // awning: wood or cloth
  const cloth = v % 3 === 2, am = cloth ? pick(M.cloth) : M.woodS;
  { const ag = plane(SEG * 0.94, 1.55, cloth ? 3 : SEG / 3, cloth ? 1 : 0.5); ag.rotateX(-Math.PI / 2); ag.rotateZ(s * 0.33); k.put(ag, am, ax(3.95), 3.5, 0); }
  for (const z of [-3.4, 3.4]) k.put(new THREE.CylinderGeometry(0.06, 0.07, 3.2, 6), M.wood, ax(3.25), 1.6, z);
  // goods under the awning
  const kind = v % 4;
  if (kind === 0) { for (let i = 0; i < 3; i++) { const z = -2.4 + i * 2.4; k.put(plane(1.3, 2.5), pick(M.carpets), ax(4.35) - s * 0.02 * i, 1.85, z, 0, ry + s * 0.12); } for (let i = 0; i < 4; i++) k.box(pick(M.carpets), 1.0, 0.12, 0.8, ax(3.9), 0.1 + i * 0.12, -1 + (i % 2) * 0.05); }
  else if (kind === 1) { k.box(M.wood, 1.0, 0.35, SEG * 0.7, ax(3.95), 0.18, 0); for (let i = 0; i < 6; i++) { const z = -2.6 + i * 1.05, m = pick(M.spice); k.put(new THREE.CylinderGeometry(0.3, 0.34, 0.55, 10), M.burlap, ax(3.95), 0.62, z); k.put(new THREE.ConeGeometry(0.29, 0.28, 10), m, ax(3.95), 1.02, z); } }
  else if (kind === 2) { k.box(M.wood, 0.9, 0.7, SEG * 0.7, ax(4.05), 0.35, 0); for (let i = 0; i < 6; i++) k.put(GEO.dallah, M.gold, ax(4.05 + (i % 2) * 0.2 - 0.1), 0.7, -2.4 + i * 0.95, 0, s * 1.2); for (let i = 0; i < 3; i++) k.put(GEO.vase, rnd() < 0.5 ? M.pot : M.potBlue, ax(3.5), 0, -3 + i * 3, 0, 0, 0, 1.4, 1.4, 1.4); }
  else { for (let i = 0; i < 3; i++) { const z = -2.5 + i * 2.5; k.box(M.crate, 0.9, 0.8, 0.9, ax(4.0), 0.4, z, 0, rnd() * 0.3); k.put(new THREE.CylinderGeometry(0.4, 0.32, 0.36, 12), M.burlap, ax(3.9), 0.98, z); k.put(new THREE.CylinderGeometry(0.36, 0.36, 0.05, 12), M.dates, ax(3.9), 1.17, z); } }
  for (const z of [-2, 2]) lantern(k, ax(3.45), 2.6, z + (rnd() - 0.5) * 0.6, glows);
  let signText = null; if (rnd() < 0.45) { signText = pick(SIGNS); k.put(plane(1.6, 0.78), new THREE.MeshLambertMaterial({ map: sign(signText) }), ax(4.58), 4.3, (rnd() - 0.5) * 3, 0, ry); }
  return { meshes: k.build(), glows };
}
function crossVariant() { // a beam across the street with lanterns
  const k = new Kit(), glows = []; k.box(M.wood, 9.6, 0.32, 0.32, 0, 6.4, 0); k.box(M.wood, 9.6, 0.2, 0.2, 0, 6.0, 0.25);
  for (const x of [-1.6, 1.6]) lantern(k, x, 5.3, 0, glows); return { meshes: k.build(), glows };
}

const world = new THREE.Group(); scene.add(world);
const slices = []; let variants = [], crosses = [];
function dressSlice(sl) {
  for (const m of sl.items) sl.g.remove(m); sl.items = [];
  const add = (V) => { for (const m of V.meshes) { const c = new THREE.Mesh(m.geometry, m.material); c.matrixAutoUpdate = false; c.matrix.copy(m.matrix); sl.g.add(c); sl.items.push(c); } for (const [x, y, z] of V.glows) { const sp = new THREE.Sprite(M.glow); sp.position.set(x, y, z); sp.scale.setScalar(1.6); sl.g.add(sp); sl.items.push(sp); } };
  add(pick(variants.filter((v) => v.s < 0))); add(pick(variants.filter((v) => v.s > 0))); if (rnd() < 0.3) add(pick(crosses));
}
function buildWorld() {
  for (let v = 0; v < 8; v++) for (const s of [-1, 1]) variants.push({ s, ...sideVariant(s, v) });
  for (let i = 0; i < 2; i++) crosses.push(crossVariant());
  for (let i = 0; i < NSEG; i++) { const g = new THREE.Group(); g.position.z = BACK - SEG / 2 - i * SEG; world.add(g); const sl = { g, items: [] }; dressSlice(sl); slices.push(sl); }
  // the road and the far gate (taken from the picture)
  const road = new THREE.Mesh(uvs(new THREE.PlaneGeometry(6.5, 170, 1, 68), 1, 170 / 6.5), M.road); road.rotation.x = -Math.PI / 2; road.position.set(0, 0, -35); scene.add(road); TX.roadRef = TX.road;
  scene.background = TX.sky;
}
let gateFar, gateBack;
async function loadImages() {
  const L = new THREE.TextureLoader(), ld = (u) => new Promise((ok, no) => L.load(u, (t) => { t.colorSpace = THREE.SRGBColorSpace; ok(t); }, undefined, no));
  const [gate, ham, abu] = await Promise.all([ld('assets/gate.webp'), ld('assets/hammoudi.webp'), ld('assets/abu.webp')]);
  TX.gateImg = gate; TX.ham = ham; TX.abu = abu;
  const gm = new THREE.MeshBasicMaterial({ map: gate, transparent: true, alphaTest: 0.04, fog: false });
  const GW = 23, GH = GW * 325 / 360; gateFar = new THREE.Mesh(new THREE.PlaneGeometry(GW, GH), gm); gateFar.position.set(0, GH / 2 - 1.4, -70); scene.add(gateFar);
  gateBack = gateFar.clone(); gateBack.position.z = 52; gateBack.rotation.y = Math.PI; scene.add(gateBack);
}

// ------------------------------------------------------------------ Hammoudi from behind, built from simple shapes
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
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 0.8), M.blob); shadow.rotation.x = -Math.PI / 2; shadow.position.y = 0.04; root.add(shadow);
  const shield = new THREE.Mesh(new THREE.SphereGeometry(0.95, 24, 16), new THREE.MeshBasicMaterial({ color: 0x5fd0ff, transparent: true, opacity: 0.22, depthWrite: false, blending: THREE.AdditiveBlending })); shield.position.y = 0.85; shield.visible = false; root.add(shield);
  return { root, body, arms, legs, drape, tails, shadow, shield, vest };
}

// ------------------------------------------------------------------ obstacles, coins, power-ups
const pool = { crate: [], sacks: [], stack: [], cart: [], beam: [] };
function makeObstacle(type) {
  const k = new Kit();
  if (type === 'crate') { k.box(M.crate, 1.15, 0.95, 0.95, 0, 0.475, 0); }
  else if (type === 'sacks') { for (const [x, z, c] of [[-0.35, 0, 0], [0.35, 0.05, 1], [0, -0.3, 2]]) { k.put(new THREE.CylinderGeometry(0.3, 0.34, 0.48, 10), M.burlap, x, 0.24, z); k.put(new THREE.ConeGeometry(0.29, 0.22, 10), M.spice[c], x, 0.58, z); } }
  else if (type === 'stack') { k.box(M.crate, 1.15, 0.95, 0.95, 0, 0.475, 0); k.box(M.crate, 1.0, 0.85, 0.85, 0.04, 1.38, 0.02, 0, 0.15); k.box(M.crate, 0.7, 0.6, 0.65, -0.1, 2.1, 0, 0, -0.2); }
  else if (type === 'cart') {
    k.box(M.wood, 1.3, 0.16, 2.3, 0, 0.75, 0); k.box(M.wood, 0.08, 0.35, 2.3, -0.62, 0.98, 0); k.box(M.wood, 0.08, 0.35, 2.3, 0.62, 0.98, 0); k.box(M.wood, 1.3, 0.35, 0.08, 0, 0.98, -1.12); k.box(M.wood, 1.3, 0.35, 0.08, 0, 0.98, 1.12);
    for (const x of [-0.72, 0.72]) { k.put(new THREE.CylinderGeometry(0.45, 0.45, 0.08, 16), M.wheel, x, 0.45, 0.35, 0, 0, Math.PI / 2); k.put(new THREE.CylinderGeometry(0.1, 0.1, 0.12, 8), M.brass, x, 0.45, 0.35, 0, 0, Math.PI / 2); }
    k.box(M.wood, 0.08, 0.08, 1.4, -0.45, 0.62, -1.7, 0.25); k.box(M.wood, 0.08, 0.08, 1.4, 0.45, 0.62, -1.7, 0.25);
    for (let i = 0; i < 5; i++) k.put(new THREE.CylinderGeometry(0.17, 0.17, 1.15, 12), M.carpets[i % 5], (i % 3 - 1) * 0.36, 1.12 + Math.floor(i / 3) * 0.3, -0.5 + (i % 2) * 0.9, 0, 0, Math.PI / 2);
    k.put(new THREE.CylinderGeometry(0.17, 0.17, 1.15, 12), M.carpets[2], 0, 1.4, 0.6, 0, 0, Math.PI / 2);
  }
  else if (type === 'beam') {
    for (const x of [-0.82, 0.82]) k.box(M.wood, 0.12, 2.15, 0.12, x, 1.07, 0);
    k.box(M.wood, 1.8, 0.14, 0.14, 0, 2.1, 0); k.put(plane(1.5, 1.05), pick(M.carpets), 0, 1.52, 0);
    k.put(plane(1.5, 1.05), pick(M.carpets), 0, 1.52, 0.01, 0, Math.PI);
  }
  const g = new THREE.Group(); for (const m of k.build()) g.add(m);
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
  nextRow: 30, rows: 0, abu: 0, t: 0, best: +(localStorage.getItem('souqBest') || 0), gateAt: 600, shake: 0, paused: false, lostT: 0, voice: true,
};
let hero, spriteHam, spriteAbu, introCoins = [], decor = [];
const LINES_HIT = ['وقف يا ولد!', 'حاسب على السمبوسة أول!', 'تعال تعال، ما بسوي لك شي!', 'يا ساتر، من وين لك هالسرعة؟'];
const LINES_POW = ['حتى الكرك أخذته؟!', 'يا ساتر، من وين لك هالسرعة؟'];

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
  const free = Math.floor(R() * 3) - 1; const lanes = [-1, 0, 1]; const used = [];
  const p = early ? 0.0 : 0.3 + lvl * 0.4;
  const types = motionMode ? ['crate', 'crate', 'sacks', 'cart', 'stack', 'beam'] : ['crate', 'sacks', 'cart', 'stack', 'beam', 'beam', 'cart'];
  const first = lanes.filter((l) => l !== free)[Math.floor(R() * 2)];
  for (const l of lanes) {
    if (l === free) continue; if (l !== first && R() > p) continue;
    const type = pick(types), o = getOb(type); o.position.set(l * LANE, 0, z - (type === 'cart' ? 0.6 : 0)); o.userData.lane = l; o.userData.hit = false; live.obs.push({ o, ...OB[type], type, lane: l }); used.push(l);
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
function spawnPeople() {
  for (let i = 0; i < 10; i++) { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: pick(TX.people), transparent: true })); const s = R() < 0.5 ? -1 : 1; sp.scale.set(0.75, 1.9, 1); sp.position.set(s * (3.0 + R() * 0.25), 0.95, BACK - R() * 130); sp.userData.v = (R() - 0.3) * 1.2; world.add(sp); live.people.push(sp); }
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

// ------------------------------------------------------------------ camera shots
const shotFront = { p: new THREE.Vector3(0.7, 1.45, -5.4), t: new THREE.Vector3(0, 1.35, 8) };
const shotBack = () => ({ p: new THREE.Vector3(S.x * 0.6, 2.45, 4.3), t: new THREE.Vector3(S.x * 0.4, 1.15, -8) });
let tween = null; const camT = new THREE.Vector3();
function moveCam(to, dur, done, over = true) { tween = { from: { p: camera.position.clone(), t: camT.clone() }, to, dur, t: 0, done, over }; }
function placeCam(shot) { camera.position.copy(shot.p); camT.copy(shot.t); camera.lookAt(camT); }

// ------------------------------------------------------------------ flow
function show(id, on = true) { $(id).classList.toggle('on', on); }
function setPhase(p) { S.phase = p; document.body.dataset.phase = p; }
function toMenu() {
  setPhase('menu'); clearRun(); S.x = 0; S.lane = 0; S.y = 0; hero.root.visible = false; hero.root.position.set(0, 0, 0); spriteHam.position.set(0, 0.95, 0); for (const d of decor) d.visible = true;
  spriteHam.visible = spriteAbu.visible = true; spriteHam.material.opacity = spriteAbu.material.opacity = 1; spriteAbu.position.set(0.4, 1.15, 6.5);
  for (const c of introCoins) c.visible = true; placeCam(shotFront); show('menu'); show('over', false); show('pause', false); show('hud', false); $('best').textContent = fmt(S.best); sfx.stopMusic(); motion.stop?.(); show('pip', false);
}
function newRun() {
  Object.assign(S, { lives: 3, score: 0, coins: 0, dist: 0, speed: 0, lane: 0, x: 0, y: 0, vy: 0, slide: 0, inv: 0, shield: false, magnet: 0, nextRow: 34, rows: 0, abu: 0, gateAt: 600, paused: false, lostT: 0 });
  clearRun(); hud();
}
function startIntro() {
  newRun(); show('menu', false); show('over', false); setPhase('intro'); sfx.init(); sfx.bell(); say('وقف يا ولد!', 1800);
  spriteHam.position.set(0, 0.95, 0); spriteAbu.position.set(0.4, 1.15, 6.5); spriteHam.visible = spriteAbu.visible = true; for (const c of introCoins) c.visible = false; for (const d of decor) d.visible = false; hero.root.visible = true; hero.body.visible = true; setHeroOpacity(0);
  placeCam(shotFront);
  moveCam(shotBack(), 1.7, () => { show('hud'); countdown(() => { setPhase('play'); sfx.startMusic(); }); });
}
function setHeroOpacity(a) { hero.root.traverse((m) => { if (m.material && m !== hero.shadow && m !== hero.shield) { const ms = Array.isArray(m.material) ? m.material : [m.material]; for (const x of ms) { x.transparent = a < 1; x.opacity = a; } } }); }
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
    $('oScore').textContent = fmt(S.score); $('oCoins').textContent = fmt(S.coins); $('oDist').textContent = fmt(S.dist); $('oBest').textContent = nb ? 'رقم قياسي جديد! 🎉' : `أفضل نتيجة: ${fmt(S.best)}`;
    setTimeout(() => { show('over'); show('hud', false); show('pip', false); }, 900);
  });
}
function togglePause(force) { if (S.phase !== 'play') return; S.paused = force ?? !S.paused; show('pause', S.paused); if (S.paused) sfx.stopMusic(); else sfx.startMusic(); }

// ------------------------------------------------------------------ the camera mode screens
async function motionMode() {
  sfx.init(); S.mode = 'motion'; show('menu', false); show('calib'); $('calMsg').textContent = 'اسمح للكاميرا من النافذة اللي بتطلع'; $('calBar').style.width = '0%'; $('calTips').style.display = 'block'; $('calRetry').style.display = 'none'; $('calSwipe').style.display = 'none'; $('calErr').style.display = 'none';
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
  // camera tween (an arc over the runner when going between the front and the back)
  if (tween) {
    tween.t += dt; const k = ease(clamp(tween.t / tween.dur, 0, 1)), a = tween.from, b = tween.to;
    camera.position.lerpVectors(a.p, b.p, k); if (tween.over) camera.position.y += Math.sin(k * Math.PI) * 4.2; camT.lerpVectors(a.t, b.t, k); camera.lookAt(camT);
    if (S.phase === 'intro') { const f = clamp((k - 0.3) / 0.35, 0, 1); spriteHam.material.opacity = 1 - f; setHeroOpacity(f); spriteAbu.material.opacity = 1 - clamp(k / 0.5, 0, 1); }
    if (S.phase === 'caught') { const f = clamp((k - 0.25) / 0.4, 0, 1); spriteHam.material.opacity = f; setHeroOpacity(1 - f); spriteAbu.position.z = lerp(9, 1.6, k); }
    if (tween.t >= tween.dur) { const d = tween.done; tween = null; if (S.phase === 'intro') { spriteHam.visible = spriteAbu.visible = false; setHeroOpacity(1); } if (S.phase === 'caught') hero.root.visible = false; d?.(); }
  }
  // menu: a little life in the key-art shot
  if (S.phase === 'menu' || S.phase === 'over' || S.phase === 'caught' || S.phase === 'intro') {
    const b = Math.abs(Math.sin(t * 7)); spriteHam.position.y = 0.95 + b * 0.07; spriteAbu.position.y = 1.15 + Math.abs(Math.sin(t * 6 + 1)) * 0.06; spriteAbu.material.rotation = Math.sin(t * 6) * 0.04; spriteHam.material.rotation = Math.sin(t * 7) * 0.03;
    for (const c of introCoins) c.rotation.z = t * 2.5 + c.userData.ph;
  }
  // body tracking
  if (motion.on) {
    motion.tick(performance.now());
    if (S.phase === 'play' && S.mode === 'motion') {
      for (const e of motion.take()) { if (e.t === 'lane') { if (e.lane !== S.lane) sfx.lane(); S.lane = e.lane; } else if (e.t === 'jump') act('U'); else if (e.t === 'duck') act('D'); }
      if (motion.crouch && S.slide < 0.3) S.slide = 0.3;
      if (!motion.seen) { S.lostT += dt; if (S.lostT > 0.8 && !S.paused) { togglePause(true); $('pauseMsg').textContent = 'ما أشوفك! ارجع قدام الكاميرا وبنكمل'; S.autoPaused = true; } } else { S.lostT = 0; if (S.paused && S.autoPaused) { S.autoPaused = false; $('pauseMsg').textContent = 'وقفة'; togglePause(false); } }
    } else if (!S.calibrating) motion.take();
    const pip = $('pipSk'); if (S.mode === 'motion' && document.body.dataset.phase === 'play') { if (pip.width !== 108) { pip.width = 108; pip.height = 144; } motion.draw(pip); }
  }
  calibTick(); countTick(dt);
  if (S.phase !== 'play' || S.paused) { animHero(dt, false); return; }

  // speed and distance
  const vmax = S.mode === 'motion' ? 17 : 23, base = S.mode === 'motion' ? 9.5 : 11;
  S.speed = Math.min(lerp(S.speed || base, Math.min(vmax, base + S.dist * 0.008), 1 - Math.exp(-dt * 0.8)), vmax);
  const dz = S.speed * dt; S.dist += dz; S.score += dz * 1.5;
  // the world slides towards the camera
  for (const sl of slices) { sl.g.position.z += dz; if (sl.g.position.z > BACK + SEG / 2) { sl.g.position.z -= NSEG * SEG; dressSlice(sl); } }
  TX.road.offset.y += dz / 6.5;
  for (const sp of live.people) { sp.position.z += dz * 0.97 + sp.userData.v * dt; if (sp.position.z > BACK) { sp.position.z -= 135; sp.material.map = pick(TX.people); } }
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
  fpsN++; fpsT += dt; if (fpsT > 1) { fps = fpsN / fpsT; fpsN = 0; fpsT = 0; if (DEBUG) $('souqDbg').textContent = `fps ${fps.toFixed(0)} | pose ${motion.ms.toFixed(0)}ms | d ${motion.d.toFixed(2)} rise ${motion.rise.toFixed(2)} lane ${motion.lane} crouch ${motion.crouch} | calls ${renderer.info.render.calls}`; }
}

// ------------------------------------------------------------------ boot
async function boot() {
  const fontWait = Promise.race([Promise.all([document.fonts.load(`700 64px "Aref Ruqaa"`), document.fonts.load('800 20px Cairo')]).catch(() => 0), new Promise((r) => setTimeout(r, 2500))]);
  await fontWait;
  makeTextures(); makeMaterials(); makeGeo(); coinGeo = new THREE.CylinderGeometry(0.33, 0.33, 0.08, 28);
  buildWorld(); await loadImages(); spawnPeople();
  hero = makeHero(); scene.add(hero.root); hero.root.visible = false;
  const sm = (tex, h, aspect) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true })); s.scale.set(h * aspect, h, 1); scene.add(s); return s; };
  spriteHam = sm(TX.ham, 1.85, 530 / 600); spriteHam.position.set(0, 0.95, 0);
  spriteAbu = sm(TX.abu, 2.3, 496 / 600);
  for (const [x, y, z] of [[1.4, 0.8, 2.2], [1.5, 0.8, 3.6], [1.55, 0.8, 5.0], [-1.2, 1.4, -1.2]]) { const c = new THREE.Mesh(coinGeo, [M.coinSide, M.coinFace, M.coinFace]); c.rotation.x = Math.PI / 2; c.position.set(x, y, z); c.userData.ph = R() * 6; scene.add(c); introCoins.push(c); }
  // the stall boxes of the key art beside the start
  for (const [type, x, z] of [['stack', 2.6, 3.0], ['cart', -2.4, 9]]) { const o = makeObstacle(type); o.position.set(x, 0, z); o.scale.setScalar(0.9); world.add(o); decor.push(o); }
  $('loading').classList.add('gone'); toMenu(); loop.started || loop(); loop.started = true;
}
// buttons
$('bMotion').onclick = () => motionMode();
$('bSwipe').onclick = () => { S.mode = 'swipe'; startIntro(); };
$('calSwipe').onclick = () => { show('calib', false); S.mode = 'swipe'; S.calibrating = false; motion.stop(); startIntro(); };
$('calRetry').onclick = () => { $('calRetry').style.display = 'none'; motionMode(); };
$('calBack').onclick = () => { show('calib', false); S.calibrating = false; motion.stop(); toMenu(); };
$('bPause').onclick = () => togglePause();
$('bResume').onclick = () => { S.autoPaused = false; togglePause(false); };
$('bQuit').onclick = () => { show('pause', false); S.paused = false; toMenu(); };
$('bAgain').onclick = () => { show('over', false); if (S.mode === 'motion' && motion.on) { show('pip'); motion.lane = 0; } spriteAbu.position.set(0.4, 1.15, 6.5); startIntro(); };
$('bMenu').onclick = () => toMenu();
$('bSound').onclick = () => { sfx.setMuted(!sfx.muted); S.voice = !sfx.muted; $('bSound').textContent = sfx.muted ? '🔇' : '🔊'; };
$('sens').oninput = (e) => { motion.sens = +e.target.value; };
if (DEBUG) $('souqDbg').style.display = 'block';
window.__souq = { S, act, startIntro, motion, toMenu, live };
boot().catch((e) => { $('loading').innerHTML = `<p>صار خطأ بالتحميل 😕<br><small>${String(e).slice(0, 160)}</small></p>`; console.error(e); });
