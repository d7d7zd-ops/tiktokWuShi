import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import WebSocket from 'ws';
import * as N from '../server/normalize.js';

const v3 = { id: '77', nickname: '阿强', displayId: 'aqiang', avatarThumb: { urlList: ['https://p16.example/a.webp'] } };
test('v3 与旧版字段都能解析', () => {
  assert.deepEqual(N.chat({ user: v3, content: ' 1 ' }, 'AQiang'), { type: 'chat', user: { id: 'tt:77', name: '阿强', avatar: 'https://p16.example/a.webp', host: true }, text: '1' });
  assert.equal(N.chat({ user: { userId: '5', uniqueId: 'old' }, comment: '攻' }).text, '攻');
  assert.equal(N.like({ user: v3, count: 15 }).count, 15); assert.equal(N.chat({ content: 'x' }), null);
});
test('连击礼物只在结束时结算总价', () => {
  const g = { type: 1, diamondCount: 5, name: 'Rose' };
  assert.equal(N.gift({ user: v3, gift: g, repeatCount: 3, repeatEnd: 0 }), null);
  assert.equal(N.gift({ user: v3, gift: g, repeatCount: 10, repeatEnd: 1 }).coins, 50);
  assert.equal(N.gift({ user: v3, gift: { type: 2, diamondCount: 299 }, repeatCount: 1 }).coins, 299);
});
test('控制台 → 游戏 转发，并拒绝外站来源', async () => {
  const PORT = '18787', p = spawn(process.execPath, ['server/index.js'], { env: { ...process.env, PORT, TIKTOK_USERNAME: '' }, stdio: 'pipe' });
  try {
    await new Promise(r => p.stdout.once('data', r));
    const open = (role, opt) => new Promise((ok, no) => { const w = new WebSocket(`ws://127.0.0.1:${PORT}/ws?role=${role}`, opt); w.on('open', () => ok(w)); w.on('error', no); });
    await assert.rejects(open('host', { origin: 'https://evil.example' }));
    const g = await open('game'), h = await open('host');
    const got = new Promise(r => g.on('message', b => { const m = JSON.parse(b); if (m.type === 'host') r(m); })); h.send(JSON.stringify({ type: 'host', cmd: 'start' }));
    assert.equal((await got).cmd, 'start'); g.close(); h.close();
  } finally { p.kill(); }
});
