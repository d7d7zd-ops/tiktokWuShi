// 木塔：数百根原木搭成的十二边形塔。木台按「层 × 扇区」分块，坍塌时该扇区木板散落。
import * as THREE from 'three';
import { TOP, SECTORS, TIER_H, BALL_Y, tierY, tierR, ledgeW } from '../config.js';
import { V, between, mat, canvas, tex, mulberry, TAU, lerp, Builder } from '../util.js';

export function woodTex() {
  const r = mulberry(3);
  const c = canvas(256, 512, (g, w, h) => {
    g.fillStyle = '#7d5c46'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 520; i++) { const x = r() * w, d = r(); g.strokeStyle = d < .5 ? `rgba(48,22,8,${.08 + r() * .22})` : `rgba(214,176,140,${.05 + r() * .16})`; g.lineWidth = .5 + r() * 2.4; g.beginPath(); g.moveTo(x, 0); g.bezierCurveTo(x + r() * 14 - 7, h * .3, x + r() * 14 - 7, h * .7, x, h); g.stroke(); }
    for (let i = 0; i < 9; i++) { const x = r() * w, y = r() * h; for (let k = 5; k > 0; k--) { g.strokeStyle = `rgba(40,18,6,${.5 - k * .06})`; g.lineWidth = 1.6; g.beginPath(); g.ellipse(x, y, k * 2.4, k * 4.6, 0, 0, TAU); g.stroke(); } }
  });
  return c;
}

