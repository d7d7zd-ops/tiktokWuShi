// 纯逻辑：不依赖 three / DOM，可在 node 里直接跑（见 test/）。
// 坐标用柱坐标 (r, a, y)；每头狮子的动作是一段段「motion」，由插值函数推进。
import { TOP, SECTORS, RULES, BALL_Y, tierY, tierR, TIER_H } from '../config.js';
import { parseTeam, parseAction } from './commands.js';

const TAU = Math.PI * 2;
export const wrap = a => { a = (a + Math.PI) % TAU; return (a < 0 ? a + TAU : a) - Math.PI; };
const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const ease = t => t * t * (3 - 2 * t);
export const sectorOf = a => ((Math.floor((a / TAU) * SECTORS) % SECTORS) + SECTORS) % SECTORS;
const climbR = t => tierR(t) + 1.35;     // 攀爬时贴着上一层木台外沿
const TOP_R = 3.3;                       // 塔顶绕球半径

const BOT_NAMES = ['铁匠阿福', '宝芝林阿苏', '佛山阿胜', '猪肉荣', '鬼脚七郎', '醉拳老六', '西关二少', '十三妹', '卖鱼强',
  '陈家沟大壮', '洪拳小虎', '咏春阿珍', '虎门老炮', '香山阿明', '珠江船王', '顺德厨神', '擂台阿彪', '飞天阿龙', '木桩阿桂', '梅花桩九叔',
  '南海十三', '白云小道', '龙门阿吉', '花城阿Ken', 'Iron Fist', 'Kung Fu Leo', 'Drunken Joe', 'Little Tiger', 'Master Wu', 'Shadow Kick'];

export class Sim {
  constructor({ rng = Math.random, rules = {} } = {}) {
    this.rng = rng;
    this.rules = { ...RULES, ...rules };
    this.lions = new Map();
    this.listeners = [];
    this.round = 0;
    this.botSeq = 0;
    this.reset();
  }

  on(fn) { this.listeners.push(fn); }
  emit(type, d = {}) { d.type = type; for (const f of this.listeners) f(d); }
  list() { return [...this.lions.values()]; }
  rand(a = 1, b) { return b === undefined ? this.rng() * a : a + this.rng() * (b - a); }

  reset({ keep = true } = {}) {
    this.phase = 'lobby'; this.t = 0; this.time = 0; this.winner = null;
    this.teams = [0, 1, 2, 3].map(id => ({ id, hold: 0, morale: 0, frenzy: 0, kos: 0, mark: 0 }));
    this.carrier = null; this.ballFree = true; this.ballLock = 0;
    this.broken = new Map(); this.nextCollapse = this.rules.collapseEvery;
    if (!keep) this.lions.clear();
    for (const l of this.lions.values()) if (l.bot) this.lions.delete(l.id);
    for (const l of this.lions.values()) this.initLion(l);
    this.emit('phase', { phase: 'lobby' });
  }

  counts() { const c = [0, 0, 0, 0]; for (const l of this.lions.values()) c[l.team]++; return c; }
  smallestTeam() { const c = this.counts(); let b = 0; for (let i = 1; i < 4; i++) if (c[i] < c[b]) b = i; return b; }

  // ---------- 观众入口 ----------
  chat(user, text) {
    let l = this.lions.get(user.id);
    const team = parseTeam(text);
    if (!l) {
      if (team === null) return null;
      l = this.join(user, team);
      return l && 'join';
    }
    if (user.avatar) l.avatar = user.avatar;
    if (this.phase === 'lobby' && team !== null && team >= 0 && team !== l.team) {
      l.team = team; this.initLion(l, true); this.emit('switch', { lion: l });
      return 'switch';
    }
    this.emit('say', { lion: l, text: String(text).slice(0, 24) });
    const act = parseAction(text);
    this.addMorale(l.team, act ? 1.6 : 1);
    if (this.phase === 'lobby') { if (l.state === 'idle') this.set(l, 'hop', 0.7); return 'say'; }
    if (this.phase !== 'play') return 'say';
    l.stamina = Math.min(100, l.stamina + 2);
    if (act) this.act(l, act);
    return act || 'say';
  }

