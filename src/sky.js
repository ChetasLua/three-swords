// skies: marched clouds and mountains, baked once per place; cratered moon that can be cut; the backdrop that joins them
import { T, V } from './util.js';
const H = /*glsl*/ `precision highp float;
  precision highp int;
  precision highp sampler3D;
  in vec2 vUv;
  out vec4 o;
  uniform sampler2D uNz;
  uniform sampler3D uN3;
#define PI 3.14159265
#define sat(x) clamp(x,0.,1.)
`;
// plate window: azimuth +-100 deg around -z, elevation e0..e1
export const PLATE = [(100 * Math.PI) / 180, (-12 * Math.PI) / 180, (62 * Math.PI) / 180];
export const SKY_F =
  H +
  /*glsl*/ `
    uniform vec4 uRect;
    uniform float uPlate,uCy,uSeedS,uTw,uPass,uHole;
    uniform vec3 uPl,cZen,cHor,cGlow,cSun,cAmb,cLand,sDir;
    uniform vec4 uCl,uC2,uMt;
    float hg(float c,float g){
      float k=1.+g*g-2.*g*c;
      return (1.-g*g)/(4.*PI*k*sqrt(k));
    }
    float hsh(vec2 p){
      p=fract(p*vec2(123.34,456.21));
      p+=dot(p,p+45.32);
      return fract(p.x*p.y);
    }
    // uCl: coverage, extinction, base km, thickness km. uC2: horizontal scale, wind shear, detail, top raggedness
    float dens(vec3 p,bool fine){
      float h=(p.y-uCl.z)/uCl.w;
      if(h<0.||h>1.)return 0.;
      vec3 q=p*uC2.x+vec3(uSeedS,0.,uSeedS*.7);
      q.x+=h*uC2.y;
      vec4 a=texture(uN3,q*.11),b=texture(uN3,q*.43+.3);
      float big=texture(uNz,p.xz*uC2.x*.0062+uSeedS*.13).r;
      if(uCy>.5)big+=(smoothstep(3.,20.,abs(p.x+p.z*.06))-.30)*.30*smoothstep(3.,14.,-p.z);
      float shp=a.r*.75+b.r*.25;
      float prof=smoothstep(0.,.16,h)*smoothstep(1.,uC2.w,h+(.5-big)*uTw)*smoothstep(1.,.70,h);
      float cv=uCl.x+(big-.5)*1.1-uHole*smoothstep(.86,.985,dot(normalize(p-vec3(0.,uCy,0.)),sDir));
      float d=sat((shp*prof-(1.-cv))/max(cv,.05));
      if(d<=0.)return 0.;
      if(fine){
        float D=length(p.xz);
        vec3 r=p+vec3(uSeedS*3.,0.,0.);
        r+=(texture(uN3,p*.21).rga-.5)*.9;
        vec4 c=texture(uN3,r*.33),e=texture(uN3,r*1.02);
        float w=c.g*.62+c.b*.24+mix(e.g,.5,smoothstep(5.,24.,D))*.14;
        w=mix(1.-w,w,sat(h*3.));
        d=sat((d-w*uC2.z)/(1.-w*uC2.z*.6));
      }
      return d;
    }
    float ridge(vec2 p){
      float a=0.,w=.5;
      mat2 R=mat2(.8,.6,-.6,.8);
      vec2 q=p*.0105+uSeedS*.31;
      float pr=1.;
      for(int i=0;i<6;i++){
        float n=textureLod(uNz,q,0.).r;
        n=1.-abs(n*2.-1.);
        n=n*n;
        a+=w*n*pr;
        pr=mix(1.,n*1.6,.65);
        w*=.46;
        q=R*q*2.03+.37;
      }
      return a;
    }
    float land(vec2 p){
      float d=length(p);
      return uMt.x*(ridge(p)-.23)*smoothstep(uMt.y*.55,uMt.y*1.15,d)*(.75+.5*texture(uNz,p*.004+.2).r)*1.55;
    }
    vec3 base(vec3 d){
      float up=max(d.y,0.),c=dot(d,sDir);
      vec3 k=mix(cHor,cZen,pow(sat(up*1.35),.52));
      k+=cGlow*(hg(c,.62)*.30+hg(c,.84)*.13)*exp(-up*1.6);
      return k;
    }
    void main(){
      vec2 uv=uRect.xy+vUv*uRect.zw;
      float az,el;
      if(uPlate>.5){
        az=(uv.x*2.-1.)*uPl.x;
        el=mix(uPl.y,uPl.z,uv.y);
      } else{
        az=(uv.x-.5)*2.*PI;
        el=(uv.y-.5)*PI;
      }
      vec3 rd=vec3(sin(az)*cos(el),sin(el),-cos(az)*cos(el)),ro=vec3(0.,uCy,0.);
      vec3 col=base(rd);
      float tr=1.;
      float mu=dot(rd,sDir);
      float tL=1e5;
      if(uMt.x>0.&&rd.y<.30){
        float t=uMt.y*.5,pt=t;
        bool hit=false;
        vec2 dh=rd.xz;
        for(int i=0;i<620;i++){
          vec3 p=ro+rd*t;
          float h=land(p.xz);
          if(p.y<h){
            hit=true;
            break;
          }
          pt=t;
          t+=max(.0014*t,(p.y-h)*.20);
          if(t>110.)break;
        }
        if(hit){
          for(int i=0;i<7;i++){
            float m=(t+pt)*.5;
            vec3 p=ro+rd*m;
            if(p.y<land(p.xz))t=m;
            else pt=m;
          }
          tL=t;
          vec3 p=ro+rd*t;
          float e=.0045*t*.12+.006;
          float hh=land(p.xz);
          vec3 n=normalize(vec3(hh-land(p.xz+vec2(e,0.)),e,hh-land(p.xz+vec2(0.,e))));
          float sl=n.y,sn=smoothstep(.70,.86,sl+(texture(uNz,p.xz*.09).g-.5)*.22+(texture(uNz,vec2(p.x+p.z,p.y*3.)*.21).r-.5)*.40)*smoothstep(uMt.z-.25,uMt.z+.35,hh);
          vec3 al=mix(cLand,vec3(.80,.84,.92),sn);
          float nl=sat(dot(n,sDir));
          vec3 c=al*(cSun*nl*.32+cAmb*(.55+.45*n.y));
          float fo=1.-exp(-t*uMt.w*(.55+1.5*exp(-max(p.y,0.)*2.2)));
          col=mix(c,base(normalize(vec3(rd.x,.015,rd.z)))*.96,fo);
          tr=0.;
        }
      }
      // clouds
      float a=(uCl.z-ro.y)/rd.y,b=(uCl.z+uCl.w-ro.y)/rd.y;
      float t0=max(min(a,b),0.),t1=min(max(a,b),uCy>.5?70.:46.);
      if(t1>t0&&t0<tL&&uCl.y>0.){
        t1=min(t1,tL);
        float N=uPlate>.5?128.:56.,q0=uPlate>.5?1.:2.2,dt=(.055+.017*t0)*q0;
        float t=t0+dt*fract(hsh(gl_FragCoord.xy+uSeedS)+uPass*.61803);
        vec3 S=vec3(0.);
        float T=1.;
        float ph=mix(hg(mu,.80),hg(mu,-.15),.32)+.03;
        for(int i=0;i<128;i++){
          if(float(i)>=N||t>t1||T<.012)break;
          dt=(.055+.017*t)*q0;
          vec3 p=ro+rd*t;
          float d=dens(p,true);
          if(d>.001){
            float od=0.,s=uCl.w*.045;
            for(int k=0;k<6;k++){
              vec3 q=p+sDir*s;
              od+=dens(q,k<2)*s;
              s*=1.75;
            }
            od*=uCl.y;
            float h=sat((p.y-uCl.z)/uCl.w);
            float be=max(exp(-od),.32*exp(-od*.24));
            float pw=1.-exp(-d*uCl.y*.55);
            vec3 L=cSun*be*mix(1.,pw*1.9,.55)*ph*4.+cAmb*(.32+.68*h)*.75;
            float x=d*uCl.y*dt,at=exp(-x);
            float far=1.-exp(-t*.026);
            L=mix(L,base(normalize(vec3(rd.x,abs(rd.y)*.4+.03,rd.z))),far);
            S+=T*(1.-at)*L;
            T*=at;
          }
          t+=dt;
        }
        float fe=uCy>.5?1.:smoothstep(0.,.045,abs(rd.y));
        T=mix(1.,T,fe);
        S*=fe;
        col=col*T+S;
        tr*=T;
      }
      // ground haze so the horizon never draws a line
      float hz=uCy>.5?0.:exp(-max(rd.y,0.)*26.);
      col=mix(col,base(normalize(vec3(rd.x,.02,rd.z))),hz*.55);
      tr*=1.-hz*.5;
      o=vec4(max(col,0.),tr);
    }`;
