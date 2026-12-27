// 主播控制台。游戏内（按 H 收起）与独立页 host.html 共用；send(cmd, value) 由调用方决定走本地还是走 WebSocket。
export function mountPanel(el, send, { open = true } = {}) {
  el.innerHTML = `<button class="tog" data-c="toggle">主播控制台（H）</button><div class="box">
  <div class="row"><button class="go" data-c="start">开始比赛</button><button data-c="finish">提前结算</button><button data-c="reset">回到大厅</button></div>
  <div class="row"><button data-c="bots">加 8 个机器人（4 赤 4 青）</button><button data-c="clearBots">清除机器人</button><button data-c="demo" id="b-demo">模拟观众</button><button data-c="auto" id="b-auto">自动循环</button><button data-c="cam">换机位</button><button data-c="collapse">进入最后 60 秒</button></div>
  <div class="row"><span>试礼物</span><select id="i-side" aria-label="送礼阵营"><option value="0">赤营</option><option value="1">青营</option></select><button data-c="gift" data-v="1">醒狮酒</button><button data-c="gift" data-v="10">踏桩飞踢</button><button data-c="gift" data-v="52">爆竹阵</button><button data-c="gift" data-v="99">铁索护台</button><button data-c="gift" data-v="299">金狮附体</button><button data-c="gift" data-v="520">狮王降临</button><button data-c="kings">双王对撞</button></div>
  <div class="row"><input id="i-chat" placeholder="自己发弹幕试玩：1 或 2 入营，冲 / 攻 / 守" aria-label="试玩弹幕" maxlength="40"><button data-c="chat">发送</button></div>
  <div class="row"><label>护球秒数 <input id="i-hold" type="number" min="10" max="300" value="40"></label><label>单局秒数 <input id="i-time" type="number" min="60" max="900" value="240"></label><label>音量 <input id="i-vol" type="range" min="0" max="1" step=".05" value=".8"></label></div>
  <div class="row"><input id="i-user" placeholder="TikTok 用户名（需运行 npm run live）" aria-label="TikTok 用户名" maxlength="40"><button data-c="connect">连接直播间</button></div><div class="msg" id="p-msg"></div></div>`;
  const $ = s => el.querySelector(s), box = $('.box'), tog = $('.tog');
  const show = v => { box.hidden = !v; tog.hidden = v; }; show(open);
  el.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; const c = b.dataset.c; if (c === 'toggle') return show(true); if (c === 'start') show(false); if (c === 'chat') { const i = $('#i-chat'); if (i.value.trim()) send('chat', i.value.trim()); i.value = ''; return; } if (c === 'gift') return send('gift', { coins: +b.dataset.v, team: +$('#i-side').value }); if (c === 'connect') return send('connect', $('#i-user').value.trim().replace(/^@/, '')); send(c, b.dataset.v ? +b.dataset.v : undefined); b.blur(); });
  $('#i-chat').addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing) $('[data-c=chat]').click(); });
  $('#i-hold').addEventListener('change', e => send('hold', +e.target.value)); $('#i-time').addEventListener('change', e => send('time', +e.target.value)); $('#i-vol').addEventListener('input', e => send('vol', +e.target.value));
  return { toggle: () => show(box.hidden), hide: () => show(false), msg: t => { $('#p-msg').textContent = t; }, state: s => { $('#b-demo').classList.toggle('on', !!s.demo); $('#b-auto').classList.toggle('on', !!s.auto); $('.go').textContent = s.phase === 'lobby' ? `开始比赛（${s.n} 狮）` : s.phase === 'win' ? '再来一局' : '比赛中'; } };
}
