// 自动导演「巡航 + 特写」。
// 巡航：比赛中没有一刻静止。环绕全景 / 贴身跟拍爬塔 / 塔脚仰拍 / 台沿俯拍 / 台面环绕 / 高空俯冲 轮换，哪里打得凶就去哪里。
//       始终留在正面 ±40° 内，赤左青右不会颠倒。
// 特写：护球临界、双王顶牛、塌塔缩圈，以及开场、狮王砸落、夺魁。
// 主播可在画面上拖动 / 滚轮接管镜头，松手 5 秒后自动交还；C 键或控制台「换机位」立即切下一个。
import { TEAMS, TOPY } from './config.js';
import { V, lerp, clamp, smooth } from './util.js';

export class Director {
  constructor(cam, sim, lionR, onCard) {
    Object.assign(this, { cam, sim, R: lionR, onCard }); this.p = V(0, 14, 60); this.l = V(0, 10, 0); this.fov = 40; this.dof = 0; this.focus = V(); this.roll = 0;
    this.timeScale = 1; this.shot = { ...this.home(), t: 0 }; this.snap = true; this.shake = 0; this.stop = 0; this.slow = 0; this.clock = 0; this.lastCrit = -99; this.cardT = 0; this.user = { on: false, t: 0, az: 0, el: .2, d: 40 }; this.heat = 0; this.last = ''; this.dirSign = 1; sim.on(e => this.event(e));
  }
  pos(l) { const v = this.R.views.get(l.id); return (v?.world || V(l.x, l.y, l.z)).clone(); }
  fit(w, h, fov = 40) { const t = Math.tan(fov * Math.PI / 360) * 2; return Math.max(w / (t * this.cam.aspect), h / t); }
  get port() { return this.cam.aspect < 1 ? 1 : 0; }                                       // 竖屏时把主体抬到 PK 条与指令条之间
  has(l) { return l && this.sim.lions.has(l.id); }
  card(c, dur = 2.2) { this.cardT = c ? dur : 0; this.onCard?.(c); }

  // ---------- 机位 ----------
  home() { return this.sim.phase === 'lobby' ? this.lobby() : this.sim.phase === 'play' ? this.next() : this.main(); }
  main() { return { name: 'main', prio: 0, dur: 1e9, upd: t => { const d = Math.min(47, this.fit(17, 18.5)), aim = this.cam.aspect < 1 ? (this.sim.phase === 'win' ? 18.5 : 12.2) : 13.4; return { p: V(Math.sin(t * .22) * .9, Math.max(1.9, aim - d * .235), d), l: V(0, aim, 0), dof: 0, k: 3.2 }; } }; }
  lobby() { return { name: 'lobby', prio: 0, dur: 1e9, upd: t => { const w = Math.sin(t * .16), z = 18.5 + this.fit(11.5, 7); return { p: V(w * 5.5, 2.5 + .5 * Math.cos(t * .2), Math.min(47, z)), l: V(w * 4.2, 4.6 - this.port * 1.7, 10), dof: .25, k: 2 }; } }; }

