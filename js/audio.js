// All sound is synthesised here: effects, a crowd that reacts, and a small step sequencer for the music.
let A = null, out, mus, fx, rev, crowdG, noiseB;
export const vol = { master: 0.9, music: 0.55, on: true };
export function unlock() {
  if (A) { if (A.state === 'suspended') A.resume(); return A; }
  try { A = new (window.AudioContext || window.webkitAudioContext)(); } catch { return null; }
  out = A.createGain(); const c = A.createDynamicsCompressor(); c.threshold.value = -14; c.ratio.value = 5; out.connect(c).connect(A.destination); out.gain.value = vol.on ? vol.master : 0; mus = A.createGain(); mus.gain.value = vol.music; mus.connect(out); fx = A.createGain(); fx.connect(out);
  noiseB = A.createBuffer(1, A.sampleRate * 2, A.sampleRate); const d = noiseB.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  rev = A.createConvolver(); const L = A.sampleRate * 1.6, ir = A.createBuffer(2, L, A.sampleRate); for (let k = 0; k < 2; k++) { const x = ir.getChannelData(k); for (let i = 0; i < L; i++) x[i] = (Math.random() * 2 - 1) * (1 - i / L) ** 3.2; } rev.buffer = ir; const rg = A.createGain(); rg.gain.value = 0.28; rev.connect(rg).connect(out);
  const n = A.createBufferSource(), f = A.createBiquadFilter(), f2 = A.createBiquadFilter(); n.buffer = noiseB; n.loop = true; f.type = 'bandpass'; f.frequency.value = 700; f.Q.value = 0.5; f2.type = 'lowpass'; f2.frequency.value = 1800; crowdG = A.createGain(); crowdG.gain.value = 0; n.connect(f).connect(f2).connect(crowdG).connect(out); n.start(); return A;
}
export function setOn(v) { vol.on = v; if (out) out.gain.setTargetAtTime(v ? vol.master : 0, A.currentTime, 0.05); }
const env = (g, t, a, d, v) => { g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); };
function tone(f, d, o = {}) {
  if (!A) return; const t = (o.at || A.currentTime) + (o.delay || 0), s = A.createOscillator(), g = A.createGain(); s.type = o.type || 'sine'; s.frequency.setValueAtTime(f, t); if (o.to) s.frequency.exponentialRampToValueAtTime(o.to, t + (o.slide || d)); env(g, t, o.a || 0.004, d, o.v ?? 0.2); let n = s; if (o.lp) { const q = A.createBiquadFilter(); q.type = 'lowpass'; q.frequency.setValueAtTime(o.lp, t); if (o.lpTo) q.frequency.exponentialRampToValueAtTime(o.lpTo, t + d); q.Q.value = o.q || 1; s.connect(q); n = q; }
  n.connect(g).connect(o.bus || fx); if (o.rev) g.connect(rev); s.start(t); s.stop(t + d + 0.1);
}
function hiss(d, o = {}) { if (!A) return; const t = (o.at || A.currentTime) + (o.delay || 0), s = A.createBufferSource(), f = A.createBiquadFilter(), g = A.createGain(); s.buffer = noiseB; s.loop = true; f.type = o.type || 'bandpass'; f.frequency.setValueAtTime(o.f || 1500, t); if (o.to) f.frequency.exponentialRampToValueAtTime(o.to, t + d); f.Q.value = o.q ?? 0.8; env(g, t, o.a || 0.003, d, o.v ?? 0.2); s.connect(f).connect(g).connect(o.bus || fx); if (o.rev) g.connect(rev); s.start(t, Math.random()); s.stop(t + d + 0.1); }
export const sfx = {
  move() { tone(520, 0.05, { type: 'triangle', v: 0.06 }); }, sel() { tone(440, 0.09, { type: 'triangle', v: 0.14 }); tone(880, 0.16, { type: 'triangle', v: 0.12, delay: 0.06, rev: 1 }); }, back() { tone(520, 0.12, { type: 'triangle', v: 0.1, to: 300 }); },
  count() { tone(440, 0.2, { type: 'square', v: 0.07, lp: 1800, rev: 1 }); }, go() { for (const f of [587, 880, 1175]) tone(f, 0.5, { type: 'square', v: 0.06, lp: 2600, rev: 1 }); },
  whoosh(p = 0.6) { hiss(0.2, { f: 500, to: 2200, v: 0.1 + p * 0.1, q: 1.1 }); }, punch(p = 0.6) { tone(150, 0.16, { to: 48, v: 0.5 * p + 0.2 }); hiss(0.07, { f: 1300, v: 0.35 * p + 0.1, q: 0.6, rev: 1 }); }, block() { tone(210, 0.1, { to: 110, v: 0.25 }); hiss(0.05, { f: 600, v: 0.2 }); },
  bell() { for (let i = 0; i < 3; i++) for (const [f, v] of [[820, 0.16], [1230, 0.09], [2210, 0.05]]) tone(f, 0.9, { delay: i * 0.22, v, rev: 1 }); }, ko() { tone(90, 0.9, { to: 30, v: 0.7 }); hiss(0.6, { f: 300, v: 0.4, rev: 1 }); },
  racket(p = 0.7) { tone(330, 0.08, { to: 170, v: 0.3 }); hiss(0.05, { f: 2400, v: 0.25 * p + 0.1, q: 1.5, rev: 1 }); }, bounce() { tone(240, 0.07, { to: 120, v: 0.2 }); hiss(0.03, { f: 900, v: 0.08 }); }, net() { hiss(0.22, { f: 500, v: 0.2 }); },
  roll(d = 1.6) { hiss(d, { type: 'lowpass', f: 160, to: 260, v: 0.4, a: 0.1 }); }, pins(n = 5) { for (let i = 0; i < Math.min(12, n + 2); i++) { const dl = Math.random() * 0.22 * (n / 6 + 0.4); tone(700 + Math.random() * 900, 0.09, { type: 'triangle', v: 0.16, delay: dl, to: 420, rev: 1 }); hiss(0.05, { f: 2600, v: 0.18, delay: dl }); } }, pin() { tone(900 + Math.random() * 500, 0.07, { type: 'triangle', v: 0.09, to: 500, rev: 1 }); },
  good() { tone(660, 0.14, { type: 'triangle', v: 0.14 }); tone(990, 0.2, { type: 'triangle', v: 0.12, delay: 0.07, rev: 1 }); }, perfect() { [784, 988, 1319].forEach((f, i) => tone(f, 0.26, { type: 'triangle', v: 0.13, delay: i * 0.05, rev: 1 })); }, miss() { tone(220, 0.25, { type: 'sawtooth', v: 0.08, to: 130, lp: 900 }); },
  gate() { tone(1047, 0.12, { type: 'triangle', v: 0.14 }); tone(1568, 0.2, { type: 'triangle', v: 0.1, delay: 0.05, rev: 1 }); }, jump() { tone(260, 0.3, { to: 720, type: 'triangle', v: 0.14 }); }, land() { hiss(0.22, { f: 400, v: 0.3 }); }, carve(v = 0.1) { hiss(0.16, { f: 3200, v, q: 0.4 }); },
  win() { [523, 659, 784, 1047, 784, 1047, 1319].forEach((f, i) => { tone(f, 0.34, { type: 'square', v: 0.06, lp: 2600, delay: i * 0.13, rev: 1 }); tone(f / 2, 0.34, { type: 'triangle', v: 0.1, delay: i * 0.13 }); }); }, lose() { [440, 392, 349, 294].forEach((f, i) => tone(f, 0.4, { type: 'triangle', v: 0.12, delay: i * 0.2, rev: 1 })); },
  cheer(v = 0.5) { if (!A) return; const t = A.currentTime; crowdG.gain.cancelScheduledValues(t); crowdG.gain.setTargetAtTime(0.14 + v * 0.3, t, 0.08); crowdG.gain.setTargetAtTime(base, t + 0.7 + v, 0.7); },
};
let base = 0; export function crowdLevel(v) { base = v; if (A) crowdG.gain.setTargetAtTime(v, A.currentTime, 0.6); }

