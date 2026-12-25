import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { importTs } from './ts-module.mjs';

export const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');

export function readJson(path) {
  return JSON.parse(readFileSync(path, 'utf8'));
}

export function writeJson(path, value) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, `${JSON.stringify(value, null, 2)}\n`);
}

export function sha256Hex(bytes) {
  return createHash('sha256').update(bytes).digest('hex');
}

export async function contentModule() {
  return importTs('packages/map-format/src/content.ts');
}

export function loadSourceContent(root = repoRoot) {
  const source = readJson(join(root, 'content', 'cities.source.json'));
  const landmarkDir = join(root, 'content', 'landmarks');
  const landmarks = readdirSync(landmarkDir)
    .filter((name) => name.endsWith('.json'))
    .sort()
    .map((name) => readJson(join(landmarkDir, name)));
  return {
    formatVersion: 1,
    contentVersion: source.contentVersion,
    sourceCities: source.cities,
    sourceTourPacks: source.tourPacks ?? [],
    cities: [],
    landmarks,
  };
}

export function hydrateCities(root, sourceCities) {
  return sourceCities.map((c) => {
    const mapDir = join(root, c.mapDir);
    const manifest = readJson(join(mapDir, 'manifest.json'));
    const w = manifest.world;
    return {
      id: c.id,
      name: c.name,
      countryCode: c.countryCode,
      continentId: c.continentId,
      ...(c.additionalCountryCodes ? { additionalCountryCodes: c.additionalCountryCodes } : {}),
      bundlePath: c.bundlePath ?? `cities/${c.id}.pack`,
      mapManifestId: manifest.id,
      center: { lon: manifest.projection.centerLon, lat: manifest.projection.centerLat },
      worldBounds: {
        minX: w.minX,
        maxX: w.minX + w.width,
        minZ: w.minZ,
        maxZ: w.minZ + w.depth,
      },
      ...(c.previewPath ? { previewPath: c.previewPath } : {}),
    };
  });
}

export function attachBundleHashes(root, cities) {
  return cities.map((city) => {
    const packPath = join(root, 'public', city.bundlePath);
    if (!existsSync(packPath)) return city;
    const bytes = readFileSync(packPath);
    return { ...city, sha256: sha256Hex(bytes), byteLength: bytes.byteLength };
  });
}

export function loadCityMetadataForBundle(root, cityId) {
  const source = readJson(join(root, 'content', 'cities.source.json'));
  const city = source.cities.find((c) => c.id === cityId);
  if (!city) throw new Error(`Unknown cityId ${cityId} in content/cities.source.json`);
  return loadSourceContent(root).landmarks.filter(
    (lm) => lm.cityId === cityId && lm.status !== 'disabled' && lm.status !== 'candidate',
  );
}

export function writePublicContentIndex(root, contentIndex) {
  const publicIndex = {
    formatVersion: 1,
    contentVersion: contentIndex.contentVersion,
    cities: contentIndex.cities,
    landmarks: contentIndex.landmarks.filter((lm) => lm.status !== 'candidate'),
    tourPacks: contentIndex.tourPacks ?? [],
  };
  const out = join(root, 'public', 'content', 'index.json');
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, `${JSON.stringify(publicIndex, null, 2)}\n`);
  return out;
}

export async function parseAndValidate(index, options) {
  const mod = await contentModule();
  const parsed = mod.parseContentIndex(index);
  return { parsed, result: mod.validateContentIndex(parsed, options) };
}
