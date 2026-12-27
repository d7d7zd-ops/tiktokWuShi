import { COUNTER } from './config.js';
// 直播事件来源：WebSocket（server/）或模拟观众。两者产出同一种事件：
// {type:'chat'|'like'|'gift'|'follow'|'share', user:{id,name,avatar,host}, text|count|coins|name}
export class Live {
  constructor(role, onMsg, onStatus) { this.role = role; this.onMsg = onMsg; this.onStatus = onStatus; this.ok = false; this.tries = 0; this.open(); }
  open() {
    if (!/^(localhost|127\.0\.0\.1|\[::1\]|192\.168\.|10\.)/.test(location.host)) { this.onStatus(false); return; }
    let ws; try { ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws?role=${this.role}`); } catch { this.onStatus(false); return; }
    this.ws = ws; ws.onopen = () => { this.ok = true; this.tries = 0; this.onStatus(true); };
    ws.onmessage = m => { let d; try { d = JSON.parse(m.data); } catch { return; } this.onMsg(d); };
    ws.onclose = () => { const was = this.ok; this.ok = false; if (was || this.tries === 0) this.onStatus(false); this.tries++; setTimeout(() => this.open(), Math.min(15000, 1500 * this.tries)); };
  }
  send(o) { if (this.ok) this.ws.send(JSON.stringify(o)); }
}
const N = ['阿杰爱喝早茶', 'Luna_99', '功夫小胖', 'Marco88', '一碗云吞面', 'SakuraKen', '老街坊阿伯', 'NinaDances', '佛山仔', 'Big_Tony', '糖醋排骨', 'mei.mei', '夜跑的猫', 'JakeFromLA', '广东靓仔', 'Sofia ⭐', '咸鱼翻身', 'DragonBoy', '奶茶三分糖', 'Ahmed_K', '小龙女', 'KungFuPanda7', '风中狮子', 'Bella', '敲锣的阿强', 'Viktor'];
const TALK = ['加油！！', "let's gooo", '青狮冲啊', '太帅了', '666', '红队稳住', 'omg', '再来！', '谁踹我', 'wow'];
const PRICE = { wine: 1, kick: 10, cracker: 52, chain: 99, golden: 299, king: 520 };
export class Mock {
  constructor(sim, onMsg) { this.sim = sim; this.on = onMsg; this.t = 0; this.q = []; this.pool = N.map((n, i) => ({ id: 'demo:' + i, name: n, avatar: '' })); sim.on(e => { if (e.type === 'gift' && this.live && sim.phase === 'play' && COUNTER[e.tier.id] && Math.random() < .55) this.q.push({ t: 1 + Math.random() * 1.6, team: 1 - e.lion.team, coins: PRICE[COUNTER[e.tier.id]] }); }); }
  update(dt) {
    this.live = true; const s = this.sim, r = Math.random, pick = a => a[Math.floor(r() * a.length)], inn = this.pool.filter(u => s.lions.has(u.id)), out = this.pool.filter(u => !s.lions.has(u.id));
    for (const g of this.q) if ((g.t -= dt) <= 0 && s.phase === 'play') { const u = pick(inn.filter(u => s.lions.get(u.id).team === g.team)); if (u && (g.coins < 500 || r() < .5)) this.on({ type: 'gift', user: u, coins: g.coins, count: 1 }); } this.q = s.phase === 'play' ? this.q.filter(g => g.t > 0) : [];
    this.t -= dt; if (this.t > 0) return;
    if (s.phase === 'lobby') { this.t = .7 + r() * 1.4; if (out.length && r() < .8) this.on({ type: 'chat', user: pick(out), text: pick(['1', '2', '加入', 'join', '红', '青狮']) }); else if (inn.length) this.on({ type: 'chat', user: pick(inn), text: pick(TALK) }); return; }
    this.t = .1 + r() * .32; if (s.phase !== 'play') return; const u = pick(inn), k = r(); if (!u) { if (out.length) this.on({ type: 'chat', user: pick(out), text: '加入' }); return; }
    if (k < .62) this.on({ type: 'chat', user: u, text: pick(['冲', '冲冲冲', 'go', '攻', '攻！', '踹他', '守', '守住', 'hit']) }); else if (k < .66) this.on({ type: 'chat', user: u, text: pick(TALK) }); else if (k < .975) this.on({ type: 'like', user: u, count: 5 + Math.floor(r() * 20) });
    else { const g = r(), c = g < .5 ? 1 : g < .72 ? 10 : g < .85 ? 52 : g < .92 ? 99 : g < .97 ? 299 : 520; this.on({ type: 'gift', user: u, coins: c, count: 1 }); }
  }
}
