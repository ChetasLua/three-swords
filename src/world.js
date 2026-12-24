// the place: a shallow lake, cherry trees, a graveyard of rusted swords, petals in the air and on the water
import { T, V, rng, lerp, TAU, clamp } from './util.js';
import { OUT2, VW } from './glsl.js';
import { mat } from './engine.js';
import { Solid } from './build.js';
import { RIPS } from './acting.js';
const NR = 6;
export const WATER_F =
  OUT2 +
  /*glsl*/ `in vec3 vW;
    uniform sampler2D tM;
    uniform mat4 uVP;
    uniform vec4 uRp[${NR}];
    uniform float uChop,uClear;
    vec2 ring(vec2 p,vec4 r){
      float a=r.z;
      if(a<=0.||a>4.)return vec2(0.);
      vec2 d=p-r.xy;
      float l=length(d)+1e-4,c=3.1,w=l-c*a,W=.22+.42*a;
      float e=exp(-w*w/(W*W))*exp(-a*1.15)*smoothstep(.0,.05,a);
      float s=sin(w*(15.-a*3.))*.8+sin(w*(31.-a*5.))*.35;
      float ctr=exp(-l*l*3.)*exp(-a*3.2)*sin(a*17.)*1.1;
      return d/l*(e*s*.55+ctr)*r.w;
    }
    vec2 drops(vec2 p,float s,float k){
      vec2 q=p*s,c=floor(q);
      float r=h21(c+k),T=uTime*1.7+r*9.,n=floor(T),a=fract(T);
      vec2 o=(h22(c+n*3.7+k)-.5)*.45,d=fract(q)-.5-o;
      float l=length(d)+1e-4,w=l-a*.42;
      return d/l*sin(w*62.)*exp(-w*w*380.)*(1.-a)*step(h21(c+n+k*3.),.55*uWet)*smoothstep(.5,.36,l);
    }
    uniform float uGlit;
    void main(){
      vec3 dv=uCam-vW;
      float D=length(dv);
      vec3 V=dv/D;
      vec2 p=vW.xz;
      float far=1./(1.+D*.028);
      float gust=smoothstep(.36,.66,texture(uNz,p*.013+uTime*.004).r);
      float ch=uChop*(.35+1.1*gust);
      vec4 a=texture(uWv,p/14.),b=texture(uWv,(rot(.7)*p)/3.1),c=texture(uWv,(rot(2.1)*p)/1.07+.3);
      vec2 g=a.xy*.070+b.zw*.055+c.zw*.035*far;
      g*=ch*mix(.55,1.,far);
      for(int i=0;i<${NR};i++)g+=ring(p,uRp[i])*.34;
      if(uWet>.01&&D<34.)g+=(drops(p,2.6,1.)+drops(p+.37,4.1,5.)*.8)*.75*uWet*smoothstep(34.,12.,D);
      vec2 j=rn2(7.);
      float sg=.012*ch*(1.-far)+.0025*ch+.0012;
      float r0=sqrt(-2.*log(max(j.x,1e-4)))*sg;
      g+=vec2(cos(j.y*6.2832),sin(j.y*6.2832))*r0;
      vec3 N=normalize(vec3(-g.x,1.,-g.y));
      float nv=dot(N,V);
      if(nv<.02){
        N=normalize(N+V*(.03-nv));
        nv=dot(N,V);
      }
      vec3 R=reflect(-V,N);
      R.y=max(R.y,.004);
      R=normalize(R);
      float F=.02+.98*pow(1.-max(nv,0.),5.);
      float h=mix(3.,26.,sat(D/40.));
      vec3 X=vec3(vW.x+R.x*h,-R.y*h,vW.z+R.z*h);
      vec4 q=uVP*vec4(X,1.);
      vec2 uv=q.xy/q.w*.5+.5;
      float in1=smoothstep(-.06,-.01,uv.x)*smoothstep(1.06,1.01,uv.x)*smoothstep(-.06,-.01,uv.y)*smoothstep(1.,.985,uv.y)*step(0.,q.w);
      vec3 rf=env(R,.05);
      rf=mix(rf,textureLod(tM,uv,sat(D*.02)*1.0).rgb,in1);
      // lake bed: silt, stones and drowned petals under half a metre of cold water
      vec3 rr=refract(-V,N,.75);
      vec2 bp=p+rr.xz/max(-rr.y,.2)*.55;
      float s1=texture(uNz,bp*.31).r,s2=texture(uNz,bp*.9).b,s3=texture(uNz,bp*2.7).g;
      vec3 bed=mix(vec3(.040,.040,.038),vec3(.115,.110,.098),s1)*(.35+.9*s2)*(.6+.7*s3);
      vec3 un=bed*irr(vec3(0,1,0))*exp(-vec3(1.5,.95,.80)*(.8/max(-rr.y,.25)))*uClear+irr(vec3(0,1,0))*vec3(.010,.016,.018);
      for(int i=0;i<3;i++)if(uLa[i].w>0.){
        vec3 A=uLa[i].xyz,B=uLb[i].xyz,d=B-A,m=A+d*sat(dot(vW-A,d)/dot(d,d));
        float l=length(m-vW);
        un+=bed*uLc[i]*uLa[i].w*length(d)/(l*(l+1.))*.12*uClear;
      }
      vec3 col=mix(un,rf,F);
      float sh=shadow(vW,N);
      vec3 H=normalize(uKd+V);
      vec3 Ns=N;
      if(uGlit>0.){
        vec2 w1=texture(uWv,(rot(1.3)*p)/.46+.11).xy,w2=texture(uWv,(rot(.4)*p)/5.3+.7).zw;
        Ns=normalize(N-vec3(w1.x*.055*far+w2.x*.060,0.,w1.y*.055*far+w2.y*.060)*uGlit);
      }
      float al=gaa(Ns,mix(.018+sg*1.6,.011+sg,uGlit));
      vec3 gt=uKc*sh*(.02+.98*pow(1.-max(dot(V,H),0.),5.))*min(ggx(max(dot(Ns,H),0.),al)*vis(max(dot(Ns,uKd),.001),max(nv,.02),al),120.)*max(dot(Ns,uKd),0.)*mix(1.,.20,uGlit);
      gt*=mix(1.,min(1.,19./max(max(gt.r,max(gt.g,gt.b)),1e-4)),uGlit);
      col+=gt;
      for(int i=0;i<4;i++)if(uHp[i].w>0.){
        vec3 q=uHp[i].xyz-vW;
        float d2=dot(q,q)+.05;
        vec3 L=q/sqrt(d2),H=normalize(L+V);
        col+=uHc[i]*uHp[i].w/d2*(.02+.3*pow(1.-max(dot(V,H),0.),5.))*min(ggx(max(dot(N,H),0.),.06),40.)*.4*max(dot(N,L),0.);
      }
      o0=vec4(fog(col,vW),1.);
      o1=vec4(N*.5+.5,1.);
    }`;
