// 自动导演「1 主 3 特写」：九成时间停在正面仰角的对称中景；只在高光节点推镜，结束即拉回。
//   ① 护球读到 8 秒临界（锁灯 / 断球）  ② 双王顶牛 5 秒  ③ 最后 60 秒塌塔缩圈
// 另有开场、狮王砸落、夺魁三处仪式镜头。推镜是连续运动，不硬切，观众不会丢失左右方位。
import { TOPY } from './config.js';
import { V, lerp, clamp, smooth } from './util.js';

export class Director {
  constructor(cam, sim, lionR, onCard) {
    Object.assign(this, { cam, sim, R: lionR, onCard }); this.p = V(0, 14, 60); this.l = V(0, 10, 0); this.fov = 40; this.dof = 0; this.focus = V(); this.roll = 0;
    this.timeScale = 1; this.shot = { ...this.home(), t: 0 }; this.snap = true; this.shake = 0; this.stop = 0; this.slow = 0; this.clock = 0; this.lastCrit = -99; this.cardT = 0; this.k = 3; sim.on(e => this.event(e));
  }
  pos(l) { const v = this.R.views.get(l.id); return (v?.world || V(l.x, l.y, l.z)).clone(); }
  fit(w, h, fov = 40) { const t = Math.tan(fov * Math.PI / 360) * 2; return Math.max(w / (t * this.cam.aspect), h / t); }
  has(l) { return l && this.sim.lions.has(l.id); }
  card(c, dur = 2.2) { this.cardT = c ? dur : 0; this.onCard?.(c); }

  // ---------- 机位 ----------
  home() { return this.sim.phase === 'lobby' ? this.lobby() : this.main(); }
  main() { return { name: 'main', prio: 0, dur: 1e9, upd: t => { const d = Math.min(47, this.fit(17, 18.5)), aim = this.cam.aspect < 1 ? (this.sim.phase === 'win' ? 18.5 : 12.2) : 13.4; return { p: V(Math.sin(t * .22) * .9, Math.max(1.9, aim - d * .235), d), l: V(0, aim, 0), dof: 0, k: 3.2 }; } }; }
  lobby() { return { name: 'lobby', prio: 0, dur: 1e9, upd: t => { const w = Math.sin(t * .16), z = 14 + this.fit(11.5, 7); return { p: V(w * 5.5, 2.5 + .5 * Math.cos(t * .2), Math.min(38, z)), l: V(w * 4.2, 4.2, 6), dof: .25, k: 2 }; } }; }
  hero(l, o = {}) { return { name: o.name || 'hero', prio: 5, dur: 2.4, subj: l, ...o, upd: t => { const q = this.pos(l), z = this.sim.size(l), d = this.fit((o.w || 4.4) * z, (o.h || 4) * z); return { p: V(q.x * .9 + (o.dx ?? -Math.sign(l.x || 1) * 1.1) + Math.sin(t * .5) * .5, q.y + 1.0 * z, q.z + d * (1.1 - .15 * smooth(0, 2, t))), l: V(q.x, q.y + (o.up ?? 1.6) * z, q.z), dof: .9, k: 6 }; } }; }
  critical(l) { return { name: 'critical', prio: 3, dur: 3.4, subj: l, upd: t => { const c = this.sim.carrier, q = c && this.has(c) ? this.pos(c) : V(this.sim.ball.x, TOPY, 0); return { p: V(q.x * .75, TOPY + .5, q.z + this.fit(8.4 - Math.min(1.2, t * .5), 6.4)), l: V(q.x * .9, TOPY + 1.7, 0), dof: .55, k: 5, roll: Math.sin(t * 2) * .015 }; } }; }
  duelShot() { return { name: 'duel', prio: 8, dur: 9, upd: t => ({ p: V(Math.sin(t * .9) * 1.3, TOPY + .9, this.fit(11.4 - Math.min(1.4, t * .28), 7)), l: V((this.sim.duel?.x || 0) * .6, TOPY + 2.2, 0), dof: .7, k: 6, roll: Math.sin(t * 1.7) * .03 }) }; }
  finalShot() { return { name: 'final', prio: 7, dur: 3.8, upd: t => ({ p: V(Math.sin(t * .8) * 1.5, 7 + t * .9, this.fit(15 - t * .5, 15)), l: V(0, lerp(9.5, TOPY - .5, smooth(1.5, 4, t)), 0), dof: 0, k: 4 }) }; }

