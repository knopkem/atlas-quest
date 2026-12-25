#!/usr/bin/env node
/**
 * Reproduces the intermediate OSM city map packs listed in content/city-bake-sources.json.
 * Only `mapforge fetch` accesses Overpass; `--offline` uses already cached `.osm` extracts.
 * Existing `public/maps` fixture packs (Prague, Leipzig) are never touched.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { repoRoot } from './content-lib.mjs';
import { applyLandPatches } from './land-patches.mjs';

const offline = process.argv.includes('--offline');
const cityFlag = process.argv.indexOf('--city');
const selectedCities =
  cityFlag >= 0 && process.argv[cityFlag + 1]
    ? new Set(process.argv[cityFlag + 1].split(',').map((id) => id.trim()))
    : null;
const spec = JSON.parse(readFileSync(join(repoRoot, 'content', 'city-bake-sources.json'), 'utf8'));
const bakes = selectedCities ? spec.bakes.filter((entry) => selectedCities.has(entry.id)) : spec.bakes;

for (const entry of bakes) {
  const osmPath = join(repoRoot, entry.osmInput);
  if (!offline || !existsSync(osmPath)) {
    if (existsSync(osmPath)) {
      console.log(`Using cached OSM extract ${entry.osmInput}`);
    } else {
      console.log(`Fetching OSM extract for ${entry.id} (${entry.bbox})`);
      execFileSync(
        'cargo',
        [
          'run',
          '-p',
          'mapforge',
          '--release',
          '--',
          'fetch',
          `--bbox=${entry.bbox}`,
          '--max-megabytes',
          String(entry.maxMegabytes ?? 256),
          '--output',
          entry.osmInput,
        ],
        { cwd: repoRoot, stdio: 'inherit' },
      );
    }
  } else {
    console.log(`Offline mode: using ${entry.osmInput}`);
  }
  execFileSync(
    'cargo',
    [
      'run',
      '-p',
      'mapforge',
      '--release',
      '--',
      'bake',
      '--input',
      entry.osmInput,
      '--output',
      entry.mapOutput,
      '--id',
      entry.id,
      '--name',
      entry.name,
      `--bbox=${entry.bbox}`,
      '--resolution',
      String(entry.resolution),
      '--seed',
      String(entry.seed),
      '--generated-at',
      entry.generatedAt,
      ...(entry.noInferredProps ? ['--no-inferred-props'] : []),
    ],
    { cwd: repoRoot, stdio: 'inherit' },
  );
  if (entry.landPatches) applyLandPatches(join(repoRoot, entry.mapOutput), entry.landPatches);
}
console.log(`Baked ${bakes.length} intermediate city packs into .cache/maps.`);
