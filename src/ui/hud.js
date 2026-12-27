import { TEAMS, TOP, tierY, RULES } from '../config.js';
import { V } from '../util.js';
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const short = (s, n = 12) => esc(s.length > n ? s.slice(0, n - 1) + '…' : s);
const av = l => /^https:\/\//.test(l.avatar) ? `<img class="av" src="${esc(l.avatar)}" alt="" referrerpolicy="no-referrer">` : `<div class="av">${TEAMS[l.team].glyph}</div>`;

export class Hud {
  constructor(sim) {
    this.sim = sim; const h = this.el = document.getElementById('hud'); this.lab = document.getElementById('labels'); this.pool = []; this.says = new Map(); this.mode = '';
    const tm = t => `<div class="tm t${t.id}"><div class="seal">${t.glyph}</div><div><b><span class="n">0</span> <i>狮</i></b><div class="bar"><i class="h"></i></div><div class="bar mo"><i class="m"></i></div></div></div>`;
    h.innerHTML = `<div class="lbx a"></div><div class="lbx b"></div>
      <div id="lobby"><h1>狮王夺魁</h1><p id="lwait"></p></div>
      <div id="top" hidden>${tm(TEAMS[0])}${tm(TEAMS[1])}<div id="clock"></div>${tm(TEAMS[2])}${tm(TEAMS[3])}</div>
      <div id="gauge" class="fade" hidden><u></u></div><div id="rank" class="fade" hidden></div><div id="feed" class="fade"></div><div id="mini"></div><div id="cmd"></div><div id="card"></div><div id="num"></div><div id="win" hidden></div>`;
    this.$ = Object.fromEntries(['lobby', 'lwait', 'top', 'clock', 'gauge', 'rank', 'feed', 'mini', 'cmd', 'card', 'num', 'win'].map(i => [i, document.getElementById(i)]));
    this.tms = [...h.querySelectorAll('.tm')].map(e => ({ e, n: e.querySelector('.n'), h: e.querySelector('.h'), m: e.querySelector('.m') })); this.dots = new Map(); this.acc = 1;
    sim.on(e => this.event(e)); this.phase('lobby');
  }
  phase(p) {
    const $ = this.$; $.lobby.hidden = p !== 'lobby'; $.top.hidden = p === 'lobby' || p === 'win'; $.gauge.hidden = $.rank.hidden = p !== 'play'; $.win.hidden = p !== 'win'; $.feed.innerHTML = '';
    $.cmd.hidden = p === 'win';
    $.cmd.innerHTML = p === 'lobby' ? TEAMS.map((t, i) => `<div class="tb t${i}"><kbd>${i + 1}</kbd><span>${t.name}</span><small>${t.en} <b class="cn"></b></small></div>`).join('')
      : [['冲', '跃上一层', 'GO'], ['攻', '踢落敌狮', 'HIT'], ['守', '反震来敌', 'BLOCK']].map(([k, a, b]) => `<div><kbd>${k}</kbd><span>${a}</span><small>${b}</small></div>`).join('') + `<div><kbd>赞</kbd><span>擂鼓助威</span><small>LIKE</small></div>`;
  }
  feed(html) { const f = this.$.feed, p = document.createElement('p'); p.innerHTML = html; f.append(p); while (f.children.length > 4) f.firstChild.remove(); setTimeout(() => p.remove(), 5200); }
  nm(l) { return `<b class="t${l.team}">${short(l.name)}</b>`; }
  event(e) {
    switch (e.type) {
      case 'phase': this.phase(e.phase); break;
      case 'join': if (!e.lion.bot) this.feed(`${this.nm(e.lion)} 加入${TEAMS[e.lion.team].name}`); break;
      case 'ko': this.feed(e.a ? `${this.nm(e.a)} 击落 ${this.nm(e.b)}` : `${this.nm(e.b)} 坠塔`); break;
      case 'counter': this.feed(`${this.nm(e.a)} 反震 ${this.nm(e.b)}`); break;
      case 'grab': this.feed(`${this.nm(e.lion)} 夺得狮子球`); break;
      case 'say': this.says.set(e.lion.id, [e.text, performance.now() + 2600]); break;
      case 'full': this.feed('擂台已满，下一局请早'); break;
      case 'win': { const t = TEAMS[e.team], s = (l, k, f) => l && l[k] ? `${short(l.name, 9)}<br>${f(l[k])}` : '—';
        this.$.win.innerHTML = `<div class="scroll t${e.team}"><h2>${t.name}夺魁<small>${t.en} LIONS WIN</small></h2>${e.mvp ? `<div class="mvp">${av(e.mvp)}<span>狮王 ${short(e.mvp.name, 14)}</span></div>` : ''}<dl><div><dt>击落最多</dt><dd>${s(e.topKo, 'kos', v => v + ' 头')}</dd></div><div><dt>护球最久</dt><dd>${s(e.topHeld, 'held', v => v.toFixed(1) + ' 秒')}</dd></div><div><dt>助威最响</dt><dd>${s(e.topLikes, 'likes', v => v + ' 赞')}</dd></div></dl></div>`; break; }
    }
  }
  card(c) {
    if (c?.mini) { const p = document.createElement('p'); p.innerHTML = `${short(c.a.name)} 送出${c.big}`; this.$.mini.append(p); setTimeout(() => p.remove(), 3000); return; }
    document.body.classList.toggle('cine', !!c && c.kind !== 'win'); const T = c?.team !== undefined ? 't' + c.team : ''; let h = '';
    const pl = l => `<div class="pl t${l.team}">${av(l)}<em>${short(l.name)}</em></div>`;
    if (c?.kind === 'vs') h = `<div class="k-vs">${pl(c.a)}<b>${c.tag}</b>${pl(c.b)}</div>`;
    if (c?.kind === 'ko') h = `<div class="k-vs">${pl(c.a)}<b>击落</b>${pl(c.b)}</div>`;
    if (c?.kind === 'title') h = `<div class="k-title ${T}"><b>${esc(c.big)}</b><small>${esc(c.sub)}</small></div>`;
    if (c?.kind === 'gift') h = `<div class="k-gift ${T}"><em>${short(c.a.name)}</em><b>${esc(c.big)}</b><small>${esc(c.sub)}</small></div>`;
    if (c?.kind === 'join') h = `<div class="k-join t${c.a.team}">${av(c.a)}<span>${short(c.a.name)}</span><b>${TEAMS[c.a.team].name}入阵</b></div>`;
    this.$.card.innerHTML = h;
  }
  update(dt, cam, lionR, dir) {
    const s = this.sim, $ = this.$; this.labels(cam, lionR, dir);
    if (s.phase === 'count') { const n = Math.ceil(3.6 - s.t), k = n >= 4 ? '' : n > 0 ? '三二一'[3 - n] : '抢！'; if (k !== this.lastN) { this.lastN = k; $.num.innerHTML = k ? `<span>${k}</span>` : ''; this.onCount?.(k); } } else if (this.lastN) { this.lastN = ''; setTimeout(() => $.num.innerHTML = '', 500); }
    if ((this.acc += dt) < .12) return; this.acc = 0;
    const c = s.counts();
    if (s.phase === 'lobby') { const n = s.lions.size; $.lwait.innerHTML = n ? `<b>${n}</b> 头狮子已就位，等主播开锣` : '发送数字 <b>1 2 3 4</b> 选狮队入阵'; $.cmd.querySelectorAll('.cn').forEach((e, i) => e.textContent = c[i] + ' 狮'); return; }
    this.tms.forEach((t, i) => { const k = s.teams[i]; t.n.textContent = c[i]; t.h.style.width = Math.min(100, k.hold / s.rules.holdToWin * 100) + '%'; t.m.style.width = (k.frenzy > 0 ? 100 : k.morale) + '%'; t.e.classList.toggle('hold', s.carrier?.team === i); t.e.classList.toggle('fr', k.frenzy > 0); });
    const left = Math.max(0, Math.ceil(s.rules.roundTime - s.time)); $.clock.textContent = `${left / 60 | 0}:${String(left % 60).padStart(2, '0')}`;
    if (s.phase !== 'play') return;
    const L = s.list().sort((a, b) => (b === s.carrier) - (a === s.carrier) || b.y - a.y), seen = new Set();
    L.slice(0, 40).forEach((l, i) => { let d = this.dots.get(l.id); if (!d) { d = document.createElement('i'); $.gauge.append(d); this.dots.set(l.id, d); } seen.add(l.id); d.className = `t${l.team}${l.bot ? '' : ' me'}`; d.style.bottom = Math.min(100, l.y / tierY(TOP) * 100) + '%'; d.style.left = 26 + (l.seed * 48) + '%'; });
    for (const [id, d] of this.dots) if (!seen.has(id)) { d.remove(); this.dots.delete(id); }
    $.rank.innerHTML = '<h3>龙虎榜</h3>' + L.slice(0, 5).map(l => `<div class="t${l.team}"><small>${l === s.carrier ? '护球' : l.tier === TOP ? '塔顶' : l.tier + ' 层'}</small><em>${short(l.name, 9)}</em><span class="seal">${TEAMS[l.team].glyph}</span></div>`).join('');
  }
  labels(cam, R, dir) {
    const s = this.sim, now = performance.now(), W = innerWidth, H = innerHeight, c = cam.position, list = [], hero = dir.shot && ['hero', 'duel', 'fall'].includes(dir.shot.name) ;
    for (const l of s.lions.values()) { const v = R.views.get(l.id); if (!v?.world) continue; const say = this.says.get(l.id); if (say && say[1] < now) this.says.delete(l.id); const p = v.world, d = c.distanceTo(p); if (d > 62 || d < 3) continue; const out = p.x * (c.x - p.x) + p.z * (c.z - p.z); if (l.y > .5 && l.r > 2 && out < 0) continue; list.push([d - (l.bot ? 0 : 26) - (l === s.carrier ? 40 : 0) - (say ? 14 : 0), l, p, d, say]); }
    list.sort((a, b) => a[0] - b[0]); const q = V(); let n = 0; const taken = [];
    for (const [, l, p, d, say] of hero ? [] : list) {
      if (n >= 11) break; q.copy(p); q.y += 2.9 * s.size(l); q.project(cam); if (q.z > 1 || Math.abs(q.x) > .95 || Math.abs(q.y) > .95) continue;
      const x = (q.x * .5 + .5) * W, y = (.5 - q.y * .5) * H; if (taken.some(([a, b]) => Math.abs(a - x) < W * .15 && Math.abs(b - y) < H * .032)) continue; taken.push([x, y]);
      let e = this.pool[n]; if (!e) { const el = document.createElement('div'); el.innerHTML = '<q></q><span></span><div class="hp"><i></i></div>'; this.lab.append(el); e = this.pool[n] = { el, q: el.children[0], s: el.children[1], hp: el.querySelector('i'), id: '' }; }
      const key = l.id + l.team + l.avatar; if (e.id !== key) { e.id = key; e.s.innerHTML = av(l) + short(l.name); } e.el.className = `lb t${l.team}${l.guard > 0 ? ' guard' : ''}`; e.q.hidden = !say; if (say && e.q.textContent !== say[0]) e.q.textContent = say[0];
      e.hp.style.width = Math.max(0, l.hp / l.maxHp * 100) + '%'; e.hp.parentNode.style.display = s.phase === 'play' ? '' : 'none'; const k = Math.max(.62, Math.min(1.15, 17 / d)); e.el.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) translate(-50%,-100%) scale(${k.toFixed(3)})`; e.el.style.opacity = 1; n++;
    }
    for (; n < this.pool.length; n++) this.pool[n].el.style.opacity = 0;
  }
}
