#!/usr/bin/env node
/**
 * Build-time content CLI for Atlas Quest.
 * Subcommands:
 *   content validate [--profile vertical-slice|release] [--strict-warnings]
 *   content candidates --osm <file.osm> --city <cityId> [--out content/candidates/<cityId>.json]
 *   content fetch-wiki [--queries content/wiki-queries.json]
 *
 * Network access only happens inside `fetch-wiki`, never during validation or gameplay.
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { readFile } from 'node:fs/promises';
import {
  attachBundleHashes,
  contentModule,
  hydrateCities,
  loadSourceContent,
  parseAndValidate,
  readJson,
  repoRoot,
  writeJson,
  writePublicContentIndex,
} from './content-lib.mjs';
import { importTs } from './ts-module.mjs';

const USER_AGENT =
  'AtlasQuestContentBuilder/0.1 (offline educational city quiz; https://github.com/atlas-quest/build)';
let lastRequestAt = 0;

async function rateLimitedFetch(url, { timeoutMs = 20_000, retries = 3 } = {}) {
  for (let attempt = 0; attempt <= retries; attempt++) {
    const wait = Math.max(0, 2000 - (Date.now() - lastRequestAt));
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    lastRequestAt = Date.now();
    try {
      const response = await fetch(url, {
        headers: { 'User-Agent': USER_AGENT, Accept: 'application/json' },
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (response.status === 429 || response.status >= 500) {
        if (attempt < retries) {
          const retryAfter = Number(response.headers.get('retry-after')) || 0;
          const delayMs = Math.max(retryAfter * 1000, 5000 * 2 ** attempt);
          await new Promise((r) => setTimeout(r, delayMs));
          continue;
        }
      }
      if (!response.ok) throw new Error(`HTTP ${response.status} from ${url}`);
      if (!response.headers.get('content-type')?.includes('json'))
        throw new Error(`Non-JSON response from ${url}`);
      return await response.json();
    } catch (error) {
      if (attempt >= retries) throw error;
      await new Promise((r) => setTimeout(r, 1200 * 2 ** attempt));
    }
  }
  throw new Error(`Failed to fetch ${url}`);
}

async function commandValidate(args) {
  const profileIdx = args.indexOf('--profile');
  const profile = profileIdx >= 0 ? args[profileIdx + 1] : 'vertical-slice';
  const strictWarnings = args.includes('--strict-warnings');
  const root = repoRoot;
  const source = loadSourceContent(root);
  const cities = hydrateCities(root, source.sourceCities);
  const index = {
    formatVersion: 1,
    contentVersion: source.contentVersion,
    cities,
    landmarks: source.landmarks,
    tourPacks: source.sourceTourPacks,
  };
  await parseAndValidate(index);
  // Attach bundle hashes if bundles exist, and verify model/image sections inside bundles.
  const hydratedCities = attachBundleHashes(root, cities);
  const fullIndex = {
    formatVersion: 1,
    contentVersion: source.contentVersion,
    cities: hydratedCities,
    landmarks: source.landmarks,
    tourPacks: source.sourceTourPacks,
  };
  const reparsed = (await contentModule()).parseContentIndex(fullIndex);

  const availableModelSections = {};
  const availableImageSections = {};
  for (const city of hydratedCities) {
    const packPath = join(root, 'public', city.bundlePath);
    if (!existsSync(packPath)) continue;
    const bytes = new Uint8Array(await readFile(packPath));
    const { parseAtp1 } = await importTs('packages/map-format/src/atp1.ts');
    const bundle = parseAtp1(bytes);
    availableModelSections[city.id] = new Set(
      bundle.listPaths('landmarks/').filter((p) => p.endsWith('.lmr')),
    );
    availableImageSections[city.id] = new Set(bundle.listPaths('images/'));
  }

  const result = (await contentModule()).validateContentIndex(reparsed, {
    profile,
    availableModelSections,
    availableImageSections,
  });

  // Asset budget and orphan checks on public/cities and public/content.
  const citiesDir = join(root, 'public', 'cities');
  if (existsSync(citiesDir)) {
    const expectedBundles = new Set(hydratedCities.map((c) => c.bundlePath.split('/').pop()));
    for (const file of readdirSync(citiesDir)) {
      if (file.endsWith('.pack') && !expectedBundles.has(file))
        result.errors.push(`Unreferenced production city bundle public/cities/${file}`);
      if (!file.endsWith('.pack'))
        result.warnings.push(`Unexpected non-bundle file in public/cities: ${file}`);
    }
  }
  for (const lm of source.landmarks) {
    if (lm.model && lm.status !== 'disabled' && lm.model.bounds) {
      const span = Math.max(...[0, 1, 2].map((a) => lm.model.bounds.max[a] - lm.model.bounds.min[a]));
      if (span > 0 && lm.model.sourceRevision === '') result.errors.push(`${lm.id}: missing model revision`);
    }
  }

  writePublicContentIndex(root, { ...fullIndex, landmarks: fullIndex.landmarks });

  for (const warning of result.warnings) console.warn(`warning: ${warning}`);
  if (result.errors.length > 0) {
    for (const error of result.errors) console.error(`error: ${error}`);
    console.error(
      `content validate (${profile}): ${result.errors.length} error(s), ${result.warnings.length} warning(s)`,
    );
    process.exitCode = 1;
    return;
  }
  if (strictWarnings && result.warnings.length > 0) {
    console.error(`content validate failed with --strict-warnings (${result.warnings.length})`);
    process.exitCode = 1;
    return;
  }
  console.log(
    `content validate (${profile}): OK — ${reparsed.cities.length} cities, ${reparsed.landmarks.length} metadata records, quiz-ready per city: ${JSON.stringify(result.quizReadyByCity)}`,
  );
}

async function commandCandidates(args) {
  const osmIdx = args.indexOf('--osm');
  const cityIdx = args.indexOf('--city');
  if (osmIdx < 0 || cityIdx < 0) throw new Error('candidates requires --osm <file.osm> and --city <id>');
  const osmPath = resolve(repoRoot, args[osmIdx + 1]);
  const cityId = args[cityIdx + 1];
  const source = readJson(join(repoRoot, 'content', 'cities.source.json'));
  const city = source.cities.find((c) => c.id === cityId);
  if (!city) throw new Error(`Unknown city ${cityId}`);
  const manifest = readJson(join(repoRoot, city.mapDir, 'manifest.json'));
  const { minX, minZ, width, depth } = manifest.world;
  const proj = manifest.projection;
  const toLocal = (lon, lat) => {
    const R = proj.equatorialRadiusMetres;
    return [
      (lon - proj.centerLon) * (Math.PI / 180) * R * Math.cos((proj.centerLat * Math.PI) / 180),
      -(lat - proj.centerLat) * (Math.PI / 180) * R,
    ];
  };

  // Stream XML tags line-wise (Overpass OSM XML is line-oriented for elements/attributes).
  const xml = readFileSync(osmPath, 'utf8');
  const nodes = new Map();
  const candidates = [];
  const nodeRegex = /<node\s+([^>]*)>([\s\S]*?)<\/node>|<node\s+([^>]*)\/>/g;
  const wayRegex = /<way\s+([^>]*)>([\s\S]*?)<\/way>/g;
  const tagRegex = /<tag\s+k="([^"]*)"\s+v="([^"]*)"/g;
  const parseAttrs = (s) => Object.fromEntries([...s.matchAll(/(\w+)="([^"]*)"/g)].map((m) => [m[1], m[2]]));

  for (const m of xml.matchAll(nodeRegex)) {
    const attrs = parseAttrs(m[1] || m[3] || '');
    const lon = Number(attrs.lon);
    const lat = Number(attrs.lat);
    nodes.set(attrs.id, [lon, lat]);
    const body = m[2] || '';
    const tags = Object.fromEntries([...body.matchAll(tagRegex)].map((t) => [t[1], t[2]]));
    if (isCandidate(tags) && tags.name) {
      const [x, z] = toLocal(lon, lat);
      if (x >= minX && x <= minX + width && z >= minZ && z <= minZ + depth)
        candidates.push(makeCandidate('node', attrs.id, tags, lon, lat, x, z));
    }
  }
  for (const m of xml.matchAll(wayRegex)) {
    const attrs = parseAttrs(m[1]);
    const tags = Object.fromEntries([...(m[2] || '').matchAll(tagRegex)].map((t) => [t[1], t[2]]));
    if (!isCandidate(tags) || !tags.name) continue;
    const refs = [...(m[2] || '').matchAll(/<nd\s+ref="([^"]+)"/g)].map((r) => r[1]);
    const pts = refs.map((r) => nodes.get(r)).filter(Boolean);
    if (pts.length === 0) continue;
    const lon = pts.reduce((s, p) => s + p[0], 0) / pts.length;
    const lat = pts.reduce((s, p) => s + p[1], 0) / pts.length;
    const [x, z] = toLocal(lon, lat);
    if (x >= minX && x <= minX + width && z >= minZ && z <= minZ + depth)
      candidates.push(makeCandidate('way', attrs.id, tags, lon, lat, x, z));
  }
  candidates.sort((a, b) => b.importance - a.importance || a.id.localeCompare(b.id));
  const outIdx = args.indexOf('--out');
  const out =
    outIdx >= 0
      ? resolve(repoRoot, args[outIdx + 1])
      : join(repoRoot, 'content', 'candidates', `${cityId}.json`);
  writeJson(out, {
    cityId,
    generatedAt: new Date().toISOString(),
    policy: 'candidates-only: human review and explicit modelling required',
    count: candidates.length,
    candidates,
  });
  console.log(`Wrote ${candidates.length} build-time candidates for ${cityId} to ${out}`);
}

function isCandidate(t) {
  if (t.wikipedia || t.wikidata) return true;
  if (['church', 'cathedral', 'castle', 'monument', 'city_gate'].includes(t.historic)) return true;
  if (['church', 'cathedral'].includes(t.building)) return true;
  if (['townhall', 'theatre', 'arts_centre'].includes(t.amenity)) return true;
  if (['attraction', 'viewpoint'].includes(t.tourism)) return true;
  if (t.man_made === 'tower') return true;
  return false;
}

function makeCandidate(kind, osmId, tags, lon, lat, x, z) {
  const tagsCopy = {};
  for (const key of [
    'historic',
    'building',
    'amenity',
    'tourism',
    'man_made',
    'wikipedia',
    'wikidata',
    'height',
  ]) {
    if (tags[key]) tagsCopy[key] = tags[key];
  }
  return {
    id: tags.wikidata ? `wd-${tags.wikidata.toLowerCase()}` : `osm-${kind}-${osmId}`,
    name: tags.name,
    status: 'candidate',
    position: { x: Number(x.toFixed(2)), y: 0, z: Number(z.toFixed(2)) },
    wgs84: { lon, lat },
    tags: tagsCopy,
    source: 'https://www.openstreetmap.org/copyright',
  };
}

async function commandFetchWiki(args) {
  const fileIdx = args.indexOf('--queries');
  const queryFile =
    fileIdx >= 0 ? resolve(repoRoot, args[fileIdx + 1]) : join(repoRoot, 'content', 'wiki-queries.json');
  const queries = readJson(queryFile).queries;
  const cacheRoot = join(repoRoot, '.cache', 'wiki');
  mkdirSync(cacheRoot, { recursive: true });
  const accessDate = new Date().toISOString().slice(0, 10);

  // Batch Wikidata entity lookup (labels, P625 coordinates, sitelinks) in groups of 40.
  const qids = [...new Set(queries.map((q) => q.qid).filter(Boolean))];
  const labelLanguages = [...new Set(['en', ...queries.map((q) => q.localLang).filter(Boolean)])].join('|');
  const entityCache = new Map();
  for (let start = 0; start < qids.length; start += 40) {
    const chunk = qids.slice(start, start + 40);
    const cacheKey = createHash('sha256')
      .update(`${labelLanguages}:${chunk.join(',')}`)
      .digest('hex')
      .slice(0, 16);
    const cacheFile = join(cacheRoot, `wikidata-${cacheKey}.json`);
    let data;
    if (existsSync(cacheFile) && !args.includes('--refresh')) {
      data = readJson(cacheFile);
    } else {
      const url = `https://www.wikidata.org/w/api.php?action=wbgetentities&ids=${chunk.join('|')}&props=labels|sitelinks|claims&languages=${labelLanguages}&format=json`;
      data = await rateLimitedFetch(url);
      writeJson(cacheFile, data);
    }
    for (const id of chunk) if (data.entities?.[id]) entityCache.set(id, data.entities[id]);
  }

  const results = [];
  for (const q of queries) {
    const entity = q.qid ? entityCache.get(q.qid) : null;
    const enTitle = q.enTitle || entity?.sitelinks?.enwiki?.title;
    const localLang = q.localLang || 'en';
    const localSite = `${localLang}wiki`;
    const localTitle = q.localTitle || entity?.sitelinks?.[localSite]?.title || enTitle;
    const localName =
      q.localName || entity?.labels?.[localLang]?.value || entity?.labels?.en?.value || q.name;
    const claims = entity?.claims?.P625?.[0]?.mainsnak?.datavalue?.value;
    const coords = claims
      ? { lon: Number(claims.longitude.toFixed(6)), lat: Number(claims.latitude.toFixed(6)) }
      : null;

    let enSummary = null;
    if (enTitle) {
      const cacheFile = join(cacheRoot, `enwiki-${enTitle.replace(/\s+/g, '_')}.json`);
      let raw;
      if (existsSync(cacheFile) && !args.includes('--refresh')) {
        raw = readJson(cacheFile);
      } else {
        const url = `https://en.wikipedia.org/w/api.php?action=query&prop=extracts|info&exintro=1&explaintext=1&inprop=url&titles=${encodeURIComponent(enTitle)}&format=json&formatversion=2`;
        raw = await rateLimitedFetch(url);
        writeJson(cacheFile, raw);
      }
      const page = raw.query?.pages?.[0];
      if (page && !page.missing) {
        enSummary = {
          title: page.title,
          url:
            page.fullurl ||
            `https://en.wikipedia.org/wiki/${encodeURIComponent(page.title.replace(/ /g, '_'))}`,
          revision: String(page.lastrevid || page.revid || page.pageid),
          pageid: page.pageid,
          extract: (page.extract || '').replace(/\s+/g, ' ').trim(),
        };
      }
    }

    const sources = [];
    if (enSummary)
      sources.push({
        type: 'wikipedia',
        url: enSummary.url,
        title: enSummary.title,
        language: 'en',
        revision: enSummary.revision,
        accessedAt: accessDate,
        license: 'CC BY-SA 4.0',
      });
    if (q.qid)
      sources.push({
        type: 'wikidata',
        url: `https://www.wikidata.org/wiki/${q.qid}`,
        revision: entity?.lastrevid ? String(entity.lastrevid) : undefined,
        accessedAt: accessDate,
        license: 'CC0-1.0',
      });
    for (const s of sources) if (!s.revision) delete s.revision;

    const record = {
      id: q.id,
      qid: q.qid,
      name: q.name,
      localName,
      category: q.category,
      difficulty: q.difficulty,
      importance: q.importance,
      wgs84: coords,
      osmWgs84: q.wgs84 ?? null,
      wikipediaSummary: enSummary ? { text: enSummary.extract.slice(0, 1200), source: enSummary } : null,
      sources,
      reviewStatus: 'metadata-fetched-awaiting-human-review',
    };
    results.push(record);
    writeJson(join(cacheRoot, `review-${q.id}.json`), record);
    console.log(
      `Fetched metadata for ${q.id} (${localName}) — summary ${enSummary ? enSummary.extract.length + ' chars' : 'MISSING'}`,
    );
  }
  writeJson(join(cacheRoot, 'review-summary.json'), {
    generatedAt: new Date().toISOString(),
    items: results,
  });
}

async function main() {
  const args = process.argv.slice(2);
  const cmd = args[0] ?? 'validate';
  const rest = args.slice(1);
  if (cmd === 'validate') return commandValidate(rest);
  if (cmd === 'candidates') return commandCandidates(rest);
  if (cmd === 'fetch-wiki') return commandFetchWiki(rest);
  throw new Error(`Unknown content subcommand "${cmd}". Use validate, candidates, or fetch-wiki.`);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.stack || error.message : String(error));
  process.exit(1);
});
