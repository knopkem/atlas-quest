import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { SeededRandom, hash32 } from '@atlas/core';
import {
  RoundController,
  buildChoices,
  choiceLabelsCollide,
  computePoints,
  createTourPlan,
  countryName,
  dailyTourSeed,
  formatCategory,
  normalizeChoiceLabel,
  parseTourSeed,
} from './index';
import type { ChoiceCount, PlannedRound, QuestionType, QuizLandmark } from './index';

interface FixtureOverrides {
  id: string;
  cityId?: string;
  cityName?: string;
  countryCode?: string;
  name?: string;
  localName?: string;
  aliases?: string[];
  category?: string;
  status?: string;
  difficulty?: number;
}

function makeLandmark(overrides: FixtureOverrides): QuizLandmark {
  const cityId = overrides.cityId ?? 'prague';
  const cityName =
    overrides.cityName ??
    ({ prague: 'Prague', berlin: 'Berlin', vienna: 'Vienna', paris: 'Paris', copenhagen: 'Copenhagen' }[
      cityId
    ] ||
      cityId);
  const countryCode =
    overrides.countryCode ??
    ({ prague: 'CZ', berlin: 'DE', vienna: 'AT', paris: 'FR', copenhagen: 'DK' }[cityId] || 'CZ');
  const name = overrides.name ?? overrides.id;
  return {
    id: overrides.id,
    cityId,
    cityName,
    countryCode,
    name,
    localName: overrides.localName ?? name,
    aliases: overrides.aliases ?? [],
    category: overrides.category ?? 'church',
    status: overrides.status ?? 'quiz-ready',
    difficulty: overrides.difficulty ?? 1,
    importance: 50,
    position: { x: 0, y: 0, z: 0 },
    labelAnchor: { x: 0, y: 10, z: 0 },
    quizCamera: {
      target: [0, 10, 0],
      yaw: 0.5,
      zoomIndex: 2,
      orbitSeconds: 20,
      minZoomIndex: 1,
      maxZoomIndex: 4,
    },
    explorerCamera: { target: [0, 10, 0], yaw: 0.5, zoomIndex: 1 },
    summary: 'Summary',
    fact: 'Fact',
  };
}

/** Balanced multi-city quiz-ready pool. */
function makeMultiCityPool(cities = 4, perCity = 3): QuizLandmark[] {
  const cityIds = ['prague', 'berlin', 'vienna', 'paris', 'copenhagen'].slice(0, cities);
  const result: QuizLandmark[] = [];
  for (const cityId of cityIds) {
    for (let i = 0; i < perCity; i++) {
      result.push(
        makeLandmark({
          id: `${cityId}-${i}`,
          cityId,
          category: i % 2 === 0 ? 'church' : 'bridge',
          difficulty: (i % 3) + 1,
        }),
      );
    }
  }
  return result;
}

function wrongChoiceId(controller: RoundController, exclude: readonly string[] = []): string {
  const excluded = new Set([controller.correctChoiceId, ...exclude, ...controller.eliminatedChoiceIds]);
  const found = controller.choices.find((c) => !excluded.has(c.id));
  if (!found) throw new Error('Test fixture exhausted: no unexcluded wrong choice');
  return found.id;
}

describe('labels and collisions', () => {
  it('normalizes diacritics, casing, and whitespace', () => {
    expect(normalizeChoiceLabel('  Brandenburger   Tor ')).toBe('brandenburger tor');
    expect(normalizeChoiceLabel('Pražský hrad')).toBe('prazsky hrad');
    expect(normalizeChoiceLabel('ČESKÝ KRUMLOV')).toBe('cesky krumlov');
    expect(normalizeChoiceLabel('München')).toBe('munchen');
    expect(normalizeChoiceLabel('São Paulo')).toBe('sao paulo');
  });

  it('detects collisions across names, localNames, and aliases including diacritics', () => {
    const a = makeLandmark({
      id: 'a',
      name: 'Prague Castle',
      localName: 'Pražský hrad',
      aliases: ['Hrad'],
    });
    const b = makeLandmark({ id: 'b', name: 'Hrad', localName: 'Other' });
    const c = makeLandmark({ id: 'c', name: 'prazsky  HRAD' });
    const d = makeLandmark({ id: 'd', name: 'Charles Bridge' });

    expect(choiceLabelsCollide(a, b)).toBe(true);
    expect(choiceLabelsCollide(a, c)).toBe(true);
    expect(choiceLabelsCollide(a, d)).toBe(false);
    expect(choiceLabelsCollide(d, a)).toBe(false);
  });
});

