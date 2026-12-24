// shared shader code: randomness that converges over the shutter, light, sky lookups, fog, steel
export const COMMON = /*glsl*/ `
  precision highp float;
  precision highp int;
  precision highp sampler3D;
  precision highp sampler2DShadow;
  precision highp sampler2DArray;
  uniform float uTime,uMirror,uSi,uFr,uWet,uDt,uEK,uWind,uWdX,uGapW,uFoc,uPh,uT1,uSht;
  uniform vec3 uCam,uKd,uKc,uTA,uTB,uMoC;
  uniform vec2 uRes;
  uniform vec4 uFog,uMoP;
  uniform sampler2D uNz,uEA,uEB,uWv;
  uniform sampler3D uN3;
  uniform sampler2DShadow uSh;
  uniform mat4 uShM;
  uniform vec3 uSH[9];
  uniform vec4 uLa[3],uLb[3],uHp[4];
  uniform vec3 uLc[3],uHc[4];
  uniform vec4 uFi;
  uniform vec3 uFc;
  uniform float uCut;
  uniform mat4 uV0,uV1;
  uniform vec2 uLens;
#define sat(x) clamp(x,0.,1.)
#define PI 3.14159265
#ifdef VTX
#define FC vec4(.5)
#else
#define FC gl_FragCoord
#endif
  float h11(float n){
    return fract(sin(n*127.1+311.7)*43758.5453);
  }
  float h21(vec2 p){
    p=fract(p*vec2(123.34,456.21));
    p+=dot(p,p+45.32);
    return fract(p.x*p.y);
  }
  vec2 h22(vec2 p){
    float n=h21(p);
    return vec2(n,h21(p+n+7.1));
  }
  vec3 h31(float n){
    return vec3(h11(n),h11(n+17.13),h11(n+41.7));
  }
  vec4 nz(vec2 p){
    return texture(uNz,p);
  }
  float lum(vec3 c){
    return dot(c,vec3(.2126,.7152,.0722));
  }
  mat2 rot(float a){
    float c=cos(a),s=sin(a);
    return mat2(c,-s,s,c);
  }
  vec3 qr(vec4 q,vec3 v){
    return v+2.*cross(q.xyz,cross(q.xyz,v)+q.w*v);
  }
  // two numbers per pixel that fill the square evenly over the samples of one frame
  vec2 rn2(float k){
    vec2 h=h22(FC.xy*.731+vec2(uFr*7.31+k*31.7,k*11.3+uFr*1.7));
    return fract(h+uSi*vec2(.7548776662,.5698402910)*(1.+0.*k));
  }
  vec2 eq(vec3 d){
    return vec2(atan(d.x,-d.z)/(2.*PI)+.5,asin(clamp(d.y,-1.,1.))/PI+.5);
  }
  vec3 sky(vec3 d,float l){
    vec2 u=eq(d);
    vec3 a=textureLod(uEA,u,l).rgb*uTA;
    if(uEK>.001)a=mix(a,textureLod(uEB,u,l).rgb*uTB,uEK);
    return a;
  }
  // what a mirror pointing at d sees: sky, the moon disc with its rim, and the lake below the horizon
  vec3 env(vec3 d,float r){
    float up=d.y;
    vec3 e=d;
    if(up<0.)e.y=-e.y;
    vec3 c=sky(e,1.5+r*5.5);
    float w=.02+r*r*.9,an=acos(clamp(dot(e,uMoP.xyz),-1.,1.));
    c+=uMoC*smoothstep(uMoP.w+w,uMoP.w-w,an)*min(1.,uMoP.w/(w+uMoP.w)*1.3);
    if(up<0.){
      float f=.02+.98*pow(1.-min(1.,-up),5.);
      c=c*max(f,.05+r*.15)+sky(vec3(0,1,0),7.)*.03;
    }
    return c;
  }
  // a film set around the blade: two tall strips, one overhead, black flags between, so steel has something to mirror
  uniform vec3 uCX,uCY,uCZ;
  vec3 setl(vec3 R,float r,vec3 e){
    vec3 q=vec3(dot(R,uCX),dot(R,uCY),dot(R,uCZ));
    float w=.035+r*.55;
    float a=atan(q.x,q.z+1e-4);
    float s1=smoothstep(.16+w,.16-w,abs(a+.95)),s2=smoothstep(.10+w,.10-w,abs(a-1.30)),top=smoothstep(.62-w,.62+w,q.y)*smoothstep(.95+w,.95-w,q.y);
    float up=smoothstep(-.35-w,-.05+w,q.y);
    float fl=mix(.16,1.,smoothstep(.25-w,.95+w,abs(abs(a)-.38)*1.25+q.y*q.y*.7));
    fl=mix(fl,1.,sat(r*1.1));
    return e*fl+uFc*(s1*1.5*up+s2*1.1*up+top*.75)*(1.-r*.35);
  }
  vec3 irr(vec3 n){
    return max(vec3(0.),uSH[0]*.886227+2.*.511664*(uSH[1]*n.y+uSH[2]*n.z+uSH[3]*n.x)+2.*.429043*(uSH[4]*n.x*n.y+uSH[5]*n.y*n.z+uSH[7]*n.x*n.z)+uSH[6]*(.743125*n.z*n.z-.247708)+uSH[8]*.429043*(n.x*n.x-n.y*n.y))/PI;
  }
  float shadow(vec3 p,vec3 n){
    vec3 q=p+n*.03+uKd*.02;
    vec4 s=uShM*vec4(q,1.);
    vec3 c=s.xyz*.5+.5;
    if(any(lessThan(c,vec3(.002)))||any(greaterThan(c,vec3(.998))))return 1.;
    vec2 j=(rn2(3.)-.5)*3./4096.;
    return texture(uSh,vec3(c.xy+j,c.z-.0006));
  }
  float ggx(float NH,float a){
    float a2=a*a,d=NH*NH*(a2-1.)+1.;
    return a2/(PI*d*d);
  }
  float vis(float NL,float NV,float a){
    float k=a*.5+.0001;
    return .25/((NL*(1.-k)+k)*(NV*(1.-k)+k));
  }
  vec2 brdfK(float r,float nv){
    vec4 k=r*vec4(-1.,-.0275,-.572,.022)+vec4(1.,.0425,1.04,-.04);
    float a=min(k.x*k.x,exp2(-9.28*nv))*k.x+k.y;
    return vec2(-1.04,1.04)*a+k.zw;
  }
  // a surface that bends inside one pixel shines wider and softer, not as a single lost dot
#ifdef VTX
  float gaa(vec3 N,float a){
    return a;
  }
#else
  float gaa(vec3 N,float a){
    vec3 x=dFdx(N),y=dFdy(N);
    return sqrt(min(1.,a*a+min(.5*(dot(x,x)+dot(y,y)),.16)));
  }
#endif
  struct Mt{
    vec3 a;
    float m,r,ao,f0;
    vec3 e;
  };
  Mt mt(vec3 a,float m,float r){
    return Mt(a,m,r,1.,.04,vec3(0.));
  }
  vec3 one(vec3 L,vec3 E,vec3 N,vec3 V,vec3 F0,vec3 dc,float a,float w){
    vec3 H=normalize(L+V);
    float NL=dot(N,L),nl=max(NL,0.),nv=max(dot(N,V),.02),vh=max(dot(V,H),0.);
    vec3 F=F0+(1.-F0)*pow(1.-vh,5.);
    return E*(dc/PI*max((NL+w)/(1.+w),0.)/(1.+w)+F*min(ggx(max(dot(N,H),0.),a)*vis(nl,nv,a),60.)*nl);
  }
  // all light on one surface point. skip = index of the blade this surface belongs to, wrap = light bleeding through thin things
  vec3 lit(vec3 P,vec3 N,vec3 V,Mt m,int skip,float wrap,float sh){
    bool hero=wrap<0.;
    wrap=max(wrap,0.);
    vec3 F0=mix(vec3(m.f0),m.a,m.m),dc=m.a*(1.-m.m);
    float a=gaa(N,max(m.r*m.r,.0016)),nv=max(dot(N,V),.02);
    vec3 c=m.e;
    c+=one(uKd,uKc*sh,N,V,F0,dc,max(a,.012),wrap);
    c+=dc*irr(N)*m.ao;
    // mirror direction drawn at random inside the gloss lobe, so blur is real blur
    {
      vec2 x=rn2(1.);
      float ph=x.x*2.*PI,ct=sqrt((1.-x.y)/(1.+(a*a-1.)*x.y)),st=sqrt(max(0.,1.-ct*ct));
      vec3 u=normalize(abs(N.y)<.99?cross(N,vec3(0,1,0)):vec3(1,0,0)),w=cross(N,u);
      vec3 H=normalize(u*(cos(ph)*st)+w*(sin(ph)*st)+N*ct);
      vec3 R=reflect(-V,H);
      if(dot(R,N)<0.)R=reflect(R,N);
      vec2 k=brdfK(m.r,nv);
      float so=sat(pow(nv+m.ao,exp2(-16.*m.r-1.))-1.+m.ao);
      vec3 en=env(R,m.r);
      if(hero){
        en=setl(R,m.r,en);
        c+=dc*uFc*.62*max(dot(N,uFi.xyz)*.8+.2,0.)*m.ao;
      }
      c+=en*(F0*k.x+k.y)*so;
    }
    vec3 R=reflect(-V,N);
    for(int i=0;i<3;i++){
      if(i==skip||uLa[i].w<=.0001)continue;
      vec3 A=uLa[i].xyz-P,B=uLb[i].xyz-P,D=B-A;
      float dd=dot(D,D),ln=sqrt(dd);
      vec3 q=A+D*sat(-dot(A,D)/dd);
      float d=max(length(q),uLb[i].w);
      vec3 E=uLc[i]*uLa[i].w*ln/(d*(d+ln*.5));
      float rd=dot(R,D),tt=sat((dot(R,A)*rd-dot(A,D))/max(dd-rd*rd,1e-4));
      vec3 s=A+D*tt;
      s+=(R*dot(s,R)-s)*sat(uLb[i].w/length(R*dot(s,R)-s+1e-5));
      vec3 Ld=q/length(q),Ls=normalize(s);
      c+=E*dc/PI*max((dot(N,Ld)+wrap)/(1.+wrap),0.)*mix(1.,m.ao,.6);
      float nl=max(dot(N,Ls),0.);
      vec3 H=normalize(Ls+V);
      float a1=sat(a+uLb[i].w/(2.*length(s)));
      c+=E*(F0+(1.-F0)*pow(1.-max(dot(V,H),0.),5.))*min(ggx(max(dot(N,H),0.),max(a,.02))*pow(max(a,.02)/max(a1,.02),1.)*vis(nl,nv,a),50.)*nl;
    }
    for(int i=0;i<4;i++){
      if(uHp[i].w<=0.)continue;
      vec3 q=uHp[i].xyz-P;
      float d2=dot(q,q)+.05;
      c+=one(q/sqrt(d2),uHc[i]*uHp[i].w/d2,N,V,F0,dc,max(a,.03),wrap);
    }
    return c;
  }
  float hg(float c,float g){
    float k=1.+g*g-2.*g*c;
    return (1.-g*g)/(4.*PI*k*sqrt(k));
  }
  vec3 fogCol(vec3 d){
    d.y=abs(d.y)*.6+.02;
    d=normalize(d);
    return sky(d,5.5)+uKc*hg(dot(d,uKd),.72)*uFog.w;
  }
  float fogT(vec3 p){
    vec3 d=p-uCam;
    float l=length(d),b=uFog.y,y0=abs(uCam.y),y1=max(p.y,0.),k=(y1-y0)*b;
    float q=abs(k)<.001?exp(-y0*b):(exp(-y0*b)-exp(-y1*b))/k;
    return exp(-uFog.x*max(l-uFog.z,0.)*q);
  }
  vec3 fog(vec3 c,vec3 p){
    float T=fogT(p);
    return mix(fogCol(normalize(p-uCam)),c,T);
  }
  // height in any units to a bent normal, from screen derivatives
#ifndef VTX
  vec3 bump(vec3 N,vec3 P,float h){
    vec3 a=dFdx(P),b=dFdy(P);
    float x=dFdx(h),y=dFdy(h);
    vec3 r1=cross(b,N),r2=cross(N,a);
    float d=dot(a,r1);
    vec3 g=sign(d)*(x*r1+y*r2);
    return normalize(abs(d)*N-g);
  }
#endif
`;
export const OUT2 = `layout(location=0) out vec4 o0;
  layout(location=1) out vec4 o1;
  \n`;
