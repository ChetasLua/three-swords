// node tools/wav.mjs out.wav : the film's own score, run outside the browser
import fs from 'node:fs';
import { score } from '../src/score.js';
const t = Date.now(),
  [L, R] = score(48000, 29),
  n = L.length,
  b = Buffer.alloc(44 + n * 4);
console.log('score', Date.now() - t, 'ms');
b.write('RIFF', 0);
b.writeUInt32LE(36 + n * 4, 4);
b.write('WAVEfmt ', 8);
b.writeUInt32LE(16, 16);
b.writeUInt16LE(1, 20);
b.writeUInt16LE(2, 22);
b.writeUInt32LE(48000, 24);
b.writeUInt32LE(192000, 28);
b.writeUInt16LE(4, 32);
b.writeUInt16LE(16, 34);
b.write('data', 36);
b.writeUInt32LE(n * 4, 40);
for (let i = 0; i < n; i++) {
  b.writeInt16LE(Math.round(L[i] * 32767), 44 + i * 4);
  b.writeInt16LE(Math.round(R[i] * 32767), 46 + i * 4);
}
fs.writeFileSync(process.argv[2], b);
