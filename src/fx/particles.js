import * as THREE from 'three';
import { V, TAU } from '../util.js';
// 单个 Points 池。kind: 0 烟尘 1 火星 2 纸屑 3 光晕。预乘 alpha，一次绘制同时支持叠加与普通混合。
const N = 5000;
export class Particles {
  constructor(scene, U) {
    this.p = new Float32Array(N * 3); this.v = new Float32Array(N * 3); this.c = new Float32Array(N * 4); this.s = new Float32Array(N * 4); this.k = new Uint8Array(N);
    this.life = new Float32Array(N); this.max = new Float32Array(N).fill(1); this.size = new Float32Array(N); this.i = 0;
    const g = new THREE.BufferGeometry(), A = (a, n) => new THREE.BufferAttribute(a, n).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', A(this.p, 3)); g.setAttribute('aC', A(this.c, 4)); g.setAttribute('aS', A(this.s, 4)); this.g = g;
    this.m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { uH: { value: 1000 } },
      vertexShader: 'attribute vec4 aC,aS;uniform float uH;varying vec4 vC;varying vec4 vS;void main(){vC=aC;vS=aS;vec4 p=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*p;gl_PointSize=aS.x<=0.?0.:clamp(aS.x*uH*projectionMatrix[1][1]*.5/max(.1,-p.z),1.,420.);if(aS.x<=0.)gl_Position=vec4(9.,9.,9.,1.);}',
      fragmentShader: `varying vec4 vC;varying vec4 vS;void main(){vec2 q=gl_PointCoord-.5;float c=cos(vS.z),s=sin(vS.z);q=mat2(c,s,-s,c)*q;float r=length(q)*2.;float a;float add=0.;
        if(vS.y<.5){a=pow(max(0.,1.-r),1.4)*(.75+.25*sin(q.x*17.+vS.z*3.)*sin(q.y*15.));}
        else if(vS.y<1.5){a=pow(max(0.,1.-r),2.2)*1.6;add=1.;}
        else if(vS.y<2.5){vec2 z=abs(q)/vec2(.32,.2*abs(cos(vS.z*2.))+.04);a=step(max(z.x,z.y),1.);}
        else {a=pow(max(0.,1.-r),3.);add=1.;}
        a*=vC.a;if(a<.004)discard;gl_FragColor=vec4(vC.rgb*a,a*(1.-add));}` });
    const pts = new THREE.Points(g, this.m); pts.frustumCulled = false; pts.renderOrder = 5; scene.add(pts); this.col = new THREE.Color();
    this.meta = new Float32Array(N * 3); // gravity, drag, spin
  }
  emit(kind, p, v, col, size, life, { g = 0, drag = 1, alpha = 1, boost = 1 } = {}) {
    const i = this.i = (this.i + 1) % N, c = this.col.set(col);
    this.p.set([p.x, p.y, p.z], i * 3); this.v.set([v.x, v.y, v.z], i * 3); this.c.set([c.r * boost, c.g * boost, c.b * boost, alpha], i * 4); this.s.set([size, kind, Math.random() * 6, alpha], i * 4);
    this.k[i] = kind; this.life[i] = this.max[i] = life; this.size[i] = size; this.meta.set([g, drag, (Math.random() - .5) * 8], i * 3);
  }
  rnd(k = 1) { const a = Math.random() * TAU, z = Math.random() * 2 - 1, r = Math.sqrt(1 - z * z); return V(Math.cos(a) * r, z, Math.sin(a) * r).multiplyScalar(k); }
  dust(p, n = 14, pow = 3, size = 1.6) { for (let i = 0; i < n; i++) { const a = Math.random() * TAU, s = pow * (.4 + Math.random()); this.emit(0, p, V(Math.cos(a) * s, Math.random() * pow * .5, Math.sin(a) * s), '#b98a66', size * (.6 + Math.random()), .9 + Math.random() * .9, { drag: 3, alpha: .34 }); } }
  sparks(p, n = 20, pow = 9, col = '#ffb640', size = .22, life = .7) { for (let i = 0; i < n; i++) this.emit(1, p, this.rnd(pow * (.3 + Math.random())), col, size * (.6 + Math.random()), life * (.5 + Math.random()), { g: 9, drag: 1.4, boost: 5 }); }
  confetti(p, n = 30, pow = 7, cols = ['#e02018', '#ff4b2e', '#ffc23d']) { for (let i = 0; i < n; i++) this.emit(2, p, this.rnd(pow * (.3 + Math.random())).add(V(0, pow * .5, 0)), cols[i % cols.length], .22 + Math.random() * .16, 2 + Math.random() * 2.4, { g: 3.2, drag: 1.7 }); }
  flash(p, size, col = '#ffc070', life = .22) { this.emit(3, p, V(), col, size, life, { boost: 6 }); }
  cracker(p, n = 5) { for (let i = 0; i < n; i++) { const q = p.clone().add(this.rnd(2.2)); this.flash(q, 3.2, '#ffb050', .12 + Math.random() * .12); this.sparks(q, 10, 10); this.confetti(q, 14, 8); this.dust(q, 3, 1.6, 2.4); } }
  firework(p, col, n = 150) { this.flash(p, 26, col, .3); const s0 = 13 + Math.random() * 6, ring = Math.random() < .35; for (let i = 0; i < n; i++) { const d = this.rnd(1); if (ring) { d.y *= .12; d.normalize(); } this.emit(1, p, d.multiplyScalar(s0 * (ring ? 1 : .75 + Math.random() * .35)), Math.random() < .25 ? '#fff0c0' : col, .95, 1.5 + Math.random() * .9, { g: 3.6, drag: 1.25, boost: 6 }); } }
  update(dt, h) {
    this.m.uniforms.uH.value = h; const { p, v, c, s, life, max, meta, k } = this;
    for (let i = 0; i < N; i++) {
      if (life[i] <= 0) { if (s[i * 4]) s[i * 4] = 0; continue; }
      life[i] -= dt; const t = Math.max(0, life[i] / max[i]), d = Math.exp(-meta[i * 3 + 1] * dt), j = i * 3;
      v[j] *= d; v[j + 1] = (v[j + 1] - meta[j] * dt) * d; v[j + 2] *= d; p[j] += v[j] * dt; p[j + 1] += v[j + 1] * dt; p[j + 2] += v[j + 2] * dt;
      if (p[j + 1] < .05) { p[j + 1] = .05; v[j] *= .6; v[j + 2] *= .6; }
      s[i * 4 + 2] += meta[j + 2] * dt * (k[i] === 0 ? .06 : 1);
      s[i * 4] = this.size[i] * (k[i] === 0 ? 1 + (1 - t) * 1.8 : k[i] === 2 ? 1 : k[i] === 3 ? .6 + .4 * t : .35 + .65 * t);
      c[i * 4 + 3] = s[i * 4 + 3] * (k[i] === 2 ? Math.min(1, t * 4) : t);
    }
    for (const a of ['position', 'aC', 'aS']) this.g.attributes[a].needsUpdate = true;
  }
}