export const VW = `vec4 wp(vec4 w){
    return projectionMatrix*viewMatrix*vec4(w.x,w.y*uMirror,w.zw);
  }
  \n`; // everything is lit in true space and only drawn upside down for the lake
// ---------------------------------------------------------------- noise
// a moving speck as the film sees it: its place at the end of the shutter through the camera at the end, its place at the start through the camera at the start
export const STREAK = /*glsl*/ `vec3 stk(vec3 A,vec3 B,vec2 p,float W,out float l){
    vec3 a=(uV1*vec4(A.x,A.y*uMirror,A.z,1.)).xyz-vec3(uLens,0.),b=(uV0*vec4(B.x,B.y*uMirror,B.z,1.)).xyz-vec3(uLens,0.);
    vec3 d=a-b;
    l=length(d)+1e-5;
    d/=l;
    vec3 rt=normalize(cross(d,normalize(-a)));
    return mix(b-d*W,a+d*W,p.y)+rt*p.x*2.*W;
  }
  \n`;
export const NOISE_F = /*glsl*/ `precision highp float;
  in vec2 vUv;
  out vec4 o;
  float h(vec2 p,float P){
    p=mod(p,P);
    p=fract(p*vec2(.1031,.1030)+P*.013);
    p+=dot(p,p.yx+33.33);
    return fract((p.x+p.y)*p.x*37.7);
  }
  float vn(vec2 p,float P){
    vec2 i=floor(p),f=fract(p);
    f=f*f*f*(f*(f*6.-15.)+10.);
    return mix(mix(h(i,P),h(i+vec2(1,0),P),f.x),mix(h(i+vec2(0,1),P),h(i+vec2(1,1),P),f.x),f.y);
  }
  float cell(vec2 p,float P){
    vec2 i=floor(p),f=fract(p);
    float d=9.;
    for(int y=-1;y<2;y++)for(int x=-1;x<2;x++){
      vec2 g=vec2(x,y),c=i+g;
      vec2 r=g+vec2(h(c,P),h(c+17.3,P))-f;
      d=min(d,dot(r,r));
    }
    return sqrt(d);
  }
  void main(){
    float a=0.,b=0.,w=.5,P=6.;
    for(int i=0;i<8;i++){
      a+=w*vn(vUv*P+float(i)*3.7,P);
      float r=1.-abs(vn(vUv*P+float(i)*9.1+5.,P)*2.-1.);
      b+=w*r*r;
      w*=.5;
      P*=2.;
    }
    o=vec4(a,b,cell(vUv*14.,14.)*.6+cell(vUv*37.,37.)*.4,h(floor(vUv*1024.),1024.));
  }`;