export const MOON_F =
  H +
  /*glsl*/ `
    float h1(vec3 p){
      p=fract(p*vec3(.1031,.1030,.0973));
      p+=dot(p,p.yxz+33.33);
      return fract((p.x+p.y)*p.z);
    }
    vec3 h3(vec3 p){
      p=fract(p*vec3(.1031,.1030,.0973));
      p+=dot(p,p.yxz+33.33);
      return fract((p.xxy+p.yxx)*p.zyx);
    }
    float cr(vec3 p,float s,float den,float seed,out float ray){
      vec3 q=p*s+seed,i=floor(q);
      float h=0.;
      ray=0.;
      for(int z=-1;z<2;z++)for(int y=-1;y<2;y++)for(int x=-1;x<2;x++){
        vec3 c=i+vec3(x,y,z);
        vec3 r=h3(c);
        if(r.x>den)continue;
        vec3 ce=c+.5+(h3(c+7.3)-.5)*.6;
        float R=.10+.36*pow(h1(c+2.1),2.2),d=distance(q,ce)/R;
        if(d>3.2)continue;
        float bowl=d<1.?(d*d*1.0-1.)*.62+.10:0.;
        float rim=.30*exp(-pow((d-1.)*4.2,2.));
        float ej=.10*exp(-max(d-1.,0.)*2.2)*step(1.,d);
        float pk=R>.30?.22*exp(-d*d*38.):0.;
        h+=(bowl+rim+ej+pk)*R;
        if(h1(c+5.5)>.86)ray+=exp(-d*.9)*step(.9,d);
      }
      return h/s;
    }
    float hgt(vec3 p,out float ray){
      float r,h=0.;
      ray=0.;
      h+=cr(p,2.3,.22,3.1,r)*.8;
      ray+=r*1.3;
      h+=cr(p,4.7,.20,11.7,r)*.9;
      ray+=r*.9;
      h+=cr(p,9.6,.30,5.9,r);
      ray+=r*.5;
      h+=cr(p,20.,.6,1.3,r)*.95;
      h+=cr(p,43.,.62,8.8,r)*.9;
      h+=cr(p,91.,.62,2.4,r)*.8;
      return h+(texture(uN3,p*1.1).a-.5)*.018+(texture(uN3,p*4.1).a-.5)*.006;
    }
    void main(){
      vec2 u=vUv*2.-1.;
      float r2=dot(u,u);
      vec3 p=vec3(u,sqrt(max(0.,1.-min(r2,.9995))));
      float ry,x;
      float h=hgt(p,ry);
      float e=.0011;
      vec3 tx=normalize(cross(vec3(0,1,0),p)),ty=cross(p,tx);
      float a=hgt(normalize(p+tx*e),x),b=hgt(normalize(p+ty*e),x);
      vec2 g=vec2(h-a,h-b)/e;
      float m=texture(uN3,p*.36+.12).a*.7+texture(uN3,p*.9+.5).a*.3;
      float sea=smoothstep(.485,.60,m+(texture(uN3,p*3.1).a-.5)*.12);
      float al=mix(.66,.17,sea)*(.80+.4*texture(uN3,p*2.3).a)*(.86+.28*texture(uN3,p*9.).a);
      al=mix(al,.95,min(ry*.16,.4));
      o=vec4(g*mix(1.,.45,sea),al,h);
    }`;