  join(user, team = -1, bot = false) {
    if (this.lions.has(user.id)) return this.lions.get(user.id);
    if (this.phase === 'win' || (this.phase === 'play' && !this.rules.lateJoin && !bot)) return null;
    if (this.lions.size >= this.rules.maxLions) {
      const b = this.list().find(l => l.bot && l.state !== 'carry');
      if (!b) { this.emit('full', { user }); return null; }
      this.lions.delete(b.id);
    }
    const l = { id: user.id, name: user.name || user.id, avatar: user.avatar || '', bot, team: team < 0 ? this.smallestTeam() : team, seed: this.rng() };
    this.lions.set(l.id, l);
    this.initLion(l, true);
    this.emit('join', { lion: l });
    return l;
  }

  addBots(n) {
    for (let i = 0; i < n; i++) {
      const k = this.botSeq++;
      const nm = BOT_NAMES[k % BOT_NAMES.length];
      this.join({ id: 'bot:' + k, name: nm }, -1, true);
    }
  }

  like(user, n = 1) {
    const l = this.lions.get(user.id);
    if (!l) return;
    l.likes += n;
    l.stamina = Math.min(100, l.stamina + n * 1.5);
    l.hp = Math.min(l.maxHp, l.hp + n * 0.6);
    this.addMorale(l.team, Math.min(12, n * 0.35));
  }

  follow(user) {
    const l = this.lions.get(user.id) || this.join(user);
    if (!l) return;
    l.guard = 8; l.hp = l.maxHp;
    this.emit('follow', { lion: l });
  }

  share(user) {
    const l = this.lions.get(user.id);
    if (l) { l.haste = Math.max(l.haste, 10); this.addMorale(l.team, 15); this.emit('share', { lion: l }); }
  }

  gift(user, { coins = 1, name = '' } = {}) {
    const l = this.lions.get(user.id) || this.join(user);
    if (!l) return null;
    const tier = [...this.rules.giftTiers].reverse().find(g => coins >= g.min) || this.rules.giftTiers[0];
    l.coins += coins;
    l.hp = l.maxHp; l.stamina = 100;
    this.addMorale(l.team, Math.min(60, 5 + coins * 0.2));
    if (tier.id === 'wine') l.haste = Math.max(l.haste, 10);
    if (tier.id === 'cracker') { l.haste = Math.max(l.haste, 6); if (this.phase === 'play') this.blast(l, 6.5, 1); }
    if (tier.id === 'golden') { l.golden = Math.max(l.golden, 26); this.roar(l, 1.7); }
    if (tier.id === 'king') { l.golden = Math.max(l.golden, 32); l.king = Math.max(l.king, 32); l.haste = Math.max(l.haste, 32); this.roar(l, 2.4); if (this.phase === 'play') l.kingRush = 3; }
    this.emit('gift', { lion: l, tier, coins, name });
    return tier.id;
  }

  addMorale(team, v) {
    const t = this.teams[team];
    if (this.phase !== 'play' || t.frenzy > 0) return;
    // 人少的队伍鼓点更响，保持对抗
    const c = this.counts(); const avg = this.lions.size / 4 || 1;
    t.morale += v * clamp(avg / Math.max(1, c[team]), 0.6, 1.8);
    if (t.morale >= 100) {
      t.morale = 0; t.frenzy = this.rules.frenzyTime;
      const lead = this.leader(team);
      if (lead) this.roar(lead, 1.5);
      this.emit('frenzy', { team, lion: lead });
    }
  }

  leader(team) {
    let b = null;
    for (const l of this.lions.values()) if (team === undefined || l.team === team) if (!b || l === this.carrier || (b !== this.carrier && l.y > b.y)) b = l;
    return b;
  }

  // ---------- 主播 ----------
  start() {
    if (this.phase !== 'lobby') return false;
    if (this.lions.size < 1) return false;
    this.phase = 'count'; this.t = 0; this.round++;
    this.emit('phase', { phase: 'count' });
    return true;
  }
  finish() { if (this.phase === 'play') this.win(this.bestTeam()); }
  bestTeam() {
    const height = id => this.list().filter(l => l.team === id).reduce((m, l) => Math.max(m, l.y), 0);
    return [0, 1, 2, 3].sort((a, b) => this.teams[b].hold - this.teams[a].hold || height(b) - height(a) || this.teams[b].kos - this.teams[a].kos)[0];
  }

