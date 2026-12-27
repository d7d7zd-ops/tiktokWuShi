// 纯逻辑：不依赖 three / DOM，可在 node 里直接跑（见 test/）。
// 赤青沿相间的攀爬线徒手爬塔、半空撕扯 → 翻身上台 → 顶台相撞。台上是二维推挤，其余是一维通道与抛物线。
import { TEAMS, KINDS, RULES, TOPY, STAGE, SHRINK, LAMPS, CLIMB_H, NECK, COLS, STAKES, climbPos, towerW } from '../config.js';
import { parseTeam, parseAction } from './commands.js';

const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), lerp = (a, b, t) => a + (b - a) * t;
const ON = new Set(['stage', 'bash', 'stagger', 'carry', 'roar', 'brace']);     // 站在台面上的状态
// 持球越久越疲劳：临近锁灯时架势最脆，断球自然集中在 7~9 秒
const FATIGUE = [.08, 14];
const BOT_NAMES = ['铁匠阿福', '宝芝林阿苏', '佛山阿胜', '猪肉荣', '鬼脚七郎', '醉拳老六', '西关二少', '十三妹', '卖鱼强', '陈家沟大壮', '洪拳小虎', '咏春阿珍', '虎门老炮', '香山阿明', '珠江船王', '顺德厨神', '擂台阿彪', '飞天阿龙', '木桩阿桂', '梅花桩九叔', '南海十三', '白云小道', '龙门阿吉', '花城阿Ken', 'Iron Fist', 'Kung Fu Leo', 'Drunken Joe', 'Little Tiger', 'Master Wu', 'Shadow Kick'];
const CATCH = .2, BIAS = 1.2;                        // 落后每盏灯的推力补偿 / 空球落点偏向断球方多少米
const GAP = 2.35;                                    // 同一条攀爬线上，前后两只的间距（米）
const GROW = 12;                                     // 互动累计多少次，幼狮长成大狮
export const STANCES = ['rush', 'attack', 'guard'];

export class Sim {
  constructor({ rng = Math.random, rules = {} } = {}) {
    this.rng = rng; this.rules = { ...RULES, ...rules }; this.lions = new Map(); this.listeners = [];
    this.round = 0; this.seq = 0; this.streak = { team: -1, n: 0 }; this.reset();
  }
  on(fn) { this.listeners.push(fn); }
  emit(type, d = {}) { d.type = type; for (const f of this.listeners) f(d); }
  list() { return [...this.lions.values()]; }
  rand(a = 1, b) { return b === undefined ? this.rng() * a : a + this.rng() * (b - a); }

  reset() {
    this.phase = 'lobby'; this.t = 0; this.time = 0; this.winner = null; this.final = 0; this.duel = null; this.zones = []; this.adv = 0; this.live = 0;
    this.rx = STAGE.rx; this.rz = STAGE.rz; 
    this.teams = TEAMS.map(t => ({ id: t.id, hold: 0, lamps: 0, drum: 0, drumOn: 0, stance: null, stanceT: 0, g: { rush: 0, attack: 0, guard: 0 }, fence: 0, kos: 0, ladderCd: 0, push: 0 }));
    this.carrier = null; this.ball = { state: 'free', x: 0, z: 0, y: TOPY + 2.6, t: 0 }; this.crit = false;
    for (const l of this.list()) if (l.bot || l.summon) this.lions.delete(l.id); else { l.slot = undefined; }
    for (const l of this.lions.values()) this.initLion(l);
    this.emit('phase', { phase: 'lobby' });
  }

  counts() { const c = [0, 0]; for (const l of this.lions.values()) c[l.team]++; return c; }
  players(team) { let n = 0; for (const l of this.lions.values()) if (l.team === team && !l.summon) n++; return n; }
  smallestTeam() { return this.players(1) < this.players(0) ? 1 : 0; }
  // 人少的一方单条弹幕更有分量，避免一边倒
  fair(team) { const a = this.players(team), b = this.players(1 - team); return clamp((a + b + 4) / (2 * a + 4), .6, 1.7); }

  // ---------- 观众入口 ----------
  chat(user, text) {
    let l = this.lions.get(user.id); const team = parseTeam(text);
    if (!l) { if (team === null) return null; l = this.join(user, team); return l && 'join'; }
    if (user.avatar) l.avatar = user.avatar;
    if (this.phase === 'lobby' && team !== null && team >= 0 && team !== l.team) { l.team = team; l.slot = undefined; this.initLion(l, true); this.emit('switch', { lion: l }); return 'switch'; }
    this.emit('say', { lion: l, text: String(text).slice(0, 24) });
    if (this.phase === 'lobby') { if (l.state === 'idle') this.set(l, 'hop', .7); return 'say'; }
    if (this.phase !== 'play') return 'say';
    const act = parseAction(text); if (!act) return 'say';
    this.command(l, act); return act;
  }
  // 一条指令三份效果：个人推力、阵营姿态槽、场上焦点（扒台拔河 / 双王角力）
  command(l, act) {
    // 机器人只是陪练：有真人在刷弹幕时，它们的指令降到 1/10 分量，胜负由真人决定
    if (!l.bot) this.live = Math.min(12, this.live + 1); const T = this.teams[l.team], f = this.fair(l.team) * (l.bot && this.live > 2 ? .1 : 1); this.xp(l, f < .3 ? .12 : 1); l.help += 1; l.boost = Math.min(3, l.boost + Math.min(1, f + .2));
    if (this.duel) this.duel.p[l.team] += f;
    const E = this.list().filter(o => o.state === 'hang');
    if (act === 'guard') { const h = E.filter(o => o.team === l.team)[0]; if (h) { h.pull += .2 * f; this.emit('tug', { lion: h, by: l, up: true }); } }
    if (act === 'attack') { const h = E.filter(o => o.team !== l.team)[0]; if (h) { h.pull -= .17 * f; this.emit('tug', { lion: h, by: l, up: false }); } l.cd = Math.min(l.cd, .15); }
    T.g[act] = Math.min(100, T.g[act] + 100 / clamp(5 + this.players(l.team) * .45, 6, 22) * f);
    this.tryStance(T);
  }
  tryStance(T) {
    if (T.stance) return; const k = STANCES.find(k => T.g[k] >= 100); if (!k) return;
    T.g[k] = 0; T.stance = k; T.stanceT = this.rules.stanceTime; this.emit('stance', { team: T.id, stance: k });
    if (k === 'guard') for (const o of this.list()) if (o.team === T.id && o.state === 'hang') this.rescue(o);
    if (k === 'rush') this.tryLadder(T);
  }
  xp(l, v) { l.xp += v; if (l.kind === 'cub' && l.xp >= GROW) { this.setKind(l, 'lion'); this.emit('grow', { lion: l }); } }