describe('points and seeds', () => {
  it('computes points for all attempt and hint combinations', () => {
    expect(computePoints(1, 0)).toBe(100);
    expect(computePoints(1, 1)).toBe(60);
    expect(computePoints(1, 3)).toBe(60);
    expect(computePoints(2, 0)).toBe(40);
    expect(computePoints(2, 2)).toBe(40);
    expect(computePoints(3, 0)).toBe(0);
    expect(computePoints(5, 1)).toBe(0);
  });

  it('parses numeric seeds and hashes non-numeric strings', () => {
    expect(parseTourSeed(0)).toBe(0);
    expect(parseTourSeed(42)).toBe(42);
    expect(parseTourSeed(-1)).toBe(4294967295);
    expect(parseTourSeed(2 ** 32 + 7)).toBe(7);
    expect(parseTourSeed('0')).toBe(0);
    expect(parseTourSeed('123')).toBe(123);
    expect(parseTourSeed(' grand-tour ')).toBe(parseTourSeed(' grand-tour '));
    expect(parseTourSeed('hello')).toBe(hash32('hello'));
    expect(parseTourSeed('')).toBe(hash32(''));
  });

  it('produces reproducible daily seeds keyed by UTC date and content version', () => {
    const morning = dailyTourSeed(new Date('2026-12-24T00:15:00Z'), 'v1');
    const night = dailyTourSeed(new Date('2026-12-24T23:59:59Z'), 'v1');
    const offsetSameDay = dailyTourSeed(new Date('2026-12-25T01:30:00+02:00'), 'v1');
    const nextDay = dailyTourSeed(new Date('2026-12-25T00:00:00Z'), 'v1');
    const nextVersion = dailyTourSeed(new Date('2026-12-24T12:00:00Z'), 'v2');

    expect(morning.key).toBe('2026-12-24');
    expect(morning).toEqual(night);
    expect(morning).toEqual(offsetSameDay);
    expect(nextDay.key).toBe('2026-12-25');
    expect(nextDay.seed).not.toBe(morning.seed);
    expect(nextVersion.key).toBe('2026-12-24');
    expect(nextVersion.seed).not.toBe(morning.seed);
    expect(nextVersion.seed).toBe(hash32('2026-12-24:v2'));
  });
});

