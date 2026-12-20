// Sounds made on the fly with WebAudio: no sound files to load.
export class Sfx {
  constructor() { this.ctx = null; this.muted = false; this.musicOn = false; this.step = 0; }
  init() {
    if (this.ctx) { if (this.ctx.state !== 'running') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    const c = this.ctx = new AC();
    this.out = c.createGain(); this.out.gain.value = this.muted ? 0 : 0.9; this.out.connect(c.destination);
    this.fx = c.createGain(); this.fx.gain.value = 0.8; this.fx.connect(this.out);
    this.mus = c.createGain(); this.mus.gain.value = 0.32; this.mus.connect(this.out);
    const n = c.sampleRate, b = c.createBuffer(1, n, n), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1; this.nb = b;
  }
  setMuted(m) { this.muted = m; if (this.out) this.out.gain.value = m ? 0 : 0.9; }
  tone(f, dur, { type = 'sine', vol = 0.3, to = null, at = 0, dest = null, attack = 0.005 } = {}) {
    const c = this.ctx; if (!c) return; const t = c.currentTime + at, o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(dest || this.fx); o.start(t); o.stop(t + dur + 0.05);
  }
  noise(dur, { vol = 0.3, f = 1200, q = 0.8, type = 'bandpass', to = null, at = 0, dest = null } = {}) {
    const c = this.ctx; if (!c) return; const t = c.currentTime + at, s = c.createBufferSource(), fl = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.nb; fl.type = type; fl.frequency.setValueAtTime(f, t); if (to) fl.frequency.exponentialRampToValueAtTime(to, t + dur); fl.Q.value = q;
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(fl); fl.connect(g); g.connect(dest || this.fx); s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.05);
  }
  coin() { this.tone(1318, 0.09, { type: 'square', vol: 0.07 }); this.tone(1975, 0.16, { type: 'square', vol: 0.07, at: 0.06 }); }
  jump() { this.tone(260, 0.22, { type: 'triangle', vol: 0.25, to: 640 }); this.noise(0.2, { vol: 0.12, f: 900, to: 2600 }); }
  slide() { this.noise(0.32, { vol: 0.22, f: 1800, to: 400, type: 'lowpass' }); }
  lane() { this.noise(0.12, { vol: 0.1, f: 2400, to: 1200 }); }
  hit() { this.tone(140, 0.35, { vol: 0.6, to: 45 }); this.noise(0.25, { vol: 0.5, f: 500, type: 'lowpass' }); }
  bell() { for (const [m, v] of [[1, 0.22], [2.76, 0.1], [5.4, 0.06], [8.93, 0.03]]) { this.tone(780 * m, 1.3, { vol: v, type: 'sine' }); this.tone(780 * m, 1.1, { vol: v * 0.8, type: 'sine', at: 0.32 }); } }
  power() { [660, 880, 1100, 1320, 1760].forEach((f, i) => this.tone(f, 0.14, { type: 'triangle', vol: 0.16, at: i * 0.06 })); }
  shieldPop() { this.tone(900, 0.3, { type: 'triangle', vol: 0.25, to: 200 }); this.noise(0.3, { vol: 0.2, f: 3000 }); }
  gate() { [523, 659, 784, 1046].forEach((f, i) => this.tone(f, 0.3, { type: 'square', vol: 0.06, at: i * 0.1 })); }
  // a light khaleeji-style loop: darbuka, a low drone and a plucked line in hijaz
  startMusic() {
    if (!this.ctx || this.musicOn) return; this.musicOn = true; this.next = this.ctx.currentTime + 0.1; this.step = 0;
    const scale = [146.8, 155.6, 185, 196, 220, 233.1, 261.6, 293.7, 311.1, 370];
    let note = 4; const beat = 60 / 118 / 2;
    const plan = () => {
      if (!this.musicOn) return; const c = this.ctx;
      while (this.next < c.currentTime + 0.25) {
        const s = this.step % 16, at = this.next - c.currentTime;
        if (s === 0 || s === 6 || s === 10) { this.tone(95, 0.28, { vol: 0.5, to: 55, at, dest: this.mus }); }
        if (s === 3 || s === 4 || s === 8 || s === 12 || s === 14) this.noise(0.07, { vol: 0.3, f: 3200, type: 'highpass', at, dest: this.mus });
        if (s % 2 === 0 && Math.random() < 0.8) { note = Math.max(0, Math.min(scale.length - 1, note + [-2, -1, -1, 1, 1, 2, 0][Math.floor(Math.random() * 7)])); this.tone(scale[note] * 2, 0.32, { type: 'sawtooth', vol: 0.05, at, dest: this.mus, attack: 0.003 }); }
        if (s === 0 && this.step % 64 === 0) this.tone(73.4, beat * 16, { type: 'triangle', vol: 0.06, at, dest: this.mus, attack: 0.2 });
        this.step++; this.next += beat;
      }
      this.mt = setTimeout(plan, 90);
    };
    plan();
  }
  stopMusic() { this.musicOn = false; clearTimeout(this.mt); }
}