  // ---------- 狮子 ----------
  initLion(l, entering = false) {
    Object.assign(l, {
      state: 'idle', tier: 0, r: 16, a: 0, y: 0, hp: 100, maxHp: 100, stamina: 60, wait: 0, t: 0, T: 1, m: null, dir: 1,
      cd: this.rand(1, 3), guard: 0, haste: 0, golden: 0, king: 0, kingRush: 0, flash: 0, last: 0, target: null, by: null,
      f: [0, 0, 1], u: [0, 1, 0], kos: 0, falls: 0, best: 0, held: 0, likes: l.likes || 0, coins: l.coins || 0, hitBy: null, spin: 0, wantLeap: false,
    });
    // 同队在自己的塔角列阵，面朝观众
    const mates = this.list().filter(o => o.team === l.team && o !== l && o.slot !== undefined && this.phase === 'lobby').map(o => o.slot);
    let s = 0; if (!entering) l.slot = undefined; while (mates.includes(s)) s++;
    l.slot = s;
    const row = Math.floor(s / 5), col = s % 5;
    const c = l.team * Math.PI / 2 + Math.PI / 4;
    const r = 15.6 + row * 3.4;
    const off = ((col + 1) >> 1) * (col % 2 ? 1 : -1) * (3.0 / r) + (row % 2 ? 1.4 / r : 0);
    l.home = { r, a: c + off };
    if (this.phase !== 'lobby') { l.r = 24; l.a = c + this.rand(-.5, .5); this.go(l, 'run', { r: 13.5, a: l.a, y: 0 }, 1.6); return; }
    l.a = l.home.a; l.r = l.home.r;
    if (entering) { l.r = 25; this.go(l, 'run', { r: l.home.r, a: l.home.a, y: 0 }, 1.5); }
    this.place(l);
  }

  set(l, state, T, extra) { l.state = state; l.t = 0; l.T = T; l.m = null; if (extra) Object.assign(l, extra); }
  go(l, state, to, T, extra) {
    this.set(l, state, T, extra);
    l.m = { r0: l.r, a0: l.a, y0: l.y, r1: to.r, da: wrap(to.a - l.a), y1: to.y, h: to.h || 0, out: to.out || 0 };
    l.dir = l.m.da >= 0 ? 1 : -1;
  }
  size(l) { return l.king > 0 ? 1.75 : l.golden > 0 ? 1.3 : 1; }
  speed(l) {
    let s = 0.8 + l.seed * 0.18 + l.stamina * 0.0022;
    if (l.haste > 0) s *= 1.45;
    if (this.teams[l.team].frenzy > 0) s *= 1.5;
    if (l.king > 0) s *= 1.3;
    return s;
  }
  roar(l, T) { if (['fall', 'down'].includes(l.state)) { l.pendingRoar = T; return; } if (this.phase === 'win') return; if (l === this.carrier) { l.roaring = T; return; } if (l.state === 'grab') { l.pendingRoar = T; return; }
    if (l.state === 'climb' || l.state === 'leap') { this.arrive(l); if (!['ledge', 'top'].includes(l.state)) { l.pendingRoar = T; return; } } // 直接跃上木台，好面向镜头怒吼
    if (l.state === 'attack') { l.r = l.ox.r; l.a = l.ox.a; } this.set(l, 'roar', T); this.emit('roar', { lion: l }); }

  act(l, kind) {
    if (kind === 'guard') { l.guard = Math.max(l.guard, this.rules.guardTime); this.emit('guard', { lion: l }); }
    if (kind === 'jump' && l.stamina >= 22) { l.wantLeap = true; if (l.state === 'climb') l.haste = Math.max(l.haste, 1.4); }
    if (kind === 'attack') { l.cd = Math.min(l.cd, 0); l.aggro = 4; this.tryAttack(l); }
  }

  busy(l) { return !['ledge', 'top', 'climb'].includes(l.state); }

