// node build.mjs : bundles three.js and the film into one html file that opens from disk
import fs from 'node:fs';
import { build } from 'esbuild';

const root = new URL('.', import.meta.url);
const result = await build({
  entryPoints: [new URL('src/main.js', root).pathname],
  bundle: true,
  format: 'iife',
  minify: true,
  write: false,
  target: 'es2022',
  charset: 'utf8',
  legalComments: 'inline',
});
const js = result.outputFiles[0].text.replace(/<\/script/g, '<\\/script');
const page = fs.readFileSync(new URL('src/page.html', root), 'utf8').replace('/*JS*/', () => js);

fs.mkdirSync(new URL('dist/', root), { recursive: true });
fs.writeFileSync(new URL('dist/three-swords.html', root), page);
console.log(`dist/three-swords.html ${(page.length / 1024).toFixed(0)} KB`);
