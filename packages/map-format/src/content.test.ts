import { describe, expect, it } from 'vitest';
import {
  CONTINENT_IDS,
  landmarksForTourPack,
  parseCityContent,
  parseContentIndex,
  parseTourPackContent,
  validateContentIndex,
  type CityContent,
  type LandmarkContent,
  type RootContentIndex,
  type TourPackContent,
} from './content';

function city(id = 'berlin-mitte', overrides: Partial<CityContent> = {}): CityContent {
  return {
    id,
    name: 'Berlin',
    countryCode: 'DE',
    continentId: 'europe',
    bundlePath: `cities/${id}.pack`,
    mapManifestId: id,
    center: { lon: 13.39, lat: 52.517 },
    worldBounds: { minX: -500, maxX: 500, minZ: -500, maxZ: 500 },
    ...overrides,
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
    tourPacks: [],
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

describe('city continent and additional country codes', () => {
  it('requires a valid continentId and defaults additionalCountryCodes to []', () => {
    const parsed = parseContentIndex(JSON.parse(JSON.stringify(baseIndex())));
    expect(parsed.cities[0]!.continentId).toBe('europe');
    expect(parsed.cities[0]!.additionalCountryCodes).toEqual([]);

    for (const continentId of CONTINENT_IDS) {
      expect(parseCityContent({ ...city(), continentId }).continentId).toBe(continentId);
    }

    const missing = baseIndex() as unknown as Record<string, unknown>;
    const missingCity = { ...(missing.cities as CityContent[])[0] } as Record<string, unknown>;
    delete missingCity.continentId;
    missing.cities = [missingCity];
    expect(() => parseContentIndex(missing)).toThrow(/continentId/);
    expect(() => parseCityContent({ ...city(), continentId: 'atlantis' })).toThrow(/continentId/);
    expect(
      validateContentIndex({
        ...baseIndex(),
        cities: [city('berlin-mitte', { continentId: 'mars' as never })],
      }).errors.some((e) => e.includes('invalid continentId')),
    ).toBe(true);
  });

  it('normalizes and validates additionalCountryCodes on parse and validation', () => {
    const parsed = parseCityContent({
      ...city('basel', { countryCode: 'CH' }),
      additionalCountryCodes: ['de'],
    });
    expect(parsed.additionalCountryCodes).toEqual(['DE']);

    expect(() =>
      parseCityContent({ ...city('basel', { countryCode: 'CH' }), additionalCountryCodes: ['DE', 'de'] }),
    ).toThrow(/duplicate/i);
    expect(() => parseCityContent({ ...city(), additionalCountryCodes: ['de'] })).toThrow(/primary/i);
    expect(() => parseCityContent({ ...city(), additionalCountryCodes: ['DEU'] })).toThrow(
      /additionalCountryCode/,
    );
    expect(() => parseCityContent({ ...city(), additionalCountryCodes: 'DE' })).toThrow(/array/);

    const good = baseIndex();
    good.cities[0] = city('berlin-mitte', { countryCode: 'CH', additionalCountryCodes: ['DE'] });
    expect(validateContentIndex(good).errors).toEqual([]);

    const wrongLandmarkCountry = baseIndex();
    wrongLandmarkCountry.cities[0] = city('berlin-mitte', {
      countryCode: 'CH',
      additionalCountryCodes: ['FR'],
    });
    expect(
      validateContentIndex(wrongLandmarkCountry).errors.some((e) => e.includes('additionalCountryCode')),
    ).toBe(true);

    const dupAdditional = baseIndex();
    dupAdditional.cities[0]!.additionalCountryCodes = ['FR', 'FR'];
    expect(
      validateContentIndex(dupAdditional).errors.some((e) => e.includes('duplicate additionalCountryCode')),
    ).toBe(true);
  });
});

describe('tour packs', () => {
  function twoCityIndex(): RootContentIndex {
    return {
      formatVersion: 1,
      contentVersion: 'test-tours',
      cities: [city('berlin-mitte', { name: 'Berlin' }), city('leipzig-center', { name: 'Leipzig' })],
      landmarks: [
        ...Array.from({ length: 6 }, (_, i) => landmark(`berlin-place-${i + 1}`, { cityId: 'berlin-mitte' })),
        ...Array.from({ length: 6 }, (_, i) =>
          landmark(`leipzig-place-${i + 1}`, { cityId: 'leipzig-center' }),
        ),
      ],
      tourPacks: [],
    };
  }

  function countryPack(overrides: Partial<TourPackContent> = {}): TourPackContent {
    return {
      id: 'germany',
      name: 'Germany',
      kind: 'country',
      continentId: 'europe',
      countryCode: 'DE',
      cityIds: ['berlin-mitte'],
      ...overrides,
    };
  }

  it('requires tourPacks array and parses valid packs', () => {
    const raw = JSON.parse(JSON.stringify(twoCityIndex())) as Record<string, unknown>;
    delete raw.tourPacks;
    expect(() => parseContentIndex(raw)).toThrow(/tourPacks/);

    raw.tourPacks = [
      {
        id: 'europe-tour',
        name: 'Europe',
        kind: 'continent',
        continentId: 'europe',
        excludedCityIds: ['leipzig-center'],
      },
      {
        id: 'germany',
        name: 'Germany',
        kind: 'country',
        continentId: 'europe',
        countryCode: 'de',
        cityIds: ['berlin-mitte'],
      },
    ];
    const parsed = parseContentIndex(raw);
    expect(parsed.formatVersion).toBe(1);
    expect(parsed.tourPacks[1]!.countryCode).toBe('DE');
  });

  it('selects quiz-ready landmarks for continent and country packs with exclusions and country filtering', () => {
    const idx = twoCityIndex();
    idx.landmarks[0]!.status = 'candidate';
    const europe: TourPackContent = {
      id: 'europe-tour',
      name: 'Europe',
      kind: 'continent',
      continentId: 'europe',
      excludedCityIds: ['leipzig-center'],
    };
    const europeLandmarks = landmarksForTourPack(idx, europe);
    expect(europeLandmarks.every((lm) => lm.cityId === 'berlin-mitte' && lm.status === 'quiz-ready')).toBe(
      true,
    );
    expect(europeLandmarks).toHaveLength(5);

    const asia = landmarksForTourPack(idx, {
      ...europe,
      id: 'asia-tour',
      continentId: 'asia',
      excludedCityIds: [],
    });
    expect(asia).toEqual([]);

    // Cross-border city: primary CH, additional DE; German pack only gets DE landmarks.
    idx.cities.push(city('basel', { name: 'Basel', countryCode: 'CH', additionalCountryCodes: ['DE'] }));
    idx.landmarks.push(
      landmark('basel-de-1', { cityId: 'basel', countryCode: 'DE' }),
      landmark('basel-ch-2', { cityId: 'basel', countryCode: 'CH' }),
    );
    const swissGerman = landmarksForTourPack(idx, countryPack({ id: 'germany-border', cityIds: ['basel'] }));
    expect(swissGerman.map((lm) => lm.id)).toEqual(['basel-de-1']);
  });

  it('rejects invalid pack definitions during parsing', () => {
    const badPacks: unknown[] = [
      countryPack({ id: 'Not-Kebab' }),
      countryPack({ kind: 'region' as never }),
      countryPack({ continentId: 'nowhere' as never }),
      countryPack({ countryCode: 'DEU' }),
      { id: 'germany', name: 'Germany', kind: 'country', continentId: 'europe', cityIds: ['berlin-mitte'] },
      countryPack({ cityIds: [] }),
      { id: 'germany', name: 'Germany', kind: 'country', continentId: 'europe', countryCode: 'DE' },
      countryPack({ cityIds: [123 as never] }),
      { id: 'europe', name: 'Europe', kind: 'continent', continentId: 'europe', cityIds: 'berlin-mitte' },
    ];
    for (const pack of badPacks) {
      expect(() => parseTourPackContent(pack)).toThrow();
      expect(() => parseContentIndex({ ...twoCityIndex(), tourPacks: [pack] })).toThrow();
    }
  });

  it('reports duplicate pack ids, duplicate/unknown city ids, and inclusion/exclusion overlap', () => {
    const cases: Array<{ packs: TourPackContent[]; fragment: string }> = [
      { packs: [countryPack(), countryPack()], fragment: 'Duplicate tour pack id' },
      { packs: [countryPack({ id: 'Bad_Id' })], fragment: 'lowercase kebab-case' },
      { packs: [countryPack({ cityIds: ['berlin-mitte', 'berlin-mitte'] })], fragment: 'duplicate cityIds' },
      { packs: [countryPack({ cityIds: ['berlin-mitte', 'unknown-city'] })], fragment: 'unknown city id' },
      {
        packs: [countryPack({ excludedCityIds: ['leipzig-center', 'leipzig-center'] })],
        fragment: 'duplicate excludedCityIds',
      },
      { packs: [countryPack({ excludedCityIds: ['unknown-city'] })], fragment: 'unknown city id' },
      {
        packs: [countryPack({ cityIds: ['berlin-mitte'], excludedCityIds: ['berlin-mitte'] })],
        fragment: 'both cityIds and excludedCityIds',
      },
      {
        packs: [
          {
            id: 'germany',
            name: 'Germany',
            kind: 'country',
            continentId: 'europe',
            cityIds: ['berlin-mitte'],
          },
        ],
        fragment: 'require countryCode',
      },
    ];
    for (const { packs, fragment } of cases) {
      const result = validateContentIndex({ ...twoCityIndex(), tourPacks: packs });
      expect(result.errors.some((e) => e.includes(fragment))).toBe(true);
    }
  });

  it('uses min 1 for country pack member cities with pack min 6, while standalone cities keep minPerCity', () => {
    const idx = twoCityIndex();
    // Berlin keeps 6; Leipzig (country member) has just 1. Total quiz-ready is 7 (>= global 5).
    idx.landmarks = [
      ...idx.landmarks.filter((lm) => lm.cityId === 'berlin-mitte'),
      landmark('leipzig-only-1', { cityId: 'leipzig-center' }),
    ];
    idx.tourPacks = [countryPack({ cityIds: ['berlin-mitte', 'leipzig-center'] })];
    const result = validateContentIndex(idx, { profile: 'release' });
    expect(result.errors).toEqual([]);
    expect(result.quizReadyByPack.germany).toBe(7);
    expect(result.quizReadyByCity['leipzig-center']).toBe(1);

    // Standalone Leipzig (not in any country pack) fails release min 6.
    idx.tourPacks = [countryPack({ cityIds: ['berlin-mitte'] })];
    const standalone = validateContentIndex(idx, { profile: 'release' });
    expect(
      standalone.errors.some((e) => e.includes('City leipzig-center') && e.includes('requires at least 6')),
    ).toBe(true);
    expect(validateContentIndex(idx, { profile: 'vertical-slice' }).errors).toEqual([]);
  });

  it('enforces country pack min 6 even in vertical profile and rejects empty packs', () => {
    const idx = baseIndex(5);
    idx.tourPacks = [countryPack()];
    const vertical = validateContentIndex(idx, { profile: 'vertical-slice' });
    expect(vertical.quizReadyByPack.germany).toBe(5);
    expect(vertical.errors.some((e) => e.includes('country packs require at least 6'))).toBe(true);

    idx.tourPacks = [
      {
        id: 'antarctica-tour',
        name: 'Antarctica',
        kind: 'continent',
        continentId: 'antarctica',
      },
    ];
    expect(validateContentIndex(idx).errors.some((e) => e.includes('pack must not be empty'))).toBe(true);
  });

  it('never lets a continent pack waive standalone per-city minimums', () => {
    const idx = twoCityIndex();
    idx.landmarks = idx.landmarks.filter((lm) => lm.cityId === 'berlin-mitte' || lm.id === 'leipzig-place-1');
    idx.tourPacks = [
      {
        id: 'europe-tour',
        name: 'Europe',
        kind: 'continent',
        continentId: 'europe',
      },
    ];
    expect(landmarksForTourPack(idx, idx.tourPacks[0]!)).toHaveLength(7);
    const release = validateContentIndex(idx, { profile: 'release' });
    expect(
      release.errors.some((e) => e.includes('City leipzig-center') && e.includes('requires at least 6')),
    ).toBe(true);
    expect(
      release.errors.some((e) => e.includes('City berlin-mitte') && e.includes('requires at least 6')),
    ).toBe(false);
  });
});