  findTarget(l) {
    let best = null, bs = 1e9;
    for (const o of this.lions.values()) {
      if (o.team === l.team || o.hp <= 0 || ['fall', 'down', 'idle', 'win'].includes(o.state) || o.inv > 0) continue;
      const dy = o.y - l.y; if (Math.abs(dy) > TIER_H * 1.15) continue;
      const rr = (o.r + l.r) / 2, d = Math.hypot(wrap(o.a - l.a) * rr, dy, o.r - l.r);
      const reach = l.tier === TOP ? 9 : 4.4 * Math.sqrt(this.size(l));
      if (d > reach) continue;
      const s = d - (o === this.carrier ? 8 : 0) - (o.state === 'climb' || o.state === 'leap' ? 1.2 : 0) + (o.guard > 0 ? 1.5 : 0);
      if (s < bs) { bs = s; best = o; }
    }
    return best;
  }

  tryAttack(l) {
    if (l.cd > 0 || l.tier === 0 || !['ledge', 'top'].includes(l.state)) return false;
    const o = this.findTarget(l);
    if (!o) return false;
    l.cd = this.rules.attackCd * this.rand(0.85, 1.35);
    this.set(l, 'attack', 0.75, { target: o, struck: false, ox: { r: l.r, a: l.a, y: l.y } });
    l.dir = wrap(o.a - l.a) >= 0 ? 1 : -1;
    let dmg = 30 + this.rand(14);
    if (l.golden > 0) dmg *= 1.8;
    if (this.teams[l.team].frenzy > 0) dmg *= 1.35;
    if (o.golden > 0) dmg *= 0.5;
    if (o === this.carrier) dmg *= 0.55;
    l.dmg = dmg;
    const ko = o.guard <= 0 && o.hp - dmg <= 0;
    this.emit('attack', { a: l, b: o, ko, carrier: o === this.carrier, counter: o.guard > 0 });
    return true;
  }

  strike(l) {
    const o = l.target;
    if (!o || !this.lions.has(o.id) || ['fall', 'down'].includes(o.state)) return;
    if (o.guard > 0 && l.golden <= 0) {            // 守 克 攻
      o.guard = 0;
      this.emit('counter', { a: o, b: l });
      return this.hurt(l, 34, o, true);
    }
    this.hurt(o, l.dmg, l, false);
  }

  hurt(o, dmg, by, counter) {
    o.hp -= dmg; o.flash = 1; o.last = 0; o.hitBy = by;
    const ko = o.hp <= 0;
    this.emit('hit', { a: by, b: o, dmg, ko, counter });
    if (ko) return this.knock(o, by, true);
    if (o === this.carrier) return;
    const air = o.state === 'climb' || o.state === 'leap';
    if (o.golden > 0 && !counter) return;
    if (o.tier > 0 && (air || this.rand() < 0.36)) return this.knock(o, by, false);
    this.set(o, 'stagger', 0.65);
  }

  knock(o, by, ko) {
    const from = o.tier;
    if (o === this.carrier) this.dropBall(by);
    let to = ko ? 0 : Math.max(0, o.tier - 1);
    const a = o.a + (by ? Math.sign(wrap(o.a - by.a)) || 1 : 1) * this.rand(0.08, 0.3);
    if (to > 0 && this.isBroken(to, a)) to = Math.max(0, to - 1);
    const y1 = tierY(to), r1 = to ? tierR(to) : this.rand(14, 17.5);
    const up = ko ? 1.6 : 0.8, g = 15;
    const T = Math.sqrt(2 * up / g) + Math.sqrt(2 * (o.y + up - y1) / g);
    this.go(o, 'fall', { r: r1, a, y: y1 }, T, { ko, toTier: to, spin: ko ? this.rand(1, 1.6) * (from > 4 ? 2 : 1) : 0.0 });
    o.m.v = Math.sqrt(2 * g * up); o.m.g = g;
    o.falls++;
    if (ko && by && by !== o) { by.kos++; this.teams[by.team].kos++; by.stamina = Math.min(100, by.stamina + 25); this.addMorale(by.team, 6); }
    this.emit(ko ? 'ko' : 'drop1', { a: by, b: o, from });
  }

  blast(l, rad, power) {
    const hits = [];
    for (const o of this.lions.values()) {
      if (o.team === l.team || o.tier === 0 || o.golden > 0 || ['fall', 'down'].includes(o.state)) continue;
      const d = Math.hypot(o.r * Math.cos(o.a) - l.r * Math.cos(l.a), o.y - l.y, o.r * Math.sin(o.a) - l.r * Math.sin(l.a));
      if (d < rad) hits.push(o);
    }
    this.emit('blast', { lion: l, hits: hits.length, rad });
    for (const o of hits) { o.hp -= 45 * power; o.flash = 1; this.knock(o, l, o.hp <= 0); }
  }

