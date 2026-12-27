// 后期：HDR 场景 → 多级泛光 → 景深 / 调色 / 暗角 / 颗粒 / 速度线 / 水墨冲击帧
import * as THREE from 'three';
const VS = 'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}';
export class Post {
  constructor(r, { bloomLevels = 5, samples = 4 } = {}) {
    this.r = r; this.samples = samples; this.L = bloomLevels; this.fs = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); this.fs.frustumCulled = false; this.sc = new THREE.Scene(); this.sc.add(this.fs); this.cam = new THREE.Camera();
    const M = (f, u) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: f, uniforms: u, depthTest: false, depthWrite: false });
    this.down = M(`varying vec2 u;uniform sampler2D t;uniform vec2 px;uniform float first;vec3 g(vec2 o){vec3 c=texture2D(t,u+o*px).rgb;c=min(c,vec3(14.));if(first>.5){float l=max(c.r,max(c.g,c.b));c*=smoothstep(.85,2.2,l);}return c;}
      void main(){vec3 c=g(vec2(0.))*.25;c+=(g(vec2(1.,1.))+g(vec2(-1.,1.))+g(vec2(1.,-1.))+g(vec2(-1.,-1.)))*.125;c+=(g(vec2(2.,0.))+g(vec2(-2.,0.))+g(vec2(0.,2.))+g(vec2(0.,-2.)))*.0625;gl_FragColor=vec4(c,1.);}`, { t: { value: null }, px: { value: new THREE.Vector2() }, first: { value: 0 } });
    this.up = M(`varying vec2 u;uniform sampler2D t,b;uniform vec2 px;vec3 g(float x,float y){return texture2D(t,u+vec2(x,y)*px).rgb;}
      void main(){vec3 c=g(0.,0.)*4.+(g(1.,0.)+g(-1.,0.)+g(0.,1.)+g(0.,-1.))*2.+g(1.,1.)+g(-1.,1.)+g(1.,-1.)+g(-1.,-1.);gl_FragColor=vec4(texture2D(b,u).rgb+c/16.*.95,1.);}`, { t: { value: null }, b: { value: null }, px: { value: new THREE.Vector2() } });
    this.fin = M(`varying vec2 u;uniform sampler2D t,b,d;uniform vec2 res;uniform float near,far,focus,dof,time,vig,ca,lines,ink,flash;uniform vec3 flashC;
      float h(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
      float lin(vec2 p){float z=texture2D(d,p).r*2.-1.;return 2.*near*far/(far+near-z*(far-near));}
      float coc(float z){float r=max(focus*.16,1.6);float f=max(0.,abs(z-focus)-r);return clamp(f/(z<focus?focus*.7:focus*1.6),0.,1.)*dof;}
      vec3 tone(vec3 x){x*=.8;vec3 a=x*(2.51*x+.03),c=x*(2.43*x+.59)+.14;return clamp(a/c,0.,1.);}
      void main(){vec2 q=u-.5;vec2 cu=q*(dot(q,q))*ca;vec3 c;c.r=texture2D(t,u+cu).r;c.g=texture2D(t,u).g;c.b=texture2D(t,u-cu).b;
        if(dof>.01){float z=lin(u),cc=coc(z);float R=res.y*.0125;vec3 s=c;float w=1.;float rot=h(u*res)*6.28;
          for(int i=0;i<28;i++){float fi=float(i)+.5;float rr=sqrt(fi/28.);float a=fi*2.39996+rot;vec2 o=vec2(cos(a),sin(a))*rr*R/res;float zz=lin(u+o);float k=coc(zz);float ww=zz<z-focus*.06?smoothstep(rr-.12,rr+.12,k):smoothstep(rr-.12,rr+.12,min(k,cc));vec3 g=min(texture2D(t,u+o).rgb,vec3(9.));ww*=1.+.35*max(0.,dot(g,vec3(.33))-1.);s+=g*ww;w+=ww;}c=s/w;}
        c+=texture2D(b,u).rgb*.115;
        // 分离调色：暗部偏靛、亮部偏金
        c=tone(c);float l=dot(c,vec3(.3,.59,.11));c=mix(vec3(l),c,1.1);c=mix(c,c*vec3(.86,.96,1.2)+vec3(.004,.008,.022),(1.-smoothstep(0.,.42,l))*.65);c=mix(c,c*vec3(1.05,1.,.92),smoothstep(.45,1.,l));
        float v=smoothstep(1.05,.25,length(q*vec2(.92,1.)));c*=mix(1.,v,vig);
        if(lines>.01){float a=atan(q.y*res.y,q.x*res.x);float n=h(vec2(floor(a*46.),floor(time*18.)));float r=length(q);float s=step(.62,n)*smoothstep(.26+.2*h(vec2(floor(a*46.),3.+floor(time*18.))),.62,r);c=mix(c,vec3(1.,.93,.8),s*lines*.7);}
        if(ink>.01){float ll=dot(c,vec3(.33));float e=ll+(h(floor(u*res/3.))-.5)*.08;vec3 k=mix(vec3(.035,.02,.025),vec3(.86,.06,.04),smoothstep(.17,.19,e));k=mix(k,vec3(1.,.95,.84),smoothstep(.46,.49,e));c=mix(c,k,ink);}
        c=mix(c,flashC,flash);c+=0.;
        gl_FragColor=vec4(pow(max(c,0.),vec3(1./2.2))+(h(u*res+fract(time)*91.)-.5)*.022,1.);}`, { t: { value: null }, b: { value: null }, d: { value: null }, res: { value: new THREE.Vector2() }, near: { value: .1 }, far: { value: 1 }, focus: { value: 10 }, dof: { value: 0 }, time: { value: 0 }, vig: { value: .85 }, ca: { value: .012 }, lines: { value: 0 }, ink: { value: 0 }, flash: { value: 0 }, flashC: { value: new THREE.Color('#fff2d8') } });
  }
  resize(w, h) {
    this.scene?.dispose(); this.scene?.depthTexture?.dispose(); (this.mips || []).forEach(m => m.forEach(x => x.dispose()));
    const o = { type: THREE.HalfFloatType, depthBuffer: false };
    this.scene = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: this.samples, depthTexture: new THREE.DepthTexture(w, h, THREE.UnsignedIntType) });
    this.mips = []; let a = w, b = h; for (let i = 0; i < this.L; i++) { a = Math.max(2, a >> 1); b = Math.max(2, b >> 1); this.mips.push([new THREE.WebGLRenderTarget(a, b, o), new THREE.WebGLRenderTarget(a, b, o)]); }
    this.fin.uniforms.res.value.set(w, h);
  }
  pass(m, target) { this.fs.material = m; this.r.setRenderTarget(target); this.r.render(this.sc, this.cam); }
  render(scene, cam) {
    const r = this.r; r.setRenderTarget(this.scene); r.clear(); r.render(scene, cam);
    let src = this.scene; this.mips.forEach((m, i) => { const u = this.down.uniforms; u.t.value = src.texture; u.px.value.set(1 / src.width, 1 / src.height); u.first.value = i ? 0 : 1; this.pass(this.down, m[0]); src = m[0]; });
    for (let i = this.L - 2; i >= 0; i--) { const u = this.up.uniforms; u.t.value = src.texture; u.b.value = this.mips[i][0].texture; u.px.value.set(1 / src.width, 1 / src.height); this.pass(this.up, this.mips[i][1]); src = this.mips[i][1]; }
    const u = this.fin.uniforms; u.t.value = this.scene.texture; u.d.value = this.scene.depthTexture; u.b.value = src.texture; u.near.value = cam.near; u.far.value = cam.far; this.pass(this.fin, null);
  }
}