describe('createTourPlan', () => {
  it('is deterministic for the same seed and differs for different seeds without using Math.random', () => {
    const pool = makeMultiCityPool(4, 3);
    const spy = vi.spyOn(Math, 'random');
    try {
      const a = createTourPlan({ landmarks: pool, seed: 12345 });
      const b = createTourPlan({ landmarks: pool, seed: 12345 });
      const c = createTourPlan({ landmarks: pool, seed: 54321 });
      expect(a).toEqual(b);
      expect(a.rounds).toHaveLength(10);
      expect(a.seed).toBe(12345);
      expect(c.rounds).not.toEqual(a.rounds);
      expect(spy).not.toHaveBeenCalled();
    } finally {
      spy.mockRestore();
    }
  });

  it('only selects quiz-ready landmarks and avoids recent landmarks while fresh ones exist', () => {
    const pool = [
      ...makeMultiCityPool(3, 3),
      makeLandmark({ id: 'draft', status: 'candidate' }),
      makeLandmark({ id: 'off', status: 'disabled' }),
      makeLandmark({ id: 'explorer', status: 'exploration-only' }),
    ];
    const plan = createTourPlan({ landmarks: pool, seed: 7, rounds: 15 });
    const ids = plan.rounds.map((r) => r.landmarkId);
    expect(ids).not.toContain('draft');
    expect(ids).not.toContain('off');
    expect(ids).not.toContain('explorer');
    for (const id of ids) expect(id).toMatch(/^(prague|berlin|vienna)-/);

    const freshIds = makeMultiCityPool(2, 2).map((l) => l.id);
    const recent = ['prague-0', 'prague-1', 'berlin-0'];
    const freshPool = [
      ...pool.filter((l) => freshIds.includes(l.id)),
      ...pool.filter((l) => !freshIds.includes(l.id) && l.status === 'quiz-ready'),
    ];
    const avoidPlan = createTourPlan({
      landmarks: freshPool,
      seed: 99,
      rounds: 6,
      recentLandmarkIds: recent,
    });
    for (const round of avoidPlan.rounds) {
      expect(recent).not.toContain(round.landmarkId);
    }

    // When every landmark is recent, fall back to the full quiz-ready pool.
    const allRecent = freshPool.map((l) => l.id);
    const fallbackPlan = createTourPlan({
      landmarks: freshPool,
      seed: 99,
      rounds: 10,
      recentLandmarkIds: allRecent,
    });
    expect(fallbackPlan.rounds).toHaveLength(10);
  });

  it('does not repeat a landmark until every eligible landmark has appeared and never consecutively', () => {
    const pool = makeMultiCityPool(3, 4); // 12 landmarks
    const plan = createTourPlan({ landmarks: pool, seed: 2024, rounds: 30 });
    for (let start = 0; start < 24; start += 12) {
      const slice = new Set(plan.rounds.slice(start, start + 12).map((r) => r.landmarkId));
      expect(slice.size).toBe(12);
    }
    for (let i = 1; i < plan.rounds.length; i++) {
      expect(plan.rounds[i]!.landmarkId).not.toBe(plan.rounds[i - 1]!.landmarkId);
    }
  });

  it('avoids consecutive cities in multi-city pools and supports single-city pools', () => {
    const multi = createTourPlan({ landmarks: makeMultiCityPool(4, 2), seed: 42, rounds: 20 });
    for (let i = 1; i < multi.rounds.length; i++) {
      expect(multi.rounds[i]!.cityId).not.toBe(multi.rounds[i - 1]!.cityId);
    }

    const singlePool = makeMultiCityPool(1, 5);
    const single = createTourPlan({ landmarks: singlePool, seed: 42, rounds: 10 });
    expect(single.rounds).toHaveLength(10);
    for (const round of single.rounds) expect(round.cityId).toBe('prague');
    for (let i = 1; i < single.rounds.length; i++) {
      expect(single.rounds[i]!.landmarkId).not.toBe(single.rounds[i - 1]!.landmarkId);
    }
  });

  it('restricts selection to quiz-ready reviewLandmarkIds and dedupes them', () => {
    const pool = [
      makeLandmark({ id: 'a', cityId: 'prague' }),
      makeLandmark({ id: 'b', cityId: 'berlin' }),
      makeLandmark({ id: 'c', cityId: 'vienna' }),
      makeLandmark({ id: 'candidate', status: 'candidate' }),
      makeLandmark({ id: 'disabled', status: 'disabled' }),
    ];
    const plan = createTourPlan({
      landmarks: pool,
      seed: 5,
      rounds: 12,
      reviewLandmarkIds: ['b', 'candidate', 'b', 'missing', 'disabled'],
    });
    const used = new Set(plan.rounds.map((r) => r.landmarkId));
    expect(used).toEqual(new Set(['b']));
    for (const round of plan.rounds) {
      expect(round.cityId).toBe('berlin');
      expect(round.landmarkId).toBe('b');
    }

    // Non-empty review list with zero quiz-ready overlap throws a clear error.
    expect(() =>
      createTourPlan({ landmarks: pool, seed: 5, reviewLandmarkIds: ['candidate', 'disabled'] }),
    ).toThrow(/no eligible quiz-ready landmarks/i);
  });

  it('honors questionTypes filter and weights mixed types deterministically', () => {
    const pool = makeMultiCityPool(4, 3);
    const cityOnly = createTourPlan({
      landmarks: pool,
      seed: 11,
      rounds: 20,
      questionTypes: ['city'],
    });
    expect(cityOnly.rounds.every((r) => r.questionType === 'city')).toBe(true);

    const mixed = createTourPlan({ landmarks: pool, seed: 11, rounds: 400 });
    const landmarkShare =
      mixed.rounds.filter((r) => r.questionType === 'landmark').length / mixed.rounds.length;
    expect(landmarkShare).toBeGreaterThan(0.55);
    expect(landmarkShare).toBeLessThan(0.75);
  });
});