  dropBall(by) {
    const c = this.carrier; if (!c) return;
    this.carrier = null; this.ballFree = true; this.ballLock = 1.1;
    this.emit('ballDrop', { lion: c, by });
  }

  isBroken(t, a) { return this.broken.has(t * 100 + sectorOf(a)); }
  collapse(t = 2 + Math.floor(this.rand(TOP - 3)), n = 3) {
    const busyS = this.list().filter(l => l.tier === t);
    const s0 = busyS.length ? sectorOf(busyS[Math.floor(this.rand(busyS.length))].a) : Math.floor(this.rand(SECTORS));
    const secs = []; for (let i = 0; i < n; i++) secs.push((s0 + i - (n >> 1) + SECTORS) % SECTORS);
    this.emit('warn', { tier: t, secs, a: (s0 + 0.5) / SECTORS * TAU });
    this.pending = { t, secs, at: this.time + 1.8, a: (s0 + 0.5) / SECTORS * TAU };
  }
  doCollapse() {
    const { t, secs, a } = this.pending; this.pending = null;
    for (const s of secs) this.broken.set(t * 100 + s, 14);
    const hits = this.list().filter(l => l.tier === t && !['fall', 'down', 'climb'].includes(l.state) && secs.includes(sectorOf(l.a)));
    this.emit('collapse', { tier: t, secs, a, hits: hits.length });
    for (const l of hits) { l.hp -= 20; this.knock(l, null, l.hp <= 0 || t < 2); }
  }

  win(team) {
    this.winner = team; this.phase = 'win'; this.t = 0;
    const mates = this.list().filter(l => l.team === team);
    const score = l => l.held * 4 + l.kos * 6 + l.best + (l === this.carrier ? 12 : 0);
    const mvp = mates.sort((a, b) => score(b) - score(a))[0] || null;
    // 冠军狮登顶，其余原地庆祝
    if (mvp) { if (this.carrier && this.carrier !== mvp) this.set(this.carrier, 'top', 1); this.carrier = mvp; this.ballFree = false; Object.assign(mvp, { tier: TOP, r: 0.01, y: tierY(TOP) + 1.05, hp: 100, guard: 0 }); this.set(mvp, 'win', 99); }
    for (const l of this.lions.values()) if (l !== mvp && !['fall', 'down'].includes(l.state)) this.set(l, l.team === team ? 'win' : 'sad', 99);
    const top = k => this.list().sort((a, b) => b[k] - a[k])[0];
    this.emit('win', { team, mvp, topKo: top('kos'), topHeld: top('held'), topLikes: top('likes'), round: this.round });
    this.emit('phase', { phase: 'win' });
  }

  // ---------- 推进 ----------
  update(dt) {
    this.t += dt;
    if (this.phase === 'count' && this.t >= 4) { this.phase = 'play'; this.t = 0; this.time = 0; for (const l of this.lions.values()) { l.wait = this.rand(0, .5); if (l.state !== 'run') this.set(l, 'ledge', 1); } this.emit('phase', { phase: 'play' }); }
    if (this.phase === 'play') {
      this.time += dt;
      if (this.pending && this.time >= this.pending.at) this.doCollapse();
      this.nextCollapse -= dt;
      if (this.nextCollapse <= 0) { this.nextCollapse = this.rules.collapseEvery * this.rand(0.8, 1.3); this.collapse(); }
      for (const [k, v] of this.broken) { if (v - dt <= 0) { this.broken.delete(k); this.emit('repair', { tier: Math.floor(k / 100), sec: k % 100 }); } else this.broken.set(k, v - dt); }
      for (const t of this.teams) if (t.frenzy > 0) t.frenzy -= dt;
      if (this.ballLock > 0) this.ballLock -= dt;
      const c = this.carrier;
      if (c) {
        const T = this.teams[c.team]; T.hold += dt; c.held += dt;
        const m = Math.floor(T.hold / this.rules.holdToWin * 4);
        if (m > T.mark && m < 4) { T.mark = m; this.emit('milestone', { team: c.team, pct: m * 25, lion: c }); }
        if (T.hold >= this.rules.holdToWin) this.win(c.team);
      }
      if (this.phase === 'play' && this.time >= this.rules.roundTime) this.win(this.bestTeam());
    }
    for (const l of this.lions.values()) this.step(l, dt);
    this.separate(dt);
  }