export const N3_F = /*glsl*/ `precision highp float;
  in vec2 vUv;
  out vec4 o;
  uniform float uZ;
  vec3 h(vec3 p,float P){
    p=mod(p,P);
    p=fract(p*vec3(.1031,.1030,.0973)+P*.017);
    p+=dot(p,p.yxz+33.33);
    return fract((p.xxy+p.yxx)*p.zyx);
  }
  float gn(vec3 p,float P){
    vec3 i=floor(p),f=fract(p),u=f*f*f*(f*(f*6.-15.)+10.);
    float r=0.;
    for(int k=0;k<8;k++){
      vec3 g=vec3(k&1,(k>>1)&1,(k>>2)&1);
      vec3 w=mix(1.-u,u,g);
      r+=w.x*w.y*w.z*dot(h(i+g,P)*2.-1.,f-g);
    }
    return r;
  }
  float wo(vec3 p,float P){
    vec3 i=floor(p),f=fract(p);
    float d=9.;
    for(int z=-1;z<2;z++)for(int y=-1;y<2;y++)for(int x=-1;x<2;x++){
      vec3 g=vec3(x,y,z);
      vec3 r=g+h(i+g,P)-f;
      d=min(d,dot(r,r));
    }
    return 1.-min(1.,sqrt(d));
  }
  void main(){
    vec3 p=vec3(vUv,uZ);
    float a=0.,w=.55,P=4.;
    for(int i=0;i<5;i++){
      a+=w*gn(p*P,P);
      w*=.52;
      P*=2.;
    }
    a=clamp(a*.9+.5,0.,1.);
    float w1=wo(p*4.,4.)*.625+wo(p*8.,8.)*.25+wo(p*16.,16.)*.125,w2=wo(p*8.,8.)*.625+wo(p*16.,16.)*.25+wo(p*32.,32.)*.125,w3=wo(p*16.,16.)*.6+wo(p*32.,32.)*.4;
    float pw=clamp((a-(w1-1.))/(1.-(w1-1.)),0.,1.);
    pw=mix(a,pw*1.02-.12,.7);
    o=vec4(pw,w2,w3,a);
  }`;
