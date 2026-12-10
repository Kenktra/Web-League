/**
 * Headless physics regression run. Bundles the deterministic self-tests with
 * Vite (SSR) and executes them in Node: no browser, no WebGL needed.
 * Runs automatically before `npm run build`.
 */
import { build } from 'vite';
import { mkdir, rm } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';

const outDir = resolve('.tmp/physics');
await mkdir(outDir, { recursive: true });

await build({
  logLevel: 'silent',
  build: {
    ssr: resolve('src/engine/game/selftest.ts'),
    outDir,
    emptyOutDir: true,
    minify: false,
    reportCompressedSize: false,
  },
});

const mod = await import(pathToFileURL(resolve(outDir, 'selftest.js')).href);
const results = mod.runPhysicsTests();
let failed = 0;
for (const r of results) {
  if (!r.pass) failed++;
  console.log(`${r.pass ? 'PASS' : 'FAIL'}  ${r.name.padEnd(18)} ${r.detail}`);
}
await rm(outDir, { recursive: true, force: true });

console.log(`\n${results.length - failed}/${results.length} physics checks passed`);
process.exit(failed > 0 ? 1 : 0);