  // ---------- 巡航 ----------
  // 木架上撕扯得最凶的一对；没有就取领头的一只
  pair() { let b = null, v = -1; for (const l of this.sim.lions.values()) if (l.state === 'climb' && l.y > .8) { const q = (l.foe ? 3 : 0) + l.s * 2 + (l.bot ? 0 : 1.2) + (l.flash > 0 ? .6 : 0); if (q > v) { v = q; b = l; } } return b; }
  next(force) {
    const S = this.sim, c = [], p = S.final < 2 && this.pair(), add = (n, w) => n !== this.last && c.push([n, w]);
    add('orbit', 1.5); add('stage', S.carrier ? 1.5 + S.prog() * 2 : 1); add('bird', .8); if (p) { add('climb', p.foe ? 3.4 : 1); add('low', 1.5); add('rim', 1.8); }
    if (S.time < 9 && p && !force) c.length = 0, c.push([this.last === 'climb' ? 'low' : 'climb', 1]);
    let r = Math.random() * c.reduce((a, x) => a + x[1], 0), n = c[0][0]; for (const [k, w] of c) if ((r -= w) <= 0) { n = k; break; } this.last = n; this.dirSign *= -1; return this[n](this.dirSign);
  }
  orbit(d) { const hi = 3 + Math.random() * 9; return { name: 'orbit', prio: 0, dur: 7.5, upd: t => { const a = d * lerp(-.62, .62, smooth(0, 8.5, t)), R = Math.min(45, this.fit(15, 19)) + 2 * lerp(1, .86, smooth(0, 7, t)); return { p: V(Math.sin(a) * R, hi + t * .9, Math.cos(a) * R), l: V(0, lerp(9.6, 11.4, smooth(0, 7, t)) + this.port * 1.6, 2), dof: 0, k: 2.6 }; } }; }
  climb(d) {
    let who = this.pair(), hold = 0; const q = V(), at = who ? this.pos(who) : V(0, 8, 8);
    return { name: 'climb', prio: 0, dur: 8, upd: (t, dt = .016) => {
      hold += dt; if (!this.has(who) || !['climb', 'tumble'].includes(who.state) || hold > 2.6 && !who.foe) { const n = this.pair(); if (n) who = n; hold = 0; }
      if (this.has(who)) { q.copy(this.pos(who)); if (who.foe && this.has(who.foe)) q.lerp(this.pos(who.foe), .5); at.lerp(q, 1 - Math.exp(-dt * 3)); }
      const a = d * lerp(-.95, .75, smooth(0, 9, t)), R = this.fit(6.8 - Math.min(1.4, t * .3), 7); return { p: V(at.x * .9 + Math.sin(a) * R, at.y + 1.6 + Math.sin(t * .6) * 2.2, at.z + Math.cos(a) * R), l: V(at.x, at.y + .4 - this.port * 1, at.z), dof: .5, k: 4, roll: Math.sin(t * .9) * .025 };
    } };
  }
  // 塔脚仰拍：贴着木架往上看，一路跟升
  low(d) { let y = 7; return { name: 'low', prio: 0, dur: 7, upd: (t, dt = .016) => { const w = this.pair(); y = lerp(y, clamp(w ? w.y : y, 7, 12.5), 1 - Math.exp(-dt * 1.2)); const x = d * lerp(-3.6, 3.2, smooth(0, 8, t)), R = this.fit(7.6, 6.5); return { p: V(x * 1.7, y - 3.9, 4 + R * .82), l: V(x * .35, y + 1.4 - this.port * .8, 3.6), dof: .3, k: 2.6, roll: d * .05 }; } }; }
  // 台沿俯拍：从顶台外侧往下看，一张张狮面迎着镜头爬上来
  rim(d) { let y = 9; return { name: 'rim', prio: 0, dur: 6.5, upd: (t, dt = .016) => { const w = this.pair(); y = lerp(y, clamp(w ? w.y : y, 5, 12), 1 - Math.exp(-dt * 1.2)); const x = d * lerp(3.2, -2.6, smooth(0, 7.5, t)), R = this.fit(7, 6.5); return { p: V(x * 1.2, y + R * .8, 4 + R * .52), l: V(x * .35, y - this.port * .4, 3.6), dof: .3, k: 2.6, roll: -d * .04 }; } }; }
  stage(d) { return { name: 'stage', prio: 0, dur: 7, upd: t => { const c = this.sim.carrier, x = clamp(c ? c.x : this.sim.ball.x, -2.4, 2.4) * .6, a = d * lerp(-.7, .7, smooth(0, 8, t)), R = this.fit(11.2 - Math.min(2.2, t * .4), 8); return { p: V(x + Math.sin(a) * R, TOPY + 1.4 + t * .5, Math.cos(a) * R), l: V(x, TOPY + 1.4 - this.port * 1.5, 0), dof: .35, k: 3 }; } }; }
  bird(d) { return { name: 'bird', prio: 0, dur: 6.5, upd: t => { const a = d * lerp(.5, -.3, smooth(0, 7, t)), R = this.fit(13.5, 13) * lerp(.95, .72, smooth(0, 6.5, t)); return { p: V(Math.sin(a) * R * .8, 11 + R * .66 - t * .5, Math.cos(a) * R * .8), l: V(0, 11, 4), dof: 0, k: 2.4 }; } }; }
  skip() { if (this.sim.phase === 'play' && this.shot.prio < 6) this.cut(this.next(true)); }
  // 主播手动：dx/dy 为归一化位移
  drag(dx, dy, zoom = 0) { const u = this.user; if (!u.on) { const v = this.cam.position; u.d = clamp(Math.hypot(v.x, v.y - 9, v.z), 9, 46); u.az = clamp(Math.atan2(v.x, v.z), -1.25, 1.25); u.el = Math.asin(clamp((v.y - 9) / u.d, -.2, .95)); u.on = true; } u.t = 5; u.az = clamp(u.az - dx * 2.6, -1.25, 1.25); u.el = clamp(u.el + dy * 1.8, -.2, 1.25); u.d = clamp(u.d * Math.exp(zoom), 9, 46); }

