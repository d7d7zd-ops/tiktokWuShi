// 南狮：全部狮子共用两份几何（近景精模 / 远景简模），GPU 实例化 + 顶点着色器骨骼。
// 颜色不进顶点，而是「色槽」查调色板纹理，所以换队伍 / 金狮附体只需改一个实例属性。
import * as THREE from 'three';
import { TEAMS } from '../config.js';
import { Builder, V, mat, canvas, tex, mulberry, TAU, lerp, clamp } from '../util.js';

// 色槽
const S = { MAIN: 0, SEC: 1, FUR: 2, GOLD: 3, DARK: 4, WHITE: 5, RED: 6, MOUTH: 7, EYE: 8, MIRROR: 9, BODY: 10, LEG: 11, SHOE: 12, POM: 13, BEARD: 14, FUR2: 15 };
// 部件
const P = { HEAD: 0, JAW: 1, BODY: 2, FL: 3, FR: 4, BL: 5, BR: 6, TAIL: 7, LID: 8, EAR: 9 };

const PALETTES = [
  //        MAIN      SEC       FUR       GOLD      DARK      WHITE     RED       MOUTH     EYE       MIRROR    BODY      LEG       SHOE      POM       BEARD     FUR2
  ['#d3140f', '#ffb01c', '#f3e2c8', '#ffb52e', '#140a0a', '#fff4e4', '#d0121a', '#5c0608', '#ffffff', '#e8f4ff', '#c9120e', '#d3180f', '#19110f', '#1ec9b0', '#1d1213', '#ff5a1f'],
  ['#ffab0a', '#d8191c', '#f6ecd0', '#ffd060', '#1a0f08', '#fff4e4', '#d9151c', '#5c0608', '#ffffff', '#e8f4ff', '#ffa20a', '#ffb31e', '#19110f', '#e01b50', '#fff6dc', '#ff7a12'],
  ['#15161d', '#f2f0ea', '#e6e8f0', '#ffd98a', '#050507', '#fff4e4', '#d9151c', '#6d0709', '#ffffff', '#e8f4ff', '#16171f', '#23242e', '#0c0c0f', '#ff2d2d', '#111218', '#8b93a8'],
  ['#05977c', '#ffe08a', '#e2f1e6', '#ffcf5c', '#06201b', '#fff4e4', '#e0261c', '#5c0608', '#ffffff', '#e8f4ff', '#048a74', '#06a085', '#101a18', '#ff5f8f', '#e6fff5', '#35e0b0'],
  ['#ffb300', '#e8301a', '#fff3c0', '#ffd24a', '#3a1c00', '#fff4e4', '#ff3a10', '#7a1004', '#ffffff', '#ffffff', '#ffb000', '#ffc02e', '#5a2c00', '#ff2a12', '#fff0b8', '#ffcc33'],
  ['#ffb300', '#1fae92', '#fff3c0', '#ffd24a', '#062a22', '#fff4e4', '#ff3a10', '#7a1004', '#ffffff', '#ffffff', '#ffb000', '#ffc02e', '#5a2c00', '#19d0a4', '#e8fff0', '#28d8ae'],
  ['#a8562c', '#e8481f', '#ffb39a', '#e09a50', '#2a0e06', '#fff4e4', '#d9151c', '#5c0608', '#ffffff', '#e8f4ff', '#a04c26', '#b3261a', '#19110f', '#ff4a36', '#3a1a10', '#ff5a3a'],
  ['#7c7a4a', '#1fb090', '#b4f0dc', '#c8b060', '#0c1a14', '#fff4e4', '#d9151c', '#5c0608', '#ffffff', '#e8f4ff', '#6f7a4c', '#0b8f78', '#101a18', '#2fe0b4', '#14302a', '#35e0b0'],
];
const METAL = { [S.GOLD]: 0.85, [S.MIRROR]: 1 };
const ROUGH = { [S.GOLD]: .28, [S.MIRROR]: .06, [S.EYE]: .08, [S.FUR]: .95, [S.FUR2]: .95, [S.BEARD]: .8, [S.LEG]: .95, [S.MAIN]: .38, [S.SEC]: .4, [S.BODY]: .55, [S.RED]: .35, [S.DARK]: .2, [S.POM]: .7, [S.MOUTH]: .5 };

function paletteTexture() {
  const W = 16, H = PALETTES.length * 2, d = new Float32Array(W * H * 4), c = new THREE.Color();
  PALETTES.forEach((pal, r) => pal.forEach((h, s) => {
    c.set(h); const o = (r * 2 * W + s) * 4; d.set([c.r, c.g, c.b, 1], o);
    const gold = r >= 4 && [S.MAIN, S.BODY, S.SEC].includes(s);
    d.set([gold ? (r > 5 ? .6 : .75) : METAL[s] || 0, gold ? .3 : ROUGH[s] ?? .7, 0, 0], ((r * 2 + 1) * W + s) * 4);
  }));
  const t = new THREE.DataTexture(d, W, H, THREE.RGBAFormat, THREE.FloatType); t.needsUpdate = true; return t;
}

