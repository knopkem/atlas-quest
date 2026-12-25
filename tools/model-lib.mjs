/** Shared deterministic GLB authoring, mapforge LMR1 batch compilation and provenance helpers. */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ModelBuilder } from './model-primitives.mjs';
import { autoZoom } from './models/common.mjs';
import { repoRoot } from './content-lib.mjs';

const sha256File = (path) => createHash('sha256').update(readFileSync(path)).digest('hex');

function sourceReferences(spec) {
  const references = [...spec.references];
  const imagesPath = join(repoRoot, 'content', 'images-manifest.json');
  if (!existsSync(imagesPath)) return references;
  const image = JSON.parse(readFileSync(imagesPath, 'utf8'))[spec.id];
  if (!image) return references;
  const existing = references.find((reference) => reference.url === image.sourceUrl);
  if (existing) {
    existing.author ??= image.author;
    existing.license ??= image.license;
    existing.localAsset = image.section;
    return references;
  }
  references.push({
    title: 'Bundled architectural reference photograph used for silhouette and facade review',
    url: image.sourceUrl,
    author: image.author,
    license: image.license,
    localAsset: image.section,
  });
  return references;
}

function mapforgeRunner() {
  const bin = join(repoRoot, 'target', 'release', 'mapforge');
  if (existsSync(bin)) return { cmd: bin, prefix: [] };
  return { cmd: 'cargo', prefix: ['run', '-p', 'mapforge', '--release', '--'] };
}

function buildGlbAndItem(spec, legacy, specVersion, glbPath, outLmr) {
  const b = new ModelBuilder(spec.id);
  if (legacy) spec.build(b);
  else spec.build(b, spec);
  for (const value of b.positions) {
    if (!Number.isFinite(value)) throw new Error(`Non-finite geometry vertex in ${spec.id}`);
  }
  const info = b.writeGlb(glbPath, { landmarkId: spec.id, specVersion, scaleNote: spec.scaleNote });
  const boundsHeight = Number((info.bounds.max[1] - info.bounds.min[1]).toFixed(3));
  const item = legacy
    ? {
        input: glbPath,
        output: outLmr,
        expectedHeight: spec.expectedHeight,
        toleranceRatio: 0.1,
        maxExtent: 320,
      }
    : {
        input: glbPath,
        output: outLmr,
        expectedHeight: boundsHeight,
        toleranceRatio: 0.03,
        maxExtent: spec.maxExtent ?? 450,
      };
  return { b, info, item, outLmr, glbPath, boundsHeight };
}

function manifestEntryFor(spec, legacy, compiled, hash, specVersion) {
  const { info, outLmr, boundsHeight } = compiled;
  const lmrBytes = readFileSync(outLmr);
  const view = new DataView(lmrBytes.buffer, lmrBytes.byteOffset, lmrBytes.byteLength);
  const bounds = {
    min: [view.getFloat32(24, true), view.getFloat32(28, true), view.getFloat32(32, true)].map((v) =>
      Number(v.toFixed(3)),
    ),
    max: [view.getFloat32(36, true), view.getFloat32(40, true), view.getFloat32(44, true)].map((v) =>
      Number(v.toFixed(3)),
    ),
  };
  const modelRef = {
    section: `landmarks/${spec.id}.lmr`,
    bounds,
    sourceRevision: `${specVersion}-${hash.slice(0, 12)}`,
    sourceSha256: hash,
    validated: true,
    yaw: Number(spec.yaw.toFixed(5)),
  };
  if (legacy) {
    return {
      position: { x: spec.position.x, y: 0, z: spec.position.z },
      yaw: Number(spec.yaw.toFixed(5)),
      height: spec.height,
      footprint: spec.footprint,
      modelRef,
      quizCamera: spec.quizCamera,
      explorerCamera: spec.explorerCamera,
      sourceRecord: `content/models/sources/${spec.id}.json`,
    };
  }
  const sx = bounds.max[0] - bounds.min[0];
  const sz = bounds.max[2] - bounds.min[2];
  const height = boundsHeight;
  const zoom = autoZoom(sx, sz, height);
  return {
    position: { x: spec.position[0], y: 0, z: spec.position[1] },
    yaw: Number(spec.yaw.toFixed(5)),
    height: Number(height.toFixed(2)),
    footprint: [Number(sx.toFixed(2)), Number(sz.toFixed(2))],
    frontYaw: Number((spec.frontYaw ?? spec.camYaw).toFixed(4)),
    modelRef,
    quizCamera: {
      preferredYaw: Number((spec.frontYaw ?? spec.camYaw).toFixed(4)),
      yaw: Number(spec.camYaw.toFixed(4)),
      zoomIndex: zoom,
      minZoomIndex: Math.max(-3, zoom - 1),
      maxZoomIndex: Math.min(5, zoom + 2),
      targetHeight: Number((height * 0.46).toFixed(1)),
    },
    explorerCamera: {
      yaw: Number((spec.camYaw + 0.25).toFixed(4)),
      zoomIndex: Math.max(-2, zoom - 1),
      targetHeight: Number((height * 0.46).toFixed(1)),
    },
    sourceRecord: `content/models/sources/${spec.id}.json`,
  };
}

