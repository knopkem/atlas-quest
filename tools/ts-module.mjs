import { createHash } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const root = resolve(dirname(new URL(import.meta.url).pathname), '..');
const require = createRequire(join(root, 'package.json'));

function esbuildPath() {
  const vitePath = require.resolve('vite');
  return require.resolve('esbuild', { paths: [dirname(vitePath)] });
}

const esbuild = await import(esbuildPath());

/** Bundles a workspace TypeScript entry point into .cache and imports it (no runtime TS dependency). */
export async function importTs(relativeEntry) {
  const entry = join(root, relativeEntry);
  const result = await esbuild.build({
    entryPoints: [entry],
    bundle: true,
    platform: 'node',
    format: 'esm',
    target: 'node22',
    write: false,
    logLevel: 'silent',
  });
  const code = result.outputFiles[0].text;
  const hash = createHash('sha256').update(code).digest('hex').slice(0, 24);
  const cacheDir = join(root, '.cache', 'ts-modules');
  mkdirSync(cacheDir, { recursive: true });
  const outFile = join(cacheDir, `${relativeEntry.replace(/[^a-z0-9]+/gi, '-')}-${hash}.mjs`);
  writeFileSync(outFile, code);
  return import(pathToFileURL(outFile).href);
}