export class Tower {
  constructor(scene, U) {
    this.scene = scene; this.group = new THREE.Group(); scene.add(this.group); this.U = U;
    const R = mulberry(11), wc = woodTex();
    const wood = new THREE.MeshStandardMaterial({ map: tex(wc, { repeat: true }), bumpMap: tex(wc, { srgb: false, repeat: true }), bumpScale: 2.2, roughness: .78 });
    this.wood = wood;
    const poles = [], ropes = [], pole = (a, b, r, tint = 1) => poles.push([between(a, b, r), tint * (.8 + R() * .4)]);
    const P = (a, r, y) => V(Math.cos(a) * r, y, Math.sin(a) * r), step = TAU / SECTORS;
    const inner = t => tierR(t) - ledgeW * .5 - .1, outer = t => tierR(t) + ledgeW * .5;
    const joint = (p, ax, r = .2) => ropes.push(mat([p.x, p.y, p.z], [Math.PI / 2 + (R() - .5) * .4, 0, ax], [r / .2, r / .2, 1.5]));
    for (let t = 0; t < TOP; t++) for (let i = 0; i < SECTORS; i++) {
      const a = i * step, b = a + step, y0 = tierY(t), y1 = tierY(t + 1), j = () => (R() - .5) * .16;
      const r0 = t === 0 ? inner(1) + .8 : inner(t), r1 = inner(t + 1), rr = .19 - t * .007;
      pole(P(a, r0, y0 - .2), P(a + j() * .1, r1 - .1, t === TOP - 1 ? y1 - .2 : y1 + .55 + R() * .5), rr); // 立柱，顶端出头
      pole(P(a - .04, r1, y1 - .14), P(b + .04, r1, y1 - .14), .13);              // 内圈横梁
      if (t + 1 < TOP) pole(P(a - .03, outer(t + 1) - .12, y1 - .16), P(b + .03, outer(t + 1) - .12, y1 - .16), .12);
      if (t + 1 < TOP) { pole(P(a, r1 - 1.3, y1 - .3), P(a + j() * .2, outer(t + 1) + .35 + R() * .7, y1 - .3), .1, .9); joint(P(a, outer(t + 1) - .12, y1 - .2), 0, .22); }
      joint(P(a, r1, y1 - .14), 0, .28); joint(P(a, lerp(r0, r1, .5), lerp(y0, y1, .5)), 0, .24);
      pole(P(a, lerp(r0, r1, .5), lerp(y0, y1, .5)), P(b, lerp(r0, r1, .5), lerp(y0, y1, .5)), .09);  // 中段横杆：脚蹬
      pole(P(a, lerp(r0, r1, .25), lerp(y0, y1, .25)), P(b, lerp(r0, r1, .25), lerp(y0, y1, .25)), .07, .85);
      if ((i + t) % 2) pole(P(a, r0, y0 + .1), P(b, r1, y1 - .3), .085, .85); else pole(P(b, r0, y0 + .1), P(a, r1, y1 - .3), .085, .85); // 斜撑
      if (t + 1 < TOP) pole(P(a + step * .5, inner(t + 1), y1 - .9), P(a + step * .5, outer(t + 1) - .1, y1 - .2), .075, .8);
      if (i % 3 === t % 3) pole(P(a, r1 * .98, y1 - .3), P(a + Math.PI * .96, r1 * .98, y1 - .3), .12, .55); // 塔心对穿
      if (R() < .22) pole(P(a + R() * .2, r0 - 1.2, y0 + 1 + R()), P(a + R() * .3, r0 + 1.5 + R() * 1.2, y0 + 1.6 + R() * 1.4), .07);      // 乱杆
    }
    for (let i = 0; i < 4; i++) pole(V(Math.cos(i * TAU / 4) * .9, 0, Math.sin(i * TAU / 4) * .9), V(Math.cos(i * TAU / 4) * .5, tierY(TOP), Math.sin(i * TAU / 4) * .5), .22, .6);
    // 地面斜撑
    for (let i = 0; i < SECTORS; i++) { const a = (i + .5) * step; pole(P(a, 11.3, -.2), P(a, inner(1) + .2, 2.6), .14, .9); }
    this.poles = this.inst(new THREE.CylinderGeometry(1, 1.06, 1, 9, 1), wood, poles, true);
    this.poles.geometry.attributes.uv.array.forEach((v, i, a) => { if (i % 2) a[i] = v * 1.4; });
    const rope = this.inst(new THREE.TorusGeometry(.2, .045, 5, 10), new THREE.MeshStandardMaterial({ color: '#c9a469', roughness: 1 }), ropes.map(m => [m, 1])); rope.castShadow = false;

    // 木台：每扇区 8 块辐射木板
    this.PL = 8; const planks = []; this.plankBase = [];
    for (let t = 1; t < TOP; t++) for (let s = 0; s < SECTORS; s++) for (let k = 0; k < this.PL; k++) {
      const a = (s + (k + .5) / this.PL) * step, r = tierR(t), w = r * step / this.PL;
      planks.push([new THREE.Matrix4().compose(P(a, r + (R() - .5) * .14, tierY(t) - .05 + R() * .025), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, -a, (R() - .5) * .02)), V(ledgeW + (R() - .5) * .3, .09, w * .95)), .75 + R() * .5]);
    }
    this.planks = this.inst(new THREE.BoxGeometry(1, 1, 1), wood, planks, true); this.plankM = planks.map(p => p[0]);
    this.hidden = new Map(); this.debris = [];
    this.buildTop(P, R); this.buildCloth(P, R);
  }

  inst(geo, material, arr, shadow) {
    const m = new THREE.InstancedMesh(geo, material, arr.length), c = new THREE.Color();
    arr.forEach(([mm, t], i) => { m.setMatrixAt(i, mm); m.setColorAt(i, typeof t === 'number' ? c.setRGB(t, t * .97, t * .92) : c.set(t)); });
    m.castShadow = !!shadow; m.receiveShadow = true; m.frustumCulled = false; this.group.add(m); return m;
  }

  buildTop(P, R) {
    const y = tierY(TOP), r = 4.75, g = this.group;
    const top = new THREE.Mesh(new THREE.CylinderGeometry(r, r - .15, .28, 48), [new THREE.MeshStandardMaterial({ color: '#a01b14', roughness: .5 }), new THREE.MeshStandardMaterial({ map: tex(canvas(1024, 1024, (c, w) => {
      const o = w / 2; c.fillStyle = '#7c1410'; c.fillRect(0, 0, w, w); c.translate(o, o);
      const ring = (q, lw, col) => { c.strokeStyle = col; c.lineWidth = lw; c.beginPath(); c.arc(0, 0, q, 0, TAU); c.stroke(); };
      ring(494, 26, '#f1b544'); ring(462, 8, '#f1b544'); ring(330, 10, '#f1b544'); ring(150, 14, '#f1b544');
      for (let i = 0; i < 24; i++) { c.save(); c.rotate(i / 24 * TAU); c.strokeStyle = '#f1b544'; c.lineWidth = 9; c.beginPath(); c.moveTo(352, -34); c.lineTo(440, -34); c.lineTo(440, 34); c.lineTo(376, 34); c.lineTo(376, -8); c.lineTo(412, -8); c.lineTo(412, 10); c.stroke(); c.restore(); }
      for (let i = 0; i < 12; i++) { c.save(); c.rotate(i / 12 * TAU); c.fillStyle = i % 2 ? '#e2a032' : '#c8361e'; c.beginPath(); c.moveTo(165, 0); c.quadraticCurveTo(235, -62, 312, 0); c.quadraticCurveTo(235, 62, 165, 0); c.fill(); c.restore(); }
      c.fillStyle = '#e2a032'; c.beginPath(); c.arc(0, 0, 118, 0, TAU); c.fill();
    })), roughness: .62 }), new THREE.MeshStandardMaterial({ color: '#3a1a0c' })]);
    top.position.y = y - .14; top.receiveShadow = top.castShadow = true; g.add(top);
    const gold = new THREE.MeshStandardMaterial({ color: '#ffb840', metalness: .85, roughness: .28, emissive: '#5a2c00', emissiveIntensity: .5 });
    const rim = new THREE.Mesh(new THREE.TorusGeometry(r, .1, 10, 72), gold); rim.rotation.x = Math.PI / 2; rim.position.y = y; g.add(rim);
    // 夺球者站的莲花台
    const B = new Builder(); for (let k = 0; k < 2; k++) for (let i = 0; i < 12; i++) { const a = (i + k * .5) / 12 * TAU; B.add(new THREE.SphereGeometry(1, 12, 8), mat([Math.cos(a) * (1.05 - k * .15), y + .3 + k * .34, Math.sin(a) * (1.05 - k * .15)], [0, -a, .75], [.12, .42, .3]), { color: k ? '#ffcf6a' : '#e0301c' }); }
    B.add(new THREE.CylinderGeometry(1.05, .8, .9, 24), mat([0, y + .5, 0]), { color: '#b3221a' }); B.add(new THREE.CylinderGeometry(1.12, 1.12, .12, 24), mat([0, y + 1.0, 0]), { color: '#ffc044' });
    const lotus = new THREE.Mesh(B.build(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .4, metalness: .25 })); lotus.castShadow = lotus.receiveShadow = true; g.add(lotus);
  }

  buildCloth(P, R) {
    // 每层檐下的垂幔、彩旗绳与灯笼
    const U = this.U, B = new Builder();
    for (let t = 1; t <= TOP; t++) for (let i = 0; i < SECTORS; i++) {
      const a0 = i / SECTORS * TAU, r = t === TOP ? 4.72 : tierR(t) + ledgeW * .5 + .02, y = tierY(t) - (t === TOP ? .1 : .08), n = 10;
      const g = new THREE.PlaneGeometry(1, 1, n, 3), p = g.attributes.position, uv = g.attributes.uv;
      for (let j = 0; j <= 3; j++) for (let k = 0; k <= n; k++) { const u = k / n, a = a0 + u * TAU / SECTORS, h = (.28 + .42 * Math.sin(u * Math.PI)) * (t === TOP ? 1.5 : 1), q = j / 3, id = j * (n + 1) + k; const rr = r + Math.sin(u * 28) * .035 * q; p.setXYZ(id, Math.cos(a) * rr, y - h * q, Math.sin(a) * rr); uv.setXY(id, u, q); }
      g.computeVertexNormals(); B.add(g, null, { color: (i + t) % 2 ? '#b3141a' : '#22406a' });
    }
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: .6 });
    m.onBeforeCompile = s => { s.uniforms.uTime = U.uTime; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;').replace('#include <begin_vertex>', 'vec3 transformed=position; transformed.xz+=normalize(position.xz)*sin(uTime*3.+position.x*2.+position.y*4.+position.z*2.)*.07*uv.y;').replace('#include <uv_vertex>', '#include <uv_vertex>\n vColor.rgb*= uv.y>.8? vec3(2.2,1.5,.5):vec3(1.);'); };
    this.group.add(new THREE.Mesh(B.build(), m));
  }

  hide(tier, sec, h) {
    const base = ((tier - 1) * SECTORS + sec) * this.PL, z = new THREE.Matrix4().makeScale(0, 0, 0), M = new THREE.Matrix4();
    for (let k = 0; k < this.PL; k++) {
      if (h) { const p = V(), q = new THREE.Quaternion(), s = V(); this.plankM[base + k].decompose(p, q, s); this.debris.push({ i: base + k, p, q, s, v: V(p.x, 0, p.z).normalize().multiplyScalar(1 + Math.random() * 4).add(V(0, Math.random() * 5, 0)), w: V(Math.random() - .5, Math.random() - .5, Math.random() - .5).multiplyScalar(9), t: 0 }); }
      else { this.debris = this.debris.filter(d => d.i !== base + k); this.grow = this.grow || []; this.grow.push({ i: base + k, t: -k * .05 }); }
    }
  }
  resetPlanks() { this.debris = []; this.grow = []; this.plankM.forEach((m, i) => this.planks.setMatrixAt(i, m)); this.planks.instanceMatrix.needsUpdate = true; }

  update(dt) {
    const M = new THREE.Matrix4(); let ch = false;
    for (const d of this.debris) { d.t += dt; if (d.t > 5) continue; d.v.y -= 14 * dt; d.p.addScaledVector(d.v, dt); if (d.p.y < .1) { d.p.y = .1; d.v.multiplyScalar(.3); d.v.y = Math.abs(d.v.y) * .5; d.w.multiplyScalar(.5); } d.q.multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(d.w.x * dt, d.w.y * dt, d.w.z * dt))); const s = d.t > 4 ? 5 - d.t : 1; this.planks.setMatrixAt(d.i, M.compose(d.p, d.q, d.s.clone().multiplyScalar(Math.max(0, s)))); ch = true; }
    for (const g of this.grow || []) { g.t += dt * 2; const s = Math.min(1, Math.max(0, g.t)); const p = V(), q = new THREE.Quaternion(), sc = V(); this.plankM[g.i].decompose(p, q, sc); this.planks.setMatrixAt(g.i, M.compose(p, q, sc.multiplyScalar(s))); ch = true; }
    if (this.grow) this.grow = this.grow.filter(g => g.t < 1);
    if (ch) this.planks.instanceMatrix.needsUpdate = true;
  }
}

