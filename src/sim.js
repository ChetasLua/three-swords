// a small fluid solver. It burns four different puffs of fuel at start-up and keeps every frame, so all fire and smoke in the film is simulated gas
import { T } from './util.js';
export const NV = 4,
  NF = 48; // layers 0..47 one torn-off puff from birth to ash, 48..95 a steady flame that loops
const H = /*glsl*/ `precision highp float;
  precision highp int;
  in vec2 vUv;
  out vec4 o;
  uniform sampler2D tV,tD,tP;
  uniform float uT,uDt,uK,uMd;
  uniform vec2 uN;
  uniform sampler2D uNz;
#define sat(x) clamp(x,0.,1.)
  const float NV=${NV}.;
  vec2 col(vec2 u,vec2 off){
    float c=floor(u.x*NV);
    vec2 p=u+off;
    float e=.75/uN.x;
    p.x=clamp(p.x,c/NV+e,(c+1.)/NV-e);
    p.y=clamp(p.y,.75/uN.y,1.-.75/uN.y);
    return p;
  } // four sealed chambers side by side
  float h(float n){
    return fract(sin(n*127.1+311.7)*43758.5453);
  }
  vec2 lp(vec2 u){
    return vec2(fract(u.x*NV),u.y*2.);
  }   // chamber space: 1 wide, 2 high
  vec2 st(vec2 v){
    return v*vec2(1./NV,.5);
  }
`;
const F = {
  // carry the gas with itself, then push it: heat rises, swirls are kept alive, the source jitters
  vel: `float cu(vec2 u){
      vec2 a=vec2(1./uN.x,0.),b=vec2(0.,1./uN.y);
      return texture(tV,col(u,a)).y-texture(tV,col(u,-a)).y-texture(tV,col(u,b)).x+texture(tV,col(u,-b)).x;
    }
    void main(){
      vec2 u=vUv,v=texture(tV,u).xy;
      vec2 m=texture(tV,col(u,-st(v)*uDt*.5)).xy;
      v=texture(tV,col(u,-st(m)*uDt)).xy;
      vec4 d=texture(tD,u);
      vec2 l=lp(u);
      float id=floor(u.x*NV);
      v.y+=(d.x*7.8+d.y*.35)*uDt;
      vec2 a=vec2(1.5/uN.x,0.),b=vec2(0.,1.5/uN.y);
      vec2 g=vec2(abs(cu(col(u,a)))-abs(cu(col(u,-a))),abs(cu(col(u,b)))-abs(cu(col(u,-b))));
      float c=cu(u);
      g/=length(g)+1e-3;
      v+=vec2(g.y,-g.x)*c*uDt*34.;
      vec2 n=texture(uNz,vec2(l.x*.21+id*.27,l.y*.21-uT*.10)).rg-.5,n2=texture(uNz,vec2(l.x*.75+id*.4+.3,l.y*.75-uT*.35)).rg-.5;
      v+=(n*vec2(15.,9.)+n2*vec2(24.,10.))*uDt*smoothstep(.0,.35,d.x+d.y*.4);
      float on=uMd>.5?1.:smoothstep(.34,.16,uT);
      float k=.5+.05*sin(uT*6.+id*2.)+.035*sin(uT*17.+id*5.),s=exp(-pow((l.x-k)*(uMd>.5?7.:8.5),2.)-pow((l.y-.09)*11.,2.))*on;
      v+=vec2(sin(uT*23.+id*3.)*1.6,uMd>.5?1.5:2.6)*s*uDt*9.;
      v.x-=(l.x-.5)*abs(l.x-.5)*uDt*16.*smoothstep(.2,1.2,l.y);
      v*=exp(-uDt*.55);
      v*=smoothstep(0.,.05,l.x)*smoothstep(1.,.95,l.x)*smoothstep(2.,1.9,l.y);
      o=vec4(v,0.,1.);
    }`,
  div: `void main(){
      vec2 u=vUv,a=vec2(1./uN.x,0.),b=vec2(0.,1./uN.y);
      o=vec4(.5*((texture(tV,col(u,a)).x-texture(tV,col(u,-a)).x)+(texture(tV,col(u,b)).y-texture(tV,col(u,-b)).y)),0.,0.,1.);
    }`,
  jac: `void main(){
      vec2 u=vUv,a=vec2(1./uN.x,0.),b=vec2(0.,1./uN.y);
      o=vec4((texture(tP,col(u,a)).x+texture(tP,col(u,-a)).x+texture(tP,col(u,b)).x+texture(tP,col(u,-b)).x-texture(tD,u).x)*.25,0.,0.,1.);
    }`,
  sub: `void main(){
      vec2 u=vUv,a=vec2(1./uN.x,0.),b=vec2(0.,1./uN.y);
      vec2 v=texture(tV,u).xy-.5*vec2(texture(tP,col(u,a)).x-texture(tP,col(u,-a)).x,texture(tP,col(u,b)).x-texture(tP,col(u,-b)).x)*1.;
      o=vec4(v,0.,1.);
    }`,
  // heat and smoke, sharpened by a back-and-forth step so thin sheets survive
  den: `vec4 s(vec2 p){
      return texture(tD,p);
    }
    void main(){
      vec2 u=vUv,v=texture(tV,u).xy;
      vec2 m=texture(tV,col(u,-st(v)*uDt*.5)).xy;
      vec2 p=col(u,-st(m)*uDt);
      vec4 d=s(p);
      vec2 q=col(p,st(m)*uDt);
      vec4 e=s(u)-s(q);
      vec2 x=vec2(1./uN.x,0.),y=vec2(0.,1./uN.y);
      vec4 mn=min(min(s(col(p,x)),s(col(p,-x))),min(s(col(p,y)),s(col(p,-y)))),mx=max(max(s(col(p,x)),s(col(p,-x))),max(s(col(p,y)),s(col(p,-y))));
      d=clamp(d+e*.5,mn,mx);
      vec2 l=lp(u);
      float id=floor(u.x*NV);
      float k=.5+.05*sin(uT*6.+id*2.)+.035*sin(uT*17.+id*5.),n=texture(uNz,l*vec2(1.7,1.3)+vec2(id*.3,-uT*1.9)).g,n3=texture(uNz,vec2(l.x*2.3+id*.2,uT*.9)).r;
      float on=uMd>.5?1.:smoothstep(.30,.12,uT);
      float sr=exp(-pow((l.x-k)*(uMd>.5?6.5:9.),2.)-pow((l.y-.08)*(uMd>.5?15.:11.),2.))*on*smoothstep(.30,.62,n*.6+n3*.6);
      d.x+=sr*uDt*(uMd>.5?30.:44.);
      d.x=min(d.x,1.35);
      float burn=d.x*(1.-exp(-uDt*(uMd>.5?2.1+3.4*(1.-min(d.x,1.)):2.3+3.2*(1.-min(d.x,1.)))));
      d.x=max(d.x-burn-uDt*.34,0.);
      d.y+=burn*1.15;
      d.y*=exp(-uDt*(uMd>.5?1.7:mix(.7,2.4,smoothstep(.5,1.,uT))));
      o=vec4(max(d.xy,0.),0.,1.);
    }`,
  out: `void main(){
      vec4 d=texture(tD,vUv);
      vec2 l=lp(vUv);
      float e=smoothstep(0.,.10,l.x)*smoothstep(1.,.90,l.x)*smoothstep(2.,1.7,l.y);
      o=vec4(sqrt(sat(d.x/1.35))*e,sqrt(sat(d.y*.8))*e,0.,1.);
    }`,
};
export function bakeFire(en, cw = 192, ch = 384) {
  const W = cw * NV,
    o = { type: T.HalfFloatType, minFilter: T.LinearFilter, magFilter: T.LinearFilter, depthBuffer: false };
  const mk = () => new T.WebGLRenderTarget(W, ch, o);
  let v = [mk(), mk()],
    d = [mk(), mk()],
    p = [mk(), mk()];
  const dv = mk();
  const A = new T.WebGLArrayRenderTarget(W, ch, NF * 2, {
    type: T.UnsignedByteType,
    format: T.RGBAFormat,
    minFilter: T.LinearFilter,
    magFilter: T.LinearFilter,
    depthBuffer: false,
  });
  const U = {
    tV: { value: null },
    tD: { value: null },
    tP: { value: null },
    uT: { value: 0 },
    uDt: { value: 0 },
    uK: { value: 0 },
    uMd: { value: 0 },
    uN: { value: new T.Vector2(W, ch) },
    uNz: { value: en.noise },
  };
  const M = {};
  for (const k in F) M[k] = en.raw(H + F[k], U);
  const clr = (t) => {
    en.r.setRenderTarget(t);
    en.r.setClearColor(0, 0);
    en.r.clear();
  };
  const go = (m, rt) => en.quad(M[m], rt);
  // pressure is solved in cells, so the grid spacing cancels between divergence and gradient
  const step = (t) => {
    U.uT.value = t;
    U.tV.value = v[0].texture;
    U.tD.value = d[0].texture;
    go('vel', v[1]);
    v.reverse();
    U.tV.value = v[0].texture;
    go('div', dv);
    U.tD.value = dv.texture;
    for (let i = 0; i < 22; i++) {
      U.tP.value = p[0].texture;
      go('jac', p[1]);
      p.reverse();
    }
    U.tP.value = p[0].texture;
    go('sub', v[1]);
    v.reverse();
    U.tV.value = v[0].texture;
    U.tD.value = d[0].texture;
    go('den', d[1]);
    d.reverse();
  };
  const put = (l, k) => {
    U.tD.value = d[0].texture;
    M.out.transparent = k < 1;
    M.out.blending = T.CustomBlending;
    M.out.blendSrc = T.ConstantAlphaFactor;
    M.out.blendDst = T.OneMinusConstantAlphaFactor;
    M.out.blendAlpha = k;
    en.qm.material = M.out;
    en.r.setRenderTarget(A, l);
    en.r.render(en.qs, en.qc);
  };
  const SUB = 4;
  [...v, ...d, ...p].forEach(clr);
  U.uMd.value = 0;
  let t = 0,
    dt = 0.95 / (NF * SUB);
  U.uDt.value = dt;
  for (let f = 0; f < NF; f++) {
    for (let s = 0; s < SUB; s++) {
      step(t);
      t += dt;
    }
    put(f, 1);
  }
  // steady flame: warm up, record 48, then 12 more melted over the first 12 so the loop has no seam
  [...v, ...d, ...p].forEach(clr);
  U.uMd.value = 1;
  t = 0;
  dt = 1 / 240;
  U.uDt.value = dt;
  for (let i = 0; i < 170; i++) {
    step(t);
    t += dt;
  }
  for (let f = 0; f < NF + 12; f++) {
    for (let s = 0; s < SUB; s++) {
      step(t);
      t += dt;
    }
    if (f < NF) put(NF + f, 1);
    else put(NF + f - NF, 1 - (f - NF + 0.5) / 12);
  }
  [...v, ...d, ...p, dv].forEach((t) => t.dispose());
  return A.texture;
}