  step(l, dt) {
    l.t += dt; l.cd -= dt; l.last += dt;
    l.flash = Math.max(0, l.flash - dt * 4);
    for (const k of ['guard', 'haste', 'golden', 'king', 'aggro', 'inv', 'roaring']) if (l[k] > 0) l[k] -= dt;
    if (l.last > 4 && l.hp < l.maxHp && l !== this.carrier) l.hp = Math.min(l.maxHp, l.hp + dt * 5);
    l.stamina = Math.min(100, l.stamina + dt * 4);
    const p = clamp(l.t / l.T, 0, 1), m = l.m;
    switch (l.state) {
      case 'idle': case 'hop': case 'sad': case 'win': if (l.state === 'hop' && p >= 1) this.set(l, 'idle', 1); break;
      case 'run': {
        l.r = lerp(m.r0, m.r1, p); l.a = m.a0 + m.da * p; l.y = m.y0;
        if (p >= 1) this.set(l, this.phase === 'lobby' || this.phase === 'count' ? 'idle' : 'ledge', 1, { wait: this.rand(0, .2) });
        break;
      }
      case 'ledge': if (this.phase === 'play') this.thinkLedge(l, dt); break;
      case 'top': if (this.phase === 'play') this.thinkTop(l, dt); break;
      case 'climb': {
        const q = p;
        if (q < 0.14) { l.r = lerp(m.r0, m.r1, ease(q / 0.14)); l.y = m.y0; }
        else if (q < 0.84) { l.r = m.r1; l.y = lerp(m.y0, m.y1 - 0.5, (q - 0.14) / 0.70); }
        else { const e = (q - 0.84) / 0.16; l.r = lerp(m.r1, m.r2, ease(e)); l.y = lerp(m.y1 - 0.5, m.y1, ease(e)) + Math.sin(e * Math.PI) * .5; }
        l.a = m.a0 + m.da * p;
        if (p >= 1) this.arrive(l);
        break;
      }
      case 'leap': {
        l.r = lerp(m.r0, m.r1, p) + Math.sin(p * Math.PI) * 1.5; l.a = m.a0 + m.da * p;
        l.y = lerp(m.y0, m.y1, p) + Math.sin(p * Math.PI) * m.h;
        if (p >= 1) this.arrive(l);
        break;
      }
      case 'grab': {
        l.r = lerp(m.r0, m.r1, p); l.y = lerp(m.y0, m.y1, p) + Math.sin(p * Math.PI) * 1.6;
        if (p >= 1) {
          if (this.carrier) { this.set(l, 'top', 1); l.r = TOP_R; l.y = tierY(TOP); break; }
          this.carrier = l; this.ballFree = false; l.maxHp = 130; l.hp = 130; l.inv = 1.2;
          this.set(l, 'carry', 1); this.emit('grab', { lion: l });
        }
        break;
      }
      case 'carry': l.r = 0.01; l.y = tierY(TOP) + 1.05; l.a += dt * 0.5; break;
      case 'attack': {
        const o = l.target, b = l.ox, k = p < 0.45 ? ease(p / 0.45) * 0.0 - Math.sin(p / 0.45 * Math.PI) * 0.12 : p < 0.6 ? (p - 0.45) / 0.15 * 0.72 : 0.72 * (1 - ease((p - 0.6) / 0.4));
        if (o) { l.r = lerp(b.r, Math.max(o.r, .8), k); l.a = b.a + wrap(o.a - b.a) * k; l.y = lerp(b.y, o.y, k) + Math.max(0, k) * .55; }
        if (p >= 0.6 && !l.struck) { l.struck = true; this.strike(l); if (l.state !== 'attack') break; }
        if (p >= 1) { l.r = b.r; l.a = b.a; l.y = b.y; this.set(l, l.tier === TOP ? 'top' : 'ledge', 1, { wait: .15 }); }
        break;
      }
      case 'stagger': case 'roar':
        if (l.ox && l.state === 'stagger') { l.y = lerp(l.y, tierY(l.tier), Math.min(1, dt * 9)); }
        if (l.state === 'roar') l.y = tierY(l.tier);
        if (p >= 1) { l.y = tierY(l.tier); l.r = this.clampR(l); this.set(l, this.phase === 'play' ? (l.tier === TOP ? 'top' : 'ledge') : 'idle', 1, { wait: 0 }); }
        break;
      case 'fall': {
        l.r = lerp(m.r0, m.r1, 1 - (1 - p) ** 1.7); l.a = m.a0 + m.da * p;
        l.y = Math.max(m.y1, m.y0 + m.v * l.t - 0.5 * m.g * l.t * l.t);
        if (p >= 1) {
          l.tier = l.toTier; l.y = tierY(l.tier); l.r = m.r1;
          this.set(l, 'down', l.ko ? 2.0 : 0.7); this.emit('land', { lion: l, ko: l.ko });
        }
        break;
      }
      case 'down':
        if (p >= 1) {
          if (l.ko) { l.hp = l.maxHp = 100; l.stamina = Math.max(l.stamina, 50); }
          l.ko = false; l.inv = 1;
          this.set(l, this.phase === 'play' ? 'ledge' : this.phase === 'win' ? (l.team === this.winner ? 'win' : 'sad') : 'idle', 1);
        }
        break;
    }
    if (l.pendingRoar && ['ledge', 'top', 'idle'].includes(l.state)) { const T = l.pendingRoar; l.pendingRoar = 0; this.roar(l, T); }
    this.place(l);
  }