// lake surface: slopes of 44 travelling waves on a tile that repeats without a seam. rg long swell, ba short wind ripples
export const WAVE_F = /*glsl*/ `precision highp float;
  in vec2 vUv;
  out vec4 o;
  uniform float uTime;
  float h(float n){
    return fract(sin(n*127.1+311.7)*43758.5453);
  }
  void main(){
    vec4 s=vec4(0.);
    for(int i=0;i<22;i++){
      float f=float(i),k=2.+f*1.15,a=(h(f)-.5)*3.6+.6;
      vec2 K=floor(vec2(cos(a),sin(a))*k+.5);
      float l=length(K);
      if(l<.5)continue;
      float ph=dot(K,vUv)*6.28318+h(f+9.)*6.28-sqrt(19.6*l*6.283/14.)*uTime;
      s.xy+=K/l*cos(ph)*pow(l,-.35);
      a=(h(f+50.)-.5)*5.+.3;
      k=5.+f*2.1;
      K=floor(vec2(cos(a),sin(a))*k+.5);
      l=length(K);
      ph=dot(K,vUv)*6.28318+h(f+70.)*6.28-sqrt(19.6*l*6.283/3.1)*uTime;
      s.zw+=K/l*cos(ph)*pow(l,-.25);
    }
    o=s*vec4(.30,.30,.34,.34);
  }`;