// what lies behind everything. drawn last, only where nothing stands
export const BACK_V = `out vec2 vN;
  void main(){
    vN=position.xy;
    gl_Position=vec4(position.xy,1.,1.);
  }`;
export const BACK_F = /*glsl*/ `layout(location=0) out vec4 o0;
  layout(location=1) out vec4 o1;
  in vec2 vN;
  uniform mat4 uIP;
  uniform mat4 uCW;
  uniform sampler2D tPA,tPB,tMo;
  uniform vec3 uPl;
  uniform vec3 uMc,uSunM,uMSun,uMDark,uRimC;
  uniform float uMR,uCor,uStar,uDia,uRed,uBolt;
  uniform vec4 uCutA,uCutB;
  uniform vec3 uOff[3];
  uniform float uCutG,uHazeM,uVeil;
  uniform vec3 uSd;
  vec4 plate(sampler2D s,vec3 d){
    float az=atan(d.x,-d.z),el=asin(clamp(d.y,-1.,1.));
    vec2 u=vec2(az/uPl.x*.5+.5,(el-uPl.y)/(uPl.z-uPl.y));
    return texture(s,clamp(u,.0005,.9995));
  }
  // moon: a solid ball in three pieces. each piece is the ball between cutting planes, so the wound has a face
  vec4 moon(vec3 ro,vec3 rd,out vec3 em){
    em=vec3(0.);
    float bt=1e9;
    vec4 res=vec4(0.);
    for(int k=0;k<3;k++){
      vec3 c=uMc+uOff[k],oc=ro-c;
      float b=dot(oc,rd),q=dot(oc,oc)-uMR*uMR,D=b*b-q;
      if(D<0.)continue;
      D=sqrt(D);
      float t0=-b-D,t1=-b+D;
      if(t1<0.)continue;
      // half spaces: piece 0 above A, piece 1 below A and above B, piece 2 below A and below B
      vec4 A=uCutA,B=uCutB;
      float sA=k==0?1.:-1.,sB=k==1?1.:-1.;
      vec3 nc=vec3(0.);
      float te=t0,tx=t1;
      for(int j=0;j<2;j++){
        if(j==1&&k==0)break;
        vec4 P=j==0?A*sA:B*sB;
        if(uCutG<=0.)break;
        float den=dot(P.xyz,rd),d0=dot(P.xyz,oc)/uMR-P.w;
        float t=-d0*uMR/den;
        if(den>0.){
          if(t>te){
            te=t;
            nc=-P.xyz;
          }
        } else{
          tx=min(tx,t);
        }
      }
      if(te>=tx||te>=bt)continue;
      bt=te;
      vec3 p=(oc+rd*te)/uMR;
      vec3 col;
      if(dot(nc,nc)>.5){
        float n=texture(uN3,p*.9).a*.6+texture(uN3,p*3.3).b*.4,n2=texture(uN3,p*7.).a;
        float edge=smoothstep(.0,.35,1.-length(p));
        col=mix(vec3(.5),vec3(.10,.09,.09),edge)*(.25+1.3*n*n2*1.8)*max(dot(nc,uMSun)*.5+.5,0.)*.5*uSunM;
        em+=uRimC*uCutG*(pow(n,4.)*1.2)*(.3+edge);
      }
      else{
        vec3 F=normalize(-uMc),X=normalize(cross(vec3(0,1,0),F)),Y=cross(F,X);
        vec3 l=vec3(dot(p,X),dot(p,Y),dot(p,F));
        vec4 m=texture(tMo,l.xy*.4995+.5);
        vec3 tx2=normalize(cross(vec3(0,1,0),l)),ty=cross(l,tx2);
        vec3 n=normalize(l+(tx2*m.x+ty*m.y)*.85);
        n=normalize(X*n.x+Y*n.y+F*n.z);
        float nl=max(dot(n,uMSun),0.),g=max(dot(p,uMSun)+.04,0.);
        float nv=max(dot(n,-rd),.05);
        float ls=nl*2./(nl+nv+.0001)*.62+nl*.38;
        col=uSunM*m.z*ls*smoothstep(0.,.10,g)+uMDark*m.z*(.45+.55*max(dot(n,F),0.)*1.);
        if(uCutG>0.){
          float dA=abs(dot(A.xyz,p)-A.w),dB=k==0?9.:abs(dot(B.xyz,p)-B.w);
          float w=min(dA,dB);
          em+=uRimC*uCutG*(exp(-w*150.)*3.2+exp(-w*34.)*.35)*(.5+m.z);
        }
      }
      res=vec4(col,1.);
    }
    return res;
  }
  void main(){
    vec4 q=uIP*vec4(vN,1.,1.);
    vec3 rd=normalize(mat3(uCW)*(q.xyz/q.w));
    vec3 ro=uCam;
    rd.y*=uMirror;
    vec4 P=plate(tPA,rd);
    P.rgb*=uTA;
    if(uEK>.001){
      vec4 b=plate(tPB,rd);
      b.rgb*=uTB;
      P=mix(P,b,uEK);
    }
    vec3 bg=vec3(0.);
    if(uStar>0.){
      vec3 s=rd*210.,c=floor(s);
      float h=h11(dot(c,vec3(1.,57.,113.)));
      if(h>.955){
        vec3 r=fract(s)-.5-(h31(h*913.)-.5)*.7;
        float b=pow(h11(h*77.),7.);
        bg+=mix(vec3(.6,.75,1.2),vec3(1.2,.95,.7),h11(h*31.))*exp(-dot(r,r)*330.)*(.06+b*2.6)*uStar;
      }
      float mw=texture(uNz,rd.xy*.35+rd.z*.2).r;
      bg+=vec3(.010,.011,.016)*uStar*mw;
    }
    vec3 em;
    vec4 m=moon(ro,rd,em);
    vec3 md=normalize(uMc-ro);
    float an=acos(clamp(dot(rd,md),-1.,1.)),R=asin(uMR/length(uMc-ro));
    if(uCor>0.){
      float k=an/R;
      vec3 X=normalize(cross(vec3(0,1,0),md)),Y=cross(md,X);
      vec2 pq=vec2(dot(rd,X),dot(rd,Y));
      float th=atan(pq.y,pq.x);
      vec2 cd=vec2(cos(th),sin(th));
      float st=texture(uNz,cd*.33+vec2(k*.030,.2)).r*.6+texture(uNz,cd*1.4+vec2(.1,k*.05)).r*.4,fine=texture(uNz,cd*5.+vec2(k*.10,0.)).r;
      float pol=.55+.45*pow(abs(cd.x),1.5);
      float ks=max(k,1.);
      float c=(1.55*pow(ks,-15.)+.60*pow(ks,-5.5)*mix(.3,1.9,smoothstep(.36,.66,st))*(.75+.5*fine)+.11*pow(ks,-2.4)*smoothstep(.34,.70,st)*pol*2.);
      bg+=vec3(.90,.95,1.10)*c*uCor*step(1.-.004,k);
      float pr=smoothstep(.60,.80,texture(uNz,cd*.9+.4).g);
      bg+=vec3(1.6,.16,.22)*uCor*pr*exp(-pow((k-1.004)*95.,2.))*2.2;
      if(uDia>0.){
        vec3 dd=normalize(md+(X*-.62+Y*.785)*tan(R));
        float a2=acos(clamp(dot(rd,dd),-1.,1.));
        bg+=vec3(1.,.97,.92)*uDia*(6.*exp(-a2*a2*9000.)+.9*exp(-a2*60.)+.18*exp(-a2*12.));
      }
    }
    if(uSd.x>0.){
      float c=dot(rd,uKd);
      bg+=uSd*(smoothstep(cos(.0125),cos(.0105),c)*60.+pow(max(c,0.),900.)*1.2+pow(max(c,0.),90.)*.12);
    }
    bg=mix(bg,m.rgb+em,m.a);
    float vl=P.a<.001?1.:mix(1.,sat(uVeil+(1.-uVeil)*(exp(-max(rd.y,0.)*11.)*.95+(1.-P.a)*.10)),m.a);
    vec3 c=P.rgb*vl*mix(1.,1.,m.a)+bg*mix(P.a,smoothstep(0.,.05,P.a),m.a*(1.-uVeil)*.8);
    if(uHazeM>0.)c+=uMoC*.05*uHazeM*(exp(-max(an-R,0.)*7.)+.5*exp(-max(an-R,0.)*24.))*(.35+.65*P.a);
    float n=texture(uNz,rd.xy*.9+rd.z*.6).r;
    c*=1.+uBolt*(6.*smoothstep(.45,.75,n))*(1.-P.a*.6);
    c+=vec3(.35,.02,.03)*uRed*(1.-P.a)*smoothstep(.42,.7,texture(uNz,rd.xy*.5+vec2(.3,rd.z*.4)).r)*.3;
    float lw=exp(-max(rd.y,0.)*uFog.x*0.);
    o0=vec4(c*lw,1.);
    o1=vec4(.5,.5,1.,0.);
  }`;