  join(user, team = -1, bot = false) {
    if (this.lions.has(user.id)) return this.lions.get(user.id);
    if (this.phase === 'win' || (this.phase === 'play' && !this.rules.lateJoin && !bot)) return null;
    if (team < 0) team = this.smallestTeam();
    if (this.lions.size >= this.rules.maxLions) {
      const free = o => o !== this.carrier && !(this.duel?.k.includes(o));
      const b = this.list().find(l => l.summon && free(l) && !ON.has(l.state)) || this.list().find(l => l.bot && l.team === team && free(l)) || this.list().find(l => l.bot && free(l));
      if (!b) { this.emit('full', { user }); return null; } this.lions.delete(b.id);
    }
    const l = this.make({ id: user.id, name: user.name || user.id, avatar: user.avatar || '', bot, team });
    this.emit('join', { lion: l }); return l;
  }
  make(o) { const l = { avatar: '', bot: false, summon: false, seed: this.rng(), likes: 0, coins: 0, wine: 0, kind: 'cub', ...o }; this.lions.set(l.id, l); this.initLion(l, true); return l; }
  // 严格对称投放：人少的一边先补，补平后左右交替
  addBots(n) { for (let i = 0; i < n; i++) { const k = this.seq++; this.join({ id: 'bot:' + k, name: BOT_NAMES[k % BOT_NAMES.length] }, this.smallestTeam(), true); } }
  summon(owner, kind, s = .55) {
    const mine = this.list().filter(l => l.summon && l.team === owner.team);
    if (mine.length >= 12 || this.lions.size >= this.rules.maxLions + 8) { const old = mine.find(l => l !== this.carrier && !ON.has(l.state)); if (!old) return null; this.lions.delete(old.id); }
    const l = this.make({ id: 'sum:' + this.seq++, name: owner.name, team: owner.team, summon: true, owner, kind });
    if (this.final < 2) this.toClimb(l, s); return l;
  }

  like(user, n = 1) {
    const l = this.lions.get(user.id); if (!l) return; l.likes += n; this.xp(l, n * .1); l.boost = Math.min(3, l.boost + n * .06);
    if (this.duel) this.duel.p[l.team] += n * .12 * this.fair(l.team);
    if (this.phase === 'play') this.drum(l.team, n * .3 * this.fair(l.team));
  }
  drum(team, v) { const T = this.teams[team]; if (T.drumOn > 0) return; T.drum += v; if (T.drum >= 100) { T.drum = 0; T.drumOn = this.rules.drumTime; this.emit('drum', { team }); } }
  follow(user) { const l = this.lions.get(user.id) || this.join(user); if (!l) return; l.guard = 8; this.xp(l, 8); this.emit('follow', { lion: l }); }
  share(user) { const l = this.lions.get(user.id); if (l) { l.drunk = Math.max(l.drunk, 6); this.drum(l.team, 15); this.emit('share', { lion: l }); } }

  gift(user, { coins = 1, count = 1, name = '' } = {}) {
    const l = this.lions.get(user.id) || this.join(user); if (!l) return null;
    count = clamp(Math.round(count) || 1, 1, 999); const unit = coins / count, G = this.rules.giftTiers, tier = [...G].reverse().find(g => unit >= g.min) || G[0], k = tier.id, foe = 1 - l.team;
    l.coins += coins; this.xp(l, 8); if (this.duel && k !== 'king') this.duel.p[l.team] += Math.min(60, 2 + coins * .35);
    this.emit('gift', { lion: l, tier, coins, count, name });
    if (this.phase !== 'play') { (l.saved ||= []).push({ coins, count }); return k; }      // 等待期送的礼，开锣后生效
    if (k === 'wine') {
      const front = this.list().filter(o => o.team === l.team && (ON.has(o.state) || o.state === 'climb')).sort((a, b) => this.front(b) - this.front(a)).slice(0, 3);
      for (const o of front) o.drunk = Math.max(o.drunk, 6 + Math.min(6, count - 1));
      for (let i = 0; i < Math.min(6, count * 2); i++) this.summon(l, 'bronze', .5 - i * .05);
      l.wine += count; while (l.wine >= 10) { l.wine -= 10; const e = this.summon(l, 'elite'); if (e) { this.drop(e, 1.2); this.emit('elite', { lion: e }); } }
    }
    if (k === 'kick') for (let i = 0; i < Math.min(5, count); i++) { const e = this.summon(l, 'kicker'); if (e) this.startKick(e, i * .45); }
    if (k === 'cracker') { const es = this.stageOf(foe), c = es.length ? es.reduce((a, o) => [a[0] + o.x / es.length, a[1] + o.z / es.length], [0, 0]) : [TEAMS[foe].side * 1.8, 0]; this.zones.push({ team: l.team, by: l, x: c[0], z: c[1], t: 3 * Math.min(3, count), tick: 0 }); this.emit('zone', { lion: l, x: c[0], z: c[1] }); }
    if (k === 'chain') { for (const o of this.list()) if (o.team === l.team && o.state === 'hang') this.rescue(o); this.teams[l.team].fence = Math.max(this.teams[l.team].fence, 0) + 6 * Math.min(3, count); const e = this.summon(l, 'heavy'); if (e) this.drop(e, 2.2); this.emit('fence', { team: l.team, lion: l }); }
    if (k === 'golden') { l.golden = Math.max(0, l.golden) + 10 * Math.min(3, count); l.poise = KINDS.golden.poise; if (!ON.has(l.state)) this.drop(l, 1.6); }
    if (k === 'king') this.crownKing(l);
    return k;
  }

  crownKing(l) {
    if (this.duel) { this.duel.p[l.team] += 40; return; }                                  // 角力中再送狮王：直接折算助力
    const foe = this.list().find(o => o.team !== l.team && o.king > 0 && !['fall', 'down'].includes(o.state));
    l.king = 15; l.golden = 0; l.poise = KINDS.king.poise;
    if (this.carrier === l) return foe && ON.has(foe.state) ? this.startDuel(l) : this.smash(l);
    this.drop(l, .4, foe ? 'duel' : 'smash');
  }
  smash(l) {
    if (this.duel) return;
    this.emit('smash', { lion: l });
    for (const o of this.list()) if (o.team !== l.team && ON.has(o.state) && o.king <= 0) {
      if (o.golden > 0) { o.golden = 0; this.emit('shatter', { lion: o, by: l }); }
      if (o === this.carrier) this.loseBall(l, true);
      const d = Math.sign(o.x - l.x) || TEAMS[o.team].side; if (this.K(o).big) this.shove(o, d * 9, 1.2, l); else this.ko(o, l);
    }
    if (this.carrier && this.carrier.team !== l.team) this.loseBall(l, true);
    if (!this.carrier) this.grab(l, true);
  }
  startDuel(l) {
    const foe = this.list().find(o => o.team !== l.team && o.king > 0 && ON.has(o.state)); if (this.duel) return; if (!foe) return this.smash(l);
    const k = l.team === 0 ? [l, foe] : [foe, l]; if (this.carrier) this.loseBall(l, true);
    for (const z of k) { z.golden = 0; z.king = Math.max(z.king, 9); this.set(z, 'duel', 99); z.y = TOPY; z.z = 0; }
    for (const o of this.list()) if (ON.has(o.state) && !k.includes(o)) { o.vx = 0; this.set(o, 'brace', 99); }
    this.duel = { t: this.rules.duelTime, p: [0, 0], k, x: 0, last: l.team }; this.emit('duel', { a: k[0], b: k[1] });
  }
  endDuel() {
    const { p, k, last } = this.duel, w = p[0] === p[1] ? 1 - last : p[0] > p[1] ? 0 : 1, W = k[w], L = k[1 - w]; this.duel = null;
    this.set(W, 'stage', 1); for (const o of this.list()) if (o.state === 'brace') this.set(o, 'stage', 1);
    L.king = 0; L.golden = 0; W.x = TEAMS[W.team].side * .6; this.ko(L, W, true); W.king = Math.max(W.king, 8); this.emit('duelEnd', { win: W, lose: L, p });
    this.ball.state = 'free'; this.grab(W, true);
  }

