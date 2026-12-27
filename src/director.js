// 自动导演：把玩法事件打分成镜头候选，高分事件可打断低分镜头；没有事件时在环境机位间轮换。
// 每个镜头每帧给出 {p 位置, l 注视点, fov, dof, roll}，可附带慢动作曲线与字幕卡。
import * as THREE from 'three';
import { TOP, TIER_H, tierY, tierR, TEAMS } from './config.js';
import { V, lerp, clamp, smooth, TAU } from './util.js';

const P = (a, r, y) => V(Math.cos(a) * r, y, Math.sin(a) * r);
const NAME = l => l.name.length > 12 ? l.name.slice(0, 11) + '…' : l.name;

export class Director {
  constructor(cam, sim, lionR, env, onCard) {
    Object.assign(this, { cam, sim, R: lionR, env, onCard });
    this.p = V(40, 20, 40); this.l = V(0, 12, 0); this.fov = 45; this.roll = 0; this.dof = 0; this.focus = V(); this.timeScale = 1;
    this.shot = null; this.q = []; this.hist = []; this.shake = 0; this.clock = 0; this.lastDuel = -9; this.enabled = true;
    sim.on(e => this.event(e));
  }
  pos(l) { const v = this.R.views.get(l.id); return (v?.world || V(l.x, l.y, l.z)).clone().add(V(0, 1.25 * this.sim.size(l), 0)); }
  fit(w, h, fov = this.fov) { const t = Math.tan(fov * Math.PI / 360) * 2; return Math.max(w / (t * this.cam.aspect), h / t); }
  has(l) { return l && this.sim.lions.has(l.id); }
  push(prio, make, ttl = .6) { this.q.push({ prio, make, exp: this.clock + ttl }); }