// 狮头彩绘。R=副色 G=描金 B=墨线；u: 正面中线→耳后, v: 下→上
function headPaint() {
  return tex(canvas(1024, 1024, (g, W) => {
    g.fillStyle = '#000'; g.fillRect(0, 0, W, W); g.globalCompositeOperation = 'lighten'; g.lineCap = 'round'; g.lineJoin = 'round';
    const line = (pts, w, c) => { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); pts.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.stroke(); };
    const tri = (pts, w) => { line(pts, w * 1.75, '#0000ff'); line(pts, w * 1.35, '#00ff00'); line(pts, w * .85, '#ff0000'); };
    const spiral = (x, y, r, a0, dir, turns = 1.7) => { const p = []; for (let i = 0; i <= 60; i++) { const t = i / 60, a = a0 + dir * t * turns * TAU, q = r * (1 - t * .9); p.push([x + Math.cos(a) * q, y + Math.sin(a) * q]); } return p; };
    const flame = (x, y, a, L, w) => {
      for (const [c, k] of [['#0000ff', 1.25], ['#00ff00', 1.1], ['#ff0000', .82]]) {
        g.save(); g.translate(x, y); g.rotate(a); g.scale(k, k); g.fillStyle = c; g.beginPath(); g.moveTo(0, -w);
        g.bezierCurveTo(L * .4, -w * 1.5, L * .6, w * .2, L, -w * .6); g.bezierCurveTo(L * .7, w * .9, L * .35, w * 1.4, 0, w); g.closePath(); g.fill(); g.restore();
      }
    };
    // 额心与鼻梁
    for (let i = 0; i < 6; i++) flame(20, 130 + i * 62, .15 + i * .05, 150 - i * 8, 15);
    // 眉上火焰
    for (let i = 0; i < 6; i++) flame(210 + i * 62, 330 - i * 24, -1.0 + i * .16, 150, 20);
    // 颊、耳后卷云
    tri(spiral(560, 560, 105, 2.6, 1), 24); tri(spiral(780, 420, 95, 1.2, -1), 22); tri(spiral(760, 700, 100, 3.6, 1), 22); tri(spiral(330, 690, 80, 0, -1), 20);
    tri(spiral(600, 210, 80, 2, 1), 18); tri(spiral(860, 190, 70, 2, -1), 16);
    // 鳞点
    for (let k = 0; k < 4; k++) for (let i = 0; i < 16; i++) { const x = 60 + i * 60, y = 860 + k * 40 + Math.sin(i * .7) * 14; g.fillStyle = '#0000ff'; g.beginPath(); g.arc(x + (k % 2) * 30, y, 17, 0, TAU); g.fill(); g.fillStyle = k % 2 ? '#00ff00' : '#ff0000'; g.beginPath(); g.arc(x + (k % 2) * 30, y, 11, 0, TAU); g.fill(); }
  }), { srgb: false });
}
// 狮被鳞片（平铺）
function bodyPaint() {
  return tex(canvas(512, 512, (g, W) => {
    g.fillStyle = '#000'; g.fillRect(0, 0, W, W);
    const n = 4, s = W / n;
    for (let r = n * 2 + 1; r >= -1; r--) for (let c = -1; c <= n; c++) {
      const x = (c + (r & 1) * .5 + .5) * s, y = r * s * .5;
      for (const [R, col] of [[.56, '#0000d0'], [.51, '#00ff00'], [.44, '#200000'], [.27, '#ff0000'], [.13, '#00ff00']]) { g.fillStyle = col; g.beginPath(); g.arc(x, y, s * R, 0, TAU); g.fill(); }
    }
  }), { srgb: false, repeat: true });
}

