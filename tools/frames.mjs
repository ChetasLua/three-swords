// node tools/frames.mjs out.mjpeg [WxH] [t0] [t1] : draws every frame in order in headless Chrome, saves them as near-lossless pictures in one file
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
  await J(`__frame(1,1,${W},${H})`);
  const A = Math.round(T0 * FPS),
    N = Math.round(T1 * FPS),
    f = fs.openSync(out, 'w'),
    t0 = Date.now(),
    B = 1;
  for (let a = A; a < N; a++) {
    const s = await J(
      `(async()=>{const cv=document.getElementById('film');await __frameA(${a}/${FPS},${SUB},${W},${H});const b=await new Promise(r=>cv.toBlob(r,'image/jpeg',.985));return await new Promise(r=>{const d=new FileReader;d.onload=()=>r(d.result.slice(d.result.indexOf(',')+1));d.readAsDataURL(b)})})()`,
    );
    if (!s || s.length < 9999) throw new Error('empty frame ' + a);
    fs.writeSync(f, Buffer.from(s, 'base64'));
    if ((a - A) % 12 === 0) console.log(a, ((Date.now() - t0) / 1000).toFixed(0) + ' s');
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