  // ---------- 镜头库 ----------
  wide(dur = 6.5) { const a0 = Math.random() * TAU, d = Math.random() < .5 ? 1 : -1, y0 = 13 + Math.random() * 13; return { name: 'wide', prio: 1, dur, fov: 46, upd: t => ({ p: P(a0 + d * t * .07, clamp(this.fit(24, 40, 46), 40, 50), y0 + t * .9), l: V(0, 16, 0) }) }; }
  worm() { const a0 = Math.random() * TAU; return { name: 'worm', prio: 1, dur: 5, fov: 66, upd: t => ({ p: P(a0 + t * .06, 19.5, 1.3 + t * .25), l: V(0, 13 + t * 1.9, 0), roll: Math.sin(t * .4) * .04 }) }; }
  top() { const a0 = Math.random() * TAU; return { name: 'top', prio: 1, dur: 5.5, fov: 62, upd: t => ({ p: P(a0 + t * .1, 8.5 + t * .4, tierY(TOP) + 11), l: P(a0 + t * .1, 3.2, tierY(TOP) - 7), roll: t * .02 }) }; }
  crown() { const a0 = Math.random() * TAU; return { name: 'crown', prio: 1, dur: 5.5, fov: 42, upd: t => ({ p: P(a0 + t * .16, this.fit(11, 9, 42), tierY(TOP) + 5 - t * .3), l: V(0, tierY(TOP) + 1.6, 0), dof: .35 }) }; }
  chase(l, dur = 4.8, prio = 1.5) { const s = Math.random() < .5 ? 1 : -1; return { name: 'chase', prio, dur, fov: 42, subj: l, upd: t => { const q = this.pos(l); return { p: P(l.a + s * (.42 + t * .03), l.r + this.fit(5.4, 5, 42) - t * .25, q.y + 1.6 - t * .2), l: q.add(V(0, .5, 0)), dof: .55, k: 5 }; } }; }
  drum(i = 0, dur = 1.6) { const d = this.env.drummers[i % 8]; return { name: 'drum', prio: 3, dur, fov: 40, upd: t => { const o = d.G.position, a = Math.atan2(o.z, o.x); return { p: P(a - .13 + t * .04, o.length() - this.fit(3.6, 4, 40), 5.2 + t * .1), l: V(o.x * 1.02, 2.0, o.z * 1.02), dof: .7 }; } }; }
  lineup(i = Math.floor(Math.random() * 4)) { const c = this.sim.counts(); for (let k = 0; k < 4 && !c[i]; k++) i = (i + 1) % 4; const a = i * TAU / 4 + TAU / 8, s = Math.random() < .5 ? 1 : -1; return { name: 'lineup', prio: 1, dur: 6.5, fov: 48, upd: t => ({ p: P(a + s * (.42 - t * .13), 24.6, 1.7 + t * .28), l: P(a + s * (.24 - t * .1), 14, 3.4 + t * .12), dof: .35 }) }; }
  hero(l, { dur = 2.6, prio = 8, card, slow, w = 3.5, low = .9 } = {}) { return { name: 'hero', prio, dur, fov: 38, subj: l, card, slow, upd: t => { const q = this.pos(l), z = this.sim.size(l), a = l.a + .28 - t * .1; return { p: P(a, l.r + 1.2 * z + this.fit(w * z, 3.3 * z, 38) * (1.12 - smooth(0, dur, t) * .2), q.y - low + t * .25), l: q.add(V(0, .5 * z, 0)), dof: 1, roll: .05 - t * .03, k: 9 }; } }; }
  duel(a, b, e) {
    const s = Math.random() < .5 ? 1 : -1, top = a.tier === TOP; let hitT = null;
    const card = { kind: 'vs', a, b, tag: e.carrier ? '夺球！' : e.counter ? '守！' : '交锋' };
    return { name: 'duel', prio: 4, dur: 2.7, fov: 36, subj: a, card, a, b, hit: () => hitT = this.shot.t,
      slow: t => hitT === null ? (t < 1.6 ? .34 : 1) : t - hitT < .3 ? .06 : t - hitT < .9 ? .35 : 1,
      upd: t => { const A = this.pos(a), B = this.pos(b), m = A.clone().lerp(B, .5), D = A.distanceTo(B), ma = Math.atan2(m.z, m.x), mr = Math.hypot(m.x, m.z); const az = top ? Math.atan2(A.z, A.x) + s * 1.15 : ma + s * (.32 - t * .05); const d = this.fit(Math.min(D, 5) + 4.0, 3.8, 36) * (1 - .1 * smooth(0, 1.4, t));
        return { p: top ? m.clone().add(P(az, d, 1.0)) : P(az, mr + d, m.y + .2 + t * .15), l: m.add(V(0, .25, 0)), dof: .9, roll: s * .07 * (1 - t * .3), k: 10 }; } };
  }
  fall(l, by) { const s = Math.random() < .5 ? 1 : -1, y0 = l.y; return { name: 'fall', prio: 4.5, dur: 3.2, fov: 50, subj: l, card: by ? { kind: 'ko', a: by, b: l } : null, slow: t => t < .5 ? .3 : 1,
    upd: t => { const q = this.pos(l); return { p: P(l.a + s * .5, l.r + this.fit(6, 6, 50), Math.max(1.4, lerp(q.y, y0, .28) + 1.8)), l: q, dof: .5, roll: s * Math.sin(t * 1.4) * .1, k: 8 }; } }; }
  collapseShot(tier, a) { return { name: 'collapse', prio: 5.5, dur: 3.6, fov: 48, card: { kind: 'title', big: '木塔崩塌', sub: 'TOWER COLLAPSE' }, slow: t => t > 1.9 && t < 2.5 ? .35 : 1, upd: t => ({ p: P(a + .4 - t * .05, tierR(tier) + this.fit(9, 9, 48), tierY(tier) + 3 - t * .5), l: P(a, tierR(tier), tierY(tier) - smooth(1.8, 3, t) * 2), dof: .4 }) }; }

