// On-screen layer of a match: one box per player view plus a shared box across the whole picture.
import * as THREE from 'three';
const v = new THREE.Vector3();
export const h = (cls, html = '', tag = 'div') => { const e = document.createElement(tag); if (cls) e.className = cls; if (html) e.innerHTML = html; return e; };
export const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
export const num = (n) => Math.round(n).toLocaleString('en-US');

export class Hud {
  constructor(root, E) { this.root = root; this.E = E; this.boxes = []; addEventListener('resize', () => this.place()); }
  reset(n, players = []) {
    this.root.innerHTML = ''; this.n = n; this.boxes = []; this.all = h('hall'); for (let i = 0; i < n; i++) { const b = h('hview'); b.style.setProperty('--pc', players[i]?.color || '#ff7a1a'); this.boxes.push(b); this.root.append(b); } if (n > 1) { this.seam = h('seam'); this.root.append(this.seam); } else this.seam = null; this.root.append(this.all); this.place(); return this;
  }
  place() { const R = this.E.rects(this.n || 1); this.boxes.forEach((b, i) => { const r = R[i]; Object.assign(b.style, { left: r.x * 100 + '%', width: r.w * 100 + '%', top: (1 - r.y - r.h) * 100 + '%', height: r.h * 100 + '%' }); }); if (this.seam) this.seam.classList.toggle('flat', this.E.portrait); }
  clear() { this.root.innerHTML = ''; this.boxes = []; this.n = 0; }
  // short message in the middle of a view (view -1 = everyone)
  say(i, text, cls = '', ms = 900) { const b = i < 0 ? this.all : this.boxes[i]; if (!b) return; b.querySelector('.say')?.remove(); const e = h('say ' + cls, `<span>${text}</span>`); b.append(e); setTimeout(() => e.remove(), ms); }
  // small text that floats up from a 3D point
  pop(i, text, p, cam, cls = '') { const b = this.boxes[i]; if (!b) return; v.copy(p).project(cam); if (v.z > 1) return; const e = h('pop ' + cls, text); e.style.left = (v.x * 0.5 + 0.5) * 100 + '%'; e.style.top = (0.5 - v.y * 0.5) * 100 + '%'; b.append(e); setTimeout(() => e.remove(), 900); }
}
