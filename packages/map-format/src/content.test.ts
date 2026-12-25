import { describe, expect, it } from 'vitest';
import {
  parseContentIndex,
  validateContentIndex,
  type CityContent,
  type LandmarkContent,
  type RootContentIndex,
} from './content';

function city(id = 'berlin-mitte'): CityContent {
  return {
    id,
    name: 'Berlin',
    countryCode: 'DE',
    bundlePath: `cities/${id}.pack`,
    mapManifestId: id,
    center: { lon: 13.39, lat: 52.517 },
    worldBounds: { minX: -500, maxX: 500, minZ: -500, maxZ: 500 },
  };
}

function landmark(id: string, overrides: Partial<LandmarkContent> = {}): LandmarkContent {
  const idx = Number(id.replace(/\D/g, '')) || 1;
  return {
    schemaVersion: 1,
    id,
    cityId: 'berlin-mitte',
    name: `Landmark ${id}`,
    localName: `Landmark lokal ${id}`,
    aliases: [],
    countryCode: 'DE',
    category: idx % 2 === 0 ? 'church' : 'museum',
    status: 'quiz-ready',
    difficulty: (idx % 3) + 1,
    importance: 80,
    position: { x: (idx - 5) * 40, y: 0, z: (idx % 5) * 30 },
    wgs84: { lon: 13.39, lat: 52.517 },
    labelAnchor: { x: 0, y: 40, z: 0 },
    model: {
      section: `landmarks/${id}.lmr`,
      bounds: { min: [-10, 0, -10], max: [10, 40, 10] },
      sourceRevision: 'rev-1',
      validated: true,
    },
    quizCamera: {
      target: [(idx - 5) * 40, 15, (idx % 5) * 30],
      yaw: 0.5,
      zoomIndex: 2,
      orbitSeconds: 18,
      minZoomIndex: 1,
      maxZoomIndex: 4,
    },
    explorerCamera: { target: [(idx - 5) * 40, 10, (idx % 5) * 30], yaw: 0.2, zoomIndex: 1 },
    summary:
      'A verified landmark description written to be between forty and ninety words long so that players receive a rich, accurate explanation of what makes the building or monument architecturally distinctive and where it stands in the city landscape today.',
    fact: 'A memorable, verified fact about this landmark that players can remember for their next visit.',
    sources: [
      {
        type: 'wikipedia',
        url: `https://en.wikipedia.org/wiki/${id}`,
        accessedAt: '2026-12-25',
        license: 'CC BY-SA 4.0',
        revision: '123456',
      },
    ],
    reviewedAt: '2026-12-25',
    ...overrides,
  };
}

function baseIndex(count = 6): RootContentIndex {
  return {
    formatVersion: 1,
    contentVersion: 'test-1',
    cities: [city()],
    landmarks: Array.from({ length: count }, (_, i) => landmark(`place-${i + 1}`)),
  };
}

describe('landmark content schema and validation', () => {
  it('accepts a complete 6-landmark release-profile city and parses it', () => {
    const idx = baseIndex(6);
    const parsed = parseContentIndex(JSON.parse(JSON.stringify(idx)));
    const result = validateContentIndex(parsed, { profile: 'release' });
    expect(result.errors).toEqual([]);
    expect(result.quizReadyByCity['berlin-mitte']).toBe(6);
  });

  it('fails release profile when a city has fewer than six quiz-ready landmarks', () => {
    const idx = baseIndex(5);
    const result = validateContentIndex(idx, { profile: 'release' });
    expect(result.errors.some((e) => e.includes('requires at least 6'))).toBe(true);
    expect(validateContentIndex(idx, { profile: 'vertical-slice' }).errors).toEqual([]);
  });

  it('rejects duplicate ids, duplicate aliases and case/diacritic-colliding names', () => {
    const idx = baseIndex(6);
    idx.landmarks[1]!.id = idx.landmarks[0]!.id;
    expect(validateContentIndex(idx).errors.some((e) => e.includes('Duplicate landmark id'))).toBe(true);

    const aliasIdx = baseIndex(6);
    aliasIdx.landmarks[0]!.aliases = ['Rotes Rathaus'];
    aliasIdx.landmarks[1]!.name = 'Rotes Rathaus';
    expect(validateContentIndex(aliasIdx).errors.some((e) => e.includes('ambiguously shared'))).toBe(true);

    const diacriticIdx = baseIndex(6);
    diacriticIdx.landmarks[0]!.aliases = ['Café Aurora'];
    diacriticIdx.landmarks[1]!.aliases = ['Cafe Aurora'];
    expect(validateContentIndex(diacriticIdx).errors.some((e) => e.includes('ambiguously shared'))).toBe(
      true,
    );
  });

  it('enforces quiz-ready model validation, camera, facts, review and licence requirements', () => {
    const cases: Array<(idx: RootContentIndex) => void> = [
      (i) => {
        i.landmarks[0]!.model!.validated = false;
      },
      (i) => {
        delete i.landmarks[0]!.model;
      },
      (i) => {
        delete i.landmarks[0]!.quizCamera;
      },
      (i) => {
        i.landmarks[0]!.quizCamera!.zoomIndex = 9;
      },
      (i) => {
        i.landmarks[0]!.sources = [];
      },
      (i) => {
        i.landmarks[0]!.sources[0]!.license = '';
      },
      (i) => {
        i.landmarks[0]!.fact = 'short';
      },
      (i) => {
        delete i.landmarks[0]!.reviewedAt;
      },
      (i) => {
        i.landmarks[0]!.position.x = 5000;
      },
      (i) => {
        i.landmarks[0]!.position.y = Number.NaN;
      },
      (i) => {
        i.landmarks[0]!.model!.bounds = { min: [0, 0, 0], max: [-1, 5, 5] };
      },
    ];
    for (const mutate of cases) {
      const idx = baseIndex(6);
      mutate(idx);
      expect(validateContentIndex(idx).errors.length).toBeGreaterThan(0);
    }
  });

  it('enforces missing city references, image attribution and asset-section existence checks', () => {
    const missingCity = baseIndex(6);
    missingCity.landmarks[0]!.cityId = 'atlantis';
    expect(validateContentIndex(missingCity).errors.some((e) => e.includes('missing city reference'))).toBe(
      true,
    );

    const badImage = baseIndex(6);
    badImage.landmarks[0]!.image = {
      section: 'images/a.webp',
      alt: '',
      author: '',
      sourceUrl: 'javascript:alert(1)',
      license: '',
    };
    expect(validateContentIndex(badImage).errors.length).toBeGreaterThanOrEqual(4);

    const knownSections = baseIndex(6);
    const avail: Record<string, ReadonlySet<string>> = {
      'berlin-mitte': new Set(knownSections.landmarks.slice(1).map((l) => l.model!.section)),
    };
    expect(
      validateContentIndex(knownSections, { availableModelSections: avail }).errors.some((e) =>
        e.includes('not found in city bundle'),
      ),
    ).toBe(true);
  });

  it('never allows candidate, disabled or exploration-only landmarks into quiz-ready counts', () => {
    const idx = baseIndex(6);
    idx.landmarks[0]!.status = 'candidate';
    idx.landmarks[1]!.status = 'disabled';
    idx.landmarks[2]!.status = 'exploration-only';
    const result = validateContentIndex(idx, { profile: 'release' });
    expect(result.quizReadyByCity['berlin-mitte']).toBe(3);
    expect(result.errors.some((e) => e.includes('requires at least 6'))).toBe(true);
  });
});