  // ---------- 主播 ----------
  start() {
    if (this.phase !== 'lobby' || this.lions.size < 1) return false;
    const a = this.players(0), b = this.players(1), need = Math.max(8, a, b); for (let i = a + b; i < need * 2 && this.lions.size < this.rules.maxLions; i++) this.addBots(1); // 双方补平
    if (this.list().some(l => !l.bot)) for (const l of this.list()) if (l.bot) { l.xp = 0; l.kind = 'cub'; l.poise = KINDS.cub.poise; }   // 有真人时，机器人从幼狮起步
    this.phase = 'count'; this.t = 0; this.round++; this.emit('phase', { phase: 'count' }); return true;
  }
  finish() { if (this.phase === 'play') this.win(this.bestTeam()); }
  bestTeam() { const [a, b] = this.teams; return a.hold !== b.hold ? +(b.hold > a.hold) : a.kos !== b.kos ? +(b.kos > a.kos) : +(this.adv < 0); }
  forceFinal() { if (this.phase === 'play' && !this.final) this.time = Math.max(this.time, this.rules.roundTime - this.finalAt()); }
  finalAt() { return Math.min(this.rules.finalTime, this.rules.roundTime * .4); }

  // ---------- 狮子 ----------
  K(l) { return l.king > 0 ? KINDS.king : l.golden > 0 ? KINDS.golden : KINDS[l.kind]; }
  setKind(l, k) { l.kind = k; l.poise = Math.max(l.poise || 0, KINDS[k].poise); }
  size(l) { return this.K(l).size; }
  front(l) { return ON.has(l.state) ? 10 - TEAMS[l.team].side * l.x : l.state === 'climb' ? l.s : -1; }
  stageOf(team) { return this.list().filter(l => l.team === team && ON.has(l.state)); }
  pushOf(l) {
    const T = this.teams[l.team]; let p = this.K(l).push * (1 + l.boost * .25);
    if (l.drunk > 0) p *= 1.4; if (T.stance === 'attack') p *= 1.35; if (T.drumOn > 0) p *= 1.15; if (l.state === 'stagger') p *= .3;
    p *= 1 + CATCH * Math.max(0, this.teams[1 - l.team].lamps - T.lamps); return p; // 落后方每差一盏灯推力加成
  }
  wtOf(l) { const T = this.teams[l.team]; let w = this.K(l).wt; if (l === this.carrier) w *= T.stance === 'guard' ? 3 : 1.5; if (T.stance === 'attack') w *= .88; if (T.fence > 0) w *= 1.6; return w; }

  initLion(l, entering = false) {
    const side = TEAMS[l.team].side;
    Object.assign(l, { state: 'idle', t: 0, T: 1, x: 0, y: 0, z: 0, vx: 0, vz: 0, s: 0, cd: this.rand(.5, 1.5), boost: 0, drunk: 0, guard: 0, golden: 0, king: 0, pull: 0, flash: 0, lane: [-1.35, 0, 1.35][Math.floor(this.rand(3))], f: [0, 0, 1], u: [0, 1, 0], kos: 0, held: 0, saves: 0, help: 0, hits: 0, hitBy: null, botT: this.rand(1, 4), xp: l.summon ? 0 : l.bot && this.rand() < .3 ? GROW : 0, spin: 0, lat: 0, latv: 0, sw: 0, foe: null, col: 0, cx: 0, hopT: 1, hops: null, after: null, tgt: null });
    if (!l.summon) l.kind = l.xp >= GROW ? 'lion' : 'cub'; l.poise = KINDS[l.kind].poise;
    if (l.summon) return;
    if (this.phase !== 'lobby') return this.toClimb(l, 0);
    if (l.slot === undefined) { const used = new Set(this.list().filter(o => o !== l && o.team === l.team).map(o => o.slot)); let s = 0; while (used.has(s)) s++; l.slot = s; }
    const row = Math.floor(l.slot / 5), col = l.slot % 5; l.home = { x: side * (1.7 + col * 2.05 + (row % 2) * .9), z: 19.5 - row * 2.3 };
    if (entering) { l.x = l.home.x + side * 9; l.z = l.home.z + 1; this.move(l, 'run', { x: l.home.x, y: 0, z: l.home.z }, 1.3); } else { l.x = l.home.x; l.z = l.home.z; }
    l.f = [-side * .35, 0, 1];
  }
  set(l, state, T, extra) { l.state = state; l.t = 0; l.T = T; if (extra) Object.assign(l, extra); }
  move(l, state, to, T, h = 0, extra) { this.set(l, state, T, extra); l.m = { x0: l.x, y0: l.y, z0: l.z, x1: to.x, y1: to.y, z1: to.z, h }; }
  // 上架：挑本队最空的一条攀爬线；起点有人就在塔前空地排队
  toClimb(l, s = 0, keep = false, col) {
    if (this.final >= 2 && s < NECK) return this.toNeck(l); if (!keep) l.poise = this.K(l).poise;
    const own = [0, 1, 2].map(i => i * 2 + l.team), on = c => this.list().filter(o => o !== l && o.team === l.team && o.state === 'climb' && o.col === c);
    if (col === undefined) { const low = c => Math.min(1, ...on(c).map(o => o.s)), n = s > 0 ? c => on(c).filter(o => Math.abs(o.s - s) * CLIMB_H < GAP).length : c => -Math.min(low(c), GAP / CLIMB_H); col = own.sort((a, b) => n(a) - n(b) || (a * 7 + l.seed * 9) % 5 - (b * 7 + l.seed * 9) % 5)[0]; if (s <= 0) s = Math.max(-1.1, Math.min(0, low(col) - GAP / CLIMB_H)); }
    Object.assign(l, { s, col, cx: col, vx: 0, vz: 0, pull: 0, spin: 0, lat: 0, latv: 0, sw: 0, foe: null, hopT: this.rand(1, 3) }); const p = climbPos(col, s); l.x = p.x; l.y = p.y; l.z = p.z; this.set(l, 'climb', 1);
  }
  // 缩圈后下半截已塌：从两侧飞扑，直接抓住塔颈
  toNeck(l) { const side = TEAMS[l.team].side, col = Math.floor(this.rand(3)) * 2 + l.team, p = climbPos(col, NECK + .04); l.x = side * 10; l.y = 4.5; l.z = 7; l.poise = this.K(l).poise; l.col = col; this.move(l, 'fly', p, .9, 2.2, { after: 'climb' }); }
  // 从天而降到本方半台
  drop(l, x, after = 'stage') { const side = TEAMS[l.team].side; if (l === this.carrier) return; l.x = side * (x + 1.5); l.y = TOPY + 16; l.z = after === 'stage' ? l.lane * .8 : .2; l.pull = 0; this.move(l, 'fly', { x: side * x, y: TOPY, z: l.z }, after === 'stage' ? .7 : 1.05, 0, { after, falling: true }); }

