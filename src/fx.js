// fire, smoke, sparks, water thrown up, rain, lightning. everything is born from the recorded motion of the blades, so it trails behind them in space
import { T, V, rng, lerp, TAU, E, clamp } from './util.js';
import { VW, OUT2, STREAK } from './glsl.js';
import { mat, fxMat, U } from './engine.js';
import { NV, NF } from './sim.js';
import { TIP, TOP, HITS, pose } from './acting.js';
export const HZ = 240,
  NEV = 7;
export function makeTrack(DUR, power, cuts) {
  // 3 blades x (place, turn, fire) at 240 readings a second
  const N = Math.ceil(DUR * HZ) + 8,
    W = 1024,
    H = Math.ceil((N * 9) / W),
    d = new Float32Array(W * H * 4);
  const ep = (t) => {
    let k = 0;
    while (k < cuts.length && cuts[k] <= t + 1e-6) k++;
    return k;
  };
  let last = [null, null, null],
    arc = [0, 0, 0];
  for (let n = 0; n < N; n++) {
    const t = n / HZ,
      e = ep(t),
      pw = power(t);
    for (let j = 0; j < 3; j++) {
      const r = pose(j, t);
      let o = (n * 9 + j * 3) * 4;
      d[o] = r.p.x;
      d[o + 1] = r.p.y;
      d[o + 2] = r.p.z;
      d[o + 3] = e;
      d[o + 4] = r.q.x;
      d[o + 5] = r.q.y;
      d[o + 6] = r.q.z;
      d[o + 7] = r.q.w;
      d[o + 8] = pw[j];
      const tp = V(0, TIP[j], 0).applyQuaternion(r.q).add(r.p);
      const v = last[j] && last[j].e === e ? tp.distanceTo(last[j].p) * HZ : 0;
      d[o + 9] = v;
      arc[j] += v / HZ;
      d[o + 10] = arc[j];
      last[j] = { p: tp, e };
    }
  }
  const x = new T.DataTexture(d, W, H, T.RGBAFormat, T.FloatType);
  x.minFilter = x.magFilter = T.NearestFilter;
  x.needsUpdate = true;
  return { tex: x, N };
}
const TR = (N) => /*glsl*/ `uniform highp sampler2D uTr;
  vec4 trk(int n,int s,int c){
    int k=clamp(n,0,${N - 1})*9+s*3+c;
    return texelFetch(uTr,ivec2(k&1023,k>>10),0);
  }
  // blade s at time t. returns epoch; negative before the film starts
  float at(float t,int s,out vec3 p,out vec4 q,out vec2 w){
    float f=max(t,0.)*${HZ}.;
    int n=int(f);
    float k=f-float(n);
    vec4 a=trk(n,s,0),b=trk(n+1,s,0),c=trk(n,s,1),d=trk(n+1,s,1);
    if(abs(a.w-b.w)>.5)k=0.;
    if(dot(c,d)<0.)d=-d;
    p=mix(a.xyz,b.xyz,k);
    q=normalize(mix(c,d,k));
    w=trk(n,s,2).xy;
    return t<0.?-1.:a.w;
  }
  float arc(float t,int s){
    float f=max(t,0.)*${HZ}.;
    int n=int(f);
    return mix(trk(n,s,2).z,trk(n+1,s,2).z,f-float(n));
  }
  float spd(float t,int s){
    float f=max(t,0.)*${HZ}.;
    int n=int(f);
    return mix(trk(n,s,2).y,trk(n+1,s,2).y,f-float(n));
  }
`;
const quadG = (n) => {
  const g = new T.InstancedBufferGeometry();
  g.setAttribute(
    'position',
    new T.Float32BufferAttribute([-0.5, 0, 0, 0.5, 0, 0, 0.5, 1, 0, -0.5, 0, 0, 0.5, 1, 0, -0.5, 1, 0], 3),
  );
  g.instanceCount = n;
  return g;
};
export function makeFx(en, DUR, track) {
  const X = {},
    gasU = (en.gasU = { uSoft: { value: 1 }, tD: { value: null }, uNF: { value: new T.Vector2(0.05, 1200) } }),
    tr = { uTr: { value: track.tex } },
    add = (s, g, m, o) => {
      const q = new T.Mesh(g, m);
      q.frustumCulled = false;
      q.renderOrder = o || 0;
      s.add(q);
      return q;
    };
  const SOFT = `uniform highp sampler2D tD;
    uniform vec2 uNF;
    uniform float uSoft;
    float lz(float d){
      d=d*2.-1.;
      return 2.*uNF.x*uNF.y/(uNF.y+uNF.x-d*(uNF.y-uNF.x));
    }
    float soft(float z,float w){
      if(uSoft<.5)return 1.;
      return sat((lz(texture(tD,gl_FragCoord.xy/vec2(textureSize(tD,0)/2)).r)-z)/w);
    }
    \n`;
  // colour of heat for each spirit: t heat, s soot
  const LAW = /*glsl*/ `uniform int uJ;
    uniform float uGain,uSmk;
    vec3 burn(float t,float s,float sk,out float al,out vec3 am){
      vec3 em;
      am=irr(vec3(0,1,0))+uKc*.035;
      if(uJ==0){
        em=vec3(.050,.060,.20)*smoothstep(0.,.35,t)*.55+vec3(.26,.34,.62)*pow(t,2.)*1.15+vec3(1.10,1.06,1.04)*pow(t,4.2)*9.5;
        al=1.-exp(-s*1.25*sk*uSmk);
        am*=.020;
      }
      else if(uJ==1){
        em=vec3(.80,.008,.012)*pow(t,2.6)*2.0+vec3(1.,.085,.042)*pow(t,4.)*11.+vec3(1.,.40,.12)*pow(t,8.)*10.;
        al=1.-exp(-s*1.5*sk*uSmk);
        am*=.020;
      }
      else{
        em=vec3(.002,.030,.50)*smoothstep(0.,.30,t)*.75+vec3(.012,.26,1.)*pow(t,1.7)*2.4+vec3(.42,.82,1.)*pow(t,3.6)*13.;
        al=sat(s*.32*uSmk);
        am*=.04;
      }
      return em;
    }
`;
  // the sheet of fire a fast blade leaves in the air: emitted by every point of the edge, stretched along the path, torn open as it cools
  const SU = 16,
    SV = 96,
    SL = 6,
    SH_V =
      VW +
      TR(track.N) +
      /*glsl*/ `uniform int uJ;
        uniform float uTip,uTop;
        out vec3 vP;
        out vec4 vK;
        out float vZ;
        flat out float vI;
        void main(){
          float id=float(gl_InstanceID),k=id/${SL - 1}.-.5;
          float s=position.x,a=pow(position.y,1.35)*.46;
          float t0=max(uTime-a,uCut);
          a=uTime-t0;
          vec3 p,pb;
          vec4 q,qb;
          vec2 w,wb;
          at(t0,uJ,p,q,w);
          float y=mix(uTip,uTop,s);
          vec3 o=p+qr(q,vec3(0.,y,0.));
          at(max(t0-.008,uCut),uJ,pb,qb,wb);
          vec3 v=(o-pb-qr(qb,vec3(0.,y,0.)))/.008;
          float sp=length(v);
          vec3 ax=qr(q,vec3(0.,1.,0.)),n=normalize(cross(ax,v+vec3(1e-4,2e-4,0.)));
          float ar=arc(t0,uJ);
          // gas keeps a little of the speed it was born with, spreads sideways and rises
          vec3 c=o+v*.035*(1.-exp(-6.*a))+vec3(uWind*.35,1.05,0.)*a*a*1.3;
          vec4 h=nz(vec2(y*.21+k*.31,ar*.11+k*.17)),g=nz(vec2(y*.55-k*.2,ar*.29+.4+k*.23));
          c+=n*(k*(.035+.95*a)+(h.r-.5)*a*1.9);
          c+=ax*((g.r-.5)*a*1.5);
          c+=normalize(v+1e-4)*((g.g-.5)*a*1.1);
          float ps=spd(t0,uJ);
          vK=vec4(s,a/.46,ar,smoothstep(4.,17.,ps)*smoothstep(.10,.60,w.x)*smoothstep(1.2,6.,sp));
          vI=id;
          vP=c;
          vec4 cp=viewMatrix*vec4(c.x,c.y*uMirror,c.z,1.);
          vZ=-cp.z;
          gl_Position=projectionMatrix*cp;
        }`;
  const SH_F =
    SOFT +
    LAW +
    /*glsl*/ `uniform float uTip,uTop;
      in vec3 vP;
      in vec4 vK;
      in float vZ;
      flat in float vI;
      void main(){
        float a=vK.y,y=mix(uTip,uTop,vK.x);
        vec2 q=vec2(y,vK.z);
        float o1=vI*.373;
        vec2 w1=nz(q*.12+o1+uTime*.05).rg-.5,w2=nz(q*.37+o1*1.7-uTime*.11).rg-.5;
        q+=w1*(.10+1.5*a)+w2*(.04+.55*a);
        float n=nz(vec2(q.x*.55,q.y*.045)+o1).r*.46+nz(vec2(q.x*1.5,q.y*.13)+o1*2.3).r*.32+nz(vec2(q.x*3.7,q.y*.42)+o1*3.1).r*.22;
        float fil=nz(vec2(q.x*.9,q.y*.10)+o1*1.3).g;
        float th=mix(uJ==2?.41:.36,.62,pow(a,.62)),d=smoothstep(th,th+.21,n+.05*fil);
        d*=smoothstep(0.,.05+.12*w2.x+.06,vK.x)*smoothstep(1.,.45,vK.x)*smoothstep(1.,.55,a)*vK.w;
        vec3 N=cross(dFdx(vP),dFdy(vP));
        float ed=abs(dot(normalize(N+1e-9),normalize(uCam-vP)));
        float th2=min(1./max(ed,.22),3.2);
        float t=sat(d*mix(1.,.50,pow(a,.7))*(.72+.45*fil)),so=d*smoothstep(.10,.6,a)*.9;
        float al;
        vec3 am;
        vec3 em=burn(t*t*.92,so*so,.55,al,am);
        float k=soft(vZ,.12)*smoothstep(-.04,.08,vP.y);
        al*=k*.6;
        o0=vec4(em*uGain*k*(uJ==2?.13:uJ==1?.21:.19)*th2*(1.-al*.3)+am*al,al);
      }`;
  // ---- fire. mode 0 licks that live on the blade, mode 1 streamers torn off by speed
  const FL_V = (mode) =>
    VW +
    TR(track.N) +
    /*glsl*/ `uniform int uJ;
      uniform float uTip,uTop,uLen,uWid,uOut;
      out vec2 vU;
      out vec4 vK;
      out float vZ,vH;
      flat out float vI;
      void main(){
        float i=float(gl_InstanceID);
        float L=${mode ? 'mix(.13,.33,h11(i*1.31))' : 'mix(.55,1.5,h11(i*1.31))'},ph=h11(i*2.17)*L;
        float n=floor((uTime-ph)/L),tb=n*L+ph,a=(uTime-tb)/L;
        vec3 h=h31(i*3.1+n*17.7);
        vec3 h2=h31(i*7.7+n*5.3);
        float tq=${mode ? 'max(tb,uCut)' : 'uTime'};
        vec3 p,pb;
        vec4 q,qb;
        vec2 w,wb;
        at(tq,uJ,p,q,w);
        float sp=smoothstep(${mode ? '5.,24.' : '70.,24.'},w.y);
        float y=mix(uTip,uTop,${mode ? 'pow(h.x,1.3)*.62' : 'h.x*.96'});
        float sd=h.y<.5?-1.:1.;
        vec3 lo=vec3(${mode ? '(h.y-.5)*uWid*.5' : 'sd*uWid*(.15+.32*h2.x)'},y,0.);
        vec3 o=p+qr(q,lo);
        float bk=${mode ? '.012' : '.026'};
        at(max(tq-bk,uCut),uJ,pb,qb,wb);
        vec3 v=(o-pb-qr(qb,lo))/bk;
        ${mode ? 'if(tb<uCut)v=vec3(0.);' : ''}float vl=length(v);
        if(vl>46.)v*=46./vl;
        float pw=w.x;
        vec3 c=o;
        vec3 sx=qr(q,vec3(sd,0.,0.));
        ${mode ? `c+=v*.05*(1.-exp(-5.*a*L))/5.+vec3(uWind*.35,.9,0.)*a*L*a*L;vec3 up=-v*.12+vec3((h2.x-.5),.55+1.2*a,(h2.y-.5))*(.5+1.*a);` : `vec3 up=vec3(uWind*.45,1.25,0.)+sx*(.20+.75*h2.y*h2.y)*uOut+vec3(0.,0.,(h2.z-.5)*.5)-v*.050;up.x+=sin(uTime*2.3+i)*.10;`}vec3 dir=normalize(up);
        float s=uLen*mix(${mode ? '.40,1.2,h.z*h.z' : '.26,1.42,h.z*h.z*h.z'})*(${mode ? 'sp*smoothstep(.10,.55,pw)*(.40+.60*pw)*(.55+.45*h2.z)*min(1.9,.40+vl*.048)*(.8+.4*a)' : '(.22+.90*pw)*mix(.45,1.,sp)*smoothstep(0.,.22,a)*(.85+.25*a)'});
        if(${mode ? 'tb<uCut-.05' : 'h2.x>pw*1.35+.06'})s=0.;
        if(s<.004){
          gl_Position=vec4(2.,2.,2.,1.);
          return;
        }
        vec3 cv=normalize(uCam-c);
        vec3 rt=normalize(cross(dir,cv));
        float fl=fract(h2.x*7.)<.5?-1.:1.;
        vec3 P=c+rt*position.x*s*${mode ? '.40' : '.60'}*fl+dir*(position.y*1.10-.10)*s;
        P+=cv*(h2.y-.93)*.32;
        vU=vec2(position.x+.5,position.y);
        vI=floor(fract(h.y*13.)*3.999);
        vK=vec4(a,pw,mod(uTime*46.+h2.z*48.,48.),h2.y);
        vec4 cp=viewMatrix*vec4(P.x,P.y*uMirror,P.z,1.);
        vZ=-cp.z;
        vH=P.y;
        gl_Position=projectionMatrix*cp;
      }`;
  const FL_F = (mode) =>
    SOFT +
    LAW +
    /*glsl*/ `uniform sampler2DArray tF;
      in vec2 vU;
      in vec4 vK;
      in float vZ,vH;
      flat in float vI;
      void main(){
        vec2 u=vec2((vI+clamp(vU.x,.01,.99))/${NV}.,vU.y);
        float f0=floor(vK.z);
        vec4 d=mix(texture(tF,vec3(u,f0+48.)),texture(tF,vec3(u,mod(f0+1.,48.)+48.)),vK.z-f0);
        float t=d.x*d.x,s=d.y*d.y;
        float life=smoothstep(0.,.10,vK.x)*smoothstep(1.,.70,vK.x)*${mode ? 'smoothstep(.04,.50,vU.y)*smoothstep(1.,.55,vU.y)*1.25' : 'smoothstep(0.,.14,vU.y)*smoothstep(1.,.62,vU.y)'}*smoothstep(0.,.24,vU.x)*smoothstep(1.,.76,vU.x),k=soft(vZ,.18)*life*smoothstep(-.05,.10,vH);
        float al;
        vec3 am;
        vec3 em=burn(t,s,${mode ? '.6' : '1.'},al,am)${mode ? '*(uJ==2?.30:.42)' : ''};
        al*=k;
        o0=vec4(em*uGain*k*(1.-al*.35)+am*al,al);
      }`;
  X.fire = [0, 1, 2].map((j) =>
    [0, 1].map((m) => {
      const n = m ? [90, 120, 130][j] : [150, 95, 120][j];
      return add(
        en.gas,
        quadG(n),
        fxMat(FL_V(m), FL_F(m), {
          ...gasU,
          ...tr,
          tF: { value: en.fire },
          uJ: { value: j },
          uTip: { value: TIP[j] * 0.98 },
          uTop: { value: TOP[j] * (j === 0 ? 0.7 : 0.45) },
          uLen: { value: [1.25, 0.8, 1.0][j] },
          uWid: { value: [0.42, 0.07, 0.1][j] },
          uOut: { value: [0.55, 0.55, 0.7][j] },
          uGain: { value: 1 },
          uSmk: { value: 1 },
        }),
        1 + j,
      );
    }),
  );
  {
    const g0 = [];
    for (let i = 0; i < SU; i++)
      for (let j = 0; j < SV; j++)
        for (const [a, b] of [
          [0, 0],
          [1, 0],
          [1, 1],
          [0, 0],
          [1, 1],
          [0, 1],
        ])
          g0.push((i + a) / SU, (j + b) / SV, 0);
    X.sheet = [0, 1, 2].map((j) => {
      const g = new T.InstancedBufferGeometry();
      g.setAttribute('position', new T.Float32BufferAttribute(g0, 3));
      g.instanceCount = SL;
      return add(
        en.gas,
        g,
        fxMat(SH_V, SH_F, {
          ...gasU,
          ...tr,
          uJ: { value: j },
          uTip: { value: TIP[j] * 0.99 },
          uTop: { value: TOP[j] * (j === 0 ? 0.9 : 0.8) },
          uGain: { value: 1 },
          uSmk: { value: 1 },
        }),
        1 + j,
      );
    });
  }
  // ---- embers and ash
  const EM_V =
    VW +
    STREAK +
    TR(track.N) +
    /*glsl*/ `uniform int uJ;
      uniform float uTip,uTop;
      out vec2 vU;
      out vec4 vC;
      out float vH;
      vec3 path(vec3 c,vec3 v,float a,vec3 h){
        vec3 p=c+v*(1.-exp(-2.6*a))/2.6+vec3(uWind*.5,.62+.7*h.x,.0)*a*a*.7;
        p+=vec3(sin(a*5.+h.y*40.)+sin(a*11.+h.z*31.)*.4,sin(a*7.+h.x*23.)*.5,cos(a*6.+h.z*37.))*.10*a;
        return p;
      }
      void main(){
        float i=float(gl_InstanceID),L=mix(.5,1.7,h11(i*1.9)),ph=h11(i*2.3)*L,n=floor((uT1-ph)/L),tb=n*L+ph,a=uT1-tb;
        vec3 h=h31(i*3.3+n*11.1),h2=h31(i*5.9+n*7.7);
        vec3 p,p1;
        vec4 q,q1;
        vec2 w,w1;
        float tq=max(tb,uCut);
        float e=at(tq,uJ,p,q,w),e1=at(uT1,uJ,p1,q1,w1);
        vec3 o=qr(q,vec3((h.y-.5)*.1,mix(uTip,uTop,h.x),(h.z-.5)*.1));
        vec3 pb;
        vec4 qb;
        vec2 wb;
        at(max(tq-.012,uCut),uJ,pb,qb,wb);
        vec3 v=(p+o-pb-qr(qb,vec3((h.y-.5)*.1,mix(uTip,uTop,h.x),(h.z-.5)*.1)))/.012;
        v=v*.10+(h2-.5)*1.3;
        float on=step(h2.z,(.10+w.x*.9+smoothstep(6.,30.,w.y))*(uJ==0?.45:1.));
        if(on<.5){
          gl_Position=vec4(2.,2.,2.,1.);
          return;
        }
        vec3 A=path(p+o,v,a,h),B=path(p+o,v,max(a-uSht-.003,0.),h);
        float D=length(uCam-A),l,r=mix(.0022,.0075,h2.x*h2.x),mw=D*.00042,W=max(r,mw)+uGapW*abs(1.-D/uFoc);
        vec3 P=stk(A,B,position.xy,W,l);
        float k=1.-a/L;
        vC=vec4(uJ==0?mix(vec3(.5,.55,.9),vec3(1.,.98,1.),k):uJ==1?mix(vec3(.9,.03,.02),vec3(1.,.30,.10),k*k):mix(vec3(.01,.12,1.),vec3(.25,.75,1.),k),1.);
        float tw=.55+.45*sin(uT1*(9.+h.x*20.)+i);
        vC.rgb*=(uJ==2?30.:uJ==0?8.:22.)*k*tw*r*r/(W*W)*min(1.,2.*W/(l+2.*W)*1.6);
        vU=vec2(position.x*2.,position.y*2.-1.);
        vH=(l*.5+W)/W;
        gl_Position=A.y<.0?vec4(2.,2.,2.,1.):projectionMatrix*vec4(P,1.);
      }`;
  X.embers = [0, 1, 2].map((j) =>
    add(
      en.fine,
      quadG([260, 200, 260][j]),
      fxMat(
        EM_V,
        `in vec2 vU;
          in vec4 vC;
          in float vH;
          void main(){
            float d=length(vec2(vU.x,max(abs(vU.y)*vH-(vH-1.),0.)));
            float a=smoothstep(1.,.62,d);
            o0=vec4(vC.rgb*a,0.);
          }`,
        { ...tr, uJ: { value: j }, uTip: { value: TIP[j] }, uTop: { value: TOP[j] * 0.5 } },
      ),
      5,
    ),
  );
  // ---- hits: hot steel, thrown water, spray
  const ev = {
    uEv: { value: Array.from({ length: NEV }, () => new T.Vector4(0, 0, 0, -1)) },
    uEd: { value: Array.from({ length: NEV }, () => new T.Vector4()) },
    uEc: { value: Array.from({ length: NEV }, () => new T.Vector4()) },
  };
  X.ev = ev;
  const EVU = `uniform vec4 uEv[${NEV}],uEd[${NEV}],uEc[${NEV}];
    \n`;
  const NS = 520;
  X.sparks = add(
    en.fine,
    quadG(NEV * NS),
    fxMat(
      VW +
        STREAK +
        EVU +
        /*glsl*/ `out vec2 vU;
          out vec3 vC;
          out float vH;
          vec3 path(vec3 o,vec3 v,float a,float k){
            vec3 p=o+v*(1.-exp(-k*a))/k;
            p.y-=9.*(a/k-(1.-exp(-k*a))/(k*k));
            return p;
          }
          void main(){
            int id=gl_InstanceID/${NS},m=gl_InstanceID%${NS};
            float i=float(m);
            vec4 e=uEv[id],d=uEd[id];
            float a=e.w;
            vec3 h=h31(i*3.7+float(id)*.0+floor(d.w*77.)),g=h31(i*9.1+floor(d.w*31.));
            float L=mix(.10,1.05,h.z*h.z)*(.6+.5*d.w);
            if(a<=0.||a>L+uSht||uEc[id].w>1.5||i>float(${NS})*min(1.,.18+.5*d.w)){
              gl_Position=vec4(2.,2.,2.,1.);
              return;
            }
            vec3 u=normalize(normalize(d.xyz)*mix(.15,1.5,h.x)+(vec3(h.y,g.x,g.y)-.5)*2.3);
            float sp=mix(1.2,25.,pow(g.z,3.2))*(.5+.55*d.w),k=mix(2.2,5.5,h.y);
            float a1=min(a,L),a0=max(a-uSht,0.);
            vec3 A=path(e.xyz,u*sp,a1,k),B=path(e.xyz,u*sp,a0,k);
            float D=length(uCam-A),l,r=mix(.0016,.0055,g.x*g.x),W=max(r,D*.00040)+uGapW*abs(1.-D/uFoc);
            vec3 P=stk(A,B,position.xy,W,l);
            float T0=1.-a1/L;
            vec3 col=mix(vec3(1.,.10,.012),mix(vec3(1.,.44,.12),vec3(1.,.84,.55),smoothstep(.45,1.,T0)),smoothstep(0.,.5,T0));
            col=mix(col,col*uEc[id].rgb*1.4,.42);
            vC=col*(20.+210.*T0*T0*T0)*(.25+1.5*h31(i*5.3).y*h31(i*5.3).y)*(r*r)/(W*W)*min(1.,(2.*W+.02)/(l+2.*W))*smoothstep(L,L*.7,a1);
            vH=(l*.5+W)/W;
            vU=vec2(position.x*2.,position.y);
            gl_Position=A.y<.0?vec4(2.,2.,2.,1.):projectionMatrix*vec4(P,1.);
          }`,
      `in vec2 vU;
        in vec3 vC;
        in float vH;
        void main(){
          float d=length(vec2(vU.x,max(abs(vU.y*2.-1.)*vH-(vH-1.),0.)));
          float a=smoothstep(1.,.5,d)*mix(1.,smoothstep(0.,.55,vU.y)*1.3,smoothstep(1.5,5.,vH));
          o0=vec4(vC*a,0.);
        }`,
      ev,
    ),
    6,
  );
  const ND = 2600;
  X.drops = add(
    en.fine,
    quadG(3 * ND),
    fxMat(
      VW +
        `uniform vec4 uWe[3],uWd[3];
          \n` +
        /*glsl*/ `out vec2 vU;
          out vec3 vX,vR,vP;
          out float vA,vE;
          void main(){
            int id=gl_InstanceID/${ND};
            float i=float(gl_InstanceID%${ND});
            vec4 e=uWe[id],d=uWd[id];
            float a=e.w;
            vec3 h=h31(i*3.7+7.*float(id)),g=h31(i*9.1);
            float pw=d.w;
            float an=h.x*6.2832,fg=nz(vec2(h.x*1.7+e.x,.37+e.z*.1)).r,del=h.y*.16*pw;
            a-=del;
            float jet=step(.80,h.z);
            float up=mix(mix(1.0,3.9,smoothstep(.38,.62,fg))*mix(.35,1.,g.x),mix(1.5,6.4,g.x*g.x),jet)*sqrt(pw)*mix(1.2,1.95,smoothstep(1.2,2.1,pw))*(1.-.45*h.y),ou=mix(mix(1.1,2.5,g.z)*(.6+.7*fg),.28*g.z,jet)*sqrt(pw);
            vec3 v=vec3(cos(an)*ou,up,sin(an)*ou)+vec3(d.x,0.,d.z)*1.5*g.z;
            vec3 o=vec3(e.x+cos(an)*.10*pw,.0,e.z+sin(an)*.10*pw);
            vec3 A=o+v*a-vec3(0,4.9*1.9*a*a,0);
            if(a<=0.||A.y<-.02||pw<=0.||a>.28+.55*pw+.2*h.x||i>float(${ND})*min(1.,.12+.62*pw)){
              gl_Position=vec4(2.,2.,2.,1.);
              return;
            }
            vec3 w=v-vec3(0,9.8*1.9*a,0);
            float s=length(w);
            vec3 dr=w/s;
            float r=mix(.0020,.0075,pow(g.y,5.))*(.7+.4*pw);
            float D=length(uCam-A);
            float W=max(r,D*.00045)+uGapW*abs(1.-D/uFoc);
            float l=s*uSht*.5+W*(1.+.10*s);
            vec3 cv=normalize(uCam-A),rt=normalize(cross(dr,cv));
            vP=A+dr*(position.y*2.-1.)*l+rt*position.x*2.*W;
            vU=vec2(position.x*2.,position.y*2.-1.);
            vX=rt;
            vR=dr;
            vA=min(1.,r*r/(W*W))*min(1.,1.8*W/(l));
            vE=W/l;
            gl_Position=wp(vec4(vP,1.));
          }`,
      /*glsl*/ `in vec2 vU;
        in vec3 vX,vR,vP;
        in float vA,vE;
        void main(){
          float r2=dot(vU,vU);
          if(r2>1.)discard;
          vec3 V=normalize(uCam-vP);
          vec3 N=normalize(vX*vU.x+vR*vU.y*.7+V*sqrt(max(0.,1.-r2)));
          float f=.03+.97*pow(1.-max(dot(N,V),0.),4.);
          vec3 c=env(reflect(-V,N),.1)*f+env(refract(-V,N,.75),.1)*(1.-f)*.92;
          vec3 H=normalize(uKd+V);
          c+=uKc*ggx(max(dot(N,H),0.),.05)*.05+uKc*hg(dot(-V,uKd),.75)*.07;
          for(int k=0;k<3;k++)if(uLa[k].w>0.){
            vec3 A=uLa[k].xyz,B=uLb[k].xyz,d=B-A;
            vec3 q=A+d*sat(dot(vP-A,d)/dot(d,d))-vP;
            float l=length(q)+.08;
            c+=uLc[k]*uLa[k].w*length(d)/(l*(l+1.))*.35;
          }
          float a=smoothstep(1.,.75,r2)*vA;
          a*=.6*smoothstep(.8,2.6,length(uCam-vP));
          o0=vec4(c*a,a*.30);
        }`,
      { uWe: { value: [0, 1, 2].map(() => new T.Vector4(0, 0, 0, -1)) }, uWd: { value: [0, 1, 2].map(() => new T.Vector4()) } },
    ),
    4,
  );
  // spray, steam, dust: slow gas puffs seen against the light
  const NP = 90;
  X.mist = add(
    en.gas,
    quadG(4 * NP),
    fxMat(
      VW +
        `uniform vec4 uPe[4],uPd[4];
          \n` +
        /*glsl*/ `out vec2 vU;
          out float vA,vZ,vF,vH,vD;
          flat out float vI;
          out vec3 vP;
          void main(){
            int id=gl_InstanceID/${NP};
            float i=float(gl_InstanceID%${NP});
            vec4 e=uPe[id],d=uPd[id];
            float a=e.w;
            vec3 h=h31(i*3.7+float(id)*3.),g=h31(i*9.1);
            float L=mix(.40,.95,h.z);
            if(a<=0.||a>L||d.w<=0.){
              gl_Position=vec4(2.,2.,2.,1.);
              return;
            }
            float k=a/L,an=h.x*6.2832,sp=mix(1.,9.,g.x)*sqrt(d.w);
            float ring=d.y;
            float r=sp*(1.-exp(-a*2.6))/2.6;
            vec3 c=e.xyz+vec3(cos(an)*r,mix((1.6+3.4*g.y)*sqrt(d.w)*(1.-exp(-a*2.2))/2.2-.55*a*a,.08+.25*g.y,ring),sin(an)*r);
            float s=mix(.25,.85,h.y)*(1.+.9*g.x)*(.5+1.7*sqrt(k))*sqrt(d.w)*mix(1.,1.3,ring);
            vec3 cv=normalize(uCam-c);
            float ro=(h.x-.5)*3.+a*(g.z-.5)*1.2;
            vec3 R=normalize(cross(vec3(0,1,0),cv)),Y=cross(cv,R);
            vec2 q=rot(ro)*vec2(position.x,position.y-.5);
            vP=c+(R*q.x+Y*q.y*mix(1.,.55,ring))*s*1.6;
            vU=vec2(position.x+.5,position.y);
            vI=floor(h.y*3.999);
            vF=mix(.42,.86,k);
            vA=smoothstep(0.,.08,k)*pow(1.-k,1.7)*mix(1.35,.30,smoothstep(.05,.9,g.x))*mix(.026,.032,ring)*(.35+.65*d.w);
            vH=vP.y;
            vec4 cp=viewMatrix*vec4(vP.x,vP.y*uMirror,vP.z,1.);
            vZ=-cp.z;
            gl_Position=projectionMatrix*cp;
          }`,
      SOFT +
        /*glsl*/ `uniform sampler2DArray tF;
          in vec2 vU;
          in float vA,vZ,vF,vH;
          flat in float vI;
          in vec3 vP;
          void main(){
            float f=vF*${NF - 1}.;
            vec2 u=vec2((vI+clamp(vU.x,.01,.99))/${NV}.,vU.y);
            float f0=floor(f);
            float s=mix(texture(tF,vec3(u,f0)).y,texture(tF,vec3(u,f0+1.)).y,f-f0);
            s*=s;
            vec2 q=vU*2.-1.;
            s*=smoothstep(1.,.3,length(q));
            float a=sat(s*2.2)*vA*soft(vZ,.5)*smoothstep(-.05,.15,vH);
            vec3 V=normalize(uCam-vP);
            vec3 c=irr(vec3(0,1,0))*.8+uKc*shadow(vP,vec3(0.))*(hg(dot(-V,uKd),.70)*.9+.05);
            for(int k=0;k<3;k++)if(uLa[k].w>0.){
              vec3 A=uLa[k].xyz,B=uLb[k].xyz,d=B-A;
              vec3 w=A+d*sat(dot(vP-A,d)/dot(d,d))-vP;
              float l=length(w)+.25;
              c+=uLc[k]*uLa[k].w*length(d)/(l*(l+1.))*.16;
            }
            for(int k=0;k<4;k++)if(uHp[k].w>0.){
              vec3 w=uHp[k].xyz-vP;
              c+=uHc[k]*uHp[k].w/(dot(w,w)+.3)*.05;
            }
            o0=vec4(c*a,a);
          }`,
      {
        ...gasU,
        tF: { value: en.fire },
        uPe: { value: Array.from({ length: 4 }, () => new T.Vector4(0, 0, 0, -1)) },
        uPd: { value: Array.from({ length: 4 }, () => new T.Vector4()) },
      },
    ),
    0,
  );
  // ---- rain, lit from behind
  X.rain = add(
    en.fine,
    quadG(9000),
    fxMat(
      VW +
        STREAK +
        /*glsl*/ `uniform float uRain;
          out vec2 vU;
          out vec3 vC;
          out float vH;
          void main(){
            float i=float(gl_InstanceID);
            uvec4 hv=uvec4(gl_InstanceID)*uvec4(1664525u,22695477u,1103515245u,2654435761u)+uvec4(1013904223u,1u,12345u,97u);
            hv^=hv>>16;
            hv*=0x7feb352du;
            hv^=hv>>15;
            hv*=0x846ca68bu;
            hv^=hv>>16;
            vec4 hf=vec4(hv>>8)/16777216.;
            vec3 h=hf.xyz;
            if(hf.w>uRain){
              gl_Position=vec4(2.,2.,2.,1.);
              return;
            }
            float z=mix(9.,30.,step(3000.,i));
            vec3 bx=vec3(z,mix(8.,17.,step(3000.,i)),z);
            float vv=mix(15.,21.,h.x);
            vec3 v=vec3(1.6+uWind*5.,-vv,.4);
            vec3 c=mod(h*bx+vec3(1.6*uT1+uWdX*5.,-vv*uT1,.4*uT1)-uCam+bx*.5,bx)+uCam-bx*.5;
            vec3 A=c,B=c-v*(uSht+.0012);
            if(A.y<0.){
              gl_Position=vec4(2.,2.,2.,1.);
              return;
            }
            float D=length(uCam-A);
            vec3 cv=normalize(uCam-A);
            float r=.0021,W=max(r,D*.00032)+uGapW*abs(1.-D/uFoc),l;
            vec3 P=stk(A,B,position.xy,W,l);
            vH=(l*.5+W)/W;
            float wp=W/D*projectionMatrix[1][1]*540.;
            if(wp>4.2){
              gl_Position=vec4(2.,2.,2.,1.);
              return;
            }
            vC=(uKc*(hg(dot(-cv,uKd),.80)*.75+.012)+irr(vec3(0,1,0))*.35)*r/W*min(1.,.012/l*2.)*smoothstep(.8,2.6,D)*(1.-smoothstep(1.,4.2,wp));
            for(int k=0;k<3;k++)if(uLa[k].w>0.){
              vec3 a=uLa[k].xyz,b=uLb[k].xyz,q=b-a;
              vec3 w=a+q*sat(dot(A-a,q)/dot(q,q))-A;
              float m=length(w)+.2;
              vC+=uLc[k]*uLa[k].w*length(q)/(m*(m+1.))*.05*r/W;
            }
            for(int k=0;k<4;k++)if(uHp[k].w>0.){
              vec3 w=uHp[k].xyz-A;
              vC+=uHc[k]*uHp[k].w/(dot(w,w)+.3)*.03*r/W;
            }
            vU=vec2(position.x*2.,position.y);
            gl_Position=projectionMatrix*vec4(P,1.);
          }`,
      `in vec2 vU;
        in vec3 vC;
        in float vH;
        void main(){
          float y=abs(vU.y*2.-1.),x=vU.x*vU.x;
          o0=vec4(vC*exp(-x*3.5)*(1.-x)*(1.-smoothstep(.35,1.,y))*2.3,0.);
        }`,
      { uRain: { value: 0 } },
    ),
    3,
  );
  // ---- lightning crawling on the blue blade, and the great bolt
  {
    const NB = 12,
      SG = 150,
      p = [],
      g = new T.InstancedBufferGeometry();
    for (let i = 0; i < SG; i++)
      for (const [x, y] of [
        [-1, i],
        [1, i],
        [1, i + 1],
        [-1, i],
        [1, i + 1],
        [-1, i + 1],
      ])
        p.push(x, y / SG, 0);
    g.setAttribute('position', new T.Float32BufferAttribute(p, 3));
    g.instanceCount = NB;
    X.bolts = add(
      en.fine,
      g,
      fxMat(
        VW +
          TR(track.N) +
          /*glsl*/ `uniform float uAmt,uTip,uTop,uBig;
            uniform vec3 uGo;
            out vec2 vU;
            out vec3 vC;
            vec3 jag(float s,float sd,float L){
              vec3 o=vec3(0.);
              float w=L>6.?.13:.22,f=L>6.?3.7:3.;
              for(int i=0;i<7;i++){
                float x=s*f,k=floor(x);
                o+=w*mix(h31(k+sd+float(i)*9.)-.5,h31(k+1.+sd+float(i)*9.)-.5,x-k);
                w*=.58;
                f*=2.13;
              }
              return o*L*(1.-pow(abs(s*2.-1.),6.));
            }
            void main(){
              int id=gl_InstanceID;
              float i=float(id);
              float tk=floor(uTime*24.+.01),sd=i*31.7+tk*7.13;
              vec3 h=h31(sd),p;
              vec4 q;
              vec2 w;
              at(max(tk/24.,uCut),2,p,q,w);
              bool big=id<5;
              vec3 a,b;
              float I=1.;
              if(big){
                a=uGo+vec3((h.x-.5)*5.,17.,-3.-h.y*5.);
                b=uGo+vec3((h.z-.5)*.1,0.,0.);
                if(id>0){
                  vec3 h0=h31(tk*7.13);
                  a=uGo+vec3((h0.x-.5)*5.,17.,-3.-h0.y*5.);
                  b=uGo+vec3((h0.z-.5)*.1,0.,0.);
                  float u=.16+.17*i+.1*h.x;
                  a=mix(a,b,u)+jag(u,tk*7.13,length(b-a));
                  b=a+vec3(sign(h.y-.5)*(1.2+3.*h.y),-2.-2.6*h.z,(h.x-.5)*3.);
                  I=.16+.12*h.z;
                }
                I*=uBig;
              } else{
                float u=mix(uTip,uTop,h.x),v=mix(uTip,uTop,sat(h.x+(h.y-.5)*.7));
                a=p+qr(q,vec3(0.,u,0.));
                b=p+qr(q,vec3((h.z-.5)*1.1,v,(h.y-.5)*.8));
                if(h.z>.86&&a.y<6.)b=vec3(a.x+(h.x-.5)*1.6,.0,a.z+(h.y-.5)*1.2);
                I=uAmt*step(h11(sd+3.),uAmt*.55);
              }
              I*=uPh<.16?6.:0.;
              if(I<.01){
                gl_Position=vec4(2.,2.,2.,1.);
                return;
              }
              float L=length(b-a);
              float s=position.y;
              vec3 P=mix(a,b,s)+jag(s,sd,L),P2=mix(a,b,s+.007)+jag(s+.007,sd,L);
              vec3 cv=normalize(uCam-P),d=normalize(P2-P),rt=normalize(cross(d,cv));
              float D=length(uCam-P),r=(big?(id==0?.017:.008):.0024)*(1.-(big&&id==0?.3:.85)*s),W=max(r,D*.0004)*3.;
              P+=rt*position.x*W;
              vU=vec2(position.x,s);
              vC=mix(vec3(.10,.38,1.),vec3(.55,.75,1.),big?.7:.3)*(big?900.:210.)*I*r*3./W*(.45+1.1*h11(floor(s*23.)+sd))*(id>0?1.-.7*s:1.);
              gl_Position=wp(vec4(P,1.));
            }`,
        `in vec2 vU;
          in vec3 vC;
          void main(){
            float x=abs(vU.x);
            float a=smoothstep(.34,.12,x)+.035*exp(-x*3.)*(1.-x);
            o0=vec4(vC*a,0.);
          }`,
        {
          ...tr,
          uAmt: { value: 0 },
          uTip: { value: TIP[2] },
          uTop: { value: TOP[2] * 0.6 },
          uBig: { value: 0 },
          uGo: { value: V() },
        },
      ),
      7,
    );
  }
  return X;
}
// cherry wood that grows out of the black blade when it refuses to break
export function makeBranch(en, world) {
  const R = rng(41),
    pos = [],
    nor = [],
    al = [],
    fl = [];
  const s = 2.5 / 1318;
  const tube = (P, r, g0, g1) => {
    const n = P.length,
      K = 9;
    let up = V(0, 0, 1),
      rings = [],
      len = 0;
    for (let i = 0; i < n; i++) {
      const t = P[Math.min(n - 1, i + 1)]
          .clone()
          .sub(P[Math.max(0, i - 1)])
          .normalize(),
        a = up.clone().cross(t).normalize(),
        b = t.clone().cross(a).normalize();
      up = b;
      if (i) len += P[i].distanceTo(P[i - 1]);
      rings.push(
        Array.from({ length: K + 1 }, (_, k) => {
          const th = (k / K) * TAU,
            w = r[i] * (1 + 0.2 * Math.sin(th * 3 + i * 0.9)),
            d = a.clone().multiplyScalar(Math.cos(th)).addScaledVector(b, Math.sin(th));
          return { p: P[i].clone().addScaledVector(d, w), c: P[i], n: d, a: [r[i], k / K, len, lerp(g0, g1, i / (n - 1))] };
        }),
      );
    }
    for (let i = 0; i < n - 1; i++)
      for (let k = 0; k < K; k++)
        for (const v of [rings[i][k], rings[i][k + 1], rings[i + 1][k + 1], rings[i][k], rings[i + 1][k + 1], rings[i + 1][k]]) {
          pos.push(v.p.x, v.p.y, v.p.z);
          nor.push(v.n.x, v.n.y, v.n.z);
          al.push(...v.a);
        }
  };
  const grow = (p, d, len, r, dep, g0, g1) => {
    const n = 10,
      P = [p.clone()],
      rr = [r];
    let q = p.clone(),
      v = d.clone();
    for (let i = 1; i <= n; i++) {
      v.add(V((R() - 0.5) * 0.8, (R() - 0.35) * 0.7, (R() - 0.5) * 0.8).multiplyScalar(0.62)).normalize();
      q = q.clone().addScaledVector(v, len / n);
      P.push(q);
      rr.push(r * lerp(1, 0.35, i / n));
    }
    rr[n] = 0.0006;
    tube(P, rr, g0, g1);
    if (dep > 0)
      for (let i = 3; i <= n; i++)
        if (R() < (dep > 1 ? 0.55 : 0.22)) {
          const c = 1 + Math.floor(R() * 2.6);
          for (let b = 0; b < c; b++) {
            const o = V(R() - 0.5, R() - 0.3, R() - 0.5).normalize();
            fl.push([P[i].clone().addScaledVector(o, 0.022 + R() * 0.045), o, R(), lerp(g0, g1, i / n)]);
          }
        }
    if (dep < 3) {
      const c = dep === 0 ? 3 : 2;
      for (let k = 0; k < c; k++) {
        const i = Math.floor(lerp(3, n, (k + 1) / c));
        grow(
          P[i],
          v
            .clone()
            .multiplyScalar(0.6)
            .add(V((R() - 0.5) * 1.8, (R() - 0.1) * 1.2, (R() - 0.5) * 1.6))
            .normalize(),
          len * lerp(0.45, 0.72, R()),
          rr[i] * 0.7 + 0.0015,
          dep + 1,
          lerp(g0, g1, i / n),
          Math.min(1, lerp(g0, g1, i / n) + 0.33),
        );
      }
    }
  };
  for (const [y, sx, l, r] of [
    [-0.3, 1, 0.42, 0.011],
    [-0.62, -1, 0.36, 0.01],
    [-0.95, 1, 0.5, 0.013],
    [-1.12, -1, 0.3, 0.009],
    [-1.45, 1, 0.4, 0.011],
    [-1.62, -1, 0.24, 0.008],
    [0.02, -1, 0.24, 0.008],
  ])
    grow(V(sx * 0.012, y, (R() - 0.5) * 0.02), V(sx * 0.9, 0.55, (R() - 0.5) * 0.9).normalize(), l, r, 0, 0, 0.4);
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
  g.setAttribute('aR', new T.Float32BufferAttribute(al, 4));
  const uG = { value: 0 },
    grp = new T.Group();
  grp.matrixAutoUpdate = false;
  const wood = new T.Mesh(
    g,
    mat(
      VW +
        `in vec4 aR;
          out vec3 vW,vN,vL;
          uniform float uGrow;
          void main(){
            vL=position;
            float k=smoothstep(aR.w,aR.w+.16,uGrow*1.2);
            vec3 p=position-normal*aR.x*(1.-k);
            vec4 w=modelMatrix*vec4(p,1.);
            vW=w.xyz;
            vN=mat3(modelMatrix)*normal;
            gl_Position=k<.01?vec4(2.,2.,2.,1.):wp(w);
          }`,
      OUT2 +
        `in vec3 vW,vN,vL;
          void main(){
            vec3 N=normalize(vN),V=normalize(uCam-vW);
            if(dot(N,V)<0.)N=normalize(N-1.02*dot(N,V)*V);
            vec4 a=nz(vL.xy*6.+vL.z*3.),b=nz(vL.xy*17.);
            Mt m=mt(mix(vec3(.012,.009,.010),vec3(.050,.036,.034),a.g*.6+b.g*.4),0.,.62);
            m.r=mix(m.r,.3,uWet*.7);
            N=bump(N,vW,(a.g*.6+b.g*.4)*.006);
            o0=vec4(fog(lit(vW,N,V,m,-1,0.,shadow(vW,N)),vW),1.);
            o1=vec4(N*.5+.5,1.);
          }`,
      { uGrow: uG },
    ),
  );
  wood.frustumCulled = false;
  grp.add(wood);
  const fm = world.flowerMat(1);
  fm.vertexShader = fm.vertexShader
    .replace('out vec2 vU;', 'out vec2 vU;in float aG;uniform float uGrow;')
    .replace('vec3 p=position;', 'float gk=smoothstep(aG+.1,aG+.38,uGrow*1.45);vec3 p=position*gk;');
  fm.uniforms.uGrow = uG;
  const fg = world.flowerGeo.clone();
  fg.setAttribute('aG', new T.InstancedBufferAttribute(new Float32Array(fl.map((f) => f[3])), 1));
  const im = new T.InstancedMesh(fg, fm, fl.length),
    M = new T.Matrix4(),
    Q = new T.Quaternion(),
    q2 = new T.Quaternion();
  fl.forEach(([p, o, r], i) => {
    Q.setFromUnitVectors(V(0, 0, 1), o);
    q2.setFromAxisAngle(V(0, 0, 1), R() * TAU);
    const z = lerp(0.022, 0.04, r);
    M.compose(p, Q.multiply(q2), V(z, z, z));
    im.setMatrixAt(i, M);
  });
  im.frustumCulled = false;
  grp.add(im);
  en.root.add(grp);
  return { grp, uG, n: fl.length };
}