describe('buildChoices', () => {
  it('builds 5-choice city questions from a 3-city pool using non-colliding European distractors', () => {
    const threeCities = [
      makeLandmark({ id: 'l1', cityId: 'prague-old-town', cityName: 'Prague', countryCode: 'CZ' }),
      makeLandmark({ id: 'l2', cityId: 'leipzig-center', cityName: 'Leipzig', countryCode: 'DE' }),
      makeLandmark({ id: 'l3', cityId: 'berlin-mitte', cityName: 'Berlin', countryCode: 'DE' }),
    ];
    for (let seed = 1; seed <= 20; seed++) {
      const choices = buildChoices(threeCities, threeCities[2]!, 'city', 5, new SeededRandom(seed));
      expect(choices).toHaveLength(5);
      expect(choices.filter((c) => c.id === 'berlin-mitte')).toHaveLength(1);
      expect(new Set(choices.map((c) => c.id)).size).toBe(5);
      expect(new Set(choices.map((c) => c.label.toLowerCase())).size).toBe(5);
    }
  });

  it('never fills non-European city questions with European external fallback cities', () => {
    const target = {
      ...makeLandmark({ id: 'tokyo-1', cityId: 'tokyo', cityName: 'Tokyo' }),
      continentId: 'asia',
    };
    expect(() => buildChoices([target], target, 'city', 5, new SeededRandom(1))).toThrow(
      /not enough unambiguous city distractors/,
    );
  });

  it('builds exactly 3, 4, or 5 choices with the correct answer and unique labels', () => {
    const pool = makeMultiCityPool(4, 4);
    const target = pool[0]!;
    const counts: ChoiceCount[] = [3, 4, 5];
    for (const count of counts) {
      for (let seed = 0; seed < 20; seed++) {
        const choices = buildChoices(pool, target, 'landmark', count, new SeededRandom(seed));
        expect(choices).toHaveLength(count);
        expect(choices.some((c) => c.id === target.id && c.label === target.name)).toBe(true);
        expect(new Set(choices.map((c) => normalizeChoiceLabel(c.label))).size).toBe(count);
        expect(new Set(choices.map((c) => c.id)).size).toBe(count);
      }
    }
  });

  it('places the correct answer at varied seeded positions and never appends city names to labels', () => {
    const pool = makeMultiCityPool(4, 4);
    const target = pool[0]!;
    const positions = new Set<number>();
    for (let seed = 0; seed < 30; seed++) {
      const choices = buildChoices(pool, target, 'landmark', 4, new SeededRandom(seed), {
        cityRevealed: true,
      });
      positions.add(choices.findIndex((c) => c.id === target.id));
      for (const c of choices) expect(c.label).not.toContain(cityLabelSuffix(pool, c.id));
    }
    expect(positions.size).toBeGreaterThan(1);
  });

  it('never places alias-colliding landmarks together and excludes target collisions', () => {
    const target = makeLandmark({
      id: 'target',
      name: 'Old Bridge',
      localName: 'Stary most',
      aliases: ['Old Town Bridge'],
      category: 'bridge',
      cityId: 'prague',
    });
    const twinByName = makeLandmark({ id: 'twin-name', name: 'old bridge', cityId: 'berlin' });
    const twinByAlias = makeLandmark({
      id: 'twin-alias',
      name: 'Karlův most',
      aliases: ['Old Town Bridge'],
      cityId: 'vienna',
    });
    const twinByDiacritics = makeLandmark({ id: 'twin-diacritics', name: 'Štýrský most', cityId: 'vienna' });
    const diacriticsSibling = makeLandmark({
      id: 'diacritics-a',
      name: 'Stýrský most',
      localName: 'Stýrský most',
      cityId: 'berlin',
    });
    const fillers = [
      makeLandmark({ id: 'f1', name: 'Charles Bridge', cityId: 'prague', category: 'bridge' }),
      makeLandmark({ id: 'f2', name: 'Tower Bridge', cityId: 'paris', category: 'bridge' }),
      makeLandmark({ id: 'f3', name: 'Brooklyn Bridge', cityId: 'berlin', category: 'bridge' }),
      makeLandmark({ id: 'f4', name: 'Rialto Bridge', cityId: 'vienna', category: 'bridge' }),
    ];
    // Make twinByDiacritics collide with diacriticsSibling only via alias.
    twinByDiacritics.aliases.push('Styrsky most');
    const pool = [target, twinByName, twinByAlias, twinByDiacritics, diacriticsSibling, ...fillers];

    for (let seed = 0; seed < 100; seed++) {
      const choices = buildChoices(pool, target, 'landmark', 5, new SeededRandom(seed));
      const ids = choices.map((c) => c.id);
      expect(ids).toContain('target');
      expect(ids).not.toContain('twin-name');
      expect(ids).not.toContain('twin-alias');
      // diacriticsSibling and twinByDiacritics may individually appear, but never together.
      expect(ids.includes('diacritics-a') && ids.includes('twin-diacritics')).toBe(false);
      expect(new Set(choices.map((c) => normalizeChoiceLabel(c.label))).size).toBe(5);
    }
  });

  it('prefers same-category distractors for landmark questions', () => {
    const target = makeLandmark({ id: 'target', category: 'church', difficulty: 1, cityId: 'prague' });
    const sameCategory = Array.from({ length: 8 }, (_, i) =>
      makeLandmark({
        id: `church-${i}`,
        category: 'church',
        difficulty: 1 + (i % 3),
        cityId: i % 2 === 0 ? 'berlin' : 'vienna',
      }),
    );
    const otherCategory = Array.from({ length: 12 }, (_, i) =>
      makeLandmark({ id: `bridge-${i}`, category: 'bridge', difficulty: 1, cityId: 'paris' }),
    );
    const pool = [target, ...sameCategory, ...otherCategory];
    for (let seed = 0; seed < 30; seed++) {
      const choices = buildChoices(pool, target, 'landmark', 5, new SeededRandom(seed));
      for (const choice of choices) {
        expect(choice.id.startsWith('church-') || choice.id === 'target').toBe(true);
      }
    }
  });

  it('builds city choices labelled by cityName, keyed by cityId, and deduped by city', () => {
    const pool = makeMultiCityPool(5, 4);
    const target = pool.find((l) => l.cityId === 'prague')!;
    for (const count of [3, 4, 5] as ChoiceCount[]) {
      for (let seed = 0; seed < 20; seed++) {
        const choices = buildChoices(pool, target, 'city', count, new SeededRandom(seed));
        expect(choices).toHaveLength(count);
        expect(new Set(choices.map((c) => c.id)).size).toBe(count);
        expect(new Set(choices.map((c) => normalizeChoiceLabel(c.label))).size).toBe(count);
        expect(choices.some((c) => c.id === target.cityId && c.label === 'Prague')).toBe(true);
        for (const c of choices) {
          const source = pool.find((l) => l.cityId === c.id)!;
          expect(c.label).toBe(source.cityName);
        }
      }
    }
  });

  it('throws a clear error when there are not enough unambiguous distractors', () => {
    const target = makeLandmark({ id: 'only', name: 'Only Place' });
    const colliding = [
      makeLandmark({ id: 'c1', name: 'Copy', aliases: ['Only Place'] }),
      makeLandmark({ id: 'c2', name: 'Copy 2' }),
    ];
    expect(() => buildChoices([target], target, 'landmark', 3, new SeededRandom(1))).toThrow(
      /not enough unambiguous landmark distractors/i,
    );
    expect(() => buildChoices([target, ...colliding], target, 'landmark', 4, new SeededRandom(1))).toThrow(
      /not enough unambiguous landmark distractors/i,
    );
    const cityFallback = buildChoices([target], target, 'city', 3, new SeededRandom(1));
    expect(cityFallback).toHaveLength(3);
    expect(cityFallback.filter((c) => c.id === target.cityId)).toHaveLength(1);
  });
});