  clampR(l) { return l.tier === TOP ? TOP_R : l.tier === 0 ? Math.max(l.r, climbR(1)) : tierR(l.tier); }

  arrive(l) {
    l.tier = l.toTier; l.y = tierY(l.tier); l.r = this.clampR(l);
    if (l.tier > l.best) { l.best = l.tier; if (l.tier === TOP) this.emit('summit', { lion: l }); }
    if (l.tier !== TOP && this.isBroken(l.tier, l.a)) return this.knock(l, null, false);
    this.set(l, l.tier === TOP ? 'top' : 'ledge', 1, { wait: this.rand(0.1, 0.55) });
    if (l.kingRush > 0) { l.kingRush--; l.wait = 0; this.blast(l, 5, 1); }
    this.emit('arrive', { lion: l });
  }

  thinkLedge(l, dt) {
    l.wait -= dt;
    if (l.wait > 0) return;
    const agg = l.aggro > 0 ? 1 : 0;
    if (l.cd <= 0 && l.tier > 0 && this.rand() < dt * (agg ? 20 : 0.55) && this.tryAttack(l)) return;
    const next = l.tier + 1;
    if (next === TOP) {
      const n = this.list().filter(o => o.tier === TOP || o.toTier === TOP && (o.state === 'climb' || o.state === 'leap')).length;
      if (n >= this.rules.topCapacity && l.golden <= 0) { l.wait = .5; if (l.cd <= 0) this.tryAttack(l); return; }
    }
    if (!l.route) {
      // 选一个不拥挤、没塌的位置往上
      let best = l.a, bs = 1e9;
      for (let i = 0; i < 6; i++) {
        const a = l.a + this.rand(-1, 1) * (l.tier === 0 ? .35 : .7);
        let s = Math.abs(wrap(a - l.a)) * 1.5 + this.rand(.6);
        if (next < TOP && this.isBroken(next, a)) s += 20;
        for (const o of this.lions.values()) if (o !== l && (o.state === 'climb' || o.state === 'ledge') && (o.tier === l.tier || o.tier === next) && Math.abs(wrap(o.a - a)) * l.r < 2.4) s += 1.2;
        if (s < bs) { bs = s; best = a; }
      }
      l.route = { a: best };
    }
    const da = wrap(l.route.a - l.a), v = this.speed(l) * 3.4 / Math.max(l.r, 1) * dt;
    if (l.tier === 0 && l.r > climbR(1) + .3) l.r -= this.speed(l) * 4.2 * dt;
    else if (Math.abs(da) < v * 1.5) {
      l.route = null;
      const r2 = next === TOP ? TOP_R : tierR(next);
      if (next < TOP && this.isBroken(next, l.a)) { l.wait = .3; return; }
      l.toTier = next;
      if (l.wantLeap && l.stamina >= 22 || l.kingRush > 0) {
        l.wantLeap = false; l.stamina -= l.kingRush > 0 ? 0 : 22;
        this.go(l, 'leap', { r: r2, a: l.a + this.rand(-.12, .12), y: tierY(next), h: 1.5 }, 0.85);
        this.emit('leap', { lion: l });
      } else {
        this.go(l, 'climb', { r: climbR(next), a: l.a, y: tierY(next) }, 3.1 / this.speed(l));
        l.m.r2 = r2;
      }
      return;
    }
    l.dir = da >= 0 ? 1 : -1; l.moving = true;
    if (Math.abs(da) >= v) l.a += Math.sign(da) * v;
  }

