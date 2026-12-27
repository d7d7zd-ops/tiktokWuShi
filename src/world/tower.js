// 擂台：中央木塔托起朱漆顶台；左右各一条折返高桩通道，经踏板桥汇入。
// 所有构件按「组」登记，任意一组可整体崩塌（刚体散落）或复原：缩圈 = 通道 + 外圈台面，终局 = 败方半塔。
import * as THREE from 'three';
import { TEAMS, TOPY, STAGE, SHRINK, BRIDGE, rampPos } from '../config.js';
import { V, between, mat, canvas, tex, mulberry, TAU, lerp, Builder } from '../util.js';

export function woodTex() {
  const r = mulberry(3);
  return canvas(256, 512, (g, w, h) => {
    g.fillStyle = '#7d5c46'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 520; i++) { const x = r() * w, d = r(); g.strokeStyle = d < .5 ? `rgba(48,22,8,${.08 + r() * .22})` : `rgba(214,176,140,${.05 + r() * .16})`; g.lineWidth = .5 + r() * 2.4; g.beginPath(); g.moveTo(x, 0); g.bezierCurveTo(x + r() * 14 - 7, h * .3, x + r() * 14 - 7, h * .7, x, h); g.stroke(); }
    for (let i = 0; i < 9; i++) { const x = r() * w, y = r() * h; for (let k = 5; k > 0; k--) { g.strokeStyle = `rgba(40,18,6,${.5 - k * .06})`; g.lineWidth = 1.6; g.beginPath(); g.ellipse(x, y, k * 2.4, k * 4.6, 0, 0, TAU); g.stroke(); } }
  });
}
// 圆角矩形（超椭圆）台沿：a 从 -90° 到 90° 为半边
const rim = (a, rx, rz) => { const c = Math.cos(a), s = Math.sin(a); return [Math.sign(c) * Math.abs(c) ** .5 * rx, Math.sign(s) * Math.abs(s) ** .5 * rz]; };

