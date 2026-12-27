// 全程序化音频：醒狮鼓点（大鼓/鼓边/钹/锣）+ 打击、爆竹、狮吼、欢呼。无需素材文件，不涉及版权音乐。
const PAT = {
  //   K 大鼓  r 鼓边  c 钹  G 锣
  lobby: { bpm: 96,  s: ['K...r...K.r.r...', 'K...r...KK..r.r.'], c: ['....c.......c...'] },
  count: { bpm: 150, s: ['KKKKKKKKKKKKKKKK'], c: ['c.c.c.c.c.c.c.c.'] },
  play:  { bpm: 138, s: ['K.rK.rK.K.rrK.K.', 'K.rK.rK.KKrrKKK.', 'K..rK.rrK.K.KrKr', 'KKr.KKr.K.K.KKKK'], c: ['c..c..c.c...c.c.', 'c.c.c.c.c.c.cccc'] },
  hot:   { bpm: 160, s: ['KrKKrKKrKKrKKKKK', 'KKrKKKrKKrKrKKKK'], c: ['c.ccc.ccc.ccc.cc'] },
  win:   { bpm: 148, s: ['K.K.KKK.K.K.KKK.'], c: ['c.c.ccc.c.c.ccc.'] },
};
export class Audio {
  constructor() { this.ctx = null; this.beat = [0, 0]; this.step = 0; this.next = 0; this.mode = 'lobby'; this.hand = 0; this.vol = .8; this.pend = []; }
  start() {
    if (this.ctx) { this.ctx.resume(); return; }
    const C = window.AudioContext || window.webkitAudioContext; if (!C) return; const x = this.ctx = new C();
    this.out = x.createGain(); this.out.gain.value = this.vol; const cp = x.createDynamicsCompressor(); cp.threshold.value = -16; cp.ratio.value = 5; this.out.connect(cp).connect(x.destination);
    this.nb = x.createBuffer(1, x.sampleRate * 2, x.sampleRate); const d = this.nb.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const ir = x.createBuffer(2, x.sampleRate * 1.8, x.sampleRate); for (let ch = 0; ch < 2; ch++) { const b = ir.getChannelData(ch); for (let i = 0; i < b.length; i++) b[i] = (Math.random() * 2 - 1) * (1 - i / b.length) ** 3; }
    const cv = x.createConvolver(); cv.buffer = ir; this.wet = x.createGain(); this.wet.gain.value = .22; this.wet.connect(cv).connect(this.out);
    const cr = x.createBufferSource(); cr.buffer = this.nb; cr.loop = true; const f = x.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 900; f.Q.value = .5; this.crowd = x.createGain(); this.crowd.gain.value = .02; cr.connect(f).connect(this.crowd).connect(this.out); cr.start();
  }
  setVol(v) { this.vol = v; if (this.out) this.out.gain.value = v; }
  node(g, t, pk, dec) { const n = this.ctx.createGain(); n.gain.setValueAtTime(.0001, t); n.gain.exponentialRampToValueAtTime(pk, t + .004); n.gain.exponentialRampToValueAtTime(.0001, t + dec); n.connect(this.out); if (g) n.connect(this.wet); return n; }
  tone(t, f0, f1, dec, pk, type = 'sine', wet = 1) { const o = this.ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dec * .7); o.connect(this.node(wet, t, pk, dec)); o.start(t); o.stop(t + dec + .05); }
  noise(t, type, f, q, dec, pk, f1) { const s = this.ctx.createBufferSource(); s.buffer = this.nb; const b = this.ctx.createBiquadFilter(); b.type = type; b.Q.value = q; b.frequency.setValueAtTime(f, t); if (f1) b.frequency.exponentialRampToValueAtTime(f1, t + dec); s.connect(b).connect(this.node(1, t, pk, dec)); s.start(t, Math.random()); s.stop(t + dec + .05); }
  kick(t, v = 1) { this.tone(t, 150, 52, .42, .85 * v); this.tone(t, 290, 120, .12, .3 * v, 'triangle'); this.noise(t, 'lowpass', 1400, .6, .05, .35 * v); }
  rim(t, v = 1) { this.tone(t, 820, 640, .06, .22 * v, 'square'); this.noise(t, 'bandpass', 2300, 3, .05, .35 * v); }
  cym(t, v = 1, d = .22) { this.noise(t, 'highpass', 5200, .8, d, .14 * v); for (const f of [3170, 4230, 5410]) this.tone(t, f, f * .99, d, .012 * v, 'square'); }
  gong(t = this.ctx?.currentTime, v = 1) { if (!this.ctx) return; for (const [f, a] of [[118, .5], [177, .3], [241, .22], [322, .12], [467, .07]]) this.tone(t, f * 1.06, f, 3.4, a * v); this.noise(t, 'bandpass', 900, .7, 1.2, .16 * v); }
  hit(ko) { if (!this.ctx) return; const t = this.ctx.currentTime; this.tone(t, 210, 38, ko ? .6 : .25, ko ? 1 : .55); this.noise(t, 'lowpass', ko ? 3800 : 2400, .8, ko ? .3 : .13, ko ? .8 : .45, 200); if (ko) this.cym(t, 2.4, .9); }
  whoosh() { if (!this.ctx) return; this.noise(this.ctx.currentTime, 'bandpass', 400, 1.6, .32, .24, 2600); }
  crackers(n = 16) { if (!this.ctx) return; let t = this.ctx.currentTime; for (let i = 0; i < n; i++) { this.noise(t, 'bandpass', 1200 + Math.random() * 2200, .7, .07, .7); this.tone(t, 260, 70, .07, .35); t += .03 + Math.random() * .08; } }
  roar() { if (!this.ctx) return; const x = this.ctx, t = x.currentTime; for (const m of [1, 1.51, .5]) { const o = x.createOscillator(); o.type = 'sawtooth'; o.frequency.setValueAtTime(85 * m, t); o.frequency.linearRampToValueAtTime(150 * m, t + .25); o.frequency.exponentialRampToValueAtTime(58 * m, t + 1.3); const f = x.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(300, t); f.frequency.linearRampToValueAtTime(1300, t + .3); f.frequency.linearRampToValueAtTime(260, t + 1.3); o.connect(f).connect(this.node(1, t, .26, 1.4)); o.start(t); o.stop(t + 1.5); } this.noise(t, 'bandpass', 500, .8, 1.2, .35, 240); }
  cheer(v = 1) { if (!this.crowd) return; const g = this.crowd.gain, t = this.ctx.currentTime; g.cancelScheduledValues(t); g.setValueAtTime(g.value, t); g.linearRampToValueAtTime(.15 * v, t + .2); g.linearRampToValueAtTime(.035, t + 2.6); }
  firework() { if (!this.ctx) return; const t = this.ctx.currentTime + .25; this.tone(t, 120, 34, .8, .6); this.noise(t, 'lowpass', 900, .5, .9, .4, 120); this.noise(t + .3, 'highpass', 4500, .6, .7, .05); }
  tick(dt, mode) {
    this.mode = mode; this.beat[0] *= Math.exp(-dt * 9); this.beat[1] *= Math.exp(-dt * 9);
    const now = performance.now() / 1000, off = this.ctx ? this.ctx.currentTime - now : 0; if (this.next < now - .3) this.next = now;
    const P = PAT[mode] || PAT.lobby, sd = 60 / P.bpm / 4;
    while (this.next < now + .1) {
      const bar = Math.floor(this.step / 16), i = this.step % 16, k = P.s[bar % P.s.length][i], c = P.c[bar % P.c.length][i], t = Math.max(this.ctx?.currentTime || 0, this.next + off), live = this.ctx?.state === 'running', V = mode === 'lobby' ? .55 : .8;
      if (k === 'K') { if (live) this.kick(t, V * (i % 4 ? .75 : 1)); this.pend.push([this.next, this.hand ^= 1]); } if (k === 'r' && live) this.rim(t, V * .7); if (c === 'c' && live) this.cym(t, V * .8); if (i === 0 && bar % 4 === 0 && mode !== 'count' && live) this.gong(t, .35);
      this.next += sd; this.step++;
    }
    this.pend = this.pend.filter(([t, h]) => t > now || (this.beat[h] = 1, false));
  }
}