  tryLadder(T) {
    if (T.ladderCd > 0 || this.final >= 2) return false;
    const c = this.list().filter(l => l.team === T.id && l.state === 'climb' && l.s < .22 && this.K(l).size <= 1 || l.team === T.id && l.state === 'ladder').slice(0, 6); if (c.length < 6) return false;
    T.ladderCd = 18; const side = TEAMS[T.id].side, pos = [[-.95, 0], [.95, 0], [0, 0, 1], [-.5, 1.35], [.5, 1.35], [0, 2.7]];
    c.sort((a, b) => a.s - b.s).forEach((l, i) => { const [dx, y, z = 0] = pos[i]; this.move(l, 'ladder', { x: side * 9 + dx, y, z: 10.4 + z }, 1.5, 1.6, { top: i === 5 }); });
    this.emit('ladder', { team: T.id, lion: c[5] }); return true;
  }
  startKick(l, delay) {
    const s = TEAMS[l.team].side; l.x = s * 10; l.y = 1.5; l.z = 8.4; l.hops = STAKES.map(([x, y, z]) => [s * x, y, z]); l.wait = delay; this.set(l, 'kickwait', delay || .01);
  }
  nextHop(l) {
    if (l.hops.length) { const [x, y, z] = l.hops.shift(); this.move(l, 'kick', { x, y, z }, .25, 1.2); this.emit('hop', { lion: l }); return; }
    l.hops = null; const o = this.carrier && this.carrier.team !== l.team ? this.carrier : this.stageOf(1 - l.team).sort((a, b) => Math.abs(a.x) - Math.abs(b.x))[0];
    l.tgt = o || null; this.move(l, 'kick', o ? { x: o.x + TEAMS[l.team].side * .6, y: TOPY + .5, z: o.z } : { x: TEAMS[l.team].side * 1.2, y: TOPY, z: 0 }, .34, 1.7, { last: true }); this.emit('kickOff', { lion: l, target: o });
  }

  // ---------- 台上判定 ----------
  inside(x, z, m = 0) { return (Math.abs(x) / (this.rx - m)) ** 4 + (Math.abs(z) / (this.rz - m)) ** 4 <= 1; }
  shove(o, vx, dur, by) { if (this.teams[o.team].fence > 0) vx *= .35; if (this.duel?.k.includes(o)) return; if (o === this.carrier) vx *= .2 + this.prog(); o.vx += vx / Math.sqrt(this.wtOf(o)); o.hitBy = by; if (o !== this.carrier) this.set(o, 'stagger', .3 + dur * .3); }
  hit(o, dmg, by, vx) {
    if (this.duel || !ON.has(o.state) || o.state === 'brace') return; o.hitBy = by;
    if (o.king > 0) { o.flash = .6; o.poise -= dmg * .5; } else if (o.golden > 0) { o.flash = .5; o.poise -= dmg * .22; } else { if (o === this.carrier && this.teams[o.team].stance === 'guard') dmg *= .5; if (o.guard > 0) dmg *= .5; if (o === this.carrier) dmg *= (FATIGUE[0] + FATIGUE[1] * this.prog() ** 5) * (1 + .3 * this.teams[o.team].lamps); o.flash = 1; o.poise -= dmg; }
    const ko = o.poise <= 0, car = o === this.carrier; this.emit('hit', { a: by, b: o, ko, carrier: car });
    if (o.golden <= 0 && o.king <= 0) this.shove(o, vx, .5, by);
    if (!ko) return; by.hits++;
    if (car) this.loseBall(by); if (o.golden > 0 || o.king > 0) { o.golden = 0; if (o.king > 0) o.king = 0; }
    if (this.K(o).big) { o.poise = this.K(o).poise * .6; this.shove(o, Math.sign(vx) * 9, 1.4, by); } else this.ko(o, by);
  }
  bash(l, o) { this.set(l, 'bash', .5, { tgt: o, struck: false }); l.cd = this.rand(1.25, 1.9) / (this.teams[l.team].stance === 'attack' ? 1.35 : 1); this.emit('bash', { a: l, b: o }); }
  strike(l) {
    const o = l.tgt; if (!o || !this.lions.has(o.id) || !ON.has(o.state)) return; const d = Math.sign(o.x - l.x) || -TEAMS[l.team].side;
    if (o.kind === 'elite' && o.golden <= 0 && l.king <= 0 && l.golden <= 0 && this.rand() < .4) { this.emit('throw', { a: o, b: l }); this.shove(l, TEAMS[l.team].side * 13, 2, o); l.poise -= 25; return; } // 醉拳借力反摔
    this.hit(o, 13 * this.pushOf(l) ** .6, l, d * 2.6 * Math.sqrt(this.pushOf(l)));
  }
  edge(o) {
    const by = o.hitBy, side = Math.sign(o.x) || TEAMS[o.team].side;
    if (o === this.carrier) this.loseBall(by);
    if (this.K(o).big && o.inv !== this.t && (o.hangCd || 0) <= 0) {
      o.golden > 0 || (o.golden = 0); const z = clamp(o.z, -this.rz + .7, this.rz - .4); let x = this.rx * (1 - (Math.abs(z) / this.rz) ** 4) ** .25 * side;
      o.z = z;
      Object.assign(o, { x: x + side * .35, y: TOPY - 1.55, vx: 0, vz: 0, pull: 0, hx: side }); this.set(o, 'hang', this.rules.hangTime); this.emit('hang', { lion: o, by }); return;
    }
    this.ko(o, by);
  }
  rescue(o, by) { const s = Math.sign(o.x) || 1; o.hangCd = 2.5; o.poise = Math.max(o.poise, this.K(o).poise * .5); this.move(o, 'fly', { x: s * (this.rx - 1.4), y: TOPY, z: o.z * .6 }, .45, .9, { after: 'stage' }); this.emit('rescue', { lion: o }); }
  ko(o, by, far = false) {
    if (o === this.carrier) this.loseBall(by);
    const side = Math.sign(o.x) || TEAMS[o.team].side; if (by && by.team !== o.team) { const w = by.owner || by; w.kos++; this.teams[by.team].kos++; this.xp(w, 2); this.drum(by.team, 5); }
    o.golden = 0; o.king = 0; o.vx = o.vz = 0;
    if (o.state === 'climb') { this.move(o, 'fall', { x: o.x * 1.1 + this.rand(-1.5, 1.5), y: 0, z: this.rand(9, 13) }, .55 + o.y * .055, .9, { spin: 1 }); this.emit('ko', { a: by, b: o, climb: true }); return; }   // 从木架上仰面坠落
    this.move(o, 'fall', { x: side * this.rand(9.2, 11.5) * (far ? 1.15 : 1), y: 0, z: this.rand(5, 10) }, 1.45, far ? 4 : 1.8, { spin: this.rand() < .5 ? 1 : 2 }); this.emit('ko', { a: by, b: o });
  }

