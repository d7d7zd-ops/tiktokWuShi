// 大场景：黄昏的岭南擂台 —— 城楼、殿阁、牌坊、看台、战鼓、灯海、远山、孔明灯。
import * as THREE from 'three';
import { TEAMS } from '../config.js';
import { Builder, V, mat, between, canvas, tex, mulberry, TAU, lerp, clamp } from '../util.js';

export const SUN = V(0, .26, -1).normalize();           // 落日正对镜头，垂在顶台之后
const KEY = V(-.42, .72, .74).normalize();
const QT = [TEAMS[1], TEAMS[0], TEAMS[0], TEAMS[1]];    // 四个看台象限归属：x<0 赤，x>0 青
export const FOG = new THREE.Color('#7d3f38');

const NOISE = /* glsl */`float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float a=.5,s=0.;for(int i=0;i<5;i++){s+=a*vn(p);p=p*2.03+17.;a*=.5;}return s;}`;

export function makeSky(U) {
  return new THREE.Mesh(new THREE.SphereGeometry(400, 48, 32), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { uTime: U.uTime, uSun: { value: SUN } },
    vertexShader: 'varying vec3 d;void main(){d=position;vec4 p=projectionMatrix*mat4(mat3(modelViewMatrix))*vec4(position,1.);gl_Position=p.xyww;}',
    fragmentShader: `varying vec3 d;uniform vec3 uSun;uniform float uTime;${NOISE}
    void main(){ vec3 v=normalize(d); float y=v.y, s=max(0.,dot(v,uSun));
      vec3 top=vec3(.018,.045,.13), mid=vec3(.16,.10,.26), low=vec3(.62,.17,.08);
      float side=.5+.5*dot(normalize(v.xz),normalize(uSun.xz));
      low=mix(vec3(.30,.11,.20),low,pow(side,1.5));
      vec3 c=mix(low,mid,smoothstep(-.02,.30,y)); c=mix(c,top,smoothstep(.2,.75,y));
      c+=vec3(1.,.36,.08)*pow(s,7.)*.32;
      // 巨大落日
      float disc=smoothstep(.9835,.9845,s); c=mix(c,mix(vec3(1.05,.085,.03),vec3(1.35,.34,.06),smoothstep(-.03,.3,y)),disc);
      // 祥云
      vec2 q=vec2(atan(v.z,v.x)*3.2,y*11.); q.x+=uTime*.006; float w=fbm(q+fbm(q*1.6)*1.4); float sm=smoothstep(2.,3.1416,atan(v.z,v.x)); if(sm>0.){vec2 q2=q-vec2(20.106,0.);w=mix(w,fbm(q2+fbm(q2*1.6)*1.4),sm);}
      float cl=smoothstep(.5,.66,w)*smoothstep(-.02,.1,y)*smoothstep(.62,.2,y);
      vec3 cc=mix(vec3(.20,.09,.19),vec3(2.1,.72,.26),pow(side,2.)*smoothstep(.74,.52,w)); c=mix(c,cc,cl*.8);
      // 星
      vec2 g=vec2(atan(v.z,v.x)*70.,y*90.); float st=step(.985,h21(floor(g)))*smoothstep(.35,.0,length(fract(g)-.5)); c+=st*smoothstep(.3,.7,y)*(.6+.4*sin(uTime*2.+h21(floor(g))*90.));
      gl_FragColor=vec4(c,1.);}` }));
}

// 歇山大屋顶：曲线屋面 + 起翘飞檐
function roof(B, w, d, h, m, tile, gold = '#c98a2e') {
  const L = Math.max(.2, w - d * .85), sides = [[-w, -d, w, -d], [w, -d, w, d], [w, d, -w, d], [-w, d, -w, -d]].map(a => a.map(x => x));
  const rd = (x) => x > 0 ? L : -L, nu = 14, nv = 7;
  const at = (s, u, v) => { const [x0, z0, x1, z1] = sides[s], ex = lerp(x0, x1, u), ez = lerp(z0, z1, u); const long = s % 2 === 0; const rx = long ? lerp(rd(x0), rd(x1), u) : rd(x0); const lift = Math.abs(2 * u - 1) ** 5 * (1 - v) ** 2 * h * .34; return V(lerp(ex, rx, v), h * v ** 1.5 + lift, lerp(ez, 0, v)); };
  for (let s = 0; s < 4; s++) {
    const g = new THREE.PlaneGeometry(1, 1, nu, nv), p = g.attributes.position, uv = g.attributes.uv, len = s % 2 ? d * 2 : w * 2;
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const q = at(s, i / nu, j / nv), k = j * (nu + 1) + i; p.setXYZ(k, q.x, q.y, q.z); uv.setXY(k, i / nu * len * 1.6, j / nv * h); }
    g.computeVertexNormals(); if (g.attributes.normal.getY(20) < 0) { const I = g.index.array; for (let i = 0; i < I.length; i += 3) [I[i + 1], I[i + 2]] = [I[i + 2], I[i + 1]]; g.computeVertexNormals(); }
    tile.add(g, m, { color: '#ffffff' });
    const e = g => B.add(g, m, { color: gold });
    e(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([...Array(9)].map((_, i) => at(s, i / 8, 0))), 16, h * .035, 5));
    e(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([...Array(6)].map((_, i) => at(s, 0, i / 5).add(V(0, .05, 0)))), 8, h * .05, 5));
  }
  const cyl = new THREE.CylinderGeometry(1, 1, 1, 6); B.add(cyl, m.clone().multiply(between(V(-L - .2, h, 0), V(L + .2, h, 0), h * .07)), { color: gold });
  for (const s of [-1, 1]) B.add(new THREE.ConeGeometry(h * .1, h * .5, 6), m.clone().multiply(mat([s * L, h * 1.2, 0], [0, 0, s * .5])), { color: gold });
}

