import test from 'node:test';
import assert from 'node:assert/strict';
import { Sim } from '../src/core/sim.js';
import { TOP, tierY } from '../src/config.js';
import { parseTeam, parseAction } from '../src/core/commands.js';

const rng = s => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const play = (sim, max = 600, each) => { let t = 0; while (sim.phase !== 'win' && t < max) { sim.update(1 / 30); t += 1 / 30; each?.(t); } return t; };

test('弹幕解析', () => {
  assert.equal(parseTeam('1'), 0); assert.equal(parseTeam(' 青狮'), 3); assert.equal(parseTeam('加入'), -1);
  assert.equal(parseTeam('hello'), null); assert.equal(parseAction('攻!!'), 'attack'); assert.equal(parseAction('GO'), 'jump');
  assert.equal(parseAction('守住'), 'guard'); assert.equal(parseAction('主播好帅'), null);
});

test('大厅等待，主播开始后才开打', () => {
  const s = new Sim({ rng: rng(1) });
  assert.equal(s.start(), false, '没人不能开始');
  assert.equal(s.chat({ id: 'a', name: 'A' }, '1'), 'join');
  assert.equal(s.chat({ id: 'x', name: 'X' }, '路过'), null);
  for (let i = 0; i < 300; i++) s.update(1 / 30);
  assert.equal(s.phase, 'lobby'); assert.equal(s.lions.get('a').y, 0);
  assert.equal(s.chat({ id: 'a' }, '3'), 'switch'); assert.equal(s.lions.get('a').team, 2);
  assert.ok(s.start()); for (let i = 0; i < 150; i++) s.update(1 / 30);
  assert.equal(s.phase, 'play');
});

test('整局不出现非法坐标，必有胜者，且重置回大厅', () => {
  for (let seed = 1; seed <= 12; seed++) {
    const s = new Sim({ rng: rng(seed) }); s.addBots(8 + seed * 4); s.start();
    const T = play(s, 600, () => { for (const l of s.lions.values()) assert.ok(Number.isFinite(l.x + l.y + l.z + l.f[0] + l.f[1]) && l.y >= -.01 && l.y < tierY(TOP) + 6, `${l.state} ${l.y}`); });
    assert.equal(s.phase, 'win'); assert.ok(T < 260);
    s.reset(); assert.equal(s.phase, 'lobby'); assert.equal(s.lions.size, 0);
  }
});

test('守克攻：防守方不掉血，攻击方受伤', () => {
  const s = new Sim({ rng: rng(3), rules: { collapseEvery: 1e9 } });
  const a = s.join({ id: 'a' }, 0), b = s.join({ id: 'b' }, 1); s.start(); for (let i = 0; i < 125; i++) s.update(1 / 30);
  for (const [l, an] of [[a, 0], [b, .3]]) { Object.assign(l, { tier: 3, r: 8, a: an, y: tierY(3), wait: 9, route: null }); s.set(l, 'ledge', 1); l.wait = 9; }
  a.cd = 0; b.cd = 99; b.guard = 3; assert.ok(s.tryAttack(a)); for (let i = 0; i < 20; i++) s.update(1 / 30);
  assert.equal(b.hp, 100); assert.ok(a.hp < 100);
});

test('礼物档位与满员替换机器人', () => {
  const s = new Sim({ rng: rng(4), rules: { maxLions: 6 } }); s.addBots(6);
  assert.ok(s.join({ id: 'vip' }, 0)); assert.equal(s.lions.size, 6);
  const u = { id: 'vip' };
  assert.equal(s.gift(u, { coins: 1 }), 'wine'); assert.equal(s.gift(u, { coins: 30 }), 'cracker');
  assert.equal(s.gift(u, { coins: 199 }), 'golden'); assert.equal(s.gift(u, { coins: 1000 }), 'king');
});

test('攀爬中收到大礼：先跃上木台再面向观众怒吼', () => {
  const s = new Sim({ rng: rng(9), rules: { collapseEvery: 1e9 } }); const a = s.join({ id: 'a' }, 0); s.start();
  for (let i = 0; i < 3000 && a.state !== 'climb'; i++) s.update(1 / 60);
  assert.equal(a.state, 'climb'); s.gift({ id: 'a' }, { coins: 199 }); assert.equal(a.state, 'roar'); assert.equal(a.tier, 1);
  s.update(1 / 60); assert.ok(a.f[0] * Math.cos(a.a) + a.f[2] * Math.sin(a.a) > .99);
});