  // ---------- 半空撕扯：左右相邻的两条线必是对手，够得着就互相抓挠；架势被打空的滑落一截或直接坠地 ----------
  climbTick(dt) {
    const L = this.list().filter(l => l.state === 'climb'); for (const l of L) l.foe = null;
    for (const l of L) { if (l.s < .03) continue; let d = 1.9; for (const o of L) if (o.team !== l.team && o.s >= .03 && Math.abs(o.cx - l.cx) < 1.4) { const q = Math.abs(o.s - l.s) * CLIMB_H; if (q < d) { d = q; l.foe = o; } } }
    for (const l of L) {
      if (l.state !== 'climb') continue; const o = l.foe, dir = o ? Math.sign(o.cx - l.cx) || 1 : 0;
      if (l.sw > 0 && (l.sw -= dt) <= .2 && !l.struck) { l.struck = true; if (o && o.state === 'climb') this.clash(l, o, dir); }
      else if (o && l.sw <= 0 && l.cd <= 0) { l.cd = this.rand(.9, 1.7) / (this.teams[l.team].stance === 'attack' ? 1.35 : 1); l.sw = .42; l.struck = false; }
      const want = dir * (l.sw > .2 ? -.25 : l.sw > 0 ? .45 : .08); l.latv += ((want - l.lat) * 90 - l.latv * 13) * dt; l.lat = clamp(l.lat + l.latv * dt, -.7, .7);
    }
  }
  clash(l, o, dir) {
    const T = this.teams[o.team], q = this.pushOf(l) / this.pushOf(o); let dmg = 12 * this.pushOf(l) ** .6; if (T.stance === 'guard') dmg *= .5; if (o.guard > 0) dmg *= .5; if (T.fence > 0) dmg *= .6;
    o.poise -= dmg; o.flash = Math.max(o.flash, .4); o.hitBy = l; o.latv = dir * 3.4 * Math.min(1.8, q ** .5); o.s = Math.max(.03, o.s - .3 * Math.min(2, q) / Math.sqrt(this.K(o).wt) / CLIMB_H); const ko = o.poise <= 0; this.emit('clash', { a: l, b: o, ko });
    if (!ko) return; l.hits++; if (!this.K(o).big || !this.tumble(o, l)) this.ko(o, l);
  }
  // 大狮脱手：滑落一截后重新抓住木架，保住半条路
  tumble(o, by) {
    const s = o.s - 4.6 / CLIMB_H; if (s < (this.final >= 2 ? NECK : .05)) return false;
    const w = by.owner || by; w.kos++; this.teams[by.team].kos++; this.xp(w, 1); this.drum(by.team, 3); o.s = s; o.cx = o.col; this.move(o, 'tumble', climbPos(o.col, s), .6, 0, { spin: 0 }); this.emit('tumble', { a: by, b: o }); return true;
  }

  // ---------- 绣球：每满一盏锁死，掉球只清未锁的 ----------
  seg() { return this.rules.holdToWin / LAMPS; }
  prog() { const c = this.carrier; if (!c) return 0; const T = this.teams[c.team], g = this.seg(); return (T.hold - T.lamps * g) / g; }
  grab(l, steal = false) {
    this.carrier = l; this.ball.state = 'held'; this.crit = false; l.vx *= .3; l.poise = Math.max(l.poise, this.K(l).poise, 70); if (!['duel', 'roar'].includes(l.state)) this.set(l, 'carry', 1); this.emit('grab', { lion: l, steal });
  }
  loseBall(by, steal = false) {
    const c = this.carrier; if (!c) return; const T = this.teams[c.team], locked = T.lamps * this.seg(), lost = T.hold - locked, prog = by ? this.prog() : 0; T.hold = locked;
    this.carrier = null; this.crit = false; if (c.state === 'carry') this.set(c, 'stage', 1); if (by && by.team !== c.team) (by.owner || by).hits += 3;
    Object.assign(this.ball, { state: 'loose', t: 0, x0: c.x, z0: c.z, x1: clamp(BIAS * TEAMS[1 - c.team].side + c.x * .2 + this.rand(-1.1, 1.1), -this.rx * .5, this.rx * .5), z1: this.rand(-.6, .6) }); this.emit('ballDrop', { lion: c, by, lost, prog, steal });
  }

  win(team) {
    this.winner = team; this.phase = 'win'; this.t = 0; this.zones = []; this.duel = null; for (const T of this.teams) T.fence = 0; const mates = this.list().filter(l => l.team === team && !l.summon);
    const score = l => l.held * 2 + l.kos * 5 + l.saves * 4 + l.hits * 2 + l.help * .7 + l.coins * .05, mvp = mates.sort((a, b) => score(b) - score(a))[0] || null;
    const ended = this.streak.team !== team && this.streak.n >= 2 ? this.streak.n : 0; this.streak = this.streak.team === team ? { team, n: this.streak.n + 1 } : { team, n: 1 };
    const top = k => this.list().filter(l => !l.summon).sort((a, b) => b[k] - a[k])[0];
    for (const l of this.list()) if (l !== mvp) { if (l.team !== team) { if (l.y > 1 && l.state !== 'fall') { l.golden = l.king = 0; this.move(l, 'fall', { x: TEAMS[l.team].side * this.rand(8, 12), y: 0, z: this.rand(4, 11) }, this.rand(1.2, 1.7), 1.5, { spin: 1 }); } else if (l.state !== 'fall') this.set(l, 'sad', 99); } else if (ON.has(l.state)) { l.x = clamp(l.x, -this.rx, this.rx); this.set(l, 'win', 99); } else if (l.state !== 'fall') { if (l.state === 'hang' || l.state === 'fly' || l.state.startsWith('kick')) { l.y = TOPY; l.x = TEAMS[l.team].side * 2.4; l.z = -.8; } this.set(l, 'win', 99); } }
    if (mvp) { Object.assign(mvp, { x: TEAMS[team].side * .9, y: TOPY, z: .5, vx: 0, golden: 0, king: 99 }); this.set(mvp, 'win', 99); } this.carrier = mvp; this.ball.state = 'held';
    this.emit('win', { team, mvp, ended, streak: this.streak.n, topKo: top('kos'), topHeld: top('held'), topHelp: top('help') }); this.emit('phase', { phase: 'win' });
  }

  // ---------- 推进 ----------
  update(dt) {
    this.t += dt;
    if (this.phase === 'count' && this.t >= 4) {
      this.phase = 'play'; this.t = this.time = 0; this.lions = new Map([...this.lions].map(e => [this.rng(), e]).sort((a, b) => a[0] - b[0]).map(e => e[1])); for (const l of this.list()) l.state = 'wait';   // 打乱结算顺序，哪一营都不占先手
      for (const l of this.list()) this.toClimb(l, 0);
      const S = this.streak; if (S.n >= 1) { this.teams[1 - S.team].drum = Math.min(90, S.n * 25); if (S.n >= 2) this.emit('bounty', { team: 1 - S.team, n: S.n }); }
      this.emit('phase', { phase: 'play' }); for (const l of this.list()) if (l.saved) { const s = l.saved; l.saved = null; for (const g of s.slice(0, 5)) this.gift(l, g); }
    }
    if (this.phase === 'play') this.rulesTick(dt); if (this.phase === 'play' && !this.duel && this.final < 2) this.climbTick(dt);
    for (const l of this.list()) this.step(l, dt);
    if (this.phase === 'play') this.stageTick(dt);
    for (const l of this.lions.values()) this.face(l);
  }