// ------------------------------------------------------------------ music: 16-step patterns, one per place
const N = (n) => 440 * 2 ** ((n - 69) / 12);
const SONGS = {
  home: { bpm: 96, kick: 'x...x...x...x...', hat: '..x...x...x...xx', clap: '....x.......x...', bass: [45, 0, 0, 45, 0, 0, 43, 0, 41, 0, 0, 41, 0, 0, 43, 0], chords: [[57, 60, 64, 67], [57, 60, 64, 67], [53, 57, 60, 64], [55, 59, 62, 65]], lead: [0, 76, 0, 72, 0, 0, 79, 0, 0, 76, 0, 74, 0, 72, 0, 0], soft: 1 },
  boxing: { bpm: 104, kick: 'x..x..x.x..x..x.', hat: 'x.xxx.xxx.xxx.xx', clap: '....x.......x..x', bass: [33, 0, 33, 0, 0, 33, 0, 36, 33, 0, 33, 0, 0, 38, 36, 0], chords: [[57, 60, 64], [57, 60, 64], [55, 58, 62], [53, 57, 60]], lead: 0 },
  tennis: { bpm: 112, kick: 'x...x...x...x...', hat: '..x...x...x...x.', clap: '....x.......x...', bass: [43, 0, 0, 43, 0, 47, 0, 50, 48, 0, 0, 48, 0, 52, 0, 50], chords: [[59, 62, 66], [60, 64, 67], [59, 62, 66], [57, 60, 64]], lead: [0, 0, 78, 0, 0, 74, 0, 0, 79, 0, 0, 76, 0, 0, 74, 0], soft: 1 },
  bowling: { bpm: 108, kick: 'x...x...x...x..x', hat: '..x...x...x...x.', clap: '....x.......x...', bass: [40, 0, 40, 47, 0, 0, 45, 0, 42, 0, 42, 49, 0, 0, 47, 0], chords: [[56, 59, 63], [57, 61, 64], [54, 57, 61], [59, 63, 66]], lead: [0, 80, 0, 0, 75, 0, 78, 0, 0, 80, 0, 0, 83, 0, 0, 0], soft: 1 },
  dance: { bpm: 118, kick: 'x...x...x...x...', hat: '..x...x...x...x.', clap: '....x.......x...', open: '..x...x...x...x.', bass: [0, 0, 45, 0, 0, 0, 45, 45, 0, 0, 45, 0, 0, 0, 48, 43], chords: [[57, 60, 64, 69], [53, 57, 60, 65], [60, 64, 67, 72], [55, 59, 62, 67]], lead: [81, 0, 0, 81, 0, 0, 79, 0, 76, 0, 0, 76, 0, 79, 0, 0], root: [0, -4, 3, -2] },
  ski: { bpm: 126, kick: 'x...x...x...x...', hat: 'x.xxx.xxx.xxx.xx', clap: '....x.......x...', bass: [38, 0, 38, 38, 0, 38, 0, 38, 38, 0, 38, 38, 0, 38, 0, 41], chords: [[62, 65, 69], [58, 62, 65], [65, 69, 72], [60, 64, 67]], lead: [74, 0, 77, 0, 81, 0, 77, 0, 74, 0, 77, 0, 84, 0, 81, 0], root: [0, -4, 3, -2] },
};
let song = null, step = 0, next = 0, timer = 0, t0 = 0;
export function music(name) {
  if (song === SONGS[name] && timer) return; clearInterval(timer); timer = 0; song = SONGS[name] || null; if (!song || !A) return; step = 0; next = A.currentTime + 0.12; t0 = next; mus.gain.cancelScheduledValues(A.currentTime); mus.gain.setValueAtTime(vol.music * (song.soft ? 0.75 : 1), A.currentTime); timer = setInterval(sched, 40); sched();
}
export const stopMusic = () => { clearInterval(timer); timer = 0; song = null; };
export const bpm = (n) => SONGS[n].bpm;
export const beatNow = () => (A && song ? (A.currentTime - t0) * song.bpm / 60 : null);
function sched() {
  if (!song || !A) return; const sp = 15 / song.bpm; if (next < A.currentTime - 0.5) { const m = Math.ceil((A.currentTime - next) / sp); step += m; next += m * sp; }
  while (next < A.currentTime + 0.16) {
    const i = step % 16, bar = Math.floor(step / 16), c = song.chords[bar % song.chords.length], rt = song.root ? song.root[bar % 4] : 0, at = next, bus = mus, x = (p) => p && p[i] === 'x', full = bar > 1 || !song.soft;
    if (x(song.kick)) { tone(130, 0.22, { at, bus, to: 42, slide: 0.12, v: song.soft ? 0.4 : 0.6 }); } if (x(song.hat)) hiss(0.035, { at, bus, type: 'highpass', f: 8000, v: 0.09 }); if (x(song.open)) hiss(0.12, { at, bus, type: 'highpass', f: 6500, v: 0.09 }); if (x(song.clap)) hiss(0.13, { at, bus, f: 1700, v: 0.22, q: 0.7, rev: 1 });
    if (song.bass[i]) tone(N(song.bass[i] + rt), sp * 1.7, { at, bus, type: 'sawtooth', v: 0.2, lp: 700, lpTo: 160, q: 3 });
    if (i % 8 === (song.soft ? 0 : 2) || (!song.soft && i % 8 === 6)) for (const n of c) tone(N(n), song.soft ? sp * 7 : sp * 1.4, { at, bus, type: 'sawtooth', v: 0.026, lp: 1500, lpTo: 500, rev: 1, a: song.soft ? 0.05 : 0.004 });
    if (full && song.lead && song.lead[i] && bar % 4 !== 3) tone(N(song.lead[i] + rt), sp * 1.6, { at, bus, type: 'triangle', v: 0.07, rev: 1 }); step++; next += sp;
  }
}