function cityLabelSuffix(pool: readonly QuizLandmark[], id: string): string {
  const landmark = pool.find((l) => l.id === id);
  return landmark ? ` (${landmark.cityName})` : '';
}

describe('metadata labels', () => {
  it('formats known and fallback categories and country names', () => {
    expect(formatCategory('city-gate')).toBe('City gate');
    expect(formatCategory('church')).toBe('Church');
    expect(formatCategory('opera-house')).toBe('Opera house');
    expect(formatCategory('strange-monument')).toBe('Strange monument');
    expect(countryName('CZ')).toBe('Czechia');
    expect(countryName('DE')).toBe('Germany');
    expect(countryName('GB')).toBe('United Kingdom');
    expect(countryName('VA')).toBe('Vatican City');
    expect(countryName('XX')).toBe('XX');
  });
});

describe('RoundController hints', () => {
  function plannedFor(landmark: QuizLandmark, questionType: QuestionType = 'landmark'): PlannedRound {
    return { landmarkId: landmark.id, cityId: landmark.cityId, questionType };
  }

  it('derives two non-repeating description hints then eliminates choices, then returns null', () => {
    const pool = makeMultiCityPool(5, 3);
    const target = {
      ...pool.find((l) => l.id === 'prague-0')!,
      category: 'city-gate',
      summary:
        'The gate features six massive Doric columns on each side and five passageways framed in warm sandstone. A bronze quadriga drawn by four horses stands above the entablature.',
      fact: 'Fourteen metres above the passage floor, a chariot drawn by four sculpted horses carries a goddess holding a staff crowned with an eagle.',
    };
    const landmarks = [target, ...pool.filter((l) => l.id !== target.id)];

    const controller = new RoundController(landmarks, plannedFor(target), 3, new SeededRandom(3));
    expect(controller.phase).toBe('answering');
    expect(controller.attempts).toBe(0);
    expect(controller.hintsUsed).toBe(0);
    expect(controller.hintStage).toBe(0);
    expect(controller.eliminatedChoiceIds).toEqual([]);
    expect(controller.result).toBeNull();

    const h1 = controller.useHint()!;
    expect(h1.kind).toBe('description');
    expect(h1.text.length).toBeGreaterThan(20);
    expect(h1.text.toLowerCase()).not.toContain(target.name.toLowerCase());
    expect(controller.hintsUsed).toBe(1);
    expect(controller.hintStage).toBe(1);

    const h2 = controller.useHint()!;
    expect(h2.kind).toBe('feature');
    expect(h2.text.length).toBeGreaterThan(20);
    expect(h2.text).not.toBe(h1.text);
    expect(controller.hintsUsed).toBe(2);
    expect(controller.hintStage).toBe(2);

    const h3 = controller.useHint();
    expect(h3).not.toBeNull();
    expect(h3!.kind).toBe('eliminate');
    expect(h3!.text.length).toBeGreaterThan(0);
    // With 3 choices, eliminate eliminates 2 wrong choices leaving only the correct one.
    expect(h3!.eliminatedChoiceIds).toHaveLength(2);
    expect(h3!.eliminatedChoiceIds).not.toContain(controller.correctChoiceId);
    expect(controller.eliminatedChoiceIds).toHaveLength(2);
    expect(controller.eliminatedChoiceIds).not.toContain(controller.correctChoiceId);
    expect(controller.hintsUsed).toBe(3);
    expect(controller.hintStage).toBe(3);

    expect(controller.useHint()).toBeNull();
    expect(controller.hintsUsed).toBe(3);

    // City question also uses description clues rather than directly naming country.
    const cityController = new RoundController(landmarks, plannedFor(target, 'city'), 5, new SeededRandom(4));
    const cityHint = cityController.useHint()!;
    expect(cityHint.kind).toBe('description');
    expect(cityHint.text.toLowerCase()).not.toContain('czech');
  });

  it('never leaks landmark name, aliases, city or country in hints for all 100 bundled landmarks', () => {
    const index = JSON.parse(readFileSync('public/content/index.json', 'utf8')) as {
      cities: Array<{ id: string; name: string }>;
      landmarks: QuizLandmark[];
    };
    const cityNames = new Map(index.cities.map((c) => [c.id, c.name]));
    const pool: QuizLandmark[] = index.landmarks
      .filter((l) => l.status === 'quiz-ready')
      .map((l) => ({ ...l, cityName: cityNames.get(l.cityId) ?? l.cityName }));
    expect(pool.length).toBe(100);
    for (const lm of pool) {
      for (const questionType of ['landmark', 'city'] as const) {
        const c = new RoundController(pool, plannedFor(lm, questionType), 5, new SeededRandom(7));
        const h1 = c.useHint()!.text;
        const h2 = c.useHint()!.text;
        expect(h1.length).toBeGreaterThan(20);
        expect(h2.length).toBeGreaterThan(20);
        expect(h1).not.toBe(h2);
        expect(h1).toMatch(/“|Distinctive features/);
        expect(h2).toMatch(/“|Distinctive features/);
        const hay = `${h1} ${h2}`.toLowerCase();
        for (const term of [lm.name, lm.localName, ...lm.aliases, lm.cityName]) {
          if (term && term.length >= 4) {
            expect(hay, `${lm.id} hint leaked '${term}'`).not.toContain(term.toLowerCase());
          }
        }
        expect(hay, `${lm.id} leaked country ${countryName(lm.countryCode)}`).not.toContain(
          countryName(lm.countryCode).toLowerCase(),
        );
      }
    }
  });

  it('only eliminates incorrect choices and respects prior eliminations with 5 choices', () => {
    const pool = makeMultiCityPool(4, 4);
    const target = pool[0]!;
    const controller = new RoundController(pool, plannedFor(target), 5, new SeededRandom(11));
    const firstMiss = wrongChoiceId(controller);
    controller.submit(firstMiss); // 1 wrong eliminated by miss

    controller.useHint();
    controller.useHint();
    const elim = controller.useHint()!;
    expect(elim.kind).toBe('eliminate');
    const eliminated = elim.eliminatedChoiceIds!;
    expect(eliminated.length).toBeLessThanOrEqual(2);
    expect(eliminated).not.toContain(firstMiss);
    expect(eliminated).not.toContain(controller.correctChoiceId);
    for (const id of eliminated) expect(id).not.toBe(controller.correctChoiceId);
    expect(controller.eliminatedChoiceIds).toHaveLength(1 + eliminated.length);
    expect(controller.hintsUsed).toBe(3);
  });

  it('does not allow hints once finished', () => {
    const pool = makeMultiCityPool(4, 3);
    const target = pool[0]!;
    const controller = new RoundController(pool, plannedFor(target), 4, new SeededRandom(5));
    controller.submit(controller.correctChoiceId);
    expect(controller.phase).toBe('finished');
    expect(controller.useHint()).toBeNull();
    expect(controller.hintsUsed).toBe(0);
  });
});