function hall(ctx, { x, z, ry, w, d, floors = 1, h = 4, base = 1.4, stone = 0 }) {
  const { B, tile, glow } = ctx, M = mat([x, 0, z], [0, ry, 0]), box = (p, s, color, r) => B.add(new THREE.BoxGeometry(1, 1, 1), M.clone().multiply(mat(p, r, s)), { color });
  let y = 0;
  if (stone) { // 城墙基座 + 门洞
    const g = new THREE.CylinderGeometry(1, 1.07, 1, 4, 1); g.rotateY(Math.PI / 4); const n = g.toNonIndexed(); n.computeVertexNormals();
    B.add(n, M.clone().multiply(mat([0, stone / 2, 0], [0, 0, 0], [(w + 3) * 1.4142, stone, (d + 2) * 1.4142])), { color: '#6b5a52' });
    for (const s of [-1, 0, 1]) { const ww = s ? 1.6 : 2.6; glow.add(new THREE.PlaneGeometry(1, 1), M.clone().multiply(mat([s * w * .55, ww * .8, d + 3.05], [0, 0, 0], [ww * 2, ww * 1.6, 1])), { color: '#5e2208' }); glow.add(new THREE.CircleGeometry(ww, 20, 0, Math.PI), M.clone().multiply(mat([s * w * .55, ww * 1.58, d + 3.0])), { color: '#5e2208' }); }
    for (let i = 0; i < 22; i++) for (const s of [-1, 1]) box([lerp(-w - 2.6, w + 2.6, i / 21), stone + .45, s * (d + 1.7)], [.42, .9, .5], '#6b5a52');
    y = stone;
  } else { box([0, base / 2, 0], [w * 2 + 3, base, d * 2 + 3], '#8d7f74'); box([0, base * .25, d + 2.4], [w * .8, base * .5, 2], '#8d7f74'); y = base; }
  for (let f = 0; f < floors; f++) {
    const k = 1 - f * .2, W = w * k, D = d * k, H = h * (1 - f * .12), nc = Math.max(4, Math.round(W * .9));
    box([0, y + H / 2, 0], [W * 1.72, H, D * 1.6], '#4a1712');
    for (let i = 0; i <= nc; i++) for (const s of [-1, 1]) B.add(new THREE.CylinderGeometry(.2, .23, H, 8), M.clone().multiply(mat([lerp(-W, W, i / nc), y + H / 2, s * D])), { color: '#a32018' });
    for (const s of [-1, 1]) { box([0, y + H - .3, s * D], [W * 2 + .3, .5, .32], '#1f5f6b'); box([0, y + H - .62, s * D], [W * 2 + .3, .12, .36], '#d99a35');
      for (let i = 0; i < nc; i++) { glow.add(new THREE.PlaneGeometry(1, 1), M.clone().multiply(mat([lerp(-W, W, (i + .5) / nc), y + H * .45, s * (D * .8 + .06)], [0, s < 0 ? Math.PI : 0, 0], [W * 2 / nc * .74, H * .66, 1])), { color: '#ffffff' }); }
      box([0, y + .5, s * (D + .1)], [W * 2, .1, .1], '#a32018'); }
    y += H;
    roof(B, W + 1.7, D + 1.7, (f === floors - 1 ? 3.3 : 1.9) * (d / 5) ** .4, M.clone().multiply(mat([0, y - .15, 0])), tile);
    y += f === floors - 1 ? 0 : 1.25;
  }
}

export class Environment {
  constructor(scene, U, quality) {
    this.U = U; const R = mulberry(5), g = this.group = new THREE.Group(); scene.add(g); this.scene = scene;
    g.add(this.sky = makeSky(U)); scene.fog = new THREE.FogExp2(FOG, .0085);
    this.ground(g); this.buildings(g, R); this.stands(g, R, quality); this.drums(g); this.lanterns(g, R); this.mountains(g); this.lights(scene, quality);
  }