function buildLion(hi) {
  const B = new Builder(), R = mulberry(7), seg = hi ? 28 : 12, D = hi ? 1 : .24;
  const put = (geo, m, slot, part, tip = 0) => B.add(geo, m, { info: [slot, part, tip, 0] });
  const sph = (p, s, slot, part, r = [0, 0, 0], q = seg) => put(new THREE.SphereGeometry(1, q, Math.ceil(q * .7)), mat(p, r, s), slot, part);
  // 一绺毛：三棱弯锥。法线朝外抹平，才有蓬松感
  const tuft = (p, d, len, w, slot, part, bend = V(0, -1, 0), k = .35) => {
    const b = B.count, dir = d.clone().normalize(), ref = Math.abs(dir.y) > .9 ? V(1, 0, 0) : V(0, 1, 0);
    const sx = V().crossVectors(dir, ref).normalize(), sy = V().crossVectors(sx, dir), rnd = R();
    const rows = hi ? [[0, 1], [.45, .85], [1, 0]] : [[0, 1.1], [1, 0]];
    rows.forEach(([t, ww]) => {
      const c = p.clone().addScaledVector(dir, len * t).addScaledVector(bend, len * k * t * t);
      for (let j = 0; j < 3; j++) {
        const a = j / 3 * TAU + rnd * 3, o = sx.clone().multiplyScalar(Math.cos(a)).addScaledVector(sy, Math.sin(a));
        B.p.push(c.x + o.x * w * ww, c.y + o.y * w * ww, c.z + o.z * w * ww);
        const n = o.multiplyScalar(.75).addScaledVector(dir, .7).normalize(); B.n.push(n.x, n.y, n.z);
        B.uv.push(j / 3, t); B.c.push(1, 1, 1); B.i4.push(slot, part, t * len, rnd);
      }
    });
    for (let r = 0; r < rows.length - 1; r++) for (let j = 0; j < 3; j++) { const a = b + r * 3 + j, c = b + r * 3 + (j + 1) % 3; B.ix.push(a, a + 3, c, c, a + 3, c + 3); }
  };
  const fur = (n, pt, dir, len, w, slot, part, jit = .35, bend, k) => {
    n = Math.max(4, Math.round(n * D)); const ws = hi ? 1 : 2.1;
    for (let i = 0; i < n; i++) { const t = (i + (R() - .5) * .8) / (n - 1 || 1); const p = pt(clamp(t)), d = dir(clamp(t), p); d.normalize().add(V((R() - .5) * jit, (R() - .5) * jit, (R() - .5) * jit)); tuft(p, d, len * (.75 + R() * .5), w * ws * (.8 + R() * .4), slot, part, bend, k); }
  };
  const pom = (c, r, slot, part, n = 60) => {
    sph(c, r * .8, slot, part, [0, 0, 0], hi ? 10 : 6);
    const N = Math.max(8, Math.round(n * D)); for (let i = 0; i < N; i++) { const y = 1 - 2 * (i + .5) / N, a = i * 2.39996, q = Math.sqrt(1 - y * y), d = V(Math.cos(a) * q, y, Math.sin(a) * q); tuft(V(...c).addScaledVector(d, r * .6), d, r * .8, r * (hi ? .2 : .42), slot, part, V(0, -1, 0), .15); }
  };

  // ------- 狮头 -------
  const sk = new THREE.SphereGeometry(1, hi ? 40 : 16, hi ? 28 : 11), sp = sk.attributes.position, su = sk.attributes.uv;
  for (let i = 0; i < sp.count; i++) {
    let x = sp.getX(i), y = sp.getY(i), z = sp.getZ(i);
    su.setXY(i, Math.abs(Math.atan2(x, z)) / Math.PI, y * .5 + .5);
    const brow = Math.exp(-((y - .15) ** 2) * 9) * Math.max(0, z) * .16;
    sp.setXYZ(i, x * (.66 + .07 * (1 - y * y)), y * (y > 0 ? .68 : .5), z * (.6 - .1 * Math.max(0, y)) + brow);
  }
  sk.computeVertexNormals();
  put(sk, mat([0, 1.5, 1.0]), S.MAIN, P.HEAD);
  sph([0, 1.27, 1.42], [.6, .19, .44], S.SEC, P.HEAD);                     // 上唇
  sph([0, 1.14, 1.36], [.53, .1, .4], S.MOUTH, P.HEAD);
  sph([0, .95, 1.34], [.5, .12, .42], S.MAIN, P.JAW);                      // 下颌
  sph([0, 1.0, 1.34], [.45, .1, .38], S.MOUTH, P.JAW);
  sph([0, 1.05, 1.44], [.2, .055, .36], S.RED, P.JAW, [.08, 0, 0]);         // 舌
  const lip = (a, r = .59, y = 1.2, zz = .44) => V(Math.sin(a) * r, y, 1.42 + Math.cos(a) * zz);
  if (hi) for (let i = -6; i <= 6; i++) { const p = lip(i * .2, .5, 1.12, .37); put(new THREE.ConeGeometry(.032, i % 4 ? .09 : .17, 6), mat([p.x, p.y - .03, p.z], [Math.PI, 0, 0]), S.WHITE, P.HEAD); }
  if (hi) for (let i = -5; i <= 5; i++) { const p = lip(i * .22, .42, 1.05, .3); put(new THREE.ConeGeometry(.028, .08, 6), mat([p.x, p.y + .03, p.z]), S.WHITE, P.JAW); }
  // 鼻
  sph([0, 1.47, 1.8], [.21, .115, .15], S.RED, P.HEAD); for (const s of [-1, 1]) { sph([s * .19, 1.425, 1.77], [.13, .095, .13], S.RED, P.HEAD); sph([s * .17, 1.4, 1.885], [.052, .036, .03], S.DARK, P.HEAD, [.3, 0, 0], 10); put(new THREE.TorusGeometry(.075, .018, 6, hi ? 18 : 8), mat([s * .17, 1.405, 1.88], [.15, s * .15, 0], [1, .75, 1]), S.GOLD, P.HEAD); }
  put(new THREE.TorusGeometry(.2, .03, 6, hi ? 24 : 10), mat([0, 1.55, 1.74], [-.9, 0, 0]), S.GOLD, P.HEAD);
  sph([0, 1.68, 1.62], [.13, .22, .12], S.SEC, P.HEAD, [-.35, 0, 0]);
  for (const s of [-1, 1]) {
    // 眼：金圈 + 红圈 + 大黑瞳
    const e = [s * .33, 1.66, 1.5], er = [-.05, s * .32, 0];
    sph(e, .185, S.EYE, P.HEAD, er);
    const f = V(0, 0, 1).applyEuler(new THREE.Euler(...er));
    const at = (k, x = 0, y = 0) => [e[0] + f.x * k + x, e[1] + f.y * k + y, e[2] + f.z * k];
    sph(at(.1), [.112, .118, .1], S.DARK, P.HEAD, er); sph(at(.18, .035, .045), [.03, .03, .025], S.EYE, P.HEAD, er, 8);
    put(new THREE.TorusGeometry(.195, .035, 8, hi ? 30 : 12), mat(at(.02), er), S.GOLD, P.HEAD);
    put(new THREE.TorusGeometry(.25, .04, 8, hi ? 30 : 12), mat(at(-.03), er), S.SEC, P.HEAD);
    put(new THREE.SphereGeometry(.2, hi ? 20 : 8, 8, 0, TAU, 0, 1.15), mat(e, [.55, s * .32, 0]), S.MAIN, P.LID); // 眼皮
    fur(26, t => { const a = lerp(-1.1, 1.1, t); return V(e[0] + Math.sin(a) * .2, e[1] + .1 + Math.cos(a) * .1, e[2] + .13); }, (t) => V((t - .5) * .8, .25, 1), .1, .013, S.FUR, P.LID, .2);
    // 眉
    for (let r = 0; r < 2; r++) fur(48, t => V(s * lerp(.08, .64, t), 1.86 + Math.sin(t * 2.6) * .13 + r * .06, 1.6 - t * t * .38 - r * .05), t => V(s * (t - .1) * 1.1, .8, .75), .24, .026, r ? S.FUR2 : S.FUR, P.HEAD, .4, V(0, -1, .2), .45);
    // 耳
    put(new THREE.SphereGeometry(1, hi ? 14 : 8, 8), mat([s * .72, 1.82, .92], [0, s * -.4, s * -.75], [.09, .25, .16]), S.SEC, P.EAR);
    fur(44, t => V(s * (.7 + Math.sin(t * TAU) * .07), 1.84 + Math.cos(t * TAU) * .22, .92 + Math.sin(t * TAU) * .14), (t, p) => V(s * 1.1, Math.cos(t * TAU) + .3, Math.sin(t * TAU)), .19, .024, S.FUR, P.EAR, .4);
    // 颊毛 / 绒球
    fur(60, t => V(s * (.62 + .05 * Math.sin(t * 3)), lerp(1.75, 1.05, t), 1.22 - .1 * t), t => V(s, -.2 - t * .4, .35), .3, .032, S.FUR, P.HEAD, .55);
    pom([s * .3, 2.3, 1.22], .095, S.POM, P.EAR); pom([s * .62, 2.1, 1.02], .08, S.POM, P.EAR); pom([s * .6, 1.24, 1.62], .1, S.POM, P.HEAD);
    if (hi) { put(new THREE.CylinderGeometry(.012, .012, .24, 5), mat([s * .28, 2.17, 1.2], [0, 0, s * -.15]), S.GOLD, P.EAR); put(new THREE.CylinderGeometry(.012, .012, .2, 5), mat([s * .59, 1.98, 1.02], [0, 0, s * -.2]), S.GOLD, P.EAR); }
  }
  // 额镜与角
  put(new THREE.CylinderGeometry(.12, .12, .03, hi ? 26 : 10), mat([0, 2.0, 1.56], [1.05, 0, 0]), S.MIRROR, P.HEAD);
  put(new THREE.TorusGeometry(.135, .035, 8, hi ? 26 : 10), mat([0, 2.0, 1.565], [-.52, 0, 0]), S.GOLD, P.HEAD);
  const horn = new THREE.CylinderGeometry(.02, .14, .5, hi ? 16 : 8, 6), hp = horn.attributes.position;
  for (let i = 0; i < hp.count; i++) { const t = hp.getY(i) / .5 + .5; hp.setZ(i, hp.getZ(i) - t * t * .16); } horn.computeVertexNormals();
  put(horn, mat([0, 2.36, 1.08]), S.GOLD, P.HEAD);
  fur(50, t => V(Math.sin(t * TAU) * .16, 2.14, 1.08 + Math.cos(t * TAU) * .16), t => V(Math.sin(t * TAU), .5, Math.cos(t * TAU)), .15, .024, S.FUR2, P.HEAD);
  // 唇毛、胡须
  fur(110, t => lip(lerp(-1.75, 1.75, t), .6, 1.23), t => { const a = lerp(-1.75, 1.75, t); return V(Math.sin(a), -.05, Math.cos(a)); }, .15, .026, S.FUR, P.HEAD, .4);
  fur(90, t => lip(lerp(-1.6, 1.6, t), .5, .96, .38), t => { const a = lerp(-1.6, 1.6, t); return V(Math.sin(a) * .8, -.45, Math.cos(a)); }, .16, .024, S.FUR, P.JAW, .3);
  for (let r = 0; r < 2; r++) fur(80, t => lip(lerp(-1.25, 1.25, t), .43 - r * .1, .89, .34 - r * .1), t => V((t - .5) * .7, -1, .35), .42 + r * .1, .03, S.BEARD, P.JAW, .25, V(0, -.3, -1), .25);
  // 后颈鬃毛
  for (let r = 0; r < 3; r++) fur(90, t => { const a = lerp(-2.3, 2.3, t); return V(Math.sin(a) * (.66 - r * .03), 1.5 + Math.cos(a) * (.6 - r * .02), .82 - r * .13); }, t => { const a = lerp(-2.3, 2.3, t); return V(Math.sin(a), Math.cos(a), -.55 - r * .2); }, .34, .042, r === 1 ? S.FUR2 : S.FUR, P.HEAD, .45);

  // ------- 狮被 -------
  const Z = s => lerp(.85, -1.62, s);
  const topY = s => 1.72 - .38 * Math.sin(Math.min(1, s * 2.1) * Math.PI / 2) + .16 * Math.exp(-((s - .78) ** 2) * 40) - .42 * Math.max(0, s - .82) / .18;
  const hw = s => .5 - .1 * Math.sin(s * Math.PI) + .06 * Math.exp(-((s - .78) ** 2) * 30) - .16 * Math.max(0, s - .85) / .15;
  const pow = (x, k) => Math.sign(x) * Math.abs(x) ** k;
  const cape = (s, a, off = 0) => { const bot = .66 + .07 * Math.abs(Math.sin(s * Math.PI * 7)); return V(pow(Math.sin(a), .75) * (hw(s) + off), bot + (topY(s) + off - bot) * Math.abs(Math.cos(a)) ** .7, Z(s)); };
  const nu = hi ? 28 : 10, nv = hi ? 48 : 14, cg = new THREE.PlaneGeometry(1, 1, nu, nv), cp = cg.attributes.position, cu = cg.attributes.uv;
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const s = j / nv, a = lerp(-Math.PI / 2, Math.PI / 2, i / nu), v = cape(s, a), k = j * (nu + 1) + i; cp.setXYZ(k, v.x, v.y, v.z); cu.setXY(k, i / nu * 2, s * 2.5); }
  cg.computeVertexNormals(); put(cg, null, S.BODY, P.BODY);
  { const n = cg.attributes.normal; if (n.getY(Math.floor(nv / 2) * (nu + 1) + (nu >> 1)) < 0) { const st = B.count - cp.count; for (let i = st; i < B.count; i++) for (let k = 0; k < 3; k++) B.n[i * 3 + k] *= -1; const I = B.ix; for (let i = I.length - cg.index.count; i < I.length; i += 3) [I[i + 1], I[i + 2]] = [I[i + 2], I[i + 1]]; } }
  [[.22, S.FUR], [.4, S.FUR2], [.58, S.FUR], [.76, S.FUR2], [.97, S.FUR]].forEach(([s, slot]) => fur(66, t => cape(s, lerp(-1.5, 1.5, t), .01), t => { const a = lerp(-1.5, 1.5, t); return V(Math.sin(a), Math.cos(a) + .1, -.7); }, .17, .034, slot, P.BODY, .4));
  for (const e of [-1, 1]) fur(90, t => cape(t, e * 1.55, .01), () => V(e * .45, -1, -.1), .17, .034, S.FUR, P.BODY, .35);
  fur(80, t => cape(lerp(.06, .97, t), 0, .0), () => V(0, 1, -.6), .2, .04, S.FUR2, P.BODY, .6);
  for (let i = 0; i < 5; i++) for (const e of [-1, 1]) if (hi) { const p = cape(.12 + i * .185, e * .95, .03); sph([p.x, p.y, p.z], .045, S.GOLD, P.BODY, [0, 0, 0], 10); }
  // 尾
  const tail = t => V(0, 1.12 + t * .75, -1.6 - Math.sin(t * 2.4) * .42);
  put(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([0, .3, .6, 1].map(tail)), hi ? 14 : 5, .075, hi ? 8 : 5), null, S.MAIN, P.TAIL);
  fur(110, tail, t => V(Math.sin(t * 60), Math.cos(t * 60) * .6 + .3, -.6), .24, .036, S.FUR, P.TAIL, .7); fur(26, t => tail(1), t => V(Math.sin(t * 50), 1, Math.cos(t * 50) - .4), .34, .04, S.FUR2, P.TAIL, .8);
  // 腿：两位舞狮人的毛裤
  for (const [part, x, z] of [[P.FL, .22, .62], [P.FR, -.22, .62], [P.BL, .2, -1.12], [P.BR, -.2, -1.12]]) {
    put(new THREE.CylinderGeometry(.19, .125, .5, hi ? 14 : 7, 2), mat([x, .73, z]), S.LEG, part); put(new THREE.CylinderGeometry(.13, .1, .4, hi ? 14 : 7, 2), mat([x, .29, z]), S.LEG, part);
    [.72, .52, .32, .15].forEach((y, i) => fur(24, t => V(x + Math.sin(t * TAU) * .13, y, z + Math.cos(t * TAU) * .13), t => V(Math.sin(t * TAU), -.7, Math.cos(t * TAU)), .15, .034, i % 2 ? S.FUR : S.LEG, part, .3));
    sph([x, .065, z + .06], [.085, .07, .17], S.SHOE, part, [0, 0, 0], hi ? 12 : 6); sph([x, .1, z + .2], .05, S.POM, part, [0, 0, 0], 6);
  }
  return B.build(true);
}

