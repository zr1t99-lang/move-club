// A phone as the camera of a TV (or any big screen): the phone reads the body, the TV plays the game.
// The two find each other through the free public PeerJS server, then talk straight to each other over the home Wi-Fi (WebRTC data channel).
// Only body points travel, never the picture. No account, no cost.
const PRE = 'doon-moveclub-';
// PeerJS 1.5.4 ships with the game (vendor/peerjs.min.js) and sets window.peerjs when loaded
let lib = null; const peerjs = () => lib || (lib = new Promise((ok, no) => { if (window.peerjs) return ok(window.peerjs); const s = document.createElement('script'); s.src = new URL('../vendor/peerjs.min.js', import.meta.url).href; s.onload = () => ok(window.peerjs); s.onerror = () => { lib = null; s.remove(); no(new Error('peerjs')); }; document.head.append(s); }));
// the secret after # never goes to any server: only a phone that scanned this TV's QR (or typed the code while the code screen is open) gets in
export const SITE = /^https?:$/.test(location.protocol) ? new URL('./', location.href).href : 'https://zr1t99-lang.github.io/move-club/';
export const camUrl = (code, t) => new URL('cam.html?r=' + code + (t ? '#t=' + t : ''), SITE).href;
const OPT = { reliable: false, serialization: 'json' }; // unordered: a late picture is dropped, it never holds up the next one

// TV side: one code per page; a phone that drops out can come back with the same code
export class Tv {
  constructor(on) { this.on = on; this.c = null; this.code = null; this.peer = null; this.open = false; this.tok = [...crypto.getRandomValues(new Uint32Array(3))].map((v) => v.toString(36)).join(''); this.last = null; }
  async start() {
    if (this.peer && !this.peer.destroyed) return this.code; const { Peer } = await peerjs();
    for (let k = 0; k < 4; k++) {
      const code = String(100000 + Math.floor(Math.random() * 900000)), p = new Peer(PRE + code);
      const r = await new Promise((res) => { p.once('open', () => res('ok')); p.once('error', (e) => res(e.type)); setTimeout(() => res('slow'), 12000); });
      if (r === 'ok') { this.peer = p; this.code = code; this.watch(p); return code; } p.destroy(); if (r !== 'unavailable-id') throw new Error(r);
    } throw new Error('busy');
  }
  watch(p) {
    p.on('connection', (c) => { const t = typeof c.metadata?.t === 'string' ? c.metadata.t : '', ok = !this.c?.open && (this.open || t === this.tok || (t && t === this.last)); if (!ok) { c.on('open', () => c.close()); return; } /* nobody can push out a phone that is playing */
      c.on('open', () => { if (this.c?.open) { c.close(); return; } this.c = c; this.open = false; this.last = t || this.tok; c.send({ k: 'tok', t: this.last }); this.on.phone?.(); }); /* joined: the code closes, only this phone can come back */ c.on('data', (m) => { if (this.c === c) this.on.data?.(m); }); c.on('close', () => { if (this.c === c) { this.c = null; this.on.gone?.(); } }); c.on('error', () => 0); });
    p.on('disconnected', () => { if (!p.destroyed) setTimeout(() => { if (!p.destroyed) p.reconnect(); }, 1500); }); p.on('error', () => 0); // the server is only needed to meet: a phone already joined keeps playing
  }
  send(m) { if (this.c?.open) this.c.send(m); }
  get linked() { return !!this.c?.open; }
  drop() { this.c?.close(); this.c = null; this.peer?.destroy(); this.peer = null; this.code = null; } // frees the code
  close() { this.open = false; if (!this.c?.open) { this.peer?.destroy(); this.peer = null; this.code = null; } } // code screen closed with no phone: the code dies
}

// phone side: keeps trying until the TV answers, and again whenever the link breaks
export class Phone {
  constructor(code, on) { this.code = code; this.on = on; this.c = null; this.peer = null; this.stop = false; }
  async start() {
    const { Peer } = await peerjs(); const p = this.peer = new Peer();
    p.on('error', (e) => { if (e.type === 'peer-unavailable') { this.on.state?.('notv'); this.again(2500); } else if (e.type === 'network' || e.type === 'server-error' || e.type === 'socket-error') { this.on.state?.('net'); } });
    p.on('disconnected', () => { if (!p.destroyed) setTimeout(() => p.reconnect(), 1500); });
    await new Promise((res) => { if (p.open) res(); else p.once('open', res); }); this.call();
  }
  call() {
    if (this.stop || this.c?.open) return; this.on.state?.('call'); const t = this.t || (location.hash.match(/t=([0-9a-z]+)/) || [])[1] || '', c = this.c = this.peer.connect(PRE + this.code, { ...OPT, metadata: { t } });
    c.on('open', () => this.on.state?.('on')); c.on('data', (m) => { if (m?.k === 'tok') { if (typeof m.t === 'string' && /^[0-9a-z]{1,40}$/.test(m.t)) this.t = m.t; } else this.on.data?.(m); }); c.on('close', () => { if (this.c === c) { this.c = null; this.on.state?.('lost'); this.again(1500); } }); c.on('error', () => 0);
  }
  again(ms) { clearTimeout(this.tm); this.tm = setTimeout(() => { if (!this.c?.open) { this.c = null; this.call(); } }, ms); }
  send(m) { if (this.c?.open) { this.c.send(m); return true; } return false; }
  get linked() { return !!this.c?.open; }
}

// one frame of people: picture points (x, y, visibility) and the 3D guess (x, y, z) per person, rounded to keep it small
export const pack = (s, dt, asp, lm, wl) => ({ k: 'f', s, dt: +dt.toFixed(4), a: +asp.toFixed(4), p: lm.map((n, i) => [n.flatMap((q) => [+q.x.toFixed(4), +q.y.toFixed(4), +(q.visibility ?? 1).toFixed(2)]), wl[i].flatMap((q) => [+q.x.toFixed(4), +q.y.toFixed(4), +q.z.toFixed(4)])]) });
export function unpack(m) {
  const lm = [], wl = []; for (const [a, b] of m.p || []) { const n = [], w = []; for (let i = 0; i + 2 < a.length; i += 3) { n.push({ x: a[i], y: a[i + 1], visibility: a[i + 2] }); w.push({ x: b[i], y: b[i + 1], z: b[i + 2] }); } lm.push(n); wl.push(w); } return { lm, wl };
}

// everything a phone sends is checked before the game touches it: wrong shapes, huge or broken numbers and floods are dropped
const KEYS = new Set(['Escape', 'ArrowLeft', 'ArrowUp', 'ArrowDown', 'ArrowRight', 'Enter']);
const fin = (v, lo, hi) => typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;
export function valid(m) {
  if (!m || typeof m !== 'object') return false; if (m.k === 'key') return KEYS.has(m.c);
  return m.k === 'f' && Number.isSafeInteger(m.s) && fin(m.dt, 0, 1) && fin(m.a, 0.2, 5) && Array.isArray(m.p) && m.p.length <= 2 &&
    m.p.every((q) => Array.isArray(q) && q.length === 2 && Array.isArray(q[0]) && Array.isArray(q[1]) && q[0].length === 99 && q[1].length === 99 && q[0].every((v) => fin(v, -2, 3)) && q[1].every((v) => fin(v, -5, 5)));
}
let rq = { t: 0, n: 0 }; export const rate = () => { const t = performance.now(); if (t - rq.t > 1000) rq = { t, n: 0 }; return ++rq.n <= 70; };