describe('RoundController scoring and outcomes', () => {
  function setup(questionType: QuestionType = 'landmark', choiceCount: ChoiceCount = 4) {
    const pool = makeMultiCityPool(4, 4);
    const target = pool[0]!;
    const planned: PlannedRound = { landmarkId: target.id, cityId: target.cityId, questionType };
    const controller = new RoundController(pool, planned, choiceCount, new SeededRandom(17));
    return controller;
  }

  it('awards 100 / correct-first for a clean first answer', () => {
    const c = setup();
    const out = c.submit(c.correctChoiceId);
    expect(out).toEqual({
      status: 'correct',
      points: 100,
      outcome: 'correct-first',
      correctChoiceId: c.correctChoiceId,
      newlyEliminated: [],
    });
    expect(c.phase).toBe('finished');
    expect(c.result).toEqual({
      landmarkId: c.planned.landmarkId,
      questionType: c.planned.questionType,
      points: 100,
      outcome: 'correct-first',
      attempts: 1,
      hintsUsed: 0,
      correctChoiceId: c.correctChoiceId,
      visited: true,
    });
  });

  it('awards 60 / correct-assisted after a hint', () => {
    const c = setup();
    c.useHint();
    const out = c.submit(c.correctChoiceId);
    expect(out.status).toBe('correct');
    expect(out.points).toBe(60);
    expect(out.outcome).toBe('correct-assisted');
    expect(c.result?.hintsUsed).toBe(1);
  });

  it('awards 40 / correct-retry after a wrong answer and retry', () => {
    const c = setup();
    const wrong = wrongChoiceId(c);
    const miss = c.submit(wrong);
    expect(miss).toEqual({
      status: 'incorrect-retry',
      points: 0,
      outcome: null,
      correctChoiceId: c.correctChoiceId,
      newlyEliminated: [wrong],
    });
    expect(c.phase).toBe('answering');
    expect(c.attempts).toBe(1);
    expect(c.eliminatedChoiceIds).toContain(wrong);
    expect(c.result).toBeNull();

    const retry = c.submit(c.correctChoiceId);
    expect(retry.status).toBe('correct');
    expect(retry.points).toBe(40);
    expect(retry.outcome).toBe('correct-retry');
    expect(c.result?.attempts).toBe(2);
  });

  it('reveals with 0 points on a second wrong answer', () => {
    const c = setup();
    const wrong1 = wrongChoiceId(c);
    const wrong2 = wrongChoiceId(c, [wrong1]);
    c.submit(wrong1);
    const second = c.submit(wrong2);
    expect(second).toEqual({
      status: 'revealed',
      points: 0,
      outcome: 'revealed',
      correctChoiceId: c.correctChoiceId,
      newlyEliminated: [wrong2],
    });
    expect(c.phase).toBe('finished');
    expect(c.attempts).toBe(2);
    expect(c.result).toMatchObject({ outcome: 'revealed', points: 0, attempts: 2, visited: false });
  });

  it('does not count eliminated submissions as attempts and ignores repeat submissions after finish', () => {
    const c = setup('landmark', 5);
    const wrong = wrongChoiceId(c);
    c.submit(wrong);
    const repeatWrong = c.submit(wrong);
    expect(repeatWrong.status).toBe('incorrect-retry');
    expect(repeatWrong.newlyEliminated).toEqual([]);
    expect(c.attempts).toBe(1);
    expect(c.eliminatedChoiceIds.filter((id) => id === wrong)).toHaveLength(1);

    // Also submitting a hint-eliminated choice must not count an attempt.
    const fresh = setup('landmark', 3);
    fresh.useHint();
    fresh.useHint();
    fresh.useHint();
    const hintEliminated = fresh.eliminatedChoiceIds[0]!;
    const blocked = fresh.submit(hintEliminated);
    expect(blocked.status).toBe('incorrect-retry');
    expect(fresh.attempts).toBe(0);

    const afterRetry = c.submit(c.correctChoiceId);
    expect(afterRetry.points).toBe(40);

    // Idempotent post-finish submission returns summary without mutating state or double-awarding.
    const snapshot = c.result;
    const again = c.submit(wrong);
    expect(again).toEqual({
      status: 'correct',
      points: snapshot!.points,
      outcome: snapshot!.outcome,
      correctChoiceId: c.correctChoiceId,
      newlyEliminated: [],
    });
    expect(c.result).toEqual(snapshot);
  });

  it('supports city questions where the correct choice id is cityId', () => {
    const c = setup('city', 4);
    expect(c.correctChoiceId).toBe(c.target.cityId);
    expect(c.choices.some((choice) => choice.id === c.target.cityId)).toBe(true);
    const out = c.submit(c.correctChoiceId);
    expect(out.status).toBe('correct');
    expect(c.result?.questionType).toBe('city');
    expect(c.result?.points).toBe(100);
  });
});