const DEFORM_PARS = /* glsl */`
attribute vec4 aInfo, iA, iB, iC;
uniform float uTime;
mat3 rX(float a){float c=cos(a),s=sin(a);return mat3(1.,0.,0.,0.,c,s,0.,-s,c);}
mat3 rY(float a){float c=cos(a),s=sin(a);return mat3(c,0.,-s,0.,1.,0.,s,0.,c);}
mat3 rZ(float a){float c=cos(a),s=sin(a);return mat3(c,s,0.,-s,c,0.,0.,0.,1.);}
void rot(inout vec3 p, inout vec3 n, vec3 o, mat3 m){p=m*(p-o)+o;n=m*n;}
// iA: 步态相位, 步幅, 张嘴, 低头  iB: 扭头, 歪头, 后腿直立, 收腿  iC: 皮肤, 受击闪, 发光, 随机
void lionDeform(inout vec3 p, inout vec3 n){
  float part=aInfo.y, ph=iA.x, g=iA.y, rear=iB.z, tuck=iB.w, sd=iC.w*6.28;
  // 毛随风动
  float tw=aInfo.z; vec3 q=p;
  p+=vec3(sin(uTime*3.1+q.y*5.+q.z*4.+sd),.3*sin(uTime*4.3+q.x*6.),cos(uTime*2.7+q.x*5.+sd))*tw*(.11+.14*g);
  if(part>2.5&&part<6.5){
    bool fr=part<4.5; float side=(part<3.5||(part>4.5&&part<5.5))?0.:3.1416;
    float a=ph+side+(fr?0.:1.1), z0=fr?.62:-1.12; vec3 hip=vec3(p.x*0.+(side<1.?.21:-.21),.95,z0), kn=vec3(hip.x,.48,z0);
    float tk=tuck+(fr?rear*.9:0.);
    float knee=max(0.,cos(a))*1.25*g+tk*1.7+.12, th=-sin(a)*.72*g-tk*1.25;
    float w=smoothstep(.56,.4,p.y); rot(p,n,kn,rX(knee*w)); rot(p,n,hip,rX(th));
  } else {
    float fb=sin(ph*2.)*.045*g, bb=sin(ph*2.+2.2)*.045*g, k=smoothstep(-1.4,.7,p.z);
    if(part==1.||part==0.||part==8.||part==9.){
      if(part==1.) rot(p,n,vec3(0.,1.1,.98),rX(iA.z*.62));
      if(part==8.){ float bl=step(.965,fract(uTime*.27+iC.w)); bl=max(bl,0.); rot(p,n,vec3(p.x,1.66,1.5),rX(bl*1.15-iA.z*.35)); }
      if(part==9.) rot(p,n,vec3(p.x*.8,1.8,1.),rX(sin(uTime*9.+sd)*.16*(.35+g)+sin(ph*2.)*.2*g));
      vec3 o=vec3(0.,1.35,.6);
      rot(p,n,o,rZ(iB.y)); rot(p,n,o,rX(iA.w+sin(ph*2.+.6)*.09*g)); rot(p,n,o,rY(iB.x));
      p.y+=fb*1.6;
    } else if(part==7.){ rot(p,n,vec3(0.,1.12,-1.55),rZ(sin(uTime*7.+sd)*.45)); p.y+=bb; }
    else { p.x+=sin(p.z*2.6+ph+uTime*1.3)*.05*(.3+g)*smoothstep(.9,.2,p.z); p.y+=mix(bb,fb,k)+sin(p.z*7.-ph*2.)*.02*g;
      float hem=smoothstep(1.1,.66,p.y); p.x+=sin(uTime*4.+p.z*6.+sd)*.035*hem*(.5+g); }
  }
  // 人立：前半身绕后胯抬起
  float w=smoothstep(-1.25,-.15,p.z); if(part>4.5&&part<6.5) w=0.; if(part>2.5&&part<4.5) w=1.;
  rot(p,n,vec3(0.,.95,-1.),rX(-rear*w));
}`;

