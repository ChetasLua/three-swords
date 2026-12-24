// node tools/encode.mjs out.h264 [WxH] [t0] [t1] : draws every frame in order in headless Chrome, encodes on the GPU
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
const out = process.argv[2],
  [W, H] = (process.argv[3] || '3840x2160').split('x').map(Number),
  T0 = +(process.argv[4] || 0),
  T1 = +(process.argv[5] || 29),
  FPS = 24,
  MB = +(process.env.MBPS || 60),
  SUB = +(process.env.SUB || 48),
  prof = fs.mkdtempSync(path.join(os.tmpdir(), 'three-swords-'));
const ch = spawn(
  process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  [
    '--headless=new',
    '--remote-debugging-port=0',
    '--user-data-dir=' + prof,
    '--use-angle=' + (process.env.ANGLE || 'metal'),
    '--enable-gpu',
    '--ignore-gpu-blocklist',
    '--mute-audio',
    '--no-first-run',
    'about:blank',
  ],
  { stdio: ['ignore', 'ignore', 'pipe'] },
);
const kill = () => {
    try {
      ch.kill('SIGKILL');
    } catch {}
    try {
      fs.rmSync(prof, { recursive: true, force: true });
    } catch {}
  },
  guard = setTimeout(() => {
    console.error('timeout');
    kill();
    process.exit(2);
  }, 2400000);
const ev = await new Promise((r) => {
    let b = '';
    ch.stderr.on('data', (d) => {
      b += d;
      const m = b.match(/ws:\/\/[^\s]+/);
      if (m) r(m[0]);
    });
  }),
  list = await (await fetch(`http://127.0.0.1:${new URL(ev).port}/json/list`)).json();
const ws = new WebSocket(list.find((x) => x.type === 'page').webSocketDebuggerUrl);
await new Promise((r) => (ws.onopen = r));
let id = 0;
const pend = new Map();
ws.onmessage = (m) => {
  const d = JSON.parse(m.data);
  if (d.id) {
    const p = pend.get(d.id);
    pend.delete(d.id);
    d.error ? p[1](new Error(JSON.stringify(d.error))) : p[0](d.result);
  } else if (d.method === 'Runtime.exceptionThrown') console.log('[throw]', d.params.exceptionDetails.exception?.description);
};
const S = (method, params = {}) =>
    new Promise((r, j) => {
      pend.set(++id, [r, j]);
      ws.send(JSON.stringify({ id, method, params }));
    }),
  J = async (e) => {
    const r = await S('Runtime.evaluate', { expression: e, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || 'eval');
    return r.result.value;
  };
try {
  await S('Runtime.enable');
  await S('Page.enable');
  await S('Page.navigate', {
    url:
      'file://' +
      path.resolve(process.env.PAGE || 'dist/three-swords.html') +
      '#capture',
  });
  for (let i = 0; i < 400; i++) {
    await new Promise((r) => setTimeout(r, 100));
    if (await J('!!window.__READY')) break;
  }
  if (
    !(await J(
      `(async()=>{__frame(1,1,${W},${H});const c={codec:'avc1.640033',width:${W},height:${H},bitrate:${MB}e6,framerate:${FPS},hardwareAcceleration:'${process.env.HW || 'prefer-hardware'}',avc:{format:'annexb'},latencyMode:'quality'},s=await VideoEncoder.isConfigSupported(c);window.__q=[];window.__e=null;window.__enc=new VideoEncoder({output:k=>{const b=new Uint8Array(k.byteLength);k.copyTo(b);__q.push(b)},error:e=>__e=e.message});__enc.configure(c);return s.supported})()`,
    ))
  )
    throw new Error('encoder not available');
  const A = Math.round(T0 * FPS),
    N = Math.round(T1 * FPS),
    f = fs.openSync(out, 'w'),
    t0 = Date.now(),
    B = +(process.env.B || 4);
  for (let a = A; a < N; a += B) {
    const s = await J(
      `(async()=>{const cv=document.getElementById('film');for(let n=${a};n<${Math.min(a + B, N)};n++){const t=n/${FPS};await __frameA(t,${SUB},${W},${H});const v=new VideoFrame(cv,{timestamp:Math.round(n*1e6/${FPS}),duration:Math.round(1e6/${FPS})});__enc.encode(v,{keyFrame:n%${FPS}===0});v.close();while(__enc.encodeQueueSize>3)await new Promise(r=>setTimeout(r,2))}if(${a + B}>=${N})await __enc.flush();if(__e)throw new Error(__e);const q=__q.splice(0);let L=0;for(const b of q)L+=b.length;const o=new Uint8Array(L);let p=0;for(const b of q){o.set(b,p);p+=b.length}return await new Promise(r=>{const d=new FileReader;d.onload=()=>r(d.result.slice(d.result.indexOf(',')+1));d.readAsDataURL(new Blob([o]))})})()`,
    );
    if (s) fs.writeSync(f, Buffer.from(s, 'base64'));
    if ((a - A) % 48 === 0) console.log(a, ((Date.now() - t0) / 1000).toFixed(0) + ' s');
  }
  fs.closeSync(f);
  const er = await J('window.__ERR||null');
  console.log(
    `${N - A} frames in ${((Date.now() - t0) / 1000).toFixed(1)} s, ${(fs.statSync(out).size / 1e6).toFixed(1)} MB`,
    er || '',
  );
} catch (e) {
  console.error('ERR', e.message);
  process.exitCode = 1;
} finally {
  clearTimeout(guard);
  kill();
}
process.exit();