  rulesTick(dt) {
    if (this.duel) { const D = this.duel; for (const l of this.lions.values()) if (l.bot && (l.botT -= dt) <= 0) { l.botT = this.rand(.6, 2); this.command(l, this.rand() < .6 ? 'attack' : 'guard'); } D.t -= dt; const s = D.p[0] + D.p[1]; D.x = lerp(D.x, s ? clamp((D.p[0] - D.p[1]) / Math.max(12, s) * 1.6, -1.4, 1.4) : 0, Math.min(1, dt * 4)); if (D.t <= 0) this.endDuel(); return; }
    this.time += dt; this.live = Math.max(0, this.live - dt * .6); const left = this.rules.roundTime - this.time;
    if (!this.final && left <= this.finalAt()) { this.final = 1; this.finalT = 1.8; this.emit('finalWarn'); }
    if (this.final === 1 && (this.finalT -= dt) <= 0) this.collapse();
    for (const T of this.teams) {
      T.ladderCd -= dt; if (T.fence > 0 && (T.fence -= dt) <= 0) this.emit('fenceOff', { team: T.id }); if (T.drumOn > 0) T.drumOn -= dt;
      if (T.stance && (T.stanceT -= dt) <= 0) { T.stance = null; this.tryStance(T); } if (T.stance === 'rush') this.tryLadder(T);
      for (const k of STANCES) if (T.g[k] < 100) T.g[k] = Math.max(0, T.g[k] - dt * 2);
    }
    for (const l of this.lions.values()) if (l.bot && (l.botT -= dt) <= 0) { l.botT = this.rand(1.2, 4.2); const r = this.rand(); this.command(l, r < .34 ? 'rush' : r < .7 ? 'attack' : 'guard'); if (this.rand() < .3) this.like(l, this.live > 2 ? 1 : 6); }
    for (const z of this.zones) { z.t -= dt; if ((z.tick -= dt) <= 0) { z.tick = .3; this.emit('boom', z); for (const o of this.stageOf(1 - z.team)) if (Math.hypot(o.x - z.x, o.z - z.z) < 2.5 && o.golden <= 0 && o.king <= 0) { const f = this.teams[o.team].fence > 0, side = TEAMS[o.team].side; o.flash = .8; if (o === this.carrier) { o.poise -= f ? 3 : 9; if (o.poise <= 0) this.loseBall(z.by); } if (f) continue; if (!this.K(o).big && o !== this.carrier && this.rand() < .3) this.ko(o, z.by); else this.shove(o, side * 5.2, .3, z.by); } } }
    this.zones = this.zones.filter(z => z.t > 0);
    // 绣球
    const b = this.ball, c = this.carrier;
    if (c) {
      const T = this.teams[c.team], sp = c.golden > 0 ? 1.5 : 1; T.hold += dt * sp; c.held += dt; const g = this.seg();
      if (!this.crit && this.prog() >= .78) { this.crit = true; this.emit('critical', { lion: c, team: c.team }); }
      if (T.hold >= (T.lamps + 1) * g - 1e-6) { T.lamps++; this.crit = false; this.emit('lamp', { team: c.team, n: T.lamps, lion: c }); if (T.lamps >= LAMPS) { T.hold = this.rules.holdToWin; return this.win(c.team); } if (this.rules.matchPointFinal && T.lamps === LAMPS - 1) this.forceFinal(); }
    } else if (b.state === 'loose') { b.t += dt / 1.25; const p = Math.min(1, b.t); b.x = lerp(b.x0, b.x1, p); b.z = lerp(b.z0, b.z1, p); b.y = TOPY + 2.4 + (p < 1 ? Math.sin(p * Math.PI) * 4.6 : 0) - p * .9; if (p >= 1) b.state = 'free'; }
    if (left <= 0) this.win(this.bestTeam());
  }

  collapse() {
    this.final = 2; this.rx = STAGE.rx * SHRINK; this.rz = STAGE.rz * SHRINK; this.emit('collapse');
    const c = this.carrier; if (c) { const T = this.teams[c.team], h = T.hold; this.loseBall(null); T.hold = h; this.ball.x1 = this.ball.z1 = 0; } // 塌台震落绣球，双方重抢；已读秒数保留
    for (const l of this.list()) {
      if (['ladder', 'kickwait'].includes(l.state) || ['climb', 'tumble'].includes(l.state) && l.s < NECK) { l.hitBy = null; this.move(l, 'fall', { x: l.x * 1.25, y: 0, z: l.z + 3 }, .3 + Math.sqrt(l.y) * .25, .4, { spin: 1 }); }
      else if (ON.has(l.state)) { l.hitBy = null; if (!this.inside(l.x, l.z)) this.edge(l); }
      else if (l.state === 'hang') this.ko(l, l.hitBy);
    }
  }

