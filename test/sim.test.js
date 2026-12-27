import test from 'node:test';
import assert from 'node:assert/strict';
import { Sim } from '../src/core/sim.js';
import { TOPY, STAGE, SHRINK, COLS, NECK, CLIMB_H, climbPos, colTeam } from '../src/config.js';
import { parseTeam, parseAction } from '../src/core/commands.js';

const rng = s => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const run = (s, sec) => { for (let i = 0; i < sec * 60; i++) s.update(1 / 60); };
// 空台：开赛后把机器人清掉，只留指定的狮子
function arena(seed = 1, rules = {}) {
  const s = new Sim({ rng: rng(seed), rules }); const a = s.join({ id: 'a', name: 'A' }, 0), b = s.join({ id: 'b', name: 'B' }, 1); s.start(); run(s, 4.1);
  for (const l of s.list()) if (l.bot) s.lions.delete(l.id); s.teams.forEach(t => { t.g = { rush: 0, attack: 0, guard: 0 }; }); const log = []; s.on(e => log.push(e)); return { s, a, b, log, has: t => log.some(e => e.type === t) };
}
const put = (s, l, x, z = 0, st = 'stage') => { Object.assign(l, { x, z, y: TOPY, vx: 0, vz: 0, cd: 99 }); s.set(l, st, 1); };

test('弹幕解析：只有 1 / 2 两营', () => {
  assert.equal(parseTeam('1'), 0); assert.equal(parseTeam(' 青狮'), 1); assert.equal(parseTeam('2'), 1); assert.equal(parseTeam('加入'), -1); assert.equal(parseTeam('3'), null);
  assert.equal(parseAction('攻!!'), 'attack'); assert.equal(parseAction('冲冲'), 'rush'); assert.equal(parseAction('守住'), 'guard'); assert.equal(parseAction('主播好帅'), null);
});

test('大厅等待；机器人严格对称；开始时双方补平', () => {
  const s = new Sim({ rng: rng(1) }); assert.equal(s.start(), false); s.addBots(8); assert.deepEqual(s.counts(), [4, 4]);
  s.chat({ id: 'x' }, '1'); run(s, 5); assert.equal(s.phase, 'lobby'); assert.equal(s.chat({ id: 'x' }, '2'), 'switch'); assert.equal(s.lions.get('x').team, 1);
  s.start(); assert.equal(s.players(0), s.players(1)); run(s, 4.5); assert.equal(s.phase, 'play');
});

test('整局无非法坐标、必有胜者、可连续开局', () => {
  for (let seed = 1; seed <= 6; seed++) {
    const s = new Sim({ rng: rng(seed) }); s.addBots(10 + seed * 6);
    for (let g = 0; g < 2; g++) { s.start(); let n = 0; while (s.phase !== 'win' && n++ < 30 * 300) { s.update(1 / 30); for (const l of s.lions.values()) assert.ok(Number.isFinite(l.x + l.y + l.z + l.f[0] + l.f[1]) && l.y >= -2 && l.y < TOPY + 20, l.state); } assert.equal(s.phase, 'win'); run(s, 3); s.reset(); assert.equal(s.phase, 'lobby'); s.addBots(8); }
  }
});

test('四盏灯：满 10 秒锁死，断球只清未锁部分', () => {
  const { s, a, b } = arena(); put(s, a, -1); s.grab(a); put(s, b, 4, 0); s.teams[0].hold = 9.99; run(s, .05);
  assert.equal(s.teams[0].lamps, 1); s.teams[0].hold = 18.5; s.loseBall(b); assert.equal(s.teams[0].hold, 10); assert.equal(s.ball.state, 'loose');
  put(s, a, -1); s.grab(a); s.teams[0].lamps = 3; s.teams[0].hold = 39.99; run(s, .05); assert.equal(s.phase, 'win'); assert.equal(s.winner, 0);
});

test('扒台拔河：守 拉回，攻 踹落，无人管则坠塔', () => {
  for (const [cmd, by, want] of [['守', 'a', 'rescue'], ['攻', 'b', 'ko'], [null, null, 'ko']]) {
    const { s, a, has } = arena(3); s.setKind(a, 'lion'); put(s, a, -STAGE.rx - .3, 1.6); a.vx = -5; s.edge(a); assert.equal(a.state, 'hang');
    run(s, .5); if (cmd) for (let i = 0; i < 9; i++) s.chat({ id: by }, cmd); run(s, cmd ? .3 : 3.4); assert.ok(has(want), `${cmd} → ${want}`);
  }
  const { s, b, has } = arena(4); b.kind = 'cub'; put(s, b, 5); s.edge(b); assert.ok(has('ko'), '幼狮直接坠塔');
});