export function authorGroup({ specs, legacy, specVersion, generator, cleanCityIds }) {
  const srcDir = join(repoRoot, 'content', 'models', 'src');
  const sourcesDir = join(repoRoot, 'content', 'models', 'sources');
  mkdirSync(srcDir, { recursive: true });
  mkdirSync(sourcesDir, { recursive: true });
  const lmrRoot = join(repoRoot, '.cache', 'lmr');
  const cityIds = cleanCityIds ?? [...new Set(specs.map((s) => s.cityId))];
  for (const cityId of cityIds) {
    rmSync(join(lmrRoot, cityId), { recursive: true, force: true });
  }

  const items = [];
  const compiledById = {};
  for (const spec of specs) {
    const outLmr = join(lmrRoot, spec.cityId, `${spec.id}.lmr`);
    const glbPath = join(srcDir, `${spec.id}.glb`);
    const compiled = buildGlbAndItem(spec, legacy, specVersion, glbPath, outLmr);
    items.push(compiled.item);
    compiledById[spec.id] = { ...compiled, spec };
    writeFileSync(
      join(sourcesDir, `${spec.id}.json`),
      `${JSON.stringify(
        {
          landmarkId: spec.id,
          cityId: spec.cityId,
          modelType: 'explicit-authored-low-poly',
          specVersion,
          generator,
          author: 'Atlas Quest contributors',
          geometryLicense: 'CC0-1.0',
          units: 'metres',
          upAxis: 'Y',
          origin: 'ground-level footprint centre',
          localYawRadians: Number(spec.yaw.toFixed(5)),
          positionLocal: legacy
            ? { x: spec.position.x, z: spec.position.z }
            : { x: spec.position[0], z: spec.position[1] },
          scaleNote: spec.scaleNote,
          triangleCount: compiled.info.triangles,
          boundsLocal: compiled.info.bounds,
          references: sourceReferences(spec),
          rightsNote:
            'Geometry authored from scratch from architectural reference proportions; no scan or third-party mesh redistribution.',
        },
        null,
        2,
      )}\n`,
    );
  }

  mkdirSync(join(repoRoot, '.cache'), { recursive: true });
  const batchPath = join(repoRoot, '.cache', `models-batch-${legacy ? 'core' : 'm7'}.json`);
  writeFileSync(batchPath, JSON.stringify({ items }, null, 2));
  const runner = mapforgeRunner();
  execFileSync(runner.cmd, [...runner.prefix, 'landmark', '--batch', batchPath], {
    cwd: repoRoot,
    stdio: 'inherit',
  });

  const manifestPath = join(repoRoot, 'content', 'models', 'compiled-manifest.json');
  const manifest = existsSync(manifestPath) ? JSON.parse(readFileSync(manifestPath, 'utf8')) : {};
  for (const [id, compiled] of Object.entries(compiledById)) {
    const hash = sha256File(compiled.glbPath);
    manifest[id] = manifestEntryFor(compiled.spec, legacy, compiled, hash, specVersion);
  }
  writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
  console.log(
    `Authored and compiled ${specs.length} landmark models; compiled-manifest has ${Object.keys(manifest).length} models.`,
  );
}

/**
 * Isolated preview build for one or more city spec modules: writes GLBs and LMRs only into `outDir`
 * (never touches content/ or public/), returning per-model manifest entries for browser registration.
 */
export function previewSpecs(specs, legacy, specVersion, outDir) {
  const glbDir = join(outDir, 'glb');
  const lmrDir = join(outDir, 'lmr');
  mkdirSync(glbDir, { recursive: true });
  mkdirSync(lmrDir, { recursive: true });
  const items = [];
  const compiledById = {};
  for (const spec of specs) {
    const outLmr = join(lmrDir, `${spec.id}.lmr`);
    const glbPath = join(glbDir, `${spec.id}.glb`);
    const compiled = buildGlbAndItem(spec, legacy, specVersion, glbPath, outLmr);
    items.push(compiled.item);
    compiledById[spec.id] = { ...compiled, spec };
  }
  const batchPath = join(outDir, 'batch.json');
  writeFileSync(batchPath, JSON.stringify({ items }, null, 2));
  const runner = mapforgeRunner();
  execFileSync(runner.cmd, [...runner.prefix, 'landmark', '--batch', batchPath], {
    cwd: repoRoot,
    stdio: 'inherit',
  });
  const out = {};
  for (const [id, compiled] of Object.entries(compiledById)) {
    const hash = sha256File(compiled.glbPath);
    out[id] = {
      ...manifestEntryFor(compiled.spec, legacy, compiled, hash, specVersion),
      lmrPath: compiled.outLmr,
      localBounds: compiled.info.bounds,
      positionLocal: legacy
        ? { x: compiled.spec.position.x, z: compiled.spec.position.z }
        : { x: compiled.spec.position[0], z: compiled.spec.position[1] },
    };
  }
  return out;
}
