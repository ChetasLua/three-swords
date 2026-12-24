// page: draws the film live at the window's own resolution, sound is synthesised on this machine
import { Film, DUR, FPS } from './film.js';
import { score } from './score.js';
const cv = document.getElementById('film'),
  pill = document.getElementById('pill'),
  bar = document.getElementById('bar');
let film;
const capture = /capture/.test(location.hash);
try {
  film = window.FILM = new Film(cv, capture ? 1 : 0.5);
  window.DUR = DUR;
  window.FPS = FPS;
} catch (e) {
  window.__ERR = (window.__ERR || '') + e.stack;
  console.error(e.stack);
}
window.__frame = (t, sub = 32, W = 1920, H = 1080, o = {}) => {
  window.__hold = true;
  if (cv.width !== W || cv.height !== H) {
    cv.width = W;
    cv.height = H;
  }
  film.en.size(W, H);
  film.frame(t, { sub, ...o });
};
window.__frameA = async (t, sub, W, H, o = {}) => {
  window.__hold = true;
  if (cv.width !== W || cv.height !== H) {
    cv.width = W;
    cv.height = H;
  }
  film.en.size(W, H);
  await film.frameAsync(t, { sub, ...o });
};
let ctx = null,
  src = null,
  buf = null,
  base = performance.now(),
  off = 0,
  wait = null,
  q = 0.8,
  times = [];
const make = () =>
  wait ||
  (wait = new Promise((res) => {
    const done = ([L, R]) => res([L, R]);
    try {
      const w = new Worker(
        URL.createObjectURL(
          new Blob([`const s=${score.toString()};const o=s(48000,${DUR});postMessage(o,[o[0].buffer,o[1].buffer])`], {
            type: 'text/javascript',
          }),
        ),
      );
      w.onmessage = (e) => {
        done(e.data);
        w.terminate();
      };
      w.onerror = () => setTimeout(() => done(score(48000, DUR)), 10);
    } catch {
      setTimeout(() => done(score(48000, DUR)), 10);
    }
  }));
const now = () => (ctx && src ? (((ctx.currentTime - off) % DUR) + DUR) % DUR : ((performance.now() - base) / 1000) % DUR);
async function sound() {
  if (src) {
    src.stop();
    src = null;
    base = performance.now() - now() * 1000;
    pill.textContent = 'sound on';
    return;
  }
  pill.textContent = '…';
  ctx = ctx || new (window.AudioContext || window.webkitAudioContext)({ sampleRate: 48000 });
  ctx.resume();
  const [L, R] = await make();
  if (!buf) {
    buf = ctx.createBuffer(2, L.length, 48000);
    buf.copyToChannel(L, 0);
    buf.copyToChannel(R, 1);
  }
  src = ctx.createBufferSource();
  src.buffer = buf;
  src.loop = true;
  src.loopEnd = DUR;
  src.connect(ctx.destination);
  off = ctx.currentTime + 0.05;
  src.start(off);
  document.body.classList.add('heard');
  pill.textContent = 'sound off';
}
if (!capture) {
  addEventListener('click', sound);
  addEventListener('keydown', (e) => {
    if (e.code === 'Space') sound();
    if (e.key === 'f') document.documentElement.requestFullscreen?.();
  });
  let idle;
  addEventListener('mousemove', () => {
    document.body.classList.add('awake');
    clearTimeout(idle);
    idle = setTimeout(() => document.body.classList.remove('awake'), 1600);
  });
  make();
  let last = performance.now(),
    fn = -1;
  const size = () => {
    const dpr = Math.min(devicePixelRatio || 1, 2),
      w = innerWidth * dpr,
      h = innerHeight * dpr,
      k = Math.min(1, Math.sqrt(2.3e6 / (w * h))) * q;
    const W = Math.max(640, Math.round((w * k) / 2) * 2),
      H = Math.max(360, Math.round((h * k) / 2) * 2);
    if (cv.width !== W || cv.height !== H) {
      cv.width = W;
      cv.height = H;
      film.en.size(W, H);
    }
  };
  // 24 pictures a second like the finished film; resolution follows the machine
  const loop = () => {
    requestAnimationFrame(loop);
    if (window.__hold || document.hidden) return;
    const t = now(),
      f = Math.floor(t * FPS);
    if (f === fn) return;
    fn = f;
    const n = performance.now(),
      d = n - last;
    last = n;
    times.push(d);
    if (times.length >= 24) {
      const s = times.slice().sort((a, b) => a - b)[12];
      times = [];
      if (s > 50 && q > 0.36) q *= 0.85;
      else if (s < 43 && q < 1) q = Math.min(1, q * 1.04);
    }
    size();
    film.frame(f / FPS, { sub: 3, live: true });
    bar.style.transform = `scaleX(${t / DUR})`;
    window.__live = (window.__live || 0) + 1;
  };
  size();
  for (const t of [0.5, 1.6, 3.2, 8.2, 16, 17.8, 19.6, 21, 24.6, 28]) film.frame(t, { sub: 1, live: true });
  film.en.r.getContext().finish();
  base = performance.now();
  document.body.classList.add('go');
  loop();
}
window.__READY = true;
window.__q = () => q;
// look inside: the simulated gas, frame by frame
window.__gas = (chan = 0, W = 1536, H = 1024) => {
  window.__hold = true;
  cv.width = W;
  cv.height = H;
  const en = film.en;
  en.size(W, H);
  const m = en.raw(
    `precision highp float;
      precision highp sampler2DArray;
      in vec2 vUv;
      out vec4 o;
      uniform sampler2DArray t;
      uniform float c;
      void main(){
        vec2 g=vec2(4.,2.),q=vUv*g;
        vec2 k=floor(q);
        float f=((1.-k.y)*4.+k.x)*6.+3.+(c>1.5?48.:0.);
        vec4 d=texture(t,vec3(fract(q),f));
        vec3 a=vec3(1.6,.7,.25)*pow(d.x,3.)*1.6+vec3(1.)*pow(d.x,8.);
        o=vec4(c!=1.?a:vec3(d.y*d.y),1.);
      }`,
    { t: { value: en.fire }, c: { value: chan } },
  );
  en.quad(m, null);
};
window.__plate = (n, k = 1) => {
  window.__hold = true;
  cv.width = 1600;
  cv.height = 560;
  const en = film.en;
  en.size(1600, 560);
  en.quad(
    en.raw(
      `precision highp float;
        in vec2 vUv;
        out vec4 o;
        uniform sampler2D t;
        uniform float k;
        void main(){
          vec4 a=texture(t,vUv);
          vec3 c=a.rgb*k;
          c=c/(1.+c);
          o=vec4(pow(c,vec3(1./2.2)),1.);
        }`,
      { t: { value: en.S[n].plate }, k: { value: k } },
    ),
    null,
  );
};
window.__sky = (n, o, k) => {
  film.en.S.tmp = film.en.S.one(n, { ...film.en.S.P[n], ...o });
  __plate('tmp', k);
};