export function makeLionMaterials(uniforms) {
  const pal = paletteTexture();
  const U = { uTime: uniforms.uTime, uPal: { value: pal }, uHead: { value: headPaint() }, uBody: { value: bodyPaint() }, uRim: { value: new THREE.Color('#ff9a4a') } };
  const m = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, envMapIntensity: .9 });
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${DEFORM_PARS}\nflat varying vec4 vI; flat varying vec4 vC; varying vec2 vU; varying float vTip;`)
      .replace('#include <beginnormal_vertex>', `vec3 lp=position; vec3 objectNormal=normal; lionDeform(lp,objectNormal); vI=aInfo; vC=iC; vU=uv; vTip=aInfo.z>0.||uv.y>1.?uv.y:0.;`)
      .replace('#include <begin_vertex>', 'vec3 transformed=lp;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      uniform sampler2D uPal,uHead,uBody; uniform vec3 uRim; uniform float uTime;
      flat varying vec4 vI; flat varying vec4 vC; varying vec2 vU; varying float vTip;
      float lM,lR; vec3 pc(int s,int k){return texelFetch(uPal,ivec2(s,k),0).rgb;}`)
      .replace('#include <color_fragment>', `
      { int sl=int(vI.x+.5), sk=int(vC.x+.5)*2; vec3 c=pc(sl,sk); vec4 mr=texelFetch(uPal,ivec2(sl,sk+1),0); lM=mr.r; lR=mr.g;
        if(sl==0||sl==10){
          vec3 t= sl==0&&vI.y<.5 ? texture2D(uHead,vec2(vU.x,vU.y)).rgb : sl==10 ? texture2D(uBody,vU*vec2(2.2,2.2)).rgb : vec3(0.);
          float ink=smoothstep(.3,.7,t.b), gd=smoothstep(.4,.7,t.g), sc=smoothstep(.4,.7,t.r);
          c=mix(c,pc(4,sk)*.9+c*.12,ink*.8); c=mix(c,pc(3,sk),gd); c=mix(c,pc(1,sk),sc); lM=mix(lM,.8,gd*(1.-sc)); lR=mix(lR,.3,gd);
        } else if(vI.w>0.||vTip>0.){ c*=mix(.34,1.18,smoothstep(0.,.75,vTip)); c*=.88+.24*vI.w; }
        diffuseColor.rgb=c; }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=lR;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor=lM;')
      .replace('#include <emissivemap_fragment>', `
        float fr=pow(1.-saturate(abs(dot(normal,normalize(vViewPosition)))),2.6);
        totalEmissiveRadiance+=diffuseColor.rgb*(.06+fr*.55)+uRim*fr*.12;
        totalEmissiveRadiance+=vec3(1.,.55,.12)*vC.z*(fr*2.2+.12+.12*sin(uTime*9.+vI.w*6.));
        totalEmissiveRadiance=mix(totalEmissiveRadiance,vec3(3.,2.6,2.),saturate(vC.y)*.8);`);
  };
  const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide });
  depth.onBeforeCompile = s => {
    s.uniforms.uTime = U.uTime;
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${DEFORM_PARS}`).replace('#include <begin_vertex>', 'vec3 transformed=position; vec3 nn=normal; lionDeform(transformed,nn);');
  };
  return { m, depth };
}

