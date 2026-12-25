import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { readJson, repoRoot, writeJson } from './content-lib.mjs';

function wordCount(text) {
  return text.trim().split(/\s+/).filter(Boolean).length;
}

export function generateExpansionGroup({ queryFile, expectedIds, expectedCount }) {
  const args = process.argv.slice(2);
  const statusIndex = args.indexOf('--status');
  const status = statusIndex >= 0 ? args[statusIndex + 1] : 'quiz-ready';
  const requireImages = args.includes('--require-images');
  if (!['needs-model', 'quiz-ready'].includes(status))
    throw new Error(`Unsupported expansion status ${status}`);

  const allQueries = readJson(join(repoRoot, 'content', queryFile)).queries;
  const onlyIndex = args.indexOf('--only');
  const onlyIds =
    onlyIndex >= 0 && args[onlyIndex + 1]
      ? new Set(
          args[onlyIndex + 1]
            .split(',')
            .map((id) => id.trim())
            .filter(Boolean),
        )
      : null;
  const queries = onlyIds ? allQueries.filter((q) => onlyIds.has(q.id)) : allQueries;
  if (
    !onlyIds &&
    (allQueries.length !== expectedCount || expectedIds.some((id) => !allQueries.some((q) => q.id === id)))
  ) {
    throw new Error(`${queryFile}: expected exact ${expectedCount} locked IDs`);
  }
  const reviewRoot = join(repoRoot, 'content', 'expansion-review');
  const placements = readJson(join(repoRoot, 'content', 'expansion-placements.json'));
  const compiled = readJson(join(repoRoot, 'content', 'models', 'compiled-manifest.json'));
  const cameraPath = join(repoRoot, 'content', 'camera-presets.json');
  const cameraOverrides = (() => {
    try {
      return readJson(cameraPath);
    } catch {
      return {};
    }
  })();
  const imageManifestPath = join(repoRoot, 'content', 'images-manifest.json');
  const imagesManifest = (() => {
    try {
      return readJson(imageManifestPath);
    } catch {
      return {};
    }
  })();
  const cities = readJson(join(repoRoot, 'content', 'cities.source.json')).cities;

  function imageFor(id) {
    const entry = imagesManifest[id];
    if (!entry) return undefined;
    return {
      section: entry.section,
      alt: entry.alt,
      author: entry.author,
      license: entry.license,
      sourceUrl: entry.sourceUrl,
    };
  }

  const failures = [];
  for (const q of queries) {
    const placement = placements[q.id];
    if (!placement) failures.push(`${q.id}: missing placement`);
    const reviewPath = join(reviewRoot, `${placement?.cityId ?? ''}.json`);
    const reviewDocument = existsSyncSafe(reviewPath) ? readJson(reviewPath) : undefined;
    const reviewItems = Array.isArray(reviewDocument)
      ? reviewDocument
      : Array.isArray(reviewDocument?.items)
        ? reviewDocument.items
        : [];
    const reviewed = reviewItems.find((item) => item.id === q.id);
    if (!reviewed) failures.push(`${q.id}: missing reviewed text`);
    const cachedPath = join(repoRoot, '.cache', 'wiki', `review-${q.id}.json`);
    if (!existsSyncSafe(cachedPath)) failures.push(`${q.id}: missing fetched review cache`);
    if (!placement || !reviewed || !existsSyncSafe(cachedPath)) continue;

    const cached = readJson(cachedPath);
    const city = cities.find((c) => c.id === placement.cityId);
    if (!city) failures.push(`${q.id}: unknown city ${placement.cityId}`);
    const words = wordCount(reviewed.summary);
    if (words < 40 || words > 90) failures.push(`${q.id}: summary has ${words} words`);
    if (reviewed.fact.length < 20) failures.push(`${q.id}: fact too short`);

    const model = compiled[q.id];
    if (status === 'quiz-ready' && !model) failures.push(`${q.id}: no compiled model`);
    const image = imageFor(q.id);
    if (requireImages && !image) failures.push(`${q.id}: missing image attribution`);

    const pos = placement.position;
    const groundY = Number.isFinite(placement.groundY) ? placement.groundY : pos.y;
    const wgs84 = cached.wgs84 ?? q.wgs84;
    const sources = [...(cached.sources ?? [])];
    if (!sources.some((s) => s.type === 'osm')) {
      sources.push({
        type: 'osm',
        url: 'https://www.openstreetmap.org/copyright',
        accessedAt: sources[0]?.accessedAt ?? reviewed.reviewedAt ?? '2026-12-25',
        license: 'ODbL-1.0',
      });
    }
    const override = cameraOverrides[q.id];
    const modelQuiz = model?.quizCamera;
    const modelExplorer = model?.explorerCamera;
    const height = model?.height ?? placement.height ?? 30;
    const targetHeight = modelQuiz?.targetHeight ?? Math.max(8, height * 0.46);
    const chosenZoom = override?.zoomIndex ?? modelQuiz?.zoomIndex ?? 2;
    const clearanceIds = new Set([
      'parthenon',
      'erechtheion',
      'propylaea-athens',
      'temple-of-athena-nike',
      'neuschwanstein-castle',
      'zwinger-dresden',
      'heidelberg-castle',
      'sanssouci-palace',
    ]);
    const record = {
      schemaVersion: 1,
      id: q.id,
      cityId: placement.cityId,
      name: q.name,
      localName: reviewed.localName ?? q.localName,
      aliases: reviewed.aliases ?? [],
      countryCode: q.id === 'st-peters-basilica' ? 'VA' : city.countryCode,
      category: reviewed.category ?? q.category,
      status,
      difficulty: reviewed.difficulty ?? q.difficulty,
      importance: reviewed.importance ?? q.importance,
      position: { x: Number(pos.x.toFixed(2)), y: Number(groundY.toFixed(2)), z: Number(pos.z.toFixed(2)) },
      wgs84: { lon: wgs84.lon, lat: wgs84.lat },
      labelAnchor: {
        x: Number(pos.x.toFixed(2)),
        y: Number((groundY + height + 4).toFixed(1)),
        z: Number(pos.z.toFixed(2)),
      },
      footprintRadius: Number(
        Math.min(
          250,
          Math.max(
            8,
            (model?.footprint ? Math.max(...model.footprint) : (placement.footprintHint?.[0] ?? 40)) / 2,
          ),
        ).toFixed(1),
      ),
      ...(clearanceIds.has(q.id) ? { suppressionRadius: q.id === 'neuschwanstein-castle' ? 110 : 35 } : {}),
      ...(model ? { model: model.modelRef } : {}),
      ...(image ? { image } : {}),
      quizCamera: {
        target: [
          Number((override?.targetX ?? pos.x).toFixed(2)),
          Number((override?.targetY ?? groundY + targetHeight).toFixed(1)),
          Number((override?.targetZ ?? pos.z).toFixed(2)),
        ],
        yaw: override ? override.yaw : Number((modelQuiz?.yaw ?? placement.camYaw ?? 0.7).toFixed(4)),
        zoomIndex: chosenZoom,
        orbitSeconds: 20,
        minZoomIndex: Math.min(modelQuiz?.minZoomIndex ?? Math.max(-3, chosenZoom - 1), chosenZoom),
        maxZoomIndex: Math.max(modelQuiz?.maxZoomIndex ?? Math.min(5, chosenZoom + 2), chosenZoom),
        validated: status === 'quiz-ready',
      },
      explorerCamera: {
        target: [
          Number((override?.explorerTargetX ?? pos.x).toFixed(2)),
          Number(
            (override?.explorerTargetY ?? groundY + (modelExplorer?.targetHeight ?? targetHeight)).toFixed(1),
          ),
          Number((override?.explorerTargetZ ?? pos.z).toFixed(2)),
        ],
        yaw: Number((override?.explorerYaw ?? modelExplorer?.yaw ?? placement.camYaw ?? 0.95).toFixed(4)),
        zoomIndex: override?.explorerZoomIndex ?? modelExplorer?.zoomIndex ?? Math.max(-2, chosenZoom - 1),
      },
      summary: reviewed.summary,
      fact: reviewed.fact,
      sources,
      reviewedBy: 'atlas-quest-content-review',
      reviewedAt: new Date().toISOString().slice(0, 10),
    };
    writeJson(join(repoRoot, 'content', 'landmarks', `${q.id}.json`), record);
  }
  if (failures.length) {
    console.error(`Expansion generation failed (${failures.length}):`);
    for (const failure of failures) console.error(`  ${failure}`);
    process.exitCode = 1;
  } else {
    console.log(`Wrote ${queries.length} reviewed ${queryFile} records (${status}).`);
  }
}

function existsSyncSafe(path) {
  try {
    readFileSync(path);
    return true;
  } catch {
    return false;
  }
}