  // ---------- 事件 → 候选 ----------
  event(e) {
    const T = i => TEAMS[i];
    switch (e.type) {
      case 'phase':
        if (e.phase === 'lobby') { this.q = []; this.cut(this.wide(5)); }
        if (e.phase === 'count') { this.q = []; const seq = [this.drum(0, 1.1), this.lineup(), this.worm()]; seq[1].dur = 1.5; seq[2].dur = 3.4; seq.forEach(s => s.prio = 50); this.chain = seq.slice(1); this.cut(seq[0]); }
        break;
      case 'join': if (!e.lion.bot && this.sim.phase === 'lobby') this.push(6, () => this.hero(e.lion, { dur: 2.8, prio: 5, card: { kind: 'join', a: e.lion } }), 9); break;
      case 'attack': {
        const { a, b } = e; let s = 1 + (e.ko ? 2 : 0) + (e.carrier ? 2.2 : 0) + (a.golden > 0 ? 1 : 0) + (a.bot ? 0 : 1.4) + (b.bot ? 0 : .8) + (a.tier >= 5 ? 1 : 0) + (e.counter ? 1 : 0);
        if (this.clock - this.lastDuel < 7) s -= 3;
        if (s >= 3) this.push(s, () => { this.lastDuel = this.clock; return this.duel(a, b, e); }, .12);
        break;
      }
      case 'hit': if (this.shot?.name === 'duel' && (this.shot.a === e.a || this.shot.a === e.b)) { this.shot.hit(); this.shake = Math.max(this.shake, e.ko ? 1 : .6); if (e.ko) this.shot.next = () => this.fall(e.b, e.a); this.impact = e.ko ? 2 : 1; } break;
      case 'ko': if (!e.b.bot && e.from >= 4) this.push(3.4, () => this.fall(e.b, e.a), .1); break;
      case 'grab': this.push(8, () => e.lion === this.sim.carrier && this.hero(e.lion, { dur: 3, prio: 7, w: 4.6, low: 1.3, slow: t => t < .8 ? .4 : 1, card: { kind: 'title', big: '夺得狮子球', sub: `${NAME(e.lion)} · GRABBED THE BALL`, team: e.lion.team, a: e.lion } }), 1.5); break;
      case 'ballDrop': this.push(7, () => this.fall(e.lion, e.by), .2); break;
      case 'milestone': this.push(4.2, () => e.lion === this.sim.carrier && this.hero(e.lion, { dur: 2, prio: 4, w: 5, card: { kind: 'title', big: `${T(e.team).name} ${e.pct}%`, sub: 'HOLD THE BALL', team: e.team } }), 2); break;
      case 'frenzy': if (e.lion) this.push(6, () => !['fall', 'down'].includes(e.lion.state) && this.hero(e.lion, { dur: 2.2, prio: 6, card: { kind: 'title', big: '群狮怒吼', sub: `${T(e.team).en} LIONS FRENZY`, team: e.team } }), 2.5); break;
      case 'warn': this.push(5.5, () => this.collapseShot(e.tier, e.a), .5); break;
      case 'gift': {
        const k = e.tier.id, card = { kind: 'gift', a: e.lion, big: e.tier.name, sub: e.tier.en, team: e.lion.team };
        if (k === 'king') this.push(12, () => this.hero(e.lion, { dur: 3.6, prio: 12, w: 4, low: 1.5, slow: t => t < 1.8 ? .4 : 1, card }), 8);
        else if (k === 'golden') this.push(10, () => this.hero(e.lion, { dur: 2.8, prio: 10, w: 3.8, slow: t => t < 1.2 ? .5 : 1, card }), 6);
        else if (k === 'cracker') this.push(6.5, () => { const s = this.chase(e.lion, 2.6, 6); s.card = card; return s; }, 1.5);
        else this.onCard?.({ ...card, mini: true });
        break;
      }
      case 'win': {
        this.q = []; const l = e.mvp; if (!l) { this.cut(this.wide(20)); break; }
        const A = this.hero(l, { dur: 4.2, prio: 100, w: 4.4, low: 1.4, slow: t => t < 1.6 ? .35 : 1, card: { kind: 'win', team: e.team, a: l } });
        const a0 = l.a, B = { name: 'winOrbit', prio: 100, dur: 9, fov: 44, upd: t => ({ p: P(a0 + t * .16, this.fit(9, 9, 44) + t * 2.4, tierY(TOP) + 3 + t * .5), l: V(0, tierY(TOP) + 2.2 - t * .35, 0), dof: .3 }) };
        this.cut(A); this.chain = [B, Object.assign(this.wide(60), { prio: 99 })]; break;
      }
    }
  }