const MAX_HI = 14, MAX = 80;
export class LionRenderer {
  constructor(scene, uniforms, maxHi = MAX_HI) { this.maxHi = maxHi;
    const { m, depth } = makeLionMaterials(uniforms);
    this.sets = [[true, MAX_HI], [false, MAX]].map(([hi, n]) => {
      const geo = buildLion(hi), at = {};
      for (const k of ['iA', 'iB', 'iC']) { at[k] = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4).setUsage(THREE.DynamicDrawUsage); geo.setAttribute(k, at[k]); }
      const mesh = new THREE.InstancedMesh(geo, m, n); mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.customDepthMaterial = depth; mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false; mesh.count = 0; scene.add(mesh);
      return { mesh, at, n };
    });
    this.views = new Map(); this._m = new THREE.Matrix4();
  }

  view(l) {
    let v = this.views.get(l.id);
    if (!v) { v = { pos: V(l.x, l.y, l.z), q: new THREE.Quaternion(), ph: l.seed * 9, gait: 0, mouth: 0, pitch: 0, yaw: 0, roll: 0, rear: 0, tuck: 0, spin: 0, scale: 1, fresh: true }; this.views.set(l.id, v); }
    return v;
  }

  update(sim, dt, camPos, time, drum) {
    const f = V(), u = V(), r = V(), M = new THREE.Matrix4(), q = new THREE.Quaternion();
    for (const id of this.views.keys()) if (!sim.lions.has(id)) this.views.delete(id);
    const items = [];
    for (const l of sim.lions.values()) {
      const v = this.view(l), k = x => 1 - Math.exp(-dt * x), old = V().copy(v.pos);
      v.pos.set(l.x, l.y, l.z); const spd = dt > 0 ? old.distanceTo(v.pos) / dt : 0;
      f.set(...l.f); u.set(...l.u); r.crossVectors(u, f); if (r.lengthSq() < 1e-5) r.set(1, 0, 0); r.normalize(); u.crossVectors(f, r).normalize();
      M.makeBasis(r, u, f); q.setFromRotationMatrix(M); v.q.slerp(q, v.fresh ? 1 : k(l.state === 'bash' || l.sw > 0 ? 20 : 11)); v.fresh = false;
      let gait = 0, mouth = .12, pitch = 0, yaw = 0, roll = 0, rear = 0, tuck = 0, rate = 0, lift = 0, spin = 0;
      const p = l.t / l.T, n = (s, o = 0) => Math.sin(time * s + l.seed * 40 + o);
      switch (l.state) {
        case 'idle': { gait = .35; rate = 5; yaw = n(1.7) * .45; pitch = n(2.6) * .22; roll = n(1.3) * .3; mouth = .2 + .5 * Math.max(0, n(6)) * Math.max(0, n(.9)); const h = (l.seed * 7 + time * .16) % 1; if (h > .86) { rear = Math.sin((h - .86) / .14 * Math.PI) * .85; mouth = 1; } break; }
        case 'hop': rear = Math.sin(p * Math.PI) * .7; lift = Math.abs(Math.sin(p * TAU)) * .5; mouth = 1; break;
        case 'run': gait = 1; rate = 15; pitch = -.1; mouth = .5; break;
        case 'climb': if (l.s < 0) { gait = l.moving ? 1 : .3; rate = 14; mouth = .4; break; }      // 徒手攀架：四足交替蹬抓，仰头向上，撕扯时扭身扑咬
          gait = l.moving ? 1 : .35; rate = l.moving ? 13 : 5; pitch = -.62 + n(7) * .14; yaw = n(3.1) * .3; roll = n(7) * .1; mouth = .3 + .3 * Math.max(0, n(2.3)); tuck = .12 + .12 * Math.max(0, n(7));
          if (l.foe) { mouth = l.sw > 0 ? 1 : .65; pitch = l.sw > .2 ? -.2 : l.sw > 0 ? -.75 : -.5 + n(8) * .14; roll = n(6) * .2; yaw = Math.sign(l.cx - l.foe.cx) * (l.sw > .2 ? -.25 : .5); } break;
        case 'tumble': gait = 1; rate = 26; mouth = 1; pitch = -.7; yaw = n(13) * .5; roll = n(9) * .4; tuck = .1; break;
        case 'stage': case 'carry': gait = clamp(.35 + spd / 2.5); rate = 7 + spd * 3; pitch = l.eng ? .3 + n(9) * .08 : n(3) * .12; yaw = l.eng ? n(7) * .22 : n(2) * .3; roll = l.eng ? n(5) * .16 : 0; mouth = l.eng ? .8 : .35; tuck = l.eng ? .12 : 0; if (l.state === 'carry') { rear = .25 + .12 * n(2.4); pitch = -.05; mouth = .3; } break;
        case 'brace': gait = .3; rate = 9; rear = .25 + .3 * Math.max(0, n(5)); mouth = .5 + .5 * n(8); break;
        case 'bash': if (p < .45) { tuck = .5; pitch = .45; } else { tuck = .2; pitch = -.4; mouth = 1; rear = .45 * (1 - p); } break;
        case 'stagger': pitch = -.5 * Math.sin(p * Math.PI); roll = Math.sin(p * 20) * .3 * (1 - p); rear = .4 * Math.sin(p * Math.PI); mouth = .9; gait = .8; rate = -12; break;
        case 'hang': gait = .9; rate = 17; tuck = .25; pitch = -.45 + n(9) * .2; yaw = n(11) * .35; roll = n(7) * .25; mouth = .9; break;
        case 'ladder': rear = l.top ? .5 : 0; tuck = p < .45 ? .4 : l.top ? .1 : .3; mouth = l.top ? 1 : .4; break;
        case 'fly': case 'kick': tuck = Math.sin(clamp(p) * Math.PI) * .7; mouth = 1; pitch = -.25; rear = l.falling ? .5 : l.last ? -.25 : 0; break;
        case 'duel': gait = .8; rate = 13; pitch = .5 + n(14) * .08; yaw = n(9) * .16; roll = n(6) * .2; mouth = .7; tuck = .15; break;
        case 'fall': tuck = .5 + .3 * n(14); mouth = 1; yaw = n(11) * .5; spin = l.spin; break;
        case 'down': roll = n(5) * .4; pitch = .5; tuck = .9 * (1 - clamp((p - .6) / .4)); lift = -.35 * tuck; mouth = .7; break;
        case 'win': rear = .5 + .4 * n(3.2); mouth = .6 + .4 * n(9); pitch = .2; lift = l === sim.carrier ? 0 : Math.max(0, n(6)) * .4; break;
        case 'sad': pitch = .6; tuck = .35; lift = -.12; mouth = 0; break;
      }
      if (l.drunk > 0) { roll += n(5) * .3; yaw += n(4) * .3; }
      const s = k(l.state === 'bash' || l.sw > 0 ? 26 : 12);
      v.gait += (gait - v.gait) * s; v.mouth += (mouth - v.mouth) * k(18); v.pitch += (pitch - v.pitch) * s; v.yaw += (yaw - v.yaw) * s; v.roll += (roll - v.roll) * s; v.rear += (rear - v.rear) * s; v.tuck += (tuck - v.tuck) * s; v.lift = lerp(v.lift || 0, lift, s);
      v.ph += rate * dt; v.spin = l.state === 'fall' ? p * TAU * Math.round(spin) : 0;
      v.scale += (sim.size(l) - v.scale) * k(5);
      const Q = v.q.clone(); const pos = v.pos.clone(); pos.y += v.lift;
      if (v.spin) { const ax = V(1, 0, 0); const sq = new THREE.Quaternion().setFromAxisAngle(ax, -v.spin); const c = V(0, 1, 0).applyQuaternion(Q); Q.multiply(sq); const c2 = V(0, 1, 0).applyQuaternion(Q); pos.add(c).sub(c2); }
      // 几何重心在 z≈-0.2，整体居中
      const sc = v.scale * 1.0; v.world = pos; v.quat = Q;
      const glow = l.king > 0 ? .8 : l.golden > 0 ? .55 : l.drunk > 0 ? .4 : sim.teams[l.team].drumOn > 0 ? .3 : l.guard > 0 ? .25 : 0;
      items.push({ l, v, d: camPos.distanceTo(pos) / v.scale - (pos.y > 13 ? 12 : 0), m: new THREE.Matrix4().compose(pos, Q, V(sc, sc, sc)), a: [v.ph, v.gait, v.mouth, v.pitch], b: [v.yaw, v.roll, v.rear, v.tuck], c: [l.golden > 0 || l.king > 0 ? 4 + l.team : l.kind === 'bronze' ? 6 + l.team : TEAMS[l.team].skin, l.flash, glow, l.seed] });
    }
    items.sort((a, b) => a.d - b.d);
    const cnt = [0, 0];
    items.forEach((it, i) => {
      const s = i < this.maxHi && it.d < 60 ? 0 : 1, S0 = this.sets[s], j = cnt[s]; if (j >= S0.n) return; cnt[s]++;
      S0.mesh.setMatrixAt(j, it.m); S0.at.iA.set(it.a, j * 4); S0.at.iB.set(it.b, j * 4); S0.at.iC.set(it.c, j * 4);
    });
    this.sets.forEach((s, i) => { s.mesh.count = cnt[i]; s.mesh.visible = cnt[i] > 0; s.mesh.instanceMatrix.needsUpdate = true; for (const k in s.at) s.at[k].needsUpdate = true; });
  }
}
export { MAX_HI };