  step(l, dt) {
    l.t += dt; l.cd -= dt; l.flash = Math.max(0, l.flash - dt * 4); l.boost = Math.max(0, l.boost - dt * .35);
    for (const k of ['drunk', 'guard', 'hangCd', 'golden', 'king']) if (l[k] > 0 && !(k === 'king' && (this.duel || this.phase === 'win')) && !((k === 'golden' || k === 'king') && l.state === 'fly') && (l[k] -= dt) <= 0) { l[k] = 0; if (k === 'golden' || k === 'king') l.poise = Math.min(l.poise, KINDS[l.kind].poise); }
    if (ON.has(l.state) && l !== this.carrier) l.poise = Math.min(this.K(l).poise, l.poise + dt * 4);
    const p = clamp(l.t / l.T, 0, 1), m = l.m, T = this.teams[l.team];
    const arc = q => { l.x = lerp(m.x0, m.x1, q); l.z = lerp(m.z0, m.z1, q); l.y = lerp(m.y0, m.y1, q) + 4 * m.h * q * (1 - q); };
    switch (l.state) {
      case 'hop': if (p >= 1) this.set(l, 'idle', 1); break;
      case 'run': arc(p); if (p >= 1) this.set(l, 'idle', 1); break;
      case 'climb': {
        if (this.phase !== 'play' || this.duel) break; let v = 1.75 + l.seed * .2 + l.boost * .12; if (T.stance === 'rush') v *= 1.3; if (T.drumOn > 0) v *= 1.35; if (l.drunk > 0) v *= 1.3;
        const m = d => d * CLIMB_H, mates = this.list().filter(o => o !== l && o.team === l.team && o.state === 'climb'), foes = this.list().filter(o => o.team !== l.team && o.state === 'climb' && o.s > 0);
        if (l.s < 0) v = 4.5;                                                                          // 空地上是跑
        else if (l.foe) { const a = this.pushOf(l), b = this.pushOf(l.foe); v *= .25 + .7 * a / (a + b); }     // 撕扯时按推力分速度
        else { let up = 7, dn = 7; for (const o of foes) if (Math.abs(o.cx - l.cx) < 1.4) { const d = m(o.s - l.s); if (d > 0) up = Math.min(up, d); else dn = Math.min(dn, -d); } if (up < 7) v *= 1.4; else if (dn < 7) v *= .6; }   // 旁边有对手在上就追，甩开了就回身等着打
        if (l.s >= 0) v *= 1 + .8 * Math.sin(this.time * 7 + l.seed * 30);                             // 一蹬一抓，一顿一顿地往上蹿
        let cap = 1; for (const o of mates) if (o.col === l.col && o.s > l.s) cap = Math.min(cap, o.s - GAP / CLIMB_H);
        let next = l.s + v * dt / CLIMB_H, stuck = next > cap; if (stuck) next = Math.max(l.s, cap);
        // 跳桩：头顶被自己人堵住，或身边没有对手，就越过一条线，跳到另一条本队的线上
        if ((l.hopT -= dt) <= 0 && l.s > .05 && l.cx === l.col && !l.foe) { l.hopT = this.rand(1.2, 3); const c = [l.col - 2, l.col + 2].filter(c => c >= 0 && c < COLS && !mates.some(o => o.col === c && Math.abs(m(o.s - l.s)) < GAP)).sort((a, b) => foes.filter(o => Math.abs(o.cx - b) < 1.4 && Math.abs(m(o.s - l.s)) < 3).length - foes.filter(o => Math.abs(o.cx - a) < 1.4 && Math.abs(m(o.s - l.s)) < 3).length)[0]; if (c !== undefined && (stuck || !foes.some(o => Math.abs(o.cx - l.cx) < 1.4 && Math.abs(m(o.s - l.s)) < 5))) { l.col = c; l.hx0 = l.cx; this.emit('hop', { lion: l }); } }
        let out = 0; if (l.cx !== l.col) { const d = l.col - l.cx; l.cx = Math.abs(d) < dt * 4 ? l.col : l.cx + Math.sign(d) * dt * 4; out = Math.sin(clamp(Math.abs(l.cx - l.hx0) / 2, 0, 1) * Math.PI) * 1.5; next = l.s; }
        if (next >= .9999 && l.cx === l.col) { const n = this.list().filter(o => o.team === l.team && (ON.has(o.state) || o.after === 'vault' && o.state === 'fly')).length; if (n < this.rules.topCap + (l.summon || l.golden > 0 ? 2 : 0)) { const side = TEAMS[l.team].side; l.poise = Math.max(l.poise, this.K(l).poise * .7); l.foe = null; this.move(l, 'fly', { x: side * clamp(side * l.x, 1.5, this.rx - 1), y: TOPY, z: this.rz * .45 }, .6, 1.5, { after: 'vault' }); this.emit('vault', { lion: l }); break; } }
        l.moving = next > l.s + 1e-5 || out > 0; l.s = Math.min(1, next); const q = climbPos(l.cx, l.s, l.lat, out); l.x = q.x; l.y = q.y; l.z = q.z; break;
      }
      case 'tumble': arc(p); if (p >= 1) { const s = l.s; l.poise = this.K(l).poise * .7; this.toClimb(l, s, true, l.col); l.cd = 1; this.emit('catch', { lion: l }); } break;
      case 'ladder': if (p < .45) arc(p / .45); else { l.x = m.x1; l.y = m.y1; l.z = m.z1; } if (p >= 1) { if (l.top) { this.move(l, 'fly', { x: -TEAMS[l.team].side * .1, y: TOPY, z: .3 }, .95, 6, { after: 'stage', vanguard: true }); l.drunk = 4; this.emit('launch', { lion: l }); } else this.toClimb(l, clamp(l.s, .02, .4)); } break;
      case 'fly':
        if (l.falling) { l.x = lerp(m.x0, m.x1, p); l.y = lerp(m.y0, m.y1, p * p); } else arc(p);
        if (p >= 1) { const a = l.after; l.falling = false; l.vx = l.vz = 0; l.after = null; if (a === 'climb') { this.toClimb(l, NECK + .04, true, l.col); this.emit('catch', { lion: l }); break; } this.set(l, 'stage', 1); this.emit('landTop', { lion: l, after: a }); if (a === 'smash') this.smash(l); if (a === 'duel') this.startDuel(l); if (l.vanguard) { l.vanguard = false; for (const o of this.stageOf(1 - l.team)) if (Math.hypot(o.x - l.x, o.z - l.z) < 2) this.hit(o, 26, l, TEAMS[o.team].side * 6); } } break;
      case 'kickwait': if (p >= 1) this.nextHop(l); break;
      case 'kick': arc(p); if (p >= 1) { if (!l.last) { this.nextHop(l); break; } l.last = false; l.y = TOPY; l.vx = 0; this.set(l, 'stage', 1); const o = l.tgt; if (o && ON.has(o.state) && this.lions.has(o.id)) { this.emit('kickHit', { a: l, b: o }); this.hit(o, o === this.carrier ? 88 : 60, l, TEAMS[o.team].side * 8); } } break;
      case 'bash': if (p >= .5 && !l.struck) { l.struck = true; this.strike(l); if (l.state !== 'bash') break; } if (p >= 1) this.set(l, l === this.carrier ? 'carry' : 'stage', 1); break;
      case 'stagger': if (p >= 1) this.set(l, 'stage', 1); break;
      case 'hang': {                                              // 3.5 秒扒台拔河
        if (this.duel) { l.t -= dt; break; } if (l.pull >= 1) { l.saves++; this.rescue(l); break; } if (l.pull <= -1 || p >= 1 && l.pull <= .15) { this.ko(l, l.hitBy); break; } if (p >= 1) this.rescue(l); break;
      }
      case 'fall': arc(1 - (1 - p) ** 1.0); if (m.h && p < 1) { l.y = m.y0 + (m.y1 - m.y0) * p * p + 4 * m.h * p * (1 - p); } if (p >= 1) { l.y = 0; this.emit('land', { lion: l }); if (l.summon) { this.lions.delete(l.id); break; } this.set(l, 'down', this.final >= 2 ? .5 : 1.1); } break;
      case 'down': if (p >= 1) { if (this.phase === 'win') this.set(l, l.team === this.winner ? 'win' : 'sad', 99); else this.toClimb(l, 0); } break;
    }
  }

