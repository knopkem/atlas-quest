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
    const availableImageSections: Record<string, ReadonlySet<string>> = {};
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
      availableImageSections[city.id] = new Set(
        bundle.listPaths('images/').filter((p) => p.endsWith('.webp')),
      );
    }
    const result = validateContentIndex(index, {
      profile: 'vertical-slice',
      availableModelSections,
      availableImageSections,
    });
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
      // Pre-downloaded reference photo embedded offline with licence attribution.
      expect(lm.image, `${lm.id} reference image metadata`).toBeTruthy();
      const imgBytes = bundle.section(lm.image!.section);
      expect(String.fromCharCode(...imgBytes.subarray(0, 4))).toBe('RIFF');
      expect(String.fromCharCode(...imgBytes.subarray(8, 12))).toBe('WEBP');
      expect(imgBytes.byteLength).toBeLessThan(400 * 1024);
      expect(lm.image!.author.trim().length).toBeGreaterThan(0);
      expect(lm.image!.license.trim().length).toBeGreaterThan(0);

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

  it('explicit landmark model footprints never overlap each other within any city', () => {
    const byCity = new Map<string, typeof index.landmarks>();
    for (const lm of index.landmarks) {
      if (!lm.model) continue;
      const list = byCity.get(lm.cityId) ?? [];
      list.push(lm);
      byCity.set(lm.cityId, list);
    }
    for (const [cityId, list] of byCity) {
      for (let i = 0; i < list.length; i++) {
        for (let j = i + 1; j < list.length; j++) {
          const a = list[i]!;
          const b = list[j]!;
          const boxOf = (lm: NonNullable<typeof a>) => {
            const b = lm.model!.bounds;
            const yaw = lm.model!.yaw ?? 0;
            const cxL = (b.min[0] + b.max[0]) / 2;
            const czL = (b.min[2] + b.max[2]) / 2;
            const c = Math.cos(yaw);
            const s = Math.sin(yaw);
            return {
              cx: lm.position.x + cxL * c + czL * s,
              cz: lm.position.z - cxL * s + czL * c,
              ux: c,
              uz: -s,
              hu: ((b.max[0] - b.min[0]) / 2) * 0.95,
              hv: ((b.max[2] - b.min[2]) / 2) * 0.95,
            };
          };
          const ra = boxOf(a);
          const rb = boxOf(b);
          const overlaps = [ra, rb].every((r) =>
            [
              [r.ux, r.uz],
              [-r.uz, r.ux],
            ].every(([ax, az]) => {
              const span = (q: typeof ra) =>
                Math.abs(q.hu * (q.ux * ax! + q.uz * az!)) + Math.abs(q.hv * (-q.uz * ax! + q.ux * az!));
              const ca = ra.cx * ax! + ra.cz * az!;
              const cb = rb.cx * ax! + rb.cz * az!;
              return Math.abs(ca - cb) < span(ra) + span(rb);
            }),
          );
          expect(overlaps, `${cityId}: ${a.id} overlaps ${b.id}`).toBe(false);
        }
      }
    }
  });

  it('candidate and disabled landmarks never enter release question pool or bundles', () => {
    const candidateFiles = readdirSync(join(root, 'content', 'candidates')).filter((f) =>
      f.endsWith('.json'),
    );
    expect(candidateFiles.length).toBe(9);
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
    const quizReady = index.landmarks.filter((lm) => lm.status === 'quiz-ready');
    expect(quizReady.length).toBe(100);
    expect(index.landmarks).toHaveLength(106);
    expect(index.cities).toHaveLength(23);
    // Full public release profile: standalone cities keep >=6; Germany satellites belong to a >=6 country pack.
    const releaseCheck = validateContentIndex(index, { profile: 'release' });
    expect(releaseCheck.errors).toEqual([]);
    expect(releaseCheck.quizReadyByPack.europe).toBe(94);
    expect(releaseCheck.quizReadyByPack.germany).toBe(22);
    const europePack = index.tourPacks.find((p) => p.id === 'europe')!;
    const germanyPack = index.tourPacks.find((p) => p.id === 'germany')!;
    const europeIds = new Set(
      quizReady
        .filter(
          (lm) =>
            !europePack.excludedCityIds?.includes(lm.cityId) &&
            index.cities.find((c) => c.id === lm.cityId)?.continentId === europePack.continentId,
        )
        .map((lm) => lm.id),
    );
    expect(europeIds.has('st-thomas-church-leipzig')).toBe(false);
    expect(germanyPack.cityIds).toContain('leipzig-center');
    for (const lm of quizReady.filter((l) => l.cityId === 'leipzig-center')) {
      expect(germanyPack.cityIds).toContain(lm.cityId);
    }
    const targetCityIds = [
      'berlin-mitte',
      'vienna-innere-stadt',
      'paris-ile-louvre',
      'amsterdam-centrum',
      'barcelona-gotic',
      'copenhagen-indre-by',
      'prague-old-town',
      'london-westminster',
      'rome-historic-centre',
      'athens-historic-centre',
      'lisbon-tagus-centre',
      'budapest-danube-centre',
      'warsaw-old-town',
      'stockholm-gamla-stan',
    ];
    for (const cityId of targetCityIds) {
      expect(releaseCheck.quizReadyByCity[cityId]).toBeGreaterThanOrEqual(6);
    }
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