// the four places. numbers are light, not paint
export const PLACES = {
  dawn: {
    cy: 0,
    cZen: [0.17, 0.29, 0.5],
    cHor: [0.74, 0.77, 0.82],
    cGlow: [3.6, 2.5, 1.5],
    cSun: [3.0, 2.5, 1.8],
    cAmb: [0.42, 0.5, 0.66],
    cLand: [0.045, 0.048, 0.06],
    cl: [0.55, 1.9, 1.7, 1.9],
    c2: [0.44, 0.5, 0.55, 0.35],
    mt: [2.9, 13, 1.0, 0.052],
    seed: 1.7,
  },
  rise: {
    cy: 0,
    cZen: [0.105, 0.185, 0.36],
    cHor: [0.8, 0.6, 0.5],
    cGlow: [4.6, 2.35, 1.0],
    cSun: [4.2, 2.5, 1.5],
    cAmb: [0.3, 0.33, 0.46],
    cLand: [0.07, 0.07, 0.085],
    cl: [0.5, 2.0, 2.1, 1.7],
    c2: [0.62, 0.4, 0.6, 0.35],
    mt: [2.9, 13, 0.9, 0.044],
    seed: 8.1,
  },
  storm: {
    cy: 0,
    cZen: [0.02, 0.026, 0.036],
    cHor: [0.062, 0.074, 0.094],
    cGlow: [0.16, 0.18, 0.22],
    cSun: [1.25, 1.32, 1.5],
    cAmb: [0.03, 0.038, 0.052],
    cLand: [0.05, 0.05, 0.055],
    hole: 0.75,
    cl: [1.12, 3.2, 1.5, 2.4],
    c2: [0.5, 0.8, 0.6, 0.3],
    mt: [3.1, 12, 0.7, 0.03],
    seed: 4.3,
  },
  night: {
    cy: 0,
    cZen: [0.007, 0.009, 0.018],
    cHor: [0.026, 0.023, 0.038],
    cGlow: [0.06, 0.05, 0.054],
    cSun: [1.5, 1.38, 1.3],
    cAmb: [0.022, 0.021, 0.032],
    cLand: [0.05, 0.045, 0.05],
    cl: [0.43, 2.6, 2.0, 1.7],
    c2: [0.62, 0.4, 0.6, 0.35],
    mt: [2.9, 13, 0.8, 0.03],
    seed: 8.1,
  },
  clouds: {
    cy: 5.0,
    cZen: [0.003, 0.005, 0.013],
    cHor: [0.034, 0.018, 0.028],
    cGlow: [0.06, 0.04, 0.04],
    cSun: [2.6, 2.3, 2.15],
    cAmb: [0.011, 0.012, 0.026],
    cLand: [0, 0, 0],
    cl: [0.9, 8.0, 0.9, 6.0],
    c2: [0.62, 0.2, 0.6, 0.28],
    mt: [0, 1, 1, 0],
    tw: 2.7,
    seed: 2.9,
  },
};
export function bakeSkies(en, size = [6144, 2048]) {
  const mk = (w, h, m) =>
    new T.WebGLRenderTarget(w, h, {
      type: T.HalfFloatType,
      minFilter: m ? T.LinearMipmapLinearFilter : T.LinearFilter,
      magFilter: T.LinearFilter,
      generateMipmaps: !!m,
      depthBuffer: false,
      wrapS: m ? T.RepeatWrapping : T.ClampToEdgeWrapping,
    });
  const S = {};
  const NP = 6,
    U = {
      uTw: { value: 0.9 },
      uPass: { value: 0 },
      uHole: { value: 0 },
      uRect: { value: new T.Vector4(0, 0, 1, 1) },
      uPlate: { value: 0 },
      uCy: { value: 0 },
      uSeedS: { value: 0 },
      uPl: { value: V(...PLATE) },
      uNz: { value: en.noise },
      uN3: { value: en.noise3 },
      sDir: { value: V() },
      uCl: { value: new T.Vector4() },
      uC2: { value: new T.Vector4() },
      uMt: { value: new T.Vector4() },
    };
  for (const c of ['cZen', 'cHor', 'cGlow', 'cSun', 'cAmb', 'cLand']) U[c] = { value: V() };
  const m = en.raw(SKY_F, U);
  Object.assign(m, {
    transparent: true,
    blending: T.CustomBlending,
    blendSrc: T.ConstantAlphaFactor,
    blendDst: T.OneMinusConstantAlphaFactor,
    blendSrcAlpha: T.ConstantAlphaFactor,
    blendDstAlpha: T.OneMinusConstantAlphaFactor,
    blendAlpha: 1,
  });
  const tiles = (rt, nx, ny) => {
    const w = rt.width / nx,
      h = rt.height / ny;
    for (let y = 0; y < ny; y++)
      for (let x = 0; x < nx; x++) {
        rt.viewport.set(x * w, y * h, w, h);
        rt.scissor.set(x * w, y * h, w, h);
        rt.scissorTest = true;
        const g = rt.texture.generateMipmaps;
        rt.texture.generateMipmaps = g && x === nx - 1 && y === ny - 1;
        U.uRect.value.set(x / nx, y / ny, 1 / nx, 1 / ny);
        for (let k = 0; k < NP; k++) {
          U.uPass.value = k;
          m.blendAlpha = 1 / (k + 1);
          en.quad(m, rt);
        }
        rt.texture.generateMipmaps = g;
        en.r.getContext().flush();
      }
    rt.viewport.set(0, 0, rt.width, rt.height);
    rt.scissorTest = false;
  };
  const one = (n, p) => {
    for (const c of ['cZen', 'cHor', 'cGlow', 'cSun', 'cAmb', 'cLand']) U[c].value.set(...p[c]);
    U.uCy.value = p.cy;
    U.uSeedS.value = p.seed;
    U.uTw.value = p.tw || 0.9;
    U.uHole.value = p.hole || 0;
    U.uCl.value.set(...p.cl);
    U.uC2.value.set(...p.c2);
    U.uMt.value.set(...p.mt);
    U.sDir.value.set(...en.KEYS[n]).normalize();
    const e = mk(1024, 512, 1),
      pl = mk(...size, 0);
    U.uPlate.value = 0;
    tiles(e, 4, 2);
    U.uPlate.value = 1;
    tiles(pl, 8, 4);
    return { env: e.texture, plate: pl.texture, sh: en.sh(e) };
  };
  for (const n in PLACES) S[n] = one(n, PLACES[n]);
  S.one = one;
  S.P = PLACES;
  const mo = mk(2048, 2048, 1);
  mo.texture.wrapS = T.ClampToEdgeWrapping;
  en.quad(en.raw(MOON_F, { uNz: { value: en.noise }, uN3: { value: en.noise3 } }), mo);
  S.moon = mo.texture;
  return S;
}
