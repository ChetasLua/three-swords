// the camera. Every frame is the average of many short exposures: each with its own instant, its own point on the lens and its own sub-pixel shift
import { T, V, h1 } from './util.js';
import { COMMON, NOISE_F, N3_F, WAVE_F } from './glsl.js';
import { bakeSkies, BACK_V, BACK_F, PLATE } from './sky.js';
import { bakeFire } from './sim.js';
const QV = `out vec2 vUv;
  void main(){
    vUv=uv;
    gl_Position=vec4(position.xy,0.,1.);
  }`;
const v3 = (n) => Array.from({ length: n }, () => V()),
  v4 = (n) => Array.from({ length: n }, () => new T.Vector4());
export const U = {
  uTime: { value: 0 },
  uMirror: { value: 1 },
  uSi: { value: 0 },
  uFr: { value: 0 },
  uDt: { value: 0 },
  uWet: { value: 0 },
  uWind: { value: 0 },
  uWdX: { value: 0 },
  uGapW: { value: 0 },
  uFoc: { value: 5 },
  uPh: { value: 0 },
  uT1: { value: 0 },
  uSht: { value: 0.02 },
  uV0: { value: new T.Matrix4() },
  uV1: { value: new T.Matrix4() },
  uLens: { value: new T.Vector2() },
  uEK: { value: 0 },
  uCam: { value: V() },
  uKd: { value: V(0, 1, 0) },
  uKc: { value: V(1, 1, 1) },
  uTA: { value: V(1, 1, 1) },
  uTB: { value: V(1, 1, 1) },
  uMoC: { value: V() },
  uMoP: { value: new T.Vector4(0, 0.27, -0.96, 0.22) },
  uRes: { value: new T.Vector2(1920, 1080) },
  uFog: { value: new T.Vector4(0.012, 0.12, 6, 0.3) },
  uNz: { value: null },
  uEA: { value: null },
  uEB: { value: null },
  uWv: { value: null },
  uN3: { value: null },
  uSh: { value: null },
  uShM: { value: new T.Matrix4() },
  uSH: { value: v3(9) },
  uLa: { value: v4(3) },
  uLb: { value: v4(3) },
  uLc: { value: v3(3) },
  uHp: { value: v4(4) },
  uHc: { value: v3(4) },
  uFi: { value: new T.Vector4(0, 1, 0, 0.9) },
  uFc: { value: V() },
  uCX: { value: V(1, 0, 0) },
  uCY: { value: V(0, 1, 0) },
  uCZ: { value: V(0, 0, 1) },
  uCut: { value: 0 },
};
export const mat = (vs, fs, uni = {}, o = {}) =>
  new T.ShaderMaterial({
    glslVersion: T.GLSL3,
    vertexShader: '#define VTX\n' + COMMON + vs,
    fragmentShader: COMMON + fs,
    uniforms: { ...U, ...uni },
    side: T.DoubleSide,
    ...o,
  });
export const fxMat = (vs, fs, uni = {}, o = {}) =>
  mat(vs, 'layout(location=0) out vec4 o0;\n' + fs, uni, {
    transparent: true,
    depthWrite: false,
    blending: T.CustomBlending,
    blendEquation: T.AddEquation,
    blendSrc: T.OneFactor,
    blendDst: T.OneMinusSrcAlphaFactor,
    blendSrcAlpha: T.OneFactor,
    blendDstAlpha: T.OneMinusSrcAlphaFactor,
    ...o,
  });
