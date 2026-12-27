import * as THREE from 'three';
export const TAU = Math.PI * 2;
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };
export function mulberry(s) { return () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export function mat(p, r = [0, 0, 0], s = [1, 1, 1]) {
  if (typeof s === 'number') s = [s, s, s];
  return new THREE.Matrix4().compose(V(...p), new THREE.Quaternion().setFromEuler(new THREE.Euler(...r)), V(...s));
}
const Y = V(0, 1, 0);
// 单位圆柱（高 1，中心在原点）对齐到 a→b
export function between(a, b, r, r2 = r) {
  const d = b.clone().sub(a), L = d.length();
  return new THREE.Matrix4().compose(a.clone().add(b).multiplyScalar(.5), new THREE.Quaternion().setFromUnitVectors(Y, d.divideScalar(L)), V(r, L, r2));
}
export function canvas(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h); return c;
}
export function tex(c, { srgb = true, repeat = false, aniso = 8 } = {}) {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = aniso; return t;
}

// 合并几何：顶点色 + 可选 info(vec4)
export class Builder {
  constructor() { this.p = []; this.n = []; this.uv = []; this.c = []; this.i4 = []; this.ix = []; }
  get count() { return this.p.length / 3; }
  add(geo, m, { color = 0xffffff, info = [0, 0, 0, 0], uvS = [1, 1], shade } = {}) {
    const g = geo, base = this.count, P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv;
    const v = V(), nm = new THREE.Matrix3().getNormalMatrix(m || new THREE.Matrix4()), c = new THREE.Color(color);
    for (let i = 0; i < P.count; i++) {
      v.fromBufferAttribute(P, i); if (m) v.applyMatrix4(m); this.p.push(v.x, v.y, v.z);
      const s = shade ? shade(v) : 1;
      v.fromBufferAttribute(N, i).applyMatrix3(nm).normalize(); this.n.push(v.x, v.y, v.z);
      this.uv.push(U ? U.getX(i) * uvS[0] : 0, U ? U.getY(i) * uvS[1] : 0);
      this.c.push(c.r * s, c.g * s, c.b * s);
      this.i4.push(...info);
    }
    const flip = m && m.determinant() < 0;
    const I = g.index ? g.index.array : [...Array(P.count).keys()];
    for (let i = 0; i < I.length; i += 3) flip ? this.ix.push(base + I[i], base + I[i + 2], base + I[i + 1]) : this.ix.push(base + I[i], base + I[i + 1], base + I[i + 2]);
    return this;
  }
  build(info = false) {
    const g = new THREE.BufferGeometry(), F = (a, n) => new THREE.Float32BufferAttribute(a, n);
    g.setAttribute('position', F(this.p, 3)); g.setAttribute('normal', F(this.n, 3)); g.setAttribute('uv', F(this.uv, 2));
    if (info) g.setAttribute('aInfo', F(this.i4, 4)); else g.setAttribute('color', F(this.c, 3));
    g.setIndex(this.ix); return g;
  }
}
