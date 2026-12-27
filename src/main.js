import * as THREE from 'three';
import './ui/style.css';
import { TEAMS, TOP, tierY, tierR, BALL_Y } from './config.js';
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
const quality = { low: { shadow: 1024, crowd: .45, samples: 0, pr: .75 }, mid: { shadow: 2048, crowd: .7, samples: 2, pr: 1 }, high: { shadow: 3072, crowd: 1, samples: 4, pr: 1.5 } }[qn] || { shadow: 2048, crowd: .7, samples: 2, pr: 1 };
document.body.classList.toggle('tiktok', Q.get('safe') !== '0');

async function boot() {
  await Promise.race([Promise.all([document.fonts.load('100px "Ma Shan Zheng"', '赤金玄青狮夺魁王'), document.fonts.load('700 20px "Noto Sans SC"', '狮')]), new Promise(r => setTimeout(r, 5000))]);
  const cv = document.getElementById('gl'), renderer = new THREE.WebGLRenderer({ canvas: cv, powerPreference: 'high-performance', antialias: false });
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.autoClear = false; renderer.info.autoReset = false;
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(45, 1, .3, 700), U = { uTime: { value: 0 } };
  { const s = new THREE.Scene(); s.add(makeSky(U)); const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(s, 0, .1, 1000).texture; scene.environmentIntensity = .55; pm.dispose(); }
  const sim = new Sim(), env = new Environment(scene, U, quality), tower = new Tower(scene, U), ball = new Ball(scene, U), lions = new LionRenderer(scene, U), fx = new Particles(scene, U), post = new Post(renderer, quality), audio = new Audio();
  const hud = new Hud(sim), dir = new Director(cam, sim, lions, env, c => hud.card(c));
  const F = post.fin.uniforms; let scale = quality.pr;
  const resize = () => { const w = innerWidth, h = innerHeight, pr = Math.min(devicePixelRatio, 2) * Math.min(1, scale); renderer.setPixelRatio(pr); renderer.setSize(w, h, false); post.resize(Math.floor(w * pr), Math.floor(h * pr)); cam.aspect = w / h; if (w < h * .75 && Q.get('safe') !== '0') cam.setViewOffset(w, h, 0, h * .075, w, h); else cam.clearViewOffset(); cam.updateProjectionMatrix(); };
  resize(); addEventListener('resize', resize);

  // ---------- 事件 → 特效 / 声音 ----------
  const at = l => { const v = lions.views.get(l.id); return (v?.world || V(l.x, l.y, l.z)).clone().add(V(0, 1.2, 0)); };
  const P = (a, r, y) => V(Math.cos(a) * r, y, Math.sin(a) * r);
  let ink = 0, flash = 0, lines = 0, ca = 0, fwT = 0;
  sim.on(e => {
    const T = e.lion ? TEAMS[e.lion.team].ui : '#ffc23d';
    switch (e.type) {
      case 'phase': if (e.phase === 'lobby') { tower.resetPlanks(); fwT = 0; } if (e.phase === 'play') { audio.gong(); audio.crackers(24); audio.cheer(1.4); for (let i = 0; i < 12; i++) fx.cracker(P(i / 12 * TAU, 13, 2 + Math.random() * 3), 1); dir.shake = .6; flash = .35; } break;
      case 'join': fx.dust(P(e.lion.a, e.lion.r, .2), 10); audio.whoosh(); if (!e.lion.bot) fx.confetti(P(e.lion.a, e.lion.r, 2.5), 16, 4); break;
      case 'leap': audio.whoosh(); fx.dust(at(e.lion).add(V(0, -1.1, 0)), 7, 2, 1.1); fx.sparks(at(e.lion), 8, 4, T); break;
      case 'arrive': fx.dust(at(e.lion).add(V(0, -1.2, 0)), 3, 1.4, .8); break;
      case 'hit': { const p = at(e.a || e.b).lerp(at(e.b), .7), big = dir.shot?.name === 'duel' && (dir.shot.a === e.a || dir.shot.a === e.b); fx.flash(p, e.ko ? 6 : 3.6, '#ffd9a0', .16); fx.sparks(p, e.ko ? 40 : 18, e.ko ? 13 : 8); fx.confetti(p, e.ko ? 18 : 6, 6, [TEAMS[e.b.team].ui, '#fff1da']); audio.hit(e.ko); if (big) { ink = e.ko ? 1 : .0; lines = 1; ca = .12; if (!e.ko) flash = Math.max(flash, .25); } break; }
      case 'counter': fx.flash(at(e.a), 7, '#8fe8ff', .3); fx.sparks(at(e.a), 26, 9, '#9fe9ff'); break;
      case 'guard': fx.sparks(at(e.lion), 12, 4, '#9fe9ff', .16); break;
      case 'land': fx.dust(P(e.lion.a, e.lion.r, e.lion.y + .2), e.ko ? 26 : 8, e.ko ? 6 : 2.5, e.ko ? 2.6 : 1.2); if (e.ko) { audio.hit(false); if (dir.shot?.subj === e.lion) dir.shake = .8; } break;
      case 'grab': fx.flash(V(0, BALL_Y, 0), 16, '#ffd070', .5); fx.sparks(V(0, BALL_Y, 0), 90, 15); fx.confetti(V(0, BALL_Y, 0), 60, 10); audio.gong(); audio.roar(); audio.cheer(1.6); lines = .8; break;
      case 'ballDrop': audio.gong(undefined, .7); audio.cheer(1.3); fx.sparks(V(0, BALL_Y, 0), 50, 10); break;
      case 'roar': audio.roar(); lines = Math.max(lines, .6); break;
      case 'frenzy': audio.roar(); audio.cheer(1.5); if (e.lion) fx.sparks(at(e.lion), 60, 10, TEAMS[e.team].ui); break;
      case 'warn': audio.crackers(5); for (const s of e.secs) fx.dust(P((s + .5) / 12 * TAU, tierR(e.tier), tierY(e.tier)), 8, 1.4, 1.4); break;
      case 'collapse': for (const s of e.secs) { tower.hide(e.tier, s, true); fx.dust(P((s + .5) / 12 * TAU, tierR(e.tier), tierY(e.tier)), 22, 4, 3); } audio.hit(true); audio.crackers(8); dir.shake = Math.max(dir.shake, .8); break;
      case 'repair': tower.hide(e.tier, e.sec, false); break;
      case 'blast': fx.cracker(at(e.lion), 9); audio.crackers(18); dir.shake = Math.max(dir.shake, .5); break;
      case 'follow': fx.flash(at(e.lion), 6, '#8fe8ff', .4); break;
      case 'gift': { const p = at(e.lion), k = e.tier.id; audio.gong(undefined, .8); fx.flash(p, k === 'king' ? 26 : 10, '#ffcf70', .5); fx.sparks(p, k === 'king' ? 160 : 50, k === 'king' ? 18 : 9); fx.confetti(p, 40, 9); if (k === 'king') { flash = .7; lines = 1; ca = .1; audio.crackers(26); } if (k === 'cracker') { fx.cracker(p, 8); audio.crackers(22); } break; }
      case 'win': audio.gong(); audio.cheer(2); audio.roar(); flash = .5; fwT = 14; break;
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
    if (m.type === 'like') sim.like(u, clamp(+m.count || 1, 1, 200)); if (m.type === 'gift') sim.gift(u, { coins: +m.coins || 1, name: m.name }); if (m.type === 'follow') sim.follow(u); if (m.type === 'share') sim.share(u);
  };
  const mock = new Mock(sim, onLive), ME = { id: 'me', name: '主播', avatar: '' };
  const clearBots = () => { for (const l of sim.list()) if ((l.bot || String(l.id).startsWith('demo:')) && l !== sim.carrier) sim.lions.delete(l.id); };
  function host(c, v) {
    audio.start();
    if (c === 'start') { if (sim.phase === 'win') return sim.reset(); if (sim.phase === 'lobby') { if (sim.lions.size < 8) sim.addBots(12 - sim.lions.size); sim.start(); } }
    if (c === 'finish') sim.finish(); if (c === 'reset') sim.reset(); if (c === 'bots') sim.addBots(8); if (c === 'clearBots') clearBots();
    if (c === 'demo') { S.demo = !S.demo; if (!S.demo) clearBots(); } if (c === 'auto') S.auto = !S.auto; if (c === 'collapse' && sim.phase === 'play' && !sim.pending) sim.collapse();
    if (c === 'gift') { const l = sim.lions.get('me') || sim.list().filter(l => sim.phase !== 'play' || l.tier > 0)[0]; if (l) sim.gift(l, { coins: v }); } if (c === 'chat') sim.chat(ME, v);
    if (c === 'hold' && v >= 10) sim.rules.holdToWin = v; if (c === 'time' && v >= 60) sim.rules.roundTime = v; if (c === 'vol') audio.setVol(v);
    if (c === 'connect') { if (live.ok) live.send({ type: 'connect', username: v }); else panel.msg('没连上本地服务：先在电脑上运行 npm run live'); }
    push();
  }
  const panel = mountPanel(document.getElementById('panel'), host, { open: Q.get('panel') !== '0' });
  if (Q.get('panel') === '0') document.getElementById('panel').hidden = true;
  const push = () => { const s = { type: 'state', phase: sim.phase, n: sim.lions.size, demo: S.demo, auto: S.auto }; panel.state(s); live.send(s); };
  let first = true; const live = new Live('game', onLive, ok => { if (ok) panel.msg('本地服务已连接，填用户名即可接入直播间'); else if (first) { if (Q.get('demo') !== '0') S.demo = true; panel.msg('演示模式：画面里的观众与弹幕是模拟的'); } first = false; });
  setInterval(push, 700);
  addEventListener('keydown', e => { if (/INPUT/.test(e.target.tagName)) return; if (e.code === 'Space' || e.code === 'Enter') { if (e.target.tagName === 'BUTTON') return; e.preventDefault(); host('start'); } if (e.key.toLowerCase() === 'h') { document.getElementById('panel').hidden = false; panel.toggle(); } if (e.key.toLowerCase() === 'r') host('reset'); });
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
    ball.update(sim, sdt, wT, lions); tower.update(sdt);
    const c = sim.carrier; audio.tick(dt, sim.phase === 'win' ? 'win' : sim.phase === 'count' ? 'count' : sim.phase === 'lobby' ? 'lobby' : c && sim.teams[c.team].hold > sim.rules.holdToWin * .6 || sim.teams.some(t => t.frenzy > 0) ? 'hot' : 'play');
    env.update(dt, wT, cam, dir.focus, sim, audio.beat);
    // 环境粒子：火盆、余烬、金狮火花、护球金粉
    if (Math.random() < sdt * 60) { const i = Math.floor(Math.random() * 4); for (let k = 0; k < 2; k++) fx.emit(1, P(i * TAU / 4, 19, 2.8).add(V((Math.random() - .5) * .9, 0, (Math.random() - .5) * .9)), V((Math.random() - .5) * .8, 2.4 + Math.random() * 2, (Math.random() - .5) * .8), k ? '#ff6a1a' : '#ffb040', .5 + Math.random() * .5, .7 + Math.random() * .5, { drag: .4, boost: 2.6 }); fx.emit(1, P(Math.random() * TAU, Math.random() * 28, Math.random() * 26), V(Math.random() - .5, .7, Math.random() - .5), '#ff9a40', .09, 4, { drag: .1, boost: 4 }); }
    for (const l of sim.lions.values()) { if (l.golden > 0 && Math.random() < sdt * 40) fx.emit(1, at(l).add(fx.rnd(1)), V(0, 1.6, 0), '#ffcf60', .2, .8, { boost: 5 }); if (l.haste > 0 && l.state === 'climb' && Math.random() < sdt * 14) fx.emit(1, at(l), V(0, -2, 0), TEAMS[l.team].ui, .25, .6, { boost: 3 }); }
    if (c && Math.random() < sdt * 30) fx.emit(1, ball.pos.clone().add(fx.rnd(.7)), fx.rnd(1), '#ffd070', .16, .9, { boost: 5 });
    if (fwT > 0) { fwT -= dt; if (Math.random() < dt * 3) { const a = Math.atan2(cam.position.z, cam.position.x) + Math.PI + (Math.random() - .5) * 1.3; fx.firework(P(a, 26 + Math.random() * 26, 38 + Math.random() * 20), ['#ff5a30', '#ffc23d', '#2fe0b4', '#ff6fa0', TEAMS[sim.winner ?? 0].ui][Math.random() * 5 | 0]); audio.firework(); } if (Math.random() < dt * 8) fx.confetti(V((Math.random() - .5) * 9, tierY(TOP) + 9, (Math.random() - .5) * 9), 8, 2); }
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