// ---------------------------------------------------------------- the three blades as real objects
export const SWORD_V =
  VW +
  /*glsl*/ `in vec4 dat;
    in float ao;
    out vec3 vN,vW,vL,vM;
    out vec4 vD;
    out float vA;
    void main(){
      vL=position;
      vD=dat;
      vA=ao;
      vM=normal;
      vec4 w=modelMatrix*vec4(position,1.);
      vW=w.xyz;
      vN=mat3(modelMatrix)*normal;
      gl_Position=wp(w);
    }`;
export const SWORD_F =
  OUT2 +
  /*glsl*/ `
    in vec3 vN,vW,vL,vM;
    in vec4 vD;
    in float vA;
    uniform vec3 uAuraC;
    uniform float uGlow,uDead,uIdx,uSeam,uCrack,uHeat;
    float scr(vec2 p,float a,float f){
      p=rot(a)*p;
      float n=textureLod(uNz,vec2(p.x*f,p.y*f*.021),0.).r,m=textureLod(uNz,vec2(p.x*f*2.3+.3,p.y*f*.05+.7),0.).g;
      return smoothstep(.70,.80,n)*.6+smoothstep(.83,.93,m)*.5;
    }
    void main(){
      if(uMirror<0.&&vW.y<0.)discard;
      int P=int(floor(vD.x+.001));
      float id=fract(vD.x+.0001),ed=vD.y,u=vD.z,v=vD.w;
      vec3 N=normalize(vN);
      vec3 V=normalize(uCam-vW);
      if(dot(N,V)<0.)N=normalize(N-1.02*dot(N,V)*V);
      vec3 am=abs(vM);
      vec2 q=am.z>max(am.x,am.y)?vL.xy:am.x>am.y?vL.zy:vL.xz;
      q+=id*vec2(3.7,1.9);
      vec4 n0=nz(q*.55),n1=nz(q*2.7),n2=nz(q*11.);
      float grime=1.-vA;
      float br=nz(vec2(q.x*7.,q.y*.32)).g,br2=nz(vec2(q.x*31.,q.y*1.1)).r;               // forging lines along the blade
      float sc=scr(q,.05,9.)+scr(q,.55,13.)*.8+scr(q,-.7,11.)*.7+scr(q,1.3,17.)*.4;        // use marks
      bool em=P==6||P==21||P==42||P==44||P==46;
      float h=0.;
      Mt m=mt(vec3(.05),1.,.3);
      if(P==1){
        float wr=smoothstep(.50,.20,vA)*.5+smoothstep(.62,.80,n1.r)*.35;
        m.a=vec3(.80,.81,.85)*(.80+.30*n0.r)*(1.-.45*wr);
        m.m=.86;
        m.f0=.07;
        m.r=.13+.15*n0.g+.12*br+.22*wr;
        h=(br-.5)*.0012+(n2.r-.5)*.0004+(n1.r-.5)*.0010;
      }
      else if(P==2){
        float y=fract(vL.y*1.9+vL.x*2.);
        m.a=mix(vec3(.40,.42,.52),vec3(.80,.81,.86),y)*(.85+.25*n0.r);
        m.m=.88;
        m.f0=.06;
        m.r=.13+.18*n1.r;
        h=(br-.5)*.0007;
      }
      else if(P==3){
        m.a=vec3(.030,.030,.036);
        m.m=.35;
        m.f0=.05;
        m.r=.20+.26*n0.g+.12*n1.r;
        h=(n1.g-.5)*.0011+(n2.g-.5)*.0004;
      }
      else if(P==4){
        m.a=vec3(.035,.036,.052);
        m.m=0.;
        m.f0=.13;
        m.r=.045+.06*n0.g;
      }
      else if(P==5){
        m.a=vec3(.36,.38,.46);
        m.m=.35;
        m.f0=.12;
        m.r=.05+.07*n0.g;
      }
      else if(P==6){
        m.a=vec3(.8,.8,.84);
        m.m=0.;
        m.r=.2;
        m.f0=.10;
        m.r=.10;
        m.e=vec3(.80,.87,1.15)*(.22+.95*uGlow)*(.30+1.15*n1.r)*(.55+.9*h21(floor(vM.xy*7.)+.5));
      }
      else if(P==7){
        m.a=vec3(.62,.62,.66);
        m.r=.2+.1*n1.r;
      }
      else if(P==8){
        m.a=mix(vec3(.055,.055,.066),vec3(.17,.17,.20),smoothstep(-.5,-1.6,vL.y)*.6);
        m.r=.22+.20*br;
        h=(br-.5)*.0015+(br2-.5)*.0005;
      }
      else if(P==9){
        m.a=vec3(.018,.017,.02);
        m.m=0.;
        m.r=.55+.25*n1.r;
        h=(nz(q*vec2(6.,6.)).b-.4)*.004;
      }
      else if(P==20){ // folded black steel, frosted temper line, a long clean polish toward the point
        float dn=smoothstep(-.2,-1.7,vL.y),hm=.25+.045*sin(vL.y*21.)+.18*(nz(vec2(vL.y*1.7,.3)).r-.5)+.02*sin(vL.y*67.),k=smoothstep(hm+.03,hm-.015,u);
        float fold=nz(vec2(vL.x*5.+n0.r*.5,vL.y*.6)).g,nie=smoothstep(.80,.97,n2.a)*exp(-abs(u-hm)*14.);
        m.a=mix(vec3(.026,.024,.028)*(.6+.9*fold),vec3(.33,.32,.34),k*(.35+.55*dn));
        m.r=mix(.10+.13*fold,.30+.07*n2.r,k*.8);
        m.a+=vec3(.20)*exp(-abs(u-hm)*42.)*(.5+.5*n2.g)+nie*.3;
        h=(fold-.5)*.0004+(n2.r-.5)*.00012;
        float sr=smoothstep(.02,-.1,vL.y)*smoothstep(-.78,-.55,vL.y),gx=abs(vL.x);
        vec3 hot=vec3(1.,.030,.055);
        m.e=hot*(exp(-gx/.0085)*.55+smoothstep(.80,1.,u)*smoothstep(-.1,-.3,vL.y)*smoothstep(-.95,-.6,vL.y)*.45)*sr*uSeam*(.6+.8*uGlow);
        float cy=vL.y+.74,cw=abs(vL.x-.012*sin(vL.y*61.)-.016*(n1.g-.5)*2.),on=step(.01,uCrack)*smoothstep(uCrack*.62,uCrack*.42,abs(cy));
        m.e+=(vec3(1.,.20,.10)*smoothstep(.0030,.0008,cw)*16.+hot*exp(-cw/.010)*1.1)*on*(.6+.6*n1.r);
        h-=smoothstep(.005,.001,cw)*.002*on;
      }
      else if(P==21){
        float pr=smoothstep(-.7,0.,vL.y),g=smoothstep(uSeam*1.15-.15,uSeam*1.15,1.-pr);
        m.a=vec3(.02);
        m.r=.5;
        m.e=mix(vec3(1.,.018,.05),vec3(1.,.30,.22),pow(max(0.,1.-abs(u)),2.))*(1.-g)*(3.2+5.5*uGlow)*(.7+.6*n1.r);
        float hq=nz(vL.xy*vec2(7.,4.3)).g,hr=nz(vL.xy*23.).r;
        float hp=max(0.,1.-abs(u)-(hr*.7+hq*.5-.45)*.5);
        m.e*=pow(hp,1.5)*2.5*(.55+1.5*hq*hq)*pow(smoothstep(-.80,-.50,vL.y),1.6);
      }
      else if(P==22){
        m.a=vec3(.62,.36,.22)*(.55+.6*n0.r);
        m.r=.22+.2*n1.r;
        h=(br-.5)*.0008;
      }
      else if(P==23){
        m.a=vec3(.085,.075,.078)*(.7+.7*n1.g);
        m.r=.24+.22*n1.r;
        h=(n1.b-.4)*.003;
      }
      else if(P==24){
        vec2 k=vec2(atan(vL.x,vL.z)*9.,vL.y*92.);
        k.x+=mod(floor(k.y),2.)*.5;
        vec2 f=fract(k)-.5;
        float d=length(f),rr=.36+.12*h21(floor(k));
        m.a=mix(vec3(.16,.10,.10),vec3(.62,.50,.50),smoothstep(rr+.05,rr-.12,d));
        m.m=0.;
        m.r=.34;
        h=sqrt(max(0.,rr*rr-d*d))*.012;
      }
      else if(P==25){
        float w1=v*430.,w2=u*9.;
        m.a=mix(vec3(.030,.008,.014),vec3(.075,.016,.026),n1.r);
        m.m=0.;
        m.f0=.045;
        m.r=.52;
        float th=abs(sin(w1+w2*1.2))*(.55+.45*abs(cos(w2*1.7)));
        h=th*.0022;
        m.a*=.45+.75*th;
      }
      else if(P==26){
        m.a=vec3(.055,.045,.050)*(.7+.7*n1.g);
        m.r=.25+.2*n1.r;
        h=(n1.b-.4)*.0016;
      }
      else if(P==27){
        m.a=vec3(.80,.60,.34)*(.7+.4*n1.r);
        m.r=.24;
      }
      else if(P==40){
        m.a=mix(vec3(.030,.040,.060),vec3(.035,.10,.26),smoothstep(.75,.0,u))*(.7+.7*br);
        m.r=.13+.20*br;
        h=(br-.5)*.0009;
        m.e=vec3(.01,.16,1.)*exp(-u*9.)*(.25+1.1*uGlow);
      }
      else if(P==41){
        m.a=vec3(.050,.052,.060)*(.7+.7*br);
        m.r=.16+.24*n0.g;
        h=(br-.5)*.0010;
      }
      else if(P==42){
        float fl=.55+.75*nz(vec2(vL.x*5.,vL.y*2.2-uTime*.45)).g;
        m.a=vec3(.01,.05,.12);
        m.m=0.;
        m.r=.15;
        m.e=mix(vec3(.004,.14,1.),vec3(.10,.72,1.),fl*fl)*(1.2+5.5*uGlow)*fl;
      }
      else if(P==43||P==49){
        m.a=vec3(.040,.040,.046)*(.65+.9*n1.g);
        m.m=.6;
        m.f0=.05;
        m.r=.24+.26*n0.g+.12*n1.r;
        h=(n1.g-.5)*.0020+(n2.g-.5)*.0006+(br-.5)*.0010;
      }
      else if(P==44){
        float k=pow(1.-sat(dot(N,V)),2.);
        m.a=vec3(.02,.12,.40);
        m.m=0.;
        m.f0=.10;
        m.r=.05;
        m.e=mix(vec3(.003,.09,.85),vec3(.10,.60,1.),n1.g*.7+k*.5)*(.5+3.2*uGlow);
      }
      else if(P==45){
        m.a=vec3(.01,.02,.05);
        m.r=.12;
        m.e=vec3(.002,.05,.5)*(.1+.6*uGlow);
      }
      else if(P==46){
        m.a=vec3(.02,.3,.6);
        m.m=0.;
        m.r=.2;
        m.e=vec3(.01,.45,1.)*(1.+2.6*uGlow);
      }
      else if(P==47){
        m.a=vec3(.15,.155,.17)*(.6+.8*n1.g);
        m.r=.20+.24*n0.g;
        h=(n1.g-.5)*.0014+(br-.5)*.0010;
      }
      else if(P==48){
        m.a=vec3(.55,.60,.68);
        m.r=.2;
        m.e=vec3(.02,.2,.7)*uGlow*.5;
      }
      if(!em&&P!=24&&P!=25&&P!=9){ // wear: bright rubbed corners, scratches, dirt settled in the hollows
        float w=ed*smoothstep(.35,.7,n1.r+n0.g*.4)*.75;
        m.a=mix(m.a,vec3(.60,.60,.63),w*(P==1||P==2?.3:.55));
        m.m=mix(m.m,1.,w);
        m.r=mix(m.r,.20,w);
        m.a*=1.+sc*.55;
        m.r=sat(m.r+sc*.13);
        h-=sc*.00032;
        float dirt=smoothstep(.22,.75,grime+(n1.g-.5)*.45);
        m.a*=1.-dirt*.62;
        m.r=mix(m.r,.72,dirt*.6);
        m.m*=1.-dirt*.5;
      }
      if(em)m.e*=mix(.22,1.15,pow(max(dot(N,V),0.),1.6))*(1.-.55*ed);
      m.e*=1.-uDead*.97;
      m.a*=1.-uDead*.25;
      // water beads standing on the steel
      float wet=uWet*(em?0.:1.);
      if(wet>.01){
        float bh=0.,on=0.;
        for(int k=0;k<3;k++){
          float s=k==0?17.:k==1?41.:97.;
          vec2 g=rot(float(k)*1.1+.4)*q*s+float(k)*3.7,c=floor(g);
          vec2 r=h22(c+float(k)*17.),f=fract(g)-.5-(r-.5)*.62;
          float R=.19*(.3+.7*h21(c+3.3));
          R*=step(h21(c+8.8),(k==0?.16:.26)*wet);
          vec2 dn=rot(float(k)*1.1+.4)*vec2(0.,1.);
          float al=dot(f,dn);
          f-=dn*al*(al>0.?.55*r.x:.1);
          float d=length(f);
          if(d<R){
            bh=max(bh,sqrt(R*R-d*d)/s*.8);
            on=1.;
          }
        }
        h+=bh;
        m.r=mix(m.r*mix(1.,.72,wet),.05,on);
        m.f0=mix(m.f0,.05,on);
      }
      float px=length(fwidth(vW));
      N=bump(N,vW,h*sat(.0009/max(px,1e-5)*2.2+.12));
      m.ao=vA*mix(1.,.8,grime);
      float sh=shadow(vW,N);
      {
        vec3 X=normalize(cross(N,abs(N.y)<.9?vec3(0,1,0):vec3(1,0,0))),Y=cross(X,N);
        vec4 w0=nz(q*vec2(.9,.23)+.17),w1=nz(q*vec2(2.3,.61)+.5);
        float am=em||P==4||P==5?0.:1.;
        N=normalize(N+(X*((w0.r-.5)*.16+(w1.r-.5)*.05)+Y*((w0.g-.4)*.05+(w1.g-.4)*.03))*am);
        if(P==20)N=normalize(N+normalize(vN.zyx*vec3(1.,0.,-1.)+vec3(1e-4,0.,0.))*(u-.35)*.30);
      }
      vec3 c=lit(vW,N,V,m,int(uIdx),-1.,sh);
      // its own fire lights it from the back edge forward
      float fr=pow(1.-sat(dot(N,V)),2.5);
      c+=uAuraC*uHeat*(mix(m.a,vec3(1.),.25)*(.10+.9*fr))*vA*.30*(1.-uDead);
      o0=vec4(fog(c,vW),1.);
      o1=vec4(N*.5+.5,1.);
    }`;