  lights(scene, q) {
    scene.add(new THREE.HemisphereLight('#8f9cf0', '#6a3a2c', 1.35));
    const s = this.sun = new THREE.DirectionalLight('#ffd2a6', 3.3); s.position.copy(KEY).multiplyScalar(80).add(V(0, 9, 0)); s.target.position.set(0, 9, 0); s.castShadow = true;
    s.shadow.mapSize.setScalar(q.shadow); Object.assign(s.shadow.camera, { left: -22, right: 22, top: 20, bottom: -20, near: 20, far: 130 }); s.shadow.bias = -.0006; s.shadow.normalBias = .05; scene.add(s, s.target); const back = new THREE.DirectionalLight('#ff8a3c', 1.7); back.position.copy(SUN).multiplyScalar(60); scene.add(back);
    this.cam = new THREE.DirectionalLight('#ffe2c4', 1.1); scene.add(this.cam, this.cam.target);        // 跟随镜头的面光
    for (let i = 0; i < 4; i++) { const a = (i + .5) * TAU / 4, l = new THREE.PointLight('#ff7a28', 190, 34, 1.7); l.position.set(Math.cos(a) * 21, 3.6, Math.sin(a) * 21); scene.add(l); (this.fires ||= []).push(l); }
  }

  ground(g) {
    const r = mulberry(9), S = 2048, cc = [], bc = [];
    const c = canvas(S, S, (c, w) => {
      c.fillStyle = '#55463f'; c.fillRect(0, 0, w, w); const n = 32, s = w / n;
      for (let y = 0; y < n; y++) for (let x = -1; x < n; x++) { const v = 62 + r() * 34, off = (y % 2) * s; c.fillStyle = `rgb(${v * 1.2 | 0},${v | 0},${v * .93 | 0})`; c.fillRect(x * s * 2 % (w * 2) + off + 2, y * s + 2, s * 2 - 4, s - 4); }
      for (let i = 0; i < 4200; i++) { c.fillStyle = `rgba(${r() < .5 ? '15,8,8' : '210,170,140'},${r() * .12})`; c.beginPath(); c.arc(r() * w, r() * w, r() * 7, 0, TAU); c.fill(); }
    });
    const stone = tex(c, { repeat: true }), bump = tex(c, { repeat: true, srgb: false }); stone.repeat.set(12, 12); bump.repeat.set(12, 12);
    const m = new THREE.Mesh(new THREE.CircleGeometry(170, 64), new THREE.MeshStandardMaterial({ map: stone, bumpMap: bump, bumpScale: 3, roughnessMap: bump, roughness: 1.15, metalness: .05 })); m.rotation.x = -Math.PI / 2; m.receiveShadow = true; g.add(m);
    // 擂台石雕圆盘
    const med = tex(canvas(2048, 2048, (c, w) => {
      const o = w / 2; c.translate(o, o); c.fillStyle = '#6a2a20'; c.beginPath(); c.arc(0, 0, 1010, 0, TAU); c.fill();
      const ring = (q, lw, col) => { c.strokeStyle = col; c.lineWidth = lw; c.beginPath(); c.arc(0, 0, q, 0, TAU); c.stroke(); };
      ring(985, 26, '#caa05a'); ring(945, 8, '#caa05a'); ring(800, 10, '#caa05a'); ring(770, 4, '#caa05a');
      for (let i = 0; i < 40; i++) { c.save(); c.rotate(i / 40 * TAU); c.strokeStyle = '#caa05a'; c.lineWidth = 11; c.beginPath(); c.moveTo(822, -52); c.lineTo(922, -52); c.lineTo(922, 52); c.lineTo(850, 52); c.lineTo(850, -14); c.lineTo(890, -14); c.lineTo(890, 18); c.stroke(); c.restore(); }
      // 四队色扇区
      QT.forEach((t, i) => { c.fillStyle = t.lead; c.globalAlpha = .62; c.beginPath(); c.arc(0, 0, 760, i * TAU / 4 + .04, (i + 1) * TAU / 4 - .04); c.arc(0, 0, 470, (i + 1) * TAU / 4 - .06, i * TAU / 4 + .06, true); c.fill(); c.globalAlpha = 1; });
      for (let i = 0; i < 4; i++) { c.save(); c.rotate((i + .5) * TAU / 4); c.translate(615, 0); c.rotate(Math.PI / 2); c.fillStyle = 'rgba(255,226,170,.85)'; c.font = '190px "Ma Shan Zheng"'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.rotate(Math.PI); c.fillText(QT[i].glyph, 0, 0); c.restore(); }
      for (let k = 0; k < 420; k++) { c.fillStyle = `rgba(20,8,6,${r() * .22})`; c.beginPath(); c.arc((r() - .5) * w, (r() - .5) * w, r() * 26, 0, TAU); c.fill(); }
    }));
    const d = new THREE.Mesh(new THREE.CircleGeometry(25, 96), new THREE.MeshStandardMaterial({ map: med, roughness: .62, metalness: .1, transparent: true, polygonOffset: true, polygonOffsetFactor: -2 })); d.rotation.x = -Math.PI / 2; d.position.y = .02; d.receiveShadow = true; g.add(d);
  }