test('推挤：总推力大的一方把对面整排顶退', () => {
  const { s, a, b } = arena(5); s.setKind(a, 'heavy'); s.setKind(b, 'lion'); put(s, a, -.9); put(s, b, .9); s.ball.state = 'loose'; s.ball.t = -99; s.ball.x0 = s.ball.x1 = s.ball.z0 = s.ball.z1 = 0; const x = b.x; run(s, 1.5); assert.ok(b.x > x + .4, String(b.x));
});

test('姿态：攒满触发 3 秒；冲 满 6 狮搭狮梯，先锋空降顶台', () => {
  const { s, log, has } = arena(6); for (let i = 0; i < 7; i++) { const l = s.make({ id: 'c' + i, name: 'c', team: 0 }); s.toClimb(l, 0); }
  s.teams[0].g.rush = 99.9; s.chat({ id: 'a' }, '冲'); assert.equal(s.teams[0].stance, 'rush'); assert.ok(has('ladder')); const v = log.find(e => e.type === 'ladder').lion; run(s, 2.6); assert.ok(v.y >= TOPY - .1, v.state); run(s, 1.5); assert.notEqual(s.teams[0].stance, 'rush');
});

test('礼物克制链', () => {
  { const { s, a, b, has } = arena(7); put(s, a, -1); s.grab(a); s.teams[0].hold = 8.5; assert.equal(s.gift({ id: 'b' }, { coins: 10 }), 'kick'); run(s, 3); assert.ok(has('kickHit') && has('ballDrop'), '飞踢断球'); assert.ok(s.teams[0].hold < 5); }
  { const { s, a, has } = arena(8); s.setKind(a, 'lion'); put(s, a, -4.8, 1.6); s.edge(a); assert.equal(s.gift({ id: 'a' }, { coins: 99 }), 'chain'); assert.ok(has('rescue')); assert.ok(s.teams[0].fence > 5); run(s, 1); a.x = -4.4; a.z = 1.6; a.vx = -9; run(s, .5); assert.notEqual(a.state, 'hang', '护栏挡住'); }
  { const { s, a, has } = arena(9); put(s, a, -1); s.gift({ id: 'a' }, { coins: 299 }); assert.equal(s.size(a), 1.5); s.gift({ id: 'b' }, { coins: 60 }); run(s, 3); assert.ok(a.golden > 0 && !['fall', 'hang'].includes(a.state), '金身免疫爆竹'); s.gift({ id: 'b' }, { coins: 520 }); run(s, 1.2); assert.ok(has('shatter'), '狮王碎金身'); assert.equal(s.carrier?.id, 'b'); }
  { const { s, has } = arena(10); s.gift({ id: 'a' }, { coins: 10, count: 10 }); assert.ok(has('elite'), '10 瓶醒狮酒合成醉拳狮'); }
});

test('双王顶牛：5 秒总助力高者胜', () => {
  const { s, a, b, has } = arena(11); s.gift({ id: 'a' }, { coins: 520 }); run(s, 1.5); s.gift({ id: 'b' }, { coins: 520 }); run(s, 1.2); assert.ok(s.duel, '触发角力'); const t = s.time;
  for (let i = 0; i < 20; i++) s.chat({ id: 'b' }, '攻'); run(s, 5.1); assert.ok(has('duelEnd')); assert.equal(s.carrier, b); assert.ok(['fall', 'down', 'climb'].includes(a.state)); assert.ok(s.time - t < .5, '角力期间比赛计时暂停');
});

test('最后 60 秒缩圈，下半截坍塌，改从塔颈起爬', () => {
  const { s, a, has } = arena(12); put(s, a, -1); s.grab(a); s.teams[0].hold = 5; s.time = 179.9; run(s, 1.95); assert.ok(s.teams[0].hold > 6.5 && has('ballDrop'), '震落但保留读秒'); run(s, .25); assert.ok(has('finalWarn') && has('collapse')); assert.equal(s.rx, STAGE.rx * SHRINK); assert.ok(SHRINK ** 2 > .58 && SHRINK ** 2 < .62);
  s.toClimb(a, 0); assert.equal(a.state, 'fly'); run(s, 1); assert.ok(a.state === 'climb' && a.s >= NECK, '直接抓住塔颈'); run(s, 7); assert.ok(has('vault'), '翻身上台');
});

