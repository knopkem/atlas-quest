import type { SeededRandom } from '@atlas/core';
import type { Choice, ChoiceCount, QuestionType, QuizLandmark } from './types';
import { choiceLabelsCollide, normalizeChoiceLabel } from './labels';
import { shuffled } from './random-utils';

function collectLandmarkDistractors(
  landmarks: readonly QuizLandmark[],
  target: QuizLandmark,
  count: number,
  random: SeededRandom,
): QuizLandmark[] {
  const others = landmarks.filter((l) => l.id !== target.id);
  const tiers: QuizLandmark[][] = [
    others.filter((l) => l.category === target.category && l.cityId !== target.cityId),
    others.filter((l) => l.category === target.category && l.cityId === target.cityId),
    others.filter((l) => l.cityId !== target.cityId && Math.abs(l.difficulty - target.difficulty) <= 1),
    others.filter((l) => l.cityId !== target.cityId && l.countryCode === target.countryCode),
    others.filter((l) => l.cityId !== target.cityId),
    others.filter((l) => l.cityId === target.cityId),
  ];

  const picked: QuizLandmark[] = [];
  for (const tier of tiers) {
    for (const candidate of shuffled(tier, random)) {
      if (picked.length >= count) return picked;
      if (choiceLabelsCollide(candidate, target)) continue;
      if (picked.some((existing) => choiceLabelsCollide(candidate, existing))) continue;
      picked.push(candidate);
    }
  }
  return picked;
}

interface CityCandidate {
  cityId: string;
  cityName: string;
  countryCode: string;
  difficulty: number;
}

function collectCityDistractors(
  landmarks: readonly QuizLandmark[],
  target: QuizLandmark,
  count: number,
  random: SeededRandom,
): CityCandidate[] {
  const byCity = new Map<string, CityCandidate>();
  for (const landmark of landmarks) {
    if (landmark.cityId === target.cityId || byCity.has(landmark.cityId)) continue;
    byCity.set(landmark.cityId, {
      cityId: landmark.cityId,
      cityName: landmark.cityName,
      countryCode: landmark.countryCode,
      difficulty: landmark.difficulty,
    });
  }
  const others = Array.from(byCity.values());
  const tiers: CityCandidate[][] = [
    others.filter((c) => c.countryCode === target.countryCode),
    others.filter(
      (c) => c.countryCode !== target.countryCode && Math.abs(c.difficulty - target.difficulty) <= 1,
    ),
    others.filter((c) => c.countryCode !== target.countryCode),
  ];

  const targetLabel = normalizeChoiceLabel(target.cityName);
  const picked: CityCandidate[] = [];
  const usedLabels = new Set<string>([targetLabel]);
  for (const tier of tiers) {
    for (const candidate of shuffled(tier, random)) {
      if (picked.length >= count) return picked;
      const label = normalizeChoiceLabel(candidate.cityName);
      if (label.length === 0 || usedLabels.has(label)) continue;
      usedLabels.add(label);
      picked.push(candidate);
    }
  }
  // When the playable map pool has fewer cities than the choice-count setting (e.g. 5 choices over
  // 3 installed cities), fill remaining slots with plausible curated European cities. Their IDs are
  // prefixed so they can never equal the correct cityId.
  if (picked.length < count && (target.continentId ?? 'europe') === 'europe') {
    const extras: CityCandidate[] = EUROPEAN_CITY_DISTRACTORS.map(([name, countryCode, difficulty]) => ({
      cityId: `external-city:${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
      cityName: name,
      countryCode,
      difficulty,
    }));
    const extraTiers: CityCandidate[][] = [
      extras.filter((c) => c.countryCode === target.countryCode),
      extras.filter((c) => c.countryCode !== target.countryCode),
    ];
    for (const tier of extraTiers) {
      for (const candidate of shuffled(tier, random)) {
        if (picked.length >= count) return picked;
        const label = normalizeChoiceLabel(candidate.cityName);
        if (label.length === 0 || usedLabels.has(label)) continue;
        usedLabels.add(label);
        picked.push(candidate);
      }
    }
  }
  return picked;
}

/** Curated plausible European cities used only as extra answer text for Europe-scoped targets. */
const EUROPEAN_CITY_DISTRACTORS: ReadonlyArray<readonly [string, string, number]> = [
  ['Vienna', 'AT', 1],
  ['Paris', 'FR', 1],
  ['Amsterdam', 'NL', 1],
  ['Barcelona', 'ES', 1],
  ['Copenhagen', 'DK', 1],
  ['London', 'GB', 1],
  ['Madrid', 'ES', 1],
  ['Stockholm', 'SE', 1],
  ['Warsaw', 'PL', 1],
  ['Munich', 'DE', 1],
  ['Hamburg', 'DE', 2],
  ['Cologne', 'DE', 2],
  ['Dresden', 'DE', 2],
  ['Frankfurt', 'DE', 2],
  ['Brussels', 'BE', 1],
  ['Rotterdam', 'NL', 2],
  ['Utrecht', 'NL', 3],
  ['Helsinki', 'FI', 1],
  ['Oslo', 'NO', 1],
  ['Bergen', 'NO', 3],
  ['Gothenburg', 'SE', 2],
  ['Krakow', 'PL', 2],
  ['Gdańsk', 'PL', 3],
  ['Budapest', 'HU', 1],
  ['Zurich', 'CH', 1],
  ['Salzburg', 'AT', 2],
  ['Milan', 'IT', 1],
  ['Florence', 'IT', 2],
  ['Turin', 'IT', 3],
  ['Lyon', 'FR', 2],
  ['Strasbourg', 'FR', 3],
  ['Lisbon', 'PT', 1],
  ['Porto', 'PT', 2],
  ['Dublin', 'IE', 1],
  ['Seville', 'ES', 3],
  ['Bruges', 'BE', 3],
];

/**
 * Build `choiceCount` choices including the correct answer at a seeded shuffled position.
 * Landmark labels always stay plain (`landmark.name`) so the city is never leaked before reveal.
 */
export function buildChoices(
  landmarks: readonly QuizLandmark[],
  target: QuizLandmark,
  questionType: QuestionType,
  choiceCount: ChoiceCount,
  random: SeededRandom,
  _options?: { cityRevealed?: boolean },
): Choice[] {
  const needed = choiceCount - 1;
  let choices: Choice[];
  if (questionType === 'landmark') {
    const distractors = collectLandmarkDistractors(landmarks, target, needed, random);
    if (distractors.length < needed) {
      throw new Error(
        `buildChoices: not enough unambiguous landmark distractors for "${target.id}" (needed ${needed}, found ${distractors.length})`,
      );
    }
    choices = [
      { id: target.id, label: target.name },
      ...distractors.map((l) => ({ id: l.id, label: l.name })),
    ];
  } else {
    const distractors = collectCityDistractors(landmarks, target, needed, random);
    if (distractors.length < needed) {
      throw new Error(
        `buildChoices: not enough unambiguous city distractors for "${target.cityId}" (needed ${needed}, found ${distractors.length})`,
      );
    }
    choices = [
      { id: target.cityId, label: target.cityName },
      ...distractors.map((c) => ({ id: c.cityId, label: c.cityName })),
    ];
  }
  return shuffled(choices, random);
}