  hero(l, o = {}) { return { name: o.name || 'hero', prio: 5, dur: 2.4, subj: l, ...o, upd: t => { const q = this.pos(l), z = this.sim.size(l), d = this.fit((o.w || 4.4) * z, (o.h || 4) * z); return { p: V(q.x * .9 + (o.dx ?? -Math.sign(l.x || 1) * 1.1) + Math.sin(t * .5) * .5, q.y + (this.sim.phase === 'lobby' ? 4.6 : 1) * z, q.z + d * (1.1 - .15 * smooth(0, 2, t))), l: V(q.x, q.y + (o.up ?? (this.sim.phase === 'lobby' ? 1.6 - this.port * .8 : 1.6)) * z, q.z), dof: .9, k: 6 }; } }; }
  critical(l) { return { name: 'critical', prio: 3, dur: 3.4, subj: l, upd: t => { const c = this.sim.carrier, q = c && this.has(c) ? this.pos(c) : V(this.sim.ball.x, TOPY, 0); return { p: V(q.x * .75, TOPY + .5, q.z + this.fit(8.4 - Math.min(1.2, t * .5), 6.4)), l: V(q.x * .9, TOPY + 1.7, 0), dof: .55, k: 5, roll: Math.sin(t * 2) * .015 }; } }; }
  duelShot() { return { name: 'duel', prio: 8, dur: 9, upd: t => ({ p: V(Math.sin(t * .9) * 1.3, TOPY + .9, this.fit(11.4 - Math.min(1.4, t * .28), 7)), l: V((this.sim.duel?.x || 0) * .6, TOPY + 2.2, 0), dof: .7, k: 6, roll: Math.sin(t * 1.7) * .03 }) }; }
  finalShot() { return { name: 'final', prio: 7, dur: 3.8, upd: t => ({ p: V(Math.sin(t * .8) * 1.5, 7 + t * .9, this.fit(15 - t * .5, 15)), l: V(0, lerp(9.5, TOPY - .5, smooth(1.5, 4, t)), 0), dof: 0, k: 4 }) }; }

  event(e) {
    const S = this.sim;
    switch (e.type) {
      case 'phase': if (e.phase === 'lobby') { this.cut(this.lobby(), true); this.card(null); } if (e.phase === 'count') this.cut(this.main()); if (e.phase === 'play') { this.last = ''; this.cut(this.climb(1)); this.shot.dur = 9; this.shake = .6; } break;
      case 'join': if (!e.lion.bot && S.phase === 'lobby' && this.shot.prio === 0 && this.clock - (this.lastJoin || -9) > 5) { this.lastJoin = this.clock; this.wait = { t: 1.3, f: () => this.hero(e.lion, { prio: 1, dur: 2.2, w: 4 }), c: { kind: 'join', a: e.lion } }; } break;
      case 'critical': if (this.clock - this.lastCrit > 22 && this.shot.prio < 3) { this.lastCrit = this.clock; this.cut(this.critical(e.lion)); } break;
      case 'lamp': this.shake = Math.max(this.shake, .7); this.stop = .1; this.release('critical', .8); this.card({ kind: 'title', big: `锁灯 ${e.n}/4`, sub: `${['RED', 'JADE'][e.team]} LAMP LOCKED`, team: e.team }, 1.5); break;
      case 'ballDrop': if (e.prog > .6) { this.stop = .16; this.shake = Math.max(this.shake, 1); this.card({ kind: 'title', big: `${(e.prog * 10).toFixed(1)} 秒断球`, sub: 'BALL LOOSE', team: e.by && e.by.team !== e.lion.team ? e.by.team : 1 - e.lion.team }, 1.7); } else this.shake = Math.max(this.shake, .5); this.release('critical', 1.6); break;
      case 'duel': this.cut(this.duelShot()); this.stop = .2; this.shake = 1; this.card(null); break;
      case 'duelEnd': this.stop = .22; this.shake = 1.1; this.release('duel', 1.7); this.slow = .9; this.card({ kind: 'title', big: '过肩摔', sub: 'KING SLAM', team: e.win.team }, 1.8); break;
      case 'finalWarn': this.cut(this.finalShot()); this.card({ kind: 'title', big: '木塔崩塌', sub: 'FINAL 60 SECONDS', team: 0 }, 3); break;
      case 'collapse': this.stop = .16; this.shake = 1.25; this.slow = .8; break;
      case 'bounty': this.card({ kind: 'title', big: '屠狮悬赏', sub: `终结 ${e.n} 连霸 · BOUNTY`, team: e.team }, 2.6); break;
      case 'smash': this.stop = .14; this.shake = 1.2; if (this.shot.prio < 6) this.cut(this.hero(e.lion, { name: 'king', prio: 6, dur: 2.2, w: 3.3, h: 3 })); break;
      case 'gift': { const k = e.tier.id, c = { kind: 'gift', a: e.lion, big: e.tier.name, sub: e.tier.en, team: e.lion.team }; if (S.phase === 'win') break; if (S.phase === 'lobby' || k === 'wine' || k === 'kick' || this.shot.name === 'duel') this.onCard?.({ ...c, mini: true, n: e.count }); else this.card(c, k === 'king' ? 2.6 : 1.7); break; }
      case 'elite': this.card({ kind: 'title', big: '醉拳精英狮', sub: 'DRUNKEN MASTER', team: e.lion.team }, 1.6); break;
      case 'drum': this.onCard?.({ mini: true, a: { name: TEAMS[e.team].camp, team: e.team }, big: '锣鼓震天' }); break;
      case 'ladder': this.onCard?.({ mini: true, a: { name: TEAMS[e.team].camp, team: e.team }, big: '搭狮梯' }); break;
      case 'win': this.wait = null; if (e.mvp) this.cut(this.hero(e.mvp, { name: 'win', prio: 100, dur: 6.5, w: 3.6, h: 4.6, dx: 0, up: this.cam.aspect < 1 ? 2.5 : 1.6 })); this.slow = 1.4; this.shake = 1; if (e.ended && e.mvp) this.card({ kind: 'title', big: '屠狮破霸', sub: `${e.mvp.name} 终结 ${e.ended} 连霸`, team: e.team }, 2.8); else this.card(null); break;
    }
  }
  release(name, t) { if (this.shot.name === name) this.shot.dur = Math.min(this.shot.dur, this.shot.t + t); }
  cut(s, snap) { s.t = 0; this.shot = s; if (snap) this.snap = true; }

