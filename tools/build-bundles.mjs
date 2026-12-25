#!/usr/bin/env node
/** Compiles per-city metadata and packs all production ATP1 bundles and the root content index. */
import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import {
  attachBundleHashes,
  contentModule,
  hydrateCities,
  loadSourceContent,
  readJson,
  repoRoot,
  writeJson,
  writePublicContentIndex,
} from './content-lib.mjs';

const args = process.argv.slice(2);
if (!args.includes('--skip-landmarks')) {
  execFileSync('node', ['tools/generate-landmarks.mjs'], { cwd: repoRoot, stdio: 'inherit' });
  execFileSync('node', ['tools/generate-m7-landmarks.mjs'], { cwd: repoRoot, stdio: 'inherit' });
}

const source = loadSourceContent(repoRoot);
const baseCities = hydrateCities(repoRoot, source.sourceCities);
mkdirSync(join(repoRoot, '.cache', 'city-content'), { recursive: true });
mkdirSync(join(repoRoot, '.cache', 'bundle-reports'), { recursive: true });

for (const city of baseCities) {
  const cityLandmarks = source.landmarks.filter(
    (lm) => lm.cityId === city.id && lm.status !== 'disabled' && lm.status !== 'candidate',
  );
  const jsonPath = join(repoRoot, '.cache', 'city-content', `${city.id}.json`);
  writeJson(jsonPath, cityLandmarks);
  const sourceMeta = source.sourceCities.find((c) => c.id === city.id);
  execFileSync(
    'cargo',
    [
      'run',
      '-p',
      'mapforge',
      '--release',
      '--',
      'bundle',
      '--map-dir',
      join(repoRoot, sourceMeta.mapDir),
      '--landmarks-json',
      jsonPath,
      '--models-dir',
      join(repoRoot, '.cache', 'lmr', city.id),
      '--images-dir',
      join(repoRoot, 'content', 'images'),
      '--city-id',
      city.id,
      '--name',
      readJson(join(repoRoot, sourceMeta.mapDir, 'manifest.json')).name,
      '--country',
      city.countryCode,
      '--output',
      join(repoRoot, 'public', city.bundlePath),
      '--report',
      join(repoRoot, '.cache', 'bundle-reports', `${city.id}.json`),
    ],
    { cwd: repoRoot, stdio: 'inherit' },
  );
}

const cities = attachBundleHashes(repoRoot, baseCities);
const fullIndex = {
  formatVersion: 1,
  contentVersion: source.contentVersion,
  cities,
  landmarks: source.landmarks,
};
const mod = await contentModule();
const parsed = mod.parseContentIndex(fullIndex);
const result = mod.validateContentIndex(parsed, { profile: 'vertical-slice' });
if (result.errors.length > 0) {
  console.error(result.errors.join('\n'));
  process.exit(1);
}
writePublicContentIndex(repoRoot, fullIndex);
console.log('Bundles packed and public/content/index.json written with bundle hashes and byte lengths.');
for (const reportFile of cities) {
  const stats = readJson(join(repoRoot, '.cache', 'bundle-reports', `${reportFile.id}.json`));
  console.log(
    `  ${stats.cityId}: ${(stats.uncompressedBytes / 1048576).toFixed(2)} MB uncompressed, ${(stats.gzipBytes / 1048576).toFixed(2)} MB gzip`,
  );
}