export class Tower {
  constructor(scene, U) {
    this.g = new THREE.Group(); scene.add(this.g); this.U = U; const wc = woodTex(), map = tex(wc, { repeat: true }), bump = tex(wc, { srgb: false, repeat: true });
    this.wood = new THREE.MeshStandardMaterial({ map, bumpMap: bump, bumpScale: 2.2, roughness: .78 });
    this.rope = new THREE.MeshStandardMaterial({ color: '#c9a469', roughness: 1 });
    this.gold = new THREE.MeshStandardMaterial({ color: '#ffb840', metalness: .85, roughness: .28, emissive: '#5a2c00', emissiveIntensity: .5 });
    this.lac = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .42, side: THREE.DoubleSide });
    this.parts = {}; this.poleG = new THREE.CylinderGeometry(1, 1.06, 1, 9, 1); this.box = new THREE.BoxGeometry(1, 1, 1); this.disc = new THREE.CylinderGeometry(1, .8, 1, 16);
    this.poleG.attributes.uv.array.forEach((v, i, a) => { if (i % 2) a[i] = v * 1.4; });
    for (const T of TEAMS) { this.core(T); this.ramp(T); this.stageHalf(T); this.fence(T); this.airStakes(T); }
    this.plaque();
  }
  part(key, geo, material, arr, shadow = true) {
    const m = new THREE.InstancedMesh(geo, material, arr.length), c = new THREE.Color(); arr.forEach(([mm, t = 1], i) => { m.setMatrixAt(i, mm); m.setColorAt(i, typeof t === 'number' ? c.setRGB(t, t * .97, t * .92) : c.set(t)); });
    m.castShadow = shadow; m.receiveShadow = true; m.frustumCulled = false; this.g.add(m); (this.parts[key] ||= []).push({ mesh: m, base: arr.map(a => a[0].clone()), deb: null, inst: true }); return m;
  }
  solid(key, obj) { this.g.add(obj); (this.parts[key] ||= []).push({ mesh: obj, base: [obj.matrix.clone()], deb: null }); return obj; }

  core(T) {
    const R = mulberry(21 + T.id), s = T.side, poles = [], ropes = [], H = TOPY - .5, W = y => lerp(5.6, 3.6, y / H), D = y => lerp(4, 2.1, y / H), P = (a, y) => { const [x, z] = rim(a, W(y), D(y)); return V(Math.max(.12, x) * s, y, z); };
    const pole = (a, b, r, t = 1) => poles.push([between(a, b, r), t * (.75 + R() * .4)]), N = 6, L = 6;
    for (let i = 0; i <= N; i++) { const a = lerp(-Math.PI / 2, Math.PI / 2, i / N); for (let k = 0; k < L; k++) { const y0 = k / L * H, y1 = (k + 1) / L * H; pole(P(a, y0), P(a, y1 + .12), .2 - k * .012); ropes.push([mat([P(a, y1).x, y1, P(a, y1).z], [Math.PI / 2, 0, 0], [1.35, 1.35, 1.6])]);
      if (i < N) { const b = lerp(-Math.PI / 2, Math.PI / 2, (i + 1) / N); pole(P(a, y1), P(b, y1), .12); (i + k) % 2 ? pole(P(a, y0), P(b, y1), .085, .85) : pole(P(b, y0), P(a, y1), .085, .85); if (R() < .3) pole(P(a, y0 + 1), P(a, y0 + 1.4).multiplyScalar(1.18).setY(y0 + 1.7), .07); } } }
    for (let k = 1; k < L; k++) for (const z of [-1, 0, 1]) pole(V(.1 * s, k / L * H, z * D(k / L * H) * .8), V(W(k / L * H) * s, k / L * H, z * D(k / L * H) * .6), .12, .6);
    for (let i = 0; i < 5; i++) { const [x, z] = rim(lerp(-1.3, 1.3, i / 4), STAGE.rx - .5, STAGE.rz - .4); pole(P(lerp(-1.3, 1.3, i / 4), H - 2.4), V(x * s, H, z), .13); } // 斗拱斜撑
    this.part('core' + T.id, this.poleG, this.wood, poles); this.part('core' + T.id, new THREE.TorusGeometry(.2, .045, 5, 10), this.rope, ropes, false);
  }

  ramp(T) {
    const R = mulberry(31 + T.id), poles = [], tops = [], planks = [], key = 'ramp' + T.id, N = 46, up = V(0, 1, 0);
    let prev = null; for (let i = 0; i <= N; i++) {
      const p = rampPos(T.id, i / N), q = rampPos(T.id, Math.min(1, i / N + .004)), c = V(p.x, p.y, p.z), dir = V(q.x - p.x, 0, q.z - p.z).normalize(); if (dir.lengthSq() < .5) dir.set(-T.side, 0, 0); const n = V().crossVectors(up, dir);
      for (const e of [-1, 1]) { const b = c.clone().addScaledVector(n, e * .52); if (i % 2 === 0) { poles.push([between(V(b.x * 1.02, -.2, b.z * 1.02), b.clone().setY(b.y + .02), .115), .7 + R() * .35]); } tops.push([mat([b.x, b.y - .03, b.z], [0, 0, 0], [.2, .12, .2]), i % 2 ? '#c8372a' : '#e9b45a']); }
      if (prev) { const m = prev.clone().add(c).multiplyScalar(.5), L = prev.distanceTo(c), Q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(prev, c, up)); planks.push([new THREE.Matrix4().compose(m.setY(m.y - .1), Q, V(1.25, .09, L * .86)), .95 + R() * .4]); }
      prev = c;
    }
    this.part(key, this.poleG, this.wood, poles); this.part(key, this.disc, new THREE.MeshStandardMaterial({ roughness: .5 }), tops); this.part(key, this.box, this.wood, planks);
    const rail = new Builder(); for (let k = 0; k < 120; k++) { const p = rampPos(T.id, k / 120), q = rampPos(T.id, (k + 1) / 120), m = Math.hypot(p.x, p.z), o = 1 + .62 / m; if (k % 30 === 29) continue; rail.add(this.box, new THREE.Matrix4().multiplyMatrices(between(V(p.x * o, p.y - .16, p.z * o), V(q.x * o, q.y - .16, q.z * o), .05), mat([0, 0, 0], [0, 0, 0], [1, 1.05, 4])), { color: T.lead }); }
    const rm = new THREE.Mesh(rail.build(), this.lac); rm.castShadow = true; this.solid(key, rm);
  }

  // 半边台面：内台（缩圈后仍在）+ 外圈
  stageHalf(T) {
    const s = T.side, med = this.med ||= tex(canvas(1024, 1024, (c, w) => {
      c.fillStyle = '#8c1712'; c.fillRect(0, 0, w, w); c.fillStyle = '#0c5a4e'; c.fillRect(w / 2, 0, w / 2, w); c.translate(w / 2, w / 2); c.strokeStyle = '#f1b544'; c.lineWidth = 10; for (const q of [480, 440, 300, 130]) { c.beginPath(); c.arc(0, 0, q, 0, TAU); c.stroke(); }
      for (let i = 0; i < 24; i++) { c.save(); c.rotate(i / 24 * TAU); c.lineWidth = 9; c.beginPath(); c.moveTo(322, -34); c.lineTo(410, -34); c.lineTo(410, 34); c.lineTo(346, 34); c.lineTo(346, -8); c.lineTo(382, -8); c.stroke(); c.restore(); } c.fillStyle = '#e2a032'; c.beginPath(); c.arc(0, 0, 112, 0, TAU); c.fill(); c.fillStyle = '#8c1712'; c.font = '180px "Ma Shan Zheng"'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('魁', 0, 0);
    }));
    const slab = (key, rx, rz, hole) => {
      const sh = new THREE.Shape(), n = 28, pt = (i, x, z) => rim(lerp(-Math.PI / 2, Math.PI / 2, i / n), x, z); for (let i = 0; i <= n; i++) { const [x, z] = pt(i, rx, rz); i ? sh.lineTo(x * s, -z) : sh.moveTo(x * s, -z); } if (hole) for (let i = n; i >= 0; i--) { const [x, z] = pt(i, hole[0], hole[1]); sh.lineTo(x * s, -z); } sh.closePath();
      const g = new THREE.ExtrudeGeometry(sh, { depth: .34, bevelEnabled: false }), u = g.attributes.uv, p = g.attributes.position; for (let i = 0; i < p.count; i++) u.setXY(i, p.getX(i) / STAGE.rx / 2 + .5, p.getY(i) / STAGE.rz / 2 + .5); g.rotateX(-Math.PI / 2); g.translate(0, -.34, 0);
      const G = new THREE.Group(); G.position.y = TOPY; const top = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: med, roughness: .5 })); top.castShadow = top.receiveShadow = true; G.add(top);
      const pts = [...Array(n + 1)].map((_, i) => { const [x, z] = pt(i, rx, rz); return V(x * s, 0, z); }), tube = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 60, .09, 8), this.gold); tube.position.y = -.05; G.add(tube);
      const B = new Builder(), M = 8; for (let k = 0; k < M; k++) { const g2 = new THREE.PlaneGeometry(1, 1, 8, 3), q = g2.attributes.position; for (let j = 0; j <= 3; j++) for (let i = 0; i <= 8; i++) { const a = i / 8, t = (k + a) / M, [x, z] = rim(lerp(-Math.PI / 2, Math.PI / 2, t), rx + .03, rz + .03), h = (.4 + .45 * Math.sin(a * Math.PI)) * j / 3; q.setXYZ(j * 9 + i, x * s, -.3 - h, z); } g2.computeVertexNormals(); B.add(g2, null, { color: k % 2 ? T.lead : T.id ? '#e9c46a' : '#f0b23c' }); }
      const cl = new THREE.Mesh(B.build(), this.lac); G.add(cl); G.updateMatrix(); this.solid(key, G);
    };
    slab('inner' + T.id, STAGE.rx * SHRINK, STAGE.rz * SHRINK); slab('outer' + T.id, STAGE.rx, STAGE.rz, [STAGE.rx * SHRINK, STAGE.rz * SHRINK]);
    // 踏板桥：原桥随通道塌落，缩圈后换成短跳板
    const bridge = (key, x0, x1, hide) => { const pl = [], n = Math.round((x1 - x0) / .32); for (let i = 0; i < n; i++) pl.push([mat([s * (x0 + (i + .5) * .32), TOPY - .08, 0], [0, 0, 0], [.29, .12, BRIDGE.hw * 2]), i % 2 ? 1.25 : 1.05]); for (const z of [-.7, .7]) pl.push([mat([s * (x0 + x1) / 2, TOPY - .24, z], [0, 0, 0], [x1 - x0 + .5, .16, .14]), .8]); this.part(key, this.box, this.wood, pl).visible = !hide; };
    bridge('bridge' + T.id, STAGE.rx - .1, STAGE.rx + BRIDGE.len + .4); bridge('board' + T.id, STAGE.rx * SHRINK - .1, STAGE.rx * SHRINK + 2.1, true);
  }
  fence(T) {
    const s = T.side, G = new THREE.Group(), iron = this.iron ||= new THREE.MeshStandardMaterial({ color: '#8fa3b8', metalness: .9, roughness: .3, emissive: '#2a6c9a', emissiveIntensity: .9 }), pts = []; for (let i = 0; i <= 7; i++) { const [x, z] = rim(lerp(-1.15, 1.15, i / 7), 1, 1); pts.push([x, z]); const p = new THREE.Mesh(new THREE.CylinderGeometry(.07, .1, 1.5, 8), iron); p.position.set(x * s, .75, z); const b = new THREE.Mesh(new THREE.SphereGeometry(.13, 10, 8), this.gold); b.position.set(x * s, 1.55, z); G.add(p, b); }
    const lk = new THREE.TorusGeometry(.1, .032, 5, 10), M = []; for (let i = 0; i < 7; i++) for (const y of [.65, 1.25]) for (let k = 0; k < 7; k++) { const t = (k + .5) / 7; M.push([lerp(pts[i][0], pts[i + 1][0], t) * s, y - Math.sin(t * Math.PI) * .2, lerp(pts[i][1], pts[i + 1][1], t), k % 2]); }
    const im = new THREE.InstancedMesh(lk, iron, M.length); im.frustumCulled = false; G.add(im); G.visible = false; this.g.add(G); (this.fences ||= [])[T.id] = { G, im, M, posts: G.children.filter(c => c !== im).map(c => [c, c.position.clone()]), h: 0 };
  }
  airStakes(T) { const s = T.side, a = [], t = []; for (const [x, y, z] of [[8.5, 5.4, 6.4], [7.5, 10.2, 6], [6.1, 14.6, 5]]) { a.push([between(V(s * x * 1.02, -.2, z + .2), V(s * x, y, z), .16), .8]); t.push([mat([s * x, y, z], [0, 0, 0], [.42, .2, .42]), T.ui]); } this.part('ramp' + T.id, this.poleG, this.wood, a); this.part('ramp' + T.id, this.disc, new THREE.MeshStandardMaterial({ roughness: .4, emissive: '#222' }), t); }

  plaque() {
    this.pc = document.createElement('canvas'); this.pc.width = 768; this.pc.height = 224; this.pt = tex(this.pc); const G = new THREE.Group(); G.position.set(0, TOPY - 2.05, 3.0); G.rotation.x = .16;
    const m = new THREE.Mesh(new THREE.BoxGeometry(4.3, 1.25, .14), [0, 0, 0, 0, 1, 0].map(k => k ? new THREE.MeshStandardMaterial({ map: this.pt, roughness: .4, metalness: .2, emissive: '#fff', emissiveMap: this.pt, emissiveIntensity: .35 }) : this.gold)); m.castShadow = true; G.add(m); this.g.add(G); this.plq = G; this.setPlaque('狮王夺魁', 0);
  }
  setPlaque(text, n, team = 0) { const c = this.pc.getContext('2d'), w = 768, h = 224; c.fillStyle = n >= 2 ? '#f2b437' : '#5a0f0b'; c.fillRect(0, 0, w, h); c.strokeStyle = n >= 2 ? TEAMS[team].lead : '#f2b437'; c.lineWidth = 16; c.strokeRect(14, 14, w - 28, h - 28); c.lineWidth = 4; c.strokeRect(32, 32, w - 64, h - 64); c.fillStyle = n >= 2 ? '#5a0f0b' : '#ffd98a'; c.font = '140px "Ma Shan Zheng"'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(text, w / 2, h / 2 + 6, w - 90); this.pt.needsUpdate = true; }

  // ---------- 崩塌 / 复原 ----------
  collapse(key, { x = 0, pow = 1 } = {}) {
    for (const P of this.parts[key] || []) { if (P.deb || !P.mesh.visible) continue; P.deb = P.base.map(b => { const p = V(), q = new THREE.Quaternion(), s = V(); (P.inst ? b : P.mesh.matrix).decompose(p, q, s); if (!P.inst) P.mesh.matrixAutoUpdate = true; return { p, q, s, d: Math.random() * .5 * (P.inst ? 1 : .2) + (P.inst ? Math.max(0, p.y) * .012 : 0), v: V((p.x * .25 + x * 2.5 + (Math.random() - .5) * 3) * pow, Math.random() * 3 * pow, (Math.random() * 2.5 + .6) * pow), w: V(Math.random() - .5, (Math.random() - .5) * .5, Math.random() - .5).multiplyScalar(P.inst ? 4 : 1.6), t: 0 }; }); P.t = 0; }
  }
  reset() { for (const [k, ps] of Object.entries(this.parts)) for (const P of ps) { P.deb = null; P.mesh.visible = !k.startsWith('board'); if (P.inst) { P.base.forEach((b, i) => P.mesh.setMatrixAt(i, b)); P.mesh.instanceMatrix.needsUpdate = true; } else P.base[0].decompose(P.mesh.position, P.mesh.quaternion, P.mesh.scale); } this.plq.visible = true; }
  finale() { for (const T of TEAMS) { this.collapse('ramp' + T.id); this.collapse('outer' + T.id, { x: T.side }); this.collapse('bridge' + T.id, { x: T.side }); for (const P of this.parts['board' + T.id]) P.mesh.visible = true; } }
  loseHalf(team) { const x = TEAMS[team].side; for (const k of ['core', 'inner', 'outer', 'bridge', 'board', 'ramp']) this.collapse(k + team, { x, pow: 1.25 }); }

  update(dt, sim) {
    const M = new THREE.Matrix4(), e = new THREE.Euler(), dq = new THREE.Quaternion();
    for (const ps of Object.values(this.parts)) for (const P of ps) { if (!P.deb || P.t > 7) continue; P.t += dt;
      P.deb.forEach((d, i) => { if ((d.d -= dt) > 0) return; d.v.y -= 13 * dt; d.p.addScaledVector(d.v, dt); if (d.p.y < .15 && d.v.y < 0) { d.p.y = .15; d.v.multiplyScalar(.35); d.v.y *= -.5; d.w.multiplyScalar(.4); } d.q.multiply(dq.setFromEuler(e.set(d.w.x * dt, d.w.y * dt, d.w.z * dt))); if (P.inst) P.mesh.setMatrixAt(i, M.compose(d.p, d.q, d.s)); else { P.mesh.position.copy(d.p); P.mesh.quaternion.copy(d.q); } });
      if (P.inst) P.mesh.instanceMatrix.needsUpdate = true; if (P.t > 5.5) P.mesh.visible = P.inst && !!P.keep; }
    for (const T of TEAMS) { const F = this.fences[T.id], on = sim.teams[T.id].fence > 0; F.h = lerp(F.h, on ? 1 : 0, 1 - Math.exp(-dt * 10)); F.G.visible = F.h > .03; if (!F.G.visible) continue; const rx = sim.rx - .12, rz = sim.rz - .12; F.G.position.y = TOPY - 1.7 * (1 - F.h); F.posts.forEach(([c, p]) => c.position.set(p.x * rx, p.y, p.z * rz)); F.M.forEach(([x, y, z, k], i) => F.im.setMatrixAt(i, mat([x * rx, y, z * rz], [k ? Math.PI / 2 : 0, Math.PI / 4, 0], [1.3, 1.3, 1.3]))); F.im.instanceMatrix.needsUpdate = true; }
  }
}

