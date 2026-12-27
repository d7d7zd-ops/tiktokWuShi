import { TEAMS, LAMPS, RULES, COUNTER } from '../config.js';
import { V } from '../util.js';
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const short = (s, n = 12) => esc(s.length > n ? s.slice(0, n - 1) + '…' : s);
const av = l => /^https:\/\//.test(l.avatar) ? `<img class="av" src="${esc(l.avatar)}" alt="" referrerpolicy="no-referrer">` : `<div class="av">${TEAMS[l.team].glyph}</div>`;
const ST = [['rush', '冲'], ['attack', '攻'], ['guard', '守']], CN = '零一二三四五六七八九十';

export class Hud {
  constructor(sim) {
    this.sim = sim; const h = this.el = document.getElementById('hud'); this.lab = document.getElementById('labels'); this.pool = []; this.says = new Map();
    const side = t => `<div class="sd t${t.id}"><div class="hd"><span class="seal">${t.glyph}</span><b class="n">0</b><i>狮</i><em class="wins"></em></div><div class="lamps">${'<span><i></i></span>'.repeat(LAMPS)}</div></div>`;
    const st = t => `<div class="st t${t.id}">${ST.map(([k, g]) => `<span data-k="${k}"><i></i><b>${g}</b></span>`).join('')}<span class="dr"><i></i><b>鼓</b></span></div>`;
    h.innerHTML = `<div class="lbx a"></div><div class="lbx b"></div>
      <div id="lobby"><h1>狮王夺魁</h1><p id="lwait"></p></div>
      <div id="pk" hidden>${side(TEAMS[0])}<div id="ring"><div class="in"><b id="clock"></b><small id="who"></small></div></div>${side(TEAMS[1])}
        <div id="tug"><i class="l"></i><i class="r"></i><u></u></div><div id="stances">${st(TEAMS[0])}${st(TEAMS[1])}</div></div>
      <div id="duel" hidden><h3>双王顶牛</h3><p>发弹幕、送小礼为自家狮王助力</p><div class="bar"><i></i><u></u></div><b id="dt"></b></div>
      <div id="feed" class="fade"></div><div id="mini"></div><div id="tip"></div>
      <div id="gifts" hidden>${RULES.giftTiers.map(g => `<span><b>${g.name}</b><small>${g.min} 币</small></span>`).join('')}</div>
      <div id="cmd"></div><div id="card"></div><div id="num"></div><div id="win" hidden></div><div id="alarm"></div>`;
    this.$ = Object.fromEntries(['lobby', 'lwait', 'pk', 'ring', 'clock', 'who', 'tug', 'duel', 'dt', 'feed', 'mini', 'tip', 'gifts', 'cmd', 'card', 'num', 'win', 'alarm'].map(i => [i, document.getElementById(i)]));
    this.sd = [...h.querySelectorAll('.sd')].map(e => ({ e, n: e.querySelector('.n'), w: e.querySelector('.wins'), l: [...e.querySelectorAll('.lamps span')] }));
    this.st = [...h.querySelectorAll('.st')].map(e => [...e.children]); this.acc = 1; sim.on(e => this.event(e)); this.phase('lobby');
  }
  phase(p) {
    const $ = this.$; $.lobby.hidden = p !== 'lobby'; $.pk.hidden = p === 'lobby' || p === 'win'; $.gifts.hidden = p !== 'play'; $.win.hidden = p !== 'win'; $.feed.innerHTML = ''; $.tip.innerHTML = ''; $.cmd.hidden = p === 'win'; $.cmd.className = p; $.alarm.className = '';
    $.cmd.innerHTML = p === 'lobby' ? TEAMS.map((t, i) => `<div class="tb t${i}"><kbd>${i + 1}</kbd><span>入${t.camp}</span><small>${t.en} <b class="cn"></b></small></div>`).join('')
      : [['冲', '攀速搭狮梯', 'GO'], ['攻', '扑咬踹下台', 'HIT'], ['守', '扎马拉上台', 'BLOCK'], ['赞', '擂鼓加速', 'LIKE']].map(([k, a, b]) => `<div><kbd>${k}</kbd><span>${a}</span><small>${b}</small></div>`).join('');
  }
  feed(html) { const f = this.$.feed, p = document.createElement('p'); p.innerHTML = html; f.append(p); while (f.children.length > 3) f.firstChild.remove(); setTimeout(() => p.remove(), 4200); }
  nm(l) { return `<b class="t${l.team}">${short(l.name, 9)}</b>`; }
  event(e) {
    switch (e.type) {
      case 'phase': this.phase(e.phase); break;
      case 'join': if (!e.lion.bot) this.feed(`${this.nm(e.lion)} 加入${TEAMS[e.lion.team].camp}`); break;
      case 'grow': if (!e.lion.bot) this.feed(`${this.nm(e.lion)} 长成大狮`); break;
      case 'ko': if (e.a && e.a.team !== e.b.team && !(e.a.bot && e.b.bot)) this.feed(`${this.nm(e.a)} 击落 ${this.nm(e.b)}`); break;
      case 'tumble': if (!(e.a.bot && e.b.bot)) this.feed(`${this.nm(e.a)} 掀翻 ${this.nm(e.b)}`); break;
      case 'throw': this.feed(`${this.nm(e.a)} 反摔 ${this.nm(e.b)}`); break;
      case 'shatter': this.feed(`${this.nm(e.by)} 震碎金身`); break;
      case 'say': this.says.set(e.lion.id, [e.text, performance.now() + 2200]); break;
      case 'full': this.feed('擂台已满，下一局请早'); break;
      case 'gift': { // 见招拆招：告诉对面该用什么解
        const foe = 1 - e.lion.team, g = RULES.giftTiers.find(x => x.id === COUNTER[e.tier.id]); if (this.sim.phase !== 'play' || e.tier.id === 'wine') break; this.$.tip.innerHTML = `<p class="t${foe}"><b>${TEAMS[foe].camp}破招</b> ${g.min} 币 <em>${g.name}</em></p>`; clearTimeout(this.tipT); this.tipT = setTimeout(() => this.$.tip.innerHTML = '', 6000); break; }
      case 'finalWarn': this.$.alarm.className = 'on'; break;
      case 'win': { const t = TEAMS[e.team], s = (l, k, f) => l && l[k] ? `${short(l.name, 9)}<br>${f(l[k])}` : '—';
        this.$.win.innerHTML = `<div class="scroll t${e.team}" style="animation-delay:${e.ended ? 2.9 : 1.7}s"><h2>${t.name}夺魁<small>${e.ended ? `屠狮破霸，终结 ${e.ended} 连霸` : e.streak >= 2 ? `${t.en} ×${e.streak} WIN STREAK` : t.en + ' LIONS WIN'}</small></h2>${e.mvp ? `<div class="mvp">${av(e.mvp)}<span>狮王 ${short(e.mvp.name, 14)}</span></div>` : ''}<dl><div><dt>击落最多</dt><dd>${s(e.topKo, 'kos', v => v + ' 头')}</dd></div><div><dt>护球最久</dt><dd>${s(e.topHeld, 'held', v => v.toFixed(1) + ' 秒')}</dd></div><div><dt>助力最多</dt><dd>${s(e.topHelp, 'help', v => v + ' 次')}</dd></div></dl></div>`; break; }
    }
  }
  card(c) {
    if (c?.mini) { const p = document.createElement('p'); p.className = 't' + c.a.team; p.innerHTML = `${short(c.a.name, 9)} <b>${c.big}</b>${c.n > 1 ? ' ×' + (c.n | 0) : ''}`; this.$.mini.append(p); while (this.$.mini.children.length > 3) this.$.mini.firstChild.remove(); setTimeout(() => p.remove(), 2600); return; }
    const T = c?.team !== undefined ? 't' + c.team : ''; let h = '';
    if (c?.kind === 'title') h = `<div class="k-title ${T}"><b>${esc(c.big)}</b><small>${esc(c.sub)}</small></div>`;
    if (c?.kind === 'gift') h = `<div class="k-gift ${T}"><em>${short(c.a.name)}</em><b>${esc(c.big)}</b><small>${esc(c.sub)}</small></div>`;
    if (c?.kind === 'join') h = `<div class="k-join t${c.a.team}">${av(c.a)}<span>${short(c.a.name)}</span><b>入${TEAMS[c.a.team].camp}</b></div>`;
    this.$.card.innerHTML = h;
  }
  update(dt, cam, lionR, dir) {
    const s = this.sim, $ = this.$; document.body.classList.toggle('cine', ['duel', 'king', 'win', 'hero'].includes(dir.shot.name)); this.labels(cam, lionR, dir);
    if (s.phase === 'count') { const n = Math.ceil(3.6 - s.t), k = n >= 4 ? '' : n > 0 ? '三二一'[3 - n] : '抢！'; if (k !== this.lastN) { this.lastN = k; $.num.innerHTML = k ? `<span>${k}</span>` : ''; this.onCount?.(k); } } else if (this.lastN) { this.lastN = ''; setTimeout(() => $.num.innerHTML = '', 500); }
    $.duel.hidden = !s.duel; if (s.duel) { const x = 50 + s.duel.x / 1.4 * 46; $.duel.querySelector('i').style.width = x + '%'; $.duel.querySelector('u').style.left = x + '%'; $.dt.textContent = Math.max(0, Math.ceil(s.duel.t)); }
    if ((this.acc += dt) < .08) return; this.acc = 0; const c = s.counts();
    if (s.phase === 'lobby') { const n = s.lions.size, S = s.streak; $.lwait.innerHTML = S.n >= 2 ? `<b>${TEAMS[S.team].name}${CN[Math.min(10, S.n)]}连霸</b>，谁来屠狮？` : n ? `<b>${n}</b> 头狮子已就位，等主播开锣` : '发送数字 <b>1</b> 或 <b>2</b> 入营'; $.cmd.querySelectorAll('.cn').forEach((e, i) => e.textContent = c[i] + ' 狮'); return; }
    const seg = s.seg(); this.sd.forEach((d, i) => { const T = s.teams[i]; d.n.textContent = c[i]; d.w.textContent = s.streak.team === i && s.streak.n >= 2 ? CN[Math.min(10, s.streak.n)] + '连霸' : ''; d.l.forEach((e, k) => { const own = s.carrier?.team === i && k === T.lamps; e.className = k < T.lamps ? 'on' : own ? 'cur' : ''; e.firstChild.style.height = k < T.lamps ? '100%' : k === T.lamps ? Math.min(100, (T.hold - T.lamps * seg) / seg * 100) + '%' : '0'; }); d.e.classList.toggle('own', s.carrier?.team === i); });
    const left = Math.max(0, Math.ceil(s.rules.roundTime - s.time)), p = s.prog(), k = s.carrier; $.clock.textContent = k && p > .3 ? (p * seg).toFixed(1) : `${left / 60 | 0}:${String(left % 60).padStart(2, '0')}`; $.who.textContent = k && p > .3 ? `${left}s` : k ? '护球' : '抢球'; $.ring.style.setProperty('--p', k ? p * 100 + '%' : '0%'); $.ring.className = (k ? 't' + k.team : '') + (p > .75 ? ' hot' : '') + (s.final ? ' fin' : '');
    const x = 50 + Math.max(-.9, Math.min(.9, s.adv * 1.3)) * 50; $.tug.querySelector('.l').style.width = x + '%'; $.tug.querySelector('u').style.left = x + '%';
    this.st.forEach((a, i) => { const T = s.teams[i]; ST.forEach(([key], j) => { a[j].firstChild.style.height = (T.stance === key ? 100 : T.g[key]) + '%'; a[j].classList.toggle('on', T.stance === key); }); a[3].firstChild.style.height = (T.drumOn > 0 ? 100 : T.drum) + '%'; a[3].classList.toggle('on', T.drumOn > 0); });
  }
  labels(cam, R, dir) {
    const s = this.sim, now = performance.now(), W = innerWidth, H = innerHeight, c = cam.position, list = [], hide = ['duel', 'win', 'king', 'hero'].includes(dir.shot.name);
    for (const l of s.lions.values()) { const v = R.views.get(l.id); if (!v?.world) continue; const say = this.says.get(l.id); if (say && say[1] < now) this.says.delete(l.id); if (l.summon && l.state !== 'hang') continue; const hang = l.state === 'hang'; if (!hang && l.bot && s.phase === 'play' && l !== s.carrier) continue; list.push([(l.bot ? 40 : 0) - (hang ? 200 : 0) - (l === s.carrier ? 90 : 0) - (say ? 20 : 0) - l.y, l, v.world, say, hang]); }
    list.sort((a, b) => a[0] - b[0]); const q = V(), taken = []; let n = 0;
    for (const [, l, p, say, hang] of hide ? [] : list) {
      if (n >= 10) break; q.copy(p); q.y += (hang ? 1.2 : 2.7 * s.size(l)); q.project(cam); if (q.z > 1 || Math.abs(q.x) > .97 || Math.abs(q.y) > .97) continue; let x = (q.x * .5 + .5) * W; const y = (.5 - q.y * .5) * H, m = hang ? W * .13 : W * .07; x = Math.min(W - m, Math.max(m, x)); if (taken.some(([a, b]) => Math.abs(a - x) < W * .15 && Math.abs(b - y) < H * .026)) continue; taken.push([x, y]);
      let e = this.pool[n]; if (!e) { const el = document.createElement('div'); el.innerHTML = '<q></q><span></span><div class="hp"><i></i></div><div class="hg"><b>守</b><div><i></i></div><b>攻</b></div>'; this.lab.append(el); e = this.pool[n] = { el, q: el.children[0], s: el.children[1], hp: el.querySelector('.hp i'), hg: el.querySelector('.hg i'), id: '' }; }
      const key = l.id + l.team + l.avatar; if (e.id !== key) { e.id = key; e.s.innerHTML = av(l) + short(l.name, 9); } e.el.className = `lb t${l.team}${hang ? ' hang' : ''}`; e.q.hidden = !say || hang; if (say && e.q.textContent !== say[0]) e.q.textContent = say[0];
      e.hp.style.width = Math.max(0, l.poise / s.K(l).poise * 100) + '%'; e.hp.parentNode.style.display = s.phase === 'play' && !hang ? '' : 'none'; if (hang) e.hg.style.width = 50 + l.pull * 50 + '%'; const d = c.distanceTo(p), k = Math.max(.72, Math.min(1.1, 28 / d)); e.el.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) translate(-50%,-100%) scale(${(hang ? 1 : k).toFixed(3)})`; e.el.style.opacity = 1; n++;
    }
    for (; n < this.pool.length; n++) this.pool[n].el.style.opacity = 0;
  }
}