  stageTick(dt) {
    const A = this.stageOf(0), B = this.stageOf(1), all = (this.first = !this.first) ? [...A, ...B] : [...B, ...A], c = this.carrier, b = this.ball;
    // 台沿下等位的后备也贡献部分推力
    const tot = i => { let s = 0; for (const l of this.lions.values()) if (l.team === i) { if (ON.has(l.state)) s += this.pushOf(l); else if (l.state === 'climb' && l.s > .9) s += this.pushOf(l) * .3; } return s; };
    const p0 = this.teams[0].push = tot(0), p1 = this.teams[1].push = tot(1); this.adv = lerp(this.adv, (p0 - p1) / Math.max(4, p0 + p1), Math.min(1, dt * 3));
    if (this.duel) { const [k0, k1] = this.duel.k, x = this.duel.x; k0.x = x - 3.2; k1.x = x + 3.2; k0.z = k1.z = .2; b.x = x; b.z = 0; b.y = TOPY + 6; for (const o of all) if (!this.duel.k.includes(o)) { const s = TEAMS[o.team].side; o.x = lerp(o.x, s * Math.max(Math.abs(o.x), this.rx - .7), dt * 4); o.z = lerp(o.z, o.z < 0 ? -this.rz + .8 : this.rz - .7, dt * 3); } return; }
    for (const l of all) {
      const side = TEAMS[l.team].side, free = l.state === 'stage' || l.state === 'carry', foes = l.team ? A : B;
      let gx = l.x, gz = l.lane, near = null, nd = 1e9; for (const o of foes) { const d = Math.hypot(o.x - l.x, (o.z - l.z) * 1.3) - (o === c ? 1.2 : 0); if (d < nd) { nd = d; near = o; } }
      l.near = near;
      if (l === c) { gx = side * 1.0; gz = 0; }
      else if (!c) { gx = b.state === 'loose' ? b.x1 : b.x; gz = (b.state === 'loose' ? b.z1 : b.z) + l.lane * .2; }
      else if (c.team !== l.team) { gx = c.x + side * 1.4; gz = c.z + l.lane * .8; }
      else { gx = near && Math.abs(near.x - c.x) < 4 ? near.x + side * 1.3 : c.x - side * 1.9; gz = near ? near.z * .7 + l.lane * .3 : l.lane; }
      gx = clamp(gx, -this.rx + .9, this.rx - .9); gz = clamp(gz, -this.rz + .8, this.rz - .7);
      if (free) { const v = (2.6 + l.boost * .3) * (l === c ? .7 : 1) * (this.teams[l.team].stance === 'rush' ? 1.2 : 1), dx = gx - l.x, dz = gz - l.z, d = Math.hypot(dx, dz); if (d > .08) { const k = Math.min(v, d * 6) / d; l.x += dx * k * dt; l.z += dz * k * dt; } }
      l.x += l.vx * dt; l.z += l.vz * dt; const fr = Math.exp(-dt * 3.4); l.vx *= fr; l.vz *= fr; l.eng = false;
      if (free && near && nd < 2.5 * (this.size(l) + this.size(near)) / 2 + .35 && l.cd <= 0) this.bash(l, near);
    }
    // 同队错开
    for (const S of [A, B]) for (let i = 0; i < S.length; i++) for (let j = i + 1; j < S.length; j++) { const a = S[i], d = S[j], dx = (a.x - d.x) / 1.55, dz = (a.z - d.z) / 1.0, q = Math.hypot(dx, dz); if (q < 1) { const k = (1 - q) * Math.min(1, dt * 5), nx = q > .01 ? dx / q : (a.seed > d.seed ? 1 : -1), nz = q > .01 ? dz / q : .5, wa = this.wtOf(a), wd = this.wtOf(d), s = wa + wd; a.x += nx * k * wd / s; d.x -= nx * k * wa / s; if (Math.abs(a.x) < this.rx - .6) a.z += nz * k * .8; if (Math.abs(d.x) < this.rx - .6) d.z -= nz * k * .8; } }
    // 红青正面相撞：谁推力大谁少退，整排再按双方总推力平移
    for (const a of A) for (const d of B) {
      const sz = (this.size(a) + this.size(d)) / 2, min = 2.45 * sz, dx = d.x - a.x; if (Math.abs(a.z - d.z) > 1.15 * sz || Math.abs(dx) > min) continue; a.eng = d.eng = true;
      const over = min - Math.max(0, dx), pa = this.pushOf(a) * this.wtOf(a) ** .5, pd = this.pushOf(d) * this.wtOf(d) ** .5, k = over * Math.min(1, dt * 7); a.x -= k * pd / (pa + pd); d.x += k * pa / (pa + pd);
    }
    const shift = clamp(this.adv, -.6, .6) * 3.1 * (this.final >= 2 ? 1.3 : 1) * dt; for (const l of all) if (l.eng && l.king <= 0) l.x += shift * (Math.sign(shift) === -TEAMS[l.team].side ? 1 : 1 / Math.sqrt(this.wtOf(l)));
    // 边界
    for (const l of all) {
      if (!ON.has(l.state)) continue; const side = Math.sign(l.x) || 1, own = TEAMS[l.team].side;
      const zm = this.rz * .84; if (Math.abs(l.x) < this.rx - .5) l.z = clamp(l.z, -zm, zm - .1);
      if (this.inside(l.x, l.z)) continue;
      if (this.teams[l.team].fence > 0 && side === own || l.king > 0) { l.x = side * (this.rx - .55); l.z = clamp(l.z, -zm, zm); l.vx = 0; continue; }
      if (Math.abs(l.x) < this.rx * .8) { l.z = clamp(l.z, -zm, zm); continue; }
      if (Math.abs(l.vx) < 1.1 && !l.eng) { l.x -= side * dt * 3; continue; }                 // 自己走位不会失足
      this.edge(l);
    }
    if (!this.carrier && b.state !== 'loose') { b.y = TOPY + 2.4; const l = all.filter(l => l.state === 'stage' && Math.hypot(l.x - b.x, l.z - b.z) < 1.25).sort((x, y) => Math.hypot(x.x - b.x, x.z - b.z) / this.pushOf(x) - Math.hypot(y.x - b.x, y.z - b.z) / this.pushOf(y))[0]; if (l) this.grab(l); }
  }

  // 朝向（forward / up）
  face(l) {
    const side = TEAMS[l.team].side; let f = [-side, 0, .32], u = [0, 1, 0];
    switch (l.state) {
      case 'idle': case 'hop': case 'sad': case 'win': f = [-side * .35, 0, 1]; break;
      case 'roar': f = [-side * .6, 0, 1]; break;
      case 'duel': f = [-side, 0, .12]; break;
      case 'climb': case 'tumble': {
        if (l.s < 0) { f = [0, .05, -1]; break; } const a = climbPos(l.cx, l.s), b = climbPos(l.cx, l.s + .04), w = .7 * Math.min(1, Math.abs(a.x) / towerW(a.y)) ** 3 * Math.sign(a.x), k = l.foe && l.state === 'climb' ? Math.sign(l.foe.cx - l.cx) * (l.sw > 0 ? .55 : .28) : Math.sin(this.time * 3.5 + l.seed * 30) * .12 + (l.col - l.cx) * .3;
        f = [b.x - a.x + k * (b.y - a.y), b.y - a.y, b.z - a.z]; u = [w, .16, 1]; break;
      }
      case 'stage': case 'bash': if (l.near && this.lions.has(l.near.id)) { const o = l.near; f = [o.x - l.x || -side, 0, (o.z - l.z) * .7 + .4]; if (Math.abs(f[0]) < .5) f[0] = -side * .5; } break;
      case 'hang': f = [-l.hx * .3, 1, .12]; u = [l.hx, .25, .35]; break;
      case 'ladder': f = [-side * .3, 0, 1]; break;
      case 'fly': case 'kick': case 'run': { const m = l.m; f = [m.x1 - m.x0, l.falling ? -1.2 : (m.y1 - m.y0) * .4, m.z1 - m.z0 + .3]; if (l.falling) f = [-side, -.2, .5]; break; }
      case 'fall': case 'down': f = [-side, 0, .6]; break;
    }
    const n = Math.hypot(...f) || 1; l.f = f.map(v => v / n); l.u = u;
  }
}