test('连胜与屠狮悬赏', () => {
  const s = new Sim({ rng: rng(13) }), ends = []; s.on(e => e.type === 'win' && ends.push(e)); s.join({ id: 'a' }, 0);
  for (const w of [0, 0, 1]) { s.start(); run(s, 4.1); if (s.round === 3) assert.ok(s.teams[1].drum >= 50, '劣势方开局怒气'); s.win(w); s.reset(); }
  assert.equal(ends[1].streak, 2); assert.equal(ends[2].ended, 2); assert.equal(s.streak.n, 1);
});

test('角力中再送狮王只折算助力，不会重复触发或打断', () => {
  const { s, log } = arena(14); s.gift({ id: 'a' }, { coins: 520 }); run(s, 1.5); s.gift({ id: 'b' }, { coins: 520 }); run(s, 1.2); assert.ok(s.duel);
  s.gift({ id: 'a' }, { coins: 520 }); s.gift({ id: 'b' }, { coins: 10 }); run(s, 5.2); assert.equal(log.filter(e => e.type === 'duel').length, 1); assert.equal(log.find(e => e.type === 'duelEnd').win.id, 'a');
});

test('真人对机器人：两边人数相同，认真刷弹幕的一方应明显占优', () => {
  let w = [0, 0]; for (let k = 0; k < 10; k++) { const hs = k % 2, s = new Sim({ rng: rng(100 + k) }); for (let i = 0; i < 8; i++) s.join({ id: 'h' + i }, hs); s.start(); let t = 0, n = 0, c = 0; while (s.phase !== 'win' && n++ < 30 * 300) { s.update(1 / 30); if ((t -= 1 / 30) <= 0) { t = .45; s.chat({ id: 'h' + (c * 5 % 8) }, ['冲', '攻', '守'][c++ % 3]); } } w[s.winner === hs ? 0 : 1]++; } assert.ok(w[0] >= 7, w.join(':'));
});

test('徒手攀爬：六条线赤青相间，竖直向上，爬到顶翻身上台', () => {
  for (let c = 1; c < COLS; c++) assert.notEqual(colTeam(c), colTeam(c - 1)); const p = climbPos(2, .1), q = climbPos(2, .9); assert.ok(q.y - p.y > 10 && Math.hypot(q.x - p.x, q.z - p.z) < 3, '是爬升而不是绕行');
  const { s, a, has } = arena(23); s.toClimb(a, 0); let up = 0; for (let i = 0; i < 60 * 14 && a.state === 'climb'; i++) { s.update(1 / 60); up = Math.max(up, a.f[1]); } assert.ok(has('vault')); assert.ok(up > .9, '身体朝上'); run(s, 1); assert.ok(a.y >= TOPY - .1);
});

test('半空撕扯：相邻线互抓，落败者滑落一截或坠地', () => {
  const near = (s, a, b, h) => { s.toClimb(a, h, false, 2); s.toClimb(b, h + .02, false, 3); a.cd = b.cd = .1; };
  { const { s, a, b, has } = arena(20); near(s, a, b, .3); run(s, 1.5); assert.ok(has('clash')); }
  { const { s, a, b, log } = arena(21); s.setKind(b, 'heavy'); a.kind = 'cub'; near(s, a, b, .5); a.poise = 5; run(s, 1.5); assert.ok(log.some(e => e.type === 'ko' && e.b === a && e.climb), '幼狮坠地'); }
  { const { s, a, b, has } = arena(22); s.setKind(a, 'lion'); s.setKind(b, 'heavy'); near(s, a, b, .55); a.poise = 5; const y = a.y; run(s, 1); assert.ok(has('tumble')); assert.ok(a.y < y - 2, '滑落一截'); run(s, 1); assert.equal(a.state, 'climb'); }
});

test('木架上大半时间在交手，两队都用满各自的三条线', () => {
  let eng = 0, n = 0; const cols = new Set(); for (let k = 0; k < 6; k++) { const s = new Sim({ rng: rng(300 + k) }); s.addBots(24); s.start(); run(s, 4.1); for (let i = 0; i < 60 && s.final < 2 && s.phase === 'play'; i++) { run(s, 1); for (const l of s.list()) if (l.state === 'climb' && l.s > .03) { assert.equal(colTeam(l.col), l.team); cols.add(l.col); n++; eng += !!l.foe; } } } assert.equal(cols.size, COLS); assert.ok(eng / n > .4, (eng / n).toFixed(2));
});
