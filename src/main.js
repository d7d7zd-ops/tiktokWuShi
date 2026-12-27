import * as THREE from 'three';
import './ui/style.css';
import { TEAMS, TOPY, climbPos } from './config.js';
import { V, TAU, clamp } from './util.js';
import { Sim } from './core/sim.js';
import { LionRenderer } from './world/lions.js';
import { Tower, Ball } from './world/tower.js';
import { Environment, makeSky } from './world/environment.js';
import { Particles } from './fx/particles.js';
import { Post } from './fx/post.js';
import { Director } from './director.js';
import { Audio } from './audio.js';
import { Hud } from './ui/hud.js';
import { mountPanel } from './ui/panel.js';
import { Live, Mock } from './net.js';

const Q = new URLSearchParams(location.search), qn = Q.get('q') || 'high';
const quality = { low: { hi: 3, shadow: 1024, crowd: .45, samples: 0, pr: .75 }, mid: { hi: 8, shadow: 2048, crowd: .7, samples: 2, pr: 1 }, high: { hi: 14, shadow: 3072, crowd: 1, samples: 4, pr: 1.5 } }[qn] || { shadow: 2048, crowd: .7, samples: 2, pr: 1 };
document.body.classList.toggle('tiktok', Q.get('safe') !== '0');

async function boot() {
  await Promise.race([Promise.all([document.fonts.load('100px "Ma Shan Zheng"', '赤青狮夺魁王霸连三'), document.fonts.load('700 20px "Noto Sans SC"', '狮')]), new Promise(r => setTimeout(r, 5000))]);
  const cv = document.getElementById('gl'), renderer = new THREE.WebGLRenderer({ canvas: cv, powerPreference: 'high-performance', antialias: false });
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.autoClear = false; renderer.info.autoReset = false;
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(45, 1, .3, 700), U = { uTime: { value: 0 } };
  { const s = new THREE.Scene(); s.add(makeSky(U)); const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(s, 0, .1, 1000).texture; scene.environmentIntensity = .55; pm.dispose(); }
  const sim = new Sim(), env = new Environment(scene, U, quality), tower = new Tower(scene, U), ball = new Ball(scene, U), lions = new LionRenderer(scene, U, quality.hi), fx = new Particles(scene, U), post = new Post(renderer, quality), audio = new Audio();
  const hud = new Hud(sim), dir = new Director(cam, sim, lions, c => hud.card(c));
  const F = post.fin.uniforms; let scale = quality.pr;
  const resize = () => { const w = innerWidth, h = innerHeight, pr = Math.min(devicePixelRatio, 2) * Math.min(1, scale); renderer.setPixelRatio(pr); renderer.setSize(w, h, false); post.resize(Math.floor(w * pr), Math.floor(h * pr)); cam.aspect = w / h; if (w < h * .75 && Q.get('safe') !== '0') cam.setViewOffset(w, h, 0, h * .04, w, h); else cam.clearViewOffset(); cam.updateProjectionMatrix(); };
  resize(); addEventListener('resize', resize);

  // ---------- 事件 → 特效 / 声音 ----------
  const at = l => { const v = lions.views.get(l.id); return (v?.world || V(l.x, l.y, l.z)).clone().add(V(0, 1.2, 0)); };
  const P = (a, r, y) => V(Math.cos(a) * r, y, Math.sin(a) * r);
  let ink = 0, flash = 0, lines = 0, ca = 0, fwT = 0; const ui = t => TEAMS[t].ui, STAGE_C = V(0, TOPY + 1.5, 0);
  sim.on(e => {
    switch (e.type) {
      case 'phase':
        if (e.phase === 'lobby') { tower.reset(); fwT = 0; const S = sim.streak; tower.setPlaque(S.n >= 2 ? `${TEAMS[S.team].name}${'零一二三四五六七八九十'[Math.min(10, S.n)]}连霸` : '狮王夺魁', S.n, Math.max(0, S.team)); }
        if (e.phase === 'play') { audio.gong(); audio.crackers(24); audio.cheer(1.4); for (let i = 0; i < 6; i++) { const p = climbPos(i, .05); fx.cracker(V(p.x, 1 + i % 3, p.z + 1), 1); } flash = .3; } break;
      case 'join': fx.dust(V(e.lion.x, .2, e.lion.z), 8); audio.whoosh(); break;
      case 'grow': case 'follow': fx.flash(at(e.lion), 5, '#fff0b0', .3); fx.sparks(at(e.lion), 16, 5, ui(e.lion.team)); break;
      case 'hit': { const p = at(e.b).lerp(at(e.a), .45); fx.flash(p, e.ko ? 5 : 2.4, '#ffd9a0', .14); fx.sparks(p, e.ko ? 30 : 8, e.ko ? 11 : 6); if (e.ko || Math.random() < .3) audio.hit(e.ko); if (e.ko) { fx.confetti(p, 12, 6, [ui(e.b.team), '#fff1da']); dir.shake = Math.max(dir.shake, .35); } if (e.carrier) fx.sparks(p, 14, 8, '#ffe08a'); break; }
      case 'clash': { const p = at(e.b).lerp(at(e.a), .5); fx.sparks(p, e.ko ? 26 : 7, e.ko ? 10 : 5, '#ffd9a0'); if (e.ko || Math.random() < .4) fx.flash(p, e.ko ? 4.5 : 1.8, '#ffd9a0', .13); if (e.ko || Math.random() < .22) audio.hit(e.ko); break; }
      case 'catch': fx.dust(at(e.lion), 9, 3, 1.1); fx.sparks(at(e.lion), 8, 5, '#ffcf8a'); audio.hit(false); break;
      case 'vault': fx.dust(at(e.lion), 6, 3, 1); audio.whoosh(); break;
      case 'tumble': fx.sparks(at(e.b), 16, 8, ui(e.b.team)); fx.dust(at(e.b), 6, 3, 1.2); audio.whoosh(); break;
      case 'throw': case 'kickHit': fx.flash(at(e.b), 7, '#ffe0a0', .22); fx.sparks(at(e.b), 44, 13); audio.hit(true); dir.shake = Math.max(dir.shake, .75); dir.stop = Math.max(dir.stop, .07); lines = .7; ca = .08; break;
      case 'hop': fx.dust(at(e.lion).add(V(0, -1, 0)), 5, 2, 1); audio.whoosh(); break;
      case 'kickOff': audio.whoosh(); audio.roar(); break;
      case 'ko': fx.sparks(at(e.b), 14, 8, ui(e.b.team)); audio.whoosh(); break;
      case 'land': fx.dust(V(e.lion.x, .2, e.lion.z), 16, 5, 2.2); audio.hit(false); break;
      case 'landTop': fx.dust(at(e.lion).add(V(0, -1.1, 0)), 10, 3, 1.3); if (e.after !== 'vault') dir.shake = Math.max(dir.shake, .3); break;
      case 'hang': fx.dust(at(e.lion), 6, 2, 1); audio.rimshot?.(); break;
      case 'tug': fx.sparks(at(e.lion), 5, 4, e.up ? '#8fe8ff' : '#ff7a4a', .16); break;
      case 'rescue': fx.flash(at(e.lion), 5, '#8fe8ff', .3); fx.sparks(at(e.lion), 26, 8, '#9fe9ff'); audio.whoosh(); audio.cheer(.8); break;
      case 'grab': fx.flash(ball.pos, 8, ui(e.lion.team), .4); fx.sparks(ball.pos, 40, 11, ui(e.lion.team)); audio.gong(undefined, .6); audio.cheer(1); break;
      case 'ballDrop': fx.sparks(ball.pos, 50, 11); audio.hit(true); if (e.prog > .6) { audio.gong(undefined, .8); audio.cheer(1.5); ink = 1; lines = 1; ca = .1; } break;
      case 'critical': audio.crackers(4); break;
      case 'lamp': fx.flash(STAGE_C, 18, ui(e.team), .5); fx.sparks(STAGE_C, 90, 15, ui(e.team)); fx.confetti(STAGE_C, 50, 10, [ui(e.team), '#ffc23d']); audio.gong(); audio.cheer(1.6); flash = .3; break;
      case 'stance': for (const l of sim.list()) if (l.team === e.team && l.y > TOPY - 3) fx.sparks(at(l), 8, 5, ui(e.team)); audio.roar(); break;
      case 'drum': audio.roar(); audio.cheer(1.2); break;
      case 'ladder': audio.crackers(5); fx.dust(V(TEAMS[e.team].side * 9, .3, 10.4), 24, 4, 2); break;
      case 'launch': fx.cracker(at(e.lion), 2); audio.whoosh(); lines = .5; break;
      case 'zone': audio.crackers(28); break;
      case 'boom': fx.cracker(V(e.x + (Math.random() - .5) * 2, TOPY + .6, e.z + (Math.random() - .5) * 1.6), 2); dir.shake = Math.max(dir.shake, .4); break;
      case 'fence': audio.gong(undefined, .7); audio.hit(true); fx.sparks(V(TEAMS[e.team].side * 3.4, TOPY + .8, 1), 50, 9, '#9fd4ff'); break;
      case 'smash': flash = .7; lines = 1; ca = .12; fx.flash(at(e.lion), 26, '#ffcf70', .5); fx.sparks(at(e.lion), 170, 18); fx.dust(at(e.lion).add(V(0, -1, 0)), 40, 9, 2.6); audio.hit(true); audio.roar(); audio.crackers(14); break;
      case 'shatter': fx.sparks(at(e.lion), 90, 14, '#ffd24a', .3); fx.confetti(at(e.lion), 40, 10, ['#ffd24a', '#fff0b0']); audio.cym && audio.ctx && audio.cym(audio.ctx.currentTime, 3, .9); break;
      case 'duel': flash = .8; lines = 1; ink = 1; ca = .12; audio.gong(); audio.roar(); audio.cheer(2); fx.sparks(STAGE_C, 120, 16); break;
      case 'duelEnd': ink = 1; lines = 1; flash = .5; ca = .14; fx.sparks(at(e.lose), 140, 18); audio.hit(true); audio.roar(); audio.cheer(2); break;
      case 'finalWarn': audio.gong(); audio.crackers(10); dir.shake = .8; break;
      case 'collapse': tower.finale(); flash = .3; for (let i = 0; i < 24; i++) { const p = climbPos(i % 6, i / 24 * .62); fx.dust(V(p.x, p.y, p.z), 9, 4, 3.4); } audio.hit(true); audio.crackers(20); break;
      case 'gift': if (!['wine', 'kick'].includes(e.tier.id)) { audio.gong(undefined, .7); fx.sparks(at(e.lion), 30, 8); } break;
      case 'win': tower.loseHalf(1 - e.team); audio.gong(); audio.cheer(2); audio.roar(); audio.hit(true); flash = .5; fwT = 14; for (let i = 0; i < 26; i++) fx.dust(V(TEAMS[1 - e.team].side * (1 + Math.random() * 5), Math.random() * TOPY, (Math.random() - .3) * 5), 5, 4, 3.6); break;
    }
  });
  hud.onCount = k => { if (!k) return; audio.gong(undefined, k === '抢！' ? 1 : .6); audio.ctx && audio.kick(audio.ctx.currentTime); dir.shake = .5; };

  // ---------- 观众与主播 ----------
  const S = { demo: Q.get('demo') === '1', auto: Q.get('auto') === '1', lobbyT: 0 };
  const onLive = m => {
    if (m.type === 'host') return host(m.cmd, m.value);
    if (m.type === 'status') return panel.msg(m.text);
    const u = m.user; if (!u?.id) return;
    if (m.type === 'chat') { if (u.host && /^(开始|start)$/i.test(String(m.text).trim())) return host('start'); sim.chat(u, m.text); }
    if (m.type === 'like') sim.like(u, clamp(+m.count || 1, 1, 200)); if (m.type === 'gift') sim.gift(u, { coins: +m.coins || 1, count: +m.count || 1, name: m.name }); if (m.type === 'follow') sim.follow(u); if (m.type === 'share') sim.share(u);
  };
  const mock = new Mock(sim, onLive), ME = { id: 'me', name: '主播', avatar: '' };
  const clearBots = () => { for (const l of sim.list()) if ((l.bot || String(l.id).startsWith('demo:')) && l !== sim.carrier) sim.lions.delete(l.id); };
  function host(c, v) {
    audio.start();
    if (c === 'start') { if (sim.phase === 'win') return sim.reset(); if (sim.phase === 'lobby') { sim.start(); } }
    if (c === 'finish') sim.finish(); if (c === 'reset') sim.reset(); if (c === 'bots') sim.addBots(8); if (c === 'clearBots') clearBots();
    if (c === 'demo') { S.demo = !S.demo; if (!S.demo) clearBots(); } if (c === 'auto') S.auto = !S.auto; if (c === 'collapse') sim.forceFinal();
    const donor = t => { const me = sim.lions.get('me'); return me?.team === t ? me : sim.list().find(l => l.team === t && !l.summon) || sim.join({ id: 'test:' + t, name: TEAMS[t].camp + '大哥' }, t); };
    if (c === 'gift' && v) { const l = donor(v.team ? 1 : 0); if (l) sim.gift(l, { coins: +v.coins || 1 }); }
    if (c === 'kings' && sim.phase === 'play' && !sim.duel) for (const t of [0, 1]) { const l = donor(t); if (l) sim.gift(l, { coins: 520 }); }
    if (c === 'cam') dir.skip();
    if (c === 'chat') sim.chat(ME, v);
    if (c === 'hold' && v >= 10) sim.rules.holdToWin = v; if (c === 'time' && v >= 60) sim.rules.roundTime = v; if (c === 'vol') audio.setVol(v);
    if (c === 'connect') { if (live.ok) live.send({ type: 'connect', username: v }); else panel.msg('没连上本地服务：先在电脑上运行 npm run live'); }
    push();
  }
  const panel = mountPanel(document.getElementById('panel'), host, { open: Q.get('panel') !== '0' });
  if (Q.get('panel') === '0') document.getElementById('panel').hidden = true;
  const push = () => { const s = { type: 'state', phase: sim.phase, n: sim.lions.size, demo: S.demo, auto: S.auto }; panel.state(s); live.send(s); };
  let first = true; const live = new Live('game', onLive, ok => { if (ok) panel.msg('本地服务已连接，填用户名即可接入直播间'); else if (first) { if (Q.get('demo') !== '0') S.demo = true; panel.msg('演示模式：画面里的观众与弹幕是模拟的'); } first = false; });
  setInterval(push, 700);
  addEventListener('keydown', e => { if (/INPUT/.test(e.target.tagName)) return; if (e.code === 'Space' || e.code === 'Enter') { if (e.target.tagName === 'BUTTON') return; e.preventDefault(); host('start'); } if (e.key.toLowerCase() === 'h') { document.getElementById('panel').hidden = false; panel.toggle(); } if (e.key.toLowerCase() === 'r') host('reset'); if (e.key.toLowerCase() === 'c') dir.skip(); });
  { let on = null; cv.addEventListener('pointerdown', e => { on = [e.clientX, e.clientY]; cv.setPointerCapture(e.pointerId); }); cv.addEventListener('pointermove', e => { if (!on) return; const dx = (e.clientX - on[0]) / innerHeight, dy = (e.clientY - on[1]) / innerHeight; if (!dir.user.on && Math.hypot(dx, dy) < .012) return; on = [e.clientX, e.clientY]; dir.drag(dx, dy); }); for (const n of ['pointerup', 'pointercancel']) cv.addEventListener(n, () => on = null); cv.addEventListener('wheel', e => { e.preventDefault(); dir.drag(0, 0, clamp(e.deltaY, -120, 120) * .0012); }, { passive: false }); cv.style.touchAction = 'none'; }
  addEventListener('pointerdown', () => audio.start()); audio.start(); // OBS / LIVE Studio 允许直接播放

  // ---------- 主循环 ----------
  let errN = 0, last = performance.now(), slowN = 0, fps = 60; const STEP = 1 / 60; let acc = 0, wT = 0;
  function frame(dt) {
    if (S.demo) mock.update(dt * dir.timeScale);
    if (S.auto) { S.lobbyT = sim.phase === 'lobby' ? S.lobbyT + dt : 0; if (S.lobbyT > 35 && sim.lions.size > 3) host('start'); }
    if (sim.phase === 'win' && sim.t > 19) sim.reset();
    const sdt = dt * dir.timeScale; acc = Math.min(acc + sdt, .2); while (acc >= STEP) { sim.update(STEP); acc -= STEP; }
    wT += sdt; U.uTime.value = wT;
    lions.update(sim, sdt, cam.position, wT); dir.update(dt);
    ball.update(sim, sdt, wT, lions); tower.update(sdt, sim);
    const c = sim.carrier; audio.tick(dt, sim.phase === 'win' ? 'win' : sim.phase === 'count' ? 'count' : sim.phase === 'lobby' ? 'lobby' : sim.final || sim.duel || sim.prog() > .75 || sim.teams.some(t => t.drumOn > 0) ? 'hot' : 'play');
    env.update(dt, wT, cam, dir.focus, sim, audio.beat);
    // 环境粒子：火盆、余烬、金狮火花、护球金粉
    if (Math.random() < sdt * 60) { const i = Math.floor(Math.random() * 4); for (let k = 0; k < 2; k++) fx.emit(1, P((i + .5) * TAU / 4, 21, 2.8).add(V((Math.random() - .5) * .9, 0, (Math.random() - .5) * .9)), V((Math.random() - .5) * .8, 2.4 + Math.random() * 2, (Math.random() - .5) * .8), k ? '#ff6a1a' : '#ffb040', .5 + Math.random() * .5, .7 + Math.random() * .5, { drag: .4, boost: 2.6 }); fx.emit(1, P(Math.random() * TAU, Math.random() * 28, Math.random() * 26), V(Math.random() - .5, .7, Math.random() - .5), '#ff9a40', .09, 4, { drag: .1, boost: 4 }); }
    for (const l of sim.lions.values()) { if ((l.golden > 0 || l.king > 0) && Math.random() < sdt * 30) fx.emit(1, at(l).add(fx.rnd(1.2)), V(0, 1.6, 0), '#ffcf60', .2, .8, { boost: 5 }); else if (l.drunk > 0 && Math.random() < sdt * 10) fx.emit(1, at(l).add(fx.rnd(.6)), V(0, 1.8, 0), ui(l.team), .2, .6, { boost: 3 }); if (l.state === 'hang' && Math.random() < sdt * 12) fx.dust(at(l).add(V(0, .6, 0)), 1, 1, .7); }
    if (sim.duel && Math.random() < sdt * 50) fx.sparks(V(sim.duel.x, TOPY + 2.6, .5), 3, 9, Math.random() < .5 ? ui(0) : ui(1));
    if (c && Math.random() < sdt * (sim.prog() > .75 ? 70 : 22)) fx.emit(1, ball.pos.clone().add(fx.rnd(.6)), fx.rnd(1), ui(c.team), .17, .9, { boost: 5 });
    if (fwT > 0) { fwT -= dt; if (Math.random() < dt * 3) { fx.firework(V((Math.random() - .5) * 30, 24 + Math.random() * 16, -22 - Math.random() * 20), ['#ff5a30', '#ffc23d', '#2fe0b4', '#ff6fa0', ui(sim.winner ?? 0)][Math.random() * 5 | 0]); audio.firework(); } if (Math.random() < dt * 8) fx.confetti(V((Math.random() - .5) * 9, TOPY + 9, (Math.random() - .5) * 6), 8, 2); }
    fx.update(sdt, renderer.domElement.height); hud.update(dt, cam, lions, dir);
    ink = Math.max(0, ink - dt * 6.5); flash = Math.max(0, flash - dt * 2.6); lines = Math.max(0, lines - dt * 1.5); ca = Math.max(0, ca - dt * .25);
    F.ink.value = ink > .25 ? 1 : 0; F.flash.value = flash; F.lines.value = lines; F.ca.value = .012 + ca; F.dof.value = qn === 'low' ? 0 : dir.dof; F.focus.value = cam.position.distanceTo(dir.focus); F.time.value = wT % 100;
    renderer.info.reset(); post.render(scene, cam);
  }
  // 掉帧时自动降分辨率，直播推流时保流畅
  function loop(now) { const dt = Math.min(.05, (now - last) / 1000); fps += (1000 / Math.max(1, now - last) - fps) * .04; last = now; try { frame(dt); } catch (e) { if (errN++ < 5) console.error('[frame]', e); } if (fps < 42 && !document.hidden) { if (++slowN > 150 && scale > .55 && Q.get('fix') !== '1') { scale = Math.min(scale, 1) * .85; slowN = -120; resize(); } } else slowN = Math.max(0, slowN - 1); requestAnimationFrame(loop); }
  window.__game = { THREE, sim, dir, cam, lions, tower, env, fx, hud, host, frame, renderer, scene, S, post, info: () => renderer.info.render };
  frame(0.016); document.getElementById('boot').classList.add('off'); if (Q.get('manual') !== '1') requestAnimationFrame(t => { last = t; loop(t); });
}
boot().catch(e => { console.error(e); document.querySelector('#boot span').textContent = (document.createElement('canvas').getContext('webgl2') ? '启动失败：' : '启动失败，浏览器不支持 WebGL2：') + e.message; });