  thinkTop(l, dt) {
    l.wait -= dt;
    l.r = lerp(l.r, TOP_R, Math.min(1, dt * 5)); l.y = tierY(TOP);
    if (l.wait > 0) return;
    if (!this.carrier && this.ballLock <= 0 && !this.list().some(o => o.state === 'grab')) {
      this.go(l, 'grab', { r: 0.01, a: l.a, y: tierY(TOP) + 1.05 }, 0.65);
      this.emit('grabTry', { lion: l });
      return;
    }
    if (l.cd <= 0 && this.rand() < dt * (l.aggro > 0 ? 20 : 1.1) && this.tryAttack(l)) return;
    l.a += l.dir * dt * 1.7 / TOP_R * this.speed(l); l.moving = true;
    if (this.rand() < dt * .3) l.dir *= -1;
  }

  separate(dt) {
    const ls = this.list();
    for (let i = 0; i < ls.length; i++) for (let j = i + 1; j < ls.length; j++) {
      const a = ls[i], b = ls[j];
      if (a.tier !== b.tier || !['ledge', 'top', 'roar', 'stagger'].includes(a.state) || !['ledge', 'top', 'roar', 'stagger'].includes(b.state)) continue;
      const r = Math.max(2, (a.r + b.r) / 2), d = wrap(a.a - b.a), min = 2.3 / r;
      if (Math.abs(d) < min && Math.abs(a.r - b.r) < 1.5) { const k = (d >= 0 ? 1 : -1) * (min - Math.abs(d)) * Math.min(1, dt * 3); a.a += k / 2; b.a -= k / 2; }
    }
  }

  // 世界坐标与朝向（forward / up）
  place(l) {
    const c = Math.cos(l.a), s = Math.sin(l.a);
    const px = l.x, pz = l.z;
    l.x = l.r * c; l.z = l.r * s;
    const out = [c, 0, s], tan = [-s * l.dir, 0, c * l.dir];
    let f = tan, u = [0, 1, 0];
    switch (l.state) {
      case 'idle': case 'hop': case 'roar': case 'win': case 'sad': case 'carry': f = out; break;
      case 'run': f = [l.x - (px ?? 0), 0, l.z - (pz ?? 0)]; if (Math.hypot(f[0], f[2]) < 1e-4) f = l.f; break;
      case 'ledge': if (l.tier === 0 && l.r > climbR(1) + .35) f = [-c, 0, -s]; break;
      case 'climb': { const p = l.t / l.T; if (p < .88) { f = [-c * .25, 1, -s * .25]; u = out; } else f = [-c, .2, -s]; break; }
      case 'leap': { const p = l.t / l.T; f = [tan[0] * .5 - c * .4, .9 - p * 1.5, tan[2] * .5 - s * .4]; break; }
      case 'grab': f = [-c, .5, -s]; break;
      case 'attack': { const o = l.target; f = [o.x - l.x, (o.y - l.y) * .5, o.z - l.z]; if (Math.hypot(...f) < .3) f = l.f; break; }
      case 'stagger': case 'fall': case 'down': { const o = l.hitBy; if (o) { f = [o.x - l.x, 0, o.z - l.z]; if (Math.hypot(...f) < .5) f = l.f; } else f = out; break; }
    }
    const n = Math.hypot(...f) || 1; l.f = f.map(v => v / n); l.u = u;
  }
}
export { BALL_Y };