// 狮子球（绣球）
export class Ball {
  constructor(scene, U) {
    this.g = new THREE.Group(); scene.add(this.g); this.pos = V(0, TOPY + 2.4, 0);
    const map = tex(canvas(1024, 512, (c, w, h) => {
      c.fillStyle = '#c40d12'; c.fillRect(0, 0, w, h);
      for (let r = 0; r < 4; r++) for (let i = 0; i < 8; i++) { const x = (i + (r % 2) * .5) * w / 8, y = (r + .5) * h / 4; for (const dx of [0, -w]) { c.save(); c.translate(x + dx, y); c.strokeStyle = '#ffc64a'; c.lineWidth = 7; c.beginPath(); c.arc(0, 0, 58, 0, TAU); c.stroke(); for (let k = 0; k < 8; k++) { c.rotate(TAU / 8); c.fillStyle = k % 2 ? '#ffc64a' : '#ff6a2a'; c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(24, -26, 0, -50); c.quadraticCurveTo(-24, -26, 0, 0); c.fill(); } c.fillStyle = '#fff0b8'; c.beginPath(); c.arc(0, 0, 10, 0, TAU); c.fill(); c.restore(); } }
    }));
    const ball = this.ball = new THREE.Mesh(new THREE.SphereGeometry(.56, 40, 28), new THREE.MeshStandardMaterial({ map, emissiveMap: map, emissive: '#ffffff', emissiveIntensity: .55, roughness: .35, metalness: .15 })); ball.castShadow = true; this.g.add(ball);
    const gold = new THREE.MeshStandardMaterial({ color: '#ffc14a', metalness: .9, roughness: .22, emissive: '#7a3c00', emissiveIntensity: .8 }); for (const r of [[0, 0, 0], [Math.PI / 2, 0, 0], [0, Math.PI / 2, 0]]) { const m = new THREE.Mesh(new THREE.TorusGeometry(.58, .035, 8, 48), gold); m.rotation.set(...r); ball.add(m); }
    const rib = new Builder(); for (let k = 0; k < 6; k++) { const g = new THREE.PlaneGeometry(.15, 1.25, 1, 12); g.translate(0, -.62, 0); rib.add(g, mat([Math.cos(k * TAU / 6) * .28, -.42, Math.sin(k * TAU / 6) * .28], [0, -k * TAU / 6 + Math.PI / 2, 0]), { color: k % 2 ? '#ff3020' : '#ffb52a' }); }
    const rm = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: .5, emissive: '#401000' }); rm.onBeforeCompile = s => { s.uniforms.uTime = U.uTime; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;').replace('#include <begin_vertex>', 'vec3 transformed=position; float k=max(0.,-position.y-.4); transformed.xz*=1.+k*.7; transformed.x+=sin(uTime*3.4+k*3.6+position.z*4.)*.24*k; transformed.z+=cos(uTime*2.9+k*3.+position.x*4.)*.24*k;'); }; this.g.add(new THREE.Mesh(rib.build(), rm));
    this.col = new THREE.Color('#ffb040'); const beam = new THREE.Mesh(new THREE.CylinderGeometry(.9, .5, 40, 24, 1, true), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uTime: U.uTime, uC: { value: this.col } }, vertexShader: 'varying vec2 u;varying vec3 n,v;void main(){u=uv;n=normalize(normalMatrix*normal);vec4 p=modelViewMatrix*vec4(position,1.);v=normalize(p.xyz);gl_Position=projectionMatrix*p;}', fragmentShader: 'varying vec2 u;varying vec3 n,v;uniform vec3 uC;uniform float uTime;void main(){float f=pow(abs(dot(n,v)),2.);float a=f*pow(1.-u.y,1.6)*(.75+.25*sin(u.y*40.-uTime*6.));gl_FragColor=vec4(uC*a*.5,1.);}' })); beam.position.y = 20; this.g.add(beam);
    this.light = new THREE.PointLight('#ff9a3c', 45, 14, 1.8); this.g.add(this.light); this.want = new THREE.Color();
  }
  update(sim, dt, time, lionR) {
    const c = sim.carrier, b = sim.ball, t = V(b.x, b.y + (b.state === 'free' ? Math.sin(time * 2) * .15 : 0), b.z); let k = 8;
    if (sim.duel) k = 10; else if (c && lionR.views.has(c.id)) { const v = lionR.views.get(c.id); t.set(0, sim.phase === 'win' ? 3.7 : 2.85, 1.1).applyQuaternion(v.quat || v.q).multiplyScalar(v.scale).add(v.world || v.pos); k = 16; } else if (b.state === 'loose') k = 30;
    this.pos.lerp(t, 1 - Math.exp(-dt * k)); this.g.position.copy(this.pos); this.ball.rotation.y += dt * (b.state === 'loose' ? 9 : c ? 3 : 1.1); this.ball.rotation.x = Math.sin(time) * .3;
    this.col.lerp(this.want.set(c ? TEAMS[c.team].ui : '#ffb040'), Math.min(1, dt * 4)); this.light.color.copy(this.col); this.light.intensity = 40 + Math.sin(time * 5) * 8;
  }
}