  ambient() {
    const s = this.sim, last = this.hist.slice(-2), pool = [];
    const add = (n, w, f) => { if (!last.includes(n)) pool.push([w, f]); };
    if (s.phase === 'lobby' || s.phase === 'count') { if (s.lions.size) { add('lineup', 5, () => this.lineup()); const L = s.list().filter(l => l.state === 'idle'); if (L.length) add('hero', 2, () => this.hero(L[Math.floor(Math.random() * L.length)], { dur: 3.4, prio: 1 })); } add('wide', 2.5, () => this.wide()); add('worm', 1.2, () => this.worm()); add('drum', 1, () => this.drum(Math.floor(Math.random() * 8), 3)); }
    else {
      const L = s.leader(), human = s.list().filter(l => !l.bot && l.tier > 0 && !['fall', 'down'].includes(l.state));
      if (L) add('chase', 4, () => this.chase(L)); if (human.length) add('chase', 3, () => this.chase(human[Math.floor(Math.random() * human.length)]));
      add('wide', 3, () => this.wide()); add('worm', s.time < 25 ? 3 : 1, () => this.worm()); if (s.list().some(l => l.tier >= TOP - 2)) { add('top', 2, () => this.top()); add('crown', s.carrier ? 5 : 2, () => this.crown()); }
    }
    let r = Math.random() * pool.reduce((a, b) => a + b[0], 0); for (const [w, f] of pool) if ((r -= w) <= 0) return f();
    return this.wide();
  }

  cut(s) { if (['hero', 'duel', 'fall', 'collapse'].includes(s.name)) this.close = (this.close || 0) + 1; else this.close = 0; s.t = 0; s.first = true; this.shot = s; this.hist.push(s.name); if (this.hist.length > 6) this.hist.shift(); this.fov = s.fov; this.onCard?.(s.card || null); }

  update(dt) {
    this.clock += dt; const c = this.shot; this.q = this.q.filter(x => x.exp > this.clock).sort((a, b) => b.prio - a.prio);
    const done = !c || c.t >= c.dur || (c.subj && !this.has(c.subj));
    if (this.enabled || !c) {
      if (done && c?.next) this.cut(c.next());
      else if (done && this.chain?.length) this.cut(this.chain.shift());
      else if (done && this.close >= 3 && this.sim.phase === 'play' && !(this.q[0]?.prio >= 7)) this.cut(this.ambient()); // 连续特写后必回全景，交代局势
      else if (this.q.length && (this.q[0].prio >= 7 || this.close || c.t > 2.6) && (done || (this.q[0].prio > c.prio && c.t > Math.min(1.1, c.dur * .5)))) { const s = this.q.shift().make(); if (s) this.cut(s); else if (done) this.cut(this.ambient()); }
      else if (done) this.cut(this.ambient());
    }
    const s = this.shot; s.t += dt; const f = s.upd(s.t);
    // 低机位不越过战鼓与旗阵，避免贴脸遮挡
    if (f.p.y < 9 && s.name !== 'drum' && s.name !== 'wide') { const r = Math.hypot(f.p.x, f.p.z); if (r > 24.6) { f.p.x *= 24.6 / r; f.p.z *= 24.6 / r; } }
    const k = s.first ? 1 : 1 - Math.exp(-dt * (f.k || 4)); s.first = false;
    this.p.lerp(f.p, k); this.l.lerp(f.l, k); this.roll = lerp(this.roll, f.roll || 0, k); this.dof = lerp(this.dof, f.dof || 0, k); this.focus.copy(this.l);
    this.timeScale = s.slow ? s.slow(s.t) : 1;
    this.shake = Math.max(0, this.shake - dt * 2.4); const q = this.shake ** 2 * .35, T = this.clock * 34;
    this.cam.position.copy(this.p).add(V(Math.sin(T) * q, Math.sin(T * 1.3 + 1) * q, Math.sin(T * .9 + 2) * q)); this.cam.position.y = Math.max(.5, this.cam.position.y);
    this.cam.up.set(0, 1, 0); this.cam.lookAt(this.l); this.cam.rotateZ(this.roll + Math.sin(T * 1.1) * q * .06);
    if (Math.abs(this.cam.fov - this.fov) > .01) { this.cam.fov = this.fov; this.cam.updateProjectionMatrix(); }
    this.cam.updateMatrixWorld();
    return s;
  }
}
