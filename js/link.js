// A phone as the camera of a TV (or any big screen): the phone reads the body, the TV plays the game.
// The two find each other through the free public PeerJS server, then talk straight to each other over the home Wi-Fi (WebRTC data channel).
// Only body points travel, never the picture. No account, no cost.
const LIB = 'https://cdn.jsdelivr.net/npm/peerjs@1.5.4/+esm', PRE = 'doon-moveclub-';
let lib = null; const peerjs = () => lib || (lib = import(LIB).catch((e) => { lib = null; throw e; }));
export const camUrl = (code) => new URL('cam.html?r=' + code, location.href).href;
const OPT = { reliable: false, serialization: 'json' }; // unordered: a late picture is dropped, it never holds up the next one

// TV side: one code per page; a phone that drops out can come back with the same code
export class Tv {
  constructor(on) { this.on = on; this.c = null; this.code = null; this.peer = null; }
  async start() {
    if (this.peer && !this.peer.destroyed) return this.code; const { Peer } = await peerjs();
    for (let k = 0; k < 4; k++) {
      const code = String(100000 + Math.floor(Math.random() * 900000)), p = new Peer(PRE + code);
      const r = await new Promise((res) => { p.once('open', () => res('ok')); p.once('error', (e) => res(e.type)); setTimeout(() => res('slow'), 12000); });
      if (r === 'ok') { this.peer = p; this.code = code; this.watch(p); return code; } p.destroy(); if (r !== 'unavailable-id') throw new Error(r);
    } throw new Error('busy');
  }
  watch(p) {
    p.on('connection', (c) => { c.on('open', () => { const o = this.c; this.c = c; if (o && o !== c) o.close(); this.on.phone?.(); }); c.on('data', (m) => { if (this.c === c) this.on.data?.(m); }); c.on('close', () => { if (this.c === c) { this.c = null; this.on.gone?.(); } }); c.on('error', () => 0); });
    p.on('disconnected', () => { if (!p.destroyed) setTimeout(() => p.reconnect(), 1500); }); p.on('error', () => 0); // the server is only needed to meet: a phone already joined keeps playing
  }
  send(m) { if (this.c?.open) this.c.send(m); }
  get linked() { return !!this.c?.open; }
  drop() { this.c?.close(); this.c = null; }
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
    if (this.stop || this.c?.open) return; this.on.state?.('call'); const c = this.c = this.peer.connect(PRE + this.code, OPT);
    c.on('open', () => this.on.state?.('on')); c.on('data', (m) => this.on.data?.(m)); c.on('close', () => { if (this.c === c) { this.c = null; this.on.state?.('lost'); this.again(1500); } }); c.on('error', () => 0);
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