// 狮子球（绣球）
export class Ball {
  constructor(scene, U) {
    this.g = new THREE.Group(); scene.add(this.g); this.pos = V(0, BALL_Y, 0); this.vel = V();
    const map = tex(canvas(1024, 512, (c, w, h) => {
      c.fillStyle = '#c40d12'; c.fillRect(0, 0, w, h);
      for (let r = 0; r < 4; r++) for (let i = 0; i < 8; i++) {
        const x = (i + (r % 2) * .5) * w / 8, y = (r + .5) * h / 4;
        for (const dx of [0, -w]) { c.save(); c.translate(x + dx, y); c.strokeStyle = '#ffc64a'; c.lineWidth = 7; c.beginPath(); c.arc(0, 0, 58, 0, TAU); c.stroke(); for (let k = 0; k < 8; k++) { c.rotate(TAU / 8); c.fillStyle = k % 2 ? '#ffc64a' : '#ff6a2a'; c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(24, -26, 0, -50); c.quadraticCurveTo(-24, -26, 0, 0); c.fill(); } c.fillStyle = '#fff0b8'; c.beginPath(); c.arc(0, 0, 10, 0, TAU); c.fill(); c.restore(); }
      }
    }));
    const ball = this.ball = new THREE.Mesh(new THREE.SphereGeometry(.62, 40, 28), new THREE.MeshStandardMaterial({ map, emissiveMap: map, emissive: '#ffffff', emissiveIntensity: .5, roughness: .35, metalness: .15 })); ball.castShadow = true; this.g.add(ball);
    const gold = new THREE.MeshStandardMaterial({ color: '#ffc14a', metalness: .9, roughness: .22, emissive: '#7a3c00', emissiveIntensity: .8 });
    for (const r of [[0, 0, 0], [Math.PI / 2, 0, 0], [0, Math.PI / 2, 0]]) { const m = new THREE.Mesh(new THREE.TorusGeometry(.64, .035, 8, 48), gold); m.rotation.set(...r); ball.add(m); }
    // 流苏与飘带
    const rib = new Builder(); for (let k = 0; k < 6; k++) { const g = new THREE.PlaneGeometry(.17, 1.7, 1, 14); g.translate(0, -.85, 0); rib.add(g, mat([Math.cos(k * TAU / 6) * .3, -.45, Math.sin(k * TAU / 6) * .3], [0, -k * TAU / 6 + Math.PI / 2, 0]), { color: k % 2 ? '#ff3020' : '#ffb52a' }); }
    const rm = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: .5, emissive: '#401000' });
    rm.onBeforeCompile = s => { s.uniforms.uTime = U.uTime; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;').replace('#include <begin_vertex>', 'vec3 transformed=position; float k=max(0.,-position.y-.45); transformed.xz*=1.+k*.7; transformed.x+=sin(uTime*3.4+k*3.6+position.z*4.)*.24*k; transformed.z+=cos(uTime*2.9+k*3.+position.x*4.)*.24*k;'); };
    this.g.add(this.rib = new THREE.Mesh(rib.build(), rm));
    // 光柱
    const beam = this.beam = new THREE.Mesh(new THREE.CylinderGeometry(.9, .55, 46, 24, 1, true), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uTime: U.uTime, uC: { value: new THREE.Color('#ffb040') } },
      vertexShader: 'varying vec2 u;varying vec3 n,v;void main(){u=uv;n=normalize(normalMatrix*normal);vec4 p=modelViewMatrix*vec4(position,1.);v=normalize(p.xyz);gl_Position=projectionMatrix*p;}',
      fragmentShader: 'varying vec2 u;varying vec3 n,v;uniform vec3 uC;uniform float uTime;void main(){float f=pow(abs(dot(n,v)),2.);float a=f*pow(1.-u.y,1.6)*(.75+.25*sin(u.y*40.-uTime*6.));gl_FragColor=vec4(uC*a*.55,1.);}' })); beam.position.y = 23; this.g.add(beam);
    this.light = new THREE.PointLight('#ff9a3c', 60, 18, 1.8); this.g.add(this.light);
    this.g.position.copy(this.pos);
  }
  update(sim, dt, time, lionR) {
    const c = sim.carrier, target = V(0, BALL_Y + Math.sin(time * 1.6) * .18, 0);
    if (c && lionR.views.has(c.id)) { const v = lionR.views.get(c.id); target.set(0, sim.phase === 'win' ? 3.7 : 2.95, 1.1).applyQuaternion(v.quat || v.q).multiplyScalar(v.scale).add(v.world || v.pos); }
    this.pos.lerp(target, 1 - Math.exp(-dt * (c ? 14 : 3)));
    this.g.position.copy(this.pos); this.ball.rotation.y += dt * (c ? 3 : 1.1); this.ball.rotation.x = Math.sin(time) * .3;
    this.light.intensity = 55 + Math.sin(time * 5) * 10;
  }
}