  update(dt) {
    this.clock += dt; const s = this.shot; s.t += dt; if (this.wait && (this.wait.t -= dt) <= 0) { const w = this.wait; this.wait = null; if (this.sim.phase === 'lobby' && this.shot.prio === 0 && this.has(w.c.a)) { this.cut(w.f()); this.card(w.c, 2.2); } }
    if (this.cardT > 0 && (this.cardT -= dt) <= 0) this.onCard?.(null);
    if (s.t >= s.dur || (s.subj && !this.has(s.subj))) this.cut(this.sim.phase === 'win' ? { ...this.main(), prio: 99 } : this.home());
    const U = this.user; if (U.on && (U.t -= dt) <= 0) U.on = false;
    const f = U.on ? { p: V(Math.sin(U.az) * Math.cos(U.el) * U.d, Math.max(1, 9 + Math.sin(U.el) * U.d), Math.cos(U.az) * Math.cos(U.el) * U.d), l: V(0, 9.5, 2), dof: 0, k: 9 } : this.shot.upd(this.shot.t, dt), k = this.snap ? 1 : 1 - Math.exp(-dt * f.k); this.snap = false; this.p.lerp(f.p, k); this.l.lerp(f.l, k); this.dof = lerp(this.dof, f.dof || 0, k); this.roll = lerp(this.roll, f.roll || 0, k); this.focus.copy(this.l);
    // 顿帧 > 慢动作 > 空球疯抢 > 常速
    if (this.stop > 0) { this.stop -= dt; this.timeScale = .04; } else if (this.slow > 0) { this.slow -= dt; this.timeScale = .35; } else this.timeScale = this.sim.phase === 'play' && this.sim.ball.state === 'loose' ? .58 : 1;
    this.shake = Math.max(0, this.shake - dt * 2); const q = this.shake ** 2 * .5 * clamp(this.p.distanceTo(this.l) / 30, .35, 1), T = this.clock * 36; this.cam.position.copy(this.p).add(V(Math.sin(T) * q, Math.sin(T * 1.3 + 1) * q, 0)); this.cam.position.y = Math.max(.6, this.cam.position.y);
    this.cam.up.set(0, 1, 0); this.cam.lookAt(this.l); this.cam.rotateZ(this.roll + Math.sin(T * 1.1) * q * .03); if (this.cam.fov !== this.fov) { this.cam.fov = this.fov; this.cam.updateProjectionMatrix(); } this.cam.updateMatrixWorld();
  }
}