  event(e) {
    const S = this.sim;
    switch (e.type) {
      case 'phase': if (e.phase === 'lobby') { this.cut(this.lobby(), true); this.card(null); } if (e.phase === 'count') this.cut(this.main()); if (e.phase === 'play') { this.cut(this.main()); this.shake = .6; } break;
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
      case 'drum': this.card({ kind: 'title', big: '锣鼓震天', sub: `${['RED', 'JADE'][e.team]} SPEED UP`, team: e.team }, 1.4); break;
      case 'ladder': this.card({ kind: 'title', big: '搭狮梯', sub: 'LION LADDER', team: e.team }, 1.6); break;
      case 'win': this.wait = null; if (e.mvp) this.cut(this.hero(e.mvp, { name: 'win', prio: 100, dur: 6.5, w: 3.6, h: 4.6, dx: 0, up: this.cam.aspect < 1 ? 2.5 : 1.6 })); this.slow = 1.4; this.shake = 1; if (e.ended && e.mvp) this.card({ kind: 'title', big: '屠狮破霸', sub: `${e.mvp.name} 终结 ${e.ended} 连霸`, team: e.team }, 2.8); else this.card(null); break;
    }
  }
  release(name, t) { if (this.shot.name === name) this.shot.dur = Math.min(this.shot.dur, this.shot.t + t); }
  cut(s, snap) { s.t = 0; this.shot = s; if (snap) this.snap = true; }

  update(dt) {
    this.clock += dt; const s = this.shot; s.t += dt; if (this.wait && (this.wait.t -= dt) <= 0) { const w = this.wait; this.wait = null; if (this.sim.phase === 'lobby' && this.shot.prio === 0 && this.has(w.c.a)) { this.cut(w.f()); this.card(w.c, 2.2); } }
    if (this.cardT > 0 && (this.cardT -= dt) <= 0) this.onCard?.(null);
    if (s.t >= s.dur || (s.subj && !this.has(s.subj))) this.cut(this.sim.phase === 'win' ? { ...this.main(), prio: 99 } : this.home());
    const f = this.shot.upd(this.shot.t), k = this.snap ? 1 : 1 - Math.exp(-dt * f.k); this.snap = false; this.p.lerp(f.p, k); this.l.lerp(f.l, k); this.dof = lerp(this.dof, f.dof || 0, k); this.roll = lerp(this.roll, f.roll || 0, k); this.focus.copy(this.l);
    // 顿帧 > 慢动作 > 空球疯抢 > 常速
    if (this.stop > 0) { this.stop -= dt; this.timeScale = .04; } else if (this.slow > 0) { this.slow -= dt; this.timeScale = .35; } else this.timeScale = this.sim.phase === 'play' && this.sim.ball.state === 'loose' ? .58 : 1;
    this.shake = Math.max(0, this.shake - dt * 2); const q = this.shake ** 2 * .5 * clamp(this.p.distanceTo(this.l) / 30, .35, 1), T = this.clock * 36; this.cam.position.copy(this.p).add(V(Math.sin(T) * q, Math.sin(T * 1.3 + 1) * q, 0)); this.cam.position.y = Math.max(.6, this.cam.position.y);
    this.cam.up.set(0, 1, 0); this.cam.lookAt(this.l); this.cam.rotateZ(this.roll + Math.sin(T * 1.1) * q * .03); if (this.cam.fov !== this.fov) { this.cam.fov = this.fov; this.cam.updateProjectionMatrix(); } this.cam.updateMatrixWorld();
  }
}