const ROUGHV = VW + `out vec3 vW,vN,vL;`;
export function makeWorld(en) {
  const G = {},
    root = en.root;
  // ---- lake
  {
    const g = new T.PlaneGeometry(1800, 1800).rotateX(-Math.PI / 2);
    const m = new T.Mesh(
      g,
      mat(
        `out vec3 vW;
          void main(){
            vec4 w=modelMatrix*vec4(position,1.);
            vW=w.xyz;
            gl_Position=projectionMatrix*viewMatrix*w;
          }`,
        WATER_F,
        {
          tM: { value: null },
          uVP: { value: new T.Matrix4() },
          uRp: { value: Array.from({ length: NR }, () => new T.Vector4(0, 0, -1, 0)) },
          uGlit: { value: 0 },
          uChop: { value: 0.5 },
          uClear: { value: 1 },
        },
      ),
    );
    m.frustumCulled = false;
    m.renderOrder = 50;
    root.add(m);
    en.water = G.water = m;
  }
  // ---- old swords: three patterns, pitted and rusted, standing where they were dropped
  {
    const kinds = [0, 1, 2].map((kd) => {
      const S = new Solid();
      S.s = 1;
      const R = rng(91 + kd * 7);
      const top = [1.42, 1.46, 1.3][kd],
        w0 = [0.06, 0.04, 0.092][kd];
      const sec = [];
      const n = 30;
      for (let i = 0; i <= n; i++) {
        const v = i / n,
          y = lerp(-0.28, top, v);
        const nick = R() > 0.8 ? R() * 0.012 : 0;
        let w = w0 * lerp(0.74, 1, v) - nick;
        const z = 0.0105 * lerp(0.8, 1.25, v),
          bend = kd === 1 ? -0.1 * (1 - v) * (1 - v) + 0.03 : 0;
        const f = w * 0.36,
          fd = kd === 1 ? 1 : 0.42;
        sec.push(
          [
            [-w, 0],
            [-f * 1.25, z],
            [-f * 0.6, z * fd],
            [f * 0.6, z * fd],
            [f * 1.25, z],
            [w, 0],
            [f * 1.25, -z],
            [f * 0.6, -z * fd],
            [-f * 0.6, -z * fd],
            [-f * 1.25, -z],
          ].map((q) => [q[0] + bend, y, q[1]]),
        );
      }
      S.loft(60, sec, { caps: false, edge: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0] });
      const ring = (y, a, b, m = 16, x0 = 0) =>
        Array.from({ length: m }, (_, i) => {
          const t = (i / m) * TAU;
          return [x0 + Math.cos(t) * a, y, Math.sin(t) * b];
        });
      const bx = kd === 1 ? 0.03 : 0;
      if (kd === 1)
        S.loft(
          61,
          [
            ring(top, 0.02, 0.02, 28, bx),
            ring(top, 0.088, 0.084, 28, bx),
            ring(top + 0.004, 0.094, 0.09, 28, bx),
            ring(top + 0.018, 0.094, 0.09, 28, bx),
            ring(top + 0.022, 0.088, 0.084, 28, bx),
            ring(top + 0.022, 0.02, 0.02, 28, bx),
          ],
          { caps: false, smooth: false },
        );
      else {
        const L = [0.27, 0, 0.31][kd],
          arc = [-0.03, 0, 0.09][kd],
          q = [];
        for (let i = 0; i <= 18; i++) {
          const u = (i / 18) * 2 - 1,
            x = u * L,
            y = top + 0.022 + arc * u * u + (kd === 2 ? 0.0 : 0),
            r = lerp(0.026, 0.015, Math.abs(u)) + (Math.abs(u) > 0.9 ? 0.01 : 0);
          q.push(
            Array.from({ length: 10 }, (_, k) => {
              const t = (k / 10) * TAU;
              return [x, y + Math.cos(t) * r, Math.sin(t) * r * 0.8];
            }),
          );
        }
        S.loft(61, q, { smooth: true });
      }
      const gl = [0.4, 0.46, 0.36][kd],
        gs = [];
      for (let i = 0; i <= 26; i++) {
        const v = i / 26,
          b = 0.0195 + 0.004 * Math.sin(v * Math.PI) + 0.0022 * Math.sin(v * TAU * 13);
        gs.push(ring(top + 0.03 + v * gl, b, b * 0.78, 14, bx));
      }
      S.loft(62, gs, { smooth: true, caps: true });
      const py = top + 0.03 + gl;
      S.loft(
        63,
        kd === 1
          ? [ring(py - 0.01, 0.025, 0.02, 14, bx), ring(py + 0.03, 0.026, 0.021, 14, bx), ring(py + 0.036, 0.02, 0.016, 14, bx)]
          : [
              ring(py, 0.014, 0.012),
              ring(py + 0.012, 0.034, 0.024),
              ring(py + 0.036, 0.046, 0.03),
              ring(py + 0.06, 0.036, 0.025),
              ring(py + 0.072, 0.012, 0.01),
            ],
        { smooth: true },
      );
      return S.done();
    });
    const R = rng(7),
      L = [[], [], []];
    let k = 0;
    for (let i = 0; i < 6000 && k < 330; i++) {
      const a = R() * TAU,
        r = 7.5 + 62 * R() ** 1.35,
        x = Math.cos(a) * r,
        z = Math.sin(a) * r - 6;
      if (Math.hypot(x, z) < 7.2 || (z > 1 && Math.abs(x) < 9) || z > 14) continue;
      k++;
      const s = lerp(0.75, 1.55, R() ** 1.6) * (r > 40 ? 1.4 : 1),
        lean = R() < 0.16 ? 1.9 : 1;
      const e = new T.Euler((R() - 0.5) * 0.42 * lean, R() * TAU, (R() - 0.5) * 0.5 * lean),
        M = new T.Matrix4().compose(
          V(x, -R() * 0.42 * s, z),
          new T.Quaternion().setFromEuler(e),
          V(s, s * lerp(0.85, 1.2, R()), s),
        );
      const u = R();
      L[u < 0.56 ? 0 : u < 0.74 ? 1 : 2].push(M);
    }
    const m = mat(
      ROUGHV +
        `in vec4 dat;
          out vec4 vD;
          flat out float vI;
          void main(){
            vL=position;
            vD=dat;
            vI=float(gl_InstanceID);
            vec4 w=modelMatrix*instanceMatrix*vec4(position,1.);
            vW=w.xyz;
            vN=normalize(mat3(modelMatrix)*mat3(instanceMatrix)*normal);
            gl_Position=wp(w);
          }`,
      OUT2 +
        /*glsl*/ `in vec3 vW,vN,vL;
          in vec4 vD;
          flat in float vI;
          void main(){
            if(vW.y<0.)discard;
            int P=int(floor(vD.x+.001));
            vec3 N=normalize(vN),V=normalize(uCam-vW);
            if(dot(N,V)<0.)N=normalize(N-1.02*dot(N,V)*V);
            float D=length(uCam-vW);
            vec2 q=vec2(vL.x+vL.z,vL.y)+vI*1.37;
            vec4 a=nz(q*.7),b=nz(q*3.1),c=nz(q*13.);
            float rs=smoothstep(.34,.62,a.r*.6+b.r*.4+(h11(vI*3.1)-.5)*.22);
            vec3 iron=vec3(.17,.165,.16)*(.5+.8*b.g),rust=mix(vec3(.105,.036,.014),vec3(.26,.105,.036),c.r)*(.55+.8*b.g);
            Mt m=mt(mix(iron,rust,rs),1.-rs,mix(.34+.2*b.r,.86,rs));
            float h=(b.g*.7+c.g*.3)*mix(.0006,.0042,rs)-smoothstep(.7,.9,c.b)*.001;
            float ed=vD.y*smoothstep(.3,.6,b.r);
            m.a=mix(m.a,vec3(.42,.40,.38),ed*.5*(1.-rs));
            m.m=mix(m.m,1.,ed*.5*(1.-rs));
            if(P==62){
              float w=vL.y*150.+atan(vL.z,vL.x)*2.;
              m=mt(mix(vec3(.030,.020,.014),vec3(.075,.052,.036),b.r)*(.55+.45*sin(w)),0.,.78);
              h=sin(w)*.0016+b.g*.0014;
            }
            else if(P==61||P==63){
              m.r=min(m.r+.06,.9);
            }
            // water line: soaked dark steel below, a pale tide mark, then moss
            float wl=vW.y+(a.r-.5)*.10;
            float so=smoothstep(.20,.02,wl);
            m.a*=1.-.55*so;
            m.r=mix(m.r,.16,so*.8);
            float mo=smoothstep(.34,.12,wl)*smoothstep(.42,.60,b.r)*(1.-so*.6);
            m.a=mix(m.a,vec3(.035,.052,.018)*(.5+c.r),mo*.8);
            m.m*=1.-mo;
            m.r=mix(m.r,.9,mo);
            m.r=mix(m.r,m.r*.55,uWet*.8);
            m.a*=1.-.3*uWet;
            N=bump(N,vW,h*smoothstep(30.,6.,D));
            m.ao=.55+.45*smoothstep(0.,.5,vW.y);
            vec3 cc=lit(vW,N,V,m,-1,0.,shadow(vW,N));
            o0=vec4(fog(cc,vW),1.);
            o1=vec4(N*.5+.5,1.);
          }`,
    );
    G.graves = kinds.map((g, i) => {
      const im = new T.InstancedMesh(g, m, L[i].length);
      L[i].forEach((M, j) => im.setMatrixAt(j, M));
      im.frustumCulled = false;
      root.add(im);
      return im;
    });
  }
  // ---- cherry trees
  {
    const R = rng(23),
      pos = [],
      nor = [],
      al = [],
      fl = [];
    const tube = (P, r) => {
      const n = P.length,
        K = r[0] > 0.2 ? 26 : r[0] > 0.08 ? 14 : r[0] > 0.03 ? 8 : 5;
      let up = V(0, 0, 1),
        rings = [];
      let len = 0;
      for (let i = 0; i < n; i++) {
        const t = P[Math.min(n - 1, i + 1)]
          .clone()
          .sub(P[Math.max(0, i - 1)])
          .normalize();
        const a = up.clone().cross(t).normalize(),
          b = t.clone().cross(a).normalize();
        up = b;
        if (i) len += P[i].distanceTo(P[i - 1]);
        const rr = r[i];
        rings.push(
          Array.from({ length: K + 1 }, (_, k) => {
            const th = (k / K) * TAU,
              w =
                rr *
                (1 + 0.13 * Math.sin(th * 3 + i * 0.55) + 0.08 * Math.sin(i * 0.9 + th * 2) + 0.05 * Math.sin(th * 7 - i * 0.8));
            const d = a.clone().multiplyScalar(Math.cos(th)).addScaledVector(b, Math.sin(th));
            return { p: P[i].clone().addScaledVector(d, w), n: d, a: [rr, k / K, len] };
          }),
        );
      }
      for (let i = 0; i < n - 1; i++)
        for (let k = 0; k < K; k++)
          for (const v of [
            rings[i][k],
            rings[i][k + 1],
            rings[i + 1][k + 1],
            rings[i][k],
            rings[i + 1][k + 1],
            rings[i + 1][k],
          ]) {
            pos.push(v.p.x, v.p.y, v.p.z);
            nor.push(v.n.x, v.n.y, v.n.z);
            al.push(...v.a);
          }
    };
    const grow = (p, d, len, r, dep) => {
      const n = dep < 2 ? 16 : dep < 4 ? 9 : 6,
        P = [p.clone()],
        rr = [r];
      let q = p.clone(),
        v = d.clone();
      for (let i = 1; i <= n; i++) {
        v.add(
          V((R() - 0.5) * 0.55, (R() - 0.45) * 0.5, (R() - 0.5) * 0.5).multiplyScalar((dep < 1 ? 0.4 : 0.62) * (9 / n)),
        ).normalize();
        if (dep > 1) v.y += 0.02;
        q = q.clone().addScaledVector(v, len / n);
        P.push(q);
        rr.push(r * lerp(1, 0.5, i / n));
      }
      {
        const e = r * 0.5;
        const P2 = P.concat([q.clone().addScaledVector(v, e * 1.1), q.clone().addScaledVector(v, e * 1.9)]),
          r2 = rr.concat([e * 0.72, 0.002]);
        if (dep > 0) {
          P2.unshift(p.clone().addScaledVector(d, -r * 1.3));
          r2.unshift(r * 0.6);
        }
        tube(P2, r2);
      }
      if (dep >= 2)
        for (let i = 1; i <= n; i++) {
          const c = dep >= 5 ? 5 : dep >= 4 ? 4 : dep >= 3 ? 2 : 1;
          for (let k = 0; k < c; k++)
            if (R() < 0.9) {
              const ce = P[i].clone().add(V(R() - 0.5, R() - 0.5, R() - 0.5).multiplyScalar(0.24)),
                bun = 2 + Math.floor(R() * 4);
              for (let b = 0; b < bun; b++) {
                const o = V(R() - 0.5, R() - 0.62, R() - 0.5).normalize();
                fl.push([ce.clone().addScaledVector(o, 0.05 + R() * 0.09), o, R()]);
              }
            }
        }
      if (dep < 6) {
        const c = dep < 1 ? 4 : dep < 3 ? 3 : 2;
        for (let k = 0; k < c; k++) {
          const i = Math.floor(lerp(n * 0.36, n, (k + 1) / c));
          const w = V((R() - 0.5) * 2, (R() - 0.25) * 1.2, (R() - 0.5) * 1.7).normalize();
          grow(
            P[i],
            v.clone().multiplyScalar(0.72).add(w.multiplyScalar(0.8)).normalize(),
            len * lerp(0.56, 0.8, R()),
            rr[i] * 0.66,
            dep + 1,
          );
        }
      }
    };
    const tr = new T.Group();
    grow(V(0, -0.3, 0), V(-0.36, 1, 0.1).normalize(), 4.4, 0.44, 0);
    grow(V(0.25, -0.3, 0.1), V(0.5, 1, -0.2).normalize(), 3.1, 0.26, 1);
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
    g.setAttribute('aR', new T.Float32BufferAttribute(al, 3));
    const tm = new T.Mesh(
      g,
      mat(
        ROUGHV +
          `in vec3 aR;
            out vec3 vR;
            void main(){
              vR=aR;
              vL=position;
              vec4 w=modelMatrix*vec4(position,1.);
              vW=w.xyz;
              vN=mat3(modelMatrix)*normal;
              gl_Position=wp(w);
            }`,
        OUT2 +
          /*glsl*/ `in vec3 vW,vN,vL,vR;
            void main(){
              if(vW.y<0.)discard;
              vec3 N=normalize(vN),V=normalize(uCam-vW);
              if(dot(N,V)<0.)N=normalize(N-1.02*dot(N,V)*V);
              float D=length(uCam-vW);
              vec2 u=vec2(vR.y*max(1.,floor(vR.x*16.)),vR.z*1.15);
              float plate1=texture(uNz,u*vec2(.5,.55)).g,len=texture(uNz,vec2(u.x*.22,vR.z*2.3)).r,cr=texture(uNz,u*vec2(1.,.28)+.3).b,fi=texture(uNz,u*vec2(3.1,2.3)).g;
              float lent=smoothstep(.60,.70,len)*step(.02,vR.x);
              float h=(plate1*.6+smoothstep(.12,.42,cr)*.7+fi*.18+lent*.35)*.030*min(vR.x*3.2,1.);
              vec3 al=mix(vec3(.034,.027,.024),vec3(.125,.100,.088),plate1*.55+fi*.45);
              al=mix(al,vec3(.19,.145,.120),lent*.55);
              al*=.35+.75*smoothstep(.10,.40,cr);
              float li=smoothstep(.58,.70,texture(uNz,vL.xy*.21+vL.z*.13).r)*smoothstep(-.3,.5,N.y+.35);
              al=mix(al,vec3(.10,.115,.075)*(.5+fi),li*.65);
              Mt m=mt(al,0.,.80);
              float so=smoothstep(.35,.03,vW.y+(plate1-.5)*.2);
              m.a*=1.-.5*max(so,uWet*.7);
              m.r=mix(.82,.30,max(so,uWet*.75));
              N=bump(N,vW,h*smoothstep(60.,14.,D));
              m.ao=mix(.45,1.,smoothstep(.1,.5,cr))*mix(.72,1.,smoothstep(3.,.0,vR.x*4.));
              o0=vec4(fog(lit(vW,N,V,m,-1,0.,shadow(vW,N)),vW),1.);
              o1=vec4(N*.5+.5,1.);
            }`,
      ),
    );
    tm.frustumCulled = false;
    tr.add(tm);
    G.bark = tm.material;
    // blossom: five cupped notched petals with a red throat
    const f = [],
      fu = [];
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * TAU,
        pt = (r, b, z) => [Math.cos(a + b) * r, Math.sin(a + b) * r, z],
        A = [pt(0.05, 0, 0), pt(0.4, -0.5, 0.13), pt(0.44, 0, 0.02), pt(0.4, 0.5, 0.13)],
        B = [pt(0.84, -0.38, 0.3), pt(0.78, 0, 0.16), pt(0.84, 0.38, 0.3)],
        C = [pt(1.0, -0.17, 0.36), pt(0.9, 0, 0.25), pt(1.0, 0.17, 0.36)];
      const u = (p) => Math.hypot(p[0], p[1]);
      const tri = (...q) =>
        q.forEach((p) => {
          f.push(...p);
          fu.push(u(p), i);
        });
      tri(A[0], A[1], A[2]);
      tri(A[0], A[2], A[3]);
      tri(A[1], B[0], B[1]);
      tri(A[1], B[1], A[2]);
      tri(A[2], B[1], B[2]);
      tri(A[2], B[2], A[3]);
      tri(B[0], C[0], C[1]);
      tri(B[0], C[1], B[1]);
      tri(B[1], C[1], C[2]);
      tri(B[1], C[2], B[2]);
    }
    const fg = new T.BufferGeometry();
    fg.setAttribute('position', new T.Float32BufferAttribute(f, 3));
    fg.setAttribute('uv', new T.Float32BufferAttribute(fu, 2));
    fg.computeVertexNormals();
    G.flowerGeo = fg;
    G.flowerMat = (red = 0) =>
      mat(
        ROUGHV +
          `out vec2 vU;
            out float vS;
            void main(){
              vS=h11(float(gl_InstanceID)*1.7);
              vU=uv;
              vec3 p=position;
              p.xy*=rot(sin(uTime*1.7+vS*40.)*.10);
              p.z*=mix(.6,1.9,h11(vS*91.));
              vec4 w=modelMatrix*instanceMatrix*vec4(p,1.);
              w.x+=sin(uTime*1.1+w.y*.6+vS*3.)*.02*(1.+uWind*2.);
              w.z+=sin(uTime*1.3+w.x*.7)*.015;
              vL=p;
              vW=w.xyz;
              vN=normalize(mat3(modelMatrix)*mat3(instanceMatrix)*normal);
              gl_Position=wp(w);
            }`,
        OUT2 +
          /*glsl*/ `in vec3 vW,vN,vL;
            in vec2 vU;
            in float vS;
            uniform float uRed;
            void main(){
              if(vW.y<0.)discard;
              vec3 N=normalize(vN),V=normalize(uCam-vW);
              if(dot(N,V)<0.)N=-N;
              float r=vU.x;
              vec3 a=mix(vec3(.74,.36,.44),vec3(.90,.70,.74),smoothstep(.10,.95,r+(vS-.5)*.7));
              a=mix(a,vec3(.94,.80,.82),smoothstep(.55,1.,vS)*smoothstep(.3,.9,r));
              a=mix(a,vec3(.55,.02,.07),smoothstep(.24,.06,r));
              a=mix(a,mix(vec3(.10,.002,.008),vec3(.44,.040,.075),smoothstep(.0,.9,r+(vS-.5)*.5)),uRed);
              float vn=abs(sin(atan(vL.y,vL.x)*35.));
              a*=.86+.14*vn;
              Mt m=mt(a,0.,.55);
              m.ao=.80;
              float sh=shadow(vW,vec3(0.));
              vec3 c=lit(vW,N,V,m,uRed>.5?1:-1,.45,sh);
              float bk=sat(-dot(N,uKd)*.8+.25);
              c+=a*a*uKc*sh*bk*.42/PI*2.2;
              c+=a*irr(-N)*.28;
              o0=vec4(fog(c,vW),1.);
              o1=vec4(N*.5+.5,1.);
            }`,
        { uRed: { value: red } },
      );
    const im = new T.InstancedMesh(fg, G.flowerMat(0), fl.length),
      M = new T.Matrix4(),
      Q = new T.Quaternion(),
      q2 = new T.Quaternion();
    fl.forEach(([p, o, r], i) => {
      Q.setFromUnitVectors(V(0, 0, 1), o);
      q2.setFromAxisAngle(V(0, 0, 1), R() * TAU);
      const s = lerp(0.034, 0.074, r);
      M.compose(p, Q.multiply(q2), V(s, s, s));
      im.setMatrixAt(i, M);
    });
    im.frustumCulled = false;
    tr.add(im);
    tr.position.set(9.2, 0, -10.5);
    tr.scale.setScalar(1.18);
    root.add(tr);
    G.tree = tr;
    const t2 = tr.clone();
    t2.position.set(-15, 0, -19);
    t2.rotation.y = 2.4;
    t2.scale.setScalar(1.25);
    root.add(t2);
    G.tree2 = t2;
    G.nFl = fl.length;
    G.nTri = pos.length / 9;
  }
  // ---- loose petals: falling, and floating on the lake
  {
    const p = [],
      g = new T.InstancedBufferGeometry(),
      q = [
        [0, -0.5],
        [0.3, -0.12],
        [0.34, 0.18],
        [0.16, 0.5],
        [0, 0.38],
        [-0.16, 0.5],
        [-0.34, 0.18],
        [-0.3, -0.12],
      ];
    const z = (x, y) => x * x * 1.5 + y * y * 0.35;
    for (let i = 0; i < 8; i++) {
      const a = q[i],
        b = q[(i + 1) % 8];
      for (const c of [[0, 0], a, b]) p.push(c[0], c[1], z(c[0], c[1]));
    }
    g.setAttribute('position', new T.Float32BufferAttribute(p, 3));
    g.instanceCount = 1700;
    const m = new T.Mesh(
      g,
      mat(
        ROUGHV +
          /*glsl*/ `uniform vec3 uCen;
            uniform float uRate,uSink;
            out float vS;
            mat3 rz(vec3 a){
              vec3 c=cos(a),s=sin(a);
              return mat3(c.y*c.z,c.y*s.z,-s.y,s.x*s.y*c.z-c.x*s.z,s.x*s.y*s.z+c.x*c.z,s.x*c.y,c.x*s.y*c.z+s.x*s.z,c.x*s.y*s.z-s.x*c.z,c.x*c.y);
            }
            void main(){
              float i=float(gl_InstanceID);
              vec3 h=h31(i*3.7);
              vS=h11(i*9.1);
              vec3 p=position*mix(.035,.060,h11(i*5.3)),c,n=vec3(0,0,1);
              if(gl_InstanceID<1150){
                float r=2.+34.*pow(h.x,.7),a=h.y*6.2832;
                c=vec3(cos(a)*r+uTime*.05,.006,sin(a)*r-6.+sin(uTime*.3+i)*.05);
                mat3 M=rz(vec3(-1.5708+(h.z-.5)*.16,0.,h.z*50.+uTime*.05*(h.x-.5)));
                p=M*p;
                n=M*vec3(0,0,1);
                if(vS<uSink)c.y=-5.;
              }
              else{
                vec3 bx=vec3(26.,9.,22.);
                float fs=.55+.5*h.x;
                c=mod(h*bx+vec3(.55*uTime+uWdX*3.,-fs*uTime,.18*uTime+uWdX)-uCen+bx*.5,bx)+uCen-bx*.5;
                c+=vec3(sin(uTime*1.9+i),sin(uTime*2.7+i*1.7)*.35,cos(uTime*1.6+i*2.1))*.22;
                if(c.y<0.02)c.y=-5.;
                mat3 M=rz(vec3(uTime*(1.5+3.*h.x)+i,uTime*(1.2+2.4*h.y),uTime*(.8+h.z)));
                p=M*p;
                n=M*vec3(0,0,1);
              }
              vL=position;
              vN=n;
              vW=c+p;
              gl_Position=c.y<-1.?vec4(2.,2.,2.,1.):wp(vec4(vW,1.));
            }`,
        OUT2 +
          /*glsl*/ `in vec3 vW,vN,vL;
            in float vS;
            uniform float uRed;
            void main(){
              vec3 N=normalize(vN+vec3(vL.xy*.6,0.)),V=normalize(uCam-vW);
              if(dot(N,V)<0.)N=-N;
              float d=smoothstep(-.5,.5,vL.y);
              vec3 a=mix(vec3(.74,.24,.34),vec3(.93,.70,.74),d*.8+vS*.3);
              a=mix(a,vec3(.62,.03,.07),uRed);
              a*=.88+.12*abs(sin(atan(vL.x,vL.y+.7)*34.));
              Mt m=mt(a,0.,.42);
              float sh=shadow(vW,vec3(0.));
              vec3 c=lit(vW,N,V,m,-1,.4,sh);
              c+=a*a*uKc*sh*sat(-dot(N,uKd)*.8+.3)*.35;
              c+=a*irr(-N)*.25;
              o0=vec4(fog(c,vW),1.);
              o1=vec4(N*.5+.5,1.);
            }`,
        { uCen: { value: V() }, uRate: { value: 1 }, uRed: { value: 0 }, uSink: { value: 0 } },
      ),
    );
    m.frustumCulled = false;
    root.add(m);
    G.petals = m;
  }
  G.rip = (t) => {
    const a = RIPS.filter((r) => t - r[0] >= 0 && t - r[0] < 4)
        .sort((x, y) => y[3] * Math.exp(-(t - y[0])) - x[3] * Math.exp(-(t - x[0])))
        .slice(0, NR),
      v = G.water.material.uniforms.uRp.value;
    for (let i = 0; i < NR; i++) a[i] ? v[i].set(a[i][1], a[i][2], t - a[i][0], a[i][3]) : v[i].set(0, 0, -1, 0);
  };
  return G;
}
// how much open sky each vertex sees, measured by looking at the blade from 72 sides
export function bakeAO(en, g) {
  g.computeBoundingSphere();
  const { center: c, radius: R } = g.boundingSphere,
    n = g.attributes.position.count,
    W = 512,
    H = Math.ceil(n / W),
    r = en.r;
  const dt = new T.DepthTexture(1024, 1024, T.FloatType),
    D = new T.WebGLRenderTarget(1024, 1024, { depthTexture: dt, depthBuffer: true }),
    A = new T.WebGLRenderTarget(W, H, {
      type: T.FloatType,
      minFilter: T.NearestFilter,
      magFilter: T.NearestFilter,
      depthBuffer: false,
    });
  const cam = new T.OrthographicCamera(-R, R, R, -R, 0.01, 4 * R),
    dm = new T.ShaderMaterial({
      glslVersion: T.GLSL3,
      vertexShader: `void main(){
          gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);
        }`,
      fragmentShader: `precision highp float;
        out vec4 o;
        void main(){
          o=vec4(1.);
        }`,
      side: T.DoubleSide,
    }),
    me = new T.Mesh(g, dm),
    s1 = new T.Scene();
  me.frustumCulled = false;
  s1.add(me);
  const U = { tD: { value: dt }, uM: { value: new T.Matrix4() }, uD: { value: V() }, uR: { value: R } },
    pg = new T.BufferGeometry();
  pg.setAttribute('position', g.attributes.position);
  pg.setAttribute('normal', g.attributes.normal);
  const pm = new T.ShaderMaterial({
      glslVersion: T.GLSL3,
      uniforms: U,
      vertexShader: `uniform mat4 uM;
        uniform vec3 uD;
        uniform float uR;
        uniform highp sampler2D tD;
        flat out vec4 v;
        void main(){
          vec3 n=normalize(normal);
          float w=max(dot(n,uD),0.);
          vec4 s=uM*vec4(position+n*uR*.004,1.);
          vec3 q=s.xyz*.5+.5;
          float d=textureLod(tD,q.xy,0.).r;
          v=vec4(w*step(q.z-.0012,d),w,0.,1.);
          int i=gl_VertexID;
          gl_Position=vec4((float(i%${W})+.5)/${W}.*2.-1.,(float(i/${W})+.5)/${H}.*2.-1.,0.,1.);
          gl_PointSize=1.;
        }`,
      fragmentShader: `precision highp float;
        flat in vec4 v;
        out vec4 o;
        void main(){
          o=v;
        }`,
      depthTest: false,
      depthWrite: false,
      transparent: true,
      blending: T.CustomBlending,
      blendSrc: T.OneFactor,
      blendDst: T.OneFactor,
    }),
    pt = new T.Points(pg, pm),
    s2 = new T.Scene();
  pt.frustumCulled = false;
  s2.add(pt);
  r.setRenderTarget(A);
  r.setClearColor(0, 0);
  r.clear();
  const N = 72;
  for (let i = 0; i < N; i++) {
    const y = 1 - (2 * (i + 0.5)) / N,
      q = Math.sqrt(1 - y * y),
      a = i * 2.39996,
      d = V(Math.cos(a) * q, y, Math.sin(a) * q);
    cam.position.copy(c).addScaledVector(d, 2 * R);
    cam.up.set(Math.abs(d.y) > 0.95 ? 1 : 0, Math.abs(d.y) > 0.95 ? 0 : 1, 0);
    cam.lookAt(c);
    cam.updateMatrixWorld();
    cam.updateProjectionMatrix();
    r.setRenderTarget(D);
    r.setClearColor(0, 1);
    r.clear();
    r.render(s1, cam);
    U.uM.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
    U.uD.value.copy(d);
    r.setRenderTarget(A);
    r.render(s2, cam);
  }
  const b = new Float32Array(W * H * 4);
  r.readRenderTargetPixels(A, 0, 0, W, H, b);
  const ao = new Float32Array(n);
  for (let i = 0; i < n; i++) ao[i] = Math.min(1, (b[i * 4] / Math.max(b[i * 4 + 1], 1e-3)) * 1.06);
  g.setAttribute('ao', new T.BufferAttribute(ao, 1));
  D.dispose();
  A.dispose();
  return g;
}