export class Engine {
  constructor(canvas, q = 1) {
    const r = (this.r = new T.WebGLRenderer({
      canvas,
      antialias: false,
      alpha: false,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: true,
    }));
    this.q = q;
    r.outputColorSpace = T.LinearSRGBColorSpace;
    r.toneMapping = T.NoToneMapping;
    r.autoClear = false;
    r.setPixelRatio(1);
    T.ColorManagement.enabled = false;
    r.getContext().getExtension('EXT_float_blend');
    r.debug.onShaderError = (gl, p, v, f) => {
      const a = gl.getShaderInfoLog(v) || '',
        b = gl.getShaderInfoLog(f) || '',
        src = gl.getShaderSource(b ? f : v).split('\n');
      const m = (b || a).match(/0:(\d+)/);
      const e =
        'SHADER ' +
        (b || a || gl.getProgramInfoLog(p)).slice(0, 600) +
        (m
          ? '\n>> ' +
            src
              .slice(+m[1] - 2, +m[1] + 1)
              .join('\n>> ')
              .slice(0, 900)
          : '');
      console.error(e);
      window.__ERR = (window.__ERR || '') + e;
    };
    this.root = new T.Scene();
    this.gas = new T.Scene();
    this.fine = new T.Scene();
    this.shad = new T.Scene();
    this.cam = new T.PerspectiveCamera(35, 16 / 9, 0.05, 1200);
    this.scam = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 120);
    this.qs = new T.Scene();
    this.qc = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.qm = new T.Mesh(new T.PlaneGeometry(2, 2));
    this.qm.frustumCulled = false;
    this.qs.add(this.qm);
    this.bake();
    this.mats();
  }
  raw(f, u = {}) {
    return new T.ShaderMaterial({
      glslVersion: T.GLSL3,
      vertexShader: QV,
      fragmentShader: f,
      uniforms: u,
      depthTest: false,
      depthWrite: false,
    });
  }
  q2(f, u) {
    return new T.ShaderMaterial({
      glslVersion: T.GLSL3,
      vertexShader: QV,
      fragmentShader: COMMON + 'in vec2 vUv;layout(location=0) out vec4 o0;\n' + f,
      uniforms: { ...U, ...u },
      depthTest: false,
      depthWrite: false,
    });
  }
  quad(m, rt) {
    this.qm.material = m;
    this.r.setRenderTarget(rt);
    this.r.render(this.qs, this.qc);
  }
  bake() {
    const tile = {
      wrapS: T.RepeatWrapping,
      wrapT: T.RepeatWrapping,
      minFilter: T.LinearMipmapLinearFilter,
      magFilter: T.LinearFilter,
      generateMipmaps: true,
      depthBuffer: false,
    };
    const a = new T.WebGLRenderTarget(1024, 1024, { type: T.HalfFloatType, anisotropy: 8, ...tile });
    this.quad(this.raw(NOISE_F), a);
    U.uNz.value = this.noise = a.texture;
    const n = 96,
      b = new T.WebGL3DRenderTarget(n, n, n, {
        type: T.UnsignedByteType,
        minFilter: T.LinearFilter,
        magFilter: T.LinearFilter,
        wrapS: T.RepeatWrapping,
        wrapT: T.RepeatWrapping,
        depthBuffer: false,
      });
    b.texture.wrapR = T.RepeatWrapping;
    const z = { uZ: { value: 0 } },
      m = this.raw(N3_F, z);
    for (let i = 0; i < n; i++) {
      z.uZ.value = (i + 0.5) / n;
      this.qm.material = m;
      this.r.setRenderTarget(b, i);
      this.r.render(this.qs, this.qc);
    }
    U.uN3.value = this.noise3 = b.texture;
    this.Wv = new T.WebGLRenderTarget(512, 512, { type: T.HalfFloatType, anisotropy: 8, ...tile });
    this.mWave = this.raw(WAVE_F, { uTime: U.uTime });
    U.uWv.value = this.Wv.texture;
  }
  places(KEYS) {
    this.KEYS = KEYS;
    this.S = bakeSkies(this, this.q < 1 ? [3072, 1024] : [6144, 2048]);
    this.fire = bakeFire(this);
    this.back = new T.Mesh(
      new T.PlaneGeometry(2, 2),
      mat(
        BACK_V,
        BACK_F,
        {
          uIP: { value: new T.Matrix4() },
          uCW: { value: new T.Matrix4() },
          tPA: { value: null },
          tPB: { value: null },
          tMo: { value: this.S.moon },
          uPl: { value: V(...PLATE) },
          uMc: { value: V(0, 47, -170) },
          uMR: { value: 38 },
          uSunM: { value: V() },
          uMSun: { value: V() },
          uMDark: { value: V() },
          uRimC: { value: V() },
          uCor: { value: 0 },
          uStar: { value: 0 },
          uDia: { value: 0 },
          uRed: { value: 0 },
          uBolt: { value: 0 },
          uCutA: { value: new T.Vector4() },
          uCutB: { value: new T.Vector4() },
          uOff: { value: v3(3) },
          uCutG: { value: 0 },
          uHazeM: { value: 0 },
          uVeil: { value: 1 },
          uSd: { value: V() },
        },
        { depthWrite: false },
      ),
    );
    this.back.frustumCulled = false;
    this.back.renderOrder = 99;
    this.root.add(this.back);
  }
  // sky as nine numbers for soft light
  sh(rt) {
    const w = 64,
      h = 32,
      m = this.raw(`precision highp float;
        in vec2 vUv;
        out vec4 o;
        uniform sampler2D t;
        void main(){
          o=textureLod(t,vUv,4.);
        }`, {
        t: { value: rt.texture },
      }),
      k = new T.WebGLRenderTarget(w, h, { type: T.FloatType, depthBuffer: false });
    this.quad(m, k);
    const b = new Float32Array(w * h * 4);
    this.r.readRenderTargetPixels(k, 0, 0, w, h, b);
    k.dispose();
    const c = Array.from({ length: 9 }, () => [0, 0, 0]);
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const el = ((y + 0.5) / h - 0.5) * Math.PI,
          az = ((x + 0.5) / w - 0.5) * 2 * Math.PI,
          dw = Math.cos(el) * (Math.PI / h) * ((2 * Math.PI) / w),
          X = Math.sin(az) * Math.cos(el),
          Y = Math.sin(el),
          Z = -Math.cos(az) * Math.cos(el);
        const B = [
          0.282095,
          0.488603 * Y,
          0.488603 * Z,
          0.488603 * X,
          1.092548 * X * Y,
          1.092548 * Y * Z,
          0.315392 * (3 * Z * Z - 1),
          1.092548 * X * Z,
          0.546274 * (X * X - Y * Y),
        ];
        // the lake gives back a dim copy of the sky from below
        const src = ((y < h / 2 ? h - 1 - y : y) * w + x) * 4,
          g = y < h / 2 ? 0.28 : 1;
        for (let i = 0; i < 9; i++) for (let q = 0; q < 3; q++) c[i][q] += Math.min(b[src + q], 30) * g * B[i] * dw;
      }
    return c.map((a) => V(...a));
  }
  mats() {
    this.mVol = this.q2(
      /*glsl*/ `uniform sampler2D tD;
        uniform mat4 uIP,uCW;
        uniform vec4 uMi,uMj;
        uniform vec3 uVA;
        float seg(vec3 p,vec3 a,vec3 b,out float ln){
          vec3 d=b-a;
          ln=length(d);
          return length(a+d*sat(dot(p-a,d)/(ln*ln))-p);
        }
        void main(){
          float z=texture(tD,vUv).r;
          vec4 q=uIP*vec4(vUv*2.-1.,z*2.-1.,1.);
          vec3 vp=q.xyz/q.w;
          float L=length(vp);
          vec3 rd=mat3(uCW)*(vp/L);
          L=min(L,uMj.x);
          const int N=14;
          float j=rn2(5.).x;
          vec3 S=vec3(0.);
          float T=1.;
          float mu=dot(rd,uKd),ph=mix(hg(mu,.62),hg(mu,.05),.40);
          float pt=0.;
          for(int i=0;i<N;i++){
            float a=(float(i)+1.)/float(N),t1=L*a*a*(1.6-.6*a),dt=t1-pt,t=pt+dt*j;
            pt=t1;
            vec3 p=uCam+rd*t;
            if(p.y<-.02)break;
            vec3 w=p*vec3(.055,.13,.055)+vec3(uTime*uMj.y,uTime*.008,uTime*uMj.y*.4);
            float n=texture(uN3,w).r*.65+texture(uN3,w*3.1+.4).g*.35;
            float d=uMi.x*exp(-max(p.y,0.)*uMi.y)*smoothstep(uMj.z,uMj.z+.34,n)+uMi.z;
            vec3 s=uKc*ph*shadow(p,vec3(0.))*uMi.w+uVA;
            for(int k=0;k<3;k++)if(uLa[k].w>0.){
              float ln,e=seg(p,uLa[k].xyz,uLb[k].xyz,ln)+.10;
              s+=uLc[k]*uLa[k].w*ln/(e*(e+ln*.5))*.035;
            }
            for(int k=0;k<4;k++)if(uHp[k].w>0.){
              vec3 e=uHp[k].xyz-p;
              s+=uHc[k]*uHp[k].w/(dot(e,e)+.25)*.030;
            }
            float x=exp(-d*dt);
            S+=T*(1.-x)*s;
            T*=x;
          }
          o0=vec4(S,T);
        }`,
      {
        tD: { value: null },
        uIP: { value: new T.Matrix4() },
        uCW: { value: new T.Matrix4() },
        uMi: { value: new T.Vector4(0.05, 0.6, 0.003, 1) },
        uMj: { value: new T.Vector4(50, 0.02, 0.45, 0) },
        uVA: { value: V() },
      },
    );
    this.mMix = this.q2(
      `uniform sampler2D tA,tV,tG;
        void main(){
          vec4 a=texture(tA,vUv),v=texture(tV,vUv),g=texture(tG,vUv);
          o0=vec4((a.rgb*v.a+v.rgb)*(1.-g.a)+g.rgb,1.);
        }`,
      { tA: { value: null }, tV: { value: null }, tG: { value: null } },
    );
    // one exposure lands on the film. the gather closes the gaps between lens points so highlights melt into discs
    this.mHalf = this.q2(
      /*glsl*/ `uniform sampler2D tA,tD;
        uniform vec2 uNF;
        void main(){
          float d=texture(tD,vUv).r*2.-1.;
          o0=vec4(min(texture(tA,vUv).rgb,vec3(70.)),2.*uNF.x*uNF.y/(uNF.y+uNF.x-d*(uNF.y-uNF.x)));
        }`,
      { tA: { value: null }, tD: { value: null }, uNF: { value: new T.Vector2() } },
    );
    this.mAdd = this.q2(
      /*glsl*/ `uniform sampler2D tA,tH;
        uniform float uAp,uZf,uGap,uW;
        void main(){
          vec2 px=1./uRes;
          float z=textureLod(tH,vUv,0.).a,R=uAp*abs(1./uZf-1./z)*uGap;
          vec3 s;
          float W=1.;
          if(R>.75){
            float a0=rn2(9.).x*6.2832,lo=max(log2(R*.31),0.);
            s=textureLod(tH,vUv,lo).rgb;
            for(int i=0;i<8;i++){
              float r=sqrt((float(i)+.5)/8.)*R,a=a0+float(i)*2.39996;
              vec4 t=textureLod(tH,vUv+vec2(cos(a),sin(a))*r*px,lo);
              float c2=uAp*abs(1./uZf-1./t.a)*uGap,w=smoothstep(r*.55,r+.5,c2);
              s+=t.rgb*w;
              W+=w;
            }
          } else s=min(texture(tA,vUv).rgb,vec3(22.));
          o0=vec4(s/W*uW,uW);
        }`,
      { tA: { value: null }, tH: { value: null }, uAp: { value: 0 }, uZf: { value: 5 }, uGap: { value: 0.3 }, uW: { value: 1 } },
    );
    Object.assign(this.mAdd, {
      transparent: true,
      blending: T.CustomBlending,
      blendSrc: T.OneFactor,
      blendDst: T.OneFactor,
      blendEquation: T.AddEquation,
    });
    this.mDown = this.q2(
      `uniform sampler2D tA;
        uniform float uFirst;
        void main(){
          vec2 p=1./vec2(textureSize(tA,0));
          vec3 c=vec3(0.);
          float W=0.;
          for(int y=-1;y<2;y++)for(int x=-1;x<2;x++){
            float w=(x==0?2.:1.)*(y==0?2.:1.);
            vec4 t=texture(tA,vUv+vec2(x,y)*p*1.05);
            vec3 s=uFirst>.5?t.rgb/max(t.a,1e-5):t.rgb;
            if(uFirst>.5)w/=1.+max(s.r,max(s.g,s.b))*.05;
            c+=s*w;
            W+=w;
          }
          o0=vec4(c/W,1.);
        }`,
      { tA: { value: null }, uFirst: { value: 0 } },
    );
    this.mUp = this.q2(
      `uniform sampler2D tA,tB;
        uniform float uK;
        void main(){
          vec2 p=1./vec2(textureSize(tA,0));
          vec3 c=vec3(0.);
          for(int y=-1;y<2;y++)for(int x=-1;x<2;x++)c+=texture(tA,vUv+vec2(x,y)*p).rgb*(x==0?2.:1.)*(y==0?2.:1.)/16.;
          o0=vec4(mix(texture(tB,vUv).rgb,c,uK),1.);
        }`,
      { tA: { value: null }, tB: { value: null }, uK: { value: 0.6 } },
    );
    this.mStr = this.q2(
      `uniform sampler2D tA;
        uniform float uS,uF;
        void main(){
          vec3 c=vec3(0.);
          float W=0.;
          for(int i=-6;i<7;i++){
            float x=float(i),w=exp(-x*x*.09);
            vec3 s=texture(tA,vUv+vec2(x*uS/float(textureSize(tA,0).x),0.)).rgb;
            if(uF>.5)s=max(s-vec3(5.),0.);
            c+=s*w;
            W+=w;
          }
          o0=vec4(c/W,1.);
        }`,
      { tA: { value: null }, uS: { value: 1 }, uF: { value: 0 } },
    );
    // film: exposure, glare, halation, tone, grade, grain
    this.mOut = this.q2(
      /*glsl*/ `uniform sampler2D tA,tB,tC,tE;
        uniform float uExp,uGl,uHal,uStk,uVig,uGrain,uSat,uCon,uCA,uFade,uBlk;
        uniform vec3 uSha,uHi,uWB;
        vec3 agx(vec3 v){
          const mat3 A=mat3(.842479062253094,.0423282422610123,.0423756549057051,.0784335999999992,.878468636469772,.0784336,.0792237451477643,.0791661274605434,.879142973793104);
          v=max(A*v,1e-10);
          v=clamp((log2(v)+12.47393)/(4.026069+12.47393),0.,1.);
          vec3 x=v,x2=x*x,x4=x2*x2;
          return 15.5*x4*x2-40.14*x4*x+31.96*x4-6.868*x2*x+.4298*x2+.1191*x-.00232;
        }
        vec3 agi(vec3 v){
          const mat3 B=mat3(1.19687900512017,-.0528968517574562,-.0529716355144438,-.0980208811401368,1.15190312990417,-.0980434501171241,-.0990297440797205,-.0989611768448433,1.15107367264116);
          return B*v;
        }
        vec3 g(vec2 p){
          vec4 t=texture(tA,p);
          return t.rgb/max(t.a,1e-5);
        }
        void main(){
          vec2 d=vUv-.5;
          float r2=dot(d,d);
          vec2 u=.5+d*(1.-.018*r2+.0035);
          vec2 o=d*r2*uCA;
          vec3 c=vec3(g(u+o).r,g(u).g,g(u-o).b);
          vec3 b=texture(tB,u).rgb;
          c=mix(c,b,uGl);
          c+=max(texture(tC,u).rgb-.6,0.)*vec3(1.,.22,.05)*uHal;
          c+=texture(tE,u).rgb*vec3(.35,.6,1.)*uStk;
          c*=uExp*uWB;
          c*=mix(1.,pow(1./(1.+r2*1.7),2.),uVig);
          c=agx(c);
          c=max(c-uBlk,0.)/(1.-uBlk);
          float l=dot(c,vec3(.2126,.7152,.0722));
          c=pow(max(c,0.),vec3(uCon));
          c*=mix(uSha,uHi,smoothstep(.05,.75,l));
          l=dot(c,vec3(.2126,.7152,.0722));
          c=l+(c-l)*uSat;
          c=clamp(agi(c),0.,1.);
          float s=uRes.y/1080.;
          vec2 q=gl_FragCoord.xy/s;
          vec2 e1=vec2(h11(uFr),h11(uFr+3.)),e2=vec2(h11(uFr+5.),h11(uFr+8.));
          vec3 n=vec3(texture(uNz,q/1024.*1.25+e1).a,texture(uNz,q/1024.*1.25+e2).a,texture(uNz,q/1024.*1.25+e1.yx+.3).a)-.5;
          float n2=texture(uNz,q/1024.*3.1+e2).r-.5;
          l=dot(c,vec3(.3,.6,.1));
          c+=(mix(vec3(n.x),n,.35)*.85+n2*.14)*uGrain*(.25+1.*sqrt(max(l,0.))*(1.-l*.75));
          c+=(h21(gl_FragCoord.xy+uFr)-.5)/255.;
          c*=1.-uFade;
          o0=vec4(c,1.);
        }`,
      {
        tA: { value: null },
        tB: { value: null },
        tC: { value: null },
        tE: { value: null },
        uExp: { value: 1 },
        uGl: { value: 0.07 },
        uHal: { value: 0.05 },
        uStk: { value: 0.03 },
        uVig: { value: 0.6 },
        uGrain: { value: 0.05 },
        uSat: { value: 1.25 },
        uCon: { value: 1.2 },
        uBlk: { value: 0.05 },
        uCA: { value: 0.004 },
        uFade: { value: 0 },
        uSha: { value: V(1, 1, 1) },
        uHi: { value: V(1, 1, 1) },
        uWB: { value: V(1, 1, 1) },
      },
    );
  }
  size(w, h) {
    if (this.W === w && this.H === h) return;
    this.W = w;
    this.H = h;
    this.r.setSize(w, h, false);
    U.uRes.value.set(w, h);
    [this.A, this.B, this.H2, this.M, this.K, this.Vo, this.Ga, this.E1, this.E2, ...(this.D || []), ...(this.Up || [])].forEach(
      (t) => t && t.dispose(),
    );
    const o = { type: T.HalfFloatType, minFilter: T.LinearFilter, magFilter: T.LinearFilter, depthBuffer: false },
      R = (a, b, x = {}) => new T.WebGLRenderTarget(Math.max(2, a), Math.max(2, b), { ...o, ...x });
    const dt = new T.DepthTexture(w, h, T.UnsignedIntType);
    dt.minFilter = dt.magFilter = T.NearestFilter;
    this.A = R(w, h, { count: 2, depthBuffer: true, depthTexture: dt });
    this.A.textures[1].type = T.UnsignedByteType;
    this.B = R(w, h, { depthBuffer: true, depthTexture: dt });
    this.H2 = R(w >> 1, h >> 1, { generateMipmaps: true, minFilter: T.LinearMipmapNearestFilter });
    this.M = R(w >> 1, h >> 1, { depthBuffer: true, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter });
    this.K = R(w, h, { type: T.FloatType });
    const vs = h > 1500 ? 2 : 1;
    this.Vo = R(w >> vs, h >> vs);
    this.Ga = R(w >> 1, h >> 1);
    this.E1 = R(w >> 3, h >> 2);
    this.E2 = R(w >> 3, h >> 2);
    this.dt = dt;
    if (!this.Sh) {
      const n = this.q < 1 ? 2048 : 4096,
        sd = new T.DepthTexture(n, n, T.UnsignedIntType);
      sd.compareFunction = T.LessEqualCompare;
      sd.minFilter = sd.magFilter = T.LinearFilter;
      this.Sh = new T.WebGLRenderTarget(n, n, { depthTexture: sd, depthBuffer: true, type: T.UnsignedByteType });
      U.uSh.value = sd;
    }
    this.D = [];
    this.Up = [];
    let a = w >> 1,
      b = h >> 1;
    for (let i = 0; i < 8; i++) {
      this.D.push(R(a, b));
      this.Up.push(R(a, b));
      a = Math.max(2, a >> 1);
      b = Math.max(2, b >> 1);
    }
  }
  async sync() {
    const g = this.r.getContext(),
      s = g.fenceSync(g.SYNC_GPU_COMMANDS_COMPLETE, 0);
    g.flush();
    for (;;) {
      if (g.isContextLost()) throw new Error('graphics context lost');
      const k = g.clientWaitSync(s, 0, 0);
      if (k === g.ALREADY_SIGNALED || k === g.CONDITION_SATISFIED) break;
      await new Promise((r) => {
        const c = new MessageChannel();
        c.port1.onmessage = r;
        c.port2.postMessage(0);
      });
    }
    g.deleteSync(s);
  }
  begin() {
    this.r.setRenderTarget(this.K);
    this.r.setClearColor(0, 0);
    this.r.clear(true, false, false);
  }
  // one exposure. lens = [x,y] on the aperture disc in world units, jit = sub-pixel shift, focus = metres to the sharp plane
  expose({ lens = [0, 0], jit = [0, 0], focus = 5, ap = 0, n = 1, mirror = true, sc = [0, 2, 0], sr = 16, k = 0 } = {}) {
    const lazy = n >= 24 && !this.strict,
      newSh = !lazy || k % 6 === 0,
      newM = !lazy || k % 3 === 0; // shadows and the lake's mirror are shared by neighbouring exposures
    const r = this.r,
      cam = this.cam,
      P = cam.projectionMatrix;
    cam.updateMatrixWorld();
    cam.updateProjectionMatrix();
    const e = cam.matrixWorld.elements,
      X = V(e[0], e[1], e[2]),
      Y = V(e[4], e[5], e[6]);
    const p0 = cam.position.clone();
    U.uLens.value.set(lens[0], lens[1]);
    cam.position.addScaledVector(X, lens[0]).addScaledVector(Y, lens[1]);
    cam.updateMatrixWorld();
    P.elements[8] -= (P.elements[0] * lens[0]) / focus - (2 * jit[0]) / this.W;
    P.elements[9] -= (P.elements[5] * lens[1]) / focus - (2 * jit[1]) / this.H;
    cam.projectionMatrixInverse.copy(P).invert();
    this.quad(this.mWave, this.Wv);
    if (newSh) {
      const c = this.scam,
        k = U.uKd.value;
      c.left = c.bottom = -sr;
      c.right = c.top = sr;
      c.position.set(...sc).addScaledVector(k, 55);
      c.up.set(0, 1, 0.01);
      c.lookAt(...sc);
      c.updateProjectionMatrix();
      c.updateMatrixWorld();
      U.uShM.value.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse);
      r.setRenderTarget(this.Sh);
      r.setClearColor(0, 1);
      r.clear();
      this.shadowPass(c);
    }
    const bu = this.back.material.uniforms;
    bu.uIP.value.copy(cam.projectionMatrixInverse);
    bu.uCW.value.copy(cam.matrixWorld);
    U.uCam.value.copy(cam.position);
    if (mirror && newM && this.water) {
      U.uMirror.value = -1;
      U.uCam.value.y *= -1;
      const vis = this.water.visible;
      this.water.visible = false;
      r.setRenderTarget(this.M);
      r.setClearColor(0, 1);
      r.clear();
      r.render(this.root, cam);
      const g = this.gasU;
      if (g) g.uSoft.value = 0;
      r.render(this.gas, cam);
      r.render(this.fine, cam);
      U.uMirror.value = 1;
      U.uCam.value.y *= -1;
      this.water.visible = vis;
      this.water.material.uniforms.tM.value = this.M.texture;
      this.water.material.uniforms.uVP.value.multiplyMatrices(P, cam.matrixWorldInverse);
    }
    r.setRenderTarget(this.A);
    r.setClearColor(0, 1);
    r.clear();
    r.render(this.root, cam);
    const v = this.mVol.uniforms;
    v.tD.value = this.dt;
    v.uIP.value.copy(cam.projectionMatrixInverse);
    v.uCW.value.copy(cam.matrixWorld);
    this.quad(this.mVol, this.Vo);
    r.setRenderTarget(this.Ga);
    r.setClearColor(0, 0);
    r.clear();
    if (this.gasU) {
      this.gasU.uSoft.value = 1;
      this.gasU.tD.value = this.dt;
      this.gasU.uNF.value.set(cam.near, cam.far);
    }
    r.render(this.gas, cam);
    const m = this.mMix.uniforms;
    m.tA.value = this.A.textures[0];
    m.tV.value = this.Vo.texture;
    m.tG.value = this.Ga.texture;
    this.quad(this.mMix, this.B);
    r.setRenderTarget(this.B);
    r.render(this.fine, cam);
    {
      const q = this.mHalf.uniforms;
      q.tA.value = this.B.texture;
      q.tD.value = this.dt;
      q.uNF.value.set(cam.near, cam.far);
      this.quad(this.mHalf, this.H2);
    }
    const a = this.mAdd.uniforms;
    a.tA.value = this.B.texture;
    a.tH.value = this.H2.texture;
    a.uAp.value = ((ap * this.H) / 2) * P.elements[5];
    a.uZf.value = focus;
    a.uGap.value = n > 1 ? 1.55 / Math.sqrt(Math.min(n, 36)) : 1;
    a.uW.value = 1 / n;
    this.quad(this.mAdd, this.K);
    cam.position.copy(p0);
    cam.updateMatrixWorld();
  }
  // casters drawn again with the same motion and no paint
  shadowPass(c) {
    const L = (this.casters = this.casters || []),
      hid = [];
    if (!this.capMat) this.capMat = new Map();
    this.root.traverse((o) => {
      if (o.isMesh && !L.includes(o) && o.visible) {
        o.visible = false;
        hid.push(o);
      }
    });
    for (const o of L) {
      let m = this.capMat.get(o.material);
      if (!m) {
        m = new T.ShaderMaterial({
          glslVersion: T.GLSL3,
          vertexShader: o.material.vertexShader,
          fragmentShader: 'precision highp float;layout(location=0) out vec4 o0;void main(){o0=vec4(1.);}',
          uniforms: o.material.uniforms,
          side: T.DoubleSide,
          polygonOffset: true,
          polygonOffsetFactor: 1.5,
          polygonOffsetUnits: 2,
        });
        this.capMat.set(o.material, m);
      }
      o.userData.m = o.material;
      o.material = m;
    }
    this.r.render(this.root, c);
    for (const o of L) o.material = o.userData.m;
    for (const o of hid) o.visible = true;
  }
  develop(g = {}) {
    let src = this.K.texture;
    for (let i = 0; i < 8; i++) {
      this.mDown.uniforms.tA.value = src;
      this.mDown.uniforms.uFirst.value = i ? 0 : 1;
      this.quad(this.mDown, this.D[i]);
      src = this.D[i].texture;
    }
    let up = this.D[7].texture;
    for (let i = 6; i >= 0; i--) {
      const u = this.mUp.uniforms;
      u.tA.value = up;
      u.tB.value = this.D[i].texture;
      u.uK.value = [0.55, 0.6, 0.62, 0.62, 0.6, 0.55, 0.5][i];
      this.quad(this.mUp, this.Up[i]);
      up = this.Up[i].texture;
    }
    const s = this.mStr.uniforms;
    s.tA.value = this.D[1].texture;
    s.uS.value = 1.5;
    s.uF.value = 1;
    this.quad(this.mStr, this.E1);
    let a = this.E1,
      b = this.E2;
    for (const k of [2, 5, 11]) {
      s.tA.value = a.texture;
      s.uS.value = k;
      s.uF.value = 0;
      this.quad(this.mStr, b);
      [a, b] = [b, a];
    }
    const u = this.mOut.uniforms;
    u.tA.value = this.K.texture;
    u.tB.value = up;
    u.tC.value = this.Up[2].texture;
    u.tE.value = a.texture;
    const D = {
      uExp: 1,
      uGl: 0.07,
      uHal: 0.05,
      uStk: 0.05,
      uVig: 0.6,
      uGrain: 0.05,
      uSat: 1.25,
      uCon: 1.2,
      uCA: 0.004,
      uFade: 0,
      uBlk: 0.05,
    };
    for (const k in D) u[k].value = k in g ? g[k] : D[k];
    for (const k of ['uSha', 'uHi', 'uWB']) u[k].value.set(...(g[k] || [1, 1, 1]));
    this.quad(this.mOut, null);
  }
}