  buildings(g, R) {
    const ctx = { B: new Builder(), tile: new Builder(), glow: new Builder() };
    const ring = (a, r, o) => hall(ctx, { x: Math.cos(a) * r, z: Math.sin(a) * r, ry: -a - Math.PI / 2, ...o });
    const sunA = Math.atan2(SUN.z, SUN.x);
    ring(sunA + Math.PI, 74, { w: 19, d: 6.5, floors: 3, h: 5, stone: 10 });     // 主城楼（与落日相对）
    ring(sunA + .62, 82, { w: 13, d: 6, floors: 2, h: 5, base: 3 }); ring(sunA - .62, 82, { w: 13, d: 6, floors: 2, h: 5, base: 3 });
    for (const s of [-1, 1]) { ring(sunA + Math.PI + s * .62, 70, { w: 11, d: 5, floors: 2, h: 4.6, base: 2 }); ring(sunA + Math.PI + s * 1.12, 66, { w: 6, d: 5, floors: 4, h: 4.4, base: 2.4 }); ring(sunA + s * 1.18, 68, { w: 12, d: 5, floors: 1, h: 5, base: 2 }); ring(sunA + s * 1.6, 72, { w: 9, d: 5, floors: 3, h: 4.6, base: 2 }); ring(sunA + s * 2.1, 96, { w: 7, d: 6, floors: 5, h: 5, base: 3 }); ring(sunA + s * .3, 118, { w: 7, d: 6, floors: 6, h: 5, base: 3 }); }
    // 围墙
    for (let i = 0; i < 60; i++) { const a = i / 60 * TAU; ctx.B.add(new THREE.BoxGeometry(6.6, 5, 1), mat([Math.cos(a) * 60, 2.5, Math.sin(a) * 60], [0, -a - Math.PI / 2, 0]), { color: '#7c2a20' }); ctx.B.add(new THREE.CylinderGeometry(.1, 1.1, .9, 4), mat([Math.cos(a) * 60, 5.4, Math.sin(a) * 60], [0, -a - Math.PI / 4, 0], [1, 1, 1]), { color: '#2b2f33' }); ctx.B.add(new THREE.BoxGeometry(6.7, .5, 1.8), mat([Math.cos(a) * 60, 5.1, Math.sin(a) * 60], [0, -a - Math.PI / 2, 0]), { color: '#33383b' }); }
    const solid = new THREE.Mesh(ctx.B.build(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .75 })); g.add(solid);
    const tc = canvas(64, 128, (c, w, h) => { const gr = c.createLinearGradient(0, 0, w, 0); gr.addColorStop(0, '#20282b'); gr.addColorStop(.3, '#5f7d7c'); gr.addColorStop(.55, '#3b5254'); gr.addColorStop(1, '#141a1c'); c.fillStyle = gr; c.fillRect(0, 0, w, h); c.fillStyle = 'rgba(0,0,0,.4)'; for (let i = 0; i < 4; i++) c.fillRect(0, i * 32, w, 4); });
    g.add(new THREE.Mesh(ctx.tile.build(), new THREE.MeshStandardMaterial({ map: tex(tc, { repeat: true }), roughness: .42, metalness: .15, side: THREE.DoubleSide })));
    const lat = tex(canvas(128, 128, (c, w) => { c.fillStyle = '#ffab4a'; c.fillRect(0, 0, w, w); const gr = c.createRadialGradient(64, 70, 5, 64, 64, 90); gr.addColorStop(0, '#fff0b8'); gr.addColorStop(1, 'rgba(230,90,20,.75)'); c.fillStyle = gr; c.fillRect(0, 0, w, w); c.strokeStyle = '#3c120a'; c.lineWidth = 7; c.strokeRect(2, 2, 124, 124); c.lineWidth = 4; for (let i = 1; i < 4; i++) { c.beginPath(); c.moveTo(i * 32, 0); c.lineTo(i * 32, 90); c.moveTo(0, i * 30); c.lineTo(128, i * 30); c.stroke(); } c.fillStyle = '#3c120a'; c.fillRect(0, 92, 128, 36); }));
    g.add(new THREE.Mesh(ctx.glow.build(), new THREE.MeshBasicMaterial({ map: lat, vertexColors: true, color: new THREE.Color(1.5, 1.3, 1.1) })));
  }

  stands(g, R, q) {
    const B = new Builder(), pts = [];
    for (let i = 0; i < 4; i++) for (let r = 0; r < 6; r++) {
      const c = i * TAU / 4 + TAU / 8, span = .58, rad = 31 + r * 1.7, y = .8 + r * 1.05;
      const s = new THREE.CylinderGeometry(rad + .85, rad + .85, y, 20, 1, true, 0, span * 2), n = 18;
      for (let k = 0; k < n; k++) { const a = c - span + (k + .5) / n * span * 2; B.add(new THREE.BoxGeometry(rad * span * 2 / n + .15, y, 1.72), mat([Math.cos(a) * rad, y / 2, Math.sin(a) * rad], [0, -a - Math.PI / 2, 0]), { color: r % 2 ? '#5b2e1c' : '#6b3822' }); if (r === 0) B.add(new THREE.BoxGeometry(rad * span * 2 / n + .1, 1.3, .1), mat([Math.cos(a) * (rad - .95), .75, Math.sin(a) * (rad - .95)], [0, -a - Math.PI / 2, 0]), { color: k % 2 ? QT[i].lead : '#d99a35' }); }
      const m = Math.round(rad * span * 2 / .82 * q.crowd); for (let k = 0; k < m; k++) pts.push([c - span * .96 + (k + R() * .5) / m * span * 1.92, rad + (R() - .5) * .3, y, i]);
    }
    const mesh = new THREE.Mesh(B.build(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .85 })); mesh.receiveShadow = true; g.add(mesh);
    // 观众：地面散客
    for (let k = 0; k < 260 * q.crowd; k++) { const i = [0, 2, 3][k % 3], a = i * TAU / 4 + (R() - .5) * .42; pts.push([a, 30 + R() * 14, 0, i === 0 ? (R() < .5 ? 0 : 3) : i === 2 ? 1 + (R() * 2 | 0) : 2 + (R() * 2 | 0)]); }
    const P = new Builder(), I = (k) => ({ info: [k, 0, 0, 0] });
    P.add(new THREE.CylinderGeometry(.17, .3, .95, 7), mat([0, .5, 0]), I(0)); P.add(new THREE.SphereGeometry(.24, 7, 5), mat([0, 1.0, 0], [0, 0, 0], [1, .75, .7]), I(0));
    P.add(new THREE.SphereGeometry(.15, 8, 6), mat([0, 1.36, 0]), I(1)); P.add(new THREE.ConeGeometry(.3, .16, 9), mat([0, 1.52, 0]), I(2)); P.add(new THREE.SphereGeometry(.155, 7, 4), mat([0, 1.4, -.03]), I(3));
    for (const s of [-1, 1]) { P.add(new THREE.CylinderGeometry(.05, .07, .55, 5), mat([s * .27, 1.28, 0], [0, 0, s * -.25]), I(4)); P.add(new THREE.SphereGeometry(.06, 5, 4), mat([s * .34, 1.58, 0]), I(5)); }
    const n = pts.length, geo = P.build(true), cm = new THREE.InstancedMesh(geo, new THREE.MeshLambertMaterial(), n), col = new Float32Array(n * 4), M = new THREE.Matrix4(), c = new THREE.Color(), pal = ['#2d4a6b', '#40523c', '#7a5a3c', '#8a8378', '#4b3350', '#1f2a36', '#a08a60'];
    pts.forEach(([a, r, y, t], i) => { const s = .92 + R() * .22; cm.setMatrixAt(i, M.compose(V(Math.cos(a) * r, y, Math.sin(a) * r), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, -a - Math.PI / 2 + (R() - .5) * .4, 0)), V(s, s, s))); c.set(R() < .6 ? QT[t].lead : pal[(R() * pal.length) | 0]).offsetHSL(0, 0, (R() - .5) * .08 + .03); col.set([c.r, c.g, c.b, t + R() * .98], i * 4); });
    geo.setAttribute('iCol', new THREE.InstancedBufferAttribute(col, 4)); const U = this.U; U.uCheer = { value: new THREE.Vector4(.2, .2, .2, .2) };
    cm.material.onBeforeCompile = s => { s.uniforms.uTime = U.uTime; s.uniforms.uCheer = U.uCheer; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aInfo,iCol;uniform float uTime;uniform vec4 uCheer;varying vec3 vCC;').replace('#include <begin_vertex>', `
      vec3 transformed=position; float sd=fract(iCol.w)*6.28, ch=uCheer[int(iCol.w)], k=aInfo.x; float hat=step(.5,fract(sd*3.7));
      if((k==2.&&hat<.5)||(k==3.&&hat>.5)) transformed*=0.; 
      float up=smoothstep(.0,1.,ch+.55*sin(uTime*(3.+sd*.3)+sd)-.25); if(k>3.5){ transformed.y=mix(transformed.y-.62*(transformed.y-1.05)*2.,transformed.y,up); }
      transformed.y+=abs(sin(uTime*(4.+fract(sd)*2.)+sd))*.34*ch; transformed.x+=sin(uTime*2.+sd)*.05*(1.+transformed.y);
      vCC=k<.5||k==4.?iCol.rgb:k==2.?vec3(.55,.38,.16):k==3.?vec3(.02):vec3(.62,.36,.22);`); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vCC;').replace('#include <color_fragment>', 'diffuseColor.rgb=vCC;'); };
    cm.frustumCulled = false; g.add(cm);
  }

  drums(g) {
    // 四队战鼓、鼓手、队旗
    const flagM = []; this.beat = { value: 0 };
    QT.forEach((t, i) => {
      for (const off of [-.36, .36]) {
        const a = i * TAU / 4 + TAU / 8 + off, r = 28.4, G = new THREE.Group(); G.position.set(Math.cos(a) * r, 0, Math.sin(a) * r); G.rotation.y = -a - Math.PI / 2; g.add(G);
        const B = new Builder(), prof = [[1.05, 0], [1.28, .35], [1.34, .75], [1.28, 1.15], [1.05, 1.5]].map(p => new THREE.Vector2(...p));
        const dm = mat([0, 1.0, .1], [-.42, 0, 0]); B.add(new THREE.LatheGeometry(prof, 32), dm, { color: '#b8160f' });
        for (const y of [.06, 1.44]) for (let k = 0; k < 26; k++) B.add(new THREE.SphereGeometry(.06, 6, 4), dm.clone().multiply(mat([Math.cos(k / 26 * TAU) * 1.12, y, Math.sin(k / 26 * TAU) * 1.12])), { color: '#ffc04a' });
        B.add(new THREE.CylinderGeometry(1.04, 1.04, .03, 32), dm.clone().multiply(mat([0, 1.5, 0])), { color: '#ead9b8' }); B.add(new THREE.TorusGeometry(.5, .05, 6, 32), dm.clone().multiply(mat([0, 1.52, 0], [Math.PI / 2, 0, 0])), { color: t.lead });
        for (const s of [-1, 1]) for (const z of [-.7, 1.3]) B.add(new THREE.CylinderGeometry(.1, .12, 2.2, 6), mat([s * 1.15, 1, z], [z > 0 ? .15 : -.15, 0, s * .16]), { color: '#4b2012' });
        B.add(new THREE.BoxGeometry(3, .3, 3), mat([0, .15, 0]), { color: '#5b2e1c' });
        const mesh = new THREE.Mesh(B.build(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .45 })); mesh.castShadow = true; G.add(mesh);
        // 鼓手
        const D = new Builder(), dz = -1.75; D.add(new THREE.CylinderGeometry(.7, .8, .5, 12), mat([0, .5, dz]), { color: '#5b2e1c' }); D.add(new THREE.CylinderGeometry(.26, .4, 1.5, 10), mat([0, 1.2, dz]), { color: t.lead }); D.add(new THREE.CylinderGeometry(.42, .42, .16, 10), mat([0, 1.3, dz]), { color: '#ffc04a' }); D.add(new THREE.SphereGeometry(.42, 12, 8), mat([0, 1.98, dz], [0, 0, 0], [1, .75, .75]), { color: t.lead }); D.add(new THREE.SphereGeometry(.24, 14, 10), mat([0, 2.55, dz]), { color: '#d59a72' }); D.add(new THREE.SphereGeometry(.25, 12, 8), mat([0, 2.62, dz - .03]), { color: '#100b0b' }); D.add(new THREE.TorusGeometry(.24, .04, 6, 18), mat([0, 2.62, dz], [Math.PI / 2, 0, 0]), { color: '#e02020' });
        const db = new THREE.Mesh(D.build(), mesh.material); db.position.y = .25; db.castShadow = true; G.add(db);
        const arms = [-1, 1].map(s => { const A = new Builder(); A.add(new THREE.CylinderGeometry(.09, .12, .75, 8), mat([0, .1, .33], [Math.PI / 2, 0, 0]), { color: '#d59a72' }); A.add(new THREE.CylinderGeometry(.035, .05, .9, 6), mat([0, .2, .95], [1.4, 0, 0]), { color: '#e9c48a' }); A.add(new THREE.SphereGeometry(.09, 8, 6), mat([0, .28, 1.38]), { color: '#e02020' }); const m = new THREE.Mesh(A.build(), mesh.material); m.position.set(s * .42, 2.3, dz); m.rotation.y = -s * .25; m.castShadow = true; G.add(m); return m; });
        (this.drummers ||= []).push({ arms, body: db, team: i, off: off > 0 ? 1 : 0, G });
      }
      for (const [off, r] of [[-.7, 29.5], [.7, 29.5], [-.13, 47], [.13, 47]]) { const a = i * TAU / 4 + TAU / 8 + off; if (Math.sin(a) > 0 && Math.abs(Math.cos(a) * r) < 14) continue; flagM.push([i, a, r]); } // 镜头前方留空
    });
    const fg = new THREE.PlaneGeometry(1.9, 5.6, 8, 18); fg.translate(1.05, 0, 0);
    const poleB = new Builder(), U = this.U;
    QT.forEach((t, i) => {
      const map = tex(canvas(256, 768, (c, w, h) => { c.fillStyle = t.lead; c.fillRect(0, 0, w, h); c.strokeStyle = '#ffc857'; c.lineWidth = 12; c.strokeRect(14, 14, w - 28, h - 28); c.lineWidth = 3; c.strokeRect(28, 28, w - 56, h - 56); c.fillStyle = '#ffe2a0'; c.font = '200px "Ma Shan Zheng"'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(t.glyph, w / 2, 190); c.fillText('狮', w / 2, 400); c.font = '90px "Ma Shan Zheng"'; c.fillText('夺魁', w / 2, 610); }));
      const list = flagM.filter(f => f[0] === i), im = new THREE.InstancedMesh(fg, new THREE.MeshStandardMaterial({ map, side: THREE.DoubleSide, roughness: .7, emissive: '#fff', emissiveMap: map, emissiveIntensity: .22 }), list.length);
      im.material.onBeforeCompile = s => { s.uniforms.uTime = U.uTime; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;').replace('#include <begin_vertex>', 'vec3 transformed=position; float w=(position.x-.1)*.42; transformed.z+=sin(uTime*3.+position.x*2.1-position.y*.7+instanceMatrix[3].x)*.42*w; transformed.y+=sin(uTime*2.+position.x)*.1*w;'); s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', 'vec2 fu=vMapUv; if(!gl_FrontFacing) fu.x=1.-fu.x; diffuseColor*=texture2D(map,fu);').replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance*=texture2D(emissiveMap,fu).rgb;'); };
      list.forEach(([, a, r], k) => { im.setMatrixAt(k, mat([Math.cos(a) * r, 6, Math.sin(a) * r], [0, -a - Math.PI / 2, 0])); poleB.add(new THREE.CylinderGeometry(.08, .12, 9.4, 8), mat([Math.cos(a) * r, 4.7, Math.sin(a) * r]), { color: '#5a2314' }); poleB.add(new THREE.ConeGeometry(.2, .9, 8), mat([Math.cos(a) * r, 9.8, Math.sin(a) * r]), { color: '#ffc04a' }); });
      im.frustumCulled = false; g.add(im);
    });
    // 火盆
    for (let i = 0; i < 4; i++) { const a = (i + .5) * TAU / 4; poleB.add(new THREE.CylinderGeometry(.75, .35, .6, 10), mat([Math.cos(a) * 21, 2.4, Math.sin(a) * 21]), { color: '#2a1a14' }); for (let k = 0; k < 3; k++) poleB.add(new THREE.CylinderGeometry(.07, .09, 2.6, 6), mat([Math.cos(a) * 21 + Math.cos(k * 2.1) * .45, 1.2, Math.sin(a) * 21 + Math.sin(k * 2.1) * .45], [Math.sin(k * 2.1) * .2, 0, -Math.cos(k * 2.1) * .2]), { color: '#2a1a14' }); }
    const pm = new THREE.Mesh(poleB.build(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .55 })); pm.castShadow = true; g.add(pm);
  }

  lanterns(g, R) {
    const at = [], lines = [];
    for (let i = 0; i < 16; i++) { // 塔身到看台外的灯绳
      const a = (i + .5) / 16 * TAU, A = V(Math.cos(a) * 55, 15, Math.sin(a) * 55), Bp = V(Math.cos(a) * 60, 19, Math.sin(a) * 60), a2 = (i + 1.5) / 16 * TAU, C = V(Math.cos(a2) * 55, 15, Math.sin(a2) * 55);
      for (const [p, q, n, sag] of [[A, C, 8, 2.4], [A, Bp, 6, 1.6]]) { const c = new THREE.QuadraticBezierCurve3(p, p.clone().add(q).multiplyScalar(.5).add(V(0, -sag * 2, 0)), q); const pts = c.getPoints(16); for (let k = 0; k < 16; k++) lines.push(pts[k], pts[k + 1]); for (let k = 0; k <= n; k++) at.push([c.getPoint(k / n), .9 + R() * .25, R() < .72 ? 0 : 1]); }
    }
    const L = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(lines), new THREE.LineBasicMaterial({ color: '#2a1410' })); g.add(L);
    const pb = new Builder(); for (let i = 0; i < 16; i++) { const a = (i + .5) / 16 * TAU; pb.add(new THREE.CylinderGeometry(.13, .2, 15, 7), mat([Math.cos(a) * 55, 7.5, Math.sin(a) * 55]), { color: '#6b1d14' }); } g.add(new THREE.Mesh(pb.build(), new THREE.MeshStandardMaterial({ vertexColors: true })));
    const B = new Builder(), I = k => ({ info: [k, 0, 0, 0] }); B.add(new THREE.SphereGeometry(.55, 14, 10), mat([0, -.75, 0], [0, 0, 0], [1, .8, 1]), I(0)); for (const y of [-.32, -1.18]) B.add(new THREE.CylinderGeometry(.24, .24, .12, 10), mat([0, y, 0]), I(1)); B.add(new THREE.CylinderGeometry(.07, .02, .7, 6), mat([0, -1.6, 0]), I(1));
    const geo = B.build(true), n = at.length, d = new Float32Array(n * 2), m = this.glowMat(); const im = new THREE.InstancedMesh(geo, m, n); at.forEach(([p, s, t], i) => { im.setMatrixAt(i, mat([p.x, p.y, p.z], [0, R() * 6, 0], s)); d.set([t, R()], i * 2); }); geo.setAttribute('iD', new THREE.InstancedBufferAttribute(d, 2)); im.frustumCulled = false; g.add(im);
    // 孔明灯
    const kb = new Builder(); kb.add(new THREE.CylinderGeometry(.62, .42, 1.3, 10, 1, true), mat([0, 0, 0]), I(2)); kb.add(new THREE.SphereGeometry(.62, 10, 5, 0, TAU, 0, Math.PI / 2), mat([0, .65, 0], [0, 0, 0], [1, .5, 1]), I(2));
    const kg = kb.build(true), N = 130, kd = new Float32Array(N * 2), km = new THREE.InstancedMesh(kg, this.glowMat(true), N); for (let i = 0; i < N; i++) { const a = R() * TAU, r = 64 + R() * 100; km.setMatrixAt(i, mat([Math.cos(a) * r, 8 + R() * 80, Math.sin(a) * r], [0, R() * 6, 0], 1 + R() * .9)); kd.set([2, R()], i * 2); } kg.setAttribute('iD', new THREE.InstancedBufferAttribute(kd, 2)); km.frustumCulled = false; g.add(km);
  }
  glowMat(rise = false) {
    return new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { uTime: this.U.uTime, uFog: { value: FOG } },
      vertexShader: `attribute vec4 aInfo;attribute vec2 iD;uniform float uTime;varying vec3 vN,vP;varying float vK,vT,vD,vS;void main(){vec3 p=position;vK=aInfo.x;vT=iD.x;vS=iD.y;vP=position;vec4 w=instanceMatrix*vec4(p,1.);float s=iD.y*6.28;
        ${rise ? 'float y0=instanceMatrix[3].y;w.y+=mod(y0-8.+uTime*(.5+iD.y*.6),80.)+8.-y0;w.x+=sin(uTime*.2+s)*3.;w.z+=cos(uTime*.17+s)*3.;' : 'w.x+=sin(uTime*1.4+s)*.12*(-p.y);w.z+=cos(uTime*1.1+s)*.1*(-p.y);'}
        vN=normalize(mat3(viewMatrix)*mat3(instanceMatrix)*normal);vec4 v=viewMatrix*w;vD=-v.z;gl_Position=projectionMatrix*v;}`,
      fragmentShader: `uniform float uTime;uniform vec3 uFog;varying vec3 vN,vP;varying float vK,vT,vD,vS;void main(){float f=abs(vN.z);float fl=.88+.12*sin(uTime*(5.+vS*4.)+vS*40.);vec3 c;
        if(vK>1.5) c=mix(vec3(2.6,.85,.22),vec3(4.2,2.,.6),smoothstep(.6,-.6,vP.y))*fl;
        else if(vK>.5) c=vec3(.9,.5,.12); else { vec3 a=vT<.5?vec3(2.1,.16,.07):vec3(2.6,1.15,.22); float rib=.82+.18*cos(atan(vP.z,vP.x)*16.); c=a*(.4+1.15*f*f)*rib*fl; }
        c=mix(c,uFog,1.-exp(-vD*vD*.000028)); gl_FragColor=vec4(c,1.);}` });
  }

  mountains(g) {
    for (const [r, h, col, s] of [[210, 34, '#5d2f3a', 1], [270, 58, '#6d3740', 5], [330, 88, '#86434a', 9]]) {
      const n = 220, p = [], ix = [], rnd = mulberry(s), ph = [...Array(7)].map(() => rnd() * 9);
      for (let i = 0; i <= n; i++) { const a = i / n * TAU; let y = 0; for (let k = 0; k < 7; k++) y += Math.abs(Math.sin(a * (3 + k * 4) / 2 * 2 + ph[k])) / (1 + k * .9); y = h * (.18 + y * .3); p.push(Math.cos(a) * r, -4, Math.sin(a) * r, Math.cos(a) * r, y, Math.sin(a) * r); if (i < n) ix.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); }
      const b = new THREE.BufferGeometry(); b.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); b.setIndex(ix); g.add(new THREE.Mesh(b, new THREE.MeshBasicMaterial({ color: col, side: THREE.DoubleSide, fog: false })));
    }
  }

  update(dt, time, cam, focus, sim, beat) {
    this.sky.position.copy(cam.position);
    this.fires.forEach((l, i) => l.intensity = 170 + Math.sin(time * 11 + i * 2) * 30 + Math.sin(time * 23 + i) * 18);
    this.cam.position.copy(cam.position).add(V(0, 5, 0)); this.cam.target.position.copy(focus);
    const ch = this.U.uCheer.value; for (let i = 0; i < 4; i++) { const id = QT[i].id, t = sim.teams[id]; const want = sim.phase === 'win' ? (sim.winner === id ? 1.2 : .15) : sim.phase === 'play' ? .35 + (t.drumOn > 0 || sim.duel ? .7 : 0) + (sim.carrier?.team === id ? .45 : 0) : .25; ch.setComponent(i, lerp(ch.getComponent(i), want, Math.min(1, dt * 2))); }
    for (const d of this.drummers) d.arms.forEach((a, k) => { const b = beat[(k + d.off) % 2]; a.rotation.x = lerp(-1.25, .1, b); }), d.body.position.y = .25 - Math.max(...beat) * .06;
  }
}
