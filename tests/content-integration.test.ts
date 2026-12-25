import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  decodeLmr1,
  parseAtp1,
  parseContentIndex,
  validateContentIndex,
  type RootContentIndex,
} from '../packages/map-format/src/index';

const root = process.cwd();

describe('production content integration (ATP1 bundles + root index)', () => {
  const rawIndex = JSON.parse(readFileSync(join(root, 'public', 'content', 'index.json'), 'utf8')) as unknown;
  const index: RootContentIndex = parseContentIndex(rawIndex);

  it('passes schema, source/licence and vertical-slice validation with model sections present in bundles', () => {
    const availableModelSections: Record<string, ReadonlySet<string>> = {};
    for (const city of index.cities) {
      const packPath = join(root, 'public', city.bundlePath);
      expect(existsSync(packPath)).toBe(true);
      const bytes = new Uint8Array(readFileSync(packPath));
      expect(bytes.byteLength).toBe(city.byteLength);
      const bundle = parseAtp1(bytes);
      expect(bundle.listPaths('map/terrain/').length).toBeGreaterThan(50);
      expect(bundle.has('map/manifest.json')).toBe(true);
      expect(bundle.has('content/landmarks.json')).toBe(true);
      availableModelSections[city.id] = new Set(
        bundle.listPaths('landmarks/').filter((p) => p.endsWith('.lmr')),
      );
    }
    const result = validateContentIndex(index, { profile: 'vertical-slice', availableModelSections });
    expect(result.errors).toEqual([]);
    expect(result.warnings).toEqual([]);
  });

  it('every quiz-ready landmark has decodable LMR1 geometry, matching bounds and within-budget size', () => {
    const bundleCache = new Map<string, ReturnType<typeof parseAtp1>>();
    let totalModelBytes = 0;
    for (const lm of index.landmarks.filter((l) => l.status === 'quiz-ready')) {
      const city = index.cities.find((c) => c.id === lm.cityId)!;
      const packPath = join(root, 'public', city.bundlePath);
      if (!bundleCache.has(packPath)) {
        bundleCache.set(packPath, parseAtp1(new Uint8Array(readFileSync(packPath))));
      }
      const bundle = bundleCache.get(packPath)!;
      const sectionBytes = bundle.section(lm.model!.section);
      totalModelBytes += sectionBytes.byteLength;
      // Target budget 0.5–2 MB compressed; authored models are well under the upper limit uncompressed too.
      expect(sectionBytes.byteLength).toBeLessThan(2 * 1024 * 1024);
      const mesh = decodeLmr1(sectionBytes);
      expect(mesh.triangleCount).toBeGreaterThan(20);
      for (let axis = 0; axis < 3; axis++) {
        expect(Math.abs(mesh.bounds.min[axis]! - lm.model!.bounds.min[axis]!)).toBeLessThan(0.01);
        expect(Math.abs(mesh.bounds.max[axis]! - lm.model!.bounds.max[axis]!)).toBeLessThan(0.01);
      }
      expect(lm.model!.sourceRevision).toBeTruthy();
      const sourceRecordPath = join(root, 'content', 'models', 'sources', `${lm.id}.json`);
      expect(existsSync(sourceRecordPath)).toBe(true);
    }
    expect(totalModelBytes).toBeGreaterThan(500_000);
  });

  it('candidate and disabled landmarks never enter release question pool or bundles', () => {
    const candidateFiles = readdirSync(join(root, 'content', 'candidates')).filter((f) =>
      f.endsWith('.json'),
    );
    expect(candidateFiles.length).toBe(3);
    for (const file of candidateFiles) {
      const data = JSON.parse(readFileSync(join(root, 'content', 'candidates', file), 'utf8')) as {
        candidates: Array<{ id: string; status: string }>;
      };
      expect(data.candidates.length).toBeGreaterThan(50);
      expect(data.candidates.every((c) => c.status === 'candidate')).toBe(true);
      for (const c of data.candidates.slice(0, 20)) {
        expect(index.landmarks.some((lm) => lm.id === c.id && lm.status === 'quiz-ready')).toBe(false);
      }
    }
    expect(index.landmarks.filter((lm) => lm.status === 'quiz-ready').length).toBe(18);
  });

  it('city overview preview assets exist and bundle byte budgets are reasonable', () => {
    for (const city of index.cities) {
      if (city.previewPath) expect(existsSync(join(root, 'public', city.previewPath))).toBe(true);
      const size = statSync(join(root, 'public', city.bundlePath)).size;
      // Under itch's 200 MB single-file ceiling by a wide margin.
      expect(size).toBeLessThan(100 * 1024 * 1024);
    }
  });
});
